/**
 * Rich text HTML to runs and back, without a DOM.
 *
 * `parseRichText()` splits the HTML of a rich text attribute into runs that
 * carry the elements around them, outermost first. `serializeRichText()` is
 * its inverse and writes what the editor's rich text writes: neighbouring
 * runs share an element while every element outside it is the same.
 */
import type { TextFormat } from './types.ts';

/** Stands for an object (image, footnote anchor) in a run's text. */
export const OBJECT = '\uFFFC';

/** What a Word tab is shown as: one character that survives white space collapsing. */
export const TAB = '\u2003';

/**
 * Class of the `<small>` around the label of something WordPress cannot show.
 * It is not part of the document's text.
 */
export const PLACEHOLDER = 'docx-placeholder';

/** Second class of that `<small>` for a picture the file only links to. */
export const LINKED_PICTURE = 'docx-linked-picture';

/** Class of characters that WordPress must not act on. */
export const LITERAL = 'docx-literal';

/** An element around a run. */
export interface Mark {
	tag: string;
	attrs: Array< [ string, string ] >;
}

/** An element that is one character of the text. */
export interface InlineObject extends Mark {
	/** Raw HTML inside it (a footnote anchor's link). */
	inner?: string;
}

/** Text whose characters all have the same elements around them. */
export interface Run {
	/** `\n` is a line break, `OBJECT` (always alone) the run's `object`. */
	text: string;
	/** Outermost first. */
	marks: Mark[];
	object?: InlineObject;
}

export type SuggestionKind = 'add' | 'del' | 'format';

const ENTITIES: Record< string, string > = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: '\u00A0',
	emsp: '\u2003',
	ensp: '\u2002',
	thinsp: '\u2009',
	shy: '\u00AD',
	hellip: '…',
	mdash: '—',
	ndash: '–',
	lsquo: '‘',
	rsquo: '’',
	ldquo: '“',
	rdquo: '”',
	copy: '©',
	reg: '®',
	trade: '™',
	bull: '•',
	middot: '·',
	sect: '§',
	euro: '€',
	pound: '£',
};

