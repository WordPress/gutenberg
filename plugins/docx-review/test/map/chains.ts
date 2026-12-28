/**
 * Random chains of neighbouring paragraphs with tracked marks, and what Word
 * makes of them when only some of the changes are decided.
 */
import type {
	Change,
	ChangeKind,
	DocBlock,
	DocxDocument,
	Inline,
	Paragraph,
	ParagraphFormat,
	WordPressImport,
} from '../../src/core/types.ts';
import { change, doc, paragraph, table, text } from './fixtures.ts';

export type Decision = 'accept' | 'reject';
export type Decisions = Record< string, Decision >;

const AUTHORS = [ 'Ann', 'Bob', 'Cid' ];

/**
 * A repeatable source of numbers from 0 up to the given one.
 *
 * @param seed
 */
export function randomFrom( seed: number ) {
	let state = ( ( seed + 1 ) * 48271 ) % 2147483647;
	return ( below: number ): number => {
		state = ( state * 48271 ) % 2147483647;
		return Math.floor( ( state / 2147483647 ) * below );
	};
}

/**
 * Three to six neighbouring paragraphs. Each mark is inserted, deleted, both
 * or neither, by one of three people, with changes in the text and to the
 * format, among paragraphs, headings and list items.
 *
 * @param seed The same seed gives the same document.
 */
export function chainOf( seed: number ): DocxDocument {
	const random = randomFrom( seed );
	const changes: Change[] = [];
	let previous: string[] = [];
	const add = ( kind: ChangeKind, author = AUTHORS[ random( 3 ) ] ) => {
		// One change can go on into the next text, also in a new paragraph.
		const same = previous.find( ( id ) =>
			changes.some( ( known ) => known.id === id && known.kind === kind )
		);
		if ( same && random( 3 ) === 0 ) {
			return same;
		}
		const id = `r${ changes.length + 1 }`;
		changes.push(
			change( id, kind, author, {
				date: `2026-01-0${ 1 + random( 2 ) }T00:00:00Z`,
			} )
		);
		return id;
	};
	const style = random( 4 );
	const formatOf = (): ParagraphFormat => {
		const kind = style === 3 ? random( 3 ) : style;
		if ( kind === 1 ) {
			return {
				list: { ordered: false, level: random( 3 ), numId: '1' },
			};
		}
		return kind === 2 && random( 2 ) ? { heading: 2 + random( 2 ) } : {};
	};
	const blocks: DocBlock[] = [ paragraph( [ 'before' ] ) ];
	const count = 3 + random( 4 );
	// Now and then nothing follows that the last paragraph could join.
	const end = random( 8 );
	for ( let at = 0; at < count; at++ ) {
		const kind = at === count - 1 && end > 1 ? 0 : random( 6 );
		const above = previous;
		previous = [];
		let mark: string[] = [];
		if ( kind === 1 || kind === 2 ) {
			mark = [ add( 'insert' ) ];
		} else if ( kind === 3 || kind === 4 ) {
			mark = [ add( 'delete' ) ];
		} else if ( kind === 5 ) {
			mark = [ add( 'insert' ), add( 'delete' ) ];
		}
		previous = above;
		const inlines: Inline[] = [];
		const pieces = random( 4 );
		// Often the whole paragraph goes with its mark.
		const isWhole = mark.length > 0 && random( 3 ) === 0;
		for ( let piece = 0; piece < pieces; piece++ ) {
			let ids: string[] = [];
			switch ( isWhole ? 1 : random( 6 ) ) {
				case 1:
					ids = mark;
					break;
				case 2:
					ids = [ add( 'insert' ) ];
					break;
				case 3:
					ids = [ add( 'delete' ) ];
					break;
				case 4:
					ids = random( 3 )
						? []
						: [ add( 'insert' ), add( 'delete' ) ];
			}
			inlines.push( text( `${ at }${ 'abcd'[ piece ] } `, ids ) );
			previous = ids;
		}
		previous = mark;
		const [ format, before ] = [ formatOf(), formatOf() ];
		blocks.push(
			paragraph( inlines, {
				mark,
				format,
				...( random( 6 ) === 0 &&
					JSON.stringify( before ) !== JSON.stringify( format ) && {
						formatChange: {
							change: add( 'paragraph-format' ),
							before,
						},
					} ),
			} )
		);
	}
	if ( end !== 0 ) {
		blocks.push(
			end === 1
				? table( [ { cells: [ 'after' ] } ] )
				: paragraph( [ 'after' ] )
		);
	}
	return doc( blocks, changes );
}

