/**
 * Background auto-save for Suggest mode.
 *
 * Replaces the explicit "Submit suggestion" button (`commit-bar.js` in earlier
 * phases) with a debounced background save so a suggester sees their pending
 * change persist on its own after a short pause in editing, the same model
 * Google Docs uses for Suggesting mode.
 *
 * The record of a pending suggestion is the block's `metadata.suggestion`
 * marker (see `marker.ts`); this component only turns markers into notes.
 *
 * Behavior summary:
 *   - **Debounce**: per-block timer of `AUTOSAVE_DEBOUNCE_MS` (1500 ms).
 *     Each change to a block's marker clears that block's timer and starts
 *     a new one; saves only fire during idle windows so a user editing a
 *     block repeatedly generates one save, not one per change.
 *   - **Per-block queue**: each `clientId` has a sequential promise chain
 *     (`queuesRef`). Saves on the same block are linked end-to-end so a
 *     slow network call doesn't race with a follow-up save and produce
 *     duplicate POSTs or out-of-order writes. Different blocks have
 *     independent queues and run concurrently.
 *   - **Create vs update vs delete**: a fresh marker creates a note and
 *     writes the note id back onto the marker; later marker changes update
 *     the same note's `_wp_suggestion` meta; a marker left with nothing to
 *     propose (its `after` equals the live attributes and it has no
 *     structural type) trashes the note. A marker that disappears (undo, a
 *     decision, the block removed) is the note collector's business, not
 *     this component's.
 *   - **Collaboration**: the linked comment can be resolved by another peer
 *     mid-session (their accept/reject flips its `status`). Before each
 *     update the comment is re-read via core-data; if the linkage is stale
 *     the next save creates a fresh note. A marker another author wrote
 *     (`authorId` differs from the current user) is theirs to save, and one
 *     that records no author is nobody's. Nothing is saved until the
 *     current user is known.
 *
 * Refs are used heavily because the provider callbacks are recreated
 * whenever `postModified` changes but in-flight saves always need the latest
 * reference, and the save functions run inside `setTimeout` callbacks.
 */
