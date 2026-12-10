import { privateApis as preferencesPrivateApis } from '@wordpress/preferences';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import type { ReactNode } from 'react';
import { unlock } from '../../lock-unlock';

const SCOPE = 'core/customize-widgets';

type MoreMenuPreferenceItemProps = {
	/**
	 * Name of the preference.
	 */
	name: string;

	/**
	 * Label of the preference.
	 */
	label: string;

	/**
	 * Description of what toggling the preference does.
	 */
	info?: ReactNode;

	/**
	 * Message announced when the preference is activated.
	 */
	messageActivated?: string;

	/**
	 * Message announced when the preference is deactivated.
	 */
	messageDeactivated?: string;
};

const { usePreferenceToggle } = unlock( preferencesPrivateApis );

/**
 * Renders a menu item toggling a preference between true and false.
 *
 * The preferences package cannot render this item itself: `@wordpress/ui` is
 * bundled into each package, so its parts only share their context within one
 * package. The state, toggling and announcement come from the preferences
 * package instead.
 */
export default function MoreMenuPreferenceItem( {
	name,
	label,
	info,
	messageActivated,
	messageDeactivated,
}: MoreMenuPreferenceItemProps ) {
	const { isActive, toggle } = usePreferenceToggle( {
		scope: SCOPE,
		name,
		label,
		messageActivated,
		messageDeactivated,
	} );

	return (
		<Menu.CheckboxItem checked={ isActive } onCheckedChange={ toggle }>
			<Menu.ItemLabel>{ label }</Menu.ItemLabel>
			{ info ? (
				<Menu.ItemDescription>{ info }</Menu.ItemDescription>
			) : null }
		</Menu.CheckboxItem>
	);
}
