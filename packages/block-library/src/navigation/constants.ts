export const DEFAULT_BLOCK = {
	name: 'core/navigation-link',
	attributes: {
		kind: 'post-type',
		type: 'page',
	},
};

export const PRIORITIZED_INSERTER_BLOCKS = [
	'core/navigation-link/page',
	'core/navigation-link/custom-link',
];

// These parameters must be kept aligned with those in
// lib/compat/wordpress-6.3/navigation-block-preloading.php
// and
// edit-site/src/components/sidebar-navigation-screen-navigation-menus/constants.js
export const PRELOADED_NAVIGATION_MENUS_QUERY = {
	per_page: 100,
	status: [ 'publish', 'draft' ],
	order: 'desc',
	orderby: 'date',
};

export const VIEW_NAVIGATION_MENUS_QUERY = {
	per_page: 100,
	status: 'publish',
	context: 'view',
	order: 'desc',
	orderby: 'date',
};

/**
 * Asks the server for the Navigation Menus holding an exact slug.
 *
 * The loaded menus are capped at 100 and are matched against client side, so
 * they cannot resolve every slug. This query is only made when they do not
 * match, see `useNavigationMenu()`.
 *
 * The server sanitizes the `slug` parameter, so it matches the menu the front
 * end renders. WordPress keeps the slug of a published `wp_navigation` post
 * unique, suffixing it on publish if any other menu holds it, but it leaves
 * draft slugs alone. So at most one published menu matches, but any number of
 * drafts can match beside it, and every page is fetched so that they cannot
 * push the published menu out of the response.
 *
 * Users who can only view menus cannot ask for drafts, so they get the same
 * published, view context query as `VIEW_NAVIGATION_MENUS_QUERY`.
 */
const EDITABLE_NAVIGATION_MENUS_BY_SLUG_QUERY = {
	per_page: -1,
	status: [ 'publish', 'draft' ],
};

const VIEW_NAVIGATION_MENUS_BY_SLUG_QUERY = {
	per_page: -1,
	status: 'publish',
	context: 'view',
};

/**
 * Builds the `getEntityRecords` arguments for the Navigation Menus holding a
 * slug, so that the query is made and invalidated with the same arguments.
 *
 * @param slug         The slug to ask the server for.
 * @param canEditMenus Whether the user loads menus for editing, and so can
 *                     ask for drafts.
 *
 * @return The `getEntityRecords` arguments.
 */
export const getNavigationMenusBySlugArgs = (
	slug?: string,
	canEditMenus = true
): [ string, string, Record< string, unknown > ] => [
	'postType',
	'wp_navigation',
	{
		...( canEditMenus
			? EDITABLE_NAVIGATION_MENUS_BY_SLUG_QUERY
			: VIEW_NAVIGATION_MENUS_BY_SLUG_QUERY ),
		slug: slug ? [ slug ] : [],
	},
];

export const SELECT_NAVIGATION_MENUS_ARGS = [
	'postType',
	'wp_navigation',
	PRELOADED_NAVIGATION_MENUS_QUERY,
];

/**
 * Template part area identifier for navigation overlays.
 * This constant defines the area name used when registering and filtering
 * template parts that are specifically designed for navigation overlay layouts.
 */
export const NAVIGATION_OVERLAY_TEMPLATE_PART_AREA = 'navigation-overlay';
