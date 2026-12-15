import { __, _x, sprintf } from '@wordpress/i18n';
import { useEntityRecords, store as coreStore } from '@wordpress/core-data';
import type { Navigation } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { decodeEntities } from '@wordpress/html-entities';
import {
	__experimentalItemGroup as ItemGroup,
	Spinner as WCSpinner,
} from '@wordpress/components';
import { navigation, plus } from '@wordpress/icons';
import { cloneElement, useState } from '@wordpress/element';
import { privateApis as routerPrivateApis } from '@wordpress/router';
import { privateApis as blockLibraryPrivateApis } from '@wordpress/block-library';
import SidebarNavigationScreen from '../sidebar-navigation-screen';
import SidebarNavigationItem from '../sidebar-navigation-item';
import { PRELOADED_NAVIGATION_MENUS_QUERY } from './constants';
import MenuItemLabel from './menu-item-label';
import AddMenuModal from './add-menu-modal';
import SidebarButton from '../sidebar-button';
import SingleNavigationMenu from '../sidebar-navigation-screen-navigation-menu/single-navigation-menu';
import useNavigationMenuHandlers from '../sidebar-navigation-screen-navigation-menu/use-navigation-menu-handlers';
import { unlock } from '../../lock-unlock';
import { NAVIGATION_POST_TYPE } from '../../utils/constants';
import type {
	NavMenuItemProps,
	SidebarNavigationScreenNavigationMenusProps,
	SidebarNavigationScreenWrapperProps,
} from './types';

const { useNavigationLocations } = unlock( blockLibraryPrivateApis );
const { useHistory, useLocation } = unlock( routerPrivateApis );

// Copied from packages/block-library/src/navigation/edit/navigation-menu-selector.jsx.
function buildMenuLabel( title: string, id: number, status: string ) {
	if ( ! title ) {
		/* translators: %s: the index of the menu in the list of menus. */
		return sprintf( __( '(no title %s)' ), String( id ) );
	}

	if ( status === 'publish' ) {
		return decodeEntities( title );
	}

	return sprintf(
		// translators: 1: title of the menu. 2: status of the menu (draft, pending, etc.).
		_x( '%1$s (%2$s)', 'menu label' ),
		decodeEntities( title ),
		status
	);
}

/**
 * "Add menu", with the experiment on: opens a modal that creates a menu,
 * then shows it.
 */
function AddMenuAction() {
	const history = useHistory();
	const [ isOpen, setIsOpen ] = useState( false );
	return (
		<>
			<SidebarButton
				icon={ plus }
				label={ __( 'Add menu' ) }
				onClick={ () => setIsOpen( true ) }
			/>
			{ isOpen && (
				<AddMenuModal
					onClose={ () => setIsOpen( false ) }
					onCreated={ ( id: number ) =>
						history.navigate( `/wp_navigation/${ id }` )
					}
				/>
			) }
		</>
	);
}

