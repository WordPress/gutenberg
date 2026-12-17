<?php
/**
 * Adds editor settings for WordPress 7.3.
 *
 * @package gutenberg
 */

/**
 * Adds the styles for the editor UI that renders inside the canvas, such as
 * block placeholders, to the resolved assets.
 *
 * These are the canvas styles without those for the content: the UI renders in
 * shadow DOM with only these styles, so that theme styles don't apply to it.
 *
 * @param array<string, mixed> $settings Block editor settings.
 * @return array<string, mixed> Block editor settings with the UI styles.
 *
 * @phpstan-param array{ __unstableResolvedAssets?: array<string, string>, ...<string, mixed> } $settings
 */
function gutenberg_add_canvas_ui_styles( $settings ) {
	global $wp_styles;

	$current_wp_styles     = wp_styles();
	$wp_styles             = new WP_Styles();
	$wp_styles->registered = $current_wp_styles->registered;

	ob_start();
	$wp_styles->do_items( array( 'wp-components', 'wp-block-editor-content', 'wp-block-library-editor' ) );
	$settings['__unstableResolvedAssets']['uiStyles'] = ob_get_clean();

	$wp_styles = $current_wp_styles;

	return $settings;
}
add_filter( 'block_editor_settings_all', 'gutenberg_add_canvas_ui_styles' );
