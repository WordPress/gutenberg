/**
 * A small lossless XML parser and serializer.
 *
 * Every node keeps its offsets into the source string, so
 * `serializeXml( parseXml( source ) ) === source` and a writer can splice
 * untouched originals back verbatim. No DOM, no entity definitions, no DTD.
 */

const OOXML = 'http://schemas.openxmlformats.org/';
const STRICT = 'http://purl.oclc.org/ooxml/';
const MS = 'http://schemas.microsoft.com/office/';

/** Known namespaces; transitional and strict URIs share one prefix. */
const PREFIX_OF_URI = new Map< string, string >( [
	[ OOXML + 'wordprocessingml/2006/main', 'w' ],
	[ STRICT + 'wordprocessingml/main', 'w' ],
	[ OOXML + 'officeDocument/2006/relationships', 'r' ],
	[ STRICT + 'officeDocument/relationships', 'r' ],
	[ OOXML + 'drawingml/2006/wordprocessingDrawing', 'wp' ],
	[ STRICT + 'drawingml/wordprocessingDrawing', 'wp' ],
	[ OOXML + 'drawingml/2006/main', 'a' ],
	[ STRICT + 'drawingml/main', 'a' ],
	[ OOXML + 'drawingml/2006/picture', 'pic' ],
	[ STRICT + 'drawingml/picture', 'pic' ],
	[ OOXML + 'drawingml/2006/chart', 'c' ],
	[ STRICT + 'drawingml/chart', 'c' ],
	[ OOXML + 'drawingml/2006/diagram', 'dgm' ],
	[ STRICT + 'drawingml/diagram', 'dgm' ],
	[ OOXML + 'officeDocument/2006/math', 'm' ],
	[ STRICT + 'officeDocument/math', 'm' ],
	[ OOXML + 'markup-compatibility/2006', 'mc' ],
	[ 'urn:schemas-microsoft-com:vml', 'v' ],
	[ 'urn:schemas-microsoft-com:office:office', 'o' ],
	[ 'urn:schemas-microsoft-com:office:word', 'w10' ],
	[ MS + 'word/2010/wordml', 'w14' ],
	[ MS + 'word/2012/wordml', 'w15' ],
	// Written by early versions of Word 2013.
	[ MS + 'word/2010/11/wordml', 'w15' ],
	[ MS + 'word/2018/wordml', 'w16' ],
	[ MS + 'word/2018/wordml/cex', 'w16cex' ],
	[ MS + 'word/2016/wordml/cid', 'w16cid' ],
	[ MS + 'word/2023/wordml/word16du', 'w16du' ],
	[ MS + 'word/2015/wordml/symex', 'w16se' ],
	[ MS + 'word/2010/wordprocessingDrawing', 'wp14' ],
	[ MS + 'word/2010/wordprocessingShape', 'wps' ],
	[ MS + 'word/2010/wordprocessingGroup', 'wpg' ],
	[ MS + 'word/2010/wordprocessingCanvas', 'wpc' ],
	[ MS + 'word/2010/wordprocessingInk', 'wpi' ],
	[ MS + 'drawing/2010/main', 'a14' ],
	[ OOXML + 'package/2006/relationships', 'rel' ],
	[ OOXML + 'package/2006/content-types', 'ct' ],
	[ OOXML + 'package/2006/metadata/core-properties', 'cp' ],
	[ 'http://purl.org/dc/elements/1.1/', 'dc' ],
	[ OOXML + 'officeDocument/2006/extended-properties', 'ep' ],
	[ STRICT + 'officeDocument/extendedProperties', 'ep' ],
	[ 'http://www.w3.org/XML/1998/namespace', 'xml' ],
] );

/**
 * The fixed prefix this module uses for a namespace URI, if it knows it.
 * @param uri
 */
export function canonicalPrefix( uri: string ): string | undefined {
	return PREFIX_OF_URI.get( uri );
}

export interface XmlAttribute {
	/** As written, e.g. `w:val`. */
	name: string;
	/** Canonical name: known namespaces always use the same prefix. */
	tag: string;
	/** Decoded value. */
	value: string;
}

interface XmlNodeBase {
	/** The string the offsets point into. */
	src: string;
	/** Offsets into `src`; -1 for a node made by `createElement()`. */
	start: number;
	end: number;
	parent?: XmlElement;
}

