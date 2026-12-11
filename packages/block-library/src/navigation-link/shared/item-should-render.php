<?php
/**
 * Shared helper function for checking if navigation items should render.
 *
 * @package WordPress
 */

/**
 * Checks if a navigation item should render based on the status of the
 * post or term it links to.
 *
 * @since 7.0.0
 * @since 7.3.0 Links to terms that no longer exist are not rendered.
 *
 * @param array    $attributes The block attributes.
 * @param WP_Block $block      The parsed block.
 * @return bool True if the item should render, false otherwise.
 */
function block_core_shared_navigation_item_should_render( $attributes, $block ) {
	$navigation_link_has_id = isset( $attributes['id'] ) && is_numeric( $attributes['id'] );
	$kind                   = $attributes['kind'] ?? null;
	$type                   = $attributes['type'] ?? null;
	$is_post_type           = 'post-type' === $kind || in_array( $type, array( 'post', 'page' ), true );
	// Older links may have no `kind`, so fall back to `type` only then. A
	// custom link may still carry the `type` of the term it used to link to.
	$is_taxonomy = 'taxonomy' === $kind || ( empty( $kind ) && in_array( $type, array( 'category', 'tag' ), true ) );

	// Don't render the block's subtree if it is a draft or if the ID does not exist.
	if ( $is_post_type && $navigation_link_has_id ) {
		$post = get_post( $attributes['id'] );
		/**
		 * Filter allowed post_status for navigation link block to render.
		 *
		 * @since 6.8.0
		 *
		 * @param array    $post_status Array of allowed post statuses.
		 * @param array    $attributes  Block attributes.
		 * @param WP_Block $block       The parsed block.
		 */
		$allowed_post_status = (array) apply_filters(
			'render_block_core_navigation_link_allowed_post_status',
			array( 'publish' ),
			$attributes,
			$block
		);
		if ( ! $post || ! in_array( $post->post_status, $allowed_post_status, true ) ) {
			return false;
		}
	}

	/*
	 * Don't render the block's subtree if the term it links to does not exist,
	 * or its taxonomy is no longer registered, as the archive would be a 404.
	 * Term IDs are unique across taxonomies, so the term is looked up by ID
	 * alone. A term ID still shared by several taxonomies gives a different
	 * WP_Error, and the link keeps rendering.
	 */
	if ( $is_taxonomy && $navigation_link_has_id ) {
		$term = get_term( $attributes['id'] );
		if ( null === $term || ( is_wp_error( $term ) && 'invalid_taxonomy' === $term->get_error_code() ) ) {
			return false;
		}
	}

	return true;
}
