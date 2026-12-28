/**
 * Numbers of lists. Word counts items itself, and lists that share a numbering
 * go on from each other. Here a list gets a number to start with, or a style of
 * numbers, of its own, while the others keep theirs.
 */
import { diff } from './diff.ts';
import { addTo } from './write-lists.ts';
import type { SourceIndex } from './read.ts';
import type { DocxDocument, Paragraph } from './types.ts';
import type { Leaf } from './write-leaves.ts';
import { applySplices, insertInto, rootOf } from './write-package.ts';
import type { Splice } from './write-package.ts';
import { Properties } from './write-props.ts';
import { plainText, quoted } from './write-verify.ts';
import { attr, child, childElements } from './xml.ts';
import type { XmlElement } from './xml.ts';

/** Styles of numbers in WordPress, with their names in Word. */
const FORMATS: Record< string, string > = {
	decimal: 'decimal',
	'1': 'decimal',
	'upper-alpha': 'upperLetter',
	A: 'upperLetter',
	'lower-alpha': 'lowerLetter',
	a: 'lowerLetter',
	'upper-roman': 'upperRoman',
	I: 'upperRoman',
	'lower-roman': 'lowerRoman',
	i: 'lowerRoman',
};

interface ItemList {
	/** Index of each item. */
	items: number[];
	/** Index after the last item, nested ones included. */
	end: number;
	list: NonNullable< Leaf[ 'format' ][ 'list' ] >;
	/** The number it starts with. */
	start: number;
}

function listsOf( leaves: Leaf[] ): ItemList[] {
	const lists = new Map< number, ItemList >();
	leaves.forEach( ( { format: { list } }, at ) => {
		if ( ! list ) {
			return;
		}
		const own = lists.get( list.id );
		if ( own ) {
			own.items.push( at );
		} else {
			lists.set( list.id, {
				items: [ at ],
				end: at,
				list,
				start: list.start ?? 1,
			} );
		}
	} );
	for ( const own of lists.values() ) {
		own.end = own.items[ own.items.length - 1 ] + 1;
		while (
			( leaves[ own.end ]?.format.list?.level ?? -1 ) > own.list.level
		) {
			own.end++;
		}
	}
	return [ ...lists.values() ].sort(
		( a, b ) => a.items[ 0 ] - b.items[ 0 ]
	);
}

/** Where a block is in a list. */
interface Membership {
	own: ItemList;
	isFirst: boolean;
}

/**
 * The lists each block of an import is in: a change can show it in two.
 * @param leaves
 */
function listsByKey( leaves: Leaf[] ): Map< string, Membership[] > {
	const map = new Map< string, Membership[] >();
	for ( const own of listsOf( leaves ) ) {
		own.items.forEach( ( at, i ) => {
			const { key } = leaves[ at ];
			if ( key !== undefined ) {
				addTo( map, key, { own, isFirst: ! i } );
			}
		} );
	}
	return map;
}

/** What to do to one list of the file. */
export interface Renumbering {
	/** Keys of its paragraphs, the first item before the others. */
	keys: string[];
	start: number;
	/** Whether it starts with that already. */
	isCounted: boolean;
	/** Its `w:numFmt`, when that is set. */
	format?: string;
}

interface Wish {
	own: ItemList;
	/** The number to start with, if that was set in the post. */
	start?: number;
	format?: string;
	isDone?: boolean;
	hasFailed?: boolean;
	/** The number the file gave it before any list was changed. */
	first?: number;
}

/** Finds which lists have to start with another number than the file gives. */
export class ListNumbering {
	private leaves: Leaf[];
	/** Keys of the blocks in the file as it was imported. */
	private keys: string[];
	private shown: ReturnType< typeof listsByKey >;
	private decided: ReturnType< typeof listsByKey >;
	private wishes: Wish[];
	private current?: Wish;

	/**
	 * @param leaves  The post. Its keys are those of the decided file.
	 * @param keys    The keys it had in the imported file.
	 * @param shown   The file as it was imported.
	 * @param decided The file with the decisions made in the post.
	 */
	constructor(
		leaves: Leaf[],
		keys: Array< string | undefined >,
		shown: Leaf[],
		decided: Leaf[]
	) {
		this.leaves = leaves;
		this.keys = keys.map( ( key ) => key ?? '' );
		this.shown = listsByKey( shown );
		this.decided = listsByKey( decided );
		this.wishes = listsOf( leaves )
			.filter( ( { list } ) => list.ordered )
			.map( ( own ) => ( {
				own,
				start: this.startSetFor( own ),
				format: FORMATS[ own.list.type ?? '' ],
			} ) );
	}

