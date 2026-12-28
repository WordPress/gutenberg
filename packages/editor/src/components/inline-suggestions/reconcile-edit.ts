import { RichTextData, slice, toHTMLString } from '@wordpress/rich-text';
import { toRichTextRecord } from './rich-text-record';
import {
	SUGGESTION_ID_ATTRIBUTE,
	SUGGESTION_AUTHOR_ATTRIBUTE,
	SUGGESTION_TYPE_ADDITION,
	SUGGESTION_TYPE_DELETION,
	isSuggestionFormat,
	suggestionMarkerListsAt,
	suggestionMarkersIn,
} from './format';
import { classifyOverlap } from './overlap';
import type { OverlapBlocking, OverlapReason } from './overlap';
import {
	buildSuggestionMarkerAttributes,
	findAdditionRange,
	formatsAdditionRunToExtend,
	insertInlineAddition,
	growInlineAddition,
	removeInlineAdditionRange,
	wrapSuggestionMarker,
} from './operations';

/**
 * Phase 1 of the overlay-retirement work (#73411): derive a suggestion edit
 * from a value change instead of from input-event types.
 *
 * The legacy capture-phase `beforeinput` handlers only recognise a narrow set of
 * `inputType` strings (`insertText`, `deleteContentBackward/Forward`, single-
 * line paste); word/line deletes, cut, autocorrect, IME, and drag-drop "seam"
 * through to the overlay diff path. These functions are input-type-agnostic:
 * given the value before and after an edit they compute what changed and how it
 * maps to inline `<mark>` markers, so any edit that changes the text is captured
 * uniformly.
 *
 * The work is split so the tricky part is pure and testable:
 *   - `analyzeTextEdit` reduces a prev/next text pair to one contiguous edit.
 *   - `planEditMarkers` decides how that edit maps to marker actions, honouring
 *     markers already in the value (grow an open addition, leave an existing
 *     deletion alone, etc.). It allocates no ids and writes nothing, so it can
 *     be exhaustively unit-tested; the applier/wiring resolves note ids and
 *     executes the plan.
 */

export interface TextEdit {
	/** What the edit did. */
	kind: 'insert' | 'delete' | 'replace' | 'none';
	/** Prev-value offset where the change starts. */
	start: number;
	/** Prev-value offset where the changed (removed) region ends; equals `start` for a pure insert. */
	end: number;
	/** Text present in next but not prev at the change. */
	insertedText: string;
	/** Text present in prev but not next at the change. */
	removedText: string;
}

const isHighSurrogate = ( text: string, index: number ) => {
	const code = text.charCodeAt( index );
	return code >= 0xd800 && code <= 0xdbff;
};

const isLowSurrogate = ( text: string, index: number ) => {
	const code = text.charCodeAt( index );
	return code >= 0xdc00 && code <= 0xdfff;
};

/**
 * Reduce a previous/next plain-text pair to a single contiguous edit by trimming
 * the common prefix and suffix. A single user action (type, delete, cut, paste,
 * autocorrect, IME commit) changes one contiguous region, so prefix/suffix
 * trimming recovers it exactly without an O(n*m) diff.
 *
 * @param prevText Text before the edit.
 * @param nextText Text after the edit.
 * @return The normalized edit.
 */
export function analyzeTextEdit(
	prevText: string | undefined,
	nextText: string | undefined
): TextEdit {
	const prev = typeof prevText === 'string' ? prevText : '';
	const next = typeof nextText === 'string' ? nextText : '';

	if ( prev === next ) {
		return {
			kind: 'none',
			start: 0,
			end: 0,
			insertedText: '',
			removedText: '',
		};
	}

	const maxPrefix = Math.min( prev.length, next.length );
	let prefix = 0;
	while ( prefix < maxPrefix && prev[ prefix ] === next[ prefix ] ) {
		prefix++;
	}

	// Never split a surrogate pair: an emoji whose high surrogate matches
	// would otherwise leave lone halves in the removed and inserted text.
	if ( prefix > 0 && isHighSurrogate( prev, prefix - 1 ) ) {
		prefix--;
	}

	let suffix = 0;
	const maxSuffix = Math.min( prev.length - prefix, next.length - prefix );
	while (
		suffix < maxSuffix &&
		prev[ prev.length - 1 - suffix ] === next[ next.length - 1 - suffix ]
	) {
		suffix++;
	}
	if ( suffix > 0 && isLowSurrogate( prev, prev.length - suffix ) ) {
		suffix--;
	}

	const removedText = prev.slice( prefix, prev.length - suffix );
	const insertedText = next.slice( prefix, next.length - suffix );

	let kind: TextEdit[ 'kind' ];
	if ( removedText && insertedText ) {
		kind = 'replace';
	} else if ( insertedText ) {
		kind = 'insert';
	} else {
		kind = 'delete';
	}

	return {
		kind,
		start: prefix,
		end: prev.length - suffix,
		insertedText,
		removedText,
	};
}

