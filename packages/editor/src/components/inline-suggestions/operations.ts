import {
	RichTextData,
	concat,
	create,
	insert,
	remove,
} from '@wordpress/rich-text';
import { toRichTextRecord } from './rich-text-record';
import {
	SUGGESTION_CLASS_PROBE,
	SUGGESTION_ID_ATTRIBUTE,
	SUGGESTION_TYPE_ATTRIBUTE,
	SUGGESTION_AUTHOR_ATTRIBUTE,
	SUGGESTION_TYPE_ADDITION,
	SUGGESTION_TYPE_DELETION,
	SUGGESTION_TYPE_FORMAT,
	addSuggestionMarker,
	canonicalizeSuggestionStack,
	findSuggestionRange,
	isSameSuggestion,
	isSuggestionFormat,
	removeSuggestionMarker,
	suggestionFormatNameFor,
	suggestionKindOf,
	suggestionMarkerId,
	suggestionMarkerListsAt,
	suggestionMarkersIn,
} from './format';
import type { SuggestionMarkerKind } from './format';

/**
 * Build the attribute map for a suggestion marker. Pins the marker
 * contract in one place: the id links to the persisted suggestion (its comment
 * id), the type is `del` or `add`, and the author tags the marker so per-author
 * attribution survives reload and reviewer view. The author attribute is
 * omitted when no author id is known.
 *
 * @param options
 * @param options.id       Suggestion (comment) id.
 * @param options.type     Marker kind.
 * @param options.authorId Author user id.
 * @return Marker attributes for `wrapInlineMarker`.
 */
export function buildSuggestionMarkerAttributes( {
	id,
	type,
	authorId,
}: {
	id: number | string;
	type: 'del' | 'add' | 'format';
	authorId?: number | string | null;
} ): Record< string, string > {
	return {
		[ SUGGESTION_ID_ATTRIBUTE ]: String( id ),
		[ SUGGESTION_TYPE_ATTRIBUTE ]: type,
		...( authorId !== undefined && authorId !== null
			? { [ SUGGESTION_AUTHOR_ATTRIBUTE ]: String( authorId ) }
			: {} ),
	};
}

/**
 * Whether any character in `[start, end)` of a per-character format-stack array
 * already carries a suggestion marker of any kind.
 *
 * Interception paths use this to tell plain text from text that already
 * carries a suggestion.
 *
 * @param formats Per-character format stacks (from `create()`).
 * @param start   Range start (inclusive).
 * @param end     Range end (exclusive).
 * @return True when a suggestion format covers any character in range.
 */
export function formatsRangeHasSuggestion(
	formats: any,
	start: number,
	end: number
): boolean {
	if ( ! Array.isArray( formats ) ) {
		return false;
	}
	const from = Math.max( 0, start );
	const to = Math.min( end, formats.length );
	for ( let i = from; i < to; i++ ) {
		const stack = formats[ i ];
		if ( Array.isArray( stack ) && stack.some( isSuggestionFormat ) ) {
			return true;
		}
	}
	return false;
}

/**
 * The `add` markers covering a character, outermost first.
 *
 * @param formats Per-character format stacks (from `create()`).
 * @param index   Character index.
 * @return The addition markers at that character.
 */
function additionMarkersAt( formats: any, index: number ): any[] {
	return suggestionMarkerListsAt( formats[ index ] ).add;
}

/**
 * Whether a character carries the `add` marker of a suggestion.
 *
 * @param formats Per-character format stacks (from `create()`).
 * @param index   Character index.
 * @param id      Note id.
 * @return True when it does.
 */
function carriesAddition( formats: any, index: number, id: string ) {
	return additionMarkersAt( formats, index ).some(
		( marker ) => suggestionMarkerId( marker ) === id
	);
}

/**
 * The `add` markers that enclose a gap: carried by the characters on both
 * sides of it. Text entered in the gap is inside those additions, so it
 * carries them too (a nested addition rides on the one it was typed into).
 *
 * @param formats     Per-character format stacks (from `create()`).
 * @param before      Index of the character before the gap.
 * @param after       Index of the character after the gap.
 * @param [excludeId] Note id to leave out (the addition being written).
 * @return The enclosing addition markers, outermost first.
 */
function enclosingAdditions(
	formats: any,
	before: number,
	after: number,
	excludeId?: string
): any[] {
	if ( ! Array.isArray( formats ) || before < 0 || after >= formats.length ) {
		return [];
	}
	return additionMarkersAt( formats, before ).filter( ( marker ) => {
		const id = suggestionMarkerId( marker );
		return id !== excludeId && carriesAddition( formats, after, id );
	} );
}

