import { useEffect } from '@wordpress/element';
import type { RefObject } from 'react';

const ITEM_SELECTOR = '[role^="menuitem"]';

type MenuFocusSyncProps = {
	/**
	 * Ref of the menu popup whose items are watched.
	 */
	popupRef: RefObject< HTMLElement | null >;
};

/**
 * Keeps the menu's highlighted item in step with the focused one when items
 * come and go while the menu is open.
 *
 * The menu tracks its highlighted item by position. Items can be added or
 * removed by what the menu reacts to, such as the "Notes" submenu, which is
 * absent in the code editor, or fills from plugins. When that happens above
 * the item that has focus, the position points at a different item, so the
 * next arrow key starts from the wrong place and the highlight can jump.
 * Focusing the same item again makes the menu read its new position.
 *
 * Renders nothing. Mount it inside the popup, so it only observes while the
 * menu is open.
 *
 * @param props          Component props.
 * @param props.popupRef Ref of the menu popup whose items are watched.
 */
export default function MenuFocusSync( { popupRef }: MenuFocusSyncProps ) {
	useEffect( () => {
		const popup = popupRef.current;
		if ( ! popup ) {
			return;
		}

		const observer = new window.MutationObserver( () => {
			const { activeElement } = popup.ownerDocument;
			if (
				activeElement instanceof window.HTMLElement &&
				activeElement.matches( ITEM_SELECTOR ) &&
				popup.contains( activeElement )
			) {
				activeElement.blur();
				activeElement.focus( { preventScroll: true } );
			}
		} );
		observer.observe( popup, { childList: true, subtree: true } );

		return () => observer.disconnect();
	}, [ popupRef ] );

	return null;
}
