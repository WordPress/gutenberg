import { useEffect, useRef } from '@wordpress/element';
import type { PointerEvent, RefObject } from 'react';
import {
	liftItem,
	prepareReorderAnimation,
	settleItems,
} from './animate-reorder';

/**
 * How far, in pixels, the pointer moves before a press becomes a drag. A
 * shorter press is a click, which opens the menu of the handle.
 */
const DRAG_THRESHOLD = 4;

/**
 * The band, in pixels, along the top and the bottom edge of the scroll
 * container where a drag scrolls it.
 */
const SCROLL_EDGE = 48;

/**
 * The fastest scroll, in pixels per frame, with the pointer at the edge.
 */
const SCROLL_SPEED = 16;

type Sorting = {
	list: HTMLUListElement;
	items: HTMLElement[];
	item: HTMLElement;
	from: number;
	to: number;
	/**
	 * The top of each item when the drag began, from the top of the content
	 * of the list, which differs from its box when the list scrolls itself.
	 */
	tops: number[];
	heights: number[];
	/** The distance between the top of two items next to each other. */
	gap: number;
	/** Where the pointer was in the content of the list when the drag began. */
	pointerOffset: number;
	/** Where the pointer is now. */
	clientY: number;
	/** The element that scrolls the list. */
	scroller: Element;
	/** The animation frame that scrolls and follows the list. */
	frame: number;
	/** Sets the dragged item down, once it lands. */
	setDown: () => void;
	onKeyDown: ( event: KeyboardEvent ) => void;
};

type Press = {
	list: HTMLElement | null;
	pointerId: number;
	startX: number;
	startY: number;
	/** Where the item was on screen when it was pressed. */
	shownTop: number;
	sorting: Sorting | null;
};

/**
 * The press in progress in each list. One pointer at a time sorts a list:
 * a second finger, or a mouse and a finger, would otherwise both measure
 * and move its rows.
 */
const pressedLists = new WeakMap< Element, Press >();

function clamp( value: number, min: number, max: number ) {
	return Math.min( Math.max( value, min ), max );
}

/**
 * The element itself or its closest ancestor that scrolls vertically, or
 * the scrolling element of the document.
 *
 * @param element The element to start from.
 */
function getScroller( element: HTMLElement ): Element {
	const document = element.ownerDocument;

	for (
		let parent: HTMLElement | null = element;
		parent && parent !== document.body;
		parent = parent.parentElement
	) {
		const { overflowY } = getComputedStyle( parent );
		if (
			/auto|scroll|overlay/.test( overflowY ) &&
			parent.scrollHeight > parent.clientHeight
		) {
			return parent;
		}
	}

	return document.scrollingElement ?? document.documentElement;
}

/**
 * The top of the content of a list, from the top of the viewport. It moves
 * with the list, and also when the list scrolls itself.
 *
 * @param list The list.
 */
function contentTop( list: HTMLElement ) {
	return list.getBoundingClientRect().top - list.scrollTop;
}

