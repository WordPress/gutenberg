/**
 * Tables, and text whose paragraphs a block shows as lines: table cells and
 * footnotes. Rows and cells that did not change keep their XML.
 */
import type { TableCellAttributes, TableRowAttributes } from './blocks.ts';
import { diff, diffWords } from './diff.ts';
import { attributeOf, formatOf, suggestionOf } from './html.ts';
import type { Table } from './types.ts';
import { attr, child, childElements, descendants } from './xml.ts';
import type { XmlElement } from './xml.ts';
import { applySplices } from './write-package.ts';
import type { Splice } from './write-package.ts';
import { joinSources, rangeOf, separate } from './write-joined.ts';
import { addTo } from './write-lists.ts';
import { openTag, Properties } from './write-props.ts';
import {
	assignTokens,
	formerText,
	keyOf,
	pictureOf,
	tokensOf,
	writeRuns,
} from './write-runs.ts';
import type { BaseParagraph, RunContext, Status, Token } from './write-runs.ts';

const NONE: Status = { inserts: [], deletes: [], formats: [] };
const inserted = ( id: string ): Status => ( { ...NONE, inserts: [ id ] } );
const deleted = ( id: string ): Status => ( { ...NONE, deletes: [ id ] } );

/** Text with a suggestion on some characters. */
export interface Tracked {
	tokens: Token[];
	status: Map< Token, Status >;
}

export type Report = (
	code: string,
	message: string,
	/** Changes of the file that are gone. */
	changes?: XmlElement[]
) => void;

/**
 * The `w:ins` or `w:del` that marks a paragraph or row as a whole.
 * @param root0
 * @param root0.inserts
 * @param root0.deletes
 * @param context
 */
export function markXml(
	{ inserts, deletes }: Status,
	context: RunContext
): Array< [ 'ins' | 'del', string ] > {
	const last = ( ids: string[] ) => ids[ ids.length - 1 ];
	const xml = ( tag: 'ins' | 'del', ids: string[] ) =>
		ids.length
			? [
					[
						tag,
						`<${ context.prefix }${ tag } ${ context.revision(
							last( ids )
						) }/>`,
					] as [ 'ins' | 'del', string ],
				]
			: [];
	return [ ...xml( 'ins', inserts ), ...xml( 'del', deletes ) ];
}

const MARKS = {
	ins: /^w:(?:ins|moveTo)$/,
	del: /^w:(?:del|moveFrom)$/,
};

/**
 * The changes on the mark of a paragraph.
 * @param paragraph
 */
export const markChangesOf = (
	paragraph: XmlElement | undefined
): XmlElement[] =>
	childElements( child( child( paragraph, 'w:pPr' ), 'w:rPr' ) ).filter(
		( { tag } ) => MARKS.ins.test( tag ) || MARKS.del.test( tag )
	);

const madeBy = ( xml: string ) =>
	[ 'author', 'date' ]
		.map(
			( name ) =>
				new RegExp( `\\b${ name }="([^"]*)"` ).exec( xml )?.[ 1 ]
		)
		.join( '\n' );

/**
 * Sets which suggestions are on a paragraph mark.
 * @param properties
 * @param status
 * @param context
 * @param source
 * @param present    Changes of the file that stay, with their ids and kinds, if
 *                   they say the same.
 */
export function setMark(
	properties: Properties,
	status: Status,
	context: RunContext,
	source?: XmlElement,
	present: XmlElement[] = []
) {
	const run = new Properties(
		'rPr',
		context.prefix,
		child( source, 'w:rPr' )
	);
	run.remove( 'ins', 'del', 'moveFrom', 'moveTo' );
	for ( const [ tag, xml ] of markXml( status, context ) ) {
		const kept = present.find(
			( element ) =>
				! context.marks.has( element ) &&
				MARKS[ tag ].test( element.tag ) &&
				madeBy( element.src.slice( element.start, element.end ) ) ===
					madeBy( xml )
		);
		if ( kept ) {
			context.marks.add( kept );
			run.set(
				kept.tag.slice( 2 ),
				kept.src.slice( kept.start, kept.end )
			);
		} else {
			run.set( tag, xml );
		}
	}
	const xml = run.toString();
	if ( xml ) {
		properties.set( 'rPr', xml );
	} else {
		properties.remove( 'rPr' );
	}
}

/**
 * Puts changes of the file on a paragraph mark, as they are.
 * @param properties
 * @param prefix
 * @param changes
 */
export function addMarks(
	properties: Properties,
	prefix: string,
	changes: XmlElement[]
) {
	const xml = changes
		.map( ( { src, start, end } ) => src.slice( start, end ) )
		.join( '' );
	const [ , start = `<${ prefix }rPr>`, others = `</${ prefix }rPr>` ] =
		/^(<[^<>]*[^/]>)([^]*)$/.exec( properties.get( 'rPr' ) ?? '' ) ?? [];
	// They come before all others there.
	properties.set( 'rPr', start + xml + others );
}

/**
 * Both versions of a text, with what is only in one of them suggested.
 * @param from
 * @param to
 * @param id
 */
function track( from: Token[], to: Token[], id: string ): Tracked {
	const key = ( token: Token ) =>
		keyOf( token ) + JSON.stringify( formatOf( token.marks ) );
	const tokens: Token[] = [];
	const status = new Map< Token, Status >();
	const add = ( token: Token, state: Status ) => {
		const copy = { ...token };
		tokens.push( copy );
		status.set( copy, state );
	};
	let [ x, y ] = [ 0, 0 ];
	for ( const [ i, j ] of [
		...diffWords( from.map( key ), to.map( key ) ),
		[ from.length, to.length ],
	] ) {
		for ( ; x < i; x++ ) {
			add( from[ x ], deleted( id ) );
		}
		for ( ; y < j; y++ ) {
			add( to[ y ], inserted( id ) );
		}
		if ( i < from.length ) {
			add( to[ j ], NONE );
		}
		x = i + 1;
		y = j + 1;
	}
	return { tokens, status };
}

const all = ( tokens: Token[], state: Status ): Tracked => ( {
	tokens,
	status: new Map( tokens.map( ( token ) => [ token, state ] ) ),
} );

const plain = ( tokens: Token[] ) => all( tokens, NONE );

/**
 * Rewrites paragraphs a block shows as lines of one text.
 *
 * @param elements The paragraphs, in order.
 * @param from     Their text as the block showed it.
 * @param to       The text now.
 * @param mark     Suggestions on the text as a whole.
 * @param context  What the package provides.
 * @param align    New alignment, null for none.
 * @param was      Suggestions on the text in the file, when it has them.
 * @return Replacements in the source.
 */
