<?php
/**
 * Temporary compatibility code for new functionalities/changes related to the query block.
 *
 * @package gutenberg
 */

/**
 * Filters the query loop block query vars to use the post type of the current post.
 *
 * The saved post type is kept when the current one cannot be listed.
 *
 * Should live in `build_query_vars_from_query_block()` in `wp-includes/blocks.php`
 * when merged to Core.
 *
 * @since 7.3.0
 *
 * @param array<string, mixed> $query The current query vars.
 * @param WP_Block             $block The block instance.
 *
 * @return array<string, mixed> The modified query vars.
 */
function gutenberg_filter_query_block_match_current_post_type( $query, $block ) {
	$block_query = $block->context['query'] ?? null;

	if ( is_array( $block_query ) && ! empty( $block_query['matchCurrentPostType'] ) ) {
		$post_type = get_post_type();
		// Attachments use the `inherit` status, so listing them returns nothing.
		if ( $post_type && 'attachment' !== $post_type && is_post_type_viewable( $post_type ) ) {
			$query['post_type'] = $post_type;
		}
	}

	return $query;
}

add_filter( 'query_loop_block_query_vars', 'gutenberg_filter_query_block_match_current_post_type', 10, 2 );
