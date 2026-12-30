import { blockDragOffsets } from '../block-draggable/drag-offset';
import { getLayoutFrame, getLayoutRect, toLayoutPoint } from '../../utils/dom';
import type { ChildDragOptions } from '../../layouts/types';

/**
 * Starts dragging a block of a manual placement grid by its body. The grid
 * shows the cells the block will land in, so the block stays in place, dimmed,
 * instead of following the pointer, and the browser's drag image is a hidden
 * pixel.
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
 * @param blockElement  The block's element in the canvas.
 * @param event         The `dragstart` event.
 * @param event.clientX
 * @param event.clientY
 *
 * @return The offsets from the top-left and top-right corners.
 */
function getGridItemDragOffsets(
	blockElement: HTMLElement,
	{ clientX, clientY }: Pick< DragEvent, 'clientX' | 'clientY' >
) {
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
	// A `dragstart` event always has drag data.
	const dataTransfer = event.dataTransfer!;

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

	const { ownerDocument } = blockElement;
	ownerDocument.defaultView!.getSelection()!.removeAllRanges();

	// Chrome shows a globe icon if the drag image has no dimensions.
	const dragElement = ownerDocument.createElement( 'div' );
	dragElement.style.width = '1px';
	dragElement.style.height = '1px';
	dragElement.style.position = 'fixed';
	dragElement.style.visibility = 'hidden';
	ownerDocument.body.appendChild( dragElement );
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
	const endTargets = new Set< EventTarget >( [
		ownerDocument,
		document,
		blockElement,
	] );

	// The grid's drop layer covers the block once dragging starts. Chrome
	// cancels a drag when that happens during `dragstart`, so it waits for
	// the first `dragover`.
	function startGridDrag() {
		ownerDocument.removeEventListener( 'dragover', startGridDrag );
		startDraggingBlocks( [ clientId ] );
		document.body.classList.add( 'is-dragging-components-draggable' );
		ownerDocument.documentElement.classList.add( 'is-dragging' );
	}

	function endGridDrag() {
		ownerDocument.removeEventListener( 'dragover', startGridDrag );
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
	ownerDocument.addEventListener( 'dragover', startGridDrag );
}
