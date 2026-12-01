<?php
/**
 * Plugin Name: Gutenberg Test Admin Only Editor Styles
 * Plugin URI: https://github.com/WordPress/gutenberg
 * Author: Gutenberg Team
 *
 * Registers a block whose editor stylesheet is registered on
 * `enqueue_block_assets` only in wp-admin, and on `enqueue_block_editor_assets`
 * elsewhere, as Jetpack does for its blocks.
 *
 * @package gutenberg-test-admin-only-editor-styles
 */

add_action(
	'init',
	static function () {
		register_block_type(
			'gutenberg-test/admin-only-editor-styles',
			array(
				'title'                => 'Admin Only Editor Styles',
				'editor_style_handles' => array( 'gutenberg-test-admin-only-editor-styles' ),
			)
		);
	}
);

/**
 * Registers the block's editor stylesheet.
 */
function gutenberg_test_register_admin_only_editor_styles() {
	wp_register_style(
		'gutenberg-test-admin-only-editor-styles',
		plugins_url( 'admin-only-editor-styles/editor.css', __FILE__ ),
		array(),
		'1'
	);
}

if ( is_admin() ) {
	add_action( 'enqueue_block_assets', 'gutenberg_test_register_admin_only_editor_styles' );
} else {
	add_action( 'enqueue_block_editor_assets', 'gutenberg_test_register_admin_only_editor_styles' );
}
