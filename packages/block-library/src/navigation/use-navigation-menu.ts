import { store as coreStore, useEntityRecords } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { PRELOADED_NAVIGATION_MENUS_QUERY } from './constants';
import type { NavigationMenuRecord } from './types';

export default function useNavigationMenu( ref?: number ) {
	const {
		navigationMenu,
		isNavigationMenuResolved,
		isNavigationMenuMissing,
	} = useSelect(
		( select ) => {
			return selectExistingMenu( select, ref );
		},
		[ ref ]
	);

	const {
		records: navigationMenus,
		isResolving: isResolvingNavigationMenus,
		hasResolved: hasResolvedNavigationMenus,
	} = useEntityRecords< NavigationMenuRecord >(
		'postType',
		`wp_navigation`,
		PRELOADED_NAVIGATION_MENUS_QUERY
	);

	const canSwitchNavigationMenu = ref
		? navigationMenus?.length! > 1
		: navigationMenus?.length! > 0;

	return {
		navigationMenu,
		isNavigationMenuResolved,
		isNavigationMenuMissing,
		navigationMenus,
		isResolvingNavigationMenus,
		hasResolvedNavigationMenus,
		canSwitchNavigationMenu,
	};
}

function selectExistingMenu(
	select: ( store: typeof coreStore ) => {
		getEntityRecord: ( kind: string, name: string, key: number ) => unknown;
		getEditedEntityRecord: (
			kind: string,
			name: string,
			key: number
		) => unknown;
		hasFinishedResolution: (
			selectorName: 'getEditedEntityRecord',
			args?: unknown[]
		) => boolean;
	},
	ref?: number
) {
	if ( ! ref ) {
		return {
			isNavigationMenuResolved: false,
			isNavigationMenuMissing: true,
		};
	}

	const { getEntityRecord, getEditedEntityRecord, hasFinishedResolution } =
		select( coreStore );

	const args = [ 'postType', 'wp_navigation', ref ] as const;
	const navigationMenu = getEntityRecord( ...args ) as
		NavigationMenuRecord | undefined;
	const editedNavigationMenu = getEditedEntityRecord( ...args ) as
		NavigationMenuRecord | undefined;
	const hasResolvedNavigationMenu = hasFinishedResolution(
		'getEditedEntityRecord',
		[ ...args ]
	);

	// Only published Navigation posts are considered valid.
	// Draft Navigation posts are valid only on the editor,
	// requiring a post update to publish to show in frontend.
	// To achieve that, index.php must reflect this validation only for published.
	const isNavigationMenuPublishedOrDraft =
		editedNavigationMenu?.status === 'publish' ||
		editedNavigationMenu?.status === 'draft';

	return {
		isNavigationMenuResolved: hasResolvedNavigationMenu,
		isNavigationMenuMissing:
			hasResolvedNavigationMenu &&
			( ! navigationMenu || ! isNavigationMenuPublishedOrDraft ),

		// getEditedEntityRecord will return the post regardless of status.
		// Therefore if the found post is not published then we should ignore it.
		navigationMenu: isNavigationMenuPublishedOrDraft
			? editedNavigationMenu
			: null,
	};
}
