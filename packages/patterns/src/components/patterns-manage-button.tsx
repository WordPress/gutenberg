import { __experimentalConfirmDialog as ConfirmDialog } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { isReusableBlock } from '@wordpress/blocks';
import { useSelect, useDispatch } from '@wordpress/data';
import {
	privateApis as blockEditorPrivateApis,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { addQueryArgs } from '@wordpress/url';
import { store as coreStore } from '@wordpress/core-data';
import { store as patternsStore } from '../store';
import { unlock } from '../lock-unlock';
import type {
	PatternDetachDialogProps,
	PatternManageMenuItemsProps,
} from './types';

const { BlockSettingsMenuItem } = unlock( blockEditorPrivateApis );

/**
 * What the block options menu can do with a pattern block.
 *
 * @param clientId Client ID of the block.
 */
function usePatternMenuState( clientId: string ) {
	return useSelect(
		( select ) => {
			const { canRemoveBlock, getBlock, canEditBlock } =
				select( blockEditorStore );
			const { canUser } = select( coreStore );
			const block = getBlock( clientId );

			const _isUnsyncedPattern =
				!! block?.attributes?.metadata?.patternName;

			// Detaching only copies the pattern's blocks into the post, so
			// reading the pattern is enough. Editing it isn't required.
			const _isSyncedPattern =
				!! block &&
				isReusableBlock( block ) &&
				!! canUser( 'read', {
					kind: 'postType',
					name: 'wp_block',
					// A pattern block's `ref` is its `wp_block` post ID.
					id: block.attributes.ref as number,
				} );

			return {
				canEdit: canEditBlock( clientId ),
				// For unsynced patterns, detaching is simply removing the `patternName` attribute.
				// For synced patterns, the `core:block` block is replaced with its inner blocks,
				// so checking whether `canRemoveBlock` is possible is required.
				canDetach:
					_isUnsyncedPattern ||
					( _isSyncedPattern && canRemoveBlock( clientId ) ),
				isUnsyncedPattern: _isUnsyncedPattern,
				isSyncedPattern: _isSyncedPattern,
				isVisible: _isUnsyncedPattern || _isSyncedPattern,
				// The site editor and templates both check whether the user
				// has edit_theme_options capabilities. We can leverage that here
				// and omit the manage patterns link if the user can't access it.
				managePatternsUrl: canUser( 'create', {
					kind: 'postType',
					name: 'wp_template',
				} )
					? addQueryArgs( 'site-editor.php', {
							p: '/pattern',
						} )
					: addQueryArgs( 'edit.php', {
							post_type: 'wp_block',
						} ),
			};
		},
		[ clientId ]
	);
}

/**
 * Menu items of a pattern block.
 *
 * @return The menu items or null.
 */
export function PatternManageMenuItems( {
	clientId,
	onDetach,
}: PatternManageMenuItemsProps ) {
	const { canDetach, canEdit, isVisible, managePatternsUrl } =
		usePatternMenuState( clientId );

	if ( ! isVisible || ! canEdit ) {
		return null;
	}

	return (
		<>
			{ canDetach && (
				<BlockSettingsMenuItem
					onClick={ onDetach }
					aria-haspopup="dialog"
				>
					{ __( 'Detach' ) }
				</BlockSettingsMenuItem>
			) }
			<BlockSettingsMenuItem href={ managePatternsUrl }>
				{ __( 'Manage patterns' ) }
			</BlockSettingsMenuItem>
		</>
	);
}

/**
 * The dialog that confirms detaching a pattern block, and detaches it.
 *
 * @return The dialog.
 */
export default function PatternDetachDialog( {
	clientId,
	onClose,
}: PatternDetachDialogProps ) {
	const { isSyncedPattern, isUnsyncedPattern } =
		usePatternMenuState( clientId );

	const { getBlockAttributes } = useSelect( blockEditorStore );
	const { updateBlockAttributes } = useDispatch( blockEditorStore );
	const { convertSyncedPatternToStatic } = unlock(
		useDispatch( patternsStore )
	);

	const handleDetach = () => {
		if ( isSyncedPattern ) {
			convertSyncedPatternToStatic( clientId );
		}

		if ( isUnsyncedPattern ) {
			const { patternName, ...attributesWithoutPatternName } =
				getBlockAttributes( clientId )?.metadata ?? {};
			updateBlockAttributes( clientId, {
				metadata: attributesWithoutPatternName,
			} );
		}
		onClose();
	};

	return (
		<ConfirmDialog
			isOpen
			onConfirm={ handleDetach }
			onCancel={ onClose }
			confirmButtonText={ __( 'Detach' ) }
			size="medium"
			title={ __( 'Detach pattern?' ) }
			__experimentalHideHeader={ false }
		>
			{ isSyncedPattern
				? __(
						'The blocks will be separated from the original pattern and will be fully editable. Future changes to the pattern will not apply here.'
					)
				: __(
						'Blocks will no longer be associated with this pattern and will be fully editable.'
					) }
		</ConfirmDialog>
	);
}
