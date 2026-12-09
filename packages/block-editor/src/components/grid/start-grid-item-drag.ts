import { blockDragOffsets } from '../block-draggable/drag-offset';
import { getLayoutFrame, getLayoutRect, toLayoutPoint } from '../../utils/dom';
import type { ChildDragOptions } from '../../layouts/types';

/**
 * The class of a grid's drop layer, which takes the drags over that grid.
 */
const DROP_LAYER_CLASS = 'block-editor-grid-visualizer__drop-layer';

/**
 * Where a touch drag from a grid item's drag handle is, whether it is moving,
 * dropped, or cancelled, and the drop layer of the innermost grid under it.
 */
export interface GridItemPointerDragEvent {
	type: 'move' | 'drop' | 'cancel';
	clientX: number;
	clientY: number;
	dropLayer: Element | undefined;
}

/**
 * Called as a touch drag from a grid item's drag handle moves, when it is
 * dropped, and when it is cancelled.
 */
export type GridItemPointerDragListener = (
	event: GridItemPointerDragEvent
) => void;

/**
 * Starts dragging a block of a manual placement grid, from its body or from
 * its drag handle. The grid shows the cells the block will land in, so the
 * block stays in place, dimmed, instead of following the pointer, and the
 * browser's drag image is a hidden pixel.
 *
 * @param event                       The `dragstart` event.
 * @param options                     Options.
 * @param options.clientId            Client ID of the dragged block.
 * @param options.rootClientId        Client ID of the grid.
 * @param options.blockElement        The block's element in the canvas.
 * @param options.startDraggingBlocks Marks blocks as being dragged.
 * @param options.stopDraggingBlocks  Marks the drag as over.
 */
/**
 * Gets the offsets between the pointer and the top corners of the area a
 * block takes up in its grid, in its document's viewport coordinates. The
 * area is the block's place in the layout, whatever transform paints the
 * block or the grid elsewhere, so the block lands by the cells it takes up.
 *
 * A block dragged by its drag handle is grabbed outside it, in the editor
 * around the canvas, and keeps the same offsets, so that it doesn't jump when
 * the drag starts.
 *
 * @param blockElement  The block's element in the canvas.
 * @param event         The event that starts the drag, on the block or on
 *                      its drag handle.
 * @param event.clientX
 * @param event.clientY
 * @param event.target
 *
 * @return The offsets from the top-left and top-right corners.
 */
function getGridItemDragOffsets(
	blockElement: HTMLElement,
	{
		clientX,
		clientY,
		target,
	}: Pick< MouseEvent, 'clientX' | 'clientY' | 'target' >
) {
	// A position in the editor around the canvas is converted to the canvas.
	const canvasFrame = blockElement.ownerDocument.defaultView?.frameElement as
		HTMLElement | null | undefined;
	if (
		canvasFrame &&
		( target as Node | null )?.ownerDocument === canvasFrame.ownerDocument
	) {
		const frameRect = canvasFrame.getBoundingClientRect();
		clientX =
			( ( clientX - frameRect.left ) * canvasFrame.offsetWidth ) /
				frameRect.width -
			canvasFrame.clientLeft;
		clientY =
			( ( clientY - frameRect.top ) * canvasFrame.offsetHeight ) /
				frameRect.height -
			canvasFrame.clientTop;
	}
	const frame = getLayoutFrame( blockElement.parentElement );
	const rect = getLayoutRect( blockElement, frame );
	const pointer = toLayoutPoint( frame, clientX, clientY );
	const offsetFromCorner = ( cornerX: number ) => {
		const vector = {
			x: pointer.x - cornerX,
			y: pointer.y - rect.top,
			w: 0,
		};
		const { x, y } = frame?.transformPoint( vector ) ?? vector;
		return { x, y };
	};
	return {
		topLeft: offsetFromCorner( rect.left ),
		topRight: offsetFromCorner( rect.right ),
	};
}

export function startGridItemDrag(
	event: DragEvent,
	{
		clientId,
		rootClientId,
		blockElement,
		startDraggingBlocks,
		stopDraggingBlocks,
	}: ChildDragOptions
) {
	// A `dragstart` event always has drag data, and starts on the block or
	// on its handle.
	const dataTransfer = event.dataTransfer!;
	const target = event.target as Element;

	dataTransfer.effectAllowed = 'move'; // remove "+" cursor
	dataTransfer.clearData();
	dataTransfer.setData(
		'wp-blocks',
		JSON.stringify( {
			type: 'block',
			srcClientIds: [ clientId ],
			srcRootClientId: rootClientId,
		} )
	);

	// The canvas, and the editor around it when the drag starts on a handle
	// there.
	const { ownerDocument } = blockElement;
	const sourceDocument = target.ownerDocument;
	ownerDocument.defaultView!.getSelection()!.removeAllRanges();

	// Chrome shows a globe icon if the drag image has no dimensions.
	const dragElement = sourceDocument.createElement( 'div' );
	dragElement.style.width = '1px';
	dragElement.style.height = '1px';
	dragElement.style.position = 'fixed';
	dragElement.style.visibility = 'hidden';
	sourceDocument.body.appendChild( dragElement );
	dataTransfer.setDragImage( dragElement, 0, 0 );

	// The grid snaps the block's corner to its cells, keeping the point where
	// the block was grabbed under the pointer.
	blockDragOffsets.set(
		blockElement,
		getGridItemDragOffsets( blockElement, event )
	);

	const originalOpacity = blockElement.style.opacity;
	blockElement.style.opacity = '0.5';

	// The grid's drop layer is in the editor's document, outside the canvas,
	// and a drop there can re-render the block, after which its `dragend` no
	// longer reaches the canvas. The drag ends on whichever comes first.
	const documents = new Set( [ ownerDocument, document ] );
	const endTargets = new Set< EventTarget >( [
		...documents,
		blockElement,
		target,
	] );

	// The grid's drop layer covers the block once dragging starts. Chrome
	// cancels a drag when that happens during `dragstart`, so it waits for
	// the first `dragover`, over the canvas or the editor around it.
	function startGridDrag() {
		for ( const startTarget of documents ) {
			startTarget.removeEventListener( 'dragover', startGridDrag );
		}
		startDraggingBlocks( [ clientId ] );
		document.body.classList.add( 'is-dragging-components-draggable' );
		ownerDocument.documentElement.classList.add( 'is-dragging' );
	}

	function endGridDrag() {
		for ( const startTarget of documents ) {
			startTarget.removeEventListener( 'dragover', startGridDrag );
		}
		for ( const endTarget of endTargets ) {
			endTarget.removeEventListener( 'dragend', endGridDrag );
			endTarget.removeEventListener( 'drop', endGridDrag );
		}
		blockDragOffsets.delete( blockElement );
		blockElement.style.opacity = originalOpacity;
		dragElement.remove();
		stopDraggingBlocks();
		document.body.classList.remove( 'is-dragging-components-draggable' );
		ownerDocument.documentElement.classList.remove( 'is-dragging' );
	}

	for ( const endTarget of endTargets ) {
		endTarget.addEventListener( 'dragend', endGridDrag );
		endTarget.addEventListener( 'drop', endGridDrag );
	}
	for ( const startTarget of documents ) {
		startTarget.addEventListener( 'dragover', startGridDrag );
	}
}

