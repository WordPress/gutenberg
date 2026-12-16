import { store as blockEditorStore } from '@wordpress/block-editor';
import { Button as WCButton } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { _x, isRTL } from '@wordpress/i18n';
import { drawerLeft, drawerRight } from '@wordpress/icons';
import { store as interfaceStore } from '@wordpress/interface';
import { store as keyboardShortcutsStore } from '@wordpress/keyboard-shortcuts';
import { store as preferencesStore } from '@wordpress/preferences';
import { sidebars } from '../sidebar/constants';

/**
 * Shows and hides the panel at the end of the canvas, which holds the
 * settings of the document and of the selected block. It is the one button
 * for that panel in a header that has no room for a button per sidebar.
 */
export default function SettingsToggle() {
	const { isOpen, shortcut, showIconLabels, isDistractionFree } = useSelect(
		( select ) => {
			const { get } = select( preferencesStore );
			return {
				isOpen: !! select( interfaceStore ).getActiveComplementaryArea(
					'core'
				),
				shortcut: select(
					keyboardShortcutsStore
				).getShortcutRepresentation( 'core/editor/toggle-sidebar' ),
				showIconLabels: get( 'core', 'showIconLabels' ),
				isDistractionFree: get( 'core', 'distractionFree' ),
			};
		},
		[]
	);
	const { getBlockSelectionStart } = useSelect( blockEditorStore );
	const { enableComplementaryArea, disableComplementaryArea } =
		useDispatch( interfaceStore );

	// Distraction-free mode has no panels to show.
	if ( isDistractionFree ) {
		return null;
	}

	return (
		<WCButton
			className="editor-header__settings-toggle"
			size="compact"
			icon={ isRTL() ? drawerLeft : drawerRight }
			/* translators: button label text should, if possible, be under 16 characters. */
			label={ _x( 'Settings', 'panel button label' ) }
			shortcut={ shortcut ?? undefined }
			showTooltip={ ! showIconLabels }
			isPressed={ isOpen }
			aria-expanded={ isOpen }
			onClick={ () => {
				if ( isOpen ) {
					disableComplementaryArea( 'core' );
				} else {
					// As the shortcut does, it opens on what is selected.
					enableComplementaryArea(
						'core',
						getBlockSelectionStart()
							? sidebars.block
							: sidebars.document
					);
				}
			} }
		/>
	);
}
