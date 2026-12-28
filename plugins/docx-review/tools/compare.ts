/**
 * Compares two Outlines: what a referee (Google Docs, LibreOffice) gives for
 * a file after accepting or rejecting everything, and what we give.
 *
 * Usage:
 *   node tools/compare.ts <expected> <actual> [--summary] [--json]
 *
 * Each argument is a JSON file or a directory of them (paired by name). A file
 * holds one Outline, or `{ accepted: Outline, rejected: Outline }`. The exit
 * code is 0 only when everything that could be compared passes. `--summary`
 * prints counts per failure category and no file name or text.
 *
 * NORMALISATION. Everything not listed here must match exactly.
 *
 * 1. White space inside a line: a run of spaces, tabs and no-break spaces is
 *    one space, and the ends of a line are trimmed. HTML shows a run as one
 *    space, and Google Docs puts a space of its own before footnote text.
 *    A missing space between two words still fails.
 * 2. Empty paragraphs are ignored, in the body, in cells and in notes, and so
 *    are line breaks at the ends of a paragraph. Google Docs must have a
 *    paragraph before and after a table, so it adds empty ones. A paragraph
 *    that has only an image counts as empty: an Outline has no images.
 * 3. Characters that show nothing are removed (soft hyphen, zero-width space,
 *    joiners that some applications drop on import, object placeholders),
 *    and a no-break hyphen is a hyphen.
 * 4. Field codes: an instruction left in the text in braces, `{ PAGE }`, is
 *    removed. Field results are text and are compared.
 * 5. Table columns that no cell starts in are not counted in `colSpan`. Word
 *    has a grid line for every cell edge in any row, so the same table can
 *    say 2 or 3 for the same cell. Cells that really merge others differ in
 *    number from row to row, and that is kept.
 * 6. A character of a symbol font (Wingdings and the like, U+F020 to U+F0FF)
 *    matches any one character that is not white space. LibreOffice keeps the
 *    font's own code, Google Docs gives the Unicode character. No character
 *    at all still fails.
 *
 * NOT tolerated on purpose, though the referees differ on them: heading or
 * list instead of a plain paragraph, list level, two paragraphs joined, a
 * line break instead of two paragraphs, and the order of notes.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Outline, OutlineNode } from '../src/core/types.ts';

type ParagraphNode = Extract< OutlineNode, { type: 'paragraph' } >;
type TableNode = Extract< OutlineNode, { type: 'table' } >;
type Cell = TableNode[ 'rows' ][ number ][ number ];

export type FailureCategory =
	| 'paragraph lost'
	| 'paragraph added'
	| 'paragraphs joined'
	| 'paragraph split'
	| 'paragraphs in another order'
	| 'text lost in a paragraph'
	| 'text added to a paragraph'
	| 'text changed in a paragraph'
	| 'heading lost'
	| 'heading added'
	| 'heading level'
	| 'list item lost'
	| 'list item added'
	| 'list level'
	| 'table lost'
	| 'table added'
	| 'table row lost'
	| 'table row added'
	| 'table cell lost'
	| 'table cell added'
	| 'table cell span'
	| 'table cell text'
	| 'note lost'
	| 'note added'
	| 'note text'
	| 'notes in another order'
	| 'other difference';

export interface Failure {
	category: FailureCategory;
	/** Position in the expected outline after normalisation. */
	where: string;
	expected?: string;
	actual?: string;
}

export interface Comparison {
	pass: boolean;
	failures: Failure[];
}

const INVISIBLE =
	/[\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff\ufffc]/g;
const FIELD_CODE =
	/\{\s*(?:PAGE|NUMPAGES|REF|PAGEREF|TOC|HYPERLINK|SEQ|DATE|TIME|AUTHOR|FILENAME|TITLE|MERGEFIELD|FORMTEXT|INDEX|XE)\b[^{}\n]*\}/g;

function normaliseText( text: string ): string {
	return text
		.replace( /\r\n?/g, '\n' )
		.replace( /\u2011/g, '-' )
		.replace( FIELD_CODE, '' )
		.replace( INVISIBLE, '' )
		.split( '\n' )
		.map( ( line ) => line.replace( /[^\S\n]+/g, ' ' ).trim() )
		.filter( ( line, index, lines ) => {
			// Blank lines at the ends only; one in the middle was typed.
			return (
				line !== '' ||
				( lines.slice( 0, index ).some( Boolean ) &&
					lines.slice( index + 1 ).some( Boolean ) )
			);
		} )
		.join( '\n' );
}