/**
 * The drop layers of the grids on screen, told where a touch drag from a drag
 * handle goes, since touch screens don't start the browser's drag and drop
 * from a handle.
 */
const pointerDragListeners = new Set< GridItemPointerDragListener >();

/**
 * Listens to touch drags started from grid item drag handles.
 *
 * @param listener Called as the drag moves, when it is dropped, and when it is cancelled.
 *
 * @return Stops listening.
 */
export function subscribeToGridItemPointerDrag(
	listener: GridItemPointerDragListener
): () => void {
	pointerDragListeners.add( listener );
	return () => {
		pointerDragListeners.delete( listener );
	};
}

/**
 * Starts dragging a block of a manual placement grid from its drag handle with
 * a touch. It follows the touch with pointer events and tells the grids' drop
 * layers, which work out the landing cells as they do for a drag with a mouse.
 * The block stays in place, dimmed.
 *
 * @param event                       The `pointerdown` event on the handle.
 * @param options                     Options.
 * @param options.clientId            Client ID of the dragged block.
 * @param options.blockElement        The block's element in the canvas.
 * @param options.handle              The drag handle.
 * @param options.startDraggingBlocks Marks blocks as being dragged.
 * @param options.stopDraggingBlocks  Marks the drag as over.
 */
export function startGridItemPointerDrag(
	event: PointerEvent,
	{
		clientId,
		blockElement,
		handle,
		startDraggingBlocks,
		stopDraggingBlocks,
	}: Omit< ChildDragOptions, 'rootClientId' > & {
		/** The drag handle. */
		handle: HTMLElement;
	}
) {
	const { pointerId } = event;
	// Keeps the drag going while the touch is over the canvas iframe, and
	// stops the press from selecting text. The toolbar the handle is in is
	// hidden while dragging, so the drag is followed from the handle's
	// document, which still gets the events if the capture is lost.
	handle.setPointerCapture( pointerId );
	event.preventDefault();
	const { ownerDocument } = handle;

	// The block keeps its offset from the touch, as it does from a mouse.
	blockDragOffsets.set(
		blockElement,
		getGridItemDragOffsets( blockElement, event )
	);

	const originalOpacity = blockElement.style.opacity;
	let isStarted = false;

	// The drop layers are in the handle's document. The topmost one under the
	// touch is looked up once for all the grids.
	function notify(
		type: GridItemPointerDragEvent[ 'type' ],
		{ clientX, clientY }: Pick< PointerEvent, 'clientX' | 'clientY' >
	) {
		const dropLayer = ownerDocument
			.elementsFromPoint( clientX, clientY )
			.find( ( element ) =>
				element.classList.contains( DROP_LAYER_CLASS )
			);
		for ( const listener of pointerDragListeners ) {
			listener( { type, clientX, clientY, dropLayer } );
		}
	}

	function onPointerMove( moveEvent: PointerEvent ) {
		if ( moveEvent.pointerId !== pointerId ) {
			return;
		}
		// A tap on the handle doesn't start a drag.
		if ( ! isStarted ) {
			isStarted = true;
			blockElement.style.opacity = '0.5';
			startDraggingBlocks( [ clientId ] );
		}
		notify( 'move', moveEvent );
	}

	function end( endEvent: PointerEvent ) {
		if ( endEvent.pointerId !== pointerId ) {
			return;
		}
		ownerDocument.removeEventListener( 'pointermove', onPointerMove );
		ownerDocument.removeEventListener( 'pointerup', end );
		ownerDocument.removeEventListener( 'pointercancel', end );
		blockDragOffsets.delete( blockElement );
		if ( ! isStarted ) {
			return;
		}
		notify( endEvent.type === 'pointerup' ? 'drop' : 'cancel', endEvent );
		blockElement.style.opacity = originalOpacity;
		stopDraggingBlocks();
	}

	ownerDocument.addEventListener( 'pointermove', onPointerMove );
	ownerDocument.addEventListener( 'pointerup', end );
	ownerDocument.addEventListener( 'pointercancel', end );
}