/**
 * The pending `add` marker that text entered at `offset` should extend, rather
 * than opening a second suggestion nested inside the first.
 *
 * A caret sitting inside — or at the trailing edge of — the suggester's own
 * pending addition is a caret inside text that is already proposed. More typed
 * there is more of the same proposal, so it belongs to the same marker and the
 * same note. Inserting a *new* marker at that offset instead splits the
 * enclosing one into two disjoint `<mark>` elements sharing one id, leaves two
 * notes claiming the same characters, and makes accept/reject incoherent —
 * accepting the inner note while rejecting the outer keeps the new text and
 * drops the text it was typed into (#73411, finding F-06).
 *
 * The marker to the LEFT of the caret is the one that grows, which covers both
 * a caret strictly inside the run and one at its trailing edge. A caret at the
 * marker's *leading* edge is deliberately not matched: the character before it
 * is unmarked, so the new text is as plausibly a fresh addition, and starting a
 * separate marker there fragments nothing.
 *
 * Conservative elsewhere too. The marker has to be an `add` marker authored
 * by the person making this edit (where additions are stacked, the innermost
 * of theirs), and unfragmented — a marker whose id also appears elsewhere in
 * the value cannot be re-stamped as one range. An editor whose own id is
 * unknown counts as unauthored, matching only a marker that carries no author
 * either.
 *
 * @param formats       Per-character format stacks (from `create()`).
 * @param offset        Caret offset.
 * @param [authorToken] Id of the author making the edit, as a
 *                      string; `null`/omitted matches only a marker
 *                      with no author.
 * @return The marker's range, or null.
 */
export function formatsAdditionRunToExtend(
	formats: any,
	offset: number,
	authorToken?: string | null
): { id: string; start: number; end: number } | null {
	if (
		! Array.isArray( formats ) ||
		offset <= 0 ||
		offset > formats.length
	) {
		return null;
	}
	/*
	 * Extending re-attributes nothing: the marker and its note stay the
	 * original author's, so only that author may grow it. An unknown editor
	 * therefore matches an unauthored marker only — growing someone else's
	 * would re-stamp their span with no `data-author` and fold this text into
	 * their note. Among stacked additions the innermost of the author's own
	 * is the one being typed in.
	 */
	const own = additionMarkersAt( formats, offset - 1 )
		.filter(
			( marker ) =>
				String(
					marker.attributes?.[ SUGGESTION_AUTHOR_ATTRIBUTE ] ?? ''
				) === ( authorToken ?? '' )
		)
		.pop();
	const id = own ? suggestionMarkerId( own ) : '';
	if ( ! id ) {
		return null;
	}
	// A replacement's `del` run shares this id; only the `add` run grows.
	const idAt = ( index: number ) => carriesAddition( formats, index, id );
	let start = offset - 1;
	while ( start > 0 && idAt( start - 1 ) ) {
		start--;
	}
	let end = offset;
	while ( end < formats.length && idAt( end ) ) {
		end++;
	}
	// A marker already split into fragments (an earlier nested insert, a
	// copy/paste) has no single range to grow.
	for ( let i = 0; i < formats.length; i++ ) {
		if ( ( i < start || i >= end ) && idAt( i ) ) {
			return null;
		}
	}
	/*
	 * Growing re-applies the `add` marker over the run. Another author's
	 * deletion or formatting change nested in it is a marker of another kind,
	 * which re-applying leaves alone, so it does not stop the run growing.
	 */
	return { id, start, end };
}

/**
 * Whether any character in `[start, end)` of a block attribute value already
 * carries a suggestion marker. Value-level convenience wrapper around
 * `formatsRangeHasSuggestion` tolerating plain strings and non-rich values.
 *
 * @param value Block attribute value (RichTextData, string, or other).
 * @param start Range start (inclusive).
 * @param end   Range end (exclusive).
 * @return True when a suggestion format covers any character in range.
 */
export function valueRangeHasSuggestion(
	value: any,
	start: number,
	end: number
): boolean {
	if ( value instanceof RichTextData ) {
		return formatsRangeHasSuggestion( value.formats, start, end );
	}
	if (
		typeof value !== 'string' ||
		! value.includes( SUGGESTION_CLASS_PROBE )
	) {
		// Quick reject: no marker markup, nothing to overlap.
		return false;
	}
	return formatsRangeHasSuggestion(
		create( { html: value } ).formats,
		start,
		end
	);
}

/**
 * The pending `add` marker in a block attribute value that text entered at
 * `offset` should extend. Value-level convenience wrapper around
 * `formatsAdditionRunToExtend` tolerating plain strings and non-rich values.
 *
 * @param value         Block attribute value (RichTextData, string, or other).
 * @param offset        Caret offset.
 * @param [authorToken] Id of the author making the edit, as a string.
 * @return The marker's range, or null.
 */
export function valueAdditionRunToExtend(
	value: any,
	offset: number,
	authorToken?: string | null
): { id: string; start: number; end: number } | null {
	if ( value instanceof RichTextData ) {
		return formatsAdditionRunToExtend( value.formats, offset, authorToken );
	}
	if (
		typeof value !== 'string' ||
		! value.includes( SUGGESTION_CLASS_PROBE )
	) {
		// Quick reject: no marker markup, nothing to extend.
		return null;
	}
	return formatsAdditionRunToExtend(
		create( { html: value } ).formats,
		offset,
		authorToken
	);
}

