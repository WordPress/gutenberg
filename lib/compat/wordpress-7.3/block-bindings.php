<?php
/**
 * Block bindings additions for WordPress 7.3.
 *
 * A block bindings source supplies the inner blocks of a Group or Column block
 * through `metadata.bindings.innerBlocks`. Block markup replaces the fallback
 * inner blocks, an empty string removes them, and any other value keeps them.
 * Automatic excerpts use the fallback inner blocks when present. Without
 * fallback blocks, the excerpt renders the bound block.
 *
 * In Core, this goes in `get_block_bindings_supported_attributes()`,
 * `get_block_editor_settings()` and `wp-includes/block-bindings/inner-blocks.php`.
 * This file can be removed once the minimum required WordPress version is 7.3.
 *
 * @since 7.3.0
 * @package gutenberg
 * @subpackage Block Bindings
 */

/**
 * Adds `innerBlocks` to the attributes block bindings support on the Group and
 * Column blocks.
 *
 * @since 7.3.0
 *
 * @param string[] $supported_attributes The attributes supported by block bindings.
 * @param string   $block_type           The block type name.
 * @return string[] The supported attributes.
 */
function gutenberg_block_bindings_add_inner_blocks_support( $supported_attributes, $block_type ) {
	if ( in_array( $block_type, array( 'core/group', 'core/column' ), true ) && ! in_array( 'innerBlocks', $supported_attributes, true ) ) {
		$supported_attributes[] = 'innerBlocks';
	}
	return $supported_attributes;
}
add_filter( 'block_bindings_supported_attributes', 'gutenberg_block_bindings_add_inner_blocks_support', 10, 2 );

/**
 * Keeps the editor from offering `innerBlocks` bindings on the Group and Column
 * blocks, since it doesn't render them yet.
 *
 * @since 7.3.0
 *
 * @param array<mixed> $settings The block editor settings.
 * @return array<mixed> The block editor settings.
 */
function gutenberg_block_bindings_remove_inner_blocks_from_editor( $settings ) {
	$supported_attributes = $settings['__experimentalBlockBindingsSupportedAttributes'] ?? null;
	if ( ! is_array( $supported_attributes ) ) {
		return $settings;
	}
	foreach ( array( 'core/group', 'core/column' ) as $block_type ) {
		if ( ! isset( $supported_attributes[ $block_type ] ) || ! is_array( $supported_attributes[ $block_type ] ) ) {
			continue;
		}
		$attributes = array_values(
			array_filter(
				$supported_attributes[ $block_type ],
				static function ( $attribute ) {
					return 'innerBlocks' !== $attribute;
				}
			)
		);
		if ( $attributes ) {
			$supported_attributes[ $block_type ] = $attributes;
		} else {
			unset( $supported_attributes[ $block_type ] );
		}
	}
	$settings['__experimentalBlockBindingsSupportedAttributes'] = $supported_attributes;
	return $settings;
}
add_filter( 'block_editor_settings_all', 'gutenberg_block_bindings_remove_inner_blocks_from_editor' );

/**
 * Determines whether a source value supplies inner blocks: an empty string, or
 * markup whose first block delimiter, after any whitespace, opens a block.
 *
 * @since 7.3.0
 *
 * @param string $value The value of the source.
 * @return bool Whether the value supplies inner blocks.
 */
function gutenberg_block_bindings_is_inner_blocks_value( $value ) {
	if ( '' === $value ) {
		return true;
	}

	$processor = new WP_Block_Processor( $value );
	while ( $processor->next_token() ) {
		if ( $processor->is_html() && ! $processor->is_non_whitespace_html() ) {
			continue;
		}
		return ! $processor->is_html() && $processor->opens_block();
	}
	return false;
}

/**
 * Stops tracking a bound block, and the ones rendering inside it, once its
 * render filters have run.
 *
 * Gives the bound block back its own inner blocks, so that rendering it again
 * without a value renders them.
 *
 * If an outermost block throws, its render filter never runs. For the rest of
 * the PHP process, even unrelated bindings share its remaining budget and
 * render their fallback once it runs out.
 *
 * @since 7.3.0
 *
 * @param string        $block_content The rendered block.
 * @param array<mixed>  $parsed_block  The parsed block.
 * @param WP_Block|null $instance      Optional. The block instance.
 * @return string The rendered block.
 */