/**
 * Lets users drag the list item of a row to a new position in its list, by
 * pressing a handle and moving the pointer. Works with a mouse, a pen and
 * touch. Escape cancels the drag. Near the top or the bottom edge of its
 * scroll container, the drag scrolls it, faster closer to the edge.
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
		const press = pressRef.current;
		const sorting = press?.sorting;
		pressRef.current = null;

		if ( press?.list && pressedLists.get( press.list ) === press ) {
			pressedLists.delete( press.list );
		}

		if ( ! sorting ) {
			return;
		}

		const { list, items, from, to, setDown, onKeyDown } = sorting;
		list.ownerDocument.defaultView?.cancelAnimationFrame( sorting.frame );
		// The positions measured when the drag began apply only to the
		// same rows, in the same order. Rows added, removed or moved by
		// anything else meanwhile could make the drop move the wrong row.
		const rows = list.children;
		const isUnchanged =
			rows.length === items.length &&
			items.every( ( element, index ) => rows[ index ] === element );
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
		if ( commit && isUnchanged && to !== from ) {
			onDropRef.current( from, to, items.length );
		}

		// The dropped row keeps floating until it lands.
		play().then( setDown );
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

		// A row that still glides from an earlier drop is measured where it
		// rests. The drag starts from where it was on screen when it was
		// pressed, under the pointer, so the rest of its glide becomes the
		// start of the drag.
		settleItems( items );
		const glide = press.shownTop - item.getBoundingClientRect().top;
		const listTop = contentTop( list );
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
		const setDown = liftItem( item );

		return {
			list,
			items,
			item,
			from,
			to: from,
			tops,
			heights,
			gap: parseFloat( getComputedStyle( list ).rowGap ) || 0,
			pointerOffset: press.startY - listTop - glide,
			clientY: press.startY,
			scroller: getScroller( list ),
			frame: 0,
			setDown,
			onKeyDown,
		};
	}

	/**
	 * Scrolls the container while the pointer is near one of its edges,
	 * and keeps the dragged row under the pointer when the list scrolls,
	 * by this or by the mouse wheel. Runs once per frame until the drop.
	 *
	 * @param sorting The drag in progress.
	 */
	function follow( sorting: Sorting ) {
		const document = sorting.list.ownerDocument;
		const view = document.defaultView;

		if ( ! view ) {
			return;
		}

		const { scroller, clientY } = sorting;
		// The visible part of the container.
		const bounds =
			scroller === document.scrollingElement
				? { top: 0, bottom: view.innerHeight }
				: scroller.getBoundingClientRect();
		const top = Math.max( bounds.top, 0 );
		const bottom = Math.min( bounds.bottom, view.innerHeight );
		const edge = Math.min( SCROLL_EDGE, ( bottom - top ) / 4 );

		let depth = 0;
		if ( clientY < top + edge ) {
			depth = clientY - ( top + edge );
		} else if ( clientY > bottom - edge ) {
			depth = clientY - ( bottom - edge );
		}

		// How far the list reaches past the visible part in that direction.
		// A container that scrolls more than the list, such as a page with
		// other content, stops scrolling once the end of the list is in
		// view, and does not carry the list out of view. A list that scrolls
		// itself stops at its own end.
		const list = sorting.list.getBoundingClientRect();
		let room = Infinity;
		if ( scroller !== sorting.list ) {
			room = depth > 0 ? list.bottom - bottom : top - list.top;
		}

		if ( depth && edge > 0 && room > 0 ) {
			const speed = Math.max(
				1,
				Math.round(
					SCROLL_SPEED * Math.min( 1, Math.abs( depth ) / edge )
				)
			);
			scroller.scrollTop +=
				Math.sign( depth ) * Math.min( speed, Math.ceil( room ) );
		}

		move( sorting, clientY );
		sorting.frame = view.requestAnimationFrame( () => follow( sorting ) );
	}

	function move( sorting: Sorting, clientY: number ) {
		const { list, items, from, tops, heights, gap } = sorting;
		const last = items.length - 1;
		// From the current top of the content of the list, so that the drag
		// follows the list when it, or its container, scrolls.
		const offset = clamp(
			clientY - contentTop( list ) - sorting.pointerOffset,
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
		 * Whether to ignore a click on the handle: the click that ends a
		 * drag, or a click from another pointer while a press is in
		 * progress. A click from the keyboard or from assistive technology,
		 * whose `detail` is 0, is never ignored.
		 *
		 * @param detail The `detail` of the click event.
		 */
		shouldIgnoreClick( detail: number ) {
			if ( pressRef.current ) {
				return true;
			}

			const wasDragged = wasDraggedRef.current;
			wasDraggedRef.current = false;
			return wasDragged && detail !== 0;
		},
		props: {
			onPointerDown( event: PointerEvent< HTMLElement > ) {
				const list = listRef?.current ?? null;

				if (
					event.button !== 0 ||
					! event.isPrimary ||
					pressRef.current ||
					( list && pressedLists.has( list ) )
				) {
					return;
				}

				wasDraggedRef.current = false;
				pressRef.current = {
					list,
					pointerId: event.pointerId,
					startX: event.clientX,
					startY: event.clientY,
					shownTop: itemRef.current?.getBoundingClientRect().top ?? 0,
					sorting: null,
				};
				if ( list ) {
					pressedLists.set( list, pressRef.current );
				}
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
					follow( press.sorting );
				}

				press.sorting.clientY = event.clientY;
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
					// No click follows a cancelled pointer.
					wasDraggedRef.current = false;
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
