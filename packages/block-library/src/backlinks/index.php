<?php
/**
 * Server-side rendering of the `core/backlinks` block.
 *
 * The block only renders. Finding which posts link to the current one is
 * done elsewhere and handed to the block through the
 * `block_core_backlinks_items` filter, so the way links are discovered and
 * stored can change without touching this file.
 *
 * @package WordPress
 */

/**
 * Returns the published posts that link to a post.
 *
 * Nothing in this function scans content. It asks the discovery layer, which
 * hooks into the `block_core_backlinks_items` filter, for at most `$limit`
 * items, then drops anything the current reader must not see.
 *
 * @since 7.3.0
 *
 * @param int $post_id The post being linked to.
 * @param int $limit   The most items to return.
 * @return array[] List of items, each with a `post_id` (int) and a `context` (string, may be empty).
 */
function block_core_backlinks_get_items( $post_id, $limit ) {
	/**
	 * Filters the posts that link to a post.
	 *
	 * Discovery layers return a list of arrays, each with a `post_id` and a
	 * `context` (the plain-text sentence that holds the link). Returning null
	 * means there is no discovery layer, and the block renders nothing.
	 *
	 * @since 7.3.0
	 *
	 * @param array[]|null $items   Items, or null.
	 * @param int          $post_id The post being linked to.
	 * @param int          $limit   The most items to return.
	 */
	$items = apply_filters( 'block_core_backlinks_items', null, $post_id, $limit );
	if ( ! is_array( $items ) ) {
		return array();
	}

	$result = array();
	$seen   = array();
	foreach ( $items as $item ) {
		$source_id = isset( $item['post_id'] ) ? (int) $item['post_id'] : 0;
		if ( ! $source_id || $source_id === (int) $post_id || isset( $seen[ $source_id ] ) ) {
			continue;
		}

		// Whatever the discovery layer returns, only public, published, unprotected posts are shown.
		$source = get_post( $source_id );
		if (
			! $source ||
			'publish' !== get_post_status( $source ) ||
			post_password_required( $source ) ||
			! is_post_type_viewable( $source->post_type )
		) {
			continue;
		}

		$seen[ $source_id ] = true;
		$result[]           = array(
			'post_id' => $source_id,
			'context' => isset( $item['context'] ) && is_string( $item['context'] ) ? $item['context'] : '',
		);

		if ( count( $result ) >= $limit ) {
			break;
		}
	}

	return $result;
}

/**
 * Renders one backlink as a list item.
 *
 * @since 7.3.0
 *
 * @param array $item         An item from block_core_backlinks_get_items().
 * @param bool  $show_context Whether to show the sentence that holds the link.
 * @return string List item markup.
 */
function block_core_backlinks_render_item( $item, $show_context ) {
	$title = get_the_title( $item['post_id'] );
	if ( '' === trim( wp_strip_all_tags( $title ) ) ) {
		$title = esc_html(
			sprintf(
				/* translators: %s: The date the untitled post was published. */
				__( 'Untitled, %s' ),
				get_the_date( '', $item['post_id'] )
			)
		);
	}

	$markup = sprintf(
		'<a class="wp-block-backlinks__link" href="%1$s">%2$s</a>',
		esc_url( get_permalink( $item['post_id'] ) ),
		// `get_the_title()` is already filtered for display; strip anything but inline formatting.
		wp_kses(
			$title,
			array(
				'em'     => array(),
				'strong' => array(),
				'i'      => array(),
				'b'      => array(),
			)
		)
	);

	if ( $show_context && '' !== $item['context'] ) {
		$markup .= sprintf(
			'<p class="wp-block-backlinks__context">%s</p>',
			esc_html( $item['context'] )
		);
	}

	return '<li class="wp-block-backlinks__item">' . $markup . '</li>';
}

/**
 * Renders the `core/backlinks` block on the server.
 *
 * @since 7.3.0
 *
 * @param array    $attributes Block attributes.
 * @param string   $content    Block default content.
 * @param WP_Block $block      Block instance.
 * @return string Returns the list of backlinks, or an empty string when there are none.
 */
function render_block_core_backlinks( $attributes, $content, $block ) {
	if ( ! isset( $block->context['postId'] ) ) {
		return '';
	}

	$post_id = (int) $block->context['postId'];
	$limit   = isset( $attributes['postsToShow'] ) ? (int) $attributes['postsToShow'] : 5;
	$limit   = max( 1, min( 20, $limit ) );
	$items   = block_core_backlinks_get_items( $post_id, $limit );

	// Nothing links here: no wrapper, no heading.
	if ( empty( $items ) ) {
		return '';
	}

	$show_context = ! isset( $attributes['showContext'] ) || (bool) $attributes['showContext'];
	$list_items   = '';
	foreach ( $items as $item ) {
		$list_items .= block_core_backlinks_render_item( $item, $show_context );
	}

	$heading = isset( $attributes['heading'] ) ? $attributes['heading'] : __( 'Linked from' );
	$level   = isset( $attributes['level'] ) ? (int) $attributes['level'] : 2;
	$level   = max( 1, min( 6, $level ) );

	$heading_markup = '';
	if ( '' !== trim( wp_strip_all_tags( $heading ) ) ) {
		$heading_markup = sprintf(
			'<h%1$d class="wp-block-backlinks__heading">%2$s</h%1$d>',
			$level,
			wp_kses(
				$heading,
				array(
					'em'     => array(),
					'strong' => array(),
				)
			)
		);
	}

	return sprintf(
		'<div %1$s>%2$s<ul class="wp-block-backlinks__list" role="list">%3$s</ul></div>',
		get_block_wrapper_attributes(),
		$heading_markup,
		$list_items
	);
}

/**
 * Registers the `core/backlinks` block on the server.
 *
 * @since 7.3.0
 */
function register_block_core_backlinks() {
	register_block_type_from_metadata(
		__DIR__ . '/backlinks',
		array(
			'render_callback' => 'render_block_core_backlinks',
		)
	);
}
add_action( 'init', 'register_block_core_backlinks' );
