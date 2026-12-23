import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { getIframeClientTransform } from '../../utils/dom';
import {
	getGridTrackMeasurement,
	getGridCellAtPointer,
	GridRect,
} from './utils';

type GridPointerEvent = PointerEvent< HTMLDivElement >;
type PointerPosition = Pick<
	PointerEvent,
	'clientX' | 'clientY' | 'pointerId'
>;

/**
 * Converts a pointer position from the canvas iframe to the editor document's
 * client coordinates, accounting for the iframe's position, borders and scale.
 *
 * @param point           Pointer position in the canvas iframe.
 * @param point.clientX   Horizontal client coordinate.
 * @param point.clientY   Vertical client coordinate.
 * @param point.pointerId ID of the active pointer.
 * @param frame           Canvas iframe element in the editor document.
 * @return Pointer position in editor coordinates with the same pointer ID.
 */
function getPointerInEditor(
	{ clientX, clientY, pointerId }: PointerPosition,
	frame: HTMLElement
) {
	const { left, top, scaleX, scaleY } = getIframeClientTransform( frame );
	return {
		pointerId,
		clientX: left + clientX * scaleX,
		clientY: top + clientY * scaleY,
	};
}

/**
 * Manages dragging across grid cells to select a rectangular insertion area.
 * Tracks the pointer across the editor and canvas documents, distinguishes a
 * click on a cell appender from a multi-cell drag, and finalizes the area on
 * pointer release.
 *
 * @param canvasDocument Document containing the editable canvas.
 * @return Selection state, selection controls, and grid event handlers.
 */
