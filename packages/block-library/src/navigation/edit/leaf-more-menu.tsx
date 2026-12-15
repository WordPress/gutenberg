import {
	createBlock,
	hasBlockSupport,
	store as blocksStore,
} from '@wordpress/blocks';
import {
	addSubmenu,
	chevronUp,
	chevronDown,
	moreVertical,
} from '@wordpress/icons';
import {
	Button,
	DropdownMenu,
	MenuItem,
	MenuGroup,
} from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { BlockTitle, store as blockEditorStore } from '@wordpress/block-editor';
import { DEFAULT_BLOCK } from '../constants';
import CreateSubmenuMenuGroup from '../menu-list-view/create-submenu';
import isNavigationMenuEditingEnabled from '../menu-list-view/is-enabled';
import type { AddSubmenuItemProps, LeafMoreMenuProps } from '../types';

const POPOVER_PROPS = {
	className: 'block-editor-block-settings-menu__popover',
	placement: 'bottom-start',
} as const;

const BLOCKS_THAT_CAN_BE_CONVERTED_TO_SUBMENU = [
	'core/navigation-link',
	'core/navigation-submenu',
];

/**
 * The menu item that adds a link inside a Navigation item, turning a link into
 * a submenu first. It is disabled for blocks that cannot become a submenu.
 *
 * @param props
 * @param props.clientId                 The item's block.
 * @param props.onClose                  Closes the menu.
 * @param props.updateExpansion          Expands or collapses List View rows.
 * @param props.setInsertedBlockClientId Marks the new link as just inserted, which opens its Link UI.
 */
/**
 * Adds a link inside a Navigation item, turning a link into a submenu first.
 *
 * @param clientId                 The item's block.
 * @param updateExpansion          Expands or collapses List View rows.
 * @param setInsertedBlockClientId Marks the new link as just inserted, which opens its Link UI.
 * @return Whether the item cannot take a submenu link, and the function that adds one.
 */
function useAddSubmenuLink(
	clientId: string,
	updateExpansion: AddSubmenuItemProps[ 'updateExpansion' ],
	setInsertedBlockClientId: AddSubmenuItemProps[ 'setInsertedBlockClientId' ]
) {
	const { insertBlock, replaceBlock, replaceInnerBlocks } =
		useDispatch( blockEditorStore );
	const { getBlock } = useSelect( blockEditorStore );
	const isDisabled = useSelect(
		( select ) => {
			const { getBlockName, getBlockRootClientId, canInsertBlockType } =
				select( blockEditorStore );
			const blockName = getBlockName( clientId );
			return (
				! BLOCKS_THAT_CAN_BE_CONVERTED_TO_SUBMENU.includes(
					blockName!
				) ||
				( blockName === 'core/navigation-link' &&
					! canInsertBlockType(
						'core/navigation-submenu',
						getBlockRootClientId( clientId )!
					) )
			);
		},
		[ clientId ]
	);
	// With menu editing on, a link becomes a submenu from "Create submenu".
	const isReplacedByCreateSubmenu = useSelect(
		( select ) =>
			isNavigationMenuEditingEnabled() &&
			select( blockEditorStore ).getBlockName( clientId ) ===
				'core/navigation-link',
		[ clientId ]
	);

	if ( isReplacedByCreateSubmenu ) {
		return null;
	}

	function addSubmenuLink() {
		const updateSelectionOnInsert = false;
		const newLink = createBlock(
			DEFAULT_BLOCK.name,
			DEFAULT_BLOCK.attributes
		);
		const block = getBlock( clientId )!;

		if ( block.name === 'core/navigation-submenu' ) {
			insertBlock(
				newLink,
				block.innerBlocks.length,
				clientId,
				updateSelectionOnInsert
			);
		} else {
			// Convert to a submenu if the block currently isn't one.
			// The submenu keeps the link's client ID, so List View
			// keeps the item's row, and focus can return to its
			// Options button once the link UI closes.
			const newSubmenu = {
				...createBlock(
					'core/navigation-submenu',
					block.attributes,
					block.innerBlocks
				),
				clientId,
			};

			// The following must happen as two independent actions.
			// Why? Because the offcanvas editor relies on the getLastInsertedBlocksClientIds
			// selector to determine which block is "active". As the UX needs the newLink to be
			// the "active" block it must be the last block to be inserted.
			// Therefore the Submenu is first created and **then** the newLink is inserted
			// thus ensuring it is the last inserted block.
			replaceBlock( clientId, newSubmenu );

			replaceInnerBlocks(
				newSubmenu.clientId,
				[ newLink ],
				updateSelectionOnInsert
			);
		}

		// This call sets the local List View state for the "last inserted block".
		// This is required for the Nav Block to determine whether or not to display
		// the Link UI for this new block.
		setInsertedBlockClientId( newLink.clientId );
		updateExpansion( { type: 'expand', clientIds: [ clientId ] } );
	}

	return { isDisabled, addSubmenuLink };
}

/**
 * The menu item that adds a link inside a Navigation item, turning a link into
 * a submenu first. It is disabled for blocks that cannot become a submenu.
 *
 * @param props
 * @param props.clientId                 The item's block.
 * @param props.onClose                  Closes the menu.
 * @param props.updateExpansion          Expands or collapses List View rows.
 * @param props.setInsertedBlockClientId Marks the new link as just inserted, which opens its Link UI.
 */
