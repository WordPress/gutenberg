<?php
/**
 * Plugin Name:       Docx Review
 * Description:       Import Word and Google Docs files with their tracked changes and comments as suggestions and notes, and export them back to Word.
 * Requires at least: 7.0
 * Requires PHP:      7.4
 * Requires Plugins:  gutenberg
 * Version:           0.1.0
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       docx-review
 *
 * @package docx-review
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'DOCX_REVIEW_VERSION', '0.1.0' );
define( 'DOCX_REVIEW_FILE', __FILE__ );

require_once __DIR__ . '/includes/class-docx-review-authors.php';
require_once __DIR__ . '/includes/class-docx-review-remapper.php';
require_once __DIR__ . '/includes/class-docx-review-storage.php';
require_once __DIR__ . '/includes/class-docx-review-conflict.php';
require_once __DIR__ . '/includes/class-docx-review-journal.php';
require_once __DIR__ . '/includes/class-docx-review-importer.php';
require_once __DIR__ . '/includes/class-docx-review-exporter.php';
require_once __DIR__ . '/includes/class-docx-review-rest-controller.php';
require_once __DIR__ . '/includes/class-docx-review-site-health.php';

/**
 * Whether Gutenberg is active with Suggestion mode on.
 *
 * @return bool
 */
function docx_review_is_supported() {
	return function_exists( 'gutenberg_is_experiment_enabled' ) &&
		function_exists( 'gutenberg_suggestions_enabled' ) &&
		class_exists( 'Gutenberg_Suggestion_Reconciler' ) &&
		gutenberg_is_experiment_enabled( 'gutenberg-suggestion-mode' );
}

/**
 * Says what is missing when the plugin cannot work.
 */
function docx_review_admin_notice() {
	if ( docx_review_is_supported() || ! current_user_can( 'activate_plugins' ) ) {
		return;
	}
	$message = function_exists( 'gutenberg_is_experiment_enabled' )
		? __( 'Docx Review needs Suggestion mode. Turn it on under Gutenberg > Experiments.', 'docx-review' )
		: __( 'Docx Review needs the Gutenberg plugin with Suggestion mode. Install and activate Gutenberg to import Word files.', 'docx-review' );
	wp_admin_notice(
		esc_html( $message ),
		array( 'type' => 'warning' )
	);
}
add_action( 'admin_notices', 'docx_review_admin_notice' );

/**
 * Registers the private meta and the REST routes.
 */
function docx_review_init() {
	Docx_Review_Authors::register();
	Docx_Review_Storage::register();
	Docx_Review_Journal::register();
	Docx_Review_Site_Health::register();
}
add_action( 'init', 'docx_review_init' );

/**
 * Registers the REST routes.
 */
function docx_review_rest_api_init() {
	if ( docx_review_is_supported() ) {
		( new Docx_Review_REST_Controller() )->register_routes();
	}
}
add_action( 'rest_api_init', 'docx_review_rest_api_init' );

/**
 * Loads the editor UI on posts that can hold suggestions.
 */
function docx_review_enqueue_editor_assets() {
	$post = get_post();
	if ( ! docx_review_is_supported() || ! $post || ! gutenberg_suggestions_enabled( $post ) ) {
		return;
	}
	$asset_file = __DIR__ . '/build/editor.asset.php';
	if ( ! is_readable( $asset_file ) ) {
		return;
	}
	$asset = require $asset_file;
	wp_enqueue_script(
		'docx-review-editor',
		plugins_url( 'build/editor.js', __FILE__ ),
		$asset['dependencies'],
		$asset['version'],
		array( 'in_footer' => true )
	);
	wp_set_script_translations( 'docx-review-editor', 'docx-review' );
	wp_add_inline_script(
		'docx-review-editor',
		'window.docxReviewSettings = ' . wp_json_encode(
			array(
				'maxFileSize'     => Docx_Review_Storage::max_file_size(),
				'fileLimitReason' => Docx_Review_Storage::file_limit_reason(),
				// 0 means no limit.
				'maxRequestSize'  => (int) wp_convert_hr_to_bytes( ini_get( 'post_max_size' ) ),
				'maxPayloadSize'  => GUTENBERG_SUGGESTION_PAYLOAD_MAX_BYTES,
				'readsZip'        => class_exists( 'ZipArchive' ),
			),
			JSON_HEX_TAG | JSON_UNESCAPED_SLASHES
		) . ';',
		'before'
	);
	wp_enqueue_style(
		'docx-review-editor',
		plugins_url( 'build/editor.css', __FILE__ ),
		array( 'wp-components' ),
		$asset['version']
	);
}
add_action( 'enqueue_block_editor_assets', 'docx_review_enqueue_editor_assets' );

/**
 * Hides the empty lines of skipped list levels in the canvas of every block
 * editor. This is about posts that were imported before, so it does not depend
 * on Suggestion mode, and the site editor gets it too.
 */
function docx_review_enqueue_canvas_style() {
	$asset_file = __DIR__ . '/build/canvas.asset.php';
	// The extensible site editor gets its assets from a REST request.
	if ( ! ( is_admin() || wp_is_serving_rest_request() ) || ! is_readable( $asset_file ) ) {
		return;
	}
	$asset = require $asset_file;
	// Styles of this action also go into the frame the content is in.
	wp_enqueue_style(
		'docx-review-canvas',
		plugins_url( 'build/canvas.css', __FILE__ ),
		array(),
		$asset['version']
	);
}
add_action( 'enqueue_block_assets', 'docx_review_enqueue_canvas_style' );

/**
 * Loads the script that marks those list items.
 */
function docx_review_enqueue_canvas_script() {
	$asset_file = __DIR__ . '/build/canvas.asset.php';
	if ( ! is_readable( $asset_file ) ) {
		return;
	}
	$asset = require $asset_file;
	wp_enqueue_script(
		'docx-review-canvas',
		plugins_url( 'build/canvas.js', __FILE__ ),
		$asset['dependencies'],
		$asset['version'],
		array( 'in_footer' => true )
	);
}
add_action( 'enqueue_block_editor_assets', 'docx_review_enqueue_canvas_script' );