export function editLines(
	elements: XmlElement[],
	from: Token[],
	to: Tracked,
	mark: Status,
	context: RunContext,
	align?: string | null,
	was?: Map< Token, Status >
): Splice[] {
	const paragraphs = joinSources( elements, context.joined );
	const owners = assignTokens( paragraphs, from, true );
	const base = paragraphs.map( ( source, index ) => ( {
		source,
		tokens: from.filter( ( _token, i ) => owners[ i ] === index ),
		status: ( token: Token ) => was?.get( token ) ?? NONE,
		kept: false,
	} ) );
	const matches = new Map(
		diffWords( from.map( keyOf ), to.tokens.map( keyOf ) ).map(
			( [ x, y ] ) => [ y, x ]
		)
	);
	// A line break that was the end of a paragraph still is.
	interface Line {
		tokens: Token[];
		base?: number;
		mark: Status;
	}
	const breaks = from.filter( ( _token, x ) => owners[ x ] === -1 );
	const lines: Line[] = [ { tokens: [], mark } ];
	const ended: number[] = [];
	to.tokens.forEach( ( token, y ) => {
		const x = matches.get( y );
		const line = lines[ lines.length - 1 ];
		if ( x !== undefined && owners[ x ] === -1 ) {
			line.mark = combine( mark, to.status.get( token )! );
			ended.push(
				owners.slice( 0, x ).filter( ( owner ) => owner === -1 ).length
			);
			lines.push( { tokens: [], mark } );
			return;
		}
		if ( x !== undefined && line.base === undefined ) {
			line.base = owners[ x ];
		}
		line.tokens.push( token );
	} );
	let previous = -1;
	lines.forEach( ( line, i ) => {
		const wanted =
			line.base ??
			ended[ i ] ??
			( ended[ i - 1 ] ?? paragraphs.length - 2 ) + 1;
		line.base =
			wanted > previous && wanted < paragraphs.length
				? wanted
				: undefined;
		if ( line.base !== undefined ) {
			previous = line.base;
			base[ line.base ].kept = true;
		}
	} );
	const status = ( token: Token ) => combine( mark, to.status.get( token )! );
	let placeOf: Map< Token, number | undefined > | undefined;
	const former = ( tokens: Token[] ) => {
		if ( ! placeOf ) {
			const { places } = formerText( from, to.tokens );
			placeOf = new Map(
				to.tokens.map( ( token, y ) => [ token, places[ y ] ] )
			);
		}
		return {
			tokens: from,
			places: tokens.map( ( token ) => placeOf!.get( token ) ),
		};
	};
	const contents = writeRuns(
		base,
		lines.map( ( { tokens, base: index } ) => ( {
			tokens,
			status,
			former: () => former( tokens ),
			...( index !== undefined && { base: index } ),
		} ) ),
		context
	);
	const { prefix } = context;
	const splices: Splice[] = [];
	let before = '';
	lines.forEach( ( line, i ) => {
		const source =
			line.base === undefined ? undefined : paragraphs[ line.base ];
		const pPr = child( source ?? paragraphs[ 0 ], 'w:pPr' );
		const properties = new Properties( 'pPr', prefix, pPr );
		if ( ! source ) {
			properties.remove( 'sectPr', 'pPrChange' );
		}
		if ( align !== undefined ) {
			if ( align ) {
				properties.setValue( 'jc', { val: align } );
			} else {
				properties.remove( 'jc' );
			}
		}
		const ownMark = was?.get( breaks[ line.base ?? -1 ] ) ?? NONE;
		// The post does not show a change on the last mark in a cell.
		const isLast =
			i === lines.length - 1 &&
			line.base === paragraphs.length - 1 &&
			! line.mark.inserts.length &&
			! line.mark.deletes.length;
		if (
			! source ||
			( ! isLast &&
				( ! was ||
					JSON.stringify( ownMark ) !==
						JSON.stringify( line.mark ) ) )
		) {
			setMark(
				properties,
				line.mark,
				context,
				pPr,
				markChangesOf( source )
			);
		}
		const xml = separate(
			`${ source ? openTag( source ) : `<${ prefix }p>` }${ properties }`,
			contents[ i ],
			`${ prefix }p`
		);
		if ( source ) {
			splices.push( { ...rangeOf( source ), text: before + xml } );
			before = '';
		} else {
			before += xml;
		}
	} );
	const kept = splices[ splices.length - 1 ];
	if ( before && kept ) {
		kept.text += before;
	} else if ( before && paragraphs.length ) {
		splices.push( { ...rangeOf( paragraphs[ 0 ] ), text: before } );
		base[ 0 ].kept = true;
	}
	paragraphs.forEach( ( paragraph, index ) => {
		if ( ! base[ index ].kept ) {
			splices.push( { ...rangeOf( paragraph ), text: '' } );
		}
	} );
	return splices;
}

export function combine( a: Status, b: Status ): Status {
	return {
		inserts: [ ...a.inserts, ...b.inserts ],
		deletes: [ ...a.deletes, ...b.deletes ],
		formats: [ ...a.formats, ...b.formats ],
	};
}

/**
 * New text as one paragraph.
 * @param root0
 * @param root0.tokens
 * @param root0.status
 * @param mark
 * @param context
 * @param properties
 * @param lead
 */
export function newLine(
	{ tokens, status }: Tracked,
	mark: Status,
	context: RunContext,
	properties = new Properties( 'pPr', context.prefix ),
	lead = ''
): string {
	const { prefix } = context;
	const [ runs ] = writeRuns(
		[],
		[
			{
				tokens,
				status: ( token ) => combine( mark, status.get( token )! ),
			},
		],
		context
	);
	setMark( properties, mark, context );
	return `<${ prefix }p>${ properties }${ lead }${ runs }</${ prefix }p>`;
}

export interface Sections {
	head?: TableRowAttributes[];
	body?: TableRowAttributes[];
	foot?: TableRowAttributes[];
}

interface Cell extends TableCellAttributes {
	/** Its text, with the suggestions on it. */
	text: Tracked;
	/** Suggestions to add or remove the cell. */
	mark: Status;
}

interface Row {
	cells: Cell[];
	isHeader: boolean;
	/** Suggestions to add or remove the row. */
	mark: Status;
}

/** Attribute of a marker that stands for the row or cell around it. */
export const SCOPE = 'data-suggestion-scope';

/** Holds the marker in a cell without text. */
const PLACE = '\u200b';

/**
 * The suggestions with a scope that cover every one of the characters.
 * @param scope
 * @param tokens
 */
function scoped( scope: 'row' | 'cell', tokens: Token[] ): Status {
	const result: Status = { inserts: [], deletes: [], formats: [] };
	const seen = new Set< number >();
	for ( const mark of tokens.flatMap( ( { marks } ) => marks ) ) {
		const suggestion = suggestionOf( mark );
		if (
			! suggestion ||
			attributeOf( mark, SCOPE ) !== scope ||
			seen.has( suggestion.id )
		) {
			continue;
		}
		seen.add( suggestion.id );
		const { id, kind } = suggestion;
		if (
			tokens.every( ( { marks } ) =>
				marks.some( ( other ) => suggestionOf( other )?.id === id )
			)
		) {
			( kind === 'del' ? result.deletes : result.inserts ).push(
				String( id )
			);
		}
	}
	if (
		scope === 'row' &&
		! result.inserts.length &&
		! result.deletes.length
	) {
		// A row can go with several suggestions together, like a move of each
		// of its cells.
		for ( const kind of [ 'add', 'del' ] as const ) {
			const own = tokens.map( ( { marks } ) =>
				marks.find(
					( mark ) =>
						attributeOf( mark, SCOPE ) &&
						suggestionOf( mark )?.kind === kind
				)
			);
			// Some of the cells may be proposed on their own as well.
			const first = own.find(
				( mark ) => mark && attributeOf( mark, SCOPE ) === scope
			);
			if ( first && ! own.includes( undefined ) ) {
				( kind === 'del' ? result.deletes : result.inserts ).push(
					String( suggestionOf( first )!.id )
				);
			}
		}
	}
	return result;
}

function statusOf( { marks }: Token ): Status {
	const result: Status = { inserts: [], deletes: [], formats: [] };
	for ( const mark of marks ) {
		const suggestion = suggestionOf( mark );
		if ( suggestion ) {
			const { id, kind } = suggestion;
			(
				( {
					add: result.inserts,
					del: result.deletes,
					format: result.formats,
				} )[ kind as string ] ?? []
			).push( String( id ) );
		}
	}
	return result;
}

