import { speak } from '@wordpress/a11y';
import { useDispatch, useSelect } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { store as preferencesStore } from '../store';

type UsePreferenceToggleOptions = {
	/**
	 * Scope of the preference.
	 */
	scope: string;

	/**
	 * Name of the preference.
	 */
	name: string;

	/**
	 * Label of the preference, announced when no message is given.
	 */
	label: string;

	/**
	 * Message announced when the preference is activated.
	 */
	messageActivated?: string;

	/**
	 * Message announced when the preference is deactivated.
	 */
	messageDeactivated?: string;

	/**
	 * Whether the preference is toggled by the hook.
	 */
	handleToggling?: boolean;

	/**
	 * Callback invoked when the preference is toggled.
	 */
	onToggle?: () => void;
};

/**
 * Reads a boolean preference and returns a callback that toggles it and
 * announces the change to screen readers. Shared by the menu items that toggle
 * a preference, which render their own menu parts.
 *
 * @param options                    Options of the preference.
 * @param options.scope              Scope of the preference.
 * @param options.name               Name of the preference.
 * @param options.label              Label of the preference.
 * @param options.messageActivated   Message announced on activation.
 * @param options.messageDeactivated Message announced on deactivation.
 * @param options.handleToggling     Whether the hook toggles the preference.
 * @param options.onToggle           Callback invoked on toggle.
 * @return Whether the preference is active, and the callback toggling it.
 */
export default function usePreferenceToggle( {
	scope,
	name,
	label,
	messageActivated,
	messageDeactivated,
	handleToggling = true,
	onToggle,
}: UsePreferenceToggleOptions ) {
	const isActive = useSelect(
		( select ) => !! select( preferencesStore ).get( scope, name ),
		[ scope, name ]
	);
	const { toggle: togglePreference } = useDispatch( preferencesStore );

	function toggle() {
		onToggle?.();
		if ( handleToggling ) {
			togglePreference( scope, name );
		}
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

	return { isActive, toggle };
}
