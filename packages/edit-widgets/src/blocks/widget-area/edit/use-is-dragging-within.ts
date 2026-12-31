import { useState, useEffect } from '@wordpress/element';
import type { RefObject } from '@wordpress/element';

/**
 * A React hook to determine if it's dragging within the target element.
 *
 * @param elementRef The target elementRef object.
 *
 * @return Is dragging within the target element.
 */
const useIsDraggingWithin = (
	elementRef: RefObject< HTMLElement | undefined >
) => {
	const [ isDraggingWithin, setIsDraggingWithin ] = useState( false );

	useEffect( () => {
		const { ownerDocument } = elementRef.current!;

		function handleDragStart( event: DragEvent ) {
			// Check the first time when the dragging starts.
			handleDragEnter( event );
		}

		// Set to false whenever the user cancel the drag event by either releasing the mouse or press Escape.
		function handleDragEnd() {
			setIsDraggingWithin( false );
		}

		function handleDragEnter( event: DragEvent ) {
			// Check if the current target is inside the item element.
			if ( elementRef.current!.contains( event.target as Node ) ) {
				setIsDraggingWithin( true );
			} else {
				setIsDraggingWithin( false );
			}
		}

		// Bind these events to the document to catch all drag events.
		// Ideally, we can also use `event.relatedTarget`, but sadly that doesn't work in Safari.
		ownerDocument.addEventListener( 'dragstart', handleDragStart );
		ownerDocument.addEventListener( 'dragend', handleDragEnd );
		ownerDocument.addEventListener( 'dragenter', handleDragEnter );

		return () => {
			ownerDocument.removeEventListener( 'dragstart', handleDragStart );
			ownerDocument.removeEventListener( 'dragend', handleDragEnd );
			ownerDocument.removeEventListener( 'dragenter', handleDragEnter );
		};
	}, [] );

	return isDraggingWithin;
};

export default useIsDraggingWithin;
