/**
 * Keeps suggestion state off the clipboard.
 *
 * A suggestion is a proposal about *this* post: the inline `<mark
 * class="wp-suggestion-<kind>">` wrapper, the block-level `metadata.suggestion`
 * marker and the `metadata.noteId` link all point at a note comment attached
 * to this post's id. Copying blocks serializes those attributes verbatim, so
 * pasting into a different post carries markers whose notes do not exist
 * there: the text stays permanently highlighted with no Accept/Reject to
 * clear it, and if a note with the same id ever exists on the destination
 * post the marker silently binds to an unrelated suggestion.
 *
 * The clipboard is the one route out of the editor that cannot be
 * intercepted at the far end - the paste may land in another site, another
 * app, or a plain text file - so the strip runs on copy: the editor hands
 * `stripSuggestionDataFromBlocks` to the block editor as a private setting,
 * which `setClipboardBlocks` applies just before serializing.
 *
 * What survives the strip is the text a suggestion wraps, in every marker
 * kind. A `del` run is content that is still in the document, a `format` run
 * is unchanged text, and an `add` run is text the author can see and select
 * on screen; dropping any of it would make copy return less than what was
 * highlighted. Only the proposal *about* that text is removed.
 *
 * Plain notes share the `metadata.noteId` link and are post-scoped the same
 * way, so their inline `<mark class="wp-note">` markers come off with it.
 */
import { RichTextData, create, removeFormat } from '@wordpress/rich-text';
import { stripSuggestionMarkers } from '../inline-suggestions';
import { SUGGESTION_CLASS_PROBE } from '../inline-suggestions/format';
import { NOTE_FORMAT_NAME } from '../collab-sidebar/constants';

// The class the inline note format serializes to.
const NOTE_CLASS = 'wp-note';

// An opening or closing `<mark>` tag, with its attributes.
const MARK_TAG = /<(\/?)mark\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;

// The value of a `class` attribute.
const CLASS_ATTRIBUTE = /\sclass\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i;

/**
 * Whether the attributes of a `<mark>` make it a note or suggestion marker.
 *
 * @param attributes The tag's attributes, as written.
 * @return True for a marker.
 */
function isMarkerTag( attributes: string ): boolean {
	const match = CLASS_ATTRIBUTE.exec( attributes );
	return ( match?.[ 1 ] ?? match?.[ 2 ] ?? match?.[ 3 ] ?? '' )
		.split( /\s+/ )
		.some(
			( name ) =>
				name === NOTE_CLASS || name.startsWith( SUGGESTION_CLASS_PROBE )
		);
}

/**
 * Unwrap inline note and suggestion markers from a string.
 *
 * Only the marker tags are cut out. A string is not always HTML (a URL, a
 * name), and the raw HTML of a block can be a fragment, so neither may go
 * through a parser and back.
 *
 * @param value Any string.
 * @return The string without markers.
 */
function stripMarkerTags( value: string ): string {
	if (
		! value.includes( NOTE_CLASS ) &&
		! value.includes( SUGGESTION_CLASS_PROBE )
	) {
		return value;
	}
	// Whether each `<mark>` still open is a marker.
	const open: boolean[] = [];
	return value.replace( MARK_TAG, ( tag, slash, attributes ) => {
		if ( slash ) {
			return open.pop() ? '' : tag;
		}
		const isMarker = isMarkerTag( attributes );
		open.push( isMarker );
		return isMarker ? '' : tag;
	} );
}

/**
 * Unwrap inline note markers from a rich text value. The
 * `metadata.noteId` link is dropped below for plain notes too, since a note
 * is as post-scoped as a suggestion; a marker left behind without its link
 * would highlight the pasted run for a note the destination does not have.
 *
 * @param value Rich text value.
 * @return The value without note markers, by reference when there were none.
 */
function stripNoteMarkers( value: RichTextData ): RichTextData {
	const html = value.toHTMLString();
	if ( ! html.includes( NOTE_CLASS ) ) {
		return value;
	}
	const record = create( { html } );
	return new RichTextData(
		removeFormat( record, NOTE_FORMAT_NAME, 0, record.text.length ) as any
	);
}

