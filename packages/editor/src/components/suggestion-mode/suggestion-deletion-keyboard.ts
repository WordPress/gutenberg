import { useSelect, useDispatch, useRegistry } from '@wordpress/data';
import { useCallback, useEffect, useRef } from '@wordpress/element';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as coreStore } from '@wordpress/core-data';
import { RichTextData, slice } from '@wordpress/rich-text';
import { unlock } from '../../lock-unlock';
import { STORE_NAME, EDITOR_INTENT_SUGGEST } from '../../store/constants';
import { INLINE_OP_TYPE } from './operations';
import { useSuggestionsProvider } from './provider';
import { useSuggestionSession } from './suggestion-session';
import useAbandonedNoteCleanup from './use-abandoned-note-cleanup';
import { readInlineCaret } from '../inline-markers';
import {
	SUGGESTION_TYPE_DELETION,
	buildSuggestionMarkerAttributes,
	classifyOverlap,
	computeDeleteRange,
	deleteAcrossOwnMarkers,
	removeInlineAdditionRange,
	stripSuggestionMarkers,
	valueAdditionRunToExtend,
	wrapSuggestionMarker,
} from '../inline-suggestions';
import type { EditRefusal } from '../inline-suggestions';
import { toRichTextRecord } from '../inline-suggestions/rich-text-record';
import {
	canMarkAttribute,
	getCandidateDocuments,
	isEventTargetSelectedRichText,
	refuseForeignBlockInput,
	readEventRange,
	readLiveInlineSelection,
} from './keyboard-target';
import {
	previousGraphemeBoundary,
	nextGraphemeBoundary,
} from './grapheme-boundaries';
import { isPartOfPendingInsertion } from './store-interceptor';
import { notifyEditRefused } from './refuse-edit';
import {
	isBlockOwnedByCurrentPost,
	notifyForeignEditRefused,
} from './block-ownership';
import { rebaseRunAnchor } from './run-anchor';

/**
 * Read a rich-text value's plain text and its per-character format stacks,
 * tolerating plain strings and other non-rich values.
 *
 * @param value Block attribute value.
 * @return Parsed text metrics.
 */
function readValueMetrics( value: any ): { text: string; formats: any[] } {
	const record = toRichTextRecord( value );
	return record
		? { text: record.text, formats: record.formats ?? [] }
		: { text: '', formats: [] };
}

/**
 * Serialize a slice of a rich-text attribute value to an HTML string,
 * preserving inline formatting (bold, links, …). Used by the cut handler to
 * write a `text/html` clipboard flavor alongside `text/plain`, so pasting the
 * cut run elsewhere keeps its formatting. Suggestion markers are unwrapped:
 * they point at this post's notes, and a pasted copy would bind a second run
 * to the same suggestion (see `clipboard-strip`). Exported for unit tests.
 *
 * @param value Block attribute value (RichTextData, string, other).
 * @param start Slice start (character offset).
 * @param end   Slice end (character offset).
 * @return HTML of the sliced run; empty for non-string-like values.
 */
export function sliceValueToHTML(
	value: any,
	start: number,
	end: number
): string {
	const record = toRichTextRecord( value );
	if ( ! record ) {
		return '';
	}
	return stripSuggestionMarkers(
		new RichTextData(
			slice( record as any, start, end ) as any
		).toHTMLString()
	);
}

/**
 * The `beforeinput` inputType a Backspace or Delete `keydown` leads to.
 *
 * @param event Keydown event.
 * @return The inputType.
 */
function deleteInputType( event: KeyboardEvent ): string {
	let unit = 'Content';
	if ( event.metaKey ) {
		unit = 'SoftLine';
	} else if ( event.altKey || event.ctrlKey ) {
		unit = 'Word';
	}
	return `delete${ unit }${
		event.key === 'Backspace' ? 'Backward' : 'Forward'
	}`;
}

/**
 * Whether `[start, end)` lies wholly inside a pending addition the editing
 * author proposed. Deleting there corrects their own proposal, so the
 * characters are removed rather than marked: a deletion suggestion over text
 * that was never in the post has nothing to propose.
 *
 * @param value       Block attribute value.
 * @param start       Range start (inclusive).
 * @param end         Range end (exclusive).
 * @param authorToken Id of the author deleting, as a string, or null.
 * @return True when the whole range is the author's own proposed text.
 */
export function isWithinOwnAddition(
	value: any,
	start: number,
	end: number,
	authorToken: string | null
): boolean {
	if ( start >= end ) {
		return false;
	}
	const run = valueAdditionRunToExtend( value, end, authorToken );
	return Boolean( run && start >= run.start && end <= run.end );
}

/**
 * Whether a delete keystroke that arrives while a run's note request is still
 * in flight belongs to that run. The run has no id yet, so it cannot grow;
 * the keystroke is counted and replayed once the id resolves. Only a repeat
 * in the same field and direction, at the caret the run started from, is a
 * repeat: a Delete after a pending Backspace, a Backspace in another attribute,
 * or one after the caret moved, starts a run of its own. The run's keystrokes
 * were cancelled, so an unmoved caret still reads the run's starting offset.
 *
 * @param run                  The in-progress run, if any.
 * @param context              The current keystroke's context.
 * @param context.clientId     Block client id.
 * @param context.attributeKey Rich-text attribute name.
 * @param context.isBackward   True for Backspace, false for Delete.
 * @param context.pos          Collapsed caret offset, when known.
 * @return True when this keystroke is a buffered repeat of `run`.
 */