/**
 * Remove a suggestion marker's text *and* its marker, by id. The proposed-for-
 * removal text disappears (accepting a deletion) or the proposed-new text is
 * discarded (rejecting an addition) — the two ends of a suggestion that resolve
 * to "the marked run goes away". The range is resolved from the in-content
 * marker on read (never a stored offset), so it stays correct after unrelated
 * edits elsewhere in the value.
 *
 * @param value        Block attribute value (RichTextData or other).
 * @param suggestionId Suggestion (marker) id.
 * @param [type]       Only remove runs whose marker has this type.
 * @return New RichTextData with the marked run removed, or the original value.
 */
/**
 * The runs inside a resolved range whose characters carry a given suggestion
 * id, last run first.
 *
 * `findSuggestionRange` spans first-to-last character carrying the id, so a
 * fragmented marker can interleave ANOTHER suggestion's marker inside the span
 * (e.g. a copy/paste split the run and a second suggestion landed in the gap).
 * Resolving the span wholesale would resolve the inner suggestion too, so
 * callers act on these runs only. Back-to-front, so a caller that removes text
 * keeps earlier offsets valid as the text shrinks.
 *
 * @param record       Rich-text record.
 * @param range        Range returned by `findSuggestionRange`.
 * @param range.start  Range start offset.
 * @param range.end    Range end offset.
 * @param suggestionId Suggestion (marker) id.
 * @param [kind]       Only count characters whose marker is of this kind.
 * @return `[ start, end ]` pairs, last run first.
 */
function runsCarryingId(
	record: any,
	range: { start: number; end: number },
	suggestionId: number | string,
	kind?: SuggestionMarkerKind
): Array< [ number, number ] > {
	const target = String( suggestionId );
	const carriesId = ( index: number ) =>
		record.formats[ index ]?.some(
			( f: any ) =>
				isSuggestionFormat( f ) &&
				f.attributes?.[ SUGGESTION_ID_ATTRIBUTE ] === target &&
				( ! kind || suggestionKindOf( f ) === kind )
		);
	const runs: Array< [ number, number ] > = [];
	let runEnd = null;
	for ( let i = range.end - 1; i >= range.start - 1; i-- ) {
		const hit = i >= range.start && carriesId( i );
		if ( hit && runEnd === null ) {
			runEnd = i + 1;
		} else if ( ! hit && runEnd !== null ) {
			runs.push( [ i + 1, runEnd ] );
			runEnd = null;
		}
	}
	return runs;
}

function removeMarkedRange(
	value: any,
	suggestionId: number | string,
	kind: SuggestionMarkerKind
) {
	if ( ! ( value instanceof RichTextData ) ) {
		return value;
	}
	const range = findSuggestionRange( value, suggestionId );
	if ( ! range ) {
		return value;
	}
	const record = toRichTextRecord( value )!;
	let result = record;
	for ( const [ start, end ] of runsCarryingId(
		record,
		range,
		suggestionId,
		kind
	) ) {
		result = remove( result, start, end );
	}
	return new RichTextData( result as any );
}

/**
 * Drop only a suggestion marker, keeping the text it wrapped, by id. The
 * existing text stays (rejecting a deletion) or the proposed-new text becomes
 * permanent (accepting an addition) — the two ends of a suggestion that resolve
 * to "the marked run stays, the marker goes".
 *
 * Only the given kind's marker with that id is dropped: a deletion,
 * formatting change or addition nested in an accepted addition stays pending,
 * and so does another deletion of the same text.
 *
 * @param value        Block attribute value (RichTextData or other).
 * @param suggestionId Suggestion (marker) id.
 * @param kind         Kind of the marker to unwrap.
 * @return New RichTextData with the marker unwrapped, or the original value.
 */
function unwrapMarker(
	value: any,
	suggestionId: number | string,
	kind: SuggestionMarkerKind
) {
	if ( ! ( value instanceof RichTextData ) ) {
		return value;
	}
	const range = findSuggestionRange( value, suggestionId );
	if ( ! range ) {
		return value;
	}
	const record = toRichTextRecord( value )!;
	let result = record;
	for ( const [ start, end ] of runsCarryingId(
		record,
		range,
		suggestionId,
		kind
	) ) {
		result = removeSuggestionMarker(
			result,
			kind,
			suggestionId,
			start,
			end
		);
	}
	// `concat` gives a format the run shares with the text around it one
	// identity again, so the two serialize as one element.
	return new RichTextData( concat( result ) as any );
}

/**
 * Accept a suggested deletion: drop both the marked text and its marker so the
 * proposed removal becomes permanent.
 *
 * @param value        Block attribute value (RichTextData or other).
 * @param suggestionId Suggestion (marker) id to accept.
 * @return New RichTextData with the marked text removed, or the original value.
 */
export function acceptInlineDeletion(
	value: any,
	suggestionId: number | string
) {
	return removeMarkedRange( value, suggestionId, SUGGESTION_TYPE_DELETION );
}

/**
 * Reject a suggested deletion: keep the text and drop only the marker, so the
 * existing content is preserved and the suggestion goes away.
 *
 * @param value        Block attribute value (RichTextData or other).
 * @param suggestionId Suggestion (marker) id to reject.
 * @return New RichTextData with the marker unwrapped, or the original value.
 */
