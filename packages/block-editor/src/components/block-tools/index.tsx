import type { KeyboardEvent } from 'react';
import type { SelectFunction } from '@wordpress/data';
import clsx from 'clsx';
import { useSelect, useDispatch } from '@wordpress/data';
import { isTextField } from '@wordpress/dom';
import { Popover as WCPopover } from '@wordpress/components';
import { __unstableUseShortcutEventMatch as useShortcutEventMatch } from '@wordpress/keyboard-shortcuts';
import { useRef, useState } from '@wordpress/element';
import { store as blocksStore } from '@wordpress/blocks';
import { speak } from '@wordpress/a11y';
import { withIgnoreIMEEvents } from '@wordpress/keycodes';
import { __, sprintf, _n } from '@wordpress/i18n';
import EmptyBlockInserter from './empty-block-inserter';
import {
	InsertionPointOpenRef,
	default as InsertionPoint,
} from './insertion-point';
import BlockToolbarPopover from './block-toolbar-popover';
import { store as blockEditorStore } from '../../store';
import { groupBlocks } from '../../utils/group-blocks';
import usePopoverScroll from '../block-popover/use-popover-scroll';
import ZoomOutModeInserters from './zoom-out-mode-inserters';
import { useShowBlockTools } from './use-show-block-tools';
import { CanvasContextMenu, useCanvasContextMenu } from './canvas-context-menu';
import { unlock } from '../../lock-unlock';
import usePasteStyles from '../use-paste-styles';
import { BlockRenameModal, useBlockRename } from '../block-rename';
import { BlockVisibilityModal } from '../block-visibility';
import MultiBlockFormatEdit from '../rich-text/multi-block-format-edit';
import type { BlockToolsProps } from './types';
import { GridMoverContext } from '../grid/mover-context';
import type { GridMoveDirection, GridMover } from '../grid/mover-context';

function selector( select: SelectFunction ) {
	const {
		getSelectedBlockClientId,
		getFirstMultiSelectedBlockClientId,
		getSettings,
		isTyping,
		isDragging,
		isZoomOut,
		getViewportModalClientIds,
	} = unlock( select( blockEditorStore ) );

	const clientId =
		getSelectedBlockClientId() || getFirstMultiSelectedBlockClientId();

	return {
		clientId,
		hasFixedToolbar: getSettings().hasFixedToolbar,
		isTyping: isTyping(),
		isZoomOutMode: isZoomOut(),
		isDragging: isDragging(),
		viewportModalClientIds: getViewportModalClientIds(),
		blockVisibilitySetting:
			select( blockEditorStore ).getSettings().__experimentalFeatures
				?.blockVisibility?.allowEditing,
	};
}

/**
 * Renders block tools (the block toolbar, select/navigation mode toolbar, the
 * insertion point and a slot for the inline rich text toolbar). Must be wrapped
 * around the block content and editor styles wrapper or iframe.
 *
 * @param {Object} $0                      Props.
 * @param {Object} $0.children             The block content and style container.
 * @param {Object} $0.__unstableContentRef Ref holding the content scroll container.
 */
