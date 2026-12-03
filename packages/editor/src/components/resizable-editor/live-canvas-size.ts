import { useSyncExternalStore } from '@wordpress/element';

interface LiveCanvasSize {
	width: number;
	height?: number;
}

let liveCanvasSize: LiveCanvasSize | undefined;
const listeners = new Set< () => void >();

function subscribe( listener: () => void ) {
	listeners.add( listener );
	return () => {
		listeners.delete( listener );
	};
}

function getLiveCanvasSize() {
	return liveCanvasSize;
}

/**
 * Sets the canvas size while it is being resized, or clears it with undefined.
 *
 * The canvas width is only written to the editor store when the device type
 * changes, so this lets the viewport status follow the pointer without
 * re-rendering everything that subscribes to the editor store. Only one canvas
 * can be resized at a time, so a single module-level value is enough.
 *
 * @param size The canvas size.
 */
export function setLiveCanvasSize( size: LiveCanvasSize | undefined ) {
	if (
		liveCanvasSize?.width === size?.width &&
		liveCanvasSize?.height === size?.height
	) {
		return;
	}
	liveCanvasSize = size;
	listeners.forEach( ( listener ) => listener() );
}

/**
 * Returns the canvas size while it is being resized, or undefined otherwise.
 *
 * @return The live canvas size.
 */
export function useLiveCanvasSize(): LiveCanvasSize | undefined {
	return useSyncExternalStore(
		subscribe,
		getLiveCanvasSize,
		getLiveCanvasSize
	);
}
