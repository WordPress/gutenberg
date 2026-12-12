<?php
/**
 * Group block overrides in synced patterns.
 *
 * Lets a Group block in a synced pattern allow overrides, so that each
 * instance of the pattern can have its own inner blocks inside that Group.
 * The Pattern block renders the overridden inner blocks on the front end.
 *
 * @package gutenberg
 */

/**
 * Adds the Group block to the blocks that support pattern overrides in the
 * editor, so that the Overrides control is shown for it in a synced pattern.
 *
 * The Group has no attributes to override: its override is its inner blocks.
 *
 * @param array $settings The block editor settings.
 * @return array The block editor settings with the Group block supported.
 */
function gutenberg_pattern_overrides_inner_blocks_editor_settings( $settings ) {
	$supported_attributes = $settings['__experimentalBlockBindingsSupportedAttributes'] ?? array();
	if ( ! is_array( $supported_attributes ) ) {
		$supported_attributes = array();
	}
	if ( ! isset( $supported_attributes['core/group'] ) ) {
		$supported_attributes['core/group'] = array();
	}
	$settings['__experimentalBlockBindingsSupportedAttributes'] = $supported_attributes;

	return $settings;
}
add_filter( 'block_editor_settings_all', 'gutenberg_pattern_overrides_inner_blocks_editor_settings' );
