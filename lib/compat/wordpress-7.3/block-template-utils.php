<?php
/**
 * Block template utilities for WordPress 7.3.
 *
 * @package gutenberg
 */

/**
 * Registers post-type- and taxonomy-specific templates as default (reserved)
 * template types.
 *
 * When a theme template file follows the template hierarchy naming convention
 * for a registered post type or taxonomy (e.g. `archive-event.html`,
 * `single-event.html`, `taxonomy-genre.html`) but carries no explicit
 * `postTypes` metadata, `get_block_templates()` treats it as a generic custom
 * template and offers it for every post type. As a result an archive template
 * can wrongly appear in a singular post's template picker.
 *
 * Registering these hierarchy slugs as default template types marks them as
 * reserved, so they are no longer mistaken for generic custom templates. This
 * mirrors core's dynamic handling of post-format templates in
 * `get_default_block_template_types()`, extending it to custom post types and
 * taxonomies.
 *
 * @see https://github.com/WordPress/gutenberg/issues/79696
 *
 * @param array<string, array{title: string, description: string}> $default_template_types The default template types.
 * @return array<string, array{title: string, description: string}> The default template types, extended with
 *                                                                  post-type- and taxonomy-specific entries.
 */
function gutenberg_extend_default_template_types_with_registered_types( $default_template_types ) {
	if ( ! is_array( $default_template_types ) ) {
		return $default_template_types;
	}

	foreach ( get_post_types( array(), 'objects' ) as $post_type ) {
		if ( ! is_post_type_viewable( $post_type ) ) {
			continue;
		}

		$singular_name_label = $post_type->labels->singular_name ?? null;
		$singular_name       = is_string( $singular_name_label ) && '' !== $singular_name_label ? $singular_name_label : $post_type->name;
		$template_name_label = $post_type->labels->template_name ?? null;

		$default_template_types[ 'single-' . $post_type->name ] = array(
			'title'       => is_string( $template_name_label ) && '' !== $template_name_label
				? $template_name_label
				: sprintf(
					/* translators: %s: Post type singular name. */
					_x( 'Single item: %s', 'Template name', 'gutenberg' ),
					$singular_name
				),
			'description' => sprintf(
				/* translators: %s: Post type singular name. */
				__( 'Displays a single item of the "%s" post type.', 'gutenberg' ),
				$singular_name
			),
		);

		if ( $post_type->has_archive ) {
			$default_template_types[ 'archive-' . $post_type->name ] = array(
				'title'       => sprintf(
					/* translators: %s: Post type singular name. */
					_x( 'Archive: %s', 'Template name', 'gutenberg' ),
					$singular_name
				),
				'description' => sprintf(
					/* translators: %s: Post type singular name. */
					__( 'Displays the archive of the "%s" post type.', 'gutenberg' ),
					$singular_name
				),
			);
		}
	}

	foreach ( get_taxonomies( array(), 'objects' ) as $taxonomy ) {
		if ( ! is_taxonomy_viewable( $taxonomy ) ) {
			continue;
		}

		$singular_name_label = $taxonomy->labels->singular_name ?? null;
		$singular_name       = is_string( $singular_name_label ) && '' !== $singular_name_label ? $singular_name_label : $taxonomy->name;
		$template_name_label = $taxonomy->labels->template_name ?? null;

		$default_template_types[ 'taxonomy-' . $taxonomy->name ] = array(
			'title'       => is_string( $template_name_label ) && '' !== $template_name_label
				? $template_name_label
				: sprintf(
					/* translators: %s: Taxonomy singular name. */
					_x( 'Taxonomy: %s', 'Template name', 'gutenberg' ),
					$singular_name
				),
			'description' => sprintf(
				/* translators: %s: Taxonomy singular name. */
				__( 'Displays the archive for a "%s" taxonomy term.', 'gutenberg' ),
				$singular_name
			),
		);
	}

	return $default_template_types;
}
add_filter( 'default_template_types', 'gutenberg_extend_default_template_types_with_registered_types' );
