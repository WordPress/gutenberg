<?php
/**
 * Server-side rendering of the `core/block` block.
 *
 * @package WordPress
 */

/**
 * Renders the `core/block` block on server.
 *
 * @since 5.0.0
 *
 * @global WP_Embed $wp_embed
 *
 * @param array $attributes The block attributes.
 *
 * @return string Rendered HTML of the referenced block.
 */
function render_block_core_block( $attributes, $content, $block_instance ) {
	static $seen_refs = array();

	if ( empty( $attributes['ref'] ) ) {
		return '';
	}

	$reusable_block = get_post( $attributes['ref'] );
	if ( ! $reusable_block || 'wp_block' !== $reusable_block->post_type ) {
		return '';
	}

	if ( isset( $seen_refs[ $attributes['ref'] ] ) ) {
		// WP_DEBUG_DISPLAY must only be honored when WP_DEBUG. This precedent
		// is set in `wp_debug_mode()`.
		$is_debug = WP_DEBUG && WP_DEBUG_DISPLAY;

		return $is_debug ?
			// translators: Visible only in the front end, this warning takes the place of a faulty block.
			__( '[block rendering halted]' ) :
			'';
	}

	if ( 'publish' !== $reusable_block->post_status || ! empty( $reusable_block->post_password ) ) {
		return '';
	}

	$seen_refs[ $attributes['ref'] ] = true;

	// Handle embeds for reusable blocks.
	global $wp_embed;
	$content = $wp_embed->run_shortcode( $reusable_block->post_content );
	$content = $wp_embed->autoembed( $content );

	// Back compat.
	// For blocks that have not been migrated in the editor, add some back compat
	// so that front-end rendering continues to work.

	// This matches the `v2` deprecation. Removes the inner `values` property
	// from every item.
	if ( isset( $attributes['content'] ) ) {
		foreach ( $attributes['content'] as &$content_data ) {
			if ( isset( $content_data['values'] ) ) {
				$is_assoc_array = is_array( $content_data['values'] ) && ! wp_is_numeric_array( $content_data['values'] );

				if ( $is_assoc_array ) {
					$content_data = $content_data['values'];
				}
			}
		}
	}

	// This matches the `v1` deprecation. Rename `overrides` to `content`.
	if ( isset( $attributes['overrides'] ) && ! isset( $attributes['content'] ) ) {
		$attributes['content'] = $attributes['overrides'];
	}

	// Apply Block Hooks.
	$content = apply_block_hooks_to_content_from_post_object( $content, $reusable_block );

	/**
	 * We attach the blocks from $content as inner blocks to the Synced Pattern block instance.
	 * This ensures that block context available to the Synced Pattern block instance is provided to
	 * those blocks.
	 */
	$blocks = parse_blocks( $content );
	if ( ! empty( $attributes['content'] ) && is_array( $attributes['content'] ) ) {
		$blocks = block_core_block_apply_inner_blocks_overrides( $blocks, $attributes['content'] );
	}
	$block_instance->parsed_block['innerBlocks']  = $blocks;
	$block_instance->parsed_block['innerContent'] = array_fill( 0, count( $block_instance->parsed_block['innerBlocks'] ), null );
	$block_instance->refresh_context_dependents();

	$content = $block_instance->render( array( 'dynamic' => false ) );
	unset( $seen_refs[ $attributes['ref'] ] );

	return $content;
}

/**
 * Replaces the inner blocks of each Group in a synced pattern whose inner blocks
 * are overridden by the pattern instance.
 *
 * A Group in a synced pattern can be given a name and the pattern overrides
 * binding, like any block that supports overrides. Its override is the
 * serialized markup of its inner blocks, stored in the instance's `content`
 * attribute under the Group's name, as `innerBlocks`.
 *
 * @since 7.3.0
 *
 * @param array $blocks    The pattern's parsed blocks.
 * @param array $overrides The pattern instance's `content` attribute.
 * @return array The parsed blocks with the overrides applied.
 */
function block_core_block_apply_inner_blocks_overrides( $blocks, $overrides ) {
	global $wp_embed;

	foreach ( $blocks as $index => $block ) {
		$name     = $block['attrs']['metadata']['name'] ?? null;
		$bindings = $block['attrs']['metadata']['bindings'] ?? null;
		$is_area  = 'core/group' === $block['blockName'] &&
			is_string( $name ) &&
			is_array( $bindings ) &&
			isset( $bindings['__default']['source'] ) &&
			'core/pattern-overrides' === $bindings['__default']['source'];

		if ( $is_area ) {
			if ( isset( $overrides[ $name ]['innerBlocks'] ) && is_string( $overrides[ $name ]['innerBlocks'] ) ) {
				$inner_blocks_content = $wp_embed->autoembed( $wp_embed->run_shortcode( $overrides[ $name ]['innerBlocks'] ) );
				$blocks[ $index ]     = block_core_block_replace_inner_blocks( $block, parse_blocks( $inner_blocks_content ) );
			}
			// The override replaces the area's inner blocks, so they aren't
			// searched for other areas.
			continue;
		}

		if ( ! empty( $block['innerBlocks'] ) ) {
			$blocks[ $index ]['innerBlocks'] = block_core_block_apply_inner_blocks_overrides( $block['innerBlocks'], $overrides );
		}
	}

	return $blocks;
}

/**
 * Replaces the inner blocks of a parsed block, keeping the markup around them.
 *
 * @since 7.3.0
 *
 * @param array $block        The parsed block.
 * @param array $inner_blocks The parsed blocks to put inside it.
 * @return array The parsed block with its new inner blocks.
 */
function block_core_block_replace_inner_blocks( $block, $inner_blocks ) {
	$inner_content = $block['innerContent'] ?? array();

	if ( empty( $block['innerBlocks'] ) ) {
		// With no inner blocks, the markup is the wrapper's opening and
		// closing tags. The inner blocks go before the closing tag.
		$markup   = implode( '', array_filter( $inner_content, 'is_string' ) );
		$position = strrpos( $markup, '</' );
		$opening  = false === $position ? $markup : substr( $markup, 0, $position );
		$closing  = false === $position ? '' : substr( $markup, $position );
	} else {
		$null_positions = array_keys( $inner_content, null, true );
		$first          = reset( $null_positions );
		$last           = end( $null_positions );
		$opening        = implode( '', array_slice( $inner_content, 0, $first ) );
		$closing        = implode( '', array_slice( $inner_content, $last + 1 ) );
	}

	$block['innerBlocks']  = $inner_blocks;
	$block['innerContent'] = array_merge(
		array( $opening ),
		array_fill( 0, count( $inner_blocks ), null ),
		array( $closing )
	);

	return $block;
}

/**
 * Registers the `core/block` block.
 *
 * @since 5.3.0
 */
function register_block_core_block() {
	register_block_type_from_metadata(
		__DIR__ . '/block',
		array(
			'render_callback' => 'render_block_core_block',
		)
	);
}
add_action( 'init', 'register_block_core_block' );