export function rejectInlineDeletion(
	value: any,
	suggestionId: number | string
) {
	return unwrapMarker( value, suggestionId, SUGGESTION_TYPE_DELETION );
}

/**
 * Accept a suggested addition: keep the proposed text and drop only the marker,
 * so the new content becomes permanent. (Mirror of rejecting a deletion.)
 *
 * @param value        Block attribute value (RichTextData or other).
 * @param suggestionId Suggestion (marker) id to accept.
 * @return New RichTextData with the marker unwrapped, or the original value.
 */
export function acceptInlineAddition(
	value: any,
	suggestionId: number | string
) {
	return unwrapMarker( value, suggestionId, SUGGESTION_TYPE_ADDITION );
}

/**
 * Reject a suggested addition: drop both the proposed text and its marker, so
 * the content returns to its pre-suggestion state. (Mirror of accepting a
 * deletion.)
 *
 * @param value        Block attribute value (RichTextData or other).
 * @param suggestionId Suggestion (marker) id to reject.
 * @return New RichTextData with the marked text removed, or the original value.
 */
export function rejectInlineAddition(
	value: any,
	suggestionId: number | string
) {
	return removeMarkedRange( value, suggestionId, SUGGESTION_TYPE_ADDITION );
}

/**
 * Accept a suggested replacement: the replaced text goes and the new text
 * stays, both under one note id.
 *
 * @param value        Block attribute value (RichTextData or other).
 * @param suggestionId Suggestion (marker) id to accept.
 * @return New RichTextData with the replacement applied, or the original value.
 */
export function acceptInlineReplacement(
	value: any,
	suggestionId: number | string
) {
	return acceptInlineAddition(
		acceptInlineDeletion( value, suggestionId ),
		suggestionId
	);
}

/**
 * Reject a suggested replacement: the new text goes and the replaced text
 * stays, both under one note id.
 *
 * @param value        Block attribute value (RichTextData or other).
 * @param suggestionId Suggestion (marker) id to reject.
 * @return New RichTextData with the original text restored, or the original value.
 */
export function rejectInlineReplacement(
	value: any,
	suggestionId: number | string
) {
	return rejectInlineDeletion(
		rejectInlineAddition( value, suggestionId ),
		suggestionId
	);
}

/**
 * Accept a suggested formatting change: drop only the marker, so the proposed
 * formatting (already carried on the marked run) becomes permanent. (Same shape
 * as accepting an addition — the marked run stays, the marker goes.)
 *
 * @param value        Block attribute value (RichTextData or other).
 * @param suggestionId Suggestion (marker) id to accept.
 * @return New RichTextData with the marker unwrapped, or the original value.
 */
export function acceptInlineFormat(
	value: any,
	suggestionId: number | string
) {
	return unwrapMarker( value, suggestionId, SUGGESTION_TYPE_FORMAT );
}

/**
 * Wrap a range of a value in a suggestion marker of one kind, keeping every
 * other marker on it (another suggestion's marker of the same kind too: a
 * second deletion of the same words), and put the result in canonical order.
 *
 * @param value              Block attribute value (RichTextData or other).
 * @param options            Options.
 * @param options.kind       Marker kind.
 * @param options.attributes Marker attributes (`buildSuggestionMarkerAttributes`).
 * @param options.start      Range start.
 * @param options.end        Range end (exclusive).
 * @return The wrapped value, or null when the value is not rich text.
 */
export function wrapSuggestionMarker(
	value: any,
	{
		kind,
		attributes,
		start,
		end,
	}: {
		kind: SuggestionMarkerKind;
		attributes: Record< string, string >;
		start: number;
		end: number;
	}
): RichTextData | null {
	if ( ! ( value instanceof RichTextData ) ) {
		return null;
	}
	const record = addSuggestionMarker(
		toRichTextRecord( value )!,
		{ type: suggestionFormatNameFor( kind ), attributes },
		start,
		end
	);
	return new RichTextData( record as any );
}

/**
 * The runs of a value whose characters carry a suggestion id, optionally of
 * one marker kind, first run first.
 *
 * @param value        Block attribute value (RichTextData or other).
 * @param suggestionId Suggestion (marker) id.
 * @param [kind]       Only markers of this kind.
 * @return `[ start, end ]` pairs.
 */
export function suggestionMarkerRuns(
	value: any,
	suggestionId: number | string,
	kind?: SuggestionMarkerKind
): Array< [ number, number ] > {
	const record = toRichTextRecord( value );
	const range = record && findSuggestionRange( value, suggestionId, kind );
	if ( ! record || ! range ) {
		return [];
	}
	return runsCarryingId( record, range, suggestionId, kind ).reverse();
}

/**
 * Indices of the characters carrying a `format` marker with the given id.
 *
 * @param record       Rich-text record.
 * @param suggestionId Suggestion (marker) id.
 * @return Character indices, in order.
 */
function formatMarkerIndices(
	record: any,
	suggestionId: number | string
): number[] {
	const target = String( suggestionId );
	const indices: number[] = [];
	for ( let i = 0; i < record.text.length; i++ ) {
		if (
			suggestionMarkerListsAt( record.formats[ i ] ).format.some(
				( marker ) => suggestionMarkerId( marker ) === target
			)
		) {
			indices.push( i );
		}
	}
	return indices;
}

