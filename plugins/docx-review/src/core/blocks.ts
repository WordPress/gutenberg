/**
 * Block markup to a tree and back, without a DOM or the block library.
 *
 * `parseBlocks()` and `serializeBlocks()` are exact inverses: markup nobody
 * changed comes back byte for byte. `createBlock()` writes what the save
 * functions in `packages/block-library/src` write for the blocks an import
 * produces, so the editor finds every block valid.
 */
import {
	escapeAttribute,
	markKey,
	parseAttributes,
	parseRichText,
	plainText,
	tagEnds,
} from './html.ts';

/**
 * A parsed block. `innerContent` is its saved HTML with `null` where an inner
 * block sits. A block with no name is the HTML between blocks.
 */
export interface Block {
	name: string | null;
	/** The attributes in the block's comment. */
	attrs: Record< string, any >;
	innerBlocks: Block[];
	innerContent: Array< string | null >;
	/** The comment's JSON as read, written back while `attrs` is unchanged. */
	source?: { raw: string; json: string };
}

export interface TableCellAttributes {
	/** Rich text HTML. */
	content: string;
	tag: 'td' | 'th';
	align?: string;
	colspan?: string;
	rowspan?: string;
}

export interface TableRowAttributes {
	cells: TableCellAttributes[];
}

/** Attributes that live in a block's HTML rather than in its comment. */
export interface SourcedAttributes {
	/** Rich text of a paragraph, heading or list item. */
	content?: string;
	head?: TableRowAttributes[];
	body?: TableRowAttributes[];
	foot?: TableRowAttributes[];
	url?: string;
	alt?: string;
}

const DELIMITER =
	/<!--\s+(\/)?wp:([a-z][a-z0-9_-]*(?:\/[a-z][a-z0-9_-]*)?)\s+([\s\S]*?)-->/g;

// Parses post content. White space between blocks is kept as nameless blocks.
export function parseBlocks( content: string ): Block[] {
	const root: Block = {
		name: null,
		attrs: {},
		innerBlocks: [],
		innerContent: [],
	};
	const stack: Block[] = [ root ];
	const top = () => stack[ stack.length - 1 ];
	const addHTML = ( html: string ) => {
		if ( ! html ) {
			return;
		}
		if ( stack.length === 1 ) {
			root.innerBlocks.push( {
				name: null,
				attrs: {},
				innerBlocks: [],
				innerContent: [ html ],
			} );
		} else {
			top().innerContent.push( html );
		}
	};
	const pattern = new RegExp( DELIMITER.source, 'g' );
	let position = 0;
	let match;
	// Without the rest, no comment that is not closed is searched to the end.
	const comments = content.slice( 0, content.lastIndexOf( '-->' ) + 3 );
	while ( ( match = pattern.exec( comments ) ) ) {
		const [ whole, closer, rawName, rest ] = match;
		const name = rawName.includes( '/' ) ? rawName : `core/${ rawName }`;
		if ( closer && ( stack.length === 1 || top().name !== name ) ) {
			// A stray closer is text.
			continue;
		}
		addHTML( content.slice( position, match.index ) );
		position = match.index + whole.length;
		if ( closer ) {
			// Runs of HTML split by a stray delimiter are one string.
			stack.pop();
			continue;
		}
		const isVoid = /\/$/.test( rest );
		const raw = ( isVoid ? rest.slice( 0, -1 ) : rest ).trim();
		let attrs: Record< string, any > = {};
		if ( raw ) {
			try {
				attrs = JSON.parse( raw );
			} catch {
				attrs = {};
			}
		}
		const block: Block = {
			name,
			attrs,
			innerBlocks: [],
			innerContent: [],
			...( raw && { source: { raw, json: JSON.stringify( attrs ) } } ),
		};
		top().innerBlocks.push( block );
		if ( stack.length > 1 ) {
			top().innerContent.push( null );
		}
		if ( ! isVoid ) {
			stack.push( block );
		}
	}
	addHTML( content.slice( position ) );
	return root.innerBlocks;
}

