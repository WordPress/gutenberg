import { __ } from '@wordpress/i18n';
import { useContext } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { store as keyboardShortcutsStore } from '@wordpress/keyboard-shortcuts';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import { OpenDialogContext } from '../block-settings-menu/open-dialog-context';
import type { BlockRenameControlProps } from './types';

export default function BlockRenameControl( {
	clientId,
}: BlockRenameControlProps ) {
	const openDialog = useContext( OpenDialogContext );
	const shortcut = useSelect(
		( select ) =>
			select( keyboardShortcutsStore ).getKeyboardShortcut(
				'core/block-editor/rename'
			),
		[]
	);

	return (
		<Menu.Item
			onClick={ () => openDialog( 'rename', clientId ) }
			aria-haspopup="dialog"
			shortcut={ shortcut ?? undefined }
		>
			<Menu.ItemLabel>{ __( 'Rename' ) }</Menu.ItemLabel>
		</Menu.Item>
	);
}
