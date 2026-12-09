<?php
/**
 * Preload paths for the entity fields of the routes of the experimental pages:
 * the extensible site editor and the media editor.
 *
 * @package gutenberg
 */

/**
 * Returns the paths that serve the fields of the given post types, skipping
 * the post types that are not registered.
 *
 * A path must match the request of the `getFieldsConfig` core data resolver,
 * see packages/core-data/src/resolvers.ts.
 *
 * @param string[] $post_types The post types.
 * @return string[] One path of the `wp/v2/entity-fields` route per post type, in the
 *                  order the post types are given, without duplicates.
 */
function _gutenberg_get_post_type_fields_preload_paths( $post_types ) {
	$paths = array();
	foreach ( array_unique( $post_types ) as $post_type ) {
		if ( ! post_type_exists( $post_type ) ) {
			continue;
		}
		$paths[] = add_query_arg(
			array(
				'kind' => 'postType',
				'name' => $post_type,
			),
			'/wp/v2/entity-fields'
		);
	}

	return $paths;
}

/**
 * Returns the post types whose fields the matched route lists or edits.
 *
 * The routes are the entry points in /routes whose screens make up the
 * extensible site editor and the media editor page. A route that shows no
 * post fields, such as `/styles`, contributes no post type. The paths without
 * a screen of their own (`/templates`, `/patterns`, `/types/$type`, …)
 * redirect client-side to their list route, and are what the menu items of
 * the page link to, so they preload what the list they land on needs.
 *
 * @param array<string, mixed>|null $matched_route Matched route definition, or null if unmatched.
 * @param array<string, string>     $route_params  Decoded path parameters extracted from the matched route.
 * @return string[] The post types, empty for any other route.
 */
function _gutenberg_get_route_post_types( $matched_route, $route_params = array() ) {
	if ( ! is_array( $matched_route ) || ! isset( $matched_route['path'] ) || ! is_string( $matched_route['path'] ) ) {
		return array();
	}

	switch ( $matched_route['path'] ) {
		case '/types/$type':
		case '/types/$type/list/$slug':
		case '/types/$type/edit/$':
		case '/types/$type/new':
			$post_type = isset( $route_params['type'] ) ? sanitize_key( $route_params['type'] ) : '';
			return '' === $post_type ? array() : array( $post_type );
		case '/templates':
		case '/templates/list/$activeView':
			return array( 'wp_template' );
		case '/template-parts':
		case '/template-parts/list/$area':
			return array( 'wp_template_part' );
		case '/patterns':
		case '/patterns/list/$type':
			return array( 'wp_block' );
		case '/navigation':
		case '/navigation/list':
		case '/navigation/edit/$id':
			return array( 'wp_navigation' );
		case '/media-editor/$id':
			return array( 'attachment' );
	}

	return array();
}

/**
 * Returns the paths of the view config the matched route resolves before
 * it renders.
 *
 * Only the media editor route does: its loader resolves the `form` of the
 * attachment view config, see routes/media-editor/route.ts. A path must match
 * the request of the `getViewConfig` core data resolver, `_fields` included.
 *
 * @param array<string, mixed>|null $matched_route Matched route definition, or null if unmatched.
 * @return string[] The paths of the `wp/v2/view-config` route, empty for any other route.
 */
function _gutenberg_get_route_view_config_preload_paths( $matched_route ) {
	if ( ! is_array( $matched_route ) || ! isset( $matched_route['path'] ) || '/media-editor/$id' !== $matched_route['path'] ) {
		return array();
	}

	return array( '/wp/v2/view-config?kind=postType&name=attachment&_fields=form' );
}

/**
 * Appends the entity-fields and view-config preload paths for the matched route
 * to the page's REST preload list.
 *
 * @param array<string|string[]>    $preload_paths Existing paths to preload.
 * @param array<string, mixed>|null $matched_route Matched route definition, or null if unmatched.
 * @param array<string, string>     $route_params  Decoded path parameters extracted from the matched route.
 * @return array<string|string[]> Preload paths with route-specific paths appended.
 */
function _gutenberg_add_route_entity_fields_preload_paths( $preload_paths, $matched_route = null, $route_params = array() ) {
	$route_paths = array_merge(
		_gutenberg_get_post_type_fields_preload_paths( _gutenberg_get_route_post_types( $matched_route, $route_params ) ),
		_gutenberg_get_route_view_config_preload_paths( $matched_route )
	);

	return array_merge( $preload_paths, $route_paths );
}
add_filter( 'gutenberg_site_editor_v2_preload_paths', '_gutenberg_add_route_entity_fields_preload_paths', 10, 3 );
add_filter( 'gutenberg_media_editor_wp_admin_preload_paths', '_gutenberg_add_route_entity_fields_preload_paths', 10, 3 );
