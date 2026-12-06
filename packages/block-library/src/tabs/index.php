<?php
/**
 * Tabs Block
 *
 * @package WordPress
 */

/**
 * Extract tabs list from tab-panel innerblocks.
 *
 * @since 7.1.0
 *
 * @param array  $innerblocks Parsed inner blocks of tabs block.
 * @param string $tabs_id     Unique ID for the tabs instance, used to generate tab IDs.
 *
 * @return array List of tab IDs.
 */
function block_core_tabs_generate_tabs_list( array $innerblocks = array(), string $tabs_id = '' ): array {
	$tabs_list = array();

	// Find tab-panel block
	foreach ( $innerblocks as $inner_block ) {
		if ( 'core/tab-panels' === ( $inner_block['blockName'] ?? '' ) ) {
			$tab_number = 1;
			foreach ( $inner_block['innerBlocks'] ?? array() as $tab_block ) {
				if ( 'core/tab-panel' === ( $tab_block['blockName'] ?? '' ) ) {
					$attrs = $tab_block['attrs'] ?? array();

					$tab_id = ! empty( $attrs['anchor'] )
						? $attrs['anchor']
						: ( ! empty( $tabs_id )
							? $tabs_id . '-tab-' . $tab_number
							: 'tab-' . $tab_number );

					// Escaped where it's output, so escaping here would double-escape it.
					$tabs_list[] = (string) $tab_id;
					++$tab_number;
				}
			}
			break;
		}
	}

	return $tabs_list;
}

/**
 * Filter to provide tabs list context to core/tabs and core/tab-list blocks.
 * It is more performant to do this here, once, rather than in the tabs render and tabs context filters.
 * In this way core/tabs is both a provider and a consumer of the core/tabs-list context.
 *
 * @since 7.1.0
 *
 * @param array $context      Default block context.
 * @param array $parsed_block The block being rendered.
 *
 * @return array Modified context.
 */
function block_core_tabs_provide_context( array $context, array $parsed_block ): array {
	if ( 'core/tabs' !== $parsed_block['blockName'] ) {
		return $context;
	}

	static $seen_ids          = array();
	static $instances_per_key = array();

	$anchor  = $parsed_block['attrs']['anchor'] ?? '';
	$anchor  = is_string( $anchor ) ? $anchor : '';
	$post_id = function_exists( 'get_the_ID' ) ? (int) get_the_ID() : 0;
	if ( 0 === $post_id && function_exists( 'get_queried_object_id' ) ) {
		$post_id = (int) get_queried_object_id();
	}

	/*
	 * Instance IDs must survive being rendered in different server requests,
	 * otherwise an inserted HTML fragment can reuse an ID already on the page.
	 * The post ID plus a within-post index is stable for a given post and
	 * differs between posts. An authored anchor is a public deep-link contract,
	 * so the first render keeps it verbatim; later copies in the same request
	 * get a numeric suffix, and all assigned IDs are recorded so anchors and
	 * generated IDs cannot collide.
	 */
	$instance_key                       = $post_id > 0 ? 'post-' . $post_id : 'request';
	$instances_per_key[ $instance_key ] = ( $instances_per_key[ $instance_key ] ?? 0 ) + 1;
	$instance_index                     = $instances_per_key[ $instance_key ];

	$generated_id = $post_id > 0
		? sprintf( 'tabs_%d_%d', $post_id, $instance_index )
		: wp_unique_prefixed_id( 'tabs_' );
	$id_base      = '' !== $anchor ? $anchor : $generated_id;
	$tabs_id      = $id_base;
	$suffix       = 1;

	while ( isset( $seen_ids[ $tabs_id ] ) ) {
		$tabs_id = $id_base . '-' . $suffix;
		++$suffix;
	}
	$seen_ids[ $tabs_id ] = true;

	$tabs_list                 = block_core_tabs_generate_tabs_list( $parsed_block['innerBlocks'] ?? array(), $tabs_id );
	$context['core/tabs-list'] = $tabs_list;
	$context['core/tabs-id']   = $tabs_id;

	return $context;
}
add_filter( 'render_block_context', 'block_core_tabs_provide_context', 10, 2 );

/**
 * Render callback for core/tabs.
 *
 * @since 7.1.0
 *
 * @param array     $attributes Block attributes.
 * @param string    $content    Block content.
 * @param \WP_Block $block      WP_Block instance.
 *
 * @return string Updated HTML.
 */
function block_core_tabs_render_block_callback( array $attributes, string $content, \WP_Block $block ): string {
	$tabs_list = $block->context['core/tabs-list'] ?? array();
	$tabs_id   = $block->context['core/tabs-id'] ?? null;

	// A default tab index can be left past the last tab, for example after
	// the default tab was removed. Fall back to the first tab so that a panel
	// is still shown.
	$active_tab_index = isset( $attributes['activeTabIndex'], $tabs_list[ $attributes['activeTabIndex'] ] )
		? $attributes['activeTabIndex']
		: 0;

	if ( empty( $tabs_id ) ) {
		// If malformed tabs, return early to avoid errors.
		return '';
	}

	$tag_processor = new WP_HTML_Tag_Processor( $content );

	$tag_processor->next_tag( array( 'class_name' => 'wp-block-tabs' ) );
	$tag_processor->set_attribute( 'data-wp-interactive', 'core/tabs' );

	$tag_processor->set_attribute(
		'data-wp-context',
		wp_json_encode(
			array(
				'tabsId'         => $tabs_id,
				'activeTabIndex' => $active_tab_index,
				'tabsList'       => $tabs_list,
			)
		)
	);
	$tag_processor->set_attribute( 'data-wp-init', 'callbacks.activateTabByHash' );
	$tag_processor->set_attribute( 'data-wp-on-window--hashchange', 'callbacks.activateTabByHash' );

	$output = $tag_processor->get_updated_html();

	// Text direction for the arrow keys, as the view script can't use `isRTL()`.
	wp_interactivity_config( 'core/tabs', array( 'isRTL' => is_rtl() ) );

	/*
	 * The tab list is written to data-wp-context above so every fragment is
	 * self-contained: global interactivity state is printed once in wp_footer,
	 * which an HTML fragment inserted after page load never carries. This
	 * state entry is kept only for backward compatibility with markup rendered
	 * before the list moved into context, and for server-side directive
	 * evaluation that still reads state[ tabsId ]. New client code reads
	 * context.tabsList first and uses this entry only as a fallback.
	 */
	wp_interactivity_state(
		'core/tabs',
		array(
			$tabs_id => $tabs_list,
		)
	);

	return $output;
}

/**
 * Registers the `core/tabs` block on the server.
 *
 * @since 7.1.0
 */
function register_block_core_tabs() {
	register_block_type_from_metadata(
		__DIR__ . '/tabs',
		array(
			'render_callback' => 'block_core_tabs_render_block_callback',
		)
	);
}
add_action( 'init', 'register_block_core_tabs' );