/**
 * Whether a formatting change's recorded original still describes its run:
 * the same characters, in the same order. A formatting change never changes
 * text, so this only breaks when characters left the run without the original
 * being rebased (see `rebaseFormatOriginal`).
 *
 * @param value        Block attribute value (RichTextData, string, or other).
 * @param suggestionId Suggestion (marker) id.
 * @param beforeHTML   HTML of the recorded original run.
 * @return True when the original can be restored character by character.
 */
export function formatOriginalAligns(
	value: any,
	suggestionId: number | string,
	beforeHTML: string
): boolean {
	const record = toRichTextRecord( value );
	if ( ! record ) {
		return false;
	}
	const text = formatMarkerIndices( record, suggestionId )
		.map( ( i ) => record.text[ i ] )
		.join( '' );
	return text === create( { html: beforeHTML ?? '' } ).text;
}

/**
 * Reject a suggested formatting change: give every character of the run back
 * the formatting it had before, as recorded when the suggestion was made, and
 * drop the marker. The original is supplied by the caller (persisted on the
 * note as `plan.beforeHTML`) because the run in content holds the *proposed*
 * formatting.
 *
 * Restored per character, keeping every other marker on it: a formatting
 * change inside someone's addition leaves the addition's text proposed, and a
 * deletion nested in the run stays pending. Characters are matched by
 * position among those carrying the marker, so the run may be split around
 * text typed into it later.
 *
 * When the original no longer matches the run's text (characters left the run
 * and the original was not rebased), only the marker is dropped: restoring
 * would put the wrong formatting on the wrong characters.
 *
 * Accepts a plain-string value as well as `RichTextData`: the format keyboard's
 * retract path passes the raw `content` attribute, which a block may hold as a
 * string.
 *
 * @param value        Block attribute value (RichTextData, string, or other).
 * @param suggestionId Suggestion (marker) id to reject.
 * @param beforeHTML   HTML of the original run to restore.
 * @return New RichTextData with the original formatting restored, or the
 *         original value.
 */
export function rejectInlineFormat(
	value: any,
	suggestionId: number | string,
	beforeHTML: string
) {
	const record = toRichTextRecord( value );
	if ( ! record ) {
		return value;
	}
	const indices = formatMarkerIndices( record, suggestionId );
	if ( ! indices.length ) {
		return value;
	}
	const rich = new RichTextData( record as any );
	if ( ! formatOriginalAligns( rich, suggestionId, beforeHTML ) ) {
		return unwrapMarker( rich, suggestionId, SUGGESTION_TYPE_FORMAT );
	}
	const original = create( { html: beforeHTML ?? '' } );
	const target = String( suggestionId );
	const formats = record.formats.slice();
	indices.forEach( ( index, position ) => {
		const markers = suggestionMarkersIn( record.formats[ index ] ).filter(
			( format ) =>
				suggestionKindOf( format ) !== SUGGESTION_TYPE_FORMAT ||
				format.attributes?.[ SUGGESTION_ID_ATTRIBUTE ] !== target
		);
		const content = ( original.formats[ position ] ?? [] ).filter(
			( format: any ) => ! isSuggestionFormat( format )
		);
		const stack = [ ...markers, ...content ];
		if ( stack.length ) {
			formats[ index ] = stack as any;
		} else {
			// A hole, as RichText reads every entry it finds as an array.
			delete formats[ index ];
		}
	} );
	return new RichTextData(
		canonicalizeSuggestionStack( { ...record, formats } ) as any
	);
}

/**
 * Insert proposed new text wrapped in an `add` suggestion marker, replacing the
 * given range (a collapsed range is a plain caret insertion; a non-collapsed
 * range is a type-over). The inserted run carries the marker attributes so it
 * reads as a pending addition and resolves later via `acceptInlineAddition` /
 * `rejectInlineAddition`.
 *
 * Pure and id-agnostic: the caller supplies the marker attributes (including the
 * comment id once the suggestion is persisted), so this can be unit-tested and
 * reused by whatever drives addition creation.
 *
 * Pass `html` instead of `text` when the proposed run carries its own inline
 * formatting (a pasted `<strong>`/`<a href>`): the run keeps those formats and
 * the marker wraps them.
 *
 * Text entered inside another suggestion's addition also carries that
 * addition's marker: it is nested in it, kept if both are accepted and gone
 * if the outer one is rejected. Inside a deletion it does not join it; the
 * deletion runs on either side.
 *
 * @param value              Block attribute value (RichTextData or other).
 * @param options            Options.
 * @param options.text       Proposed plain text to insert.
 * @param options.html       Proposed rich HTML to insert; takes precedence over `text`.
 * @param options.attributes Marker attributes (see `buildSuggestionMarkerAttributes`).
 * @param options.start      Range start; defaults to end of value.
 * @param options.end        Range end; defaults to `start` (collapsed).
 * @return New RichTextData with the marked addition inserted, or the original value.
 */
