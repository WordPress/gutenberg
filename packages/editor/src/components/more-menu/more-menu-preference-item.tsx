import { privateApis as preferencesPrivateApis } from '@wordpress/preferences';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import type { ComponentProps, ReactNode } from 'react';
import { unlock } from '../../lock-unlock';

type MoreMenuPreferenceItemProps = {
	/**
	 * Scope of the preference.
	 */
	scope: string;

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

	/**
	 * Keyboard shortcut of the preference.
	 */
	shortcut?: ComponentProps< typeof Menu.CheckboxItem >[ 'shortcut' ];

	/**
	 * Whether the preference is toggled by this component.
	 */
	handleToggling?: boolean;

	/**
	 * Callback invoked when the item is selected.
	 */
	onToggle?: () => void;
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
	scope,
	name,
	label,
	info,
	messageActivated,
	messageDeactivated,
	shortcut,
	handleToggling = true,
	onToggle,
}: MoreMenuPreferenceItemProps ) {
	const { isActive, toggle } = usePreferenceToggle( {
		scope,
		name,
		label,
		messageActivated,
		messageDeactivated,
		toggle: handleToggling ? undefined : () => onToggle?.(),
	} );

	return (
		<Menu.CheckboxItem
			checked={ isActive }
			onCheckedChange={ () => {
				if ( handleToggling ) {
					onToggle?.();
				}
				toggle();
			} }
			shortcut={ shortcut }
		>
			<Menu.ItemLabel>{ label }</Menu.ItemLabel>
			{ info ? (
				<Menu.ItemDescription>{ info }</Menu.ItemDescription>
			) : null }
		</Menu.CheckboxItem>
	);
}