export function isBufferedDeleteRepeat(
	run: any,
	{
		clientId,
		attributeKey,
		isBackward,
		pos,
	}: {
		clientId: string;
		attributeKey: string;
		isBackward: boolean;
		pos?: number;
	}
): boolean {
	return Boolean(
		run &&
		run.id === null &&
		run.clientId === clientId &&
		run.attributeKey === attributeKey &&
		run.dir === ( isBackward ? 'backward' : 'forward' ) &&
		( pos === undefined ||
			run.anchorPos === undefined ||
			run.anchorPos === pos )
	);
}

/**
 * Whether a deletion range resolved against `textBefore` still describes the
 * same characters of `value`. A note request separates resolving the range
 * from writing its marker; an edit landing in between shifts the offsets.
 *
 * @param textBefore Plain text the range was resolved against.
 * @param value      The block attribute's current value.
 * @return True when the value's text is unchanged.
 */
export function isDeletionTargetUnchanged(
	textBefore: string,
	value: any
): boolean {
	return readValueMetrics( value ).text === textBefore;
}

/**
 * Whether an in-progress collapsed-delete run continues at this caret.
 *
 * A run only continues in the direction it started, in the same block and
 * attribute, once its note id has resolved, and with the caret still parked
 * where the run left it.
 *
 * @param run                  The run in progress, or null.
 * @param context              The current keystroke's context.
 * @param context.clientId     Block client id.
 * @param context.attributeKey Rich-text attribute name.
 * @param context.isBackward   True for Backspace, false for Delete.
 * @param context.pos          Collapsed caret offset.
 * @return True when this keystroke grows `run`.
 */
export function isContiguousDeleteRun(
	run: any,
	{
		clientId,
		attributeKey,
		isBackward,
		pos,
	}: {
		clientId: string;
		attributeKey: string;
		isBackward: boolean;
		pos: number;
	}
): boolean {
	return Boolean(
		run &&
		run.id !== null &&
		run.clientId === clientId &&
		run.attributeKey === attributeKey &&
		run.dir === ( isBackward ? 'backward' : 'forward' ) &&
		run.caret === pos
	);
}

/**
 * Resolve the grapheme range a collapsed delete should mark next.
 *
 * Backspace walks the caret leftward as it marks, so on a repeat the caret is
 * already sitting on fresh text and locates the target by itself. Delete does
 * not move the caret at all — it leaves it parked at the start of what it has
 * marked — so on a repeat the grapheme *at* the caret is the one the previous
 * press already marked. Reading the target from the run's far edge instead is
 * what lets a Delete run grow the same marker the way a Backspace run does;
 * without it every repeat looks like an edit inside an existing marker and
 * gets refused.
 *
 * Returns null at the value's edge, where there is nothing left to mark.
 *
 * @param text       Plain text of the attribute value.
 * @param pos        Collapsed caret offset.
 * @param isBackward True for Backspace, false for Delete.
 * @param run        The contiguous run in progress, if any.
 * @return Range to mark, or null at the edge.
 */
export function collapsedDeleteTarget(
	text: string,
	pos: number,
	isBackward: boolean,
	run?: any
): { start: number; end: number } | null {
	// The leading edge: the caret for a fresh run, the run's growing side for a
	// repeat.
	let from = pos;
	if ( run ) {
		from = isBackward ? run.start : run.end;
	}
	if ( isBackward ) {
		if ( from <= 0 ) {
			return null;
		}
		return { start: previousGraphemeBoundary( text, from ), end: from };
	}
	if ( from >= text.length ) {
		return null;
	}
	return { start: from, end: nextGraphemeBoundary( text, from ) };
}

/**
 * Decide what a collapsed single-grapheme delete should do.
 *
 * Three outcomes:
 *
 * - `mark` — wrap the target grapheme in a deletion marker.
 * - `refuse` — decline the keystroke and tell the user why (`refuseDeletion`).
 *   The grapheme already carries a marker a deletion cannot sit on (someone's
 *   deletion, or the author's own markers), so the edit fits neither
 *   representation. A caret lands there mid-run (a forward run parks it inside
 *   its own marker) but also from a plain arrow key next to a marker an earlier
 *   run left behind.
 * - `default` — let the browser handle it: a caret at a block edge still merges
 *   blocks natively.
 *
 * Only `mark` continues a run. Neither refusal can grow one, so the caller ends
 * the run either way — left in place it would keep testing as contiguous at a
 * caret `preventDefault` never moved, against a range that may no longer exist.
 *
 * @param options
 * @param options.text        Plain text of the attribute value.
 * @param options.formats     Per-character format stacks.
 * @param options.pos         Collapsed caret offset.
 * @param options.isBackward  True for Backspace, false for Delete.
 * @param options.run         The contiguous run in progress, if any.
 * @param options.authorToken Id of the author deleting, as a string, or null.
 * @return What this keystroke should do.
 */
export function collapsedDeleteDisposition( {
	text,
	formats,
	pos,
	isBackward,
	run,
	authorToken = null,
}: {
	text: string;
	formats: any[];
	pos: number;
	isBackward: boolean;
	run?: any;
	authorToken?: string | null;
} ): 'mark' | 'refuse' | 'default' {
	const target = collapsedDeleteTarget( text, pos, isBackward, run );
	if ( ! target ) {
		/*
		 * Nothing left to mark. Mid-run a forward delete's caret is parked at
		 * the start of its own marker, so the browser would eat marked text.
		 * Every other case is a real block edge: Backspace at offset 0 still
		 * merges with the previous block.
		 */
		return run && ! isBackward ? 'refuse' : 'default';
	}
	return deletionRefusal( formats, target.start, target.end, authorToken )
		? 'refuse'
		: 'mark';
}

