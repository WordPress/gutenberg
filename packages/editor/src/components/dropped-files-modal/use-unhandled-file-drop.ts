import { getFilesFromDataTransfer } from '@wordpress/dom';
import { useRefEffect } from '@wordpress/compose';

/**
 * Whether files are being dragged. Dragging an image of a web page also carries
 * a file, but comes with HTML.
 *
 * @param event The drag event.
 */
function isDraggingFiles( event: DragEvent ) {
	const types = event.dataTransfer?.types ?? [];
	return types.includes( 'Files' ) && ! types.includes( 'text/html' );
}

/**
 * Returns a ref for an element in which to watch for dropped files that nothing
 * else, such as a drop zone, handles.
 *
 * @param onFilesDrop Called with the files.
 * @param isDisabled  Whether to ignore dropped files.
 */
export default function useUnhandledFileDrop(
	onFilesDrop: ( files: File[] ) => void,
	isDisabled: boolean
) {
	return useRefEffect< HTMLDivElement >(
		( element ) => {
			if ( isDisabled ) {
				return;
			}

			const { ownerDocument } = element;

			function isUnhandled( event: DragEvent ) {
				const target = event.target as Element;
				return (
					! event.defaultPrevented &&
					isDraggingFiles( event ) &&
					element.contains( target ) &&
					// The browser handles these.
					! target.closest?.( 'input[type="file"]' )
				);
			}

			function onDragOver( event: DragEvent ) {
				if ( isUnhandled( event ) ) {
					// Allow dropping here.
					event.preventDefault();
				}
			}

			function onDrop( event: DragEvent ) {
				if ( ! isUnhandled( event ) ) {
					return;
				}
				// Keep the browser from opening the file.
				event.preventDefault();
				const files = getFilesFromDataTransfer( event.dataTransfer! );
				if ( files.length ) {
					onFilesDrop( files );
				}
			}

			// Listen on the document, because React's own listeners are on an
			// ancestor of the element and have to run first.
			ownerDocument.addEventListener( 'dragover', onDragOver );
			ownerDocument.addEventListener( 'drop', onDrop );
			return () => {
				ownerDocument.removeEventListener( 'dragover', onDragOver );
				ownerDocument.removeEventListener( 'drop', onDrop );
			};
		},
		[ onFilesDrop, isDisabled ]
	);
}
