<?php
/**
 * Block SVG filters API.
 *
 * @package gutenberg
 */

if ( ! function_exists( 'register_block_svg_filter' ) ) {
	/**
	 * Registers an SVG filter that blocks with filter support can apply.
	 *
	 * The filter shows up in the block inspector's Filters panel, next to
	 * Duotone, for blocks that support Duotone.
	 *
	 * Example:
	 *
	 *     register_block_svg_filter(
	 *         'my-plugin/motion-blur',
	 *         array(
	 *             'label'      => __( 'Motion blur', 'my-plugin' ),
	 *             'primitives' => '<feGaussianBlur stdDeviation="12 0" />',
	 *             'attributes' => array( 'x' => '-10%', 'width' => '120%' ),
	 *         )
	 *     );
	 *
	 * @see WP_Block_SVG_Filters_Registry::register()
	 *
	 * @param string $name Namespaced filter name, e.g. `my-plugin/motion-blur`.
	 * @param array  $args Filter arguments: `label`, `primitives` and
	 *                     optionally `attributes`.
	 * @return array|false The registered filter, or false on failure.
	 */
	function register_block_svg_filter( $name, $args ) {
		return WP_Block_SVG_Filters_Registry::get_instance()->register( $name, $args );
	}
}

if ( ! function_exists( 'unregister_block_svg_filter' ) ) {
	/**
	 * Unregisters an SVG filter.
	 *
	 * @param string $name Filter name.
	 * @return array|false The unregistered filter, or false on failure.
	 */
	function unregister_block_svg_filter( $name ) {
		return WP_Block_SVG_Filters_Registry::get_instance()->unregister( $name );
	}
}
