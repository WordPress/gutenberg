import { Button as WCButton } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { menu } from '@wordpress/icons';
import {
	// The rail and its menu are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import type { useRail } from '../rail';
import { MENU_TRIGGER_ID } from './constants';
import { SiteMenuPopup } from './menu';

/**
 * Opens the site editor's menu from the editor header, for a page without an
 * admin bar to hold the button.
 *
 * @param props      Component props.
 * @param props.rail The rail.
 */
export default function HeaderToggle( {
	rail,
}: {
	rail: NonNullable< ReturnType< typeof useRail > >;
} ) {
	return (
		<Menu.Root>
			<Menu.Trigger
				render={
					<WCButton
						id={ MENU_TRIGGER_ID }
						size="compact"
						icon={ menu }
						label={ __( 'Menu' ) }
					/>
				}
			/>
			{ /* The header is the editor's, so the sections have where to open. */ }
			<SiteMenuPopup rail={ rail } hasSections />
		</Menu.Root>
	);
}
