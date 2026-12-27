import {
	MenuGroup,
	MenuItem,
	MenuItemsChoice,
	DropdownMenu,
	__experimentalConfirmDialog as ConfirmDialog,
} from '@wordpress/components';
import { moreVertical } from '@wordpress/icons';
import { __, sprintf } from '@wordpress/i18n';
import { decodeEntities } from '@wordpress/html-entities';
import { useMemo, useState } from '@wordpress/element';
import type { ComponentProps } from 'react';
import { useEntityRecords } from '@wordpress/core-data';
import useNavigationMenu from '../use-navigation-menu';
import useNavigationMenuActions from './use-navigation-menu-actions';
import NavigationMenuRenameModal from './navigation-menu-rename-modal';
import type { ClassicMenuRecord, NavigationMenuSelectorProps } from '../types';

function buildMenuLabel(
	title: string | undefined,
	id: number,
	status: string
) {
	if ( ! title ) {
		/* translators: %s: the index of the menu in the list of menus. */
		return sprintf( __( '(no title %s)' ), String( id ) );
	}

	if ( status === 'publish' ) {
		return decodeEntities( title );
	}

	return sprintf(
		// translators: 1: title of the menu. 2: status of the menu (draft, pending, etc.).
		__( '%1$s (%2$s)' ),
		decodeEntities( title ),
		status
	);
}

