<?php
/**
 * Plugin Name: Gutenberg Test Iframed Service Worker
 * Plugin URI: https://github.com/WordPress/gutenberg
 * Author: Gutenberg Team
 *
 * @package gutenberg-test-iframed-service-worker
 */

// Served from wp-admin, so the service worker's scope covers the editor.
add_action(
	'wp_ajax_gutenberg_test_iframed_service_worker',
	static function () {
		header( 'Content-Type: text/javascript' );
		readfile( plugin_dir_path( __FILE__ ) . 'iframed-service-worker/service-worker.js' );
		exit;
	}
);

// Only the service worker serves this stylesheet: the server answers 404.
add_action(
	'enqueue_block_assets',
	static function () {
		wp_enqueue_style(
			'iframed-service-worker',
			admin_url( 'gutenberg-test-iframed-service-worker.css' ),
			array(),
			null
		);
	}
);
