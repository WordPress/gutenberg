/**
 * The post as the flat list a Word document is: paragraphs, tables, pictures
 * and page breaks, with what lists and quotes say about each.
 */
import {
	createBlock,
	getContent,
	hashBlock,
	innerHTML,
	isTextBlock,
	noteIdsOf,
	parseBlocks,
	sourcedAttributes,
	textAlignOf,
	withAttributes,
	withContent,
} from './blocks.ts';
import type {
	Block,
	TableCellAttributes,
	TableRowAttributes,
} from './blocks.ts';
import {
	commentNoteOf,
	decodeEntities,
	OBJECT,
	parseRichText,
	serializeRichText,
	suggestionOf,
} from './html.ts';
import { noteKey, pictureOf, tokensOf } from './write-runs.ts';
import type { Token } from './write-runs.ts';

export interface LeafFormat {
	heading?: number;
	align?: string;
	list?: {
		ordered: boolean;
		level: number;
		id: number;
		start?: number;
		/** Style of its numbers. */
		type?: string;
		/** Attributes a suggestion proposes. */
		after?: Record< string, any >;
	};
	quote?: boolean;
	/** Text under a picture or table, a paragraph of its own in Word. */
	caption?: boolean;
}

/**
 * Whether a list item is empty and only holds the list below it.
 * @param block
 */
const isSpacer = ( block: Block ) =>
	block.name === 'core/list-item' &&
	block.attrs.metadata?.docx?.spacer === true &&
	block.innerBlocks.length > 0 &&
	getContent( block ) === '';

/** `metadata.suggestion`, see `SuggestionMarker` in the editor. */
export interface Marker {
	type:
		| 'pending-insert'
		| 'pending-remove'
		| 'pending-move'
		| 'pending-attributes';
	commentId?: number;
	groupId?: string;
	after?: Record< string, any >;
	nested?: Marker[];
}

export interface Leaf {
	kind: 'text' | 'table' | 'image' | 'page' | 'line';
	block: Block;
	/** Source key, for a block that came from the file. */
	key?: string;
	format: LeafFormat;
	/** Its own markers, then those of the list or quote around it. */
	markers: Marker[];
	/** Notes linked to the block. */
	notes: number[];
	tokens: Token[];
	/** Everything that shows, ids left out: equal means unchanged. */
	signature: string;
}

export interface Flattened {
	leaves: Leaf[];
	/** Names of blocks a document has no equivalent for, with their count. */
	unknown: Map< string, UnknownBlocks >;
}

/** How often a block without an equivalent is there, by what is left of it. */
export interface UnknownBlocks {
	/** Its text is there. */
	text: number;
	/** The blocks in it are there. */
	inner: number;
	/** Nothing is there. */
	none: number;
}

/** Character that stands for a page break in a leaf's tokens. */
export const PAGE = '\f';

/** Blocks whose line breaks and spaces show as they are. */
const PREFORMATTED = new Set( [
	'core/code',
	'core/preformatted',
	'core/verse',
] );

/** Elements that show no text of their own. */
const WITHOUT_TEXT =
	/<!--[^]*?-->|<(script|style|svg|template|noscript|select|textarea|iframe|video|audio|object)\b(?:"[^"]*"|'[^']*'|[^"'>])*>[^]*?<\/\1\s*>/gi;

/** Elements that start a line, and controls, which show no text either. */
const LINE_TAG =
	/<(\/)?(address|article|aside|blockquote|body|button|caption|center|dd|details|dialog|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|html|input|label|legend|li|link|main|menu|meta|nav|ol|option|p|pre|section|source|summary|table|tbody|td|tfoot|th|thead|tr|track|ul|wbr)\b(?:"[^"]*"|'[^']*'|[^"'>])*>/gi;

/**
 * The lines of text in HTML nothing more is known about.
 * @param html
 * @param isPreformatted Whether line breaks and spaces show.
 */
function linesOf(
	html: string,
	isPreformatted: boolean
): Array< { html: string; isCaption: boolean } > {
	const lines: Array< { html: string; isCaption: boolean } > = [];
	let isCaption = false;
	const push = ( text: string ) => {
		const line = isPreformatted
			? text.replace( /^\n|\n$/g, '' ).replace( /\r?\n/g, '<br>' )
			: text.replace( /\s+/g, ' ' ).trim();
		if (
			tokensOf( line ).some(
				( { text: character, object } ) => object || character.trim()
			)
		) {
			lines.push( { html: line, isCaption } );
		}
	};
	const source = html.replace( WITHOUT_TEXT, '' );
	let position = 0;
	for ( const match of source.matchAll( LINE_TAG ) ) {
		push( source.slice( position, match.index ) );
		position = match.index + match[ 0 ].length;
		if ( match[ 2 ].toLowerCase() === 'figcaption' ) {
			isCaption = ! match[ 1 ];
		}
	}
	push( source.slice( position ) );
	return lines;
}

