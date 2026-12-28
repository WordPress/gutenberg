/**
 * One inline suggestion across the fields of a block.
 *
 * A suggestion usually marks one run in one field. In a block with rich text
 * inside an array attribute (a table's cells) one note can mark several
 * fields, and can propose a whole item: a marker carrying
 * `data-suggestion-scope` says that the row or cell it sits in is what is
 * added or removed, not only its text. The marker is all there is to say so,
 * since a block keeps only the row attributes its type declares.
 */
import { RichTextData, remove } from '@wordpress/rich-text';
import type { RichTextValue } from '@wordpress/rich-text';
import {
	getAttributeAtPath,
	isAttributeContainer,
	setAttributeAtPath,
	someTextField,
} from '../inline-markers';
import {
	EMPTY_FIELD_PLACEHOLDER,
	SUGGESTION_CLASS_PROBE,
	SUGGESTION_ID_ATTRIBUTE,
	SUGGESTION_SCOPE_ATTRIBUTE,
	findSuggestionText,
	hasFieldPlaceholder,
	suggestionKindOf,
	suggestionMarkerId,
	suggestionMarkersIn,
} from './format';
import type { SuggestionMarkerKind } from './format';
import { suggestionRelations } from './relations';
import type { RelatedSuggestion, SuggestionRelations } from './relations';
import { removedKind, resolveInlineSuggestion } from './resolution';
import type { ResolutionEffect } from './resolution';
import { toRichTextRecord } from './rich-text-record';
import { hasSuggestionMarkers } from './strip-markers';

type Attributes = Record< string, any >;

/** What separates the fields of one suggestion when its text is quoted. */
const FIELD_SEPARATOR = ' | ';

/**
 * The id attribute of a serialized marker. Every marker carries it, so a
 * match can miss no marker that is present.
 */
const SUGGESTION_ID_PATTERN = /data-suggestion-id="([^"]+)"/g;

/*
 * Marker ids per rich-text value or container. Attribute values are immutable
 * and an edit replaces only the edited path, so a rebuild after a keystroke
 * scans one field rather than every character in the document.
 */
const markerIdsByValue = new WeakMap< object, string[] >();

/**
 * The ids of the inline markers in an attribute value, however deep.
 *
 * @param value Attribute value.
 * @return Marker ids; empty for anything that is not marked text.
 */
export function suggestionIdsInValue( value: unknown ): string[] {
	if ( typeof value === 'string' ) {
		return value.includes( SUGGESTION_CLASS_PROBE )
			? Array.from(
					value.matchAll( SUGGESTION_ID_PATTERN ),
					( match ) => match[ 1 ]
				)
			: [];
	}
	const isRich = value instanceof RichTextData;
	if ( ! isRich && ! isAttributeContainer( value ) ) {
		return [];
	}
	const cached = markerIdsByValue.get( value );
	if ( cached ) {
		return cached;
	}
	const found = new Set< string >();
	if ( isRich ) {
		// Read off the parsed formats rather than serialized.
		for ( const stack of value.formats ) {
			for ( const marker of suggestionMarkersIn( stack ) ) {
				if ( marker.attributes?.[ SUGGESTION_ID_ATTRIBUTE ] ) {
					found.add( suggestionMarkerId( marker ) );
				}
			}
		}
	} else {
		for ( const item of Object.values( value ) ) {
			suggestionIdsInValue( item ).forEach( ( id ) => found.add( id ) );
		}
	}
	const ids = [ ...found ];
	markerIdsByValue.set( value, ids );
	return ids;
}

/**
 * The fields of a block that carry a suggestion's markers.
 *
 * @param attributes Block attributes.
 * @param id         Suggestion id.
 * @return Attribute paths, in document order.
 */
