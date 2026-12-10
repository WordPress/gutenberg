import clsx from 'clsx';
import type { ForwardedRef } from 'react';
import {
	useState,
	useEffect,
	forwardRef,
	useMemo,
	useRef,
	createPortal,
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
import { getLandingPixelRect } from './get-grid-drop-target';
import { getAlignmentGuides } from './get-alignment-guides';
import type { AlignmentGuide } from './get-alignment-guides';
import { useManualGridDropTarget } from './use-manual-grid-drop-target';
import type { ManualGridDrop } from './use-manual-grid-drop-target';
import { store as blockEditorStore } from '../../store';
import { useGetNumberOfBlocksBeforeCell } from './use-get-number-of-blocks-before-cell';
import ButtonBlockAppender from '../button-block-appender';
import { unlock } from '../../lock-unlock';
import type {
	AutoGridVisualizerProps,
	GridDropPreview,
	GridInfo,
	GridItemAttributes,
	GridItemMeasurements,
	GridVisualizerCellProps,
	GridVisualizerCellPosition,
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
		const isDragging = useSelect(
			( select ) => select( blockEditorStore ).isDraggingBlocks(),
			[]
		);
		// The drop zone only takes the drags it can place, so that others fall
		// through to the block flow.
		const isDroppingAllowed = useSelect(
			( select ) =>
				isDragging &&
				!! getBlockToPlaceInGrid(
					select( blockEditorStore ),
					gridClientId
				),
			[ isDragging, gridClientId ]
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
					className="block-editor-grid-visualizer__grid"
					style={ gridInfo.style }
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
	const dropZoneRef = useGridVisualizerDropZone(
		gridClientId,
		gridElement,
		gridInfo,
		isDragging,
		setDropPreview
	);

	const gridItemStyles = useSelect(
		( select ) => {
			// Only the inserters need to know which cells are occupied.
			if ( isDragging ) {
				return null;
			}
			const { getBlockOrder, getBlockStyles } = unlock(
				select( blockEditorStore )
			);
			const blockOrder = getBlockOrder( gridClientId );
			return getBlockStyles( blockOrder );
		},
		[ gridClientId, isDragging ]
	);
	const occupiedRects = useMemo( () => {
		if ( ! gridItemStyles ) {
			return null;
		}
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
									gridInfo={ gridInfo }
								/>
							) }
						</GridVisualizerCell>
					);
				} )
			),
		[ gridInfo, childGridRect, occupiedRects, gridClientId ]
	);

	return (
		<>
			{ cells }
			<div
				className="block-editor-grid-visualizer__drop-zone"
				ref={ dropZoneRef }
			/>
			{ isDragging && !! dropPreview?.guides.length && (
				<GridAlignmentGuides guides={ dropPreview.guides } />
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
 * @param props.lineStyle Lines in the grid's text color, a square that stands out on any background while a block is dragged into the grid, or no lines.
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
 * Alignment guides for the cells dragged blocks would land in, in pixels
 * relative to the grid's content box.
 *
 * @param props
 * @param props.guides The guides to show.
 */
function GridAlignmentGuides( { guides }: { guides: AlignmentGuide[] } ) {
	return (
		<div
			className="block-editor-grid-visualizer__drop-indicator"
			aria-hidden="true"
		>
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
 * @param drop         Where the dragged blocks would land.
 * @param measurements The grid's blocks, measured in the canvas.
 * @return The guides, or none if the landing cells can't be measured.
 */
function getDropGuides(
	drop: ManualGridDrop,
	measurements: GridItemMeasurements
): AlignmentGuide[] {
	const { columnTracks, rowTracks, siblings } = measurements;
	const target = getLandingPixelRect(
		drop.items[ 0 ].rect,
		columnTracks,
		rowTracks
	);
	if ( ! target || ! columnTracks.length || ! rowTracks.length ) {
		return [];
	}
	const draggedClientIds = new Set(
		drop.items.map( ( { clientId } ) => clientId )
	);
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
 * Gets the cells where dropped blocks would cover other blocks in the grid.
 *
 * @param drop         Where the dragged blocks would land.
 * @param measurements The grid's blocks, measured in the canvas.
 * @return The cells both a landing block and another block take up.
 */
function getDropOverlaps(
	drop: ManualGridDrop,
	measurements: GridItemMeasurements
): GridRect[] {
	const draggedClientIds = new Set(
		drop.items.map( ( { clientId } ) => clientId )
	);
	return measurements.siblings
		.filter( ( { clientId } ) => ! draggedClientIds.has( clientId ) )
		.flatMap( ( sibling ) =>
			drop.items
				.filter( ( { rect } ) => sibling.rect.intersectsRect( rect ) )
				.map(
					( { rect } ) =>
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
 * other blocks, and the alignment guides for where they would land.
 *
 * @param gridClientId   Client ID of the grid block.
 * @param gridElement    The grid element in the canvas.
 * @param gridInfo       Grid info, from `getGridInfo`.
 * @param isDragging     Whether blocks are being dragged.
 * @param setDropPreview Called with the drop preview, or null.
 * @return Ref for the drop zone element.
 */
function useGridVisualizerDropZone(
	gridClientId: string,
	gridElement: Element,
	gridInfo: GridInfo,
	isDragging: boolean,
	setDropPreview: ( preview: GridDropPreview | null ) => void
) {
	const dropZoneElementRef = useRef< HTMLDivElement >( null );
	const lastDropRef = useRef< ManualGridDrop | null >( null );
	// The grid's blocks, measured when the drag reaches it. Blocks don't move
	// until the drop, so they are measured again only when the grid resizes.
	const measurementsRef = useRef< {
		srcClientId: string;
		gridInfo: GridInfo;
		measurements: GridItemMeasurements;
	} | null >( null );
	const { getDrop, clearDrop, commitDrop } = useManualGridDropTarget(
		gridClientId,
		gridElement,
		gridInfo,
		isDragging
	);
	useEffect( () => {
		if ( ! isDragging ) {
			lastDropRef.current = null;
			measurementsRef.current = null;
			setDropPreview( null );
		}
	}, [ isDragging, setDropPreview ] );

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

	function clearPreview() {
		lastDropRef.current = null;
		clearDrop();
		setDropPreview( null );
	}

	function highlightDrop( event: DragEvent ) {
		const dropZone = dropZoneElementRef.current;
		const drop = dropZone ? getDrop( event, dropZone ) : undefined;
		if ( ! drop ) {
			clearPreview();
			return;
		}
		// The same drop is returned until the blocks would land elsewhere.
		if ( lastDropRef.current === drop ) {
			return;
		}
		lastDropRef.current = drop;
		const measurements = getMeasurements( drop.items[ 0 ].clientId );
		setDropPreview( {
			items: drop.items,
			overlaps: getDropOverlaps( drop, measurements ),
			guides: getDropGuides( drop, measurements ),
		} );
	}

	const dropZoneRef = useDropZone( {
		onDragEnter: highlightDrop,
		onDragOver: highlightDrop,
		onDragLeave: clearPreview,
		onDragEnd: clearPreview,
		onDrop( event ) {
			const dropZone = dropZoneElementRef.current;
			const drop = dropZone ? getDrop( event, dropZone ) : undefined;
			clearPreview();
			if ( ! drop ) {
				return;
			}
			commitDrop( drop.items, drop.sourceRootClientId );
		},
	} );

	return useMergeRefs( [ dropZoneElementRef, dropZoneRef ] );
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
