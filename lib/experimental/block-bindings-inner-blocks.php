<?php
/**
 * Inner blocks bindings: a block bindings source supplies the inner blocks of a
 * Group or Column block, through `metadata.bindings.innerBlocks`.
 *
 * Block markup replaces the fallback inner blocks, the ones saved inside the
 * block. An empty string leaves the block empty. Any other value renders the
 * fallback inner blocks. Other blocks opt in by adding `innerBlocks` through the
 * `block_bindings_supported_attributes` filter.
 *
 * In Core, the supported attributes go in
 * `get_block_bindings_supported_attributes()`, the editor settings in
 * `get_block_editor_settings()`, and the rest in
 * `wp-includes/block-bindings/inner-blocks.php`.
 *
 * @package gutenberg
 */

/**
 * Adds `innerBlocks` to the attributes block bindings support on the Group and
 * Column blocks.
 *
 * @since 7.3.0
 *
 * @param string[]|mixed $supported_attributes The attributes supported by block bindings.
 * @param string         $block_type           The block type name.
 * @return string[]|mixed The supported attributes.
 */
function gutenberg_block_bindings_add_inner_blocks_support( $supported_attributes, $block_type ) {
	if ( is_array( $supported_attributes ) && in_array( $block_type, array( 'core/group', 'core/column' ), true ) ) {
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
 * @param array $settings The block editor settings.
 * @return array The block editor settings.
 */
function gutenberg_block_bindings_remove_inner_blocks_from_editor( $settings ) {
	foreach ( array( 'core/group', 'core/column' ) as $block_type ) {
		if ( ! isset( $settings['__experimentalBlockBindingsSupportedAttributes'][ $block_type ] ) ) {
			continue;
		}
		$attributes = array_values( array_diff( (array) $settings['__experimentalBlockBindingsSupportedAttributes'][ $block_type ], array( 'innerBlocks' ) ) );
		if ( $attributes ) {
			$settings['__experimentalBlockBindingsSupportedAttributes'][ $block_type ] = $attributes;
		} else {
			unset( $settings['__experimentalBlockBindingsSupportedAttributes'][ $block_type ] );
		}
	}
	return $settings;
}
add_filter( 'block_editor_settings_all', 'gutenberg_block_bindings_remove_inner_blocks_from_editor' );

/**
 * Determines whether a source value supplies inner blocks: an empty string, or
 * markup whose first block delimiter, after any whitespace, opens a block.
 *
 * @since 7.3.0
 *
 * @param mixed $value The value of the source.
 * @return bool Whether the value supplies inner blocks.
 */
function gutenberg_block_bindings_is_inner_blocks_value( $value ) {
	if ( '' === $value ) {
		return true;
	}
	if ( ! is_string( $value ) ) {
		return false;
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
 * Stops tracking a bound block, and the ones rendering inside it, once it has
 * rendered.
 *
 * A block that throws never reaches this filter and stays tracked. If something
 * catches the exception, later bound blocks count as nested for the rest of the
 * page load. Nothing loops or renders unsanitized because of it.
 *
 * @since 7.3.0
 *
 * @global array[] $gutenberg_block_bindings_rendering_inner_blocks The bound blocks whose supplied inner blocks are rendering, with their source calls.
 *
 * @param string   $block_content The rendered block.
 * @param array    $parsed_block  The parsed block.
 * @param WP_Block $instance      The block instance.
 * @return string The rendered block.
 */
function gutenberg_block_bindings_forget_rendered_inner_blocks( $block_content, $parsed_block, $instance ) {
	global $gutenberg_block_bindings_rendering_inner_blocks;
	foreach ( (array) $gutenberg_block_bindings_rendering_inner_blocks as $index => $rendering ) {
		if ( $rendering['bound_block'] === $instance ) {
			$gutenberg_block_bindings_rendering_inner_blocks = array_slice( $gutenberg_block_bindings_rendering_inner_blocks, 0, $index );
			break;
		}
	}
	return $block_content;
}
add_filter( 'render_block', 'gutenberg_block_bindings_forget_rendered_inner_blocks', 10, 3 );

/**
 * Parses the inner blocks a source supplies.
 *
 * The markup never went through the sanitizing on save, so it is sanitized with
 * `wp_kses_post()`. Embeds expand as in post content.
 *
 * @since 7.3.0
 *
 * @global WP_Embed $wp_embed WordPress Embed object.
 *
 * @param string   $markup         The serialized blocks.
 * @param string   $source_name    The name of the source.
 * @param array    $source_args    The arguments of the binding.
 * @param WP_Block $block_instance The block instance.
 * @return array[] The parsed blocks.
 */
function gutenberg_block_bindings_parse_bound_inner_blocks( $markup, $source_name, $source_args, $block_instance ) {
	global $wp_embed;

	/**
	 * Filters whether the inner blocks a source supplies are sanitized with
	 * `wp_kses_post()`. A source whose markup comes from code, not from users,
	 * may return false. Custom CSS is removed either way.
	 *
	 * @since 7.3.0
	 *
	 * @param bool     $sanitize       Whether to sanitize the markup. Default true.
	 * @param string   $source_name    The name of the source.
	 * @param array    $source_args    The arguments of the binding.
	 * @param WP_Block $block_instance The block whose inner blocks the source supplies.
	 */
	if ( apply_filters( 'block_bindings_sanitize_inner_blocks', true, $source_name, $source_args, $block_instance ) ) {
		$markup = wp_kses_post( $markup );
	}
	if ( $wp_embed instanceof WP_Embed ) {
		$markup = $wp_embed->run_shortcode( $markup );
		$markup = $wp_embed->autoembed( $markup );
	}

	return gutenberg_block_bindings_strip_custom_css( parse_blocks( $markup ) );
}

/**
 * Removes the custom CSS of the supplied blocks and their inner blocks. Only
 * users who can edit CSS may add it, and the author of the value is unknown.
 *
 * @since 7.3.0
 *
 * @param array[] $blocks The parsed blocks.
 * @return array[] The parsed blocks.
 */
function gutenberg_block_bindings_strip_custom_css( $blocks ) {
	foreach ( $blocks as &$block ) {
		if ( isset( $block['attrs']['style'] ) ) {
			$block['attrs']['style'] = gutenberg_strip_custom_css_from_style_array( $block['attrs']['style'] );
			if ( empty( $block['attrs']['style'] ) ) {
				unset( $block['attrs']['style'] );
			}
		}
		$block['innerBlocks'] = gutenberg_block_bindings_strip_custom_css( $block['innerBlocks'] );
	}
	return $blocks;
}

/**
 * Returns the inner content of a block with slots for the given number of inner
 * blocks.
 *
 * The slots replace the fallback inner blocks and the HTML between them. A block
 * without any gets them before the closing tag of its wrapper, the last
 * top-level element of its markup.
 *
 * @since 7.3.0
 *
 * @param array $inner_content The inner content of the block.
 * @param int   $count         The number of inner blocks.
 * @return array|null The inner content, or null if there's no wrapper to put
 *                    the inner blocks in.
 */
function gutenberg_block_bindings_get_inner_content_with_slots( $inner_content, $count ) {
	if ( ! is_array( $inner_content ) ) {
		return null;
	}

	$slots     = array_fill( 0, $count, null );
	$own_slots = array_keys( $inner_content, null, true );
	if ( $own_slots ) {
		return array_merge( array_slice( $inner_content, 0, $own_slots[0] ), $slots, array_slice( $inner_content, end( $own_slots ) + 1 ) );
	}

	$processor = WP_HTML_Processor::create_fragment( implode( '', $inner_content ) );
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
		} elseif ( $processor->is_tag_closer() && $processor->get_current_depth() === $wrapper_depth - 1 ) {
			$closer_index = count( $tokens ) - 1;
		}
	}
	if ( null === $closer_index || null !== $processor->get_last_error() || $processor->paused_at_incomplete_token() ) {
		return null;
	}

	$before = implode( '', array_slice( $tokens, 0, $closer_index ) );
	$after  = implode( '', array_slice( $tokens, $closer_index ) );
	return array_merge( array( $before ), $slots, array( $after ) );
}

/**
 * Replaces the inner blocks of a bound block with the ones its source supplies.
 *
 * Runs last on the value `WP_Block::process_block_bindings()` resolves for
 * `innerBlocks`, and returns null so it never becomes an attribute. Only the
 * block's own binding counts, not the one `__default` expands to.
 *
 * The block renders its fallback inner blocks when the inner blocks supplied
 * for the same source call are rendering, so sources that supply each other's
 * markup can't loop forever. A source call is the source, the arguments of the
 * binding, the context the source uses, and the name and attributes of the
 * block, with its keys sorted. Other nested bindings resolve, up to 100 bound
 * blocks inside the outermost one, since a value could otherwise ask for itself
 * again with other arguments in every order.
 *
 * @since 7.3.0
 *
 * @global array[] $gutenberg_block_bindings_rendering_inner_blocks    The bound blocks whose supplied inner blocks are rendering, with their source calls.
 * @global int     $gutenberg_block_bindings_inner_blocks_budget_spent How many bound blocks got inner blocks inside the outermost one.
 *
 * @param mixed    $value          The value of the source.
 * @param string   $source_name    The name of the source.
 * @param array    $source_args    The arguments of the binding.
 * @param WP_Block $block_instance The block instance.
 * @param string   $attribute_name The name of the bound attribute.
 * @return mixed The value, or null for `innerBlocks`.
 */
function gutenberg_block_bindings_replace_inner_blocks( $value, $source_name, $source_args, $block_instance, $attribute_name ) {
	global $gutenberg_block_bindings_rendering_inner_blocks, $gutenberg_block_bindings_inner_blocks_budget_spent;

	if ( 'innerBlocks' !== $attribute_name ) {
		return $value;
	}

	$own_binding_source = $block_instance->parsed_block['attrs']['metadata']['bindings']['innerBlocks']['source'] ?? null;
	if ( $own_binding_source !== $source_name || ! gutenberg_block_bindings_is_inner_blocks_value( $value ) ) {
		return null;
	}

	$source  = get_block_bindings_source( $source_name );
	$context = array();
	foreach ( $source ? (array) $source->uses_context : array() as $context_name ) {
		if ( array_key_exists( $context_name, $block_instance->context ) ) {
			$context[ $context_name ] = $block_instance->context[ $context_name ];
		}
	}
	$source_call = array( $source_name, $source_args, $context, $block_instance->name, $block_instance->attributes );
	wp_recursive_ksort( $source_call );
	foreach ( (array) $gutenberg_block_bindings_rendering_inner_blocks as $rendering ) {
		if ( $rendering['source_call'] === $source_call ) {
			return null;
		}
	}

	$is_nested = ! empty( $gutenberg_block_bindings_rendering_inner_blocks );
	if ( $is_nested && (int) $gutenberg_block_bindings_inner_blocks_budget_spent >= 100 ) {
		return null;
	}

	$blocks        = gutenberg_block_bindings_parse_bound_inner_blocks( $value, $source_name, $source_args, $block_instance );
	$inner_content = gutenberg_block_bindings_get_inner_content_with_slots( $block_instance->parsed_block['innerContent'] ?? null, count( $blocks ) );
	if ( null === $inner_content ) {
		return null;
	}

	$block_instance->parsed_block['innerBlocks']  = $blocks;
	$block_instance->parsed_block['innerContent'] = $inner_content;
	$block_instance->parsed_block['innerHTML']    = implode( '', array_filter( $inner_content, 'is_string' ) );
	$block_instance->inner_blocks                 = new WP_Block_List( array() );
	$block_instance->inner_content                = $inner_content;
	$block_instance->inner_html                   = $block_instance->parsed_block['innerHTML'];
	$block_instance->refresh_parsed_block_dependents();

	$gutenberg_block_bindings_inner_blocks_budget_spent = $is_nested ? (int) $gutenberg_block_bindings_inner_blocks_budget_spent + 1 : 0;
	$gutenberg_block_bindings_rendering_inner_blocks[]  = array(
		'bound_block' => $block_instance,
		'source_call' => $source_call,
	);

	return null;
}
add_filter( 'block_bindings_source_value', 'gutenberg_block_bindings_replace_inner_blocks', PHP_INT_MAX, 5 );