function rowsOf( { head = [], body = [], foot = [] }: Sections ): Row[] {
	const read = ( row: TableRowAttributes, isHeader: boolean ): Row => {
		const texts = row.cells.map( ( { content } ) => tokensOf( content ) );
		return {
			isHeader,
			mark: scoped( 'row', texts.flat() ),
			cells: row.cells.map( ( cell, i ) => {
				const [ first, ...rest ] = texts[ i ];
				const isHeld =
					first?.text === PLACE &&
					first.marks.some( ( mark ) => attributeOf( mark, SCOPE ) );
				const tokens = isHeld ? rest : texts[ i ];
				return {
					...cell,
					mark: scoped( 'cell', texts[ i ] ),
					text: {
						tokens,
						status: new Map(
							tokens.map( ( token ) => [
								token,
								statusOf( token ),
							] )
						),
					},
				};
			} ),
		};
	};
	return [
		...head.map( ( row ) => read( row, true ) ),
		...[ ...body, ...foot ].map( ( row ) => read( row, false ) ),
	];
}

/**
 * Text without what is only suggested: what the file has.
 * @param root0
 * @param root0.text
 * @param root0.text.tokens
 * @param root0.text.status
 */
const textOf = ( { text: { tokens, status } }: Cell ) =>
	tokens
		.filter( ( token ) => ! status.get( token )!.inserts.length )
		.map( keyOf )
		.join( '' );

const isAdded = ( { mark }: { mark: Status } ) => mark.inserts.length > 0;

/**
 * What makes a cell the same: its text and formatting, not its ids.
 * @param cell
 */
const signatureOf = ( cell: Cell ) =>
	JSON.stringify( [
		cell.text.tokens.map( ( token ) => [
			keyOf( token ),
			token.object?.tag === 'img' ? pictureOf( token.object ) : 0,
			formatOf( token.marks ),
			cell.text.status.get( token ),
		] ),
		cell.mark,
		cell.align ?? '',
		cell.colspan ?? '1',
		cell.rowspan ?? '1',
	] );

/**
 * A cell without its blank lines. Word needs a paragraph next to a table in a
 * cell, and the post does not show it.
 * @param cell
 */
function filled( cell: Cell ): Cell {
	const tokens: Token[] = [];
	for ( const token of cell.text.tokens ) {
		const last = tokens[ tokens.length - 1 ];
		if ( token.text !== '\n' || ( last && last.text !== '\n' ) ) {
			tokens.push( token );
		}
	}
	if ( tokens[ tokens.length - 1 ]?.text === '\n' ) {
		tokens.pop();
	}
	return { ...cell, text: { ...cell.text, tokens } };
}

/**
 * Like `signatureOf()`, but whatever the ids of the suggestions: they differ
 * between a post and an import of its file.
 * @param cell
 */
function looksOf( cell: Cell ): string {
	const kinds = ( { inserts, deletes, formats }: Status ): Status => {
		const [ a, b, c ] = [ inserts, deletes, formats ].map( ( ids ) =>
			ids.map( () => '' )
		);
		return { inserts: a, deletes: b, formats: c };
	};
	const status = new Map(
		cell.text.tokens.map( ( token ) => [
			token,
			kinds( cell.text.status.get( token ) ?? NONE ),
		] )
	);
	return signatureOf( {
		...cell,
		mark: kinds( cell.mark ),
		text: { ...cell.text, status },
	} );
}

/**
 * Whether a cell has more than paragraphs. Its text cannot be edited.
 * @param cell
 */
export const isClosed = ( cell: XmlElement ) =>
	childElements( cell ).some(
		( { tag } ) => tag === 'w:tbl' || tag === 'w:sdt'
	);

/**
 * Whether two versions of a table differ in nothing but blank lines next to
 * tables in its cells.
 * @param table
 * @param nodes Elements by key.
 * @param from
 * @param to
 */
export function sameButBlanks(
	table: Table,
	nodes: Map< string, XmlElement >,
	from: Sections,
	to: Sections
): boolean {
	const [ before, now ] = [ rowsOf( from ), rowsOf( to ) ];
	return (
		before.length === now.length &&
		before.length === table.rows.length &&
		before.every( ( { cells, isHeader }, y ) => {
			const others = now[ y ].cells;
			const own = table.rows[ y ].cells;
			return (
				isHeader === now[ y ].isHeader &&
				cells.length === others.length &&
				cells.every( ( cell, x ) => {
					const element = nodes.get( own[ x ]?.key ?? '' );
					const pair = [ cell, others[ x ] ];
					const [ a, b ] = (
						element && isClosed( element )
							? pair.map( filled )
							: pair
					).map( looksOf );
					return a === b;
				} )
			);
		} )
	);
}

const rowKey = ( { cells, isHeader }: Row ) =>
	JSON.stringify( [ isHeader, cells.map( signatureOf ) ] );

const spanOf = ( value?: string ) => Math.max( 1, Number( value ) || 1 );
const isMerged = ( { cells }: Row ) =>
	cells.some( ( { rowspan } ) => spanOf( rowspan ) > 1 );

/**
 * The rows with a cell that is in another row too.
 * @param rows
 */
function tiedRows( rows: Row[] ): Set< number > {
	const result = new Set< number >();
	rows.forEach( ( { cells }, i ) => {
		const size = Math.max(
			1,
			...cells.map( ( { rowspan } ) => spanOf( rowspan ) )
		);
		for ( let at = i; size > 1 && at < i + size; at++ ) {
			result.add( at );
		}
	} );
	return result;
}

const spansOf = ( { cells }: Row ) =>
	cells
		.map(
			( { colspan, rowspan } ) =>
				`${ spanOf( colspan ) }x${ spanOf( rowspan ) }`
		)
		.join();

function similarity( a: string[], b: string[] ): number {
	const size = Math.max( a.length, b.length );
	return size ? diff( a, b ).length / size : 1;
}

type Pair = [ number | undefined, number | undefined ];

/** A row with changes that was taken out of a table. */
export interface FormerRow {
	source: XmlElement;
	cells: XmlElement[];
	row: Row;
	/** Suggestions to add or remove the whole table. */
	whole: Status;
}

/**
 * Rows of a table that are proposed to come or to go.
 * @param table
 * @param nodes
 * @param sections What its block showed.
 * @param whole    Suggestions on that block.
 */
export function formerRowsOf(
	table: Table,
	nodes: Map< string, XmlElement >,
	sections: Sections,
	whole: Status
): FormerRow[] {
	const rows = rowsOf( sections );
	return rows.length === table.rows.length
		? rows.flatMap( ( row, i ) => {
				const { key, cells } = table.rows[ i ];
				const source = nodes.get( key );
				const elements = cells.flatMap(
					( cell ) => nodes.get( cell.key ) ?? []
				);
				return source &&
					! isMerged( row ) &&
					elements.length === row.cells.length &&
					[ row.mark, whole ].some(
						( { inserts, deletes } ) =>
							inserts.length || deletes.length
					)
					? { source, cells: elements, row, whole }
					: [];
			} )
		: [];
}

const sameMark = ( ...items: [ { mark: Status }, { mark: Status } ] ) => {
	const [ a, b ] = items.map( ( { mark: { inserts, deletes } } ) =>
		JSON.stringify( [ inserts, deletes ] )
	);
	return a === b;
};