const INSERTIONS = new Set< ChangeKind >( [ 'insert', 'move-to' ] );
const DELETIONS = new Set< ChangeKind >( [ 'delete', 'move-from' ] );

/**
 * Decides changes in the document itself, each on its own, as Word does.
 *
 * @param source
 * @param decisions By change ID.
 */
export function decideInWord(
	source: DocxDocument,
	decisions: Decisions
): DocxDocument {
	const isGone = ( ids: string[] ) =>
		ids.some( ( id ) =>
			( decisions[ id ] === 'accept' ? DELETIONS : INSERTIONS ).has(
				decisions[ id ] ? source.changes[ id ].kind : 'format'
			)
		);
	const open = ( ids: string[] ) => ids.filter( ( id ) => ! decisions[ id ] );
	const blocks: DocBlock[] = [];
	// What is left of paragraphs without their mark joins the next one.
	let joined: Paragraph | undefined;
	// With none to join, it stays, and so does an empty one that the text of
	// an open mark above may still join.
	const close = () => {
		const above = blocks[ blocks.length - 1 ];
		if (
			joined &&
			( joined.inlines.length ||
				( above?.type === 'paragraph' && above.markChanges.length ) )
		) {
			blocks.push( { ...joined, markChanges: [] } );
		}
		joined = undefined;
	};
	for ( const block of source.blocks ) {
		if ( block.type !== 'paragraph' ) {
			close();
			blocks.push( block );
			continue;
		}
		const next: Paragraph = {
			...block,
			inlines: [
				...( joined?.inlines ?? [] ),
				...block.inlines
					.filter( ( { changes } ) => ! isGone( changes ) )
					.map( ( inline ) => ( {
						...inline,
						changes: open( inline.changes ),
					} ) ),
			],
			markChanges: open( block.markChanges ),
		};
		joined = undefined;
		const { formatChange } = block;
		if ( formatChange && decisions[ formatChange.change ] ) {
			delete next.formatChange;
			if ( decisions[ formatChange.change ] === 'reject' ) {
				next.format = formatChange.before;
			}
		}
		if ( isGone( block.markChanges ) ) {
			joined = next;
		} else {
			blocks.push( next );
		}
	}
	close();
	return {
		...source,
		blocks,
		changes: Object.fromEntries(
			Object.entries( source.changes ).filter(
				( [ id ] ) => ! decisions[ id ]
			)
		),
	};
}

/**
 * The suggestions of an import that are always decided together, each set with
 * the changes in Word it stands for.
 *
 * @param imported
 */
export function decisionsIn(
	imported: WordPressImport
): Array< { notes: number[]; changes: string[] } > {
	const sets: Array< { notes: Set< number >; keys: Set< string > } > = [];
	for ( const { id, kind, payload, word } of imported.notes ) {
		if ( kind !== 'suggestion' ) {
			continue;
		}
		const group = payload?.operations.find( ( { groupId } ) => groupId );
		const keys = [
			...( word.changeIds ?? [] ).map( ( key ) => `id ${ key }` ),
			...( group ? [ `group ${ group.groupId }` ] : [] ),
			...( payload?.copyOf ? [ `copy ${ payload.copyOf }` ] : [] ),
		];
		const own = {
			notes: new Set( [ id ] ),
			keys: new Set( keys ),
		};
		for ( let at = sets.length - 1; at >= 0; at-- ) {
			if ( keys.some( ( key ) => sets[ at ].keys.has( key ) ) ) {
				const [ set ] = sets.splice( at, 1 );
				set.notes.forEach( ( note ) => own.notes.add( note ) );
				set.keys.forEach( ( key ) => own.keys.add( key ) );
			}
		}
		sets.push( own );
	}
	return sets.map( ( { notes, keys } ) => ( {
		notes: [ ...notes ],
		changes: [ ...keys ]
			.filter( ( key ) => key.startsWith( 'id ' ) )
			.map( ( key ) => key.slice( 3 ) ),
	} ) );
}

