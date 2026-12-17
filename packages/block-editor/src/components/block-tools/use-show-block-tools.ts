import { useSelect } from '@wordpress/data';
import { isUnmodifiedDefaultBlock } from '@wordpress/blocks';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';

interface GlobalElementSelectors {
	getBlockName: ( clientId: string ) => string | null;
	getBlockEditingMode: ( clientId: string ) => string;
	canMoveBlock: ( clientId: string ) => boolean;
	canRemoveBlock: ( clientId: string ) => boolean;
	isZoomOut: () => boolean;
}

/**
 * Whether a block is a template part seen from the page it is part of, such
 * as the header while a page is edited with its template shown.
 *
 * Such a part opens in its own editor from the button laid over it. A block
 * toolbar would say it is one of the page's own blocks, and where it can't be
 * moved or removed, it would have nothing else to offer. A synced pattern
 * keeps its toolbar: moving, detaching and removing it are still the page's
 * to do.
 *
 * @param selectors The block editor's selectors.
 * @param clientId  The block.
 * @return Whether the block's toolbar is left out.
 */
export function isGlobalElementAtRest(
	selectors: GlobalElementSelectors,
	clientId: string
) {
	return (
		selectors.getBlockName( clientId ) === 'core/template-part' &&
		// A part only takes this mode from the page around it; edited
		// directly, in its template, it is a block like any other.
		selectors.getBlockEditingMode( clientId ) === 'contentOnly' &&
		! selectors.canMoveBlock( clientId ) &&
		! selectors.canRemoveBlock( clientId ) &&
		! selectors.isZoomOut()
	);
}

/**
 * Source of truth for which block tools are showing in the block editor.
 *
 * @return Object of which block tools will be shown.
 */
export function useShowBlockTools() {
	return useSelect( ( select ) => {
		const selectors = unlock( select( blockEditorStore ) );
		const {
			getSelectedBlockClientId,
			getFirstMultiSelectedBlockClientId,
			getBlock,
			getBlockMode,
			getSettings,
			isTyping,
			isBlockInterfaceHidden,
		} = selectors;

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
		const _showBlockToolbarPopover =
			! isBlockInterfaceHidden() &&
			! getSettings().hasFixedToolbar &&
			! _showEmptyBlockSideInserter &&
			hasSelectedBlock &&
			! isEmptyDefaultBlock &&
			! isGlobalElementAtRest( selectors, clientId );

		return {
			showEmptyBlockSideInserter: _showEmptyBlockSideInserter,
			showBlockToolbarPopover: _showBlockToolbarPopover,
		};
	}, [] );
}
