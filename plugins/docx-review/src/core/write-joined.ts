/**
 * Paragraphs with a hidden mark run on in the next one, so a block shows them
 * as one paragraph. To write an edit they are read as one, with a marker where
 * each hidden mark is, and are taken apart again.
 */
import {
	child,
	childElements,
	decodeEntities,
	escapeAttribute,
	parseXml,
} from './xml.ts';
import type { XmlElement } from './xml.ts';
import { openTag } from './write-props.ts';

const spans = new WeakMap< XmlElement, { start: number; end: number } >();

/** A range mark, because these stay in place whatever happens to the text. */
const MARKER = /<(?:\w+:)?bookmarkStart join="([^"]*)" next="([^"]*)"\/>/;

/**
 * One paragraph out of several, with the properties of the last one.
 * @param elements The paragraphs, next to each other.
 */
export function joinSource( elements: XmlElement[] ): XmlElement {
	const last = elements[ elements.length - 1 ];
	if ( elements.length === 1 ) {
		return last;
	}
	const prefix = last.name.slice( 0, -1 );
	const { src } = last;
	let xml = '';
	elements.forEach( ( element, i ) => {
		const pPr = child( element, 'w:pPr' );
		const properties = pPr ? src.slice( pPr.start, pPr.end ) : '';
		const content =
			element.innerEnd > element.innerStart
				? src.slice( pPr?.end ?? element.innerStart, element.innerEnd )
				: '';
		if ( element === last ) {
			xml = `${ openTag( last ) }${ properties }${ xml }${ content }</${ last.name }>`;
			return;
		}
		const join = openTag( element ) + properties;
		const next = `</${ element.name }>${ src.slice(
			element.end,
			elements[ i + 1 ].start
		) }`;
		xml += `${ content }<${ prefix }bookmarkStart join="${ escapeAttribute(
			join
		) }" next="${ escapeAttribute( next ) }"/>`;
	} );
	let root = last;
	while ( root.parent ) {
		root = root.parent;
	}
	const { root: holder } = parseXml(
		`${ openTag( root ) }${ xml }</${ root.name }>`
	);
	const [ joined ] = childElements( holder );
	spans.set( joined, { start: elements[ 0 ].start, end: last.end } );
	return joined;
}

/**
 * The place of a paragraph in its file, also when it was joined.
 * @param element
 */
export const rangeOf = ( element: XmlElement ) =>
	spans.get( element ) ?? { start: element.start, end: element.end };

/**
 * A paragraph around its content, and before it those that end in a hidden
 * mark.
 * @param open    Start tag and properties.
 * @param content
 * @param name    Name of the element.
 */
export function separate( open: string, content: string, name: string ) {
	const parts = content.split( MARKER );
	let out = '';
	for ( let i = 0; i + 2 < parts.length; i += 3 ) {
		out +=
			decodeEntities( parts[ i + 1 ] ) +
			parts[ i ] +
			decodeEntities( parts[ i + 2 ] );
	}
	return `${ out }${ open }${ parts[ parts.length - 1 ] }</${ name }>`;
}

/**
 * Paragraphs with those that are joined as one.
 * @param paragraphs
 * @param joined     Joined paragraphs, by the first one.
 */
export function joinSources(
	paragraphs: XmlElement[],
	joined: Map< XmlElement, XmlElement[] >
): XmlElement[] {
	if ( ! joined.size ) {
		return paragraphs;
	}
	const inside = new Set< XmlElement >();
	const result: XmlElement[] = [];
	for ( const paragraph of paragraphs ) {
		const group = joined.get( paragraph );
		if ( group ) {
			group.forEach( ( element ) => inside.add( element ) );
			result.push( joinSource( group ) );
		} else if ( ! inside.has( paragraph ) ) {
			result.push( paragraph );
		}
	}
	return result;
}
