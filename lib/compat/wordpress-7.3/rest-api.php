<?php
/**
 * WordPress 7.3 compatibility functions for the Gutenberg
 * editor plugin changes related to REST API.
 *
 * @package gutenberg
 */

/**
 * Registers the `author` parameter on autosave collection routes.
 *
 * WordPress 7.3 registers the parameter itself, in which case the route is
 * left as is.
 *
 * @since 7.3.0
 *
 * @see https://core.trac.wordpress.org/ticket/62057
 *
 * @param array<string, array<mixed>> $endpoints Registered routes and their handlers.
 * @return array<string, array<mixed>> Filtered routes.
 */
function gutenberg_register_autosaves_author_param( $endpoints ) {
	foreach ( $endpoints as $route => $handlers ) {
		if ( ! str_ends_with( $route, '/autosaves' ) ) {
			continue;
		}

		foreach ( $handlers as $key => $handler ) {
			if ( ! is_array( $handler ) ) {
				continue;
			}

			$callback = $handler['callback'] ?? null;
			$args     = $handler['args'] ?? array();

			if (
				! is_array( $callback ) ||
				! ( $callback[0] ?? null ) instanceof WP_REST_Autosaves_Controller ||
				'get_items' !== ( $callback[1] ?? null ) ||
				! is_array( $args ) ||
				isset( $args['author'] )
			) {
				continue;
			}

			// A controller with its own `get_items()` keeps answering for itself.
			$get_items = new ReflectionMethod( $callback[0], 'get_items' );
			if ( WP_REST_Autosaves_Controller::class !== $get_items->getDeclaringClass()->getName() ) {
				continue;
			}

			$args['author'] = array(
				'description' => __( 'Limit result set to autosaves assigned to specific authors.', 'gutenberg' ),
				'type'        => 'array',
				'items'       => array(
					'type'    => 'integer',
					'minimum' => 1,
				),
				'default'     => array(),
			);

			$handler['args'] = $args;
			// Marks the handler for gutenberg_get_autosaves_by_author().
			$handler['gutenberg_autosaves_author'] = true;

			$handlers[ $key ] = $handler;
		}

		$endpoints[ $route ] = $handlers;
	}

	return $endpoints;
}
add_filter( 'rest_endpoints', 'gutenberg_register_autosaves_author_param' );

/**
 * Answers an autosave collection request that is scoped by author.
 *
 * Queries the requested authors' autosaves directly, as WordPress 7.3 does,
 * rather than loading every revision of the parent post. Requests without
 * `author` fall through to the controller.
 *
 * @since 7.3.0
 *
 * @see https://core.trac.wordpress.org/ticket/62057
 *
 * @global wpdb $wpdb WordPress database abstraction object.
 *
 * @param mixed                $dispatch_result Dispatch result, will be used if not empty.
 * @param WP_REST_Request      $request         Request used to generate the response.
 * @param string               $route           Route matched for the request.
 * @param array<string, mixed> $handler         Route handler used for the request.
 * @return mixed The autosave collection, or the unchanged dispatch result.
 */
function gutenberg_get_autosaves_by_author( $dispatch_result, $request, $route, $handler ) {
	global $wpdb;

	$author_ids = $request['author'];

	if (
		null !== $dispatch_result ||
		empty( $handler['gutenberg_autosaves_author'] ) ||
		! is_array( $author_ids ) ||
		! $author_ids ||
		$request->is_method( 'HEAD' )
	) {
		return $dispatch_result;
	}

	$controller = is_array( $handler['callback'] ) ? $handler['callback'][0] : null;
	if ( ! $controller instanceof WP_REST_Autosaves_Controller || ! $wpdb instanceof wpdb ) {
		return $dispatch_result;
	}

	// The controller resolves template IDs such as `theme//slug`, but the method
	// is protected. The permission callback has already checked access.
	$get_parent = ( new ReflectionMethod( $controller, 'get_parent' ) )->getClosure( $controller );
	$parent     = $get_parent( $request['id'] );
	if ( ! $parent instanceof WP_Post ) {
		return $dispatch_result;
	}

	// Autosaves made before WordPress 3.6 have no "-v1" suffix, so match the prefix.
	$autosave_ids = $wpdb->get_col(
		$wpdb->prepare(
			"SELECT ID FROM %i WHERE post_parent = %d AND post_type = 'revision' AND post_status = 'inherit' AND post_name LIKE %s",
			$wpdb->posts,
			$parent->ID,
			$wpdb->esc_like( $parent->ID . '-autosave' ) . '%'
		)
	);
	if ( ! $autosave_ids ) {
		return rest_ensure_response( array() );
	}

	$autosaves = get_posts(
		array(
			'post_type'        => 'revision',
			'post_status'      => 'inherit',
			'post_parent'      => $parent->ID,
			'post__in'         => wp_parse_id_list( $autosave_ids ),
			'author__in'       => wp_parse_id_list( $author_ids ),
			'orderby'          => array(
				'date' => 'DESC',
				'ID'   => 'DESC',
			),
			'posts_per_page'   => -1,
			'suppress_filters' => true,
		)
	);

	$response     = array();
	$seen_authors = array();

	// Each author has at most one autosave; keep only the newest if not.
	foreach ( $autosaves as $autosave ) {
		if ( in_array( $autosave->post_author, $seen_authors, true ) ) {
			continue;
		}
		$seen_authors[] = $autosave->post_author;

		$data       = $controller->prepare_item_for_response( $autosave, $request );
		$response[] = $controller->prepare_response_for_collection( $data );
	}

	return rest_ensure_response( $response );
}
add_filter( 'rest_dispatch_request', 'gutenberg_get_autosaves_by_author', 10, 4 );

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
 * @see https://core.trac.wordpress.org/changeset/58065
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
