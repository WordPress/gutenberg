import type { RefObject } from 'react';
import { useEffect } from '@wordpress/element';

// How close to its end, in pixels, the list has to be scrolled.
const SCROLL_THRESHOLD = 600;

/**
 * Returns the element the items of a DataViews view scroll in: the layout
 * area of the view.
 *
 * @param panel The element the DataViews view is in.
 * @return The scrolling element, if the view has rendered its layout.
 */
export function getListScroller( panel: HTMLElement | null ) {
	return panel?.querySelector< HTMLElement >(
		'.dataviews-layout__container'
	);
}

/**
 * Tells when the end of a list is close, so that the list can go on: the
 * Patterns and Media tabs have no pages, and take more items as they are
 * scrolled.
 *
 * It is checked on every scroll, and once more whenever the list changes,
 * since a short first batch or a collapsed group can leave room without any
 * scrolling.
 *
 * @param panelRef   The element the DataViews view is in.
 * @param isEnabled  Whether to watch the list: there is more to show, and it
 *                   isn't on its way already.
 * @param onReachEnd Called when the end of the list is close. It has to keep
 *                   its identity between renders.
 * @param listKey    Changes with the list, e.g. the number of its items.
 */
export default function useListEnd(
	panelRef: RefObject< HTMLElement | null >,
	isEnabled: boolean,
	onReachEnd: () => void,
	listKey: unknown
) {
	useEffect( () => {
		const scroller = getListScroller( panelRef.current );
		if ( ! scroller || ! isEnabled ) {
			return;
		}
		const checkEnd = () => {
			if (
				scroller.scrollTop + scroller.clientHeight >=
				scroller.scrollHeight - SCROLL_THRESHOLD
			) {
				onReachEnd();
			}
		};
		checkEnd();
		scroller.addEventListener( 'scroll', checkEnd, { passive: true } );
		// Collapsing or expanding a group changes the height of the list
		// without scrolling it.
		const observer =
			typeof ResizeObserver === 'undefined'
				? undefined
				: new ResizeObserver( checkEnd );
		if ( scroller.firstElementChild ) {
			observer?.observe( scroller.firstElementChild );
		}
		return () => {
			scroller.removeEventListener( 'scroll', checkEnd );
			observer?.disconnect();
		};
	}, [ panelRef, isEnabled, onReachEnd, listKey ] );
}