/**
 * Cells and notes hold several paragraphs joined by a newline (rule 2).
 * @param text
 */
function normaliseParagraphs( text: string ): string {
	return normaliseText( text ).split( '\n' ).filter( Boolean ).join( '\n' );
}

function normaliseTable( table: TableNode ): TableNode {
	// Which grid column each cell starts in, with vertical merges in mind.
	const taken = new Set< string >();
	const starts = new Set< number >();
	const placed = table.rows.map( ( row, r ) => {
		let column = 0;
		return row.map( ( cell ) => {
			while ( taken.has( `${ r }:${ column }` ) ) {
				column++;
			}
			const start = column;
			for ( let y = 1; y < cell.rowSpan; y++ ) {
				for ( let x = 0; x < cell.colSpan; x++ ) {
					taken.add( `${ r + y }:${ start + x }` );
				}
			}
			starts.add( start );
			column += cell.colSpan;
			return { cell, start };
		} );
	} );
	const rowCount = table.rows.length;
	return {
		type: 'table',
		rows: placed.map( ( row, r ) =>
			row.map( ( { cell, start } ) => {
				let colSpan = 0;
				for ( let x = start; x < start + cell.colSpan; x++ ) {
					colSpan += starts.has( x ) ? 1 : 0;
				}
				return {
					text: normaliseParagraphs( cell.text ),
					colSpan,
					// A merge cannot go past the last row.
					rowSpan: Math.min( cell.rowSpan, rowCount - r ),
				};
			} )
		),
	};
}

/**
 * Equal, but for characters of symbol fonts (rule 6).
 * @param expected
 * @param actual
 */
function same( expected: string, actual: string ): boolean {
	if ( expected === actual ) {
		return true;
	}
	const a = [ ...expected ];
	const b = [ ...actual ];
	const symbol = /[\uf020-\uf0ff]/;
	return (
		a.length === b.length &&
		a.every(
			( c, k ) =>
				c === b[ k ] ||
				( ( symbol.test( c ) || symbol.test( b[ k ] ) ) &&
					! /\s/.test( c + b[ k ] ) )
		)
	);
}

export function normalise( outline: Outline ): Outline {
	const nodes: OutlineNode[] = [];
	for ( const node of outline.nodes ) {
		if ( node.type === 'table' ) {
			if ( node.rows.length > 0 ) {
				nodes.push( normaliseTable( node ) );
			}
			continue;
		}
		const text = normaliseText( node.text );
		if ( text !== '' ) {
			nodes.push(
				node.kind === 'li'
					? {
							type: 'paragraph',
							kind: 'li',
							level: node.level ?? 0,
							text,
						}
					: { type: 'paragraph', kind: node.kind, text }
			);
		}
	}
	return {
		nodes,
		// An empty note is kept: its reference is in the text.
		footnotes: outline.footnotes.map( normaliseParagraphs ),
	};
}

/**
 * Pairs of equal entries, in order (longest common subsequence).
 * @param a
 * @param b
 */
function align( a: string[], b: string[] ): Array< [ number, number ] > {
	const pairs: Array< [ number, number ] > = [];
	let head = 0;
	while ( head < a.length && head < b.length && a[ head ] === b[ head ] ) {
		pairs.push( [ head, head ] );
		head++;
	}
	let tail = 0;
	while (
		tail < a.length - head &&
		tail < b.length - head &&
		a[ a.length - 1 - tail ] === b[ b.length - 1 - tail ]
	) {
		tail++;
	}
	const n = a.length - head - tail;
	const m = b.length - head - tail;
	const best = Array.from(
		{ length: n + 1 },
		() => new Uint32Array( m + 1 )
	);
	for ( let i = n - 1; i >= 0; i-- ) {
		for ( let j = m - 1; j >= 0; j-- ) {
			best[ i ][ j ] =
				a[ head + i ] === b[ head + j ]
					? best[ i + 1 ][ j + 1 ] + 1
					: Math.max( best[ i + 1 ][ j ], best[ i ][ j + 1 ] );
		}
	}
	for ( let i = 0, j = 0; i < n && j < m; ) {
		if ( a[ head + i ] === b[ head + j ] ) {
			pairs.push( [ head + i++, head + j++ ] );
		} else if ( best[ i + 1 ][ j ] >= best[ i ][ j + 1 ] ) {
			i++;
		} else {
			j++;
		}
	}
	for ( let k = tail; k > 0; k-- ) {
		pairs.push( [ a.length - k, b.length - k ] );
	}
	return pairs;
}

