import { getLayoutFrame, getLayoutRect, toLayoutPoint } from '../../utils/dom';
import type {
	GridInfo,
	GridItemLayout,
	GridRectOptions,
	GridTrack,
} from './types';

/**
 * Checks whether a grid item has an explicit column or row start.
 *
 * @param layout             Grid item placement.
 * @param layout.columnStart The item's column start.
 * @param layout.rowStart    The item's row start.
 * @return Whether a column or row start is set.
 */
export function hasExplicitGridPlacement( layout: {
	columnStart?: unknown;
	rowStart?: unknown;
} ) {
	return (
		( layout.columnStart !== undefined && layout.columnStart !== null ) ||
		( layout.rowStart !== undefined && layout.rowStart !== null )
	);
}

export function range( start: number, length: number ) {
	return Array.from( { length }, ( _, i ) => start + i );
}

export class GridRect {
	declare columnStart: number;
	declare rowStart: number;
	declare columnEnd: number;
	declare rowEnd: number;

	constructor( {
		columnStart,
		rowStart,
		columnEnd,
		rowEnd,
		columnSpan,
		rowSpan,
	}: GridRectOptions = {} ) {
		this.columnStart = columnStart ?? 1;
		this.rowStart = rowStart ?? 1;
		if ( columnSpan !== undefined ) {
			this.columnEnd = this.columnStart + columnSpan - 1;
		} else {
			this.columnEnd = columnEnd ?? this.columnStart;
		}
		if ( rowSpan !== undefined ) {
			this.rowEnd = this.rowStart + rowSpan - 1;
		} else {
			this.rowEnd = rowEnd ?? this.rowStart;
		}
	}

	get columnSpan() {
		return this.columnEnd - this.columnStart + 1;
	}

	get rowSpan() {
		return this.rowEnd - this.rowStart + 1;
	}

	contains( column: number, row: number ) {
		return (
			column >= this.columnStart &&
			column <= this.columnEnd &&
			row >= this.rowStart &&
			row <= this.rowEnd
		);
	}

	containsRect( rect: GridRect ) {
		return (
			this.contains( rect.columnStart, rect.rowStart ) &&
			this.contains( rect.columnEnd, rect.rowEnd )
		);
	}

	intersectsRect( rect: GridRect ) {
		return (
			this.columnStart <= rect.columnEnd &&
			this.columnEnd >= rect.columnStart &&
			this.rowStart <= rect.rowEnd &&
			this.rowEnd >= rect.rowStart
		);
	}
}

/**
 * Reads an item's grid placement, defaulting omitted spans to one. Callers
 * validate the values according to their placement requirements.
 *
 * @param layout The item's layout attributes.
 *
 * @return Placement fields with defaults for omitted spans.
 */
export function getGridItemPlacement( layout?: GridItemLayout ) {
	const { columnStart, rowStart, columnSpan = 1, rowSpan = 1 } = layout ?? {};
	return { columnStart, rowStart, columnSpan, rowSpan };
}

/**
 * Gets the row count needed to contain a set of rectangles, respecting the
 * caller's minimum. The minimum can be the current count to only grow rows,
 * or a baseline to also allow automatically added rows to shrink.
 *
 * @param rects           Grid item rectangles.
 * @param minimumRowCount Minimum number of rows to retain.
 *
 * @return Required row count.
 */
export function getRequiredGridRowCount(
	rects: Iterable< GridRect >,
	minimumRowCount: number
): number {
	let bottomMostRow = -Infinity;
	for ( const rect of rects ) {
		bottomMostRow = Math.max( bottomMostRow, rect.rowEnd );
	}
	return Math.max( minimumRowCount, bottomMostRow );
}

interface GridTrackMeasurement {
	columns: GridTrack[];
	rows: GridTrack[];
	isRightToLeft: boolean;
}

interface GridMeasurement extends GridTrackMeasurement {
	bounds: DOMRect;
	scaleX: number;
	scaleY: number;
	inlineOffset: number;
	topOffset: number;
}

/**
 * Converts a computed `column-gap` or `row-gap` value to pixels. Lengths
 * compute to pixels, but percentages are preserved and `normal` is 0 in grids.
 *
 * @param gap         The computed gap value.
 * @param contentSize The size in pixels of the grid's content box along the
 *                    gap's axis, which percentages resolve against.
 *
 * @return The gap in pixels.
 */
