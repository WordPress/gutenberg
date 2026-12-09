import clsx from 'clsx';
import type { ForwardedRef } from 'react';
import {
	useState,
	useEffect,
	useRef,
	forwardRef,
	useMemo,
} from '@wordpress/element';
import { useSelect, useDispatch } from '@wordpress/data';
import type { CurriedSelectorsOf } from '@wordpress/data';
import {
	__experimentalUseDropZone as useDropZone,
	useMergeRefs,
} from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { useBlockElement } from '../block-list/use-block-props/use-block-refs';
import BlockPopoverCover from '../block-popover/cover';
import {
	range,
	GridRect,
	getGridInfo,
	getGridItemRect,
	getGridItemMeasurements,
} from './utils';
import {
	getLandingPixelRect,
	getPixelRectFromGridRect,
} from './get-grid-drop-target';
import { getAlignmentGuides } from './get-alignment-guides';
import { useManualGridDropTarget } from './use-manual-grid-drop-target';
import { store as blockEditorStore } from '../../store';
import { useGetNumberOfBlocksBeforeCell } from './use-get-number-of-blocks-before-cell';
import ButtonBlockAppender from '../button-block-appender';
import { unlock } from '../../lock-unlock';
import type {
	AutoGridVisualizerProps,
	GridDropIndicatorProps,
	GridDropTarget,
	GridInfo,
	GridItemAttributes,
	GridItemMeasurements,
	GridPixelRect,
	GridVisualizerCellProps,
	GridVisualizerCellPosition,
	GridVisualizerDropLayerProps,
	GridVisualizerGridProps,
	GridVisualizerProps,
	ManualGridVisualizerProps,
} from './types';

export function GridVisualizer( {
	clientId,
	contentRef,
	parentLayout,
	childGridClientId,
}: GridVisualizerProps ) {
	const isDistractionFree = useSelect(
		( select ) =>
			select( blockEditorStore ).getSettings().isDistractionFree,
		[]
	);
	const gridElement = useBlockElement( clientId );

	if ( isDistractionFree || ! gridElement ) {
		return null;
	}

	const isManualGrid =
		parentLayout?.isManualPlacement &&
		// The experiment sets this global.
		(
			window as Window & {
				__experimentalEnableGridInteractivity?: boolean;
			}
		 ).__experimentalEnableGridInteractivity;
	return (
		<GridVisualizerGrid
			gridClientId={ clientId }
			gridElement={ gridElement }
			isManualGrid={ isManualGrid }
			ref={ contentRef }
			childGridClientId={ childGridClientId }
		/>
	);
}

