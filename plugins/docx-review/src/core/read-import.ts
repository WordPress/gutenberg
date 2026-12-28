/**
 * The text of HTML and plain text files embedded in a Word file.
 *
 * Nothing is run or loaded: only text, simple formatting, safe links and
 * tables are taken over.
 */
import {
	attributeOf,
	decodeEntities,
	isSafeLink,
	parseAttributes,
} from './html.ts';
import type {
	DocBlock,
	Inline,
	Paragraph,
	ParagraphFormat,
	Table,
	TextFormat,
} from './types.ts';

/**
 * The blocks of an embedded file, or undefined for a format unknown here.
 *
 * @param bytes
 * @param type   Its content type.
 * @param prefix Start of the keys.
 */
export function importText(
	bytes: Uint8Array,
	type: string,
	prefix: string
): DocBlock[] | undefined {
	const text = decode( bytes );
	const start = text.slice( 0, 2000 ).trimStart();
	if (
		/^(?:\{\\rtf|MIME-Version:)|^Content-Type: *multipart/im.test( start )
	) {
		return undefined;
	}
	if (
		/html/i.test( type ) ||
		/^<(?:!doctype html|html|head|body)\b/i.test( start )
	) {
		return importHtml( text, prefix );
	}
	if ( ! /^text\/plain\b/i.test( type ) || text.includes( '\0' ) ) {
		return undefined;
	}
	return text
		.replace( /\r\n?/g, '\n' )
		.replace( /\n$/, '' )
		.split( '\n' )
		.map( ( line, at ) => {
			const paragraph = newParagraph( `${ prefix }/${ at }` );
			if ( line ) {
				paragraph.inlines.push( newText( line, {} ) );
			}
			return paragraph;
		} );
}

function decode( bytes: Uint8Array ): string {
	const [ a, b ] = bytes;
	if ( ( a === 0xff && b === 0xfe ) || ( a === 0xfe && b === 0xff ) ) {
		return new TextDecoder( a === 0xff ? 'utf-16le' : 'utf-16be' ).decode(
			bytes
		);
	}
	try {
		return new TextDecoder( 'utf-8', { fatal: true } ).decode( bytes );
	} catch {
		return new TextDecoder( 'windows-1252' ).decode( bytes );
	}
}

function newParagraph( key: string, format: ParagraphFormat = {} ): Paragraph {
	return { type: 'paragraph', key, format, inlines: [], markChanges: [] };
}

function newText( text: string, format: TextFormat ): Inline {
	return { type: 'text', text, format, changes: [], comments: [] };
}

const FORMATS: Record< string, TextFormat > = {
	b: { bold: true },
	strong: { bold: true },
	i: { italic: true },
	em: { italic: true },
	u: { underline: true },
	s: { strike: true },
	strike: { strike: true },
	del: { strike: true },
	sup: { superscript: true },
	sub: { subscript: true },
	code: { code: true },
};

const BLOCKS =
	/^(?:p|div|h[1-6]|ul|ol|li|blockquote|pre|table|caption|thead|tbody|tfoot|tr|td|th|section|article|header|footer|main|nav|aside|figure|figcaption|address|dl|dt|dd|hr|form|fieldset|body|html)$/;

const VOID =
	/^(?:br|hr|img|input|meta|link|wbr|col|base|source|track|area|embed)$/;

/** Elements whose content is no text. */
const SKIPPED =
	/<!--[\s\S]*?(?:-->|$)|<(script|style|title|template|noscript|iframe|object|svg|math)\b[^>]*(?:>[\s\S]*?(?:<\/\1\s*>|$)|$)/gi;

/** Elements deeper than this lose their formatting, not their text. */
const MAX_DEPTH = 100;

interface Token {
	/** Text, when it is no tag. */
	text?: string;
	name?: string;
	isEnd?: boolean;
	attributes?: string;
}

/**
 * Text and tags, one by one. No search is repeated from every `<`, so that a
 * damaged or hostile page takes no longer than another one of its size.
 *
 * @param source HTML without comments.
 */
function* tokensOf( source: string ): Generator< Token > {
	const start = /<(?:(\/?)([a-z][a-z0-9:]*)|[!?])/iy;
	const special = /["'>]/g;
	let hasQuotes = true;
	const endOf = ( from: number ): number => {
		special.lastIndex = from;
		while ( hasQuotes ) {
			const found = special.exec( source );
			if ( found?.[ 0 ] === '>' ) {
				return found.index;
			}
			const end = found
				? source.indexOf( found[ 0 ], found.index + 1 )
				: -1;
			// A quote that is never closed: they mean nothing from here on.
			hasQuotes = end >= 0;
			special.lastIndex = end + 1;
		}
		return source.indexOf( '>', from );
	};
	let at = 0;
	while ( at < source.length ) {
		start.lastIndex = at;
		const tag = start.exec( source );
		if ( tag ) {
			const from = start.lastIndex;
			const end = tag[ 2 ] ? endOf( from ) : source.indexOf( '>', from );
			if ( end < 0 ) {
				yield { text: source.slice( at ) };
				return;
			}
			if ( tag[ 2 ] ) {
				yield {
					name: tag[ 2 ].toLowerCase(),
					isEnd: tag[ 1 ] === '/',
					attributes: source.slice( from, end ),
				};
			}
			at = end + 1;
			continue;
		}
		const next = source.indexOf( '<', at + 1 );
		yield { text: source.slice( at, next < 0 ? undefined : next ) };
		at = next < 0 ? source.length : next;
	}
}

// Without the `head`, whose title is no text.
function withoutHead( html: string ): string {
	const end = /<\/head\s*>/i.exec( html );
	const start = end ? html.slice( 0, end.index ).search( /<head\b/i ) : -1;
	return end && start >= 0
		? html.slice( 0, start ) + html.slice( end.index + end[ 0 ].length )
		: html;
}

interface Open {
	tag: string;
	/** With that of the elements around it. */
	format: TextFormat;
	/** Where blocks went before this cell. */
	outer?: DocBlock[];
}

function importHtml( html: string, prefix: string ): DocBlock[] {
	const top: DocBlock[] = [];
	const stack: Open[] = [];
	const tables: Table[] = [];
	let target = top;
	let current: Paragraph | undefined;
	let count = 0;
	let lists = 0;
	const key = () => `${ prefix }/${ count++ }`;
	const inside = ( tag: string ) =>
		stack.some( ( item ) => item.tag === tag );

	const endParagraph = () => {
		const last = current?.inlines[ current.inlines.length - 1 ];
		if ( last?.type === 'text' ) {
			last.text = last.text.replace( / $/, '' );
		}
		current = undefined;
	};
	const paragraph = (): Paragraph => {
		if ( ! current ) {
			const format: ParagraphFormat = {};
			for ( const { tag } of stack ) {
				if ( /^h[1-6]$/.test( tag ) ) {
					format.heading = Number( tag[ 1 ] );
				}
			}
			const items = stack.filter( ( { tag } ) => /^[uo]l$/.test( tag ) );
			if ( items.length && ! format.heading ) {
				format.list = {
					ordered: items[ items.length - 1 ].tag === 'ol',
					level: Math.min( items.length - 1, 8 ),
					numId: `${ prefix }/list${ lists }`,
				};
			} else if ( inside( 'blockquote' ) && ! format.heading ) {
				format.quote = true;
			}
			current = newParagraph( key(), format );
			target.push( current );
		}
		return current;
	};
	const addText = ( raw: string ) => {
		let text = decodeEntities( raw );
		if ( ! inside( 'pre' ) ) {
			text = text.replace( /[ \t\r\n\f]+/g, ' ' );
			const last = current?.inlines[ current.inlines.length - 1 ];
			if (
				! last ||
				last.type === 'break' ||
				( last.type === 'text' && last.text.endsWith( ' ' ) )
			) {
				text = text.replace( /^ /, '' );
			}
		}
		if ( text ) {
			const format = stack[ stack.length - 1 ]?.format;
			paragraph().inlines.push( newText( text, { ...format } ) );
		}
	};
	const close = ( at: number ) => {
		while ( stack.length > at ) {
			const { tag, outer } = stack.pop()!;
			if ( BLOCKS.test( tag ) ) {
				endParagraph();
			}
			if ( outer ) {
				target = outer;
			}
			if ( tag === 'table' ) {
				tables.pop();
			}
		}
	};
	const open = ( tag: string, source: string ) => {
		const attributes = { tag, attrs: parseAttributes( source ) };
		const read = ( name: string ) => attributeOf( attributes, name );
		if ( BLOCKS.test( tag ) ) {
			endParagraph();
		}
		if ( stack.length >= MAX_DEPTH && ! VOID.test( tag ) ) {
			return;
		}
		const around = stack[ stack.length - 1 ]?.format;
		const item: Open = { tag, format: { ...around, ...FORMATS[ tag ] } };
		const table = tables[ tables.length - 1 ];
		if ( tag === 'a' ) {
			const href = read( 'href' );
			if ( href && /^[a-z]+:/i.test( href ) && isSafeLink( href ) ) {
				item.format.href = href;
			}
		} else if ( ( tag === 'ul' || tag === 'ol' ) && ! inside( 'li' ) ) {
			lists++;
		} else if ( tag === 'table' ) {
			const next: Table = { type: 'table', key: key(), rows: [] };
			target.push( next );
			tables.push( next );
		} else if ( tag === 'tr' && table ) {
			table.rows.push( {
				key: `${ table.key }/r${ table.rows.length }`,
				cells: [],
				header: inside( 'thead' ),
				changes: [],
			} );
		} else if ( ( tag === 'td' || tag === 'th' ) && table?.rows.length ) {
			const row = table.rows[ table.rows.length - 1 ];
			const span = ( name: string ) =>
				Math.max(
					1,
					Math.min( parseInt( read( name ) ?? '', 10 ) || 1, 1000 )
				);
			const cell = {
				key: `${ row.key }/c${ row.cells.length }`,
				blocks: [],
				colSpan: span( 'colspan' ),
				rowSpan: span( 'rowspan' ),
			};
			row.cells.push( cell );
			item.outer = target;
			target = cell.blocks;
		}
		if ( ! VOID.test( tag ) ) {
			stack.push( item );
			return;
		}
		const base = { format: {}, changes: [], comments: [] };
		if ( tag === 'br' ) {
			paragraph().inlines.push( {
				type: 'break',
				kind: 'line',
				...base,
			} );
		} else if ( tag === 'img' ) {
			// The picture is not loaded: that would tell its server about it.
			const alt = read( 'alt' );
			paragraph().inlines.push( {
				type: 'opaque',
				element: 'image',
				label: alt ? `[Image: ${ alt }]` : '[Image]',
				...base,
			} );
		}
	};

	const source = withoutHead( html.replace( SKIPPED, '' ) );
	for ( const { text, name: tag, isEnd, attributes = '' } of tokensOf(
		source
	) ) {
		if ( ! tag ) {
			addText( text ?? '' );
			continue;
		}
		const cell = stack.findLastIndex( ( item ) =>
			/^(?:td|th|table)$/.test( item.tag )
		);
		if ( isEnd ) {
			const at = stack.findLastIndex( ( item ) => item.tag === tag );
			// A stray end tag in a cell must not close the table around it.
			if (
				at >= 0 &&
				( at >= cell || /^(?:table|tr|thead|tbody|tfoot)$/.test( tag ) )
			) {
				close( at );
			}
			continue;
		}
		// End tags that may be left out.
		const ends: Record< string, RegExp > = {
			li: /^li$/,
			tr: /^tr$/,
			td: /^t[dh]$/,
			th: /^t[dh]$/,
		};
		const over =
			ends[ tag ] ??
			( BLOCKS.test( tag ) ? /^(?:p|h[1-6])$/ : undefined );
		let wall = /^(?:t[dh]|table)$/;
		if ( tag === 'li' ) {
			wall = /^(?:[uo]l|t[dh])$/;
		} else if ( tag === 'tr' || tag === 'td' || tag === 'th' ) {
			wall = /^table$/;
		}
		if ( over ) {
			for (
				let i = stack.length - 1;
				i >= 0 && ! wall.test( stack[ i ].tag );
				i--
			) {
				if ( over.test( stack[ i ].tag ) ) {
					close( i );
					break;
				}
			}
		}
		open( tag, attributes );
	}
	close( 0 );
	return top;
}
