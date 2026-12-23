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
 * Finds the selectable cell that received an event within the grid.
 *
 * @param event Pointer or click event on the grid.
 * @return The selection's starting button and rectangle, if available.
 */
function getSelectionOrigin( event: MouseEvent< HTMLDivElement > ) {
	const cell = ( event.target as Element ).closest< HTMLButtonElement >(
		'button.block-editor-grid-visualizer__cell'
	);
	if ( ! cell || ! event.currentTarget.contains( cell ) ) {
		return;
	}
	return {
		cell,
		rect: new GridRect( {
			columnStart: Number( cell.style.gridColumnStart ),
			rowStart: Number( cell.style.gridRowStart ),
		} ),
	};
}

/**
 * Selects a rectangular insertion area by clicking or dragging grid cells.
 * Tracks the pointer across the editor and canvas documents and supports
 * selecting a single cell with the keyboard.
 *
 * @param canvasDocument Document containing the editable canvas.
 * @return Selection state, a reset callback, and grid event handlers.
 */
export function useGridAreaSelection( canvasDocument: Document ) {
	const [ area, setArea ] = useState< {
		rect: GridRect;
		isSelecting: boolean;
	} | null >( null );
	const controllerRef = useRef< AbortController | null >( null );
	const selectionOriginRef = useRef< HTMLButtonElement | null >( null );

	/**
	 * Stops tracking the active pointer and removes its document listeners.
	 */
	const stopSelection = useCallback( () => {
		controllerRef.current?.abort();
		controllerRef.current = null;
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
	 * Starts an area selection on a selectable cell. Captures the pointer on
	 * the grid and listens in the editor and canvas iframe when present.
	 *
	 * @param event Pointer down event on the grid overlay.
	 */
	function startSelection( event: GridPointerEvent ) {
		if ( ! event.isPrimary || event.button !== 0 ) {
			return;
		}
		const origin = getSelectionOrigin( event );
		if ( ! origin ) {
			return;
		}

		const { cell, rect: startRect } = origin;
		const grid = event.currentTarget;
		const tracks = getGridTrackMeasurement( grid );
		const controller = new AbortController();
		const { pointerId } = event;
		stopSelection();
		controllerRef.current = controller;
		selectionOriginRef.current = cell;
		setArea( { rect: startRect, isSelecting: true } );
		grid.setPointerCapture( pointerId );

		/**
		 * Updates the rectangle between the starting and current cells.
		 * Releasing the pointer completes the selection, including single cells.
		 *
		 * @param point       Current pointer position in editor coordinates.
		 * @param isSelecting Whether the pointer is still moving with the button pressed.
		 */
		function updateSelection(
			point: PointerPosition,
			isSelecting: boolean
		) {
			const { column, row } = getGridCellAtPointer(
				grid,
				point.clientX,
				point.clientY,
				tracks
			);
			if ( ! column || ! row ) {
				clearArea();
				return;
			}
			if ( ! isSelecting ) {
				stopSelection();
			}
			const rect = new GridRect( {
				columnStart: Math.min( startRect.columnStart, column ),
				rowStart: Math.min( startRect.rowStart, row ),
				columnEnd: Math.max( startRect.columnStart, column ),
				rowEnd: Math.max( startRect.rowStart, row ),
			} );
			setArea( ( previous ) =>
				previous?.isSelecting === isSelecting &&
				previous.rect.containsRect( rect ) &&
				rect.containsRect( previous.rect )
					? previous
					: { rect, isSelecting }
			);
		}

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
			const point =
				frame && nativeEvent.currentTarget === canvasDocument
					? getPointerInEditor( nativeEvent, frame )
					: nativeEvent;
			if ( isSelecting && nativeEvent.buttons === 0 ) {
				if ( ! pendingRelease ) {
					// Give a queued pointerup the chance to supply the exact
					// endpoint of a selection released outside both documents.
					editorDocument.defaultView!.requestAnimationFrame( () => {
						if ( ! controller.signal.aborted && pendingRelease ) {
							updateSelection( pendingRelease, false );
						}
					} );
				}
				pendingRelease = point;
				return;
			}
			pendingRelease = undefined;
			updateSelection( point, isSelecting );
		}
		const options = { capture: true, signal: controller.signal };
		for ( const document of documents ) {
			document.addEventListener( 'pointermove', trackPointer, options );
			document.addEventListener( 'pointerup', trackPointer, options );
			document.addEventListener( 'pointercancel', trackPointer, options );
			document.addEventListener( 'pointerdown', trackPointer, options );
		}
	}

	return {
		area,
		clearArea,
		gridHandlers: {
			onPointerDownCapture: startSelection,
			/**
			 * Selects a single cell when its button is activated with the keyboard.
			 * Pointer activation is handled by the selection's pointer listeners.
			 *
			 * @param event Click event from the grid.
			 */
			onClick: ( event: MouseEvent< HTMLDivElement > ) => {
				if ( event.detail ) {
					return;
				}
				const origin = getSelectionOrigin( event );
				if ( origin ) {
					stopSelection();
					selectionOriginRef.current = origin.cell;
					setArea( { rect: origin.rect, isSelecting: false } );
				}
			},
			/**
			 * Clears the area and restores focus to the starting cell on Escape.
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
					selectionOriginRef.current?.focus( {
						preventScroll: true,
					} );
				}
			},
		},
	};
}