/**
 * Cap on how far a replacement is widened toward its word boundaries, so a
 * one-character correction in a very long word stays readable.
 */
const MAX_WORD_WIDEN_CHARS = 40;

let wordSegmenter: Intl.Segmenter | undefined;

/**
 * The bounds of the word an offset falls inside.
 *
 * @param text   Plain text.
 * @param offset Offset between two characters.
 * @return The word's bounds, or the offset twice when it is already on a word
 *         boundary.
 */
function wordBoundsAt( text: string, offset: number ): [ number, number ] {
	wordSegmenter ??= new Intl.Segmenter( undefined, { granularity: 'word' } );
	const segment = wordSegmenter.segment( text ).containing( offset );
	return segment && segment.index < offset
		? [ segment.index, segment.index + segment.segment.length ]
		: [ offset, offset ];
}

/**
 * Widen a replacement to the whole words it lands inside.
 *
 * `analyzeTextEdit` trims the common prefix and suffix, which is exactly right
 * for locating the edit but wrong for describing it: correcting "teh" to "the"
 * shares a leading "t" and a trailing "e", so the raw edit is delete "eh",
 * insert "he". That renders in the canvas as "tehhe" and in the sidebar as two
 * notes quoting fragments of words, neither of which a reviewer can act on.
 * Snapping both ends out to the surrounding word boundaries proposes the
 * correction the way a person would describe it: replace "teh" with "the".
 * An end already on a word boundary stays put, so punctuation next to a
 * replaced word, and the next word in text without spaces, are left alone.
 *
 * The prefix and suffix are shared by construction, so extending the range in
 * the previous text extends it by the identical characters in the next text.
 *
 * @param prevText     Text before the edit.
 * @param nextText     Text after the edit.
 * @param edit         The trimmed edit from `analyzeTextEdit`.
 * @param [isUnmarked] Predicate reporting whether a prev-text range
 *                     is free of suggestion markers; widening into a
 *                     marker is declined so the narrow edit is used.
 * @return The widened edit, or the original when it can't widen.
 */
export function widenReplaceToWords(
	prevText: string,
	nextText: string,
	edit: TextEdit,
	isUnmarked?: ( start: number, end: number ) => boolean
): TextEdit {
	if ( edit.kind !== 'replace' ) {
		return edit;
	}
	let start = Math.max(
		wordBoundsAt( prevText, edit.start )[ 0 ],
		edit.start - MAX_WORD_WIDEN_CHARS
	);
	let end = Math.min(
		wordBoundsAt( prevText, edit.end )[ 1 ],
		edit.end + MAX_WORD_WIDEN_CHARS
	);
	// The cap can land inside a surrogate pair; leave the whole pair out.
	if (
		isLowSurrogate( prevText, start ) &&
		isHighSurrogate( prevText, start - 1 )
	) {
		start++;
	}
	if (
		isLowSurrogate( prevText, end ) &&
		isHighSurrogate( prevText, end - 1 )
	) {
		end--;
	}

	if ( start === edit.start && end === edit.end ) {
		return edit;
	}
	if ( typeof isUnmarked === 'function' && ! isUnmarked( start, end ) ) {
		return edit;
	}

	return {
		...edit,
		start,
		end,
		removedText: prevText.slice( start, end ),
		insertedText: nextText.slice(
			start,
			nextText.length - ( prevText.length - end )
		),
	};
}

/**
 * The `add` markers at a character, outermost first.
 *
 * @param record Rich-text record.
 * @param index  Character index.
 * @return Addition markers.
 */
function additionsAt( record: any, index: number ): any[] {
	return suggestionMarkerListsAt( record.formats?.[ index ] ).add;
}

/**
 * The ids of every marker at a character.
 *
 * @param record Rich-text record.
 * @param index  Character index.
 * @return Marker ids.
 */
function markerIdsAt( record: any, index: number ): string[] {
	return suggestionMarkersIn( record.formats?.[ index ] ).map( ( format ) =>
		String( format.attributes?.[ SUGGESTION_ID_ATTRIBUTE ] )
	);
}