const IMAGE_ALIGNMENTS = [ 'left', 'center', 'right' ];

interface Around {
	list?: LeafFormat[ 'list' ];
	quote?: boolean;
	markers: Marker[];
	notes: number[];
	/** What the containers say, for the signature. */
	signature: string;
}

function markersOf( block: Block ): Marker[] {
	const marker = block.attrs.metadata?.suggestion;
	return marker && typeof marker === 'object'
		? [ marker, ...( Array.isArray( marker.nested ) ? marker.nested : [] ) ]
		: [];
}

/**
 * The text of all cells, tabs and line breaks between them.
 * @param block
 */
function tableTokens( block: Block ): Token[] {
	const { head, body, foot } = sourcedAttributes( block );
	return [ head, body, foot ].flatMap( ( rows ) =>
		( rows ?? [] ).flatMap( ( { cells } ) => [
			...cells.flatMap( ( { content } ) => [
				...tokensOf( content ),
				{ text: '\t', marks: [] },
			] ),
			{ text: '\n', marks: [] },
		] )
	);
}

/**
 * Rich text without the marks of comments.
 * @param html
 */
const withoutComments = ( html: string ) =>
	html.includes( 'wp-note' )
		? serializeRichText(
				parseRichText( html ).map( ( run ) => ( {
					...run,
					marks: run.marks.filter(
						( mark ) => ! commentNoteOf( mark )
					),
				} ) )
			)
		: html;

/**
 * Rows without the grid columns no cell starts in: a merged cell says how many
 * of these it covers, and Word and WordPress count them differently.
 * @param sections
 */
function withoutEmptyColumns(
	sections: Array< TableRowAttributes[] | undefined >
): void {
	const rows = sections.flatMap( ( section ) => section ?? [] );
	const starts = new Set< number >();
	const open = new Map< number, { left: number; span: number } >();
	const places: Array< [ TableCellAttributes, number, number ] > = [];
	for ( const { cells } of rows ) {
		let column = 0;
		const skip = () => {
			for (
				let above = open.get( column );
				above && above.left > 0;
				above = open.get( column )
			) {
				above.left--;
				column += above.span;
			}
		};
		for ( const cell of cells ) {
			skip();
			const span = Math.max( 1, Number( cell.colspan ) || 1 );
			const down = Math.max( 1, Number( cell.rowspan ) || 1 );
			starts.add( column );
			places.push( [ cell, column, column + span ] );
			if ( down > 1 ) {
				open.set( column, { left: down - 1, span } );
			}
			column += span;
		}
		skip();
	}
	for ( const [ cell, from, to ] of places ) {
		let span = 0;
		for ( let i = from; i < to; i++ ) {
			span += Number( starts.has( i ) );
		}
		delete cell.colspan;
		if ( span > 1 ) {
			cell.colspan = String( span );
		}
	}
}

/**
 * The block alone, with one id for all versions of a footnote.
 * @param source
 */
function withoutVariants( source: Block ): Block {
	const rename = ( text: string ) =>
		text.replace( /docx-fn-[\w-]+/g, ( id ) => noteKey( id ) );
	let block = isTextBlock( source )
		? withContent( source, withoutComments( getContent( source ) ) )
		: source;
	if ( block.name === 'core/table' ) {
		const sections = sourcedAttributes( block );
		withoutEmptyColumns( [ sections.head, sections.body, sections.foot ] );
		for ( const rows of [ sections.head, sections.body, sections.foot ] ) {
			for ( const cell of ( rows ?? [] ).flatMap(
				( { cells } ) => cells
			) ) {
				cell.content = withoutComments( cell.content );
			}
		}
		block = withAttributes( block, { ...sections } );
	}
	const json = JSON.stringify( block.attrs );
	return {
		...block,
		innerBlocks: [],
		attrs: json.includes( 'docx-fn-' )
			? JSON.parse( rename( json ) )
			: block.attrs,
		innerContent: block.innerContent.map( ( part ) =>
			part === null ? null : rename( part )
		),
	};
}

/**
 * Blocks without the marks of some proposed formatting: the text keeps the new
 * formatting.
 * @param leaves
 * @param ids    Notes of that formatting.
 */
