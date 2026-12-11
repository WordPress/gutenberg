<?php
/**
 * Pattern overrides additions for WordPress 7.3.
 *
 * @package gutenberg
 */

/**
 * Replaces the inner blocks of each Group in a synced pattern or template part
 * whose inner blocks are overridden by the block that shows it.
 *
 * A Group in a synced pattern or template part can be given a name and the
 * pattern overrides binding, like any block that supports overrides. Its
 * override is its new inner blocks, under the Group's name, as `innerBlocks`:
 * serialized markup from a Pattern block's `content` attribute, or parsed
 * blocks from the Override blocks inside a Template Part block.
 *
 * @since 7.3.0
 *
 * @param array $blocks    The parsed blocks of the pattern or template part.
 * @param array $overrides The overrides, keyed by Group name.
 * @return array The parsed blocks with the overrides applied.
 */
function gutenberg_apply_pattern_overrides_to_inner_blocks( $blocks, $overrides ) {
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
			$override = $overrides[ $name ]['innerBlocks'] ?? null;
			if ( is_string( $override ) ) {
				$inner_blocks_content = $wp_embed->autoembed( $wp_embed->run_shortcode( $override ) );
				$blocks[ $index ]     = gutenberg_replace_parsed_block_inner_blocks( $block, parse_blocks( $inner_blocks_content ) );
			} elseif ( is_array( $override ) ) {
				$blocks[ $index ] = gutenberg_replace_parsed_block_inner_blocks( $block, $override );
			}
			// The override replaces the area's inner blocks, so they aren't
			// searched for other areas.
			continue;
		}

		if ( ! empty( $block['innerBlocks'] ) ) {
			$blocks[ $index ]['innerBlocks'] = gutenberg_apply_pattern_overrides_to_inner_blocks( $block['innerBlocks'], $overrides );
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
function gutenberg_replace_parsed_block_inner_blocks( $block, $inner_blocks ) {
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