export function findSuggestionFields(
	attributes: Attributes | null | undefined,
	id: number | string
): string[] {
	const target = String( id );
	const fields: string[] = [];
	for ( const [ name, attribute ] of Object.entries( attributes ?? {} ) ) {
		// `metadata` holds what is proposed for the block, not its text. The
		// cached ids of the whole attribute keep unmarked tables cheap.
		if (
			name === 'metadata' ||
			! suggestionIdsInValue( attribute ).includes( target )
		) {
			continue;
		}
		someTextField( { [ name ]: attribute }, ( path, value ) => {
			if ( suggestionIdsInValue( value ).includes( target ) ) {
				fields.push( path );
			}
		} );
	}
	return fields;
}

/**
 * Whether any field of an attribute value carries a suggestion marker.
 *
 * @param value Attribute value.
 * @return True when one does.
 */
export function hasSuggestionMarkersDeep( value: unknown ): boolean {
	return someTextField( { value }, ( _path, field ) =>
		hasSuggestionMarkers( field )
	);
}

/**
 * The text a suggestion marks in a block, the fields it spans separated.
 *
 * @param attributes Block attributes.
 * @param id         Suggestion id.
 * @param [kind]     Only quote runs of this marker kind.
 * @return The marked text, or ''.
 */
export function findSuggestionTextInBlock(
	attributes: Attributes | null | undefined,
	id: number | string,
	kind?: string
): string {
	return findSuggestionFields( attributes, id )
		.map( ( path ) => {
			const value = getAttributeAtPath( attributes, path );
			const text = findSuggestionText( value, id, kind );
			return value instanceof RichTextData &&
				hasFieldPlaceholder( value ) &&
				text.startsWith( EMPTY_FIELD_PLACEHOLDER )
				? text.slice( EMPTY_FIELD_PLACEHOLDER.length )
				: text;
		} )
		.filter( Boolean )
		.join( FIELD_SEPARATOR );
}

/**
 * Where a suggestion sits among the others in a block, over all its fields.
 * Wholly inside another one only when it is in every field.
 *
 * @param attributes Block attributes.
 * @param id         Suggestion id.
 * @return The relations.
 */
export function suggestionRelationsInBlock(
	attributes: Attributes | null | undefined,
	id: number | string
): SuggestionRelations {
	const all = findSuggestionFields( attributes, id ).map( ( path ) =>
		suggestionRelations( getAttributeAtPath( attributes, path ), id )
	);
	if ( all.length < 2 ) {
		return all[ 0 ] ?? suggestionRelations( undefined, id );
	}
	const union = ( key: keyof SuggestionRelations ) => {
		const byId = new Map< string, RelatedSuggestion >();
		all.forEach( ( relations ) =>
			relations[ key ].forEach( ( other ) => byId.set( other.id, other ) )
		);
		return [ ...byId.values() ];
	};
	const isParent = ( other: RelatedSuggestion ) =>
		all.every( ( { parents } ) =>
			parents.some( ( parent ) => parent.id === other.id )
		);
	const outer = union( 'parents' );
	const partlyIn = union( 'partlyIn' );
	return {
		parents: outer.filter( isParent ),
		children: union( 'children' ),
		partlyIn: [
			...partlyIn,
			...outer.filter(
				( other ) =>
					! isParent( other ) &&
					! partlyIn.some( ( { id: known } ) => known === other.id )
			),
		],
		alsoDeleting: union( 'alsoDeleting' ),
		builtOn: union( 'builtOn' ),
	};
}

/**
 * The array item a scoped marker stands for: the innermost one around its
 * field for a cell, the one around that for a row.
 *
 * @param attributes Block attributes.
 * @param path       The field's path.
 * @param scope      Marker scope.
 * @return The item's path, or null when the field is in no such item.
 */
function scopedItem(
	attributes: Attributes,
	path: string,
	scope: unknown
): string | null {
	const keys = path.split( '.' );
	const items = keys
		.map( ( _key, index ) => keys.slice( 0, index + 1 ).join( '.' ) )
		.filter(
			( item, index ) =>
				index > 0 &&
				Array.isArray(
					getAttributeAtPath(
						attributes,
						keys.slice( 0, index ).join( '.' )
					)
				)
		);
	if ( scope === 'cell' ) {
		return items.at( -1 ) ?? null;
	}
	return scope === 'row' ? ( items.at( -2 ) ?? null ) : null;
}

