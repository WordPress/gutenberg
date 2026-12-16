import { select } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { decodeEntities } from '@wordpress/html-entities';
import {
	getNavigationMenusBySlugArgs,
	PRELOADED_NAVIGATION_MENUS_QUERY,
	VIEW_NAVIGATION_MENUS_QUERY,
} from './constants';
import getNavigationMenuBySlug, {
	getQueriedNavigationMenu,
} from './get-navigation-menu-by-slug';
import isSlugReferenceEnabled from './is-slug-reference-enabled';
import type { NavigationMenuRecord } from './types';

interface NavigationAttributes {
	ref?: number;
	slug?: string;
}

/**
 * Returns the title of the Navigation Menu used by a Navigation block, for
 * use as the block's label.
 *
 * @param attributes      Navigation block attributes.
 * @param attributes.ref  ID of the Navigation Menu.
 * @param attributes.slug Slug of the Navigation Menu.
 * @return The decoded menu title, or undefined if it is not available yet.
 */
export default function getNavigationMenuLabel( {
	ref,
	slug: savedSlug,
}: NavigationAttributes ): string | undefined {
	const slug = isSlugReferenceEnabled() ? savedSlug : undefined;

	// Once a slug resolves, its menu is labelled as a `ref` menu is, so the
	// label follows unsaved renames too.
	const menuId = slug ? getSlugNavigationMenuId( slug ) : ref;
	if ( ! menuId ) {
		return undefined;
	}

	return getMenuIdLabel( menuId );
}

/**
 * Returns the title of a Navigation Menu, read from the record the block has
 * loaded for it.
 *
 * @param ref ID of the Navigation Menu.
 * @return The decoded menu title, or undefined if it is not available yet.
 */
function getMenuIdLabel( ref: number ): string | undefined {
	const { canUser, getEditedEntityRecord, getEntityRecord } =
		select( coreStore );
	const resource = { kind: 'postType', name: 'wp_navigation' };

	// Users who can create menus load the editable record, as the block does.
	// Only other users need the check on this menu, which the block has
	// already made for them, so the label adds no request of its own.
	const canCreate = canUser( 'create', resource );
	if ( canCreate === undefined ) {
		return undefined;
	}
	const canUpdate =
		canCreate || canUser( 'update', { ...resource, id: ref } );
	if ( canUpdate === undefined ) {
		return undefined;
	}

	// A user who cannot update the menu can only load it in view context,
	// where the title is an object holding only the rendered value.
	let title: string | undefined;
	if ( canUpdate ) {
		// The edited record flattens raw attributes such as `title` to strings.
		const navigation = getEditedEntityRecord(
			'postType',
			'wp_navigation',
			ref
		) as { title?: string } | false;
		title = navigation ? navigation.title : undefined;
	} else {
		title = getEntityRecord( 'postType', 'wp_navigation', ref, {
			context: 'view',
		} )?.title?.rendered;
	}

	if ( ! title ) {
		return undefined;
	}

	return decodeEntities( title );
}

/**
 * Returns the ID of the Navigation Menu a slug resolves to, from the menus the
 * block has already loaded, so the label adds no request of its own.
 *
 * @param slug The Navigation Menu slug.
 * @return The menu ID, or undefined if it is not available yet.
 */
function getSlugNavigationMenuId( slug: string ): number | undefined {
	const { canUser, getEntityRecords, hasStartedResolution } =
		select( coreStore );

	// The block loads editable menus for users who can create them, and
	// published menus in view context for everyone else.
	const canCreate = canUser( 'create', {
		kind: 'postType',
		name: 'wp_navigation',
	} );
	if ( canCreate === undefined ) {
		return undefined;
	}

	const navigationMenus = getEntityRecords(
		'postType',
		'wp_navigation',
		canCreate
			? PRELOADED_NAVIGATION_MENUS_QUERY
			: VIEW_NAVIGATION_MENUS_QUERY
	) as NavigationMenuRecord[] | null;
	const navigationMenuFromCollection = getNavigationMenuBySlug(
		navigationMenus,
		slug
	);

	// The block asks the server for a slug the loaded menus cannot resolve.
	// Read that query only once the block has made it, so that reading it
	// here doesn't make it.
	const slugQueryArgs = getNavigationMenusBySlugArgs( slug, canCreate );
	const navigationMenusMatchingSlug = hasStartedResolution(
		'getEntityRecords',
		slugQueryArgs
	)
		? ( getEntityRecords( ...slugQueryArgs ) as
				NavigationMenuRecord[] | null )
		: null;

	// As in `useNavigationMenu()`, a published menu wins over a draft.
	return getQueriedNavigationMenu(
		navigationMenuFromCollection
			? [
					navigationMenuFromCollection,
					...( navigationMenusMatchingSlug ?? [] ),
				]
			: navigationMenusMatchingSlug
	)?.id;
}
