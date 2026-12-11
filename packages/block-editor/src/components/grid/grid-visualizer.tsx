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
	getGridTracks,
	getClosestTrack,
	getTrackAtPosition,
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
import { getLayoutFrame, getLayoutRect, toLayoutPoint } from '../../utils/dom';
import type {
	AutoGridVisualizerProps,
	GridDropBlock,
	GridDropPlacement,
	GridInfo,
	GridItemAttributes,
	GridTrack,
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
	const { refsMap } = useContext( BlockRefs );
	const occupiedRects = useMemo( () => {
		if ( ! gridItemStyles ) {
			return null;
		}
		const rects: GridRect[] = [];
		for ( const [ clientId, style ] of Object.entries( gridItemStyles ) ) {
			const {
				columnStart,
				rowStart,
				columnSpan = 1,
				rowSpan = 1,
				isFixedSize,
				// The style attribute is an object when set.
			} = ( style as GridItemAttributes[ 'style' ] )?.layout ?? {};
			if ( ! columnStart || ! rowStart ) {
				continue;
			}
			if ( isFixedSize === true ) {
				const element = refsMap.get( clientId );
				if ( element?.parentElement === gridElement ) {
					// The canvas can render a drawn area at a different size in
					// a narrow preview. Read its grid lines from the live CSS.
					const placement =
						element.ownerDocument.defaultView!.getComputedStyle(
							element
						);
					const renderedColumn = Number( placement.gridColumnStart );
					const renderedRow = Number( placement.gridRowStart );
					const renderedColumns = Number(
						placement.gridColumnEnd.match( /^span (\d+)$/ )?.[ 1 ]
					);
					const renderedRows = Number(
						placement.gridRowEnd.match( /^span (\d+)$/ )?.[ 1 ]
					);
					const renderedRect = new GridRect( {
						columnStart: renderedColumn,
						rowStart: renderedRow,
						columnSpan: renderedColumns,
						rowSpan: renderedRows,
					} );
					if (
						renderedColumn > 0 &&
						renderedRow > 0 &&
						renderedRect.columnEnd <= gridInfo.numColumns &&
						renderedRect.rowEnd <= gridInfo.numRows
					) {
						rects.push( renderedRect );
						continue;
					}
				}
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
	}, [ gridElement, gridInfo, gridItemStyles, refsMap ] );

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
							gridElement={ gridElement }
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
				columns: getGridTracks( grid, 'column' ),
				rows: getGridTracks( grid, 'row' ),
				isRightToLeft:
					grid.ownerDocument.defaultView!.getComputedStyle( grid )
						.direction === 'rtl',
			};
		}
		const { columns, rows, isRightToLeft } = tracksRef.current;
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
		const left =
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
				: getTrackAtPosition( tracks, position );
		const column = getTrack( columns, left );
		const row = getTrack( rows, top );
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

	function highlightDrop( event: DragEvent ) {
		setHighlightedItems( getDrop( event )?.items ?? null );
	}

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

function focusGridAreaAppender( button: HTMLButtonElement | null ) {
	button?.focus( { preventScroll: true } );
}

function GridVisualizerAppender( {
	column,
	row,
	columnSpan,
	rowSpan,
	gridClientId,
	gridInfo,
	gridElement,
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
							...( columnSpan !== undefined && { columnSpan } ),
							...( rowSpan !== undefined && { rowSpan } ),
							...( columnSpan !== undefined &&
								rowSpan !== undefined && {
									isFixedSize: true,
									gridWidthAtInsertion:
										gridElement?.clientWidth || undefined,
								} ),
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
