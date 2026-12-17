import type { useRegistry } from '@wordpress/data';
import { store as editorStore } from '../../store';

type Registry = ReturnType< typeof useRegistry >;

interface DocumentReference {
	postType: string;
	id: string | number;
}

/**
 * How long zooming takes, and how it eases: quick to start, slow to land.
 */
const ZOOM_DURATION = 400;
const ZOOM_EASING = 'cubic-bezier(0.2, 0, 0, 1)';

/**
 * How long one preview takes to give way to the other.
 */
const FADE_DURATION = 150;

/**
 * How long to wait, at most, for a preview to be drawn, and for the editor
 * to open a document. Past that, whatever there is gets shown.
 */
const PREVIEW_TIMEOUT = 1500;
const DOCUMENT_TIMEOUT = 4000;

/**
 * How long the editor is given to draw a document it has just opened.
 */
const DOCUMENT_SETTLE_DURATION = 250;

/**
 * What zooming sets on the editor's preview, to take back afterwards.
 */
const CANVAS_PROPERTIES = [
	'visibility',
	'z-index',
	'pointer-events',
	'transform-origin',
];

/**
 * Returns the editor's preview of the open document, which the documents are
 * drawn over.
 *
 * @param layer The element the documents are drawn in.
 * @return The editor's canvas, if it is there.
 */
export function getCanvas( layer: HTMLElement | null ) {
	return (
		layer?.parentElement?.querySelector< HTMLElement >(
			':scope > .editor-visual-editor'
		) ?? null
	);
}

/**
 * Hides the editor's preview behind the documents, out of reach of the
 * keyboard too.
 *
 * @param canvas The editor's canvas.
 */
export function hideCanvas( canvas: HTMLElement ) {
	canvas.style.visibility = 'hidden';
}

/**
 * Puts the editor's preview back as it was before the documents were drawn
 * over it.
 *
 * @param canvas The editor's canvas.
 */
export function releaseCanvas( canvas: HTMLElement | null ) {
	canvas?.getAnimations().forEach( ( animation ) => animation.cancel() );
	CANVAS_PROPERTIES.forEach( ( property ) =>
		canvas?.style.removeProperty( property )
	);
}

/**
 * Returns the document the editor has open.
 *
 * @param registry The data registry.
 * @return The document, if there is one.
 */
export function getOpenDocument(
	registry: Registry
): DocumentReference | undefined {
	const { getCurrentPostType, getCurrentPostId } =
		registry.select( editorStore );
	const postType = getCurrentPostType();
	const id = getCurrentPostId();
	return postType && id ? { postType, id } : undefined;
}

/**
 * Moves and scales an element, from where one element is to where another
 * is. The two are the same shape, so nothing is stretched.
 *
 * @param element The element to move.
 * @param from    The element whose place it starts in.
 * @param to      The element whose place it ends in.
 * @return A promise that resolves once it is there, where it stays.
 */
function zoom( element: HTMLElement, from: HTMLElement, to: HTMLElement ) {
	const start = from.getBoundingClientRect();
	const end = to.getBoundingClientRect();
	if ( ! start.width || ! end.width ) {
		return Promise.resolve();
	}
	// Measured from the top left, whichever way the text runs.
	element.style.transformOrigin = '0 0';
	return element
		.animate(
			[
				{ transform: 'none' },
				{
					transform: `translate(${ end.left - start.left }px, ${
						end.top - start.top
					}px) scale(${ end.width / start.width })`,
				},
			],
			{ duration: ZOOM_DURATION, easing: ZOOM_EASING, fill: 'forwards' }
		)
		.finished.then( () => {} );
}

/**
 * Fades an element out.
 *
 * @param element The element.
 * @return A promise that resolves once it can't be seen, which it stays.
 */
function fadeOut( element: HTMLElement ) {
	return element
		.animate( [ { opacity: 1 }, { opacity: 0 } ], {
			duration: FADE_DURATION,
			easing: 'linear',
			fill: 'forwards',
		} )
		.finished.then( () => {} );
}

