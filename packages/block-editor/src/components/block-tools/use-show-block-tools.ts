import { useSelect } from '@wordpress/data';
import { isUnmodifiedDefaultBlock } from '@wordpress/blocks';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';

/**
 * Source of truth for which block tools are showing in the block editor.
 *
 * @return Object of which block tools will be shown.
 */
export function useShowBlockTools() {
	return useSelect( ( select ) => {
		const {
			getSelectedBlockClientId,
			getFirstMultiSelectedBlockClientId,
			getBlock,
			getBlockMode,
			getSettings,
			isTyping,
			isBlockInterfaceHidden,
			isSectionBlock,
			isSyncedBlock,
			canMoveBlock,
			canRemoveBlock,
		} = unlock( select( blockEditorStore ) );

		const clientId =
			getSelectedBlockClientId() || getFirstMultiSelectedBlockClientId();

		const block = getBlock( clientId );
		const hasSelectedBlock = !! clientId && !! block;
		const isEmptyDefaultBlock =
			hasSelectedBlock &&
			isUnmodifiedDefaultBlock( block, 'content' ) &&
			getBlockMode( clientId ) !== 'html';
		const _showEmptyBlockSideInserter =
			clientId &&
			! isTyping() &&
			isEmptyDefaultBlock &&
			! getSettings().isDistractionFree;
		/*
		 * A global element at rest, such as the header on a page, opens from
		 * the button laid over it. A toolbar would say it is one of the page's
		 * own blocks, and where it can't be moved or removed there is nothing
		 * else for one to offer.
		 */
		const isGlobalElementAtRest =
			hasSelectedBlock &&
			isSectionBlock( clientId ) &&
			isSyncedBlock( clientId ) &&
			! canMoveBlock( clientId ) &&
			! canRemoveBlock( clientId );
		const _showBlockToolbarPopover =
			! isBlockInterfaceHidden() &&
			! isGlobalElementAtRest &&
			! getSettings().hasFixedToolbar &&
			! _showEmptyBlockSideInserter &&
			hasSelectedBlock &&
			! isEmptyDefaultBlock;

		return {
			showEmptyBlockSideInserter: _showEmptyBlockSideInserter,
			showBlockToolbarPopover: _showBlockToolbarPopover,
		};
	}, [] );
}