/**
 * The text in a table of the file, by paragraph.
 * @param table
 * @param nodes
 * @param sections What its block showed.
 */
export function textsOf(
	table: Table,
	nodes: Map< string, XmlElement >,
	sections: Sections
): BaseParagraph[] {
	const rows = rowsOf( sections );
	if ( rows.length !== table.rows.length ) {
		return [];
	}
	return table.rows.flatMap( ( { cells }, i ) =>
		cells.length === rows[ i ].cells.length
			? cells.flatMap( ( { key }, j ) => {
					const sources = childElements( nodes.get( key ), 'w:p' );
					const { tokens, status } = rows[ i ].cells[ j ].text;
					const owners = assignTokens( sources, tokens, true );
					return sources.map( ( source, own ) => ( {
						source,
						tokens: tokens.filter(
							( _token, at ) => owners[ at ] === own
						),
						status: ( token: Token ) => status.get( token ) ?? NONE,
						kept: true,
					} ) );
				} )
			: []
	);
}

const rowText = ( { cells }: Row ) => cells.map( textOf ).join( '\t' );

/**
 * Whether merged cells stay as they are: rows can come and go where no cell
 * reaches over several.
 * @param from
 * @param to
 * @param pairs
 */
function isMergeKept( from: Row[], to: Row[], pairs: Pair[] ): boolean {
	const [ tied, tiedNow ] = [ from, to ].map( tiedRows );
	return (
		( ! tied.size && ! tiedNow.size ) ||
		pairs.every( ( [ x, y ] ) =>
			x === undefined || y === undefined
				? ! tied.has( x ?? -1 ) && ! tiedNow.has( y ?? -1 )
				: spansOf( from[ x ] ) === spansOf( to[ y ] )
		)
	);
}

const kindsOf = ( { inserts, deletes }: Status ) => [
	inserts.length > 0,
	deletes.length > 0,
];

/**
 * A row without what its text says about the suggestion on the whole of it.
 * @param row
 * @param mark
 */
function withoutMark( row: Row, mark: Status ): Row {
	const rest = ( { inserts, deletes, formats }: Status ): Status => ( {
		inserts: inserts.filter( ( id ) => ! mark.inserts.includes( id ) ),
		deletes: deletes.filter( ( id ) => ! mark.deletes.includes( id ) ),
		formats,
	} );
	return {
		...row,
		cells: row.cells.map( ( cell ) => ( {
			...cell,
			mark: rest( cell.mark ),
			text: {
				tokens: cell.text.tokens,
				status: new Map(
					[ ...cell.text.status ].map( ( [ token, status ] ) => [
						token,
						rest( status ),
					] )
				),
			},
		} ) ),
	};
}

/**
 * The rows of a table in the file, or the cells of the others, that say the
 * same as before, when both versions of it have the rows of the file.
 * @param table
 * @param nodes
 * @param from
 * @param to
 */
export function rowsKept(
	table: Table,
	nodes: Map< string, XmlElement >,
	from: Sections,
	to: Sections
): XmlElement[] {
	const [ before, now ] = [ rowsOf( from ), rowsOf( to ) ];
	const isMapped =
		before.length === now.length &&
		table.rows.length === now.length &&
		before.every( ( row, i ) => spansOf( row ) === spansOf( now[ i ] ) ) &&
		table.rows.every(
			( { cells }, i ) =>
				cells.length === before[ i ].cells.length &&
				cells.length === now[ i ].cells.length
		);
	let pairs: Pair[] = [];
	if ( isMapped ) {
		pairs = before.map( ( _row, i ) => [ i, i ] );
	} else if ( table.rows.length === before.length ) {
		// Rows came or went. The others stay as they are.
		const rows = pairUp( before, now, rowText );
		if ( isMergeKept( before, now, rows ) ) {
			pairs = lineUp( before.map( rowKey ), now.map( rowKey ) );
		}
	}
	return pairs.flatMap( ( [ x, y ] ) => {
		if ( x === undefined || y === undefined ) {
			return [];
		}
		const { key, cells } = table.rows[ x ];
		const pair = [ before[ x ], now[ y ] ];
		if ( rowKey( pair[ 0 ] ) === rowKey( pair[ 1 ] ) ) {
			return nodes.get( key ) ?? [];
		}
		if ( ! isMapped ) {
			return [];
		}
		const isMarked = sameMark( pair[ 0 ], pair[ 1 ] );
		return [
			...( isMarked ? childElements( nodes.get( key ), 'w:trPr' ) : [] ),
			...cells.flatMap( ( cell, j ) => {
				const [ a, b ] = pair.map( ( row ) => row.cells[ j ] );
				// Text in others is edited around what is marked.
				return ( isMarked && sameMark( a, b ) ) ||
					signatureOf( a ) === signatureOf( b )
					? ( nodes.get( cell.key ) ?? [] )
					: [];
			} ),
		];
	} );
}

/** What an edit of a table left of its rows and cells in the file. */
export interface RowsLeft {
	/** Rows that are not in the post any more. */
	gone: Set< XmlElement >;
	/** Rows and cells that the post has as they were. */
	same: Set< XmlElement >;
	/** Rows with the same cells, whatever the text in them. */
	shaped: Set< XmlElement >;
}

/**
 * Finds the rows of a table of the file in the table of the post.
 * @param table
 * @param nodes
 * @param from
 * @param to
 * @param left  Gets what is found.
 */
export function rowsLeft(
	table: Table,
	nodes: Map< string, XmlElement >,
	from: Sections,
	to: Sections,
	left: RowsLeft
) {
	const [ before, now ] = [ rowsOf( from ), rowsOf( to ) ];
	if ( before.length !== table.rows.length ) {
		return;
	}
	const nodeOf = ( key: string, sets: Array< Set< XmlElement > > ) => {
		const node = nodes.get( key );
		if ( node ) {
			sets.forEach( ( set ) => set.add( node ) );
		}
	};
	for ( const [ x, y ] of lineUp(
		before.map( rowKey ),
		now.map( rowKey )
	) ) {
		if ( x === undefined ) {
			continue;
		}
		const { key, cells } = table.rows[ x ];
		if ( y === undefined ) {
			nodeOf( key, [ left.gone ] );
			continue;
		}
		const pair = [ before[ x ], now[ y ] ];
		if ( rowKey( pair[ 0 ] ) === rowKey( pair[ 1 ] ) ) {
			nodeOf( key, [ left.same, left.shaped ] );
		} else if (
			spansOf( pair[ 0 ] ) === spansOf( pair[ 1 ] ) &&
			cells.length === pair[ 0 ].cells.length
		) {
			nodeOf(
				key,
				sameMark( pair[ 0 ], pair[ 1 ] ) ? [ left.shaped ] : []
			);
			cells.forEach( ( cell, i ) => {
				const [ a, b ] = pair.map( ( row ) => row.cells[ i ] );
				if ( signatureOf( a ) === signatureOf( b ) ) {
					nodeOf( cell.key, [ left.same ] );
				}
			} );
		}
	}
}

/**
 * Lines up old and new entries; one that is suggested as new has no partner,
 * unless the file has it already.
 * @param from
 * @param to
 * @param key
 */
