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
 * @param array    $attributes The block attributes.
 * @param string   $content    The block rendered content.
 * @param WP_Block $block      The block instance.
 *
 * @return string Returns the Media & Text block markup, if useFeaturedImage is true.
 */
function render_block_core_media_text( $attributes, $content, $block = null ) {
	if ( false === $attributes['useFeaturedImage'] ) {
		$media_bindings = $attributes['metadata']['bindings'] ?? array();
		if ( empty( $media_bindings['mediaUrl'] ) && empty( $media_bindings['mediaAlt'] ) ) {
			return $content;
		}

		/*
		 * The `mediaUrl` and `mediaAlt` attributes are bound to a block bindings
		 * source. `WP_Block::replace_html()` cannot match the block's descendant
		 * selectors (e.g. `figure img`), so update the media element markup here
		 * with the resolved values.
		 */
		$media_url     = $attributes['mediaUrl'] ?? null;
		$has_bound_url = is_string( $media_url ) && '' !== $media_url;
		// Pattern overrides store removed media as an empty string.
		$clears_media = isset( $media_bindings['mediaUrl'] ) && '' === $media_url;

		$media_type         = $attributes['mediaType'] ?? 'image';
		$media_alt          = $attributes['mediaAlt'] ?? '';
		$media_id           = isset( $media_bindings['mediaId'] ) && is_numeric( $attributes['mediaId'] ?? null ) ? absint( $attributes['mediaId'] ) : 0;
		$has_media_on_right = 'right' === ( $attributes['mediaPosition'] ?? null );
		$figure_query       = array(
			'tag_name'   => 'figure',
			'class_name' => 'wp-block-media-text__media',
		);

		// The bound media can be of a different type than the block's own mediaType, e.g. when the pattern's media type changed after an instance overrode it.
		if ( $media_id > 0 && ! $clears_media ) {
			$attachment_type = strtok( (string) get_post_mime_type( $media_id ), '/' );
			if ( 'image' === $attachment_type || 'video' === $attachment_type ) {
				$media_type = $attachment_type;
			}
		}
		$is_video = 'video' === $media_type;

		// mediaAlt falls back to its default when its source has no value, so ask the source directly.
		$has_bound_alt = false;
		$alt_binding   = $media_bindings['mediaAlt'] ?? null;
		if ( $block instanceof WP_Block && isset( $alt_binding['source'] ) && is_string( $alt_binding['source'] ) ) {
			$alt_source = get_block_bindings_source( $alt_binding['source'] );
			if ( null !== $alt_source ) {
				$alt_args      = isset( $alt_binding['args'] ) && is_array( $alt_binding['args'] ) ? $alt_binding['args'] : array();
				$has_bound_alt = null !== $alt_source->get_value( $alt_args, $block, 'mediaAlt' );
			}
		}

		if ( ! $has_bound_url && ! $has_bound_alt && ! $clears_media ) {
			return $content;
		}

		/*
		 * Locate this block's media figure, accounting for `media-position: right`
		 * where the media column follows the content column. Returns a processor
		 * positioned on the figure, or null if no media figure is found.
		 */
		$find_media_figure = static function ( $block_content ) use ( $has_media_on_right, $figure_query ) {
			$processor = new WP_HTML_Tag_Processor( $block_content );
			$found     = false;
			while ( $processor->next_tag( $figure_query ) ) {
				$found = true;
				$processor->set_bookmark( 'media_figure' );
				if ( ! $has_media_on_right ) {
					break;
				}
			}
			if ( ! $found || ! $processor->seek( 'media_figure' ) ) {
				return null;
			}
			return $processor;
		};

		$media_processor = $find_media_figure( $content );
		if ( null === $media_processor ) {
			return $content;
		}

		$media_tag_name    = $is_video ? 'VIDEO' : 'IMG';
		$has_media_element = false;
		while ( $media_processor->next_tag( array( 'tag_closers' => 'visit' ) ) ) {
			$tag_name = $media_processor->get_tag();
			if ( 'FIGURE' === $tag_name && $media_processor->is_tag_closer() ) {
				break;
			}
			if ( $media_tag_name === $tag_name && ! $media_processor->is_tag_closer() ) {
				$has_media_element = true;
				break;
			}
		}

		if ( $has_media_element && ! $clears_media ) {
			// Update an existing media element in the saved markup.
			if ( $has_bound_url ) {
				$media_processor->set_attribute( 'src', $media_url );
			}
			if ( ! $is_video && $has_bound_alt ) {
				$media_processor->set_attribute( 'alt', $media_alt );
			}
			// Match the class to the bound id so `wp_filter_content_tags()` can add srcset, sizes and dimensions.
			if ( ! $is_video && $media_id > 0 ) {
				foreach ( iterator_to_array( $media_processor->class_list(), false ) as $class_name ) {
					if ( 1 === preg_match( '/^wp-image-\d+$/', $class_name ) ) {
						$media_processor->remove_class( $class_name );
					}
				}
				$media_processor->add_class( "wp-image-$media_id" );
			}

			return $media_processor->get_updated_html();
		}

		if ( ! $has_bound_url && ! $clears_media ) {
			return $content;
		}

		// The media is removed, or the media figure is empty (e.g. the pattern was
		// saved without an image), so replace the figure's content with the media
		// element built from the bound attributes.
		$media_processor->seek( 'media_figure' );
		$unique_id = 'wp-block-media-text__media-' . wp_unique_id();
		$media_processor->set_attribute( 'id', $unique_id );

		if ( $clears_media ) {
			$media_tag = '';
		} elseif ( $is_video ) {
			$media_tag = '<video controls src="' . esc_url( $media_url ) . '"></video>';
		} else {
			$media_tag = '<img' . ( $media_id > 0 ? ' class="wp-image-' . $media_id . '"' : '' ) . ' src="' . esc_url( $media_url ) . '" alt="' . esc_attr( $media_alt ) . '" />';
		}

		$content = $media_processor->get_updated_html();
		// Replace the figure's content with the media element, then remove the
		// temporary id used to target it.
		$content = preg_replace_callback(
			'/(<figure\s+id="' . preg_quote( $unique_id, '/' ) . '"\s+class="wp-block-media-text__media"\s*>).*?(<\/figure>)/s',
			static function ( $matches ) use ( $media_tag ) {
				return $matches[1] . $media_tag . $matches[2];
			},
			$content,
			1
		);

		$cleanup_processor = new WP_HTML_Tag_Processor( $content );
		while ( $cleanup_processor->next_tag( 'figure' ) ) {
			if ( $unique_id === $cleanup_processor->get_attribute( 'id' ) ) {
				$cleanup_processor->remove_attribute( 'id' );
				break;
			}
		}

		return $cleanup_processor->get_updated_html();
	}

	if ( in_the_loop() ) {
		update_post_thumbnail_cache();
	}

	$current_featured_image = get_the_post_thumbnail_url();
	if ( ! $current_featured_image ) {
		return $content;
	}

	$has_media_on_right = 'right' === ( $attributes['mediaPosition'] ?? null );
	$image_fill         = (bool) ( $attributes['imageFill'] ?? false );
	$focal_point_attr   = $attributes['focalPoint'] ?? null;
	$focal_point_x      = null;
	$focal_point_y      = null;
	if ( is_array( $focal_point_attr ) ) {
		$focal_point_x = isset( $focal_point_attr['x'] ) && is_numeric( $focal_point_attr['x'] ) ? $focal_point_attr['x'] : null;
		$focal_point_y = isset( $focal_point_attr['y'] ) && is_numeric( $focal_point_attr['y'] ) ? $focal_point_attr['y'] : null;
	}
	$focal_point = null !== $focal_point_x && null !== $focal_point_y
		? round( $focal_point_x * 100 ) . '% ' . round( $focal_point_y * 100 ) . '%'
		: '50% 50%';
	$unique_id   = 'wp-block-media-text__media-' . wp_unique_id();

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
		'/(<figure\s+id="' . preg_quote( $unique_id, '/' ) . '"\s+class="wp-block-media-text__media"\s*>)/',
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
		if ( $image_tag_processor->next_tag(
			array(
				'tag_name'   => 'img',
				'class_name' => 'wp-block-media-text__featured_image',
			)
		) ) {
			$image_tag_processor->set_attribute( 'src', esc_url( $current_featured_image ) );
			$image_tag_processor->set_attribute( 'class', 'wp-image-' . get_post_thumbnail_id() . ' size-' . $media_size_slug );
			$image_tag_processor->set_attribute( 'alt', trim( strip_tags( get_post_meta( get_post_thumbnail_id(), '_wp_attachment_image_alt', true ) ) ) );
			if ( $image_fill ) {
				$image_tag_processor->set_attribute( 'style', 'object-position:' . $focal_point . ';' );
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