const words = ( text: string ) => text.split( /\s+/ ).filter( Boolean );

/**
 * 0 to 1: how many words two texts share.
 * @param a
 * @param b
 */
function similarity( a: string, b: string ): number {
	if ( a === b ) {
		return 1;
	}
	const count = new Map< string, number >();
	const left = words( a );
	const right = words( b );
	left.forEach( ( w ) => count.set( w, ( count.get( w ) ?? 0 ) + 1 ) );
	let shared = 0;
	for ( const word of right ) {
		const rest = count.get( word ) ?? 0;
		if ( rest > 0 ) {
			shared++;
			count.set( word, rest - 1 );
		}
	}
	return ( 2 * shared ) / Math.max( 1, left.length + right.length );
}

/**
 * Exact pairs first, then the most similar ones between them, in order.
 * @param a
 * @param b
 * @param key
 * @param score
 */
function pairUp< T >(
	a: T[],
	b: T[],
	key: ( item: T ) => string,
	score: ( x: T, y: T ) => number
): Array< [ number | null, number | null ] > {
	const result: Array< [ number | null, number | null ] > = [];
	let i0 = 0;
	let j0 = 0;
	const gap = ( i1: number, j1: number ) => {
		const n = i1 - i0;
		const m = j1 - j0;
		const total = Array.from(
			{ length: n + 1 },
			() => new Float64Array( m + 1 )
		);
		const at = ( i: number, j: number ) => {
			const s = score( a[ i0 + i ], b[ j0 + j ] );
			return s >= 0.4 ? s : -1;
		};
		for ( let i = n - 1; i >= 0; i-- ) {
			for ( let j = m - 1; j >= 0; j-- ) {
				total[ i ][ j ] = Math.max(
					total[ i + 1 ][ j ],
					total[ i ][ j + 1 ],
					total[ i + 1 ][ j + 1 ] + at( i, j )
				);
			}
		}
		let i = 0;
		let j = 0;
		while ( i < n || j < m ) {
			if ( i < n && j < m ) {
				const s = at( i, j );
				if (
					s > 0 &&
					total[ i ][ j ] === total[ i + 1 ][ j + 1 ] + s
				) {
					result.push( [ i0 + i++, j0 + j++ ] );
					continue;
				}
			}
			if (
				j >= m ||
				( i < n && total[ i ][ j ] === total[ i + 1 ][ j ] )
			) {
				result.push( [ i0 + i++, null ] );
			} else {
				result.push( [ null, j0 + j++ ] );
			}
		}
	};
	for ( const [ i, j ] of align( a.map( key ), b.map( key ) ) ) {
		gap( i, j );
		result.push( [ i, j ] );
		i0 = i + 1;
		j0 = j + 1;
	}
	gap( a.length, b.length );
	return result;
}

const nodeText = ( node: OutlineNode ) =>
	node.type === 'table'
		? node.rows
				.map( ( r ) => r.map( ( c ) => c.text ).join( '\n' ) )
				.join( '\n' )
		: node.text;

function compareText(
	expected: string,
	actual: string
): 'lost' | 'added' | 'changed' {
	const a = expected.replace( /\s/g, '' );
	const b = actual.replace( /\s/g, '' );
	const inside = ( small: string, large: string ) => {
		let k = 0;
		for ( const c of large ) {
			if ( k < small.length && small.startsWith( c, k ) ) {
				k += c.length;
			}
		}
		return k === small.length;
	};
	if ( b.length < a.length && inside( b, a ) ) {
		return 'lost';
	}
	return a.length < b.length && inside( a, b ) ? 'added' : 'changed';
}