export function insertInlineAddition(
	value: any,
	{
		text,
		html,
		attributes,
		start,
		end,
	}: {
		text?: string;
		html?: string;
		attributes: Record< string, any >;
		start?: number;
		end?: number;
	}
) {
	if ( ! ( value instanceof RichTextData ) ) {
		return value;
	}
	const run = html ? create( { html } ) : create( { text: text ?? '' } );
	if ( ! run.text ) {
		return value;
	}
	const record = toRichTextRecord( value )!;
	const startIndex = start ?? record.text.length;
	const endIndex = end ?? startIndex;
	/*
	 * Stamp the marker onto the run before inserting it, as the outermost
	 * format on every character. `applyFormat` places a format at the
	 * shallowest depth the whole range shares, which nests the marker INSIDE
	 * the run's own formats when every character carries one — a fully bold
	 * paste would serialize as `<strong><mark>…</mark></strong>`, and a
	 * partially formatted one can fragment into several `<mark>` tags. The
	 * marker has to stay one span wrapping the run so accept/reject resolve
	 * it as a unit.
	 */
	const marker = { type: suggestionFormatNameFor( 'add' ), attributes };
	const inherited = enclosingAdditions(
		record.formats,
		startIndex - 1,
		endIndex,
		suggestionMarkerId( marker )
	);
	const formats = new Array( run.text.length );
	for ( let index = 0; index < formats.length; index++ ) {
		const stack = run.formats[ index ];
		formats[ index ] = [ ...inherited, marker, ...( stack ?? [] ) ];
	}
	const inserted = insert(
		record,
		{ ...run, formats } as any,
		startIndex,
		endIndex
	);
	return new RichTextData(
		( inherited.length
			? canonicalizeSuggestionStack( inserted )
			: inserted ) as any
	);
}

/**
 * Extend an existing `add` marker by inserting more proposed text into it and
 * re-stamping the marker format over the *entire* grown span. Re-stamping the
 * whole span (rather than only the new run) keeps one format instance across it,
 * so the marker serializes as a single `<mark>` as the user keeps typing rather
 * than fragmenting into one tag per keystroke.
 *
 * Used by the typing-creation trigger to grow a contiguous addition without a
 * round-trip per character: the caret-driven insertion point defaults to
 * `markerEnd`, and the new span becomes `[markerStart, markerEnd + text.length]`.
 *
 * `at` moves that insertion point anywhere within the marker, so resuming inside
 * a pending addition grows the one marker instead of nesting a second one in it.
 *
 * `html` carries the run's own inline formats, for a rich-text paste that lands
 * inside the marker. As in `insertInlineAddition`, the marker is stamped as the
 * outermost format on the pasted characters so the grown proposal stays one
 * `<mark>` rather than fragmenting around the nested formats.
 *
 * @param value               Block attribute value (RichTextData or other).
 * @param options             Options.
 * @param options.text        Proposed text to append to the marker.
 * @param options.html        HTML of the proposed run when it carries inline formatting.
 * @param options.attributes  Marker attributes (see `buildSuggestionMarkerAttributes`).
 * @param options.markerStart Current marker start offset.
 * @param options.markerEnd   Current marker end offset.
 * @param options.at          Insertion point within the marker; defaults to `markerEnd`.
 * @param options.enclosing   Addition markers the text is nested in, when the characters
 *                            around the insertion point no longer show them.
 * @return New RichTextData with the marker grown, or the original value.
 */
export function growInlineAddition(
	value: any,
	{
		text,
		html,
		attributes,
		markerStart,
		markerEnd,
		at,
		enclosing = [],
	}: {
		text?: string;
		html?: string;
		attributes: Record< string, any >;
		markerStart: number;
		markerEnd: number;
		at?: number;
		enclosing?: any[];
	}
) {
	if ( ! ( value instanceof RichTextData ) ) {
		return value;
	}
	const run = html ? create( { html } ) : create( { text: text ?? '' } );
	if ( ! run.text ) {
		return value;
	}
	const record = toRichTextRecord( value )!;
	// An insertion point outside the marker would leave text unmarked between
	// the marker and the re-stamped span, or absorb text that was never part of
	// the proposal.
	const insertAt = Math.min(
		Math.max( at ?? markerEnd, markerStart ),
		markerEnd
	);
	const marker = { type: suggestionFormatNameFor( 'add' ), attributes };
	// Additions the grown one is nested in hold the new text too.
	const around = enclosingAdditions(
		record.formats,
		insertAt - 1,
		insertAt,
		suggestionMarkerId( marker )
	);
	const inherited = [
		...enclosing.filter(
			( outer ) =>
				! around.some( ( other ) => isSameSuggestion( other, outer ) )
		),
		...around,
	];
	const formats = new Array( run.text.length );
	for ( let index = 0; index < formats.length; index++ ) {
		const stack = run.formats[ index ];
		formats[ index ] = [ ...inherited, marker, ...( stack ?? [] ) ];
	}
	const inserted = insert(
		record,
		{ ...run, formats } as any,
		insertAt,
		insertAt
	);
	const formatted = addSuggestionMarker(
		inserted,
		marker,
		markerStart,
		markerEnd + run.text.length
	);
	return new RichTextData( formatted as any );
}

