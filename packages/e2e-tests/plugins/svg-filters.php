<?php
/**
 * Plugin Name: Gutenberg Test SVG Filters
 * Plugin URI: https://github.com/WordPress/gutenberg
 * Author: Gutenberg Team
 *
 * @package gutenberg-test-svg-filters
 */

/**
 * Registers a motion blur and a grain filter.
 */
function gutenberg_test_register_svg_filters() {
	register_block_svg_filter(
		'gutenberg-test/motion-blur',
		array(
			'label'      => 'Motion blur',
			'primitives' => '<feGaussianBlur stdDeviation="12 0" />',
			// Let the blur spread sideways only.
			'attributes' => array(
				'x'      => '-10%',
				'y'      => '0%',
				'width'  => '120%',
				'height' => '100%',
			),
		)
	);

	register_block_svg_filter(
		'gutenberg-test/grain',
		array(
			'label'      => 'Grain',
			'primitives' => '<feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="3" stitchTiles="stitch" result="noise" /><feColorMatrix in="noise" type="saturate" values="0" result="grayNoise" /><feBlend in="SourceGraphic" in2="grayNoise" mode="soft-light" result="grainy" /><feComposite in="grainy" in2="SourceGraphic" operator="in" />',
		)
	);
}
add_action( 'init', 'gutenberg_test_register_svg_filters' );
