import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { menu } from '@wordpress/icons';
import {
	// The rail and its menu are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import { useRail } from '../rail';
import { MENU_TRIGGER_ID } from './constants';
import { SiteMenuPopup } from './menu';

/**
 * Opens the site editor's menu from the editor header, for a page without an
 * admin bar to hold the button.
 */
export default function HeaderToggle() {
	const rail = useRail();
	if ( ! rail ) {
		return null;
	}
	return (
		<Menu.Root>
			<Menu.Trigger
				render={
					<Button
						id={ MENU_TRIGGER_ID }
						size="compact"
						icon={ menu }
						label={ __( 'Menu' ) }
					/>
				}
			/>
			<SiteMenuPopup rail={ rail } hasEditor />
		</Menu.Root>
	);
}