export function AddSubmenuItem( {
	clientId,
	onClose,
	updateExpansion,
	setInsertedBlockClientId,
}: AddSubmenuItemProps ) {
	const { isDisabled, addSubmenuLink } = useAddSubmenuLink(
		clientId,
		updateExpansion,
		setInsertedBlockClientId
	);

	return (
		<MenuItem
			icon={ addSubmenu }
			disabled={ isDisabled }
			onClick={ () => {
				addSubmenuLink();
				onClose();
			} }
		>
			{ __( 'Add submenu link' ) }
		</MenuItem>
	);
}

/**
 * The button in a link or submenu's List View row that adds a link inside it,
 * as the Options menu's "Add submenu link" does. A link becomes a submenu with
 * the new link, and a submenu gets the new link at its end. Other items show
 * none.
 *
 * @param props
 * @param props.clientId                 The item's block.
 * @param props.updateExpansion          Expands or collapses List View rows.
 * @param props.setInsertedBlockClientId Marks the new link as just inserted, which opens its Link UI.
 * @param props.toggleProps              The List View row's props for the button.
 */
export function AddSubmenuButton( {
	clientId,
	updateExpansion,
	setInsertedBlockClientId,
	toggleProps,
}: Omit< AddSubmenuItemProps, 'onClose' > & {
	toggleProps: Record< string, any >;
} ) {
	const { isDisabled, addSubmenuLink } = useAddSubmenuLink(
		clientId,
		updateExpansion,
		setInsertedBlockClientId
	);
	if ( isDisabled ) {
		return null;
	}
	return (
		<Button
			{ ...toggleProps }
			className="block-editor-list-view-block__add-submenu-button"
			icon={ addSubmenu }
			label={ __( 'Add submenu link' ) }
			size="small"
			onClick={ addSubmenuLink }
		/>
	);
}

export default function LeafMoreMenu( {
	clientId,
	updateExpansion,
	setInsertedBlockClientId,
	...props
}: LeafMoreMenuProps ) {
	const {
		moveBlocksDown,
		moveBlocksUp,
		removeBlocks,
		duplicateBlocks,
		insertBeforeBlock,
		insertAfterBlock,
	} = useDispatch( blockEditorStore );

	const removeLabel = sprintf(
		/* translators: %s: block name */
		__( 'Remove %s' ),
		BlockTitle( { clientId, maximumLength: 25 } )!
	);

	const { rootClientId, canDuplicate, canInsertBlock, isFirst, isLast } =
		useSelect(
			( select ) => {
				const {
					getBlockRootClientId,
					getBlockName,
					canInsertBlockType,
					getBlockListSettings,
					getBlockIndex,
					getBlockCount,
				} = select( blockEditorStore );
				const { getDefaultBlockName } = select( blocksStore );

				const _rootClientId = getBlockRootClientId( clientId )!;
				const _blockName = getBlockName( clientId );
				const defaultBlock = _rootClientId
					? getBlockListSettings( _rootClientId )?.defaultBlock
					: undefined;
				const canInsertDefaultBlock = canInsertBlockType(
					defaultBlock?.name ?? getDefaultBlockName()!,
					_rootClientId
				);

				return {
					rootClientId: _rootClientId,
					canDuplicate:
						!! _blockName &&
						hasBlockSupport( _blockName, 'multiple', true ) &&
						canInsertBlockType( _blockName, _rootClientId ),
					canInsertBlock: canInsertDefaultBlock,
					isFirst: getBlockIndex( clientId ) === 0,
					isLast:
						getBlockIndex( clientId ) ===
						getBlockCount( _rootClientId ) - 1,
				};
			},
			[ clientId ]
		);

	return (
		<DropdownMenu
			icon={ moreVertical }
			label={ __( 'Options' ) }
			className="block-editor-block-settings-menu"
			popoverProps={ POPOVER_PROPS }
			noIcons
			{ ...props }
		>
			{ ( { onClose } ) => (
				<>
					<MenuGroup>
						<MenuItem
							icon={ chevronUp }
							disabled={ isFirst }
							accessibleWhenDisabled
							onClick={ () => {
								moveBlocksUp( [ clientId ], rootClientId );
								onClose();
							} }
						>
							{ __( 'Move up' ) }
						</MenuItem>
						<MenuItem
							icon={ chevronDown }
							disabled={ isLast }
							accessibleWhenDisabled
							onClick={ () => {
								moveBlocksDown( [ clientId ], rootClientId );
								onClose();
							} }
						>
							{ __( 'Move down' ) }
						</MenuItem>
						<AddSubmenuItem
							clientId={ clientId }
							onClose={ onClose }
							updateExpansion={ updateExpansion }
							setInsertedBlockClientId={
								setInsertedBlockClientId
							}
						/>
						{ canDuplicate && (
							<MenuItem
								onClick={ () => {
									duplicateBlocks( [ clientId ] );
									onClose();
								} }
							>
								{ __( 'Duplicate' ) }
							</MenuItem>
						) }
						{ canInsertBlock && (
							<>
								<MenuItem
									onClick={ () => {
										insertBeforeBlock( clientId );
										onClose();
									} }
								>
									{ __( 'Add before' ) }
								</MenuItem>
								<MenuItem
									onClick={ () => {
										insertAfterBlock( clientId );
										onClose();
									} }
								>
									{ __( 'Add after' ) }
								</MenuItem>
							</>
						) }
					</MenuGroup>
					<CreateSubmenuMenuGroup
						clientId={ clientId }
						onClose={ onClose }
						updateExpansion={ updateExpansion }
						setInsertedBlockClientId={ setInsertedBlockClientId }
					/>
					<MenuGroup>
						<MenuItem
							onClick={ () => {
								removeBlocks( [ clientId ], false );
								onClose();
							} }
						>
							{ removeLabel }
						</MenuItem>
					</MenuGroup>
				</>
			) }
		</DropdownMenu>
	);
}
