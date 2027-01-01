import { TextControl } from '@wordpress/components';
import { useEntityProp } from '@wordpress/core-data';
import { __ } from '@wordpress/i18n';

/**
 * Edits the Navigation Menu's name inline.
 *
 * Shown without the Navigation Menu slugs experiment. With it, the block
 * shows `NavigationMenuDetailsControl` instead, which renames the menu
 * through a modal so the flow matches the Navigation screens.
 *
 * @return The control.
 */
export default function NavigationMenuNameControl() {
	const [ title, updateTitle ] = useEntityProp(
		'postType',
		'wp_navigation',
		'title'
	);

	return (
		<TextControl
			label={ __( 'Menu name' ) }
			value={ title as string }
			onChange={ updateTitle }
		/>
	);
}
