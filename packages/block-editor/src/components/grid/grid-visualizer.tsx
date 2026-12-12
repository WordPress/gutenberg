import clsx from 'clsx';
import fastDeepEqual from 'fast-deep-equal/es6/index.js';
import type { ForwardedRef, RefObject } from 'react';
import type { Block } from '@wordpress/blocks';
import {
	useState,
	useEffect,
	forwardRef,
	memo,
	useMemo,
	useRef,
	createPortal,
} from '@wordpress/element';
import { useSelect, useDispatch } from '@wordpress/data';
import type { CurriedSelectorsOf } from '@wordpress/data';
import { cloneBlock } from '@wordpress/blocks';
import {
	__experimentalUseDropZone as useDropZone,
	useEvent,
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
	getBoundingGridRect,
	getGridItemMeasurements,
	getGridTrackPositions,
	getGridRectFromPixelRect,
	getInserterDragBlockNames,
} from './utils';
import { getRotatedBoundingRect } from '../../utils/rotation';
import { useInserterDragBlockNames } from './use-inserter-drag-block-names';
import { parseDropEvent } from '../use-on-block-drop';
import {
	getFreeGridDropTarget,
	getGridCellAtPoint,
	getLandingPixelRect,
} from './get-grid-drop-target';
import { getGridPlacementFromPixelRect } from './free-placement';
import type { GridPlacement } from './free-placement';
import { subscribeToGridItemPointerDrag } from './start-grid-item-drag';
import type { GridItemPointerDragEvent } from './start-grid-item-drag';
import { getAlignmentGuides } from './get-alignment-guides';
import type { AlignmentGuide } from './get-alignment-guides';
import type { GridBlockStyle, GridStyleLayout } from './mobile-stacking';
import { getInsertedChildLayoutStyle } from './get-inserted-child-layout-style';
import { getMinimumInsertionRect } from './get-minimum-insertion-rect';
import {
	getInsertedBlockRect,
	getInsertionSize,
} from './get-inserted-block-rect';
import { useManualGridDropTarget } from './use-manual-grid-drop-target';
import { store as blockEditorStore } from '../../store';
import { useGetNumberOfBlocksBeforeCell } from './use-get-number-of-blocks-before-cell';
import ButtonBlockAppender from '../button-block-appender';
import { unlock } from '../../lock-unlock';
import { hasViewportBlockStyleState } from '../../hooks/block-style-state';
import { useUpdateGridChildLayout } from './use-update-grid-child-layout';
import type {
	AutoGridVisualizerProps,
	GridDropPlacement,
	GridDropPreview,
	GridDropTarget,
	GridDropZoneMove,
	GridInfo,
	GridItemAttributes,
	GridItemMeasurements,
	GridMarquee,
	GridPixelRect,
	GridMarqueeDrag,
	GridVisualizerAppenderProps,
	GridVisualizerCellProps,
	GridVisualizerGridProps,
	GridVisualizerMarqueeProps,
	GridVisualizerProps,
	InserterBlockSelectors,
	ManualGridVisualizerProps,
} from './types';