export default function BlockTools( {
	children,
	__unstableContentRef,
	...props
}: BlockToolsProps ) {
	const {
		clientId,
		hasFixedToolbar,
		isTyping,
		isZoomOutMode,
		isDragging,
		viewportModalClientIds,
		blockVisibilitySetting,
	} = useSelect( selector, [] );
	const isMatch = useShortcutEventMatch();
	const gridMovers = useRef( new Map< string, GridMover >() );
	const {
		getBlocksByClientId,
		getSelectedBlockClientIds,
		getBlockIndex,
		getBlockRootClientId,
		getBlockEditingMode,
		getBlockName,
		isGroupable,
		getEditedContentOnlySection,
		canEditBlock,
		canEditBlocksVisibility,
		canMoveBlocks,
	} = unlock( useSelect( blockEditorStore ) );
	const { getGroupingBlockName } = useSelect( blocksStore );
	const { showEmptyBlockSideInserter, showBlockToolbarPopover } =
		useShowBlockTools();
	const {
		onContextMenu,
		onMouseDown: onContextMenuMouseDown,
		menu: contextMenu,
		closeMenu: closeContextMenu,
	} = useCanvasContextMenu();
	const pasteStyles = usePasteStyles();
	const [ renamingBlockClientId, setRenamingBlockClientId ] =
		useState( null );

	const { canRename } = useBlockRename(
		getBlockName( getSelectedBlockClientIds()[ 0 ] )
	);
	const {
		duplicateBlocks,
		removeBlocks,
		replaceBlocks,
		insertAfterBlock,
		insertBeforeBlock,
		selectBlock,
		moveBlocksUp,
		moveBlocksDown,
		expandBlock,
		stopEditingContentOnlySection,
		showViewportModal,
		hideViewportModal,
	} = unlock( useDispatch( blockEditorStore ) );

	function onKeyDown( event: KeyboardEvent< HTMLDivElement > ) {
		if ( event.defaultPrevented ) {
			return;
		}

		let gridDirection: GridMoveDirection | undefined;
		if ( isMatch( 'core/block-editor/move-grid-left', event ) ) {
			gridDirection = 'left';
		} else if ( isMatch( 'core/block-editor/move-grid-right', event ) ) {
			gridDirection = 'right';
		} else if ( isMatch( 'core/block-editor/move-up', event ) ) {
			gridDirection = 'up';
		} else if ( isMatch( 'core/block-editor/move-down', event ) ) {
			gridDirection = 'down';
		}
		if ( gridDirection ) {
			const clientIds = getSelectedBlockClientIds();
			const gridMover =
				clientIds.length === 1 &&
				gridMovers.current.get( clientIds[ 0 ] );
			if ( gridMover ) {
				event.preventDefault();
				if (
					canMoveBlocks( clientIds ) &&
					gridMover( gridDirection )
				) {
					speak(
						sprintf(
							// translators: %d: Number of blocks moved.
							_n( '%d block moved.', '%d blocks moved.', 1 ),
							1
						)
					);
				}
				return;
			}
			if ( gridDirection === 'left' || gridDirection === 'right' ) {
				return;
			}
			if ( clientIds.length ) {
				event.preventDefault();
				const firstClientId = clientIds[ 0 ];
				const rootClientId = getBlockRootClientId( firstClientId );
				const previousIndex = getBlockIndex( firstClientId );
				if ( gridDirection === 'up' ) {
					moveBlocksUp( clientIds, rootClientId );
				} else {
					moveBlocksDown( clientIds, rootClientId );
				}
				if ( getBlockIndex( firstClientId ) === previousIndex ) {
					return;
				}
				const message = sprintf(
					// translators: %d: Number of blocks moved.
					_n(
						'%d block moved.',
						'%d blocks moved.',
						clientIds.length
					),
					clientIds.length
				);
				speak( message );
			}
		} else if ( isMatch( 'core/block-editor/duplicate', event ) ) {
			const clientIds = getSelectedBlockClientIds();
			if ( clientIds.length ) {
				event.preventDefault();
				duplicateBlocks( clientIds );
			}
		} else if ( isMatch( 'core/block-editor/remove', event ) ) {
			const clientIds = getSelectedBlockClientIds();
			if ( clientIds.length ) {
				event.preventDefault();
				removeBlocks( clientIds );
			}
		} else if ( isMatch( 'core/block-editor/paste-styles', event ) ) {
			const clientIds = getSelectedBlockClientIds();
			if ( clientIds.length ) {
				event.preventDefault();
				const blocks = getBlocksByClientId( clientIds );
				pasteStyles( blocks );
			}
		} else if ( isMatch( 'core/block-editor/insert-after', event ) ) {
			const clientIds = getSelectedBlockClientIds();
			if ( clientIds.length ) {
				event.preventDefault();
				insertAfterBlock( clientIds[ clientIds.length - 1 ] );
			}
		} else if ( isMatch( 'core/block-editor/insert-before', event ) ) {
			const clientIds = getSelectedBlockClientIds();
			if ( clientIds.length ) {
				event.preventDefault();
				insertBeforeBlock( clientIds[ 0 ] );
			}
		} else if ( isMatch( 'core/block-editor/unselect', event ) ) {
			// Key events target elements.
			if ( ( event.target as Element ).closest( '[role=toolbar]' ) ) {
				// This shouldn't be necessary, but we have a combination of a few things all combining to create a situation where:
				// - Because the block toolbar uses createPortal to populate the block toolbar fills, we can't rely on the React event bubbling to hit the onKeyDown listener for the block toolbar
				// - Since we can't use the React tree, we use the DOM tree which _should_ handle the event bubbling correctly from a `createPortal` element.
				// - This bubbles via the React tree, which hits this `unselect` escape keypress before the block toolbar DOM event listener has access to it.
				// An alternative would be to remove the addEventListener on the navigableToolbar and use this event to handle it directly right here. That feels hacky too though.
				return;
			}

			const clientIds = getSelectedBlockClientIds();
			if ( clientIds.length > 1 ) {
				event.preventDefault();
				// If there is more than one block selected, select the first
				// block so that focus is directed back to the beginning of the selection.
				// In effect, to the user this feels like deselecting the multi-selection.
				selectBlock( clientIds[ 0 ] );
			}
		} else if ( isMatch( 'core/block-editor/collapse-list-view', event ) ) {
			// If focus is currently within a text field, such as a rich text block or other editable field,
			// skip collapsing the list view, and allow the keyboard shortcut to be handled by the text field.
			// This condition checks for both the active element and the active element within an iframed editor.
			if (
				// Key events target elements.
				isTextField( event.target as Element ) ||
				isTextField(
					// An iframe target has a window with a document, whose active
					// element `isTextField` reads.
					( event.target as HTMLIFrameElement )?.contentWindow
						?.document?.activeElement as Element
				)
			) {
				return;
			}
			event.preventDefault();
			expandBlock( clientId );
		} else if ( isMatch( 'core/block-editor/group', event ) ) {
			const clientIds = getSelectedBlockClientIds();
			if ( clientIds.length > 1 && isGroupable( clientIds ) ) {
				event.preventDefault();
				const blocks = getBlocksByClientId( clientIds );
				const groupingBlockName = getGroupingBlockName();
				const newBlocks = groupBlocks(
					blocks,
					// `isGroupable` requires a grouping block.
					groupingBlockName!
				);
				replaceBlocks( clientIds, newBlocks );
				speak( __( 'Selected blocks are grouped.' ) );
			}
		} else if ( isMatch( 'core/block-editor/rename', event ) ) {
			const clientIds = getSelectedBlockClientIds();
			if ( clientIds.length === 1 ) {
				const isContentOnly =
					getBlockEditingMode( clientIds[ 0 ] ) === 'contentOnly';
				const canRenameBlock =
					canRename &&
					! isContentOnly &&
					canEditBlock( clientIds[ 0 ] );
				if ( canRenameBlock ) {
					event.preventDefault();
					setRenamingBlockClientId( clientIds[ 0 ] );
				}
			}
		} else if (
			isMatch( 'core/block-editor/toggle-block-visibility', event )
		) {
			if ( blockVisibilitySetting === false ) {
				return;
			}
			const clientIds = getSelectedBlockClientIds();
			if ( clientIds.length ) {
				event.preventDefault();
				if ( ! canEditBlocksVisibility( clientIds ) ) {
					return;
				}

				// Open the visibility breakpoints modal.
				showViewportModal( clientIds );
			}
		}

		// Has the same keyboard shortcut as 'unselect', so can't be within the
		// if/else chain above.
		if ( isMatch( 'core/block-editor/stop-editing-as-blocks', event ) ) {
			if ( getEditedContentOnlySection() ) {
				stopEditingContentOnlySection();
			}
		}
	}
	const blockToolbarRef = usePopoverScroll( __unstableContentRef );
	const blockToolbarAfterRef = usePopoverScroll( __unstableContentRef );
	const gridVisualizerRef = usePopoverScroll( __unstableContentRef );

	return (
		// eslint-disable-next-line jsx-a11y/no-static-element-interactions
		<div
			{ ...props }
			onKeyDown={ withIgnoreIMEEvents( onKeyDown ) }
			onContextMenu={ onContextMenu }
			onMouseDown={ onContextMenuMouseDown }
			// Popover slots cannot be unmounted during dragging because the
			// will just be rendered in a fallback popover slot instead.
			className={ clsx( props.className, {
				'block-editor-block-tools--is-dragging': isDragging,
			} ) }
		>
			<InsertionPointOpenRef.Provider value={ useRef( false ) }>
				{ ! isTyping && ! isZoomOutMode && (
					<InsertionPoint
						__unstableContentRef={ __unstableContentRef }
					/>
				) }

				{ showEmptyBlockSideInserter && (
					<EmptyBlockInserter
						__unstableContentRef={ __unstableContentRef }
						clientId={ clientId }
					/>
				) }

				{ showBlockToolbarPopover && (
					<BlockToolbarPopover
						__unstableContentRef={ __unstableContentRef }
						clientId={ clientId }
						isTyping={ isTyping }
					/>
				) }

				{ /* Used for the inline rich text toolbar. Until this toolbar is combined into BlockToolbar, someone implementing their own BlockToolbar will also need to use this to see the image caption toolbar. */ }
				{ ! isZoomOutMode && ! hasFixedToolbar && (
					<WCPopover.Slot
						name="block-toolbar"
						ref={ blockToolbarRef }
					/>
				) }
				<GridMoverContext.Provider value={ gridMovers.current }>
					<MultiBlockFormatEdit contentRef={ __unstableContentRef }>
						{ children }
					</MultiBlockFormatEdit>
				</GridMoverContext.Provider>
				{ /* Used for inline rich text popovers. */ }
				<WCPopover.Slot
					name="__unstable-block-tools-after"
					ref={ blockToolbarAfterRef }
				/>
				{ /* Grid drop targets must remain visible while other popovers are hidden during dragging. */ }
				<div className="block-editor-block-tools__grid-visualizer">
					<WCPopover.Slot
						name="block-editor-grid-visualizer"
						ref={ gridVisualizerRef }
					/>
				</div>
				{ isZoomOutMode && ! isDragging && <ZoomOutModeInserters /> }
			</InsertionPointOpenRef.Provider>
			{ contextMenu && (
				<CanvasContextMenu
					key={ contextMenu.id }
					menu={ contextMenu }
					onClose={ closeContextMenu }
				/>
			) }
			{ renamingBlockClientId && (
				<BlockRenameModal
					clientId={ renamingBlockClientId }
					onClose={ () => setRenamingBlockClientId( null ) }
				/>
			) }
			{ viewportModalClientIds && (
				<BlockVisibilityModal
					clientIds={ viewportModalClientIds }
					onClose={ hideViewportModal }
				/>
			) }
		</div>
	);
}