function pairUp< T extends { mark: Status } >(
	from: T[],
	to: T[],
	key: ( item: T ) => string
): Pair[] {
	const known = new Set< number >();
	let next = 0;
	to.forEach( ( item, i ) => {
		const at = isAdded( item )
			? from.findIndex(
					( other, x ) =>
						x >= next &&
						isAdded( other ) &&
						key( other ) === key( item )
				)
			: -1;
		if ( at >= 0 ) {
			known.add( i );
			next = at + 1;
		}
	} );
	const isNew = ( item: T, i: number ) => isAdded( item ) && ! known.has( i );
	const old = to.flatMap( ( item, i ) => ( isNew( item, i ) ? [] : [ i ] ) );
	const pairs: Pair[] =
		from.length === old.length && old.length < to.length
			? old.map( ( i, x ) => [ x, i ] )
			: lineUp(
					from.map( key ),
					old.map( ( i ) => key( to[ i ] ) )
				).map( ( [ x, y ] ) => [ x, y === undefined ? y : old[ y ] ] );
	to.forEach( ( item, i ) => {
		if ( isNew( item, i ) ) {
			const at = pairs.findIndex(
				( [ , y ] ) => y !== undefined && y > i
			);
			pairs.splice( at < 0 ? pairs.length : at, 0, [ undefined, i ] );
		}
	} );
	return pairs;
}

/**
 * Lines up two lists: equal entries first, then the most alike between them.
 * @param a
 * @param b
 */
function lineUp( a: string[], b: string[] ): Pair[] {
	const pairs: Pair[] = [];
	let [ x, y ] = [ 0, 0 ];
	for ( const [ i, j ] of [ ...diff( a, b ), [ a.length, b.length ] ] ) {
		const [ rows, columns ] = [ i - x, j - y ];
		if ( rows === columns || rows * columns > 10000 ) {
			for ( let k = 0; k < Math.max( rows, columns ); k++ ) {
				pairs.push( [
					k < rows ? x + k : undefined,
					k < columns ? y + k : undefined,
				] );
			}
		} else {
			const score = Array.from( { length: rows + 1 }, () =>
				new Array( columns + 1 ).fill( 0 )
			);
			const [ own, others ] = [ a.slice( x, i ), b.slice( y, j ) ].map(
				( list ) => list.map( ( item ) => [ ...item ] )
			);
			const alike = ( r: number, c: number ) =>
				0.01 + similarity( own[ r ], others[ c ] );
			for ( let r = rows - 1; r >= 0; r-- ) {
				for ( let c = columns - 1; c >= 0; c-- ) {
					score[ r ][ c ] = Math.max(
						score[ r + 1 ][ c ],
						score[ r ][ c + 1 ],
						score[ r + 1 ][ c + 1 ] + alike( r, c )
					);
				}
			}
			let [ r, c ] = [ 0, 0 ];
			while ( r < rows || c < columns ) {
				if (
					c >= columns ||
					( r < rows && score[ r ][ c ] === score[ r + 1 ][ c ] )
				) {
					pairs.push( [ x + r++, undefined ] );
				} else if (
					r >= rows ||
					score[ r ][ c ] === score[ r ][ c + 1 ]
				) {
					pairs.push( [ undefined, y + c++ ] );
				} else {
					pairs.push( [ x + r++, y + c++ ] );
				}
			}
		}
		if ( i < a.length ) {
			pairs.push( [ i, j ] );
		}
		x = i + 1;
		y = j + 1;
	}
	return pairs;
}

/**
 * The `w:tbl` elements of a table. Tables that touch in the file are one
 * table on the page.
 *
 * @param table The table.
 * @param nodes Elements by key.
 */
export function tableElements(
	table: Table,
	nodes: Map< string, XmlElement >
): XmlElement[] {
	const elements = new Set( [ nodes.get( table.key )! ] );
	for ( const { key } of table.rows ) {
		let element = nodes.get( key );
		while ( element && element.tag !== 'w:tbl' ) {
			element = element.parent;
		}
		if ( element ) {
			elements.add( element );
		}
	}
	return [ ...elements ];
}

const BLOCKS = /<(?:[\w.-]+:)?(p|tbl|sdt|customXml)[\s/>]/;

/**
 * Word makes one table of two that touch. Tables stay apart when all between
 * them goes.
 *
 * @param root    What holds the tables, at any depth.
 * @param splices The changes to it.
 */
export function keepTablesApart(
	root: XmlElement,
	splices: Splice[]
): Splice[] {
	const byParent = new Map< XmlElement, XmlElement[] >();
	for ( const table of descendants( root, 'w:tbl' ) ) {
		if ( table.parent ) {
			addTo( byParent, table.parent, table );
		}
	}
	const added: Splice[] = [];
	for ( const [ parent, tables ] of byParent ) {
		if ( tables.length < 2 ) {
			continue;
		}
		const own = splices.filter(
			( { start, end } ) =>
				start >= parent.innerStart && end <= parent.innerEnd
		);
		if ( ! own.length ) {
			continue;
		}
		const isGone = ( { start, end }: XmlElement ) =>
			own.some(
				( splice ) =>
					splice.start <= start &&
					splice.end >= end &&
					! BLOCKS.test( splice.text )
			);
		let above: XmlElement | undefined;
		let wereApart = false;
		let first: string | undefined;
		let at = 0;
		for ( const table of tables ) {
			if ( above ) {
				const from = at;
				const between = parent.src.slice( from, table.start );
				const text = applySplices(
					between,
					own
						.filter(
							( { start, end } ) =>
								start >= from && end <= table.start
						)
						.map( ( { start, end, text: next } ) => ( {
							start: start - from,
							end: end - from,
							text: next,
						} ) )
				);
				wereApart ||= BLOCKS.test( between );
				first ??= text.match( BLOCKS )?.[ 1 ];
			}
			at = table.end;
			if ( isGone( table ) ) {
				continue;
			}
			if ( above && ( first === 'tbl' || ( wereApart && ! first ) ) ) {
				added.push( {
					start: above.end,
					end: above.end,
					text: `<${ table.name.replace( /tbl$/, 'p' ) }/>`,
				} );
			}
			above = table;
			wereApart = false;
			first = undefined;
		}
	}
	return added.length ? [ ...added, ...splices ] : splices;
}

const columnsOf = ( rows: Row[] ) =>
	Math.max(
		1,
		...rows.map( ( { cells } ) =>
			cells.reduce( ( sum, { colspan } ) => sum + spanOf( colspan ), 0 )
		)
	);

export class TableWriter {
	private context: RunContext;
	private nodes: Map< string, XmlElement >;
	private former: FormerRow[];
	private report: Report;

	constructor(
		context: RunContext,
		nodes: Map< string, XmlElement >,
		former: FormerRow[],
		report: Report
	) {
		this.context = context;
		this.nodes = nodes;
		this.former = former;
		this.report = report;
	}

