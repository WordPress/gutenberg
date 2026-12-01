/**
 * Store-level safety net for Suggest mode.
 *
 * `withSuggestionOverlay` already diverts attribute changes that go through a
 * block's `setAttributes` prop. This file handles the other half: mutations
 * that bypass the prop chain by dispatching `updateBlockAttributes` directly
 * to the block-editor store. The block-switcher (heading variation H2 → H3)
 * and any third-party code that uses the data store API land here.
 *
 * Strategy (see `SuggestionStoreInterceptor` for the fully-commented flow):
 *   - On Suggest activation, snapshot every block's attributes.
 *   - Subscribe to the registry. When a dispatch lands the subscribe fires;
 *     diff the live attributes against the snapshot.
 *   - For drift on a tracked block: route the changed attributes into the
 *     overlay and dispatch a revert that restores the snapshot.
 *   - The `isDispatchingOwnWrite` flag suppresses the *synchronous* subscribe
 *     fire the interceptor's own dispatches trigger, so the loop never runs
 *     reentrantly against half-processed state. Revert echoes that arrive
 *     *later* (a batched or deferred dispatch) are recognized per block by
 *     identity tokens (`createRevertGuard`, attribute-suggestions/), which
 *     match only the exact restored values instead of swallowing everything
 *     inside a time window.
 *   - System-managed metadata (`metadata.noteId` written by the suggestion
 *     provider after creating a note comment) is folded into the snapshot
 *     before diffing so it's invisible to the diff and never leaks into the
 *     user-pending overlay.
 *   - A `resetBlocks` — content handed down by the controlling entity rather
 *     than typed by this user — re-seeds the baseline instead of being
 *     diffed, so another session's document isn't captured as a page of
 *     insertions.
 *
 * Why subscribe rather than React state:
 *   - The interceptor must run after the dispatch lands but before any
 *     React re-render serializes the (now wrong) state. `registry.subscribe`
 *     fires synchronously immediately after every store update.
 *   - Subscribe also catches dispatches from non-React paths (CLI scripts,
 *     keyboard handlers, external integrations) that wouldn't trigger a
 *     `useSelect`-based watcher.
 *
 * Structural changes (#77434) flow through the same subscribe loop:
 *   - Removed blocks → re-inserted from the previous-tick snapshot at their
 *     prior parent + index, then tagged `metadata.suggestion = pending-remove`.
 *   - New blocks → tagged `metadata.suggestion = pending-insert` (the block
 *     stays in the tree; the marker drives the dimmed visual treatment).
 *   - Moved blocks → tagged `metadata.suggestion = pending-move` with the
 *     pre-move parent + anchor; the moved block is isolated from siblings
 *     whose index just shifted as a side-effect by preferring the current
 *     selection (the block a user moves stays selected), with an LCS-based
 *     heuristic as the fallback.
 *   - A block-switcher transform (or any other `replaceBlocks`) reaches the
 *     loop as a removal AND an insertion in the same fire. Both halves are
 *     stamped with a shared `groupId` so the review layer can resolve them
 *     together — accepting the insertion without the removal would leave a
 *     duplicate block, and rejecting it without the removal a hole.
 *
 * In every case the live block carries the marker and a corresponding
 * structural op is written to the overlay so auto-save persists it.
 */
import { useRegistry, useSelect } from '@wordpress/data';
import { useEffect } from '@wordpress/element';
import { useEvent } from '@wordpress/compose';
import { store as coreStore } from '@wordpress/core-data';
import { isUnmodifiedDefaultBlock } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import { toHTMLString } from '@wordpress/rich-text';
import { store as noticesStore } from '@wordpress/notices';
import { useSuggestionSession } from './suggestion-session';
import {
	authorMarker,
	mergeProposedAttributes,
	proposedAttributes,
	readSuggestionMarker,
	withAuthorMarker,
	withProposedAttributes,
	withSuggestionMarker,
} from './marker';
import type { SuggestionMarker } from './marker';
export type { SuggestionMarker };
import { STORE_NAME, EDITOR_INTENT_SUGGEST } from '../../store/constants';
import {
	blockExcerpt,
	parseSuggestionPayload,
	planStructuralReject,
	structuralOpFromMarker,
} from './operations';
import type { BlockTreeReader, PlanStep } from './operations';
import { rememberWithdrawnAnchor } from './decision-state';
import { getNoteIdsFromMetadata } from '../collab-sidebar/utils/metadata';
import { toNoteRecord } from '../collab-sidebar/utils/rich-text';
import { NOTE_FORMAT_NAME } from '../collab-sidebar/constants';
import { createRevertGuard } from '../attribute-suggestions/revert-guard';
import {
	planStoreContentEdit,
	settleStoreContentRemoval,
} from './plan-store-content-edit';
import { notifyEditRefused } from './refuse-edit';
import { settleInsertedSuggestionMarkers } from '../inline-suggestions';
import { unlock } from '../../lock-unlock';
import { getBlockTreeVersion } from './block-tree-version';
import { createPostOwnershipCheck } from './block-ownership';
import { APPLIED, getDecision, getSuggestionStatus } from './suggestion-status';

const BLOCK_EDITOR_STORE_NAME = 'core/block-editor';

/**
 * Read note IDs from a block's `metadata.noteId`. Originally a scalar; the
 * multi-note threads change (issue #75147) widens it to an array. Inlined
 * here so this module doesn't depend on a helper that lands in a later
 * stack PR — it accepts either shape and returns a normalized array.
 *
 * @param metadata Block metadata.
 * @return Normalized note ids (empty when none).
 */
function readNoteIds(
	metadata: Record< string, any > | undefined
): Array< number | string > {
	const value = metadata?.noteId;
	if ( Array.isArray( value ) ) {
		return value.filter(
			( id ) => id !== null && id !== undefined && id !== ''
		);
	}
	if ( value === null || value === undefined || value === '' ) {
		return [];
	}
	return [ value ];
}

/**
 * The attribute changes that settle a newly inserted block's inherited
 * suggestion state before it is tagged as a pending insertion.
 *
 * A split builds its tail from the original block's attributes, so the tail
 * arrives with the head's inline markers and `metadata.noteId` linkage: one
 * note anchored in two blocks and listed twice in the sidebar (#73411, B8).
 * The markers are resolved the way the front end renders them
 * (`settleInsertedSuggestionMarkers`), and the block drops every note link it
 * shares with another block or whose marker was just resolved. A block that
 * is new this tick cannot own a note yet, so any link it carries is inherited.
 *
 * @param attributes     Inserted block's attributes.
 * @param authorId       Current author id.
 * @param otherNoteIdsOf Lazily collects the note ids linked from every other
 *                       block, read only when the block carries links.
 * @return Changed attributes only; empty when nothing needed settling.
 */
function settleInsertedAttributes(
	attributes: Record< string, any >,
	authorId: number | string | null,
	otherNoteIdsOf: () => Set< string >
): Record< string, any > {
	const changes: Record< string, any > = {};
	const resolvedIds = new Set< string >();
	for ( const [ key, value ] of Object.entries( attributes ?? {} ) ) {
		if ( key === 'metadata' ) {
			continue;
		}
		const settled = settleInsertedSuggestionMarkers( value, authorId );
		if ( settled.value !== value ) {
			changes[ key ] = settled.value;
			settled.ids.forEach( ( id ) => resolvedIds.add( id ) );
		}
	}
	const noteIds = readNoteIds( attributes?.metadata );
	if ( noteIds.length > 0 ) {
		const otherNoteIds = otherNoteIdsOf();
		const kept = noteIds.filter(
			( id ) =>
				! resolvedIds.has( String( id ) ) &&
				! otherNoteIds.has( String( id ) )
		);
		if ( kept.length !== noteIds.length ) {
			const { noteId, ...rest } = attributes.metadata;
			changes.metadata = kept.length ? { ...rest, noteId: kept } : rest;
		}
	}
	return changes;
}

/**
 * Keys under `metadata` that are programmatic linkages set by editor-internal
 * code (the suggestion provider writes `metadata.noteId` after creating a
 * note comment to link the block back to its note). These must persist on
 * the live block — without the linkage, `useNoteThreads` can't resolve a
 * note's `blockClientId` and the note appears orphaned. The interceptor
 * folds changes to these keys into its snapshot before diffing so they are
 * never reverted and never routed into the user-pending overlay.
 */
const SYSTEM_METADATA_KEYS = new Set( [ 'noteId', 'suggestion' ] );

/**
 * Compare two attribute values structurally. Mirrors `isAttributeEqual` in
 * provider.js — kept as a private helper here so this module doesn't pull
 * in the provider's hooks just for the comparison.
 *
 * @param a First value.
 * @param b Second value.
 * @return True when the two values are structurally equal.
 */
function shallowAttributeEquals( a: any, b: any ): boolean {
	if ( a === b ) {
		return true;
	}
	if ( a === null || a === undefined || b === null || b === undefined ) {
		return false;
	}
	const aIsObject = typeof a === 'object';
	const bIsObject = typeof b === 'object';
	if ( aIsObject !== bIsObject ) {
		// One side is a wrapper (e.g. RichTextData) and the other is a
		// primitive (e.g. a string from a JSON-decoded suggestion payload).
		// Compare their string projections so the two sides of that
		// serialization boundary read as equal when their content matches.
		return String( a ) === String( b );
	}
	if ( ! aIsObject ) {
		return false;
	}
	const aIsArray = Array.isArray( a );
	const bIsArray = Array.isArray( b );
	if ( aIsArray !== bIsArray ) {
		return false;
	}
	if ( aIsArray ) {
		if ( a.length !== b.length ) {
			return false;
		}
		for ( let i = 0; i < a.length; i++ ) {
			if ( ! shallowAttributeEquals( a[ i ], b[ i ] ) ) {
				return false;
			}
		}
		return true;
	}
	const aKeys = Object.keys( a );
	const bKeys = Object.keys( b );
	if ( aKeys.length !== bKeys.length ) {
		return false;
	}
	// Wrapper objects like `RichTextData` hold their content in private
	// class fields, so `Object.keys()` returns an empty array regardless
	// of the text or formatting they wrap. Without a string fallback the
	// loop below is vacuously equal and two different RichTextData values
	// look identical to the interceptor.
	if ( aKeys.length === 0 ) {
		return String( a ) === String( b );
	}
	for ( const key of aKeys ) {
		if ( ! Object.prototype.hasOwnProperty.call( b, key ) ) {
			return false;
		}
		if ( ! shallowAttributeEquals( a[ key ], b[ key ] ) ) {
			return false;
		}
	}
	return true;
}

/**
 * Diff two attribute objects, returning a map of `{ key: currentValue }` for
 * keys whose value has changed and `{ key: previousValue }` for the keys that
 * need to be restored on the block.
 *
 * @param previous Attributes before the mutation.
 * @param current  Attributes after the mutation.
 * @return Per-key delta, or null
 * when no keys changed.
 */
function diffAttributes(
	previous: Record< string, any > | null | undefined,
	current: Record< string, any >
): { changed: Record< string, any >; restore: Record< string, any > } | null {
	const changed: Record< string, any > = {};
	const restore: Record< string, any > = {};
	let hasChange = false;
	const seen = new Set();

	for ( const key of Object.keys( current ) ) {
		seen.add( key );
		const prevValue = previous?.[ key ];
		const currValue = current[ key ];
		if ( ! shallowAttributeEquals( prevValue, currValue ) ) {
			changed[ key ] = currValue;
			restore[ key ] = prevValue ?? undefined;
			hasChange = true;
		}
	}

	for ( const key of Object.keys( previous ?? {} ) ) {
		if ( seen.has( key ) ) {
			continue;
		}
		// Key was removed by the mutation.
		changed[ key ] = undefined;
		restore[ key ] = previous![ key ];
		hasChange = true;
	}

	return hasChange ? { changed, restore } : null;
}

