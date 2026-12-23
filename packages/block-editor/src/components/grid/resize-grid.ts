import type { Block } from '@wordpress/blocks';
import type { DataRegistry } from '@wordpress/data';
import {
	DEFAULT_BLOCK_STYLE_STATE,
	getStyleForState,
	setStyleForState,
} from '../../hooks/block-style-state';
import { getUpdatedChildLayoutStyle } from '../../hooks/layout-child-utils';
import { store as blockEditorStore } from '../../store';
import { isPlainObject } from '../../utils/object';
import { getRequiredGridRowCount, GridRect } from './utils';
import type { BlockStyleState, ChildLayoutBlockStyle } from '../../hooks/types';
import type { GridItemLayout } from './types';
import type { Layout } from '../../layouts/types';

function isPositiveInteger( value: unknown ): value is number {
	return (
		typeof value === 'number' && Number.isSafeInteger( value ) && value > 0
	);
}

/**
 * Finds an unoccupied rectangle in a single row, within the grid's columns.
 *
 * @param rect        The candidate rectangle.
 * @param occupied    Rectangles occupied by other items.
 * @param columnCount Number of grid columns.
 * @return The first available rectangle, if any.
 */
function findAvailableRect(
	rect: GridRect,
	occupied: GridRect[],
	columnCount: number
): GridRect | undefined {
	while ( rect.columnEnd <= columnCount ) {
		const intersecting = occupied.find( ( other ) =>
			other.intersectsRect( rect )
		);
		if ( ! intersecting ) {
			return rect;
		}
		rect = new GridRect( {
			columnStart: intersecting.columnEnd + 1,
			rowStart: rect.rowStart,
			columnSpan: rect.columnSpan,
			rowSpan: rect.rowSpan,
		} );
	}
}

/**
 * Fits grid items into a reduced column count in the selected viewport.
 * Preserve placements that still fit, letting out-of-bounds auto-grid
 * items flow into available cells and relocating manual-grid items.
 *
 * @param blocks            The grid's direct children.
 * @param columnCount       The new column count.
 * @param isManualPlacement Whether the grid uses manual placement.
 * @param selectedState     The viewport being edited.
 * @return Child attribute updates and the number of rows occupied by placed items.
 */
function getGridResizeUpdates(
	blocks: Block[],
	columnCount: number,
	isManualPlacement: boolean | undefined,
	selectedState: BlockStyleState
) {
	const updates: Record<
		string,
		{ style: ChildLayoutBlockStyle | undefined }
	> = {};
	const occupied: GridRect[] = [];
	const items = blocks.map( ( { clientId, attributes } ) => {
		const style = isPlainObject( attributes.style )
			? ( attributes.style as ChildLayoutBlockStyle )
			: undefined;
		const viewportStyle = getStyleForState( style, {
			viewport: selectedState.viewport,
			pseudo: DEFAULT_BLOCK_STYLE_STATE.pseudo,
		} );
		const layout = {
			...( isPlainObject( style?.layout ) ? style.layout : {} ),
			...( isPlainObject( viewportStyle?.layout )
				? viewportStyle.layout
				: {} ),
		};
		const columnStart = isPositiveInteger( layout.columnStart )
			? layout.columnStart
			: undefined;
		const rowStart = isPositiveInteger( layout.rowStart )
			? layout.rowStart
			: undefined;
		const columnSpan = isPositiveInteger( layout.columnSpan )
			? Math.min( layout.columnSpan, columnCount )
			: 1;
		const rowSpan = isPositiveInteger( layout.rowSpan )
			? layout.rowSpan
			: 1;
		const changes: GridItemLayout = {};
		if (
			isPositiveInteger( layout.columnSpan ) &&
			layout.columnSpan > columnCount
		) {
			changes.columnSpan = columnSpan;
		}
		const rect = new GridRect( {
			columnStart,
			rowStart,
			columnSpan,
			rowSpan,
		} );
		const needsPlacement =
			rect.columnEnd > columnCount ||
			( isManualPlacement && ( ! columnStart || ! rowStart ) );
		if ( columnStart && rowStart && ! needsPlacement ) {
			occupied.push( rect );
		}
		return {
			clientId,
			style,
			columnStart,
			rowStart,
			rect,
			changes,
			needsPlacement,
		};
	} );

	// Row-locked auto-grid items are placed in block order before other
	// auto-placed items. Track their positions to avoid creating implicit columns.
	const rowLockedRects: GridRect[] = [];
	for ( const {
		clientId,
		style,
		columnStart,
		rowStart,
		rect,
		changes,
		needsPlacement,
	} of items ) {
		if ( needsPlacement && isManualPlacement ) {
			// A new position can become available when an occupied rectangle
			// ends. Skip rows where every candidate would still be blocked.
			const rows = [
				rect.rowStart,
				...occupied
					.map( ( other ) => other.rowEnd + 1 )
					.filter( ( row ) => row > rect.rowStart ),
			].sort( ( a, b ) => a - b );
			let candidate = new GridRect( {
				rowStart: rows[ rows.length - 1 ],
				columnSpan: rect.columnSpan,
				rowSpan: rect.rowSpan,
			} );
			for ( const row of rows ) {
				const available = findAvailableRect(
					new GridRect( {
						rowStart: row,
						columnSpan: rect.columnSpan,
						rowSpan: rect.rowSpan,
					} ),
					occupied,
					columnCount
				);
				if ( available ) {
					candidate = available;
					break;
				}
			}
			changes.columnStart = candidate.columnStart;
			changes.rowStart = candidate.rowStart;
			occupied.push( candidate );
		} else if ( needsPlacement ) {
			// A null start explicitly clears a position inherited from the base style.
			changes.columnStart = null;
			changes.rowStart = null;
		} else if ( ! columnStart && rowStart ) {
			const firstColumn = rowLockedRects.reduce(
				( start, other ) =>
					other.rowStart <= rect.rowEnd &&
					other.rowEnd >= rect.rowStart
						? Math.max( start, other.columnEnd + 1 )
						: start,
				1
			);
			const candidate = findAvailableRect(
				new GridRect( {
					columnStart: firstColumn,
					rowStart,
					columnSpan: rect.columnSpan,
					rowSpan: rect.rowSpan,
				} ),
				occupied,
				columnCount
			);
			if ( candidate ) {
				rowLockedRects.push( candidate );
				occupied.push( candidate );
			} else {
				changes.rowStart = null;
			}
		}
		if ( Object.keys( changes ).length ) {
			updates[ clientId ] = {
				style: getUpdatedChildLayoutStyle(
					style,
					changes,
					selectedState
				),
			};
		}
	}

	return {
		updates,
		rowCount: getRequiredGridRowCount( occupied, 0 ),
	};
}

