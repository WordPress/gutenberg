<?php
/**
 * Plugin Name: Gutenberg Test Media Text Style Variation
 * Plugin URI: https://github.com/WordPress/gutenberg
 * Author: Gutenberg Team
 *
 * @package gutenberg-test-media-text-style-variation
 */

/**
 * Registers a Media & Text style variation that sets an aspect ratio.
 */
function gutenberg_test_register_media_text_style_variation() {
	register_block_style(
		'core/media-text',
		array(
			'name'       => 'tall',
			'label'      => 'Tall',
			'style_data' => array(
				'dimensions' => array(
					'aspectRatio' => '3/4',
				),
			),
		)
	);
}
add_action( 'init', 'gutenberg_test_register_media_text_style_variation' );