const GridVisualizerGrid = forwardRef(
	(
		{
			gridClientId,
			gridElement,
			isManualGrid,
			childGridClientId,
		}: GridVisualizerGridProps,
		ref: ForwardedRef< HTMLDivElement >
	) => {
		const [ gridInfo, setGridInfo ] = useState( () =>
			getGridInfo( gridElement )
		);
		const isDroppingAllowed = useSelect(
			( select ) =>
				select( blockEditorStore ).isDraggingBlocks() &&
				!! getBlockToPlaceInGrid(
					select( blockEditorStore ),
					gridClientId
				),
			[ gridClientId ]
		);

		// Get the element for the child grid block so we can
		// compute its position and hide overlapping visualizer cells.
		// A missing client ID has no element.
		const childGridElement = useBlockElement( childGridClientId as string );

		// Compute the child grid block's rect from its position in the grid.
		// This works for both manual and non-manual grids.
		const childGridRect = useMemo( () => {
			if ( ! childGridElement ) {
				return null;
			}
			// Block elements are HTML elements.
			return getGridItemRect( childGridElement as HTMLElement );
		}, [ childGridElement ] );

		useEffect( () => {
			const resizeCallback = () =>
				setGridInfo( getGridInfo( gridElement ) );
			// Both border-box and content-box are observed as they may change
			// independently. This requires two observers because a single one
			// can’t be made to monitor both on the same element.
			const borderBoxSpy = new window.ResizeObserver( resizeCallback );
			borderBoxSpy.observe( gridElement, { box: 'border-box' } );
			const contentBoxSpy = new window.ResizeObserver( resizeCallback );
			contentBoxSpy.observe( gridElement );
			for ( const element of gridElement.children ) {
				contentBoxSpy.observe( element );
			}
			return () => {
				borderBoxSpy.disconnect();
				contentBoxSpy.disconnect();
			};
		}, [ gridElement ] );

		return (
			<BlockPopoverCover
				className={ clsx( 'block-editor-grid-visualizer', {
					'is-dropping-allowed': isDroppingAllowed,
					'is-manual-grid': isManualGrid,
					// Popovers in the block tools slots are hidden once a drag
					// has been over the block flow. A manual grid's stays, so
					// that its drop layer can take blocks from the block flow
					// and give them back.
					'is-shown-while-dragging': isManualGrid,
				} ) }
				clientId={ gridClientId }
				__unstablePopoverSlot="__unstable-block-tools-after"
			>
				<div
					ref={ ref }
					className="block-editor-grid-visualizer__grid"
					style={ gridInfo.style }
				>
					{ isManualGrid ? (
						<ManualGridVisualizer
							gridClientId={ gridClientId }
							gridElement={ gridElement }
							gridInfo={ gridInfo }
							childGridRect={ childGridRect }
						/>
					) : (
						<AutoGridVisualizer
							gridInfo={ gridInfo }
							childGridRect={ childGridRect }
						/>
					) }
				</div>
			</BlockPopoverCover>
		);
	}
);

function AutoGridVisualizer( {
	gridInfo,
	childGridRect,
}: AutoGridVisualizerProps ) {
	return range( 1, gridInfo.numRows ).map( ( row ) =>
		range( 1, gridInfo.numColumns ).map( ( column ) => {
			// Don't render visualizer cells for a selected child block
			// that is itself a grid, so that only the child's grid
			// visualizer is visible.
			let color = gridInfo.currentColor;
			if ( childGridRect?.contains( column, row ) ) {
				color = 'transparent';
			}
			return (
				<GridVisualizerCell
					key={ `${ row }-${ column }` }
					color={ color }
				/>
			);
		} )
	);
}

function ManualGridVisualizer( {
	gridClientId,
	gridElement,
	gridInfo,
	childGridRect,
}: ManualGridVisualizerProps ) {
	const [ dropTarget, setDropTarget ] = useState< GridDropTarget | null >(
		null
	);

	const gridItemStyles = useSelect(
		( select ) => {
			const { getBlockOrder, getBlockStyles } = unlock(
				select( blockEditorStore )
			);
			const blockOrder = getBlockOrder( gridClientId );
			return getBlockStyles( blockOrder );
		},
		[ gridClientId ]
	);
	const occupiedRects = useMemo( () => {
		const rects: GridRect[] = [];
		for ( const style of Object.values( gridItemStyles ) ) {
			const {
				columnStart,
				rowStart,
				columnSpan = 1,
				rowSpan = 1,
				// The style attribute is an object when set.
			} = ( style as GridItemAttributes[ 'style' ] )?.layout ?? {};
			if ( ! columnStart || ! rowStart ) {
				continue;
			}
			rects.push(
				new GridRect( {
					columnStart,
					rowStart,
					columnSpan,
					rowSpan,
				} )
			);
		}
		return rects;
	}, [ gridItemStyles ] );

	return (
		<>
			{ range( 1, gridInfo.numRows ).map( ( row ) =>
				range( 1, gridInfo.numColumns ).map( ( column ) => {
					// Don't render visualizer cells for a selected child block
					// that is itself a grid, so that only the child's grid
					// visualizer is visible.
					const isChildGridCell = childGridRect?.contains(
						column,
						row
					);
					const isCellOccupied = occupiedRects.some( ( rect ) =>
						rect.contains( column, row )
					);
					return (
						<GridVisualizerCell
							key={ `${ row }-${ column }` }
							color={ gridInfo.currentColor }
							lineStyle={
								isChildGridCell ? 'none' : 'contrasting'
							}
						>
							{ ! isCellOccupied && ! isChildGridCell && (
								<GridVisualizerAppender
									column={ column }
									row={ row }
									gridClientId={ gridClientId }
									gridInfo={ gridInfo }
								/>
							) }
						</GridVisualizerCell>
					);
				} )
			) }
			<GridVisualizerDropLayer
				gridClientId={ gridClientId }
				gridElement={ gridElement }
				gridInfo={ gridInfo }
				setDropTarget={ setDropTarget }
			/>
			{ dropTarget && <GridDropIndicator dropTarget={ dropTarget } /> }
		</>
	);
}

