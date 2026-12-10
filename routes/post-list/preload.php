<?php
/**
 * REST API preload paths for the post-list route.
 *
 * @package gutenberg
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

return static function ( $params ) {
	$post_type = isset( $params['type'] ) ? sanitize_key( $params['type'] ) : '';
	if ( '' === $post_type || ! post_type_exists( $post_type ) ) {
		return array();
	}

	return array(
		add_query_arg(
			array(
				'kind' => 'postType',
				'name' => $post_type,
			),
			'/wp/v2/entity-fields'
		),
	);
};