function compareParagraph(
	a: ParagraphNode,
	b: ParagraphNode,
	where: string,
	failures: Failure[]
) {
	if ( ! same( a.text, b.text ) ) {
		const how = compareText( a.text, b.text );
		failures.push( {
			category:
				how === 'added'
					? 'text added to a paragraph'
					: `text ${ how } in a paragraph`,
			where,
			expected: a.text,
			actual: b.text,
		} );
	}
	const add = ( category: FailureCategory ) =>
		failures.push( {
			category,
			where,
			expected: a.kind + ( a.level ?? '' ),
			actual: b.kind + ( b.level ?? '' ),
		} );
	const aHeading = a.kind.startsWith( 'h' );
	const bHeading = b.kind.startsWith( 'h' );
	if ( aHeading !== bHeading ) {
		add( aHeading ? 'heading lost' : 'heading added' );
	} else if ( aHeading && a.kind !== b.kind ) {
		add( 'heading level' );
	}
	if ( a.kind === 'li' && b.kind === 'p' ) {
		add( 'list item lost' );
	} else if ( a.kind === 'p' && b.kind === 'li' ) {
		add( 'list item added' );
	} else if ( a.kind === 'li' && b.kind === 'li' && a.level !== b.level ) {
		add( 'list level' );
	}
}

function compareTable(
	a: TableNode,
	b: TableNode,
	where: string,
	failures: Failure[]
) {
	const rowText = ( row: Cell[] ) => row.map( ( c ) => c.text ).join( '\n' );
	const rows = pairUp(
		a.rows,
		b.rows,
		( row ) => JSON.stringify( row ),
		( x, y ) =>
			// Empty rows look alike; so do rows whose text changed in place.
			Math.max(
				similarity( rowText( x ), rowText( y ) ),
				a.rows.length === b.rows.length && x.length === y.length
					? 0.4
					: 0
			)
	);
	for ( const [ i, j ] of rows ) {
		if ( i === null || j === null ) {
			failures.push( {
				category: i === null ? 'table row added' : 'table row lost',
				where: `${ where } row ${ i ?? j }`,
				[ i === null ? 'actual' : 'expected' ]: rowText(
					i === null ? b.rows[ j! ] : a.rows[ i ]
				),
			} );
			continue;
		}
		const left = a.rows[ i ];
		const right = b.rows[ j ];
		if ( left.length !== right.length ) {
			failures.push( {
				category:
					left.length > right.length
						? 'table cell lost'
						: 'table cell added',
				where: `${ where } row ${ i }`,
				expected: rowText( left ),
				actual: rowText( right ),
			} );
			continue;
		}
		left.forEach( ( cell, c ) => {
			const other = right[ c ];
			const at = `${ where } row ${ i } cell ${ c }`;
			if ( ! same( cell.text, other.text ) ) {
				failures.push( {
					category: 'table cell text',
					where: at,
					expected: cell.text,
					actual: other.text,
				} );
			}
			if (
				cell.colSpan !== other.colSpan ||
				cell.rowSpan !== other.rowSpan
			) {
				failures.push( {
					category: 'table cell span',
					where: at,
					expected: `${ cell.colSpan }x${ cell.rowSpan }`,
					actual: `${ other.colSpan }x${ other.rowSpan }`,
				} );
			}
		} );
	}
}

/**
 * Finds paragraphs that hold the same text with other paragraph borders:
 * takes them out of both lists and reports them once.
 * @param a
 * @param b
 * @param failures
 */
function takeJoinedAndSplit(
	a: OutlineNode[],
	b: OutlineNode[],
	failures: Failure[]
): [ OutlineNode[], OutlineNode[] ] {
	const compact = ( node: OutlineNode ) =>
		node.type === 'table' ? null : node.text.replace( /\s/g, '' );
	const usedA = new Set< number >();
	const usedB = new Set< number >();
	for ( const [ i, j ] of align(
		a.map( ( n ) => JSON.stringify( n ) ),
		b.map( ( n ) => JSON.stringify( n ) )
	) ) {
		usedA.add( i );
		usedB.add( j );
	}
	const skipA = new Set< number >();
	const skipB = new Set< number >();
	const search = (
		many: OutlineNode[],
		one: OutlineNode[],
		usedMany: Set< number >,
		usedOne: Set< number >,
		skipMany: Set< number >,
		skipOne: Set< number >,
		category: 'paragraphs joined' | 'paragraph split'
	) => {
		const wanted = new Map< string, number[] >();
		one.forEach( ( node, k ) => {
			const text = compact( node );
			if ( text && ! usedOne.has( k ) ) {
				wanted.set( text, [ ...( wanted.get( text ) ?? [] ), k ] );
			}
		} );
		const longest = Math.max(
			0,
			...[ ...wanted.keys() ].map( ( t ) => t.length )
		);
		for ( let start = 0; start < many.length; start++ ) {
			let text = '';
			for ( let end = start; end < many.length; end++ ) {
				const next = compact( many[ end ] );
				if ( next === null || usedMany.has( end ) ) {
					break;
				}
				text += next;
				if ( text.length > longest ) {
					break;
				}
				const found =
					end > start ? wanted.get( text )?.shift() : undefined;
				if ( found !== undefined ) {
					usedOne.add( found );
					skipOne.add( found );
					for ( let k = start; k <= end; k++ ) {
						usedMany.add( k );
						skipMany.add( k );
					}
					failures.push( {
						category,
						where: `${ start }`,
						[ category === 'paragraphs joined'
							? 'actual'
							: 'expected' ]: nodeText( one[ found ] ),
					} );
					break;
				}
			}
		}
	};
	search( a, b, usedA, usedB, skipA, skipB, 'paragraphs joined' );
	search( b, a, usedB, usedA, skipB, skipA, 'paragraph split' );
	return [
		a.filter( ( _, k ) => ! skipA.has( k ) ),
		b.filter( ( _, k ) => ! skipB.has( k ) ),
	];
}