/**
 * The scope of a suggestion's marker in a value.
 *
 * @param value Rich text.
 * @param id    Suggestion id.
 * @param kind  Marker kind.
 * @return The scope, or undefined.
 */
function markerScope(
	value: RichTextData,
	id: string,
	kind: SuggestionMarkerKind
): string | undefined {
	for ( const stack of value.formats ) {
		for ( const marker of suggestionMarkersIn( stack ) ) {
			const scope = marker.attributes?.[ SUGGESTION_SCOPE_ATTRIBUTE ];
			if (
				scope &&
				suggestionKindOf( marker ) === kind &&
				suggestionMarkerId( marker ) === id
			) {
				return scope;
			}
		}
	}
	return undefined;
}

/**
 * Take array items out of an attribute value. An item left with an empty
 * list where its own items were (a row that lost its last cell) goes too.
 *
 * @param value Attribute value.
 * @param path  Its path.
 * @param items Paths of the items to remove.
 * @return The value, or undefined when it is to be removed itself.
 */
function withoutItems(
	value: unknown,
	path: string,
	items: Set< string >
): unknown {
	if ( items.has( path ) ) {
		return undefined;
	}
	if (
		! isAttributeContainer( value ) ||
		! [ ...items ].some( ( item ) => item.startsWith( `${ path }.` ) )
	) {
		return value;
	}
	if ( Array.isArray( value ) ) {
		return value
			.map( ( item, index ) =>
				withoutItems( item, `${ path }.${ index }`, items )
			)
			.filter( ( item ) => item !== undefined );
	}
	const next: Record< string, unknown > = {};
	for ( const [ key, child ] of Object.entries( value ) ) {
		const kept = withoutItems( child, `${ path }.${ key }`, items );
		if ( Array.isArray( kept ) && ! kept.length && kept !== child ) {
			return undefined;
		}
		next[ key ] = kept;
	}
	return next;
}

/**
 * Whether an array item has no text or object left in its fields. A field is
 * told from an item's settings (a cell's `tag`) by its key.
 *
 * @param attributes Block attributes.
 * @param item       The item's path.
 * @param key        The key its fields sit under.
 * @return True when they are all empty.
 */
function isItemEmpty(
	attributes: Attributes,
	item: string,
	key: string
): boolean {
	return ! someTextField(
		{ item: getAttributeAtPath( attributes, item ) },
		( path, value ) =>
			path.endsWith( `.${ key }` ) &&
			( value instanceof RichTextData
				? value.text
				: RichTextData.fromHTMLString( value ).text
			).trim() !== ''
	);
}

/**
 * Keep a table that lost its last body row a table: the rows left in its head
 * or foot become the body. With none, one emptied row stays, for the caption.
 * A table that had no body rows keeps its sections as they are.
 *
 * @param before Attributes, the removed rows still in them.
 * @param after  Attributes without them.
 * @return The update to the sections, empty when there is nothing to do.
 */
function withBodyRows( before: Attributes, after: Attributes ): Attributes {
	if ( ! Array.isArray( after.body ) || after.body.length ) {
		return {};
	}
	const rows = [ ...( after.head ?? [] ), ...( after.foot ?? [] ) ];
	if ( rows.length ) {
		return before.body?.length ? { head: [], foot: [], body: rows } : {};
	}
	const name = [ 'body', 'head', 'foot' ].find(
		( section ) => before[ section ]?.length
	);
	return name ? { [ name ]: before[ name ].slice( 0, 1 ) } : {};
}

