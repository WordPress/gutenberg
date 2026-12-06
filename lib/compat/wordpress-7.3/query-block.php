<?php
/**
 * Temporary compatibility code for new functionalities/changes related to the query block.
 *
 * @package gutenberg
 */

/**
 * Filters the query loop block query vars to support the `include` query
 * property, the same way the REST API supports `include` and `orderby=include`.
 *
 * @param array<string, mixed> $query The current query vars.
 * @param WP_Block             $block The block instance.
 *
 * @return array<string, mixed> The modified query vars.
 */
function gutenberg_filter_query_block_include( $query, $block ) {
	$block_query = $block->context['query'] ?? null;
	if ( ! is_array( $block_query ) || empty( $block_query['include'] ) || ! is_array( $block_query['include'] ) ) {
		return $query;
	}

	$included_post_ids = array_filter( wp_parse_id_list( $block_query['include'] ) );
	if ( ! empty( $query['post__in'] ) && is_array( $query['post__in'] ) ) {
		$included_post_ids = array_intersect( $included_post_ids, wp_parse_id_list( $query['post__in'] ) );
	}
	if ( ! empty( $query['post__not_in'] ) && is_array( $query['post__not_in'] ) ) {
		$included_post_ids = array_diff( $included_post_ids, wp_parse_id_list( $query['post__not_in'] ) );
	}

	$query['post__in']            = ! empty( $included_post_ids ) ? array_values( $included_post_ids ) : array( 0 );
	$query['ignore_sticky_posts'] = 1;

	if ( isset( $query['orderby'] ) && 'include' === $query['orderby'] ) {
		$query['orderby'] = 'post__in';
	}

	return $query;
}

add_filter( 'query_loop_block_query_vars', 'gutenberg_filter_query_block_include', 10, 2 );
