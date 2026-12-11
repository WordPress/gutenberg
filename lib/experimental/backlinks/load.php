<?php
/**
 * Loads the backlinks experiment, and keeps saved blocks safe while it's off.
 *
 * @package gutenberg
 */

/**
 * Whether a Query block's query asks for posts that link to the current post.
 *
 * @param array $query The Query block's `query` attribute or context.
 * @return bool
 */
function gutenberg_backlinks_query_links_to_current( $query ) {
	return is_array( $query ) && ! empty( $query['linksToCurrent'] ) && empty( $query['inherit'] );
}

/**
 * Starts the index again from the beginning when the experiment is turned on,
 * so posts saved while it was off get indexed.
 *
 * @param mixed $old_value The experiments before the change.
 * @param mixed $value     The experiments after it.
 */
function gutenberg_backlinks_restart_backfill( $old_value, $value ) {
	$was_on = is_array( $old_value ) && ! empty( $old_value['gutenberg-backlinks'] );
	$is_on  = is_array( $value ) && ! empty( $value['gutenberg-backlinks'] );
	if ( $is_on && ! $was_on ) {
		delete_option( 'gutenberg_backlinks_backfill_cursor' );
	}
}
add_action( 'update_option_gutenberg-experiments', 'gutenberg_backlinks_restart_backfill', 10, 2 );
add_action(
	'add_option_gutenberg-experiments',
	static function ( $option, $value ) {
		gutenberg_backlinks_restart_backfill( array(), $value );
	},
	10,
	2
);

/**
 * Prints nothing for a "Links to this post" Query Loop while the experiment
 * is off. Without the filter it would list every recent post as a backlink.
 *
 * @param string|null $pre_render   Content to short-circuit rendering with.
 * @param array       $parsed_block The block being rendered.
 * @return string|null
 */
function gutenberg_backlinks_hide_while_off( $pre_render, $parsed_block ) {
	if ( null === $pre_render && 'core/query' === $parsed_block['blockName'] && gutenberg_backlinks_query_links_to_current( isset( $parsed_block['attrs']['query'] ) ? $parsed_block['attrs']['query'] : array() ) ) {
		return '';
	}
	return $pre_render;
}

if ( gutenberg_is_experiment_enabled( 'gutenberg-backlinks' ) ) {
	// Save-time link index (replaceable; see the class docblock), the Query Loop
	// "Links to this post" filter, and example patterns.
	require __DIR__ . '/class-gutenberg-backlinks-prototype-index.php';
	require __DIR__ . '/query-loop.php';
	require __DIR__ . '/block-patterns.php';
} else {
	add_filter( 'pre_render_block', 'gutenberg_backlinks_hide_while_off', 20, 2 );
}
