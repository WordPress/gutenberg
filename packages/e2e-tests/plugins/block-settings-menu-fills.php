<?php
/**
 * Plugin Name: Gutenberg Test Plugin, Block Settings Menu Fills
 * Plugin URI: https://github.com/WordPress/gutenberg
 * Author: Gutenberg Team
 *
 * @package gutenberg-test-plugin-block-settings-menu-fills
 */

/**
 * Registers the script adding items to the block Options menu.
 */
function enqueue_block_settings_menu_fills_plugin_script() {
	wp_enqueue_script(
		'gutenberg-test-block-settings-menu-fills',
		plugins_url( 'block-settings-menu-fills/index.js', __FILE__ ),
		array(
			'wp-block-editor',
			'wp-components',
			'wp-data',
			'wp-editor',
			'wp-element',
			'wp-notices',
			'wp-plugins',
			'wp-primitives',
		),
		filemtime( plugin_dir_path( __FILE__ ) . 'block-settings-menu-fills/index.js' ),
		true
	);
}

add_action( 'enqueue_block_editor_assets', 'enqueue_block_settings_menu_fills_plugin_script' );
