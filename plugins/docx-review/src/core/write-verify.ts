/** Compares a written file with the post: what differs is reported. */
import { sourcedAttributes, textAlignOf } from './blocks.ts';
import type { TableRowAttributes } from './blocks.ts';
import { diff } from './diff.ts';
import {
	attributeOf,
	formatOf,
	hasClass,
	PLACEHOLDER,
	suggestionOf,
} from './html.ts';
import type { WordPressImport } from './types.ts';
import { flatten, withoutFormats } from './write-leaves.ts';
import type { Leaf } from './write-leaves.ts';
import { noteKey, startsPicture, tokensOf } from './write-runs.ts';
import type { Token } from './write-runs.ts';
import { SCOPE } from './write-tables.ts';

type Side = 'accept' | 'reject';

interface Footnotes {
	[ id: string ]: string;
}

const isIn = ( side: Side, kinds: Array< string | undefined > ) =>
	! kinds.includes( side === 'accept' ? 'del' : 'add' );

/**
 * Formats are equal whatever the order of the elements.
 * @param marks
 * @param isBold Whether all of the text is bold anyway.
 */
const keyOfFormat = ( marks: Token[ 'marks' ], isBold: boolean ) =>
	JSON.stringify(
		Object.entries( formatOf( marks ) )
			.filter( ( [ name ] ) => ! isBold || name !== 'bold' )
			.sort()
	);

/**
 * Whether a suggestion on a row or cell stays when all are decided.
 * @param side
 * @param scope
 * @param tokens
 */
const isScopedIn = ( side: Side, scope: string, tokens: Token[] ) =>
	isIn(
		side,
		tokens
			.flatMap( ( { marks } ) => marks )
			.filter( ( mark ) => attributeOf( mark, SCOPE ) === scope )
			.map( ( mark ) => suggestionOf( mark )?.kind )
	);

