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
 * Returns the index of the default tab of a tabs block.
 *
 * Uses the first tab panel with `isDefault`, then the legacy `activeTabIndex`
 * attribute, which blocks never opened in the editor may still have, then the
 * first tab.
 *
 * @since 7.3.0
 *
 * @param array $parsed_block The parsed tabs block.
 * @param int   $tab_count    Number of tabs.
 *
 * @return int Index of the default tab.
 */
function block_core_tabs_get_default_tab_index( array $parsed_block, int $tab_count ): int {
	foreach ( $parsed_block['innerBlocks'] ?? array() as $inner_block ) {
		if ( 'core/tab-panels' !== ( $inner_block['blockName'] ?? '' ) ) {
			continue;
		}

		$tab_index = 0;
		foreach ( $inner_block['innerBlocks'] ?? array() as $tab_block ) {
			if ( 'core/tab-panel' !== ( $tab_block['blockName'] ?? '' ) ) {
				continue;
			}

			if ( true === ( $tab_block['attrs']['isDefault'] ?? false ) ) {
				return $tab_index;
			}
			++$tab_index;
		}
		break;
	}

	$legacy_index = $parsed_block['attrs']['activeTabIndex'] ?? 0;
	if ( is_int( $legacy_index ) && $legacy_index >= 0 && $legacy_index < $tab_count ) {
		return $legacy_index;
	}

	return 0;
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
	if ( 'core/tabs' === $parsed_block['blockName'] ) {
		static $seen_ids = array();

		$anchor = $parsed_block['attrs']['anchor'] ?? '';
		$anchor = is_string( $anchor ) ? $anchor : '';

		/*
		 * Use the anchor as the tabs ID the first time it is rendered, so links
		 * to its tabs keep working. A repeat render (e.g. a synced pattern used
		 * twice) gets a generated ID, so its tab IDs don't clash. Every ID used
		 * is recorded so generated IDs and anchors never collide.
		 */
		if ( '' !== $anchor && ! isset( $seen_ids[ $anchor ] ) ) {
			$tabs_id = $anchor;
		} else {
			do {
				$tabs_id = wp_unique_prefixed_id( '' !== $anchor ? $anchor . '__' : 'tabs_' );
			} while ( isset( $seen_ids[ $tabs_id ] ) );
		}

		$seen_ids[ $tabs_id ] = true;

		$tabs_list                 = block_core_tabs_generate_tabs_list( $parsed_block['innerBlocks'] ?? array(), $tabs_id );
		$context['core/tabs-list'] = $tabs_list;
		$context['core/tabs-id']   = $tabs_id;
	}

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

	$active_tab_index = block_core_tabs_get_default_tab_index( $block->parsed_block, count( $tabs_list ) );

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
			)
		)
	);
	$tag_processor->set_attribute( 'data-wp-init', 'callbacks.activateTabByHash' );
	$tag_processor->set_attribute( 'data-wp-on-window--hashchange', 'callbacks.activateTabByHash' );

	$output = $tag_processor->get_updated_html();

	// Text direction for the arrow keys, as the view script can't use `isRTL()`.
	wp_interactivity_config( 'core/tabs', array( 'isRTL' => is_rtl() ) );

	/**
	 * Builds a client side state for just this tabs instance, so each
	 * core/tabs block manages its own state, like context.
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