export interface XmlElement extends XmlNodeBase {
	type: 'element';
	/** As written, e.g. `w:p`. */
	name: string;
	/**
	 * Canonical name, whatever prefix the file uses: `w:p` for both the
	 * transitional and the strict namespace, `{uri}local` for unknown ones.
	 */
	tag: string;
	/** Namespace URI, '' for none. */
	ns: string;
	attributes: XmlAttribute[];
	children: XmlNode[];
	/** End of the start tag. */
	innerStart: number;
	/** Start of the end tag; equal to `end` for `<w:p/>`. */
	innerEnd: number;
	/** Set when the attributes were edited: the start tag is rebuilt. */
	dirty?: boolean;
}

export interface XmlText extends XmlNodeBase {
	type: 'text';
	value: string;
	cdata?: boolean;
	/** Set when the value was edited. */
	dirty?: boolean;
}

/** Comment, processing instruction, XML declaration or doctype, verbatim. */
export interface XmlOther extends XmlNodeBase {
	type: 'comment' | 'pi' | 'doctype';
}

export type XmlNode = XmlElement | XmlText | XmlOther;

export interface XmlDocument {
	source: string;
	/** Everything at the top level, the root element included. */
	children: XmlNode[];
	root: XmlElement;
}

export class XmlError extends Error {
	offset: number;
	constructor( message: string, offset: number ) {
		super( `${ message } (at character ${ offset })` );
		this.name = 'XmlError';
		this.offset = offset;
	}
}

export interface XmlLimits {
	maxDepth?: number;
	maxNodes?: number;
}

const NAMED: Record< string, string > = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
};

/**
 * Decodes the five predefined entities and character references. Any other
 * entity stays as written: definitions in a DTD are never expanded.
 *
 * @param raw Raw XML text.
 */
