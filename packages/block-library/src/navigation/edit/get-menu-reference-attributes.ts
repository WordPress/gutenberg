import { normalizeNavigationMenuSlug } from '../get-navigation-menu-by-slug';

/**
 * The part of a Navigation Menu record a reference is built from.
 *
 * A menu may come from the Navigation Menus collection, from a newly created
 * record, or from the Navigation fallback.
 */
export type SelectedNavigationMenu = {
	id?: number;
	slug?: string;
};

type NavigationMenuReference = {
	ref?: number;
	slug?: string;
};

/**
 * Works out how a Navigation block should reference a Navigation Menu.
 *
 * With slug references enabled every reference the editor writes is a slug,
 * because a slug is portable between sites and a post ID is not. That covers
 * picking a menu, creating one and the Navigation fallback. A block saved
 * with a `ref` keeps it until a menu is picked for it, which writes a slug
 * even when the same menu is picked again. A menu with no slug yet, such as
 * a draft created before slugs were enabled, can only be referenced by `ref`.
 *
 * Without slug references this is the `ref` the block has always saved.
 *
 * @param options                The reference being made.
 * @param options.menu           The Navigation Menu that was selected, if there is one.
 * @param options.ref            The post ID the block currently references.
 * @param options.slug           The slug the block currently references.
 * @param options.resolvedMenuId The post ID the current reference resolves to.
 * @param options.preferSlug     Whether slug references are enabled.
 *
 * @return The attributes to set, or `undefined` when the reference already stands.
 */
export default function getMenuReferenceAttributes( {
	menu,
	ref,
	slug,
	resolvedMenuId,
	preferSlug = false,
}: {
	menu?: SelectedNavigationMenu | null;
	ref?: number;
	slug?: string;
	resolvedMenuId?: number;
	preferSlug?: boolean;
} ): NavigationMenuReference | undefined {
	if ( ! preferSlug || ! menu ) {
		return { ref: menu?.id, slug: undefined };
	}

	// The reference may already resolve to this menu, as it does when a
	// hand authored `Header Menu` created the `header-menu` the server
	// stored. Leave the slug as it was authored then, rather than rewriting
	// saved markup to no effect.
	const isSameMenu =
		!! slug &&
		( ( menu.id !== undefined && menu.id === resolvedMenuId ) ||
			( !! menu.slug &&
				normalizeNavigationMenuSlug( menu.slug ) ===
					normalizeNavigationMenuSlug( slug ) ) );

	if ( isSameMenu ) {
		return ref === undefined ? undefined : { slug, ref: undefined };
	}

	if ( menu.slug ) {
		return { slug: menu.slug, ref: undefined };
	}

	return { ref: menu.id, slug: undefined };
}