/**
 * `expected` is the referee's outline, `actual` is ours.
 * @param expected
 * @param actual
 */
export function compareOutlines(
	expected: Outline,
	actual: Outline
): Comparison {
	const a = normalise( expected );
	const b = normalise( actual );
	// The verdict is plain equality; what follows only explains a failure.
	if ( same( JSON.stringify( a ), JSON.stringify( b ) ) ) {
		return { pass: true, failures: [] };
	}
	const failures: Failure[] = [];
	const [ left, right ] = takeJoinedAndSplit( a.nodes, b.nodes, failures );
	const lost: Array< [ OutlineNode, string ] > = [];
	const added: OutlineNode[] = [];
	const pairs = pairUp(
		left,
		right,
		( node ) => JSON.stringify( node ),
		( x, y ) =>
			x.type === y.type
				? Math.max(
						similarity( nodeText( x ), nodeText( y ) ),
						x.type === 'table' ? 0.4 : 0
					)
				: 0
	);
	for ( const [ i, j ] of pairs ) {
		if ( i === null ) {
			added.push( right[ j! ] );
		} else if ( j === null ) {
			lost.push( [ left[ i ], `${ i }` ] );
		} else {
			const x = left[ i ];
			const y = right[ j ];
			if ( x.type === 'table' && y.type === 'table' ) {
				compareTable( x, y, `${ i }`, failures );
			} else if ( x.type === 'paragraph' && y.type === 'paragraph' ) {
				compareParagraph( x, y, `${ i }`, failures );
			}
		}
	}
	for ( const [ node, where ] of lost ) {
		const twin = added.findIndex(
			( other ) =>
				other.type === node.type &&
				nodeText( other ) === nodeText( node )
		);
		if ( twin !== -1 ) {
			added.splice( twin, 1 );
		}
		const what = node.type === 'table' ? 'table lost' : 'paragraph lost';
		failures.push( {
			category: twin !== -1 ? 'paragraphs in another order' : what,
			where,
			expected: nodeText( node ),
		} );
	}
	for ( const node of added ) {
		failures.push( {
			category: node.type === 'table' ? 'table added' : 'paragraph added',
			where: 'end of comparison',
			actual: nodeText( node ),
		} );
	}
	if (
		a.footnotes.join( '\0' ) !== b.footnotes.join( '\0' ) &&
		[ ...a.footnotes ].sort().join( '\0' ) ===
			[ ...b.footnotes ].sort().join( '\0' )
	) {
		failures.push( { category: 'notes in another order', where: 'notes' } );
	} else {
		const equalCount = a.footnotes.length === b.footnotes.length;
		for ( const [ i, j ] of pairUp(
			a.footnotes,
			b.footnotes,
			( note ) => note,
			( x, y ) => Math.max( similarity( x, y ), equalCount ? 0.4 : 0 )
		) ) {
			if (
				i !== null &&
				j !== null &&
				same( a.footnotes[ i ], b.footnotes[ j ] )
			) {
				continue;
			}
			let category: FailureCategory = 'note text';
			if ( j === null ) {
				category = 'note lost';
			} else if ( i === null ) {
				category = 'note added';
			}
			failures.push( {
				category,
				where: `note ${ i ?? j }`,
				expected: i === null ? undefined : a.footnotes[ i ],
				actual: j === null ? undefined : b.footnotes[ j ],
			} );
		}
	}
	if ( failures.length === 0 ) {
		// Never call a difference a pass because nothing above names it.
		failures.push( { category: 'other difference', where: 'unknown' } );
	}
	return { pass: false, failures };
}