/**
 * What a cell holds once a decision has taken all its text, while others
 * still propose its row or cell: a placeholder under their markers. Without
 * it their suggestion would lose its anchor, and the row could no longer be
 * decided.
 *
 * @param value Rich text before the decision.
 * @param id    The suggestion decided.
 * @return The placeholder, or null when nobody else proposes the item.
 */
function placeholderFor(
	value: RichTextData,
	id: string
): RichTextData | null {
	const markers = new Map< string, any >();
	for ( const stack of value.formats ) {
		for ( const marker of suggestionMarkersIn( stack ) ) {
			const other = suggestionMarkerId( marker );
			if (
				other !== id &&
				marker.attributes?.[ SUGGESTION_SCOPE_ATTRIBUTE ]
			) {
				const key = `${ suggestionKindOf( marker ) }:${ other }`;
				if ( ! markers.has( key ) ) {
					markers.set( key, marker );
				}
			}
		}
	}
	return markers.size
		? new RichTextData( {
				text: EMPTY_FIELD_PLACEHOLDER,
				formats: [ [ ...markers.values() ] ],
				replacements: [ , ],
			} as any )
		: null;
}

export interface BlockResolution {
	/** The attribute update that lands the decision. */
	attributes: Attributes;
	/** What the decision did, over every field. */
	effect: Pick<
		ResolutionEffect,
		'affected' | 'formatRemovals' | 'formatRevisions' | 'restored'
	>;
	/** Whether it took out the last items of a block with no other text. */
	isBlockEmptied: boolean;
}

/**
 * Apply a decision on one inline suggestion to every field it marks, and take
 * out the rows or cells the decision removes.
 *
 * @param attributes           Block attributes.
 * @param options              Options of `resolveInlineSuggestion`.
 * @param options.formatDeltas Given a field's value, the delta of a pending
 *                             formatting change by id.
 * @return The attribute update and what it did.
 */