	/**
	 * Writes a table of the file as it is now.
	 *
	 * @param table    The table, without tracked changes.
	 * @param from     What its block showed.
	 * @param to       What its block shows.
	 * @param proposal Suggested content and the suggestion.
	 * @param mark     Suggestions to add or remove the table.
	 * @return Its XML.
	 */
	edit(
		table: Table,
		from: Sections,
		to: Sections,
		proposal: { after: Sections; id: string } | undefined,
		mark: Status
	): string[] {
		const elements = tableElements( table, this.nodes );
		const [ element, ...others ] = elements;
		const [ before, now ] = [ rowsOf( from ), rowsOf( to ) ];
		const isWhole = mark.inserts.length || mark.deletes.length;
		const anew = ( text: string ) => [ text, ...others.map( () => '' ) ];
		if ( proposal && ! isWhole ) {
			const after = rowsOf( proposal.after );
			// Where the table was edited as well, whole rows are replaced.
			if ( now.map( rowKey ).join() === before.map( rowKey ).join() ) {
				return this.write(
					elements,
					table,
					before,
					after,
					proposal.id
				);
			}
			this.report(
				'table-edited',
				'A table with suggested changes was edited in WordPress. The rows that differ are written anew, so fonts, row heights and cell borders set in Word may be lost in them.'
			);
			this.reportFormats( element );
			const isMapped =
				now.length === before.length &&
				now.length === table.rows.length;
			return anew(
				this.wrap(
					element,
					this.compared( now, after, proposal.id, ( i ) => {
						const source = isMapped
							? this.rowElement( table, i )
							: undefined;
						return (
							source && {
								source,
								isSame:
									rowKey( now[ i ] ) ===
									rowKey( before[ i ] ),
							}
						);
					} ),
					now
				)
			);
		}
		if ( isWhole ) {
			return anew(
				this.wrap(
					element,
					now
						.map( ( row, i ) =>
							this.newRow(
								row,
								mark,
								this.rowElement( table, i ),
								now,
								i
							)
						)
						.join( '' ),
					now
				)
			);
		}
		return this.write( elements, table, before, now );
	}

	/**
	 * Writes a table that is not in the file.
	 * @param to
	 * @param proposal
	 * @param mark
	 * @param model
	 */
	create(
		to: Sections,
		proposal: { after: Sections; id: string } | undefined,
		mark: Status,
		model?: XmlElement
	): string {
		const rows = rowsOf( to );
		if ( proposal ) {
			return this.wrap(
				model,
				this.compared( rows, rowsOf( proposal.after ), proposal.id ),
				rows
			);
		}
		return this.wrap(
			model,
			rows
				.map( ( row, i ) =>
					this.newRow( row, mark, undefined, rows, i )
				)
				.join( '' ),
			rows
		);
	}

	private rowElement( table: Table, index: number ): XmlElement | undefined {
		return this.nodes.get( table.rows[ index ]?.key );
	}

	/**
	 * Old rows out, new rows in, as suggestions.
	 * @param from
	 * @param to
	 * @param id
	 * @param sourceOf The row of the file for an old row, and whether the old
	 *                 row still says the same.
	 */
	private compared(
		from: Row[],
		to: Row[],
		id: string,
		sourceOf: (
			index: number
		) => { source: XmlElement; isSame: boolean } | undefined = () =>
			undefined
	): string {
		const pairs = lineUp( from.map( rowKey ), to.map( rowKey ) );
		return pairs
			.map( ( [ x, y ] ) => {
				const own = x === undefined ? undefined : sourceOf( x );
				const model = own?.source;
				if (
					x !== undefined &&
					y !== undefined &&
					rowKey( from[ x ] ) === rowKey( to[ y ] )
				) {
					return own?.isSame
						? own.source.src.slice(
								own.source.start,
								own.source.end
							)
						: this.newRow( to[ y ], NONE, model, to, y );
				}
				return (
					( x === undefined
						? ''
						: this.newRow(
								from[ x ],
								deleted( id ),
								model,
								from,
								x
							) ) +
					( y === undefined
						? ''
						: this.newRow( to[ y ], inserted( id ), model, to, y ) )
				);
			} )
			.join( '' );
	}

	/**
	 * Names the proposed formatting that is lost with the XML of a table.
	 * @param table
	 */
	private reportFormats( table: XmlElement ) {
		const changes = [
			'w:tblPrChange',
			'w:tblPrExChange',
			'w:trPrChange',
			'w:tcPrChange',
		].flatMap( ( tag ) => [ ...descendants( table, tag ) ] );
		const authors = changes.map(
			( change ) => attr( change, 'w:author' ) || ''
		);
		if ( authors.length ) {
			const names = [ ...new Set( authors ) ].map(
				( name ) => name || 'an unnamed author'
			);
			this.report(
				'table-format-lost',
				`Proposed table formatting by ${ names.join(
					', '
				) } is no longer marked as a change in the Word file, because the table is written anew. The post did not show it.`,
				changes
			);
		}
	}

	/**
	 * Rows in the table element of the file, or in a new one.
	 * @param model
	 * @param rows
	 * @param now
	 */
	private wrap(
		model: XmlElement | undefined,
		rows: string,
		now: Row[]
	): string {
		const { prefix: p } = this.context;
		const columns = columnsOf( now );
		const slice = ( tag: string ) => {
			const found = child( model, tag );
			return found ? found.src.slice( found.start, found.end ) : '';
		};
		const border = [
			'top',
			'left',
			'bottom',
			'right',
			'insideH',
			'insideV',
		]
			.map(
				( side ) =>
					`<${ p }${ side } ${ p }val="single" ${ p }sz="4" ${ p }space="0" ${ p }color="auto"/>`
			)
			.join( '' );
		const properties =
			slice( 'w:tblPr' ) ||
			`<${ p }tblPr><${ p }tblW ${ p }w="0" ${ p }type="auto"/><${ p }tblBorders>${ border }</${ p }tblBorders></${ p }tblPr>`;
		const grid = child( model, 'w:tblGrid' );
		const isFitting = childElements( grid, 'w:gridCol' ).length === columns;
		const width = Math.floor( 9000 / columns );
		return `<${ p }tbl>${ properties }${
			isFitting
				? slice( 'w:tblGrid' )
				: `<${ p }tblGrid>${ `<${ p }gridCol ${ p }w="${ width }"/>`.repeat(
						columns
					) }</${ p }tblGrid>`
		}${ rows }</${ p }tbl>`;
	}