export default function SidebarNavigationScreenNavigationMenus( {
	backPath,
}: SidebarNavigationScreenNavigationMenusProps ) {
	const isMenuEditing = !! ( globalThis as any )
		.__experimentalNavigationMenuEditing;
	// The menu open beside the list, if any.
	const currentMenuId = useLocation().params?.postId;
	const addMenu = isMenuEditing ? <AddMenuAction /> : undefined;
	const {
		records: navigationMenus,
		isResolving: isResolvingNavigationMenus,
		hasResolved: hasResolvedNavigationMenus,
	} = useEntityRecords< Navigation >(
		'postType',
		NAVIGATION_POST_TYPE,
		PRELOADED_NAVIGATION_MENUS_QUERY
	);

	const isLoading =
		isResolvingNavigationMenus && ! hasResolvedNavigationMenus;

	const { getNavigationFallbackId } = unlock( useSelect( coreStore ) );
	const isCreatingNavigationFallback = useSelect(
		( select ) =>
			unlock( select( coreStore ) ).isResolving(
				'getNavigationFallbackId'
			),
		[]
	);

	const firstNavigationMenu = navigationMenus?.[ 0 ];

	// If there is no navigation menu found
	// then trigger fallback algorithm to create one.
	if (
		! firstNavigationMenu &&
		! isResolvingNavigationMenus &&
		hasResolvedNavigationMenus &&
		// Ensure a fallback navigation is created only once
		! isCreatingNavigationFallback
	) {
		getNavigationFallbackId();
	}

	const { handleSave, handleDelete, handleDuplicate } =
		useNavigationMenuHandlers();

	const hasNavigationMenus = !! navigationMenus?.length;

	if ( isLoading ) {
		return (
			<SidebarNavigationScreenWrapper backPath={ backPath }>
				<WCSpinner className="edit-site-sidebar-navigation-screen-navigation-menus__loading" />
			</SidebarNavigationScreenWrapper>
		);
	}

	if ( ! isLoading && ! hasNavigationMenus ) {
		return (
			<SidebarNavigationScreenWrapper
				description={
					( globalThis as any ).__experimentalNavigationMenuEditing
						? __( 'No menus found.' )
						: __( 'No Navigation Menus found.' )
				}
				backPath={ backPath }
				actions={ addMenu }
			/>
		);
	}

	// if single menu then render it
	// With the experiment on, the list always shows, so there's always a way
	// back to all your menus.
	if (
		navigationMenus?.length === 1 &&
		! ( globalThis as any ).__experimentalNavigationMenuEditing
	) {
		return (
			<SingleNavigationMenu
				navigationMenu={ firstNavigationMenu }
				backPath={ backPath }
				handleDelete={ () => handleDelete( firstNavigationMenu ) }
				handleDuplicate={ () => handleDuplicate( firstNavigationMenu ) }
				handleSave={ ( edits ) =>
					handleSave( firstNavigationMenu, edits )
				}
			/>
		);
	}

	return (
		<SidebarNavigationScreenWrapper
			backPath={ backPath }
			actions={ addMenu }
		>
			<ItemGroup className="edit-site-sidebar-navigation-screen-navigation-menus">
				{ navigationMenus?.map( ( { id, title, status }, index ) => (
					<MenuListItem
						postId={ id }
						key={ id }
						withChevron={ ! isMenuEditing }
						icon={ navigation }
						aria-current={
							isMenuEditing && String( id ) === currentMenuId
								? true
								: undefined
						}
					>
						<MenuItemLabel navigationId={ id }>
							{ buildMenuLabel(
								title?.rendered,
								index + 1,
								status
							) }
						</MenuItemLabel>
					</MenuListItem>
				) ) }
			</ItemGroup>
		</SidebarNavigationScreenWrapper>
	);
}

export function SidebarNavigationScreenWrapper( {
	children,
	actions,
	title,
	description,
	backPath,
	footer,
}: SidebarNavigationScreenWrapperProps ) {
	return (
		<SidebarNavigationScreen
			title={
				title ||
				( ( globalThis as any ).__experimentalNavigationMenuEditing
					? __( 'Menus' )
					: __( 'Navigation' ) )
			}
			actions={ actions }
			description={
				// `null` for none.
				description === null
					? undefined
					: description ||
						__(
							'Manage the menus that help visitors find their way around your site.'
						)
			}
			backPath={ backPath }
			content={
				<>
					{ children }
					{ footer }
				</>
			}
		/>
	);
}

// The menu icon, faded, for a menu that isn't used anywhere.
const UNUSED_MENU_ICON = cloneElement( navigation, {
	style: { ...navigation.props.style, opacity: 0.4 },
} );

/**
 * A menu in the list, whose icon is faded when it isn't used anywhere.
 *
 * @param {Object} props
 * @param {number} props.postId The menu's ID.
 */
function UsageAwareMenuItem( { postId, ...props }: NavMenuItemProps ) {
	const { locations, isResolving } = useNavigationLocations();
	const isUnused =
		! isResolving &&
		! locations.some( ( location: { menuIds: number[] } ) =>
			location.menuIds.includes( postId )
		);

	return (
		<NavMenuItem
			postId={ postId }
			{ ...props }
			icon={ isUnused ? UNUSED_MENU_ICON : props.icon }
		/>
	);
}

const MenuListItem = ( globalThis as any ).__experimentalNavigationMenuEditing
	? UsageAwareMenuItem
	: ( props: NavMenuItemProps ) => <NavMenuItem { ...props } />;

const NavMenuItem = ( { postId, ...props }: NavMenuItemProps ) => {
	return (
		<SidebarNavigationItem
			to={ `/wp_navigation/${ postId }` }
			{ ...props }
		/>
	);
};