export function decodeEntities( text: string ): string {
	if ( ! text.includes( '&' ) ) {
		return text;
	}
	return text.replace(
		/&(?:#x([0-9a-f]+)|#([0-9]+)|([a-z][a-z0-9]*));/gi,
		( whole, hex, decimal, name ) => {
			if ( name ) {
				return Object.hasOwn( ENTITIES, name )
					? ENTITIES[ name ]
					: whole;
			}
			const code = parseInt( hex ?? decimal, hex ? 16 : 10 );
			return code > 0 && code <= 0x10ffff
				? String.fromCodePoint( code )
				: whole;
		}
	);
}

/*
 * Escapes text the way a browser serializes it, which is what the editor
 * keeps for a value nobody has edited.
 */
export function escapeText( text: string ): string {
	return text
		.replace( /&/g, '&amp;' )
		.replace( /</g, '&lt;' )
		.replace( />/g, '&gt;' )
		.replace( /\u00A0/g, '&nbsp;' );
}

export function escapeAttribute( value: string ): string {
	return value
		.replace( /&/g, '&amp;' )
		.replace( /"/g, '&quot;' )
		.replace( /</g, '&lt;' )
		.replace( />/g, '&gt;' );
}

// Attributes of an opening tag, decoded, in source order.
export function parseAttributes( source: string ): Array< [ string, string ] > {
	const attrs: Array< [ string, string ] > = [];
	const pattern =
		/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
	let match;
	while ( ( match = pattern.exec( source ) ) ) {
		attrs.push( [
			match[ 1 ].toLowerCase(),
			decodeEntities( match[ 2 ] ?? match[ 3 ] ?? match[ 4 ] ?? '' ),
		] );
	}
	return attrs;
}

export function attributeOf( mark: Mark, name: string ): string | undefined {
	return mark.attrs.find( ( [ key ] ) => key === name )?.[ 1 ];
}

export function hasClass( mark: Mark, name: string ): boolean {
	return ( attributeOf( mark, 'class' ) ?? '' )
		.split( /\s+/ )
		.includes( name );
}

/** Elements deeper than this lose their formatting, not their text. */
const MAX_DEPTH = 100;

interface Tag {
	/** Where it is, or a comment, which has no name. */
	start: number;
	end: number;
	isCloser: boolean;
	name: string;
	attributes: string;
}

/*
 * Where a tag ends that has got to each place: at the next `>` that is not in
 * quotes, or nowhere (-1), as when a quote is not closed. Read backward, so
 * that nothing is searched twice.
 */
export function tagEnds( html: string, hasQuotes = true ): Int32Array {
	const ends = new Int32Array( html.length + 1 ).fill( -1 );
	let double = -1;
	let single = -1;
	for ( let at = html.length - 1; at >= 0; at-- ) {
		const character = html[ at ];
		if ( character === '>' ) {
			ends[ at ] = at;
		} else if ( hasQuotes && character === '"' ) {
			ends[ at ] = double < 0 ? -1 : ends[ double + 1 ];
			double = at;
		} else if ( hasQuotes && character === "'" ) {
			ends[ at ] = single < 0 ? -1 : ends[ single + 1 ];
			single = at;
		} else {
			ends[ at ] = ends[ at + 1 ];
		}
	}
	return ends;
}

/*
 * The tags and comments in HTML, in order. Damaged or hostile HTML takes no
 * longer than other HTML of its size.
 */
class Tags {
	private html: string;
	private ends?: Int32Array;
	private position = 0;
	private lastComment: number;

	constructor( html: string ) {
		this.html = html;
		this.lastComment = html.lastIndexOf( '-->' );
	}

	// Goes on from a place further on.
	skipTo( position: number ) {
		this.position = position;
	}

	next(): Tag | undefined {
		const { html } = this;
		const opener = /(\/?)([a-z][a-z0-9-]*)/iy;
		for (
			let start = html.indexOf( '<', this.position );
			start >= 0;
			start = html.indexOf( '<', start + 1 )
		) {
			if (
				this.lastComment >= start + 4 &&
				html.startsWith( '<!--', start )
			) {
				const end = html.indexOf( '-->', start + 4 ) + 3;
				this.position = end;
				return {
					start,
					end,
					isCloser: false,
					name: '',
					attributes: '',
				};
			}
			opener.lastIndex = start + 1;
			const found = opener.exec( html );
			if ( ! found ) {
				continue;
			}
			this.ends ??= tagEnds( html );
			const end = this.ends[ opener.lastIndex ];
			if ( end >= 0 ) {
				this.position = end + 1;
				return {
					start,
					end: end + 1,
					isCloser: !! found[ 1 ],
					name: found[ 2 ].toLowerCase(),
					attributes: html.slice( opener.lastIndex, end ),
				};
			}
		}
		return undefined;
	}
}

const VOID_OBJECTS = new Set( [ 'img', 'hr', 'input', 'wbr' ] );

// Parses the HTML of a rich text attribute.
export function parseRichText( html: string ): Run[] {
	const runs: Run[] = [];
	const open: Mark[] = [];
	/** How many of each element are open. */
	const counts = new Map< string, number >();
	let marks: Mark[] = [];
	let isStale = false;
	const marksNow = () => {
		if ( isStale ) {
			marks = open.slice( 0, MAX_DEPTH );
			isStale = false;
		}
		return marks;
	};
	const push = ( text: string ) => {
		if ( ! text ) {
			return;
		}
		const last = runs[ runs.length - 1 ];
		if ( last && ! last.object && last.marks === marksNow() ) {
			last.text += text;
		} else {
			runs.push( { text, marks: marksNow() } );
		}
	};
	const tags = new Tags( html );
	const lastNote = html.lastIndexOf( '</sup>' );
	let position = 0;
	let found: Tag | undefined;
	while ( ( found = tags.next() ) ) {
		push( decodeEntities( html.slice( position, found.start ) ) );
		position = found.end;
		const { name: tag, isCloser, attributes } = found;
		if ( ! tag ) {
			continue;
		}
		if ( isCloser ) {
			if ( counts.get( tag ) ) {
				let closed;
				do {
					closed = open.pop()!.tag;
					counts.set( closed, counts.get( closed )! - 1 );
				} while ( closed !== tag );
				isStale = true;
			}
			continue;
		}
		if ( tag === 'br' ) {
			push( '\n' );
			continue;
		}
		const mark: Mark = {
			tag,
			attrs: parseAttributes( attributes.replace( /\/\s*$/, '' ) ),
		};
		if ( VOID_OBJECTS.has( tag ) ) {
			runs.push( { text: OBJECT, marks: marksNow(), object: mark } );
			continue;
		}
		if ( tag === 'sup' && position <= lastNote && hasClass( mark, 'fn' ) ) {
			const end = html.indexOf( '</sup>', position );
			runs.push( {
				text: OBJECT,
				marks: marksNow(),
				object: { ...mark, inner: html.slice( position, end ) },
			} );
			position = end + '</sup>'.length;
			tags.skipTo( position );
			continue;
		}
		if ( ! attributes.endsWith( '/' ) ) {
			open.push( mark );
			counts.set( tag, ( counts.get( tag ) ?? 0 ) + 1 );
			isStale = true;
		}
	}
	push( decodeEntities( html.slice( position ) ) );
	return runs;
}

function openTag( { tag, attrs }: Mark ): string {
	return `<${ tag }${ attrs
		.map(
			( [ name, value ] ) => ` ${ name }="${ escapeAttribute( value ) }"`
		)
		.join( '' ) }>`;
}

// Identity of an element: its tag and attributes.
export function markKey( mark: Mark ): string {
	return openTag( mark );
}

// Writes runs as the HTML the editor's rich text writes.
export function serializeRichText( runs: Run[] ): string {
	let html = '';
	let open: Mark[] = [];
	let keys: string[] = [];
	const closeTo = ( depth: number ) => {
		while ( open.length > depth ) {
			html += `</${ open.pop()!.tag }>`;
		}
		keys.length = depth;
	};
	for ( const run of runs ) {
		if ( ! run.text ) {
			continue;
		}
		const next = run.marks.map( markKey );
		let shared = 0;
		while (
			shared < keys.length &&
			shared < next.length &&
			keys[ shared ] === next[ shared ]
		) {
			shared++;
		}
		closeTo( shared );
		for ( let i = shared; i < next.length; i++ ) {
			html += next[ i ];
		}
		open = [ ...run.marks ];
		keys = next;
		if ( run.object ) {
			html += openTag( run.object );
			if ( run.object.inner !== undefined ) {
				html += `${ run.object.inner }</${ run.object.tag }>`;
			}
		} else {
			html += escapeText( run.text ).replace( /\n/g, '<br>' );
		}
	}
	closeTo( 0 );
	return html;
}

// The plain text of runs, objects left out.
export function plainText( runs: Run[] ): string {
	return runs.map( ( run ) => ( run.object ? '' : run.text ) ).join( '' );
}

/*
 * Makes white space survive the editor, which collapses it like a browser: a
 * space at either end, or next to another space, becomes a no-break space.
 */
export function protectSpaces( runs: Run[] ): Run[] {
	const text = runs.map( ( run ) => run.text ).join( '' );
	let offset = 0;
	return runs.map( ( run ) => {
		let changed = '';
		for ( let i = 0; i < run.text.length; i++, offset++ ) {
			const isLoose =
				run.text[ i ] === ' ' &&
				( offset === 0 ||
					offset === text.length - 1 ||
					text[ offset + 1 ] === ' ' ||
					text[ offset + 1 ] === '\n' ||
					text[ offset - 1 ] === '\n' );
			changed += isLoose ? '\u00A0' : run.text[ i ];
		}
		return changed === run.text ? run : { ...run, text: changed };
	} );
}

const SUGGESTION_KINDS: SuggestionKind[] = [ 'add', 'format', 'del' ];

// The suggestion a mark belongs to, or null for any other element.
export function suggestionOf( mark: Mark ): {
	kind: SuggestionKind;
	id: number;
	author?: number;
	scope?: string;
} | null {
	if ( mark.tag !== 'mark' ) {
		return null;
	}
	const kind = SUGGESTION_KINDS.find( ( candidate ) =>
		hasClass( mark, `wp-suggestion-${ candidate }` )
	);
	if ( ! kind ) {
		return null;
	}
	const author = attributeOf( mark, 'data-author' );
	const scope = attributeOf( mark, 'data-suggestion-scope' );
	return {
		kind,
		id: Number( attributeOf( mark, 'data-suggestion-id' ) ),
		...( author !== undefined && { author: Number( author ) } ),
		...( scope && { scope } ),
	};
}

// The note an inline comment mark (`mark.wp-note`) belongs to, or null.
export function commentNoteOf( mark: Mark ): number | null {
	return mark.tag === 'mark' && hasClass( mark, 'wp-note' )
		? Number( attributeOf( mark, 'data-id' ) )
		: null;
}

/** The part of a table a mark adds or removes, besides its text. */
export type SuggestionScope = 'row' | 'cell';

/**
 * The text of an added or removed cell that is empty: a mark needs a
 * character to sit on. It counts only as the first character of a cell, under
 * a mark with a scope.
 */
export const EMPTY_CELL = '\u200B';

// The mark of a suggestion, attributes in the order rich text writes them.
export function suggestionMark(
	kind: SuggestionKind,
	id: number,
	author?: number | null,
	scope?: SuggestionScope
): Mark {
	const attrs: Mark[ 'attrs' ] = [
		[ 'data-suggestion-id', String( id ) ],
		[ 'data-suggestion-type', kind ],
	];
	if ( author !== undefined && author !== null ) {
		attrs.push( [ 'data-author', String( author ) ] );
	}
	if ( scope ) {
		attrs.push( [ 'data-suggestion-scope', scope ] );
	}
	attrs.push( [ 'class', `wp-suggestion-${ kind }` ] );
	return { tag: 'mark', attrs };
}

export function commentMark( id: number ): Mark {
	return {
		tag: 'mark',
		attrs: [
			[ 'data-id', String( id ) ],
			[ 'class', 'wp-note' ],
		],
	};
}

/*
 * Puts markers in the editor's canonical order: additions, formatting,
 * deletions, each oldest first, then comment marks and formatting elements in
 * their existing order. See `canonicalizeSuggestionStack()`.
 */
export function canonicalMarks( marks: Mark[] ): Mark[] {
	const markers: Array< { mark: Mark; rank: number; id: number } > = [];
	const others: Mark[] = [];
	const seen = new Set< string >();
	for ( const mark of marks ) {
		const suggestion = suggestionOf( mark );
		if ( ! suggestion ) {
			others.push( mark );
			continue;
		}
		const key = `${ suggestion.kind }:${ suggestion.id }`;
		if ( ! seen.has( key ) ) {
			seen.add( key );
			markers.push( {
				mark,
				rank: SUGGESTION_KINDS.indexOf( suggestion.kind ),
				id: suggestion.id,
			} );
		}
	}
	if ( ! markers.length ) {
		return marks;
	}
	markers.sort( ( a, b ) => a.rank - b.rank || a.id - b.id );
	return [ ...markers.map( ( { mark } ) => mark ), ...others ];
}

/** A rich text format as a suggestion's delta records it. */
export interface FormatDescriptor {
	type: string;
	attributes?: Record< string, string >;
}

const HIGHLIGHTS: Record< string, string > = {
	yellow: 'ffff00',
	green: '00ff00',
	cyan: '00ffff',
	magenta: 'ff00ff',
	blue: '0000ff',
	red: 'ff0000',
	darkblue: '000080',
	darkcyan: '008080',
	darkgreen: '008000',
	darkmagenta: '800080',
	darkred: '800000',
	darkyellow: '808000',
	darkgray: '808080',
	lightgray: 'c0c0c0',
	black: '000000',
	white: 'ffffff',
};

function cssColor( value: string | undefined ): string | undefined {
	const color = value?.replace( /^#/, '' ).toLowerCase();
	if ( ! color || color === 'auto' || color === 'none' ) {
		return undefined;
	}
	if ( /^[0-9a-f]{6}$/.test( color ) ) {
		return `#${ color }`;
	}
	return HIGHLIGHTS[ color ] && `#${ HIGHLIGHTS[ color ] }`;
}

/** Protocols WordPress keeps in a link. */
const LINK = /^(?:(?:https?|ftps?|mailto|tel|sms):|#|\/|[^:]*$)/i;

export function isSafeLink( href: string ): boolean {
	return LINK.test( href.trim() );
}

export interface FormatElement {
	mark: Mark;
	descriptor: FormatDescriptor;
}

// Each formatting element with the format the editor reads it as.
export function formatElements( format: TextFormat ): FormatElement[] {
	const elements: FormatElement[] = [];
	const add = (
		tag: string,
		type: string,
		attrs: Mark[ 'attrs' ] = [],
		attributes?: Record< string, string >
	) =>
		elements.push( {
			mark: { tag, attrs },
			descriptor: { type, ...( attributes && { attributes } ) },
		} );
	if ( format.href && isSafeLink( format.href ) ) {
		add( 'a', 'core/link', [ [ 'href', format.href ] ], {
			url: format.href,
		} );
	}
	const color = cssColor( format.color );
	const highlight = cssColor( format.highlight );
	if ( color || highlight ) {
		// Not `rgba( 0, 0, 0, 0 )` as the editor's picker writes: the server
		// takes that out of a proposed format, which then matches no text.
		const style = [
			`background-color:${ highlight ?? 'transparent' }`,
			...( color ? [ `color:${ color }` ] : [] ),
		].join( ';' );
		add(
			'mark',
			'core/text-color',
			[
				[ 'style', style ],
				[ 'class', 'has-inline-color' ],
			],
			{ style }
		);
	}
	if ( format.bold ) {
		add( 'strong', 'core/bold' );
	}
	if ( format.italic ) {
		add( 'em', 'core/italic' );
	}
	// A link is underlined already.
	if ( format.underline && ! format.href ) {
		const style = 'text-decoration: underline';
		add( 'span', 'core/underline', [ [ 'style', style ] ], { style } );
	}
	if ( format.strike ) {
		add( 's', 'core/strikethrough' );
	}
	if ( format.code ) {
		add( 'code', 'core/code' );
	}
	if ( format.superscript ) {
		add( 'sup', 'core/superscript' );
	} else if ( format.subscript ) {
		add( 'sub', 'core/subscript' );
	}
	return elements;
}

// The formatting of a run, read from the elements around it.
export function formatOf( marks: Mark[] ): TextFormat {
	const format: TextFormat = {};
	for ( const mark of marks ) {
		switch ( mark.tag ) {
			case 'strong':
			case 'b':
				format.bold = true;
				break;
			case 'em':
			case 'i':
				format.italic = true;
				break;
			case 's':
			case 'del':
			case 'strike':
				format.strike = true;
				break;
			case 'sup':
				format.superscript = true;
				break;
			case 'sub':
				format.subscript = true;
				break;
			case 'code':
			case 'kbd':
				format.code = true;
				break;
			case 'u':
				format.underline = true;
				break;
			case 'a': {
				const href = attributeOf( mark, 'href' );
				if ( href ) {
					format.href = href;
				}
				break;
			}
			case 'span':
			case 'mark': {
				if ( suggestionOf( mark ) || commentNoteOf( mark ) !== null ) {
					break;
				}
				const style = attributeOf( mark, 'style' ) ?? '';
				if ( /text-decoration\s*:[^;]*underline/i.test( style ) ) {
					format.underline = true;
				}
				const color = /(?:^|;)\s*color\s*:\s*#([0-9a-f]{6})/i.exec(
					style
				);
				if ( color ) {
					format.color = color[ 1 ].toLowerCase();
				}
				const highlight = /background-color\s*:\s*#([0-9a-f]{6})/i.exec(
					style
				);
				if ( highlight ) {
					format.highlight = highlight[ 1 ].toLowerCase();
				}
				break;
			}
		}
	}
	return format;
}

/** Shortcodes of WordPress that load something from an address. */
const LOADING_SHORTCODE = /embed|video|audio|playlist/i;

/*
 * Keeps WordPress from acting on text: it makes an embed of a paragraph that is
 * an address and nothing else, and runs shortcodes, so a reader's browser would
 * load something from another host. An element in the address, or after the
 * bracket, prevents both. Entities do not, as the editor saves them as text.
 *
 * With suggestions, what is left can be such text once they are decided.
 */
export function disarm( html: string, isParagraph: boolean ): string {
	// Whether an address can be in it, once some of the text goes.
	const hasAddress = ( text: string ) => {
		const colon = text.indexOf( ':' );
		return colon >= 0 && text.lastIndexOf( '/' ) > colon;
	};
	if ( ! html.includes( '[' ) && ! hasAddress( html ) ) {
		return html;
	}
	const parts: Array< { tag?: string; text: string; inLink: boolean } > = [];
	const tags = new Tags( html );
	let position = 0;
	let links = 0;
	let pending = 0;
	let hasPending = false;
	let all = '';
	let certain = '';
	const open: boolean[] = [];
	const addText = ( text: string ) => {
		parts.push( { text, inLink: links > 0 } );
		all += text;
		certain += pending ? '' : text;
	};
	let found: Tag | undefined;
	while ( ( found = tags.next() ) ) {
		const { start, end, name, isCloser } = found;
		addText( html.slice( position, start ) );
		const tag = html.slice( start, end );
		position = end;
		parts.push( { tag, text: '', inLink: false } );
		if ( name === 'a' ) {
			links += isCloser ? -1 : 1;
		} else if ( name === 'mark' ) {
			if ( isCloser ) {
				pending -= open.pop() ? 1 : 0;
			} else {
				const isPending = tag.includes( 'data-suggestion-id' );
				open.push( isPending );
				pending += isPending ? 1 : 0;
				hasPending ||= isPending;
			}
		}
	}
	addText( html.slice( position ) );
	const isAddress =
		isParagraph &&
		( hasPending
			? hasAddress( all ) && ! /\s/.test( certain.trim() )
			: /^\s*https?:\/\/\S+\s*$/i.test( all ) );
	const isLoading = LOADING_SHORTCODE.test( all ) || all.includes( '//' );
	if ( ! isAddress && ! all.includes( '[' ) ) {
		return html;
	}
	// Where a text is next, from places that only go up.
	const finder = ( text: string ) => {
		let next = -1;
		return ( from: number ) => {
			if ( next < from ) {
				next = all.indexOf( text, from );
				next = next < 0 ? Infinity : next;
			}
			return next;
		};
	};
	const nextBracket = finder( ']' );
	const nextSlashes = finder( '//' );
	const nameAt = /\/?[a-z][\w-]*/iy;
	let offset = 0;
	return parts
		.map( ( { tag, text, inLink } ) => {
			if ( tag !== undefined ) {
				return tag;
			}
			const start = offset;
			offset += text.length;
			return text.replace( /\[+|\/+/g, ( characters, at: number ) => {
				const after = start + at + characters.length;
				let isRisky = isAddress && ! inLink;
				if ( characters.startsWith( '[' ) ) {
					nameAt.lastIndex = after;
					const name = nameAt.exec( all )?.[ 0 ] ?? '';
					isRisky =
						// What it closes can have its address in another block.
						name.startsWith( '/' ) ||
						LOADING_SHORTCODE.test( name ) ||
						( hasPending &&
							( isLoading || all.includes( '/' ) ) ) ||
						( !! name &&
							nextSlashes( after ) < nextBracket( after ) );
				}
				return isRisky
					? `<span class="${ LITERAL }">${ characters }</span>`
					: characters;
			} );
		} )
		.join( '' );
}
