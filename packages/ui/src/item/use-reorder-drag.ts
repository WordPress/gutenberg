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

/**
 * A drag in progress. It keeps no measurements of the rows: each move reads
 * them as they are, so rows that arrive, leave, grow or scroll during the
 * drag never make it move the wrong row.
 */
type Sorting = {
	list: HTMLUListElement;
	item: HTMLElement;
	/** The position of the item, and where the drag would drop it. */
	from: number;
	to: number;
	/**
	 * Where the pointer holds the item: its distance from the top of the
	 * item, as the item was shown when it was pressed.
	 */
	grab: number;
	/** How far the drag has moved the item from where it rests. */
	offset: number;
	/** The items that the drag has moved, to put back. */
	moved: Set< HTMLElement >;
	/** Where the pointer is now. */
	clientY: number;
	/** The elements that scroll the list, from the closest one out. */
	scrollers: Element[];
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
 * The element itself and its ancestors that scroll vertically, from the
 * closest one out, and then the scrolling element of the document.
 *
 * @param element The element to start from.
 */
function getScrollers( element: HTMLElement ): Element[] {
	const document = element.ownerDocument;
	const scrollers: Element[] = [];

	// Up to the body, which scrolls on its own when the root element clips
	// its overflow.
	for (
		let parent: HTMLElement | null = element;
		parent && parent !== document.documentElement;
		parent = parent.parentElement
	) {
		const { overflowY } = getComputedStyle( parent );
		// Even when its content fits now: rows can arrive during the drag.
		// Each frame checks how far a container can scroll.
		if (
			parent !== document.scrollingElement &&
			/auto|scroll|overlay/.test( overflowY )
		) {
			scrollers.push( parent );
		}
	}

	scrollers.push( document.scrollingElement ?? document.documentElement );
	return scrollers;
}

/**
 * The part of a scroll container that users can see, from the top of the
 * viewport: its box, clipped by the ancestors that clip their content and
 * by the viewport.
 *
 * @param scroller The scroll container.
 */
function getVisibleBounds( scroller: Element ) {
	const document = scroller.ownerDocument;
	const view = document.defaultView;
	let top = 0;
	let bottom = view?.innerHeight ?? 0;

	if ( scroller === document.scrollingElement ) {
		return { top, bottom };
	}

	for (
		let element: Element | null = scroller;
		element && element !== document.documentElement;
		element = element.parentElement
	) {
		if (
			element === scroller ||
			getComputedStyle( element ).overflowY !== 'visible'
		) {
			const rect = element.getBoundingClientRect();
			top = Math.max( top, rect.top );
			bottom = Math.min( bottom, rect.bottom );
		}
	}

	return { top, bottom };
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
 * Focus follows the platform, as for any press of a button: a mouse press
 * focuses the handle in most browsers, and a touch press does not. Users of
 * a keyboard or of assistive technology move rows from the menu of the
 * handle, which keeps focus on the handle.
 *
 * One pointer at a time sorts a list. A second pointer that presses a
 * handle during a drag neither drags nor opens a menu, even when it lifts
 * after the drop.
 *
 * A list in a container scaled by a transform, such as `scale()`, is not
 * supported: the dragged row would drift from the pointer.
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
	// A press that came while another press sorted the list. Its click,
	// whenever it comes, opens no menu.
	const wasRejectedRef = useRef( false );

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

		const { list, moved, setDown, onKeyDown } = sorting;
		list.ownerDocument.defaultView?.cancelAnimationFrame( sorting.frame );
		// The rows may have changed since the last move: the drop follows
		// them as they are now. A row that has left the list drops nothing.
		const isInList = commit && move( sorting, sorting.clientY );
		const { from, to } = sorting;
		// Where the rows are now, including the dragged row under the
		// pointer, so that they glide from there into their places.
		const play = prepareReorderAnimation( list );

		// Removed together, so that the other rows do not slide back.
		for ( const element of moved ) {
			element.style.removeProperty( 'transform' );
		}
		list.removeAttribute( 'data-sorting' );
		list.ownerDocument.removeEventListener( 'keydown', onKeyDown, true );

		// Within the same event, so the new order renders before the next
		// paint, and the row does not jump back to its old place first.
		if ( isInList && to !== from ) {
			// Only a pointer up commits, with the handlers of the last render.
			onDrop( from, to, list.children.length );
		}

		// The dropped row keeps floating until it lands.
		play().then( setDown );
	}

	// A row removed while it is dragged leaves no transforms behind. Only
	// on unmount: cancelling reads the drag through refs, so the `finish`
	// of the first render is enough.
	// eslint-disable-next-line react-hooks/exhaustive-deps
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
		// rests. The drag holds it where it was shown when it was pressed,
		// under the pointer, so the rest of its glide becomes the start of
		// the drag.
		settleItems( items );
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
			item,
			from,
			to: from,
			grab: press.startY - press.shownTop,
			offset: 0,
			moved: new Set(),
			clientY: press.startY,
			scrollers: getScrollers( list ),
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

		const { clientY } = sorting;
		const list = sorting.list.getBoundingClientRect();

		// The closest container near whose edge the pointer is, and that can
		// still reveal more of the list in that direction, scrolls. Once it
		// has, the next one out does, as when a list that scrolls itself
		// sits in a panel that scrolls too.
		for ( const scroller of sorting.scrollers ) {
			const { top, bottom } = getVisibleBounds( scroller );
			const edge = Math.min( SCROLL_EDGE, ( bottom - top ) / 4 );

			let depth = 0;
			if ( clientY < top + edge ) {
				depth = clientY - ( top + edge );
			} else if ( clientY > bottom - edge ) {
				depth = clientY - ( bottom - edge );
			}

			// How far the container can still scroll that way, and how far
			// the list reaches past its visible part. A container with other
			// content stops once the end of the list is in view, and does not
			// carry the list out of view. A list that scrolls itself stops at
			// its own end.
			const scrollable =
				depth > 0
					? scroller.scrollHeight -
						scroller.clientHeight -
						scroller.scrollTop
					: scroller.scrollTop;
			let room = Infinity;
			if ( scroller !== sorting.list ) {
				room = depth > 0 ? list.bottom - bottom : top - list.top;
			}

			if ( ! depth || edge <= 0 || scrollable < 1 || room <= 0 ) {
				continue;
			}

			const speed = Math.max(
				1,
				Math.round(
					SCROLL_SPEED * Math.min( 1, Math.abs( depth ) / edge )
				)
			);
			scroller.scrollTop +=
				Math.sign( depth ) * Math.min( speed, Math.ceil( room ) );
			break;
		}

		if ( ! move( sorting, clientY ) ) {
			finish( false );
			return;
		}

		sorting.frame = view.requestAnimationFrame( () => follow( sorting ) );
	}

	/**
	 * Moves the dragged item to follow the pointer, and makes room for it.
	 * Reads the rows as they are now.
	 *
	 * @param sorting The drag in progress.
	 * @param clientY Where the pointer is.
	 * @return Whether the item is still in the list.
	 */
	function move( sorting: Sorting, clientY: number ) {
		const { list, item, moved } = sorting;
		const items = Array.from( list.children ) as HTMLElement[];
		const from = items.indexOf( item );

		if ( from === -1 ) {
			return false;
		}

		// The layout of the rows, from where the item rests. Layout offsets
		// leave out transforms, so the rows that make room, and those that
		// slide to their places, are measured where they rest.
		const rows = items.map( ( element ) => ( {
			top: element.offsetTop - item.offsetTop,
			height: element.offsetHeight,
		} ) );
		const last = rows.length - 1;
		// Where the item rests on screen: where it is shown, less the offset
		// of the drag. It moves when the list or its container scrolls, and
		// the item follows the pointer, not the content.
		const restTop = item.getBoundingClientRect().top - sorting.offset;
		const offset = clamp(
			clientY - sorting.grab - restTop,
			rows[ 0 ].top,
			rows[ last ].top + rows[ last ].height - rows[ from ].height
		);
		const top = offset;
		const bottom = top + rows[ from ].height;

		// A row makes room once the leading edge of the dragged row passes
		// its middle. The edges, and not the middle of the dragged row, so
		// that the row reaches the ends of the list, where the drag stops.
		let to = from;
		rows.forEach( ( row, index ) => {
			const middle = row.top + row.height / 2;
			if ( index > from && bottom > middle ) {
				to++;
			} else if ( index < from && top < middle ) {
				to--;
			}
		} );

		// The rows between the old and the new position make room.
		const step =
			rows[ from ].height +
			( parseFloat( getComputedStyle( list ).rowGap ) || 0 );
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
			moved.add( element );
		} );

		Object.assign( sorting, { from, to, offset } );
		return true;
	}

	return {
		/**
		 * Ends the drag in progress, if any, without moving the row.
		 */
		cancel() {
			finish( false );
		},
		/**
		 * Whether to ignore a click on the handle: the click that ends a
		 * drag, or the click of a press that came while another press
		 * sorted the list. A click from the keyboard or from assistive
		 * technology, whose `detail` is 0, is not ignored once no press is
		 * in progress.
		 *
		 * @param detail The `detail` of the click event.
		 */
		shouldIgnoreClick( detail: number ) {
			const list = listRef?.current;

			// A press in progress on any handle of the list, such as a drag
			// with the mouse during a tap with a finger.
			if ( pressRef.current || ( list && pressedLists.has( list ) ) ) {
				return true;
			}

			if ( detail === 0 ) {
				return false;
			}

			// One click for each: the click that ends the drag, and then the
			// click of a press rejected on the same handle.
			if ( wasDraggedRef.current ) {
				wasDraggedRef.current = false;
				return true;
			}
			if ( wasRejectedRef.current ) {
				wasRejectedRef.current = false;
				return true;
			}
			return false;
		},
		props: {
			onPointerDown( event: PointerEvent< HTMLElement > ) {
				const list = listRef?.current ?? null;

				if ( event.button !== 0 ) {
					return;
				}

				if (
					! event.isPrimary ||
					pressRef.current ||
					( list && pressedLists.has( list ) )
				) {
					wasRejectedRef.current = true;
					return;
				}

				wasDraggedRef.current = false;
				wasRejectedRef.current = false;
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
						finish( false );
						return;
					}

					wasDraggedRef.current = true;
					follow( press.sorting );
				}

				press.sorting.clientY = event.clientY;
				if ( ! move( press.sorting, event.clientY ) ) {
					finish( false );
				}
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
