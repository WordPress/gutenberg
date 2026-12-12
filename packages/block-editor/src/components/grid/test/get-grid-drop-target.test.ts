import { describe, expect, it } from 'vitest';
import {
	getGridCellAtPoint,
	getLandingPixelRect,
	getPixelRectFromGridRect,
} from '../get-grid-drop-target';
import { getGridTracksFromTemplate } from '../utils';

// Three 100px columns and three 50px rows, with 10px gaps.
const columnTracks = getGridTracksFromTemplate( '100px 100px 100px', 10 );
const rowTracks = getGridTracksFromTemplate( '50px 50px 50px', 10 );

describe( 'getPixelRectFromGridRect()', () => {
	it( 'converts cells to pixels, excluding the trailing gap', () => {
		expect(
			getPixelRectFromGridRect(
				{ columnStart: 2, columnEnd: 3, rowStart: 2, rowEnd: 2 },
				columnTracks,
				rowTracks
			)
		).toEqual( { left: 110, top: 60, right: 320, bottom: 110 } );
	} );

	it( 'returns null for cells outside the tracks', () => {
		expect(
			getPixelRectFromGridRect(
				{ columnStart: 3, columnEnd: 4, rowStart: 1, rowEnd: 1 },
				columnTracks,
				rowTracks
			)
		).toBeNull();
	} );
} );

describe( 'getLandingPixelRect()', () => {
	const tracks = [
		{ start: 0, end: 100 },
		{ start: 110, end: 210 },
	];

	it( 'matches the cells inside the grid', () => {
		expect(
			getLandingPixelRect(
				{ columnStart: 1, columnEnd: 2, rowStart: 2, rowEnd: 2 },
				tracks,
				tracks
			)
		).toEqual( { left: 0, top: 110, right: 210, bottom: 210 } );
	} );

	it( 'adds rows the size of the last one below the grid', () => {
		expect(
			getLandingPixelRect(
				{ columnStart: 1, columnEnd: 1, rowStart: 2, rowEnd: 4 },
				tracks,
				tracks
			)
		).toEqual( { left: 0, top: 110, right: 100, bottom: 430 } );
	} );

	it( 'returns null for cells outside the columns', () => {
		expect(
			getLandingPixelRect(
				{ columnStart: 2, columnEnd: 3, rowStart: 1, rowEnd: 1 },
				tracks,
				tracks
			)
		).toBeNull();
	} );
} );

describe( 'getGridCellAtPoint()', () => {
	it( 'finds the cell under a point', () => {
		const cell = getGridCellAtPoint( {
			x: 215,
			y: 70,
			columnTracks,
			rowTracks,
		} );
		expect( [ cell.columnStart, cell.rowStart ] ).toEqual( [ 2, 2 ] );
		expect( [ cell.columnSpan, cell.rowSpan ] ).toEqual( [ 1, 1 ] );
	} );

	it( 'puts a point in a gap in the closest cell', () => {
		const before = getGridCellAtPoint( {
			x: 104,
			y: 0,
			columnTracks,
			rowTracks,
		} );
		const after = getGridCellAtPoint( {
			x: 106,
			y: 0,
			columnTracks,
			rowTracks,
		} );
		expect( before.columnStart ).toBe( 1 );
		expect( after.columnStart ).toBe( 2 );
	} );

	it( 'keeps a point outside the grid in its first or last cell', () => {
		const first = getGridCellAtPoint( {
			x: -20,
			y: -20,
			columnTracks,
			rowTracks,
		} );
		const last = getGridCellAtPoint( {
			x: 900,
			y: 900,
			columnTracks,
			rowTracks,
		} );
		expect( [ first.columnStart, first.rowStart ] ).toEqual( [ 1, 1 ] );
		expect( [ last.columnStart, last.rowStart ] ).toEqual( [ 3, 3 ] );
	} );
} );
