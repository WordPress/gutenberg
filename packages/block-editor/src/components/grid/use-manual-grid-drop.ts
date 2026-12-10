import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { store as blockEditorStore } from '../../store';
import { hasViewportBlockStyleState } from '../../hooks/block-style-state';
import { isPlainObject } from '../../utils/object';
import { useGetNumberOfBlocksBeforeCell } from './use-get-number-of-blocks-before-cell';
import {
	getGridChildUpdates,
	isUnstackingEdit,
} from './use-update-grid-child-layout';
import type { GridBlockAttributes, GridBlockStyle } from './mobile-stacking';
import type { GridDropBlock, GridDropPlacement } from './types';

type ManualGridDropItem = GridDropBlock & GridDropPlacement;

/**
 * Returns a callback that applies a manual grid drop.
 *
 * The callback updates each dropped block's grid position and spans for its
 * selected style state. A drop on mobile into a grid that stacks there turns
 * stacking off, and a block dropped past the last row of the grid grows it,
 * as any other change to a grid item does (see `getGridChildUpdates`).
 * For default viewport drops, it places dropped blocks among existing siblings
 * by starting row, then by starting column, so the DOM follows the grid's
 * reading order. The existing siblings keep their relative order.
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
		const updates: Record< string, GridBlockAttributes > = {};
		const gridAttributes = getBlockAttributes( gridClientId );
		const isUnstacking = items.some( ( { selectedState } ) =>
			// A dragged block has a selected style state.
			isUnstackingEdit( selectedState!, gridAttributes )
		);
		for ( const {
			clientId,
			attributes,
			selectedState,
			rect,
			layout,
		} of items ) {
			// Each block's change builds on the ones before it, which can
			// have unstacked or grown the grid.
			Object.assign(
				updates,
				getGridChildUpdates( {
					clientId,
					style: ( updates[ clientId ]?.style ??
						( isPlainObject( attributes.style )
							? attributes.style
							: undefined ) ) as GridBlockStyle | undefined,
					change: layout ?? {
						columnStart: rect.columnStart,
						rowStart: rect.rowStart,
						columnSpan: rect.columnSpan,
						rowSpan: rect.rowSpan,
					},
					// A dragged block has a selected style state.
					selectedState: selectedState!,
					gridClientId,
					gridAttributes: {
						...gridAttributes,
						...updates[ gridClientId ],
					},
					children: getBlockOrder( gridClientId ).map(
						( childClientId: string ) => ( {
							clientId: childClientId,
							attributes: {
								...getBlockAttributes( childClientId ),
								...updates[ childClientId ],
							},
						} )
					),
				} )
			);
		}
		const hasViewportPlacement = items.some( ( { selectedState } ) =>
			hasViewportBlockStyleState( selectedState )
		);
		const reorderSelection = ! hasViewportPlacement && items.length > 1;
		registry.batch( () => {
			updateBlockAttributes( Object.keys( updates ), updates, {
				uniqueByBlock: true,
			} );
			// Reparent the whole selection together, so move permissions are
			// checked against the same source and destination state.
			if (
				sourceRootClientId !== gridClientId ||
				( ! hasViewportPlacement && ! reorderSelection )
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
		if ( isUnstacking ) {
			// Looked up when needed, as only editors with notices show it.
			registry
				.dispatch( noticesStore )
				.createInfoNotice(
					__( 'Stack on mobile turned off for this grid.' ),
					{
						type: 'snackbar',
						id: 'block-editor/grid-unstacked-on-mobile',
					}
				);
		}
	};
}
