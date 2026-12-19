import { GridRect } from './utils';

/**
 * The start and end position in pixels of a grid track.
 */
interface GridTrack {
	start: number;
	end: number;
}

/**
 * A range of grid cells, as 1-based column and row lines.
 */
interface GridCellRange {
	columnStart: number;
	columnEnd: number;
	rowStart: number;
	rowEnd: number;
}

/**
 * A rectangle in pixels.
 */
interface PixelRect {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

/**
 * Converts a range of grid cells to a rectangle in pixels.
 *
 * @param rect         The grid cells.
 * @param columnTracks Column tracks, as returned by `getGridTracks`.
 * @param rowTracks    Row tracks, as returned by `getGridTracks`.
 *
 * @return The rectangle, relative to the first track, or null if the cells are outside the tracks.
 */
export function getPixelRectFromGridRect(
	rect: GridCellRange,
	columnTracks: GridTrack[],
	rowTracks: GridTrack[]
): PixelRect | null {
	const firstColumn = columnTracks[ rect.columnStart - 1 ];
	const lastColumn = columnTracks[ rect.columnEnd - 1 ];
	const firstRow = rowTracks[ rect.rowStart - 1 ];
	const lastRow = rowTracks[ rect.rowEnd - 1 ];
	if ( ! firstColumn || ! lastColumn || ! firstRow || ! lastRow ) {
		return null;
	}
	return {
		left: firstColumn.start,
		top: firstRow.start,
		right: lastColumn.end,
		bottom: lastRow.end,
	};
}

/**
 * Gets the rectangle in pixels of the cells a dragged block would land in.
 * A block can land past the grid's last row, where the grid adds rows the
 * size of its last one.
 *
 * @param rect         The landing cells.
 * @param columnTracks Column tracks, as returned by `getGridTracks`.
 * @param rowTracks    Row tracks, as returned by `getGridTracks`.
 *
 * @return The rectangle, relative to the first track, or null if the cells are outside the columns.
 */
export function getLandingPixelRect(
	rect: GridCellRange,
	columnTracks: GridTrack[],
	rowTracks: GridTrack[]
): PixelRect | null {
	const lastRow = rowTracks[ rowTracks.length - 1 ];
	if ( ! lastRow ) {
		return null;
	}
	const previousRow = rowTracks[ rowTracks.length - 2 ];
	const addedRowSize =
		lastRow.end -
		lastRow.start +
		( previousRow ? lastRow.start - previousRow.end : 0 );
	const rowEnd = Math.max( rect.rowEnd, rect.rowStart );
	const tracks = [ ...rowTracks ];
	while ( tracks.length < rowEnd ) {
		const { start, end } = tracks[ tracks.length - 1 ];
		tracks.push( {
			start: start + addedRowSize,
			end: end + addedRowSize,
		} );
	}
	return getPixelRectFromGridRect( rect, columnTracks, tracks );
}

/**
 * Gets the cell at a point in a grid. A point in a gap is in the closest cell.
 *
 * @param options
 * @param options.x            Position in pixels, relative to the start of the first column track.
 * @param options.y            Position in pixels, relative to the start of the first row track.
 * @param options.columnTracks Column tracks, as returned by `getGridTracks`.
 * @param options.rowTracks    Row tracks, as returned by `getGridTracks`.
 *
 * @return The cell.
 */
export function getGridCellAtPoint( {
	x,
	y,
	columnTracks,
	rowTracks,
}: {
	x: number;
	y: number;
	columnTracks: GridTrack[];
	rowTracks: GridTrack[];
} ): GridRect {
	const getTrack = ( tracks: GridTrack[], position: number ) => {
		const index = tracks.findIndex(
			( track, i ) =>
				position <=
				( track.end + ( tracks[ i + 1 ]?.start ?? Infinity ) ) / 2
		);
		return index + 1;
	};
	return new GridRect( {
		columnStart: getTrack( columnTracks, x ),
		rowStart: getTrack( rowTracks, y ),
		columnSpan: 1,
		rowSpan: 1,
	} );
}