/**
 * Such a chain in one numbered list that goes on after it, twice.
 *
 * @param seed The same seed gives the same document.
 */
export function numberedChainOf( seed: number ): DocxDocument {
	const source = chainOf( seed );
	const item = ( name: string ) =>
		paragraph( [ name ], {
			format: { list: { ordered: true, level: 0, numId: '1' } },
		} );
	const blocks: DocBlock[] = [ item( 'first' ), ...source.blocks ];
	for ( const block of blocks ) {
		if ( block.type === 'paragraph' ) {
			for ( const { list } of [
				block.format,
				block.formatChange?.before ?? {},
			] ) {
				if ( list ) {
					list.ordered = true;
				}
			}
		}
	}
	blocks.push(
		paragraph( [ 'between' ] ),
		item( 'next' ),
		item( 'last' ),
		paragraph( [ 'below' ] ),
		item( 'end' )
	);
	const counted = { ...source, blocks };
	// The reader counts all but the items with a removed paragraph mark.
	numbersIn( counted, ( { markChanges } ) =>
		markChanges.every(
			( id ) => ! DELETIONS.has( source.changes[ id ].kind )
		)
	).forEach( ( number, { format } ) => ( format.list!.start = number ) );
	return counted;
}

/**
 * Counts the items of a document with one numbered list, as Word does.
 *
 * @param source
 * @param source.blocks
 * @param isCounted
 */
export function numbersIn(
	{ blocks }: DocxDocument,
	isCounted: ( block: Paragraph ) => boolean = () => true
): Map< Paragraph, number > {
	const result = new Map< Paragraph, number >();
	const numbers: number[] = [];
	for ( const block of blocks ) {
		if (
			block.type === 'paragraph' &&
			block.format.list?.ordered &&
			isCounted( block )
		) {
			const { level } = block.format.list;
			numbers[ level ] = ( numbers[ level ] ?? 0 ) + 1;
			numbers.length = level + 1;
			result.set( block, numbers[ level ] );
		}
	}
	return result;
}

/**
 * A table cell with paragraphs of several authors around a nested table, each
 * paragraph there in both states or added or removed as a whole.
 *
 * @param seed
 */
export function cellOf( seed: number ): DocxDocument {
	const random = randomFrom( seed );
	const changes: Change[] = [];
	const count = 2 + random( 4 );
	const nestedAt = random( 2 ) ? random( count ) : -1;
	const blocks: DocBlock[] = [];
	for ( let at = 0; at < count; at++ ) {
		if ( at === nestedAt ) {
			blocks.push( table( [ { cells: [ 'n1', 'n2' ] } ] ) );
		}
		const kind = random( 4 );
		if ( ! kind ) {
			blocks.push( paragraph( [ `p${ at }` ] ) );
			continue;
		}
		const id = `r${ at }`;
		changes.push(
			change(
				id,
				kind === 1 ? 'insert' : 'delete',
				AUTHORS[ at % AUTHORS.length ]
			)
		);
		blocks.push(
			paragraph( [ text( `p${ at }`, [ id ] ) ], { mark: [ id ] } )
		);
	}
	const outer = table( [ { cells: [ 'x' ] } ] );
	outer.rows[ 0 ].cells[ 0 ].blocks = blocks;
	return doc( [ outer ], changes );
}