	/** Whether the post asks for anything the file may not have. */
	get isNeeded(): boolean {
		return this.wishes.some(
			( { start, format } ) => start !== undefined || format
		);
	}

	/**
	 * The start number of a list when someone set it. An import sets it too, for
	 * a list that goes on from another one, and proposes others: these are no
	 * edits.
	 * @param own
	 */
	private startSetFor( own: ItemList ): number | undefined {
		const keys = own.items.map( ( at ) => this.keys[ at ] );
		const key = keys.find( ( item ) => this.shown.has( item ) );
		if ( key === undefined ) {
			return own.start;
		}
		const before = this.shown
			.get( key )!
			.filter( ( { own: { list } } ) => list.ordered );
		if ( ! before.length ) {
			// It was a bulleted list.
			return own.list.start;
		}
		const isFirst = this.shown
			.get( keys[ 0 ] )
			?.some( ( item ) => item.isFirst );
		const isDerived =
			before.some(
				( { own: { list, start } } ) =>
					own.list.start === list.start ||
					( isFirst && own.start === start ) ||
					( ! own.list.after && own.start === list.after?.start )
			) ||
			this.decided
				.get(
					this.leaves[ own.items[ keys.indexOf( key ) ] ].key ?? ''
				)
				?.some(
					( item ) => item.isFirst && item.own.start === own.start
				);
		return isDerived ? undefined : own.start;
	}

	/**
	 * Where each block of the post is in the file.
	 * @param now
	 */
	private align( now: Leaf[] ): Map< number, number > {
		const textOf = ( { tokens, format }: Leaf ) =>
			`${ format.list ? 1 : 0 }${ plainText( tokens ) }`;
		return new Map( diff( this.leaves.map( textOf ), now.map( textOf ) ) );
	}

	/**
	 * The next list that is not as it has to be.
	 * @param now The file as it is.
	 * @return What to do, or undefined when all is as far as it can be.
	 */
	next( now: Leaf[] ): Renumbering | undefined {
		const places = this.align( now );
		const lists = new Map(
			listsOf( now ).map( ( own ) => [ own.items[ 0 ], own ] )
		);
		const fileList = ( { own }: Wish ) =>
			lists.get( places.get( own.items[ 0 ] ) ?? -1 );
		for ( const wish of this.wishes ) {
			wish.first ??= fileList( wish )?.start;
		}
		for ( const wish of this.wishes ) {
			const { own, format } = wish;
			const found = fileList( wish );
			const start = wish.start ?? wish.first;
			if (
				wish.hasFailed ||
				( ! found && ! wish.start && ! format ) ||
				( found?.start === start && ( ! format || wish.isDone ) )
			) {
				continue;
			}
			this.current = wish;
			if (
				wish.isDone ||
				( ! wish.start && this.isShownTwice( wish ) )
			) {
				// Two versions of one item cannot both have their number.
				this.fail();
				continue;
			}
			const keys: string[] = [];
			for ( let i = own.items[ 0 ]; i < own.end; i++ ) {
				const key = now[ places.get( i ) ?? -1 ]?.key;
				if ( key !== undefined ) {
					keys.push( key );
				}
			}
			if ( ! found?.list.ordered || start === undefined ) {
				this.fail();
				continue;
			}
			return {
				keys,
				start,
				format,
				isCounted: found.start === start,
			};
		}
		return undefined;
	}

	private isShownTwice( { own }: Wish ): boolean {
		const keyOf = ( { items }: ItemList ) => this.leaves[ items[ 0 ] ].key;
		return this.wishes.some(
			( other ) =>
				other.own !== own &&
				( other.start !== undefined || !! other.format ) &&
				keyOf( other.own ) !== undefined &&
				keyOf( other.own ) === keyOf( own )
		);
	}

	/**
	 * Whether the last thing to do was done.
	 * @param now
	 */
	isDone( now: Leaf[] ): boolean {
		const { own, start, first } = this.current!;
		const at = this.align( now ).get( own.items[ 0 ] );
		const found = listsOf( now ).find( ( { items } ) => items[ 0 ] === at );
		return found?.start === ( start ?? first );
	}

	/** The last thing to do is done, or needs no doing. */
	finish() {
		this.current!.isDone = true;
	}

	/** The last thing to do could not be done. */
	fail() {
		this.current!.hasFailed = true;
	}