	/**
	 * Compares rows with the file and keeps what is the same.
	 * @param elements
	 * @param table
	 * @param from
	 * @param to
	 * @param id
	 */
	private write(
		elements: XmlElement[],
		table: Table,
		from: Row[],
		to: Row[],
		id?: string
	): string[] {
		const [ element, ...others ] = elements;
		const isMapped =
			table.rows.length === from.length &&
			table.rows.every(
				( row, i ) =>
					row.cells.length === from[ i ].cells.length &&
					row.cells.every( ( { key } ) => this.nodes.has( key ) )
			);
		const pairs = pairUp( from, to, rowText );
		const isAligned = pairs.every(
			( [ x, y ] ) =>
				x === undefined ||
				y === undefined ||
				from[ x ].cells.length !== to[ y ].cells.length ||
				spansOf( from[ x ] ) === spansOf( to[ y ] )
		);
		if ( ! isMapped || ! isMergeKept( from, to, pairs ) || ! isAligned ) {
			this.report(
				'table-rebuilt',
				'A table whose cells were merged or split in WordPress is written anew. Row heights and cell borders set in Word may be lost.'
			);
			this.reportFormats( element );
			return [
				this.wrap(
					element,
					id
						? this.compared( from, to, id )
						: to
								.map( ( row, y ) => {
									const [ x = -1 ] =
										pairs.find(
											( pair ) => pair[ 1 ] === y
										) ?? [];
									const own = isMapped && table.rows[ x ];
									return this.newRow(
										row,
										NONE,
										own
											? this.nodes.get( own.key )
											: undefined,
										to,
										y,
										own
											? {
													row: from[ x ],
													cells: own.cells.map(
														( { key } ) =>
															this.nodes.get(
																key
															)!
													),
												}
											: undefined
									);
								} )
								.join( '' ),
					to
				),
				...others.map( () => '' ),
			];
		}
		const splices: Splice[] = [];
		let at =
			this.rowElement( table, 0 )?.start ??
			child( element, 'w:tblGrid' )?.end ??
			element.innerEnd;
		let model: XmlElement | undefined = this.rowElement( table, 0 );
		for ( const [ x, y ] of pairs ) {
			const source =
				x === undefined ? undefined : this.rowElement( table, x )!;
			if ( source && y !== undefined ) {
				const text = this.editRow(
					source,
					table.rows[ x! ].cells.map( ( { key } ) =>
						this.nodes.get( key )!
					),
					from[ x! ],
					to[ y ],
					id
				);
				splices.push( { start: source.start, end: source.end, text } );
			} else if ( source ) {
				splices.push( {
					start: source.start,
					end: source.end,
					text: id
						? this.newRow(
								from[ x! ],
								deleted( id ),
								source,
								from,
								x!
							)
						: '',
				} );
			} else {
				splices.push( {
					start: at,
					end: at,
					text: this.newRow(
						to[ y! ],
						id ? inserted( id ) : NONE,
						model,
						to,
						y!
					),
				} );
			}
			if ( source ) {
				at = source.end;
				model = source;
			}
		}
		const isAdding = columnsOf( to ) > columnsOf( from );
		return elements.map( ( tbl ) => {
			const { start, end, src } = tbl;
			const own = splices.filter(
				( splice ) => splice.start >= start && splice.end <= end
			);
			const present = childElements(
				child( tbl, 'w:tblGrid' ),
				'w:gridCol'
			);
			const missing = columnsOf( to ) - present.length;
			if ( isAdding && present.length && missing > 0 ) {
				const last = present[ present.length - 1 ];
				own.push( {
					start: last.end,
					end: last.end,
					text: src.slice( last.start, last.end ).repeat( missing ),
				} );
			}
			const written = applySplices(
				src.slice( start, end ),
				own.map( ( splice ) => ( {
					...splice,
					start: splice.start - start,
					end: splice.end - start,
				} ) )
			);
			// A table is nothing without rows.
			return others.length && ! /<[\w.-]*:?tr[\s>/]/.test( written )
				? ''
				: written;
		} );
	}

	private editRow(
		source: XmlElement,
		cells: XmlElement[],
		from: Row,
		to: Row,
		id?: string
	): string {
		if ( rowKey( from ) === rowKey( to ) ) {
			return source.src.slice( source.start, source.end );
		}
		const splices: Splice[] = [];
		if (
			( to.mark.inserts.length || to.mark.deletes.length ) &&
			! ( sameMark( from, to ) && from.isHeader === to.isHeader )
		) {
			splices.push( this.rowMark( source, to ) );
		} else if ( from.isHeader !== to.isHeader && ! id ) {
			splices.push( ...this.header( source, to.isHeader ) );
		}
		const pairs: Pair[] =
			from.cells.length === to.cells.length && ! to.cells.some( isAdded )
				? from.cells.map( ( _cell, i ) => [ i, i ] )
				: pairUp( from.cells, to.cells, textOf );
		let at = cells[ 0 ]?.start ?? source.innerEnd;
		let model: XmlElement | undefined = cells[ 0 ];
		for ( const [ x, y ] of pairs ) {
			const cell = x === undefined ? undefined : cells[ x ];
			if ( cell && y !== undefined ) {
				const [ before, now ] = [ from.cells[ x! ], to.cells[ y ] ];
				if ( signatureOf( before ) !== signatureOf( now ) ) {
					splices.push( ...this.editCell( cell, before, now, id ) );
				}
			} else if ( cell ) {
				splices.push( {
					start: cell.start,
					end: cell.end,
					text: id
						? this.newCell(
								from.cells[ x! ],
								deleted( id ),
								cell,
								true
							)
						: '',
				} );
			} else {
				splices.push( {
					start: at,
					end: at,
					text: this.newCell(
						to.cells[ y! ],
						id ? inserted( id ) : NONE,
						model,
						!! id
					),
				} );
			}
			if ( cell ) {
				at = cell.end;
				model = cell;
			}
		}
		const { start, end } = source;
		return applySplices(
			source.src.slice( start, end ),
			splices.map( ( splice ) => ( {
				...splice,
				start: splice.start - start,
				end: splice.end - start,
			} ) )
		);
	}

	/**
	 * Row properties with a suggestion on the row.
	 * @param source
	 * @param root0
	 * @param root0.mark
	 * @param root0.isHeader
	 */
	private rowMark( source: XmlElement, { mark, isHeader }: Row ): Splice {
		const trPr = child( source, 'w:trPr' );
		const at = child( source, 'w:tblPrEx' )?.end ?? source.innerStart;
		return {
			start: trPr?.start ?? at,
			end: trPr?.end ?? at,
			text: this.rowProperties( source, mark, isHeader ),
		};
	}

	private rowProperties(
		source: XmlElement | undefined,
		mark: Status,
		isHeader: boolean
	): string {
		const properties = new Properties(
			'trPr',
			this.context.prefix,
			child( source, 'w:trPr' )
		);
		properties.remove( 'ins', 'del', 'trPrChange' );
		if ( ! isHeader ) {
			properties.remove( 'tblHeader' );
		} else if ( ! properties.has( 'tblHeader' ) ) {
			properties.setValue( 'tblHeader' );
		}
		for ( const [ tag, xml ] of markXml( mark, this.context ) ) {
			properties.set( tag, xml );
		}
		return properties.toString();
	}

	private header( source: XmlElement, isHeader: boolean ): Splice[] {
		const { prefix: p } = this.context;
		const trPr = child( source, 'w:trPr' );
		const present = child( trPr, 'w:tblHeader' );
		if ( present ) {
			return isHeader
				? []
				: [ { start: present.start, end: present.end, text: '' } ];
		}
		if ( ! isHeader ) {
			return [];
		}
		if ( trPr && trPr.innerEnd !== trPr.end ) {
			return [
				{
					start: trPr.innerStart,
					end: trPr.innerStart,
					text: `<${ p }tblHeader/>`,
				},
			];
		}
		const after = child( source, 'w:tblPrEx' )?.end ?? source.innerStart;
		return [
			{
				start: trPr?.start ?? after,
				end: trPr?.end ?? after,
				text: `<${ p }trPr><${ p }tblHeader/></${ p }trPr>`,
			},
		];
	}

	private editCell(
		cell: XmlElement,
		from: Cell,
		to: Cell,
		id?: string
	): Splice[] {
		const mark = sameMark( from, to ) ? [] : this.cellMark( cell, to.mark );
		const paragraphs = childElements( cell, 'w:p' );
		if ( isClosed( cell ) || ! paragraphs.length ) {
			if ( looksOf( filled( from ) ) === looksOf( filled( to ) ) ) {
				return mark;
			}
			this.report(
				'cell-edit',
				'An edit in a table cell that holds another table or a content control is not written to the file.'
			);
			return mark;
		}
		const lines = editLines(
			paragraphs,
			from.text.tokens,
			id ? track( from.text.tokens, to.text.tokens, id ) : to.text,
			NONE,
			this.context,
			( from.align ?? '' ) === ( to.align ?? '' ) || id
				? undefined
				: ( to.align ?? null ),
			id ? undefined : from.text.status
		);
		return [ ...mark, ...lines ];
	}

