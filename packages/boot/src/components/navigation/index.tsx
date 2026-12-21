import { useState, useMemo, useEffect } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { STORE_NAME } from '../../store';
import NavigationItem from './navigation-item';
import DrilldownItem from './drilldown-item';
import DropdownItem from './dropdown-item';
import NavigationScreen from './navigation-screen';
import { useSidebarParent } from './use-sidebar-parent';
import type { MenuItem } from '../../store/types';

/**
 * Where to move focus once the screen for `navigationKey` mounts: the
 * drilldown item with `itemId`, or the screen title when there is none.
 */
interface FocusRequest {
	navigationKey: string;
	itemId?: string;
}

function getNavigationKey( parentId?: string ) {
	return parentId ? `drilldown-${ parentId }` : 'root';
}

function Navigation() {
	const [ focusRequest, setFocusRequest ] = useState< FocusRequest | null >(
		null
	);
	const [ animationDirection, setAnimationDirection ] = useState<
		'forward' | 'backward' | null
	>( null );
	const [ parentId, setParentId, parentDropdownId, setParentDropdownId ] =
		useSidebarParent();
	const menuItems = useSelect(
		( select ) =>
			// @ts-expect-error Store types are not available when selecting by store name.
			select( STORE_NAME ).getMenuItems() as MenuItem[],
		[]
	);
	const parent = useMemo(
		() => menuItems.find( ( item ) => item.id === parentId ),
		[ menuItems, parentId ]
	);
	// Create a unique key for the current navigation state
	// The sidebar will animate when the key changes.
	const navigationKey = getNavigationKey( parent?.id );

	// We use transitions to handle navigation clicks
	// This allows smooth animations and non blocking navigation.
	const handleNavigate = ( {
		id,
		direction,
	}: {
		id?: string;
		direction: 'forward' | 'backward';
	} ) => {
		setAnimationDirection( direction );
		// Going forward, focus the new screen's title, so screen readers
		// announce it. Going back, return focus to the item that opened the
		// screen being left.
		setFocusRequest( {
			navigationKey: getNavigationKey( id ),
			itemId: direction === 'backward' ? parentId : undefined,
		} );
		setParentId( id );
	};

	// A request only applies to the screen that the navigation mounts. The
	// screen's own effects run first and move focus, then this clears the
	// request, so a later change that the user did not start in the sidebar,
	// such as a new URL, leaves focus alone.
	useEffect( () => {
		setFocusRequest( null );
	}, [ navigationKey ] );

	const handleDropdownToggle = ( dropdownId: string ) => {
		setParentDropdownId(
			parentDropdownId === dropdownId ? undefined : dropdownId
		);
	};

	const items = useMemo(
		() => menuItems.filter( ( item ) => item.parent === parentId ),
		[ menuItems, parentId ]
	);

	const hasRealIcons = items.some( ( item ) => !! item.icon );

	const pendingFocus =
		focusRequest?.navigationKey === navigationKey ? focusRequest : null;
	const returnFocusItemId = items.some(
		( item ) =>
			item.parent_type === 'drilldown' && item.id === pendingFocus?.itemId
	)
		? pendingFocus?.itemId
		: undefined;
	// The root screen has no title, so it is never the fallback.
	const focusTitleOnMount =
		!! pendingFocus && ! returnFocusItemId && !! parent;

	return (
		<NavigationScreen
			isRoot={ ! parent }
			title={ parent ? parent.label : '' }
			backMenuItem={ parent?.parent }
			focusTitleOnMount={ focusTitleOnMount }
			animationDirection={ animationDirection || undefined }
			navigationKey={ navigationKey }
			onNavigate={ handleNavigate }
			content={
				<div role="list">
					{ items.map( ( item: MenuItem ) => {
						if ( item.parent_type === 'dropdown' ) {
							return (
								<DropdownItem
									key={ item.id }
									id={ item.id }
									icon={ item.icon }
									shouldShowPlaceholder={ hasRealIcons }
									isExpanded={ parentDropdownId === item.id }
									onToggle={ () =>
										handleDropdownToggle( item.id )
									}
								>
									{ item.label }
								</DropdownItem>
							);
						}

						if ( item.parent_type === 'drilldown' ) {
							return (
								<DrilldownItem
									key={ item.id }
									id={ item.id }
									icon={ item.icon }
									shouldShowPlaceholder={ hasRealIcons }
									focusOnMount={
										item.id === returnFocusItemId
									}
									onNavigate={ handleNavigate }
								>
									{ item.label }
								</DrilldownItem>
							);
						}

						return (
							<NavigationItem
								key={ item.id }
								to={ item.to }
								icon={ item.icon }
								shouldShowPlaceholder={ hasRealIcons }
							>
								{ item.label }
							</NavigationItem>
						);
					} ) }
				</div>
			}
		/>
	);
}

export default Navigation;