	private nameOf( { own }: Wish ): string {
		return quoted( plainText( this.leaves[ own.items[ 0 ] ].tokens ) );
	}

	/**
	 * What the lists of the file do not show as the post does.
	 * @param now
	 */
	report( now: Leaf[] ): {
		/** Lists whose start number or style is not in the file. */
		unwritten: string[];
		/** Items with another number, as a sentence for each list. */
		others: string[];
	} {
		const unwritten = this.wishes
			.filter(
				( { start, format, hasFailed } ) =>
					hasFailed && ( start !== undefined || format )
			)
			.map( ( wish ) => this.nameOf( wish ) );
		const others: string[] = [];
		const places = this.align( now );
		const numbers = new Map< number, number >();
		for ( const { items, start, list } of listsOf( now ) ) {
			if ( list.ordered ) {
				items.forEach( ( at, i ) => numbers.set( at, start + i ) );
			}
		}
		const firsts = new Set(
			listsOf( now ).map( ( { items } ) => items[ 0 ] )
		);
		for ( const wish of this.wishes ) {
			const { own } = wish;
			if ( unwritten.includes( this.nameOf( wish ) ) ) {
				continue;
			}
			const other = own.items.findIndex( ( at, i ) => {
				const place = places.get( at ) ?? -1;
				const number = numbers.get( place );
				if ( number === undefined || number === own.start + i ) {
					return false;
				}
				const key = this.leaves[ at ].key ?? '';
				const decided = ( this.decided.get( key ) ?? [] ).filter(
					( item ) => item.isFirst
				);
				return i
					? // Two lists became one.
						firsts.has( place ) &&
							(
								this.shown.get( key ) ?? [ { isFirst: true } ]
							).some( ( item ) => item.isFirst )
					: // A decision has other lists follow, an edit does not.
						! decided.length ||
							decided.some(
								( item ) => item.own.start === own.start
							);
			} );
			if ( other >= 0 ) {
				const at = own.items[ other ];
				others.push(
					`${ quoted( plainText( this.leaves[ at ].tokens ) ) } is ${ numbers.get(
						places.get( at )!
					) } there and ${ own.start + other } here`
				);
			}
		}
		return { unwritten, others };
	}
}

/**
 * Every paragraph of a document with numbers, by key.
 * @param doc
 */
function numbersOf( doc: DocxDocument ) {
	const map = new Map<
		string,
		NonNullable< Paragraph[ 'format' ][ 'list' ] >
	>();
	for ( const block of doc.blocks ) {
		if ( block.type === 'paragraph' && block.format.list ) {
			map.set( block.key, block.format.list );
		}
	}
	return map;
}

const prefixOf = ( { name }: XmlElement ) =>
	name.slice( 0, name.indexOf( ':' ) + 1 );

const levelOf = ( element: XmlElement ) =>
	Number( attr( element, 'w:ilvl' ) ) || 0;

/**
 * The definition of a level with another style of numbers. It is no longer the
 * one a paragraph style leads to.
 * @param slice
 * @param level
 * @param format
 */
function withFormat(
	slice: ( element: XmlElement ) => string,
	level: XmlElement,
	format: string
): string {
	const p = prefixOf( level );
	const content = childElements( level ).map( ( item ) => {
		if ( item.tag === 'w:pStyle' ) {
			return '';
		}
		return item.tag === 'w:numFmt'
			? `<${ p }numFmt ${ p }val="${ format }"/>`
			: slice( item );
	} );
	return `<${ p }lvl ${ p }ilvl="${ levelOf( level ) }">${ content.join(
		''
	) }</${ p }lvl>`;
}

/**
 * A new `w:num` for the same definition as another one.
 * @param numbering      The numbering part.
 * @param numId          The other one.
 * @param at             Level of the list.
 * @param what
 * @param what.start
 * @param what.format
 * @param what.isCounted
 * @return Its id and the part, the old id when nothing has to change, or
 *         undefined when it cannot be done.
 */
