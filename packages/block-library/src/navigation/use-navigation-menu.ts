import { store as coreStore, useEntityRecords } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import {
	PRELOADED_NAVIGATION_MENUS_QUERY,
	VIEW_NAVIGATION_MENUS_QUERY,
} from './constants';
import type {
	NavigationCoreSelect,
	NavigationMenuRecord,
	SelectedNavigationMenu,
} from './types';

const NAVIGATION_RESOURCE = { kind: 'postType', name: 'wp_navigation' };

export default function useNavigationMenu( ref?: number ) {
	// Whether the user can create menus decides how menus are loaded, so it is
	// checked up front. It is a collection-level check, which the Site Editor
	// preloads.
	const canCreateNavigationMenus = useSelect(
		( select ) =>
			select( coreStore ).canUser( 'create', NAVIGATION_RESOURCE ),
		[]
	);

	// Users who can create menus list the editable records straight away, so
	// that drafts stay available, unsaved inner blocks can be saved as a new
	// menu, and a deleted menu can be replaced. The selected menu also depends
	// on whether they can update it, see below.
	const canCreateMenusResolved = canCreateNavigationMenus === true;

	// Whether the user can update the selected menu. `undefined` until known.
	const { canUpdateNavigationMenu, hasResolvedCanUpdateNavigationMenu } =
		useSelect(
			( select ) => {
				const { canUser, hasFinishedResolution } = select( coreStore );

				// For users who can create menus, wait for the editable menus:
				// they arrive with each menu's permissions, so no separate
				// request is needed unless the menu isn't among them.
				if (
					! ref ||
					canCreateNavigationMenus === undefined ||
					( canCreateMenusResolved &&
						! hasFinishedResolution( 'getEntityRecords', [
							'postType',
							'wp_navigation',
							PRELOADED_NAVIGATION_MENUS_QUERY,
						] ) )
				) {
					return {
						canUpdateNavigationMenu: undefined,
						hasResolvedCanUpdateNavigationMenu: false,
					};
				}

				const resource = { ...NAVIGATION_RESOURCE, id: ref };
				return {
					canUpdateNavigationMenu: canUser( 'update', resource ),
					// The permission stays `undefined` when the check fails,
					// for example because the menu was deleted.
					hasResolvedCanUpdateNavigationMenu: hasFinishedResolution(
						'canUser',
						[ 'update', resource ]
					),
				};
			},
			[ ref, canCreateNavigationMenus, canCreateMenusResolved ]
		);

	// Users who cannot create menus wait for the check on the selected menu,
	// when there is one, before the way to load menus is chosen.
	const hasResolvedDataSource =
		canCreateMenusResolved ||
		( canCreateNavigationMenus === false &&
			( ! ref || hasResolvedCanUpdateNavigationMenu ) );
	const canUseEditContext =
		canCreateMenusResolved ||
		( hasResolvedDataSource && canUpdateNavigationMenu === true );

	// The selected menu is loaded in edit context only if the user may update
	// it, as the REST API refuses edit context to anyone else. Users who can
	// create menus may still be unable to update one, for example a menu
	// published by another user, so they wait for the check on the selected
	// menu as well. A failed check, such as for a deleted menu, leaves the
	// permission `undefined` and keeps them on edit context.
	const hasResolvedSelectedMenuSource = canCreateMenusResolved
		? ! ref || hasResolvedCanUpdateNavigationMenu
		: hasResolvedDataSource;
	const canUseEditContextForSelectedMenu = canCreateMenusResolved
		? canUpdateNavigationMenu !== false
		: canUseEditContext;

	// Users who cannot edit the menu only get published menus in view context.
	// Wait for permissions so that users who can edit menus don't make an
	// extra request.
	const {
		records: publishedNavigationMenus,
		isResolving: isResolvingPublishedNavigationMenus,
		hasResolved: hasResolvedPublishedNavigationMenus,
	} = useEntityRecords< NavigationMenuRecord >(
		'postType',
		'wp_navigation',
		VIEW_NAVIGATION_MENUS_QUERY,
		{ enabled: hasResolvedDataSource && ! canUseEditContext }
	);

	const {
		records: editableNavigationMenus,
		isResolving: isResolvingEditableNavigationMenus,
		hasResolved: hasResolvedEditableNavigationMenus,
	} = useEntityRecords< NavigationMenuRecord >(
		'postType',
		'wp_navigation',
		PRELOADED_NAVIGATION_MENUS_QUERY,
		{ enabled: canUseEditContext }
	);

	const navigationMenus = canUseEditContext
		? editableNavigationMenus
		: publishedNavigationMenus;
	const isResolvingNavigationMenus = canUseEditContext
		? isResolvingEditableNavigationMenus
		: isResolvingPublishedNavigationMenus;
	const hasResolvedNavigationMenus = canUseEditContext
		? hasResolvedEditableNavigationMenus
		: hasResolvedPublishedNavigationMenus;

	const {
		navigationMenu: selectedNavigationMenu,
		isNavigationMenuResolved,
		isNavigationMenuMissing,
	} = useSelect(
		( select ) => {
			if ( ! hasResolvedSelectedMenuSource ) {
				return {
					navigationMenu: undefined,
					isNavigationMenuResolved: false,
					isNavigationMenuMissing: false,
				};
			}

			return canUseEditContextForSelectedMenu
				? selectEditableMenu( select, ref )
				: selectViewableMenu( select, ref );
		},
		[ ref, hasResolvedSelectedMenuSource, canUseEditContextForSelectedMenu ]
	);

	// View-context records are normalized outside the selector, so that the
	// selector returns the stored record and doesn't trigger a re-render on
	// every store update.
	const navigationMenu = useMemo(
		() =>
			canUseEditContextForSelectedMenu
				? ( selectedNavigationMenu as
						SelectedNavigationMenu | null | undefined )
				: normalizeViewableMenu(
						selectedNavigationMenu as
							NavigationMenuRecord | null | undefined
					),
		[ canUseEditContextForSelectedMenu, selectedNavigationMenu ]
	);

	// The user can see the menu but not edit it. A menu that is missing, for
	// example because it was deleted, isn't read-only.
	const isNavigationMenuReadOnly =
		!! ref &&
		hasResolvedCanUpdateNavigationMenu &&
		! canUpdateNavigationMenu &&
		isNavigationMenuResolved &&
		! isNavigationMenuMissing;

	const canSwitchNavigationMenu = ref
		? navigationMenus?.length! > 1
		: navigationMenus?.length! > 0;

	return {
		navigationMenu,
		isNavigationMenuResolved,
		isNavigationMenuMissing,
		isNavigationMenuReadOnly,
		navigationMenus,
		isResolvingNavigationMenus,
		hasResolvedNavigationMenus,
		canSwitchNavigationMenu,
		// `undefined` until the permission resolves, then `true` or `false`.
		canUserCreateNavigationMenus: canCreateNavigationMenus,
	};
}

