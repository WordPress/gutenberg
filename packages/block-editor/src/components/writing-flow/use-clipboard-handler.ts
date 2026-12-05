import {
	pasteHandler,
	hasBlockSupport,
	switchToBlockType,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import {
	documentHasSelection,
	documentHasUncollapsedSelection,
	isEntirelySelected,
} from '@wordpress/dom';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { useRefEffect } from '@wordpress/compose';
import { useContext } from '@wordpress/element';
import { store as blockEditorStore } from '../../store';
import { useNotifyCopy } from '../../utils/use-notify-copy';
import {
	getBlocksFromFiles,
	getBoundPartialBlockForCopy,
	setClipboardBlocks,
	setContentEditableWrapper,
} from './utils';
import { getPasteEventData } from '../../utils/pasting';
import { getBlockClientId } from '../../utils/dom';
import { BlockRefs } from '../provider/block-refs-provider';
import { getTextDropPoint } from '../rich-text/event-listeners/drag-and-drop';
import type { WritingFlowClipboardEvent } from './types';

type PasteResult =
	// Rich text or the browser pastes.
	| { type: 'native' }
	// Handled without inserting anything.
	| { type: 'none' }
	| { type: 'replace' | 'split'; blocks: Block[] };

/**
 * Whether the DOM selection entirely spans the content of the given block,
 * and the block's editable element is the block element itself, like a
 * heading or a paragraph, not a field within a larger block, like a caption.
 *
 * @param ownerDocument The block's document.
 * @param clientId      The block's client ID.
 *
 * @return Whether the block is entirely selected.
 */
function isBlockEntirelySelected( ownerDocument: Document, clientId: string ) {
	// The editor's document has a window with a selection.
	const selection = ownerDocument.defaultView!.getSelection()!;

	if ( getBlockClientId( selection.anchorNode ) !== clientId ) {
		return false;
	}

	const blockElement = ownerDocument.getElementById( `block-${ clientId }` );

	return (
		!! blockElement?.isContentEditable && isEntirelySelected( blockElement )
	);
}

export default function useClipboardHandler() {
	const registry = useRegistry();
	const { attributesForCopy } = useContext( BlockRefs );
	const {
		getBlocksByClientId,
		getSelectedBlockClientIds,
		hasMultiSelection,
		getSettings,
		getBlockName,
		__unstableIsFullySelected,
		__unstableIsSelectionCollapsed,
		__unstableIsSelectionMergeable,
		__unstableGetSelectedBlocksWithPartialSelection,
		canInsertBlockType,
		getBlockRootClientId,
		getBlockAttributes,
		getSelectionStart,
		getSelectionEnd,
	} = useSelect( blockEditorStore );
	const {
		flashBlock,
		removeBlocks,
		replaceBlocks,
		__unstableDeleteSelection,
		__unstableExpandSelection,
		__unstableSplitSelection,
		selectionChange,
	} = useDispatch( blockEditorStore );
	const notifyCopy = useNotifyCopy();

	return useRefEffect< HTMLElement >( ( node ) => {
		const { ownerDocument } = node;

		// Text dropped is inserted the way it would be pasted at the drop
		// point.
		function moveSelectionToDropPoint( event: DragEvent ) {
			const point = getTextDropPoint( event );
			if (
				! point ||
				point.isOnDraggedText ||
				! node.contains( point.element )
			) {
				return false;
			}
			const { element, offset, range } = point;
			const host =
				element.parentElement?.closest< HTMLElement >(
					'[contenteditable]'
				);
			( host?.isContentEditable ? host : element ).focus();
			const selection =
				element.ownerDocument.defaultView!.getSelection()!;
			selection.removeAllRanges();
			selection.addRange( range );
			selectionChange(
				getBlockClientId( element )!,
				element.dataset.wpBlockAttributeKey,
				offset,
				offset
			);
			return true;
		}

		// A bound field's text belongs to its source, not to the block.
		function isSelectedFieldBound() {
			const { clientId, attributeKey } = getSelectionStart();
			const bindings = clientId
				? getBlockAttributes( clientId )?.metadata?.bindings
				: undefined;
			return !! (
				( attributeKey && bindings?.[ attributeKey ] ) ||
				bindings?.__default
			);
		}

		function getPartiallySelectedBlocks(
			selectedBlockClientIds: string[]
		) {
			const [ head, tail ] =
				__unstableGetSelectedBlocksWithPartialSelection();
			const selectedBlocks = getBlocksByClientId(
				selectedBlockClientIds
			) as Block[];
			const selectionAnchor = getSelectionStart();
			const selectionFocus = getSelectionEnd();
			const [ selectionHead, selectionTail ] =
				selectionAnchor.clientId === selectedBlocks[ 0 ].clientId
					? [ selectionAnchor, selectionFocus ]
					: [ selectionFocus, selectionAnchor ];
			return [
				getBoundPartialBlockForCopy(
					selectedBlocks[ 0 ],
					head as Block,
					attributesForCopy,
					{
						attributeKey: selectionHead.attributeKey,
						startOffset: selectionHead.offset,
					}
				),
				...selectedBlocks.slice( 1, -1 ),
				getBoundPartialBlockForCopy(
					selectedBlocks[ selectedBlocks.length - 1 ],
					tail as Block,
					attributesForCopy,
					{
						attributeKey: selectionTail.attributeKey,
						endOffset: selectionTail.offset,
					}
				),
			];
		}

		function handleCopyCut(
			event: ClipboardEvent,
			selectedBlockClientIds: string[],
			isWholeSingleBlockCopy: boolean
		) {
			const isSelectionMergeable = __unstableIsSelectionMergeable();
			const shouldHandleWholeBlocks =
				__unstableIsSelectionCollapsed() ||
				__unstableIsFullySelected() ||
				isWholeSingleBlockCopy;
			const expandSelectionIsNeeded =
				! shouldHandleWholeBlocks && ! isSelectionMergeable;
			event.preventDefault();

			if ( selectedBlockClientIds.length === 1 ) {
				flashBlock( selectedBlockClientIds[ 0 ] );
			}
			// If we have a partial selection that is not mergeable, just
			// expand the selection to the whole blocks.
			if ( expandSelectionIsNeeded ) {
				__unstableExpandSelection();
			} else {
				notifyCopy( event.type, selectedBlockClientIds );
				const blocks = shouldHandleWholeBlocks
					? getBlocksByClientId( selectedBlockClientIds )
					: getPartiallySelectedBlocks( selectedBlockClientIds );

				// The selected blocks exist.
				setClipboardBlocks(
					event,
					blocks as Block[],
					registry,
					attributesForCopy
				);
			}

			if ( event.type === 'cut' ) {
				if ( shouldHandleWholeBlocks ) {
					removeBlocks( selectedBlockClientIds );
				} else {
					setContentEditableWrapper(
						ownerDocument.activeElement as HTMLElement,
						false
					);
					__unstableDeleteSelection();
				}
			}
		}

		function getPasteResult(
			event: WritingFlowClipboardEvent,
			selectedBlockClientIds: string[]
		): PasteResult {
			const isMultiSelection = hasMultiSelection();
			const isEntireBlockSelected =
				! isMultiSelection &&
				isBlockEntirelySelected(
					ownerDocument,
					selectedBlockClientIds[ 0 ]
				);
			const isFullySelected = __unstableIsFullySelected();
			const mode = isFullySelected ? 'BLOCKS' : 'AUTO';

			// Paste and drop events carry readable data.
			const clipboardData = (
				'dataTransfer' in event
					? event.dataTransfer
					: event.clipboardData
			)!;
			const isInternal = clipboardData.getData( 'rich-text' ) === 'true';
			if ( isInternal ) {
				return { type: 'native' };
			}
			const { plainText, html, files } = getPasteEventData( {
				clipboardData,
			} )!;

			if ( files.length && ! getSettings().mediaUpload ) {
				return { type: 'none' };
			}

			const blocks = files.length
				? getBlocksFromFiles( files )
				: pasteHandler( { HTML: html, plainText, mode } );

			// Inline paste: let rich text handle it.
			if ( typeof blocks === 'string' ) {
				return { type: 'native' };
			}

			if ( isFullySelected ) {
				return { type: 'replace', blocks };
			}

			// If a block doesn't support splitting, let rich text paste
			// inline.
			if (
				! isMultiSelection &&
				! hasBlockSupport(
					// The selected block has a name.
					getBlockName( selectedBlockClientIds[ 0 ] )!,
					'splitting',
					false
				) &&
				! event.__deprecatedOnSplit
			) {
				return { type: 'native' };
			}

			// Pasting over an entirely selected block replaces it, the
			// equivalent of pasting into an empty block.
			if ( isEntireBlockSelected ) {
				return { type: 'replace', blocks };
			}

			const [ firstSelectedClientId ] = selectedBlockClientIds;
			const rootClientId = getBlockRootClientId( firstSelectedClientId );

			const newBlocks: Block[] = [];

			for ( const block of blocks ) {
				if ( canInsertBlockType( block.name, rootClientId ) ) {
					newBlocks.push( block );
				} else {
					// If a block cannot be inserted in a root block, try
					// converting it to that root block type and insert the
					// inner blocks.
					// Example: paragraphs cannot be inserted into a list,
					// so convert the paragraphs to a list for list items.
					const rootBlockName = getBlockName( rootClientId );
					const switchedBlocks =
						block.name !== rootBlockName
							? // A block that cannot be inserted has a root block.
								switchToBlockType( block, rootBlockName! )
							: [ block ];

					if ( ! switchedBlocks ) {
						return { type: 'native' };
					}

					for ( const switchedBlock of switchedBlocks ) {
						for ( const innerBlock of switchedBlock.innerBlocks ) {
							newBlocks.push( innerBlock );
						}
					}
				}
			}

			return { type: 'split', blocks: newBlocks };
		}

		function handlePaste(
			event: WritingFlowClipboardEvent,
			selectedBlockClientIds: string[]
		) {
			const result = getPasteResult( event, selectedBlockClientIds );
			if ( result.type === 'native' ) {
				return;
			}

			event.preventDefault();

			if ( result.type === 'replace' ) {
				replaceBlocks(
					selectedBlockClientIds,
					result.blocks,
					result.blocks.length - 1,
					-1
				);
			} else if ( result.type === 'split' ) {
				__unstableSplitSelection( result.blocks );
			}
		}

		function handler( event: WritingFlowClipboardEvent ) {
			if ( event.defaultPrevented ) {
				// This was likely already handled in rich-text/use-paste-handler.js.
				return;
			}

			if (
				'dataTransfer' in event &&
				! moveSelectionToDropPoint( event )
			) {
				return;
			}

			const selectedBlockClientIds = getSelectedBlockClientIds();
			if ( selectedBlockClientIds.length === 0 ) {
				return;
			}

			// Copying all of a heading's text should copy the heading block.
			// Fields within a larger block, like a caption, keep the native
			// copy, as do bound fields.
			const isWholeSingleBlockCopy =
				event.type === 'copy' &&
				! hasMultiSelection() &&
				! isSelectedFieldBound() &&
				isBlockEntirelySelected(
					ownerDocument,
					selectedBlockClientIds[ 0 ]
				);

			const activeElement = ownerDocument.activeElement as HTMLElement;

			// Let native copy/paste behaviour take over in input fields.
			// But always handle multiple selected blocks.
			if ( ! hasMultiSelection() ) {
				// If copying, only consider actual text selection as selection.
				// Otherwise, any focus on an input field is considered.
				const hasSelection =
					event.type === 'copy' || event.type === 'cut'
						? documentHasUncollapsedSelection( ownerDocument )
						: documentHasSelection( ownerDocument ) &&
							! activeElement.isContentEditable;

				// Let native copy behaviour take over in input fields.
				if ( hasSelection && ! isWholeSingleBlockCopy ) {
					return;
				}
			}

			if ( ! node.contains( activeElement ) ) {
				return;
			}

			if ( 'dataTransfer' in event || event.type === 'paste' ) {
				handlePaste( event, selectedBlockClientIds );
			} else {
				handleCopyCut(
					event,
					selectedBlockClientIds,
					isWholeSingleBlockCopy
				);
			}
		}

		ownerDocument.addEventListener( 'copy', handler );
		ownerDocument.addEventListener( 'cut', handler );
		ownerDocument.addEventListener( 'paste', handler );
		ownerDocument.addEventListener( 'drop', handler, true );

		return () => {
			ownerDocument.removeEventListener( 'copy', handler );
			ownerDocument.removeEventListener( 'cut', handler );
			ownerDocument.removeEventListener( 'paste', handler );
			ownerDocument.removeEventListener( 'drop', handler, true );
		};
	}, [] );
}