// The JSON of a block comment, escaped as `serializeAttributes()` does.
export function serializeAttributes( attrs: Record< string, any > ): string {
	return JSON.stringify( attrs )
		.replaceAll( '\\\\', '\\u005c' )
		.replaceAll( '--', '\\u002d\\u002d' )
		.replaceAll( '<', '\\u003c' )
		.replaceAll( '>', '\\u003e' )
		.replaceAll( '&', '\\u0026' )
		.replaceAll( '\\"', '\\u0022' );
}

function serializeInner( block: Block ): string {
	let child = 0;
	return block.innerContent
		.map( ( part ) =>
			part === null
				? serializeBlock( block.innerBlocks[ child++ ] )
				: part
		)
		.join( '' );
}

export function serializeBlock( block: Block ): string {
	const inner = serializeInner( block );
	if ( block.name === null ) {
		return inner;
	}
	const name = block.name.startsWith( 'core/' )
		? block.name.slice( 5 )
		: block.name;
	let attributes = '';
	if ( Object.keys( block.attrs ).length ) {
		attributes =
			block.source && block.source.json === JSON.stringify( block.attrs )
				? `${ block.source.raw } `
				: `${ serializeAttributes( block.attrs ) } `;
	}
	return inner
		? `<!-- wp:${ name } ${ attributes }-->${ inner }<!-- /wp:${ name } -->`
		: `<!-- wp:${ name } ${ attributes }/-->`;
}

/*
 * Writes blocks as post content. Blocks from `parseBlocks()` carry the white
 * space between them; new blocks are separated by a blank line.
 */
export function serializeBlocks( blocks: Block[] ): string {
	let content = '';
	blocks.forEach( ( block, index ) => {
		if ( index && block.name && blocks[ index - 1 ].name ) {
			content += '\n\n';
		}
		content += serializeBlock( block );
	} );
	return content;
}

// The HTML inside a block's comments, inner blocks written out.
export function innerHTML( block: Block ): string {
	return serializeInner( block );
}

// Calls `visit` for every named block, parents first.
export function walkBlocks(
	blocks: Block[],
	visit: ( block: Block, parents: Block[] ) => void,
	parents: Block[] = []
): void {
	for ( const block of blocks ) {
		if ( block.name ) {
			visit( block, parents );
			walkBlocks( block.innerBlocks, visit, [ ...parents, block ] );
		}
	}
}