/**
 * Take characters back out of a pending addition: the author correcting text
 * they proposed. The text was never part of the post, so it is removed, not
 * marked for deletion. The caller checks that `[start, end)` lies inside the
 * author's own `add` marker (`valueAdditionRunToExtend`).
 *
 * @param value Block attribute value (RichTextData or other).
 * @param start Range start (inclusive).
 * @param end   Range end (exclusive).
 * @return New RichTextData without the range, or the original value.
 */
export function removeInlineAdditionRange(
	value: any,
	start: number,
	end: number
) {
	if ( ! ( value instanceof RichTextData ) || start >= end ) {
		return value;
	}
	return new RichTextData(
		remove( toRichTextRecord( value )! as any, start, end ) as any
	);
}

/**
 * Type over a selection that touches the editing author's own pending
 * addition: the author revising what they proposed rather than editing over
 * someone else's suggestion.
 *
 * - A selection wholly inside the addition loses the selected characters (they
 *   were never in the post) and the typed run takes their place inside the
 *   same marker, so the proposal stays one marker and one note.
 * - A selection that also covers original text on ONE side of the addition
 *   turns that part into a `del` run carrying the same id, and the typed run
 *   replaces the selected part of the addition: the note becomes a
 *   replacement, as a type-over of plain text would have been.
 *
 * Declines (null) anything else: no own addition at the selection, original
 * text on both sides, original text that already carries a suggestion marker,
 * or a note that already owns a `del` run (a second one would fragment it).
 *
 * @param value               Block attribute value (RichTextData or other).
 * @param options             Options.
 * @param options.start       Selection start (inclusive).
 * @param options.end         Selection end (exclusive).
 * @param options.text        Typed text.
 * @param options.html        HTML of the typed run when it carries formatting.
 * @param options.authorToken Id of the author typing, as a string, or null.
 * @return The revised value, the addition's id and new span, the caret, and
 *         whether the note became a replacement; or null.
 */
export function reviseOwnAddition(
	value: any,
	{
		start,
		end,
		text,
		html,
		authorToken,
	}: {
		start: number;
		end: number;
		text?: string;
		html?: string;
		authorToken: string | null;
	}
): {
	value: any;
	id: string;
	markerStart: number;
	markerEnd: number;
	caret: number;
	isReplacement: boolean;
} | null {
	if ( ! ( value instanceof RichTextData ) || start >= end ) {
		return null;
	}
	const typedLength = (
		html ? create( { html } ) : create( { text: text ?? '' } )
	).text.length;
	if ( ! typedLength ) {
		return null;
	}
	const record = toRichTextRecord( value )!;
	const { formats } = record;
	// The marker left of `end` covers a selection inside the addition or
	// starting before it; the one at `start` covers a selection running
	// past its end.
	const run =
		formatsAdditionRunToExtend( formats, end, authorToken ) ??
		formatsAdditionRunToExtend( formats, start + 1, authorToken );
	if ( ! run || run.start >= end || run.end <= start ) {
		return null;
	}
	const before = start < run.start;
	const after = end > run.end;
	if ( before && after ) {
		return null;
	}
	const outside = before
		? { start, end: run.start }
		: { start: run.end, end };
	if ( before || after ) {
		if (
			formatsRangeHasSuggestion( formats, outside.start, outside.end )
		) {
			return null;
		}
		const ownsDeletion = formats.some( ( stack: any ) =>
			suggestionMarkerListsAt( stack ).del.some(
				( marker ) => suggestionMarkerId( marker ) === run.id
			)
		);
		if ( ownsDeletion ) {
			return null;
		}
	}
	const attributes = additionMarkersAt( formats, run.start ).find(
		( marker ) => suggestionMarkerId( marker ) === run.id
	).attributes;
	const ownStart = Math.max( start, run.start );
	const ownEnd = Math.min( end, run.end );
	const remainingEnd = run.end - ( ownEnd - ownStart );
	// Additions the replaced text was nested in hold the typed text too. Read
	// before the removal: the text may have been all that showed them there.
	const replaced = additionMarkersAt( formats, ownStart );
	const enclosing = replaced
		.slice(
			0,
			replaced.findIndex(
				( marker ) => suggestionMarkerId( marker ) === run.id
			)
		)
		.filter( ( marker ) => {
			for ( let i = ownStart + 1; i < ownEnd; i++ ) {
				if (
					! carriesAddition(
						formats,
						i,
						suggestionMarkerId( marker )
					)
				) {
					return false;
				}
			}
			return true;
		} );
	let next = growInlineAddition(
		new RichTextData( remove( record as any, ownStart, ownEnd ) as any ),
		{
			text,
			html,
			attributes,
			markerStart: run.start,
			markerEnd: remainingEnd,
			at: ownStart,
			enclosing,
		}
	);
	const markerEnd = remainingEnd + typedLength;
	if ( before || after ) {
		// Original text before the addition keeps its offsets; text after it
		// moved with the addition's new end.
		const deletionStart = before ? outside.start : markerEnd;
		next = new RichTextData(
			addSuggestionMarker(
				toRichTextRecord( next )!,
				{
					type: suggestionFormatNameFor( 'del' ),
					attributes: {
						...attributes,
						[ SUGGESTION_TYPE_ATTRIBUTE ]: SUGGESTION_TYPE_DELETION,
					},
				},
				deletionStart,
				deletionStart + ( outside.end - outside.start )
			) as any
		);
	}
	return {
		value: next,
		id: run.id,
		markerStart: run.start,
		markerEnd,
		caret: ownStart + typedLength,
		isReplacement: before || after,
	};
}