function newNumber(
	numbering: string,
	numId: string,
	at: number,
	{ start, format, isCounted }: Renumbering
): { id: string; text: string } | undefined {
	const root = rootOf( numbering );
	const nums = childElements( root, 'w:num' );
	const num = nums.find( ( item ) => attr( item, 'w:numId' ) === numId );
	const abstractId = attr( child( num, 'w:abstractNumId' ), 'w:val' );
	const abstract = childElements( root, 'w:abstractNum' ).find(
		( item ) => attr( item, 'w:abstractNumId' ) === abstractId
	);
	if ( ! num || ! abstract ) {
		return undefined;
	}
	const slice = ( element: XmlElement ) =>
		numbering.slice( element.start, element.end );
	const overrides = childElements( num, 'w:lvlOverride' );
	const override = overrides.find(
		( item ) => levelOf( item ) === at && child( item, 'w:lvl' )
	);
	const own = child( override, 'w:lvl' );
	const shown =
		own ??
		childElements( abstract, 'w:lvl' ).find(
			( item ) => levelOf( item ) === at
		);
	const current = attr( child( shown, 'w:numFmt' ), 'w:val' );
	if ( format && ( ! shown || ! current ) ) {
		return undefined;
	}
	if ( format === current && isCounted ) {
		return { id: numId, text: numbering };
	}
	let level = own ? slice( own ) : '';
	if ( format && format !== current ) {
		level = withFormat( slice, shown!, format );
	}
	const p = prefixOf( root );
	const id = String(
		Math.max(
			...nums.map( ( item ) => Number( attr( item, 'w:numId' ) ) || 0 )
		) + 1
	);
	const levels = [
		...overrides
			.filter( ( item ) => levelOf( item ) !== at )
			.map( ( item ) => ( { at: levelOf( item ), xml: slice( item ) } ) ),
		{
			at,
			xml: `<${ p }lvlOverride ${ p }ilvl="${ at }"><${ p }startOverride ${ p }val="${ start }"/>${ level }</${ p }lvlOverride>`,
		},
	].sort( ( a, b ) => a.at - b.at );
	return {
		id,
		text: insertInto(
			numbering,
			root,
			root.children.indexOf( nums[ nums.length - 1 ] ) + 1,
			`<${ p }num ${ p }numId="${ id }"><${ p }abstractNumId ${ p }val="${ abstractId }"/>${ levels
				.map( ( { xml } ) => xml )
				.join( '' ) }</${ p }num>`
		),
	};
}

/**
 * Gives a list a numbering of its own, for the same definition: its looks stay,
 * and lists after it can go on from it.
 *
 * @param doc
 * @param index
 * @param what
 * @return The new parts by name, or undefined when it cannot be done.
 */
export function renumber(
	doc: DocxDocument,
	index: SourceIndex,
	what: Renumbering
): Record< string, string > | undefined {
	const { keys, start } = what;
	const part = index.partOf.numbering;
	const numbering = index.parts[ part ?? '' ]?.source;
	const numbers = numbersOf( doc );
	const list = numbers.get( keys[ 0 ] );
	// Word knows no other numbers.
	const isKnown = Number.isInteger( start ) && start >= 0 && start <= 32767;
	const fresh =
		numbering && list && isKnown
			? newNumber( numbering, list.numId, list.level, what )
			: undefined;
	if ( ! fresh || ! list ) {
		return undefined;
	}
	if ( fresh.id === list.numId ) {
		return {};
	}
	const { source, root } = index.parts[ index.documentPart ];
	const splices: Splice[] = [];
	const elements: Array< [ XmlElement, number ] > = [];
	for ( const key of keys ) {
		const own = numbers.get( key );
		if ( own?.numId !== list.numId ) {
			continue;
		}
		const element = index.nodes.get( key );
		if (
			element?.tag !== 'w:p' ||
			element.src !== source ||
			element.innerEnd === element.end
		) {
			return undefined;
		}
		// Joined paragraphs that say so are in the list too.
		const others = ( index.joined.get( key ) ?? [] ).filter(
			( item ) =>
				item !== element &&
				attr(
					child(
						child( child( item, 'w:pPr' ), 'w:numPr' ),
						'w:numId'
					),
					'w:val'
				) === list.numId
		);
		for ( const item of [ element, ...others ] ) {
			elements.push( [ item, own.level ] );
		}
	}
	const prefix = prefixOf( root );
	for ( const [ item, level ] of elements ) {
		const pPr = child( item, 'w:pPr' );
		const numPr = new Properties( 'numPr', prefix, child( pPr, 'w:numPr' ) )
			.setValue( 'ilvl', { val: String( level ) } )
			.setValue( 'numId', { val: fresh.id } );
		splices.push( {
			start: pPr?.start ?? item.innerStart,
			end: pPr?.end ?? item.innerStart,
			text: new Properties( 'pPr', prefix, pPr )
				.set( 'numPr', numPr.toString() )
				.toString(),
		} );
	}
	return {
		[ part ]: fresh.text,
		[ index.documentPart ]: applySplices( source, splices ),
	};
}
