<?php
/**
 * Block template compatibility for WordPress 7.3.
 *
 * @package gutenberg
 */

/**
 * Supplies the assigned posts page as the default block context outside the loop.
 *
 * @param array<string, mixed> $context      Block context.
 * @param array<string, mixed> $parsed_block Parsed block.
 * @param WP_Block|null        $parent_block Parent block, or null for a top-level block.
 * @return array<string, mixed> Filtered block context.
 */
function gutenberg_render_posts_page_context( $context, $parsed_block, $parent_block ) {
	global $wp_query;

	// Nested blocks inherit this context unless a parent supplies its own.
	if ( null !== $parent_block || ! ( $wp_query instanceof WP_Query ) || ! $wp_query->is_posts_page || in_the_loop() ) {
		return $context;
	}

	// Preserve an explicitly supplied post instead of replacing it with the posts page.
	if ( isset( $context['postId'] ) && ( $wp_query->post->ID ?? null ) !== $context['postId'] ) {
		return $context;
	}

	$page = get_queried_object();
	if ( $page instanceof WP_Post && is_post_publicly_viewable( $page ) ) {
		$context['postId']   = $page->ID;
		$context['postType'] = $page->post_type;
	}

	return $context;
}
// Run before Post Template supplies each loop item's context at priority 1.
add_filter( 'render_block_context', 'gutenberg_render_posts_page_context', 0, 3 );
