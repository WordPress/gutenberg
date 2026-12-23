import { useCallback, useEffect } from '@wordpress/element';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as coreStore } from '@wordpress/core-data';
import { store as noticesStore } from '@wordpress/notices';
import { __ } from '@wordpress/i18n';
import { useSuggestionSession } from './suggestion-session';
import useAbandonedNoteCleanup from './use-abandoned-note-cleanup';
import { INLINE_OP_TYPE } from './operations';
import { useSuggestionsProvider } from './provider';
import { isBlockOwnedByCurrentPost } from './block-ownership';
import {
	SUGGESTION_TYPE_ADDITION,
	SUGGESTION_TYPE_DELETION,
	SUGGESTION_TYPE_REPLACEMENT,
	applyEditPlan,
} from '../inline-suggestions';
import type { MarkerAction } from '../inline-suggestions/reconcile-edit';

/** The kind of note each note-opening action creates. */
const NOTE_TYPE_BY_ACTION: Partial< Record< MarkerAction[ 'type' ], string > > =
	{
		'insert-add': SUGGESTION_TYPE_ADDITION,
		'wrap-del': SUGGESTION_TYPE_DELETION,
		replace: SUGGESTION_TYPE_REPLACEMENT,
	};

/**
 * Stable comparison key for a `content` attribute value: the HTML string for
 * rich-text values, the string itself otherwise. Used to detect whether the
 * block's live content moved on while a note request was in flight.
 *
 * @param value Block `content` attribute value.
 * @return Comparison key, or null for non-string-like values.
 */
export function contentKey( value: any ): string | null {
	if ( typeof value === 'string' ) {
		return value;
	}
	if ( value && typeof value.toString === 'function' ) {
		return value.toString();
	}
	return null;
}

/**
 * Owns the write side of text-edit suggestions that reach a block as a whole new
 * `content` value rather than a `beforeinput` the typing/deletion keyboards
 * intercept.
 *
 * The keyboards catch plain typing, word/line delete, cut, and single-line paste
 * on their input events and cancel them before the browser applies them. Edits
 * that don't surface as one of those events — a committed IME composition,
 * autocorrect (`insertReplacementText`), a drag-drop, a multi-line paste — fall
 * through to RichText's `onChange`, which the overlay HOC sees as a fresh
 * `content` value. The HOC diffs it into a marker plan (`planEditMarkers`) and,
 * when the plan is one this handler can execute, hands it here; this single
 * mounted component opens the note(s) and writes the marker(s), bypassing the
 * Suggestion mode interceptor exactly as the typing keyboards do. Keeping the heavy
 * `useSuggestionsProvider` in one component rather than every block's render is
 * why this is a singleton, mirroring `SuggestionFormatKeyboard`.
 *
 * Only plans this handler can execute end to end are routed here by the HOC:
 * every action either opens a fresh note (`insert-add`, `wrap-del`,
 * `replace`) or grows a marker that already has one (`grow-add`, which needs
 * no note work at all).
 * Plans that would retire a note, or that the diff can't resolve, are left to
 * the overlay path.
 *
 * Writes are serialized per block through the suggestion session's shared write
 * queue (shared with `SuggestionFormatKeyboard`), and every write re-validates
 * the block's live content against the snapshot its plan was computed from —
 * the note POST is an async gap during which typing markers, collaborators, or
 * a queued sibling write may have changed the content. A stale plan is
 * abandoned: its just-created notes are trashed and a snackbar tells the user
 * the edit wasn't captured.
 *
 * @return Renders nothing.
 */
