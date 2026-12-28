/**
 * Where each suggestion note is anchored in the loaded content, and whether
 * that anchor is still there.
 *
 * Every suggestion note is held by something in block content: an inline
 * `<mark class="wp-suggestion-<kind>">` marker, a structural `metadata.suggestion`
 * marker on a block, or an attribute proposal in that marker's `after`. The
 * note collector watches anchors disappear; the sidebar asks whether a
 * decided note's anchor is still present, which means the decision did not
 * reach the post. The server keeps the same rules in
 * `gutenberg_get_suggestion_anchor_index()`.
 */
import { useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { getBlockTreeVersion } from './block-tree-version';
import { PENDING_ATTRIBUTES, markerAnchorKeys } from './marker';
import { findInlineOp, findStructuralOp } from './operations';
import type { SuggestionPayload } from './operations';
import { getSuggestionNote } from './suggestion-store';
import {
	findSuggestionFields,
	suggestionIdsInValue,
} from '../inline-suggestions';

const PENDING_MARKER_BY_OP: Record< string, string > = {
	'block-remove': 'pending-remove',
	'block-insert-after': 'pending-insert',
	'block-move': 'pending-move',
};

export type SuggestionAnchor =
	| { kind: 'structural'; pendingType: string }
	| { kind: 'inline'; attribute: string };

export interface AnchorIndex {
	/** Note ids with an inline marker in any attribute of any block. */
	inline: Set< string >;
	structural: Set< string >;
	/** The first block that holds each anchor, by the key it has in the sets above. */
	blocks: Map< string, string >;
}

/**
 * Describe the anchor a suggestion note must keep to stay meaningful.
 *
 * @param note Note comment record.
 * @return Anchor descriptor, or null when the note has no anchor in block
 * content (no payload).
 */
export function describeAnchor( note: any ): SuggestionAnchor | null {
	return describePayloadAnchor( getSuggestionNote( note )?.payload );
}

/**
 * Describe the anchor a payload's note must keep to stay meaningful.
 *
 * @param payload Suggestion payload.
 * @return Anchor descriptor, or null without a payload.
 */
export function describePayloadAnchor(
	payload: SuggestionPayload | null | undefined
): SuggestionAnchor | null {
	if ( ! payload ) {
		return null;
	}
	const structuralOp = findStructuralOp( payload.operations );
	if ( structuralOp ) {
		return {
			kind: 'structural',
			pendingType: PENDING_MARKER_BY_OP[ structuralOp.type ],
		};
	}
	const inlineOp = findInlineOp( payload.operations );
	if ( inlineOp ) {
		return { kind: 'inline', attribute: inlineOp.attribute };
	}
	// Attribute-set suggestions: anchored to the proposal on the block's
	// marker, whatever the marker's type (an attribute edit on a moved
	// block rides along on the move's marker).
	return { kind: 'structural', pendingType: PENDING_ATTRIBUTES };
}

/**
 * Where a note's inline marker is, found by the marker's id.
 *
 * The marker travels with the text, so it is the anchor. The attribute a
 * payload names and the block a `metadata.noteId` links are only where the
 * marker was written: merging two blocks moves it under a block that never
 * had the link, and a transform can rename the attribute and drops the link.
 * Both are tried first, as hints.
 *
 * @param blockEditor    Block-editor selectors.
 * @param noteId         Note id the marker carries.
 * @param hint           Where the marker was last known to be.
 * @param hint.clientId  Block client id.
 * @param hint.attribute Attribute name or path (see `attribute-path.ts`).
 * @return The block and the path of the first field holding the marker, or null.
 */
export function findInlineMarker(
	blockEditor: any,
	noteId: number | string,
	hint: { clientId?: string; attribute?: string } = {}
): { clientId: string; attribute: string } | null {
	const idKey = String( noteId );
	const inBlock = ( clientId: string ) => {
		const attributes = blockEditor.getBlockAttributes( clientId );
		if ( ! attributes ) {
			return null;
		}
		const fields = findSuggestionFields( attributes, idKey );
		if ( ! fields.length ) {
			return null;
		}
		const attribute =
			hint.attribute && fields.includes( hint.attribute )
				? hint.attribute
				: fields[ 0 ];
		return { clientId, attribute };
	};
	const hinted = hint.clientId ? inBlock( hint.clientId ) : null;
	if ( hinted ) {
		return hinted;
	}
	for ( const clientId of blockEditor.getClientIdsWithDescendants?.() ??
		[] ) {
		const found = clientId === hint.clientId ? null : inBlock( clientId );
		if ( found ) {
			return found;
		}
	}
	return null;
}

function structuralKeysIn( attributes: Record< string, any > ): string[] {
	return Array.from(
		markerAnchorKeys( attributes.metadata ),
		( [ noteId, kind ] ) => `${ kind }:${ noteId }`
	);
}

function inlineIdsIn( attributes: Record< string, any > ): string[] {
	return Object.entries( attributes ).flatMap( ( [ name, value ] ) =>
		// Text inside a proposal is not in the post yet.
		name === 'metadata' ? [] : suggestionIdsInValue( value )
	);
}

/**
 * The anchors present in the editor, indexed in one pass over the blocks.
 *
 * Structural anchors are the `metadata.suggestion` markers, keyed by pending
 * type and note id. Inline anchors are the marker ids found in the blocks'
 * rich text, whichever attribute holds them: the marker travels with content,
 * so the content is what is scanned rather than a (possibly undone) metadata
 * linkage or the attribute the note was written for, as the server does.
 * Building the index once and testing every note against it keeps a store
 * update at one pass over the blocks instead of one per note.
 *
 * @param blockEditor Block-editor selectors.
 * @param scanInline  Whether any tracked note has an inline anchor.
 * @return The index.
 */
export function buildAnchorIndex(
	blockEditor: any,
	scanInline: boolean
): AnchorIndex {
	const inline = new Set< string >();
	const structural = new Set< string >();
	const blocks = new Map< string, string >();
	for ( const clientId of blockEditor.getClientIdsWithDescendants?.() ??
		[] ) {
		const attributes = blockEditor.getBlockAttributes( clientId );
		if ( ! attributes ) {
			continue;
		}
		for ( const key of structuralKeysIn( attributes ) ) {
			structural.add( key );
			if ( ! blocks.has( key ) ) {
				blocks.set( key, clientId );
			}
		}
		if ( ! scanInline ) {
			continue;
		}
		for ( const id of inlineIdsIn( attributes ) ) {
			inline.add( id );
			if ( ! blocks.has( id ) ) {
				blocks.set( id, clientId );
			}
		}
	}
	return { inline, structural, blocks };
}

/*
 * Index cache keyed by the block tree version, which changes on any block
 * attribute or structure change, controlled inner blocks included. Store
 * updates that leave every block alone (selection, notices, entity records)
 * reuse the last index.
 */
const anchorIndexCache = new WeakMap<
	object,
	{ scanInline: boolean; index: AnchorIndex }
>();

/**
 * `buildAnchorIndex`, cached per block tree.
 *
 * @param blockEditor Block-editor selectors.
 * @param scanInline  Whether any tracked note has an inline anchor.
 * @return The index.
 */
export function getAnchorIndex(
	blockEditor: any,
	scanInline: boolean
): AnchorIndex {
	const version = getBlockTreeVersion( blockEditor );
	const cached = version ? anchorIndexCache.get( version ) : undefined;
	// An index that scanned inline markers answers either question.
	if ( cached && ( cached.scanInline || ! scanInline ) ) {
		return cached.index;
	}
	const index = buildAnchorIndex( blockEditor, scanInline );
	if ( version ) {
		anchorIndexCache.set( version, { scanInline, index } );
	}
	return index;
}

/**
 * Whether any of the given notes is anchored by an inline marker.
 *
 * @param lists Lists of tracked notes with their anchors.
 * @return True when the blocks' rich text has to be scanned.
 */
export function hasInlineAnchor(
	...lists: Array< Iterable< { anchor: SuggestionAnchor } > >
): boolean {
	for ( const list of lists ) {
		for ( const { anchor } of list ) {
			if ( anchor.kind === 'inline' ) {
				return true;
			}
		}
	}
	return false;
}

/**
 * Whether a note's anchor is currently present in the editor.
 *
 * @param note   Note comment record.
 * @param anchor Anchor descriptor from `describeAnchor`.
 * @param index  Anchor index from `buildAnchorIndex`.
 * @return True when the anchor exists.
 */
export function isAnchorPresent(
	note: any,
	anchor: SuggestionAnchor,
	index: AnchorIndex
): boolean {
	const idKey = String( note.id );
	if ( anchor.kind === 'structural' ) {
		return index.structural.has( `${ anchor.pendingType }:${ idKey }` );
	}
	return index.inline.has( idKey );
}

/**
 * Whether a note's anchor is still present after other changes. Looks in the
 * block that held it first, so asking after each of many changes does not
 * read every block each time.
 *
 * @param blockEditor Block-editor selectors.
 * @param note        Note comment record.
 * @param anchor      Anchor descriptor from `describeAnchor`.
 * @param earlier     Anchor index from before the changes.
 * @return True when the anchor exists.
 */
export function isAnchorStillPresent(
	blockEditor: any,
	note: any,
	anchor: SuggestionAnchor,
	earlier: AnchorIndex
): boolean {
	const key =
		anchor.kind === 'structural'
			? `${ anchor.pendingType }:${ note.id }`
			: String( note.id );
	const clientId = earlier.blocks.get( key );
	const attributes = clientId && blockEditor.getBlockAttributes( clientId );
	const keys = anchor.kind === 'structural' ? structuralKeysIn : inlineIdsIn;
	return (
		( !! attributes && keys( attributes ).includes( key ) ) ||
		isAnchorPresent( note, anchor, getAnchorIndex( blockEditor, true ) )
	);
}

/**
 * Whether a note's anchor is in the loaded content.
 *
 * @param note Note comment record.
 * @return True or false, or null when the note has no anchor in block content
 * or no blocks are loaded yet, so a caller never acts on an empty editor.
 */
export function useSuggestionAnchorPresent( note: any ): boolean | null {
	const anchor = describeAnchor( note );
	const anchorKey = anchor
		? `${ anchor.kind }:${
				anchor.kind === 'inline' ? anchor.attribute : anchor.pendingType
			}`
		: '';
	return useSelect(
		( select ) => {
			if ( ! anchor ) {
				return null;
			}
			const blockEditor = select( blockEditorStore );
			if ( ! blockEditor.getBlockCount?.() ) {
				return null;
			}
			const index = getAnchorIndex(
				blockEditor,
				hasInlineAnchor( [ { anchor } ] )
			);
			return isAnchorPresent( note, anchor, index );
		},
		// `anchor` is derived from the note's payload, keyed by `anchorKey`.
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[ note?.id, anchorKey ]
	);
}
