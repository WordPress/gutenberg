<?php
/**
 * WordPress 7.3 compatibility functions for the Gutenberg
 * editor plugin changes related to REST API.
 *
 * @package gutenberg
 */

/**
 * Registers the View Config REST API routes.
 *
 * Replaces the 7.2 registration so the route is served by the 7.3 controller.
 *
 * @return void
 */
function gutenberg_register_view_config_controller_endpoints_7_3() {
	$view_config_controller = new Gutenberg_REST_View_Config_Controller_7_3();
	$view_config_controller->register_routes();
}
remove_action( 'rest_api_init', 'gutenberg_register_view_config_controller_endpoints_7_2', PHP_INT_MAX );
add_action( 'rest_api_init', 'gutenberg_register_view_config_controller_endpoints_7_3', PHP_INT_MAX );

/**
 * Adds the `excerpt_length` parameter to the collection endpoints of post
 * types whose schema has an excerpt, the same condition the single post
 * endpoint uses.
 *
 * The single post endpoint has accepted `excerpt_length` since WordPress 6.6.
 * Accepting it on collections lets a block that lists several posts, such as
 * Latest Posts, request their excerpts at its own length in one request.
 *
 * Some post types, such as `wp_font_family`, are served by their own
 * controllers, which apply the same filter without the post type object.
 *
 * @link https://core.trac.wordpress.org/changeset/58065
 *
 * @param array<string, mixed> $query_params JSON Schema-formatted collection parameters.
 * @param WP_Post_Type|null    $post_type    Post type object, if passed by the controller.
 * @return array<string, mixed> Updated collection parameters.
 */
function gutenberg_add_excerpt_length_to_posts_collection_params( $query_params, $post_type = null ) {
	if ( ! $post_type instanceof WP_Post_Type ) {
		return $query_params;
	}

	$controller = $post_type->get_rest_controller();
	if ( ! $controller instanceof WP_REST_Posts_Controller ) {
		return $query_params;
	}

	$schema = $controller->get_item_schema();
	if ( isset( $schema['properties']['excerpt'] ) ) {
		$query_params['excerpt_length'] = array(
			'description' => __( 'Override the default excerpt length.', 'gutenberg' ),
			'type'        => 'integer',
		);
	}
	return $query_params;
}

/**
 * Registers the `excerpt_length` collection parameter for each post type
 * shown in the REST API.
 *
 * @return void
 */
function gutenberg_register_excerpt_length_collection_param() {
	foreach ( get_post_types( array( 'show_in_rest' => true ) ) as $post_type ) {
		add_filter( "rest_{$post_type}_collection_params", 'gutenberg_add_excerpt_length_to_posts_collection_params', 10, 2 );
	}
}
add_action( 'rest_api_init', 'gutenberg_register_excerpt_length_collection_param', 5 );

/**
 * Registers `has_theme_json` field for the active theme.
 *
 * Note: Backports into the wp-includes/rest-api/endpoints/class-wp-rest-themes-controller.php file.
 *
 * @return void
 */
function gutenberg_register_rest_theme_has_theme_json_fields() {
	register_rest_field(
		'theme',
		'has_theme_json',
		array(
			'get_callback' => static function () {
				return wp_theme_has_theme_json();
			},
			'schema'       => array(
				'description' => __( 'Whether the theme has a theme.json file.' ),
				'type'        => 'boolean',
				'readonly'    => true,
			),
		)
	);
}
add_action( 'rest_api_init', 'gutenberg_register_rest_theme_has_theme_json_fields' );
