import { useContext, useEffect, useRef } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import { BlockRefs } from '../provider/block-refs-provider';
import { blockDragOffsets } from '../block-draggable/drag-offset';
import {
	DEFAULT_BLOCK_STYLE_STATE,
	getStyleForState,
} from '../../hooks/block-style-state';
import { isPlainObject } from '../../utils/object';
import { getLayoutFrame, getLayoutRect, toLayoutPoint } from '../../utils/dom';
import { getGridTracks, getClosestTrack } from './utils';
import { useManualGridDrop } from './use-manual-grid-drop';
import {
	getManualGridDropRects,
	getManualGridDropSpans,
	getManualGridDropTrackSizes,
} from './manual-grid-drop';
import type { GridDropSpans, GridDropTrackSizes } from './manual-grid-drop';
import type {
	GridDropBlock,
	GridDropPlacement,
	GridInfo,
	GridTrack,
} from './types';

/**
 * A position over a grid's drop zone, in client coordinates.
 */
export type ManualGridDropPointer = Pick< DragEvent, 'clientX' | 'clientY' >;

/**
 * Where a drag is over a grid's drop zone.
 */
export interface ManualGridDropPoint {
	/**
	 * Distance from the drop zone's inline start edge to the dragged block's
	 * leading top corner, or to the pointer when the block's grab point isn't
	 * known, in the drop zone's layout pixels.
	 */
	inlineStart: number;
	/** Distance from the drop zone's top edge, in its layout pixels. */
	top: number;
	/** The column the drag is over. */
	column: number;
	/** The row the drag is over. */
	row: number;
	/** Whether the position is the dragged block's corner, not the pointer. */
	hasDragOffset: boolean;
	/** Whether the grid's columns run right to left. */
	isRightToLeft: boolean;
}

/**
 * Where the dragged blocks would land in a manual grid.
 */
export interface ManualGridDrop {
	items: ( GridDropBlock & GridDropPlacement )[];
	sourceRootClientId: string | null;
	preserveRelativePositions: boolean;
	column: number;
	row: number;
}

/**
 * Works out where blocks dragged over a manual grid's drop zone would land,
 * and returns a callback that drops them there.
 *
 * The dragged block's leading top corner snaps to the closest cell, keeping
 * the point where the block was grabbed. Blocks from outside the grid are
 * measured to find the cells they need, and a selection of blocks keeps its
 * arrangement when it comes from a manual grid.
 *
 * @param gridClientId Client ID of the destination grid.
 * @param gridElement  The grid element in the canvas.
 * @param gridInfo     Grid info, from `getGridInfo`.
 * @param isDragging   Whether blocks are being dragged.
 * @return Functions to locate a drag, to find its drop, and to commit one.
 */
