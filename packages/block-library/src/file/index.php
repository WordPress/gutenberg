<?php
/**
 * Server-side rendering of the `core/file` block.
 *
 * @package WordPress
 */

/**
 * When the `core/file` block is rendering, check if we need to enqueue the `wp-block-file-view` script.
 *
 * @since 5.8.0
 *
 * @param array  $attributes The block attributes.
 * @param string $content    The block content.
 *
 * @return string Returns the block content.
 */
function render_block_core_file( $attributes, $content ) {
	// Leave out a download button without text, which would be a link without
	// an accessible name.
	$processor = new class( $content ) extends WP_HTML_Tag_Processor {
		/**
		 * Returns the span of a bookmark.
		 *
		 * @since 7.3.0
		 *
		 * @param string $name Bookmark name.
		 * @return WP_HTML_Span The bookmark's span.
		 */
		public function block_core_file_get_bookmark_span( $name ) {
			return $this->bookmarks[ $name ];
		}
	};
	if ( $processor->next_tag( array( 'class_name' => 'wp-block-file__button' ) ) ) {
		$processor->set_bookmark( 'button' );
		// Skip whitespace and line breaks, which don't give the link a name.
		while (
			$processor->next_token() &&
			( 'BR' === $processor->get_tag() || ( '#text' === $processor->get_token_type() && '' === trim( $processor->get_modifiable_text() ) ) )
		) {
			continue;
		}
		if ( 'A' === $processor->get_tag() && $processor->is_tag_closer() ) {
			$processor->set_bookmark( 'closer' );
			$start   = $processor->block_core_file_get_bookmark_span( 'button' )->start;
			$closer  = $processor->block_core_file_get_bookmark_span( 'closer' );
			$content = substr_replace( $content, '', $start, ( $closer->start + $closer->length ) - $start );
		}
	}

	if ( empty( $attributes['displayPreview'] ) ) {
		return $content;
	}

	// If it's interactive, enqueue the script module and add the directives.
	wp_enqueue_script_module( '@wordpress/block-library/file/view' );

	$processor = new WP_HTML_Tag_Processor( $content );
	if ( $processor->next_tag() ) {
		$processor->set_attribute( 'data-wp-interactive', 'core/file' );
	}

	// If there are no OBJECT elements, something might have already modified the block.
	if ( ! $processor->next_tag( 'OBJECT' ) ) {
		return $content;
	}

	$processor->set_attribute( 'data-wp-bind--hidden', '!state.hasPdfPreview' );
	$processor->set_attribute( 'hidden', true );

	$filename     = $processor->get_attribute( 'aria-label' );
	$filename     = is_string( $filename ) ? trim( wp_strip_all_tags( $filename ) ) : '';
	$has_filename = ! empty( $filename ) && 'PDF embed' !== $filename;
	$label        = $has_filename ? sprintf(
		/* translators: %s: filename. */
		__( 'Embed of %s.' ),
		$filename
	) : __( 'PDF embed' );

	// Update object's aria-label attribute if present in block HTML.
	// Match an aria-label attribute from an object tag.
	$processor->set_attribute( 'aria-label', $label );

	return $processor->get_updated_html();
}

/**
 * Registers the `core/file` block on server.
 *
 * @since 5.8.0
 */
function register_block_core_file() {
	register_block_type_from_metadata(
		__DIR__ . '/file',
		array(
			'render_callback' => 'render_block_core_file',
		)
	);
}
add_action( 'init', 'register_block_core_file' );
