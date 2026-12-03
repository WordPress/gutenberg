<?php
/**
 * Tab Panel Block
 *
 * @package WordPress
 */

/**
 * Render callback for core/tab-panel.
 *
 * @since 7.1.0
 *
 * @param array     $attributes Block attributes.
 * @param string    $content    Block content.
 * @param \WP_Block $block      Block instance.
 *
 * @return string Updated HTML.
 */
function block_core_tab_panel_render( array $attributes, string $content, \WP_Block $block ): string {
	$tabs_id   = $block->context['core/tabs-id'] ?? '';
	$tabs_list = $block->context['core/tabs-list'] ?? array();

	static $tab_counters = array();

	$tab_counters[ $tabs_id ] ??= 1;

	$tab_number = $tab_counters[ $tabs_id ];
	++$tab_counters[ $tabs_id ];

	$tag_processor = new WP_HTML_Tag_Processor( $content );
	$tag_processor->next_tag( array( 'class_name' => 'wp-block-tab-panel' ) );

	/*
	 * Take the ID from the tabs list, which the tab buttons use too, so that a
	 * panel whose anchor repeats an earlier panel's gets the same unique ID as
	 * its tab. Otherwise use the user's custom anchor if present, or fall back
	 * to the generated position-based ID.
	 */
	$tab_id = $tabs_list[ $tab_number - 1 ] ?? (string) $tag_processor->get_attribute( 'id' );
	if ( empty( $tab_id ) ) {
		$tab_id = ! empty( $tabs_id )
			? $tabs_id . '-tab-' . $tab_number
			: 'tab-' . $tab_number;
	}
	$tag_processor->set_attribute( 'id', $tab_id );

	$tag_processor->set_attribute( 'aria-labelledby', 'tab__' . $tab_id );

	/*
	 * Hiding a panel is left to the client, which is why `hidden` is bound to a
	 * state getter the server cannot resolve rather than set here: a visitor
	 * whose browser never runs the block's script is then given the content of
	 * every panel instead of none of it. `core/accordion` works the same way.
	 */
	$tag_processor->set_attribute( 'data-wp-bind--hidden', 'state.isHidden' );
	$tag_processor->set_attribute( 'data-wp-bind--tabindex', 'state.tabIndexAttribute' );
	$tag_processor->set_attribute( 'data-wp-on--beforematch', 'actions.handleBeforeMatch' );

	return (string) $tag_processor->get_updated_html();
}

/**
 * Registers the `core/tab-panel` block on the server.
 *
 * @hook init
 *
 * @since 7.1.0
 */
function register_block_core_tab_panel() {
	register_block_type_from_metadata(
		__DIR__ . '/tab-panel',
		array(
			'render_callback' => 'block_core_tab_panel_render',
		)
	);
}
add_action( 'init', 'register_block_core_tab_panel' );