/**
 * A cell of the grid visualizer.
 *
 * @param props
 * @param props.color     The grid's text color.
 * @param props.lineStyle Lines in the grid's text color, a square that stands out on any background while a block is dragged into the grid, or no lines.
 * @param props.children  The cell's content.
 */
function GridVisualizerCell( {
	color,
	lineStyle = 'color',
	children,
}: GridVisualizerCellProps ) {
	return (
		<div
			className={ clsx( 'block-editor-grid-visualizer__cell', {
				'has-contrasting-lines': lineStyle === 'contrasting',
			} ) }
			style={ {
				boxShadow:
					lineStyle === 'color'
						? `inset 0 0 0 1px color-mix(in srgb, ${ color } 20%, #0000)`
						: undefined,
				color,
			} }
		>
			{ children }
		</div>
	);
}

function getPixelRectStyle( rect: GridPixelRect ) {
	return {
		left: rect.left,
		top: rect.top,
		width: rect.right - rect.left,
		height: rect.bottom - rect.top,
	};
}

/**
 * Gets the first of the blocks being dragged, if they can be placed in the
 * grid's cells.
 *
 * Blocks that can't be moved into the grid leave the grid's drop layer inert,
 * so they fall through to the block flow's drop zones.
 *
 * @param selectors    Block editor store selectors.
 * @param gridClientId Client ID of the grid block.
 *
 * @return The client ID of the first dragged block, or null.
 */
function getBlockToPlaceInGrid(
	selectors: CurriedSelectorsOf< typeof blockEditorStore >,
	gridClientId: string
): string | null {
	const {
		getDraggedBlockClientIds,
		getBlockParents,
		getBlockRootClientId,
		canMoveBlocks,
		canRemoveBlocks,
		canInsertBlocks,
	} = selectors;
	const clientIds = getDraggedBlockClientIds();
	const [ clientId ] = clientIds;
	if ( ! clientId ) {
		return null;
	}
	// A grid can't be dropped into itself or into a grid inside it.
	const targetParents = [ gridClientId, ...getBlockParents( gridClientId ) ];
	if ( clientIds.some( ( id ) => targetParents.includes( id ) ) ) {
		return null;
	}
	// The same checks as the drop itself, so that the layer only takes drags
	// it can place.
	if (
		! canMoveBlocks( clientIds ) ||
		! canInsertBlocks( clientIds, gridClientId )
	) {
		return null;
	}
	const sourceRootClientId = getBlockRootClientId( clientId );
	if (
		clientIds.some(
			( id ) => getBlockRootClientId( id ) !== sourceRootClientId
		) ||
		( sourceRootClientId !== gridClientId &&
			! canRemoveBlocks( clientIds ) )
	) {
		return null;
	}
	return clientId;
}

/**
 * A drop zone covering the whole grid. While blocks are dragged over it, it
 * shows the cells they would land in, which other blocks those cells
 * overlap, and which alignment guides to show.
 *
 * @param props
 * @param props.gridClientId  Client ID of the grid block.
 * @param props.gridElement   The grid element in the canvas.
 * @param props.gridInfo      Grid info, from `getGridInfo`.
 * @param props.setDropTarget Called with the drop target, or null.
 */
