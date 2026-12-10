<?php
/**
 * SVG filters block support.
 *
 * Applies the registered SVG filters a block uses, for blocks that support
 * Duotone, and combines them with the block's Duotone into one `filter` list.
 *
 * @package gutenberg
 */

/**
 * Records an SVG filter a block on the page uses, and returns the used filters.
 *
 * @param array|null $filter Optional. A registered filter to record.
 * @return array[] The used filters, keyed by name.
 */
function gutenberg_get_used_svg_filters( $filter = null ) {
	static $used_filters = array();
	if ( $filter ) {
		$used_filters[ $filter['name'] ] = $filter;
	}
	return $used_filters;
}

/**
 * Returns the selector of the block elements that filters apply to. It is the
 * Duotone selector, since all the filters on a block must combine on the same
 * element.
 *
 * @param WP_Block_Type $block_type Block type.
 * @return string|null The selector, or null if the block doesn't support filters.
 */
function gutenberg_get_svg_filters_selector( $block_type ) {
	if ( ! ( $block_type instanceof WP_Block_Type ) || ! block_has_support( $block_type, array( 'filter', 'duotone' ) ) ) {
		return null;
	}

	// Like Duotone, scope the selector of the experimental support flag.
	$experimental_duotone = $block_type->supports['color']['__experimentalDuotone'] ?? false;
	if ( $experimental_duotone ) {
		$root_selector = wp_get_block_css_selector( $block_type );
		return is_string( $experimental_duotone )
			? WP_Theme_JSON_Gutenberg::scope_selector( $root_selector, $experimental_duotone )
			: $root_selector;
	}

	return wp_get_block_css_selector( $block_type, array( 'filter', 'duotone' ), true );
}

/**
 * Returns the Duotone filter of a rendered block, to put first in its filter
 * list. Duotone adds its filter ID as a class before this support runs.
 *
 * @param WP_HTML_Tag_Processor $tags  Processor on the block wrapper.
 * @param array                 $block Block object.
 * @return string|null The `url()` of the Duotone filter, or null if the block has none.
 */
function gutenberg_get_svg_filters_duotone_value( $tags, $block ) {
	$duotone = $block['attrs']['style']['color']['duotone'] ?? null;
	// A CSS value, such as `unset`, removes the inherited Duotone.
	if (
		is_string( $duotone ) &&
		! str_starts_with( $duotone, 'var:preset|duotone|' ) &&
		! str_starts_with( $duotone, 'var(--wp--preset--duotone--' )
	) {
		return null;
	}

	foreach ( $tags->class_list() as $class_name ) {
		if ( str_starts_with( $class_name, 'wp-duotone-' ) ) {
			return 'url(#' . $class_name . ')';
		}
	}

	return null;
}

/**
 * Adds the filter list of the registered SVG filters a block uses.
 *
 * Runs at priority 11, after Duotone, so the list can start with the block's
 * Duotone.
 *
 * @param string   $block_content Rendered block content.
 * @param array    $block         Block object.
 * @param WP_Block $wp_block      Block instance.
 * @return string Filtered block content.
 */
function gutenberg_render_svg_filters_support( $block_content, $block, $wp_block = null ) {
	$names = $block['attrs']['style']['filter']['svg'] ?? null;
	if ( empty( $names ) || ! is_array( $names ) || ! ( $wp_block instanceof WP_Block ) ) {
		return $block_content;
	}

	$selector = gutenberg_get_svg_filters_selector( $wp_block->block_type );
	if ( ! $selector ) {
		return $block_content;
	}

	// Filters apply in the order they were registered.
	$filters = array();
	foreach ( WP_Block_SVG_Filters_Registry::get_instance()->get_all_registered() as $filter ) {
		if ( in_array( $filter['name'], $names, true ) ) {
			$filters[] = $filter;
		}
	}
	if ( empty( $filters ) ) {
		return $block_content;
	}

	$tags = new WP_HTML_Tag_Processor( $block_content );
	if ( ! $tags->next_tag() ) {
		return $block_content;
	}

	$values        = array();
	$duotone_value = gutenberg_get_svg_filters_duotone_value( $tags, $block );
	if ( $duotone_value ) {
		$values[] = $duotone_value;
	}
	foreach ( $filters as $filter ) {
		$values[] = 'url(#' . WP_Block_SVG_Filters_Registry::get_filter_id( $filter['name'] ) . ')';
		gutenberg_get_used_svg_filters( $filter );
	}

	$class_name = wp_unique_id( 'wp-svg-filters-' );
	$tags->add_class( $class_name );

	// Repeat the class so the list wins over the Duotone rule, which has one.
	$selectors = array();
	foreach ( explode( ',', $selector ) as $selector_part ) {
		$selectors[] = '.' . $class_name . '.' . $class_name . trim( $selector_part );
	}

	gutenberg_style_engine_get_stylesheet_from_css_rules(
		array(
			array(
				'selector'     => implode( ', ', $selectors ),
				'declarations' => array( 'filter' => implode( ' ', $values ) ),
			),
		),
		array( 'context' => 'block-supports' )
	);

	return $tags->get_updated_html();
}
add_filter( 'render_block', 'gutenberg_render_svg_filters_support', 11, 3 );

/**
 * Prints the SVG filters that blocks on the page use.
 */
function gutenberg_output_svg_filters() {
	$used_filters = gutenberg_get_used_svg_filters();
	if ( empty( $used_filters ) ) {
		return;
	}

	$filters = '';
	foreach ( $used_filters as $filter ) {
		$filters .= WP_Block_SVG_Filters_Registry::get_filter_markup( $filter );
	}

	/*
	 * Hide the SVG without `display: none`, which stops filters from rendering
	 * in some browsers, like the Duotone SVG does.
	 */
	printf(
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 0 0" width="0" height="0" focusable="false" role="none" style="visibility: hidden; position: absolute; left: -9999px; overflow: hidden;"><defs>%s</defs></svg>',
		$filters // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Filters are registered in code, and their attributes are escaped.
	);
}
add_action( 'wp_footer', 'gutenberg_output_svg_filters' );

/**
 * Adds the registered SVG filters to the editor settings, for the Filters
 * panel and the editor canvas.
 *
 * @param array $settings The block editor settings.
 * @return array The block editor settings with the registered SVG filters.
 */
function gutenberg_add_svg_filters_editor_settings( $settings ) {
	$filters = WP_Block_SVG_Filters_Registry::get_instance()->get_all_registered();
	if ( ! empty( $filters ) ) {
		$settings['__experimentalBlockSVGFilters'] = $filters;
	}
	return $settings;
}
add_filter( 'block_editor_settings_all', 'gutenberg_add_svg_filters_editor_settings' );
