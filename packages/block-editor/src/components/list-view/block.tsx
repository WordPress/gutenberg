import type { KeyboardEvent, MouseEvent } from 'react';
import clsx from 'clsx';
import { hasBlockSupport, store as blocksStore } from '@wordpress/blocks';
import {
	__experimentalTreeGridCell as TreeGridCell,
	__experimentalTreeGridItem as TreeGridItem,
} from '@wordpress/components';
import { useInstanceId, useDebounce } from '@wordpress/compose';
import { moreVertical } from '@wordpress/icons';
import {
	flushSync,
	useCallback,
	useEffect,
	useMemo,
	useState,
	useRef,
	memo,
} from '@wordpress/element';
import { useDispatch, useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { BACKSPACE, DELETE } from '@wordpress/keycodes';
import { isShallowEqual } from '@wordpress/is-shallow-equal';
import { __unstableUseShortcutEventMatch as useShortcutEventMatch } from '@wordpress/keyboard-shortcuts';
import { speak } from '@wordpress/a11y';
import ListViewLeaf from './leaf';
import useListViewScrollIntoView from './use-list-view-scroll-into-view';
import {
	BlockMoverUpButton,
	BlockMoverDownButton,
} from '../block-mover/button';
import ListViewBlockContents from './block-contents';
import { useListViewContext } from './context';
import {
	getBlockPositionDescription,
	getBlockPropertiesDescription,
	focusListItem,
} from './utils';
import { store as blockEditorStore } from '../../store';
import { groupBlocks } from '../../utils/group-blocks';
import { getPositionTypeLabel } from '../use-block-display-information';
import { BlockRenameModal } from '../block-rename';
import AriaReferencedText from './aria-referenced-text';
import { unlock } from '../../lock-unlock';
import usePasteStyles from '../use-paste-styles';
import { getBlockVisibilityLabel } from '../block-visibility';
import type { ListViewBlockProps, TreeGridItemRenderProps } from './types';
import type { TreeBlock } from '../../store/types';

function ListViewBlock( {
	clientId,
	displacement,
	isAfterDraggedBlocks,
	isDragged,
	isNesting,
	isSelected,
	isBranchSelected,
	selectBlock,
	position,
	level,
	rowCount,
	siblingBlockCount,
	showBlockMovers,
	path,
	isExpanded,
	selectedClientIds,
	isSyncedBranch,
}: ListViewBlockProps ) {
	const cellRef = useRef< HTMLTableCellElement >( null );
	const rowRef = useRef< HTMLTableRowElement >( null );
	const settingsToggleRef = useRef< HTMLButtonElement >( null );
	const [ isHovered, setIsHovered ] = useState( false );
	// The settings menu is costly to mount, so a row only gets one once it
	// has been hovered or focused. It then stays mounted, so that focus can
	// move to its button and return there when the menu closes.
	const [ hasSettingsMenu, setHasSettingsMenu ] = useState( false );
	const [ settingsAnchorRect, setSettingsAnchorRect ] = useState< DOMRect >();
	const [ isRenameModalOpen, setIsRenameModalOpen ] = useState( false );

	const isFirstSelectedBlock =
		isSelected && selectedClientIds[ 0 ] === clientId;
	const isLastSelectedBlock =
		isSelected &&
		selectedClientIds[ selectedClientIds.length - 1 ] === clientId;

	const {
		toggleBlockHighlight,
		duplicateBlocks,
		multiSelect,
		replaceBlocks,
		removeBlocks,
		insertAfterBlock,
		insertBeforeBlock,
		showViewportModal,
		stopEditingContentOnlySection,
	} = unlock( useDispatch( blockEditorStore ) );

	const debouncedToggleBlockHighlight = useDebounce(
		toggleBlockHighlight,
		50
	);

	const {
		canInsertBlockType,
		getSelectedBlockClientIds,
		getPreviousBlockClientId,
		getBlockRootClientId,
		getBlockOrder,
		getBlockParents,
		getBlockEditingMode,
		getBlocksByClientId,
		canEditBlock,
		canMoveBlock,
		canRemoveBlocks,
		isGroupable,
	} = useSelect( blockEditorStore );
	const { getGroupingBlockName } = useSelect( blocksStore );

	const pasteStyles = usePasteStyles();

	const {
		blockName,
		blockVisibility,
		blockEditingMode,
		allowRightClickOverrides,
		editedSection,
		viewportSettings,
		blockVisibilitySetting,
		positionLabel,
		isSynced,
		isLocked,
	} = useSelect(
		( select ) => {
			const {
				getBlockName,
				getBlockAttributes,
				getBlockEditingMode: getBlockEditingModeForClientId,
				getSettings,
				getEditedContentOnlySection,
				isSyncedBlock,
				isLockedBlock,
			} = unlock( select( blockEditorStore ) );
			const settings = getSettings();
			const attributes = getBlockAttributes( clientId );

			return {
				blockName: getBlockName( clientId ),
				blockVisibility: attributes?.metadata?.blockVisibility,
				blockEditingMode: getBlockEditingModeForClientId( clientId ),
				allowRightClickOverrides: settings.allowRightClickOverrides,
				editedSection: getEditedContentOnlySection(),
				viewportSettings: settings.__experimentalFeatures?.viewport,
				blockVisibilitySetting:
					settings.__experimentalFeatures?.blockVisibility
						?.allowEditing,
				positionLabel: getPositionTypeLabel( attributes ),
				isSynced: isSyncedBlock( clientId ),
				isLocked: isLockedBlock( clientId ),
			};
		},
		[ clientId ]
	);

	const isDisabled = blockEditingMode === 'disabled';
	const canRename =
		!! blockName && hasBlockSupport( blockName, 'renaming', true );

	const showBlockActions =
		// When a block hides its toolbar it also hides the block settings menu,
		// since that menu is part of the toolbar in the editor canvas.
		// List View respects this by also hiding the block settings menu.
		hasBlockSupport( blockName, '__experimentalToolbar', true );
	const instanceId = useInstanceId( ListViewBlock );
	const descriptionId = `list-view-block-select-button__description-${ instanceId }`;

	const {
		BlockSettingsMenu,
		listViewInstanceId,
		updateExpansion,
		setInsertedBlockClientId,
		BlockAppender,
		hasBlockAppender,
		setBlockAppenderPreview,
		treeGridElementRef,
		rootClientId,
	} = useListViewContext();

	// Whether the row gets a + that adds a block inside it. The block must
	// take inner blocks and allow inserting them, and the List View can leave
	// out blocks by name, as the Navigation block does for its links. Should
	// be kept in sync with the List View appender's own check.
	const canAppend = useSelect(
		( select ) => {
			if ( ! BlockAppender ) {
				return false;
			}
			const {
				canEditBlock: _canEditBlock,
				getBlockListSettings,
				getBlockName,
				getTemplateLock,
				isZoomOut,
			} = unlock( select( blockEditorStore ) );
			const templateLock = getTemplateLock( clientId );
			const _blockName = getBlockName( clientId );
			return (
				_canEditBlock( clientId ) &&
				!! getBlockListSettings( clientId ) &&
				( ! hasBlockAppender ||
					( !! _blockName && hasBlockAppender( _blockName ) ) ) &&
				! ( !! templateLock && templateLock !== 'contentOnly' ) &&
				! isZoomOut()
			);
		},
		[ clientId, BlockAppender, hasBlockAppender ]
	);
	const isMatch = useShortcutEventMatch();

	// Determine which blocks to update:
	// If the current (focused) block is part of the block selection, use the whole selection.
	// If the focused block is not part of the block selection, only update the focused block.
	function getBlocksToUpdate() {
		const selectedBlockClientIds = getSelectedBlockClientIds();
		const isUpdatingSelectedBlocks =
			selectedBlockClientIds.includes( clientId );
		const firstBlockClientId = isUpdatingSelectedBlocks
			? selectedBlockClientIds[ 0 ]
			: clientId;
		const firstBlockRootClientId =
			getBlockRootClientId( firstBlockClientId );

		const blocksToUpdate = isUpdatingSelectedBlocks
			? selectedBlockClientIds
			: [ clientId ];

		return {
			blocksToUpdate,
			firstBlockClientId,
			firstBlockRootClientId,
			selectedBlockClientIds,
		};
	}

	async function onKeyDown( event: KeyboardEvent< HTMLTableRowElement > ) {
		if ( event.defaultPrevented ) {
			return;
		}

		// Do not handle events if it comes from modals;
		// retain the default behavior for these keys.
		// Key events target elements.
		if ( ( event.target as Element ).closest( '[role=dialog]' ) ) {
			return;
		}

		if ( editedSection && isMatch( 'core/block-editor/unselect', event ) ) {
			event.stopPropagation();
			event.preventDefault();
			stopEditingContentOnlySection();
			return;
		}

		const isDeleteKey = [ BACKSPACE, DELETE ].includes( event.keyCode );

		// If multiple blocks are selected, deselect all blocks when the user
		// presses the escape key.
		if (
			isMatch( 'core/block-editor/unselect', event ) &&
			selectedClientIds.length > 0
		) {
			event.stopPropagation();
			event.preventDefault();
			selectBlock( event, undefined );
		} else if (
			isDeleteKey ||
			isMatch( 'core/block-editor/remove', event )
		) {
			const {
				blocksToUpdate: blocksToDelete,
				firstBlockClientId,
				firstBlockRootClientId,
				selectedBlockClientIds,
			} = getBlocksToUpdate();

			// Don't update the selection if the blocks cannot be deleted.
			if ( ! canRemoveBlocks( blocksToDelete ) ) {
				return;
			}

			let blockToFocus =
				getPreviousBlockClientId( firstBlockClientId ) ??
				// If the previous block is not found (when the first block is deleted),
				// fallback to focus the parent block.
				firstBlockRootClientId;

			removeBlocks( blocksToDelete, false );

			// Update the selection if the original selection has been removed.
			const shouldUpdateSelection =
				selectedBlockClientIds.length > 0 &&
				getSelectedBlockClientIds().length === 0;

			// If there's no previous block nor parent block, focus the first block.
			if ( ! blockToFocus ) {
				blockToFocus = getBlockOrder()[ 0 ];
			}

			updateFocusAndSelection( blockToFocus, shouldUpdateSelection );
		} else if ( isMatch( 'core/block-editor/paste-styles', event ) ) {
			event.preventDefault();

			const { blocksToUpdate } = getBlocksToUpdate();
			// The blocks to update exist.
			const blocks = getBlocksByClientId( blocksToUpdate ) as TreeBlock[];

			pasteStyles( blocks );
		} else if ( isMatch( 'core/block-editor/duplicate', event ) ) {
			event.preventDefault();

			const { blocksToUpdate, firstBlockRootClientId } =
				getBlocksToUpdate();

			const canDuplicate = getBlocksByClientId( blocksToUpdate ).every(
				( blockToUpdate ) => {
					return (
						!! blockToUpdate &&
						hasBlockSupport(
							blockToUpdate.name,
							'multiple',
							true
						) &&
						canInsertBlockType(
							blockToUpdate.name,
							firstBlockRootClientId
						)
					);
				}
			);

			if ( canDuplicate ) {
				const updatedBlocks = await duplicateBlocks(
					blocksToUpdate,
					false
				);

				if ( updatedBlocks?.length ) {
					// If blocks have been duplicated, focus the first duplicated block.
					updateFocusAndSelection( updatedBlocks[ 0 ], false );
				}
			}
		} else if ( isMatch( 'core/block-editor/insert-before', event ) ) {
			event.preventDefault();

			const { blocksToUpdate } = getBlocksToUpdate();
			await insertBeforeBlock( blocksToUpdate[ 0 ] );
			const newlySelectedBlocks = getSelectedBlockClientIds();

			// Focus the first block of the newly inserted blocks, to keep focus within the list view.
			updateFocusAndSelection( newlySelectedBlocks[ 0 ], false );
		} else if ( isMatch( 'core/block-editor/insert-after', event ) ) {
			event.preventDefault();

			const { blocksToUpdate } = getBlocksToUpdate();
			await insertAfterBlock( blocksToUpdate.at( -1 ) );
			const newlySelectedBlocks = getSelectedBlockClientIds();

			// Focus the first block of the newly inserted blocks, to keep focus within the list view.
			updateFocusAndSelection( newlySelectedBlocks[ 0 ], false );
		} else if ( isMatch( 'core/block-editor/select-all', event ) ) {
			event.preventDefault();

			const { firstBlockRootClientId, selectedBlockClientIds } =
				getBlocksToUpdate();
			const blockClientIds = getBlockOrder( firstBlockRootClientId );
			if ( ! blockClientIds.length ) {
				return;
			}

			// If we have selected all sibling nested blocks, try selecting up a level.
			// This is a similar implementation to that used by `useSelectAll`.
			// `isShallowEqual` is used for the list view instead of a length check,
			// as the array of siblings of the currently focused block may be a different
			// set of blocks from the current block selection if the user is focused
			// on a different part of the list view from the block selection.
			if ( isShallowEqual( selectedBlockClientIds, blockClientIds ) ) {
				// Only select up a level if the first block is not the root block.
				// This ensures that the block selection can't break out of the root block
				// used by the list view, if the list view is only showing a partial hierarchy.
				if (
					firstBlockRootClientId &&
					firstBlockRootClientId !== rootClientId
				) {
					updateFocusAndSelection( firstBlockRootClientId, true );
					return;
				}
			}

			// Select all while passing `null` to skip focusing to the editor canvas,
			// and retain focus within the list view.
			multiSelect(
				blockClientIds[ 0 ],
				blockClientIds[ blockClientIds.length - 1 ],
				null
			);
		} else if ( isMatch( 'core/block-editor/collapse-list-view', event ) ) {
			event.preventDefault();
			const { firstBlockClientId } = getBlocksToUpdate();
			const blockParents = getBlockParents( firstBlockClientId, false );
			// Collapse all blocks and expand the block's parents.
			updateExpansion( { type: 'replace', clientIds: blockParents } );
		} else if ( isMatch( 'core/block-editor/group', event ) ) {
			const { blocksToUpdate } = getBlocksToUpdate();
			if ( blocksToUpdate.length > 1 && isGroupable( blocksToUpdate ) ) {
				event.preventDefault();
				// The blocks to update exist.
				const blocks = getBlocksByClientId(
					blocksToUpdate
				) as TreeBlock[];
				const groupingBlockName = getGroupingBlockName();
				const newBlocks = groupBlocks(
					blocks,
					// `isGroupable` requires a grouping block.
					groupingBlockName!
				);
				replaceBlocks( blocksToUpdate, newBlocks );
				speak( __( 'Selected blocks are grouped.' ) );
				const newlySelectedBlocks = getSelectedBlockClientIds();
				// Focus the first block of the newly inserted blocks, to keep focus within the list view.
				updateFocusAndSelection( newlySelectedBlocks[ 0 ], false );
			}
		} else if (
			isMatch( 'core/block-editor/toggle-block-visibility', event )
		) {
			if ( blockVisibilitySetting === false ) {
				return;
			}
			event.preventDefault();
			const { blocksToUpdate } = getBlocksToUpdate();
			// The blocks to update exist.
			const blocks = getBlocksByClientId( blocksToUpdate ) as TreeBlock[];
			const supportsBlockVisibility = blocks.every( ( _block ) =>
				hasBlockSupport( _block.name, 'visibility', true )
			);

			if ( ! supportsBlockVisibility ) {
				return;
			}

			// Don't allow visibility toggle for blocks that
			// are not in the default editing mode.
			if (
				blocksToUpdate.some(
					( id ) => getBlockEditingMode( id ) !== 'default'
				)
			) {
				return;
			}

			// Open the visibility breakpoints modal.
			showViewportModal( blocksToUpdate );
		} else if ( isMatch( 'core/block-editor/rename', event ) ) {
			const { blocksToUpdate } = getBlocksToUpdate();
			const isContentOnly =
				getBlockEditingMode( blocksToUpdate[ 0 ] ) === 'contentOnly';
			if ( blocksToUpdate.length === 1 && canRename && ! isContentOnly ) {
				event.preventDefault();
				setIsRenameModalOpen( true );
			}
		}
	}

	const onMouseEnter = useCallback( () => {
		setIsHovered( true );
		setHasSettingsMenu( true );
		debouncedToggleBlockHighlight( clientId, true );
	}, [ clientId, setIsHovered, debouncedToggleBlockHighlight ] );
	const onMouseLeave = useCallback( () => {
		setIsHovered( false );
		debouncedToggleBlockHighlight( clientId, false );
	}, [ clientId, setIsHovered, debouncedToggleBlockHighlight ] );

	const selectEditorBlock = useCallback(
		( event: MouseEvent | KeyboardEvent ) => {
			// For keyboard activation (Enter/Space on a link), transfer focus
			// to the canvas at the default initial position (start of the first
			// field). For mouse clicks, keep focus in the list view so that
			// subsequent keyboard operations (arrow navigation, copy/paste)
			// still work.
			const isKeyboardActivation = event?.detail === 0;
			selectBlock( event, clientId, isKeyboardActivation ? 0 : null );
			event.preventDefault();
		},
		[ clientId, selectBlock ]
	);

	const updateFocusAndSelection = useCallback(
		( focusClientId: string, shouldSelectBlock: boolean ) => {
			if ( shouldSelectBlock ) {
				selectBlock( undefined, focusClientId, null, null );
			}

			focusListItem( focusClientId, treeGridElementRef?.current );
		},
		[ selectBlock, treeGridElementRef ]
	);

	const toggleExpanded = useCallback(
		( event: MouseEvent ) => {
			// Prevent shift+click from opening link in a new window when toggling.
			event.preventDefault();
			event.stopPropagation();
			if ( isExpanded === undefined ) {
				return;
			}
			updateExpansion( {
				type: isExpanded ? 'collapse' : 'expand',
				clientIds: [ clientId ],
			} );
		},
		[ clientId, updateExpansion, isExpanded ]
	);

	// Allow right-clicking an item in the List View to open up the block settings dropdown.
	const onContextMenu = useCallback(
		( event: MouseEvent ) => {
			const { ownerDocument } = rowRef.current || {};
			if ( ! ownerDocument || ! ownerDocument.hasFocus() ) {
				return;
			}

			if ( showBlockActions && allowRightClickOverrides ) {
				flushSync( () => setHasSettingsMenu( true ) );
				settingsToggleRef.current?.click();
				// Ensure the position of the settings dropdown is at the cursor.
				setSettingsAnchorRect(
					new window.DOMRect( event.clientX, event.clientY, 0, 0 )
				);
				event.preventDefault();
			}
		},
		[ allowRightClickOverrides, showBlockActions ]
	);

	const onMouseDown = useCallback(
		( event: MouseEvent ) => {
			// Prevent right-click from focusing the block,
			// because focus will be handled when opening the block settings dropdown.
			if ( allowRightClickOverrides && event.button === 2 ) {
				event.preventDefault();
			}
		},
		[ allowRightClickOverrides ]
	);

	const settingsPopoverAnchor = useMemo( () => {
		const { ownerDocument } = rowRef?.current || {};

		// If no custom position is set, the settings dropdown will be anchored to the
		// DropdownMenu toggle button.
		if ( ! settingsAnchorRect || ! ownerDocument ) {
			return undefined;
		}

		// Position the settings dropdown at the cursor when right-clicking a block.
		return {
			ownerDocument,
			getBoundingClientRect() {
				return settingsAnchorRect;
			},
		};
	}, [ settingsAnchorRect ] );

	const clearSettingsAnchorRect = useCallback( () => {
		// Clear the custom position for the settings dropdown so that it is restored back
		// to being anchored to the DropdownMenu toggle button.
		setSettingsAnchorRect( undefined );
	}, [ setSettingsAnchorRect ] );

	// Pass in a ref to the row, so that it can be scrolled
	// into view when selected.
	useListViewScrollIntoView( {
		isSelected,
		rowItemRef: rowRef,
		selectedClientIds,
	} );

	// The space where the +'s new block will go is open while the + is
	// hovered or has focus. The listeners are native: a popover the + opens,
	// such as its inserter, is inside the cell in React's tree but not in the
	// DOM, and focus that comes back to the + as the link UI closes happens
	// during a commit, when React does not dispatch events.
	useEffect( () => {
		const cell = rowRef.current?.querySelector< HTMLElement >(
			'.block-editor-list-view-block__appender-cell'
		);
		if ( ! cell || ! setBlockAppenderPreview ) {
			return;
		}
		const { ownerDocument } = cell;
		const { defaultView } = ownerDocument;
		let reopenTimeout: ReturnType< typeof setTimeout > | undefined;
		const show = () => setBlockAppenderPreview( { clientId } );
		const hide = () =>
			setBlockAppenderPreview( ( current ) =>
				current.clientId === clientId ? { clientId: null } : current
			);
		const onCellMouseLeave = () => {
			if ( ! cell.contains( ownerDocument.activeElement ) ) {
				hide();
			}
		};
		const onFocusOut = ( event: FocusEvent ) => {
			if ( cell.contains( event.relatedTarget as Node | null ) ) {
				return;
			}
			defaultView?.clearTimeout( reopenTimeout );
			if ( ! cell.matches( ':hover' ) ) {
				hide();
			}
		};
		// The new block takes the space's place. A block added directly
		// leaves focus on the +, which then opens the space again for the
		// next one, unless focus moves on first, as to the link UI.
		const onClick = () => {
			setBlockAppenderPreview( { clientId: null, isInstant: true } );
			defaultView?.clearTimeout( reopenTimeout );
			reopenTimeout = defaultView?.setTimeout( () => {
				if ( cell.contains( ownerDocument.activeElement ) ) {
					show();
				}
			}, 250 );
		};
		cell.addEventListener( 'mouseenter', show );
		cell.addEventListener( 'mouseleave', onCellMouseLeave );
		cell.addEventListener( 'focusin', show );
		cell.addEventListener( 'focusout', onFocusOut );
		cell.addEventListener( 'click', onClick );
		return () => {
			defaultView?.clearTimeout( reopenTimeout );
			cell.removeEventListener( 'mouseenter', show );
			cell.removeEventListener( 'mouseleave', onCellMouseLeave );
			cell.removeEventListener( 'focusin', show );
			cell.removeEventListener( 'focusout', onFocusOut );
			cell.removeEventListener( 'click', onClick );
		};
	}, [ clientId, canAppend, isDisabled, setBlockAppenderPreview ] );

	// When switching between rendering modes (such as template preview and content only),
	// it is possible for a block to temporarily be unavailable. In this case, we should not
	// render the leaf, to avoid errors further down the tree.
	if ( ! blockName ) {
		return null;
	}

	const blockPositionDescription = getBlockPositionDescription(
		position,
		siblingBlockCount,
		level
	);

	const blockPropertiesDescription = getBlockPropertiesDescription(
		positionLabel,
		isLocked
	);

	// Determine label based on where block is hidden (not when/current viewport)
	const blockVisibilityDescription = getBlockVisibilityLabel(
		blockVisibility,
		viewportSettings
	);

	const hasSiblings = siblingBlockCount > 0;
	const canShowBlockActions = showBlockActions && ! isDisabled;
	const hasRenderedMovers = showBlockMovers && hasSiblings && ! isDisabled;
	const moverCellClassName = clsx(
		'block-editor-list-view-block__mover-cell',
		{ 'is-visible': isHovered || isSelected }
	);

	const listViewBlockSettingsClassName = clsx(
		'block-editor-list-view-block__menu-cell',
		{ 'is-visible': isHovered || isFirstSelectedBlock }
	);

	const hasRenderedAppender = canAppend && ! isDisabled;

	let colSpan;
	if ( hasRenderedMovers ) {
		colSpan = 2;
	} else if ( ! canShowBlockActions ) {
		colSpan = 3;
	}
	// Rows without a + span its column, so the columns after it line up.
	if ( BlockAppender && ! hasRenderedAppender ) {
		colSpan = ( colSpan ?? 1 ) + 1;
	}

	const classes = clsx( {
		'is-selected': isSelected,
		'is-first-selected': isFirstSelectedBlock,
		'is-last-selected': isLastSelectedBlock,
		'is-branch-selected': isBranchSelected,
		'is-synced-branch': isSyncedBranch,
		'is-dragging': isDragged,
		'has-single-cell': ! showBlockActions,
		'is-synced': isSynced,
		// @ts-expect-error Bug: `canMoveBlock` is the selector, so it is always truthy.
		'is-draggable': canMoveBlock && ! isDisabled,
		'is-displacement-normal': displacement === 'normal',
		'is-displacement-up': displacement === 'up',
		'is-displacement-down': displacement === 'down',
		'is-after-dragged-blocks': isAfterDraggedBlocks,
		'is-nesting': isNesting,
		'is-disabled': isDisabled,
	} );

	// Only include all selected blocks if the currently clicked on block
	// is one of the selected blocks. This ensures that if a user attempts
	// to alter a block that isn't part of the selection, they're still able
	// to do so.
	const dropdownClientIds = selectedClientIds.includes( clientId )
		? selectedClientIds
		: [ clientId ];

	const getListViewBlockTabIndex = ( rovingTabIndex?: number ) => {
		if ( isDisabled ) {
			return -1;
		}

		// Detect if there is a block in the canvas currently being edited and multi-selection is not happening.
		if ( isSelected && selectedClientIds.length === 1 ) {
			return 0;
		}

		return rovingTabIndex;
	};

	return (
		<ListViewLeaf
			className={ classes }
			isDragged={ isDragged }
			onKeyDown={ onKeyDown }
			onMouseEnter={ isDisabled ? undefined : onMouseEnter }
			onMouseLeave={ isDisabled ? undefined : onMouseLeave }
			onFocus={ isDisabled ? undefined : onMouseEnter }
			onBlur={ isDisabled ? undefined : onMouseLeave }
			level={ level }
			position={ position }
			rowCount={ rowCount }
			path={ path }
			id={ `list-view-${ listViewInstanceId }-block-${ clientId }` }
			data-block={ clientId }
			// @ts-expect-error Bug: `canEditBlock` is the selector, so it is always truthy.
			data-expanded={ canEditBlock ? isExpanded : undefined }
			ref={ rowRef }
		>
			<TreeGridCell
				className="block-editor-list-view-block__contents-cell"
				colSpan={ colSpan }
				ref={ cellRef }
				aria-selected={ !! isSelected }
			>
				{ ( { ref, tabIndex, onFocus } ) => (
					<div className="block-editor-list-view-block__contents-container">
						<ListViewBlockContents
							clientId={ clientId }
							onClick={ selectEditorBlock }
							onContextMenu={
								isDisabled ? undefined : onContextMenu
							}
							onMouseDown={ onMouseDown }
							onToggleExpanded={
								isDisabled ? undefined : toggleExpanded
							}
							ref={ ref }
							tabIndex={ getListViewBlockTabIndex( tabIndex ) }
							onFocus={ onFocus }
							// @ts-expect-error Bug: `canEditBlock` is the selector, so it is always truthy.
							isExpanded={ canEditBlock ? isExpanded : undefined }
							isSelected={ isSelected }
							selectedClientIds={ selectedClientIds }
							ariaDescribedBy={ descriptionId }
							visibilityLabel={ blockVisibilityDescription }
							isDisabled={ isDisabled }
						/>
						<AriaReferencedText id={ descriptionId }>
							{ [
								blockPositionDescription,
								blockPropertiesDescription,
								blockVisibilityDescription,
							]
								.filter( Boolean )
								.join( ' ' ) }
						</AriaReferencedText>
					</div>
				) }
			</TreeGridCell>
			{ hasRenderedMovers && (
				<>
					<TreeGridCell
						className={ moverCellClassName }
						withoutGridItem
					>
						<TreeGridItem>
							{ ( {
								ref,
								tabIndex,
								onFocus,
							}: TreeGridItemRenderProps ) => (
								<BlockMoverUpButton
									orientation="vertical"
									clientIds={ [ clientId ] }
									ref={ ref }
									tabIndex={ tabIndex }
									onFocus={ onFocus }
								/>
							) }
						</TreeGridItem>
						<TreeGridItem>
							{ ( {
								ref,
								tabIndex,
								onFocus,
							}: TreeGridItemRenderProps ) => (
								<BlockMoverDownButton
									orientation="vertical"
									clientIds={ [ clientId ] }
									ref={ ref }
									tabIndex={ tabIndex }
									onFocus={ onFocus }
								/>
							) }
						</TreeGridItem>
					</TreeGridCell>
				</>
			) }

			{ hasRenderedAppender && BlockAppender && (
				<TreeGridCell
					className="block-editor-list-view-block__appender-cell"
					aria-selected={ !! isSelected }
				>
					{ ( { ref, tabIndex, onFocus } ) => (
						<BlockAppender
							clientId={ clientId }
							ref={ ref }
							tabIndex={ tabIndex }
							onFocus={ onFocus }
							updateExpansion={ updateExpansion }
							setInsertedBlockClientId={
								setInsertedBlockClientId
							}
						/>
					) }
				</TreeGridCell>
			) }
			{ canShowBlockActions && BlockSettingsMenu && (
				<TreeGridCell
					className={ listViewBlockSettingsClassName }
					aria-selected={ !! isSelected }
					ref={ settingsToggleRef }
				>
					{ ( { ref, tabIndex, onFocus } ) =>
						hasSettingsMenu || isFirstSelectedBlock ? (
							<BlockSettingsMenu
								clientId={ clientId }
								clientIds={ dropdownClientIds }
								icon={ moreVertical }
								label={ __( 'Options' ) }
								popoverProps={ {
									anchor: settingsPopoverAnchor, // Used to position the settings at the cursor on right-click.
								} }
								toggleProps={ {
									ref,
									className:
										'block-editor-list-view-block__menu',
									tabIndex,
									onClick: clearSettingsAnchorRect,
									onFocus,
									size: 'small',
								} }
								disableOpenOnArrowDown
								updateExpansion={ updateExpansion }
								setInsertedBlockClientId={
									setInsertedBlockClientId
								}
								__experimentalSelectBlock={
									updateFocusAndSelection
								}
								isContentOnlyListView={
									!! rootClientId &&
									getBlockEditingMode( rootClientId ) ===
										'contentOnly'
								}
							/>
						) : (
							<></>
						)
					}
				</TreeGridCell>
			) }
			{ isRenameModalOpen && (
				<BlockRenameModal
					clientId={ clientId }
					onClose={ () => setIsRenameModalOpen( false ) }
				/>
			) }
		</ListViewLeaf>
	);
}

export default memo( ListViewBlock );
