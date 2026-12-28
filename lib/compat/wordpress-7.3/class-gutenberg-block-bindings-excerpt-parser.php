<?php
/**
 * Block Bindings: Gutenberg_Block_Bindings_Excerpt_Parser class.
 *
 * @package gutenberg
 * @subpackage Block Bindings
 */

/**
 * Renders the bound Group and Column blocks of an automatic excerpt with the
 * inner blocks their sources supply.
 *
 * `excerpt_remove_blocks()` reads the saved inner blocks of a wrapper without
 * rendering it. This parses the content for it, with each bound block already
 * rendered. In Core, `excerpt_remove_blocks()` does this itself.
 *
 * @since 7.3.0
 * @access private
 */
class Gutenberg_Block_Bindings_Excerpt_Parser {

	/**
	 * The name of the block that holds the HTML of a rendered bound block.
	 */
	const RENDERED_BLOCK = 'gutenberg/rendered-bound-block';

	/**
	 * The blocks allowed in the excerpt.
	 *
	 * @var array<mixed>
	 */
	private static $allowed_blocks = array();

	/**
	 * The post context of the excerpt.
	 *
	 * @var array<string, mixed>
	 */
	private static $context = array();

	/**
	 * The parser that this one replaces.
	 *
	 * @var string
	 */
	private static $parser_class = 'WP_Block_Parser';

	/**
	 * Parses the content of the excerpt that is about to be generated.
	 *
	 * @since 7.3.0
	 *
	 * @param array<mixed> $allowed_blocks The blocks allowed in the excerpt.
	 * @return array<mixed> The allowed blocks.
	 */
	public static function start( $allowed_blocks ) {
		$post       = get_post();
		$is_excerpt = false;
		foreach ( debug_backtrace( 0, 6 ) as $frame ) {
			if ( 'excerpt_remove_blocks' === $frame['function'] ) {
				$is_excerpt = true;
			} elseif ( $is_excerpt && 'wp_trim_excerpt' === $frame['function'] ) {
				$requested = $frame['args'][1] ?? null;
				$post      = $requested instanceof WP_Post || is_int( $requested ) ? get_post( $requested ) : $post;
			}
		}
		if ( ! $is_excerpt ) {
			return $allowed_blocks;
		}

		self::$allowed_blocks = $allowed_blocks;
		self::$context        = $post instanceof WP_Post ? array(
			'postId'   => $post->ID,
			'postType' => $post->post_type,
		) : array();
		add_filter( 'block_parser_class', array( self::class, 'replace_parser' ), PHP_INT_MAX );

		$allowed_blocks[] = self::RENDERED_BLOCK;
		return $allowed_blocks;
	}

	/**
	 * Replaces the parser once, for the content of the excerpt.
	 *
	 * @since 7.3.0
	 *
	 * @param string $parser_class The name of the block parser class.
	 * @return string The name of this class.
	 */
	public static function replace_parser( $parser_class ) {
		remove_filter( 'block_parser_class', array( self::class, 'replace_parser' ), PHP_INT_MAX );
		// An exception can end the excerpt before it parses its content.
		if ( ! in_array( 'excerpt_remove_blocks', array_column( debug_backtrace( DEBUG_BACKTRACE_IGNORE_ARGS, 5 ), 'function' ), true ) ) {
			return $parser_class;
		}
		self::$parser_class = $parser_class;
		return self::class;
	}

	/**
	 * Parses the content and renders its bound blocks.
	 *
	 * @since 7.3.0
	 *
	 * @param string $content The content of the excerpt.
	 * @return array<mixed> The parsed blocks.
	 */
	public function parse( $content ) {
		$class  = self::$parser_class;
		$parser = new $class();
		$blocks = method_exists( $parser, 'parse' ) ? $parser->parse( $content ) : array();
		return is_array( $blocks ) ? $this->render_bound_blocks( $blocks, self::$allowed_blocks, self::$context ) : array();
	}

	/**
	 * Replaces the bound blocks that get inner blocks with their HTML.
	 *
	 * @since 7.3.0
	 *
	 * @param array<mixed>         $blocks         The parsed blocks.
	 * @param array<mixed>         $allowed_blocks The blocks allowed in the excerpt.
	 * @param array<string, mixed> $context        The post context of the excerpt.
	 * @return array<mixed> The parsed blocks.
	 */
	private function render_bound_blocks( $blocks, $allowed_blocks, $context ) {
		foreach ( $blocks as &$block ) {
			if ( ! is_array( $block ) || ! in_array( $block['blockName'] ?? null, $allowed_blocks, true ) ) {
				continue;
			}

			if ( null !== _wp_array_get( $block, array( 'attrs', 'metadata', 'bindings', 'innerBlocks' ) ) ) {
				$html = $this->render_bound_block( $block, $allowed_blocks, $context );
				if ( null !== $html ) {
					$block = array(
						'blockName'    => self::RENDERED_BLOCK,
						'attrs'        => array(),
						'innerBlocks'  => array(),
						'innerHTML'    => $html,
						'innerContent' => array( $html ),
					);
					continue;
				}
			}

			if ( isset( $block['innerBlocks'] ) && is_array( $block['innerBlocks'] ) ) {
				$block['innerBlocks'] = $this->render_bound_blocks( $block['innerBlocks'], $allowed_blocks, $context );
			}
		}
		return $blocks;
	}

