import { useDispatch, useSelect } from '@wordpress/data';
import { useEffect } from '@wordpress/element';
import { store as interfaceStore } from '@wordpress/interface';

/**
 * Name the welcome guides register themselves under in the interface store.
 * Registration happens in each editor, so this only ever reflects a guide that
 * is actually rendered — unlike the underlying preferences, which are shared
 * between editors and would leak across them.
 */
export const WELCOME_GUIDE_MODAL_NAME = 'editor/welcome-guide';

/**
 * Registers a visible welcome guide with the interface store so that other
 * editor UI, such as the "Choose a pattern" modal, can wait for the guide to be
 * dismissed before showing itself.
 *
 * @param isVisible Whether the guide is currently on screen.
 */
export default function useRegisterWelcomeGuide( isVisible: boolean ) {
	const { openModal, closeModal } = useDispatch( interfaceStore );
	const { isModalActive } = useSelect( interfaceStore );

	useEffect( () => {
		if ( ! isVisible ) {
			return;
		}

		openModal( WELCOME_GUIDE_MODAL_NAME );

		return () => {
			// Only close if another modal hasn't taken over in the meantime.
			if ( isModalActive( WELCOME_GUIDE_MODAL_NAME ) ) {
				closeModal();
			}
		};
	}, [ isVisible, openModal, closeModal, isModalActive ] );
}
