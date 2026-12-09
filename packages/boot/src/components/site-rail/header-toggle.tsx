import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { menu } from '@wordpress/icons';
import { useRail } from '../rail';
import { HEADER_TOGGLE_ID, RAIL_ID } from './constants';

/**
 * Shows and hides the rail from the editor header, for a page without an
 * admin bar to hold the button.
 */
export default function HeaderToggle() {
	const rail = useRail();
	if ( ! rail ) {
		return null;
	}
	return (
		<Button
			id={ HEADER_TOGGLE_ID }
			size="compact"
			icon={ menu }
			label={ __( 'Menu' ) }
			aria-expanded={ rail.isOpen }
			aria-controls={ RAIL_ID }
			onClick={ rail.onToggle }
		/>
	);
}