/**
 * Fold the values of system-managed metadata keys from `current` into a copy
 * of `previous`. The result is used as the snapshot baseline for the next
 * diff so a programmatic update to (e.g.) `metadata.noteId` is invisible to
 * the diff and the revert payload preserves the new value.
 *
 * Returns `previous` unchanged when no system key has drifted.
 *
 * @param previous Snapshot attributes.
 * @param current  Live attributes.
 * @return Snapshot attributes with system metadata adopted.
 */
function adoptSystemMetadata(
	previous: Record< string, any >,
	current: Record< string, any >
): Record< string, any > {
	const previousMeta = previous?.metadata ?? {};
	const currentMeta = current?.metadata ?? {};
	let nextMeta = previousMeta;
	let touched = false;
	for ( const key of SYSTEM_METADATA_KEYS ) {
		const prevValue = previousMeta[ key ];
		const currValue = currentMeta[ key ];
		if ( prevValue === currValue ) {
			continue;
		}
		if ( ! touched ) {
			nextMeta = { ...previousMeta };
			touched = true;
		}
		if ( currValue === undefined ) {
			delete nextMeta[ key ];
		} else {
			nextMeta[ key ] = currValue;
		}
	}
	if ( ! touched ) {
		return previous;
	}
	return {
		...previous,
		metadata: nextMeta,
	};
}

/**
 * HTML of a rich-text value without its `core/note` markers, or null when the
 * value holds none.
 *
 * @param value Attribute value.
 * @return HTML without note markers, or null.
 */
function withoutNoteMarkers( value: unknown ): string | null {
	const record = toNoteRecord( value );
	if ( ! record ) {
		return null;
	}
	let hasMarker = false;
	const formats = record.formats.slice();
	formats.forEach( ( stack, index ) => {
		const kept = stack.filter(
			( format ) => format.type !== NOTE_FORMAT_NAME
		);
		if ( kept.length === stack.length ) {
			return;
		}
		hasMarker = true;
		if ( kept.length ) {
			formats[ index ] = kept;
		} else {
			// Rich-text expects holes, not empty stacks.
			delete formats[ index ];
		}
	} );
	// Rich text data's fields are getters, which a spread drops.
	const { text, replacements } = record;
	return hasMarker
		? toHTMLString( { value: { text, formats, replacements } } )
		: null;
}

/**
 * Fold attributes from `current` that differ from `previous` only by their
 * `core/note` markers into a copy of `previous`. Adding, moving or removing a
 * note is not an edit to the content, so like `adoptSystemMetadata` this keeps
 * a note's marker out of the diff.
 *
 * Returns `previous` unchanged when no attribute differs only by markers.
 *
 * @param previous Snapshot attributes.
 * @param current  Live attributes.
 * @return Snapshot attributes with note markers adopted.
 */
function adoptNoteMarkers(
	previous: Record< string, any >,
	current: Record< string, any >
): Record< string, any > {
	let adopted = previous;
	for ( const key of Object.keys( current ?? {} ) ) {
		const before = previous?.[ key ];
		const after = current[ key ];
		if ( before === after ) {
			continue;
		}
		const afterText = withoutNoteMarkers( after );
		const beforeText = withoutNoteMarkers( before );
		if ( afterText === null && beforeText === null ) {
			continue;
		}
		if (
			( beforeText ?? String( before ?? '' ) ) !==
			( afterText ?? String( after ?? '' ) )
		) {
			continue;
		}
		if ( adopted === previous ) {
			adopted = { ...previous };
		}
		adopted[ key ] = after;
	}
	return adopted;
}

/**
 * Strip system-managed metadata keys from a `changed` payload destined for
 * the suggestion overlay. The overlay represents user-pending edits; system
 * fields such as `metadata.noteId` must never appear there because they are
 * not part of the user's suggestion and would otherwise leak into the
 * persisted suggestion operations.
 *
 * Drops the `metadata` key entirely when no non-system fields remain.
 *
 * @param changed `delta.changed` from `diffAttributes`.
 * @return Filtered payload safe for the overlay.
 */
function stripSystemMetadata(
	changed: Record< string, any >
): Record< string, any > {
	const meta = changed?.metadata;
	if ( ! meta || typeof meta !== 'object' ) {
		return changed;
	}
	let stripped = meta;
	let touched = false;
	for ( const key of SYSTEM_METADATA_KEYS ) {
		if ( Object.prototype.hasOwnProperty.call( meta, key ) ) {
			if ( ! touched ) {
				stripped = { ...meta };
				touched = true;
			}
			delete stripped[ key ];
		}
	}
	if ( ! touched ) {
		return changed;
	}
	if ( Object.keys( stripped ).length === 0 ) {
		const { metadata: _drop, ...rest } = changed;
		return rest;
	}
	return { ...changed, metadata: stripped };
}

/**
 * Detect whether a delta represents the acceptance of a known suggestion that
 * has been propagated to this client — most often, another peer clicked
 * "Apply suggestion" and the resulting block-attribute change arrived through
 * the sync layer. For each note linked to the block via `metadata.noteId`,
 * the comment's `_wp_suggestion` payload is consulted; when every changed
 * attribute lands on an `after` value declared by one of those payloads, the
 * change is treated as an apply and the interceptor adopts `current` as the
 * new baseline rather than reverting.
 *
 * Without this check the interceptor — running on the suggester's side —
 * reverts the incoming applied attributes, then propagates that revert back
 * through the sync layer, which undoes the apply on the accepter's screen
 * a moment after they clicked.
 *
 * @param coreSelect        Selectors for the core-data store, or `null`
 *                          when the store isn't registered (e.g. unit tests).
 * @param currentAttributes Block attributes after the mutation.
 * @param delta             Output of `diffAttributes`.
 * @param delta.changed     Changed attribute values keyed by attribute.
 * @return True when every changed key matches a suggestion's `after`.
 */
function isAcceptedSuggestionChange(
	coreSelect: any,
	currentAttributes: Record< string, any > | null | undefined,
	delta: { changed: Record< string, any > }
): boolean {
	if ( ! coreSelect?.getEntityRecord ) {
		return false;
	}
	const noteIds = readNoteIds( currentAttributes?.metadata );
	if ( noteIds.length === 0 ) {
		return false;
	}
	const changedKeys = Object.keys( delta.changed );
	if ( changedKeys.length === 0 ) {
		return false;
	}

	const matched = new Set< string >();
	for ( const noteId of noteIds ) {
		const comment = coreSelect.getEntityRecord( 'root', 'comment', noteId );
		const payload = parseSuggestionPayload( comment?.meta?._wp_suggestion );
		if ( ! payload ) {
			continue;
		}
		for ( const op of payload.operations ) {
			if ( op.type !== 'attribute-set' ) {
				continue;
			}
			if (
				! Object.prototype.hasOwnProperty.call(
					delta.changed,
					op.attribute
				)
			) {
				continue;
			}
			if (
				shallowAttributeEquals(
					op.after,
					currentAttributes?.[ op.attribute ]
				)
			) {
				matched.add( op.attribute );
			}
		}
	}

	return changedKeys.every( ( key ) => matched.has( key ) );
}

/**
 * Whether a block that left the live tree was removed by an applied
 * `block-remove` suggestion rather than by the user. A pending-remove marker
 * alone cannot tell the two apart: deleting the struck-through block again
 * produces exactly the state an accepted removal does. The linked note is the
 * confirmation — the provider records the decision on it before it removes
 * the block, and the note reaches collaborators through sync. The decision
 * counts whether or not the post has been saved since (`applied-unsaved`).
 *
 * @param coreSelect Selectors for the core-data store, or `null` when the
 *                   store isn't registered (e.g. unit tests).
 * @param attributes The removed block's last known attributes.
 * @return True when a linked note records its removal as applied.
 */
export function isAppliedRemoval(
	coreSelect: any,
	attributes: Record< string, any > | null | undefined
): boolean {
	if ( ! coreSelect?.getEntityRecord ) {
		return false;
	}
	return readNoteIds( attributes?.metadata ).some( ( noteId ) => {
		const comment = coreSelect.getEntityRecord( 'root', 'comment', noteId );
		// Saved or not: a peer's accept syncs before the post is saved.
		if ( getDecision( getSuggestionStatus( comment ) ) !== APPLIED ) {
			return false;
		}
		const payload = parseSuggestionPayload( comment?.meta?._wp_suggestion );
		return !! payload?.operations.some(
			( op ) => op.type === 'block-remove'
		);
	} );
}

/**
 * Walk the live block-editor tree and capture the parent + index of every
 * block. Used by the removal-detection branch to re-insert a block at its
 * previous position when the live tree drops it.
 *
 * @param blockEditor Block-editor selectors (`registry.select(
 *                    'core/block-editor' )`).
 * @return Tree snapshot.
 */
function captureTreeSnapshot( blockEditor: any ) {
	const blocksByClientId = new Map< string, any >();
	const parentByClientId = new Map< string, string | null >();
	const indexByClientId = new Map< string, number >();

	const walk = ( clientIds: string[], parentClientId: string | null ) => {
		for ( let index = 0; index < clientIds.length; index++ ) {
			const clientId = clientIds[ index ];
			const block = blockEditor.getBlock?.( clientId );
			if ( ! block ) {
				continue;
			}
			blocksByClientId.set( clientId, block );
			parentByClientId.set( clientId, parentClientId );
			indexByClientId.set( clientId, index );
			const childIds = blockEditor.getBlockOrder?.( clientId ) ?? [];
			if ( childIds.length > 0 ) {
				walk( childIds, clientId );
			}
		}
	};
	walk( blockEditor.getBlockOrder?.() ?? [], null );

	return { blocksByClientId, parentByClientId, indexByClientId };
}

/**
 * Whether a marker is a pending insertion the author may edit as part of it:
 * theirs, or one with no recorded author while the author is unresolved.
 * Any other suggested block is suggested content like any other, so edits
 * to it are suggestions.
 *
 * @param suggestion `metadata.suggestion` value.
 * @param authorId   Current author, or null while unresolved; omitted, any
 *                   insertion counts.
 * @return Whether it counts.
 */
function isAuthorsInsertion(
	suggestion: any,
	authorId?: number | string | null
): boolean {
	return (
		suggestion?.type === 'pending-insert' &&
		( authorId === undefined ||
			( authorId === null
				? suggestion.authorId === undefined ||
					suggestion.authorId === null
				: suggestion.authorId !== undefined &&
					suggestion.authorId !== null &&
					String( suggestion.authorId ) === String( authorId ) ) )
	);
}

/**
 * Whether a block is part of a pending block-insertion suggestion: either the
 * block itself carries a `pending-insert` marker, or one of its ancestors
 * does (the children of a suggested-in Group are part of the Group's
 * insertion, not suggestions of their own).
 *
 * Edits inside such a block are part of the insertion — the block has no
 * "before" state to preserve — so callers let them write through to the real
 * attributes instead of opening a separate suggestion. Given an author, only
 * their own insertions count.
 *
 * @param blockEditor Block-editor selectors (anything exposing
 *                    `getBlockAttributes` and `getBlockParents`).
 * @param clientId    Block client ID.
 * @param authorId    Current author, when edits by others matter.
 * @return True when the block or an ancestor is a pending insert.
 */
function isPartOfPendingInsertion(
	blockEditor: any,
	clientId: string,
	authorId?: number | string | null
): boolean {
	if ( ! blockEditor ) {
		return false;
	}
	const counts = ( id: string ) =>
		isAuthorsInsertion(
			blockEditor.getBlockAttributes?.( id )?.metadata?.suggestion,
			authorId
		);
	if ( counts( clientId ) ) {
		return true;
	}
	const parents = blockEditor.getBlockParents?.( clientId ) ?? [];
	return parents.some( counts );
}

