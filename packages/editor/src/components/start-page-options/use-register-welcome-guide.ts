import { useDispatch } from '@wordpress/data';
import { useEffect } from '@wordpress/element';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

/**
 * Registers a visible welcome guide with the editor store so that other editor
 * UI, such as the "Choose a pattern" modal, can wait for the guide to be
 * dismissed before showing itself.
 *
 * The preferences that turn the guides on can't be used for this: they are
 * shared between editors, so they don't say whether a guide is on screen.
 *
 * @param isVisible Whether the guide is currently on screen.
 */
export default function useRegisterWelcomeGuide( isVisible: boolean ) {
	const { registerWelcomeGuide, unregisterWelcomeGuide } = unlock(
		useDispatch( editorStore )
	);

	useEffect( () => {
		if ( ! isVisible ) {
			return;
		}

		registerWelcomeGuide();

		return () => {
			unregisterWelcomeGuide();
		};
	}, [ isVisible, registerWelcomeGuide, unregisterWelcomeGuide ] );
}