function getGapInPixels( gap: string, contentSize: number ): number {
	const value = parseFloat( gap );
	if ( ! Number.isFinite( value ) ) {
		return 0;
	}
	return gap.trim().endsWith( '%' ) ? ( value * contentSize ) / 100 : value;
}

/**
 * Gets the start and end position in pixels of each track of a grid element
 * along one axis, from its computed grid-template-columns or
 * grid-template-rows and column-gap or row-gap.
 *
 * https://css-tricks.com/snippets/css/complete-guide-grid/#aa-grid-track
 *
 * @param gridElement                 The grid element.
 * @param axis                        Either 'column' or 'row'.
 * @param options                     Options.
 * @param options.collapseEmptyTracks Whether auto-fit gutters collapse.
 * @param options.computedStyle       A previously read style declaration.
 *
 * @return An array of objects with the start and end
 *         position in pixels of each grid track.
 */
export function getGridTracks(
	gridElement: HTMLElement,
	axis: 'column' | 'row',
	options: {
		collapseEmptyTracks?: boolean;
		computedStyle?: CSSStyleDeclaration;
	} = {}
): GridTrack[] {
	const isColumn = axis === 'column';
	const computedStyle =
		options.computedStyle ??
		gridElement.ownerDocument.defaultView!.getComputedStyle( gridElement );
	const padding = ( isColumn ? [ 'left', 'right' ] : [ 'top', 'bottom' ] )
		.map( ( side ) =>
			parseFloat( computedStyle.getPropertyValue( `padding-${ side }` ) )
		)
		.reduce( ( total, value ) => total + value, 0 );
	const contentSize =
		( isColumn ? gridElement.clientWidth : gridElement.clientHeight ) -
		padding;
	const gapInPixels = getGapInPixels(
		computedStyle.getPropertyValue( `${ axis }-gap` ),
		contentSize
	);
	const template = computedStyle.getPropertyValue(
		isColumn ? 'grid-template-columns' : 'grid-template-rows'
	);
	const sizes = template.split( ' ' ).map( ( size ) => parseFloat( size ) );

	const tracks: GridTrack[] = [];
	let hasNonEmptyTrack = false;
	for ( const size of sizes ) {
		const previousTrack = tracks[ tracks.length - 1 ];
		// Auto-fit gutters around collapsed tracks overlap, leaving one gap
		// between nonempty tracks and none before or after the occupied tracks.
		// The caller opts in because an ordinary zero-width track keeps its gaps.
		const isGapCollapsed =
			options.collapseEmptyTracks && ( size === 0 || ! hasNonEmptyTrack );
		const start = previousTrack
			? previousTrack.end + ( isGapCollapsed ? 0 : gapInPixels )
			: 0;
		const end = start + size;
		tracks.push( { start, end } );
		hasNonEmptyTrack ||= size > 0;
	}
	return tracks;
}

/**
 * Measures both axes of a grid and its writing direction from the same style
 * declaration. These measurements can be reused throughout a drag.
 *
 * @param gridElement             The grid element.
 * @param collapseEmptyColumnGaps Whether zero-width auto-fit columns have collapsed gutters.
 * @param computedStyle           A previously read style declaration.
 * @return Column and row tracks, and the grid's writing direction.
 */
export function getGridTrackMeasurement(
	gridElement: HTMLElement,
	collapseEmptyColumnGaps = false,
	computedStyle = gridElement.ownerDocument.defaultView!.getComputedStyle(
		gridElement
	)
): GridTrackMeasurement {
	return {
		columns: getGridTracks( gridElement, 'column', {
			collapseEmptyTracks: collapseEmptyColumnGaps,
			computedStyle,
		} ),
		rows: getGridTracks( gridElement, 'row', { computedStyle } ),
		isRightToLeft: computedStyle.direction === 'rtl',
	};
}

/**
 * Measures the grid values shared while locating each of its children.
 *
 * @param gridElement             The grid element.
 * @param collapseEmptyColumnGaps Whether zero-width auto-fit columns have
 *                                collapsed gutters.
 * @param computedStyle           A previously read style declaration.
 *
 * @return The measurement, or undefined when the grid can't be measured.
 */