function textIn(
	side: Side,
	tokens: Token[],
	footnotes: Footnotes,
	isBold = false
): string {
	let text = '';
	let format = '';
	let previous: Token | undefined;
	for ( const token of tokens ) {
		const { text: character, marks, object } = token;
		if (
			! isIn(
				side,
				marks.map( ( mark ) => suggestionOf( mark )?.kind )
			)
		) {
			continue;
		}
		// A picture from another site comes back as a label.
		if ( startsPicture( token, previous ) ) {
			text += '[image]';
		}
		previous = token;
		if ( marks.some( ( mark ) => hasClass( mark, PLACEHOLDER ) ) ) {
			continue;
		}
		const note = object?.attrs.find( ( [ name ] ) => name === 'data-fn' );
		// A formatting change shows the new format; compared as such.
		const next = object ? '' : keyOfFormat( marks, isBold );
		if ( next !== format && ! object && /\S/.test( character ) ) {
			text += next === '[]' ? '\u0001' : `\u0001${ next }\u0002`;
			format = next;
		}
		if ( note ) {
			const body = tokensOf( footnotes[ note[ 1 ] ] ?? '' );
			text += `[note ${ textIn( side, body, {} ).trim() }]`;
		} else if ( object ) {
			text += '[image]';
		} else {
			// A tab comes back as a space.
			text += /[\u00a0\t]/.test( character ) ? ' ' : character;
		}
	}
	return text
		.replace( /^\u0001(?=[^[])/, '' )
		.replace( /\u200b/g, '' )
		.replace( / +/g, ' ' )
		.trim();
}

const BLANK = 'blank';

const withoutBlanks = ( text: string ) =>
	text
		.trim()
		.replace( /\s*\n\s*/g, '\n' )
		.replace( /^\u0001(?=[^[])/, '' );

interface Line {
	text: string;
	/** The same without the blank lines in table cells. */
	filled: string;
	/** Its words, to call it by. */
	name: string;
	/** Which leaf it is. */
	place: number;
}

/**
 * What a post is, with all its suggestions accepted or rejected.
 * @param leaves
 * @param side
 * @param footnotes
 * @param boldHeadings
 */
function describe(
	leaves: Leaf[],
	side: Side,
	footnotes: Footnotes,
	boldHeadings: Set< number >
): Line[] {
	const result: Line[] = [];
	for ( const [ place, leaf ] of leaves.entries() ) {
		const lines = {
			push: ( text: string, name = '', filled = text ) =>
				result.push( { text, name, place, filled } ),
		};
		const structural = leaf.markers.map(
			( { type } ) =>
				( {
					'pending-insert': 'add',
					'pending-remove': 'del',
				} )[ type as string ]
		);
		if ( ! isIn( side, structural ) ) {
			continue;
		}
		const after = Object.assign(
			{},
			...leaf.markers
				.filter( ( { type } ) => type === 'pending-attributes' )
				.map( ( marker ) => ( side === 'accept' ? marker.after : {} ) )
		);
		if ( leaf.kind === 'table' ) {
			const sections = { ...sourcedAttributes( leaf.block ), ...after };
			const rows = [
				...( sections.head ?? [] ),
				...( sections.body ?? [] ),
				...( sections.foot ?? [] ),
			];
			const text = rows.flatMap( ( { cells }: TableRowAttributes ) => {
				const texts = cells.map( ( { content } ) =>
					tokensOf( content )
				);
				// A row or cell with text that stays does not go.
				const left = cells.flatMap( ( cell, i ) => {
					const words = textIn( side, texts[ i ], footnotes );
					return words || isScopedIn( side, 'cell', texts[ i ] )
						? [
								[
									words,
									Number( cell.colspan ?? 1 ),
									Number( cell.rowspan ?? 1 ),
								],
							]
						: [];
				} );
				return ( left.length || ! cells.length ) &&
					( left.some( ( [ words ] ) => words ) ||
						isScopedIn( side, 'row', texts.flat() ) )
					? [ left ]
					: [];
			} );
			if ( text.length ) {
				lines.push(
					`table ${ JSON.stringify( text ) }`,
					text.flat().find( ( [ cell ] ) => cell )?.[ 0 ] as string,
					`table ${ JSON.stringify(
						text.map( ( row ) =>
							row.map( ( [ cell, ...spans ] ) => [
								withoutBlanks( String( cell ) ),
								...spans,
							] )
						)
					) }`
				);
			}
			continue;
		}
		const { format } = leaf;
		const heading =
			after.level === undefined
				? format.heading
				: ( after.level ?? ( format.heading && 2 ) );
		const text = textIn(
			side,
			leaf.tokens,
			footnotes,
			boldHeadings.has( heading ?? 0 )
		);
		const align =
			after.style === undefined
				? format.align
				: ( textAlignOf( { style: after.style } ) ?? undefined );
		if ( leaf.kind === 'line' || leaf.kind === 'page' ) {
			// A new line is the border of an empty paragraph.
			lines.push(
				leaf.kind === 'line' && ! leaf.key ? BLANK : leaf.kind
			);
			continue;
		}
		if ( ! text ) {
			if ( leaf.kind === 'text' ) {
				lines.push( BLANK );
			}
			continue;
		}
		const lineOf = ( words: string ) =>
			JSON.stringify( [
				heading ?? 0,
				format.list ? [ format.list.ordered, format.list.level ] : 0,
				// Text without alignment is on the left.
				format.list || align === 'left' ? '' : ( align ?? '' ),
				words,
			] );
		lines.push(
			lineOf( text ),
			text,
			// A footnote can hold a table too.
			lineOf( text.includes( '[note ' ) ? withoutBlanks( text ) : text )
		);
	}
	return result;
}

export const plainText = ( tokens: Token[] ) =>
	tokens
		.map( ( { text } ) => text )
		.join( '' )
		.trim();

const withoutFormat = ( tokens: Token[] ) =>
	tokens.map( ( token ) => ( {
		...token,
		marks: token.marks.filter(
			( mark ) => suggestionOf( mark ) || hasClass( mark, PLACEHOLDER )
		),
	} ) );

/**
 * How to call a paragraph in a notice.
 * @param name
 */
export function quoted( name: string ): string {
	const words = name
		.replace( /\u0001(?:[^\u0002]*\u0002)?/g, '' )
		.replace( /\s+/g, ' ' )
		.trim();
	return `“${ words.length > 40 ? `${ words.slice( 0, 40 ).trim() }…` : words }”`;
}

export interface Difference {
	code: string;
	message: string;
	count: number;
	detail: string;
	/** Leaves of the post at or next to a difference. */
	places: number[];
}

/**
 * Losses of an export, by comparing the post with an import of the file.
 * @param leaves
 * @param footnotes
 * @param written
 * @param unseen    Notes of formatting the post did not show.
 * @param bold      Levels of headings the file has a bold style for: bold text
 *                  in them looks like the rest.
 */
export function compareExport(
	leaves: Leaf[],
	footnotes: Array< { id: string; content: string } >,
	written: WordPressImport,
	unseen: Set< number > = new Set(),
	bold: Set< number > = new Set()
): Difference[] {
	const contents = ( list: typeof footnotes ): Footnotes => {
		const map: Footnotes = {};
		for ( const { id, content } of list ) {
			map[ id ] = content;
			map[ noteKey( id ) ] ??= content;
		}
		return map;
	};
	const now = withoutFormats( flatten( written.content ).leaves, unseen );
	const styled = new Set(
		leaves
			.filter( ( { format } ) => format.quote || format.caption )
			.map( ( leaf ) => plainText( leaf.tokens ) )
	);
	// The style of a quote or caption has formatting of its own.
	const withoutStyle = ( list: Leaf[] ) =>
		list.map( ( leaf ) =>
			styled.has( plainText( leaf.tokens ) )
				? { ...leaf, tokens: withoutFormat( leaf.tokens ) }
				: leaf
		);
	const sides = ( [ 'accept', 'reject' ] as const ).map( ( side ) => ( {
		side,
		wanted: describe(
			withoutStyle( leaves ),
			side,
			contents( footnotes ),
			bold
		),
		got: describe(
			withoutStyle( now ),
			side,
			contents( written.footnotes ),
			bold
		),
	} ) );
	const compare = ( withBlanks: boolean ) => {
		const isShown = ( line: Line ) => withBlanks || line.text !== BLANK;
		const textOf = ( line: Line ) =>
			withBlanks ? line.text : line.filled;
		const places = new Set< number >();
		const names = new Set< string >();
		let count = 0;
		let detail = '';
		for ( const { side, ...lines } of sides ) {
			const wanted = lines.wanted.filter( isShown );
			const got = lines.got.filter( isShown );
			if (
				! wanted.length &&
				got.length === 1 &&
				got[ 0 ].text === BLANK
			) {
				// A document without text still has a paragraph.
				continue;
			}
			const matched = diff( wanted.map( textOf ), got.map( textOf ) );
			const missing: Line[] = [];
			const added: Line[] = [];
			let [ x, y ] = [ 0, 0 ];
			for ( const [ i, j ] of [
				...matched,
				[ wanted.length, got.length ],
			] ) {
				if ( i > x || j > y ) {
					missing.push( ...wanted.slice( x, i ) );
					added.push( ...got.slice( y, j ) );
					for (
						let at = Math.max( 0, x - 1 );
						at <= i && at < wanted.length;
						at++
					) {
						places.add( wanted[ at ].place );
					}
					const named =
						[ ...wanted.slice( x, i ), ...got.slice( y, j ) ].find(
							( { name } ) => name
						) ??
						wanted.slice( 0, x ).findLast( ( { name } ) => name ) ??
						wanted.slice( i ).find( ( { name } ) => name );
					if ( named ) {
						names.add( quoted( named.name ) );
					}
				}
				x = i + 1;
				y = j + 1;
			}
			if ( Math.max( missing.length, added.length ) > count ) {
				count = Math.max( missing.length, added.length );
				const list = ( items: Line[] ) =>
					items.slice( 0, 3 ).map( ( { text } ) => text );
				detail = `${ side }\n- ${ list( missing ).join(
					'\n- '
				) }\n+ ${ list( added ).join( '\n+ ' ) }`;
			}
		}
		return { count, detail, places: [ ...places ], names: [ ...names ] };
	};
	const nameAll = ( names: string[] ) =>
		names.length > 5
			? `${ names.slice( 0, 5 ).join( ', ' ) } and ${
					names.length - 5
				} more`
			: names.join( ', ' );
	const { names, ...text } = compare( false );
	if ( text.count ) {
		return [
			{
				...text,
				code: 'export-differs',
				message: `Some text is in another place or looks different in the Word file than in the post. Check these paragraphs before you share the file: ${ nameAll(
					names
				) }.`,
			},
		];
	}
	const { names: near, ...blank } = compare( true );
	return blank.count
		? [
				{
					...blank,
					code: 'blank-paragraph',
					message: `The Word file has more or fewer blank paragraphs than the post${
						near.length ? ` near ${ nameAll( near ) }` : ''
					}.`,
				},
			]
		: [];
}
