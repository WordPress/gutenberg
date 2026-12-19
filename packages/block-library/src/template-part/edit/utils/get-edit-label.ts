import { __ } from '@wordpress/i18n';

/**
 * What the button that opens a template part from the page says. It names the
 * part, so the user knows which one they are about to change.
 *
 * @param area The part's area, from its own record where it has one.
 * @return The button's label.
 */
export function getEditLabel( area?: string ) {
	if ( area === 'header' ) {
		return __( 'Edit header' );
	}
	if ( area === 'footer' ) {
		return __( 'Edit footer' );
	}
	return __( 'Edit template part' );
}
