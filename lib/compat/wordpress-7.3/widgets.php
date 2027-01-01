<?php
/**
 * Widgets compatibility functions for WordPress 7.3.
 *
 * @package gutenberg
 */

/**
 * Tells the widget editors whether the current user can use unfiltered HTML.
 *
 * The post and site editors read this from the REST API links of the entity
 * being edited. The widget editors have no such entity, so without this the
 * Custom HTML block treats every user there as unable to use unfiltered HTML.
 *
 * @link https://github.com/WordPress/gutenberg/issues/38212
 *
 * @param array                   $settings Block editor settings.
 * @param WP_Block_Editor_Context $context  The current block editor context.
 * @return array Filtered block editor settings.
 */
function gutenberg_add_unfiltered_html_setting_to_widget_editors( $settings, $context ) {
	if ( in_array( $context->name, array( 'core/edit-widgets', 'core/customize-widgets' ), true ) ) {
		$settings['__experimentalCanUserUseUnfilteredHTML'] = current_user_can( 'unfiltered_html' );
	}

	return $settings;
}
add_filter( 'block_editor_settings_all', 'gutenberg_add_unfiltered_html_setting_to_widget_editors', 0, 2 );