/**
 * Waits for a document's preview to be drawn in its place in the list.
 *
 * @param preview The element the preview is drawn in.
 * @return A promise that resolves once it is, or after a while if it isn't.
 */
function whenPreviewIsDrawn( preview: HTMLElement ) {
	return new Promise< void >( ( resolve ) => {
		const view = preview.ownerDocument.defaultView ?? window;
		const deadline = Date.now() + PREVIEW_TIMEOUT;
		const check = () => {
			const body =
				preview.querySelector( 'iframe' )?.contentDocument?.body;
			if (
				! preview.isConnected ||
				Date.now() > deadline ||
				body?.querySelector( '.is-root-container > *' )
			) {
				// A frame more, for what was found to be painted.
				view.requestAnimationFrame( () => resolve() );
				return;
			}
			view.requestAnimationFrame( check );
		};
		check();
	} );
}

/**
 * Zooms out: the editor's preview shrinks into the place its document has
 * among the others, which appear around it, and gives way to the document's
 * own preview there once that is drawn.
 *
 * @param canvas The editor's canvas.
 * @param layer  The element the documents are drawn in, over the canvas.
 * @param target The element the document is previewed in.
 * @return A promise that resolves once the canvas is hidden behind the layer.
 */
export function zoomOut(
	canvas: HTMLElement,
	layer: HTMLElement,
	target: HTMLElement
) {
	canvas.style.zIndex = '2';
	canvas.style.pointerEvents = 'none';
	layer.animate( [ { opacity: 0 }, { opacity: 1 } ], {
		duration: ZOOM_DURATION * 0.75,
		easing: 'ease-out',
	} );
	return (
		zoom( canvas, layer, target )
			.then( () => whenPreviewIsDrawn( target ) )
			.then( () => fadeOut( canvas ) )
			// An animation that was canceled: the documents were left.
			.catch( () => {} )
			.then( () => {
				if ( layer.isConnected ) {
					releaseCanvas( canvas );
					hideCanvas( canvas );
				}
			} )
	);
}

/**
 * Zooms in: a document's preview grows to fill the area, over the others,
 * which fade away.
 *
 * @param preview The element the document is previewed in.
 * @param layer   The element the documents are drawn in, and scroll in.
 * @return A promise that resolves once the preview fills the area.
 */
export function zoomIn( preview: HTMLElement, layer: HTMLElement ) {
	// Nothing scrolls while the preview grows past what was scrolled to.
	layer.style.overflow = 'hidden';
	layer.classList.add( 'is-zooming-in' );
	preview.classList.add( 'is-zoom-target' );
	return zoom( preview, preview, layer ).catch( () => {} );
}

/**
 * Shows the editor's preview again, as the documents over it fade away.
 *
 * @param layer      The element the documents are drawn in.
 * @param withMotion Whether to fade.
 * @return A promise that resolves once the documents can't be seen.
 */
export function revealCanvas( layer: HTMLElement, withMotion: boolean ) {
	getCanvas( layer )?.style.removeProperty( 'visibility' );
	return withMotion ? fadeOut( layer ).catch( () => {} ) : Promise.resolve();
}

/**
 * Waits for the editor to open a document, and to draw it.
 *
 * @param registry The data registry.
 * @param document The document.
 * @return A promise that resolves once it has, or after a while if it hasn't.
 */
export function whenDocumentIsOpen(
	registry: Registry,
	document: DocumentReference
) {
	return new Promise< void >( ( resolve ) => {
		const isOpen = () => {
			const open = getOpenDocument( registry );
			return (
				open?.postType === document.postType &&
				String( open.id ) === String( document.id )
			);
		};
		let unsubscribe = () => {};
		const timeout = setTimeout( () => {
			unsubscribe();
			resolve();
		}, DOCUMENT_TIMEOUT );
		const check = () => {
			if ( ! isOpen() ) {
				return;
			}
			unsubscribe();
			clearTimeout( timeout );
			setTimeout( resolve, DOCUMENT_SETTLE_DURATION );
		};
		unsubscribe = registry.subscribe( check, editorStore );
		check();
	} );
}