/**
 * Why a deletion of `[start, end)` cannot be marked, or null when it can: a
 * deletion may sit inside someone's addition, over a formatting change, or
 * over someone's deletion as a second deletion of the same text, but not over
 * the author's own markers, which the own-marker paths handle first.
 *
 * @param formats     Per-character format stacks.
 * @param start       Range start.
 * @param end         Range end (exclusive).
 * @param authorToken Id of the author deleting, as a string, or null.
 * @return The refusal, or null.
 */
function deletionRefusal(
	formats: any[],
	start: number,
	end: number,
	authorToken: string | null
): EditRefusal | null {
	const verdict = classifyOverlap( formats, {
		gesture: 'delete',
		start,
		end,
		authorToken,
	} );
	return verdict.verdict === 'refuse'
		? { reason: verdict.reason!, blocking: verdict.blocking }
		: null;
}

/**
 * Grow a new deletion run by the repeats buffered while its note was being
 * created, one grapheme per repeat, stopping at the value's edge or at the
 * first grapheme a deletion cannot be marked over.
 *
 * The buffered keystrokes were each checked against the character at the
 * caret, but `preventDefault` never moved the caret, so every one of them
 * checked the same character. The range they add has to be checked here, or
 * the replay wraps the author's own marker in this deletion. Someone's
 * addition or deletion is fine to grow into: the deletion nests inside the
 * addition, and stacks with the deletion.
 *
 * @param options
 * @param options.text        Plain text of the attribute value.
 * @param options.formats     Per-character format stacks.
 * @param options.start       Anchored range start.
 * @param options.end         Anchored range end.
 * @param options.isBackward  True for Backspace, false for Delete.
 * @param options.repeats     Buffered repeats after the first keystroke.
 * @param options.authorToken Id of the author deleting, as a string, or null.
 * @return The grown range, and whether (and why) a marker cut the replay
 *         short.
 */
export function expandBufferedDeleteRun( {
	text,
	formats,
	start,
	end,
	isBackward,
	repeats,
	authorToken = null,
}: {
	text: string;
	formats: any[];
	start: number;
	end: number;
	isBackward: boolean;
	repeats: number;
	authorToken?: string | null;
} ): {
	start: number;
	end: number;
	blocked: boolean;
	refusal?: EditRefusal;
} {
	let nextStart = start;
	let nextEnd = end;
	for ( let step = 0; step < repeats; step++ ) {
		const target = isBackward
			? {
					start: previousGraphemeBoundary( text, nextStart ),
					end: nextStart,
				}
			: { start: nextEnd, end: nextGraphemeBoundary( text, nextEnd ) };
		if ( target.start === target.end ) {
			break;
		}
		const refusal = deletionRefusal(
			formats,
			target.start,
			target.end,
			authorToken
		);
		if ( refusal ) {
			return { start: nextStart, end: nextEnd, blocked: true, refusal };
		}
		nextStart = Math.min( nextStart, target.start );
		nextEnd = Math.max( nextEnd, target.end );
	}
	return { start: nextStart, end: nextEnd, blocked: false };
}

/**
 * The in-progress collapsed-cursor deletion run; see `runRef` in the component
 * below.
 */
type DeletionRun = {
	clientId: string;
	attributeKey: string;
	id: number | string | null;
	start: number;
	end: number;
	caret: number;
	dir: string;
	steps: number;
	/** The caret offset the run started from. */
	anchorPos?: number;
};

/**
 * Turn deletion in Suggestion mode into an inline deletion suggestion.
 *
 * In Suggestion mode every ordinary edit is a suggestion, so removing text should
 * not delete it — it should mark it as proposed for deletion. This intercepts
 * `beforeinput` (capture phase) for delete input types and, instead of letting
 * the removal happen, wraps the affected text in an in-content
 * `core/suggestion-del` `<mark class="wp-suggestion-del">` marker (Option B) keyed
 * to a freshly created suggestion note.
 *
 * Three shapes are handled:
 *
 * - **Selection delete** — a non-collapsed selection wraps the whole range in
 *   one marker.
 * - **Collapsed-cursor delete** — Backspace marks the character before the
 *   caret, Delete the character after; repeating in the same direction grows a
 *   single marker (the first keystroke opens the note; keystrokes during that
 *   window are counted and applied on flush). A target inside the author's own
 *   marker is refused; inside someone else's it nests or stacks (see
 *   `collapsedDeleteDisposition`).
 * - **Word / line delete** — a word- or line-delete at a collapsed caret
 *   (`deleteWordBackward`, `deleteHardLineForward`, ...) resolves the range it
 *   would remove (`computeDeleteRange`) and marks that whole range as one
 *   deletion, so these no longer fall through to the overlay diff path.
 *
 * `beforeinput` (rather than `keydown`) is the reliable interception point:
 * browsers apply deletion through `beforeinput`, and `preventDefault` there
 * cancels the edit — a `keydown` `preventDefault` does not consistently stop a
 * partial-selection delete, which would let it fall through to the old overlay
 * path.
 *
 * Out of scope for now: IME composition.
 *
 * @return Renders nothing.
 */
