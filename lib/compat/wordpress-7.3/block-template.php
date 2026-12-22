<?php
/**
 * Block template compatibility for WordPress 7.3.
 *
 * @package gutenberg
 */

/**
 * Uses the assigned posts page for its title and featured image outside the loop.
 *
 * @param array $context      Block context.
 * @param array $parsed_block Parsed block.
 * @return array Filtered block context.
 */
function gutenberg_render_posts_page_context( $context, $parsed_block ) {
	global $wp_query;

	if ( empty( $wp_query->is_posts_page ) || in_the_loop() ||
		! in_array( $parsed_block['blockName'], array( 'core/post-title', 'core/post-featured-image' ), true )
	) {
		return $context;
	}

	// Only replace the default context inherited from the first post.
	if ( isset( $context['postId'] ) && ( $wp_query->posts[0]->ID ?? null ) !== $context['postId'] ) {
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
add_filter( 'render_block_context', 'gutenberg_render_posts_page_context', 0, 2 );