export function useGridAreaSelection( canvasDocument: Document ) {
	const [ area, setArea ] = useState< {
		rect: GridRect;
		isSelecting: boolean;
	} | null >( null );
	const selectionStartRef = useRef<
		| ( ReturnType< typeof getGridTrackMeasurement > & {
				pointerId: number;
				clientX: number;
				clientY: number;
				column: number;
				row: number;
				popover: Element | null;
				controller: AbortController;
		  } )
		| null
	>( null );
	const suppressClickRef = useRef( false );

	/**
	 * Stops tracking the active pointer and removes its document listeners.
	 */
	const stopSelection = useCallback( () => {
		selectionStartRef.current?.controller.abort();
		selectionStartRef.current = null;
	}, [] );
	/**
	 * Stops pointer tracking and clears the selected area.
	 */
	const clearArea = useCallback( () => {
		stopSelection();
		setArea( null );
	}, [ stopSelection ] );
	useEffect( () => stopSelection, [ stopSelection ] );

	/**
	 * Prepares a selection when the primary pointer is pressed over a selectable
	 * cell or an inserter popover covering the grid. Records the starting cell,
	 * captures the pointer, and listens in the editor and its canvas iframe
	 * when present.
	 *
	 * @param event         Pointer down event on the grid overlay.
	 * @param canSelectCell Callback that checks whether the starting cell is selectable.
	 */
	function startSelection(
		event: GridPointerEvent,
		canSelectCell: ( column: number, row: number ) => boolean
	) {
		if ( ! event.isPrimary || event.button !== 0 ) {
			return;
		}
		suppressClickRef.current = false;

		const grid = event.currentTarget;
		const target = event.target as Element;
		const isInsideGrid = grid.contains( target );
		const cell = isInsideGrid
			? target.closest< HTMLDivElement >(
					'.block-editor-grid-visualizer__cell.is-insertable'
				)
			: null;
		// An open inserter can cover part of the grid while its events still
		// propagate through this overlay in the React tree.
		const popover = isInsideGrid
			? null
			: target.closest( '.block-editor-inserter__popover.is-quick' );
		if ( ! cell && ! popover ) {
			return;
		}

		const tracks = getGridTrackMeasurement( grid );
		const {
			column,
			row,
			isInsideGrid: isOverGrid,
		} = cell &&
		! cell.classList.contains( 'block-editor-grid-visualizer__selection' )
			? {
					column: Number( cell.style.gridColumnStart ),
					row: Number( cell.style.gridRowStart ),
					isInsideGrid: true,
				}
			: getGridCellAtPointer(
					grid,
					event.clientX,
					event.clientY,
					tracks
				);
		if (
			! column ||
			! row ||
			( ! isInsideGrid && ! isOverGrid ) ||
			! canSelectCell( column, row )
		) {
			return;
		}
		const controller = new AbortController();
		const { pointerId } = event;
		stopSelection();
		selectionStartRef.current = {
			...tracks,
			pointerId,
			clientX: event.clientX,
			clientY: event.clientY,
			column,
			row,
			popover,
			controller,
		};
		if ( ! popover && ! area?.rect.contains( column, row ) ) {
			setArea( null );
		}
		// Preserve the click on the appender or picker until the pointer
		// crosses into another cell. Empty surfaces can capture on the grid.
		const captureTarget = popover
			? target
			: ( target.closest( '.block-editor-grid-visualizer__appender' ) ??
				grid );
		captureTarget.setPointerCapture( pointerId );

		const editorDocument = grid.ownerDocument;
		const canvasFrame = canvasDocument.defaultView
			?.frameElement as HTMLElement | null;
		const frame =
			canvasFrame?.ownerDocument === editorDocument ? canvasFrame : null;
		const documents = frame
			? [ editorDocument, canvasDocument ]
			: [ editorDocument ];
		let pendingRelease: PointerPosition | undefined;
		/**
		 * Tracks movement, release, or cancellation of the active pointer.
		 * Converts events delivered inside the canvas iframe to editor coordinates,
		 * and handles a release outside the observed documents when pointer
		 * movement resumes with no buttons pressed.
		 *
		 * @param nativeEvent Pointer event from either observed document.
		 */
		function trackPointer( nativeEvent: globalThis.PointerEvent ) {
			if ( nativeEvent.pointerId !== pointerId ) {
				return;
			}
			const isSelecting = nativeEvent.type === 'pointermove';
			if (
				nativeEvent.type === 'pointercancel' ||
				nativeEvent.type === 'pointerdown'
			) {
				clearArea();
				return;
			}
			const isInCanvas =
				frame && nativeEvent.currentTarget === canvasDocument;
			const point = isInCanvas
				? getPointerInEditor( nativeEvent, frame )
				: nativeEvent;
			if ( isSelecting && nativeEvent.buttons === 0 ) {
				if ( ! pendingRelease ) {
					// Give a queued pointerup the chance to supply the exact
					// endpoint. An unpressed move can also signal a release
					// that happened outside both documents.
					editorDocument.defaultView!.requestAnimationFrame( () => {
						if ( controller.signal.aborted || ! pendingRelease ) {
							return;
						}
						if ( suppressClickRef.current ) {
							updateSelection(
								grid,
								pendingRelease,
								false,
								false
							);
						} else {
							stopSelection();
						}
					} );
				}
				pendingRelease = point;
				return;
			}
			pendingRelease = undefined;
			updateSelection( grid, point, isSelecting, ! isInCanvas );
		}
		const options = { capture: true, signal: controller.signal };
		for ( const document of documents ) {
			document.addEventListener( 'pointermove', trackPointer, options );
			document.addEventListener( 'pointerup', trackPointer, options );
			document.addEventListener( 'pointercancel', trackPointer, options );
			document.addEventListener( 'pointerdown', trackPointer, options );
		}
	}

	/**
	 * Updates the rectangle between the starting and current cells. Crossing
	 * into another cell begins the area selection and suppresses the appender's
	 * pointer click. Releasing the pointer completes the selection.
	 *
	 * @param grid        Grid visualizer element.
	 * @param event       Current pointer position in editor coordinates.
	 * @param isSelecting Whether the pointer is still moving with the button pressed.
	 * @param canCapture  Whether pointer capture can be transferred to the grid.
	 */
	function updateSelection(
		grid: HTMLDivElement,
		event: PointerPosition,
		isSelecting: boolean,
		canCapture: boolean
	) {
		const start = selectionStartRef.current;
		if ( start?.pointerId !== event.pointerId ) {
			return;
		}
		if ( ! isSelecting ) {
			stopSelection();
		}
		if (
			! suppressClickRef.current &&
			event.clientX === start.clientX &&
			event.clientY === start.clientY
		) {
			return;
		}

		if ( start.popover && ! suppressClickRef.current ) {
			const { left, right, top, bottom } =
				start.popover.getBoundingClientRect();
			if (
				event.clientX >= left &&
				event.clientX <= right &&
				event.clientY >= top &&
				event.clientY <= bottom
			) {
				return;
			}
		}

		const { column, row } = getGridCellAtPointer(
			grid,
			event.clientX,
			event.clientY,
			start
		);
		if ( ! column || ! row ) {
			clearArea();
			return;
		}
		const isMultiCell = column !== start.column || row !== start.row;
		if ( ! suppressClickRef.current ) {
			if ( ! isMultiCell ) {
				return;
			}
			suppressClickRef.current = true;
			if ( isSelecting && canCapture ) {
				// The original button can unmount when it becomes a preview.
				grid.setPointerCapture( event.pointerId );
			}
		}
		const rect =
			isMultiCell || ( isSelecting && suppressClickRef.current )
				? new GridRect( {
						columnStart: Math.min( start.column, column ),
						rowStart: Math.min( start.row, row ),
						columnEnd: Math.max( start.column, column ),
						rowEnd: Math.max( start.row, row ),
					} )
				: null;
		setArea( ( previous ) => {
			if ( ! rect ) {
				return null;
			}
			return previous?.isSelecting === isSelecting &&
				previous.rect.containsRect( rect ) &&
				rect.containsRect( previous.rect )
				? previous
				: { rect, isSelecting };
		} );
	}

	return {
		area,
		clearArea,
		startSelection,
		gridHandlers: {
			/**
			 * Suppresses the pointer-generated click after dragging an area, while
			 * allowing keyboard activation of the area appender.
			 *
			 * @param event Click event captured by the grid overlay.
			 */
			onClickCapture: ( event: MouseEvent< HTMLDivElement > ) => {
				if ( suppressClickRef.current && event.detail ) {
					event.preventDefault();
					event.stopPropagation();
				}
			},
			/**
			 * Clears the area when Escape is pressed within the grid overlay.
			 *
			 * @param event Keyboard event from the grid or its appender.
			 */
			onKeyDown: ( event: KeyboardEvent< HTMLDivElement > ) => {
				if (
					area &&
					event.key === 'Escape' &&
					! event.defaultPrevented
				) {
					event.stopPropagation();
					clearArea();
				}
			},
		},
	};
}
