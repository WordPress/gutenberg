<?php
/**
 * Server-side rendering of the `core/media-text` block.
 *
 * @package WordPress
 */

/**
 * Renders the `core/media-text` block on server.
 *
 * @since 6.6.0
 *
 * @param array  $attributes The block attributes.
 * @param string $content    The block rendered content.
 *
 * @return string Returns the Media & Text block markup, if useFeaturedImage is true.
 */
function render_block_core_media_text( $attributes, $content ) {
	if ( false === $attributes['useFeaturedImage'] ) {
		return $content;
	}

	if ( in_the_loop() ) {
		update_post_thumbnail_cache();
	}

	$current_featured_image = get_the_post_thumbnail_url();
	if ( ! $current_featured_image ) {
		return $content;
	}

	$has_media_on_right = 'right' === ( $attributes['mediaPosition'] ?? null );
	$focal_point_attr   = $attributes['focalPoint'] ?? null;
	$focal_point_x      = null;
	$focal_point_y      = null;
	if ( is_array( $focal_point_attr ) ) {
		$focal_point_x = isset( $focal_point_attr['x'] ) && is_numeric( $focal_point_attr['x'] ) ? $focal_point_attr['x'] : null;
		$focal_point_y = isset( $focal_point_attr['y'] ) && is_numeric( $focal_point_attr['y'] ) ? $focal_point_attr['y'] : null;
	}
	$has_focal_point = null !== $focal_point_x && null !== $focal_point_y;
	$focal_point     = $has_focal_point
		? round( $focal_point_x * 100 ) . '% ' . round( $focal_point_y * 100 ) . '%'
		: '50% 50%';

	// An aspect ratio set on the block is applied to the media rather than the
	// block wrapper, so it has to be added to the injected featured image here.
	// It turns "Crop image to fill" off, as the two are mutually exclusive.
	$aspect_ratio     = $attributes['style']['dimensions']['aspectRatio'] ?? null;
	$aspect_ratio     = is_string( $aspect_ratio ) || is_numeric( $aspect_ratio ) ? trim( (string) $aspect_ratio ) : '';
	$has_aspect_ratio = '' !== $aspect_ratio && 'auto' !== strtolower( $aspect_ratio );
	$image_fill       = ! $has_aspect_ratio && (bool) ( $attributes['imageFill'] ?? false );

	$unique_id = 'wp-block-media-text__media-' . wp_unique_id();

	$block_tag_processor = new WP_HTML_Tag_Processor( $content );
	$block_query         = array(
		'tag_name'   => 'div',
		'class_name' => 'wp-block-media-text',
	);

	while ( $block_tag_processor->next_tag( $block_query ) ) {
		if ( $image_fill ) {
			// The markup below does not work with the deprecated `is-image-fill` class.
			$block_tag_processor->remove_class( 'is-image-fill' );
			$block_tag_processor->add_class( 'is-image-fill-element' );
		}
	}

	$content = $block_tag_processor->get_updated_html();

	$media_tag_processor   = new WP_HTML_Tag_Processor( $content );
	$wrapping_figure_query = array(
		'tag_name'   => 'figure',
		'class_name' => 'wp-block-media-text__media',
	);

	if ( $has_media_on_right ) {
		// Loop through all the figure tags and set a bookmark on the last figure tag.
		while ( $media_tag_processor->next_tag( $wrapping_figure_query ) ) {
			$media_tag_processor->set_bookmark( 'last_figure' );
		}
		if ( $media_tag_processor->has_bookmark( 'last_figure' ) ) {
			$media_tag_processor->seek( 'last_figure' );
			// Insert a unique ID to identify the figure tag.
			$media_tag_processor->set_attribute( 'id', $unique_id );
		}
	} else {
		if ( $media_tag_processor->next_tag( $wrapping_figure_query ) ) {
			// Insert a unique ID to identify the figure tag.
			$media_tag_processor->set_attribute( 'id', $unique_id );
		}
	}

	$content = $media_tag_processor->get_updated_html();

	// Add the image tag inside the figure tag, and update the image attributes
	// in order to display the featured image.
	$media_size_slug = $attributes['mediaSizeSlug'] ?? 'full';
	$image_tag       = '<img class="wp-block-media-text__featured_image">';
	$content         = preg_replace(
		'/(<figure\s+id="' . preg_quote( $unique_id, '/' ) . '"\s+class="wp-block-media-text__media[^"]*"\s*>)/',
		'$1' . $image_tag,
		$content
	);

	$image_tag_processor = new WP_HTML_Tag_Processor( $content );
	if ( $image_tag_processor->next_tag(
		array(
			'tag_name' => 'figure',
			'id'       => $unique_id,
		)
	) ) {
		// The ID is only used to ensure that the correct figure tag is selected,
		// and can now be removed.
		$image_tag_processor->remove_attribute( 'id' );
		// Only blocks saved with the aspect ratio support carry this class.
		$is_aspect_ratio_aware = $image_tag_processor->has_class( 'is-aspect-ratio-aware' );
		if ( $image_tag_processor->next_tag(
			array(
				'tag_name'   => 'img',
				'class_name' => 'wp-block-media-text__featured_image',
			)
		) ) {
			$image_classes = 'wp-image-' . get_post_thumbnail_id() . ' size-' . $media_size_slug;
			if ( $has_aspect_ratio ) {
				$image_classes .= ' has-aspect-ratio';
			}

			$image_tag_processor->set_attribute( 'src', esc_url( $current_featured_image ) );
			$image_tag_processor->set_attribute( 'class', $image_classes );
			$image_tag_processor->set_attribute( 'alt', trim( strip_tags( get_post_meta( get_post_thumbnail_id(), '_wp_attachment_image_alt', true ) ) ) );
			if ( $image_fill ) {
				$image_tag_processor->set_attribute( 'style', 'object-position:' . $focal_point . ';' );
			} elseif ( $has_aspect_ratio || $is_aspect_ratio_aware ) {
				// The media is cropped whenever it is aspect ratio aware, as the
				// ratio can also come from Global Styles, so the focal point
				// applies then too.
				$declarations = $has_aspect_ratio ? 'aspect-ratio:' . $aspect_ratio . ';' : '';
				if ( $has_focal_point ) {
					$declarations .= 'object-position:' . $focal_point . ';';
				}
				// Run the value through the same sanitization used for every other
				// block inline style, so an unsafe value can't break out of the
				// style attribute or inject additional markup.
				if ( '' !== $declarations ) {
					$image_tag_processor->set_attribute( 'style', safecss_filter_attr( $declarations ) );
				}
			}

			$content = $image_tag_processor->get_updated_html();
		}
	}

	return $content;
}

/**
 * Registers the `core/media-text` block renderer on server.
 *
 * @since 6.6.0
 */
function register_block_core_media_text() {
	register_block_type_from_metadata(
		__DIR__ . '/media-text',
		array(
			'render_callback' => 'render_block_core_media_text',
		)
	);
}
add_action( 'init', 'register_block_core_media_text' );
