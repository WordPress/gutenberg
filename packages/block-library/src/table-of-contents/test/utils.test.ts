import { describe, expect, it } from 'vitest';
import { linearToNestedHeadingList } from '../utils';
import type { NestedHeadingData } from '../utils';

const heading = ( content: string, level: number ) => ( { content, level } );

// Reduces the nested list to the heading text, to keep expectations readable.
const outline = ( nested: NestedHeadingData[] | null ): unknown =>
	nested?.map( ( { heading: { content }, children } ) =>
		children ? [ content, outline( children ) ] : content
	);

describe( 'linearToNestedHeadingList', () => {
	it( 'nests deeper headings under the heading before them', () => {
		expect(
			outline(
				linearToNestedHeadingList( [
					heading( 'A', 2 ),
					heading( 'a1', 3 ),
					heading( 'a1i', 4 ),
					heading( 'a2', 3 ),
					heading( 'B', 2 ),
				] )
			)
		).toEqual( [ [ 'A', [ [ 'a1', [ 'a1i' ] ], 'a2' ] ], 'B' ] );
	} );

	it( 'keeps headings that are shallower than the first heading', () => {
		expect(
			outline(
				linearToNestedHeadingList( [
					heading( 'Intro', 3 ),
					heading( 'A', 2 ),
					heading( 'a1', 3 ),
					heading( 'B', 2 ),
					heading( 'b1', 3 ),
				] )
			)
		).toEqual( [ 'Intro', [ 'A', [ 'a1' ] ], [ 'B', [ 'b1' ] ] ] );
	} );

	it( 'ends a section at a shallower heading', () => {
		expect(
			outline(
				linearToNestedHeadingList( [
					heading( 'A', 2 ),
					heading( 'a1', 3 ),
					heading( 'X', 1 ),
					heading( 'x1', 3 ),
				] )
			)
		).toEqual( [
			[ 'A', [ 'a1' ] ],
			[ 'X', [ 'x1' ] ],
		] );
	} );

	it( 'keeps a sub-heading that follows a deeper one', () => {
		expect(
			outline(
				linearToNestedHeadingList( [
					heading( 'A', 2 ),
					heading( 'deep', 4 ),
					heading( 'a1', 3 ),
				] )
			)
		).toEqual( [ [ 'A', [ 'deep', 'a1' ] ] ] );
	} );

	it( 'leaves out headings without content', () => {
		const nested = linearToNestedHeadingList( [
			heading( '', 3 ),
			heading( 'A', 2 ),
			heading( '', 3 ),
			heading( '', 2 ),
			heading( 'B', 2 ),
		] );

		expect( outline( nested ) ).toEqual( [ 'A', 'B' ] );
		expect( nested[ 0 ].children ).toBeNull();
	} );

	it( 'keeps the sub-headings of a heading without content', () => {
		expect(
			outline(
				linearToNestedHeadingList( [
					heading( 'A', 2 ),
					heading( '', 2 ),
					heading( 'x', 3 ),
					heading( 'B', 2 ),
				] )
			)
		).toEqual( [ [ 'A', [ 'x' ] ], 'B' ] );
	} );

	it( 'returns an empty list when there are no headings', () => {
		expect( linearToNestedHeadingList( [] ) ).toEqual( [] );
	} );
} );
