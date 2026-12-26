import { __, _x, sprintf } from '@wordpress/i18n';
import { decodeEntities } from '@wordpress/html-entities';

/**
 * Returns the label of a Navigation Menu in a list of menus.
 *
 * @param title  Title of the menu.
 * @param id     Position of the menu in the list, used when it has no title.
 * @param status Post status of the menu.
 * @return The menu label.
 */
export default function buildMenuLabel(
	title: string | undefined,
	id: number,
	status: string
): string {
	if ( ! title ) {
		/* translators: %s: the index of the menu in the list of menus. */
		return sprintf( __( '(no title %s)' ), String( id ) );
	}

	if ( status === 'publish' ) {
		return decodeEntities( title );
	}

	return sprintf(
		// translators: 1: title of the menu. 2: status of the menu (draft, pending, etc.).
		_x( '%1$s (%2$s)', 'menu label' ),
		decodeEntities( title ),
		status
	);
}