function NavigationMenuSelector( {
	currentMenuId,
	onSelectNavigationMenu,
	onSelectClassicMenu,
	onCreateNew,
	onDeleteNavigationMenu,
	actionLabel,
}: NavigationMenuSelectorProps ) {
	/* translators: %s: The name of a menu. */
	const createActionLabel = __( "Create from '%s'" );

	const [ isUpdatingMenuRef, setIsUpdatingMenuRef ] = useState( false );
	const [ isRenameModalOpen, setIsRenameModalOpen ] = useState( false );
	const [ isDeleteDialogOpen, setIsDeleteDialogOpen ] = useState( false );

	const {
		navigationMenu,
		navigationMenus,
		isResolvingNavigationMenus,
		hasResolvedNavigationMenus,
		canSwitchNavigationMenu,
		isNavigationMenuMissing,
		canUserCreateNavigationMenus,
	} = useNavigationMenu( currentMenuId! );

	const { records: classicMenus } = useEntityRecords< ClassicMenuRecord >(
		'root',
		'menu',
		{
			per_page: -1,
			context: 'view',
		},
		{ enabled: !! canUserCreateNavigationMenus }
	);

	// Actions only apply to a menu that exists.
	const hasCurrentMenu =
		!! currentMenuId && !! navigationMenu && ! isNavigationMenuMissing;
	const { canRename, canDelete, renameMenu, duplicateMenu, deleteMenu } =
		useNavigationMenuActions( hasCurrentMenu ? currentMenuId : null );
	const canDuplicate = hasCurrentMenu && !! canUserCreateNavigationMenus;
	const showCurrentMenuActions =
		hasCurrentMenu && ( canRename || canDuplicate || canDelete );

	// `navigationMenu.title` is a plain string: the raw title of an editable
	// menu, or the decoded rendered title of a read-only menu.
	const currentTitle = navigationMenu?.title ?? '';

	const menuChoices = useMemo( () => {
		return (
			navigationMenus?.map( ( { id, title, status }, index ) => {
				const label = buildMenuLabel(
					title?.rendered,
					index + 1,
					status!
				);

				const format = actionLabel as '%s';
				return {
					value: id,
					label,
					'aria-label': format ? sprintf( format, label ) : undefined,
					disabled:
						isUpdatingMenuRef ||
						isResolvingNavigationMenus ||
						! hasResolvedNavigationMenus,
				};
			} ) || []
		);
	}, [
		navigationMenus,
		actionLabel,
		isResolvingNavigationMenus,
		hasResolvedNavigationMenus,
		isUpdatingMenuRef,
	] );

	const hasNavigationMenus = !! navigationMenus?.length;
	const hasClassicMenus = !! classicMenus?.length;
	const showNavigationMenus = !! canSwitchNavigationMenu;
	const showClassicMenus = !! canUserCreateNavigationMenus;

	const noMenuSelected = hasNavigationMenus && ! currentMenuId;
	const noBlockMenus = ! hasNavigationMenus && hasResolvedNavigationMenus;
	const menuUnavailable =
		hasResolvedNavigationMenus && currentMenuId === null;
	const navMenuHasBeenDeleted = currentMenuId && isNavigationMenuMissing;

	let selectorLabel = '';

	if ( isResolvingNavigationMenus ) {
		selectorLabel = __( 'Loading…' );
	} else if (
		noMenuSelected ||
		noBlockMenus ||
		menuUnavailable ||
		navMenuHasBeenDeleted
	) {
		// Note: classic Menus may be available.
		selectorLabel = __( 'Choose or create a Navigation Menu' );
	} else {
		// Current Menu's title.
		selectorLabel = currentTitle as string;
	}

	const NavigationMenuSelectorDropdown = (
		<DropdownMenu
			label={ selectorLabel }
			icon={ moreVertical }
			toggleProps={ { size: 'small' } }
		>
			{ ( { onClose } ) => (
				<>
					{ showNavigationMenus && hasNavigationMenus && (
						<MenuGroup label={ __( 'Menus' ) }>
							<MenuItemsChoice
								value={ currentMenuId as unknown as string }
								onSelect={ ( menuId ) => {
									onSelectNavigationMenu!(
										menuId as unknown as number
									);
									onClose();
								} }
								choices={
									menuChoices as unknown as ComponentProps<
										typeof MenuItemsChoice
									>[ 'choices' ]
								}
							/>
						</MenuGroup>
					) }
					{ showClassicMenus && hasClassicMenus && (
						<MenuGroup label={ __( 'Import Classic Menus' ) }>
							{ classicMenus?.map( ( menu ) => {
								const label = decodeEntities( menu.name );
								return (
									<MenuItem
										onClick={ async () => {
											setIsUpdatingMenuRef( true );
											await onSelectClassicMenu!( menu );
											setIsUpdatingMenuRef( false );
											onClose();
										} }
										key={ menu.id }
										aria-label={ sprintf(
											createActionLabel,
											label
										) }
										disabled={
											isUpdatingMenuRef ||
											isResolvingNavigationMenus ||
											! hasResolvedNavigationMenus
										}
									>
										{ label }
									</MenuItem>
								);
							} ) }
						</MenuGroup>
					) }

					{ showCurrentMenuActions && (
						<MenuGroup label={ __( 'Current Menu' ) }>
							{ canRename && (
								<MenuItem
									onClick={ () => {
										setIsRenameModalOpen( true );
										onClose();
									} }
								>
									{ __( 'Rename' ) }
								</MenuItem>
							) }
							{ canDuplicate && (
								<MenuItem
									onClick={ async () => {
										setIsUpdatingMenuRef( true );
										try {
											const duplicateId =
												await duplicateMenu();
											if ( duplicateId ) {
												onSelectNavigationMenu?.(
													duplicateId
												);
											}
										} finally {
											setIsUpdatingMenuRef( false );
										}
										onClose();
									} }
									disabled={ isUpdatingMenuRef }
								>
									{ __( 'Duplicate' ) }
								</MenuItem>
							) }
							{ canDelete && (
								<MenuItem
									isDestructive
									onClick={ () => {
										setIsDeleteDialogOpen( true );
										onClose();
									} }
								>
									{ __( 'Delete' ) }
								</MenuItem>
							) }
						</MenuGroup>
					) }
					{ canUserCreateNavigationMenus && (
						<MenuGroup label={ __( 'Tools' ) }>
							<MenuItem
								onClick={ async () => {
									setIsUpdatingMenuRef( true );
									// Creating the menu rejects on error.
									try {
										await onCreateNew?.();
									} finally {
										setIsUpdatingMenuRef( false );
									}
									onClose();
								} }
								disabled={
									isUpdatingMenuRef ||
									isResolvingNavigationMenus ||
									! hasResolvedNavigationMenus
								}
							>
								{ __( 'Create new Menu' ) }
							</MenuItem>
						</MenuGroup>
					) }
				</>
			) }
		</DropdownMenu>
	);

	return (
		<>
			{ NavigationMenuSelectorDropdown }
			{ isRenameModalOpen && (
				<NavigationMenuRenameModal
					menuTitle={ currentTitle }
					onClose={ () => setIsRenameModalOpen( false ) }
					onSave={ renameMenu }
				/>
			) }
			{ isDeleteDialogOpen && (
				<ConfirmDialog
					isOpen
					onConfirm={ async () => {
						// Closing at once prevents deleting the menu twice.
						setIsDeleteDialogOpen( false );
						if ( await deleteMenu() ) {
							onDeleteNavigationMenu?.();
						}
					} }
					onCancel={ () => setIsDeleteDialogOpen( false ) }
					confirmButtonText={ __( 'Delete' ) }
					size="medium"
				>
					{ __(
						'Are you sure you want to delete this Navigation Menu?'
					) }
				</ConfirmDialog>
			) }
		</>
	);
}

export default NavigationMenuSelector;
