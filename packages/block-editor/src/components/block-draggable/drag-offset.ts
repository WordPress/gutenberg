import { getLayoutFrame } from '../../utils/dom';

type DragOffset = { x: number; y: number };

/**
 * Offsets between the pointer and a directly dragged block's top corners,
 * in its document's viewport coordinates. The corners can have different
 * vertical offsets after rotation.
 * DataTransfer cannot supply it during dragover, when its data is protected.
 */
export const blockDragOffsets = new WeakMap<
	Element,
	{ topLeft: DragOffset; topRight: DragOffset }
>();

/**
 * Measures the grab point and scales the drag visual about that point.
 *
 * @param element       The dragged block.
 * @param bounds        The block's painted bounds before dragging.
 * @param event         The drag start event.
 * @param event.clientX
 * @param event.clientY
 * @param dragScale     Scale of the drag visual. Defaults to one that keeps
 *                      a tall block's visual small. A block that stays in
 *                      place while dragged isn't scaled.
 * @return The drag transform and offsets from the scaled top corners.
 */
export function getBlockDragGeometry(
	element: HTMLElement,
	bounds: DOMRect,
	{ clientX, clientY }: Pick< DragEvent, 'clientX' | 'clientY' >,
	dragScale = bounds.height > 200 ? 200 / bounds.height : 1
) {
	const frame = getLayoutFrame( element );
	const width = frame ? element.offsetWidth : bounds.width;
	const height = frame ? element.offsetHeight : bounds.height;
	// The centre of the painted bounds is the transformed box centre.
	const fromCenter = {
		x: clientX - ( bounds.left + bounds.width / 2 ),
		y: clientY - ( bounds.top + bounds.height / 2 ),
		w: 0,
	};
	const localOffset =
		frame?.inverse().transformPoint( fromCenter ) ?? fromCenter;
	const grabX = width / 2 + localOffset.x;
	const grabY = height / 2 + localOffset.y;
	const offsetFromCorner = ( cornerX: number ) => {
		const vector = {
			x: ( grabX - cornerX ) * dragScale,
			y: grabY * dragScale,
			w: 0,
		};
		const { x, y } = frame?.transformPoint( vector ) ?? vector;
		return { x, y };
	};
	const { transform, transformOrigin } =
		element.ownerDocument.defaultView!.getComputedStyle( element );
	const baseTransform =
		transform && transform !== 'none' ? `${ transform } ` : '';
	let dragTransform = `${ baseTransform }scale(${ dragScale })`;
	if ( dragScale < 1 ) {
		// Append a scale about the grab point to the block's existing transform.
		const [ originX, originY ] = transformOrigin
			.split( ' ' )
			.map( parseFloat );
		const x = ( grabX - originX ) * ( 1 - dragScale );
		const y = ( grabY - originY ) * ( 1 - dragScale );
		dragTransform = `${ baseTransform }translate(${ x }px, ${ y }px) scale(${ dragScale })`;
	}
	return {
		transform: dragTransform,
		offsets: {
			topLeft: offsetFromCorner( 0 ),
			topRight: offsetFromCorner( width ),
		},
	};
}
