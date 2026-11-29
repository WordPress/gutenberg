<?php
/**
 * Inner blocks bindings: a block bindings source supplies the inner blocks of a
 * Group or Column block, through `metadata.bindings.innerBlocks`.
 *
 * The value is serialized block markup, which replaces the inner blocks of the
 * block. An empty string leaves it without inner blocks. Without a value, the
 * block keeps its own inner blocks.
 *
 * Any other block gets the same when it adds `innerBlocks` through the
 * `block_bindings_supported_attributes` filter.
 *
 * When merged to Core, the supported attributes go in
 * `get_block_bindings_supported_attributes()` (`wp-includes/block-bindings.php`),
 * the editor settings in `get_block_editor_settings()`
 * (`wp-includes/block-editor.php`), and the rest stays as these functions,
 * hooked the same way, in `wp-includes/block-bindings/inner-blocks.php`.
 *
 * @package gutenberg
 */

/**
 * Adds `innerBlocks` to the attributes that block bindings support on the Group
 * and Column blocks, so that Core resolves its binding.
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
 * Keeps `innerBlocks` out of the attributes the editor offers to bind on the
 * Group and Column blocks: the editor doesn't render inner blocks bindings yet.
 *
 * @since 7.3.0
 *
 * @param array $settings The block editor settings.
 * @return array The block editor settings.
 */
