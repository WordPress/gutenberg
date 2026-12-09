import { useEffect, useRef } from '@wordpress/element';
import type { PointerEvent, RefObject } from 'react';
import { prepareReorderAnimation } from './animate-reorder';

/**
 * How far, in pixels, the pointer moves before a press becomes a drag. A
 * shorter press is a click, which opens the menu of the handle.
 */
const DRAG_THRESHOLD = 4;

type Sorting = {
	list: HTMLUListElement;
	items: HTMLElement[];
	item: HTMLElement;
	from: number;
	to: number;
	/** The top of each item, from the top of the list, when the drag began. */
	tops: number[];
	heights: number[];
	/** The distance between the top of two items next to each other. */
	gap: number;
	/** Where the pointer was in the list when the drag began. */
	pointerOffset: number;
	onKeyDown: ( event: KeyboardEvent ) => void;
};

type Press = {
	pointerId: number;
	startX: number;
	startY: number;
	sorting: Sorting | null;
};

function clamp( value: number, min: number, max: number ) {
	return Math.min( Math.max( value, min ), max );
}

/**
 * Lets users drag the list item of a row to a new position in its list, by
 * pressing a handle and moving the pointer. Works with a mouse, a pen and
 * touch. Escape cancels the drag.
 *
 * The other rows make room while the row is dragged, through transforms on
 * their list items. Nothing moves in the DOM until the drop, when
 * `onDrop` updates the order and the dropped row glides into its place.
 *
 * @param options         The list and the dragged item.
 * @param options.listRef The list whose items are sorted.
 * @param options.itemRef The list item of the row.
 * @param options.onDrop  Called on a drop at a new position, with the old
 *                        and the new position, and the number of rows.
 */