/**
 * Updates a grid's viewport layout and fits its children if the column count
 * decreases. Batch the changes so the grid and its children update together.
 *
 * @param options                    Options.
 * @param options.registry           Editor data registry.
 * @param options.clientId           Client ID of the grid being edited.
 * @param options.defaultBlockLayout Default layout from block support.
 * @param options.selectedState      The viewport being edited.
 * @param options.updateLayout       Applies the parent layout change.
 */
export function updateGridLayoutForViewport( {
	registry,
	clientId,
	defaultBlockLayout,
	selectedState,
	updateLayout,
}: {
	registry: DataRegistry;
	clientId: string;
	defaultBlockLayout?: Layout;
	selectedState: BlockStyleState;
	updateLayout: () => void;
} ) {
	const { getBlockAttributes, getBlocks, getMultiSelectedBlockClientIds } =
		registry.select( blockEditorStore );
	const { updateBlockAttributes } = registry.dispatch( blockEditorStore );
	const selectedClientIds = getMultiSelectedBlockClientIds();
	const gridClientIds = selectedClientIds.length
		? selectedClientIds
		: [ clientId ];
	const getGridLayout = ( id: string ) => {
		const attributes = getBlockAttributes( id );
		const style = isPlainObject( attributes?.style )
			? attributes.style
			: undefined;
		const viewportStyle = getStyleForState( style, selectedState );
		const layout = {
			...( isPlainObject( attributes?.layout )
				? attributes.layout
				: defaultBlockLayout ),
			...( isPlainObject( viewportStyle?.layout )
				? viewportStyle.layout
				: {} ),
		} as Layout;
		return { layout, style, viewportStyle };
	};
	const previousLayouts = gridClientIds.map( getGridLayout );
	registry.batch( () => {
		// Preserve the regular attribute update behavior for multiselection.
		updateLayout();
		for ( const [ index, id ] of gridClientIds.entries() ) {
			const {
				layout: { columnCount, rowCount, isManualPlacement },
				style,
				viewportStyle,
			} = getGridLayout( id );
			const previousCount = previousLayouts[ index ].layout.columnCount;
			if (
				! isPositiveInteger( columnCount ) ||
				( isPositiveInteger( previousCount ) &&
					columnCount >= previousCount )
			) {
				continue;
			}
			const { updates, rowCount: requiredRowCount } =
				getGridResizeUpdates(
					getBlocks( id ),
					columnCount,
					isManualPlacement,
					selectedState
				);
			if ( isManualPlacement && requiredRowCount > ( rowCount ?? 3 ) ) {
				updates[ id ] = {
					style: setStyleForState( style, selectedState, {
						...viewportStyle,
						layout: {
							...( isPlainObject( viewportStyle?.layout )
								? viewportStyle.layout
								: {} ),
							rowCount: requiredRowCount,
						},
					} ),
				};
			}
			if ( Object.keys( updates ).length ) {
				updateBlockAttributes( Object.keys( updates ), updates, {
					uniqueByBlock: true,
				} );
			}
		}
	} );
}