/**
 * Unwrap inline suggestion and note markers from every string-like value in
 * an attribute value, however deep. A block can keep rich text inside an
 * array or object attribute, as a table does with its cells.
 *
 * @param value Attribute value, or the attributes object itself.
 * @return The value without markers, by reference when there were none.
 */
function stripMarkersDeep( value: any ): any {
	if ( typeof value === 'string' ) {
		return stripMarkerTags( value );
	}
	if ( value instanceof RichTextData ) {
		return stripNoteMarkers( stripSuggestionMarkers( value ) );
	}
	if ( Array.isArray( value ) ) {
		let next = value;
		value.forEach( ( item, index ) => {
			const stripped = stripMarkersDeep( item );
			if ( stripped !== item ) {
				if ( next === value ) {
					next = [ ...value ];
				}
				next[ index ] = stripped;
			}
		} );
		return next;
	}
	if (
		! value ||
		typeof value !== 'object' ||
		Object.getPrototypeOf( value ) !== Object.prototype
	) {
		return value;
	}
	let next = value;
	for ( const [ key, item ] of Object.entries( value ) ) {
		const stripped = stripMarkersDeep( item );
		if ( stripped !== item ) {
			if ( next === value ) {
				next = { ...value };
			}
			next[ key ] = stripped;
		}
	}
	return next;
}

/**
 * Drop the post-scoped `metadata` keys a suggestion writes: the note link and
 * the block-level pending marker. Other metadata (a custom block name, a
 * binding) describes the block itself and travels with it.
 *
 * @param attributes Block attributes.
 * @return Attributes without suggestion metadata, returned by reference when
 * there was none to remove.
 */
function stripSuggestionMetadata(
	attributes: Record< string, any > | undefined
): Record< string, any > | undefined {
	const metadata = attributes?.metadata;
	if ( ! metadata || typeof metadata !== 'object' ) {
		return attributes;
	}
	if ( metadata.noteId === undefined && metadata.suggestion === undefined ) {
		return attributes;
	}
	const {
		noteId: _noteId,
		suggestion: _suggestion,
		...remainingMetadata
	} = metadata;
	const next = { ...attributes };
	if ( Object.keys( remainingMetadata ).length > 0 ) {
		next.metadata = remainingMetadata;
	} else {
		// An empty object would serialize as `{"metadata":{}}` - noise on
		// every copied block that ever carried a suggestion.
		delete next.metadata;
	}
	return next;
}

/**
 * Strip inline suggestion markers and suggestion metadata from a block and
 * its descendants.
 *
 * @param block Block object.
 * @return The block with suggestion state removed, returned by reference when
 * nothing changed.
 */
export function stripSuggestionDataFromBlock( block: any ): any {
	if ( ! block || typeof block !== 'object' ) {
		return block;
	}
	const attributes = stripSuggestionMetadata(
		stripMarkersDeep( block.attributes )
	);
	const innerBlocks = stripSuggestionDataFromBlocks( block.innerBlocks );
	/*
	 * Raw HTML from the parser. An invalid block serializes from
	 * `originalContent`, and a Custom HTML block from `innerContent`.
	 */
	const originalContent = stripMarkersDeep( block.originalContent );
	const innerContent = stripMarkersDeep( block.innerContent );
	if (
		attributes === block.attributes &&
		innerBlocks === block.innerBlocks &&
		originalContent === block.originalContent &&
		innerContent === block.innerContent
	) {
		return block;
	}
	return {
		...block,
		attributes,
		innerBlocks,
		...( block.originalContent !== undefined && { originalContent } ),
		...( block.innerContent !== undefined && { innerContent } ),
	};
}

/**
 * Strip suggestion state from a list of blocks.
 *
 * @param blocks Blocks about to be serialized to the clipboard.
 * @return Blocks without suggestion state, returned by reference when nothing
 * changed.
 */
export function stripSuggestionDataFromBlocks( blocks: any ): any {
	if ( ! Array.isArray( blocks ) ) {
		return blocks;
	}
	let changed = false;
	const next = blocks.map( ( block: any ) => {
		const stripped = stripSuggestionDataFromBlock( block );
		if ( stripped !== block ) {
			changed = true;
		}
		return stripped;
	} );
	return changed ? next : blocks;
}
