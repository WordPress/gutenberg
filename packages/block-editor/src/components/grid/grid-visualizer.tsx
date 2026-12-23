import clsx from 'clsx';
import type { Dispatch, ForwardedRef, SetStateAction } from 'react';
import {
	useState,
	useEffect,
	forwardRef,
	useMemo,
	useContext,
	useRef,
	useCallback,
	createPortal,
} from '@wordpress/element';
import { useSelect, useDispatch } from '@wordpress/data';
import { __experimentalUseDropZone as useDropZone } from '@wordpress/compose';
import { useBlockElement } from '../block-list/use-block-props/use-block-refs';
import BlockPopoverCover from '../block-popover/cover';
import {
	range,
	GridRect,
	getGridInfo,
	getGridItemRect,
	getGridTrackMeasurement,
	getGridCellAtPointer,
} from './utils';
import { store as blockEditorStore } from '../../store';
import { useGetNumberOfBlocksBeforeCell } from './use-get-number-of-blocks-before-cell';
import { useManualGridDrop } from './use-manual-grid-drop';
import { useGridAreaSelection } from './use-grid-area-selection';
import ButtonBlockAppender from '../button-block-appender';
import { unlock } from '../../lock-unlock';
import { BlockRefs } from '../provider/block-refs-provider';
import { blockDragOffsets } from '../block-draggable/drag-offset';
import {
	getManualGridDropRects,
	getManualGridDropSpans,
	getManualGridDropTrackSizes,
} from './manual-grid-drop';
import type { GridDropSpans, GridDropTrackSizes } from './manual-grid-drop';
import {
	DEFAULT_BLOCK_STYLE_STATE,
	getStyleForState,
} from '../../hooks/block-style-state';
import { isPlainObject } from '../../utils/object';
import { getIframeClientTransform } from '../../utils/dom';
import type {
	AutoGridVisualizerProps,
	GridDropBlock,
	GridDropPlacement,
	GridInfo,
	GridItemAttributes,
	GridVisualizerCellProps,
	GridVisualizerCellPosition,
	GridVisualizerGridProps,
	GridVisualizerProps,
	ManualGridVisualizerProps,
} from './types';

/**
 * Renders the editing overlay for a grid block when grid tools are available.
 *
 * @param props                     Component props.
 * @param props.clientId            Client ID of the grid block.
 * @param [props.contentRef]        Ref to the visualizer's grid element.
 * @param [props.parentLayout]      Layout of the grid block.
 * @param [props.childGridClientId] Client ID of a selected nested grid.
 * @return The grid visualizer, or null when the grid is hidden or unavailable.
 */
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

/**
 * Measures the grid and keeps its overlay aligned as the grid and its children
 * resize. Renders an interactive or automatic grid visualizer as appropriate.
 *
 * @param props                     Component props.
 * @param props.gridClientId        Client ID of the grid block.
 * @param props.gridElement         DOM element of the grid block.
 * @param [props.isManualGrid]      Whether the grid uses manual placement.
 * @param [props.childGridClientId] Client ID of a selected nested grid.
 * @param ref                       Ref to the visualizer's grid element.
 * @return The positioned grid overlay.
 */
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
			/**
			 * Refreshes the overlay's measurements when the grid resizes.
			 */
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
				/**
				 * Gets the origin for positioning the grid overlay.
				 *
				 * @return Zero-sized rectangle at the grid's physical top-left corner.
				 */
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
					'is-dropping-allowed': isDragging,
					'is-manual-grid': isManualGrid,
				} ) }
				clientId={ gridClientId }
				__unstablePopoverSlot={
					isManualGrid
						? 'block-editor-grid-visualizer'
						: '__unstable-block-tools-after'
				}
			>
				{ isManualGrid ? (
					<ManualGridVisualizer
						gridClientId={ gridClientId }
						gridElement={ gridElement }
						gridInfo={ gridInfo }
						childGridRect={ childGridRect }
						isDragging={ isDragging }
						contentRef={ ref }
					/>
				) : (
					<div
						ref={ ref }
						className="block-editor-grid-visualizer__grid"
						style={ gridInfo.style }
					>
						<AutoGridVisualizer
							gridInfo={ gridInfo }
							childGridRect={ childGridRect }
						/>
					</div>
				) }
			</BlockPopoverCover>
		);
	}
);

