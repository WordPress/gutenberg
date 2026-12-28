import { useRefEffect } from '@wordpress/compose';

export function useScrollIntoView( { isSelected }: { isSelected?: boolean } ) {
	return useRefEffect< HTMLElement >(
		( node ) => {
			if ( isSelected ) {
				const { ownerDocument } = node;
				// A rendered block's document has a window.
				const defaultView = ownerDocument.defaultView!;
				if ( ! defaultView.IntersectionObserver ) {
					return;
				}
				// The click that selects a block can also follow a fragment link
				// in it, e.g. a footnote marker. If the canvas jumps to the anchor
				// before the first intersection check, that scroll was asked for,
				// so don't scroll the block back into view.
				let hasNavigated = false;
				const onHashChange = () => {
					hasNavigated = true;
				};
				defaultView.addEventListener( 'hashchange', onHashChange );
				const observer = new defaultView.IntersectionObserver(
					( entries ) => {
						// Once observing starts, we always get an initial
						// entry with the intersecting state.
						if ( ! hasNavigated && ! entries[ 0 ].isIntersecting ) {
							// Read when scrolling: subscribing would cost
							// every block a media query listener.
							node.scrollIntoView( {
								behavior: defaultView.matchMedia(
									'(prefers-reduced-motion: reduce)'
								).matches
									? 'instant'
									: 'smooth',
							} );
						}
						observer.disconnect();
						defaultView.removeEventListener(
							'hashchange',
							onHashChange
						);
					}
				);
				observer.observe( node );
				return () => {
					observer.disconnect();
					defaultView.removeEventListener(
						'hashchange',
						onHashChange
					);
				};
			}
			return undefined;
		},
		[ isSelected ]
	);
}
