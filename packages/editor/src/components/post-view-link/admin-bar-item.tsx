import { createPortal, useEffect, useState } from '@wordpress/element';

/**
 * Adds the "View" item to the admin bar when the server didn't render one: in
 * the site editor, and in the post editor for a post that was just created.
 *
 * @param props       Component props.
 * @param props.href  The link to the post.
 * @param props.label The text of the item.
 */
export default function AdminBarItem( {
	href,
	label,
}: {
	href: string;
	label: string;
} ) {
	const [ menu, setMenu ] = useState< HTMLElement | null >( null );

	useEffect( () => {
		if (
			! document.querySelector(
				'#wp-admin-bar-view, #wp-admin-bar-preview'
			)
		) {
			setMenu( document.getElementById( 'wp-admin-bar-root-default' ) );
		}
	}, [] );

	if ( ! menu ) {
		return null;
	}

	// The same markup as `WP_Admin_Bar::_render_item()`.
	return createPortal(
		// eslint-disable-next-line no-restricted-syntax -- The ID Core gives this item.
		<li role="group" id="wp-admin-bar-view">
			<a className="ab-item" role="menuitem" href={ href }>
				{ label }
			</a>
		</li>,
		menu
	);
}
