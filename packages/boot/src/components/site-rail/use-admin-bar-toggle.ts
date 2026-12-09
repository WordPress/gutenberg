import { useEffect, useRef } from '@wordpress/element';
import { HEADER_TOGGLE_ID, RAIL_ID } from './constants';

/**
 * The page prints the rail's toggle in the admin bar, at its start. The admin
 * bar is server-rendered, so the button is found in the document rather than
 * rendered here.
 *
 * @return The toggle, or `null` when the page has no admin bar.
 */
export function getAdminBarToggle() {
	return document.querySelector< HTMLElement >(
		'#wp-admin-bar-site-editor-rail-toggle > .ab-item'
	);
}

/**
 * Returns the button that shows and hides the rail: the admin bar's, or the
 * editor header's on a page without an admin bar.
 *
 * @return The toggle, if it is in the document.
 */
export function getRailToggle() {
	return getAdminBarToggle() ?? document.getElementById( HEADER_TOGGLE_ID );
}

/**
 * Makes the admin bar's menu button show and hide the rail.
 *
 * @param isOpen   Whether the rail is shown.
 * @param onToggle Shows the rail when it is hidden, and hides it when shown.
 */
export function useAdminBarToggle( isOpen: boolean, onToggle: () => void ) {
	const onToggleRef = useRef( onToggle );
	useEffect( () => {
		onToggleRef.current = onToggle;
	} );

	useEffect( () => {
		const toggle = getAdminBarToggle();
		if ( ! toggle ) {
			return;
		}

		// The admin bar prints a link, but this one acts on the page rather
		// than going anywhere.
		toggle.setAttribute( 'role', 'button' );
		toggle.setAttribute( 'aria-controls', RAIL_ID );

		const onClick = ( event: MouseEvent ) => {
			event.preventDefault();
			onToggleRef.current();
		};
		// A link answers Enter on its own; a button also answers Space.
		const onKeyDown = ( event: KeyboardEvent ) => {
			if ( event.key === ' ' ) {
				event.preventDefault();
				onToggleRef.current();
			}
		};
		toggle.addEventListener( 'click', onClick );
		toggle.addEventListener( 'keydown', onKeyDown );

		return () => {
			toggle.removeEventListener( 'click', onClick );
			toggle.removeEventListener( 'keydown', onKeyDown );
			toggle.removeAttribute( 'role' );
			toggle.removeAttribute( 'aria-controls' );
			toggle.removeAttribute( 'aria-expanded' );
		};
	}, [] );

	useEffect( () => {
		getAdminBarToggle()?.setAttribute( 'aria-expanded', String( isOpen ) );
	}, [ isOpen ] );
}
