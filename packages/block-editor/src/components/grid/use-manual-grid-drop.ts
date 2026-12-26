import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '../../store';
import { getUpdatedChildLayoutStyle } from '../../hooks/layout-child-utils';
import { hasViewportBlockStyleState } from '../../hooks/block-style-state';
import { isPlainObject } from '../../utils/object';
import type { ChildLayoutBlockStyle } from '../../hooks/types';
import { useGetNumberOfBlocksBeforeCell } from './use-get-number-of-blocks-before-cell';
import { getOverlappingGridItems } from './utils';
import type { GridDropBlock, GridDropPlacement } from './types';

type ManualGridDropItem = GridDropBlock & GridDropPlacement;

/**
 * Returns a callback that applies a manual grid drop.
 *
 * The callback updates each dropped block's grid position and spans for its
 * selected style state.
 * For default viewport drops, it places dropped blocks among existing siblings
 * by starting row, then by starting column, so the DOM follows the grid's
 * reading order. The existing siblings keep their relative order.
 * Blocks dropped within the same grid keep their order if any of them overlaps
 * another item, because block order is also the stacking order.
 *
 * @param gridClientId Client ID of the destination grid.
 * @param numColumns   Number of columns in the destination grid.
 * @return Drop handler that takes the placed items and source root client ID.
 */
export function useManualGridDrop( gridClientId: string, numColumns: number ) {
	const registry = useRegistry();
	const {
		getBlockAttributes,
		getBlockOrder,
		getBlockRootClientId,
		getSelectedBlockClientIds,
	} = useSelect( blockEditorStore );
	const {
		updateBlockAttributes,
		moveBlocksToPosition,
		moveBlockToPosition,
		selectBlock,
		__unstableMarkLastChangeAsPersistent,
	} = useDispatch( blockEditorStore );
	const getNumberOfBlocksBeforeCell = useGetNumberOfBlocksBeforeCell(
		gridClientId,
		numColumns
	);
	const getCellIndex = ( {
		columnStart,
		rowStart,
	}: {
		columnStart: number;
		rowStart: number;
	} ) => ( rowStart - 1 ) * numColumns + columnStart - 1;

	function moveSelectionIntoReadingOrder(
		items: ManualGridDropItem[],
		clientIds: string[]
	) {
		const draggedIds = new Set( clientIds );
		const selectedIds = getSelectedBlockClientIds();
		const isMovingWholeSelection =
			selectedIds.length === draggedIds.size &&
			selectedIds.every( ( clientId ) => draggedIds.has( clientId ) );
		const siblings = getBlockOrder( gridClientId ).filter(
			( clientId ) => ! draggedIds.has( clientId )
		);
		const siblingCells = siblings
			.map( ( clientId ) => {
				const style = getBlockAttributes( clientId )?.style;
				const layout =
					isPlainObject( style ) && isPlainObject( style.layout )
						? style.layout
						: {};
				const { columnStart, rowStart } = layout;
				return typeof columnStart === 'number' &&
					Number.isFinite( columnStart ) &&
					typeof rowStart === 'number' &&
					Number.isFinite( rowStart )
					? getCellIndex( { columnStart, rowStart } )
					: Infinity;
			} )
			.sort( ( a, b ) => a - b );
		const orderedItems = items.toSorted(
			( a, b ) => getCellIndex( a.rect ) - getCellIndex( b.rect )
		);

		// Work backwards so each item can be inserted before a sibling or an
		// already placed item. Keep the other siblings in their existing order.
		let siblingIndex = siblings.length;
		let nextClientId: string | undefined;
		for ( let i = orderedItems.length - 1; i >= 0; i-- ) {
			const { clientId, rect } = orderedItems[ i ];
			const cellIndex = getCellIndex( rect );
			while (
				siblingIndex > 0 &&
				siblingCells[ siblingIndex - 1 ] >= cellIndex
			) {
				nextClientId = siblings[ --siblingIndex ];
			}

			const order = getBlockOrder( gridClientId );
			const fromIndex = order.indexOf( clientId );
			const nextIndex = nextClientId
				? order.indexOf( nextClientId )
				: order.length;
			const toIndex = fromIndex < nextIndex ? nextIndex - 1 : nextIndex;
			if ( fromIndex !== toIndex ) {
				moveBlockToPosition(
					clientId,
					gridClientId,
					gridClientId,
					toIndex
				);
			}
			nextClientId = clientId;
		}

		// Keep focus on the first moved block if the selection range now
		// includes a sibling. An exact selection would need non-contiguous IDs.
		if (
			isMovingWholeSelection &&
			getSelectedBlockClientIds().some(
				( clientId ) => ! draggedIds.has( clientId )
			)
		) {
			selectBlock( orderedItems[ 0 ].clientId );
		}
	}

	return (
		items: ManualGridDropItem[],
		sourceRootClientId: string | null
	) => {
		const clientIds = items.map( ( { clientId } ) => clientId );
		const updates: Record<
			string,
			{ style: ChildLayoutBlockStyle | undefined }
		> = {};
		for ( const { clientId, attributes, selectedState, rect } of items ) {
			updates[ clientId ] = {
				style: getUpdatedChildLayoutStyle(
					isPlainObject( attributes.style )
						? ( attributes.style as ChildLayoutBlockStyle )
						: undefined,
					{
						columnStart: rect.columnStart,
						rowStart: rect.rowStart,
						columnSpan: rect.columnSpan,
						rowSpan: rect.rowSpan,
					},
					selectedState
				),
			};
		}
		const hasViewportPlacement = items.some( ( { selectedState } ) =>
			hasViewportBlockStyleState( selectedState )
		);
		registry.batch( () => {
			updateBlockAttributes( clientIds, updates, {
				uniqueByBlock: true,
			} );
			const keepOrder =
				hasViewportPlacement ||
				( sourceRootClientId === gridClientId &&
					items.some(
						( { clientId, rect } ) =>
							getOverlappingGridItems(
								{ getBlockAttributes, getBlockOrder },
								gridClientId,
								clientId,
								rect
							).length > 0
					) );
			const reorderSelection = ! keepOrder && items.length > 1;
			// Reparent the whole selection together, so move permissions are
			// checked against the same source and destination state.
			if (
				sourceRootClientId !== gridClientId ||
				( ! keepOrder && ! reorderSelection )
			) {
				const firstRect = items.reduce(
					( first, { rect } ) =>
						getCellIndex( rect ) < getCellIndex( first )
							? rect
							: first,
					items[ 0 ].rect
				);
				moveBlocksToPosition(
					clientIds,
					sourceRootClientId,
					gridClientId,
					getNumberOfBlocksBeforeCell(
						firstRect.columnStart,
						firstRect.rowStart
					)
				);
			}
			if (
				reorderSelection &&
				getBlockRootClientId( clientIds[ 0 ] ) === gridClientId
			) {
				moveSelectionIntoReadingOrder( items, clientIds );
			}
			// Commit placement and order together, including consecutive drops
			// that update the same style attributes without changing block order.
			__unstableMarkLastChangeAsPersistent();
		} );
	};
}