export function resolveSuggestionInBlock(
	attributes: Attributes | null | undefined,
	{
		formatDeltas,
		...options
	}: Omit<
		Parameters< typeof resolveInlineSuggestion >[ 1 ],
		'formatDeltas'
	> & {
		formatDeltas?: (
			value: any
		) => Parameters<
			typeof resolveInlineSuggestion
		>[ 1 ][ 'formatDeltas' ];
	}
): BlockResolution {
	const effect: BlockResolution[ 'effect' ] = {
		affected: new Map(),
		formatRemovals: new Map(),
		formatRevisions: new Map(),
	};
	const result: BlockResolution = {
		attributes: {},
		effect,
		isBlockEmptied: false,
	};
	if ( ! attributes ) {
		return result;
	}
	const id = String( options.id );
	const kind = removedKind( options.suggestionType, options.decision );
	const removedItems = new Set< string >();
	// The rows or cells the decision may remove, with the key of their text.
	const candidates = new Map< string, string >();
	const placeholders = new Map< string, RichTextData >();
	let next = attributes;
	for ( const path of findSuggestionFields( attributes, id ) ) {
		const current = getAttributeAtPath( attributes, path );
		const isRich = current instanceof RichTextData;
		// A cell added in this session holds a string.
		const value: RichTextData = isRich
			? current
			: RichTextData.fromHTMLString( current );
		const resolved = resolveInlineSuggestion( value, {
			...options,
			formatDeltas: formatDeltas?.( value ),
		} );
		if (
			hasFieldPlaceholder( value ) &&
			! hasFieldPlaceholder( resolved.value ) &&
			! (
				kind &&
				suggestionMarkersIn( value.formats[ 0 ] ).some(
					( marker ) =>
						suggestionKindOf( marker ) === kind &&
						suggestionMarkerId( marker ) === id
				)
			)
		) {
			// The last marker on it is gone, and the decision kept it.
			resolved.value = new RichTextData(
				remove(
					toRichTextRecord( resolved.value ) as RichTextValue,
					0,
					1
				) as any
			);
		}
		const update = setAttributeAtPath(
			next,
			path,
			isRich ? resolved.value : resolved.value.toHTMLString()
		);
		next = { ...next, ...update };
		Object.assign( result.attributes, update );

		if ( ! resolved.value.text ) {
			const placeholder = placeholderFor( value, id );
			if ( placeholder ) {
				placeholders.set( path, placeholder );
			}
		}

		const item =
			kind &&
			scopedItem( attributes, path, markerScope( value, id, kind ) );
		if ( item ) {
			candidates.set( item, path.split( '.' ).at( -1 )! );
		}
		resolved.affected.forEach( ( change, other ) =>
			effect.affected.set( other, change )
		);
		resolved.formatRemovals.forEach( ( offsets, other ) =>
			effect.formatRemovals.set( other, offsets )
		);
		resolved.formatRevisions.forEach( ( revision, other ) =>
			effect.formatRevisions.set( other, revision )
		);
		if ( resolved.restored !== undefined ) {
			effect.restored = effect.restored !== false && resolved.restored;
		}
	}

	// Text or an image outside the markers is nobody's proposal: it stays, and
	// the row or cell it is in with it.
	for ( const [ item, key ] of candidates ) {
		if ( isItemEmpty( next, item, key ) ) {
			removedItems.add( item );
		}
	}

	// Only once the rows are chosen: a placeholder is not text of a cell.
	for ( const [ path, placeholder ] of placeholders ) {
		if (
			[ ...removedItems ].some( ( item ) =>
				path.startsWith( `${ item }.` )
			)
		) {
			continue;
		}
		const update = setAttributeAtPath(
			next,
			path,
			getAttributeAtPath( attributes, path ) instanceof RichTextData
				? placeholder
				: placeholder.toHTMLString()
		);
		next = { ...next, ...update };
		Object.assign( result.attributes, update );
	}

	const before = next;
	for ( const name of new Set(
		[ ...removedItems ].map( ( item ) => item.split( '.' )[ 0 ] )
	) ) {
		result.attributes[ name ] = withoutItems(
			next[ name ],
			name,
			removedItems
		);
	}
	next = { ...next, ...result.attributes };

	// Whole over the block: a suggestion can keep characters in another field,
	// or lose all of them with a row that others changed too.
	const idsIn = ( from: Attributes ) =>
		new Set(
			Object.keys( result.attributes ).flatMap( ( name ) =>
				suggestionIdsInValue( from[ name ] )
			)
		);
	const remaining = idsIn( next );
	for ( const other of idsIn( attributes ) ) {
		if ( other === id ) {
			continue;
		}
		if ( ! remaining.has( other ) ) {
			effect.affected.set( other, 'emptied' );
			effect.formatRemovals.delete( other );
		} else if ( effect.affected.has( other ) ) {
			effect.affected.set( other, 'shrunk' );
		}
	}

	if ( removedItems.size ) {
		const names = [ ...removedItems ].map(
			( item ) => item.split( '.' )[ 0 ]
		);
		result.isBlockEmptied =
			! someTextField(
				next,
				( _path, value ) =>
					value instanceof RichTextData && !! value.text
			) &&
			[ ...names, 'head', 'body', 'foot' ].every(
				( name ) => ! next[ name ]?.length
			);
		Object.assign( result.attributes, withBodyRows( before, next ) );
	}
	return result;
}

/**
 * The suggestions a decision would empty, without applying it.
 *
 * @param attributes Block attributes.
 * @param options    Same as `resolveSuggestionInBlock`.
 * @return Ids of the suggestions that would be emptied.
 */
export function suggestionsEmptiedInBlock(
	attributes: Attributes | null | undefined,
	options: Parameters< typeof resolveSuggestionInBlock >[ 1 ]
): string[] {
	return [
		...resolveSuggestionInBlock( attributes, options ).effect.affected,
	]
		.filter( ( [ , change ] ) => change === 'emptied' )
		.map( ( [ other ] ) => other );
}
