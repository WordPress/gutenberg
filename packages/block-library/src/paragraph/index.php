<?php
/**
 * Server-side rendering of the `core/paragraph` block.
 *
 * @package WordPress
 */

/**
 * Append the `wp-block-paragraph` class before rendering the stored
 * `core/paragraph` block contents.
 *
 * For example, the following block content:
 *  <p class="align-left">Hello World</p>
 *
 * Would be transformed to:
 *  <p class="align-left wp-block-paragraph">Hello World</p>
 *
 * @since 7.0.0
 *
 * @param string $block_content The block content.
 *
 * @return string Filtered block content.
 */
function block_core_paragraph_add_class( $block_content ) {
	if ( ! $block_content ) {
		return $block_content;
	}

	$processor = new WP_HTML_Tag_Processor( $block_content );

	if ( $processor->next_tag( 'p' ) ) {
		$processor->add_class( 'wp-block-paragraph' );
	}

	return $processor->get_updated_html();
}

add_filter( 'render_block_core/paragraph', 'block_core_paragraph_add_class' );

/**
 * Isolates URLs used as plain link labels from the surrounding paragraph.
 *
 * @param string $block_content Rendered paragraph.
 * @return string Rendered paragraph.
 */
function block_core_paragraph_isolate_url_labels( $block_content ) {
	if ( false === stripos( $block_content, '<a' ) ) {
		return $block_content;
	}

	$html         = new WP_HTML_Tag_Processor( $block_content );
	$replacements = array();

	while ( $html->next_tag( 'A' ) ) {
		if ( null === $html->get_attribute( 'href' ) || null !== $html->get_attribute( 'dir' ) ) {
			continue;
		}

		if ( ! $html->next_token() || '#text' !== $html->get_token_type() ) {
			continue;
		}

		$url = $html->get_modifiable_text();
		if ( ! preg_match( '~\A(?:https?://|www\.|(?:[\p{L}\p{N}-]+\.)+[\p{L}\p{N}-]+(?=/))[^\s<>]+\z~iu', $url ) ) {
			continue;
		}

		// Isolate only a complete plain-text link. Authors may set direction inside a formatted label.
		$lookahead = clone $html;
		if ( ! $lookahead->next_token() || ! $lookahead->is_tag_closer() || 'A' !== $lookahead->get_tag() ) {
			continue;
		}

		// Isolate non-ASCII components separately so adjacent RTL path segments keep their order.
		$parts = preg_split( '~([:/?.#@&=;+\[\]]+)~', $url, -1, PREG_SPLIT_DELIM_CAPTURE );
		$label = '';
		foreach ( $parts as $part ) {
			$text   = htmlspecialchars( $part, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8' );
			$label .= preg_match( '/[^\x00-\x7f]/', $part ) ? '<bdi>' . $text . '</bdi>' : $text;
		}

		// Text replacements are escaped by the HTML API. Expand the markup after parsing.
		$marker                  = 'wp-url-' . wp_generate_uuid4();
		$replacements[ $marker ] = '<bdi dir="ltr">' . $label . '</bdi>';
		$html->set_modifiable_text( $marker );
	}

	return $replacements ? strtr( $html->get_updated_html(), $replacements ) : $block_content;
}

add_filter( 'render_block_core/paragraph', 'block_core_paragraph_isolate_url_labels' );

/**
 * Registers the `core/paragraph` block on server.
 *
 * @since 7.0.0
 */
function register_block_core_paragraph() {
	register_block_type_from_metadata( __DIR__ . '/paragraph' );
}
add_action( 'init', 'register_block_core_paragraph' );
