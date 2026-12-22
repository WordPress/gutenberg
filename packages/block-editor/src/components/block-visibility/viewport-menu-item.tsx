import { __ } from '@wordpress/i18n';
import { useSelect, useDispatch } from '@wordpress/data';
import { store as keyboardShortcutsStore } from '@wordpress/keyboard-shortcuts';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import { useSettings } from '../use-settings';
import type { BlockVisibilityClientIdsProps } from './types';

export default function BlockVisibilityViewportMenuItem( {
	clientIds,
}: BlockVisibilityClientIdsProps ) {
	const [ blockVisibility ] = useSettings( 'blockVisibility.allowEditing' );
	const { areBlocksHiddenAnywhere, shortcut, canEditVisibility } = useSelect(
		( select ) => {
			const { isBlockHiddenAnywhere, canEditBlocksVisibility } = unlock(
				select( blockEditorStore )
			);
			return {
				canEditVisibility: canEditBlocksVisibility( clientIds ),
				areBlocksHiddenAnywhere: clientIds?.every( ( clientId ) =>
					isBlockHiddenAnywhere( clientId )
				),
				shortcut: select( keyboardShortcutsStore ).getKeyboardShortcut(
					'core/block-editor/toggle-block-visibility'
				),
			};
		},
		[ clientIds ]
	);
	const dispatch = useDispatch( blockEditorStore );

	if ( blockVisibility === false || ! canEditVisibility ) {
		return null;
	}

	const { showViewportModal } = unlock( dispatch );

	return (
		<Menu.Item
			onClick={ () => showViewportModal( clientIds ) }
			aria-haspopup="dialog"
			shortcut={ shortcut ?? undefined }
		>
			<Menu.ItemLabel>
				{ areBlocksHiddenAnywhere ? __( 'Show' ) : __( 'Hide' ) }
			</Menu.ItemLabel>
		</Menu.Item>
	);
}
