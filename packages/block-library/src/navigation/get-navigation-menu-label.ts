import { select } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { decodeEntities } from '@wordpress/html-entities';
import {
	PRELOADED_NAVIGATION_MENUS_QUERY,
	VIEW_NAVIGATION_MENUS_QUERY,
} from './constants';
import getNavigationMenuBySlug from './get-navigation-menu-by-slug';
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

	if ( slug ) {
		return getSlugNavigationMenuLabel( slug );
	}

	if ( ! ref ) {
		return undefined;
	}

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
 * Returns the title of the Navigation Menu a slug resolves to, from the menus
 * the block has already loaded, so the label adds no request of its own.
 *
 * @param slug The Navigation Menu slug.
 * @return The decoded menu title, or undefined if it is not available yet.
 */
function getSlugNavigationMenuLabel( slug: string ): string | undefined {
	const { canUser, getEntityRecords } = select( coreStore );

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

	// Both carry the rendered title, which is all a label needs.
	const title = getNavigationMenuBySlug( navigationMenus, slug )?.title
		?.rendered;

	return title ? decodeEntities( title ) : undefined;
}
