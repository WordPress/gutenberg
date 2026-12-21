import type { KeyboardEvent } from 'react';

const NAVIGATION_KEYS = new Set( [
	'ArrowUp',
	'ArrowDown',
	'ArrowLeft',
	'ArrowRight',
	'Home',
	'End',
] );

/**
 * Wraps a popup's `onKeyDown` so arrow, Home and End keys do not bubble to
 * React ancestors outside the popup.
 *
 * A portaled popup still bubbles its events through the React tree. Base UI
 * 1.10 lets these keys through and relies on its composites ignoring keys
 * from portaled popups. Composites from another Base UI copy or version, such
 * as one in another bundle, or from another library do not, so the keys could
 * move their roving focus. Earlier Base UI versions stopped these keys.
 *
 * @param onKeyDown The consumer's key handler, which runs first.
 */
export function stopNavigationKeyPropagation<
	Event extends KeyboardEvent< HTMLElement >,
>( onKeyDown?: ( event: Event ) => void ) {
	return ( event: Event ) => {
		onKeyDown?.( event );
		if ( NAVIGATION_KEYS.has( event.key ) ) {
			event.stopPropagation();
		}
	};
}
