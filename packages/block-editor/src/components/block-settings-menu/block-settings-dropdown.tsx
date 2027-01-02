import clsx from 'clsx';
import {
	getBlockType,
	serialize,
	store as blocksStore,
} from '@wordpress/blocks';
import { Button as WCButton } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { chevronDown, chevronUp, moreVertical } from '@wordpress/icons';
import { useCallback, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { isShallowEqual } from '@wordpress/is-shallow-equal';
import { store as keyboardShortcutsStore } from '@wordpress/keyboard-shortcuts';
import {
	pipe,
	useCopyToClipboard,
	useMergeRefs,
	useRefEffect,
} from '@wordpress/compose';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import type { Block } from '@wordpress/blocks';
import BlockActions from '../block-actions';
import BlockLockModal from '../block-lock/modal';
import { BlockRenameModal } from '../block-rename';
import NoteIconSlotFill from '../../components/collab/note-icon-slot';
import BlockHTMLConvertButton from './block-html-convert-button';
import __unstableBlockSettingsMenuFirstItem from './block-settings-menu-first-item';
import BlockSettingsMenuControls from '../block-settings-menu-controls';
import BlockParentSelectorMenuItem from './block-parent-selector-menu-item';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import { useNotifyCopy } from '../../utils/use-notify-copy';
import { toMenuParts, useLegacyItemsNavigation } from './menu-parts';
import { OpenDialogContext, type BlockDialogName } from './open-dialog-context';
import type { BlockSettingsDropdownProps, CopyMenuItemProps } from './types';

function CopyMenuItem( {
	clientIds,
	onCopy,
	label,
	shortcut,
	eventType = 'copy',
	__experimentalUpdateSelection: updateSelection = false,
}: CopyMenuItemProps ) {
	const { getBlocksByClientId } = useSelect( blockEditorStore );
	const { removeBlocks } = useDispatch( blockEditorStore );
	const notifyCopy = useNotifyCopy();
	const ref = useCopyToClipboard(
		// The copied blocks exist.
		() => serialize( getBlocksByClientId( clientIds ) as Block[] ),
		() => {
			switch ( eventType ) {
				case 'copy':
				case 'copyStyles':
					// Copy items always come with a copy handler.
					onCopy!();
					notifyCopy( eventType, clientIds );
					break;
				case 'cut':
					notifyCopy( eventType, clientIds );
					removeBlocks( clientIds, updateSelection );
					break;
				default:
					break;
			}
		}
	);
	const copyMenuItemLabel = label ? label : __( 'Copy' );
	return (
		<Menu.Item ref={ ref } closeOnClick={ false } shortcut={ shortcut }>
			<Menu.ItemLabel>{ copyMenuItemLabel }</Menu.ItemLabel>
		</Menu.Item>
	);
}

export function BlockSettingsDropdown( {
	clientIds,
	children,
	__experimentalSelectBlock,
	isContentOnlyListView,
	icon = moreVertical,
	label = __( 'Options' ),
	className,
	open,
	onToggle,
	popoverProps,
	toggleProps,
	disableOpenOnArrowDown,
}: BlockSettingsDropdownProps ) {
	// Get the client id of the current block for this menu, if one is set.
	const count = clientIds.length;
	const firstBlockClientId = clientIds[ 0 ];
	const [ isOpenState, setIsOpenState ] = useState( false );
	const [ dialog, setDialog ] = useState< {
		name: BlockDialogName;
		clientId: string;
	} | null >( null );
	const triggerRef = useRef< HTMLButtonElement >( null );
	const isClosingRef = useRef( false );
	const popupRef = useRef< HTMLDivElement >( null );
	const focusedBeforeOpenRef = useRef< HTMLElement | null >( null );
	const mergedPopupRef = useMergeRefs( [
		popupRef,
		useLegacyItemsNavigation(),
		useRefEffect( ( popup: HTMLElement ) => {
			const { activeElement } = popup.ownerDocument;
			// In the iframed canvas, the focus is on an element of its document.
			const focusedElement =
				activeElement instanceof window.HTMLIFrameElement
					? activeElement.contentDocument?.activeElement
					: activeElement;
			focusedBeforeOpenRef.current =
				( focusedElement as HTMLElement | null | undefined ) ?? null;
		}, [] ),
	] );
	const isOpen = open ?? isOpenState;
	const setIsOpen = ( nextOpen: boolean ) => {
		isClosingRef.current = ! nextOpen;
		setIsOpenState( nextOpen );
		onToggle?.( nextOpen );
	};
	const onClose = () => setIsOpen( false );
	// The menu opened with a right-click has no trigger.
	const getReturnElement = () =>
		triggerRef.current ?? focusedBeforeOpenRef.current;
	// Leaves the focus alone if it has already moved out of the menu, such as to
	// a dialog or a new block.
	const getFinalFocus = () => {
		const { activeElement, body } = document;
		return activeElement === body ||
			popupRef.current?.contains( activeElement )
			? getReturnElement()
			: false;
	};
	const openDialog = useCallback(
		( name: BlockDialogName, dialogClientId: string ) =>
			setDialog( { name, clientId: dialogClientId } ),
		[]
	);
	const closeDialog = () => setDialog( null );
	const { as: Toggle = WCButton, ...restToggleProps } = toggleProps ?? {};

	const {
		firstParentClientId,
		parentBlockType,
		previousBlockClientId,
		selectedBlockClientIds,
		isContentOnly,
		isZoomOut,
		canEdit,
		canMove,
		isFirst,
		isLast,
	} = useSelect(
		( select ) => {
			const {
				getBlockName,
				getBlockRootClientId,
				getPreviousBlockClientId,
				getSelectedBlockClientIds,
				getBlockAttributes,
				getBlockEditingMode,
				isZoomOut: _isZoomOut,
				canEditBlock,
				canMoveBlocks,
				getBlockIndex,
				getBlockCount,
			} = unlock( select( blockEditorStore ) );

			const { getActiveBlockVariation } = select( blocksStore );

			const _firstParentClientId =
				getBlockRootClientId( firstBlockClientId );
			const parentBlockName =
				_firstParentClientId && getBlockName( _firstParentClientId );

			return {
				firstParentClientId: _firstParentClientId,
				parentBlockType:
					_firstParentClientId &&
					( getActiveBlockVariation(
						parentBlockName,
						getBlockAttributes( _firstParentClientId )
					) ||
						getBlockType( parentBlockName ) ),
				previousBlockClientId:
					getPreviousBlockClientId( firstBlockClientId ),
				selectedBlockClientIds: getSelectedBlockClientIds(),
				isContentOnly:
					getBlockEditingMode( firstBlockClientId ) === 'contentOnly',
				isZoomOut: _isZoomOut(),
				canEdit: canEditBlock( firstBlockClientId ),
				canMove: canMoveBlocks( clientIds ),
				isFirst: getBlockIndex( firstBlockClientId ) === 0,
				isLast:
					getBlockIndex( firstBlockClientId ) ===
					getBlockCount( _firstParentClientId ) - 1,
			};
		},
		[ firstBlockClientId, clientIds ]
	);

	const { getBlockOrder, getSelectedBlockClientIds } =
		useSelect( blockEditorStore );

	// The menu returns the focus once its popup is removed. A dialog an item
	// opens mounts before that, and would later return the focus to the removed
	// item. A click reaches the popup after the item has handled it, and before
	// the dialog mounts.
	const onPopupClick = () => {
		if ( ! isClosingRef.current ) {
			return;
		}
		// Focusing a block selects it, which would undo the selection an item made,
		// such as of the block it added.
		if (
			triggerRef.current ||
			isShallowEqual( clientIds, getSelectedBlockClientIds() )
		) {
			getReturnElement()?.focus( { preventScroll: true } );
		}
	};

	const { moveBlocksDown, moveBlocksUp } = useDispatch( blockEditorStore );

	const shortcuts = useSelect( ( select ) => {
		const { getKeyboardShortcut } = select( keyboardShortcutsStore );
		const getShortcut = ( name: string ) =>
			getKeyboardShortcut( name ) ?? undefined;
		return {
			copy: getShortcut( 'core/block-editor/copy' ),
			cut: getShortcut( 'core/block-editor/cut' ),
			duplicate: getShortcut( 'core/block-editor/duplicate' ),
			remove: getShortcut( 'core/block-editor/remove' ),
			insertAfter: getShortcut( 'core/block-editor/insert-after' ),
			insertBefore: getShortcut( 'core/block-editor/insert-before' ),
		};
	}, [] );
	const hasSelectedBlocks = selectedBlockClientIds.length > 0;

	async function updateSelectionAfterDuplicate(
		clientIdsPromise: Promise< string[] | undefined >
	) {
		if ( ! __experimentalSelectBlock ) {
			return;
		}

		const ids = await clientIdsPromise;
		if ( ids && ids[ 0 ] ) {
			__experimentalSelectBlock( ids[ 0 ], false );
		}
	}

	function updateSelectionAfterRemove() {
		if ( ! __experimentalSelectBlock ) {
			return;
		}

		let blockToFocus = previousBlockClientId || firstParentClientId;

		// Focus the first block if there's no previous block nor parent block.
		if ( ! blockToFocus ) {
			blockToFocus = getBlockOrder()[ 0 ];
		}

		// Only update the selection if the original selection is removed.
		const shouldUpdateSelection =
			hasSelectedBlocks && getSelectedBlockClientIds().length === 0;

		__experimentalSelectBlock( blockToFocus, shouldUpdateSelection );
	}

	// This can occur when the selected block (the parent)
	// displays child blocks within a List View.
	const parentBlockIsSelected =
		selectedBlockClientIds?.includes( firstParentClientId );

	const shouldShowBlockParentMenuItem =
		! parentBlockIsSelected && !! firstParentClientId;

	return (
		<>
			<BlockActions
				clientIds={ clientIds }
				__experimentalUpdateSelection={ ! __experimentalSelectBlock }
			>
				{ ( {
					canCopyStyles,
					canDuplicate,
					canInsertBlock,
					canRemove,
					onDuplicate,
					onInsertAfter,
					onInsertBefore,
					onRemove,
					onCopy,
					onPasteStyles,
				} ) => {
					// It is possible that some plugins register fills for this menu
					// even if Core doesn't render anything in the block settings menu.
					// in which case, we may want to render the menu anyway.
					// That said for now, we can start more conservative.
					const isEmpty =
						! canRemove &&
						! canDuplicate &&
						! canInsertBlock &&
						isContentOnly;

					if ( isEmpty ) {
						return null;
					}

					return (
						<Menu.Root
							modal={ false }
							open={ isOpen }
							onOpenChange={ setIsOpen }
						>
							<div
								className={ clsx(
									'block-editor-block-settings-menu',
									className
								) }
							>
								<Menu.Trigger
									ref={ triggerRef }
									disabled={ toggleProps?.disabled }
									onKeyDown={ ( event ) => {
										// The List View moves between rows
										// with the arrow keys.
										if (
											disableOpenOnArrowDown &&
											( event.key === 'ArrowDown' ||
												event.key === 'ArrowUp' )
										) {
											event.preventBaseUIHandler();
										}
									} }
									render={
										<Toggle
											{ ...restToggleProps }
											className={ clsx(
												'components-dropdown-menu__toggle',
												restToggleProps.className
											) }
											icon={ icon }
											label={ label }
											size={ restToggleProps.size }
										/>
									}
								/>
							</div>
							<Menu.Popup
								ref={ mergedPopupRef }
								finalFocus={ getFinalFocus }
								onClick={ onPopupClick }
								aria-label={ label }
								className={ clsx(
									'block-editor-block-settings-menu__popover',
									popoverProps?.className
								) }
								positioner={
									<Menu.Positioner
										anchor={ popoverProps?.anchor }
										side="bottom"
									/>
								}
							>
								<Menu.Group>
									<__unstableBlockSettingsMenuFirstItem.Slot
										fillProps={ { onClose } }
									>
										{ ( fills ) => toMenuParts( fills ) }
									</__unstableBlockSettingsMenuFirstItem.Slot>
									{ shouldShowBlockParentMenuItem && (
										<BlockParentSelectorMenuItem
											parentClientId={
												firstParentClientId
											}
											parentBlockType={ parentBlockType }
										/>
									) }
									{ canMove && isContentOnlyListView && (
										<>
											<Menu.Item
												prefix={
													<Menu.PrefixIcon
														icon={ chevronUp }
													/>
												}
												disabled={ isFirst }
												onClick={ () => {
													moveBlocksUp(
														clientIds,
														firstParentClientId
													);
												} }
											>
												<Menu.ItemLabel>
													{ __( 'Move up' ) }
												</Menu.ItemLabel>
											</Menu.Item>
											<Menu.Item
												prefix={
													<Menu.PrefixIcon
														icon={ chevronDown }
													/>
												}
												disabled={ isLast }
												onClick={ () => {
													moveBlocksDown(
														clientIds,
														firstParentClientId
													);
												} }
											>
												<Menu.ItemLabel>
													{ __( 'Move down' ) }
												</Menu.ItemLabel>
											</Menu.Item>
										</>
									) }
									{ canEdit && count === 1 && (
										<BlockHTMLConvertButton
											clientId={ firstBlockClientId }
										/>
									) }
									{ ! isContentOnly && (
										<CopyMenuItem
											clientIds={ clientIds }
											onCopy={ onCopy }
											shortcut={ shortcuts.copy }
										/>
									) }
									{ canRemove && ! isContentOnly && (
										<CopyMenuItem
											clientIds={ clientIds }
											label={ __( 'Cut' ) }
											eventType="cut"
											shortcut={ shortcuts.cut }
											__experimentalUpdateSelection={
												! __experimentalSelectBlock
											}
										/>
									) }
									{ canDuplicate && (
										<Menu.Item
											onClick={ pipe(
												onDuplicate,
												updateSelectionAfterDuplicate
											) }
											shortcut={ shortcuts.duplicate }
										>
											<Menu.ItemLabel>
												{ __( 'Duplicate' ) }
											</Menu.ItemLabel>
										</Menu.Item>
									) }
									{ canInsertBlock && ! isZoomOut && (
										<>
											<Menu.Item
												onClick={ onInsertBefore }
												shortcut={
													shortcuts.insertBefore
												}
											>
												<Menu.ItemLabel>
													{ __( 'Add before' ) }
												</Menu.ItemLabel>
											</Menu.Item>
											<Menu.Item
												onClick={ onInsertAfter }
												shortcut={
													shortcuts.insertAfter
												}
											>
												<Menu.ItemLabel>
													{ __( 'Add after' ) }
												</Menu.ItemLabel>
											</Menu.Item>
										</>
									) }
									{ canEdit && (
										<NoteIconSlotFill.Slot
											fillProps={ {
												clientIds,
												onClose,
											} }
										/>
									) }
								</Menu.Group>
								{ canCopyStyles && ! isContentOnly && (
									<>
										<Menu.Separator />
										<Menu.Group>
											<CopyMenuItem
												clientIds={ clientIds }
												onCopy={ onCopy }
												label={ __( 'Copy styles' ) }
												eventType="copyStyles"
											/>
											{ canEdit && (
												<Menu.Item
													closeOnClick={ false }
													onClick={ onPasteStyles }
												>
													<Menu.ItemLabel>
														{ __( 'Paste styles' ) }
													</Menu.ItemLabel>
												</Menu.Item>
											) }
										</Menu.Group>
									</>
								) }
								{ ! isContentOnly && (
									<OpenDialogContext.Provider
										value={ openDialog }
									>
										<BlockSettingsMenuControls.Slot
											fillProps={ {
												onClose,
												count,
												firstBlockClientId,
											} }
											clientIds={ clientIds }
										/>
									</OpenDialogContext.Provider>
								) }
								{ typeof children === 'function' &&
									toMenuParts( children( { onClose } ) ) }
								{ canRemove && (
									<>
										<Menu.Separator />
										<Menu.Group>
											<Menu.Item
												onClick={ pipe(
													onRemove,
													updateSelectionAfterRemove
												) }
												shortcut={ shortcuts.remove }
											>
												<Menu.ItemLabel>
													{ __( 'Delete' ) }
												</Menu.ItemLabel>
											</Menu.Item>
										</Menu.Group>
									</>
								) }
							</Menu.Popup>
						</Menu.Root>
					);
				} }
			</BlockActions>
			{ dialog?.name === 'lock' && (
				<BlockLockModal
					clientId={ dialog.clientId }
					onClose={ closeDialog }
				/>
			) }
			{ dialog?.name === 'rename' && (
				<BlockRenameModal
					clientId={ dialog.clientId }
					onClose={ closeDialog }
				/>
			) }
		</>
	);
}

export default BlockSettingsDropdown;
