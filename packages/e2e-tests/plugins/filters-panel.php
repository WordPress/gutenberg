<?php
/**
 * Plugin Name: Gutenberg Test Filters Panel
 * Plugin URI: https://github.com/WordPress/gutenberg
 * Author: Gutenberg Team
 *
 * Adds a motion blur control to the block inspector's Filters panel, the way
 * a plugin can ship its own SVG filter next to Duotone.
 *
 * @package gutenberg-test-filters-panel
 */

/**
 * Enqueues the editor script.
 */
function gutenberg_test_filters_panel_enqueue() {
	wp_enqueue_script(
		'gutenberg-test-filters-panel',
		plugins_url( 'filters-panel/index.js', __FILE__ ),
		array(
			'wp-block-editor',
			'wp-blocks',
			'wp-components',
			'wp-compose',
			'wp-element',
			'wp-hooks',
		),
		filemtime( plugin_dir_path( __FILE__ ) . 'filters-panel/index.js' ),
		true
	);
}
add_action( 'enqueue_block_editor_assets', 'gutenberg_test_filters_panel_enqueue' );

/**
 * Adds the motion blur class and prints its filter once on the front end.
 *
 * @param string $block_content Rendered block content.
 * @param array  $block         Block object.
 * @return string Filtered block content.
 */
function gutenberg_test_filters_panel_render( $block_content, $block ) {
	if ( empty( $block['attrs']['motionBlur'] ) ) {
		return $block_content;
	}

	$tags = new WP_HTML_Tag_Processor( $block_content );
	if ( $tags->next_tag() ) {
		$tags->add_class( 'is-e2e-motion-blur' );
	}

	if ( ! wp_style_is( 'gutenberg-test-filters-panel' ) ) {
		wp_register_style( 'gutenberg-test-filters-panel', false, array(), '1.0' );
		wp_add_inline_style( 'gutenberg-test-filters-panel', '.is-e2e-motion-blur img { filter: url(#e2e-motion-blur); }' );
		wp_enqueue_style( 'gutenberg-test-filters-panel' );
		add_action( 'wp_footer', 'gutenberg_test_filters_panel_print_svg' );
	}

	return $tags->get_updated_html();
}
add_filter( 'render_block', 'gutenberg_test_filters_panel_render', 10, 2 );

/**
 * Prints the motion blur filter.
 */
function gutenberg_test_filters_panel_print_svg() {
	echo '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" focusable="false" role="none" style="visibility: hidden; position: absolute; left: -9999px; overflow: hidden;"><filter id="e2e-motion-blur" x="-10%" y="0" width="120%" height="100%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="12 0" /></filter></svg>';
}