import { useRegistry, useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { useCallback, useEffect, useRef } from '@wordpress/element';
import { useEvent } from '@wordpress/compose';
import { useSuggestionStore } from './suggestion-store';
import type { SuggestionNote, SuggestionStore } from './suggestion-store';
import { useSuggestionSession } from './suggestion-session';
import type { StructuralCapture } from './suggestion-session';
import {
	operationsFromMarker,
	postOperationsFromProposal,
	findStructuralOp,
	findInlineOp,
	structuralOpFromMarker,
} from './operations';
import type {
	SuggestionOperation,
	BlockTreeReader,
	PostFieldProposal,
} from './operations';
import {
	authorMarker,
	proposedAttributes,
	withMarkerEntryReplaced,
} from './marker';
import type { SuggestionMarker } from './marker';
import { getNoteIdsFromMetadata } from '../collab-sidebar/utils/metadata';
import { getBlockTreeVersion } from './block-tree-version';
import { useSuggestionsProvider } from './provider';
import { useHydratePostFieldProposals } from './post-field-proposal-hydration';
import { STORE_NAME, EDITOR_INTENT_SUGGEST } from '../../store/constants';
import { unlock } from '../../lock-unlock';

const AUTOSAVE_DEBOUNCE_MS = 1500;

/*
 * A save that fails is retried a bounded number of times. Without a retry a
 * transient REST failure leaves the marker in content with no note until the
 * user happens to edit that block again.
 */
const AUTOSAVE_RETRY_MS = 5000;
const AUTOSAVE_MAX_ATTEMPTS = 3;

/** Queue key for the post title, which is not a block. */
export const POST_TITLE_CLIENT_ID = '__post_title__';

const POST_FIELD_CLIENT_ID_PREFIX = '__post_field__:';

/**
 * Queue key for a post field proposal, which has no block. The title keeps
 * the key it always had.
 *
 * @param proposalId The proposal id (`title`, `excerpt`, `meta.<key>`...).
 * @return Queue key.
 */
export function postFieldClientId( proposalId: string ): string {
	return proposalId === 'title'
		? POST_TITLE_CLIENT_ID
		: `${ POST_FIELD_CLIENT_ID_PREFIX }${ proposalId }`;
}

/**
 * The proposal id behind a post field queue key, or null for a block.
 *
 * @param clientId Queue key.
 * @return Proposal id, or null.
 */
function proposalIdFromClientId( clientId: string ): string | null {
	if ( clientId === POST_TITLE_CLIENT_ID ) {
		return 'title';
	}
	return clientId.startsWith( POST_FIELD_CLIENT_ID_PREFIX )
		? clientId.slice( POST_FIELD_CLIENT_ID_PREFIX.length )
		: null;
}

/**
 * Deterministic fingerprint of a list of operations so we can detect whether
 * a marker has changed relative to what we last synced without comparing
 * deep object trees on every render.
 *
 * @param operations Operations to fingerprint.
 * @return Stable serialization.
 */
export function fingerprintOperations(
	operations: SuggestionOperation[]
): string {
	try {
		return JSON.stringify( operations );
	} catch {
		return '';
	}
}

/**
 * The operations a marked block should persist: the structural op (the
 * session's recorded capture when it has one, else derived from the marker)
 * first, then one attribute-set per proposed attribute.
 *
 * @param clientId   The marked block.
 * @param attributes Its live attributes.
 * @param marker     Its marker.
 * @param capture    The session's structural capture for it, if any.
 * @param tree       Block tree selectors.
 * @return Ops describing the block's pending suggestion.
 */
export function operationsForBlock(
	clientId: string,
	attributes: Record< string, any >,
	marker: SuggestionMarker,
	capture: StructuralCapture | undefined,
	tree: BlockTreeReader
): SuggestionOperation[] {
	const ops: SuggestionOperation[] = [];
	if ( marker.type !== 'pending-attributes' ) {
		const structural =
			capture?.op ?? structuralOpFromMarker( clientId, marker, tree );
		if ( structural ) {
			ops.push( structural );
		}
	}
	const { metadata: _meta, ...live } = attributes ?? {};
	// A proposal grouped with other blocks' suggestions (a deletion across
	// blocks) names the group; on a structural marker that op already does.
	const groupId =
		marker.type === 'pending-attributes' && marker.groupId
			? { groupId: marker.groupId }
			: {};
	for ( const op of operationsFromMarker(
		live,
		proposedAttributes( marker )
	) ) {
		ops.push( { ...op, ...groupId } );
	}
	return ops;
}

/** Per-block bookkeeping for the session; nothing here is content. */
interface Tracked {
	commentId: number | null;
	syncedOpsKey: string | null;
	/** Consecutive failed saves of the current operations. */
	failures: number;
}

/**
 * Content names the note, but content is editable by any author of the
 * post, so an id read from a marker or metadata.noteId is only a hint.
 * Act on it only when core-data shows a pending note on this very post. A
 * note a reviewer has decided stays `hold` until the post is saved, so the
 * decision is checked too: its payload is the reviewer's evidence and is
 * never rewritten.
 *
 * @param note          The note, if resolved.
 * @param postId        The current post id.
 * @param currentUserId The current user id, or null while unresolved, when
 *                      nobody's note is actionable.
 * @return Whether auto-save may update or trash the note.
 */
function isActionableNote(
	note: SuggestionNote | null | undefined,
	postId: number | undefined,
	currentUserId: number | null
): boolean {
	return (
		!! note &&
		note.awaitingDecision &&
		note.isNote &&
		note.postId === Number( postId ) &&
		currentUserId !== null &&
		note.authorId === currentUserId
	);
}

/**
 * A marker with no commentId can still have a note: the write-back after
 * create is best-effort, and a reload keeps `metadata.noteId`. Resolve the
 * block's pending note of the same shape so a second one is never opened.
 *
 * @param store         The suggestion store.
 * @param metadata      Block metadata.
 * @param hasStructural Whether the marker is a structural one.
 * @param postId        The current post id.
 * @param currentUserId The current user id.
 * @return The linked pending note id, or null.
 */
function findLinkedPendingNote(
	store: SuggestionStore,
	metadata: any,
	hasStructural: boolean,
	postId: number | undefined,
	currentUserId: number | null
): number | null {
	for ( const noteId of getNoteIdsFromMetadata( metadata ) ) {
		const note = store.getSuggestion( noteId );
		if ( ! isActionableNote( note, postId, currentUserId ) ) {
			continue;
		}
		const payload = note!.payload;
		if ( ! payload || findInlineOp( payload.operations ) ) {
			continue;
		}
		if ( !! findStructuralOp( payload.operations ) === hasStructural ) {
			return Number( noteId );
		}
	}
	return null;
}

/**
 * Invisible component that persists marked blocks to the server as note
 * comments. In Suggest mode each block's pending marker is saved after a
 * short idle window, and later marker changes update the same note rather
 * than spawning a new one.
 *
 * @return Renders nothing.
 */
export default function SuggestionAutoSave() {
	const { getStructuralCaptures } = useSuggestionSession();
	const { createSuggestion, updateSuggestion, deleteSuggestion } =
		useSuggestionsProvider();
	const registry = useRegistry();
	const store = useSuggestionStore();

	const { isSuggestMode, treeVersion, currentUserId, proposals } = useSelect(
		( select ) => ( {
			// `getEditorIntent` is private while Suggest mode is experimental.
			isSuggestMode:
				unlock( select( STORE_NAME ) ).getEditorIntent() ===
				EDITOR_INTENT_SUGGEST,
			proposals: unlock(
				select( STORE_NAME )
			).getPostFieldProposals() as Record< string, PostFieldProposal >,
			treeVersion: getBlockTreeVersion( select( blockEditorStore ) ),
			currentUserId:
				( select( coreStore ) as any )?.getCurrentUser?.()?.id ?? null,
		} ),
		[]
	);

	// Provider callbacks change reference whenever `postModified` updates,
	// but the in-flight queue should always call the latest version.
	const onCreate = useEvent( createSuggestion );
	const onUpdate = useEvent( updateSuggestion );
	const onDelete = useEvent( deleteSuggestion );
	const getProposals = useEvent( () => proposals );

	useHydratePostFieldProposals( currentUserId );

	// Per-clientId debounce timer.
	const timersRef = useRef(
		new Map< string, ReturnType< typeof setTimeout > >()
	);
	// Per-clientId promise chain (see the header).
	const queuesRef = useRef( new Map< string, Promise< void > >() );
	// Session bookkeeping per block: the note id as of the last save (a
	// synchronous mirror of the marker's `commentId`, so a save queued right
	// after a create sees the fresh id before the marker write renders) and
	// the fingerprint of the operations last persisted.
	const trackedRef = useRef( new Map< string, Tracked >() );
	// Marker identity seen at the last scheduling pass, per block.
	const scheduledRef = useRef( new Map< string, SuggestionMarker | null >() );

	const track = useCallback( ( clientId: string ): Tracked => {
		let tracked = trackedRef.current.get( clientId );
		if ( ! tracked ) {
			tracked = { commentId: null, syncedOpsKey: null, failures: 0 };
			trackedRef.current.set( clientId, tracked );
		}
		return tracked;
	}, [] );

	// The current user's suggestion on the block: its marker, or their entry
	// nested on another author's.
	const readBlock = useCallback(
		( clientId: string ) => {
			const blockEditor: any = registry.select( blockEditorStore );
			const attributes = blockEditor.getBlockAttributes( clientId );
			const userId =
				( registry.select( coreStore ) as any )?.getCurrentUser?.()
					?.id ?? null;
			const marker = authorMarker( attributes, userId );
			return { blockEditor, attributes, marker };
		},
		[ registry ]
	);

	const writeCommentId = useCallback(
		( clientId: string, id: number | null ) => {
			track( clientId ).commentId = id;
			if ( proposalIdFromClientId( clientId ) !== null ) {
				return;
			}
			const { attributes, marker } = readBlock( clientId );
			if ( ! marker || marker.commentId === ( id ?? undefined ) ) {
				return;
			}
			const { commentId: _old, ...rest } = marker;
			const next = id ? { ...rest, commentId: id } : rest;
			const metadata = withMarkerEntryReplaced(
				attributes.metadata,
				marker,
				next
			);
			if ( ! metadata ) {
				return;
			}
			const dispatch: any = registry.dispatch( blockEditorStore );
			// Bookkeeping, not an edit: keep it off the undo stack.
			dispatch.__unstableMarkNextChangeAsNotPersistent( {
				history: 'ignore',
			} );
			dispatch.updateBlockAttributes( clientId, { metadata } );
		},
		[ registry, readBlock, track ]
	);

	// `schedule` is built on `syncOnce`, which retries through it.
	const scheduleRef = useRef< ( clientId: string, delay?: number ) => void >(
		() => {}
	);

	const syncOnce = useCallback(
		async ( clientId: string ) => {
			let operations: SuggestionOperation[];
			let blockName = '';
			let metadata: any;
			let marker: SuggestionMarker | null = null;
			// A proposal restored from its pending note names that note.
			let proposalNoteId: number | undefined;
			const proposalId = proposalIdFromClientId( clientId );
			if ( proposalId !== null ) {
				const proposal = getProposals()?.[ proposalId ];
				operations = postOperationsFromProposal( proposal );
				proposalNoteId = proposal?.commentId;
			} else {
				const block = readBlock( clientId );
				marker = block.marker;
				if ( ! marker ) {
					// The marker is gone (undo, decision, block removed). The
					// note collector owns that transition; nothing to save.
					return;
				}
				blockName = block.blockEditor.getBlockName( clientId ) ?? '';
				metadata = block.attributes.metadata;
				operations = operationsForBlock(
					clientId,
					block.attributes,
					marker,
					getStructuralCaptures().get( clientId ),
					block.blockEditor
				);
			}
			const coreSelect: any = registry.select( coreStore );
			const userId: number | null =
				coreSelect.getCurrentUser?.()?.id ?? null;
			if ( userId === null ) {
				// Nothing is anyone's until the current user is known; the
				// pass that follows their resolving schedules it again.
				return;
			}
			const tracked = track( clientId );
			// A marker change re-enqueues a sync; until then, try again a
			// few times.
			const retryLater = ( failed: Tracked ) => {
				failed.failures++;
				if ( failed.failures < AUTOSAVE_MAX_ATTEMPTS ) {
					scheduleRef.current( clientId, AUTOSAVE_RETRY_MS );
				}
			};
			const fingerprint = fingerprintOperations( operations );
			if ( fingerprint === tracked.syncedOpsKey ) {
				return;
			}

			const postId: number | undefined = (
				registry.select( STORE_NAME ) as any
			 ).getCurrentPostId?.();
			let commentId: number | null = tracked.commentId;
			if ( ! commentId && ( marker || proposalNoteId ) ) {
				/*
				 * An id this session did not create is only a hint from
				 * content (see `isActionableNote`). One that is not a
				 * pending note of ours on this post is treated as no link:
				 * nothing is updated or trashed on its account, and the
				 * fresh note written below replaces it on the marker, and
				 * so is one the server says is not there. One that is not
				 * loaded yet is neither trusted nor replaced: this sync
				 * waits for it. A lookup that fails for another reason says
				 * nothing about the note, so it is tried again like a
				 * failed save.
				 */
				const hinted = marker
					? ( marker.commentId ??
						findLinkedPendingNote(
							store,
							metadata,
							marker.type !== 'pending-attributes',
							postId,
							userId
						) )
					: proposalNoteId;
				if ( hinted ) {
					let record: SuggestionNote | null | undefined;
					try {
						record =
							store.getSuggestion( hinted ) ??
							( await store.resolveSuggestion( hinted ) );
					} catch ( error: any ) {
						// The raw response of a refused request, or the
						// error of one that never got an answer.
						const status = error?.status ?? error?.data?.status;
						if ( ! ( status >= 400 && status < 500 ) ) {
							retryLater( tracked );
							return;
						}
					}
					if ( isActionableNote( record, postId, userId ) ) {
						commentId = hinted;
						/*
						 * A reloaded marker (or restored proposal) whose note
						 * already holds these operations has nothing to save;
						 * without this every pending note of ours would be
						 * rewritten on load.
						 */
						const payload = record!.payload;
						if (
							payload &&
							fingerprintOperations( payload.operations ) ===
								fingerprint
						) {
							tracked.commentId = commentId;
							tracked.syncedOpsKey = fingerprint;
							return;
						}
					}
				}
			}
			// The link can outlive the note it points at: another
			// collaborator may have accepted or rejected the suggestion
			// mid-session, saved or not. Treat a decided link as none so the
			// next save creates a fresh note that coexists with that one.
			if ( commentId ) {
				const linked = store.getSuggestion( commentId );
				if ( linked && ! linked.awaitingDecision ) {
					commentId = null;
					writeCommentId( clientId, null );
				}
				/*
				 * A different structural change is a different suggestion.
				 * Deleting a block with a pending move swaps the move's
				 * marker for a removal; rewriting the move's note as the
				 * removal would leave undo, which brings the move's marker
				 * back, pointing at a note that proposes the removal. The
				 * move's note is the collector's to withdraw and restore.
				 */
				const linkedType = findStructuralOp(
					linked?.payload?.operations
				)?.type;
				const nextType = findStructuralOp( operations )?.type;
				if (
					commentId &&
					linkedType &&
					nextType &&
					linkedType !== nextType
				) {
					commentId = null;
					writeCommentId( clientId, null );
				}
			}

			try {
				if ( operations.length === 0 ) {
					if ( commentId ) {
						await onDelete( {
							commentId,
							clientId:
								proposalId !== null ? undefined : clientId,
						} );
						writeCommentId( clientId, null );
					}
				} else if ( commentId ) {
					await onUpdate( {
						commentId,
						blockName,
						operations,
					} );
					tracked.commentId = commentId;
				} else {
					const saved = await onCreate( {
						clientId: proposalId !== null ? undefined : clientId,
						blockName,
						operations,
					} );
					if (
						saved?.id &&
						proposalId === null &&
						! readBlock( clientId ).marker
					) {
						/*
						 * The suggestion was withdrawn (undo, the block
						 * removed) while the request was in flight. No marker
						 * names the new note, so the note collector would
						 * never see it: withdraw it here. The provider
						 * surfaces a failure, and there is nothing to retry.
						 */
						await onDelete( {
							commentId: saved.id,
							clientId,
						} ).catch( () => {} );
						trackedRef.current.delete( clientId );
						return;
					}
					if ( saved?.id ) {
						writeCommentId( clientId, saved.id );
					}
				}
				tracked.syncedOpsKey = fingerprint;
				tracked.failures = 0;
			} catch {
				// The provider surfaced the notice.
				retryLater( tracked );
			}
		},
		[
			registry,
			store,
			readBlock,
			writeCommentId,
			getStructuralCaptures,
			track,
			getProposals,
			onCreate,
			onUpdate,
			onDelete,
		]
	);

	const enqueueSync = useCallback(
		( clientId: string ) => {
			const queues = queuesRef.current;
			const previous = queues.get( clientId ) ?? Promise.resolve();
			const next = previous
				.catch( () => {} )
				.then( () => syncOnce( clientId ) );
			queues.set( clientId, next );
			next.finally( () => {
				if ( queues.get( clientId ) === next ) {
					queues.delete( clientId );
				}
			} );
		},
		[ syncOnce ]
	);

	const schedule = useCallback(
		( clientId: string, delay = AUTOSAVE_DEBOUNCE_MS ) => {
			const timers = timersRef.current;
			if ( timers.has( clientId ) ) {
				clearTimeout( timers.get( clientId ) );
			}
			timers.set(
				clientId,
				// eslint-disable-next-line @wordpress/react-no-unsafe-timeout -- Tracked in `timersRef`, flushed on unmount.
				setTimeout( () => {
					timers.delete( clientId );
					enqueueSync( clientId );
				}, delay )
			);
		},
		[ enqueueSync ]
	);
	useEffect( () => {
		scheduleRef.current = schedule;
	}, [ schedule ] );

	// Blocks: one pass per tree change; only a block whose marker identity
	// changed restarts its own timer, so steady editing in one block never
	// postpones another block's save.
	useEffect( () => {
		const timers = timersRef.current;

		/*
		 * Leaving Suggest mode flushes every pending debounce instead of
		 * waiting it out. The component stays mounted across intent changes
		 * (it is gated on the experiment flag, not the intent), and switching
		 * to Editing is a normal step in reviewing or publishing: the edit
		 * was made as a suggestion, so it must reach the server now.
		 */
		if ( ! isSuggestMode ) {
			for ( const [ clientId, timer ] of timers ) {
				clearTimeout( timer );
				enqueueSync( clientId );
			}
			timers.clear();
			// Re-entering Suggest mode reconsiders every marker.
			scheduledRef.current.clear();
			return;
		}

		/*
		 * Until the current user resolves no marker can be told to be theirs,
		 * and saving one would open a note in their name: every marker waits,
		 * and the pass re-runs once the user is known.
		 */
		if ( currentUserId === null ) {
			return;
		}

		const blockEditor: any = registry.select( blockEditorStore );
		const seen = new Set< string >();
		for ( const clientId of blockEditor.getClientIdsWithDescendants?.() ??
			[] ) {
			const attributes = blockEditor.getBlockAttributes( clientId );
			if ( ! attributes?.metadata?.suggestion ) {
				continue;
			}
			// A suggestion another user wrote (it reached us through sync),
			// or one that records no author, is not ours to save; saving it
			// here would open a note in our name. On a block with several
			// authors' suggestions, ours is the one nested or outer entry we
			// wrote.
			const marker = authorMarker( attributes, currentUserId );
			if ( ! marker ) {
				continue;
			}
			seen.add( clientId );
			if ( scheduledRef.current.get( clientId ) === marker ) {
				continue;
			}
			scheduledRef.current.set( clientId, marker );
			schedule( clientId );
		}
		for ( const clientId of scheduledRef.current.keys() ) {
			if ( ! seen.has( clientId ) ) {
				scheduledRef.current.delete( clientId );
			}
		}
		/*
		 * The marker left (undo, a decision, the block removed): a proposal
		 * that returns later is a new suggestion, so its fingerprint and
		 * note id must not be remembered. Read off what is tracked, not what
		 * was scheduled: a marker that left while Editing was never seen
		 * leaving.
		 */
		for ( const clientId of trackedRef.current.keys() ) {
			if (
				proposalIdFromClientId( clientId ) === null &&
				! seen.has( clientId )
			) {
				trackedRef.current.delete( clientId );
			}
		}
	}, [
		isSuggestMode,
		treeVersion,
		currentUserId,
		registry,
		schedule,
		enqueueSync,
	] );

	/*
	 * Post fields: one slot per proposal (the title, the excerpt, one per
	 * meta key...). Only a proposal whose identity changed restarts its
	 * timer. A proposal dropped from the store was resolved by a decision,
	 * so its note needs nothing more from this component.
	 */
	const scheduledProposalsRef = useRef< Record< string, PostFieldProposal > >(
		{}
	);
	useEffect( () => {
		if ( ! isSuggestMode ) {
			scheduledProposalsRef.current = {};
			return;
		}
		// As for blocks: nothing is saved until the current user is known.
		if ( currentUserId === null ) {
			return;
		}
		const previous = scheduledProposalsRef.current;
		for ( const [ id, proposal ] of Object.entries( proposals ?? {} ) ) {
			if ( previous[ id ] !== proposal ) {
				schedule( postFieldClientId( id ) );
			}
		}
		for ( const id of Object.keys( previous ) ) {
			if ( ! proposals?.[ id ] ) {
				trackedRef.current.delete( postFieldClientId( id ) );
			}
		}
		scheduledProposalsRef.current = proposals ?? {};
	}, [ isSuggestMode, proposals, schedule, currentUserId ] );

	// Save anything still waiting out its debounce when the page is hidden
	// or on unmount (the experiment toggled off, the editor closed) rather
	// than dropping it.
	const enqueueSyncRef = useRef( enqueueSync );
	useEffect( () => {
		enqueueSyncRef.current = enqueueSync;
	}, [ enqueueSync ] );
	useEffect( () => {
		const timers = timersRef.current;
		const flush = () => {
			for ( const [ clientId, timer ] of timers ) {
				clearTimeout( timer );
				enqueueSyncRef.current( clientId );
			}
			timers.clear();
		};
		/*
		 * A tab that is closed, reloaded or navigated away never unmounts
		 * the editor. Hiding the page is the last moment the browser lets a
		 * request start reliably, and it also covers a tab left in the
		 * background with a save still waiting.
		 */
		const flushWhenHidden = () => {
			if ( document.visibilityState === 'hidden' ) {
				flush();
			}
		};
		document.addEventListener( 'visibilitychange', flushWhenHidden );
		window.addEventListener( 'pagehide', flush );
		return () => {
			document.removeEventListener( 'visibilitychange', flushWhenHidden );
			window.removeEventListener( 'pagehide', flush );
			flush();
		};
	}, [] );

	return null;
}