export function useManualGridDropTarget(
	gridClientId: string,
	gridElement: Element,
	gridInfo: GridInfo,
	isDragging: boolean
) {
	const { refsMap } = useContext( BlockRefs );
	const tracksRef = useRef< {
		gridInfo: GridInfo;
		columns: GridTrack[];
		rows: GridTrack[];
		isRightToLeft: boolean;
	} | null >( null );
	const {
		getBlockAttributes,
		getBlockRootClientId,
		canInsertBlocks,
		canMoveBlocks,
		canRemoveBlocks,
		getBlockParents,
		getDraggedBlockClientIds,
		getSelectedBlockStyleState,
	} = unlock( useSelect( blockEditorStore ) );
	const dropCacheRef = useRef< {
		clientIds: string[];
		gridElement: Element;
		gridInfo: GridInfo;
		trackSizes?: GridDropTrackSizes | null;
		blocks: Map<
			string,
			GridDropBlock & {
				layout: Record< string, unknown >;
				spans: GridDropSpans;
			}
		>;
		preview?: ManualGridDrop;
	} | null >( null );
	const commitDrop = useManualGridDrop( gridClientId, gridInfo.numColumns );
	useEffect( () => {
		if ( ! isDragging ) {
			dropCacheRef.current = null;
		}
	}, [ isDragging ] );

	/**
	 * Locates a drag over the drop zone.
	 *
	 * @param pointer  The pointer position, in client coordinates.
	 * @param dropZone The drop zone, a child of the grid's overlay.
	 * @return The position, or undefined if it can't be measured.
	 */
	function getDropPoint(
		pointer: ManualGridDropPointer,
		dropZone: HTMLElement
	): ManualGridDropPoint | undefined {
		const [ srcClientId ]: string[] = getDraggedBlockClientIds();
		// One continuous surface includes the gutters between cells.
		const grid = dropZone.parentElement!;
		if ( tracksRef.current?.gridInfo !== gridInfo ) {
			tracksRef.current = {
				gridInfo,
				columns: getGridTracks( grid, 'column' ),
				rows: getGridTracks( grid, 'row' ),
				isRightToLeft:
					grid.ownerDocument.defaultView!.getComputedStyle( grid )
						.direction === 'rtl',
			};
		}
		const { columns, rows, isRightToLeft } = tracksRef.current;
		let { clientX, clientY } = pointer;
		const blockElement = srcClientId
			? refsMap.get( srcClientId )
			: undefined;
		const dragOffset = blockElement
			? blockDragOffsets.get( blockElement )
			: undefined;
		if ( dragOffset && blockElement ) {
			const corner = isRightToLeft ? 'topRight' : 'topLeft';
			let { x, y } = dragOffset[ corner ];
			const frame = blockElement.ownerDocument.defaultView
				?.frameElement as HTMLElement | null;
			if ( frame && frame.ownerDocument === dropZone.ownerDocument ) {
				const frameBounds = frame.getBoundingClientRect();
				x *= frameBounds.width / frame.offsetWidth;
				y *= frameBounds.height / frame.offsetHeight;
			}
			clientX -= x;
			clientY -= y;
		}
		// Measure the pointer or dragged corner in the overlay's grid axes.
		const layoutFrame = getLayoutFrame( grid );
		const bounds = getLayoutRect( dropZone, layoutFrame );
		if ( ! bounds.width || ! bounds.height ) {
			return;
		}
		const { x, y } = toLayoutPoint( layoutFrame, clientX, clientY );
		const inlineStart =
			( ( isRightToLeft ? bounds.right - x : x - bounds.left ) *
				dropZone.offsetWidth ) /
			bounds.width;
		const top =
			( ( y - bounds.top ) * dropZone.offsetHeight ) / bounds.height;
		// Snap the visual's leading edge, retaining the point where the block
		// was grabbed. Larger blocks then switch halfway between cell starts
		// when moving left or up, just as single-cell blocks do.
		const getTrack = ( tracks: GridTrack[], position: number ) =>
			dragOffset
				? getClosestTrack( tracks, position ) + 1
				: tracks.findIndex(
						( track, index ) =>
							position <=
							( track.end +
								( tracks[ index + 1 ]?.start ?? Infinity ) ) /
								2
				  ) + 1;
		const column = getTrack( columns, inlineStart );
		const row = getTrack( rows, top );
		if ( ! column || ! row ) {
			return;
		}
		return {
			inlineStart,
			top,
			column,
			row,
			hasDragOffset: !! dragOffset,
			isRightToLeft,
		};
	}

	/**
	 * Finds where the dragged blocks would land.
	 *
	 * @param pointer  The pointer position, in client coordinates.
	 * @param dropZone The drop zone, a child of the grid's overlay.
	 * @return The drop, or undefined if the blocks can't be dropped here.
	 */
	function getDrop(
		pointer: ManualGridDropPointer,
		dropZone: HTMLElement
	): ManualGridDrop | undefined {
		const clientIds: string[] = getDraggedBlockClientIds();
		const [ srcClientId ] = clientIds;
		const targetParents = [
			gridClientId,
			...getBlockParents( gridClientId ),
		];
		if (
			! srcClientId ||
			clientIds.some( ( clientId ) =>
				targetParents.includes( clientId )
			) ||
			! canMoveBlocks( clientIds ) ||
			! canInsertBlocks( clientIds, gridClientId )
		) {
			return;
		}
		const sourceRootClientId = getBlockRootClientId( srcClientId );
		if (
			clientIds.some(
				( clientId ) =>
					getBlockRootClientId( clientId ) !== sourceRootClientId
			) ||
			( sourceRootClientId !== gridClientId &&
				! canRemoveBlocks( clientIds ) )
		) {
			return;
		}
		const sourceLayout = sourceRootClientId
			? getBlockAttributes( sourceRootClientId )?.layout
			: undefined;
		const preserveRelativePositions =
			sourceRootClientId === gridClientId ||
			( isPlainObject( sourceLayout ) &&
				sourceLayout.type === 'grid' &&
				sourceLayout.isManualPlacement === true );
		const point = getDropPoint( pointer, dropZone );
		if ( ! point ) {
			return;
		}
		const { column, row } = point;
		if (
			dropCacheRef.current?.clientIds !== clientIds ||
			dropCacheRef.current.gridElement !== gridElement ||
			dropCacheRef.current.gridInfo !== gridInfo
		) {
			dropCacheRef.current = {
				clientIds,
				gridElement,
				gridInfo,
				blocks: new Map(),
			};
		}
		const cache = dropCacheRef.current;
		for ( const clientId of clientIds ) {
			const attributes = getBlockAttributes( clientId );
			if ( ! attributes ) {
				return;
			}
			const selectedState = getSelectedBlockStyleState( clientId );
			const cachedBlock = cache.blocks.get( clientId );
			if (
				cachedBlock &&
				cachedBlock.attributes === attributes &&
				cachedBlock.selectedState?.viewport ===
					selectedState?.viewport &&
				cachedBlock.selectedState?.pseudo === selectedState?.pseudo
			) {
				continue;
			}
			const style = isPlainObject( attributes.style )
				? attributes.style
				: undefined;
			const stateStyle = getStyleForState( style, {
				...selectedState,
				pseudo: DEFAULT_BLOCK_STYLE_STATE.pseudo,
			} );
			const layout = {
				...( isPlainObject( style?.layout ) ? style.layout : {} ),
				...( isPlainObject( stateStyle?.layout )
					? stateStyle.layout
					: {} ),
			};
			const element = refsMap.get( clientId );
			// Items already in this grid retain their size, including user overrides.
			const incomingElement =
				element?.parentElement === gridElement ? undefined : element;
			if ( incomingElement && cache.trackSizes === undefined ) {
				cache.trackSizes = getManualGridDropTrackSizes( gridElement );
			}
			cache.blocks.set( clientId, {
				clientId,
				attributes,
				selectedState,
				layout,
				spans: getManualGridDropSpans(
					incomingElement,
					layout,
					gridInfo.numColumns,
					cache.trackSizes
				),
			} );
			cache.preview = undefined;
		}
		const previousDrop = cache.preview;
		if (
			previousDrop &&
			previousDrop.sourceRootClientId === sourceRootClientId &&
			previousDrop.preserveRelativePositions ===
				preserveRelativePositions &&
			previousDrop.column === column &&
			previousDrop.row === row
		) {
			return previousDrop;
		}
		const blocks = clientIds.map(
			( clientId ) => cache.blocks.get( clientId )!
		);
		const rects = getManualGridDropRects(
			blocks,
			column,
			row,
			gridInfo.numColumns,
			preserveRelativePositions
		);
		cache.preview = {
			items: blocks.map(
				( { clientId, attributes, selectedState }, index ) => ( {
					clientId,
					attributes,
					selectedState,
					rect: rects[ index ],
				} )
			),
			sourceRootClientId,
			preserveRelativePositions,
			column,
			row,
		};
		return cache.preview;
	}

	/**
	 * Forgets the last drop found, so that the next one is worked out again.
	 */
	function clearDrop() {
		if ( dropCacheRef.current ) {
			dropCacheRef.current.preview = undefined;
		}
	}

	return { getDropPoint, getDrop, clearDrop, commitDrop };
}
