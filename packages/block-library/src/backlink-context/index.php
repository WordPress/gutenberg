<?php
/**
 * Server-side rendering of the `core/backlink-context` block.
 *
 * @package WordPress
 */

/**
 * Renders the sentence in the current post that links to the page being viewed.
 *
 * The sentence comes from the `block_core_backlink_context` filter, so the
 * block doesn't depend on how links are discovered or stored.
 *
 * @since 7.3.0
 *
 * @param array    $attributes Block attributes.
 * @param string   $content    Block default content.
 * @param WP_Block $block      Block instance.
 * @return string The sentence, or an empty string when there's none.
 */
function render_block_core_backlink_context( $attributes, $content, $block ) {
	if ( ! isset( $block->context['postId'] ) || ! is_singular() ) {
		return '';
	}

	$source_id = (int) $block->context['postId'];
	$target_id = (int) get_queried_object_id();
	if ( ! $source_id || ! $target_id || $source_id === $target_id ) {
		return '';
	}

	// The block can sit in any Query Loop, so don't quote a post the visitor
	// couldn't read.
	$source = get_post( $source_id );
	if ( ! $source || post_password_required( $source ) || ( ! is_post_publicly_viewable( $source ) && ! current_user_can( 'read_post', $source_id ) ) ) {
		return '';
	}

	/**
	 * Filters the sentence in a source post that links to a target post.
	 *
	 * @since 7.3.0
	 *
	 * @param string $context   The sentence. Empty by default.
	 * @param int    $source_id The post that holds the link.
	 * @param int    $target_id The post being linked to.
	 */
	$context = (string) apply_filters( 'block_core_backlink_context', '', $source_id, $target_id );
	$context = trim( $context );
	if ( '' === $context ) {
		return '';
	}

	$text = esc_html( $context );
	if ( ! empty( $attributes['isLink'] ) ) {
		$text = sprintf( '<a href="%1$s">%2$s</a>', esc_url( get_permalink( $source_id ) ), $text );
	}

	return sprintf( '<p %1$s>%2$s</p>', get_block_wrapper_attributes(), $text );
}

/**
 * Registers the `core/backlink-context` block on the server.
 *
 * @since 7.3.0
 */
function register_block_core_backlink_context() {
	register_block_type_from_metadata(
		__DIR__ . '/backlink-context',
		array(
			'render_callback' => 'render_block_core_backlink_context',
		)
	);
}
add_action( 'init', 'register_block_core_backlink_context' );
