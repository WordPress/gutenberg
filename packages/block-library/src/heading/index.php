<?php
/**
 * Appending the wp-block-heading to before rendering the stored `core/heading` block contents.
 *
 * @package WordPress
 */

/**
 * Adds a wp-block-heading class to the heading block content.
 *
 * For example, the following block content:
 *  <h2 class="align-left">Hello World</h2>
 *
 * Would be transformed to:
 *  <h2 class="align-left wp-block-heading">Hello World</h2>
 *
 * A heading with no content renders nothing, as an empty heading element is
 * announced by screen readers and adds an empty entry to the page outline.
 *
 * @since 6.2.0
 * @since 7.3.0 Renders nothing for a heading without content.
 *
 * @param array  $attributes Attributes of the block being rendered.
 * @param string $content    Content of the block being rendered.
 *
 * @return string The content of the block being rendered.
 */
function block_core_heading_render( $attributes, $content ) {
	if ( ! $content ) {
		return $content;
	}

	$p = new WP_HTML_Tag_Processor( $content );

	$header_tags = array( 'H1', 'H2', 'H3', 'H4', 'H5', 'H6' );
	while ( $p->next_tag() ) {
		if ( in_array( $p->get_tag(), $header_tags, true ) ) {
			$p->add_class( 'wp-block-heading' );
			$content = $p->get_updated_html();

			// The content is checked here, rather than in `save`, so that a
			// value supplied by Block Bindings or Pattern Overrides is seen.
			return block_core_heading_has_content( $content ) ? $content : '';
		}
	}

	return $p->get_updated_html();
}

/**
 * Checks whether the rendered heading has any content to show.
 *
 * Whitespace, including non-breaking and zero-width spaces, is not content.
 * Embedded media, such as an inline image, is.
 *
 * @since 7.3.0
 *
 * @param string $content The rendered heading.
 *
 * @return bool Whether the heading has content.
 */
function block_core_heading_has_content( $content ) {
	$media_tags = array( 'IMG', 'SVG', 'PICTURE', 'VIDEO', 'AUDIO', 'IFRAME', 'OBJECT', 'EMBED', 'CANVAS', 'MATH' );
	$p          = new WP_HTML_Tag_Processor( $content );
	while ( $p->next_tag() ) {
		if ( in_array( $p->get_tag(), $media_tags, true ) ) {
			return true;
		}
	}

	$text = html_entity_decode( wp_strip_all_tags( $content ), ENT_QUOTES | ENT_HTML5, 'UTF-8' );
	$text = preg_replace( '/[\s\x{00A0}\x{200B}\x{2060}\x{FEFF}]+/u', '', $text );

	// Invalid UTF-8 can't be checked, so it is treated as content.
	return null === $text || '' !== $text;
}

/**
 * Registers the `core/heading` block on server.
 *
 * @since 6.2.0
 */
function register_block_core_heading() {
	register_block_type_from_metadata(
		__DIR__ . '/heading',
		array(
			'render_callback' => 'block_core_heading_render',
		)
	);
}

add_action( 'init', 'register_block_core_heading' );
