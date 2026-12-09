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
 * @param list The list whose items move.
 * @return Starts the animations, and resolves when they end.
 */
export function prepareReorderAnimation( list: HTMLElement ) {
	const items = Array.from( list.children ) as HTMLElement[];
	// With transforms, so that a dragged row starts where it was dropped.
	const tops = new Map(
		items.map( ( item ) => [ item, item.getBoundingClientRect().top ] )
	);

	return function play(): Promise< void > {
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

				const animations: Promise< unknown >[] = [];
				for ( const [ item, top ] of tops ) {
					const shift = top - item.getBoundingClientRect().top;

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
					// A cancelled animation also ends the wait.
					animations.push( animation.finished.catch( () => {} ) );
				}

				Promise.all( animations ).then( () => resolve() );
			} );
		} );
	};
}