/**
 * Whether a block sat inside a pending insertion in a tree snapshot: one of
 * its recorded ancestors carried a `pending-insert` marker. Answers for blocks
 * the live store no longer has, so removals can be judged by where they were.
 *
 * @param tree     Tree snapshot from `captureTreeSnapshot`.
 * @param clientId Block client ID.
 * @param authorId Current author, when only their insertions count.
 * @return True when a recorded ancestor is a pending insert.
 */
function wasInsidePendingInsertion(
	tree: ReturnType< typeof captureTreeSnapshot >,
	clientId: string,
	authorId?: number | string | null
): boolean {
	let parentId = tree.parentByClientId.get( clientId ) ?? null;
	while ( parentId !== null ) {
		if (
			isAuthorsInsertion(
				tree.blocksByClientId.get( parentId )?.attributes?.metadata
					?.suggestion,
				authorId
			)
		) {
			return true;
		}
		parentId = tree.parentByClientId.get( parentId ) ?? null;
	}
	return false;
}

/**
 * Whether a block that is new this fire only carries blocks that already
 * existed into a container of the kind they left. Indenting a list item does
 * this: it creates a nested list and moves the item into it in one update
 * (#73411). The list has nothing of its own to propose, so it is not an
 * insertion; the items it carries are moves.
 *
 * @param block New block, with its inner blocks.
 * @param tree  Previous-tick tree snapshot.
 * @return True when every child existed and left a parent of the same type.
 */
function isMoveCarrier(
	block: any,
	tree: ReturnType< typeof captureTreeSnapshot >
): boolean {
	const children = block?.innerBlocks ?? [];
	return (
		children.length > 0 &&
		children.every( ( child: any ) => {
			const oldParent = tree.parentByClientId.get( child.clientId );
			return (
				!! oldParent &&
				tree.blocksByClientId.get( oldParent )?.name === block.name
			);
		} )
	);
}

/**
 * Whether a block gone from the live tree was only emptied by its children
 * moving out to a container of the same type. Outdenting the last item of a
 * nested list does this: the item moves up a level and the empty nested list
 * is removed in the same update. The list goes with the move rather than
 * being proposed as a removal of its own.
 *
 * @param clientId    Removed block client ID.
 * @param tree        Previous-tick tree snapshot.
 * @param blockEditor Block-editor selectors.
 * @return True when every child is live in a parent of the same type.
 */
function isDissolvedByMove(
	clientId: string,
	tree: ReturnType< typeof captureTreeSnapshot >,
	blockEditor: any
): boolean {
	const block = tree.blocksByClientId.get( clientId );
	const children = block?.innerBlocks ?? [];
	return (
		children.length > 0 &&
		! block.attributes?.metadata?.suggestion &&
		children.every( ( child: any ) => {
			const newParent = blockEditor.getBlockRootClientId?.(
				child.clientId
			);
			return (
				!! newParent &&
				blockEditor.getBlockName?.( newParent ) === block.name
			);
		} )
	);
}

/**
 * A removed subtree without the descendants that are still live elsewhere,
 * for re-inserting as a pending removal. Re-inserting a block that moved out
 * would put a second copy of it, with the same client ID, in the tree.
 *
 * @param block Removed block from the previous-tick snapshot.
 * @param live  Live client IDs.
 * @return The block, pruned when needed.
 */
function withoutLiveDescendants( block: any, live: Set< unknown > ): any {
	const innerBlocks = ( block.innerBlocks ?? [] )
		.filter( ( child: any ) => ! live.has( child.clientId ) )
		.map( ( child: any ) => withoutLiveDescendants( child, live ) );
	const unchanged =
		innerBlocks.length === ( block.innerBlocks ?? [] ).length &&
		innerBlocks.every(
			( child: any, i: number ) => child === block.innerBlocks[ i ]
		);
	return unchanged ? block : { ...block, innerBlocks };
}

/*
 * Blocks that are, or sit inside, a pending insertion, cached per block tree
 * version. The per-block overlay HOC asks this for every block on every store
 * update; walking each block's parents there cost more than all the other
 * suggest-mode work on a keystroke.
 */
const pendingInsertionsByVersion = new WeakMap< object, Set< string > >();

/**
 * `isPartOfPendingInsertion`, answered from a set built once per block tree
 * version.
 *
 * @param blockEditor Block-editor selectors.
 * @param clientId    Block client ID.
 * @param authorId    Current author, when edits by others matter.
 * @return True when the block or an ancestor is a pending insert.
 */
function isPartOfPendingInsertionCached(
	blockEditor: any,
	clientId: string,
	authorId?: number | string | null
): boolean {
	const version = getBlockTreeVersion( blockEditor );
	if ( ! version ) {
		return isPartOfPendingInsertion( blockEditor, clientId, authorId );
	}
	let pending = pendingInsertionsByVersion.get( version );
	if ( ! pending ) {
		pending = new Set();
		for ( const id of blockEditor.getClientIdsWithDescendants?.() ?? [] ) {
			if (
				blockEditor.getBlockAttributes( id )?.metadata?.suggestion
					?.type === 'pending-insert'
			) {
				pending.add( id );
				for ( const descendant of blockEditor.getClientIdsOfDescendants?.(
					id
				) ?? [] ) {
					pending.add( descendant );
				}
			}
		}
		pendingInsertionsByVersion.set( version, pending );
	}
	if ( ! pending.has( clientId ) ) {
		return false;
	}
	// Rare: a block inside an insertion. Whose it is takes the walk.
	return authorId === undefined
		? true
		: isPartOfPendingInsertion( blockEditor, clientId, authorId );
}

/**
 * Monotonic counter behind `nextSuggestionGroupId`. Module scope so two
 * interceptor sessions in the same page never mint the same id.
 */
let suggestionGroupCounter = 0;

/**
 * Mint an id shared by the halves of one replacement. It only has to be
 * unique among the suggestions pending on a post, and it is written into
 * post content (`metadata.suggestion.groupId`) and into the note payload,
 * so it is kept short and free of characters that need escaping.
 *
 * @return Group id.
 */
function nextSuggestionGroupId(): string {
	suggestionGroupCounter += 1;
	return `sg-${ Date.now().toString( 36 ) }-${ suggestionGroupCounter }`;
}

/**
 * Pair the insertions and removals captured in a single subscribe fire.
 *
 * `replaceBlocks` — what the block switcher, "Group", and paste-over-selection
 * all dispatch — lands as one store update in which a block disappears and
 * another appears in its place. Diffed independently those are two unrelated
 * suggestions, and resolving one without the other leaves either a duplicate
 * block or a hole. Insertions and removals that landed in the SAME parent
 * during the same fire are the two halves of one replacement, so they get a
 * shared group id.
 *
 * Pairing is deliberately per-parent: a transform of three paragraphs into one
 * quote (3 removals, 1 insertion) is one group, while an unrelated removal in
 * a different container stays its own suggestion.
 *
 * @param insertions       New top-level blocks captured this fire.
 * @param removedTopIds    Top-level removed clientIds.
 * @param parentByClientId Previous-tick parents.
 * @return Group id per participating clientId. Empty when the fire held only
 * insertions or only removals.
 */
function pairReplacedBlocks(
	insertions: Array< { clientId: string; parentClientId: string | null } >,
	removedTopIds: string[],
	parentByClientId: Map< string, string | null >
): Map< string, string > {
	const groupIds = new Map< string, string >();
	if ( insertions.length === 0 || removedTopIds.length === 0 ) {
		return groupIds;
	}

	const insertedByParent = new Map< string | null, string[] >();
	for ( const insertion of insertions ) {
		const parent = insertion.parentClientId ?? null;
		if ( ! insertedByParent.has( parent ) ) {
			insertedByParent.set( parent, [] );
		}
		insertedByParent.get( parent )!.push( insertion.clientId );
	}

	const removedByParent = new Map< string | null, string[] >();
	for ( const clientId of removedTopIds ) {
		const parent = parentByClientId.get( clientId ) ?? null;
		if ( ! removedByParent.has( parent ) ) {
			removedByParent.set( parent, [] );
		}
		removedByParent.get( parent )!.push( clientId );
	}

	for ( const [ parent, insertedIds ] of insertedByParent ) {
		const removedIds = removedByParent.get( parent );
		if ( ! removedIds ) {
			continue;
		}
		const groupId = nextSuggestionGroupId();
		for ( const clientId of [ ...insertedIds, ...removedIds ] ) {
			groupIds.set( clientId, groupId );
		}
	}

	return groupIds;
}

/**
 * Filter a list of removed clientIds down to the topmost ancestors — the
 * parents whose subtree contains the rest. Re-inserting a top-level removed
 * block restores its descendants automatically; re-inserting both a parent
 * and its child would duplicate the child.
 *
 * @param removedIds       All clientIds missing from the live tree.
 * @param parentByClientId Snapshot parents.
 * @return Top-level removed clientIds.
 */
function topLevelRemoved(
	removedIds: string[],
	parentByClientId: Map< string, string | null >
): string[] {
	const removedSet = new Set( removedIds );
	return removedIds.filter( ( id ) => {
		const parent = parentByClientId.get( id );
		return parent === null || ! removedSet.has( parent as string );
	} );
}

/**
 * Length of the longest common subsequence of two arrays of clientIds (the
 * elements of the result appear in the same relative order in both inputs).
 * Used by the move-detection heuristic: blocks NOT in the LCS of their
 * parent's old vs new sibling order are the ones that actually moved;
 * blocks in the LCS just had their index shift as a side-effect.
 *
 * @param a First array.
 * @param b Second array.
 * @return The LCS as a set for O(1) membership checks.
 */
function lcsClientIds( a: string[], b: string[] ): Set< string > {
	const m = a.length;
	const n = b.length;
	if ( m === 0 || n === 0 ) {
		return new Set();
	}
	const dp = Array.from( { length: m + 1 }, () =>
		new Array( n + 1 ).fill( 0 )
	);
	for ( let i = 1; i <= m; i++ ) {
		for ( let j = 1; j <= n; j++ ) {
			dp[ i ][ j ] =
				a[ i - 1 ] === b[ j - 1 ]
					? dp[ i - 1 ][ j - 1 ] + 1
					: Math.max( dp[ i - 1 ][ j ], dp[ i ][ j - 1 ] );
		}
	}
	const result = new Set< string >();
	let i = m;
	let j = n;
	while ( i > 0 && j > 0 ) {
		if ( a[ i - 1 ] === b[ j - 1 ] ) {
			result.add( a[ i - 1 ] );
			i--;
			j--;
		} else if ( dp[ i - 1 ][ j ] > dp[ i ][ j - 1 ] ) {
			i--;
		} else {
			j--;
		}
	}
	return result;
}

/**
 * Resolve which siblings stayed put when a parent's order changed.
 *
 * Order-diffing alone cannot attribute an adjacent swap: after moving B
 * above A, "B moved up" and "A moved down" describe the same before/after
 * orders, and the LCS tie-break can pick either reading. A user-initiated
 * move keeps the moved block(s) selected (`moveBlocksUp` / `moveBlocksDown`
 * / drag-and-drop all act on the selection), so prefer the reading in which
 * the selected blocks are the movers: when removing them from both orders
 * leaves identical sequences, the selection fully explains the reorder and
 * everything else is stable. A selected block that kept its position among
 * the candidates didn't move and stays stable too. When the selection does
 * not explain the reorder (programmatic reorders, no selection), fall back
 * to the LCS heuristic.
 *
 * @param oldSiblings Candidate ids in previous-tick order.
 * @param newSiblings Candidate ids in live order.
 * @param selectedIds Currently selected block client ids.
 * @return Ids of siblings that did NOT move.
 */