function gutenberg_block_bindings_forget_rendered_inner_blocks( $block_content, $parsed_block, $instance = null ) {
	foreach ( Gutenberg_Block_Bindings_Inner_Blocks::$rendering as $index => $rendering ) {
		if ( $rendering['bound_block'] === $instance ) {
			if ( $rendering['nested_renders'] > 0 ) {
				--Gutenberg_Block_Bindings_Inner_Blocks::$rendering[ $index ]['nested_renders'];
				break;
			}
			$own                     = $rendering['own_inner_blocks'];
			$instance->parsed_block  = array_merge( $instance->parsed_block, $own['parsed_block'] );
			$instance->inner_blocks  = $own['inner_blocks'];
			$instance->inner_content = $own['inner_content'];
			$instance->inner_html    = $own['inner_html'];
			Gutenberg_Block_Bindings_Inner_Blocks::$rendering = array_slice( Gutenberg_Block_Bindings_Inner_Blocks::$rendering, 0, $index );
			break;
		}
	}
	return $block_content;
}
add_filter( 'render_block_core/group', 'gutenberg_block_bindings_forget_rendered_inner_blocks', PHP_INT_MAX, 3 );
add_filter( 'render_block_core/column', 'gutenberg_block_bindings_forget_rendered_inner_blocks', PHP_INT_MAX, 3 );

/**
 * Parses the inner blocks a source supplies.
 *
 * The markup never went through the sanitizing on save, so it is sanitized with
 * `wp_kses_post()`. Embeds expand as in post content and can add oEmbed
 * cache entries to the post being rendered. Shortcodes don't expand here, so in
 * a template they render as text.
 *
 * @since 7.3.0
 *
 * @global WP_Embed $wp_embed WordPress Embed object.
 *
 * @param string $markup The serialized blocks.
 * @return array<mixed> The parsed blocks.
 */
function gutenberg_block_bindings_parse_bound_inner_blocks( $markup ) {
	global $wp_embed;

	if ( '' === $markup ) {
		return array();
	}

	$markup = wp_kses_post( $markup );
	if ( $wp_embed instanceof WP_Embed ) {
		$markup = $wp_embed->run_shortcode( $markup );
		$markup = $wp_embed->autoembed( $markup );
	}

	$blocks = array();
	foreach ( parse_blocks( $markup ) as $block ) {
		// Whitespace between serialized blocks doesn't occupy a fallback slot.
		if ( null === $block['blockName'] && '' === trim( $block['innerHTML'] ) ) {
			continue;
		}
		// @phpstan-ignore argument.type (Core's docblock says WP_Block_Parser_Block, but the function takes a parsed block array.)
		$blocks[] = filter_block_kses( $block, 'post' );
	}

	return gutenberg_block_bindings_strip_custom_css( $blocks );
}

/**
 * Removes the custom CSS of the supplied blocks and their inner blocks. Only
 * users who can edit CSS may add it, and the author of the value is unknown.
 *
 * @since 7.3.0
 *
 * @param array<mixed> $blocks The parsed blocks.
 * @return array<mixed> The parsed blocks.
 */
function gutenberg_block_bindings_strip_custom_css( $blocks ) {
	foreach ( $blocks as &$block ) {
		if ( ! is_array( $block ) ) {
			continue;
		}
		if ( is_array( $block['attrs'] ) && isset( $block['attrs']['style'] ) && is_array( $block['attrs']['style'] ) ) {
			$block['attrs']['style'] = gutenberg_strip_custom_css_from_style_array( $block['attrs']['style'] );
			if ( empty( $block['attrs']['style'] ) ) {
				unset( $block['attrs']['style'] );
			}
		}
		if ( is_array( $block['innerBlocks'] ) ) {
			$block['innerBlocks'] = gutenberg_block_bindings_strip_custom_css( $block['innerBlocks'] );
		}
	}
	return $blocks;
}