export default function SuggestionDeletionKeyboard() {
	const isSuggestMode = useSelect(
		( select ) =>
			// `getEditorIntent` is private while Suggestion mode is experimental.
			unlock( select( STORE_NAME ) ).getEditorIntent() ===
			EDITOR_INTENT_SUGGEST,
		[]
	);
	const selectedBlockClientId = useSelect(
		( select ) => select( blockEditorStore ).getSelectedBlockClientId(),
		[]
	);
	const authorId = useSelect(
		( select ) => select( coreStore ).getCurrentUser()?.id ?? null,
		[]
	);
	const {
		getSelectionStart,
		getSelectionEnd,
		getBlockAttributes,
		getBlockName,
		getBlockParents,
	} = useSelect( blockEditorStore );
	const { updateBlockAttributes, selectionChange } =
		useDispatch( blockEditorStore );
	const { createSuggestion } = useSuggestionsProvider();
	const {
		requestInterceptorBypass,
		isDeferredInsertion,
		deleteUnwrittenText,
	} = useSuggestionSession();
	const registry = useRegistry();
	const cleanupAbandonedNotes = useAbandonedNoteCleanup();

	/*
	 * A deletion over a mix of the author's own markers that no own-marker
	 * path took can be expressed neither as a marker nor as an overlay (a
	 * whole-attribute snapshot is marker-free, so it would hide the existing
	 * markers — #73411, F-09). Cancel the native edit and say so, rather than
	 * letting the browser apply it and the overlay swallow the result.
	 */
	const refuseDeletion = useCallback(
		( event: any ) => {
			event.preventDefault();
			notifyEditRefused( registry );
		},
		[ registry ]
	);
	const authorToken =
		authorId === null || authorId === undefined ? null : String( authorId );

	// The in-progress collapsed-cursor deletion run. `id` is null while the note
	// is being created; repeats in that window accumulate in `steps`. `start`/
	// `end` track the marked span; `dir` is the growth direction.
	const runRef = useRef< DeletionRun | null >( null );
	const resetRun = useCallback( () => {
		runRef.current = null;
	}, [] );

	// Open a deletion note for a block, resolving to the new comment id or null.
	const openDeletionNote = useCallback(
		async ( clientId: string, attributeKey: string ) => {
			const record = await createSuggestion( {
				clientId,
				blockName: getBlockName( clientId ) ?? '',
				operations: [
					{
						type: INLINE_OP_TYPE,
						attribute: attributeKey,
						suggestionType: SUGGESTION_TYPE_DELETION,
					},
				],
			} );
			return record?.id ?? null;
		},
		[ createSuggestion, getBlockName ]
	);

	// Wrap [start, end] in a del marker keyed to `id` and write it, optionally
	// moving the caret. Re-wrapping the whole span (used when growing) keeps one
	// format instance across it, so the marker stays a single `<mark>`.
	const writeDeletion = useCallback(
		(
			clientId: string,
			attributeKey: string,
			id: any,
			start: number,
			end: number,
			caret?: number
		) => {
			const value = getBlockAttributes( clientId )?.[ attributeKey ];
			const wrapped = wrapSuggestionMarker( value, {
				kind: 'del',
				attributes: buildSuggestionMarkerAttributes( {
					id,
					type: SUGGESTION_TYPE_DELETION,
					authorId,
				} ),
				start,
				end,
			} );
			if ( ! wrapped ) {
				return;
			}
			requestInterceptorBypass( clientId );
			// One store change for the write and the caret, as in the
			// addition keyboard.
			registry.batch( () => {
				updateBlockAttributes( clientId, {
					[ attributeKey ]: wrapped,
				} );
				if ( caret !== undefined ) {
					selectionChange( clientId, attributeKey, caret, caret );
				}
			} );
		},
		[
			registry,
			getBlockAttributes,
			updateBlockAttributes,
			selectionChange,
			requestInterceptorBypass,
			authorId,
		]
	);

	// Remove characters from the author's own pending addition and park the
	// caret where they were.
	const shrinkOwnAddition = useCallback(
		(
			event: any,
			clientId: string,
			attributeKey: string,
			start: number,
			end: number
		) => {
			event.preventDefault();
			resetRun();
			const value = getBlockAttributes( clientId )?.[ attributeKey ];
			requestInterceptorBypass( clientId );
			registry.batch( () => {
				updateBlockAttributes( clientId, {
					[ attributeKey ]: removeInlineAdditionRange(
						value,
						start,
						end
					),
				} );
				selectionChange( clientId, attributeKey, start, start );
			} );
		},
		[
			registry,
			getBlockAttributes,
			updateBlockAttributes,
			selectionChange,
			requestInterceptorBypass,
			resetRun,
		]
	);

	// Selection delete: wrap the whole selected range in one marker.
	const deleteSelection = useCallback(
		async ( selection: {
			clientId: string;
			attributeKey: string;
			start: number;
			end: number;
		} ) => {
			const { clientId, attributeKey, start, end } = selection;
			resetRun();
			const { text: textBefore } = readValueMetrics(
				getBlockAttributes( clientId )?.[ attributeKey ]
			);
			try {
				const id = await openDeletionNote( clientId, attributeKey );
				/*
				 * The offsets were resolved before the note round trip. If
				 * the intent changed or the text moved underneath them in the
				 * meantime, the marker would land in Editing intent or over
				 * the wrong run: drop the gesture and its note instead.
				 */
				const stillSuggesting =
					unlock(
						registry.select( STORE_NAME )
					).getEditorIntent() === EDITOR_INTENT_SUGGEST;
				const value = getBlockAttributes( clientId )?.[ attributeKey ];
				const stillValid =
					stillSuggesting &&
					isDeletionTargetUnchanged( textBefore, value ) &&
					// A repeat of the same delete can have marked the range
					// meanwhile, which leaves the text as it was.
					! deletionRefusal(
						readValueMetrics( value ).formats,
						start,
						end,
						authorToken
					);
				if ( id && stillValid ) {
					writeDeletion( clientId, attributeKey, id, start, end );
				} else if ( id ) {
					cleanupAbandonedNotes( clientId, [ id ] );
				}
			} catch {
				// `createSuggestion` already surfaces a notice on failure.
			}
		},
		[
			getBlockAttributes,
			openDeletionNote,
			writeDeletion,
			resetRun,
			registry,
			cleanupAbandonedNotes,
			authorToken,
		]
	);

	/*
	 * Delete a selection crossing the author's own markers: their additions
	 * go, their deletions stay, and original text left between them becomes
	 * a new deletion (#73411, B7). False when `deleteAcrossOwnMarkers`
	 * declines, leaving the caller to mark or refuse the range.
	 */
	const deleteAcrossOwnSelection = useCallback(
		( selection: {
			clientId: string;
			attributeKey: string;
			start: number;
			end: number;
		} ) => {
			const { clientId, attributeKey, start, end } = selection;
			const plan = deleteAcrossOwnMarkers(
				getBlockAttributes( clientId )?.[ attributeKey ],
				start,
				end,
				authorId === null || authorId === undefined
					? null
					: String( authorId )
			);
			if ( ! plan ) {
				return false;
			}
			resetRun();
			requestInterceptorBypass( clientId );
			registry.batch( () => {
				updateBlockAttributes( clientId, {
					[ attributeKey ]: plan.value,
				} );
				selectionChange( clientId, attributeKey, start, start );
			} );
			if ( plan.deletion ) {
				deleteSelection( {
					clientId,
					attributeKey,
					...plan.deletion,
				} );
			}
			return true;
		},
		[
			registry,
			getBlockAttributes,
			updateBlockAttributes,
			selectionChange,
			requestInterceptorBypass,
			deleteSelection,
			resetRun,
			authorId,
		]
	);

	// Collapsed-cursor delete: mark one character and grow on repeats. All
	// range arithmetic snaps to grapheme boundaries so surrogate pairs, ZWJ
	// sequences, and combining marks are marked whole — a code-unit step would
	// split them and serialize a lone surrogate (rendered as U+FFFD).
	const deleteCharacter = useCallback(
		async (
			clientId: string,
			attributeKey: string,
			pos: number,
			isBackward: boolean,
			text: string
		) => {
			const run = runRef.current;

			// Backspace grows leftward from the marker start (the caret sits
			// there); Delete grows rightward with the caret held at start.
			if (
				isContiguousDeleteRun( run, {
					clientId,
					attributeKey,
					isBackward,
					pos,
				} )
			) {
				const target = collapsedDeleteTarget(
					text,
					pos,
					isBackward,
					run
				);
				if ( ! target ) {
					return;
				}
				// The contiguity check above proved the run exists.
				if ( isBackward ) {
					run!.start = target.start;
					run!.caret = run!.start;
				} else {
					run!.end = target.end;
				}
				writeDeletion(
					clientId,
					attributeKey,
					run!.id,
					run!.start,
					run!.end,
					run!.caret
				);
				return;
			}

			// Buffer repeats that arrive while a note request is in flight.
			if (
				isBufferedDeleteRepeat( run, {
					clientId,
					attributeKey,
					isBackward,
					pos,
				} )
			) {
				run!.steps += 1;
				return;
			}

			// New run. Anchor the initial single-grapheme range.
			const anchored = collapsedDeleteTarget( text, pos, isBackward );
			if ( ! anchored ) {
				return;
			}
			const { start, end } = anchored;
			const newRun: DeletionRun = {
				clientId,
				attributeKey,
				id: null,
				start,
				end,
				caret: isBackward ? start : pos,
				dir: isBackward ? 'backward' : 'forward',
				steps: 1,
				anchorPos: pos,
			};
			runRef.current = newRun;
			try {
				const id = await openDeletionNote( clientId, attributeKey );
				/*
				 * The range was anchored before the note round trip, and
				 * every keystroke of the run was cancelled, so the deletion
				 * still applies wherever the caret went meanwhile (another
				 * block, a keystroke that is not a delete) as long as the
				 * text around it is intact. When it is not, or Suggestion mode
				 * was left, the buffered keystrokes describe characters that
				 * are no longer there: drop the gesture and its note.
				 */
				const isCurrent = runRef.current === newRun;
				const current =
					getBlockAttributes( clientId )?.[ attributeKey ];
				const stillSuggesting =
					unlock(
						registry.select( STORE_NAME )
					).getEditorIntent() === EDITOR_INTENT_SUGGEST;
				const { text: currentText, formats } =
					readValueMetrics( current );
				const anchor =
					id && stillSuggesting
						? rebaseRunAnchor(
								{ start: newRun.start, end: newRun.end },
								text,
								currentText
							)
						: null;
				if (
					! anchor ||
					deletionRefusal(
						formats,
						anchor.start,
						anchor.end,
						authorToken
					)
				) {
					if ( isCurrent ) {
						resetRun();
					}
					if ( id ) {
						cleanupAbandonedNotes( clientId, [ id ] );
					}
					return;
				}
				const shift = anchor.start - newRun.start;
				/*
				 * The caret only follows the marker while the user is still
				 * at the run: its keystrokes were cancelled, so the DOM caret
				 * still reads `pos`. The store only identifies the field; its
				 * offsets lag the DOM.
				 */
				const liveCaret = readInlineCaret(
					getSelectionStart,
					getSelectionEnd
				);
				const liveRange = readLiveInlineSelection(
					clientId,
					attributeKey
				);
				const followCaret =
					isCurrent &&
					liveCaret?.clientId === clientId &&
					liveCaret?.attributeKey === attributeKey &&
					( ! liveRange ||
						( liveRange.start === pos + shift &&
							liveRange.end === pos + shift ) );
				if ( isCurrent && ! followCaret ) {
					resetRun();
				}
				newRun.id = id;
				const grown = expandBufferedDeleteRun( {
					text: currentText,
					formats,
					start: anchor.start,
					end: anchor.end,
					isBackward,
					repeats: newRun.steps - 1,
					authorToken,
				} );
				newRun.start = grown.start;
				newRun.end = grown.end;
				newRun.caret += shift;
				if ( grown.blocked ) {
					notifyEditRefused( registry );
				}
				if ( isBackward ) {
					newRun.caret = newRun.start;
				}
				writeDeletion(
					clientId,
					attributeKey,
					id,
					newRun.start,
					newRun.end,
					followCaret ? newRun.caret : undefined
				);
			} catch {
				if ( runRef.current === newRun ) {
					resetRun();
				}
			}
		},
		[
			openDeletionNote,
			writeDeletion,
			resetRun,
			cleanupAbandonedNotes,
			getBlockAttributes,
			getSelectionStart,
			getSelectionEnd,
			registry,
			authorToken,
		]
	);

	const onBeforeInput = useCallback(
		( event: any ) => {
			if ( ! event.inputType?.startsWith( 'delete' ) ) {
				resetRun();
				return;
			}
			if ( deleteUnwrittenText( event, event.inputType ) ) {
				return;
			}
			if (
				refuseForeignBlockInput( event, registry, getSelectionStart() )
			) {
				resetRun();
				return;
			}
			/*
			 * Only intercept deletion aimed at the rich text the block-editor
			 * selection points at. The capture listeners see every
			 * contentEditable on the page (sidebar note composer, plugin
			 * editables) while a canvas block can still be "selected", so
			 * anything else must fall through natively — without a
			 * preventDefault.
			 */
			if (
				! isEventTargetSelectedRichText( event, getSelectionStart() )
			) {
				resetRun();
				return;
			}

			/*
			 * The store caret identifies the block and attribute (the
			 * event-target guard above already matched the event against it),
			 * but its OFFSETS are synced from the DOM asynchronously and lag
			 * the live caret under fast typing — so offsets come from the DOM
			 * at input time (`readEventRange`), falling back to the store
			 * offsets when no DOM range resolves. Target ranges are not
			 * consulted for deletion: a delete's target range is already
			 * expanded to the text being removed, while this handler needs
			 * the caret/selection that triggered it to keep collapsed-delete
			 * runs growing a single marker.
			 */
			const anchor = readInlineCaret(
				getSelectionStart,
				getSelectionEnd
			);
			if ( ! anchor ) {
				// Block-level / cross-attribute selection: nothing to anchor to.
				resetRun();
				return;
			}
			const { clientId, attributeKey } = anchor;
			/*
			 * Deleting inside a block that is itself a pending insertion — or
			 * a deferred empty placeholder — shrinks the proposed insertion,
			 * it is not a deletion suggestion of its own. Fall through to the
			 * native delete so it writes through to the real block and the
			 * whole block stays ONE "Insert block" note.
			 */
			if (
				isDeferredInsertion( clientId ) ||
				isPartOfPendingInsertion(
					{ getBlockAttributes, getBlockParents },
					clientId,
					authorId
				)
			) {
				resetRun();
				return;
			}
			const domRange = readEventRange( event, {
				preferTargetRanges: false,
			} );
			const start = domRange ? domRange.start : anchor.start;
			const end = domRange ? domRange.end : anchor.end;
			const value = getBlockAttributes( clientId )?.[ attributeKey ];
			if (
				! canMarkAttribute(
					getBlockAttributes( clientId ),
					attributeKey
				)
			) {
				resetRun();
				return;
			}

			// Selection delete (any delete input type over a range).
			if ( start !== end ) {
				if ( isWithinOwnAddition( value, start, end, authorToken ) ) {
					shrinkOwnAddition(
						event,
						clientId,
						attributeKey,
						start,
						end
					);
					return;
				}
				if (
					deleteAcrossOwnSelection( {
						clientId,
						attributeKey,
						start,
						end,
					} )
				) {
					event.preventDefault();
					return;
				}
				// A selection over someone's deletion (or a mix of the
				// author's own markers) is declined; see `refuseDeletion`.
				// Inside or across someone's addition it is a deletion of
				// its own.
				const refusal = deletionRefusal(
					readValueMetrics( value ).formats,
					start,
					end,
					authorToken
				);
				if ( refusal ) {
					resetRun();
					refuseDeletion( event );
					return;
				}
				event.preventDefault();
				deleteSelection( { clientId, attributeKey, start, end } );
				return;
			}

			// Collapsed-cursor delete.
			const pos = start;
			const { text, formats } = readValueMetrics( value );

			const isBackward = event.inputType === 'deleteContentBackward';
			const isForward = event.inputType === 'deleteContentForward';

			// Single-character delete: mark one character and grow on repeats.
			if ( isBackward || isForward ) {
				/*
				 * Backspace over text the author is still proposing fixes a
				 * typo in the proposal. It is not a deletion suggestion.
				 */
				const own = collapsedDeleteTarget( text, pos, isBackward );
				if (
					own &&
					isWithinOwnAddition(
						value,
						own.start,
						own.end,
						authorToken
					)
				) {
					shrinkOwnAddition(
						event,
						clientId,
						attributeKey,
						own.start,
						own.end
					);
					return;
				}
				/*
				 * A repeat of the run in progress grows the marker it already
				 * opened, so its target comes from the run's far edge rather
				 * than from the caret. This matters for Delete, which parks
				 * the caret at the marker start: without it every repeat would
				 * aim at a character the previous press had already marked,
				 * read as an edit inside an existing marker, and get refused.
				 */
				const run = isContiguousDeleteRun( runRef.current, {
					clientId,
					attributeKey,
					isBackward,
					pos,
				} )
					? runRef.current
					: null;
				const disposition = collapsedDeleteDisposition( {
					text,
					formats,
					pos,
					isBackward,
					run,
					authorToken,
				} );
				if ( disposition !== 'mark' ) {
					// Neither outcome can grow the run, so it ends here.
					resetRun();
					if ( disposition === 'refuse' ) {
						refuseDeletion( event );
					}
					return;
				}
				event.preventDefault();
				deleteCharacter(
					clientId,
					attributeKey,
					pos,
					isBackward,
					text
				);
				return;
			}

			// Word / line delete: resolve the exact range the delete would
			// remove and mark it as one deletion. Closes the seam where these
			// used to fall through to the overlay diff path.
			const range = computeDeleteRange( text, pos, event.inputType );
			if ( ! range ) {
				resetRun();
				return;
			}
			if (
				isWithinOwnAddition(
					value,
					range.start,
					range.end,
					authorToken
				)
			) {
				shrinkOwnAddition(
					event,
					clientId,
					attributeKey,
					range.start,
					range.end
				);
				return;
			}
			// A word/line range over someone's deletion is declined; see
			// `refuseDeletion`.
			const rangeRefusal = deletionRefusal(
				formats,
				range.start,
				range.end,
				authorToken
			);
			if ( rangeRefusal ) {
				resetRun();
				refuseDeletion( event );
				return;
			}
			event.preventDefault();
			deleteSelection( {
				clientId,
				attributeKey,
				start: range.start,
				end: range.end,
			} );
		},
		[
			getSelectionStart,
			getSelectionEnd,
			getBlockAttributes,
			getBlockParents,
			authorId,
			isDeferredInsertion,
			deleteSelection,
			deleteAcrossOwnSelection,
			deleteCharacter,
			deleteUnwrittenText,
			refuseDeletion,
			registry,
			resetRun,
			shrinkOwnAddition,
			authorToken,
		]
	);

	/*
	 * Rich text removes a selection covering all of its text itself, on
	 * `keydown`, so no `beforeinput` follows. The store interceptor then sees
	 * a removal that takes the author's own deletion with it and declines it,
	 * which left a block made only of the author's own markers impossible to
	 * clear (#73411, B7). Take that selection here first, before rich text
	 * does; anything `deleteAcrossOwnMarkers` declines keeps today's path.
	 */
	const onKeyDown = useCallback(
		( event: any ) => {
			if ( event.defaultPrevented ) {
				return;
			}
			/*
			 * Rich text and the block editor act on these keys at `keydown`
			 * (a split, a merge, a block removal), with no `beforeinput` to
			 * cancel, so in a block the post does not own they are declined
			 * here.
			 */
			if (
				[ 'Backspace', 'Delete', 'Enter' ].includes( event.key ) &&
				! event.isComposing &&
				refuseForeignBlockInput( event, registry, getSelectionStart() )
			) {
				return;
			}
			if (
				( event.key !== 'Backspace' && event.key !== 'Delete' ) ||
				! isEventTargetSelectedRichText( event, getSelectionStart() )
			) {
				return;
			}
			// Rich text also merges blocks on `keydown`, at a caret that text
			// typed a moment ago has not moved yet.
			if (
				! event.isComposing &&
				deleteUnwrittenText( event, deleteInputType( event ) )
			) {
				return;
			}
			const anchor = readInlineCaret(
				getSelectionStart,
				getSelectionEnd
			);
			if (
				! anchor ||
				isDeferredInsertion( anchor.clientId ) ||
				isPartOfPendingInsertion(
					{ getBlockAttributes, getBlockParents },
					anchor.clientId,
					authorId
				)
			) {
				return;
			}
			const domRange = readEventRange( event );
			const start = domRange ? domRange.start : anchor.start;
			const end = domRange ? domRange.end : anchor.end;
			if (
				start !== end &&
				deleteAcrossOwnSelection( {
					clientId: anchor.clientId,
					attributeKey: anchor.attributeKey,
					start,
					end,
				} )
			) {
				event.preventDefault();
			}
		},
		[
			getSelectionStart,
			getSelectionEnd,
			getBlockAttributes,
			getBlockParents,
			authorId,
			isDeferredInsertion,
			deleteAcrossOwnSelection,
			deleteUnwrittenText,
			registry,
		]
	);

	// Cut (Cmd/Ctrl+X). `preventDefault` on the `deleteByCut` `beforeinput` does
	// not reliably cancel the removal in Chromium — the `cut` event drives it —
	// so cut is handled on the `cut` event, mirroring how the addition keyboard
	// owns `paste`. The copy half is preserved by writing the selected text to
	// the clipboard ourselves; the delete half becomes a `del` marker instead of
	// removing the text. `cut` fires ahead of the `beforeinput`, so cancelling
	// here stops the `deleteByCut` from also firing (no double-marking).
	const onCut = useCallback(
		( event: any ) => {
			/*
			 * Only intercept a cut aimed at the rich text the block-editor
			 * selection points at — the capture listener sees every
			 * contentEditable on the page (sidebar note composer, plugin
			 * editables); anything else must fall through natively.
			 */
			if (
				! isEventTargetSelectedRichText( event, getSelectionStart() )
			) {
				return;
			}
			/*
			 * Anchor (block + attribute) from the store; offsets from the DOM
			 * truth at cut time (`cut` is a clipboard event with no target
			 * ranges, so this reads the live selection), falling back to the
			 * store offsets. See `onBeforeInput`.
			 */
			const anchor = readInlineCaret(
				getSelectionStart,
				getSelectionEnd
			);
			if ( ! anchor ) {
				resetRun();
				return;
			}
			// As in `onBeforeInput`: a cut inside the author's own pending
			// block edits that proposal, so the native cut runs.
			if (
				isDeferredInsertion( anchor.clientId ) ||
				isPartOfPendingInsertion(
					{ getBlockAttributes, getBlockParents },
					anchor.clientId,
					authorId
				)
			) {
				resetRun();
				return;
			}
			const domRange = readEventRange( event );
			const { clientId, attributeKey } = anchor;
			const start = domRange ? domRange.start : anchor.start;
			const end = domRange ? domRange.end : anchor.end;
			if ( start === end ) {
				// Collapsed caret: nothing selected to cut.
				resetRun();
				return;
			}
			const value = getBlockAttributes( clientId )?.[ attributeKey ];
			// A block the post does not own still takes the copy-only path.
			if (
				! canMarkAttribute(
					getBlockAttributes( clientId ),
					attributeKey
				) &&
				isBlockOwnedByCurrentPost( registry, clientId )
			) {
				resetRun();
				return;
			}
			const { formats, text } = readValueMetrics( value );
			/*
			 * Preserve the copy half of cut: put the selected run on the
			 * clipboard as plain text AND as HTML (so pasting elsewhere keeps
			 * bold/links/other inline formatting), then cancel the browser's
			 * delete so the text is marked for deletion instead of removed.
			 * The copy half runs even when the delete half is declined below,
			 * so a cut over a marker still behaves as a copy.
			 */
			event.clipboardData?.setData?.(
				'text/plain',
				text.slice( start, end )
			);
			const htmlSlice = sliceValueToHTML( value, start, end );
			if ( htmlSlice ) {
				event.clipboardData?.setData?.( 'text/html', htmlSlice );
			}
			event.preventDefault();
			event.stopImmediatePropagation();
			// In a block the post does not own the cut is a copy only.
			if ( ! isBlockOwnedByCurrentPost( registry, clientId ) ) {
				resetRun();
				notifyForeignEditRefused( registry );
				return;
			}
			if (
				deleteAcrossOwnSelection( {
					clientId,
					attributeKey,
					start,
					end,
				} )
			) {
				return;
			}
			// A selection over someone's deletion is declined; see
			// `refuseDeletion`. The `preventDefault` above already cancelled
			// the removal.
			const refusal = deletionRefusal( formats, start, end, authorToken );
			if ( refusal ) {
				resetRun();
				notifyEditRefused( registry );
				return;
			}
			deleteSelection( { clientId, attributeKey, start, end } );
		},
		[
			getSelectionStart,
			getSelectionEnd,
			getBlockAttributes,
			getBlockParents,
			authorId,
			isDeferredInsertion,
			deleteSelection,
			deleteAcrossOwnSelection,
			registry,
			resetRun,
			authorToken,
		]
	);

	useEffect( () => {
		if ( ! isSuggestMode ) {
			resetRun();
			return undefined;
		}
		const docs = getCandidateDocuments();
		const listener = ( event: any ) => onBeforeInput( event );
		const cutListener = ( event: any ) => onCut( event );
		const keyDownListener = ( event: any ) => onKeyDown( event );
		// Capture phase so we cancel the edit before RichText/the browser apply
		// it. `selectedBlockClientId` is in the deps so the listener re-attaches
		// once the canvas iframe (and its document) has mounted.
		for ( const doc of docs ) {
			doc.addEventListener( 'beforeinput', listener, true );
			doc.addEventListener( 'cut', cutListener, true );
			doc.addEventListener( 'keydown', keyDownListener, true );
		}
		return () => {
			for ( const doc of docs ) {
				doc.removeEventListener( 'beforeinput', listener, true );
				doc.removeEventListener( 'cut', cutListener, true );
				doc.removeEventListener( 'keydown', keyDownListener, true );
			}
		};
	}, [
		isSuggestMode,
		selectedBlockClientId,
		onBeforeInput,
		onCut,
		onKeyDown,
		resetRun,
	] );

	return null;
}
