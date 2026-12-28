/**
 * The RTC guard: content merged from a peer can carry stacked markers in
 * whatever order the merge produced, or a marker whose id changed under a
 * last-writer-wins attribute merge. The guard puts stacks in canonical order
 * and restores swapped ids the same way on every peer, so they converge.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RichTextData, create } from '@wordpress/rich-text';
import {
	registerSuggestionFormat,
	unregisterSuggestionFormats,
	findSuggestionText,
} from '../format';
import {
	guardMarkerIntegrity,
	guardSyncedValue,
	isCanonicalSuggestionStack,
	normalizeSuggestionMarkers,
} from '../marker-integrity';

const mark = (
	kind: 'add' | 'del' | 'format',
	id: number,
	inner: string,
	author = id
) =>
	`<mark data-suggestion-id="${ id }" data-suggestion-type="${ kind }" data-author="${ author }" class="wp-suggestion-${ kind }">${ inner }</mark>`;

const normalizeHTML = ( html: string ) =>
	new RichTextData(
		normalizeSuggestionMarkers( create( { html } ) ) as any
	).toHTMLString();

describe( 'marker integrity', () => {
	beforeAll( () => {
		registerSuggestionFormat();
	} );

	afterAll( () => {
		unregisterSuggestionFormats();
	} );

	describe( 'normalizeSuggestionMarkers', () => {
		it( 'keeps both same-kind markers, the older one outermost', () => {
			const merged = `a${ mark(
				'add',
				15,
				`bc${ mark( 'add', 12, 'de' ) }f`
			) }g`;
			const html = normalizeHTML( merged );
			const value = RichTextData.fromHTMLString( html );
			expect( findSuggestionText( value, 12 ) ).toBe( 'de' );
			expect( findSuggestionText( value, 15 ) ).toBe( 'bcdef' );
			expect( html ).toBe(
				`a${ mark( 'add', 15, 'bc' ) }${ mark(
					'add',
					12,
					mark( 'add', 15, 'de' )
				) }${ mark( 'add', 15, 'f' ) }g`
			);
		} );

		it( 'keeps crossing deletions by two authors', () => {
			// Peer one wrapped "bcd" in 21, peer two "cde" in 20; the HTML merge
			// nests them.
			const merged = `a${ mark( 'del', 21, `b${ mark( 'del', 20, 'cd' ) }` ) }${ mark(
				'del',
				20,
				'e'
			) }f`;
			const value = RichTextData.fromHTMLString(
				normalizeHTML( merged )
			);
			expect( findSuggestionText( value, 20 ) ).toBe( 'cde' );
			expect( findSuggestionText( value, 21 ) ).toBe( 'bcd' );
		} );

		it( 'keeps one marker when a merge repeats it on a character', () => {
			const merged = `a${ mark( 'del', 20, mark( 'del', 20, 'bc' ) ) }d`;
			expect( normalizeHTML( merged ) ).toBe(
				`a${ mark( 'del', 20, 'bc' ) }d`
			);
		} );

		it( 'converges whichever way the merge nested the markers', () => {
			const one = `a${ mark(
				'del',
				21,
				`b${ mark( 'del', 20, 'cd' ) }`
			) }${ mark( 'del', 20, 'e' ) }f`;
			const two = `a${ mark( 'del', 21, 'b' ) }${ mark(
				'del',
				20,
				`${ mark( 'del', 21, 'cd' ) }e`
			) }f`;
			expect( normalizeHTML( one ) ).toBe( normalizeHTML( two ) );
		} );

		it( 'keeps markers of different kinds and only puts them in order', () => {
			// A merge can put a deletion outside the addition it sits in.
			const merged = `a${ mark( 'del', 3, mark( 'add', 1, 'bc' ) ) }d`;
			expect( normalizeHTML( merged ) ).toBe(
				`a${ mark( 'add', 1, mark( 'del', 3, 'bc' ) ) }d`
			);
		} );

		it( 'returns the record itself when there is nothing to fix', () => {
			const record = create( {
				html: `a${ mark( 'add', 1, mark( 'del', 3, 'bc' ) ) }d`,
			} );
			expect( normalizeSuggestionMarkers( record ) ).toBe( record );
		} );

		it( 'is idempotent, so a corrective write never triggers another', () => {
			const merged = `a${ mark(
				'add',
				15,
				`bc${ mark( 'add', 12, 'de' ) }f`
			) }g`;
			const once = normalizeHTML( merged );
			expect( normalizeHTML( once ) ).toBe( once );
		} );
	} );

	describe( 'guardMarkerIntegrity', () => {
		const pending =
			( ...ids: string[] ) =>
			( id: string ) =>
				ids.includes( id );

		it( 'restores a pending marker whose id a merge replaced', () => {
			const prev = create( { html: `a${ mark( 'del', 5, 'bc' ) }d` } );
			const next = create( { html: `a${ mark( 'del', 9, 'bc' ) }d` } );
			const guarded = guardMarkerIntegrity( prev, next, {
				isPending: pending( '5' ),
			} );
			expect( guarded ).not.toBe( next );
			const value = new RichTextData( guarded as any );
			expect( findSuggestionText( value, 5 ) ).toBe( 'bc' );
			expect( findSuggestionText( value, 9 ) ).toBe( '' );
		} );

		it( 'keeps both markers when the one that replaced it is pending too', () => {
			const prev = create( { html: `a${ mark( 'del', 5, 'bc' ) }d` } );
			const next = create( { html: `a${ mark( 'del', 9, 'bc' ) }d` } );
			const value = new RichTextData(
				guardMarkerIntegrity( prev, next, {
					isPending: pending( '5', '9' ),
				} ) as any
			);
			expect( value.toHTMLString() ).toBe(
				`a${ mark( 'del', 5, mark( 'del', 9, 'bc' ) ) }d`
			);
		} );

		it( 'lets a resolved marker’s characters go to the newer one', () => {
			const prev = create( { html: `a${ mark( 'del', 5, 'bc' ) }d` } );
			const next = create( { html: `a${ mark( 'del', 9, 'bc' ) }d` } );
			expect(
				guardMarkerIntegrity( prev, next, {
					isPending: pending( '9' ),
				} )
			).toBe( next );
		} );

		it( 'maps characters across an edit elsewhere in the value', () => {
			const prev = create( { html: `a${ mark( 'del', 5, 'bc' ) }d` } );
			const next = create( {
				html: `XYa${ mark( 'del', 9, 'bc' ) }d`,
			} );
			const value = new RichTextData(
				guardMarkerIntegrity( prev, next, {
					isPending: pending( '5', '9' ),
				} ) as any
			);
			expect( findSuggestionText( value, 5 ) ).toBe( 'bc' );
		} );

		it( 'leaves a marker that was simply removed alone', () => {
			const prev = create( { html: `a${ mark( 'del', 5, 'bc' ) }d` } );
			const next = create( { html: 'abcd' } );
			expect(
				guardMarkerIntegrity( prev, next, {
					isPending: pending( '5' ),
				} )
			).toBe( next );
		} );

		it( 'also orders same-kind overlap in the merged value', () => {
			const prev = create( { html: 'abcdefg' } );
			const next = create( {
				html: `a${ mark( 'add', 15, `bc${ mark( 'add', 12, 'de' ) }f` ) }g`,
			} );
			const value = new RichTextData(
				guardMarkerIntegrity( prev, next, {
					isPending: pending( '12', '15' ),
				} ) as any
			);
			expect( findSuggestionText( value, 12 ) ).toBe( 'de' );
			expect( findSuggestionText( value, 15 ) ).toBe( 'bcdef' );
		} );

		it( 'restores a swapped id in a stack, keeping the other marker', () => {
			const prev = create( {
				html: `a${ mark( 'del', 5, mark( 'del', 6, 'bc' ) ) }d`,
			} );
			const next = create( {
				html: `a${ mark( 'del', 5, mark( 'del', 9, 'bc' ) ) }d`,
			} );
			const value = new RichTextData(
				guardMarkerIntegrity( prev, next, {
					isPending: pending( '5', '6' ),
				} ) as any
			);
			expect( findSuggestionText( value, 6 ) ).toBe( 'bc' );
			expect( findSuggestionText( value, 5 ) ).toBe( 'bc' );
			expect( findSuggestionText( value, 9 ) ).toBe( '' );
		} );
	} );

	describe( 'guardSyncedValue', () => {
		const pending = () => true;
		const htmlOf = ( record: any ) =>
			new RichTextData( record ).toHTMLString();

		it( 'leaves a local edit to a canonical value alone', () => {
			const before = create( { html: `a${ mark( 'del', 5, 'bc' ) }d` } );
			const value = create( { html: `a${ mark( 'del', 5, 'bc' ) }dX` } );
			expect(
				guardSyncedValue( before, value, { isPending: pending } )
			).toBeNull();
		} );

		it( 'drops a marker whose id a merge garbled', () => {
			const before = create( { html: `a${ mark( 'del', 20, 'b' ) }cd` } );
			const value = create( {
				html: `a${ mark( 'del', 20, 'b' ) }<mark data-suggestion-id="2x0" data-suggestion-type="del" data-author="2" class="wp-suggestion-del">c</mark>d`,
			} );
			const guarded = guardSyncedValue( before, value, {
				isPending: pending,
			} );
			expect( htmlOf( guarded ) ).toBe(
				`a${ mark( 'del', 20, 'b' ) }cd`
			);
		} );

		it( 'drops a new marker whose note is not a suggestion on this post', () => {
			const before = create( { html: 'abcd' } );
			const value = create( {
				html: `a${ mark( 'del', 201, 'bc' ) }${ mark( 'del', 7, 'd' ) }`,
			} );
			const guarded = guardSyncedValue( before, value, {
				isPending: pending,
				isForeign: ( id ) => id === '201',
			} );
			expect( htmlOf( guarded ) ).toBe( `abc${ mark( 'del', 7, 'd' ) }` );
		} );

		it( 'does not look up ids the slot already had', () => {
			const before = create( {
				html: `a${ mark( 'del', 201, 'bc' ) }d`,
			} );
			const value = create( {
				html: `a${ mark( 'del', 201, 'bc' ) }dX`,
			} );
			const asked: string[] = [];
			expect(
				guardSyncedValue( before, value, {
					isPending: pending,
					isForeign: ( id ) => asked.push( id ) > 0,
				} )
			).toBeNull();
			expect( asked ).toEqual( [] );
		} );

		it( 'drops the empty marker a concurrent decision leaves', () => {
			// One peer accepted a deletion while another marked the same
			// words: the words went, the other marker's tags stayed.
			const value = create( {
				html: `a${ mark( 'del', 9, '' ) }d`,
			} );
			expect( value.text ).toHaveLength( 3 );
			const guarded: any = guardSyncedValue( undefined, value, {
				isPending: pending,
			} );
			expect( guarded.text ).toBe( 'ad' );
			expect( htmlOf( guarded ) ).toBe( 'ad' );
		} );

		describe( 'with peers', () => {
			// User 3 nested deletion 21 in user 2's deletion 20; the merge
			// put 21 outside.
			const merged = () =>
				create( {
					html: `a${ mark(
						'del',
						21,
						mark( 'del', 20, 'bc', 2 ),
						3
					) }d`,
				} );

			it( 'lets only the author of the newest marker move markup', () => {
				const value = merged();
				const corrections = [ '1', '2', '3' ].map( ( userId ) =>
					guardSyncedValue( undefined, value, {
						isPending: pending,
						userId,
					} )
				);
				expect( corrections.map( Boolean ) ).toEqual( [
					false,
					false,
					true,
				] );
				expect( htmlOf( corrections[ 2 ] ) ).toBe(
					`a${ mark( 'del', 20, mark( 'del', 21, 'bc', 3 ), 2 ) }d`
				);
			} );

			it( 'lets the author of a displaced marker put it back, once', () => {
				// Users 1 and 2 deleted the same words; the merge kept only
				// user 2's id. User 3 saw user 1's deletion as well.
				const mine = create( {
					html: `a${ mark( 'del', 5, 'bc', 1 ) }d`,
				} );
				const theirs = create( {
					html: `a${ mark( 'del', 9, 'bc', 2 ) }d`,
				} );
				const guardAll = ( befores: any[], value: any ) =>
					befores.map( ( before, peer ) =>
						guardSyncedValue( before, value, {
							isPending: pending,
							userId: String( peer + 1 ),
						} )
					);
				const corrections = guardAll( [ mine, theirs, mine ], theirs );
				expect( corrections.map( Boolean ) ).toEqual( [
					true,
					false,
					false,
				] );
				const both = `a${ mark(
					'del',
					5,
					mark( 'del', 9, 'bc', 2 ),
					1
				) }d`;
				expect( htmlOf( corrections[ 0 ] ) ).toBe( both );
				// No peer answers the correction with another.
				expect(
					guardAll(
						[ corrections[ 0 ], theirs, theirs ],
						create( { html: both } )
					)
				).toEqual( [ null, null, null ] );
			} );

			it.each( [
				[ 'older', 5, 9 ],
				[ 'newer', 9, 5 ],
			] )(
				'gives characters back when a merge pairs crossing close tags wrongly, the %s marker first',
				( _, first, second ) => {
					// User 1 deleted "bcd" and user 2 "def". The merge closes
					// user 2's marker first, so "ef" goes to user 1's.
					const mine = create( {
						html: `a${ mark( 'del', first, 'bcd', 1 ) }efg`,
					} );
					const theirs = create( {
						html: `abc${ mark( 'del', second, 'def', 2 ) }g`,
					} );
					const crossed = create( {
						html: `a${ mark(
							'del',
							first,
							`bc${ mark( 'del', second, 'd', 2 ) }ef`,
							1
						) }g`,
					} );
					const guardAll = ( befores: any[], value: any ) =>
						befores.map( ( before, peer ) =>
							guardSyncedValue( before, value, {
								isPending: pending,
								userId: String( peer + 1 ),
							} )
						);
					// Users 3 and 4 had seen one deletion each. Only user 2
					// writes, or two corrections would cross.
					const corrections = guardAll(
						[ mine, theirs, mine, theirs ],
						crossed
					);
					expect( corrections.map( Boolean ) ).toEqual( [
						false,
						true,
						false,
						false,
					] );
					const html = htmlOf( corrections[ 1 ] );
					const corrected = RichTextData.fromHTMLString( html );
					expect( findSuggestionText( corrected, first ) ).toBe(
						'bcd'
					);
					expect( findSuggestionText( corrected, second ) ).toBe(
						'def'
					);
					// No peer answers the correction with another.
					expect(
						guardAll(
							[ crossed, corrections[ 1 ], crossed, crossed ],
							create( { html } )
						)
					).toEqual( [ null, null, null, null ] );
				}
			);

			it( 'keeps an incoming marker that has no other characters', () => {
				// The merge swapped one of the two elements of deletion 5.
				const before = create( {
					html: `${ mark( 'del', 5, 'a', 1 ) }b${ mark(
						'del',
						5,
						'c',
						1
					) }`,
				} );
				const after = create( {
					html: `${ mark( 'del', 5, 'a', 1 ) }b${ mark(
						'del',
						9,
						'c',
						2
					) }`,
				} );
				const guarded = guardSyncedValue( before, after, {
					isPending: pending,
					userId: '1',
				} );
				const value = RichTextData.fromHTMLString( htmlOf( guarded ) );
				expect( findSuggestionText( value, 5 ) ).toBe( 'ac' );
				expect( findSuggestionText( value, 9 ) ).toBe( 'c' );
			} );

			it( 'lets every peer write a correction that only deletes markup', () => {
				const value = create( {
					html: `a${ mark( 'del', 9, '', 4 ) }d`,
				} );
				const corrections = [ '1', '2' ].map( ( userId ) =>
					guardSyncedValue( undefined, value, {
						isPending: pending,
						userId,
					} )
				);
				expect( corrections.every( Boolean ) ).toBe( true );
			} );
		} );
	} );

	describe( 'isCanonicalSuggestionStack', () => {
		it( 'flags one marker written as two elements where it could be one', () => {
			const split = create( {
				html: `a${ mark( 'del', 5, 'b' ) }${ mark( 'del', 5, 'c' ) }d`,
			} );
			expect( isCanonicalSuggestionStack( split.formats ) ).toBe( false );
		} );

		it( 'flags a lone marker nested inside another format', () => {
			const value = create( {
				html: `<b>${ mark( 'add', 5, 'x' ) }</b>`,
			} );
			expect( isCanonicalSuggestionStack( value.formats ) ).toBe( false );
			expect(
				new RichTextData(
					guardSyncedValue( undefined, value, {
						isPending: () => true,
					} ) as any
				).toHTMLString()
			).toBe( mark( 'add', 5, '<b>x</b>' ) );
		} );

		it( 'accepts a marker another marker fragments', () => {
			const fragmented = create( {
				html: `a${ mark( 'del', 5, mark( 'del', 7, 'b' ) ) }${ mark(
					'del',
					7,
					'c'
				) }d`,
			} );
			expect( isCanonicalSuggestionStack( fragmented.formats ) ).toBe(
				true
			);
		} );
	} );
} );
