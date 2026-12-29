<?php
/**
 * Server-side rendering of the `core/tag-cloud` block.
 *
 * @package WordPress
 */

/**
 * Wraps the rendered Tag Cloud block in a `<nav>` element.
 *
 * The block's own element keeps its classes and styles, so theme styles keep
 * applying to it. The `<nav>` only takes what positions the block in its parent.
 *
 * @since 7.2.0
 *
 * @param string $markup     The rendered block.
 * @param array  $attributes The block attributes.
 * @param string $label      The accessible name of the `<nav>` element.
 *
 * @return string The wrapped block.
 */
function block_core_tag_cloud_wrap_in_nav( $markup, $attributes, $label ) {
	$processor = new WP_HTML_Tag_Processor( $markup );
	$classes   = 'wp-block-tag-cloud__nav';
	$align     = $attributes['align'] ?? '';

	// These alignments only work on a direct child of the parent layout.
	if ( in_array( $align, array( 'wide', 'full', 'left', 'right' ), true ) && $processor->next_tag() ) {
		$processor->remove_class( "align{$align}" );
		$classes .= " align{$align}";
	}

	// The parent layout sets block margins on the `<nav>`, so it needs the chosen ones too.
	$margin = $attributes['style']['spacing']['margin'] ?? null;
	$margin = is_array( $margin ) ? array_intersect_key( $margin, array_flip( array( 'top', 'bottom' ) ) ) : null;
	$styles = wp_style_engine_get_styles( array( 'spacing' => array( 'margin' => $margin ) ) );
	$style  = empty( $styles['css'] ) ? '' : ' style="' . esc_attr( $styles['css'] ) . '"';

	return sprintf(
		'<nav class="%1$s" aria-label="%2$s"%3$s>%4$s</nav>',
		esc_attr( $classes ),
		esc_attr( $label ),
		$style,
		$processor->get_updated_html()
	);
}

/**
 * Renders the `core/tag-cloud` block on server.
 *
 * @since 5.2.0
 *
 * @param array $attributes The block attributes.
 *
 * @return string Returns the tag cloud for selected taxonomy.
 */
function render_block_core_tag_cloud( $attributes ) {
	$smallest_font_size_attr = $attributes['smallestFontSize'] ?? null;
	$smallest_font_size      = is_string( $smallest_font_size_attr ) ? $smallest_font_size_attr : '';
	$unit                    = preg_match( '/^[0-9.]+(?P<unit>[a-z%]+)$/i', $smallest_font_size, $m ) ? $m['unit'] : 'pt';

	$args      = array(
		'echo'       => false,
		'unit'       => $unit,
		'taxonomy'   => $attributes['taxonomy'],
		'show_count' => $attributes['showTagCounts'],
		'number'     => $attributes['numberOfTags'],
		'smallest'   => floatVal( $attributes['smallestFontSize'] ),
		'largest'    => floatVal( $attributes['largestFontSize'] ),
	);
	$tag_cloud = wp_tag_cloud( $args );

	if ( empty( $tag_cloud ) ) {
		// Display placeholder content when there are no tags only in editor.
		if ( wp_is_serving_rest_request() ) {
			$tag_cloud = __( 'There&#8217;s no content to show here yet.' );
		} else {
			return '';
		}
	}

	$wrapper_attributes = get_block_wrapper_attributes();

	$markup = sprintf(
		'<p %1$s>%2$s</p>',
		$wrapper_attributes,
		$tag_cloud
	);

	if ( 'nav' === ( $attributes['tagName'] ?? '' ) ) {
		$taxonomy = get_taxonomy( $attributes['taxonomy'] );
		$label    = $taxonomy ? $taxonomy->labels->name : __( 'Tags' );
		$markup   = block_core_tag_cloud_wrap_in_nav( $markup, $attributes, $label );
	}

	return $markup;
}

/**
 * Registers the `core/tag-cloud` block on server.
 *
 * @since 5.2.0
 */
function register_block_core_tag_cloud() {
	register_block_type_from_metadata(
		__DIR__ . '/tag-cloud',
		array(
			'render_callback' => 'render_block_core_tag_cloud',
		)
	);
}
add_action( 'init', 'register_block_core_tag_cloud' );