type OutlineFile = Partial< Record< 'accepted' | 'rejected', Outline > >;

function readOutlines( path: string ): Record< string, Outline > {
	const data = JSON.parse( readFileSync( path, 'utf8' ) ) as Outline &
		OutlineFile;
	if ( data.nodes ) {
		return { outline: data };
	}
	return Object.fromEntries(
		( [ 'accepted', 'rejected' ] as const )
			.filter( ( mode ) => data[ mode ]?.nodes )
			.map( ( mode ) => [ mode, data[ mode ]! ] )
	);
}

function main( args: string[] ): number {
	const [ expected, actual ] = args.filter( ( a ) => ! a.startsWith( '--' ) );
	if ( ! expected || ! actual ) {
		process.stderr.write(
			'Usage: node tools/compare.ts <expected> <actual> [--summary] [--json]\n'
		);
		return 2;
	}
	const list = statSync( expected ).isDirectory()
		? readdirSync( expected )
				.filter( ( name ) => name.endsWith( '.json' ) )
				.sort()
				.map( ( name ) => [
					name,
					join( expected, name ),
					join( actual, name ),
				] )
		: [ [ expected, expected, actual ] ];
	const totals: Record< string, { pass: number; compared: number } > = {};
	const categories = new Map< string, number >();
	const results: Array< { file: string; mode: string } & Comparison > = [];
	let missing = 0;
	let whole = 0;
	let files = 0;
	for ( const [ name, a, b ] of list ) {
		const left = readOutlines( a );
		const right = existsSync( b ) ? readOutlines( b ) : {};
		let compared = 0;
		let passed = 0;
		for ( const mode of Object.keys( left ) ) {
			if ( ! right[ mode ] ) {
				missing++;
				continue;
			}
			const result = compareOutlines( left[ mode ], right[ mode ] );
			compared++;
			passed += result.pass ? 1 : 0;
			totals[ mode ] ??= { pass: 0, compared: 0 };
			totals[ mode ].compared++;
			totals[ mode ].pass += result.pass ? 1 : 0;
			for ( const category of new Set(
				result.failures.map( ( f ) => f.category )
			) ) {
				const key = `${ mode }: ${ category }`;
				categories.set( key, ( categories.get( key ) ?? 0 ) + 1 );
			}
			results.push( { file: name, mode, ...result } );
		}
		files += compared ? 1 : 0;
		whole += compared && passed === compared ? 1 : 0;
	}
	const sorted = [ ...categories ].sort( ( x, y ) => y[ 1 ] - x[ 1 ] );
	if ( args.includes( '--json' ) ) {
		const summary = {
			files,
			passedInEveryMode: whole,
			modes: totals,
			missing,
			categories: Object.fromEntries( sorted ),
		};
		process.stdout.write(
			JSON.stringify(
				args.includes( '--summary' )
					? summary
					: { ...summary, results },
				null,
				'\t'
			) + '\n'
		);
	} else {
		if ( ! args.includes( '--summary' ) ) {
			for ( const { file, mode, pass, failures } of results ) {
				const kinds = [
					...new Set( failures.map( ( f ) => f.category ) ),
				];
				process.stdout.write(
					`${ pass ? 'pass' : 'FAIL' }  ${ file }  ${ mode }${
						kinds.length ? '  ' + kinds.join( ', ' ) : ''
					}\n`
				);
			}
		}
		for ( const [ mode, { pass, compared } ] of Object.entries( totals ) ) {
			process.stdout.write(
				`${ mode }: ${ pass } of ${ compared } pass\n`
			);
		}
		process.stdout.write(
			`files that pass in every mode: ${ whole } of ${ files }; outlines missing on one side: ${ missing }\n`
		);
		for ( const [ category, count ] of sorted ) {
			process.stdout.write( `${ count } files  ${ category }\n` );
		}
	}
	// Something missing is not a pass.
	return missing === 0 && files > 0 && whole === files ? 0 : 1;
}

if (
	process.argv[ 1 ] &&
	import.meta.url === pathToFileURL( process.argv[ 1 ] ).href
) {
	process.exitCode = main( process.argv.slice( 2 ) );
}
