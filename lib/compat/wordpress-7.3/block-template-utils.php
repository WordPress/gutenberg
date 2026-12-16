<?php
/**
 * Block template utilities for WordPress 7.3.
 *
 * @package gutenberg
 */

/**
 * Removes the templates the `theme_templates` filter took out of the list of
 * templates a post type can use.
 *
 * `get_block_templates()` reads the templates a post type can use from the
 * theme's `customTemplates` and from the template files themselves, so it does
 * not see what the `theme_templates` filter adds or removes. The post editor
 * builds its template picker from this list, which left it offering templates
 * that the posts endpoint then rejects on save, since `check_template()`
 * validates against the filtered list.
 *
 * Only a query for the templates of one post type is filtered. A query without
 * a `post_type`, such as the site editor's template list, asks for every
 * template rather than the ones a post can use, so it is left alone.
 *
 * Only the templates the filter actually removed are dropped, rather than
 * every template missing from the filtered list, so that a theme whose
 * templates `WP_Theme::get_post_templates()` does not cover in the first place
 * keeps answering as it did.
 *
 * @since 7.3.0
 *
 * @see WP_Theme::get_page_templates()
 * @see WP_REST_Posts_Controller::check_template()
 *
 * @param WP_Block_Template[] $query_result  Array of found block templates.
 * @param array<string,mixed> $query         Arguments the templates were queried with.
 * @param string              $template_type Template type. Either 'wp_template' or 'wp_template_part'.
 * @return WP_Block_Template[] The templates the post type can use.
 */
function gutenberg_apply_theme_templates_filter_to_block_templates( $query_result, $query, $template_type ) {
	if ( 'wp_template' !== $template_type || ! isset( $query['post_type'] ) || ! is_string( $query['post_type'] ) ) {
		return $query_result;
	}

	$post_type = $query['post_type'];

	/*
	 * Both lookups below query the block templates again, so a request with
	 * nothing hooked to either filter returns before paying for them.
	 */
	if ( ! has_filter( 'theme_templates' ) && ! has_filter( "theme_{$post_type}_templates" ) ) {
		return $query_result;
	}

	/*
	 * A callback on either filter is free to query the templates of a post type
	 * itself, which would land back here and run the filters again without end.
	 * The post types being filtered are remembered, so that a re-entrant call
	 * returns the templates it was given.
	 */
	/** @var array<string,true> $filtered_post_types */
	static $filtered_post_types = array();

	if ( isset( $filtered_post_types[ $post_type ] ) ) {
		return $query_result;
	}

	$filtered_post_types[ $post_type ] = true;
	$theme                             = wp_get_theme();

	try {
		/*
		 * `get_post_templates()` is the same list without the filter applied, so
		 * the difference between the two is what the filter removed.
		 */
		$all_templates = $theme->get_post_templates();
		$all_templates = isset( $all_templates[ $post_type ] ) ? $all_templates[ $post_type ] : array();

		/*
		 * The post being edited is not part of the query, so these are the
		 * templates the filter allows for the post type as a whole.
		 */
		$allowed_templates = $theme->get_page_templates( null, $post_type );
	} finally {
		unset( $filtered_post_types[ $post_type ] );
	}

	$removed_templates = array_diff_key( $all_templates, $allowed_templates );

	if ( empty( $removed_templates ) ) {
		return $query_result;
	}

	return array_values(
		array_filter(
			$query_result,
			static function ( $template ) use ( $removed_templates ) {
				return ! isset( $removed_templates[ $template->slug ] );
			}
		)
	);
}
add_filter( 'get_block_templates', 'gutenberg_apply_theme_templates_filter_to_block_templates', 10, 3 );
