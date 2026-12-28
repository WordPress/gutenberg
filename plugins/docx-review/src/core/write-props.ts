/**
 * Editing `w:rPr` and `w:pPr` as strings: children nobody changes keep their
 * bytes, new ones go where the schema wants them.
 */
import type { TextFormat } from './types.ts';
import { attr, childElements, escapeAttribute } from './xml.ts';
import type { XmlElement } from './xml.ts';
import { childRank, insertionIndex } from './write-schema.ts';

/**
 * The start tag, opened when the element was empty.
 * @param element
 */
export function openTag( element: XmlElement ): string {
	return element.src
		.slice( element.start, element.innerStart )
		.replace( /\s*\/>$/, '>' );
}

function isOrdered( parent: string, items: Array< { local: string } > ) {
	let last = 0;
	return items.every( ( { local } ) => {
		const rank = childRank( parent, local );
		const isFine = rank < 0 || rank >= last;
		last = Math.max( last, rank );
		return isFine;
	} );
}

/**
 * Properties as the file has them, unless their order is wrong.
 * @param element
 */
export function propertiesXml( element: XmlElement | undefined ): string {
	if ( ! element ) {
		return '';
	}
	const [ prefix, local ] = [
		element.name.slice( 0, element.name.indexOf( ':' ) + 1 ),
		element.tag.replace( /^w:/, '' ),
	];
	const items = childElements( element ).map( ( { tag } ) => ( {
		local: tag.replace( /^w:/, '' ),
	} ) );
	return isOrdered( local, items )
		? element.src.slice( element.start, element.end )
		: new Properties( local, prefix, element ).toString();
}

export class Properties {
	/** `rPr`, `pPr`, … */
	private parent: string;
	/** Prefix of the WordprocessingML names in this file, e.g. `w:`. */
	private prefix: string;
	items: Array< { local: string; xml: string; element?: XmlElement } >;

	constructor( parent: string, prefix: string, source?: XmlElement ) {
		this.parent = parent;
		this.prefix = prefix;
		this.items = childElements( source ).map( ( element ) => ( {
			local: element.tag.replace( /^w:/, '' ),
			xml: element.src.slice( element.start, element.end ),
			element,
		} ) );
		if ( ! isOrdered( parent, this.items ) ) {
			// Children in the wrong order would be a new fault in new XML.
			let last = 0;
			const ranked = this.items.map( ( item ) => {
				const rank = childRank( parent, item.local );
				last = rank < 0 ? last : rank;
				return { item, rank: last };
			} );
			ranked.sort( ( a, b ) => a.rank - b.rank );
			this.items = ranked.map( ( { item } ) => item );
		}
	}

	clone(): Properties {
		const copy = new Properties( this.parent, this.prefix );
		copy.items = [ ...this.items ];
		return copy;
	}

	has( local: string ): boolean {
		return this.items.some( ( item ) => item.local === local );
	}

	get( local: string ): string | undefined {
		return this.items.find( ( item ) => item.local === local )?.xml;
	}

	/**
	 * `w:val` of a child read from the file.
	 * @param local
	 */
	value( local: string ): string | undefined {
		return attr(
			this.items.find( ( item ) => item.local === local )?.element,
			'w:val'
		);
	}

	remove( ...locals: string[] ): this {
		this.items = this.items.filter(
			( { local } ) => ! locals.includes( local )
		);
		return this;
	}

	/**
	 * Sets a child given as XML, replacing the one with the same name.
	 * @param local
	 * @param xml
	 */
	set( local: string, xml: string ): this {
		const index = this.items.findIndex( ( item ) => item.local === local );
		if ( index >= 0 ) {
			this.items[ index ] = { local, xml };
		} else {
			this.items.splice(
				insertionIndex(
					this.parent,
					this.items.map( ( item ) => item.local ),
					local
				),
				0,
				{ local, xml }
			);
		}
		return this;
	}

	/**
	 * Sets a child that has attributes only.
	 * @param local
	 * @param attributes
	 */
	setValue( local: string, attributes: Record< string, string > = {} ): this {
		return this.set( local, this.element( local, attributes ) );
	}