export function getGridMeasurement(
	gridElement: HTMLElement,
	collapseEmptyColumnGaps = false,
	computedStyle?: CSSStyleDeclaration
): GridMeasurement | undefined {
	if ( ! gridElement.offsetWidth || ! gridElement.offsetHeight ) {
		return undefined;
	}
	const bounds = gridElement.getBoundingClientRect();
	const scaleX = bounds.width / gridElement.offsetWidth;
	const scaleY = bounds.height / gridElement.offsetHeight;
	if ( ! scaleX || ! scaleY ) {
		return undefined;
	}
	computedStyle ??=
		gridElement.ownerDocument.defaultView!.getComputedStyle( gridElement );
	const inset = ( side: string ) =>
		parseFloat(
			computedStyle.getPropertyValue( `border-${ side }-width` )
		) + parseFloat( computedStyle.getPropertyValue( `padding-${ side }` ) );
	const tracks = getGridTrackMeasurement(
		gridElement,
		collapseEmptyColumnGaps,
		computedStyle
	);

	return {
		...tracks,
		bounds,
		scaleX,
		scaleY,
		inlineOffset: inset( tracks.isRightToLeft ? 'right' : 'left' ),
		topOffset: inset( 'top' ),
	};
}

/**
 * Given an array of grid tracks and a position in pixels, gets the index of the closest track to
 * that position.
 *
 * https://css-tricks.com/snippets/css/complete-guide-grid/#aa-grid-track
 *
 * @param tracks   An array of objects with the start and end
 *                 position in pixels of each grid track.
 * @param position The position in pixels.
 * @param edge     The edge of the track to compare the
 *                 position to. Either 'start' or 'end'.
 *
 * @return The index of the closest track to the position. 0-based, unlike CSS grid which
 *         is 1-based.
 */
export function getClosestTrack(
	tracks: GridTrack[],
	position: number,
	edge: keyof GridTrack = 'start'
): number {
	return tracks.reduce( ( closest, track, index ) => {
		const closestTrack = tracks[ closest ];
		const distance = Math.abs( track[ edge ] - position );
		const closestDistance = Math.abs( closestTrack[ edge ] - position );
		// Collapsed tracks can share an edge with an occupied track.
		// Prefer the occupied track when both are equally close.
		return distance < closestDistance ||
			( distance === closestDistance &&
				track.end > track.start &&
				closestTrack.end === closestTrack.start )
			? index
			: closest;
	}, 0 );
}

/**
 * Gets the 1-based track index at a position, splitting gaps at their centre.
 * Positions beyond the grid resolve to the nearest outer track.
 *
 * @param tracks   The grid tracks along one axis.
 * @param position The distance from the start of the grid along that axis.
 * @return The track index, or zero when there are no tracks.
 */
export function getTrackAtPosition( tracks: GridTrack[], position: number ) {
	return (
		tracks.findIndex(
			( track, index ) =>
				position <=
				( track.end + ( tracks[ index + 1 ]?.start ?? Infinity ) ) / 2
		) + 1
	);
}

/**
 * Maps a pointer or dragged block's leading edge to a grid cell, accounting
 * for transforms, the grid's size and right-to-left direction.
 *
 * @param surface              Element covering the grid's content area.
 * @param clientX              Horizontal client coordinate.
 * @param clientY              Vertical client coordinate.
 * @param tracks               Grid track measurements.
 * @param tracks.columns       Column tracks.
 * @param tracks.rows          Row tracks.
 * @param tracks.isRightToLeft Whether the grid is right-to-left.
 * @param snapToTrackStart     Whether to snap to the nearest track start.
 * @return Row and column indexes, and whether the pointer is inside the grid.
 */
export function getGridCellAtPointer(
	surface: HTMLElement,
	clientX: number,
	clientY: number,
	{ columns, rows, isRightToLeft }: GridTrackMeasurement,
	snapToTrackStart = false
) {
	const frame = getLayoutFrame( surface.parentElement );
	const bounds = getLayoutRect( surface, frame );
	if ( ! bounds.width || ! bounds.height ) {
		return { column: 0, row: 0, isInsideGrid: false };
	}
	const { x, y } = toLayoutPoint( frame, clientX, clientY );
	const left =
		( ( isRightToLeft ? bounds.right - x : x - bounds.left ) *
			surface.offsetWidth ) /
		bounds.width;
	const top = ( ( y - bounds.top ) * surface.offsetHeight ) / bounds.height;
	const getTrack = ( tracks: GridTrack[], position: number ) =>
		snapToTrackStart
			? getClosestTrack( tracks, position ) + 1
			: getTrackAtPosition( tracks, position );
	return {
		column: getTrack( columns, left ),
		row: getTrack( rows, top ),
		isInsideGrid:
			x >= bounds.left &&
			x <= bounds.right &&
			y >= bounds.top &&
			y <= bounds.bottom,
	};
}

