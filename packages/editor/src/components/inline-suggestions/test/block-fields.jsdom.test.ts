/**
 * Suggestions in a table: text in cells, and whole rows and cells.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RichTextData } from '@wordpress/rich-text';
import {
	findSuggestionFields,
	findSuggestionTextInBlock,
	resolveSuggestionInBlock,
	suggestionIdsInValue,
	suggestionRelationsInBlock,
	suggestionsEmptiedInBlock,
} from '../block-fields';
import {
	registerSuggestionFormat,
	unregisterSuggestionFormats,
} from '../format';
import { stripSuggestionMarkers } from '../strip-markers';

const ZWSP = '\u200B';

type Kind = 'add' | 'del';
const mark = ( kind: Kind, id: number, inner: string, scope?: string ) =>
	`<mark data-suggestion-id="${ id }" data-suggestion-type="${ kind }" data-author="${ id }"${
		scope ? ` data-suggestion-scope="${ scope }"` : ''
	} class="wp-suggestion-${ kind }">${ inner }</mark>`;
const row = ( kind: Kind, id: number, inner: string ) =>
	mark( kind, id, inner, 'row' );
const cell = ( kind: Kind, id: number, inner: string ) =>
	mark( kind, id, inner, 'cell' );

const rows = ( ...lines: string[][] ) =>
	lines.map( ( cells ) => ( {
		cells: cells.map( ( html ) => ( {
			tag: 'td',
			content: RichTextData.fromHTMLString( html ),
		} ) ),
	} ) );
const table = ( body: string[][], more: Record< string, any > = {} ) => ( {
	hasFixedLayout: true,
	head: [],
	body: rows( ...body ),
	foot: [],
	...more,
} );
const read = ( section: any[] ) =>
	section.map( ( { cells } ) =>
		cells.map( ( { content }: any ) => content.toHTMLString() )
	);

function decide(
	attributes: Record< string, any >,
	id: number,
	suggestionType: Kind | 'replace',
	decision: 'accept' | 'reject'
) {
	const result = resolveSuggestionInBlock( attributes, {
		id,
		suggestionType,
		decision,
	} );
	return { ...result, next: { ...attributes, ...result.attributes } };
}

describe( 'suggestions in the fields of a block', () => {
	beforeAll( () => registerSuggestionFormat() );
	afterAll( () => unregisterSuggestionFormats() );

	it( 'keep a cell whose own addition is rejected while it holds the text of another', () => {
		const start = table( [
			[
				`${ row( 'add', 1, 'a' ) }z`,
				row( 'add', 1, `b${ cell( 'add', 2, 'c' ) }` ),
			],
		] );
		const cellFirst = decide(
			decide( start, 2, 'add', 'reject' ).next,
			1,
			'add',
			'reject'
		).next;
		// Nothing says any more that the cell was proposed.
		expect( read( cellFirst.body ) ).toEqual( [ [ 'z', '' ] ] );
		const rowFirst = decide(
			decide( start, 1, 'add', 'reject' ).next,
			2,
			'add',
			'reject'
		).next;
		expect( read( rowFirst.body ) ).toEqual( [ [ 'z' ] ] );
	} );

	describe( 'text in cells', () => {
		const attributes = () =>
			table( [
				[ `10${ mark( 'add', 1, '%' ) }`, mark( 'del', 2, 'old' ) ],
				[ 'x', mark( 'del', 3, 'a' ) + mark( 'add', 3, 'b' ) ],
			] );

		it( 'are found by id at their path', () => {
			expect( suggestionIdsInValue( attributes().body ) ).toEqual( [
				'1',
				'2',
				'3',
			] );
			expect( findSuggestionFields( attributes(), 3 ) ).toEqual( [
				'body.1.cells.1.content',
			] );
			expect( findSuggestionTextInBlock( attributes(), 3, 'add' ) ).toBe(
				'b'
			);
		} );

		it( 'are decided one by one, leaving the others', () => {
			const { next, isBlockEmptied, effect } = decide(
				attributes(),
				2,
				'del',
				'accept'
			);
			expect( read( next.body ) ).toEqual( [
				[ `10${ mark( 'add', 1, '%' ) }`, '' ],
				[ 'x', mark( 'del', 3, 'a' ) + mark( 'add', 3, 'b' ) ],
			] );
			expect( isBlockEmptied ).toBe( false );
			expect( effect.affected.size ).toBe( 0 );
			expect(
				read( decide( next, 3, 'replace', 'reject' ).next.body )[ 1 ]
			).toEqual( [ 'x', 'a' ] );
		} );

		it( 'decide every cell one id marks', () => {
			const { next } = decide(
				table( [
					[ `a${ mark( 'add', 1, 'b' ) }` ],
					[ `c${ mark( 'add', 1, 'd' ) }` ],
				] ),
				1,
				'add',
				'reject'
			);
			expect( read( next.body ) ).toEqual( [ [ 'a' ], [ 'c' ] ] );
		} );

		it( 'keep a row whose text is all removed', () => {
			const { next } = decide(
				table( [ [ mark( 'add', 1, 'b' ) ] ] ),
				1,
				'add',
				'reject'
			);
			expect( read( next.body ) ).toEqual( [ [ '' ] ] );
		} );
	} );

	describe( 'a proposed row', () => {
		const added = () =>
			table( [
				[ 'a', 'b' ],
				[ row( 'add', 1, 'c' ), row( 'add', 1, 'd' ) ],
				[ row( 'del', 2, 'e' ), '' ],
			] );

		it.each( [
			[
				1,
				'add',
				'accept',
				[
					[ 'a', 'b' ],
					[ 'c', 'd' ],
				],
			],
			[ 1, 'add', 'reject', [ [ 'a', 'b' ] ] ],
			[
				2,
				'del',
				'reject',
				[
					[ 'a', 'b' ],
					[ 'e', '' ],
				],
			],
			[ 2, 'del', 'accept', [ [ 'a', 'b' ] ] ],
		] as const )( '%i: %s, %s', ( id, kind, decision, expected ) => {
			const other = id === 1 ? 2 : 1;
			const first = decide( added(), id, kind, decision );
			expect( first.effect.affected.size ).toBe( 0 );
			const { next } = first;
			// The other row's suggestion is still there, and decides alone.
			expect( suggestionIdsInValue( next.body ) ).toEqual( [
				String( other ),
			] );
			const rest = read( next.body ).filter(
				( cells: string[] ) => ! cells[ 0 ].includes( 'mark' )
			);
			expect( rest ).toEqual( expected );
		} );

		it( 'gives the same rows whichever is decided first', () => {
			for ( const one of [ 'accept', 'reject' ] as const ) {
				for ( const two of [ 'accept', 'reject' ] as const ) {
					const ab = decide(
						decide( added(), 1, 'add', one ).next,
						2,
						'del',
						two
					);
					const ba = decide(
						decide( added(), 2, 'del', two ).next,
						1,
						'add',
						one
					);
					expect( read( ab.next.body ) ).toEqual(
						read( ba.next.body )
					);
				}
			}
		} );

		it( 'stays when it holds text or an image outside the markers', () => {
			for ( const more of [
				'typed later',
				'<img src="https://example.org/x.png" alt="">',
				mark( 'add', 7, 'by someone else' ),
			] ) {
				const { next } = decide(
					table( [
						[ 'a', 'b' ],
						[ row( 'add', 1, 'c' ), more ],
					] ),
					1,
					'add',
					'reject'
				);
				expect( next.body ).toHaveLength( 2 );
				expect( next.body[ 1 ].cells[ 0 ].content.text ).toBe( '' );
				expect(
					next.body[ 1 ].cells[ 1 ].content.toHTMLString()
				).toContain( more.slice( 0, 12 ) );
			}
		} );

		it( 'goes when only blank cells are outside the markers', () => {
			const { next } = decide(
				table( [
					[ 'a', 'b' ],
					[ row( 'add', 1, 'c' ), ' ' ],
				] ),
				1,
				'add',
				'reject'
			);
			expect( read( next.body ) ).toEqual( [ [ 'a', 'b' ] ] );
		} );

		it( 'takes what is suggested inside it along', () => {
			const attributes = table( [
				[ 'a' ],
				[ row( 'add', 1, `c${ mark( 'del', 2, 'd' ) }` ) ],
			] );
			const { effect, next } = decide( attributes, 1, 'add', 'reject' );
			expect( read( next.body ) ).toEqual( [ [ 'a' ] ] );
			expect( [ ...effect.affected ] ).toEqual( [ [ '2', 'emptied' ] ] );
			expect(
				suggestionsEmptiedInBlock( attributes, {
					id: 1,
					suggestionType: 'add',
					decision: 'reject',
				} )
			).toEqual( [ '2' ] );
			expect(
				suggestionRelationsInBlock( attributes, 2 ).parents.map(
					( { id } ) => id
				)
			).toEqual( [ '1' ] );
		} );

		it( 'added by one author and deleted by another ends the same way in either order', () => {
			const attributes = table( [
				[ 'a' ],
				[ row( 'add', 1, row( 'del', 2, 'c' ) ) ],
			] );
			const kept = decide( attributes, 1, 'add', 'accept' ).next;
			expect( read( kept.body )[ 1 ] ).toEqual( [
				row( 'del', 2, 'c' ),
			] );
			expect(
				read( decide( kept, 2, 'del', 'accept' ).next.body )
			).toEqual( [ [ 'a' ] ] );
			expect(
				read( decide( attributes, 2, 'del', 'accept' ).next.body )
			).toEqual( [ [ 'a' ] ] );
			expect(
				read( decide( kept, 2, 'del', 'reject' ).next.body )
			).toEqual( [ [ 'a' ], [ 'c' ] ] );
		} );

		it( 'is quoted cell by cell', () => {
			expect( findSuggestionTextInBlock( added(), 1 ) ).toBe( 'c | d' );
		} );
	} );

	describe( 'a proposed cell', () => {
		const attributes = () =>
			table( [
				[ 'a', cell( 'add', 1, 'b' ) ],
				[ 'c', cell( 'add', 1, ZWSP ) ],
			] );

		it( 'goes from every row on reject', () => {
			expect(
				read( decide( attributes(), 1, 'add', 'reject' ).next.body )
			).toEqual( [ [ 'a' ], [ 'c' ] ] );
		} );

		it( 'stays on accept, without its placeholder', () => {
			expect(
				read( decide( attributes(), 1, 'add', 'accept' ).next.body )
			).toEqual( [
				[ 'a', 'b' ],
				[ 'c', '' ],
			] );
		} );

		it( 'takes its row along when it is the last one', () => {
			expect(
				read(
					decide(
						table( [ [ 'a' ], [ cell( 'del', 1, 'b' ) ] ] ),
						1,
						'del',
						'accept'
					).next.body
				)
			).toEqual( [ [ 'a' ] ] );
		} );

		it( 'stays when text was typed next to the marker', () => {
			expect(
				read(
					decide(
						table( [ [ 'a', `${ cell( 'add', 1, 'b' ) }more` ] ] ),
						1,
						'add',
						'reject'
					).next.body
				)
			).toEqual( [ [ 'a', 'more' ] ] );
		} );
	} );

	describe( 'the placeholder of an empty row', () => {
		const decideCell = ( html: string, decision: 'accept' | 'reject' ) =>
			read(
				decide(
					table( [ [ 'a' ], [ html ] ] ),
					1,
					html.startsWith( row( 'add', 1, '' ).slice( 0, 60 ) ) ||
						html.startsWith( mark( 'add', 1, '' ).slice( 0, 60 ) )
						? 'add'
						: 'del',
					decision
				).next.body
			).slice( 1 );

		it( 'goes with the last scoped marker', () => {
			expect( decideCell( row( 'add', 1, ZWSP ), 'accept' ) ).toEqual( [
				[ '' ],
			] );
			expect( decideCell( row( 'del', 1, ZWSP ), 'reject' ) ).toEqual( [
				[ '' ],
			] );
			expect( decideCell( row( 'add', 1, ZWSP ), 'reject' ) ).toEqual(
				[]
			);
			expect(
				decideCell( row( 'add', 1, row( 'del', 2, ZWSP ) ), 'accept' )
			).toEqual( [ [ row( 'del', 2, ZWSP ) ] ] );
		} );

		it( 'goes when text was typed after it', () => {
			expect(
				decideCell( row( 'add', 1, `${ ZWSP }typed` ), 'accept' )
			).toEqual( [ [ 'typed' ] ] );
		} );

		it( 'is told from a U+200B of the document', () => {
			// Not first, without a scope, and a real one after the placeholder.
			expect(
				decideCell( row( 'add', 1, `a${ ZWSP }b` ), 'accept' )
			).toEqual( [ [ `a${ ZWSP }b` ] ] );
			expect( decideCell( mark( 'add', 1, ZWSP ), 'accept' ) ).toEqual( [
				[ ZWSP ],
			] );
			expect(
				decideCell( row( 'add', 1, ZWSP + ZWSP ), 'accept' )
			).toEqual( [ [ ZWSP ] ] );
			expect(
				decideCell(
					`${ mark( 'del', 1, 'x' ) }${ row( 'del', 2, ZWSP ) }`,
					'accept'
				)
			).toEqual( [ [ row( 'del', 2, ZWSP ) ] ] );
		} );

		it( 'is put in a cell that a nested decision empties, for the row to stay decidable', () => {
			for ( const [ nested, decision ] of [
				[ 'del', 'accept' ],
				[ 'add', 'reject' ],
			] as const ) {
				const attributes = table( [
					[ 'a' ],
					[ row( 'del', 1, mark( nested, 2, 'x' ) ) ],
				] );
				const { next, effect } = decide(
					attributes,
					2,
					nested,
					decision
				);
				expect( read( next.body ) ).toEqual( [
					[ 'a' ],
					[ row( 'del', 1, ZWSP ) ],
				] );
				expect( [ ...effect.affected ] ).toEqual( [
					[ '1', 'shrunk' ],
				] );
				// The same end as deciding the row first.
				expect(
					read( decide( next, 1, 'del', 'accept' ).next.body )
				).toEqual( [ [ 'a' ] ] );
				expect(
					read( decide( next, 1, 'del', 'reject' ).next.body )
				).toEqual( [ [ 'a' ], [ '' ] ] );
			}
		} );

		it( 'keeps every scoped marker on an emptied cell, and no other', () => {
			const { next } = decide(
				table( [
					[
						row( 'add', 1, row( 'del', 2, mark( 'add', 3, 'x' ) ) ),
						mark( 'del', 4, mark( 'add', 3, 'y' ) ),
						'kept',
					],
				] ),
				3,
				'add',
				'reject'
			);
			expect( read( next.body ) ).toEqual( [
				[ row( 'add', 1, row( 'del', 2, ZWSP ) ), '', 'kept' ],
			] );
		} );

		it( 'is not quoted and does not reach the clipboard', () => {
			expect(
				findSuggestionTextInBlock(
					table( [ [ row( 'add', 1, ZWSP ) ] ] ),
					1
				)
			).toBe( '' );
			expect( stripSuggestionMarkers( row( 'add', 1, ZWSP ) ) ).toBe(
				''
			);
			expect(
				stripSuggestionMarkers( mark( 'add', 1, `${ ZWSP }a` ) )
			).toBe( `${ ZWSP }a` );
		} );
	} );

	describe( 'the last row', () => {
		const last = [ [ row( 'del', 1, 'a' ) ] ];

		it( 'takes a table with nothing else along', () => {
			expect(
				decide( table( last ), 1, 'del', 'accept' ).isBlockEmptied
			).toBe( true );
		} );

		it( 'leaves the head and foot rows as the body', () => {
			const { next, isBlockEmptied } = decide(
				table( last, {
					head: rows( [ 'h' ] ),
					foot: rows( [ 'f' ] ),
				} ),
				1,
				'del',
				'accept'
			);
			expect( isBlockEmptied ).toBe( false );
			expect( next.head ).toEqual( [] );
			expect( next.foot ).toEqual( [] );
			expect( read( next.body ) ).toEqual( [ [ 'h' ], [ 'f' ] ] );
		} );

		it( 'leaves a table that never had a body as it is', () => {
			const { next, isBlockEmptied } = decide(
				table( [], {
					head: rows( [ 'h' ], [ row( 'add', 1, 'x' ) ] ),
				} ),
				1,
				'add',
				'reject'
			);
			expect( isBlockEmptied ).toBe( false );
			expect( read( next.head ) ).toEqual( [ [ 'h' ] ] );
			expect( next.body ).toEqual( [] );
		} );

		it( 'stays in its own section under a caption', () => {
			const { next, isBlockEmptied } = decide(
				table( [], {
					head: rows( [ row( 'add', 1, 'x' ) ] ),
					caption: RichTextData.fromHTMLString( 'Fees' ),
				} ),
				1,
				'add',
				'reject'
			);
			expect( isBlockEmptied ).toBe( false );
			expect( read( next.head ) ).toEqual( [ [ '' ] ] );
			expect( next.body ).toEqual( [] );
		} );

		it( 'stays, emptied, under a caption', () => {
			const { next, isBlockEmptied } = decide(
				table( last, {
					caption: RichTextData.fromHTMLString( 'Fees' ),
				} ),
				1,
				'del',
				'accept'
			);
			expect( isBlockEmptied ).toBe( false );
			expect( read( next.body ) ).toEqual( [ [ '' ] ] );
			expect( next.caption.text ).toBe( 'Fees' );
		} );

		it( 'does the same for the last column', () => {
			const { isBlockEmptied } = decide(
				table( [
					[ cell( 'del', 1, 'a' ) ],
					[ cell( 'del', 1, 'b' ) ],
				] ),
				1,
				'del',
				'accept'
			);
			expect( isBlockEmptied ).toBe( true );
		} );
	} );
} );