function stableSiblingSet(
	oldSiblings: string[],
	newSiblings: string[],
	selectedIds: Set< string >
): Set< string > {
	if ( selectedIds?.size > 0 ) {
		const isSelected = ( id: string ) => selectedIds.has( id );
		if ( oldSiblings.some( isSelected ) ) {
			const oldRest = oldSiblings.filter( ( id ) => ! isSelected( id ) );
			const newRest = newSiblings.filter( ( id ) => ! isSelected( id ) );
			const restUnchanged =
				oldRest.length === newRest.length &&
				oldRest.every( ( id, i ) => id === newRest[ i ] );
			if ( restUnchanged ) {
				const stable = new Set( oldRest );
				for ( let i = 0; i < newSiblings.length; i++ ) {
					const id = newSiblings[ i ];
					if ( isSelected( id ) && oldSiblings[ i ] === id ) {
						stable.add( id );
					}
				}
				return stable;
			}
		}
	}
	return lcsClientIds( oldSiblings, newSiblings );
}

/**
 * Detect blocks that moved between two ticks of the live tree. A block has
 * "moved" when its parent changed (cross-parent move) or, within the same
 * parent, its position falls outside the stable set of the parent's old vs
 * new sibling order (see `stableSiblingSet`: selection-first, LCS fallback).
 * The stable set prevents tagging blocks whose index just shifted as a
 * side-effect of another block moving past them.
 *
 * Blocks that are new (not in the previous-tick tree) or removed (in the
 * previous-tick tree but not live) are handled by the insertion / removal
 * branches; this function ignores both.
 *
 * @param liveClientIds Live tree client ids.
 * @param tree          Previous-tick tree snapshot from
 *                      `captureTreeSnapshot`.
 * @param blockEditor   Block-editor selectors.
 * @return One entry per moved block, with from/to anchors.
 */
function detectMovedBlocks(
	liveClientIds: string[],
	tree: ReturnType< typeof captureTreeSnapshot >,
	blockEditor: any
) {
	const movedRaw: Array< {
		clientId: string;
		oldParent: string | null;
		newParent: string | null;
	} > = [];

	const candidatesByNewParent = new Map< string | null, string[] >();
	for ( const clientId of liveClientIds ) {
		if ( ! tree.parentByClientId.has( clientId ) ) {
			continue; // new block — handled elsewhere
		}
		const oldParent = tree.parentByClientId.get( clientId )!;
		const newParent =
			blockEditor.getBlockRootClientId?.( clientId ) || null;
		if ( oldParent !== newParent ) {
			movedRaw.push( { clientId, oldParent, newParent } );
			continue;
		}
		if ( ! candidatesByNewParent.has( newParent ) ) {
			candidatesByNewParent.set( newParent, [] );
		}
		candidatesByNewParent.get( newParent )!.push( clientId );
	}

	const selectedIds = new Set< string >(
		blockEditor.getSelectedBlockClientIds?.() ?? []
	);

	for ( const [ parent, candidates ] of candidatesByNewParent ) {
		const oldSiblings = candidates
			.slice()
			.sort(
				( a, b ) =>
					( tree.indexByClientId.get( a ) ?? 0 ) -
					( tree.indexByClientId.get( b ) ?? 0 )
			);
		// Every candidate is a live child of `parent`, so the live order
		// filtered to the candidates is their new order. Sorting by
		// `indexOf` instead was quadratic in the sibling count, and this
		// runs on every keystroke.
		const candidateSet = new Set( candidates );
		const newSiblings: string[] = (
			blockEditor.getBlockOrder?.( parent ?? undefined ) ?? []
		).filter( ( id: string ) => candidateSet.has( id ) );
		const samePosition =
			oldSiblings.length === newSiblings.length &&
			oldSiblings.every( ( id, i ) => id === newSiblings[ i ] );
		if ( samePosition ) {
			continue;
		}
		const stable = stableSiblingSet(
			oldSiblings,
			newSiblings,
			selectedIds
		);
		for ( const clientId of newSiblings ) {
			if ( ! stable.has( clientId ) ) {
				movedRaw.push( {
					clientId,
					oldParent: parent,
					newParent: parent,
				} );
			}
		}
	}

	if ( movedRaw.length === 0 ) {
		return [];
	}

	// Reconstruct the previous-tick sibling order per parent so we can
	// compute fromAnchorClientId. Building this lazily keeps the no-move
	// path zero-cost.
	const oldOrderByParent = new Map< string | null, string[] >();
	const oldOrderFor = ( oldParent: string | null ) => {
		if ( oldOrderByParent.has( oldParent ) ) {
			return oldOrderByParent.get( oldParent )!;
		}
		const ids: string[] = [];
		for ( const [ id, parent ] of tree.parentByClientId ) {
			if ( parent === oldParent ) {
				ids.push( id );
			}
		}
		ids.sort(
			( a, b ) =>
				( tree.indexByClientId.get( a ) ?? 0 ) -
				( tree.indexByClientId.get( b ) ?? 0 )
		);
		oldOrderByParent.set( oldParent, ids );
		return ids;
	};

	return movedRaw.map( ( { clientId, oldParent, newParent } ) => {
		const oldIndex = tree.indexByClientId.get( clientId ) ?? 0;
		const oldSiblingOrder = oldOrderFor( oldParent );
		const fromAnchorClientId =
			oldIndex > 0 ? oldSiblingOrder[ oldIndex - 1 ] : null;
		const newSiblingOrder =
			blockEditor.getBlockOrder?.( newParent ?? undefined ) ?? [];
		const newIndex = newSiblingOrder.indexOf( clientId );
		const toAnchorClientId =
			newIndex > 0 ? newSiblingOrder[ newIndex - 1 ] : null;
		return {
			clientId,
			fromParentClientId: oldParent,
			fromAnchorClientId,
			fromIndex: oldIndex,
			/*
			 * Whether the block changed parents. Recorded as a plain boolean
			 * because client IDs are session-local and never reach the
			 * server: `fromParentClientId` alone only tells the front end
			 * whether the origin was the root, so a move between two
			 * different nested parents is indistinguishable from a reorder
			 * inside one. Applying `fromIndex` in that case drops the block
			 * at an offset of a parent it never belonged to, so the renderer
			 * needs to be told to leave it alone.
			 */
			crossedParents: oldParent !== newParent,
			toParentClientId: newParent,
			toAnchorClientId,
		};
	} );
}

/**
 * Invisible component that catches block-attribute mutations dispatched
 * directly to the block-editor store while the editor is in Suggest intent.
 *
 * The `editor.BlockEdit` HOC already intercepts `setAttributes` calls that
 * blocks make through their own props. But some Gutenberg paths bypass that
 * prop chain — most notably the block-switcher's variation picker, which
 * calls `updateBlockAttributes( clientId, { level } )` directly to swap a
 * heading from H2 → H3. Without this interceptor those mutations would land
 * in the post unmodified, defeating Suggest mode.
 *
 * Strategy: snapshot every block's attributes when Suggest intent activates,
 * then on every block-editor state change diff the live tree against the
 * snapshot. Any block whose attributes drift from the snapshot has its
 * change re-routed into the block's `metadata.suggestion.after` proposal and
 * the live attributes restored to the snapshot. New blocks (no snapshot entry) are tracked but not intercepted —
 * inserting a block in Suggest mode is currently a real edit, not a
 * suggestion. Removed blocks are dropped from the snapshot.
 *
 * @return {null} Renders nothing.
 */