	element(
		local: string,
		attributes: Record< string, string > = {},
		content = ''
	): string {
		const p = this.prefix;
		const open = `<${ p }${ local }${ Object.entries( attributes )
			.map(
				( [ name, value ] ) =>
					` ${ p }${ name }="${ escapeAttribute( value ) }"`
			)
			.join( '' ) }`;
		return content
			? `${ open }>${ content }</${ p }${ local }>`
			: `${ open }/>`;
	}

	inner(): string {
		return this.items.map( ( item ) => item.xml ).join( '' );
	}

	toString(): string {
		return this.items.length
			? this.element( this.parent, {}, this.inner() )
			: '';
	}
}

const HIGHLIGHT_NAMES: Record< string, string > = {
	FFFF00: 'yellow',
	'00FF00': 'green',
	'00FFFF': 'cyan',
	FF00FF: 'magenta',
	'0000FF': 'blue',
	FF0000: 'red',
	'000080': 'darkBlue',
	'008080': 'darkCyan',
	'008000': 'darkGreen',
	800080: 'darkMagenta',
	800000: 'darkRed',
	808000: 'darkYellow',
	808080: 'darkGray',
	C0C0C0: 'lightGray',
	'000000': 'black',
	FFFFFF: 'white',
};

const FORMAT_KEYS: Array< keyof TextFormat > = [
	'bold',
	'italic',
	'underline',
	'strike',
	'superscript',
	'subscript',
	'code',
	'color',
	'highlight',
];

export function sameFormat( a: TextFormat, b: TextFormat ): boolean {
	return FORMAT_KEYS.every(
		( key ) => ( a[ key ] || undefined ) === ( b[ key ] || undefined )
	);
}

/**
 * Changes run properties by the difference between two formats. The link is
 * not a run property and is left out.
 *
 * @param properties Run properties, changed in place.
 * @param from       Format they stand for now.
 * @param to         Format they should stand for.
 * @return The same properties.
 */
export function applyFormat(
	properties: Properties,
	from: TextFormat,
	to: TextFormat
): Properties {
	const toggle = ( key: 'bold' | 'italic' | 'strike', names: string[] ) => {
		if ( !! from[ key ] === !! to[ key ] ) {
			return;
		}
		if ( to[ key ] ) {
			for ( const name of names ) {
				properties.setValue( name );
			}
			return;
		}
		const direct = names.some( ( name ) => properties.has( name ) );
		properties.remove( ...names );
		if ( ! direct || properties.has( 'rStyle' ) ) {
			// It came from a style, so it has to be switched off.
			for ( const name of names ) {
				properties.setValue( name, { val: '0' } );
			}
		}
	};
	toggle( 'bold', [ 'b', 'bCs' ] );
	toggle( 'italic', [ 'i', 'iCs' ] );
	toggle( 'strike', [ 'strike' ] );
	if ( from.strike && ! to.strike ) {
		properties.remove( 'dstrike' );
	}
	if ( !! from.underline !== !! to.underline ) {
		properties.setValue( 'u', { val: to.underline ? 'single' : 'none' } );
	}
	const vertical = ( { superscript, subscript }: TextFormat ) => {
		if ( superscript ) {
			return 'superscript';
		}
		return subscript ? 'subscript' : 'baseline';
	};
	if ( vertical( from ) !== vertical( to ) ) {
		properties.setValue( 'vertAlign', { val: vertical( to ) } );
	}
	if ( !! from.code !== !! to.code ) {
		if ( to.code ) {
			properties.setValue( 'rFonts', {
				ascii: 'Courier New',
				hAnsi: 'Courier New',
				cs: 'Courier New',
			} );
		} else {
			properties.remove( 'rFonts' );
		}
	}
	const color = ( value?: string ) => value?.replace( '#', '' ).toUpperCase();
	if ( color( from.color ) !== color( to.color ) ) {
		if ( to.color ) {
			properties.setValue( 'color', { val: color( to.color )! } );
		} else {
			properties.setValue( 'color', { val: 'auto' } );
		}
	}
	if ( color( from.highlight ) !== color( to.highlight ) ) {
		properties.remove( 'highlight', 'shd' );
		const next = color( to.highlight );
		if ( next && HIGHLIGHT_NAMES[ next ] ) {
			properties.setValue( 'highlight', {
				val: HIGHLIGHT_NAMES[ next ],
			} );
		} else if ( next ) {
			properties.setValue( 'shd', {
				val: 'clear',
				color: 'auto',
				fill: next,
			} );
		}
	}
	return properties;
}
