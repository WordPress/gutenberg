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
 * @param array    $query The current query vars.
 * @param WP_Block $block The block instance.
 *
 * @return array The modified query vars.
 */
function gutenberg_filter_query_block_include( $query, $block ) {
	if ( empty( $block->context['query']['include'] ) ) {
		return $query;
	}

	$included_post_ids = array_filter( wp_parse_id_list( $block->context['query']['include'] ) );
	if ( ! empty( $query['post__in'] ) ) {
		$included_post_ids = array_intersect( $included_post_ids, $query['post__in'] );
	}
	if ( ! empty( $query['post__not_in'] ) ) {
		$included_post_ids = array_diff( $included_post_ids, $query['post__not_in'] );
	}

	$query['post__in']            = ! empty( $included_post_ids ) ? array_values( $included_post_ids ) : array( 0 );
	$query['ignore_sticky_posts'] = 1;

	if ( isset( $query['orderby'] ) && 'include' === $query['orderby'] ) {
		$query['orderby'] = 'post__in';
	}

	return $query;
}

add_filter( 'query_loop_block_query_vars', 'gutenberg_filter_query_block_include', 10, 2 );