export default function SuggestionStoreInterceptor() {
	const {
		recordStructuralCapture,
		getStructuralCaptures,
		clearStructuralCapture,
		consumeInterceptorBypass,
		hasInterceptorBypass,
		markDeferredInsertion,
		unmarkDeferredInsertion,
		isDeferredInsertion,
		clearDeferredInsertions,
		consumeUndoRedoAdoption,
		requestContentSuggestion,
		noteHistoryCapture,
	} = useSuggestionSession();
	const registry = useRegistry();

	const isSuggestMode = useSelect(
		( select ) =>
			// `getEditorIntent` is private while Suggest mode is experimental.
			unlock( select( STORE_NAME ) ).getEditorIntent() ===
			EDITOR_INTENT_SUGGEST,
		[]
	);

	// Stored on every marker written, to attribute it and to tint the canvas
	// preview with the suggester's avatar color. A marker with no author is
	// nobody's and is never saved, so a session that started before the user
	// resolved starts over once the id is known.
	const currentUserId = useSelect(
		( select ) =>
			( select( coreStore ) as any )?.getCurrentUser?.()?.id ?? null,
		[]
	);

	// Read from inside the subscribe callback, which must always call the
	// latest session value without resubscribing when it changes.
	const onRecordStructuralCapture = useEvent( recordStructuralCapture );
	const onGetStructuralCaptures = useEvent( getStructuralCaptures );
	const onClearStructuralCapture = useEvent( clearStructuralCapture );
	const onConsumeInterceptorBypass = useEvent( consumeInterceptorBypass );
	const onConsumeUndoRedoAdoption = useEvent( consumeUndoRedoAdoption );
	const onRequestContentSuggestion = useEvent( requestContentSuggestion );

	// The deferred-insertion callbacks are identity-stable (`useCallback`
	// with no dependencies in the overlay provider), so unlike the values
	// above they can be closed over by the effect directly — listing them in
	// its dependency array never re-subscribes in practice.

	useEffect( () => {
		if ( ! isSuggestMode ) {
			return undefined;
		}

		const blockEditor = registry.select( BLOCK_EDITOR_STORE_NAME );
		const blockEditorDispatch = registry.dispatch(
			BLOCK_EDITOR_STORE_NAME
		);
		if ( ! blockEditor || ! blockEditorDispatch ) {
			return undefined;
		}

		// `coreStore` may be unregistered in unit tests; the helper that
		// reads suggestion comments handles a `null` selector defensively.
		const coreSelect = registry.select( coreStore );

		// A block deferred in a previous Suggest session is seeded into the
		// snapshot below like any other pre-existing block, so stale entries
		// must not survive into this session.
		clearDeferredInsertions();

		// Snapshot of every block's attributes at the moment Suggest mode
		// activated. New blocks added during the session are slotted in as
		// they appear; mutations on existing blocks are reverted + overlaid.
		const snapshot = new Map();
		const seedClientIds = blockEditor.getClientIdsWithDescendants?.() ?? [];
		for ( const clientId of seedClientIds ) {
			snapshot.set(
				clientId,
				blockEditor.getBlockAttributes( clientId )
			);
		}

		// Tree snapshot from the previous tick. Used by the removal-
		// detection branch to recover a block's parent + index + content
		// after the block-editor store has dropped it. Refreshed at the end
		// of every fire so the next fire can compare against the most
		// recently-stable state.
		let tree = captureTreeSnapshot( blockEditor );

		/*
		 * Set true while the interceptor dispatches its own writes (reverts,
		 * marker writes, re-inserts). Subscriber notification is synchronous,
		 * so without this the loop would re-enter itself against
		 * half-processed state. This flag is ONLY a reentrancy gate — echo
		 * *recognition* for attribute reverts is owned by the identity-token
		 * guard below, which also catches echoes that arrive after the flag
		 * window has closed (batched or deferred dispatches).
		 */
		let isDispatchingOwnWrite = false;

		/*
		 * Identity tokens for the attribute-revert loop: before dispatching a
		 * revert the loop records exactly what that revert will make true;
		 * a later fire whose block matches a pending token is the revert's
		 * own echo and is skipped (consuming the token). See revert-guard.js
		 * for the value-matching caveat and the bounded FIFO queue.
		 */
		const revertGuard = createRevertGuard( shallowAttributeEquals );

		/*
		 * Whether the live tree drifted from the capture baseline: a block
		 * appeared, disappeared, or changed attribute identity. Used to gate
		 * undo/redo adoption below — a selection-only store update must not
		 * consume an armed adoption token. Same-parent reorders always come
		 * with a marker (metadata) change in the undo cases this guards, so
		 * membership + identity is a sufficient drift signal.
		 */
		const hasBaselineDrift = () => {
			const liveClientIds =
				blockEditor.getClientIdsWithDescendants?.() ?? [];
			// Deferred empty placeholders are intentionally unsnapshotted;
			// their presence is not drift.
			let tracked = 0;
			for ( const clientId of liveClientIds ) {
				if ( isDeferredInsertion( clientId ) ) {
					continue;
				}
				tracked++;
				const previous = snapshot.get( clientId );
				if (
					previous === undefined ||
					previous !== blockEditor.getBlockAttributes( clientId )
				) {
					return true;
				}
			}
			return tracked !== snapshot.size;
		};

		/*
		 * Adopt the live tree as the new capture baseline: re-seed the
		 * attribute snapshot and the tree snapshot from current state. Used
		 * when an undo/redo lands — the resulting state is the user's
		 * explicit target, not an edit to capture. A block whose snapshot
		 * carried a `pending-insert` marker and is back to an unmodified
		 * default block was a suggested insertion the undo emptied out:
		 * re-defer it so typing into it re-registers the insertion instead
		 * of writing through as a plain edit.
		 */
		const adoptLiveTreeAsBaseline = () => {
			const liveClientIds =
				blockEditor.getClientIdsWithDescendants?.() ?? [];
			const live = new Set( liveClientIds );
			for ( const clientId of [ ...snapshot.keys() ] ) {
				if ( ! live.has( clientId ) ) {
					snapshot.delete( clientId );
					onClearStructuralCapture( clientId );
				}
			}
			for ( const clientId of liveClientIds ) {
				if ( isDeferredInsertion( clientId ) ) {
					continue;
				}
				const previous = snapshot.get( clientId );
				const block = blockEditor.getBlock?.( clientId );
				if (
					previous?.metadata?.suggestion?.type === 'pending-insert' &&
					block &&
					isUnmodifiedDefaultBlock( block )
				) {
					snapshot.delete( clientId );
					markDeferredInsertion( clientId );
					continue;
				}
				snapshot.set(
					clientId,
					blockEditor.getBlockAttributes( clientId )
				);
			}
			tree = captureTreeSnapshot( blockEditor );
		};

		/*
		 * Content that did not come from this user replaces the whole block
		 * tree through `resetBlocks`: the sync manager applying another
		 * session's changes, a revision restore, a refetch. Every block in the
		 * replacement carries a fresh clientId, so the diff below would read
		 * the arriving document as "the local user inserted all of this" and
		 * the previous document as "the local user removed all of that" —
		 * duplicating the post in the canvas and opening a note per block.
		 *
		 * `resetBlocks` is the reliable signal because no editing action
		 * dispatches it: in the post editor it is reached only from
		 * `useBlockSync`, which calls it when the controlling entity hands
		 * down a new value (and with `[]` on unmount), plus `synchronizeTemplate`,
		 * which is a template resync rather than a content edit. The wrap is
		 * on this editor's own block-editor store, which no other editor
		 * shares; the original is restored on cleanup.
		 *
		 * Subscribers fire synchronously from within the dispatch, so the flag
		 * is read by the very fire the reset triggers and needs no token
		 * bookkeeping.
		 */
		let isExternalReset = false;
		const originalResetBlocks = blockEditorDispatch.resetBlocks;
		if ( originalResetBlocks ) {
			blockEditorDispatch.resetBlocks = ( ...args ) => {
				isExternalReset = true;
				try {
					return originalResetBlocks( ...args );
				} finally {
					isExternalReset = false;
				}
			};
		}

		/*
		 * The block tree version the last diffing pass saw.
		 * `registry.subscribe` fires for every change in every store
		 * (selection, notices, entity records), but an attribute or structure
		 * change anywhere, controlled inner blocks included, produces a new
		 * version, so an unchanged one has nothing to capture and the
		 * full-tree walks below can be skipped. Not while a bypass is
		 * pending: the walk is also what consumes a bypass whose write turned
		 * out to be a no-op, and a stranded one would let the block's next
		 * real edit through uncaptured.
		 */
		let lastSeenVersion: object | null = null;

		/*
		 * Dispatch a reject plan as the interceptor's own write: off the undo
		 * stack, with the subscriber gated by the caller. Bypass steps are
		 * skipped, since the gate already keeps these writes from being
		 * captured, and the snapshot follows the blocks the plan adds or
		 * removes so the next fire does not read them as user edits.
		 */
		const runOwnPlanSteps = ( plan: {
			steps: PlanStep[];
			batched: PlanStep[];
		} ) => {
			const markOwn =
				blockEditorDispatch.__unstableMarkNextChangeAsNotPersistent;
			for ( const step of [ ...plan.steps, ...plan.batched ] ) {
				switch ( step.step ) {
					case 'updateBlockAttributes':
						markOwn();
						blockEditorDispatch.updateBlockAttributes(
							step.clientId,
							step.attributes
						);
						break;
					case 'removeBlock':
						markOwn();
						blockEditorDispatch.removeBlock( step.clientId, false );
						snapshot.delete( step.clientId );
						break;
					case 'insertBlock':
						markOwn();
						blockEditorDispatch.insertBlock(
							step.block,
							step.index,
							step.rootClientId,
							step.updateSelection
						);
						snapshot.set(
							step.block.clientId,
							blockEditor.getBlockAttributes(
								step.block.clientId
							)
						);
						break;
					case 'moveBlockToPosition':
						markOwn();
						blockEditorDispatch.moveBlockToPosition(
							step.clientId,
							step.fromRootClientId,
							step.toRootClientId,
							step.index
						);
						break;
				}
			}
		};

		const unsubscribe = registry.subscribe( () => {
			if ( isDispatchingOwnWrite ) {
				return;
			}

			// Externally-supplied content (see above): adopt it as the new
			// capture baseline rather than diffing it as user intent.
			if ( isExternalReset ) {
				/*
				 * An undo/redo lands here too: in the post editor it is
				 * applied as a `resetBlocks`, so this branch — not the
				 * drift branch below — is where the guard's armed adoption
				 * token comes due. Consume it, because a token left armed
				 * stays live for UNDO_ADOPTION_TTL_MS and the user's next
				 * keystroke would spend it, adopting that edit as baseline
				 * instead of capturing it as a suggestion. Resets that are
				 * not an undo have no token armed, so this is a no-op for
				 * them.
				 */
				onConsumeUndoRedoAdoption();
				adoptLiveTreeAsBaseline();
				return;
			}

			const version = getBlockTreeVersion( blockEditor );
			if (
				version &&
				version === lastSeenVersion &&
				! hasInterceptorBypass()
			) {
				return;
			}
			lastSeenVersion = version;

			/*
			 * An armed undo/redo landing: adopt the resulting state wholesale
			 * instead of diffing it — capturing an undo as a fresh suggestion
			 * (or reverting it) would defeat the user's intent. Drift is
			 * checked first so unrelated fires (selection changes) don't
			 * consume the token before the entity → block sync arrives.
			 */
			if ( hasBaselineDrift() && onConsumeUndoRedoAdoption() ) {
				adoptLiveTreeAsBaseline();
				return;
			}

			const liveClientIds =
				blockEditor.getClientIdsWithDescendants?.() ?? [];
			const live = new Set( liveClientIds );

			/*
			 * Only the post's own blocks are captured. A block another entity
			 * owns (the children of a synced pattern, a template part or a
			 * navigation menu, or the template around Post Content) is saved
			 * outside the post, where a marker would never be processed, and
			 * its controlling block replaces it wholesale whenever that entity
			 * changes. Such a block is adopted as it is.
			 */
			const ownership = createPostOwnershipCheck( registry );
			// A parent that has just left the tree is judged by its nearest
			// surviving ancestor.
			const ownsChildrenOf = ( parentClientId: string | null ) => {
				let parent = parentClientId;
				while ( parent && ! live.has( parent ) ) {
					parent = tree.parentByClientId.get( parent ) ?? null;
				}
				return ownership.ownsChildrenOf( parent );
			};

			/*
			 * Insertions captured during this fire. A `replaceBlocks` shows up
			 * as an insertion here and as a removal further down, and the
			 * removal is only known once this loop has finished — so the
			 * insertions are recorded as they are captured and re-stamped with
			 * a group id below if a removal turns up to pair them with.
			 */
			const insertionsThisFire = [];

			/*
			 * Blocks that took an attribute proposal during this fire. A
			 * deletion across blocks rewrites the first block and removes the
			 * ones after it in one update; the removals are only known
			 * further down, where the proposal is grouped with them.
			 */
			const proposalsThisFire: string[] = [];

			const settleInsertedBlock = (
				clientId: string,
				attributes: Record< string, any >,
				clientIds: string[]
			) =>
				settleInsertedAttributes( attributes, currentUserId, () => {
					const ids = new Set< string >();
					for ( const otherId of clientIds ) {
						if ( otherId === clientId ) {
							continue;
						}
						for ( const id of readNoteIds(
							blockEditor.getBlockAttributes( otherId )?.metadata
						) ) {
							ids.add( String( id ) );
						}
					}
					return ids;
				} );

			/*
			 * Adopt a new block that proposes nothing of its own: a block
			 * inside a pending insertion, or a list indent's nested list. A
			 * list indent clones the source list for the nested one, so the
			 * clone arrives with the source's marker and note link: a second
			 * anchor for the same note, which loses the source's summary and
			 * leaves a decision that can't resolve (#73411). The inherited
			 * suggestion state is dropped before the block is adopted.
			 */
			const adoptInheritedBlock = (
				clientId: string,
				attributes: Record< string, any >
			) => {
				const settled = settleInsertedBlock(
					clientId,
					attributes,
					liveClientIds
				);
				const { suggestion, ...metadata } =
					settled.metadata ?? attributes?.metadata ?? {};
				if ( suggestion || Object.keys( settled ).length > 0 ) {
					isDispatchingOwnWrite = true;
					try {
						blockEditorDispatch.__unstableMarkNextChangeAsNotPersistent();
						blockEditorDispatch.updateBlockAttributes( clientId, {
							...settled,
							metadata: Object.keys( metadata ).length
								? metadata
								: undefined,
						} );
					} finally {
						isDispatchingOwnWrite = false;
					}
				}
				snapshot.set(
					clientId,
					blockEditor.getBlockAttributes( clientId )
				);
				unmarkDeferredInsertion( clientId );
			};

			/*
			 * Blocks whose content change was declined this fire. A split
			 * dispatches the head's truncation and the new tail block
			 * together, and the head is visited first (document order), so
			 * a tail that follows a declined head is removed again rather
			 * than captured as an insertion.
			 */
			const declinedSplitHeads = new Set< string >();

			for ( const clientId of liveClientIds ) {
				let previous = snapshot.get( clientId );
				const current = blockEditor.getBlockAttributes( clientId );

				// Apply-suggestion flow: the provider opts the next mutation
				// out of interception so the applied attributes land on the
				// live block. Adopt `current` as the new baseline so the
				// next user edit diffs against the post-apply state.
				if ( onConsumeInterceptorBypass( clientId ) ) {
					snapshot.set( clientId, current );
					continue;
				}

				if ( ! ownership.owns( clientId ) ) {
					snapshot.set( clientId, current );
					continue;
				}

				/*
				 * A late-arriving echo of one of our own reverts (the dispatch
				 * was batched or deferred past the reentrancy gate): the block
				 * is back at the values the revert restored. Consume the token
				 * and skip — diffing would be a no-op, and processing it as a
				 * user edit would be wrong. Note the value-matching caveat in
				 * revert-guard.js: a legitimate edit that restores exactly the
				 * same values is indistinguishable from the echo.
				 */
				if ( revertGuard.isEcho( clientId, current ) ) {
					continue;
				}

				if ( previous === undefined ) {
					// New block (inserted after Suggest mode activated):
					// route through the apply-and-tag flow. The block stays
					// in the live tree; auto-save persists a `block-insert-
					// after` op against the previous-tick tree snapshot.
					// Apply later just clears the marker (the block is
					// already there); Reject runs `removeBlock` to undo.
					//
					// Skip descendants of another new block — a Group with
					// nested children fires multiple new-block entries in a
					// single tick, but only the top-level Group is the
					// suggested insertion. The previous-tick tree is the
					// reference because the active `snapshot` map is being
					// built up in parents-first iteration order, so its
					// presence wouldn't distinguish "pre-existing" from
					// "already-processed-new-block" parents.
					const block = blockEditor.getBlock?.( clientId );
					const parentClientId =
						blockEditor.getBlockRootClientId?.( clientId ) || null;

					// A block added inside a pending insertion is part of
					// that insertion: accepting or rejecting the insertion
					// decides it too, so it gets no marker or note of its
					// own. Checked before the empty-placeholder deferral so
					// an empty child is adopted right away.
					if (
						parentClientId !== null &&
						isPartOfPendingInsertion(
							blockEditor,
							parentClientId,
							currentUserId
						)
					) {
						adoptInheritedBlock( clientId, current );
						continue;
					}

					// A container created only to carry existing blocks (a
					// list-item indent's nested list) is not proposed
					// content; the move branch captures what it carries.
					if ( isMoveCarrier( block, tree ) ) {
						adoptInheritedBlock( clientId, current );
						continue;
					}

					const previousSibling =
						blockEditor.getPreviousBlockClientId?.( clientId );
					if (
						previousSibling &&
						declinedSplitHeads.has( previousSibling )
					) {
						isDispatchingOwnWrite = true;
						try {
							blockEditorDispatch.__unstableMarkNextChangeAsNotPersistent();
							blockEditorDispatch.removeBlock( clientId, false );
							blockEditorDispatch.selectBlock(
								previousSibling,
								-1
							);
						} finally {
							isDispatchingOwnWrite = false;
						}
						continue;
					}

					// Defer empty placeholder blocks. Clicking the default
					// block appender (or the empty canvas below the last
					// block) inserts an unmodified default paragraph, but an
					// empty block the user hasn't put anything into is not a
					// suggestion yet. Skip WITHOUT recording a snapshot so the
					// next fire — once the block has content — re-enters this
					// branch and registers the insertion. The deferral is
					// published so the overlay HOC (and the inline suggestion
					// keyboards) route the block's first edit through to the
					// real attributes instead of opening a separate
					// suggestion for it.
					if ( block && isUnmodifiedDefaultBlock( block ) ) {
						markDeferredInsertion( clientId );
						continue;
					}

					snapshot.set( clientId, current );
					unmarkDeferredInsertion( clientId );
					const parentExisted =
						parentClientId === null ||
						tree.blocksByClientId.has( parentClientId );
					if ( ! parentExisted ) {
						continue;
					}
					if ( ! block ) {
						continue;
					}
					const siblingIds =
						blockEditor.getBlockOrder?.(
							parentClientId ?? undefined
						) ?? [];
					const indexInParent = siblingIds.indexOf( clientId );
					const anchorClientId =
						indexInParent > 0
							? siblingIds[ indexInParent - 1 ]
							: null;

					const settled = settleInsertedBlock(
						clientId,
						current,
						liveClientIds
					);
					isDispatchingOwnWrite = true;
					try {
						/*
						 * Interceptor-originated writes must not create undo
						 * levels: Ctrl+Z after a marker write would strip the
						 * pending marker while the overlay still holds the op.
						 */
						/*
						 * A copied block (a split tail, a Duplicate) brings
						 * its source's proposal along. The new block is an
						 * insertion: what was proposed on the source is
						 * simply its content now, so the proposal is folded
						 * into the live attributes and left off the marker.
						 */
						const copiedMarker = readSuggestionMarker( current );
						const copiedAfter = proposedAttributes( copiedMarker );
						const { suggestion: _copied, ...insertedMetadata } =
							settled.metadata ?? current?.metadata ?? {};
						blockEditorDispatch.__unstableMarkNextChangeAsNotPersistent();
						blockEditorDispatch.updateBlockAttributes( clientId, {
							...settled,
							...( copiedAfter
								? mergeProposedAttributes(
										{ metadata: insertedMetadata },
										copiedAfter
									)
								: {} ),
							metadata: withSuggestionMarker(
								copiedAfter
									? mergeProposedAttributes(
											{ metadata: insertedMetadata },
											copiedAfter
										).metadata
									: insertedMetadata,
								{
									type: 'pending-insert',
									authorId: currentUserId,
								}
							),
						} );
					} finally {
						isDispatchingOwnWrite = false;
					}
					snapshot.set(
						clientId,
						blockEditor.getBlockAttributes( clientId )
					);
					const insertedBlock =
						blockEditor.getBlock?.( clientId ) ?? block;

					const insertOp = {
						type: 'block-insert-after',
						clientId,
						blockName: block.name,
						anchorClientId,
						parentClientId,
						/*
						 * The sidebar summary is the only surface some
						 * reviewers use, and "Insert block: paragraph" reads
						 * identically whether the paragraph landed at the top
						 * level or inside a Group. Record the container's name
						 * so the summary can say where.
						 */
						parentBlockName: parentClientId
							? ( blockEditor.getBlockName?.( parentClientId ) ??
								null )
							: null,
						// The block's text for the summary; the payload is
						// too small for the block itself.
						...blockExcerpt( insertedBlock ),
					};
					onRecordStructuralCapture( clientId, block.name, insertOp );
					insertionsThisFire.push( {
						clientId,
						blockName: block.name,
						parentClientId,
						op: insertOp,
					} );
					continue;
				}

				if ( previous === current ) {
					// Block-editor preserves attribute object identity for
					// untouched blocks, so this short-circuit covers the
					// common case cheaply.
					continue;
				}

				// Programmatic linkage updates (e.g. `metadata.noteId` set by
				// the suggestion provider after creating the note comment)
				// must persist on the live block. Folding them into the
				// snapshot before diffing makes them invisible to the diff,
				// keeps the revert payload from clobbering them, and prevents
				// them from leaking into the user's overlay.
				const adopted = adoptNoteMarkers(
					adoptSystemMetadata( previous, current ),
					current
				);
				if ( adopted !== previous ) {
					snapshot.set( clientId, adopted );
					previous = adopted;
				}

				let delta = diffAttributes( previous, current );
				if ( ! delta ) {
					snapshot.set( clientId, current );
					continue;
				}

				// Edits inside a block that is itself a pending insertion —
				// or inside a descendant of one — are part of the insertion
				// suggestion, not a suggestion of their own: the block has
				// no "before" state to preserve. Adopt the change as the new
				// baseline so the content writes through (and syncs to
				// collaborators) instead of being diverted into the overlay,
				// where it would surface as a second note next to the
				// "Insert block" one.
				if (
					isPartOfPendingInsertion(
						blockEditor,
						clientId,
						currentUserId
					)
				) {
					snapshot.set( clientId, current );
					continue;
				}

				// Remote sync of a suggestion accepted on another client:
				// when every changed attribute matches the `after` value of
				// a suggestion attached to this block, adopt the change as
				// the new baseline. Without this branch the interceptor
				// reverts the apply, and the revert round-trips back through
				// the sync layer, undoing the apply on the accepter's screen.
				if (
					isAcceptedSuggestionChange( coreSelect, current, delta )
				) {
					snapshot.set( clientId, current );
					continue;
				}

				// System metadata is filtered out before the change is
				// classified — it isn't a user edit, and `delta.restore`
				// already preserves it.
				let overlayChanged = stripSystemMetadata( delta.changed );

				/*
				 * A removal whose run carries markers (the head of a split
				 * inside a marked block, #73411 B8): the author's own proposed
				 * text in it is retracted, since the split carries it on into
				 * the new block, and the rest plans as a deletion below. Any
				 * other marker in the run declines the edit outright, and the
				 * split's tail goes with it.
				 */
				const removal = settleStoreContentRemoval(
					previous,
					current,
					overlayChanged,
					currentUserId
				);
				if ( removal?.refuse ) {
					revertGuard.expect( clientId, delta.restore );
					isDispatchingOwnWrite = true;
					try {
						blockEditorDispatch.__unstableMarkNextChangeAsNotPersistent();
						blockEditorDispatch.updateBlockAttributes(
							clientId,
							delta.restore
						);
					} finally {
						isDispatchingOwnWrite = false;
					}
					revertGuard.isEcho(
						clientId,
						blockEditor.getBlockAttributes( clientId )
					);
					declinedSplitHeads.add( clientId );
					notifyEditRefused( registry );
					continue;
				}
				if ( removal ) {
					removal.withdrawnIds.forEach( ( id: number | string ) =>
						rememberWithdrawnAnchor( registry, id )
					);
					previous = removal.previous;
					snapshot.set( clientId, previous );
					delta = diffAttributes( previous, current );
					if ( ! delta ) {
						// Only the author's own proposed text was removed.
						snapshot.set( clientId, current );
						continue;
					}
					overlayChanged = stripSystemMetadata( delta.changed );
				}

				/*
				 * A `content` change that is a plain removal goes to the
				 * content reconciler as an inline deletion marker rather than
				 * to the overlay. The splitting Enter is why (#73411, F-07):
				 * it dispatches `replaceBlocks` with a truncated head, so the
				 * removed tail reached the overlay, which draws its clean
				 * snapshot in place of the block's value — the removal rendered
				 * as already done instead of struck through where it still is.
				 * The reconciler runs asynchronously and re-reads the block, so
				 * the revert below has to land first; the overlay fallback is
				 * unaffected by the reordering because it works off `delta`.
				 */
				const markerPlan = planStoreContentEdit(
					previous,
					current,
					overlayChanged,
					currentUserId
				);
				const block = blockEditor.getBlock?.( clientId );

				/*
				 * Store-level drift (block switcher, multi-select, plugin
				 * dispatches) becomes a proposal on the block's own marker,
				 * exactly as the HOC path does; the revert below keeps the
				 * live attributes at the baseline. The marker write is not
				 * a user edit here (the user's dispatch already took its
				 * history slot), so it is kept off the undo stack. It runs
				 * after the revert and reads the live metadata then: a
				 * drift that touched `metadata` restores the snapshot's
				 * metadata, which would otherwise clobber the marker.
				 */
				const routeToMarker = () => {
					if ( Object.keys( overlayChanged ).length === 0 ) {
						return;
					}
					const { metadata } = withProposedAttributes( {
						metadata:
							blockEditor.getBlockAttributes( clientId )
								?.metadata,
						liveAttributes: previous,
						changes: overlayChanged,
						authorId: currentUserId,
					} );
					// The user's dispatch took a history slot, so this
					// proposal sorts above earlier structural captures for
					// the undo guard, exactly like the HOC's write.
					noteHistoryCapture();
					isDispatchingOwnWrite = true;
					try {
						blockEditorDispatch.__unstableMarkNextChangeAsNotPersistent();
						blockEditorDispatch.updateBlockAttributes( clientId, {
							metadata,
						} );
					} finally {
						isDispatchingOwnWrite = false;
					}
					proposalsThisFire.push( clientId );
				};

				// Record what this revert will make true, so its echo can be
				// recognized per block even if the dispatch is batched past
				// the reentrancy gate below.
				revertGuard.expect( clientId, delta.restore );
				isDispatchingOwnWrite = true;
				try {
					/*
					 * The revert is a programmatic write, not a user edit:
					 * marking it non-persistent keeps it off the undo stack,
					 * where Ctrl+Z would otherwise re-apply the suggested
					 * change to the real content.
					 */
					blockEditorDispatch.__unstableMarkNextChangeAsNotPersistent();
					blockEditorDispatch.updateBlockAttributes(
						clientId,
						delta.restore
					);
				} finally {
					isDispatchingOwnWrite = false;
				}
				/*
				 * On the common, unbatched path the revert has already landed
				 * (its synchronous subscribe fire was absorbed by the gate).
				 * Consume the token now so it can't linger and misclassify a
				 * future legitimate edit back to the same values. When the
				 * dispatch was deferred, the live attributes won't match yet
				 * and the token stays pending for the subscriber-side check.
				 */
				revertGuard.isEcho(
					clientId,
					blockEditor.getBlockAttributes( clientId )
				);

				if ( ! markerPlan ) {
					routeToMarker();
				}

				/*
				 * Hand the marker plan over now that the block is back at the
				 * value the plan was diffed from. The reconciler opens the
				 * note(s) and writes the marked content through an interceptor
				 * bypass. It returns a synchronous verdict, so a refusal (no
				 * handler mounted, as in isolated unit tests) still lands in
				 * the marker exactly as it did before this branch existed.
				 */
				if ( markerPlan ) {
					const handed = onRequestContentSuggestion( {
						clientId,
						blockName: block?.name ?? '',
						prevContent: previous?.content,
						plan: markerPlan,
					} );
					if ( ! handed ) {
						routeToMarker();
					}
				}

				// The snapshot reflects the (now-restored) baseline for this
				// block; do NOT update it to `current` here.
			}

			// Detect blocks that moved (different parent or out-of-place
			// within the same parent). The block stays at its new
			// position; tag it with `metadata.suggestion = pending-move`
			// and capture the from/to anchors for the structural op.
			// Apply leaves the block where it is; Reject dispatches
			// `moveBlockToPosition` with the from-position.
			const moves = detectMovedBlocks(
				liveClientIds,
				tree,
				blockEditor
			).filter(
				( move ) =>
					ownsChildrenOf( move.fromParentClientId ) &&
					ownsChildrenOf( move.toParentClientId )
			);

			/*
			 * Containers emptied by this fire's moves (an outdent's nested
			 * list). They are dropped instead of proposed as removals, and the
			 * move that emptied one records it so a reject can rebuild it.
			 */
			const dissolvedThisFire = new Set< string >();
			if ( moves.length > 0 ) {
				for ( const clientId of tree.blocksByClientId.keys() ) {
					if (
						! live.has( clientId ) &&
						isDissolvedByMove( clientId, tree, blockEditor )
					) {
						dissolvedThisFire.add( clientId );
					}
				}
			}
			const dissolvedParentRecord = ( parentId: string | null ) => {
				if ( ! parentId || ! dissolvedThisFire.has( parentId ) ) {
					return undefined;
				}
				return {
					parentClientId:
						tree.parentByClientId.get( parentId ) ?? null,
					index: tree.indexByClientId.get( parentId ) ?? 0,
				};
			};
			for ( const move of moves ) {
				const currentAttrs = blockEditor.getBlockAttributes?.(
					move.clientId
				);
				if ( ! currentAttrs ) {
					continue;
				}
				/*
				 * "Reject landing": rejecting a pending move clears the
				 * marker and dispatches the restoring `moveBlockToPosition`
				 * in one batched update (locally from the provider; a remote
				 * reject arrives through sync in the same shape). The
				 * previous-tick tree still shows the marker while the live
				 * block no longer carries one — that reorder is the
				 * suggestion being resolved, not a fresh user move. Adopt it
				 * instead of re-capturing the restore as a new suggestion.
				 */
				const trackedMoveMarker = tree.blocksByClientId.get(
					move.clientId
				)?.attributes?.metadata?.suggestion?.type;
				if (
					trackedMoveMarker === 'pending-move' &&
					currentAttrs.metadata?.suggestion?.type !== 'pending-move'
				) {
					// The capture is resolved with the marker; a stale one
					// must not be replayed by auto-save.
					onClearStructuralCapture( move.clientId );
					continue;
				}
				const block = blockEditor.getBlock?.( move.clientId );
				if ( ! block ) {
					continue;
				}
				/*
				 * A block another author suggested moving keeps their move:
				 * a second pending move in one sibling list cannot be
				 * restored (see Known Limitations), so this one goes back.
				 */
				const outerMarker = readSuggestionMarker( currentAttrs );
				if (
					outerMarker?.type === 'pending-move' &&
					outerMarker !== authorMarker( currentAttrs, currentUserId )
				) {
					isDispatchingOwnWrite = true;
					try {
						blockEditorDispatch.__unstableMarkNextChangeAsNotPersistent();
						blockEditorDispatch.moveBlockToPosition(
							move.clientId,
							move.toParentClientId ?? '',
							move.fromParentClientId ?? '',
							move.fromIndex
						);
					} finally {
						isDispatchingOwnWrite = false;
					}
					registry
						.dispatch( noticesStore )
						?.createInfoNotice(
							__(
								'Someone else has already suggested moving this block.'
							),
							{
								id: 'suggestion-move-over-move',
								type: 'snackbar',
							}
						);
					continue;
				}
				/*
				 * Rearranging a pending insertion is not a move of baseline
				 * content: it has no published position to go back to, and
				 * the server leaves it out of the published render only
				 * while it stays `pending-insert`. Keep the insertion and
				 * record where it now sits. A child carried out of a pending
				 * insertion was never published either, so it becomes an
				 * insertion of its own; while it stays inside one, it is
				 * still part of that insertion and needs nothing.
				 */
				const ownMarker = currentAttrs.metadata?.suggestion?.type;
				/*
				 * Existing content can't join a pending insertion: the
				 * server leaves the whole insertion out of the published
				 * render, and rejecting it removes everything inside. Put
				 * the block back where it was and say why.
				 */
				const wasPartOfInsertion =
					ownMarker === 'pending-insert' ||
					wasInsidePendingInsertion( tree, move.clientId );
				if (
					! wasPartOfInsertion &&
					move.toParentClientId !== null &&
					isPartOfPendingInsertion(
						blockEditor,
						move.toParentClientId
					)
				) {
					isDispatchingOwnWrite = true;
					try {
						blockEditorDispatch.__unstableMarkNextChangeAsNotPersistent();
						blockEditorDispatch.moveBlockToPosition(
							move.clientId,
							move.toParentClientId,
							move.fromParentClientId ?? '',
							move.fromIndex
						);
					} finally {
						isDispatchingOwnWrite = false;
					}
					registry
						.dispatch( noticesStore )
						?.createInfoNotice(
							__(
								'Existing content can’t be moved into a suggested block.'
							),
							{
								id: 'suggestion-move-into-insertion',
								type: 'snackbar',
							}
						);
					continue;
				}
				const leftInsertion =
					move.fromParentClientId !== null &&
					isPartOfPendingInsertion(
						blockEditor,
						move.fromParentClientId
					);
				/*
				 * Moving another author's suggested block only changes where
				 * it is proposed; their marker records the insertion and its
				 * note follows the block.
				 */
				if (
					ownMarker === 'pending-insert' &&
					! isAuthorsInsertion(
						currentAttrs.metadata?.suggestion,
						currentUserId
					)
				) {
					continue;
				}
				if ( ownMarker === 'pending-insert' || leftInsertion ) {
					if (
						ownMarker !== 'pending-insert' &&
						isPartOfPendingInsertion( blockEditor, move.clientId )
					) {
						continue;
					}
					if ( ownMarker !== 'pending-insert' ) {
						isDispatchingOwnWrite = true;
						try {
							blockEditorDispatch.__unstableMarkNextChangeAsNotPersistent();
							blockEditorDispatch.updateBlockAttributes(
								move.clientId,
								{
									metadata: withSuggestionMarker(
										currentAttrs.metadata,
										{
											type: 'pending-insert',
											authorId: currentUserId,
										}
									),
								}
							);
						} finally {
							isDispatchingOwnWrite = false;
						}
					}
					// A replacement's insertion half keeps the group id that
					// ties it to its removal half.
					const groupId =
						ownMarker === 'pending-insert'
							? currentAttrs.metadata?.suggestion?.groupId
							: undefined;
					onRecordStructuralCapture( move.clientId, block.name, {
						type: 'block-insert-after',
						clientId: move.clientId,
						blockName: block.name,
						anchorClientId: move.toAnchorClientId,
						parentClientId: move.toParentClientId,
						...blockExcerpt( block ),
						...( groupId ? { groupId } : {} ),
					} );
					continue;
				}
				/*
				 * A block that is moved AGAIN while already carrying a
				 * pending-move marker must keep its ORIGINAL from* fields.
				 * `detectMovedBlocks` diffs against the previous tick, so its
				 * from* values describe the intermediate position — writing
				 * those would make Reject restore the block to a spot that
				 * was itself only ever a pending suggestion.
				 */
				const existingMarker = currentAttrs.metadata?.suggestion;
				const fromParentBlock =
					existingMarker?.type === 'pending-move'
						? onGetStructuralCaptures().get( move.clientId )?.op
								?.fromParentBlock
						: dissolvedParentRecord( move.fromParentClientId );
				const from =
					existingMarker?.type === 'pending-move'
						? {
								fromAnchorClientId:
									existingMarker.fromAnchorClientId ?? null,
								fromParentClientId:
									existingMarker.fromParentClientId ?? null,
								fromIndex: existingMarker.fromIndex ?? 0,
								/*
								 * Sticky: a block that crossed parents and is
								 * then nudged within its new parent has still
								 * left its origin, so the origin index stays
								 * unusable.
								 */
								crossedParents:
									existingMarker.crossedParents === true ||
									move.crossedParents,
							}
						: {
								fromAnchorClientId: move.fromAnchorClientId,
								fromParentClientId: move.fromParentClientId,
								fromIndex: move.fromIndex,
								crossedParents: move.crossedParents,
							};
				isDispatchingOwnWrite = true;
				try {
					// Programmatic marker write — keep it off the undo stack.
					blockEditorDispatch.__unstableMarkNextChangeAsNotPersistent();
					// On another author's suggestion the move takes the
					// outer place and their suggestion nests under it.
					blockEditorDispatch.updateBlockAttributes( move.clientId, {
						metadata: withAuthorMarker(
							currentAttrs.metadata,
							currentUserId,
							{
								type: 'pending-move',
								authorId: currentUserId,
								...from,
							}
						),
					} );
				} finally {
					isDispatchingOwnWrite = false;
				}
				onRecordStructuralCapture( move.clientId, block.name, {
					type: 'block-move',
					clientId: move.clientId,
					blockName: block.name,
					...from,
					toAnchorClientId: move.toAnchorClientId,
					toParentClientId: move.toParentClientId,
					...( fromParentBlock ? { fromParentBlock } : {} ),
				} );
			}

			// Detect blocks that disappeared from the live tree and route
			// them through the Suggest-mode "apply-and-tag" flow: re-insert
			// the subtree from the previous-tick snapshot at its previous
			// position, then tag the re-inserted block with a
			// `metadata.suggestion = { type: 'pending-remove' }` marker.
			// Auto-save reads the marker and persists it as a `block-remove`
			// operation; Apply later runs the real `removeBlock`, Reject
			// just clears the marker. See suggestions.md for the rationale.
			const removedIds = [];
			for ( const clientId of tree.blocksByClientId.keys() ) {
				if ( ! live.has( clientId ) ) {
					// A deferred empty placeholder (see the new-block branch)
					// was never registered as a suggestion, so its removal
					// isn't one either — deleting an empty just-added
					// paragraph must not propose removing it. Forget it.
					if ( isDeferredInsertion( clientId ) ) {
						unmarkDeferredInsertion( clientId );
						continue;
					}
					// A block another entity owned is not the post's to
					// propose removing, and putting it back would fight the
					// controlling block's own sync.
					if (
						! ownsChildrenOf(
							tree.parentByClientId.get( clientId ) ?? null
						)
					) {
						snapshot.delete( clientId );
						onClearStructuralCapture( clientId );
						continue;
					}
					// "Apply / reject landing": when another client
					// accepts a `pending-remove` — or rejects a
					// `pending-insert`, which also dispatches
					// `removeBlock` to undo the insert — the
					// resulting `removeBlock` arrives here through
					// sync, typically batched with the marker-
					// clearing `updateBlockAttributes` into a
					// single block-editor update, which fires
					// this subscriber once. The previous-tick
					// tree snapshot still carries the pending
					// marker, so we can recognize the
					// disappearance as the suggestion landing
					// rather than a fresh user delete. Adopt the
					// removal: drop the snapshot entry and skip
					// the re-insert + re-tag path. Without this,
					// the apply / reject bounces back through
					// sync and undoes the change on the accepting
					// client a moment after they clicked.
					//
					// A pending-remove marker is not proof on its own: a
					// user deleting the struck-through block again leaves
					// the same trace. Only a linked note that records the
					// removal as applied confirms the decision; anything
					// else is re-inserted and stays pending.
					//
					// Content inside a pending insertion has no published
					// state to preserve either, so removing it (or the
					// whole insertion with it) stands.
					//
					// Another author's suggested block is theirs: removing
					// it is a suggestion nested on theirs.
					const trackedAttributes =
						tree.blocksByClientId.get( clientId )?.attributes;
					if (
						isAuthorsInsertion(
							trackedAttributes?.metadata?.suggestion,
							currentUserId
						) ||
						dissolvedThisFire.has( clientId ) ||
						wasInsidePendingInsertion(
							tree,
							clientId,
							currentUserId
						) ||
						isAppliedRemoval( coreSelect, trackedAttributes )
					) {
						snapshot.delete( clientId );
						onClearStructuralCapture( clientId );
						continue;
					}
					removedIds.push( clientId );
				}
			}

			if ( removedIds.length > 0 ) {
				const tops = topLevelRemoved(
					removedIds,
					tree.parentByClientId
				);

				/*
				 * A removal and an insertion that landed in the same parent
				 * during the same fire are the two halves of one
				 * `replaceBlocks` — a block-switcher transform, "Group", or a
				 * paste over a selection. Stamp both with a shared id so the
				 * review layer can resolve them with one decision.
				 */
				const groupIds = pairReplacedBlocks(
					insertionsThisFire,
					tops,
					tree.parentByClientId
				);

				/*
				 * So are a proposal and the removals beside it: deleting
				 * from inside one block to inside a later one leaves the
				 * first holding the end of the last, and removes the rest.
				 * Accepting the removals without the proposal would lose
				 * that text.
				 */
				for ( const clientId of proposalsThisFire ) {
					const attributes =
						blockEditor.getBlockAttributes?.( clientId );
					const marker = readSuggestionMarker( attributes );
					// Partners are found by the block's own marker.
					if (
						marker?.type !== 'pending-attributes' ||
						marker !== authorMarker( attributes, currentUserId )
					) {
						continue;
					}
					const parent =
						blockEditor.getBlockRootClientId?.( clientId ) || null;
					const removedSiblings = tops.filter(
						( top ) =>
							( tree.parentByClientId.get( top ) ?? null ) ===
							parent
					);
					if ( removedSiblings.length === 0 ) {
						continue;
					}
					const groupId =
						removedSiblings
							.map( ( top ) => groupIds.get( top ) )
							.find( Boolean ) ??
						marker.groupId ??
						nextSuggestionGroupId();
					for ( const top of removedSiblings ) {
						if ( ! groupIds.has( top ) ) {
							groupIds.set( top, groupId );
						}
					}
					if ( marker.groupId === groupId ) {
						continue;
					}
					isDispatchingOwnWrite = true;
					try {
						blockEditorDispatch.__unstableMarkNextChangeAsNotPersistent();
						blockEditorDispatch.updateBlockAttributes( clientId, {
							metadata: withSuggestionMarker(
								attributes?.metadata,
								{ ...marker, groupId }
							),
						} );
					} finally {
						isDispatchingOwnWrite = false;
					}
				}

				// Phase 1: re-insert each top-level removed subtree at its
				// previous position. Done synchronously inside `isReverting`
				// so the resulting subscribe fires don't loop. The inserted
				// blocks reuse their original clientIds (preserved by
				// `getBlock`), so the marker write below targets the same
				// IDs the caller saw.
				isDispatchingOwnWrite = true;
				try {
					for ( const clientId of tops ) {
						const tracked = tree.blocksByClientId.get( clientId );
						const block =
							tracked && withoutLiveDescendants( tracked, live );
						const parent = tree.parentByClientId.get( clientId );
						const index = tree.indexByClientId.get( clientId );
						if ( ! block ) {
							continue;
						}
						/*
						 * Programmatic re-insert — undoing it via Ctrl+Z
						 * would perform the suggested removal for real.
						 */
						blockEditorDispatch.__unstableMarkNextChangeAsNotPersistent();
						blockEditorDispatch.insertBlock(
							block,
							index,
							parent ?? undefined,
							false
						);
					}
					/*
					 * A block removed while it is suggested to move goes back
					 * where the move started. It carries one structural
					 * suggestion, and a removed block has no position to
					 * propose, so the removal replaces the move and is
					 * proposed from the block's place in the post: rejecting
					 * it then leaves the post as it was, rather than with the
					 * block parked where a move nobody accepted put it. The
					 * restore is the move's own reject plan. Another author's
					 * move is theirs to keep: the removal nests over it.
					 */
					for ( const clientId of tops ) {
						const marker = readSuggestionMarker(
							tree.blocksByClientId.get( clientId )?.attributes
						);
						const moveOp =
							marker?.type === 'pending-move' &&
							marker ===
								authorMarker(
									tree.blocksByClientId.get( clientId )
										?.attributes,
									currentUserId
								) &&
							structuralOpFromMarker(
								clientId,
								marker,
								blockEditor as unknown as BlockTreeReader
							);
						if ( moveOp ) {
							/*
							 * The move is withdrawn, so its note goes too,
							 * even when the collector has not yet seen it
							 * anchored (the delete came right after the move
							 * saved). Undo brings the marker back, and the
							 * collector restores the note with it.
							 */
							const attributes =
								tree.blocksByClientId.get(
									clientId
								)?.attributes;
							new Set( [
								...( marker.commentId
									? [ marker.commentId ]
									: [] ),
								...getNoteIdsFromMetadata(
									attributes?.metadata
								),
							] ).forEach( ( id ) =>
								rememberWithdrawnAnchor( registry, id )
							);
							runOwnPlanSteps(
								planStructuralReject(
									moveOp,
									clientId,
									blockEditor as unknown as BlockTreeReader
								)
							);
						}
					}
				} finally {
					isDispatchingOwnWrite = false;
				}

				// Phase 2: tag each re-inserted block with the pending-
				// remove marker AND record the structural operation on the
				// session so auto-save can persist it as a `block-remove`
				// op. `metadata.suggestion` is in SYSTEM_METADATA_KEYS, so
				// subsequent fires fold the marker into the snapshot and
				// don't route it into a proposal.
				for ( const clientId of tops ) {
					const currentAttrs =
						blockEditor.getBlockAttributes?.( clientId );
					if ( ! currentAttrs ) {
						continue;
					}
					const block = tree.blocksByClientId.get( clientId );
					const groupId = groupIds.get( clientId );
					// An attribute proposal riding on a move the restore above
					// cleared stays with the block. Only the author's own:
					// on another author's suggestion the removal nests, and
					// their proposal stays theirs.
					const after = proposedAttributes(
						authorMarker( block?.attributes, currentUserId )
					);
					isDispatchingOwnWrite = true;
					try {
						// Programmatic marker write — keep it off the undo
						// stack.
						blockEditorDispatch.__unstableMarkNextChangeAsNotPersistent();
						blockEditorDispatch.updateBlockAttributes( clientId, {
							metadata: withAuthorMarker(
								currentAttrs.metadata,
								currentUserId,
								{
									type: 'pending-remove',
									authorId: currentUserId,
									...( groupId ? { groupId } : {} ),
									...( after ? { after } : {} ),
								}
							),
						} );
					} finally {
						isDispatchingOwnWrite = false;
					}
					// Same reason as the insertion branch: name the container
					// so "Remove block: paragraph" says which paragraph.
					const removedParentClientId =
						tree.parentByClientId.get( clientId ) ?? null;
					onRecordStructuralCapture( clientId, block?.name ?? '', {
						type: 'block-remove',
						clientId,
						blockName: block?.name ?? '',
						parentBlockName: removedParentClientId
							? ( tree.blocksByClientId.get(
									removedParentClientId
								)?.name ?? null )
							: null,
						...( groupId ? { groupId } : {} ),
						...blockExcerpt( block ),
					} );
				}

				/*
				 * Re-stamp the insertion halves. Their markers and ops were
				 * written earlier in this fire, before the removal that pairs
				 * with them was known, so the group id has to be added after
				 * the fact. `recordStructuralCapture` replaces the block's
				 * capture, and the marker rewrite is system metadata the next
				 * diff folds in.
				 */
				for ( const insertion of insertionsThisFire ) {
					const groupId = groupIds.get( insertion.clientId );
					if ( ! groupId ) {
						continue;
					}
					const insertAttrs = blockEditor.getBlockAttributes?.(
						insertion.clientId
					);
					if ( ! insertAttrs ) {
						continue;
					}
					isDispatchingOwnWrite = true;
					try {
						blockEditorDispatch.__unstableMarkNextChangeAsNotPersistent();
						blockEditorDispatch.updateBlockAttributes(
							insertion.clientId,
							{
								metadata: withSuggestionMarker(
									insertAttrs.metadata,
									{
										...insertAttrs.metadata?.suggestion,
										type: 'pending-insert',
										authorId: currentUserId,
										groupId,
									}
								),
							}
						);
					} finally {
						isDispatchingOwnWrite = false;
					}
					onRecordStructuralCapture(
						insertion.clientId,
						insertion.blockName,
						{ ...insertion.op, groupId }
					);
				}

				// Re-seed the snapshot for every block that came back via
				// the re-insert (top-level tops AND their descendants). The
				// live attributes for tops include the pending-remove
				// marker; `metadata.suggestion`'s membership in
				// SYSTEM_METADATA_KEYS keeps the marker invisible to the
				// next diff. Using `snapshot.delete` here would leave the
				// re-inserted blocks looking new, so the next subscribe
				// fire — triggered by a sync echo, an unrelated dispatch,
				// or React batching draining a follow-up tick — would route
				// them through the new-block branch and overwrite both the
				// pending-remove marker and the persisted `block-remove`
				// structural op with the `pending-insert` /
				// `block-insert-after` pair.
				for ( const clientId of removedIds ) {
					const liveAttrs =
						blockEditor.getBlockAttributes?.( clientId );
					if ( liveAttrs ) {
						snapshot.set( clientId, liveAttrs );
					} else {
						snapshot.delete( clientId );
					}
				}
			}

			// Refresh the tree snapshot so the next fire compares against
			// the new stable state. Done at the end of every fire whether
			// or not a removal was detected — captures inserts and moves
			// the live tree settled on during this tick.
			tree = captureTreeSnapshot( blockEditor );
		}, BLOCK_EDITOR_STORE_NAME );

		return () => {
			unsubscribe();
			if ( originalResetBlocks ) {
				blockEditorDispatch.resetBlocks = originalResetBlocks;
			}
		};
	}, [
		isSuggestMode,
		currentUserId,
		registry,
		markDeferredInsertion,
		unmarkDeferredInsertion,
		isDeferredInsertion,
		clearDeferredInsertions,
		hasInterceptorBypass,
		noteHistoryCapture,
		onRecordStructuralCapture,
		onGetStructuralCaptures,
		onClearStructuralCapture,
		onConsumeInterceptorBypass,
		onConsumeUndoRedoAdoption,
		onRequestContentSuggestion,
	] );

	return null;
}

export {
	diffAttributes,
	shallowAttributeEquals,
	adoptSystemMetadata,
	adoptNoteMarkers,
	stripSystemMetadata,
	isAcceptedSuggestionChange,
	isPartOfPendingInsertion,
	isPartOfPendingInsertionCached,
	captureTreeSnapshot,
	topLevelRemoved,
	pairReplacedBlocks,
	withSuggestionMarker,
	lcsClientIds,
	stableSiblingSet,
	detectMovedBlocks,
};
