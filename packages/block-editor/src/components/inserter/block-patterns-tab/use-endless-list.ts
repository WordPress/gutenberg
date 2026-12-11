import type { RefObject } from 'react';
import { useCallback, useEffect, useMemo, useState } from '@wordpress/element';
import useListEnd, { getListScroller } from '../hooks/use-list-end';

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

	// Start again from the first items, and from the top, whenever the
	// results change (another filter or search), rather than wherever the
	// previous ones were scrolled to. `scrollTo` is guarded because jsdom
	// leaves it undefined.
	useEffect( () => {
		setVisibleCount( batchSize );
		getListScroller( panelRef.current )?.scrollTo?.( 0, 0 );
	}, [ resetKey, batchSize, panelRef ] );

	// Take more items when the end of the list is close.
	const showMoreItems = useCallback(
		() => setVisibleCount( ( count ) => count + batchSize ),
		[ batchSize ]
	);
	useListEnd( panelRef, hasMoreItems, showMoreItems, visibleCount );

	return visibleItems;
}