export function useReorderDrag( {
	listRef,
	itemRef,
	onDrop,
}: {
	listRef: RefObject< HTMLUListElement | null > | undefined;
	itemRef: RefObject< HTMLElement | null >;
	onDrop: ( from: number, to: number, count: number ) => void;
} ) {
	const pressRef = useRef< Press | null >( null );
	const wasDraggedRef = useRef( false );
	const onDropRef = useRef( onDrop );

	useEffect( () => {
		onDropRef.current = onDrop;
	} );

	function finish( commit: boolean ) {
		const sorting = pressRef.current?.sorting;
		pressRef.current = null;

		if ( ! sorting ) {
			return;
		}

		const { list, items, item, from, to, onKeyDown } = sorting;
		// Where the rows are now, including the dragged row under the
		// pointer, so that they glide from there into their places.
		const play = prepareReorderAnimation( list );

		// Removed together, so that the other rows do not slide back.
		for ( const element of items ) {
			element.style.removeProperty( 'transform' );
		}
		list.removeAttribute( 'data-sorting' );
		list.ownerDocument.removeEventListener( 'keydown', onKeyDown, true );

		// Within the same event, so the new order renders before the next
		// paint, and the row does not jump back to its old place first.
		if ( commit && to !== from ) {
			onDropRef.current( from, to, items.length );
		}

		// The dropped row keeps floating until it lands.
		play().then( () => item.removeAttribute( 'data-lifted' ) );
	}

	// A row removed while it is dragged leaves no transforms behind.
	useEffect( () => () => finish( false ), [] );

	function start( press: Press ): Sorting | null {
		const list = listRef?.current;
		const item = itemRef.current;
		const items = list
			? ( Array.from( list.children ) as HTMLElement[] )
			: [];
		const from = item ? items.indexOf( item ) : -1;

		if ( ! list || ! item || from === -1 ) {
			return null;
		}

		const listTop = list.getBoundingClientRect().top;
		const rects = items.map( ( element ) =>
			element.getBoundingClientRect()
		);
		const tops = rects.map( ( rect ) => rect.top - listTop );
		const heights = rects.map( ( rect ) => rect.height );
		const document = list.ownerDocument;

		const onKeyDown = ( event: KeyboardEvent ) => {
			if ( event.key === 'Escape' ) {
				// Escape ends the drag, not a dialog or popover around it.
				event.preventDefault();
				event.stopPropagation();
				finish( false );
			}
		};
		document.addEventListener( 'keydown', onKeyDown, true );
		document.getSelection()?.removeAllRanges();
		list.setAttribute( 'data-sorting', '' );
		item.setAttribute( 'data-lifted', '' );

		return {
			list,
			items,
			item,
			from,
			to: from,
			tops,
			heights,
			gap: parseFloat( getComputedStyle( list ).rowGap ) || 0,
			pointerOffset: press.startY - listTop,
			onKeyDown,
		};
	}

	function move( sorting: Sorting, clientY: number ) {
		const { list, items, from, tops, heights, gap } = sorting;
		const last = items.length - 1;
		// From the current top of the list, so that the drag follows the
		// list when it scrolls.
		const offset = clamp(
			clientY - list.getBoundingClientRect().top - sorting.pointerOffset,
			tops[ 0 ] - tops[ from ],
			tops[ last ] + heights[ last ] - tops[ from ] - heights[ from ]
		);
		const top = tops[ from ] + offset;
		const bottom = top + heights[ from ];

		// A row makes room once the leading edge of the dragged row passes
		// its middle. The edges, and not the middle of the dragged row, so
		// that the row reaches the ends of the list, where the drag stops.
		let to = from;
		items.forEach( ( _, index ) => {
			const middle = tops[ index ] + heights[ index ] / 2;
			if ( index > from && bottom > middle ) {
				to++;
			} else if ( index < from && top < middle ) {
				to--;
			}
		} );

		// The rows between the old and the new position make room.
		const step = heights[ from ] + gap;
		items.forEach( ( element, index ) => {
			let shift = 0;
			if ( index === from ) {
				shift = offset;
			} else if ( from < index && index <= to ) {
				shift = -step;
			} else if ( to <= index && index < from ) {
				shift = step;
			}
			element.style.transform = shift ? `translateY(${ shift }px)` : '';
		} );

		sorting.to = to;
	}

	return {
		/**
		 * Whether the last press was a drag, and not a click. Reading it
		 * resets it, so that the click after a drag is ignored once.
		 */
		consumeDrag() {
			const wasDragged = wasDraggedRef.current;
			wasDraggedRef.current = false;
			return wasDragged;
		},
		props: {
			onPointerDown( event: PointerEvent< HTMLElement > ) {
				if ( event.button !== 0 || ! event.isPrimary ) {
					return;
				}

				wasDraggedRef.current = false;
				pressRef.current = {
					pointerId: event.pointerId,
					startX: event.clientX,
					startY: event.clientY,
					sorting: null,
				};
				// The handle keeps getting the pointer events, even when the
				// pointer leaves it.
				event.currentTarget.setPointerCapture?.( event.pointerId );
			},
			onPointerMove( event: PointerEvent< HTMLElement > ) {
				const press = pressRef.current;

				if ( ! press || event.pointerId !== press.pointerId ) {
					return;
				}

				if ( ! press.sorting ) {
					const distance = Math.hypot(
						event.clientX - press.startX,
						event.clientY - press.startY
					);

					if ( distance < DRAG_THRESHOLD ) {
						return;
					}

					press.sorting = start( press );

					if ( ! press.sorting ) {
						pressRef.current = null;
						return;
					}

					wasDraggedRef.current = true;
				}

				move( press.sorting, event.clientY );
			},
			onPointerUp( event: PointerEvent< HTMLElement > ) {
				if ( event.pointerId === pressRef.current?.pointerId ) {
					finish( true );
				}
			},
			onPointerCancel( event: PointerEvent< HTMLElement > ) {
				if ( event.pointerId === pressRef.current?.pointerId ) {
					finish( false );
				}
			},
			onLostPointerCapture( event: PointerEvent< HTMLElement > ) {
				if ( event.pointerId === pressRef.current?.pointerId ) {
					finish( false );
				}
			},
		},
	};
}