/**
 * Gets the position in pixels of the track range covered by the given start
 * and end positions, as 1-based inclusive track indexes. Unlike
 * `getClosestTrack`, it includes every track the range overlaps.
 *
 * @param tracks An array of objects with the start and end
 *               position in pixels of each grid track.
 * @param start  The start position in pixels.
 * @param end    The end position in pixels.
 *
 * @return The first and last overlapped tracks, or undefined if none.
 */
export function getTrackRange(
	tracks: GridTrack[],
	start: number,
	end: number
): [ number, number ] | undefined {
	const first = tracks.findIndex( ( track ) => track.end > start + 0.1 );
	let last = tracks.length - 1;
	while ( last >= 0 && tracks[ last ].start >= end - 0.1 ) {
		last--;
	}
	if ( first < 0 || last < first ) {
		return undefined;
	}
	return [ first + 1, last + 1 ];
}

/**
 * Gets the bounds of a grid item relative to the start of its grid's tracks,
 * that is, inside the grid's border and padding. Accounts for CSS scaling and
 * right-to-left direction, so `left` is the inline start edge.
 *
 * @param gridElement The grid element.
 * @param element     The grid item element.
 * @param measurement A previously read grid measurement.
 *
 * @return The item's bounds, or undefined if the grid can't be measured.
 */
export function getRectInGrid(
	gridElement: HTMLElement,
	element: Element,
	measurement = getGridMeasurement( gridElement )
): { left: number; right: number; top: number; bottom: number } | undefined {
	if ( ! measurement ) {
		return undefined;
	}
	const bounds = element.getBoundingClientRect();
	return {
		left:
			( measurement.isRightToLeft
				? measurement.bounds.right - bounds.right
				: bounds.left - measurement.bounds.left ) /
				measurement.scaleX -
			measurement.inlineOffset,
		right:
			( measurement.isRightToLeft
				? measurement.bounds.right - bounds.left
				: bounds.right - measurement.bounds.left ) /
				measurement.scaleX -
			measurement.inlineOffset,
		top:
			( bounds.top - measurement.bounds.top ) / measurement.scaleY -
			measurement.topOffset,
		bottom:
			( bounds.bottom - measurement.bounds.top ) / measurement.scaleY -
			measurement.topOffset,
	};
}

export function getGridRect( gridElement: HTMLElement, rect: DOMRect ) {
	const gridColumnTracks = getGridTracks( gridElement, 'column' );
	const gridRowTracks = getGridTracks( gridElement, 'row' );
	const columnStart = getClosestTrack( gridColumnTracks, rect.left ) + 1;
	const rowStart = getClosestTrack( gridRowTracks, rect.top ) + 1;
	const columnEnd =
		getClosestTrack( gridColumnTracks, rect.right, 'end' ) + 1;
	const rowEnd = getClosestTrack( gridRowTracks, rect.bottom, 'end' ) + 1;
	return new GridRect( {
		columnStart,
		columnEnd,
		rowStart,
		rowEnd,
	} );
}

export function getGridItemRect( gridItemElement: HTMLElement ) {
	return getGridRect(
		// A grid item is inside its grid.
		gridItemElement.parentElement!,
		new window.DOMRect(
			gridItemElement.offsetLeft,
			gridItemElement.offsetTop,
			gridItemElement.offsetWidth,
			gridItemElement.offsetHeight
		)
	);
}

export function getGridInfo( gridElement: Element ): GridInfo {
	const {
		gridTemplateColumns,
		gridTemplateRows,
		borderTopWidth,
		borderRightWidth,
		borderBottomWidth,
		borderLeftWidth,
		paddingTop,
		paddingRight,
		paddingBottom,
		paddingLeft,
		color,
		gap,
	} = gridElement.ownerDocument.defaultView!.getComputedStyle( gridElement );

	const numColumns = gridTemplateColumns.split( ' ' ).length;
	const rows = gridTemplateRows.split( ' ' );
	const numRows = rows.length;
	const numItems = numColumns * numRows;
	return {
		numColumns,
		numRows,
		numItems,
		currentColor: color,
		style: {
			gridTemplateColumns,
			gridTemplateRows,
			// Preview rows beyond a manual grid retain its square cell height.
			gridAutoRows: rows[ 0 ],
			gap,
			inset: `
				calc(${ paddingTop } + ${ borderTopWidth })
				calc(${ paddingRight } + ${ borderRightWidth })
				calc(${ paddingBottom } + ${ borderBottomWidth })
				calc(${ paddingLeft } + ${ borderLeftWidth })
			`,
		},
	};
}
