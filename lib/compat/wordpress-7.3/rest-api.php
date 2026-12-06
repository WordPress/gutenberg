<?php
/**
 * WordPress 7.3 compatibility functions for the Gutenberg
 * editor plugin changes related to REST API.
 *
 * @package gutenberg
 */

/**
 * Registers the Block Renderer REST API route, replacing the core one.
 *
 * @return void
 */
function gutenberg_register_block_renderer_controller_endpoints_7_3() {
	$block_renderer_controller = new Gutenberg_REST_Block_Renderer_Controller_7_3();
	$block_renderer_controller->register_routes();
}
add_action( 'rest_api_init', 'gutenberg_register_block_renderer_controller_endpoints_7_3', PHP_INT_MAX );