	/**
	 * Renders a bound block with the inner blocks its source supplies, without the
	 * ones the excerpt doesn't allow.
	 *
	 * @since 7.3.0
	 *
	 * @param array<mixed>         $parsed_block   The parsed block.
	 * @param array<mixed>         $allowed_blocks The blocks allowed in the excerpt.
	 * @param array<string, mixed> $context        The post context of the excerpt.
	 * @return string|null The HTML, or null when the block keeps its own inner blocks.
	 */
	private function render_bound_block( $parsed_block, $allowed_blocks, $context ) {
		$name = $parsed_block['blockName'];
		if (
			! in_array( $name, array( 'core/group', 'core/column' ), true ) ||
			! in_array( 'innerBlocks', get_block_bindings_supported_attributes( $name ), true )
		) {
			return null;
		}

		$parts       = array_filter( array_intersect_key( $parsed_block, array_flip( array( 'attrs', 'innerBlocks', 'innerContent' ) ) ), 'is_array' );
		$html        = $parsed_block['innerHTML'] ?? '';
		$bound_block = new WP_Block(
			array(
				'blockName'    => $name,
				'attrs'        => $parts['attrs'] ?? array(),
				'innerBlocks'  => $parts['innerBlocks'] ?? array(),
				'innerHTML'    => is_string( $html ) ? $html : '',
				'innerContent' => $parts['innerContent'] ?? array(),
			),
			$context
		);

		// The blocks of this excerpt, so that separate renders inside it stay as they are.
		$excerpt_blocks = new SplObjectStorage();
		$excerpt_blocks->offsetSet( $bound_block );

		$skip_disallowed = static function ( $pre_render, $inner_block, $parent_block ) use ( $excerpt_blocks, $allowed_blocks ) {
			if ( ! $parent_block instanceof WP_Block || ! $excerpt_blocks->offsetExists( $parent_block ) ) {
				return $pre_render;
			}
			foreach ( $parent_block->inner_blocks as $child ) {
				$excerpt_blocks->offsetSet( $child );
			}
			return is_array( $inner_block ) && in_array( $inner_block['blockName'] ?? null, $allowed_blocks, true ) ? $pre_render : '';
		};

		// The supplied markup wasn't there when `wp_trim_excerpt()` stripped the shortcodes.
		$strip_shortcodes = static function ( $value, $source_name, $source_args, $block_instance, $attribute_name ) use ( $excerpt_blocks ) {
			return 'innerBlocks' === $attribute_name && is_string( $value ) && $block_instance instanceof WP_Block && $excerpt_blocks->offsetExists( $block_instance ) ? strip_shortcodes( $value ) : $value;
		};

		$depth = count( Gutenberg_Block_Bindings_Inner_Blocks::$rendering );
		add_filter( 'pre_render_block', $skip_disallowed, PHP_INT_MAX, 3 );
		add_filter( 'block_bindings_source_value', $strip_shortcodes, PHP_INT_MAX - 1, 5 );
		try {
			return $this->render_with_supplied_blocks( $bound_block, $context );
		} finally {
			remove_filter( 'pre_render_block', $skip_disallowed, PHP_INT_MAX );
			remove_filter( 'block_bindings_source_value', $strip_shortcodes, PHP_INT_MAX - 1 );
			Gutenberg_Block_Bindings_Inner_Blocks::$rendering = array_slice( Gutenberg_Block_Bindings_Inner_Blocks::$rendering, 0, $depth );
		}
	}

	/**
	 * Renders a bound block if its source supplies inner blocks.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_Block             $bound_block The bound block.
	 * @param array<string, mixed> $context     The post context of the excerpt.
	 * @return string|null The HTML, or null when the block keeps its own inner blocks.
	 */
	private function render_with_supplied_blocks( $bound_block, $context ) {
		if ( ! gutenberg_block_bindings_start_inner_blocks( $bound_block ) ) {
			return null;
		}

		$depth   = count( Gutenberg_Block_Bindings_Inner_Blocks::$rendering );
		$binding = _wp_array_get( $bound_block->parsed_block, array( 'attrs', 'metadata', 'bindings', 'innerBlocks' ) );
		$source  = is_array( $binding ) && is_string( $binding['source'] ) ? get_block_bindings_source( $binding['source'] ) : null;
		if ( null === $source ) {
			return null;
		}

		foreach ( (array) $source->uses_context as $context_name ) {
			if ( array_key_exists( $context_name, $context ) ) {
				$bound_block->context[ $context_name ] = $context[ $context_name ];
			}
		}
		$source->get_value( isset( $binding['args'] ) && is_array( $binding['args'] ) ? $binding['args'] : array(), $bound_block, 'innerBlocks' );

		// A value without inner blocks ends the tracking.
		return count( Gutenberg_Block_Bindings_Inner_Blocks::$rendering ) === $depth ? $bound_block->render() : null;
	}
}