function markerId( format: any ) {
	return format?.attributes?.[ SUGGESTION_ID_ATTRIBUTE ] ?? null;
}

/**
 * Whether the marker belongs to the given author. An unauthored marker matches
 * only an unknown author, the same rule `formatsAdditionRunToExtend` applies.
 *
 * @param format      Suggestion format object.
 * @param authorToken Current author id as a string, or null when unknown.
 * @return True when the author may act on the marker as their own.
 */
function isOwnMarker( format: any, authorToken: string | null ) {
	return (
		String( format?.attributes?.[ SUGGESTION_AUTHOR_ATTRIBUTE ] ?? '' ) ===
		( authorToken ?? '' )
	);
}

/**
 * HTML of the inserted run when it carries inline formatting or objects of its
 * own, so the proposed addition can be marked up rather than flattened to plain
 * text — a pasted `<strong>`/`<a href>` or an inline image reaches the block as
 * a new `content` value, and diffing only `record.text` would drop it. An
 * image is an object replacement character, which plain text cannot carry.
 *
 * Returns null when the run is plain text, so the plain-text path stays exactly
 * as it was. A suggestion marker the run inherited from a neighbouring marker
 * is left out of the HTML: the caller stamps the run's own marker, and keeping
 * the inherited one would nest one marker inside another.
 *
 * @param nextRecord Rich-text record of the value after the edit.
 * @param edit       Normalized edit from `analyzeTextEdit`.
 * @return HTML of the inserted run, or null.
 */
function insertedRunHTML( nextRecord: any, edit: TextEdit ): string | null {
	if ( ! nextRecord || ! edit.insertedText ) {
		return null;
	}
	const run = slice(
		nextRecord,
		edit.start,
		edit.start + edit.insertedText.length
	);
	const formats = run.formats.map( ( stack: any ) => {
		const kept = Array.isArray( stack )
			? stack.filter( ( f: any ) => ! isSuggestionFormat( f ) )
			: [];
		return kept.length ? kept : undefined;
	} );
	if ( ! formats.some( Boolean ) && ! run.replacements.some( Boolean ) ) {
		return null;
	}
	return toHTMLString( { value: { ...run, formats } as any } );
}

/**
 * Why a plan refused an edit, and whose marker was in the way, for the
 * refusal message.
 */
export interface EditRefusal {
	reason: OverlapReason;
	blocking?: OverlapBlocking;
}

export interface MarkerAction {
	/** Action kind. */
	type: 'insert-add' | 'grow-add' | 'wrap-del' | 'remove-add' | 'replace';
	/** Text to insert/append (insert-add, grow-add, replace). */
	text?: string;
	/** HTML of the inserted run when it carries formatting or objects (insert-add, grow-add, replace). */
	html?: string;
	/** Insertion offset (insert-add, grow-add). */
	at?: number;
	/** Range start (wrap-del, remove-add, replace). */
	start?: number;
	/** Range end (wrap-del, remove-add, replace). */
	end?: number;
	/** Existing marker id to reuse (grow-add, remove-add). */
	id?: string;
	/** True when the action needs a freshly created note/id. */
	newNote?: boolean;
}

/**
 * Decide how a text edit maps to inline-suggestion marker actions, against the
 * markers already present in the value. All offsets are in the *previous*
 * value, which is where the actions apply (the edit is re-expressed as markers
 * on the original text rather than committed as-is).
 *
 * Handled cleanly:
 *   - insert into unmarked text                       -> new `add` marker
 *   - insert inside, or at the trailing edge of, the
 *     author's own `add` marker                       -> grow that marker
 *   - delete unmarked text                            -> new `del` marker (kept, struck through)
 *   - insert inside another author's `add` marker      -> new `add` nested in it
 *   - delete text inside or over another author's
 *     `add` or `del` marker                           -> new `del` nested in or stacked on it
 *   - delete the author's own `add` text              -> remove that text, and the marker with the last of it
 *   - replace unmarked text (type-over)               -> one `replace`: `add` for the new text, then `del` over the old, under one id
 *
 * An edit over the author's own markers that none of these covers returns no
 * actions and a refusal.
 *
 * @param prevValue        Block attribute value before the edit.
 * @param nextValue        Block attribute value after the edit.
 * @param options
 * @param options.authorId Current author id; gates growing/removing the author's own markers.
 * @return The marker plan.
 */
