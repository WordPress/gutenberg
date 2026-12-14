<?php
/**
 * Font Library compatibility functions for WordPress 7.3.
 *
 * @package gutenberg
 */

/**
 * Removes a deleted font family from the global styles of every theme.
 *
 * Deleting a font family in the Font Library removes it from the global styles
 * of the active theme only. Other themes kept listing it in their fonts and
 * using it in their styles, while its font files were gone. When a font family
 * post is deleted, this removes the font family from the custom font families
 * of every theme's global styles, together with the styles that use it, so
 * those themes fall back to their own fonts.
 *
 * Hooked to `deleted_post`, like Core's own clean-up of the font family's font
 * faces, so it covers every way a font family is deleted.
 *
 * @param int     $post_id Post ID.
 * @param WP_Post $post    Post object.
 */
function gutenberg_remove_deleted_font_family_from_global_styles( $post_id, $post ) {
	if ( ! $post instanceof WP_Post || 'wp_font_family' !== $post->post_type ) {
		return;
	}

	// The font family's slug is stored as its post name.
	$slug = $post->post_name;
	if ( '' === $slug ) {
		return;
	}

	$global_styles_ids = get_posts(
		array(
			'post_type'      => 'wp_global_styles',
			'post_status'    => 'any',
			'posts_per_page' => -1,
			'fields'         => 'ids',
			'no_found_rows'  => true,
		)
	);

	$has_updated_global_styles = false;

	foreach ( $global_styles_ids as $global_styles_id ) {
		$global_styles = get_post( $global_styles_id );
		if ( ! $global_styles ) {
			continue;
		}

		$config = json_decode( $global_styles->post_content, true );
		if ( ! is_array( $config ) ) {
			continue;
		}

		$custom_font_families = $config['settings']['typography']['fontFamilies']['custom'] ?? null;
		if ( ! is_array( $custom_font_families ) ) {
			continue;
		}

		$remaining_font_families = array_values(
			array_filter(
				$custom_font_families,
				static function ( $font_family ) use ( $slug ) {
					return ! ( is_array( $font_family ) && isset( $font_family['slug'] ) && $slug === $font_family['slug'] );
				}
			)
		);

		if ( count( $remaining_font_families ) === count( $custom_font_families ) ) {
			continue;
		}

		$config['settings']['typography']['fontFamilies']['custom'] = $remaining_font_families;

		if ( isset( $config['styles'] ) && is_array( $config['styles'] ) ) {
			$config['styles'] = gutenberg_remove_font_family_from_global_styles_styles( $config['styles'], $slug );
		}

		/*
		 * The content was already sanitized when it was saved, and only a font
		 * family and the styles that use it are removed from it, so skip the
		 * content filters. Running them again could strip parts of another
		 * theme's styles, such as its custom CSS, that the current user isn't
		 * allowed to save.
		 */
		$removed_content_filters = array();
		foreach ( array( 'wp_filter_global_styles_post', 'gutenberg_filter_global_styles_post', 'wp_filter_post_kses' ) as $content_filter ) {
			$priority = has_filter( 'content_save_pre', $content_filter );
			if ( false !== $priority ) {
				remove_filter( 'content_save_pre', $content_filter, $priority );
				$removed_content_filters[ $content_filter ] = $priority;
			}
		}

		/*
		 * Escape characters that are likely to be mangled by HTML filters, as
		 * the global styles REST controller does.
		 */
		$result = wp_update_post(
			wp_slash(
				array(
					'ID'           => $global_styles_id,
					'post_content' => wp_json_encode( $config, JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP ),
				)
			),
			true
		);

		foreach ( $removed_content_filters as $content_filter => $priority ) {
			add_filter( 'content_save_pre', $content_filter, $priority );
		}

		if ( ! is_wp_error( $result ) ) {
			$has_updated_global_styles = true;
		}
	}

	if ( $has_updated_global_styles ) {
		if ( function_exists( 'wp_clean_theme_json_cache' ) ) {
			wp_clean_theme_json_cache();
		}
		_gutenberg_clean_theme_json_caches();
	}
}
add_action( 'deleted_post', 'gutenberg_remove_deleted_font_family_from_global_styles', 10, 2 );

/**
 * Removes the styles that use a font family from a global styles `styles` tree.
 *
 * A style uses the font family when its `fontFamily` is the font family's
 * preset, in either its CSS custom property or its `var:preset` form. Groups
 * of styles left empty, such as a `typography` group with only that font
 * family, are removed too.
 *
 * @param array  $styles The `styles` tree, or part of it.
 * @param string $slug   The font family's slug.
 * @return array The styles without the ones that use the font family.
 */
function gutenberg_remove_font_family_from_global_styles_styles( $styles, $slug ) {
	$preset_values = array(
		"var(--wp--preset--font-family--{$slug})",
		"var:preset|font-family|{$slug}",
	);

	foreach ( $styles as $key => $value ) {
		if ( 'fontFamily' === $key && is_string( $value ) && in_array( $value, $preset_values, true ) ) {
			unset( $styles[ $key ] );
			continue;
		}

		if ( is_array( $value ) && ! empty( $value ) ) {
			$cleaned_value = gutenberg_remove_font_family_from_global_styles_styles( $value, $slug );
			if ( empty( $cleaned_value ) ) {
				unset( $styles[ $key ] );
			} else {
				$styles[ $key ] = $cleaned_value;
			}
		}
	}

	return $styles;
}