/**
 * Renders cell outlines for an automatically placed grid. Cells underneath a
 * selected nested grid are transparent so its own visualizer is visible.
 *
 * @param props               Component props.
 * @param props.gridInfo      Measured grid dimensions and styles.
 * @param props.childGridRect Position of the selected nested grid, if any.
 * @return The grid cells.
 */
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

/**
 * Renders the interactive cells of a manual grid, including appenders for
 * empty cells and selected areas, and previews for blocks being dragged in.
 *
 * @param props               Component props.
 * @param props.gridClientId  Client ID of the grid block.
 * @param props.gridElement   DOM element of the grid block.
 * @param props.gridInfo      Measured grid dimensions and styles.
 * @param props.childGridRect Position of the selected nested grid, if any.
 * @param props.isDragging    Whether blocks are being dragged.
 * @param props.contentRef    Ref to the visualizer's grid element.
 * @return The interactive grid overlay.
 */
function ManualGridVisualizer( {
	gridClientId,
	gridElement,
	gridInfo,
	childGridRect,
	isDragging,
	contentRef,
}: ManualGridVisualizerProps ) {
	const { area, clearArea, startSelection, gridHandlers } =
		useGridAreaSelection( gridElement.ownerDocument );
	const selectedRect = area && ! area.isSelecting ? area.rect : null;
	useEffect( () => {
		if ( isDragging ) {
			clearArea();
		}
	}, [ isDragging, clearArea ] );

	const [ highlightedItems, setHighlightedItems ] = useState<
		GridDropPlacement[] | null
	>( null );
	const dropZoneRef = useGridVisualizerDropZone(
		gridClientId,
		gridElement,
		gridInfo,
		isDragging,
		setHighlightedItems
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

	/**
	 * Checks whether a cell is available for insertion or starting an area
	 * selection. Cells in a completed selection or selected nested grid also
	 * remain selectable, and insertion is disabled while blocks are dragged.
	 *
	 * @param column One-based column index.
	 * @param row    One-based row index.
	 * @return Whether the cell can be selected.
	 */
	const canSelectCell = useCallback(
		( column: number, row: number ) =>
			occupiedRects !== null &&
			( selectedRect?.contains( column, row ) ||
				childGridRect?.contains( column, row ) ||
				! occupiedRects.some( ( rect ) =>
					rect.contains( column, row )
				) ),
		[ occupiedRects, childGridRect, selectedRect ]
	);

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
						canSelectCell( column, row ) &&
						! selectedRect?.contains( column, row );
					return (
						<GridVisualizerCell
							key={ `${ row }-${ column }` }
							column={ column }
							row={ row }
							isInsertable={ showAppender }
							color={
								isChildGridCell
									? 'transparent'
									: gridInfo.currentColor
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
		[ gridInfo, childGridRect, canSelectCell, gridClientId, selectedRect ]
	);

	return (
		<div
			ref={ contentRef }
			className="block-editor-grid-visualizer__grid"
			style={ gridInfo.style }
			onPointerDownCapture={ ( event ) =>
				startSelection( event, canSelectCell )
			}
			{ ...gridHandlers }
		>
			{ cells }
			{ area && ! isDragging && (
				<div
					className={ clsx(
						'block-editor-grid-visualizer__cell block-editor-grid-visualizer__selection',
						{ 'is-insertable': selectedRect }
					) }
					style={ {
						gridColumn: `${ area.rect.columnStart } / span ${ area.rect.columnSpan }`,
						gridRow: `${ area.rect.rowStart } / span ${ area.rect.rowSpan }`,
					} }
				>
					{ selectedRect && (
						<GridVisualizerAppender
							column={ selectedRect.columnStart }
							row={ selectedRect.rowStart }
							columnSpan={ selectedRect.columnSpan }
							rowSpan={ selectedRect.rowSpan }
							gridClientId={ gridClientId }
							gridInfo={ gridInfo }
							onInsert={ clearArea }
						/>
					) }
				</div>
			) }
			<div
				className="block-editor-grid-visualizer__drop-zone"
				ref={ dropZoneRef }
			/>
			{ isDragging &&
				highlightedItems &&
				createPortal(
					<div
						className="block-editor-grid-visualizer__drop-preview-container"
						aria-hidden="true"
						style={ { ...gridInfo.style, inset: 0 } }
					>
						{ highlightedItems.map( ( { clientId, rect } ) => (
							<div
								key={ clientId }
								className="block-editor-grid-visualizer__drop-preview"
								style={ {
									gridColumn: `${ rect.columnStart } / span ${ rect.columnSpan }`,
									gridRow: `${ rect.rowStart } / span ${ rect.rowSpan }`,
								} }
							/>
						) ) }
					</div>,
					gridElement
				) }
		</div>
	);
}

/**
 * Renders a single grid cell outline and its optional insertion control.
 *
 * @param props                Component props.
 * @param props.color          Color of the cell outline.
 * @param [props.column]       Column in which to position the cell.
 * @param [props.row]          Row in which to position the cell.
 * @param [props.children]     Content to render inside the cell.
 * @param [props.isInsertable] Whether the cell accepts insertions.
 * @return The visualizer cell.
 */
function GridVisualizerCell( {
	color,
	column,
	row,
	children,
	isInsertable,
}: GridVisualizerCellProps ) {
	return (
		<div
			className={ clsx( 'block-editor-grid-visualizer__cell', {
				'is-insertable': isInsertable,
			} ) }
			style={ {
				gridColumn: column,
				gridRow: row,
				boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${ color } 20%, #0000)`,
				color,
			} }
		>
			{ children }
		</div>
	);
}

/**
 * Sets up the drop zone for a manual grid. Calculates and previews the
 * placement of dragged blocks, reusing measurements throughout the drag,
 * and applies the final placement when the blocks are dropped.
 *
 * @param gridClientId        Client ID of the destination grid.
 * @param gridElement         DOM element of the destination grid.
 * @param gridInfo            Measured grid dimensions and styles.
 * @param isDragging          Whether blocks are being dragged.
 * @param setHighlightedItems Callback to update the drop preview rectangles.
 * @return Ref callback for the drop zone element.
 */
function useGridVisualizerDropZone(
	gridClientId: string,
	gridElement: Element,
	gridInfo: GridInfo,
	isDragging: boolean,
	setHighlightedItems: Dispatch<
		SetStateAction< GridDropPlacement[] | null >
	>
) {
	const { refsMap } = useContext( BlockRefs );
	const tracksRef = useRef<
		| ( ReturnType< typeof getGridTrackMeasurement > & {
				gridInfo: GridInfo;
		  } )
		| null
	>( null );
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
		preview?: {
			items: ( GridDropBlock & GridDropPlacement )[];
			sourceRootClientId: string | null;
			preserveRelativePositions: boolean;
			column: number;
			row: number;
		};
	} | null >( null );
	const commitDrop = useManualGridDrop( gridClientId, gridInfo.numColumns );
	useEffect( () => {
		if ( ! isDragging ) {
			dropCacheRef.current = null;
			setHighlightedItems( null );
		}
	}, [ isDragging, setHighlightedItems ] );

	/**
	 * Validates the dragged blocks and calculates their destination placements
	 * from the pointer position and the dragged block's offset. Caches the
	 * measurements and preview for repeated drag-over events.
	 *
	 * @param event Drag event used to calculate the drop position.
	 * @return Drop data including the placements, or undefined for an invalid drop.
	 */
	function getDrop( event: DragEvent ) {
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
		// One continuous surface includes the gutters between cells.
		const dropZone = event.currentTarget as HTMLElement;
		const grid = dropZone.parentElement!;
		if ( tracksRef.current?.gridInfo !== gridInfo ) {
			tracksRef.current = {
				gridInfo,
				...getGridTrackMeasurement( grid ),
			};
		}
		const { isRightToLeft } = tracksRef.current;
		let { clientX, clientY } = event;
		const blockElement = refsMap.get( srcClientId );
		const dragOffset = blockElement
			? blockDragOffsets.get( blockElement )
			: undefined;
		if ( dragOffset && blockElement ) {
			const corner = isRightToLeft ? 'topRight' : 'topLeft';
			let { x, y } = dragOffset[ corner ];
			const frame = blockElement.ownerDocument.defaultView
				?.frameElement as HTMLElement | null;
			if ( frame && frame.ownerDocument === dropZone.ownerDocument ) {
				const { scaleX, scaleY } = getIframeClientTransform( frame );
				x *= scaleX;
				y *= scaleY;
			}
			clientX -= x;
			clientY -= y;
		}
		// Snap the visual's leading edge, retaining the point where the block
		// was grabbed. Larger blocks switch halfway between cell starts.
		const { column, row } = getGridCellAtPointer(
			dropZone,
			clientX,
			clientY,
			tracksRef.current,
			!! dragOffset
		);
		if ( ! column || ! row ) {
			return;
		}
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
		const blocks = clientIds.map( ( clientId ) =>
			cache.blocks.get( clientId )!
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
	 * Updates the highlighted rectangles for the current valid drop position.
	 *
	 * @param event Drag event.
	 */
	function highlightDrop( event: DragEvent ) {
		setHighlightedItems( getDrop( event )?.items ?? null );
	}

	/**
	 * Clears the highlighted drop rectangles and the cached preview position.
	 */
	function clearHighlight() {
		setHighlightedItems( null );
		if ( dropCacheRef.current ) {
			dropCacheRef.current.preview = undefined;
		}
	}

	return useDropZone( {
		onDragEnter: highlightDrop,
		onDragOver: highlightDrop,
		onDragLeave: clearHighlight,
		onDragEnd: clearHighlight,
		/**
		 * Applies the final drop placement and clears the preview.
		 *
		 * @param event Drop event.
		 */
		onDrop( event ) {
			const drop = getDrop( event );
			setHighlightedItems( null );
			if ( ! drop ) {
				return;
			}
			commitDrop( drop.items, drop.sourceRootClientId );
		},
	} );
}

/**
 * Focuses the appender for a completed drag selection so it can be activated
 * with the keyboard or dismissed with Escape, keeping the canvas scroll position.
 *
 * @param button The newly mounted appender button, or null when unmounted.
 */
function focusGridAreaAppender( button: HTMLButtonElement | null ) {
	button?.focus( { preventScroll: true } );
}

/**
 * Renders an inserter for a grid cell or selected area. Assigns the chosen
 * placement to the inserted block and moves it into the grid's reading order.
 *
 * @param props              Component props.
 * @param props.column       Starting column of the insertion area.
 * @param props.row          Starting row of the insertion area.
 * @param [props.columnSpan] Number of columns spanned by the area.
 * @param [props.rowSpan]    Number of rows spanned by the area.
 * @param props.gridClientId Client ID of the destination grid.
 * @param props.gridInfo     Measured grid dimensions and styles.
 * @param [props.onInsert]   Callback after a block is inserted.
 * @return The block appender button.
 */
function GridVisualizerAppender( {
	column,
	row,
	columnSpan,
	rowSpan,
	gridClientId,
	gridInfo,
	onInsert,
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
			ref={ onInsert && focusGridAreaAppender }
			rootClientId={ gridClientId }
			className="block-editor-grid-visualizer__appender"
			onSelect={ ( block ) => {
				if ( ! block ) {
					return;
				}
				updateBlockAttributes( block.clientId, {
					style: {
						layout: {
							columnStart: column,
							rowStart: row,
							...( columnSpan !== undefined && { columnSpan } ),
							...( rowSpan !== undefined && { rowSpan } ),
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
				onInsert?.();
			} }
		/>
	);
}
