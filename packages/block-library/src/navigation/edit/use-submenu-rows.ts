import { useRefEffect } from '@wordpress/compose';
import { observeSubmenuRow } from '../submenu-row';

/**
 * Fits the rows of the Row submenu display into the menu in the canvas, as the
 * view script does on the front end.
 *
 * @param hasSubmenuRows Whether the menu lays submenus out as rows.
 *
 * @return A ref for the Navigation block's element.
 */
export default function useSubmenuRows( hasSubmenuRows: boolean ) {
	return useRefEffect< HTMLElement >(
		( nav ) => {
			if ( ! hasSubmenuRows ) {
				return;
			}
			const stops = new Map< Element, () => void >();
			// Submenus come and go as the menu is edited, so follow them.
			const update = () => {
				const rows = new Set(
					nav.querySelectorAll(
						'.has-child > .wp-block-navigation__submenu-container'
					)
				);
				for ( const [ row, stop ] of stops ) {
					if ( ! rows.has( row ) ) {
						stop();
						stops.delete( row );
					}
				}
				for ( const row of rows ) {
					if ( ! stops.has( row ) ) {
						stops.set(
							row,
							observeSubmenuRow(
								row.parentElement as HTMLElement
							)
						);
					}
				}
			};
			update();
			const observer =
				new nav.ownerDocument.defaultView!.MutationObserver( update );
			observer.observe( nav, { childList: true, subtree: true } );
			return () => {
				observer.disconnect();
				stops.forEach( ( stop ) => stop() );
			};
		},
		[ hasSubmenuRows ]
	);
}