function selectEditableMenu( select: NavigationCoreSelect, ref?: number ) {
	if ( ! ref ) {
		return {
			navigationMenu: undefined,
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
		editedNavigationMenu!.status === 'publish' ||
		editedNavigationMenu!.status === 'draft';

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

function selectViewableMenu( select: NavigationCoreSelect, ref?: number ) {
	if ( ! ref ) {
		return {
			navigationMenu: undefined,
			isNavigationMenuResolved: false,
			isNavigationMenuMissing: true,
		};
	}

	const { getEntityRecord, hasFinishedResolution } = select( coreStore );
	const args = [
		'postType',
		'wp_navigation',
		ref,
		{ context: 'view' },
	] as const;
	const navigationMenu = getEntityRecord( ...args ) as
		NavigationMenuRecord | undefined;
	const hasResolvedNavigationMenu = hasFinishedResolution(
		'getEntityRecord',
		[ ...args ]
	);
	const isNavigationMenuPublished = navigationMenu?.status === 'publish';

	return {
		isNavigationMenuResolved: hasResolvedNavigationMenu,
		isNavigationMenuMissing:
			hasResolvedNavigationMenu && ! isNavigationMenuPublished,
		navigationMenu: isNavigationMenuPublished ? navigationMenu : null,
	};
}

/**
 * Normalizes a view-context record to the shape of an edited record, where
 * `title` and `content` are strings. The rendered title is HTML-encoded (e.g.
 * `&#8217;`), so it is decoded once here for consumers that display it as text.
 *
 * @param navigationMenu The view-context Navigation Menu record.
 * @return The normalized record.
 */
function normalizeViewableMenu(
	navigationMenu: NavigationMenuRecord | null | undefined
): SelectedNavigationMenu | null | undefined {
	if ( ! navigationMenu ) {
		return navigationMenu;
	}

	const content = navigationMenu.content as { rendered?: string } | undefined;

	return {
		...navigationMenu,
		title: decodeEntities( navigationMenu.title?.rendered ?? '' ),
		content: content?.rendered ?? '',
	};
}
