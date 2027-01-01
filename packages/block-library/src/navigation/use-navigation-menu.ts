import { store as coreStore, useEntityRecords } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { useMemo, useState } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import {
	getNavigationMenusBySlugArgs,
	PRELOADED_NAVIGATION_MENUS_QUERY,
	VIEW_NAVIGATION_MENUS_QUERY,
} from './constants';
import getNavigationMenuBySlug, {
	getQueriedNavigationMenu,
} from './get-navigation-menu-by-slug';
import type {
	NavigationCoreSelect,
	NavigationMenuRecord,
	SelectedNavigationMenu,
} from './types';

const NAVIGATION_RESOURCE = { kind: 'postType', name: 'wp_navigation' };

/**
 * Resolves the Navigation Menu referenced by a Navigation block.
 *
 * A block may reference a menu either by post ID (`ref`) or by slug (`slug`).
 * A slug reference is portable across sites, so it wins when both are present.
 *
 * @param ref  The referenced Navigation Menu post ID.
 * @param slug The referenced Navigation Menu slug.
 *
 * @return The resolved Navigation Menu and its resolution state.
 */
export default function useNavigationMenu( ref?: number, slug?: string ) {
	// Whether the user can create menus decides how menus are loaded, so it is
	// checked up front. It is a collection-level check, which the Site Editor
	// preloads.
	const canCreateNavigationMenus = useSelect(
		( select ) =>
			select( coreStore ).canUser( 'create', NAVIGATION_RESOURCE ),
		[]
	);

	// Users who can create menus use the editable records straight away, so
	// that drafts stay available, unsaved inner blocks can be saved as a new
	// menu, and a deleted menu can be replaced.
	const canCreateMenusResolved = canCreateNavigationMenus === true;

	// A slug is resolved by finding its menu among the loaded menus, so how
	// they are loaded cannot wait for a check on that menu. For a slug they
	// are loaded as for a block with no menu, and the menu the slug resolves
	// to is checked below.
	const collectionRef = slug ? undefined : ref;

	// Whether the user can update the `ref` menu. `undefined` until known.
	const {
		canUpdateNavigationMenu: canUpdateRefMenu,
		hasResolvedCanUpdateNavigationMenu: hasResolvedCanUpdateRefMenu,
	} = useSelect(
		( select ) => {
			const { canUser, hasFinishedResolution } = select( coreStore );

			// For users who can create menus, wait for the editable menus:
			// they arrive with each menu's permissions, so no separate
			// request is needed unless the menu isn't among them.
			if (
				! collectionRef ||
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

			const resource = { ...NAVIGATION_RESOURCE, id: collectionRef };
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
		[ collectionRef, canCreateNavigationMenus, canCreateMenusResolved ]
	);

	// Users who cannot create menus wait for the check on the selected menu,
	// when there is one, before the way to load menus is chosen.
	const hasResolvedDataSource =
		canCreateMenusResolved ||
		( canCreateNavigationMenus === false &&
			( ! collectionRef || hasResolvedCanUpdateRefMenu ) );
	const canUseEditContext =
		canCreateMenusResolved ||
		( hasResolvedDataSource && canUpdateRefMenu === true );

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

	// A menu's slug can be edited from the block and saved later with the
	// post or template, along with the block's new slug. Match against the
	// slugs as edited, so the block keeps resolving to its menu meanwhile.
	// Returned as `id:slug` lines so the selector returns a primitive.
	const editedNavigationMenuSlugs = useSelect(
		( select ) => {
			if ( ! slug || ! navigationMenus?.length ) {
				return '';
			}

			const { getEntityRecordEdits } = select( coreStore );
			return navigationMenus
				.map( ( menu ) => {
					const edits = getEntityRecordEdits(
						'postType',
						'wp_navigation',
						menu.id
					) as { slug?: string } | undefined;
					return typeof edits?.slug === 'string'
						? `${ menu.id }:${ edits.slug }`
						: '';
				} )
				.filter( Boolean )
				.join( '\n' );
		},
		[ slug, navigationMenus ]
	);

	// Matching normalizes every loaded menu's slug, so only redo it when the
	// menus, their edited slugs or the slug change.
	const navigationMenuFromCollection = useMemo( () => {
		if ( ! editedNavigationMenuSlugs ) {
			return getNavigationMenuBySlug( navigationMenus, slug );
		}

		const editedSlugs = new Map(
			editedNavigationMenuSlugs.split( '\n' ).map( ( line ) => {
				const separator = line.indexOf( ':' );
				return [
					Number( line.slice( 0, separator ) ),
					line.slice( separator + 1 ),
				];
			} )
		);

		return getNavigationMenuBySlug(
			navigationMenus?.map( ( menu ) =>
				editedSlugs.has( menu.id )
					? { ...menu, slug: editedSlugs.get( menu.id ) }
					: menu
			),
			slug
		);
	}, [ navigationMenus, editedNavigationMenuSlugs, slug ] );

	// The loaded menus are capped at 100, and are matched against with
	// `cleanForSlug()`, which only approximates `sanitize_title()`. So a slug
	// they do not match may still match a menu the front of the website
	// renders. Ask the server for that slug before treating the reference as
	// missing, since it sanitizes the `slug` parameter the way it sanitized the
	// stored one.
	//
	// A draft they match is only provisional when they were capped, as the
	// published menu holding the slug, which the front of the website renders,
	// may be among the menus that were left out. Ask the server then too.
	const isNavigationMenuFromCollectionProvisional =
		!! navigationMenuFromCollection &&
		navigationMenuFromCollection.status !== 'publish' &&
		( navigationMenus?.length ?? 0 ) >=
			PRELOADED_NAVIGATION_MENUS_QUERY.per_page;
	const needsSlugQuery =
		!! slug &&
		( ! navigationMenuFromCollection ||
			isNavigationMenuFromCollectionProvisional );

	// Once asked, the query stays on. Saving any menu invalidates every menu
	// query, which refetches the loaded menus and clears the record of the
	// slug query having been made. Waiting for the loaded menus again would
	// turn the query off and hide the menu until they resolve, so whether it
	// was asked is kept here instead.
	const slugQueryKey = slug ? `${ canUseEditContext }:${ slug }` : undefined;
	const [ queriedSlugQueryKey, setQueriedSlugQueryKey ] = useState<
		string | undefined
	>();
	const shouldQueryBySlug =
		needsSlugQuery &&
		( hasResolvedNavigationMenus || queriedSlugQueryKey === slugQueryKey );
	if ( shouldQueryBySlug && queriedSlugQueryKey !== slugQueryKey ) {
		setQueriedSlugQueryKey( slugQueryKey );
	}

	const {
		records: navigationMenusMatchingSlug,
		hasResolved: hasResolvedNavigationMenusMatchingSlug,
	} = useEntityRecords< NavigationMenuRecord >(
		...getNavigationMenusBySlugArgs( slug, canUseEditContext ),
		{ enabled: shouldQueryBySlug }
	);

	// A published menu the server matched wins over a provisional draft.
	const resolvedMenuId = slug
		? getQueriedNavigationMenu(
				navigationMenuFromCollection
					? [
							navigationMenuFromCollection,
							...( navigationMenusMatchingSlug ?? [] ),
						]
					: navigationMenusMatchingSlug
			)?.id
		: ref;

	// Whether the user can update the menu a slug resolves to. `undefined`
	// until known. Checked once the slug resolves, as the `ref` menu is above.
	const {
		canUpdateNavigationMenu: canUpdateSlugMenu,
		hasResolvedCanUpdateNavigationMenu: hasResolvedCanUpdateSlugMenu,
	} = useSelect(
		( select ) => {
			if ( ! slug || ! resolvedMenuId ) {
				return {
					canUpdateNavigationMenu: undefined,
					hasResolvedCanUpdateNavigationMenu: false,
				};
			}

			const { canUser, hasFinishedResolution } = select( coreStore );
			const resource = { ...NAVIGATION_RESOURCE, id: resolvedMenuId };
			return {
				canUpdateNavigationMenu: canUser( 'update', resource ),
				hasResolvedCanUpdateNavigationMenu: hasFinishedResolution(
					'canUser',
					[ 'update', resource ]
				),
			};
		},
		[ slug, resolvedMenuId ]
	);

	const canUpdateNavigationMenu = slug ? canUpdateSlugMenu : canUpdateRefMenu;
	const hasResolvedCanUpdateNavigationMenu = slug
		? hasResolvedCanUpdateSlugMenu
		: hasResolvedCanUpdateRefMenu;

	// How the selected menu is loaded. As for `ref`, users who can create
	// menus get the editable record, and other users get it only when they
	// can update the menu, so they wait for that check.
	const canUseMenuEditContext = slug
		? canCreateMenusResolved || canUpdateSlugMenu === true
		: canUseEditContext;
	const hasResolvedMenuSource = slug
		? hasResolvedDataSource &&
			( ! resolvedMenuId ||
				canCreateMenusResolved ||
				hasResolvedCanUpdateSlugMenu )
		: hasResolvedDataSource;

	const {
		navigationMenu: selectedNavigationMenu,
		isNavigationMenuResolved: isSelectedNavigationMenuResolved,
		isNavigationMenuMissing: isSelectedNavigationMenuMissing,
	} = useSelect(
		( select ) => {
			if ( ! hasResolvedMenuSource ) {
				return {
					navigationMenu: undefined,
					isNavigationMenuResolved: false,
					isNavigationMenuMissing: false,
				};
			}

			return canUseMenuEditContext
				? selectEditableMenu( select, resolvedMenuId )
				: selectViewableMenu( select, resolvedMenuId );
		},
		[ resolvedMenuId, hasResolvedMenuSource, canUseMenuEditContext ]
	);

	// View-context records are normalized outside the selector, so that the
	// selector returns the stored record and doesn't trigger a re-render on
	// every store update.
	const navigationMenu = useMemo(
		() =>
			canUseMenuEditContext
				? ( selectedNavigationMenu as
						SelectedNavigationMenu | null | undefined )
				: normalizeViewableMenu(
						selectedNavigationMenu as
							NavigationMenuRecord | null | undefined
					),
		[ canUseMenuEditContext, selectedNavigationMenu ]
	);

	// A slug that matches no menu is only "missing" once both the loaded menus
	// and the query for the slug have resolved, otherwise the block would
	// flash a deleted menu warning while they load.
	const hasUnmatchedSlug = !! slug && ! resolvedMenuId;
	const hasResolvedSlug =
		hasResolvedNavigationMenus &&
		( ! shouldQueryBySlug || hasResolvedNavigationMenusMatchingSlug );
	const isNavigationMenuResolved = hasUnmatchedSlug
		? hasResolvedSlug
		: isSelectedNavigationMenuResolved;
	const isNavigationMenuMissing = hasUnmatchedSlug
		? hasResolvedSlug
		: isSelectedNavigationMenuMissing;

	// The user can see the menu but not edit it. A menu that is missing, for
	// example because it was deleted, isn't read-only.
	const isNavigationMenuReadOnly =
		!! resolvedMenuId &&
		hasResolvedCanUpdateNavigationMenu &&
		! canUpdateNavigationMenu &&
		isNavigationMenuResolved &&
		! isNavigationMenuMissing;

	const canSwitchNavigationMenu = resolvedMenuId
		? navigationMenus?.length! > 1
		: navigationMenus?.length! > 0;

	return {
		navigationMenu,
		resolvedMenuId,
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