export function decodeEntities( raw: string ): string {
	if ( raw.indexOf( '&' ) === -1 ) {
		return raw;
	}
	return raw.replace(
		/&(?:#[xX]([0-9a-fA-F]{1,8})|#([0-9]{1,8})|(amp|lt|gt|quot|apos));/g,
		( all, hex, dec, named ) => {
			if ( named ) {
				return NAMED[ named ];
			}
			const code = hex ? parseInt( hex, 16 ) : parseInt( dec, 10 );
			return code > 0 && code <= 0x10ffff
				? String.fromCodePoint( code )
				: all;
		}
	);
}

// Characters XML 1.0 cannot carry at all, not even as references.

const INVALID = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g;

export function escapeText( value: string ): string {
	return value
		.replace( INVALID, '' )
		.replace( /&/g, '&amp;' )
		.replace( /</g, '&lt;' )
		.replace( />/g, '&gt;' )
		.replace( /\r/g, '&#13;' );
}

export function escapeAttribute( value: string ): string {
	return escapeText( value )
		.replace( /"/g, '&quot;' )
		.replace( /\n/g, '&#10;' )
		.replace( /\t/g, '&#9;' );
}

function isSpace( code: number ): boolean {
	return code === 32 || code === 10 || code === 13 || code === 9;
}

type Scope = Map< string, string >;

export function parseXml(
	source: string,
	limits: XmlLimits = {}
): XmlDocument {
	const maxDepth = limits.maxDepth ?? 1000;
	const maxNodes = limits.maxNodes ?? 20_000_000;
	const length = source.length;
	const top: XmlNode[] = [];
	const stack: XmlElement[] = [];
	const scopes: Scope[] = [
		new Map( [ [ 'xml', 'http://www.w3.org/XML/1998/namespace' ] ] ),
	];
	const tagCache = new Map< string, string >();
	let root: XmlElement | undefined;
	let nodes = 0;
	let position = 0;
	let current: XmlElement | undefined;

	const canonicalName = ( uri: string, name: string ): string => {
		if ( ! uri ) {
			return name;
		}
		const key = uri + ' ' + name;
		let tag = tagCache.get( key );
		if ( tag === undefined ) {
			const local = name.slice( name.indexOf( ':' ) + 1 );
			const prefix = PREFIX_OF_URI.get( uri );
			tag = prefix ? `${ prefix }:${ local }` : `{${ uri }}${ local }`;
			tagCache.set( key, tag );
		}
		return tag;
	};
	const push = ( node: XmlNode ) => {
		if ( ++nodes > maxNodes ) {
			throw new XmlError( 'Too many nodes', position );
		}
		( current ? current.children : top ).push( node );
	};
	const addText = ( start: number, end: number ) => {
		if ( end <= start ) {
			return;
		}
		const raw = source.slice( start, end );
		if ( ! current && /[^\s\ufeff]/.test( raw ) ) {
			throw new XmlError( 'Text outside the root element', start );
		}
		push( {
			type: 'text',
			src: source,
			start,
			end,
			parent: current,
			value: decodeEntities( raw ),
		} );
	};
	const verbatim = (
		type: 'comment' | 'pi',
		close: string,
		skip: number
	) => {
		const at = source.indexOf( close, position + skip );
		if ( at === -1 ) {
			throw new XmlError( `Unclosed ${ type }`, position );
		}
		const end = at + close.length;
		push( { type, src: source, start: position, end, parent: current } );
		position = end;
	};

	while ( position < length ) {
		const open = source.indexOf( '<', position );
		if ( open === -1 ) {
			addText( position, length );
			break;
		}
		addText( position, open );
		position = open;
		const next = source.charCodeAt( open + 1 );

		if ( next === 47 /* / */ ) {
			const close = source.indexOf( '>', open );
			const name = source.slice( open + 2, close ).trimEnd();
			if ( close === -1 || ! current || current.name !== name ) {
				throw new XmlError(
					`Unexpected closing tag ${ name.slice( 0, 80 ) }`,
					open
				);
			}
			current.innerEnd = open;
			current.end = close + 1;
			position = close + 1;
			stack.pop();
			scopes.pop();
			current = stack[ stack.length - 1 ];
			continue;
		}
		if ( next === 63 /* ? */ ) {
			verbatim( 'pi', '?>', 2 );
			continue;
		}
		if ( next === 33 /* ! */ ) {
			if ( source.startsWith( '<!--', open ) ) {
				verbatim( 'comment', '-->', 4 );
			} else if ( source.startsWith( '<![CDATA[', open ) ) {
				const at = source.indexOf( ']]>', open + 9 );
				if ( at === -1 || ! current ) {
					throw new XmlError( 'Misplaced or unclosed CDATA', open );
				}
				push( {
					type: 'text',
					cdata: true,
					src: source,
					start: open,
					end: at + 3,
					parent: current,
					value: source.slice( open + 9, at ),
				} );
				position = at + 3;
			} else {
				if ( current || root ) {
					throw new XmlError( 'Misplaced declaration', open );
				}
				// A doctype: find its end, minding quotes and the subset.
				let depth = 0;
				let quote = '';
				let at = open + 2;
				for ( ; at < length; at++ ) {
					const c = source[ at ];
					if ( quote ) {
						quote = c === quote ? '' : quote;
					} else if ( c === '"' || c === "'" ) {
						quote = c;
					} else if ( c === '[' ) {
						depth++;
					} else if ( c === ']' ) {
						depth--;
					} else if ( c === '>' && depth <= 0 ) {
						break;
					}
				}
				if ( at >= length ) {
					throw new XmlError( 'Unclosed doctype', open );
				}
				push( {
					type: 'doctype',
					src: source,
					start: open,
					end: at + 1,
				} );
				position = at + 1;
			}
			continue;
		}

		// A start tag.
		let at = open + 1;
		while ( at < length ) {
			const c = source.charCodeAt( at );
			if ( isSpace( c ) || c === 47 || c === 62 ) {
				break;
			}
			at++;
		}
		const name = source.slice( open + 1, at );
		if ( ! name || name.indexOf( '<' ) !== -1 ) {
			throw new XmlError( 'Malformed tag', open );
		}
		if ( ! current && root ) {
			throw new XmlError( 'More than one root element', open );
		}
		const attributes: XmlAttribute[] = [];
		let scope = scopes[ scopes.length - 1 ];
		let ownScope = false;
		let selfClosing = false;
		for (;;) {
			while ( at < length && isSpace( source.charCodeAt( at ) ) ) {
				at++;
			}
			const c = source.charCodeAt( at );
			if ( c === 62 ) {
				at++;
				break;
			}
			if ( c === 47 && source.charCodeAt( at + 1 ) === 62 ) {
				selfClosing = true;
				at += 2;
				break;
			}
			const equals = at < length ? source.indexOf( '=', at ) : -1;
			if ( equals === -1 ) {
				throw new XmlError( 'Unclosed tag', open );
			}
			const attribute = source.slice( at, equals ).trimEnd();
			at = equals + 1;
			while ( at < length && isSpace( source.charCodeAt( at ) ) ) {
				at++;
			}
			const quote = source[ at ];
			const close =
				quote === '"' || quote === "'"
					? source.indexOf( quote, at + 1 )
					: -1;
			if ( close === -1 || ! attribute || /[\s<>"']/.test( attribute ) ) {
				throw new XmlError( 'Malformed attribute', at );
			}
			const value = decodeEntities( source.slice( at + 1, close ) );
			at = close + 1;
			attributes.push( { name: attribute, tag: attribute, value } );
			if ( attribute === 'xmlns' || attribute.startsWith( 'xmlns:' ) ) {
				if ( ! ownScope ) {
					scope = new Map( scope );
					ownScope = true;
				}
				scope.set( attribute.slice( 6 ), value.trim() );
			}
		}
		const colon = name.indexOf( ':' );
		const ns =
			scope.get( colon === -1 ? '' : name.slice( 0, colon ) ) ?? '';
		for ( const attribute of attributes ) {
			const split = attribute.name.indexOf( ':' );
			if ( split > 0 && ! attribute.name.startsWith( 'xmlns:' ) ) {
				attribute.tag = canonicalName(
					scope.get( attribute.name.slice( 0, split ) ) ?? '',
					attribute.name
				);
			}
		}
		const element: XmlElement = {
			type: 'element',
			src: source,
			name,
			tag: canonicalName( ns, name ),
			ns,
			attributes,
			children: [],
			parent: current,
			start: open,
			end: at,
			innerStart: at,
			innerEnd: at,
		};
		position = at;
		push( element );
		if ( ! current ) {
			root = element;
		}
		if ( ! selfClosing ) {
			if ( stack.length >= maxDepth ) {
				throw new XmlError( 'Elements are nested too deeply', open );
			}
			stack.push( element );
			scopes.push( scope );
			current = element;
		}
	}
	if ( current ) {
		throw new XmlError( `Unclosed element ${ current.name }`, length );
	}
	if ( ! root ) {
		throw new XmlError( 'No root element', 0 );
	}
	return { source, children: top, root };
}

/**
 * Writes a node, a document or a list of nodes. Untouched tags and text are
 * copied from the source; only new or `dirty` ones are generated.
 *
 * @param input What to write.
 */
export function serializeXml(
	input: XmlDocument | XmlNode | XmlNode[]
): string {
	const out: string[] = [];
	const write = ( node: XmlNode ) => {
		if ( node.type === 'text' && ( node.dirty || node.start < 0 ) ) {
			out.push( escapeText( node.value ) );
			return;
		}
		if ( node.type !== 'element' ) {
			out.push( node.src.slice( node.start, node.end ) );
			return;
		}
		const original = node.start >= 0;
		const wasEmpty = ! original || node.innerEnd === node.end;
		if (
			! original ||
			node.dirty ||
			( wasEmpty && node.children.length )
		) {
			out.push( '<', node.name );
			for ( const { name, value } of node.attributes ) {
				out.push( ' ', name, '="', escapeAttribute( value ), '"' );
			}
			if ( wasEmpty && ! node.children.length ) {
				out.push( '/>' );
				return;
			}
			out.push( '>' );
		} else {
			out.push( node.src.slice( node.start, node.innerStart ) );
			if ( wasEmpty ) {
				return;
			}
		}
		for ( const item of node.children ) {
			write( item );
		}
		out.push(
			wasEmpty
				? `</${ node.name }>`
				: node.src.slice( node.innerEnd, node.end )
		);
	};
	if ( Array.isArray( input ) ) {
		input.forEach( write );
	} else if ( 'root' in input ) {
		input.children.forEach( write );
	} else {
		write( input );
	}
	return out.join( '' );
}

/**
 * A new element; `name` is written as given and is also its `tag`.
 * @param name
 * @param attributes
 * @param children
 */
export function createElement(
	name: string,
	attributes: Record< string, string | undefined > = {},
	children: Array< XmlNode | string > = []
): XmlElement {
	const element: XmlElement = {
		type: 'element',
		src: '',
		start: -1,
		end: -1,
		innerStart: -1,
		innerEnd: -1,
		name,
		tag: name,
		ns: '',
		attributes: [],
		children: [],
	};
	for ( const [ key, value ] of Object.entries( attributes ) ) {
		if ( value !== undefined ) {
			element.attributes.push( { name: key, tag: key, value } );
		}
	}
	for ( const item of children ) {
		const node = typeof item === 'string' ? createText( item ) : item;
		node.parent = element;
		element.children.push( node );
	}
	return element;
}

export function createText( value: string ): XmlText {
	return { type: 'text', src: '', start: -1, end: -1, value };
}

/**
 * The value of the attribute with this canonical name.
 * @param element
 * @param tag
 */
export function attr(
	element: XmlElement | undefined,
	tag: string
): string | undefined {
	if ( element ) {
		for ( const attribute of element.attributes ) {
			if ( attribute.tag === tag ) {
				return attribute.value;
			}
		}
	}
	return undefined;
}

/**
 * The first child element with this canonical name.
 * @param element
 * @param tag
 */
export function child(
	element: XmlElement | undefined,
	tag: string
): XmlElement | undefined {
	if ( element ) {
		for ( const node of element.children ) {
			if ( node.type === 'element' && node.tag === tag ) {
				return node;
			}
		}
	}
	return undefined;
}

export function childElements(
	element: XmlElement | undefined,
	tag?: string
): XmlElement[] {
	return element
		? ( element.children.filter(
				( node ) =>
					node.type === 'element' && ( ! tag || node.tag === tag )
			) as XmlElement[] )
		: [];
}

/**
 * Every element below this one, in document order.
 * @param element
 * @param tag
 */
export function* descendants(
	element: XmlElement,
	tag?: string
): Generator< XmlElement > {
	const stack: XmlElement[] = childElements( element ).reverse();
	while ( stack.length ) {
		const node = stack.pop()!;
		if ( ! tag || node.tag === tag ) {
			yield node;
		}
		for ( let i = node.children.length - 1; i >= 0; i-- ) {
			const next = node.children[ i ];
			if ( next.type === 'element' ) {
				stack.push( next );
			}
		}
	}
}

export function textContent( element: XmlElement ): string {
	let text = '';
	for ( const node of element.children ) {
		if ( node.type === 'text' ) {
			text += node.value;
		} else if ( node.type === 'element' ) {
			text += textContent( node );
		}
	}
	return text;
}

/**
 * Resolves a prefix as written in the file at this element.
 * @param element
 * @param prefix
 */
export function lookupNamespace(
	element: XmlElement | undefined,
	prefix: string
): string | undefined {
	const name = prefix ? `xmlns:${ prefix }` : 'xmlns';
	for ( let at = element; at; at = at.parent ) {
		for ( const attribute of at.attributes ) {
			if ( attribute.name === name ) {
				return attribute.value.trim();
			}
		}
	}
	return undefined;
}

export interface DecodedXml {
	/** The text, a leading byte order mark included. */
	text: string;
	encoding: string;
}

export function decodeXml( bytes: Uint8Array ): DecodedXml {
	let encoding = 'utf-8';
	if (
		( bytes[ 0 ] === 0xff && bytes[ 1 ] === 0xfe ) ||
		( bytes[ 0 ] === 0x3c && bytes[ 1 ] === 0 )
	) {
		encoding = 'utf-16le';
	} else if (
		( bytes[ 0 ] === 0xfe && bytes[ 1 ] === 0xff ) ||
		( bytes[ 0 ] === 0 && bytes[ 1 ] === 0x3c )
	) {
		encoding = 'utf-16be';
	} else {
		const head = String.fromCharCode( ...bytes.subarray( 0, 200 ) );
		const declared =
			/^(?:\u00ef\u00bb\u00bf)?<\?xml[^>]*?encoding\s*=\s*["']([\w.:-]+)["']/.exec(
				head
			)?.[ 1 ];
		if ( declared && ! /^utf-?(8|16)/i.test( declared ) ) {
			encoding = declared.toLowerCase();
		}
	}
	let decoder: TextDecoder;
	try {
		decoder = new TextDecoder( encoding, { ignoreBOM: true } );
	} catch {
		encoding = 'utf-8';
		decoder = new TextDecoder( encoding, { ignoreBOM: true } );
	}
	return { text: decoder.decode( bytes ), encoding };
}

/**
 * Encodes text back. Encodings other than UTF-16 become UTF-8, and the
 * declaration is corrected to match.
 *
 * @param text     The XML text.
 * @param encoding What `decodeXml()` found.
 */
export function encodeXml( text: string, encoding = 'utf-8' ): Uint8Array {
	if ( encoding === 'utf-16le' || encoding === 'utf-16be' ) {
		const bytes = new Uint8Array( text.length * 2 );
		const view = new DataView( bytes.buffer );
		for ( let i = 0; i < text.length; i++ ) {
			view.setUint16(
				i * 2,
				text.charCodeAt( i ),
				encoding === 'utf-16le'
			);
		}
		return bytes;
	}
	const output =
		encoding === 'utf-8'
			? text
			: text.replace(
					/^(\ufeff?<\?xml[^>]*?encoding\s*=\s*["'])[\w.:-]+/,
					'$1UTF-8'
				);
	return new TextEncoder().encode( output );
}
