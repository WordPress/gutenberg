<?php
/**
 * Server-side rendering of the `core/freeform` block.
 *
 * @package WordPress
 */

/**
 * Marks aligned images in Classic content for block themes.
 *
 * @since 7.3.0
 *
 * @param string $block_content The rendered Classic content.
 * @return string The filtered block content.
 */
function block_core_freeform_add_image_class( $block_content ) {
	if ( ! is_string( $block_content ) || ! str_contains( $block_content, 'align' ) || ! wp_is_block_theme() ) {
		return $block_content;
	}

	$processor = new WP_HTML_Tag_Processor( $block_content );
	while ( $processor->next_tag( 'IMG' ) ) {
		if ( $processor->has_class( 'alignleft' ) || $processor->has_class( 'alignright' ) || $processor->has_class( 'aligncenter' ) ) {
			$processor->add_class( 'wp-block-freeform__image' );
		}
	}

	// Undelimited Classic content has no registered block to enqueue its styles.
	$html = $processor->get_updated_html();
	if ( $html !== $block_content && wp_should_load_separate_core_block_assets() ) {
		wp_enqueue_style( 'wp-block-freeform' );
	}

	return $html;
}

add_filter( 'render_block_core/freeform', 'block_core_freeform_add_image_class' );
// Legacy content without block delimiters has a null block name.
add_filter( 'render_block_', 'block_core_freeform_add_image_class' );

/**
 * Registers the `core/freeform` block on the server.
 *
 * @since 7.3.0
 */
function register_block_core_freeform() {
	register_block_type_from_metadata( __DIR__ . '/freeform' );
}
add_action( 'init', 'register_block_core_freeform' );
