import { pasteHandler } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { useRefEffect } from '@wordpress/compose';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import { useNotifyCopy } from '../../utils/use-notify-copy';
import { focusListItem } from './utils';
import { getPasteEventData } from '../../utils/pasting';
import { getBlocksFromFiles, setClipboardBlocks } from '../writing-flow/utils';
import type { BlockEditorThunkArgs, TreeBlock } from '../../store/types';
import type { ListViewSelectBlock } from './types';

// Separate from the writing flow clipboard handler because the list view acts
// on the focused row, manages row focus, and has no partial selection.
export default function useClipboardHandler( {
	selectBlock,
}: {
	selectBlock: ListViewSelectBlock;
} ) {
	const registry = useRegistry();
	const {
		getBlockOrder,
		getBlockRootClientId,
		getBlocksByClientId,
		getPreviousBlockClientId,
		getSelectedBlockClientIds,
		canInsertBlockType,
		canRemoveBlocks,
		getSettings,
		areBlocksContiguous,
	} = unlock< BlockEditorThunkArgs[ 'select' ] >(
		useSelect( blockEditorStore )
	);
	const {
		flashBlock,
		removeBlocks,
		replaceBlocks,
		insertBlocks,
		pasteBlocksAfter,
	} = unlock< BlockEditorThunkArgs[ 'dispatch' ] >(
		useDispatch( blockEditorStore )
	);
	const notifyCopy = useNotifyCopy();

	return useRefEffect( ( node: HTMLElement ) => {
		const { ownerDocument } = node;

		function updateFocusAndSelection(
			focusClientId: string,
			shouldSelectBlock: boolean
		) {
			if ( shouldSelectBlock ) {
				selectBlock( undefined, focusClientId, null, null );
			}

			focusListItem( focusClientId, node );
		}

		// Determine which blocks to update:
		// If the current (focused) block is part of the block selection, use the whole selection.
		// If the focused block is not part of the block selection, only update the focused block.
		function getClientIdsToUpdate( clientId: string ) {
			const selectedBlockClientIds = getSelectedBlockClientIds();
			return selectedBlockClientIds.includes( clientId )
				? selectedBlockClientIds
				: [ clientId ];
		}

		function handleCopyCut(
			event: ClipboardEvent,
			selectedBlockClientIds: string[]
		) {
			if ( selectedBlockClientIds.length === 1 ) {
				flashBlock( selectedBlockClientIds[ 0 ] );
			}

			notifyCopy( event.type, selectedBlockClientIds );
			// The blocks to copy exist.
			const blocks = getBlocksByClientId(
				selectedBlockClientIds
			) as TreeBlock[];
			setClipboardBlocks( event, blocks, registry );

			if ( event.type === 'cut' ) {
				// Don't update the selection if the blocks cannot be deleted.
				if ( ! canRemoveBlocks( selectedBlockClientIds ) ) {
					return;
				}

				const [ firstBlockClientId ] = selectedBlockClientIds;
				const hadSelection = getSelectedBlockClientIds().length > 0;
				let blockToFocus =
					getPreviousBlockClientId( firstBlockClientId ) ??
					// If the previous block is not found (when the first block is deleted),
					// fallback to focus the parent block.
					getBlockRootClientId( firstBlockClientId );

				// Remove blocks, but don't update selection, and it will be handled below.
				removeBlocks( selectedBlockClientIds, false );

				// Update the selection if the original selection has been removed.
				const shouldUpdateSelection =
					hadSelection && getSelectedBlockClientIds().length === 0;

				// If there's no previous block nor parent block, focus the first block.
				if ( ! blockToFocus ) {
					blockToFocus = getBlockOrder()[ 0 ];
				}

				updateFocusAndSelection( blockToFocus, shouldUpdateSelection );
			}
		}

		async function handlePaste(
			event: ClipboardEvent,
			selectedBlockClientIds: string[]
		) {
			// Paste events carry readable data.
			const { plainText, html, files } = getPasteEventData( {
				clipboardData: event.clipboardData!,
			} )!;

			if ( files.length && ! getSettings().mediaUpload ) {
				return;
			}

			const blocks = files.length
				? getBlocksFromFiles( files )
				: // The `BLOCKS` mode returns blocks.
					( pasteHandler( {
						HTML: html,
						plainText,
						mode: 'BLOCKS',
					} ) as Block[] );

			if ( ! areBlocksContiguous( selectedBlockClientIds ) ) {
				const insertedIds = await pasteBlocksAfter(
					blocks,
					selectedBlockClientIds,
					null
				);
				if ( insertedIds?.length ) {
					updateFocusAndSelection( insertedIds[ 0 ], false );
				}
				return;
			}

			const [ selectedBlockClientId ] = selectedBlockClientIds;

			// If a single block is focused, and the blocks to be posted can
			// be inserted within the block, then append the pasted blocks
			// within the focused block. For example, if you have copied a paragraph
			// block and paste it within a single Group block, this will append
			// the paragraph block within the Group block.
			if (
				selectedBlockClientIds.length === 1 &&
				blocks.every( ( block ) =>
					canInsertBlockType( block.name, selectedBlockClientId )
				)
			) {
				insertBlocks( blocks, undefined, selectedBlockClientId );
				updateFocusAndSelection( blocks[ 0 ]?.clientId, false );
				return;
			}

			replaceBlocks(
				selectedBlockClientIds,
				blocks,
				blocks.length - 1,
				-1
			);
			updateFocusAndSelection( blocks[ 0 ]?.clientId, false );
		}

		function handler( event: ClipboardEvent ) {
			if ( event.defaultPrevented ) {
				// This was possibly already handled in rich-text/use-paste-handler.js.
				return;
			}

			const { activeElement } = ownerDocument;

			// Only handle events that occur within the list view.
			if ( ! node.contains( activeElement ) ) {
				return;
			}

			// Retrieve the block clientId associated with the focused list view row.
			// This enables applying copy / cut / paste behavior to the focused block,
			// rather than just the blocks that are currently selected.
			const listViewRow =
				activeElement?.closest< HTMLElement >( '[role=row]' );
			const clientId = listViewRow?.dataset?.block;
			if ( ! clientId ) {
				return;
			}

			event.preventDefault();

			const selectedBlockClientIds = getClientIdsToUpdate( clientId );
			if ( event.type === 'paste' ) {
				handlePaste( event, selectedBlockClientIds );
			} else {
				handleCopyCut( event, selectedBlockClientIds );
			}
		}

		ownerDocument.addEventListener( 'copy', handler );
		ownerDocument.addEventListener( 'cut', handler );
		ownerDocument.addEventListener( 'paste', handler );

		return () => {
			ownerDocument.removeEventListener( 'copy', handler );
			ownerDocument.removeEventListener( 'cut', handler );
			ownerDocument.removeEventListener( 'paste', handler );
		};
	}, [] );
}