/**
 * Returns the inner content of a block with slots for the given number of inner
 * blocks.
 *
 * Each inner block takes the place of one fallback inner block, and the HTML
 * between them stays. Extra inner blocks go after the last fallback inner
 * block, and leftover fallback inner blocks are removed.
 *
 * A block without fallback inner blocks gets the slots before the closing tag
 * of its wrapper, the last top-level element of its markup.
 *
 * @since 7.3.0
 *
 * @param mixed       $inner_content The inner content of the block.
 * @param int<0, max> $count         The number of inner blocks.
 * @return array<mixed>|null The inner content, or null without an element to put the inner blocks in.
 */
function gutenberg_block_bindings_get_inner_content_with_slots( $inner_content, $count ) {
	if ( ! is_array( $inner_content ) ) {
		return null;
	}

	$own_slots = array_keys( $inner_content, null, true );
	if ( $own_slots ) {
		$own_slot_count = count( $own_slots );
		if ( $count < $own_slot_count ) {
			foreach ( array_slice( $own_slots, $count ) as $slot ) {
				unset( $inner_content[ $slot ] );
			}
			return array_values( $inner_content );
		} elseif ( $count > $own_slot_count ) {
			array_splice( $inner_content, end( $own_slots ) + 1, 0, array_fill( 0, $count - $own_slot_count, null ) );
		}

		return $inner_content;
	}

	$processor = WP_HTML_Processor::create_fragment( implode( '', array_filter( $inner_content, 'is_string' ) ) );
	if ( null === $processor ) {
		return null;
	}

	$tokens        = array();
	$wrapper_depth = null;
	$closer_index  = null;
	while ( $processor->next_token() ) {
		$tokens[] = $processor->serialize_token();
		if ( '#tag' !== $processor->get_token_type() ) {
			continue;
		}
		if ( null === $wrapper_depth && ! $processor->is_tag_closer() ) {
			$wrapper_depth = $processor->get_current_depth();
		} elseif ( null !== $wrapper_depth && $processor->is_tag_closer() && $processor->get_current_depth() === $wrapper_depth - 1 ) {
			$closer_index = count( $tokens ) - 1;
		}
	}
	if ( null === $closer_index || null !== $processor->get_last_error() || $processor->paused_at_incomplete_token() ) {
		return null;
	}

	$before = implode( '', array_slice( $tokens, 0, $closer_index ) );
	$after  = implode( '', array_slice( $tokens, $closer_index ) );
	return array_merge( array( $before ), array_fill( 0, $count, null ), array( $after ) );
}

/**
 * Replaces the inner blocks of a bound block with the ones its source supplies.
 * During rendering, returns null so the value never becomes an attribute.
 *
 * The block keeps its fallback inner blocks when:
 *
 * - The binding comes from `__default`, not from the block itself.
 * - The value supplies no inner blocks.
 * - The same source call is already rendering, so supplied blocks can't loop
 *   forever. A source call is the source, its arguments, the context it uses,
 *   and the block name and attributes. A source that renders its own binding
 *   before returning isn't covered.
 * - The outermost binding has supplied 100 nested bindings, counting siblings.
 * - The block has no element to put them in.
 *
 * @since 7.3.0
 *
 * @param mixed        $value          The value of the source.
 * @param string       $source_name    The name of the source.
 * @param array<mixed> $source_args    The arguments of the binding.
 * @param WP_Block     $block_instance The block instance.
 * @param string       $attribute_name The name of the bound attribute.
 * @return mixed The value, or null when rendering a Group or Column binding.
 */
