import { __ } from '@wordpress/i18n';
import { ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { seen, unseen } from '@wordpress/icons';
import { useSelect, useDispatch } from '@wordpress/data';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import { useSettings } from '../use-settings';
import { useShowIconLabels } from '../use-show-icon-labels';
import type { BlockVisibilityClientIdsProps } from './types';

export default function BlockVisibilityViewportToolbar( {
	clientIds,
}: BlockVisibilityClientIdsProps ) {
	const [ blockVisibility ] = useSettings( 'blockVisibility.allowEditing' );
	const showIconLabels = useShowIconLabels();
	const { canEditVisibility, areBlocksHiddenAnywhere } = useSelect(
		( select ) => {
			const { canEditBlocksVisibility, isBlockHiddenAnywhere } = unlock(
				select( blockEditorStore )
			);
			return {
				canEditVisibility: canEditBlocksVisibility( clientIds ),
				areBlocksHiddenAnywhere: clientIds?.every( ( clientId ) =>
					isBlockHiddenAnywhere( clientId )
				),
			};
		},

		[ clientIds ]
	);
	const blockEditorDispatch = useDispatch( blockEditorStore );
	const [ hasButtonShown, setHasButtonShown ] = useState(
		areBlocksHiddenAnywhere
	);

	// Once shown, keep the button until the toolbar remounts. Removing it
	// early would lose the focus the modal needs to return to it.
	if ( areBlocksHiddenAnywhere && ! hasButtonShown ) {
		setHasButtonShown( true );
	}

	if ( blockVisibility === false ) {
		return null;
	}

	if ( ! hasButtonShown ) {
		return null;
	}

	const { showViewportModal } = unlock( blockEditorDispatch );

	return (
		<ToolbarGroup className="block-editor-block-visibility-toolbar">
			<ToolbarButton
				disabled={ ! canEditVisibility }
				icon={ areBlocksHiddenAnywhere ? unseen : seen }
				label={
					areBlocksHiddenAnywhere ? __( 'Hidden' ) : __( 'Visible' )
				}
				showTooltip={ ! showIconLabels }
				onClick={ () => showViewportModal( clientIds ) }
				aria-haspopup="dialog"
			/>
		</ToolbarGroup>
	);
}
