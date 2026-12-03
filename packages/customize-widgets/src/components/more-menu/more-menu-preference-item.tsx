import { speak } from '@wordpress/a11y';
import { useDispatch, useSelect } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { store as preferencesStore } from '@wordpress/preferences';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import type { ReactNode } from 'react';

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

/**
 * Renders a menu item toggling a preference between true and false.
 *
 * Duplicates `PreferenceToggleMenuItem` of the preferences package, which
 * cannot render the parts of the menu itself: `@wordpress/ui` is bundled into
 * each package, so its parts only share their context within one package.
 */
export default function MoreMenuPreferenceItem( {
	name,
	label,
	info,
	messageActivated,
	messageDeactivated,
}: MoreMenuPreferenceItemProps ) {
	const isActive = useSelect(
		( select ) => !! select( preferencesStore ).get( SCOPE, name ),
		[ name ]
	);
	const { toggle } = useDispatch( preferencesStore );

	function speakMessage() {
		if ( isActive ) {
			speak(
				messageDeactivated ||
					sprintf(
						/* translators: %s: preference name, e.g. 'Fullscreen mode' */
						__( 'Preference deactivated - %s' ),
						label
					)
			);
		} else {
			speak(
				messageActivated ||
					sprintf(
						/* translators: %s: preference name, e.g. 'Fullscreen mode' */
						__( 'Preference activated - %s' ),
						label
					)
			);
		}
	}

	return (
		<Menu.CheckboxItem
			checked={ isActive }
			onCheckedChange={ () => {
				toggle( SCOPE, name );
				speakMessage();
			} }
		>
			<Menu.ItemLabel>{ label }</Menu.ItemLabel>
			{ info ? (
				<Menu.ItemDescription>{ info }</Menu.ItemDescription>
			) : null }
		</Menu.CheckboxItem>
	);
}