function GridVisualizerDropLayer( {
	gridClientId,
	gridElement,
	gridInfo,
	setDropTarget,
}: GridVisualizerDropLayerProps ) {
	const layerRef = useRef< HTMLDivElement >( null );
	const lastTargetRef = useRef< GridDropTarget | null >( null );
	// The grid measured when the drag started over it. Blocks don't move
	// until the drop, so it is measured again only when the grid resizes.
	const measurementsRef = useRef< {
		srcClientId: string;
		gridInfo: GridInfo;
		measurements: GridItemMeasurements;
	} | null >( null );
	const isDragging = useSelect(
		( select ) => select( blockEditorStore ).isDraggingBlocks(),
		[]
	);
	useEffect( () => {
		if ( ! isDragging ) {
			measurementsRef.current = null;
		}
	}, [ isDragging ] );
	const { getDrop, clearDrop, commitDrop } = useManualGridDropTarget(
		gridClientId,
		gridElement,
		gridInfo,
		isDragging
	);

	function clearDropTarget() {
		lastTargetRef.current = null;
		measurementsRef.current = null;
		clearDrop();
		setDropTarget( null );
	}

	function getMeasurements( srcClientId: string ) {
		const cached = measurementsRef.current;
		if (
			cached?.srcClientId === srcClientId &&
			cached.gridInfo === gridInfo
		) {
			return cached.measurements;
		}
		const measurements = getGridItemMeasurements(
			gridElement,
			srcClientId
		);
		measurementsRef.current = { srcClientId, gridInfo, measurements };
		return measurements;
	}

	function updateDropTarget( event: DragEvent ) {
		const layer = layerRef.current;
		const drop = layer ? getDrop( event, layer ) : undefined;
		if ( ! drop ) {
			clearDropTarget();
			return;
		}
		// The same drop is returned until the blocks would land elsewhere.
		const lastTarget = lastTargetRef.current;
		if ( lastTarget?.items === drop.items ) {
			return;
		}

		const { items, sourceRootClientId } = drop;
		const [ { clientId: srcClientId, rect: landing } ] = items;
		const { columnTracks, rowTracks, siblings } =
			getMeasurements( srcClientId );
		const [ landingPixelRect, ...otherLandingPixelRects ] = items.map(
			( { rect } ) => getLandingPixelRect( rect, columnTracks, rowTracks )
		);
		if (
			! landingPixelRect ||
			otherLandingPixelRects.some( ( rect ) => ! rect )
		) {
			clearDropTarget();
			return;
		}

		const draggedClientIds = items.map( ( { clientId } ) => clientId );
		const overlaps = siblings
			.filter(
				( { clientId } ) => ! draggedClientIds.includes( clientId )
			)
			.flatMap( ( sibling ) =>
				items
					.filter( ( { rect } ) =>
						sibling.rect.intersectsRect( rect )
					)
					.map( ( { rect } ) =>
						getPixelRectFromGridRect(
							new GridRect( {
								columnStart: Math.max(
									sibling.rect.columnStart,
									rect.columnStart
								),
								columnEnd: Math.min(
									sibling.rect.columnEnd,
									rect.columnEnd
								),
								rowStart: Math.max(
									sibling.rect.rowStart,
									rect.rowStart
								),
								rowEnd: Math.min(
									sibling.rect.rowEnd,
									rect.rowEnd
								),
							} ),
							columnTracks,
							rowTracks
						)
					)
			)
			.filter( ( rect ): rect is GridPixelRect => !! rect );

		const guides = getAlignmentGuides( {
			target: landingPixelRect,
			siblings: siblings
				.filter(
					( { clientId } ) => ! draggedClientIds.includes( clientId )
				)
				.map( ( sibling ) => sibling.pixelRect ),
			container: {
				left: 0,
				top: 0,
				right: columnTracks[ columnTracks.length - 1 ].end,
				bottom: rowTracks[ rowTracks.length - 1 ].end,
			},
		} );

		const target: GridDropTarget = {
			srcClientId,
			items,
			sourceRootClientId,
			landing,
			landingPixelRect,
			// Checked above.
			otherLandingPixelRects: otherLandingPixelRects as GridPixelRect[],
			overlaps,
			guides,
		};
		lastTargetRef.current = target;
		setDropTarget( target );
	}

	const dropZoneRef = useDropZone( {
		onDragOver: updateDropTarget,
		onDragLeave: clearDropTarget,
		onDragEnd: clearDropTarget,
		onDrop() {
			const target = lastTargetRef.current;
			clearDropTarget();
			if ( ! target ) {
				return;
			}
			commitDrop( target.items, target.sourceRootClientId );
		},
	} );

	return (
		<div
			ref={ useMergeRefs( [ layerRef, dropZoneRef ] ) }
			className="block-editor-grid-visualizer__drop-layer"
		/>
	);
}

