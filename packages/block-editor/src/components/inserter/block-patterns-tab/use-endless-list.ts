import type { RefObject } from 'react';
import { useCallback, useEffect, useMemo, useState } from '@wordpress/element';

// How close to its end, in pixels, the list has to be scrolled to grow.
const SCROLL_THRESHOLD = 600;

/**
 * Shows a long list a batch at a time. The list starts with its first items
 * and takes more as its end is scrolled close, so the previews of a long list
 * aren't all drawn at once. There are no pages: the list goes on as it is
 * scrolled.
 *
 * @param items     Every item of the list.
 * @param panelRef  The element the DataViews view is in. The items scroll
 *                  inside it, in the layout area of the view.
 * @param batchSize How many items the list starts with, and how many more it
 *                  takes each time its end comes close.
 * @param resetKey  Names what is listed: the filters and the search. When it
 *                  changes the list starts again from its first items, and
 *                  from the top.
 * @return The items to show.
 */
export default function useEndlessList< Item >(
	items: Item[],
	panelRef: RefObject< HTMLElement | null >,
	batchSize: number,
	resetKey: string
): Item[] {
	const [ visibleCount, setVisibleCount ] = useState( batchSize );
	const visibleItems = useMemo(
		() => items.slice( 0, visibleCount ),
		[ items, visibleCount ]
	);
	const hasMoreItems = visibleCount < items.length;

	const getScroller = useCallback(
		() =>
			panelRef.current?.querySelector< HTMLElement >(
				'.dataviews-layout__container'
			),
		[ panelRef ]
	);

	// Start again from the first items, and from the top, whenever the
	// results change (another filter or search), rather than wherever the
	// previous ones were scrolled to. `scrollTo` is guarded because jsdom
	// leaves it undefined.
	useEffect( () => {
		setVisibleCount( batchSize );
		getScroller()?.scrollTo?.( 0, 0 );
	}, [ resetKey, batchSize, getScroller ] );

	// Take more items when the end of the list is close. It is checked on
	// every scroll, and once more whenever the list changes, since collapsing
	// a group or a short first batch can leave room without any scrolling.
	useEffect( () => {
		const scroller = getScroller();
		if ( ! scroller || ! hasMoreItems ) {
			return;
		}
		const growIfNearEnd = () => {
			if (
				scroller.scrollTop + scroller.clientHeight >=
				scroller.scrollHeight - SCROLL_THRESHOLD
			) {
				setVisibleCount( ( count ) => count + batchSize );
			}
		};
		growIfNearEnd();
		scroller.addEventListener( 'scroll', growIfNearEnd, {
			passive: true,
		} );
		// Collapsing or expanding a group changes the height of the list
		// without scrolling it.
		const observer =
			typeof ResizeObserver === 'undefined'
				? undefined
				: new ResizeObserver( growIfNearEnd );
		if ( scroller.firstElementChild ) {
			observer?.observe( scroller.firstElementChild );
		}
		return () => {
			scroller.removeEventListener( 'scroll', growIfNearEnd );
			observer?.disconnect();
		};
	}, [ getScroller, hasMoreItems, visibleCount, batchSize ] );

	return visibleItems;
}
