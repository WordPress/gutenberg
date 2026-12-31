import type { Block } from '@wordpress/blocks';

/**
 * "Kind" of the navigation post.
 */
export const KIND = 'root';

/**
 * "post type" of the navigation post.
 */
export const WIDGET_AREA_ENTITY_TYPE = 'sidebar';

/**
 * "post type" of the widget area post.
 */
export const POST_TYPE = 'postType';

/**
 * Builds an ID for a new widget area post.
 *
 * @param widgetAreaId Widget area id.
 * @return An ID.
 */
export const buildWidgetAreaPostId = ( widgetAreaId: string ) =>
	`widget-area-${ widgetAreaId }`;

/**
 * Builds an ID for a global widget areas post.
 *
 * @return An ID.
 */
export const buildWidgetAreasPostId = () => `widget-areas`;

/**
 * Builds a query to resolve sidebars.
 *
 * @return Query.
 */
export function buildWidgetAreasQuery() {
	return {
		per_page: -1,
	};
}

/**
 * Builds a query to resolve widgets.
 *
 * @return Query.
 */
export function buildWidgetsQuery() {
	return {
		per_page: -1,
		_embed: 'about',
	};
}

/**
 * Creates a stub post with given id and set of blocks. Used as a governing entity records
 * for all widget areas.
 *
 * @param id     Post ID.
 * @param blocks The list of blocks.
 * @return A stub post object formatted in compliance with the data layer.
 */
export const createStubPost = ( id: string, blocks: Block[] ) => ( {
	id,
	slug: id,
	status: 'draft',
	type: 'page',
	blocks,
	meta: {
		widgetAreaId: id,
	},
} );
