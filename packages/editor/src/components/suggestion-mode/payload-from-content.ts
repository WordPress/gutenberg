/**
 * What a suggestion note holds in the loaded content, as a payload.
 *
 * A note whose own payload this editor cannot read (a newer schema version,
 * or a malformed one) can still be rejected: its marker says what to take
 * out. Only Reject may use this. A marker does not say everything an accept
 * would write.
 */
import {
	RichTextData,
	concat,
	create,
	slice,
	toHTMLString,
} from '@wordpress/rich-text';
import {
	SUGGESTION_TYPE_ADDITION,
	SUGGESTION_TYPE_DELETION,
	SUGGESTION_TYPE_FORMAT,
	SUGGESTION_TYPE_REPLACEMENT,
	findSuggestionText,
	suggestionMarkerRuns,
} from '../inline-suggestions';
import { findInlineMarker } from './anchor-index';
import { markerForNote } from './marker';
import {
	SCHEMA_VERSION,
	findBlockByNoteId,
	structuralOpFromMarker,
} from './operations';
import type { SuggestionOperation, SuggestionPayload } from './operations';

/**
 * The kind of inline suggestion a note's markers make up in a value.
 *
 * @param value  Attribute value.
 * @param noteId Note id the markers carry.
 * @return Inline suggestion type.
 */
function inlineTypeIn( value: any, noteId: number | string ): string {
	const has = ( type: string ) =>
		!! findSuggestionText( value, noteId as any, type as any );
	if ( has( SUGGESTION_TYPE_ADDITION ) ) {
		return has( SUGGESTION_TYPE_DELETION )
			? SUGGESTION_TYPE_REPLACEMENT
			: SUGGESTION_TYPE_ADDITION;
	}
	return has( SUGGESTION_TYPE_FORMAT )
		? SUGGESTION_TYPE_FORMAT
		: SUGGESTION_TYPE_DELETION;
}

/**
 * A formatting change's run without any formatting. Inline objects stay: the
 * run is matched character by character, and an object counts as one.
 *
 * @param value  Attribute value.
 * @param noteId Note id the marker carries.
 * @return HTML of the run.
 */
function unformattedRun( value: any, noteId: number | string ): string {
	const record: any =
		value instanceof RichTextData ? value : create( { html: value } );
	const run: any = concat(
		...suggestionMarkerRuns( value, noteId, SUGGESTION_TYPE_FORMAT ).map(
			( [ start, end ] ) => slice( record, start, end )
		)
	);
	return toHTMLString( {
		value: { ...run, formats: Array( run.text.length ) },
	} );
}

/**
 * Read a note's suggestion off its marker.
 *
 * @param blockEditor Block-editor selectors.
 * @param noteId      Note id.
 * @param clientId    Block the note is linked to, if known.
 * @return The payload to reject with, or null when the content holds no
 * marker for the note.
 */
export function payloadFromContent(
	blockEditor: any,
	noteId: number | string,
	clientId?: string
): SuggestionPayload | null {
	const payloadWith = (
		blockClientId: string,
		operations: SuggestionOperation[]
	): SuggestionPayload => ( {
		schemaVersion: SCHEMA_VERSION,
		blockName: blockEditor.getBlockName( blockClientId ) ?? '',
		baseRevision: null,
		operations,
	} );

	const inline = findInlineMarker( blockEditor, noteId, { clientId } );
	if ( inline ) {
		const value = blockEditor.getBlockAttributes( inline.clientId )?.[
			inline.attribute
		];
		const suggestionType = inlineTypeIn( value, noteId );
		return payloadWith( inline.clientId, [
			{
				type: 'inline-suggestion',
				attribute: inline.attribute,
				suggestionType,
				/*
				 * Only the payload records the original formatting. Restoring
				 * plain text can drop formatting that was there before, but
				 * never keeps what was rejected, such as a link.
				 */
				...( suggestionType === SUGGESTION_TYPE_FORMAT && {
					beforeHTML: unformattedRun( value, noteId ),
				} ),
			},
		] );
	}

	const target =
		clientId ||
		findBlockByNoteId(
			blockEditor.getClientIdsWithDescendants(),
			blockEditor.getBlockAttributes,
			noteId
		);
	const marker = target
		? markerForNote( blockEditor.getBlockAttributes( target ), noteId )
		: null;
	if ( ! target || ! marker ) {
		return null;
	}
	const structuralOp = structuralOpFromMarker( target, marker, blockEditor );
	// Without a structural change the marker holds only an attribute
	// proposal, which a reject drops with no operation to undo.
	return payloadWith( target, structuralOp ? [ structuralOp ] : [] );
}