function gutenberg_block_bindings_replace_inner_blocks( $value, $source_name, $source_args, $block_instance, $attribute_name ) {
	if ( 'innerBlocks' !== $attribute_name || ! in_array( $block_instance->name, array( 'core/group', 'core/column' ), true ) ) {
		return $value;
	}

	$source = get_block_bindings_source( $source_name );
	if ( null === $source ) {
		return null;
	}

	// Older Core runs this filter for direct source reads too. Only the block's
	// own binding pass has a matching render filter to restore the children.
	$trace = debug_backtrace( DEBUG_BACKTRACE_IGNORE_ARGS, 8 );
	foreach ( $trace as $index => $frame ) {
		if ( WP_Block_Bindings_Source::class === ( $frame['class'] ?? null ) && 'get_value' === $frame['function'] ) {
			$caller = $trace[ $index + 1 ] ?? array();
			break;
		}
	}
	if ( WP_Block::class !== ( $caller['class'] ?? null ) || 'process_block_bindings' !== ( $caller['function'] ?? null ) ) {
		return $value;
	}

	// A filter can render the same instance again while its children are rendering.
	foreach ( Gutenberg_Block_Bindings_Inner_Blocks::$rendering as $index => $rendering ) {
		if ( $rendering['bound_block'] === $block_instance ) {
			++Gutenberg_Block_Bindings_Inner_Blocks::$rendering[ $index ]['nested_renders'];
			return null;
		}
	}

	$own_binding_source = _wp_array_get( $block_instance->parsed_block, array( 'attrs', 'metadata', 'bindings', 'innerBlocks', 'source' ) );
	if ( $own_binding_source !== $source_name || ! is_string( $value ) || ! gutenberg_block_bindings_is_inner_blocks_value( $value ) ) {
		return null;
	}

	$context     = array_intersect_key( $block_instance->context, array_flip( (array) $source->uses_context ) );
	$source_call = array( $source_name, $source_args, $context, $block_instance->name, $block_instance->attributes );
	wp_recursive_ksort( $source_call );
	foreach ( Gutenberg_Block_Bindings_Inner_Blocks::$rendering as $rendering ) {
		if ( $rendering['source_call'] === $source_call ) {
			return null;
		}
	}

	$depth = count( Gutenberg_Block_Bindings_Inner_Blocks::$rendering );
	if ( $depth > 0 && Gutenberg_Block_Bindings_Inner_Blocks::$budget_spent >= 100 ) {
		return null;
	}

	$own_inner_blocks = array(
		'parsed_block'  => array_intersect_key( $block_instance->parsed_block, array_flip( array( 'innerBlocks', 'innerContent', 'innerHTML' ) ) ),
		'inner_blocks'  => $block_instance->inner_blocks,
		'inner_content' => $block_instance->inner_content,
		'inner_html'    => $block_instance->inner_html,
	);

	// Expanding an embed can render another block with the same binding.
	Gutenberg_Block_Bindings_Inner_Blocks::$budget_spent = $depth > 0 ? Gutenberg_Block_Bindings_Inner_Blocks::$budget_spent + 1 : 0;
	Gutenberg_Block_Bindings_Inner_Blocks::$rendering[]  = array(
		'bound_block'      => $block_instance,
		'source_call'      => $source_call,
		'nested_renders'   => 0,
		'own_inner_blocks' => $own_inner_blocks,
	);

	try {
		$blocks        = gutenberg_block_bindings_parse_bound_inner_blocks( $value );
		$inner_content = gutenberg_block_bindings_get_inner_content_with_slots( $block_instance->parsed_block['innerContent'] ?? null, count( $blocks ) );
		if ( null === $inner_content ) {
			return null;
		}
	} finally {
		if ( ! isset( $inner_content ) ) {
			Gutenberg_Block_Bindings_Inner_Blocks::$rendering = array_slice( Gutenberg_Block_Bindings_Inner_Blocks::$rendering, 0, $depth );
			if ( $depth > 0 ) {
				--Gutenberg_Block_Bindings_Inner_Blocks::$budget_spent;
			}
		}
	}

	$block_instance->parsed_block['innerBlocks']  = $blocks;
	$block_instance->parsed_block['innerContent'] = $inner_content;
	$block_instance->parsed_block['innerHTML']    = implode( '', array_filter( $inner_content, 'is_string' ) );
	$block_instance->inner_blocks                 = new WP_Block_List( array() );
	$block_instance->inner_content                = $inner_content;
	$block_instance->refresh_parsed_block_dependents();

	return null;
}
add_filter( 'block_bindings_source_value', 'gutenberg_block_bindings_replace_inner_blocks', PHP_INT_MAX, 5 );