/**
 * Delete a selection that crosses the editing author's own pending markers.
 *
 * After a few edits a block is mostly the author's own markers, so a selection
 * over it nearly always touches several of them (#73411, B7). Each character
 * is handled by what it already is:
 *
 * - In the author's own `add` marker: removed. It was never in the post.
 * - In the author's own `del` marker: kept. It is already proposed for removal.
 * - Unmarked: left for the caller to mark as a new deletion. After the
 *   additions go, these characters must form one run.
 *
 * Declines (null) when the range touches no marker of the author's (the plain
 * selection delete applies), touches any other marker outside the author's
 * own additions (another author's, a `format` marker), or leaves unmarked
 * text on both sides of a kept deletion.
 *
 * @param value       Block attribute value (RichTextData or other).
 * @param start       Selection start (inclusive).
 * @param end         Selection end (exclusive).
 * @param authorToken Id of the author deleting, as a string, or null.
 * @return The value with the additions removed, and the range of original
 *         text to mark as a deletion in that value (null when none is left);
 *         or null.
 */
export function deleteAcrossOwnMarkers(
	value: any,
	start: number,
	end: number,
	authorToken: string | null
): { value: any; deletion: { start: number; end: number } | null } | null {
	if ( ! ( value instanceof RichTextData ) || start >= end ) {
		return null;
	}
	const record = toRichTextRecord( value )!;
	const { formats } = record;
	const kinds: Array< 'plain' | 'add' | 'del' > = [];
	for ( let i = start; i < end; i++ ) {
		const markers = suggestionMarkersIn( formats[ i ] );
		if ( markers.length === 0 ) {
			kinds.push( 'plain' );
			continue;
		}
		const isOwn = ( marker: any ) =>
			String(
				marker?.attributes?.[ SUGGESTION_AUTHOR_ATTRIBUTE ] ?? ''
			) === ( authorToken ?? '' );
		/*
		 * The author's own addition goes, with any other author's marker
		 * nested in it: that suggestion described text that is no longer
		 * proposed.
		 */
		if ( additionMarkersAt( formats, i ).some( isOwn ) ) {
			kinds.push( 'add' );
			continue;
		}
		if (
			markers.length > 1 ||
			! isOwn( markers[ 0 ] ) ||
			suggestionKindOf( markers[ 0 ] ) !== SUGGESTION_TYPE_DELETION
		) {
			return null;
		}
		kinds.push( 'del' );
	}
	if ( ! kinds.some( ( kind ) => kind !== 'plain' ) ) {
		return null;
	}
	// Offsets of the characters that stay, in the value after removal.
	const kept = kinds.filter( ( kind ) => kind !== 'add' );
	const firstPlain = kept.indexOf( 'plain' );
	const lastPlain = kept.lastIndexOf( 'plain' );
	if (
		firstPlain !== -1 &&
		kept.slice( firstPlain, lastPlain + 1 ).includes( 'del' )
	) {
		return null;
	}
	let next: any = record;
	// One removal per run, last first: each one copies the whole record.
	for ( let i = kinds.length; i > 0; i-- ) {
		if ( kinds[ i - 1 ] !== 'add' ) {
			continue;
		}
		const runEnd = i;
		while ( i > 1 && kinds[ i - 2 ] === 'add' ) {
			i--;
		}
		next = remove( next, start + i - 1, start + runEnd );
	}
	return {
		value: new RichTextData( next ),
		deletion:
			firstPlain === -1
				? null
				: { start: start + firstPlain, end: start + lastPlain + 1 },
	};
}

/**
 * The span of the `add` run carrying a suggestion id. A replacement's id also
 * marks the `del` run after it, which `findSuggestionRange` would include;
 * growing that whole span would re-stamp the replaced text as proposed text.
 *
 * @param value        Block attribute value (RichTextData or other).
 * @param suggestionId Suggestion (marker) id.
 * @return The `add` run's range, or null when there is none.
 */
export function findAdditionRange(
	value: any,
	suggestionId: number | string
): { start: number; end: number } | null {
	const range = findSuggestionRange( value, suggestionId );
	if ( ! range || ! ( value instanceof RichTextData ) ) {
		return range;
	}
	const runs = runsCarryingId(
		value,
		range,
		suggestionId,
		SUGGESTION_TYPE_ADDITION
	);
	if ( runs.length === 0 ) {
		return null;
	}
	// Runs come last first.
	return { start: runs[ runs.length - 1 ][ 0 ], end: runs[ 0 ][ 1 ] };
}