const OPENER = /^(\s*<([a-z0-9]+)((?:"[^"]*"|'[^']*'|[^"'>])*)>)/i;

const TEXT_BLOCKS = new Set( [
	'core/paragraph',
	'core/heading',
	'core/list-item',
] );

export function isTextBlock( block: Block ): boolean {
	return TEXT_BLOCKS.has( block.name ?? '' );
}

// The rich text HTML of a paragraph, heading or list item.
export function getContent( block: Block ): string {
	const first = block.innerContent[ 0 ] ?? '';
	const opener = OPENER.exec( first );
	if ( ! opener ) {
		return '';
	}
	const inner = first.slice( opener[ 0 ].length );
	if ( block.innerContent.length > 1 ) {
		return inner;
	}
	const end = inner.lastIndexOf( `</${ opener[ 2 ] }>` );
	return end < 0 ? inner : inner.slice( 0, end );
}

// The block with other rich text, everything else as it was.
export function withContent( block: Block, content: string ): Block {
	const first = block.innerContent[ 0 ] ?? '';
	const opener = OPENER.exec( first );
	if ( ! opener ) {
		return block;
	}
	const previous = getContent( block );
	const rest = first.slice( opener[ 0 ].length + previous.length );
	return {
		...block,
		innerContent: [
			opener[ 0 ] + content + rest,
			...block.innerContent.slice( 1 ),
		],
	};
}

// The block with other inner blocks, its own HTML as it was.
export function withInnerBlocks( block: Block, innerBlocks: Block[] ): Block {
	const named = innerBlocks.filter( ( inner ) => inner.name );
	const parts = block.innerContent;
	const first = parts.indexOf( null );
	let prefix: string;
	let suffix: string;
	if ( first >= 0 ) {
		prefix = parts.slice( 0, first ).join( '' );
		suffix = parts.slice( parts.lastIndexOf( null ) + 1 ).join( '' );
	} else {
		const html = parts.join( '' );
		const end = html.lastIndexOf( '</' );
		prefix = end < 0 ? html : html.slice( 0, end );
		suffix = end < 0 ? '' : html.slice( end );
	}
	const innerContent: Array< string | null > = named.length
		? [ prefix ]
		: [ prefix + suffix ];
	named.forEach( ( _, index ) => {
		if ( index ) {
			innerContent.push( '\n\n' );
		}
		innerContent.push( null );
	} );
	if ( named.length ) {
		innerContent.push( suffix );
	}
	return { ...block, innerBlocks: named, innerContent };
}

const ALIGNMENTS = [ 'left', 'center', 'right' ];

export function textAlignOf( attrs: Record< string, any > ): string | null {
	const align = attrs.style?.typography?.textAlign;
	return ALIGNMENTS.includes( align ) ? align : null;
}

function classes( ...names: Array< string | null | undefined | false > ) {
	return names.filter( Boolean ).join( ' ' );
}

function element(
	tag: string,
	attrs: Array< [ string, string | null | undefined ] >
): string {
	return `<${ tag }${ attrs
		.filter( ( [ , value ] ) => value !== null && value !== undefined )
		.map(
			( [ name, value ] ) => ` ${ name }="${ escapeAttribute( value! ) }"`
		)
		.join( '' ) }>`;
}

function tableSections( {
	head = [],
	body = [],
	foot = [],
}: SourcedAttributes ): string {
	const section = ( tag: string, rows: TableRowAttributes[] ) =>
		rows.length
			? `<${ tag }>${ rows
					.map(
						( { cells } ) =>
							`<tr>${ cells
								.map(
									( cell ) =>
										element( cell.tag, [
											[
												'class',
												cell.align
													? `has-text-align-${ cell.align }`
													: null,
											],
											[ 'data-align', cell.align ],
											[ 'colspan', cell.colspan ],
											[ 'rowspan', cell.rowspan ],
										] ) +
										cell.content +
										`</${ cell.tag }>`
								)
								.join( '' ) }</tr>`
					)
					.join( '' ) }</${ tag }>`
			: '';
	return (
		section( 'thead', head ) +
		section( 'tbody', body ) +
		section( 'tfoot', foot )
	);
}

// The HTML a block's save function writes, `null` for the inner blocks.
function save(
	name: string,
	attrs: Record< string, any >,
	sourced: SourcedAttributes
): Array< string | null > {
	const align = textAlignOf( attrs );
	const alignClass = align && `has-text-align-${ align }`;
	switch ( name ) {
		case 'core/paragraph':
			return [
				`${ element( 'p', [ [ 'class', alignClass ] ] ) }${
					sourced.content ?? ''
				}</p>`,
			];
		case 'core/heading': {
			const tag = `h${ attrs.level ?? 2 }`;
			return [
				`${ element( tag, [
					[ 'class', classes( 'wp-block-heading', alignClass ) ],
				] ) }${ sourced.content ?? '' }</${ tag }>`,
			];
		}
		case 'core/list': {
			const tag = attrs.ordered ? 'ol' : 'ul';
			return [
				element( tag, [
					[
						'start',
						attrs.start === undefined
							? null
							: String( attrs.start ),
					],
					[
						'style',
						[
							...Object.entries(
								attrs.style?.spacing?.margin ?? {}
							).map(
								( [ side, value ] ) =>
									`margin-${ side }:${ value }`
							),
							...( attrs.ordered &&
							attrs.type &&
							attrs.type !== 'decimal'
								? [ `list-style-type:${ attrs.type }` ]
								: [] ),
						].join( ';' ) || null,
					],
					[ 'class', 'wp-block-list' ],
				] ),
				null,
				`</${ tag }>`,
			];
		}
		case 'core/list-item':
			return [ `<li>${ sourced.content ?? '' }`, null, '</li>' ];
		case 'core/quote':
			return [
				'<blockquote class="wp-block-quote">',
				null,
				'</blockquote>',
			];
		case 'core/table': {
			const sections = tableSections( sourced );
			return sections
				? [
						`<figure class="wp-block-table">${ element( 'table', [
							[
								'class',
								attrs.hasFixedLayout === false
									? null
									: 'has-fixed-layout',
							],
						] ) }${ sections }</table></figure>`,
					]
				: [];
		}
		case 'core/image': {
			const style = [
				attrs.width && `width:${ attrs.width }`,
				( attrs.width || attrs.height ) &&
					`height:${ attrs.height ?? 'auto' }`,
			]
				.filter( Boolean )
				.join( ';' );
			const image = element( 'img', [
				[ 'src', sourced.url ],
				[ 'alt', sourced.alt ?? '' ],
				[ 'style', style || null ],
			] ).replace( />$/, '/>' );
			return [
				`${ element( 'figure', [
					[
						'class',
						classes(
							'wp-block-image',
							attrs.align && `align${ attrs.align }`,
							( attrs.width || attrs.height ) && 'is-resized'
						),
					],
				] ) }${ image }</figure>`,
			];
		}
		case 'core/separator':
			return [
				'<hr class="wp-block-separator has-alpha-channel-opacity"/>',
			];
		case 'core/nextpage':
			return [ '<!--nextpage-->' ];
	}
	return [];
}

/*
 * Creates one of the blocks an import produces: paragraph, heading, list,
 * list-item, quote, table, image, separator, nextpage or footnotes.
 */
export function createBlock(
	name: string,
	attrs: Record< string, any > = {},
	sourced: SourcedAttributes = {},
	innerBlocks: Block[] = []
): Block {
	const parts = save( name, attrs, sourced );
	const innerContent: Array< string | null > = [];
	const addHTML = ( html: string ) => {
		const last = innerContent.length - 1;
		if ( typeof innerContent[ last ] === 'string' ) {
			innerContent[ last ] += html;
		} else {
			innerContent.push( html );
		}
	};
	if ( parts.length ) {
		addHTML( '\n' );
		for ( const part of parts ) {
			if ( part !== null ) {
				addHTML( part );
				continue;
			}
			innerBlocks.forEach( ( _, index ) => {
				if ( index ) {
					addHTML( '\n\n' );
				}
				innerContent.push( null );
			} );
		}
		addHTML( '\n' );
	}
	return { name, attrs, innerBlocks, innerContent };
}

interface Element {
	tag: string;
	attributes: string;
	content: string;
}

/*
 * The elements with one of these names, each up to the next closing tag. What
 * is not closed is skipped, without a search to the end for each.
 */
function elementsOf(
	html: string,
	names: string[],
	hasQuotes = false
): Element[] {
	const elements: Element[] = [];
	const ends = tagEnds( html, hasQuotes );
	const closers = new Map(
		names.map( ( name ) => {
			const pattern = new RegExp( `</${ name }>`, 'gi' );
			let last = -1;
			while ( pattern.test( html ) ) {
				last = pattern.lastIndex - name.length - 3;
			}
			return [ name, { pattern, last } ];
		} )
	);
	const opener = new RegExp( `<(${ names.join( '|' ) })`, 'gi' );
	let match;
	while ( ( match = opener.exec( html ) ) ) {
		const tag = match[ 1 ].toLowerCase();
		const from = opener.lastIndex;
		const end = ends[ from ];
		const { pattern, last } = closers.get( tag )!;
		if ( end < 0 || last <= end ) {
			continue;
		}
		pattern.lastIndex = end + 1;
		const closer = pattern.exec( html )!;
		elements.push( {
			tag,
			attributes: html.slice( from, end ),
			content: html.slice( end + 1, closer.index ),
		} );
		opener.lastIndex = pattern.lastIndex;
	}
	return elements;
}

function parseRows( html: string, section: string ): TableRowAttributes[] {
	const [ found ] = elementsOf( html, [ section ] );
	if ( ! found ) {
		return [];
	}
	return elementsOf( found.content, [ 'tr' ] ).map( ( row ) => ( {
		cells: elementsOf( row.content, [ 'td', 'th' ], true ).map(
			( { tag, attributes, content } ) => {
				const attrs = Object.fromEntries(
					parseAttributes( attributes )
				);
				return {
					content,
					tag: tag as 'td' | 'th',
					...( attrs[ 'data-align' ] && {
						align: attrs[ 'data-align' ],
					} ),
					...( attrs.colspan && { colspan: attrs.colspan } ),
					...( attrs.rowspan && { rowspan: attrs.rowspan } ),
				};
			}
		),
	} ) );
}

// Attributes the editor reads from a block's HTML.
export function sourcedAttributes( block: Block ): SourcedAttributes {
	if ( isTextBlock( block ) ) {
		return { content: getContent( block ) };
	}
	const html = block.innerContent.filter( ( part ) => part ).join( '' );
	if ( block.name === 'core/table' ) {
		return {
			head: parseRows( html, 'thead' ),
			body: parseRows( html, 'tbody' ),
			foot: parseRows( html, 'tfoot' ),
		};
	}
	if ( block.name === 'core/image' ) {
		const ends = tagEnds( html );
		const image = [ ...html.matchAll( /<img/gi ) ]
			.map( ( { index } ) => index + 4 )
			.find( ( from ) => ends[ from ] >= 0 );
		const attrs = Object.fromEntries(
			parseAttributes(
				( image ? html.slice( image, ends[ image ] ) : '' ).replace(
					/\/\s*$/,
					''
				)
			)
		);
		return { url: attrs.src, alt: attrs.alt ?? '' };
	}
	return {};
}

/**
 * Sets a block's attributes the way accepting an attribute suggestion does,
 * changing only the HTML those attributes control. A null value unsets.
 *
 * @param block   Block.
 * @param changes Heading `level`, `style` (text alignment), list `ordered`
 *                and `start`, table `head`, `body` and `foot`, or any
 *                attribute kept in the comment.
 */
export function withAttributes(
	block: Block,
	changes: Record< string, any >
): Block {
	const attrs = { ...block.attrs };
	let innerContent = [ ...block.innerContent ];
	const patchOpener = (
		patch: (
			tag: string,
			attributes: Array< [ string, string ] >
		) => {
			tag: string;
			attributes: Array< [ string, string ] >;
		}
	) => {
		const opener = OPENER.exec( innerContent[ 0 ] ?? '' );
		if ( ! opener ) {
			return;
		}
		const next = patch( opener[ 2 ], parseAttributes( opener[ 3 ] ) );
		const space = /^\s*/.exec( opener[ 0 ] )![ 0 ];
		innerContent[ 0 ] =
			space +
			element( next.tag, next.attributes ) +
			innerContent[ 0 ]!.slice( opener[ 0 ].length );
		if ( next.tag !== opener[ 2 ] ) {
			const last = innerContent.length - 1;
			innerContent[ last ] = innerContent[ last ]!.replace(
				new RegExp( `</${ opener[ 2 ] }>(\\s*)$` ),
				`</${ next.tag }>$1`
			);
		}
	};
	const sections: SourcedAttributes = {};
	for ( const [ key, value ] of Object.entries( changes ) ) {
		if (
			block.name === 'core/table' &&
			( key === 'head' || key === 'body' || key === 'foot' )
		) {
			sections[ key ] = value ?? [];
			continue;
		}
		if ( value === null || value === undefined ) {
			delete attrs[ key ];
		} else {
			attrs[ key ] = value;
		}
		if ( block.name === 'core/heading' && key === 'level' ) {
			if ( attrs.level === 2 ) {
				// The default is not written.
				delete attrs.level;
			}
			patchOpener( ( _tag, attributes ) => ( {
				tag: `h${ value ?? 2 }`,
				attributes,
			} ) );
		}
		if ( key === 'style' ) {
			const align = textAlignOf( attrs );
			patchOpener( ( tag, attributes ) => {
				const kept = attributes.filter(
					( [ name ] ) => name !== 'class'
				);
				const names = (
					attributes.find(
						( [ name ] ) => name === 'class'
					)?.[ 1 ] ?? ''
				)
					.split( /\s+/ )
					.filter(
						( name ) =>
							name && ! name.startsWith( 'has-text-align-' )
					);
				if ( align ) {
					names.push( `has-text-align-${ align }` );
				}
				return {
					tag,
					attributes: names.length
						? [ ...kept, [ 'class', names.join( ' ' ) ] ]
						: kept,
				};
			} );
		}
		if (
			block.name === 'core/list' &&
			( key === 'ordered' || key === 'start' )
		) {
			patchOpener( ( _tag, attributes ) => ( {
				tag: attrs.ordered ? 'ol' : 'ul',
				attributes: [
					...( attrs.start === undefined
						? []
						: [
								[ 'start', String( attrs.start ) ] as [
									string,
									string,
								],
							] ),
					...attributes.filter( ( [ name ] ) => name !== 'start' ),
				],
			} ) );
		}
	}
	if ( Object.keys( sections ).length ) {
		const table = { ...sourcedAttributes( block ), ...sections };
		const html = innerContent.join( '' );
		const next = tableSections( table );
		if ( ! next ) {
			innerContent = [];
		} else if ( html.trim() ) {
			innerContent = [
				html.replace(
					/(<table(?:"[^"]*"|'[^']*'|[^"'>])*>)[\s\S]*<\/table>/i,
					( _whole, opener ) => `${ opener }${ next }</table>`
				),
			];
		} else {
			innerContent = createBlock(
				'core/table',
				attrs,
				table
			).innerContent;
		}
	}
	return { ...block, attrs, innerContent };
}

/*
 * Rewrites note ids: inline suggestion and comment marks, `metadata.noteId`
 * and the `commentId` of suggestion markers, nested ones included. An id the
 * map does not name stays.
 */
export function remapNoteIds(
	content: string,
	map: Record< number, number >
): string {
	const mapped = ( id: unknown ) => map[ Number( id ) ] ?? id;
	const inHTML = ( html: string ) =>
		html.replace( /<mark\b[^>]*>/g, ( tag ) => {
			if ( tag.includes( 'wp-suggestion-' ) ) {
				return tag.replace(
					/( data-suggestion-id=")([^"]*)"/,
					( _, name, id ) => `${ name }${ mapped( id ) }"`
				);
			}
			return tag.includes( 'wp-note' )
				? tag.replace(
						/( data-id=")([^"]*)"/,
						( _, name, id ) => `${ name }${ mapped( id ) }"`
					)
				: tag;
		} );
	const inMarker = ( marker: any ): any =>
		marker && typeof marker === 'object'
			? {
					...marker,
					...( marker.commentId !== undefined && {
						commentId: mapped( marker.commentId ),
					} ),
					...( Array.isArray( marker.nested ) && {
						nested: marker.nested.map( inMarker ),
					} ),
				}
			: marker;
	const inBlock = ( block: Block ): Block => {
		const metadata = block.attrs.metadata;
		const attrs =
			metadata &&
			( metadata.noteId !== undefined ||
				metadata.suggestion !== undefined )
				? {
						...block.attrs,
						metadata: {
							...metadata,
							...( metadata.noteId !== undefined && {
								noteId: Array.isArray( metadata.noteId )
									? metadata.noteId.map( mapped )
									: mapped( metadata.noteId ),
							} ),
							...( metadata.suggestion !== undefined && {
								suggestion: inMarker( metadata.suggestion ),
							} ),
						},
					}
				: block.attrs;
		return {
			...block,
			attrs,
			innerBlocks: block.innerBlocks.map( inBlock ),
			innerContent: block.innerContent.map( ( part ) =>
				part === null ? null : inHTML( part )
			),
		};
	};
	return serializeBlocks( parseBlocks( content ).map( inBlock ) );
}

// Ids of the notes linked to a block.
export function noteIdsOf( block: Block ): number[] {
	const noteId = block.attrs.metadata?.noteId;
	return ( Array.isArray( noteId ) ? noteId : [ noteId ] )
		.map( Number )
		.filter( ( id ) => id > 0 );
}

/* eslint-disable no-bitwise */
export function hashString( text: string ): string {
	let a = 0xdeadbeef;
	let b = 0x41c6ce57;
	for ( let i = 0; i < text.length; i++ ) {
		const code = text.charCodeAt( i );
		a = Math.imul( a ^ code, 2654435761 );
		b = Math.imul( b ^ code, 1597334677 );
	}
	a = Math.imul( a ^ ( a >>> 16 ), 2246822507 );
	a ^= Math.imul( b ^ ( b >>> 13 ), 3266489909 );
	b = Math.imul( b ^ ( b >>> 16 ), 2246822507 );
	b ^= Math.imul( a ^ ( a >>> 13 ), 3266489909 );
	return ( 4294967296 * ( 2097151 & b ) + ( a >>> 0 ) ).toString( 36 );
}
/* eslint-enable no-bitwise */

/** HTML attributes that change with no edit: ids, authors, uploaded files. */
const VOLATILE = new Set( [
	'data-suggestion-id',
	'data-suggestion-run',
	'data-author',
	'data-id',
	'src',
] );

function canonicalHTML( html: string ): unknown[] {
	const canonical = ( mark: {
		tag: string;
		attrs: Array< [ string, string ] >;
	} ) =>
		markKey( {
			tag: mark.tag,
			attrs: mark.attrs
				.filter(
					( [ name ] ) =>
						! VOLATILE.has( name ) &&
						! ( mark.tag === 'img' && name === 'class' )
				)
				.map( ( [ name, value ] ): [ string, string ] => [
					name,
					name === 'style'
						? value.replace( /\s+/g, '' ).replace( /;$/, '' )
						: value,
				] )
				.sort( ( x, y ) => ( x[ 0 ] < y[ 0 ] ? -1 : 1 ) ),
		} );
	const canonicalRuns: Array< [ string, string ] > = [];
	for ( const run of parseRichText( html ) ) {
		const key =
			run.marks.map( canonical ).join( '' ) +
			( run.object ? canonical( run.object ) : '' );
		const last = canonicalRuns[ canonicalRuns.length - 1 ];
		if ( last && ! run.object && last[ 0 ] === key ) {
			last[ 1 ] += run.text;
		} else {
			canonicalRuns.push( [ key, run.text ] );
		}
	}
	return canonicalRuns;
}

function canonicalValue( value: any, key = '' ): unknown {
	if ( typeof value === 'string' ) {
		return value.includes( '<' ) || value.includes( '&' )
			? canonicalHTML( value )
			: value;
	}
	if ( Array.isArray( value ) ) {
		return value.map( ( entry ) => canonicalValue( entry ) );
	}
	if ( value && typeof value === 'object' ) {
		const skip =
			key === 'suggestion' || key === 'nested'
				? [ 'commentId', 'authorId', 'groupId', 'run' ]
				: [];
		return Object.keys( value )
			.filter( ( name ) => ! skip.includes( name ) )
			.sort()
			.map( ( name ) => [
				name,
				name === 'nested'
					? value.nested.map( ( entry: any ) =>
							canonicalValue( entry, 'nested' )
						)
					: canonicalValue( value[ name ], name ),
			] );
	}
	return value ?? null;
}

/*
 * Hash of a block as the user sees it, for `metadata.docx.h`. It stays the
 * same when the server renumbers notes, uploads images or the editor saves
 * the block untouched, and changes with the text, formatting, attributes, or
 * a suggestion being added or decided. Inner blocks are not part of it: they
 * have their own.
 */
export function hashBlock( block: Block ): string {
	const { metadata, ...attrs } = block.attrs;
	const ownMetadata = { ...metadata };
	delete ownMetadata.docx;
	delete ownMetadata.noteId;
	if ( block.name === 'core/image' ) {
		delete attrs.id;
		delete attrs.sizeSlug;
		delete attrs.linkDestination;
	}
	const html = block.innerContent
		.filter( ( part ) => part !== null )
		.join( '' )
		.trim();
	return hashString(
		JSON.stringify( [
			block.name,
			canonicalValue( attrs ),
			canonicalValue( ownMetadata ),
			block.innerBlocks.length || block.name === 'core/list-item'
				? canonicalHTML(
						block.name === 'core/list-item'
							? getContent( block )
							: html.replace( /\s+/g, ' ' )
					)
				: canonicalHTML( html ),
		] )
	);
}

/*
 * The start of a block's text as a suggestion payload quotes it, or nothing
 * for a block with no text. See `blockExcerpt()` in the editor.
 */
export function excerptOf( block: Block ): { excerpt?: string } {
	if ( ! isTextBlock( block ) ) {
		return {};
	}
	const text = plainText( parseRichText( getContent( block ) ) )
		.replace( /\s+/g, ' ' )
		.trim();
	if ( ! text ) {
		return {};
	}
	const characters = Array.from( text );
	return {
		excerpt:
			characters.length <= 120
				? text
				: `${ characters.slice( 0, 119 ).join( '' ).trimEnd() }…`,
	};
}
