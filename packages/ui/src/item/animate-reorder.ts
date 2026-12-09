/**
 * Reads a duration token, such as `200ms` or `0.2s`, in milliseconds.
 *
 * @param value    The value of the token.
 * @param fallback The duration when the token is not set.
 */
function toMilliseconds( value: string, fallback: number ) {
	const number = parseFloat( value );

	if ( Number.isNaN( number ) ) {
		return fallback;
	}

	return value.trim().endsWith( 'ms' ) ? number : number * 1000;
}

/**
 * The interaction that lifted each item last. Only that interaction sets
 * the item down, so that a drop that lands late does not set down a row
 * that a newer drag has lifted again.
 */
const lifts = new WeakMap< Element, object >();

/**
 * The animations that move items into their new places. Other animations
 * on the items, such as the page's own, are left alone.
 */
const reorderAnimations = new WeakSet< Animation >();

/**
 * Lifts an item above the others, with a surface of its own.
 *
 * @param item The list item to lift.
 * @return Sets the item down, unless a later call lifted it again.
 */
export function liftItem( item: HTMLElement ) {
	const lift = {};
	lifts.set( item, lift );
	item.setAttribute( 'data-lifted', '' );

	return () => {
		if ( lifts.get( item ) === lift ) {
			lifts.delete( item );
			item.removeAttribute( 'data-lifted' );
		}
	};
}

/**
 * Ends the animations that still move the items, so that they can be
 * measured in their places. A new drag starts from where the rows rest, not
 * from where a gliding row happens to be.
 *
 * @param items The list items.
 */
export function settleItems( items: HTMLElement[] ) {
	for ( const item of items ) {
		for ( const animation of item.getAnimations?.() ?? [] ) {
			if ( reorderAnimations.has( animation ) ) {
				animation.finish();
			}
		}
	}
}

/**
 * Notes where the items of a list are on screen, before their order
 * changes. The returned function animates each item from there to its new
 * place, once the new order has rendered: the "first, last, invert, play"
 * technique.
 *
 * The animation starts in the next animation frame, after React has
 * rendered an order that was updated in the same event, and before the
 * browser paints it. The items never show in their new place without the
 * animation. Users who prefer reduced motion see the new order at once.
 *
 * The duration and the easing come from the list, which sets them from the
 * motion tokens, as the slide of the rows during a drag uses them.
 *
 * With `until`, the items stay in their old places until it resolves, and
 * only then slide. A popup anchored to one of the items, such as the menu
 * of a handle, can then close before its anchor moves. While it closes, its
 * positioner observes the anchor, and an anchor that moves on every frame
 * makes it resize in a loop.
 *
 * @param list The list whose items move.
 * @return Starts the animations, and resolves when they end.
 */
export function prepareReorderAnimation( list: HTMLElement ) {
	const items = Array.from( list.children ) as HTMLElement[];
	// With transforms, so that a dragged row starts where it was dropped.
	const tops = new Map(
		items.map( ( item ) => [ item, item.getBoundingClientRect().top ] )
	);

	return function play( until?: Promise< unknown > ): Promise< void > {
		const view = list.ownerDocument.defaultView;

		if (
			! view ||
			typeof list.animate !== 'function' ||
			view.matchMedia?.( '(prefers-reduced-motion: reduce)' ).matches
		) {
			return Promise.resolve();
		}

		return new Promise( ( resolve ) => {
			view.requestAnimationFrame( () => {
				const style = view.getComputedStyle( list );
				const duration = toMilliseconds(
					style.getPropertyValue( '--_wp-ui-item-reorder-duration' ),
					200
				);
				const easing =
					style
						.getPropertyValue( '--_wp-ui-item-reorder-easing' )
						.trim() || 'ease';

				const animations: Animation[] = [];
				for ( const [ item, top ] of tops ) {
					// On screen, and then in the layout of the item, which a
					// scaled container shows larger or smaller.
					const rect = item.getBoundingClientRect();
					const scale = item.offsetHeight
						? rect.height / item.offsetHeight
						: 1;
					const shift = ( top - rect.top ) / scale;

					if ( ! item.isConnected || Math.abs( shift ) < 0.5 ) {
						continue;
					}

					const animation = item.animate(
						[
							{ transform: `translateY(${ shift }px)` },
							{ transform: 'none' },
						],
						{ duration, easing }
					);
					reorderAnimations.add( animation );
					animations.push( animation );
				}

				if ( until ) {
					// Paused at the start, an item holds its old place.
					animations.forEach( ( animation ) => animation.pause() );
					until.then( () =>
						animations.forEach( ( animation ) => animation.play() )
					);
				}

				Promise.all(
					// A cancelled animation also ends the wait.
					animations.map( ( animation ) =>
						animation.finished.catch( () => {} )
					)
				).then( () => resolve() );
			} );
		} );
	};
}