export default function SuggestionContentReconciler() {
	const authorId = useSelect(
		( select ) => select( coreStore ).getCurrentUser()?.id ?? null,
		[]
	);
	const { createSuggestion } = useSuggestionsProvider();
	const { updateBlockAttributes } = useDispatch( blockEditorStore );
	const { getBlockAttributes } = useSelect( blockEditorStore );
	const { createNotice } = useDispatch( noticesStore );
	const registry = useRegistry();
	const {
		registerContentHandler,
		requestInterceptorBypass,
		enqueueSuggestionWrite,
	} = useSuggestionSession();

	// Trash notes created for a plan that was abandoned, and drop their ids
	// from the block's note linkage.
	const cleanupAbandonedNotes = useAbandonedNoteCleanup();

	const notifyDropped = useCallback( () => {
		createNotice(
			'warning',
			__( 'The edit could not be captured as a suggestion.' ),
			{ type: 'snackbar', isDismissible: true }
		);
	}, [ createNotice ] );

	// The queued task: open the plan's notes, then re-validate and write.
	const runContentEdit = useCallback(
		async ( {
			clientId,
			blockName,
			attributeKey = 'content',
			prevContent,
			plan,
		}: {
			clientId: string;
			blockName: string;
			attributeKey?: string;
			prevContent: any;
			plan: { actions: MarkerAction[] };
		} ) => {
			const actions = plan.actions;
			const snapshotKey = contentKey( prevContent );
			/*
			 * The plan was diffed against `prevContent`. If the block moved on
			 * while this task waited in the queue, the plan no longer applies —
			 * abandon before creating any notes.
			 */
			if (
				contentKey(
					getBlockAttributes( clientId )?.[ attributeKey ]
				) !== snapshotKey
			) {
				notifyDropped();
				return;
			}
			const ids = [];
			try {
				// Open one note per action that needs a fresh id, in the order
				// the actions appear: the order `applyEditPlan` consumes `ids`.
				for ( const action of actions ) {
					if ( ! action.newNote ) {
						continue;
					}
					const record = await createSuggestion( {
						clientId,
						blockName,
						operations: [
							{
								type: INLINE_OP_TYPE,
								attribute: attributeKey,
								suggestionType:
									NOTE_TYPE_BY_ACTION[ action.type ],
							},
						],
					} );
					const id = record?.id;
					if ( ! id ) {
						// A note failed to open; trash the ones already created
						// rather than orphaning half a replace plan.
						await cleanupAbandonedNotes( clientId, ids );
						notifyDropped();
						return;
					}
					ids.push( id );
				}
				/*
				 * The note POSTs are an async gap: re-read the live content at
				 * write time. If it no longer matches the snapshot the plan was
				 * computed from (typing markers landed, a collaborator edited,
				 * an interleaved flush), writing `applyEditPlan( prevContent )`
				 * would clobber those changes — abandon instead.
				 */
				if (
					contentKey(
						getBlockAttributes( clientId )?.[ attributeKey ]
					) !== snapshotKey
				) {
					await cleanupAbandonedNotes( clientId, ids );
					notifyDropped();
					return;
				}
				const marked = applyEditPlan( prevContent, actions, {
					authorId,
					ids,
				} );
				requestInterceptorBypass( clientId );
				updateBlockAttributes( clientId, {
					[ attributeKey ]: marked,
				} );
			} catch {
				// `createSuggestion` surfaces its own error notice; trash any
				// notes created before the failure so none are orphaned.
				await cleanupAbandonedNotes( clientId, ids );
				notifyDropped();
			}
		},
		[
			authorId,
			createSuggestion,
			getBlockAttributes,
			updateBlockAttributes,
			requestInterceptorBypass,
			cleanupAbandonedNotes,
			notifyDropped,
		]
	);

	/*
	 * Synchronous front door handed to the overlay HOC. Validates the request
	 * cheaply and returns false when it cannot be processed, so
	 * `wrappedSetAttributes` falls through to the overlay path instead of
	 * swallowing the edit. Processable requests are queued per block — a second
	 * edit arriving while a note POST is in flight waits its turn instead of
	 * being dropped, re-validating against live content when it runs.
	 */
	const handleContentEdit = useCallback(
		( request: any ) => {
			const actions = request?.plan?.actions ?? [];
			if (
				! request?.clientId ||
				! isBlockOwnedByCurrentPost( registry, request.clientId ) ||
				actions.length === 0 ||
				! actions.every(
					( action: any ) =>
						action.newNote || action.type === 'grow-add'
				) ||
				contentKey( request.prevContent ) === null
			) {
				return false;
			}
			enqueueSuggestionWrite( request.clientId, () =>
				runContentEdit( request )
			);
			return true;
		},
		[ enqueueSuggestionWrite, registry, runContentEdit ]
	);

	// Register the handler with the suggestion session so the per-block HOC can
	// hand content edits off to it. Re-registers whenever the handler identity
	// changes (e.g. `createSuggestion` rebinds on post modification).
	useEffect(
		() => registerContentHandler( handleContentEdit ),
		[ registerContentHandler, handleContentEdit ]
	);

	return null;
}
