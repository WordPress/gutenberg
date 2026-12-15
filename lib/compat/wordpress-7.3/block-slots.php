<?php
/**
 * Slot block functions.
 *
 * A Slot block marks an area of a synced pattern or template part that each
 * Pattern or Template Part block showing it fills with its own blocks. Those
 * blocks are saved as Override blocks inside the Pattern or Template Part
 * block, each named after the Slot it fills.
 *
 * @package gutenberg
 */

if ( ! function_exists( 'wp_get_block_slot_fills' ) ) {
	/**
	 * Returns the blocks that a Pattern or Template Part block fills Slots with,
	 * from the Override blocks saved inside it.
	 *
	 * @since 7.3.0
	 *
	 * @param array<mixed> $inner_blocks The parsed inner blocks of the Pattern or Template Part block.
	 * @return array<string, array<mixed>> The parsed blocks of each fill, keyed by Slot name.
	 */
	function wp_get_block_slot_fills( array $inner_blocks ): array {
		$fills = array();
		foreach ( $inner_blocks as $inner_block ) {
			if ( ! is_array( $inner_block ) || 'core/override' !== ( $inner_block['blockName'] ?? null ) ) {
				continue;
			}
			$attributes = $inner_block['attrs'] ?? null;
			$name       = is_array( $attributes ) ? ( $attributes['name'] ?? null ) : null;
			$blocks     = $inner_block['innerBlocks'] ?? null;
			if ( is_string( $name ) && '' !== $name && is_array( $blocks ) && ! isset( $fills[ $name ] ) ) {
				$fills[ $name ] = $blocks;
			}
		}
		return $fills;
	}
}

if ( ! function_exists( 'wp_fill_block_slots' ) ) {
	/**
	 * Fills the Slot blocks of a synced pattern or template part.
	 *
	 * Each Slot block with a fill gets the fill as its inner blocks. A Slot
	 * inside another Slot, or inside a Pattern or Template Part block, belongs
	 * to that block's content, so it isn't filled. When two Slots have the
	 * same name, the first one is filled.
	 *
	 * @since 7.3.0
	 *
	 * @param array<mixed>                $blocks The parsed blocks of the synced pattern or template part.
	 * @param array<string, array<mixed>> $fills  The parsed blocks of each fill, keyed by Slot name.
	 * @return array<mixed> The parsed blocks with the Slots filled.
	 */
	function wp_fill_block_slots( array $blocks, array $fills ): array {
		$filled = array();
		return _wp_fill_block_slots( $blocks, $fills, $filled );
	}
}

if ( ! function_exists( '_wp_fill_block_slots' ) ) {
	/**
	 * Fills the Slot blocks of a list of parsed blocks, and of their inner blocks.
	 *
	 * @since 7.3.0
	 * @access private
	 *
	 * @param array<mixed>                $blocks The parsed blocks.
	 * @param array<string, array<mixed>> $fills  The parsed blocks of each fill, keyed by Slot name.
	 * @param array<string, true>         $filled The names of the Slots already filled, which is updated.
	 * @return array<mixed> The parsed blocks with the Slots filled.
	 */
	function _wp_fill_block_slots( array $blocks, array $fills, array &$filled ): array {
		foreach ( $blocks as $index => $block ) {
			if ( ! is_array( $block ) ) {
				continue;
			}
			$block_name = $block['blockName'] ?? null;

			if ( 'core/slot' === $block_name ) {
				$attributes = $block['attrs'] ?? null;
				$name       = is_array( $attributes ) ? ( $attributes['name'] ?? null ) : null;
				if ( is_string( $name ) && isset( $fills[ $name ] ) && ! isset( $filled[ $name ] ) ) {
					$filled[ $name ]  = true;
					$blocks[ $index ] = _wp_replace_parsed_block_inner_blocks( $block, $fills[ $name ] );
				}
				continue;
			}

			// The Slots in a Pattern or Template Part block are filled by it.
			if ( 'core/block' === $block_name || 'core/template-part' === $block_name ) {
				continue;
			}

			$inner_blocks = $block['innerBlocks'] ?? null;
			if ( is_array( $inner_blocks ) && array() !== $inner_blocks ) {
				$block['innerBlocks'] = _wp_fill_block_slots( $inner_blocks, $fills, $filled );
				$blocks[ $index ]     = $block;
			}
		}

		return $blocks;
	}
}

if ( ! function_exists( '_wp_replace_parsed_block_inner_blocks' ) ) {
	/**
	 * Replaces the inner blocks of a parsed block, keeping the markup around them.
	 *
	 * @since 7.3.0
	 * @access private
	 *
	 * @param array<mixed> $block        The parsed block.
	 * @param array<mixed> $inner_blocks The parsed blocks to put inside it.
	 * @return array<mixed> The parsed block with its new inner blocks.
	 */
	function _wp_replace_parsed_block_inner_blocks( array $block, array $inner_blocks ): array {
		$inner_content = $block['innerContent'] ?? null;
		$inner_content = is_array( $inner_content ) ? $inner_content : array();

		$opening = '';
		$closing = '';
		$is_open = true;
		foreach ( $inner_content as $chunk ) {
			if ( null === $chunk ) {
				// Markup between inner blocks is dropped with the inner blocks.
				$is_open = false;
				$closing = '';
				continue;
			}
			if ( ! is_string( $chunk ) ) {
				continue;
			}
			if ( $is_open ) {
				$opening .= $chunk;
			} else {
				$closing .= $chunk;
			}
		}

		// With no inner blocks, the markup is the wrapper's opening and closing
		// tags, so the inner blocks go before the closing tag.
		if ( $is_open ) {
			$position = strrpos( $opening, '</' );
			if ( false !== $position ) {
				$closing = substr( $opening, $position );
				$opening = substr( $opening, 0, $position );
			}
		}

		$block['innerBlocks']  = $inner_blocks;
		$block['innerContent'] = array_merge(
			array( $opening ),
			array_fill( 0, count( $inner_blocks ), null ),
			array( $closing )
		);

		return $block;
	}
}