function gutenberg_block_bindings_remove_inner_blocks_from_editor( $settings ) {
	if ( ! isset( $settings['__experimentalBlockBindingsSupportedAttributes'] ) || ! is_array( $settings['__experimentalBlockBindingsSupportedAttributes'] ) ) {
		return $settings;
	}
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
 * Determines whether the value of a block bindings source supplies inner
 * blocks.
 *
 * Serialized block markup supplies them, and an empty string supplies none.
 * Markup supplies them when the first block delimiter the block parser finds,
 * after any whitespace, opens a block. Any other value, like the plain text of
 * a field, leaves the block with its own inner blocks.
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
 * Returns the block bindings source call of a bound block: what it asks its
 * block bindings source for `innerBlocks`. That is the source, the arguments of
 * the binding, the context the source uses, and the name and attributes of the
 * block.
 *
 * Two bound blocks with the same block bindings source call get the same inner
 * blocks from the source, whatever the order of its keys.
 *
 * @since 7.3.0
 *
 * @param string   $source_name    The name of the source.
 * @param array    $source_args    The arguments of the binding.
 * @param WP_Block $block_instance The block instance.
 * @return array The block bindings source call.
 */
function gutenberg_block_bindings_get_inner_blocks_source_call( $source_name, $source_args, $block_instance ) {
	$source  = get_block_bindings_source( $source_name );
	$context = array();
	foreach ( $source ? (array) $source->uses_context : array() as $context_name ) {
		if ( array_key_exists( $context_name, $block_instance->context ) ) {
			$context[ $context_name ] = $block_instance->context[ $context_name ];
		}
	}
	$source_call = array( $source_name, $source_args, $context, $block_instance->name, $block_instance->attributes );
	wp_recursive_ksort( $source_call );
	return $source_call;
}

/**
 * Returns whether the inner blocks a source supplied for the given block
 * bindings source call are rendering.
 *
 * @since 7.3.0
 *
 * @global array[] $gutenberg_block_bindings_rendering_inner_blocks The bound blocks whose supplied inner blocks are rendering, with their block bindings source calls.
 *
 * @param array $source_call The block bindings source call, as `gutenberg_block_bindings_get_inner_blocks_source_call()` returns it.
 * @return bool Whether supplied inner blocks for the block bindings source call are rendering.
 */
function gutenberg_block_bindings_is_rendering_inner_blocks_source_call( $source_call ) {
	global $gutenberg_block_bindings_rendering_inner_blocks;
	foreach ( (array) $gutenberg_block_bindings_rendering_inner_blocks as $rendering ) {
		if ( $rendering['source_call'] === $source_call ) {
			return true;
		}
	}
	return false;
}

/**
 * Stops tracking a block whose supplied inner blocks were rendering, once the
 * block itself has rendered.
 *
 * The blocks still rendering inside it, if any, stopped with it, so they are
 * forgotten along with it.
 *
 * A block that throws while it renders never reaches this filter, so it stays
 * tracked. If something catches the exception and goes on rendering, every
 * bound block after it counts as nested for the rest of the page load: the
 * same source call keeps its own inner blocks, and once the budget is spent, so
 * does every other bound block on the page. Nothing loops or renders
 * unsanitized because of it. No hook runs after a block throws.
 *
 * @since 7.3.0
 *
 * @global array[] $gutenberg_block_bindings_rendering_inner_blocks The bound blocks whose supplied inner blocks are rendering, with their block bindings source calls.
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
 * Parses the inner blocks a block bindings source supplies.
 *
 * The markup never went through the filters that sanitize post content on
 * save, and the user who supplied it may not be allowed unfiltered HTML, so by
 * default it is sanitized as on save, attributes of its blocks included. Its
 * embeds are expanded as the embeds of the content were, before its blocks
 * render.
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
	 * Filters whether the inner blocks a block bindings source supplies are
	 * sanitized before they render.
	 *
	 * By default the markup is sanitized as the post content of a user without
	 * the `unfiltered_html` capability, since the user who supplied it is
	 * unknown: `wp_kses_post()` removes the HTML that user may not publish, in
	 * the attributes of the blocks included. A source whose markup comes from
	 * trusted code, not from users, may keep it as supplied. Custom CSS is
	 * removed from the blocks either way.
	 *
	 * Sanitizing keeps the block delimiters that `serialize_blocks()` writes,
	 * which escapes the characters `wp_kses_post()` rewrites inside comments.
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

	return gutenberg_block_bindings_prepare_bound_inner_blocks( parse_blocks( $markup ) );
}

/**
 * Prepares the blocks a source supplies, and their inner blocks, to render.
 *
 * Removes their custom CSS, which only users who can edit CSS may add:
 * whoever supplied the value is unknown.
 *
 * @since 7.3.0
 *
 * @param array[] $blocks The parsed blocks.
 * @return array[] The parsed blocks.
 */
function gutenberg_block_bindings_prepare_bound_inner_blocks( $blocks ) {
	foreach ( $blocks as &$block ) {
		if ( isset( $block['attrs']['style'] ) ) {
			$block['attrs']['style'] = gutenberg_strip_custom_css_from_style_array( $block['attrs']['style'] );
			if ( empty( $block['attrs']['style'] ) ) {
				unset( $block['attrs']['style'] );
			}
		}

		$block['innerBlocks'] = gutenberg_block_bindings_prepare_bound_inner_blocks( $block['innerBlocks'] );
	}
	return $blocks;
}

/**
 * Determines whether the bound block accepts the top-level blocks a source
 * supplies.
 *
 * A block fails when the `allowedBlocks` of the bound block's type or
 * attributes leaves it out, or when its own `parent` or `ancestor` leaves out
 * the bound block. HTML outside any block counts as a Classic block
 * (`core/freeform`), unless it is only whitespace. Inner blocks of the
 * supplied blocks are not checked.
 *
 * @since 7.3.0
 *
 * @param array[]  $blocks         The parsed blocks.
 * @param WP_Block $block_instance The bound block.
 * @return bool Whether every block is allowed.
 */
function gutenberg_block_bindings_are_inner_blocks_allowed( $blocks, $block_instance ) {
	$allowed_lists = array(
		$block_instance->block_type->allowed_blocks ?? null,
		$block_instance->attributes['allowedBlocks'] ?? null,
	);
	foreach ( $blocks as $block ) {
		$block_name = $block['blockName'] ?? 'core/freeform';
		if ( null === $block['blockName'] && '' === trim( $block['innerHTML'] ) ) {
			continue;
		}
		foreach ( $allowed_lists as $allowed_blocks ) {
			if ( is_array( $allowed_blocks ) && ! in_array( $block_name, $allowed_blocks, true ) ) {
				return false;
			}
		}
		$block_type = WP_Block_Type_Registry::get_instance()->get_registered( $block_name );
		if ( ! $block_type ) {
			continue;
		}
		foreach ( array( $block_type->parent, $block_type->ancestor ) as $allowed_parents ) {
			if ( is_array( $allowed_parents ) && ! in_array( $block_instance->name, $allowed_parents, true ) ) {
				return false;
			}
		}
	}
	return true;
}

/**
 * Returns the inner content of a block with slots for the given number of
 * inner blocks.
 *
 * The slots replace the block's own inner blocks and the HTML between them. A
 * block without inner blocks gets them before the closing tag of the element
 * that wraps its content.
 *
 * @since 7.3.0
 *
 * @param array $inner_content The inner content of the block.
 * @param int   $count         The number of inner blocks.
 * @return array|null The inner content, or null if there's no element to put
 *                    the inner blocks in.
 */
function gutenberg_block_bindings_get_inner_content_with_slots( $inner_content, $count ) {
	if ( ! is_array( $inner_content ) ) {
		return null;
	}

	$slots     = array_fill( 0, $count, null );
	$own_slots = array_keys( $inner_content, null, true );
	if ( $own_slots ) {
		$before_first_slot = array_slice( $inner_content, 0, $own_slots[0] );
		$after_last_slot   = array_slice( $inner_content, end( $own_slots ) + 1 );
		return array_merge( $before_first_slot, $slots, $after_last_slot );
	}

	$wrapper_parts = gutenberg_block_bindings_split_at_wrapper_closer( implode( '', $inner_content ) );
	if ( null === $wrapper_parts ) {
		return null;
	}
	return array_merge( array( $wrapper_parts[0] ), $slots, array( $wrapper_parts[1] ) );
}

/**
 * Splits the HTML of the element that wraps a block's content before the
 * element's closing tag.
 *
 * The wrapper is the last element of the HTML. When all it holds is the inner
 * container of a Group block saved before WordPress 5.8, the split happens
 * before the closing tag of the container, where the block's own inner blocks
 * would be.
 *
 * @since 7.3.0
 *
 * @param string $html The HTML of the wrapper element.
 * @return string[]|null The HTML before the closing tag and the HTML from it,
 *                       or null if the HTML has no wrapper element to split.
 */
function gutenberg_block_bindings_split_at_wrapper_closer( $html ) {
	$processor = WP_HTML_Processor::create_fragment( $html );
	if ( null === $processor ) {
		return null;
	}

	$tokens = array();
	while ( $processor->next_token() ) {
		$is_opener = '#tag' === $processor->get_token_type() && ! $processor->is_tag_closer();
		$tokens[]  = array(
			'html'               => $processor->serialize_token(),
			'depth'              => $processor->get_current_depth(),
			'is_opener'          => $is_opener,
			'is_closer'          => '#tag' === $processor->get_token_type() && $processor->is_tag_closer(),
			'is_inner_container' => $is_opener && $processor->has_class( 'wp-block-group__inner-container' ),
			'is_whitespace'      => '#text' === $processor->get_token_type() && '' === trim( $processor->get_modifiable_text() ),
		);
	}
	if ( null !== $processor->get_last_error() || $processor->paused_at_incomplete_token() ) {
		return null;
	}

	$closer_index = gutenberg_block_bindings_find_wrapper_closer( $tokens );
	if ( null === $closer_index ) {
		return null;
	}
	$before = implode( '', array_column( array_slice( $tokens, 0, $closer_index ), 'html' ) );
	$after  = implode( '', array_column( array_slice( $tokens, $closer_index ), 'html' ) );
	return array( $before, $after );
}

/**
 * Finds the closing tag of the wrapper element among the tokens of a block's
 * content: the last element of the content, or the legacy inner container of
 * a Group block when it is all that element holds.
 *
 * @since 7.3.0
 *
 * @param array[] $tokens The tokens, each with its HTML, its depth, and whether it opens an element, closes one, opens a legacy inner container, or is whitespace.
 * @return int|null The index of the closing tag, or null if no element wraps the content.
 */
function gutenberg_block_bindings_find_wrapper_closer( $tokens ) {
	$wrapper_depth = null;
	foreach ( $tokens as $token ) {
		if ( $token['is_opener'] ) {
			$wrapper_depth = $token['depth'];
			break;
		}
	}
	if ( null === $wrapper_depth ) {
		return null;
	}

	$closer_index = null;
	foreach ( $tokens as $index => $token ) {
		if ( $token['is_closer'] && $token['depth'] === $wrapper_depth - 1 ) {
			$closer_index = $index;
		}
	}
	if ( null === $closer_index ) {
		return null;
	}

	$opener_index = $closer_index;
	while ( ! $tokens[ $opener_index ]['is_opener'] || $tokens[ $opener_index ]['depth'] !== $wrapper_depth ) {
		--$opener_index;
	}

	$inner_container_closer_index = gutenberg_block_bindings_find_sole_inner_container_closer( $tokens, $opener_index, $closer_index, $wrapper_depth );
	return $inner_container_closer_index ?? $closer_index;
}

/**
 * Finds the closing tag of the legacy inner container of a Group block, when
 * the container is all that the wrapper element holds, whitespace aside.
 *
 * @since 7.3.0
 *
 * @param array[] $tokens        The tokens of the block's content.
 * @param int     $opener_index  The index of the wrapper's opening tag.
 * @param int     $closer_index  The index of the wrapper's closing tag.
 * @param int     $wrapper_depth The depth of the wrapper's opening tag.
 * @return int|null The index of the container's closing tag, or null if the wrapper holds anything else.
 */
function gutenberg_block_bindings_find_sole_inner_container_closer( $tokens, $opener_index, $closer_index, $wrapper_depth ) {
	$index = $opener_index + 1;
	while ( $index < $closer_index && $tokens[ $index ]['is_whitespace'] ) {
		++$index;
	}
	if ( $index >= $closer_index || ! $tokens[ $index ]['is_inner_container'] ) {
		return null;
	}

	while ( $index < $closer_index && ! ( $tokens[ $index ]['is_closer'] && $tokens[ $index ]['depth'] === $wrapper_depth ) ) {
		++$index;
	}
	$inner_container_closer_index = $index;
	for ( ++$index; $index < $closer_index; ++$index ) {
		if ( ! $tokens[ $index ]['is_whitespace'] ) {
			return null;
		}
	}
	return $inner_container_closer_index < $closer_index ? $inner_container_closer_index : null;
}

/**
 * Replaces the inner blocks of a block with the ones its source supplies,
 * before the block renders them.
 *
 * Runs on the value that `WP_Block::process_block_bindings()` resolves for
 * `innerBlocks`, after the other filters of the value, and returns null so
 * that it never becomes an attribute. Only a binding in the block's own
 * metadata replaces them, not the one the `__default` binding expands to.
 *
 * Not while the inner blocks the source supplied for the same block bindings
 * source call render: the block then keeps its own inner blocks. This way
 * sources whose values bind each other's, directly or through content that
 * loads as it renders, like the menu of a Navigation block, can't render
 * forever. Bindings that ask a source something else still resolve, inside
 * supplied inner blocks too.
 *
 * Nor when the block doesn't accept one of the top-level supplied blocks: it
 * then keeps its own inner blocks.
 *
 * Only within a budget, though: whoever writes a value writes the arguments of
 * the bindings inside it, and a value whose bindings ask for it again with
 * other arguments would otherwise render once for every order they can nest
 * in. The budget counts every bound block that gets inner blocks inside the
 * ones supplied to the outermost bound block, at any depth. Once it is spent,
 * a bound block inside supplied inner blocks keeps its own.
 *
 * @since 7.3.0
 *
 * @global array[] $gutenberg_block_bindings_rendering_inner_blocks    The bound blocks whose supplied inner blocks are rendering, with their block bindings source calls.
 * @global int     $gutenberg_block_bindings_inner_blocks_budget_spent How many bound blocks got inner blocks from a source inside the ones supplied to the outermost bound block rendering.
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

	$source_call = gutenberg_block_bindings_get_inner_blocks_source_call( $source_name, $source_args, $block_instance );
	if ( gutenberg_block_bindings_is_rendering_inner_blocks_source_call( $source_call ) ) {
		return null;
	}

	$is_nested = ! empty( $gutenberg_block_bindings_rendering_inner_blocks );
	if ( $is_nested ) {
		/**
		 * Filters the inner blocks bindings budget: how many bound blocks may
		 * get inner blocks from a source inside the inner blocks a source
		 * supplied to one bound block.
		 *
		 * The budget counts bound blocks at every depth below that block, and
		 * siblings alike, rather than levels of nesting. It keeps a value from
		 * rendering without bound through bindings that ask for it again with
		 * other arguments or context.
		 *
		 * @since 7.3.0
		 *
		 * @param int $budget The number of bound blocks. Default 100.
		 */
		$budget = (int) apply_filters( 'block_bindings_inner_blocks_budget', 100 );
		if ( (int) $gutenberg_block_bindings_inner_blocks_budget_spent >= $budget ) {
			return null;
		}
	}

	$blocks = gutenberg_block_bindings_parse_bound_inner_blocks( $value, $source_name, $source_args, $block_instance );
	if ( ! gutenberg_block_bindings_are_inner_blocks_allowed( $blocks, $block_instance ) ) {
		return null;
	}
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