export function planEditMarkers(
	prevValue: any,
	nextValue: any,
	{ authorId }: { authorId?: number | string } = {}
): { kind: string; actions: MarkerAction[]; refusal?: EditRefusal } {
	// The appliers only mark `RichTextData`; planning a plain string would open
	// a note that never gets a marker.
	if ( ! ( prevValue instanceof RichTextData ) ) {
		return { kind: 'none', actions: [] };
	}
	const record = toRichTextRecord( prevValue );
	if ( ! record ) {
		return { kind: 'none', actions: [] };
	}

	const nextRecord = toRichTextRecord( nextValue );
	const edit = analyzeTextEdit(
		record.text,
		nextRecord ? nextRecord.text : ''
	);

	if ( edit.kind === 'none' ) {
		return { kind: 'none', actions: [] };
	}

	const authorToken =
		authorId !== undefined && authorId !== null ? String( authorId ) : null;

	// The innermost of the author's own additions that every character in
	// [start, end) carries, or null when there is none.
	const uniformOwnAddition = ( start: number, end: number ) => {
		if ( start >= end ) {
			return null;
		}
		let ids = additionsAt( record, start )
			.filter( ( format ) => isOwnMarker( format, authorToken ) )
			.map( markerId );
		for ( let i = start + 1; i < end && ids.length; i++ ) {
			const here = additionsAt( record, i ).map( markerId );
			ids = ids.filter( ( id ) => here.includes( id ) );
		}
		return ids.length ? ids[ ids.length - 1 ] : null;
	};

	// Whether [start, end) is entirely free of suggestion markers.
	const isUnmarked = ( start: number, end: number ) => {
		for ( let i = start; i < end; i++ ) {
			if ( markerIdsAt( record, i ).length ) {
				return false;
			}
		}
		return true;
	};

	if ( edit.kind === 'insert' ) {
		/*
		 * Grow the author's own pending addition when the insertion point sits
		 * inside it or at its trailing edge, rather than opening a second
		 * suggestion over the same words. Nesting a new marker inside an
		 * existing one splits it into two disjoint `<mark>` elements sharing an
		 * id and leaves two notes claiming the same characters (#73411, finding
		 * F-06).
		 */
		const extendable = formatsAdditionRunToExtend(
			record.formats,
			edit.start,
			authorToken
		);
		if ( extendable ) {
			const html = insertedRunHTML( nextRecord, edit );
			return {
				kind: 'insert',
				actions: [
					{
						type: 'grow-add',
						id: extendable.id,
						text: edit.insertedText,
						...( html ? { html } : {} ),
						at: edit.start,
					},
				],
			};
		}
		/*
		 * Inside someone's addition the new text nests in it; inside
		 * someone's deletion it sits between the deletion's halves; inside a
		 * formatting change it is an addition of its own, next to (not part
		 * of) that change.
		 */
		const verdict = classifyOverlap( record.formats, {
			gesture: 'insert',
			start: edit.start,
			end: edit.start,
			authorToken,
		} );
		if ( verdict.verdict === 'refuse' ) {
			return {
				kind: 'insert',
				actions: [],
				refusal: {
					reason: verdict.reason!,
					blocking: verdict.blocking,
				},
			};
		}
		const html = insertedRunHTML( nextRecord, edit );
		return {
			kind: 'insert',
			actions: [
				{
					type: 'insert-add',
					at: edit.start,
					text: edit.insertedText,
					...( html ? { html } : {} ),
					newNote: true,
				},
			],
		};
	}

	if ( edit.kind === 'delete' ) {
		// The author removing text of their own pending addition: drop it.
		// Another author's addition is not theirs to withdraw; deleting in it
		// proposes a deletion inside it instead (below).
		const addId = uniformOwnAddition( edit.start, edit.end );
		if ( addId !== null ) {
			return {
				kind: 'delete',
				actions: [
					{
						type: 'remove-add',
						id: addId,
						start: edit.start,
						end: edit.end,
					},
				],
			};
		}
		/*
		 * Unmarked text, text inside someone else's addition, across it and
		 * plain text, over a formatting change, or over someone else's
		 * deletion (a second deletion of the same words): a new deletion.
		 * Over a mix of the author's own markers there is no marker action
		 * to plan; the empty plan reads as "not handled" to
		 * `maybeHandleContentEdit`, so the edit is declined rather than
		 * applied in place or silently discarded.
		 */
		const verdict = classifyOverlap( record.formats, {
			gesture: 'delete',
			start: edit.start,
			end: edit.end,
			authorToken,
		} );
		if ( verdict.verdict === 'refuse' ) {
			return {
				kind: 'delete',
				actions: [],
				refusal: {
					reason: verdict.reason!,
					blocking: verdict.blocking,
				},
			};
		}
		return {
			kind: 'delete',
			actions: [
				{
					type: 'wrap-del',
					start: edit.start,
					end: edit.end,
					newNote: true,
				},
			],
		};
	}

	// replace (type-over): over unmarked text, or text someone only
	// reformatted. Widening to words stays out of marked text.
	const replaceEdit = widenReplaceToWords(
		record.text,
		nextRecord ? nextRecord.text : '',
		edit,
		isUnmarked
	);
	const replaceVerdict = classifyOverlap( record.formats, {
		gesture: 'type-over',
		start: replaceEdit.start,
		end: replaceEdit.end,
		authorToken,
	} );
	if ( replaceVerdict.verdict === 'allow' ) {
		// Widening moves both ends together, so the widened range still spans
		// exactly the inserted run in `nextRecord`.
		const html = insertedRunHTML( nextRecord, replaceEdit );
		return {
			kind: 'replace',
			actions: [
				{
					type: 'replace',
					start: replaceEdit.start,
					end: replaceEdit.end,
					text: replaceEdit.insertedText,
					...( html ? { html } : {} ),
					newNote: true,
				},
			],
		};
	}
	return {
		kind: 'replace',
		actions: [],
		refusal: {
			reason: replaceVerdict.reason!,
			blocking: replaceVerdict.blocking,
		},
	};
}