	/**
	 * Cell properties with a suggestion to add or remove the cell.
	 * @param cell
	 * @param mark
	 */
	private cellMark( cell: XmlElement, mark: Status ): Splice[] {
		if ( ! mark.inserts.length && ! mark.deletes.length ) {
			return [];
		}
		const tcPr = child( cell, 'w:tcPr' );
		const properties = new Properties( 'tcPr', this.context.prefix, tcPr );
		this.markCell( properties, mark );
		return [
			{
				start: tcPr?.start ?? cell.innerStart,
				end: tcPr?.end ?? cell.innerStart,
				text: properties.toString(),
			},
		];
	}

	/**
	 * Word allows one of the two: a new cell that goes again just goes.
	 * @param properties
	 * @param root0
	 * @param root0.inserts
	 * @param root0.deletes
	 */
	private markCell( properties: Properties, { inserts, deletes }: Status ) {
		const { prefix: p, revision } = this.context;
		const [ name, ids ] = deletes.length
			? [ 'cellDel', deletes ]
			: [ 'cellIns', inserts ];
		if ( ids.length ) {
			properties.set(
				name,
				`<${ p }${ name } ${ revision( ids[ 0 ] ) }/>`
			);
		}
	}

	private newCell(
		cell: Cell,
		mark: Status,
		model: XmlElement | undefined,
		isColumn: boolean,
		merge = '',
		before?: Cell
	): string {
		const { prefix: p } = this.context;
		const properties = new Properties(
			'tcPr',
			p,
			child( model, 'w:tcPr' )
		).remove(
			'gridSpan',
			'hMerge',
			'vMerge',
			'cellIns',
			'cellDel',
			'cellMerge',
			'tcPrChange'
		);
		if ( ! properties.has( 'tcW' ) ) {
			properties.setValue( 'tcW', { w: '0', type: 'auto' } );
		}
		if ( spanOf( cell.colspan ) > 1 ) {
			properties.setValue( 'gridSpan', {
				val: String( spanOf( cell.colspan ) ),
			} );
		}
		if ( merge ) {
			properties.setValue( 'vMerge', { val: merge } );
		}
		this.markCell(
			properties,
			isColumn ? combine( mark, cell.mark ) : cell.mark
		);
		const text: Tracked =
			merge === 'continue'
				? { tokens: [], status: new Map() }
				: cell.text;
		const paragraphs = childElements( model, 'w:p' );
		const { src = '', innerStart = 0, innerEnd = 0 } = model ?? {};
		const start = child( model, 'w:tcPr' )?.end ?? innerStart;
		const patched = ( splices: Splice[] ) =>
			applySplices(
				src.slice( start, innerEnd ),
				splices.map( ( splice ) => ( {
					...splice,
					start: splice.start - start,
					end: splice.end - start,
				} ) )
			);
		let content: string;
		// Text the file has keeps its runs.
		if ( model && before ) {
			content = patched(
				this.editCell( model, before, { ...cell, mark: before.mark } )
			);
		} else if (
			paragraphs.length &&
			mark.deletes.length &&
			paragraphs.length ===
				childElements( model ).length -
					( child( model, 'w:tcPr' ) ? 1 : 0 )
		) {
			content = patched(
				editLines( paragraphs, text.tokens, text, mark, this.context )
			);
		} else {
			const pPr = new Properties(
				'pPr',
				p,
				child( paragraphs[ 0 ], 'w:pPr' )
			).remove( 'sectPr', 'pPrChange', 'rPr' );
			if ( cell.align ) {
				pPr.setValue( 'jc', { val: cell.align } );
			}
			content = newLine( text, mark, this.context, pPr );
		}
		return `<${ p }tc>${ properties }${ content }</${ p }tc>`;
	}

	/**
	 * The row of the file that says the same or nearly so, and was taken out to
	 * write the table anew.
	 * @param row
	 * @param mark Suggestions on the whole table.
	 */
	private formerOf( row: Row, mark: Status ): FormerRow | undefined {
		if ( ! row.cells.length || isMerged( row ) ) {
			return undefined;
		}
		const wordsOf = ( { cells }: Row ) =>
			cells.flatMap( ( { text } ) => text.tokens.map( keyOf ) );
		const words = wordsOf( row );
		let best: FormerRow | undefined;
		let most = 0.5;
		const RENAMED = 1.5;
		const now = combine( mark, row.mark );
		const bare = rowKey( withoutMark( row, now ) );
		for ( const item of this.former ) {
			const before = combine( item.whole, item.row.mark );
			if ( spansOf( item.row ) !== spansOf( row ) ) {
				continue;
			}
			const isAsMarked =
				JSON.stringify( item.whole ) === JSON.stringify( mark ) &&
				sameMark( item.row, row );
			let score = 0;
			if ( isAsMarked ) {
				score =
					rowKey( item.row ) === rowKey( row )
						? 2
						: Number( mark === NONE ) *
							similarity( wordsOf( item.row ), words );
			} else if (
				words.length &&
				JSON.stringify( kindsOf( before ) ) ===
					JSON.stringify( kindsOf( now ) ) &&
				rowKey( withoutMark( item.row, before ) ) === bare
			) {
				// A table of new rows is new as a whole, and once the rows
				// between them are gone, one suggestion adds what two did.
				score = RENAMED;
			}
			if ( score > most ) {
				[ best, most ] = [ item, score ];
			}
		}
		if ( best ) {
			this.former.splice( this.former.indexOf( best ), 1 );
			return most === RENAMED ? { ...best, row } : best;
		}
		return undefined;
	}

	private newRow(
		row: Row,
		mark: Status,
		model: XmlElement | undefined,
		rows: Row[],
		index: number,
		origin?: Pick< FormerRow, 'row' | 'cells' >
	): string {
		const { prefix: p } = this.context;
		const former = this.formerOf( row, mark );
		if ( former ) {
			return this.editRow( former.source, former.cells, former.row, row );
		}
		const properties = this.rowProperties(
			model,
			combine( mark, row.mark ),
			row.isHeader
		);
		const models = origin?.cells ?? childElements( model, 'w:tc' );
		const isAlike = models.length === row.cells.length;
		let cells = '';
		let used = 0;
		for ( const { cell, merge } of this.slots( rows, index ) ) {
			const own = merge === 'continue' ? undefined : used++;
			cells += this.newCell(
				cell,
				mark,
				isAlike && own !== undefined ? models[ own ] : undefined,
				false,
				merge,
				isAlike && own !== undefined
					? origin?.row.cells[ own ]
					: undefined
			);
		}
		return `<${ p }tr>${ properties }${ cells }</${ p }tr>`;
	}

	/**
	 * Cells of a row, with the ones that continue a cell above.
	 * @param rows
	 * @param index
	 */
	private slots(
		rows: Row[],
		index: number
	): Array< { cell: Cell; merge: string } > {
		const open = new Map< number, { cell: Cell; left: number } >();
		let slots: Array< { cell: Cell; merge: string } > = [];
		for ( let i = 0; i <= index; i++ ) {
			slots = [];
			let column = 0;
			const skip = () => {
				for (
					let above = open.get( column );
					above && above.left > 0;
					above = open.get( column )
				) {
					above.left--;
					slots.push( { cell: above.cell, merge: 'continue' } );
					column += spanOf( above.cell.colspan );
				}
			};
			for ( const cell of rows[ i ].cells ) {
				skip();
				const down = Math.min(
					spanOf( cell.rowspan ),
					rows.length - i
				);
				slots.push( { cell, merge: down > 1 ? 'restart' : '' } );
				if ( down > 1 ) {
					open.set( column, { cell, left: down - 1 } );
				}
				column += spanOf( cell.colspan );
			}
			skip();
		}
		return slots;
	}
}

export { NONE, plain };