export function withoutFormats( leaves: Leaf[], ids: Set< number > ): Leaf[] {
	if ( ! ids.size ) {
		return leaves;
	}
	return leaves.map( ( leaf ) => ( {
		...leaf,
		tokens: leaf.tokens.map( ( token ) => ( {
			...token,
			marks: token.marks.filter( ( mark ) => {
				const suggestion = suggestionOf( mark );
				return ! (
					suggestion?.kind === 'format' && ids.has( suggestion.id )
				);
			} ),
		} ) ),
	} ) );
}

/**
 * Reads post content as leaves.
 * @param content
 */
export function flatten( content: string ): Flattened {
	const leaves: Leaf[] = [];
	const unknown = new Map< string, UnknownBlocks >();
	let lists = 0;

	const add = (
		kind: Leaf[ 'kind' ],
		block: Block,
		around: Around,
		format: LeafFormat,
		tokens: Token[]
	) => {
		const key = block.attrs.metadata?.docx?.k;
		const { list, quote } = around;
		leaves.push( {
			kind,
			block,
			...( typeof key === 'string' && { key } ),
			format: {
				...format,
				...( list && { list } ),
				...( quote && { quote } ),
			},
			markers: [ ...markersOf( block ), ...around.markers ],
			notes: [ ...noteIdsOf( block ), ...around.notes ],
			tokens,
			signature: JSON.stringify( [
				hashBlock( withoutVariants( block ) ),
				list ? [ list.ordered, list.level ] : 0,
				!! quote,
				around.signature,
				// The hash of a block leaves out where its pictures are.
				tokens.flatMap( ( { object } ) =>
					object?.tag === 'img' ? pictureOf( object ) : []
				),
			] ),
		} );
	};

	/**
	 * Text a block has beside its own content or its inner blocks.
	 * @param block
	 * @param tag
	 * @param around
	 * @param format
	 */
	const addText = (
		block: Block,
		tag: 'figcaption' | 'cite' | 'summary',
		around: Around,
		format: LeafFormat = {}
	) => {
		const own = new RegExp( `<${ tag }\\b[^>]*>([^]*?)</${ tag }>` )
			.exec( innerHTML( block ) )?.[ 1 ]
			.trim();
		if ( own ) {
			const text = createBlock( 'core/paragraph', {}, { content: own } );
			add( 'text', text, around, format, tokensOf( own ) );
		}
	};
	const isWhole = ( { type }: Marker ) =>
		type === 'pending-insert' || type === 'pending-remove';
	const addCaption = ( block: Block, around: Around ) =>
		addText(
			block,
			'figcaption',
			{
				...around,
				list: undefined,
				markers: [
					...markersOf( block ).filter( isWhole ),
					...around.markers,
				],
			},
			{ caption: true }
		);
	const withoutCaption = ( block: Block ): Block => ( {
		...block,
		innerContent: block.innerContent.map(
			( part ) =>
				part?.replace( /<figcaption\b[^>]*>[^]*?<\/figcaption>/, '' ) ??
				null
		),
	} );

	const visit = ( blocks: Block[], around: Around ) => {
		for ( const block of blocks ) {
			if ( isSpacer( block ) ) {
				// It only makes room for a level the document skips, also when
				// the list got other items.
				visit( block.innerBlocks, around );
				continue;
			}
			const { name, attrs } = block;
			if ( name === null ) {
				if ( /\S/.test( innerHTML( block ) ) ) {
					visitUnknown( block, around );
				}
				continue;
			}
			const inner = (): Around => ( {
				...around,
				markers: [ ...markersOf( block ), ...around.markers ],
				notes: [ ...noteIdsOf( block ), ...around.notes ],
				signature:
					around.signature +
					markersOf( block )
						.map( ( { type, after } ) => {
							const { start, ...others } = after ?? {};
							// Word counts the items itself.
							return start !== undefined &&
								! Object.keys( others ).length
								? ''
								: type + JSON.stringify( after );
						} )
						.join( '' ),
			} );
			switch ( name ) {
				case 'core/paragraph':
				case 'core/heading':
				case 'core/list-item': {
					const align = textAlignOf( attrs );
					add(
						'text',
						block,
						name === 'core/list-item' || ! around.list
							? around
							: { ...around, list: undefined },
						{
							...( name === 'core/heading' && {
								heading: [ 1, 2, 3, 4, 5, 6 ].includes(
									Number( attrs.level )
								)
									? Number( attrs.level )
									: 2,
							} ),
							...( align && { align } ),
						},
						tokensOf( getContent( block ) )
					);
					visit( block.innerBlocks, inner() );
					break;
				}
				case 'core/list':
					visit( block.innerBlocks, {
						...inner(),
						list: {
							ordered: !! attrs.ordered,
							level: around.list ? around.list.level + 1 : 0,
							id: ++lists,
							...( attrs.start !== undefined && {
								start: Number( attrs.start ),
							} ),
							...( attrs.type && { type: attrs.type } ),
							after: markersOf( block ).find(
								( { type } ) => type === 'pending-attributes'
							)?.after,
						},
					} );
					break;
				case 'core/quote':
					visit( block.innerBlocks, { ...inner(), quote: true } );
					addText( block, 'cite', { ...inner(), quote: true } );
					break;
				case 'core/table':
					add(
						'table',
						withoutCaption( block ),
						around,
						{},
						tableTokens( block )
					);
					addCaption( block, around );
					break;
				case 'core/image': {
					const { url, alt } = sourcedAttributes( block );
					// Word has no wide or full width.
					const align = IMAGE_ALIGNMENTS.includes( attrs.align )
						? attrs.align
						: undefined;
					const href = /<a\b[^>]*\shref="([^"]*)"[^>]*>\s*<img/.exec(
						innerHTML( block )
					)?.[ 1 ];
					add(
						'image',
						withoutCaption( block ),
						around,
						{ ...( align && { align } ) },
						[
							{
								text: OBJECT,
								marks: href
									? [
											{
												tag: 'a',
												attrs: [
													[
														'href',
														decodeEntities( href ),
													],
												],
											},
										]
									: [],
								object: {
									tag: 'img',
									attrs: [
										[ 'src', url ?? '' ],
										[ 'alt', alt ?? '' ],
										[
											'style',
											`width:${ attrs.width ?? '' };height:${
												attrs.height ?? ''
											}`,
										],
									],
								},
							},
						]
					);
					addCaption( block, around );
					break;
				}
				case 'core/nextpage':
					add( 'page', block, around, {}, [
						{ text: PAGE, marks: [] },
					] );
					break;
				case 'core/separator':
					add( 'line', block, around, {}, [] );
					break;
				case 'core/footnotes':
					// The notes are written with the text they are in.
					break;
				default:
					visitUnknown( block, inner() );
			}
		}
	};
	/**
	 * Adds what a block without an equivalent shows, line by line, and the
	 * blocks in it. Every block that has no case of its own ends up here, so
	 * that none is left out unseen.
	 * @param block
	 * @param around
	 */
	const visitUnknown = ( block: Block, around: Around ) => {
		const name = block.name ?? 'core/freeform';
		const isPreformatted = PREFORMATTED.has( name );
		const inBlocks = [ ...block.innerBlocks ];
		const inside = { ...around, list: undefined };
		// Word has no such text, so the block is named instead.
		const plainOf = ( html: string ) =>
			name === 'core/code'
				? html.replace( /<\/?code\b[^>]*>/g, '' )
				: html;
		const { docx } = block.attrs.metadata ?? {};
		let own = 0;
		const before = leaves.length;
		for ( const part of block.innerContent ) {
			if ( part === null ) {
				const next = inBlocks.shift();
				if ( next ) {
					visit( [ next ], inside );
				}
				continue;
			}
			for ( const { html, isCaption } of linesOf(
				plainOf( part ),
				isPreformatted
			) ) {
				const text = createBlock(
					'core/paragraph',
					// The first line takes the place of the block.
					! own && docx ? { metadata: { docx } } : {},
					{ content: html }
				);
				add(
					'text',
					text,
					inside,
					isCaption ? { caption: true } : {},
					tokensOf( html )
				);
				own++;
			}
		}
		// Blocks the content has no place for.
		visit( inBlocks, inside );
		const count = unknown.get( name ) ?? { text: 0, inner: 0, none: 0 };
		unknown.set( name, count );
		if ( own ) {
			count.text++;
		} else if ( leaves.length > before ) {
			count.inner++;
		} else {
			count.none++;
		}
	};
	visit( parseBlocks( content ), {
		markers: [],
		notes: [],
		signature: '',
	} );
	return { leaves, unknown };
}

/**
 * Ids of the notes a leaf's text and markers show.
 * @param leaf
 */
export function notesIn( leaf: Leaf ): Set< number > {
	const ids = new Set< number >();
	for ( const { commentId } of leaf.markers ) {
		if ( commentId !== undefined ) {
			ids.add( Number( commentId ) );
		}
	}
	for ( const { marks } of leaf.tokens ) {
		for ( const mark of marks ) {
			const id = suggestionOf( mark )?.id ?? commentNoteOf( mark );
			if ( id ) {
				ids.add( id );
			}
		}
	}
	return ids;
}