function GridVisualizerPure( {
	clientId,
	contentRef,
	parentLayout,
	childGridClientId,
}: GridVisualizerProps ) {
	const isHidden = useSelect(
		( select ) => {
			const { getSettings, isBlockBeingDragged, isAncestorBeingDragged } =
				select( blockEditorStore );
			return (
				getSettings().isDistractionFree ||
				// A moving grid must not intercept drops intended for its parent.
				isBlockBeingDragged( clientId ) ||
				isAncestorBeingDragged( clientId )
			);
		},
		[ clientId ]
	);
	const gridElement = useBlockElement( clientId );

	if ( isHidden || ! gridElement ) {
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

// Memoized, as it does work for every cell and grid item on each render,
// while the grid item tools around it re-render often, for example for each
// degree of a rotation preview.
export const GridVisualizer = memo( GridVisualizerPure );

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
		// Blocks dragged from an inserter can be dropped in a manual grid,
		// with grid interactivity.
		const inserterBlockNames = useInserterDragBlockNames(
			isManualGrid && window.__experimentalEnableGridInteractivity
				? gridElement
				: null
		);
		// The drop zone only takes the drags it can place, so that others fall
		// through to the block flow.
		const { isDragging, isDroppingAllowed } = useSelect(
			( select ) => {
				const selectors = select( blockEditorStore );
				if ( selectors.isDraggingBlocks() ) {
					return {
						isDragging: true,
						isDroppingAllowed: !! getBlockToPlaceInGrid(
							selectors,
							gridClientId
						),
					};
				}
				if ( inserterBlockNames.length ) {
					return {
						isDragging: true,
						isDroppingAllowed: canInsertBlockNamesInGrid(
							selectors,
							inserterBlockNames,
							gridClientId
						),
					};
				}
				return { isDragging: false, isDroppingAllowed: false };
			},
			[ gridClientId, inserterBlockNames ]
		);

		// When a drag ends, Safari moves the hover to where the pointer was
		// when the drag started, without the pointer moving, so the cell that
		// was under it looks hovered. Cells only show they're hovered once
		// the pointer has moved over the grid since the last drag.
		const [ isHoverPending, setIsHoverPending ] = useState( true );
		useEffect( () => {
			setIsHoverPending( true );
		}, [ isDragging ] );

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

		// The cover starts at the painted box's physical top-left corner,
		// including when the grid overhangs the canvas or is right-to-left.
		const anchor = useMemo(
			() => ( {
				getBoundingClientRect() {
					const { left, top } = gridElement.getBoundingClientRect();
					return new window.DOMRect( left, top );
				},
				contextElement: gridElement,
			} ),
			[ gridElement ]
		);

		return (
			<BlockPopoverCover
				{ ...( isManualGrid && { anchor } ) }
				className={ clsx( 'block-editor-grid-visualizer', {
					'is-dropping-allowed': isDroppingAllowed,
					'is-manual-grid': isManualGrid,
				} ) }
				clientId={ gridClientId }
				__unstablePopoverSlot={
					isManualGrid
						? 'block-editor-grid-visualizer'
						: '__unstable-block-tools-after'
				}
			>
				<div
					ref={ ref }
					className={ clsx( 'block-editor-grid-visualizer__grid', {
						'is-hover-pending': isHoverPending,
					} ) }
					style={ gridInfo.style }
					onPointerMove={
						isHoverPending
							? () => setIsHoverPending( false )
							: undefined
					}
				>
					{ isManualGrid ? (
						<ManualGridVisualizer
							gridClientId={ gridClientId }
							gridElement={ gridElement }
							gridInfo={ gridInfo }
							childGridRect={ childGridRect }
							isDragging={ isDragging }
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
	isDragging,
}: ManualGridVisualizerProps ) {
	const [ dropPreview, setDropPreview ] = useState< GridDropPreview | null >(
		null
	);
	const landingRef = useRef< HTMLDivElement >( null );
	const dropZoneRef = useGridVisualizerDropZone(
		gridClientId,
		gridElement,
		gridInfo,
		isDragging,
		setDropPreview,
		landingRef
	);

	const placements = useSelect(
		( select ) => {
			// Only the inserters need to know which cells are occupied.
			if ( isDragging ) {
				return null;
			}
			const {
				getBlockOrder,
				getBlockStyles,
				getSelectedBlockStyleState,
				getStackedGridLayouts,
			} = unlock( select( blockEditorStore ) );
			return {
				gridItemStyles: getBlockStyles( getBlockOrder( gridClientId ) ),
				// The viewport is the same for every block.
				viewport: getSelectedBlockStyleState( gridClientId )?.viewport,
				stackedLayouts: getStackedGridLayouts( gridClientId ),
			};
		},
		[ gridClientId, isDragging ]
	);
	const occupiedRects = useMemo( () => {
		if ( ! placements ) {
			return null;
		}
		const { gridItemStyles, viewport, stackedLayouts } = placements;
		// Use the placement shown in the selected viewport: the stack when
		// the grid is stacked on mobile, otherwise any viewport overrides.
		let layouts: GridStyleLayout[];
		if ( stackedLayouts ) {
			layouts = Object.values( stackedLayouts.children );
		} else {
			// The style attribute, and the viewport states in it, are objects
			// when set.
			const styles = Object.values( gridItemStyles ) as Array<
				GridBlockStyle | undefined
			>;
			layouts = styles.map( ( style ) => ( {
				...style?.layout,
				...( hasViewportBlockStyleState( { viewport } )
					? ( style?.[ viewport ] as GridBlockStyle | undefined )
							?.layout
					: undefined ),
			} ) );
		}
		const rects: GridRect[] = [];
		for ( const layout of layouts ) {
			const {
				columnStart,
				rowStart,
				columnSpan = 1,
				rowSpan = 1,
			} = layout;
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
	}, [ placements ] );

	// The cell controls don't change when only the drop preview moves.
	const cells = useMemo(
		() =>
			range( 1, gridInfo.numRows ).map( ( row ) =>
				range( 1, gridInfo.numColumns ).map( ( column ) => {
					// Keep a selected nested grid's own visualizer visible.
					const isChildGridCell = childGridRect?.contains(
						column,
						row
					);
					const showAppender =
						occupiedRects !== null &&
						( isChildGridCell ||
							! occupiedRects.some( ( rect ) =>
								rect.contains( column, row )
							) );
					return (
						<GridVisualizerCell
							key={ `${ row }-${ column }` }
							column={ column }
							row={ row }
							color={ gridInfo.currentColor }
							lineStyle={
								isChildGridCell ? 'none' : 'contrasting'
							}
						>
							{ showAppender && (
								<GridVisualizerAppender
									column={ column }
									row={ row }
									gridClientId={ gridClientId }
									gridElement={ gridElement }
									gridInfo={ gridInfo }
								/>
							) }
						</GridVisualizerCell>
					);
				} )
			),
		[ gridInfo, childGridRect, occupiedRects, gridClientId, gridElement ]
	);

	return (
		<>
			{ cells }
			<GridVisualizerMarquee
				gridClientId={ gridClientId }
				gridElement={ gridElement }
				gridInfo={ gridInfo }
			/>
			<div
				className="block-editor-grid-visualizer__drop-zone"
				ref={ dropZoneRef }
			/>
			{ isDragging &&
				dropPreview &&
				( !! dropPreview.guides.length || dropPreview.landing ) && (
					<GridDropIndicator
						guides={ dropPreview.guides }
						landing={ dropPreview.landing }
						landingRef={ landingRef }
					/>
				) }
			{ isDragging &&
				dropPreview &&
				createPortal(
					<div
						className="block-editor-grid-visualizer__drop-preview-container"
						aria-hidden="true"
						style={ { ...gridInfo.style, inset: 0 } }
					>
						{ dropPreview.items.map( ( { clientId, rect } ) => (
							<div
								key={ clientId }
								className="block-editor-grid-visualizer__drop-preview"
								style={ getGridAreaStyle( rect ) }
							/>
						) ) }
						{ dropPreview.overlaps.map( ( rect, index ) => (
							<div
								key={ `overlap-${ index }` }
								className="block-editor-grid-visualizer__drop-overlap"
								style={ getGridAreaStyle( rect ) }
							/>
						) ) }
					</div>,
					gridElement
				) }
		</>
	);
}

/**
 * A cell of the grid visualizer.
 *
 * @param props
 * @param props.color     The grid's text color.
 * @param props.lineStyle Lines in the grid's text color, a square that stands out on any background while a block is dragged into the grid or cells are selected in it, or no lines.
 * @param props.column    The cell's column.
 * @param props.row       The cell's row.
 * @param props.children  The cell's content.
 */
function GridVisualizerCell( {
	color,
	lineStyle = 'color',
	column,
	row,
	children,
}: GridVisualizerCellProps ) {
	return (
		<div
			className={ clsx( 'block-editor-grid-visualizer__cell', {
				'has-contrasting-lines': lineStyle === 'contrasting',
			} ) }
			style={ {
				gridColumn: column,
				gridRow: row,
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

/**
 * The alignment guides for where dragged blocks would land and, for a block
 * placed freely, exactly where it lands, in pixels relative to the grid's
 * content box.
 *
 * @param props
 * @param props.guides     The guides to show.
 * @param props.landing    Where a block placed freely lands, or null.
 * @param props.landingRef Ref to the landing, which is moved without rendering.
 */
function GridDropIndicator( {
	guides,
	landing,
	landingRef,
}: {
	guides: AlignmentGuide[];
	landing: GridPixelRect | null;
	landingRef: RefObject< HTMLDivElement | null >;
} ) {
	return (
		<div
			className="block-editor-grid-visualizer__drop-indicator"
			aria-hidden="true"
		>
			{ landing && (
				<div
					ref={ landingRef }
					className="block-editor-grid-visualizer__landing"
					style={ getPixelRectStyle( landing ) }
				/>
			) }
			{ guides.map( ( guide, index ) => (
				<div
					key={ index }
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

/**
 * Gets the alignment guides for where the first dragged block would land: the
 * grid's edges and center, and the edges and centers of the other blocks.
 *
 * @param landing          The cells the first block would land in.
 * @param draggedClientIds The dragged blocks, which aren't guides.
 * @param measurements     The grid's blocks, measured in the canvas.
 * @param landingPixelRect Exactly where a block placed freely lands, instead
 *                         of its cells.
 * @return The guides, or none if the landing cells can't be measured.
 */
function getDropGuides(
	landing: GridRect,
	draggedClientIds: Set< string >,
	measurements: GridItemMeasurements,
	landingPixelRect?: GridPixelRect
): AlignmentGuide[] {
	const { columnTracks, rowTracks, siblings } = measurements;
	const target =
		landingPixelRect ??
		getLandingPixelRect( landing, columnTracks, rowTracks );
	if ( ! target || ! columnTracks.length || ! rowTracks.length ) {
		return [];
	}
	return getAlignmentGuides( {
		target,
		siblings: siblings
			.filter( ( { clientId } ) => ! draggedClientIds.has( clientId ) )
			.map( ( sibling ) => sibling.pixelRect ),
		container: {
			left: 0,
			top: 0,
			right: columnTracks[ columnTracks.length - 1 ].end,
			bottom: rowTracks[ rowTracks.length - 1 ].end,
		},
	} );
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
 * Moves an element to a rectangle in pixels, as `getPixelRectStyle` places it
 * when it renders.
 *
 * @param element The element.
 * @param rect    The rectangle.
 */
function setPixelRectStyle( element: HTMLElement, rect: GridPixelRect ) {
	const { left, top, width, height } = getPixelRectStyle( rect );
	element.style.left = `${ left }px`;
	element.style.top = `${ top }px`;
	element.style.width = `${ width }px`;
	element.style.height = `${ height }px`;
}

function getGridAreaStyle( rect: GridRect ) {
	return {
		gridColumn: `${ rect.columnStart } / span ${ rect.columnSpan }`,
		gridRow: `${ rect.rowStart } / span ${ rect.rowSpan }`,
	};
}

/**
 * Gets the first of the blocks being dragged, if they can be placed in the
 * grid's cells.
 *
 * Blocks that can't be moved into the grid leave the grid's drop zone inert,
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
	// The same checks as the drop itself, so that the drop zone only takes
	// drags it can place.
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
 * Whether blocks dragged from an inserter can all be inserted into the grid.
 *
 * @param selectors    Block editor store selectors.
 * @param blockNames   Names of the dragged blocks.
 * @param gridClientId Client ID of the grid block.
 *
 * @return Whether they can be dropped in the grid.
 */
function canInsertBlockNamesInGrid(
	selectors: InserterBlockSelectors,
	blockNames: string[],
	gridClientId: string
): boolean {
	return (
		blockNames.length > 0 &&
		blockNames.every( ( name ) =>
			selectors.canInsertBlockType( name, gridClientId )
		)
	);
}

/**
 * Gets the cells a dragged block reaches with its rotation, around the center
 * of the cells it lands in.
 *
 * @param landing      The cells the block lands in, without its rotation.
 * @param measurements The grid, measured in the canvas, with the dragged block.
 * @return The cells the rotated block reaches, or the landing cells when the
 *         block isn't rotated.
 */
function getRotatedFootprint(
	landing: GridRect,
	measurements: GridItemMeasurements
): GridRect {
	const { columnTracks, rowTracks, src } = measurements;
	const angle = src?.angle ?? 0;
	if ( ! angle ) {
		return landing;
	}
	const landingPixelRect = getLandingPixelRect(
		landing,
		columnTracks,
		rowTracks
	);
	if ( ! landingPixelRect ) {
		return landing;
	}
	return getGridRectFromPixelRect(
		getRotatedBoundingRect( landingPixelRect, angle ),
		columnTracks,
		rowTracks
	);
}

/**
 * Gets the cells where dropped blocks would cover other blocks in the grid.
 *
 * @param landings         The cells each dropped block would land in.
 * @param draggedClientIds The dragged blocks, which can't be covered.
 * @param measurements     The grid's blocks, measured in the canvas.
 * @return The cells both a landing block and another block take up.
 */
function getDropOverlaps(
	landings: GridRect[],
	draggedClientIds: Set< string >,
	measurements: GridItemMeasurements
): GridRect[] {
	return measurements.siblings
		.filter( ( { clientId } ) => ! draggedClientIds.has( clientId ) )
		.flatMap( ( sibling ) =>
			landings
				.filter( ( rect ) => sibling.rect.intersectsRect( rect ) )
				.map(
					( rect ) =>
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
						} )
				)
		);
}

/**
 * A drop zone covering the whole grid. While blocks are dragged over it, it
 * previews the cells they would land in, the cells where they would cover
 * other blocks, and the alignment guides for where they would land. Blocks
 * dragged from an inserter land in the cell under the pointer.
 *
 * Where the grid's cells have a fixed size, a single block is placed freely:
 * it lands exactly where it is let go, and Shift snaps its corner to the grid
 * lines. It lands somewhere new on almost every move, so the pointer is
 * followed once per animation frame, and while the cells, overlaps and guides
 * shown stay the same, only the landing is moved, without rendering.
 *
 * @param gridClientId   Client ID of the grid block.
 * @param gridElement    The grid element in the canvas.
 * @param gridInfo       Grid info, from `getGridInfo`.
 * @param isDragging     Whether blocks are being dragged.
 * @param setDropPreview Called with the drop preview, or null.
 * @param landingRef     Ref to the landing of a block placed freely.
 * @return Ref for the drop zone element.
 */
function useGridVisualizerDropZone(
	gridClientId: string,
	gridElement: Element,
	gridInfo: GridInfo,
	isDragging: boolean,
	setDropPreview: ( preview: GridDropPreview | null ) => void,
	landingRef: RefObject< HTMLDivElement | null >
) {
	const dropZoneElementRef = useRef< HTMLDivElement >( null );
	const lastTargetRef = useRef< GridDropTarget | null >( null );
	const lastPreviewRef = useRef< GridDropPreview | null >( null );
	// The latest move over the grid, handled in the next animation frame.
	const pendingMoveRef = useRef< GridDropZoneMove | null >( null );
	const frameRef = useRef< number | null >( null );
	// The grid's blocks, measured when the drag reaches it. Blocks don't move
	// until the drop, so they are measured again only when the grid resizes.
	const measurementsRef = useRef< {
		key: string;
		gridInfo: GridInfo;
		measurements: GridItemMeasurements;
	} | null >( null );
	const blockEditorSelectors = useSelect( blockEditorStore );
	const { getBlockAttributes, getBlockOrder } = blockEditorSelectors;
	const { insertBlocks, __unstableMarkNextChangeAsNotPersistent } =
		useDispatch( blockEditorStore );
	const updateGridChildLayout = useUpdateGridChildLayout();
	const getNumberOfBlocksBeforeCell = useGetNumberOfBlocksBeforeCell(
		gridClientId,
		gridInfo.numColumns
	);
	const { getDropPoint, getDrop, clearDrop, commitDrop } =
		useManualGridDropTarget(
			gridClientId,
			gridElement,
			gridInfo,
			isDragging
		);

	function cancelPendingMove() {
		pendingMoveRef.current = null;
		if ( frameRef.current !== null ) {
			window.cancelAnimationFrame( frameRef.current );
			frameRef.current = null;
		}
	}

	useEffect( () => cancelPendingMove, [] );

	useEffect( () => {
		if ( ! isDragging ) {
			cancelPendingMove();
			lastTargetRef.current = null;
			lastPreviewRef.current = null;
			measurementsRef.current = null;
			setDropPreview( null );
		}
	}, [ isDragging, setDropPreview ] );

	function getMeasurements( srcClientId: string | null ) {
		// Blocks dragged from an inserter aren't in the grid.
		const key = srcClientId ?? 'inserter';
		const cached = measurementsRef.current;
		if ( cached?.key === key && cached.gridInfo === gridInfo ) {
			return cached.measurements;
		}
		const measurements = getGridItemMeasurements(
			gridElement,
			srcClientId
		);
		measurementsRef.current = { key, gridInfo, measurements };
		return measurements;
	}

	function clearPreview() {
		cancelPendingMove();
		lastTargetRef.current = null;
		lastPreviewRef.current = null;
		clearDrop();
		setDropPreview( null );
	}

	/**
	 * Whether the drag is of blocks from an inserter, which haven't been
	 * inserted yet, that can all be inserted into the grid.
	 *
	 * @param event              A drag event, or a touch drag's position.
	 * @param event.dataTransfer The drag's data, which a touch drag doesn't have.
	 *
	 * @return Whether they can be dropped in the grid.
	 */
	function isInserterDragToGrid( event: {
		dataTransfer?: DragEvent[ 'dataTransfer' ];
	} ) {
		return canInsertBlockNamesInGrid(
			blockEditorSelectors,
			getInserterDragBlockNames( event.dataTransfer ),
			gridClientId
		);
	}

	/**
	 * Gets a move over the grid from a drag event, or a touch drag's position.
	 * The drag's data can only be read while its event is handled, so what
	 * it says is read here.
	 *
	 * @param event A drag event, or a touch drag's position.
	 *
	 * @return The move.
	 */
	function getMove(
		// A touch drag has no modifier keys and no drag data.
		event: Pick< DragEvent, 'clientX' | 'clientY' > &
			Partial< Pick< DragEvent, 'shiftKey' | 'dataTransfer' > >
	): GridDropZoneMove {
		return {
			clientX: event.clientX,
			clientY: event.clientY,
			shiftKey: !! event.shiftKey,
			isInserterDrag: isInserterDragToGrid( event ),
		};
	}

	/**
	 * Handles a move over the grid in the next animation frame, where the
	 * layout read for it doesn't follow a write. Later moves in the same
	 * frame replace it.
	 *
	 * @param move The move.
	 */
	function scheduleMove( move: GridDropZoneMove ) {
		// The first move over the grid shows where the blocks would land
		// without waiting for the pointer to move on.
		if ( ! lastTargetRef.current ) {
			cancelPendingMove();
			highlightDrop( move );
			return;
		}
		pendingMoveRef.current = move;
		if ( frameRef.current === null ) {
			frameRef.current = window.requestAnimationFrame( flushPendingMove );
		}
	}

	/**
	 * Handles the move waiting for an animation frame now, so that a drop
	 * lands where the pointer last was.
	 */
	function flushPendingMove() {
		const move = pendingMoveRef.current;
		cancelPendingMove();
		if ( move ) {
			highlightDrop( move );
		}
	}

	/**
	 * Works out where a single block, or the block from an inserter, lands
	 * when it is placed freely in cells of a fixed size. The block is measured
	 * by the area it takes up in the grid, without its rotation, and keeps the
	 * point where it was grabbed under the pointer. A block whose grab point
	 * isn't known is centered on it.
	 *
	 * @param point        Where the drag is over the drop zone.
	 * @param dropZone     The drop zone.
	 * @param measurements The grid, measured in the canvas.
	 * @param size         The cells the block spans, for its default size.
	 * @param size.columns Columns the block spans.
	 * @param size.rows    Rows the block spans.
	 * @param angle        The block's rotation in degrees.
	 * @param snap         Whether to snap the block's corner to the grid lines.
	 *
	 * @return Where the block lands, as a place in the grid and in pixels.
	 */
	function getFreeDropTarget(
		point: NonNullable< ReturnType< typeof getDropPoint > >,
		dropZone: HTMLElement,
		measurements: GridItemMeasurements,
		size: { columns: number; rows: number },
		angle: number,
		snap: boolean
	) {
		const { columnTracks, rowTracks, src } = measurements;
		const srcPixelRect = src?.pixelRect;
		const width = srcPixelRect
			? srcPixelRect.right - srcPixelRect.left
			: undefined;
		const hasCorner =
			point.hasDragOffset &&
			( ! point.isRightToLeft || width !== undefined );
		return getFreeGridDropTarget( {
			// The position is of the block's leading top corner, or of the
			// pointer.
			x: point.isRightToLeft
				? dropZone.offsetWidth - point.inlineStart
				: point.inlineStart,
			y: point.top,
			...( hasCorner && {
				grabX: point.isRightToLeft ? width : 0,
				grabY: 0,
			} ),
			columnTracks,
			rowTracks,
			columnSpan: size.columns,
			rowSpan: size.rows,
			width,
			height: srcPixelRect
				? srcPixelRect.bottom - srcPixelRect.top
				: undefined,
			angle,
			snap,
		} );
	}

	function highlightDrop( move: GridDropZoneMove ) {
		const dropZone = dropZoneElementRef.current;
		const drop = dropZone ? getDrop( move, dropZone ) : undefined;
		const point = dropZone ? getDropPoint( move, dropZone ) : undefined;
		if ( ! dropZone || ! point || ( ! drop && ! move.isInserterDrag ) ) {
			clearPreview();
			return;
		}
		// Blocks from an inserter aren't blocks yet, so only where the first
		// one lands is known.
		const items = drop?.items ?? [];
		const srcClientId = items[ 0 ]?.clientId ?? null;
		const measurements = getMeasurements( srcClientId );
		const { columnTracks, rowTracks, src, hasFixedCells } = measurements;
		if ( ! columnTracks.length || ! rowTracks.length ) {
			clearPreview();
			return;
		}
		// The blocks of a selection land by their cells.
		const isSelection = items.length > 1;
		const angle = isSelection ? 0 : ( src?.angle ?? 0 );
		// Blocks from an inserter get the size of a block inserted into the
		// grid, as do blocks inserted any other way.
		const { columnSpan = 1, rowSpan = 1 } =
			items[ 0 ]?.rect ?? getInsertionSize( { columnTracks, rowTracks } );
		// Touch drags have no Shift, so they are never snapped.
		const freeTarget =
			hasFixedCells && ! isSelection
				? getFreeDropTarget(
						point,
						dropZone,
						measurements,
						{ columns: columnSpan, rows: rowSpan },
						angle,
						move.shiftKey
					)
				: null;
		const placement = freeTarget?.placement ?? null;
		let landing: GridRect;
		if ( placement ) {
			landing = new GridRect( placement );
		} else if ( items.length ) {
			landing = items[ 0 ].rect;
		} else {
			// Blocks from an inserter land in the cell under the pointer.
			const fittedColumnSpan = Math.min(
				columnSpan,
				gridInfo.numColumns
			);
			landing = new GridRect( {
				columnStart: Math.min(
					point.column,
					gridInfo.numColumns - fittedColumnSpan + 1
				),
				rowStart: point.row,
				columnSpan: fittedColumnSpan,
				rowSpan,
			} );
		}

		const lastTarget = lastTargetRef.current;
		// The same drop is returned until the blocks would land elsewhere.
		if (
			lastTarget &&
			lastTarget.drop === ( drop ?? null ) &&
			lastTarget.isInserterDrag === ! drop &&
			fastDeepEqual( lastTarget.landing, landing ) &&
			fastDeepEqual( lastTarget.placement, placement )
		) {
			return;
		}
		lastTargetRef.current = {
			drop: drop ?? null,
			isInserterDrag: ! drop,
			landing,
			placement,
		};

		// A block lands by the cells it takes up without its rotation, but
		// the cells shown are the ones it reaches with its rotation, around
		// the same center. A block placed freely shows exactly where it
		// lands, with its rotation, and the cells shown are the ones that
		// contain that. The blocks of a selection are shown by their cells.
		const draggedClientIds = new Set(
			items.map( ( { clientId } ) => clientId )
		);
		const firstClientId = srcClientId ?? 'inserter';
		let shownItems: GridDropPlacement[];
		let freeLanding: GridPixelRect | null = null;
		if ( freeTarget ) {
			freeLanding = getRotatedBoundingRect( freeTarget.pixelRect, angle );
			shownItems = [
				{
					clientId: firstClientId,
					rect: new GridRect(
						getGridPlacementFromPixelRect(
							freeLanding,
							columnTracks,
							rowTracks
						)
					),
				},
			];
		} else if ( isSelection ) {
			shownItems = items.map( ( { clientId, rect } ) => ( {
				clientId,
				rect,
			} ) );
		} else {
			shownItems = [
				{
					clientId: firstClientId,
					rect: getRotatedFootprint( landing, measurements ),
				},
			];
		}
		const shownRects = shownItems.map( ( { rect } ) => rect );
		const preview: GridDropPreview = {
			items: shownItems,
			overlaps: getDropOverlaps(
				shownRects,
				draggedClientIds,
				measurements
			),
			guides: getDropGuides(
				shownRects[ 0 ],
				draggedClientIds,
				measurements,
				freeLanding ?? undefined
			),
			landing: freeLanding,
		};
		const lastPreview = lastPreviewRef.current;
		lastPreviewRef.current = preview;
		// Only a change to what is shown besides the landing's position needs
		// a render.
		if (
			freeLanding &&
			lastPreview?.landing &&
			landingRef.current &&
			fastDeepEqual( lastPreview.items, preview.items ) &&
			fastDeepEqual( lastPreview.overlaps, preview.overlaps ) &&
			fastDeepEqual( lastPreview.guides, preview.guides )
		) {
			setPixelRectStyle( landingRef.current, freeLanding );
			return;
		}
		setDropPreview( preview );
	}

	/**
	 * Drops the dragged blocks where they were last shown to land.
	 *
	 * @param event The `drop` event, which a touch drag from a drag handle
	 *              doesn't have.
	 */
	function dropOnTarget( event?: DragEvent ) {
		flushPendingMove();
		const target = lastTargetRef.current;
		clearPreview();
		if ( ! target ) {
			return;
		}
		const { drop, landing, placement } = target;
		if ( drop ) {
			// A block placed freely gets its whole place, and loses any box
			// it had when it fills its cells.
			commitDrop(
				placement
					? drop.items.map( ( item ) => ( {
							...item,
							rect: landing,
							layout: { ...placement, box: placement.box },
						} ) )
					: drop.items,
				drop.sourceRootClientId
			);
			return;
		}
		if ( ! event ) {
			return;
		}
		// The blocks dragged from an inserter are in the drop's data.
		const { type, blocks } = parseDropEvent( event );
		if (
			type === 'inserter' &&
			blocks?.length &&
			canInsertBlockNamesInGrid(
				blockEditorSelectors,
				blocks.map( ( block ) => block.name ),
				gridClientId
			)
		) {
			insertInserterBlocks( blocks, landing, placement );
		}
	}

	/**
	 * Inserts blocks dragged from an inserter where they were dropped. The
	 * first block takes the landing cells, or its exact place when it was
	 * placed freely, and any others, such as the rest of a pattern, go one
	 * after the other next to it.
	 *
	 * @param blocks    The dragged blocks.
	 * @param landing   The cells the first block lands in.
	 * @param placement The first block's place, when placed freely.
	 */
	function insertInserterBlocks(
		blocks: Block[],
		landing: GridRect,
		placement: GridPlacement | null
	) {
		const occupiedRects = getBlockOrder( gridClientId ).flatMap(
			( clientId ) => {
				const {
					columnStart,
					rowStart,
					columnSpan = 1,
					rowSpan = 1,
				} = (
					getBlockAttributes( clientId ) as GridItemAttributes | null
				 )?.style?.layout ?? {};
				return columnStart && rowStart
					? [
							new GridRect( {
								columnStart,
								rowStart,
								columnSpan,
								rowSpan,
							} ),
						]
					: [];
			}
		);
		let reference: GridRect | null = null;
		const rects = blocks.map( () => {
			const rect: GridRect = reference
				? getInsertedBlockRect( {
						placement: 'after',
						reference,
						size: {
							columnSpan: landing.columnSpan,
							rowSpan: landing.rowSpan,
						},
						columnCount: gridInfo.numColumns,
						rowCount: gridInfo.numRows,
						occupiedRects,
					} )
				: landing;
			occupiedRects.push( rect );
			reference = rect;
			return rect;
		} );
		const blocksToInsert = blocks.map( ( block ) => cloneBlock( block ) );
		insertBlocks(
			blocksToInsert,
			getNumberOfBlocksBeforeCell(
				landing.columnStart,
				landing.rowStart
			),
			gridClientId
		);
		blocksToInsert.forEach( ( block, index ) => {
			__unstableMarkNextChangeAsNotPersistent();
			if ( index === 0 && placement ) {
				updateGridChildLayout(
					block.clientId,
					{ ...placement, box: placement.box },
					gridClientId
				);
				return;
			}
			updateGridChildLayout(
				block.clientId,
				( style, selectedState, gridAttributes ) =>
					// The style places the block, so it is set, with the
					// placement in its layout.
					getInsertedChildLayoutStyle(
						style,
						rects[ index ],
						selectedState,
						// Rows are added for blocks below the grid, instead
						// of moving them into it.
						{ ...gridAttributes?.layout, rowCount: undefined }
					) as GridBlockStyle,
				gridClientId
			);
		} );
	}

	const dropZoneRef = useDropZone( {
		onDragEnter: ( event ) => scheduleMove( getMove( event ) ),
		onDragOver: ( event ) => scheduleMove( getMove( event ) ),
		onDragLeave: clearPreview,
		onDragEnd: clearPreview,
		onDrop: dropOnTarget,
	} );

	// A touch drag from a drag handle doesn't use the browser's drag and
	// drop, so it is followed here. The drop zone of the innermost grid under
	// the touch takes it, as it would a drag.
	const onPointerDrag = useEvent(
		( { type, clientX, clientY, dropZone }: GridItemPointerDragEvent ) => {
			const isOverDropZone =
				!! dropZoneElementRef.current &&
				dropZone === dropZoneElementRef.current;
			if ( type === 'move' && isOverDropZone ) {
				scheduleMove( getMove( { clientX, clientY } ) );
			} else if ( type === 'drop' && isOverDropZone ) {
				dropOnTarget();
			} else {
				clearPreview();
			}
		}
	);
	useEffect(
		() => subscribeToGridItemPointerDrag( onPointerDrag ),
		[ onPointerDrag ]
	);

	return useMergeRefs( [ dropZoneElementRef, dropZoneRef ] );
}

/**
 * Calls back with a block's element once it has rendered in the canvas, for up
 * to a few frames after it was inserted.
 *
 * @param ownerDocument The canvas document.
 * @param clientId      The block's client ID.
 * @param callback      Called with the element.
 */
function whenBlockRenders(
	ownerDocument: Document,
	clientId: string,
	callback: ( element: HTMLElement ) => void
) {
	// The canvas document is rendered in a window.
	const defaultView = ownerDocument.defaultView!;
	let framesLeft = 10;
	function check() {
		const element = ownerDocument.querySelector< HTMLElement >(
			`[data-block="${ clientId }"]`
		);
		if ( element ) {
			callback( element );
		} else if ( --framesLeft > 0 ) {
			defaultView.requestAnimationFrame( check );
		}
	}
	defaultView.requestAnimationFrame( check );
}

function GridVisualizerAppender( {
	column,
	row,
	columnSpan = 1,
	rowSpan = 1,
	gridClientId,
	gridElement,
	gridInfo,
	isInitiallyOpen = false,
	onClose,
}: GridVisualizerAppenderProps ) {
	const appenderRef = useRef< HTMLButtonElement >( null );
	const { moveBlocksToPosition, __unstableMarkNextChangeAsNotPersistent } =
		useDispatch( blockEditorStore );
	const updateGridChildLayout = useUpdateGridChildLayout();

	const getNumberOfBlocksBeforeCell = useGetNumberOfBlocksBeforeCell(
		gridClientId,
		gridInfo.numColumns
	);

	useEffect( () => {
		if ( isInitiallyOpen ) {
			appenderRef.current?.click();
		}
	}, [ isInitiallyOpen ] );

	return (
		<ButtonBlockAppender
			ref={ appenderRef }
			rootClientId={ gridClientId }
			className="block-editor-grid-visualizer__appender"
			// @ts-expect-error The appender ignores `style`.
			style={ {
				color: gridInfo.currentColor,
			} }
			onSelect={ ( block ) => {
				// Called with the inserted block, and with nothing when the
				// inserter closes.
				if ( ! block ) {
					onClose?.();
					return;
				}
				const drawnRect = new GridRect( {
					columnStart: column,
					rowStart: row,
					columnSpan,
					rowSpan,
				} );
				function getGrownRect() {
					return getMinimumInsertionRect( {
						rect: drawnRect,
						...getGridTrackPositions( gridElement ),
					} );
				}
				// The block was inserted.
				const insertedBlock = block;
				function placeBlock( rect: GridRect ) {
					updateGridChildLayout(
						insertedBlock.clientId,
						( style, selectedState, gridAttributes ) =>
							// The style places the block, so it is set, with
							// the placement in its layout.
							getInsertedChildLayoutStyle(
								style,
								rect,
								selectedState,
								gridAttributes?.layout
							) as GridBlockStyle,
						gridClientId
					);
					__unstableMarkNextChangeAsNotPersistent();
					moveBlocksToPosition(
						[ insertedBlock.clientId ],
						gridClientId,
						gridClientId,
						getNumberOfBlocksBeforeCell(
							rect.columnStart,
							rect.rowStart
						)
					);
				}
				// A single cell can be too small for a block's placeholder,
				// so a block inserted into one gets more cells, even if that
				// covers other blocks. A drawn area is the size that was
				// asked for. It only grows if the block shows a placeholder
				// once it renders, and the area is too small for it.
				const isSingleCell = columnSpan === 1 && rowSpan === 1;
				placeBlock( isSingleCell ? getGrownRect() : drawnRect );
				if ( ! isSingleCell ) {
					whenBlockRenders(
						gridElement.ownerDocument,
						block.clientId,
						( blockElement ) => {
							if (
								! blockElement.querySelector(
									'.components-placeholder'
								)
							) {
								return;
							}
							const grownRect = getGrownRect();
							if (
								grownRect.columnStart !==
									drawnRect.columnStart ||
								grownRect.rowStart !== drawnRect.rowStart ||
								grownRect.columnEnd !== drawnRect.columnEnd ||
								grownRect.rowEnd !== drawnRect.rowEnd
							) {
								// Not an undo step of its own.
								__unstableMarkNextChangeAsNotPersistent();
								placeBlock( grownRect );
							}
						}
					);
				}
				onClose?.();
			} }
		/>
	);
}

/**
 * Lets a rectangle of cells be selected by pressing on an empty cell and
 * dragging across the grid. On release, an inserter opens, and the block
 * inserted covers the selected cells. A press without a drag opens the
 * inserter for the one cell, as before.
 *
 * @param props
 * @param props.gridClientId Client ID of the grid block.
 * @param props.gridElement  The grid element in the canvas.
 * @param props.gridInfo     Grid info, from `getGridInfo`.
 */
function GridVisualizerMarquee( {
	gridClientId,
	gridElement,
	gridInfo,
}: GridVisualizerMarqueeProps ) {
	const anchorRef = useRef< HTMLDivElement >( null );
	const [ marquee, setMarquee ] = useState< GridMarquee | null >( null );

	useEffect( () => {
		// The visualizer grid that the cells are drawn in.
		const container = anchorRef.current?.parentElement;
		if ( ! container ) {
			return;
		}
		// The visualizer is rendered in a window.
		const ownerWindow = container.ownerDocument.defaultView!;
		// Escape is pressed in the canvas or in the editor, wherever the
		// focus is.
		const keyDocuments = new Set( [
			container.ownerDocument,
			gridElement.ownerDocument,
		] );
		let drag: GridMarqueeDrag | null = null;
		let shouldIgnoreClick = false;
		let ignoreClickTimeout: number | undefined;
		// A touch opens a cell's inserter in two taps: the first one shows
		// the cell, and a second tap on the same cell opens its inserter.
		let isTouchPress = false;
		let tappedCell: HTMLElement | null = null;

		function clearTappedCell() {
			if ( tappedCell ) {
				delete tappedCell.dataset.isTapped;
				tappedCell = null;
			}
		}

		function getCell( event: PointerEvent ) {
			const { columnTracks, rowTracks } =
				getGridTrackPositions( gridElement );
			if ( ! columnTracks.length || ! rowTracks.length ) {
				return null;
			}
			// `container` is set when the effect starts.
			const rect = container!.getBoundingClientRect();
			const scale = container!.offsetWidth / rect.width || 1;
			return getGridCellAtPoint( {
				x: ( event.clientX - rect.left ) * scale,
				y: ( event.clientY - rect.top ) * scale,
				columnTracks,
				rowTracks,
			} );
		}

		function onPointerDown( event: PointerEvent ) {
			// Pointer events can target any node, which `closest` and
			// `contains` are optional for.
			const target = event.target as Element | null;
			shouldIgnoreClick = false;
			isTouchPress = event.pointerType === 'touch';
			if ( tappedCell && ! tappedCell.contains( target ) ) {
				clearTappedCell();
			}
			// Drawing is for a mouse or a pen. A touch on a cell scrolls the
			// page, or shows the cell when it is a tap (see `onClick`).
			if (
				event.pointerType === 'touch' ||
				event.button !== 0 ||
				! target?.closest?.(
					'.block-editor-grid-visualizer__cell .block-editor-grid-visualizer__appender'
				)
			) {
				return;
			}
			const cell = getCell( event );
			if ( ! cell ) {
				return;
			}
			drag = { pointerId: event.pointerId, start: cell, isMoving: false };
			// Keeps the drag going over the canvas iframe.
			target.setPointerCapture( event.pointerId );
		}

		function onPointerMove( event: PointerEvent ) {
			// When a pointer is pressed while the browser thinks one of its
			// buttons is already down, the press comes as a move with the
			// button that changed, and not as a `pointerdown`. WebKit does
			// that for the first press after a drag that started outside
			// the canvas, such as from a drag handle.
			if ( ! drag && event.button === 0 && event.buttons === 1 ) {
				onPointerDown( event );
				return;
			}
			if (
				! drag ||
				drag.isCancelled ||
				event.pointerId !== drag.pointerId
			) {
				return;
			}
			const cell = getCell( event );
			if ( ! cell ) {
				return;
			}
			const { start } = drag;
			if (
				! drag.isMoving &&
				cell.columnStart === start.columnStart &&
				cell.rowStart === start.rowStart
			) {
				return;
			}
			if ( ! drag.isMoving ) {
				// Only one inserter is open at a time. A cell's inserter
				// stays open when the drag starts on its own toggle, as
				// the focus doesn't leave it, and the click that would
				// close it is ignored, so it is closed as drawing starts.
				// `container` is set when the effect starts.
				for ( const openAppender of container!.querySelectorAll< HTMLElement >(
					'.block-editor-grid-visualizer__cell .block-editor-grid-visualizer__appender[aria-expanded="true"]'
				) ) {
					openAppender.click();
				}
			}
			drag.isMoving = true;
			setMarquee( {
				rect: getBoundingGridRect( start, cell ),
				isInserting: false,
			} );
		}

		function onPointerUp( event: PointerEvent ) {
			if ( ! drag || event.pointerId !== drag.pointerId ) {
				return;
			}
			if ( drag.isMoving || drag.isCancelled ) {
				// The press started on a cell's own appender, which would
				// open on the click that follows. That click is part of the
				// same press, so it comes before the timeout.
				shouldIgnoreClick = true;
				ownerWindow.clearTimeout( ignoreClickTimeout );
				ignoreClickTimeout = ownerWindow.setTimeout( () => {
					shouldIgnoreClick = false;
				} );
			}
			if ( drag.isMoving && ! drag.isCancelled ) {
				setMarquee( ( current ) =>
					current ? { ...current, isInserting: true } : current
				);
			}
			drag = null;
		}

		function cancelDrag() {
			drag = null;
			setMarquee( null );
		}

		function onLostPointerCapture( event: PointerEvent ) {
			// Capture is also lost after `pointerup`, once the drag is over.
			if ( drag && event.pointerId === drag.pointerId ) {
				cancelDrag();
			}
		}

		function onKeyDown( event: KeyboardEvent ) {
			// A key that opens the inserter isn't a tap.
			isTouchPress = false;
			if ( drag && ! drag.isCancelled && event.key === 'Escape' ) {
				event.preventDefault();
				event.stopPropagation();
				// The press goes on until the pointer is released, so that
				// releasing it doesn't open the inserter.
				drag.isCancelled = true;
				setMarquee( null );
			}
		}

		function onClick( event: MouseEvent ) {
			// Clicks can target any node, which `closest` is optional for.
			const target = event.target as Element | null;
			if (
				shouldIgnoreClick &&
				! target?.closest?.( '.block-editor-grid-visualizer__marquee' )
			) {
				shouldIgnoreClick = false;
				event.preventDefault();
				event.stopPropagation();
				return;
			}
			const appender = target?.closest?.(
				'.block-editor-grid-visualizer__cell .block-editor-grid-visualizer__appender'
			);
			// A tap on an open inserter's toggle closes it.
			if (
				! isTouchPress ||
				! appender ||
				appender.getAttribute( 'aria-expanded' ) === 'true'
			) {
				return;
			}
			const cell = appender.closest< HTMLElement >(
				'.block-editor-grid-visualizer__cell'
			);
			if ( cell === tappedCell ) {
				clearTappedCell();
				return;
			}
			clearTappedCell();
			tappedCell = cell;
			// The appender is inside a cell.
			tappedCell!.dataset.isTapped = 'true';
			event.preventDefault();
			event.stopPropagation();
		}

		container.addEventListener( 'pointerdown', onPointerDown );
		container.addEventListener( 'pointermove', onPointerMove );
		container.addEventListener( 'pointerup', onPointerUp );
		container.addEventListener( 'pointercancel', cancelDrag );
		container.addEventListener(
			'lostpointercapture',
			onLostPointerCapture
		);
		container.addEventListener( 'click', onClick, true );
		for ( const keyDocument of keyDocuments ) {
			keyDocument.addEventListener( 'keydown', onKeyDown, true );
		}
		return () => {
			container.removeEventListener( 'pointerdown', onPointerDown );
			container.removeEventListener( 'pointermove', onPointerMove );
			container.removeEventListener( 'pointerup', onPointerUp );
			container.removeEventListener( 'pointercancel', cancelDrag );
			container.removeEventListener(
				'lostpointercapture',
				onLostPointerCapture
			);
			container.removeEventListener( 'click', onClick, true );
			for ( const keyDocument of keyDocuments ) {
				keyDocument.removeEventListener( 'keydown', onKeyDown, true );
			}
			ownerWindow.clearTimeout( ignoreClickTimeout );
			clearTappedCell();
		};
	}, [ gridElement ] );

	return (
		<>
			<div ref={ anchorRef } hidden />
			{ marquee && (
				<div
					className="block-editor-grid-visualizer__marquee"
					style={ {
						gridColumn: `${ marquee.rect.columnStart } / ${
							marquee.rect.columnEnd + 1
						}`,
						gridRow: `${ marquee.rect.rowStart } / ${
							marquee.rect.rowEnd + 1
						}`,
					} }
				>
					{ marquee.isInserting && (
						<GridVisualizerAppender
							column={ marquee.rect.columnStart }
							row={ marquee.rect.rowStart }
							columnSpan={ marquee.rect.columnSpan }
							rowSpan={ marquee.rect.rowSpan }
							gridClientId={ gridClientId }
							gridElement={ gridElement }
							gridInfo={ gridInfo }
							isInitiallyOpen
							onClose={ () => setMarquee( null ) }
						/>
					) }
				</div>
			) }
		</>
	);
}