function GridDropIndicator( { dropTarget }: GridDropIndicatorProps ) {
	const { landingPixelRect, otherLandingPixelRects, overlaps, guides } =
		dropTarget;
	return (
		<div
			className="block-editor-grid-visualizer__drop-indicator"
			aria-hidden="true"
		>
			<div
				className="block-editor-grid-visualizer__landing"
				style={ getPixelRectStyle( landingPixelRect ) }
			/>
			{ otherLandingPixelRects.map( ( rect, index ) => (
				<div
					key={ `landing-${ index }` }
					className="block-editor-grid-visualizer__landing"
					style={ getPixelRectStyle( rect ) }
				/>
			) ) }
			{ overlaps.map( ( rect, index ) => (
				<div
					key={ `overlap-${ index }` }
					className="block-editor-grid-visualizer__overlap"
					style={ getPixelRectStyle( rect ) }
				/>
			) ) }
			{ guides.map( ( guide, index ) => (
				<div
					key={ `guide-${ index }` }
					className={ clsx(
						'block-editor-grid-visualizer__guide',
						`is-${ guide.orientation }`,
						`is-${ guide.kind }`
					) }
					style={
						guide.orientation === 'vertical'
							? {
									left: guide.position,
									top: guide.start,
									height: guide.end - guide.start,
								}
							: {
									top: guide.position,
									left: guide.start,
									width: guide.end - guide.start,
								}
					}
				>
					{ guide.kind === 'container-center' && (
						<span className="block-editor-grid-visualizer__guide-label">
							{ __( 'Center' ) }
						</span>
					) }
				</div>
			) ) }
		</div>
	);
}

function GridVisualizerAppender( {
	column,
	row,
	gridClientId,
	gridInfo,
}: GridVisualizerCellPosition ) {
	const {
		updateBlockAttributes,
		moveBlocksToPosition,
		__unstableMarkNextChangeAsNotPersistent,
	} = useDispatch( blockEditorStore );

	const getNumberOfBlocksBeforeCell = useGetNumberOfBlocksBeforeCell(
		gridClientId,
		gridInfo.numColumns
	);

	return (
		<ButtonBlockAppender
			rootClientId={ gridClientId }
			className="block-editor-grid-visualizer__appender"
			// @ts-expect-error The appender ignores `style`.
			style={ {
				color: gridInfo.currentColor,
			} }
			onSelect={ ( block ) => {
				if ( ! block ) {
					return;
				}
				updateBlockAttributes( block.clientId, {
					style: {
						layout: {
							columnStart: column,
							rowStart: row,
						},
					},
				} );
				__unstableMarkNextChangeAsNotPersistent();
				moveBlocksToPosition(
					[ block.clientId ],
					gridClientId,
					gridClientId,
					getNumberOfBlocksBeforeCell( column, row )
				);
			} }
		/>
	);
}
