import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { getLayoutFrame, getLayoutRect, toLayoutPoint } from '../../utils/dom';
import { getGridTracks, getTrackAtPosition, GridRect } from './utils';

type GridPointerEvent = PointerEvent< HTMLDivElement >;
type PointerPosition = Pick<
	PointerEvent,
	'clientX' | 'clientY' | 'pointerId'
>;

function measureTracks( grid: HTMLDivElement ) {
	const computedStyle =
		grid.ownerDocument.defaultView!.getComputedStyle( grid );
	return {
		columns: getGridTracks( grid, 'column', { computedStyle } ),
		rows: getGridTracks( grid, 'row', { computedStyle } ),
		isRightToLeft: computedStyle.direction === 'rtl',
	};
}

function getCellAtPointer(
	grid: HTMLDivElement,
	{ clientX, clientY }: PointerPosition,
	{ columns, rows, isRightToLeft }: ReturnType< typeof measureTracks >
) {
	const frame = getLayoutFrame( grid.parentElement );
	const bounds = getLayoutRect( grid, frame );
	const { x, y } = toLayoutPoint( frame, clientX, clientY );
	return {
		column: getTrackAtPosition(
			columns,
			isRightToLeft ? bounds.right - x : x - bounds.left
		),
		row: getTrackAtPosition( rows, y - bounds.top ),
		isInsideGrid:
			x >= bounds.left &&
			x <= bounds.right &&
			y >= bounds.top &&
			y <= bounds.bottom,
	};
}

function getPointerInEditor(
	{ clientX, clientY, pointerId }: PointerPosition,
	frame: HTMLElement
) {
	const { left, top, width, height } = frame.getBoundingClientRect();
	return {
		pointerId,
		clientX:
			left +
			( ( frame.clientLeft + clientX ) * width ) / frame.offsetWidth,
		clientY:
			top +
			( ( frame.clientTop + clientY ) * height ) / frame.offsetHeight,
	};
}

export function useGridAreaSelection( canvasDocument: Document ) {
	const [ area, setArea ] = useState< {
		rect: GridRect;
		isSelecting: boolean;
	} | null >( null );
	const selectionStartRef = useRef<
		| ( ReturnType< typeof measureTracks > & {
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

	const stopSelection = useCallback( () => {
		selectionStartRef.current?.controller.abort();
		selectionStartRef.current = null;
	}, [] );
	const clearArea = useCallback( () => {
		stopSelection();
		setArea( null );
	}, [ stopSelection ] );
	useEffect( () => stopSelection, [ stopSelection ] );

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

		const tracks = measureTracks( grid );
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
			: getCellAtPointer( grid, event, tracks );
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
		// The browser can release capture and deliver the remaining events
		// inside the canvas iframe even after the drag started in the editor.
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

		const { column, row } = getCellAtPointer( grid, event, start );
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
			onClickCapture: ( event: MouseEvent< HTMLDivElement > ) => {
				if ( suppressClickRef.current && event.detail ) {
					event.preventDefault();
					event.stopPropagation();
				}
			},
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
