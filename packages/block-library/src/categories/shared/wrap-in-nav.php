<?php
/**
 * Shared filters for the blocks that list links and can be wrapped in a `<nav>`.
 *
 * @package WordPress
 */

/**
 * Wraps a block that lists links in a `<nav>` element.
 *
 * The block's own element keeps its classes and styles, so theme and block
 * styles keep applying to it. The `<nav>` only takes what positions the block in
 * its parent. This is a filter rather than part of the render callbacks so that
 * it runs after block supports have styled the block's own element.
 *
 * @since 7.3.0
 *
 * @param string   $block_content The rendered block.
 * @param array    $block         The parsed block.
 * @param WP_Block $instance      The block instance.
 *
 * @return string The block, wrapped if `nav` is its chosen HTML element.
 */
function block_core_shared_wrap_in_nav( $block_content, $block, $instance ) {
	$attributes = $instance->attributes;

	// The Navigation block already adds a `<nav>`, which also holds its overlay.
	// Blocks inside it receive the `showSubmenuIcon` context, whatever its value.
	if (
		'nav' !== ( $attributes['tagName'] ?? '' ) ||
		array_key_exists( 'showSubmenuIcon', $instance->context ) ||
		! empty( $instance->context['core/isInsideSubmenu'] )
	) {
		return $block_content;
	}

	// A landmark with nowhere to navigate to only adds noise.
	$links           = new WP_HTML_Tag_Processor( $block_content );
	$has_destination = false;
	while ( ! $has_destination && $links->next_tag() ) {
		// The dropdown's first option has the value `-1` and leads nowhere.
		$has_destination = 'A' === $links->get_tag() ||
			( 'OPTION' === $links->get_tag() && '-1' !== $links->get_attribute( 'value' ) );
	}

	// A `<nav>` comes first when the block is wrapped already, as it is when
	// both WordPress and the Gutenberg plugin add this filter.
	$element = new WP_HTML_Tag_Processor( $block_content );
	if ( ! $has_destination || ! $element->next_tag() || 'NAV' === $element->get_tag() ) {
		return $block_content;
	}

	// Alignment, size in a parent layout and visibility apply to the outermost element.
	$nav_classes = array( wp_get_block_default_classname( $instance->name ) . '__nav' );
	foreach ( iterator_to_array( $element->class_list(), false ) as $class_name ) {
		if ( 'aligncenter' === $class_name ) {
			// Themes also use this one to center what is inside the block, so it stays there too.
			$nav_classes[] = $class_name;
		} elseif ( preg_match( '/^(align(wide|full|left|right)$|wp-container-content-|wp-block-hidden-)/', $class_name ) ) {
			$element->remove_class( $class_name );
			$nav_classes[] = $class_name;
		}
	}

	// The parent layout sets margins on the `<nav>`, so the chosen ones move there.
	$viewport_class = block_core_shared_move_viewport_margins_to_nav( $attributes['style'] ?? null, $nav_classes[0] );
	if ( $viewport_class ) {
		$nav_classes[] = $viewport_class;
	}
	$margin = $attributes['style']['spacing']['margin'] ?? null;
	$styles = wp_style_engine_get_styles( array( 'spacing' => array( 'margin' => $margin ) ) );
	$style  = $element->get_attribute( 'style' );
	if ( ! empty( $styles['declarations'] ) && is_string( $style ) ) {
		// Zero rather than remove them, so that a theme's margins don't take their place.
		$properties = implode( '|', array_keys( $styles['declarations'] ) );
		$element->set_attribute( 'style', preg_replace( "/(?<![\w-])($properties)\s*:[^;]*/", '$1:0', $style ) );
	}

	// Only the taxonomy blocks have a `taxonomy` attribute.
	$taxonomy = isset( $attributes['taxonomy'] ) ? get_taxonomy( $attributes['taxonomy'] ) : false;

	return sprintf(
		'<nav class="%1$s" aria-label="%2$s"%3$s>%4$s</nav>',
		esc_attr( implode( ' ', $nav_classes ) ),
		esc_attr( $taxonomy ? $taxonomy->labels->name : __( 'Pages' ) ),
		empty( $styles['css'] ) ? '' : ' style="' . esc_attr( $styles['css'] ) . '"',
		$element->get_updated_html()
	);
}

