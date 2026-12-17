<?php
/**
 * Plugin Name: Gutenberg Test Theme Templates Filter
 * Plugin URI: https://github.com/WordPress/gutenberg
 * Author: Gutenberg Team
 *
 * @package gutenberg-test-theme-templates-filter
 */

/**
 * Adds a template with the `theme_templates` filter, as plugins and themes do
 * for templates that have no block template.
 *
 * @param string[] $post_templates Array of template header names keyed by the template file name.
 * @return string[] The templates, with the filtered one.
 */
function gutenberg_test_theme_templates_filter( $post_templates ) {
	$post_templates['e2e-filtered-template'] = 'Filtered Template';
	return $post_templates;
}
add_filter( 'theme_templates', 'gutenberg_test_theme_templates_filter' );