/**
 * Execute a marker plan against a value, returning the marked value. Pure: the
 * caller resolves note ids (creating one note per `newNote` action) and passes
 * them in `ids`, in the same order the actions appear; this only writes markers.
 *
 * @param value            Block attribute value to mark (RichTextData or other).
 * @param actions          Plan from `planEditMarkers`.
 * @param options
 * @param options.authorId Author id stamped on new markers.
 * @param options.ids      Note ids for the `newNote` actions, in order.
 * @return The value with markers applied (unchanged when nothing applies).
 */
export function applyEditPlan(
	value: any,
	actions: MarkerAction[],
	{
		authorId,
		ids = [],
	}: { authorId?: number | string; ids?: Array< number | string > } = {}
): any {
	let result = value;
	let idIndex = 0;

	for ( const action of actions ) {
		switch ( action.type ) {
			case 'insert-add': {
				const id = ids[ idIndex++ ];
				result = insertInlineAddition( result, {
					text: action.text,
					html: action.html,
					attributes: buildSuggestionMarkerAttributes( {
						id,
						type: SUGGESTION_TYPE_ADDITION,
						authorId,
					} ),
					start: action.at,
					end: action.at,
				} );
				break;
			}
			case 'grow-add': {
				const range = findAdditionRange( result, action.id! );
				if ( ! range ) {
					break;
				}
				result = growInlineAddition( result, {
					text: action.text!,
					html: action.html,
					attributes: buildSuggestionMarkerAttributes( {
						id: action.id!,
						type: SUGGESTION_TYPE_ADDITION,
						authorId,
					} ),
					markerStart: range.start,
					markerEnd: range.end,
					at: action.at,
				} );
				break;
			}
			case 'wrap-del': {
				const id = ids[ idIndex++ ];
				const wrapped = wrapSuggestionMarker( result, {
					kind: 'del',
					attributes: buildSuggestionMarkerAttributes( {
						id,
						type: SUGGESTION_TYPE_DELETION,
						authorId,
					} ),
					start: action.start!,
					end: action.end!,
				} );
				if ( wrapped ) {
					result = wrapped;
				}
				break;
			}
			case 'replace': {
				// The same markers typing over a selection writes: the new
				// text ahead of the text it replaces, one id for both.
				const id = ids[ idIndex++ ];
				const wrapped = wrapSuggestionMarker( result, {
					kind: 'del',
					attributes: buildSuggestionMarkerAttributes( {
						id,
						type: SUGGESTION_TYPE_DELETION,
						authorId,
					} ),
					start: action.start!,
					end: action.end!,
				} );
				result = insertInlineAddition( wrapped ?? result, {
					text: action.text,
					html: action.html,
					attributes: buildSuggestionMarkerAttributes( {
						id,
						type: SUGGESTION_TYPE_ADDITION,
						authorId,
					} ),
					start: action.start,
					end: action.start,
				} );
				break;
			}
			case 'remove-add': {
				result = removeInlineAdditionRange(
					result,
					action.start!,
					action.end!
				);
				break;
			}
		}
	}

	return result;
}