/**
 * Moves the margins chosen for a screen size from the block's own element to its `<nav>`.
 *
 * Block supports add these to the block's own element as `!important` rules.
 *
 * @since 7.3.0
 *
 * @param mixed  $style     The block's `style` attribute.
 * @param string $nav_class The class of the `<nav>`.
 *
 * @return string The class to add to the `<nav>`, or an empty string if there are no such margins.
 */
function block_core_shared_move_viewport_margins_to_nav( $style, $nav_class ) {
	$viewport_styles = array_filter(
		is_array( $style ) ? $style : array(),
		static function ( $value, $key ) {
			return str_starts_with( $key, '@' ) && ! empty( $value['spacing']['margin'] );
		},
		ARRAY_FILTER_USE_BOTH
	);
	if ( ! $viewport_styles ) {
		return '';
	}

	$viewport_settings = wp_get_global_settings( array( 'viewport' ) );
	$media_queries     = array();
	if ( defined( 'IS_GUTENBERG_PLUGIN' ) && IS_GUTENBERG_PLUGIN ) {
		$media_queries = gutenberg_get_viewport_media_queries( $viewport_settings );
	} elseif ( function_exists( 'wp_get_viewport_media_queries' ) ) {
		$media_queries = wp_get_viewport_media_queries( $viewport_settings );
	}

	$margins = array();
	foreach ( array_intersect_key( $media_queries, $viewport_styles ) as $viewport => $media_query ) {
		$styles = wp_style_engine_get_styles( array( 'spacing' => array( 'margin' => $viewport_styles[ $viewport ]['spacing']['margin'] ) ) );
		if ( ! empty( $styles['declarations'] ) ) {
			$margins[ $media_query ] = $styles['declarations'];
		}
	}
	if ( ! $margins ) {
		return '';
	}

	$class_name = wp_unique_id_from_values( $margins, $nav_class . '-' );
	$rules      = array();
	foreach ( $margins as $media_query => $declarations ) {
		$rules[] = array(
			'selector'     => ".$class_name",
			'declarations' => array_map(
				static function ( $value ) {
					return $value . ' !important';
				},
				$declarations
			),
			'rules_group'  => $media_query,
		);
		$rules[] = array(
			// The tag makes this outrank the rule from block supports.
			'selector'     => "nav.$class_name > *",
			'declarations' => array_fill_keys( array_keys( $declarations ), '0 !important' ),
			'rules_group'  => $media_query,
		);
	}
	wp_style_engine_get_stylesheet_from_css_rules( $rules, array( 'context' => 'block-supports' ) );

	return $class_name;
}

/**
 * Removes the landmark of these blocks' `<nav>` elements in a Navigation block.
 *
 * Patterns and template parts render their blocks without the context of the
 * block they are in, so a block in one can't tell that it is inside a Navigation
 * block, and adds a `<nav>` that is nested in the Navigation block's own.
 *
 * @since 7.3.0
 *
 * @param string $block_content The rendered Navigation block.
 *
 * @return string The Navigation block, with no other landmarks from these blocks.
 */
function block_core_shared_remove_nested_nav_landmarks( $block_content ) {
	$navs = new WP_HTML_Tag_Processor( $block_content );
	while ( $navs->next_tag( 'NAV' ) ) {
		if (
			$navs->has_class( 'wp-block-categories__nav' ) ||
			$navs->has_class( 'wp-block-tag-cloud__nav' ) ||
			$navs->has_class( 'wp-block-page-list__nav' )
		) {
			$navs->set_attribute( 'role', 'presentation' );
			// Browsers ignore the role on an element that has a name.
			$navs->remove_attribute( 'aria-label' );
		}
	}

	return $navs->get_updated_html();
}

// Late, so that other filters on these blocks still see the block's own element first.
add_filter( 'render_block_core/categories', 'block_core_shared_wrap_in_nav', 20, 3 );
add_filter( 'render_block_core/tag-cloud', 'block_core_shared_wrap_in_nav', 20, 3 );
add_filter( 'render_block_core/page-list', 'block_core_shared_wrap_in_nav', 20, 3 );

add_filter( 'render_block_core/navigation', 'block_core_shared_remove_nested_nav_landmarks', 20 );
