import { useSelect } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { store as coreStore } from '@wordpress/core-data';
import { __ } from '@wordpress/i18n';
import { cloudUpload } from '@wordpress/icons';
import {
	ariaKeyShortcut,
	displayShortcut,
	shortcutAriaLabel,
} from '@wordpress/keycodes';
import { ThemeProvider } from '@wordpress/theme';
import {
	// The rail is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
} from '@wordpress/ui';
import { CONTENT_COLOR } from '../root/content-color';
import SavePanelModal from '../save-panel/modal';
import useSave from '../save-panel/use-save';
import { tooltipPositioner } from './items';
import styles from './style.module.scss';

/**
 * Saves what was changed anywhere in the site editor: the site's styles, a
 * pattern, a template, a menu. It stays at the end of the rail, and is
 * disabled while there is nothing to save, so it is always in the same place.
 *
 * It does what the save shortcut does, which the tooltip shows.
 */
export default function SaveItem() {
	const [ isPanelOpen, setIsPanelOpen ] = useState( false );
	const save = useSave( { openSavePanel: () => setIsPanelOpen( true ) } );
	const { hasChanges, isSaving } = useSelect( ( select ) => {
		const { __experimentalGetDirtyEntityRecords, isSavingEntityRecord } =
			select( coreStore );
		const records = __experimentalGetDirtyEntityRecords();
		return {
			hasChanges: records.length > 0,
			isSaving: records.some( ( record ) =>
				isSavingEntityRecord( record.kind, record.name, record.key )
			),
		};
	}, [] );

	return (
		<div className={ styles.save }>
			{ /*
			 * With something to save it is the same blue as the editor's Edit
			 * button, which is on a light surface. It has a provider either
			 * way, so it never remounts, which would lose focus.
			 */ }
			<ThemeProvider color={ hasChanges ? CONTENT_COLOR : undefined }>
				<IconButton
					icon={ cloudUpload }
					label={ __( 'Save' ) }
					size="compact"
					shortcut={ {
						displayShortcut: displayShortcut.primary( 's' ),
						ariaKeyShortcut: ariaKeyShortcut.primary( 's' ),
						label: shortcutAriaLabel.primary( 's' ),
					} }
					disabled={ ! hasChanges }
					loading={ isSaving }
					loadingAnnouncement={ __( 'Saving' ) }
					positioner={ tooltipPositioner }
					onClick={ save }
				/>
			</ThemeProvider>
			{ isPanelOpen && (
				<SavePanelModal onClose={ () => setIsPanelOpen( false ) } />
			) }
		</div>
	);
}
