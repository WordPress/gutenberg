<?php
/**
 * Tests for the inner blocks bindings of the Group and Column blocks.
 *
 * @package gutenberg
 */

/**
 * @group blocks
 * @group block-bindings
 *
 * @covers ::gutenberg_block_bindings_replace_inner_blocks
 */
class Tests_Block_Bindings_Inner_Blocks extends WP_UnitTestCase {

	const SOURCE = 'test/inner-blocks';

	/**
	 * The value the test source returns for `innerBlocks`.
	 *
	 * @var mixed
	 */
	private $value;

	/**
	 * A callable that returns the value of the test source for `innerBlocks`
	 * from the arguments of the binding and the block instance, used instead of
	 * the value when set.
	 *
	 * @var callable|null
	 */
	private $value_callback;

	/**
	 * The number of times the test source supplied `innerBlocks`.
	 *
	 * @var int
	 */
	private $inner_blocks_calls;

	public function set_up() {
		parent::set_up();
		$this->value              = null;
		$this->value_callback     = null;
		$this->inner_blocks_calls = 0;
		register_block_bindings_source(
			self::SOURCE,
			array(
				'label'              => 'Test',
				'get_value_callback' => function ( $source_args, $block_instance, $attribute_name ) {
					if ( 'innerBlocks' !== $attribute_name ) {
						return 'Bound text';
					}
					++$this->inner_blocks_calls;
					if ( $this->value_callback ) {
						return call_user_func( $this->value_callback, $source_args, $block_instance );
					}
					return $this->value;
				},
			)
		);
	}

	public function tear_down() {
		if ( class_exists( 'Gutenberg_Block_Bindings_Inner_Blocks' ) ) {
			Gutenberg_Block_Bindings_Inner_Blocks::$rendering    = array();
			Gutenberg_Block_Bindings_Inner_Blocks::$budget_spent = 0;
		}
		foreach ( array_keys( get_all_registered_block_bindings_sources() ) as $source_name ) {
			if ( str_starts_with( $source_name, 'test/' ) ) {
				unregister_block_bindings_source( $source_name );
			}
		}
		foreach ( array_keys( WP_Block_Type_Registry::get_instance()->get_all_registered() ) as $block_name ) {
			if ( str_starts_with( $block_name, 'test/' ) ) {
				unregister_block_type( $block_name );
			}
		}
		parent::tear_down();
	}

	/**
	 * Renders a Group block with the given bindings and, by default, a
	 * `Default` paragraph as its own inner blocks.
	 *
	 * @param array|null $bindings   The bindings of the Group block.
	 * @param string     $inner_html The markup inside the Group's wrapper.
	 * @return string The rendered block.
	 */
	private function render_group( $bindings = null, $inner_html = '<!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph -->' ) {
		$bindings = $bindings ?? array( 'innerBlocks' => array( 'source' => self::SOURCE ) );
		$markup   = '<!-- wp:group {"metadata":{"bindings":' . wp_json_encode( $bindings ) . '}} -->';
		$markup  .= '<div class="wp-block-group">' . $inner_html . '</div>';
		$markup  .= '<!-- /wp:group -->';
		$block    = new WP_Block( parse_blocks( $markup )[0] );
		return $block->render();
	}

	/**
	 * Returns the markup of a Group block bound to the test source, with a
	 * paragraph of its own.
	 *
	 * @param array  $args          The arguments of the binding.
	 * @param string $own_paragraph The text of the Group's own paragraph.
	 * @return string The markup.
	 */
	private function bound_group_markup( $args = array(), $own_paragraph = 'Nested own' ) {
		$binding = array( 'source' => self::SOURCE );
		if ( $args ) {
			$binding['args'] = $args;
		}
		return '<!-- wp:group {"metadata":{"bindings":{"innerBlocks":' . wp_json_encode( $binding ) . '}}} --><div class="wp-block-group"><!-- wp:paragraph --><p>' . $own_paragraph . '</p><!-- /wp:paragraph --></div><!-- /wp:group -->';
	}

	/**
	 * Returns the attributes the supplied blocks render with.
	 *
	 * @return array[] The attributes of each rendered block, in render order.
	 */
	private function render_group_and_get_supplied_attributes() {
		$attributes = array();
		$capture    = static function ( $parsed_block, $source_block, $parent_block ) use ( &$attributes ) {
			if ( $parent_block ) {
				$attributes[] = $parsed_block['attrs'];
			}
			return $parsed_block;
		};
		add_filter( 'render_block_data', $capture, 10, 3 );
		$this->render_group();
		remove_filter( 'render_block_data', $capture );
		return $attributes;
	}

	/**
	 * @ticket 66415
	 */
	public function test_value_replaces_inner_blocks() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>Two</p><!-- /wp:paragraph -->';
		$output      = $this->render_group();
		$this->assertStringContainsString( '>One</p><p', $output );
		$this->assertStringContainsString( '>Two</p></div>', $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	/**
	 * @ticket 66415
	 *
	 * @dataProvider data_values_with_whitespace
	 *
	 * @param string $value The value of the source.
	 */
	public function test_value_with_whitespace_replaces_inner_blocks( $value ) {
		$this->value = $value;
		$output      = $this->render_group();
		$this->assertStringContainsString( '>One</p>', $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	public function data_values_with_whitespace() {
		return array(
			'before the value'                           => array( "\n\t<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->" ),
			'newline after the delimiter opener'         => array( "<!--\nwp:paragraph --><p>One</p><!-- /wp:paragraph -->" ),
			'tab after the delimiter opener'             => array( "<!--\twp:paragraph --><p>One</p><!-- /wp:paragraph -->" ),
			'carriage return after the delimiter opener' => array( "<!--\rwp:paragraph --><p>One</p><!-- /wp:paragraph -->" ),
		);
	}

	/**
	 * @ticket 66415
	 *
	 * @dataProvider data_values_without_inner_blocks
	 *
	 * @param mixed $value The value of the source.
	 */
	public function test_value_without_inner_blocks_renders_the_fallback_inner_blocks( $value ) {
		$this->value = $value;
		$output      = $this->render_group();
		$this->assertStringContainsString( '>Default</p>', $output );
		$this->assertStringNotContainsString( 'One', $output );
	}

	public function data_values_without_inner_blocks() {
		return array(
			'no value' => array( null ),
			'array'    => array( array( '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->' ) ),
		);
	}

	/**
	 * @ticket 66415
	 *
	 * @dataProvider data_values_with_html_outside_blocks
	 *
	 * @param string $value    The value of the source.
	 * @param string $expected The markup inside the Group.
	 */
	public function test_value_with_html_outside_blocks_replaces_inner_blocks( $value, $expected ) {
		$this->value = $value;
		$output      = $this->render_group();
		$this->assertStringContainsString( $expected, $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	public function data_values_with_html_outside_blocks() {
		return array(
			'classic content'             => array( "<p>One</p>\n<p>Two</p>", "<p>One</p>\n<p>Two</p>" ),
			'plain text'                  => array( 'One', 'One' ),
			'HTML before the first block' => array( '<p>One</p><!-- wp:html --><p>Two</p><!-- /wp:html -->', '<p>One</p><p>Two</p>' ),
			'unsafe HTML'                 => array( '<b onclick="alert(1)">One</b>', '<b>One</b>' ),
		);
	}

	/**
	 * @ticket 66415
	 */
	public function test_empty_value_keeps_the_html_of_a_block_without_inner_blocks() {
		$this->value = '';
		$html        = 'Say "hi"<br/>';
		$this->assertStringContainsString( $html, $this->render_group( null, $html ) );
	}

	/**
	 * @ticket 66415
	 */
	public function test_empty_value_removes_inner_blocks() {
		$this->value = '';
		$output      = $this->render_group();
		$this->assertStringNotContainsString( '<p', $output );
		$this->assertStringContainsString( 'wp-block-group', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_empty_value_preserves_markup_between_inner_blocks() {
		$this->value = '';
		$paragraph   = '<!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph -->';
		$output      = $this->render_group( null, $paragraph . '<section>' . $paragraph . '</section>' );

		$this->assertStringContainsString( '<section></section>', $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_empty_value_removes_inner_blocks_without_wrapper_markup() {
		$this->value = '';
		$output      = render_block( parse_blocks( '<!-- wp:group {"metadata":{"bindings":{"innerBlocks":{"source":"' . self::SOURCE . '"}}}} --><!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph --><!-- /wp:group -->' )[0] );
		$this->assertSame( '', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_empty_value_is_not_sanitized() {
		$this->value = '';
		$kses_calls  = 0;
		$count       = static function ( $content ) use ( &$kses_calls ) {
			++$kses_calls;
			return $content;
		};
		add_filter( 'pre_kses', $count );
		$this->render_group();

		$this->assertSame( 0, $kses_calls );
	}

	/**
	 * @ticket 66415
	 */
	public function test_render_block_filters_see_no_inner_blocks_after_an_empty_value() {
		$this->value = '';
		$seen        = null;
		$inspect     = static function ( $block_content, $parsed_block, $instance ) use ( &$seen ) {
			if ( 'core/group' === $parsed_block['blockName'] ) {
				$seen = array( count( $parsed_block['innerBlocks'] ), count( $instance->inner_blocks ) );
			}
			return $block_content;
		};
		add_filter( 'render_block', $inspect, 10, 3 );
		$this->render_group();

		$this->assertSame( array( 0, 0 ), $seen );
	}

	/**
	 * @ticket 66415
	 */
	public function test_render_block_filters_see_the_markup_around_the_supplied_inner_blocks() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$seen        = null;
		$group       = null;
		$inspect     = static function ( $block_content, $parsed_block, $instance ) use ( &$seen, &$group ) {
			if ( 'core/group' === $parsed_block['blockName'] ) {
				$seen  = $parsed_block['innerHTML'];
				$group = $instance;
			}
			return $block_content;
		};
		add_filter( 'render_block', $inspect, 10, 3 );
		$this->render_group( null, '<p>Tail' );

		$this->assertSame( '<div class="wp-block-group"><p>Tail</p></div>', $seen );
		$this->assertSame( '<div class="wp-block-group"><p>Tail</div>', $group->inner_html );
	}

	/**
	 * @ticket 66415
	 *
	 * @dataProvider data_render_block_hooks
	 *
	 * @param string $hook The render filter that renders another bound block.
	 */
	public function test_bindings_inside_a_late_render_block_filter_are_ignored( $hook ) {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$rendered    = false;
		$filter      = function ( $block_content, $parsed_block ) use ( &$rendered ) {
			if ( ! $rendered && 'core/group' === $parsed_block['blockName'] ) {
				$rendered       = true;
				$block_content .= do_blocks( $this->bound_group_markup( array(), 'Filter own' ) );
			}
			return $block_content;
		};
		add_filter( $hook, $filter, 20, 2 );
		$output = $this->render_group();
		remove_filter( $hook, $filter, 20 );

		$this->assertStringContainsString( '>Filter own</p>', $output );
		$this->assertSame( 1, substr_count( $output, '>One</p>' ) );
		$this->assertStringContainsString( '>One</p>', $this->render_group() );
	}

	public function data_render_block_hooks() {
		return array(
			'render_block'            => array( 'render_block' ),
			'render_block_core/group' => array( 'render_block_core/group' ),
		);
	}

	/**
	 * @ticket 66415
	 */
	public function test_render_filter_without_an_instance_keeps_the_content() {
		$this->value = '';
		$this->render_group();

		$block = parse_blocks( $this->bound_group_markup() )[0];
		$this->assertSame( 'Content', apply_filters( "render_block_{$block['blockName']}", 'Content', $block ) );
	}

	/**
	 * @ticket 66415
	 */
	public function test_value_does_not_become_an_attribute() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$block       = new WP_Block( parse_blocks( '<!-- wp:group {"metadata":{"bindings":{"innerBlocks":{"source":"test/inner-blocks"}}}} --><div class="wp-block-group"></div><!-- /wp:group -->' )[0] );
		$block->render();
		$this->assertArrayNotHasKey( 'innerBlocks', $block->attributes );
	}

	/**
	 * @ticket 66415
	 */
	public function test_value_of_a_source_that_is_not_registered_is_skipped() {
		$block = new WP_Block( parse_blocks( '<!-- wp:group {"metadata":{"bindings":{"innerBlocks":{"source":"test/not-registered"}}}} --><div class="wp-block-group"><!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph --></div><!-- /wp:group -->' )[0] );
		$this->assertStringContainsString( '>Default</p>', $block->render() );
	}

	/**
	 * @ticket 66415
	 */
	public function test_default_pattern_overrides_binding_does_not_bind_inner_blocks() {
		$markup  = '<!-- wp:group {"metadata":{"name":"Free","bindings":{"__default":{"source":"core/pattern-overrides"}}}} --><div class="wp-block-group"><!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph --></div><!-- /wp:group -->';
		$context = array( 'pattern/overrides' => array( 'Free' => array( 'innerBlocks' => '<!-- wp:paragraph --><p>Override</p><!-- /wp:paragraph -->' ) ) );
		$block   = new WP_Block( parse_blocks( $markup )[0], $context );
		$output  = $block->render();

		$this->assertArrayNotHasKey( 'innerBlocks', $block->attributes );
		$this->assertStringContainsString( '>Default</p>', $output );
		$this->assertStringNotContainsString( 'Override', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_value_is_sanitized() {
		$this->value = '<!-- wp:html --><script>alert(1)</script><iframe src="https://example.org"></iframe><svg><circle r="1"></circle></svg><p>Safe</p><!-- /wp:html -->';
		$output      = $this->render_group();
		$this->assertStringNotContainsString( '<script', $output );
		$this->assertStringNotContainsString( '<iframe', $output );
		$this->assertStringNotContainsString( '<svg', $output );
		$this->assertStringContainsString( '<p>Safe</p>', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_block_attributes_in_the_value_are_sanitized() {
		$this->value = '<!-- wp:paragraph {"className":"<img src=x onerror=alert(1)>"} --><p>Safe</p><!-- /wp:paragraph -->';
		$attributes  = $this->render_group_and_get_supplied_attributes();
		$this->assertCount( 1, $attributes );
		$this->assertStringNotContainsString( 'onerror', wp_json_encode( $attributes[0] ) );

		$output = $this->render_group();
		$this->assertStringNotContainsString( 'onerror', $output );
		$this->assertStringContainsString( '>Safe</p>', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_block_attributes_with_escaped_html_in_the_value_are_sanitized() {
		$this->value = '<!-- wp:paragraph {"className":"\u003cimg src=x onerror=alert(1)\u003e"} --><p>Safe</p><!-- /wp:paragraph -->';
		$attributes  = $this->render_group_and_get_supplied_attributes();
		$this->assertCount( 1, $attributes );
		$this->assertArrayHasKey( 'className', $attributes[0] );
		$this->assertStringNotContainsString( 'onerror', $attributes[0]['className'] );
	}

	/**
	 * @ticket 66415
	 */
	public function test_bindings_to_the_same_source_inside_the_value_are_ignored() {
		$this->value = $this->bound_group_markup();
		$output      = $this->render_group();
		$this->assertStringContainsString( '>Nested own</p>', $output );
		$this->assertSame( 2, substr_count( $output, '<div class="wp-block-group">' ) );
	}

	/**
	 * @ticket 66415
	 */
	public function test_rendering_the_same_binding_from_its_source_uses_the_fallback() {
		$this->value_callback = function () {
			if ( 1 === $this->inner_blocks_calls ) {
				$this->assertStringContainsString( '>Default</p>', $this->render_group() );
			}
			return '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		};

		$this->assertStringContainsString( '>One</p>', $this->render_group() );
		$this->assertSame( 1, $this->inner_blocks_calls );
	}

	/**
	 * @ticket 66415
	 */
	public function test_sources_binding_each_other_render_once() {
		register_block_bindings_source(
			'test/other-inner-blocks',
			array(
				'label'              => 'Test',
				'get_value_callback' => function () {
					return $this->bound_group_markup( array(), 'From other' );
				},
			)
		);
		$this->value = '<!-- wp:group {"metadata":{"bindings":{"innerBlocks":{"source":"test/other-inner-blocks"}}}} --><div class="wp-block-group"><!-- wp:paragraph --><p>From test</p><!-- /wp:paragraph --></div><!-- /wp:group -->';
		$output      = $this->render_group();
		$this->assertStringContainsString( '>From other</p>', $output );
		$this->assertStringNotContainsString( 'From test', $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_bindings_with_the_same_arguments_in_another_order_inside_the_value_are_ignored() {
		$this->value_callback = function () {
			return $this->bound_group_markup(
				array(
					'b' => 2,
					'a' => 1,
				)
			);
		};
		$output               = $this->render_group(
			array(
				'innerBlocks' => array(
					'source' => self::SOURCE,
					'args'   => array(
						'a' => 1,
						'b' => 2,
					),
				),
			)
		);
		$this->assertStringContainsString( '>Nested own</p>', $output );
		$this->assertSame( 2, substr_count( $output, '<div class="wp-block-group">' ) );
	}

	/**
	 * @ticket 66415
	 */
	public function test_bindings_to_another_source_inside_the_value_resolve() {
		register_block_bindings_source(
			'test/other-inner-blocks',
			array(
				'label'              => 'Test',
				'get_value_callback' => static function () {
					return '<!-- wp:paragraph --><p>From other</p><!-- /wp:paragraph -->';
				},
			)
		);
		$this->value = '<!-- wp:group {"metadata":{"bindings":{"innerBlocks":{"source":"test/other-inner-blocks"}}}} --><div class="wp-block-group"><!-- wp:paragraph --><p>Nested own</p><!-- /wp:paragraph --></div><!-- /wp:group -->';
		$output      = $this->render_group();
		$this->assertStringContainsString( '>From other</p>', $output );
		$this->assertStringNotContainsString( 'Nested own', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_bindings_with_other_arguments_inside_the_value_resolve() {
		$this->value_callback = function ( $source_args ) {
			$level = $source_args['level'] ?? 1;
			if ( $level < 3 ) {
				return $this->bound_group_markup( array( 'level' => $level + 1 ), "Level {$level} own" );
			}
			return '<!-- wp:paragraph --><p>Level 3</p><!-- /wp:paragraph -->';
		};
		$output               = $this->render_group();
		$this->assertStringContainsString( '>Level 3</p>', $output );
		$this->assertStringNotContainsString( 'own', $output );
		$this->assertSame( 3, $this->inner_blocks_calls );
	}

	/**
	 * @ticket 66415
	 */
	public function test_bindings_asking_for_the_same_value_with_other_arguments_stop_at_the_budget() {
		$this->value_callback = function () {
			$value = '<!-- wp:paragraph --><p>Supplied</p><!-- /wp:paragraph -->';
			foreach ( range( 1, 6 ) as $variant ) {
				$value .= $this->bound_group_markup( array( 'variant' => $variant ) );
			}
			return $value;
		};
		$output               = $this->render_group();

		$this->assertSame( 101, substr_count( $output, '>Supplied</p>' ) );
		$this->assertStringContainsString( '>Nested own</p>', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_bindings_with_other_attributes_inside_the_value_resolve() {
		$this->value = '<!-- wp:group {"tagName":"section","metadata":{"bindings":{"innerBlocks":{"source":"' . self::SOURCE . '"}}}} --><section class="wp-block-group"><!-- wp:paragraph --><p>Nested own</p><!-- /wp:paragraph --></section><!-- /wp:group -->';
		$output      = $this->render_group();
		$this->assertSame( 2, substr_count( $output, '<section class="wp-block-group">' ) );
		$this->assertSame( 1, substr_count( $output, 'Nested own' ) );
	}

	/**
	 * @ticket 66415
	 */
	public function test_bindings_with_other_context_inside_the_value_resolve() {
		register_block_type(
			'test/provides-post',
			array(
				'attributes'       => array( 'id' => array( 'type' => 'integer' ) ),
				'provides_context' => array( 'postId' => 'id' ),
			)
		);
		register_block_bindings_source(
			'test/post-inner-blocks',
			array(
				'label'              => 'Test',
				'uses_context'       => array( 'postId' ),
				'get_value_callback' => static function ( $source_args, $block_instance ) {
					if ( 1 === $block_instance->context['postId'] ) {
						return '<!-- wp:test/provides-post {"id":2} --><!-- wp:group {"metadata":{"bindings":{"innerBlocks":{"source":"test/post-inner-blocks"}}}} --><div class="wp-block-group"><!-- wp:paragraph --><p>Nested own</p><!-- /wp:paragraph --></div><!-- /wp:group --><!-- /wp:test/provides-post -->';
					}
					return '<!-- wp:paragraph --><p>Post ' . $block_instance->context['postId'] . '</p><!-- /wp:paragraph -->';
				},
			)
		);
		$output = do_blocks( '<!-- wp:test/provides-post {"id":1} --><!-- wp:group {"metadata":{"bindings":{"innerBlocks":{"source":"test/post-inner-blocks"}}}} --><div class="wp-block-group"><!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph --></div><!-- /wp:group --><!-- /wp:test/provides-post -->' );

		$this->assertStringContainsString( '>Post 2</p>', $output );
		$this->assertStringNotContainsString( 'Nested own', $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_bindings_inside_content_loaded_by_the_value_are_ignored() {
		register_block_type(
			'test/loads-content',
			array(
				'render_callback' => function () {
					return do_blocks( $this->bound_group_markup( array(), 'Loaded own' ) );
				},
			)
		);
		$this->value = '<!-- wp:test/loads-content /-->';
		$output      = $this->render_group();

		$this->assertSame( 1, substr_count( $output, 'Loaded own' ) );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_sibling_bindings_each_resolve() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$group       = $this->bound_group_markup( array(), 'Default' );
		$output      = do_blocks( $group . $group );

		$this->assertSame( 2, $this->inner_blocks_calls );
		$this->assertSame( 2, substr_count( $output, '>One</p>' ) );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_bindings_resolve_again_after_supplied_inner_blocks_render() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$this->render_group();
		$this->assertStringContainsString( '>One</p>', $this->render_group() );
	}

	/**
	 * @ticket 66415
	 */
	public function test_rendering_the_parent_again_does_not_replace_its_remaining_children() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>Two</p><!-- /wp:paragraph -->';
		$render      = static function ( $pre_render, $parsed_block, $parent_block ) use ( &$render ) {
			remove_filter( 'pre_render_block', $render );
			$parent_block->render();
			return $pre_render;
		};
		add_filter( 'pre_render_block', $render, 10, 3 );

		$output = $this->render_group();
		$this->assertStringContainsString( '>One</p>', $output );
		$this->assertStringContainsString( '>Two</p>', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_reading_a_source_leaves_the_block_and_later_renders_unchanged() {
		$markup      = $this->bound_group_markup();
		$block       = new WP_Block( parse_blocks( $markup )[0] );
		$this->value = '<!-- wp:paragraph --><p>Preview</p><!-- /wp:paragraph -->';
		$preview     = get_block_bindings_source( self::SOURCE )->get_value( array(), $block, 'innerBlocks' );

		$this->assertSame( $this->value, $preview );
		$this->value = null;
		$this->assertStringContainsString( '>Nested own</p>', $block->render() );

		$this->value = '<!-- wp:paragraph --><p>Current</p><!-- /wp:paragraph -->';
		$this->assertStringContainsString( '>Current</p>', do_blocks( $markup ) );
	}

	/**
	 * @ticket 66415
	 */
	public function test_reading_a_source_in_a_render_filter_does_not_prevent_restoration() {
		$block       = new WP_Block( parse_blocks( $this->bound_group_markup() )[0] );
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$read        = static function ( $html, $parsed_block, $instance ) {
			get_block_bindings_source( self::SOURCE )->get_value( array(), $instance, 'innerBlocks' );
			return $html;
		};
		add_filter( 'render_block_core/group', $read, 10, 3 );
		$output = $block->render();
		remove_filter( 'render_block_core/group', $read );

		$this->assertStringContainsString( '>One</p>', $output );
		$this->value = null;
		$this->assertStringContainsString( '>Nested own</p>', $block->render() );
	}

	/**
	 * @ticket 66415
	 */
	public function test_rendering_the_same_block_again_without_a_value_keeps_its_own_inner_blocks() {
		$block = new WP_Block( parse_blocks( $this->bound_group_markup( array(), 'Default' ) )[0] );

		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>Extra</p><!-- /wp:paragraph -->';
		$own_html    = $block->inner_html;
		$this->assertStringContainsString( '>One</p>', $block->render() );
		$this->assertSame( $own_html, $block->inner_html );

		$this->value = null;
		$output      = $block->render();
		$this->assertStringContainsString( '>Default</p>', $output );
		$this->assertStringNotContainsString( 'One', $output );

		$this->value = '<!-- wp:paragraph --><p>Two</p><!-- /wp:paragraph -->';
		$this->assertStringContainsString( '>Two</p>', $block->render() );
	}

	/**
	 * @ticket 66415
	 */
	public function test_other_changes_to_the_parsed_block_during_the_render_are_kept() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$block       = new WP_Block( parse_blocks( $this->bound_group_markup( array(), 'Default' ) )[0] );
		$mark        = static function ( $block_content, $parsed_block, $instance ) {
			$instance->parsed_block['attrs']['marked'] = true;
			return $block_content;
		};
		add_filter( 'render_block', $mark, 10, 3 );
		$block->render();
		remove_filter( 'render_block', $mark );

		$this->assertTrue( $block->parsed_block['attrs']['marked'] );
		$this->assertStringContainsString( '>Default</p>', $block->parsed_block['innerBlocks'][0]['innerHTML'] );
	}

	/**
	 * @ticket 66415
	 */
	public function test_blocks_that_stop_rendering_inside_a_bound_block_are_forgotten_with_it() {
		register_block_type(
			'test/throws',
			array(
				'render_callback' => static function () {
					throw new Exception( 'Stopped' );
				},
			)
		);
		register_block_type(
			'test/catches',
			array(
				'render_callback' => function () {
					try {
						return do_blocks( $this->bound_group_markup( array( 'part' => 'inner' ) ) );
					} catch ( Exception $exception ) {
						return $exception->getMessage();
					}
				},
			)
		);
		$this->value_callback = static function ( $source_args ) {
			return 'inner' === ( $source_args['part'] ?? '' ) ? '<!-- wp:test/throws /-->' : '<!-- wp:test/catches /-->';
		};
		$output               = $this->render_group();
		$this->assertStringContainsString( 'Stopped', $output );

		$this->value_callback = null;
		$this->value          = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$output               = $this->render_group(
			array(
				'innerBlocks' => array(
					'source' => self::SOURCE,
					'args'   => array( 'part' => 'inner' ),
				),
			)
		);
		$this->assertStringContainsString( '>One</p>', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_exception_restores_the_saved_children_and_releases_the_binding() {
		register_block_type(
			'test/throws',
			array(
				'render_callback' => static function () {
					throw new Exception( 'Stopped' );
				},
			)
		);
		$this->value = '<!-- wp:test/throws /-->';
		$block       = new WP_Block( parse_blocks( $this->bound_group_markup() )[0] );
		$stopped     = null;
		try {
			$block->render();
		} catch ( Exception $exception ) {
			$stopped = $exception->getMessage();
		}
		$this->assertSame( 'Stopped', $stopped );

		$this->value = null;
		$this->assertStringContainsString( '>Nested own</p>', $block->render() );

		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$this->assertStringContainsString( '>One</p>', $this->render_group() );
	}

	/**
	 * @ticket 66415
	 */
	public function test_attribute_bindings_inside_the_value_are_kept() {
		$this->value = '<!-- wp:paragraph {"metadata":{"bindings":{"content":{"source":"test/inner-blocks"}}}} --><p>One</p><!-- /wp:paragraph -->';
		$this->assertStringContainsString( '>Bound text</p>', $this->render_group() );
	}

	/**
	 * @ticket 66415
	 */
	public function test_custom_css_in_the_value_is_removed() {
		$this->value = '<!-- wp:paragraph {"style":{"css":"color:red","color":{"text":"#00f"},":hover":{"css":"color:green"}}} --><p>Styled</p><!-- /wp:paragraph -->';
		$attributes  = $this->render_group_and_get_supplied_attributes();
		$this->assertSame( array( 'color' => array( 'text' => '#00f' ) ), $attributes[0]['style'] );
		$this->assertStringNotContainsString( 'wp-custom-css-', $this->render_group() );
	}

	/**
	 * @ticket 66415
	 */
	public function test_nested_custom_css_in_the_value_is_removed() {
		$this->value = '<!-- wp:group --><div class="wp-block-group"><!-- wp:paragraph {"style":{"css":"color:red","@mobile":{":hover":{"css":"color:green"}}}} --><p>Styled</p><!-- /wp:paragraph --></div><!-- /wp:group -->';
		$attributes  = $this->render_group_and_get_supplied_attributes();
		$this->assertArrayNotHasKey( 'style', $attributes[1] );

		$output = $this->render_group();
		$this->assertStringNotContainsString( 'wp-custom-css-', $output );
		$this->assertStringContainsString( '>Styled</p>', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_custom_css_under_a_key_that_sanitizing_rewrites_is_removed() {
		$this->value = '<!-- wp:paragraph {"style":{"\u003cunknown\u003ecss":"color:red"}} --><p>Styled</p><!-- /wp:paragraph -->';
		$attributes  = $this->render_group_and_get_supplied_attributes();
		$this->assertCount( 1, $attributes );
		$this->assertArrayNotHasKey( 'style', $attributes[0] );
	}

	/**
	 * @ticket 66415
	 */
	public function test_value_goes_where_the_own_inner_blocks_were() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$output      = $this->render_group( null, '<!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph --><span>Tail</span>' );
		$this->assertStringContainsString( '>One</p><span>Tail</span>', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_value_goes_where_the_first_fallback_inner_block_was() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$default     = '<!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph -->';
		$output      = $this->render_group( null, $default . '<span>Between</span>' . $default . '<span>Tail</span>' );
		$this->assertStringContainsString( '>One</p><span>Between</span><span>Tail</span></div>', $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_value_preserves_static_markup_between_replaced_inner_blocks() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>Two</p><!-- /wp:paragraph -->';
		$output      = $this->render_group( null, '<!-- wp:paragraph --><p>Default one</p><!-- /wp:paragraph --><hr><!-- wp:paragraph --><p>Default two</p><!-- /wp:paragraph -->' );

		$this->assertStringContainsString( '>One</p><hr><p', $output );
		$this->assertStringContainsString( '>Two</p>', $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_extra_inner_blocks_go_after_the_last_fallback_inner_block() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>Two</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>Three</p><!-- /wp:paragraph -->';
		$default     = '<!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph -->';
		$output      = $this->render_group( null, $default . '<hr>' . $default . '<span>Tail</span>' );

		$this->assertMatchesRegularExpression( '~>One</p><hr><p[^>]*>Two</p><p[^>]*>Three</p><span>Tail</span>~', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_whitespace_does_not_take_the_place_of_an_inner_block() {
		$this->value = "\n<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->\n\n<!-- wp:paragraph --><p>Two</p><!-- /wp:paragraph -->";
		$paragraph   = '<!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph -->';
		$output      = $this->render_group( null, $paragraph . '<section>' . $paragraph . '</section>' );

		$this->assertStringContainsString( '>One</p><section><p', $output );
		$this->assertStringContainsString( '>Two</p></section>', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_value_goes_inside_the_inner_container_of_a_legacy_group() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$output      = $this->render_group( null, '<div class="wp-block-group__inner-container"><!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph --></div>' );
		$this->assertSame( 1, substr_count( $output, 'wp-block-group__inner-container' ) );
		$this->assertStringEndsWith( '>One</p></div></div>', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_value_goes_after_the_inner_container_of_an_empty_legacy_group() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$output      = $this->render_group( null, '<div class="wp-block-group__inner-container"></div><p>Tail</p>' );
		$this->assertStringEndsWith( '<div class="wp-block-group__inner-container"></div><p>Tail</p><p class="wp-block-paragraph">One</p></div>', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_value_goes_inside_the_wrapper_of_a_group_followed_by_a_comment_with_a_closing_tag() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$output      = do_blocks( '<!-- wp:group {"metadata":{"bindings":{"innerBlocks":{"source":"' . self::SOURCE . '"}}}} --><div class="wp-block-group"></div><!-- </p> --><!-- /wp:group -->' );
		$this->assertStringContainsString( '"><p class="wp-block-paragraph">One</p></div><!-- </p> -->', $output );
		$this->assertSame( 1, substr_count( $output, '>One</p>' ) );
	}

	/**
	 * @ticket 66415
	 */
	public function test_markup_before_the_wrapper_stays_before_the_value() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$markup      = '<!-- wp:group {"metadata":{"bindings":{"innerBlocks":{"source":"test/inner-blocks"}}}} --><span>Pre</span><div class="wp-block-group"></div><!-- /wp:group -->';
		$block       = new WP_Block( parse_blocks( $markup )[0] );
		$output      = $block->render();
		$this->assertStringContainsString( '>Pre</span>', $output );
		$this->assertStringContainsString( '>One</p></div>', $output );
		$this->assertLessThan( strpos( $output, '>One</p>' ), strpos( $output, '</span>' ) );
	}

	/**
	 * @ticket 66415
	 */
	public function test_value_goes_inside_an_empty_group() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$output      = $this->render_group( null, '' );
		$this->assertStringStartsWith( '<div class="wp-block-group', $output );
		$this->assertStringContainsString( '>One</p></div>', $output );
		$this->assertSame( 1, substr_count( $output, '<p' ) );
	}

	/**
	 * @ticket 66415
	 */
	public function test_value_goes_before_the_closer_of_a_wrapper_with_unclosed_elements() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$output      = $this->render_group( null, '<p>Tail' );
		$this->assertStringContainsString( '<p>Tail</p><p', $output );
		$this->assertStringContainsString( '>One</p></div>', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_value_is_skipped_without_markup_to_place_it_in() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$output      = render_block(
			array(
				'blockName'   => 'core/group',
				'attrs'       => array( 'metadata' => array( 'bindings' => array( 'innerBlocks' => array( 'source' => self::SOURCE ) ) ) ),
				'innerBlocks' => array(),
			)
		);
		$this->assertSame( '', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_value_is_skipped_without_an_element_to_place_it_in() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$output      = render_block(
			array(
				'blockName'    => 'core/group',
				'attrs'        => array( 'metadata' => array( 'bindings' => array( 'innerBlocks' => array( 'source' => self::SOURCE ) ) ) ),
				'innerBlocks'  => array(),
				'innerHTML'    => 'Only text',
				'innerContent' => array( 'Only text' ),
			)
		);
		$this->assertSame( 'Only text', $output );
		$this->assertStringContainsString( '>One</p>', $this->render_group() );
	}

	/**
	 * @ticket 66415
	 */
	public function test_value_is_skipped_when_the_markup_ends_inside_a_comment() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$output      = render_block(
			array(
				'blockName'    => 'core/group',
				'attrs'        => array( 'metadata' => array( 'bindings' => array( 'innerBlocks' => array( 'source' => self::SOURCE ) ) ) ),
				'innerBlocks'  => array(),
				'innerHTML'    => '<div class="wp-block-group"><!-- unclosed</div>',
				'innerContent' => array( '<div class="wp-block-group"><!-- unclosed</div>' ),
			)
		);
		$this->assertStringContainsString( '<!-- unclosed</div>', $output );
		$this->assertStringNotContainsString( 'One', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_value_is_skipped_when_the_markup_is_not_supported_by_the_html_api() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$markup      = '<div class="wp-block-group"></div><table><div>Tail</div></table>';
		$output      = render_block(
			array(
				'blockName'    => 'core/group',
				'attrs'        => array( 'metadata' => array( 'bindings' => array( 'innerBlocks' => array( 'source' => self::SOURCE ) ) ) ),
				'innerBlocks'  => array(),
				'innerHTML'    => $markup,
				'innerContent' => array( $markup ),
			)
		);
		$this->assertStringContainsString( '<div>Tail</div></table>', $output );
		$this->assertStringNotContainsString( 'One', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_value_replaces_the_inner_blocks_of_each_column() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$column      = '<!-- wp:column {"metadata":{"bindings":{"innerBlocks":{"source":"' . self::SOURCE . '"}}}} --><div class="wp-block-column"><!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph --></div><!-- /wp:column -->';
		$output      = do_blocks( $column . $column );
		$this->assertSame( 2, substr_count( $output, '>One</p></div>' ) );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_custom_block_keeps_its_bound_inner_blocks_attribute() {
		register_block_type(
			'test/host',
			array(
				'attributes'      => array( 'innerBlocks' => array( 'type' => 'string' ) ),
				'render_callback' => static function ( $attributes ) {
					return esc_html( $attributes['innerBlocks'] ?? '' );
				},
			)
		);
		add_filter(
			'block_bindings_supported_attributes_test/host',
			static function () {
				return array( 'innerBlocks' );
			}
		);
		$this->value = 'slides.json';
		$output      = do_blocks( '<!-- wp:test/host {"metadata":{"bindings":{"innerBlocks":{"source":"test/inner-blocks"}}}} /-->' );

		$this->assertSame( 'slides.json', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_html_outside_blocks_in_the_value_renders() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph --><h2>Two</h2>';
		$output      = $this->render_group();
		$this->assertStringContainsString( '<h2>Two</h2>', $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_binding_of_another_block_type_with_the_same_source_call_inside_the_value_resolves() {
		$this->value_callback = static function ( $source_args, $block_instance ) {
			if ( 'core/column' === $block_instance->name ) {
				return '<!-- wp:paragraph --><p>From column</p><!-- /wp:paragraph -->';
			}
			return '<!-- wp:column {"metadata":{"bindings":{"innerBlocks":{"source":"test/inner-blocks"}}}} --><div class="wp-block-column"><!-- wp:paragraph --><p>Nested own</p><!-- /wp:paragraph --></div><!-- /wp:column -->';
		};
		$output               = $this->render_group();

		$this->assertStringContainsString( '>From column</p>', $output );
		$this->assertStringNotContainsString( 'Nested own', $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_source_value_filter_with_the_default_priority_replaces_the_supplied_inner_blocks() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$replace     = static function ( $value, $source_name, $source_args, $block_instance, $attribute_name ) {
			return 'innerBlocks' === $attribute_name ? '<!-- wp:paragraph --><p>Filtered</p><!-- /wp:paragraph -->' : $value;
		};
		add_filter( 'block_bindings_source_value', $replace, 10, 5 );
		$output = $this->render_group();
		remove_filter( 'block_bindings_source_value', $replace );

		$this->assertStringContainsString( '>Filtered</p>', $output );
		$this->assertStringNotContainsString( 'One', $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_column_supports_inner_blocks_bindings() {
		$this->assertContains( 'innerBlocks', get_block_bindings_supported_attributes( 'core/column' ) );
		$this->assertContains( 'innerBlocks', get_block_bindings_supported_attributes( 'core/group' ) );
	}

	/**
	 * @covers ::gutenberg_block_bindings_add_inner_blocks_support
	 */
	public function test_inner_blocks_support_is_not_duplicated() {
		$add_early = static function ( $supported_attributes, $block_type ) {
			if ( 'core/group' === $block_type && ! in_array( 'innerBlocks', $supported_attributes, true ) ) {
				$supported_attributes[] = 'innerBlocks';
			}
			return $supported_attributes;
		};
		add_filter( 'block_bindings_supported_attributes', $add_early, 5, 2 );
		$supported = get_block_bindings_supported_attributes( 'core/group' );
		remove_filter( 'block_bindings_supported_attributes', $add_early, 5 );

		$this->assertSame( array( 'innerBlocks' ), $supported );
	}

	/**
	 * @ticket 66415
	 *
	 * @covers ::get_block_editor_settings
	 */
	public function test_editor_does_not_offer_inner_blocks_bindings() {
		$settings = get_block_editor_settings( array(), new WP_Block_Editor_Context() );
		$this->assertArrayNotHasKey( 'core/group', $settings['__experimentalBlockBindingsSupportedAttributes'] );
		$this->assertArrayNotHasKey( 'core/column', $settings['__experimentalBlockBindingsSupportedAttributes'] );
		$this->assertSame( array( 'content' ), $settings['__experimentalBlockBindingsSupportedAttributes']['core/paragraph'] );
	}

	/**
	 * @ticket 66415
	 *
	 * @covers ::get_block_editor_settings
	 */
	public function test_editor_keeps_the_other_attributes_of_the_group_block() {
		$add_tag_name = static function ( $supported_attributes, $block_type ) {
			if ( 'core/group' === $block_type ) {
				$supported_attributes[] = 'tagName';
			}
			return $supported_attributes;
		};
		add_filter( 'block_bindings_supported_attributes', $add_tag_name, 10, 2 );
		$settings = get_block_editor_settings( array(), new WP_Block_Editor_Context() );
		remove_filter( 'block_bindings_supported_attributes', $add_tag_name );

		$this->assertSame( array( 'tagName' ), $settings['__experimentalBlockBindingsSupportedAttributes']['core/group'] );
	}

	/**
	 * @ticket 66415
	 */
	public function test_editor_offers_inner_blocks_bindings_that_other_blocks_add() {
		register_block_type( 'test/host' );
		$add_inner_blocks = static function ( $supported_attributes, $block_type ) {
			return 'test/host' === $block_type ? array( 'innerBlocks' ) : $supported_attributes;
		};
		add_filter( 'block_bindings_supported_attributes', $add_inner_blocks, 10, 2 );
		$settings = get_block_editor_settings( array(), new WP_Block_Editor_Context() );
		remove_filter( 'block_bindings_supported_attributes', $add_inner_blocks );

		$this->assertSame( array( 'innerBlocks' ), $settings['__experimentalBlockBindingsSupportedAttributes']['test/host'] );
	}

	/**
	 * @ticket 66415
	 */
	public function test_group_rendered_while_expanding_its_embed_keeps_its_own_blocks() {
		$this->value = '<!-- wp:paragraph --><p>[embed]https://example.org/video/nested[/embed]</p><!-- /wp:paragraph -->';
		$nested      = null;
		$embed       = function () use ( &$nested ) {
			if ( 1 === $this->inner_blocks_calls ) {
				$nested = $this->render_group();
			}
			return '<span>Embed</span>';
		};
		add_filter( 'pre_oembed_result', $embed );
		$output = $this->render_group();
		remove_filter( 'pre_oembed_result', $embed );

		$this->assertStringContainsString( '>Embed</span>', $output );
		$this->assertStringContainsString( '>Default</p>', $nested );
	}

	/**
	 * @ticket 66415
	 */
	public function test_embeds_in_the_value_are_rendered() {
		$embed = static function ( $result, $url ) {
			return '<iframe class="test-embed" src="' . str_replace( '/video/', '/embed/', $url ) . '"></iframe>';
		};
		add_filter( 'pre_oembed_result', $embed, 10, 2 );
		$this->value = '<!-- wp:paragraph --><p>[embed]https://example.org/video/one[/embed]</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>https://example.org/video/two</p><!-- /wp:paragraph -->';
		$output      = $this->render_group();
		remove_filter( 'pre_oembed_result', $embed );

		$this->assertStringContainsString( '<iframe class="test-embed" src="https://example.org/embed/one"></iframe>', $output );
		$this->assertStringContainsString( '<iframe class="test-embed" src="https://example.org/embed/two"></iframe>', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_attributes_of_blocks_an_embed_adds_are_sanitized() {
		$embed = static function () {
			return '<!-- wp:paragraph {"className":"\u003cimg src=x onerror=alert(1)\u003e"} --><p>Embed</p><!-- /wp:paragraph -->';
		};
		add_filter( 'pre_oembed_result', $embed );
		$this->value = "<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->\nhttps://example.org/video/one\n";
		$attributes  = $this->render_group_and_get_supplied_attributes();
		remove_filter( 'pre_oembed_result', $embed );

		$this->assertCount( 2, $attributes );
		$this->assertStringNotContainsString( 'onerror', $attributes[1]['className'] );
	}

	/**
	 * @ticket 66415
	 */
	public function test_rejected_values_do_not_spend_the_budget() {
		$this->value_callback = function ( $source_args ) {
			$item = $source_args['item'] ?? null;
			if ( null !== $item ) {
				return 101 === $item ? '<!-- wp:paragraph --><p>Supplied</p><!-- /wp:paragraph -->' : null;
			}
			$value = '';
			foreach ( range( 1, 101 ) as $number ) {
				$value .= $this->bound_group_markup( array( 'item' => $number ) );
			}
			return $value;
		};

		$this->assertStringContainsString( '>Supplied</p>', $this->render_group() );
	}

	/**
	 * @ticket 66415
	 */
	public function test_source_that_catches_an_exception_supplies_its_value() {
		register_block_type(
			'test/throws',
			array(
				'render_callback' => static function () {
					throw new Exception( 'Stopped' );
				},
			)
		);
		$this->value_callback = function ( $source_args ) {
			if ( isset( $source_args['throws'] ) ) {
				return '<!-- wp:test/throws /-->';
			}
			try {
				do_blocks( $this->bound_group_markup( array( 'throws' => true ) ) );
			} catch ( Exception $exception ) {
				return '<!-- wp:paragraph --><p>Supplied</p><!-- /wp:paragraph -->';
			}
			return null;
		};

		$this->assertStringContainsString( '>Supplied</p>', $this->render_group() );
	}

	/**
	 * @ticket 66415
	 */
	public function test_caught_exception_gives_a_nested_block_back_its_own_inner_blocks() {
		register_block_type(
			'test/throws',
			array(
				'render_callback' => static function () {
					throw new Exception( 'Stopped' );
				},
			)
		);
		register_block_type(
			'test/catches',
			array(
				'render_callback' => function () {
					try {
						return do_blocks( $this->bound_group_markup( array( 'nested' => true ) ) );
					} catch ( Exception $exception ) {
						return '';
					}
				},
			)
		);
		$nested               = null;
		$this->value_callback = static function ( $source_args, $block ) use ( &$nested ) {
			if ( ! $source_args ) {
				return '<!-- wp:test/catches /-->';
			}
			if ( $nested ) {
				return null;
			}
			$nested = $block;
			return '<!-- wp:test/throws /-->';
		};
		$this->render_group();

		$this->assertStringContainsString( '>Nested own</p>', $nested->render() );
	}

	/**
	 * @ticket 66415
	 *
	 * @requires PHP 8.1
	 */
	public function test_suspended_fiber_keeps_its_supplied_inner_blocks() {
		$fiber  = null;
		$output = '';
		register_block_type(
			'test/suspends',
			array(
				'render_callback' => static function () {
					Fiber::suspend();
					return '';
				},
			)
		);
		register_block_type(
			'test/starts-fiber',
			array(
				'render_callback' => function () use ( &$fiber, &$output ) {
					$fiber = new Fiber(
						function () use ( &$output ) {
							$output = do_blocks( $this->bound_group_markup( array( 'nested' => true ) ) );
						}
					);
					$fiber->start();
					return '';
				},
			)
		);
		$this->value_callback = static function ( $source_args ) {
			return $source_args ? '<!-- wp:test/suspends /--><!-- wp:paragraph --><p>Supplied</p><!-- /wp:paragraph -->' : '<!-- wp:test/starts-fiber /-->';
		};
		$this->render_group();
		$fiber->resume();

		$this->assertStringContainsString( '>Supplied</p>', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_group_with_a_link_color_that_supplies_itself_renders_once() {
		$markup      = '<!-- wp:group {"style":{"elements":{"link":{"color":{"text":"#ff0000"}}}},"metadata":{"bindings":{"innerBlocks":{"source":"' . self::SOURCE . '"}}}} --><div class="wp-block-group"></div><!-- /wp:group -->';
		$this->value = $markup;
		do_blocks( $markup );

		$this->assertSame( 1, $this->inner_blocks_calls );
	}

	/**
	 * @ticket 66415
	 */
	public function test_source_can_read_itself_with_other_arguments() {
		$this->value_callback = static function ( $source_args, $block ) {
			if ( isset( $source_args['base'] ) ) {
				return '<!-- wp:paragraph --><p>Base</p><!-- /wp:paragraph -->';
			}
			$base = get_block_bindings_source( self::SOURCE )->get_value( array( 'base' => true ), $block, 'innerBlocks' );
			return $base . '<!-- wp:paragraph --><p>Added</p><!-- /wp:paragraph -->';
		};
		$output               = $this->render_group();

		$this->assertStringContainsString( '>Base</p>', $output );
		$this->assertStringContainsString( '>Added</p>', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_source_can_extend_another_source() {
		register_block_bindings_source(
			'test/base',
			array(
				'label'              => 'Base',
				'get_value_callback' => static function () {
					return '<!-- wp:paragraph --><p>Base</p><!-- /wp:paragraph -->';
				},
			)
		);
		$this->value_callback = static function ( $source_args, $block ) {
			$base = get_block_bindings_source( 'test/base' )->get_value( $source_args, $block, 'innerBlocks' );
			return $base . '<!-- wp:paragraph --><p>Added</p><!-- /wp:paragraph -->';
		};
		$output               = $this->render_group();

		$this->assertStringContainsString( '>Base</p>', $output );
		$this->assertStringContainsString( '>Added</p>', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_rejected_values_spend_the_budget_when_their_source_rendered_bindings() {
		$this->value_callback = function () {
			$markup = '';
			foreach ( range( 1, 6 ) as $item ) {
				$markup .= $this->bound_group_markup( array( 'item' => $item ) );
			}
			do_blocks( $markup );
			return null;
		};
		$this->render_group();

		$this->assertLessThan( 1000, $this->inner_blocks_calls );
	}

	/**
	 * @ticket 66415
	 */
	public function test_group_renders_when_a_filter_returns_no_supported_attributes() {
		add_filter( 'block_bindings_supported_attributes', '__return_null' );
		$output = do_blocks( '<!-- wp:group --><div class="wp-block-group">Text</div><!-- /wp:group -->' );
		remove_filter( 'block_bindings_supported_attributes', '__return_null' );

		$this->assertStringContainsString( 'Text', $output );
	}

	/**
	 * @ticket 66415
	 */
	public function test_budget_starts_again_for_the_next_outermost_bound_block() {
		$this->value_callback = function () {
			$value = '<!-- wp:paragraph --><p>Supplied</p><!-- /wp:paragraph -->';
			foreach ( range( 1, 6 ) as $variant ) {
				$value .= $this->bound_group_markup( array( 'variant' => $variant ) );
			}
			return $value;
		};
		$this->render_group();
		$output = $this->render_group();

		$this->assertSame( 101, substr_count( $output, '>Supplied</p>' ) );
	}

	/**
	 * @ticket 66415
	 *
	 * @covers ::wp_trim_excerpt
	 */
	public function test_automatic_excerpt_strips_shortcodes_from_supplied_blocks() {
		$post        = self::factory()->post->create_and_get( array( 'post_content' => $this->bound_group_markup() ) );
		$this->value = '<!-- wp:paragraph --><p>Text [sample]</p><!-- /wp:paragraph -->';
		add_shortcode(
			'sample',
			static function () {
				return 'Rendered';
			}
		);
		$excerpt = wp_trim_excerpt( '', $post );
		remove_shortcode( 'sample' );

		$this->assertSame( 'Text', $excerpt );
		$this->assertStringContainsString( 'Text [sample]', $this->render_group() );
	}

	/**
	 * @ticket 66415
	 *
	 * @covers ::excerpt_remove_blocks
	 */
	public function test_excerpt_does_not_filter_an_independent_render() {
		register_block_type(
			'test/format',
			array(
				'render_callback' => static function () {
					return 'Formatted';
				},
			)
		);
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$separate    = null;
		$render      = static function ( $html ) use ( &$separate ) {
			$separate = do_blocks( '<!-- wp:group --><div><!-- wp:test/format /--></div><!-- /wp:group -->' );
			return $html;
		};
		add_filter( 'render_block_core/paragraph', $render );
		$excerpt = excerpt_remove_blocks( $this->bound_group_markup() );
		remove_filter( 'render_block_core/paragraph', $render );

		$this->assertStringContainsString( 'Formatted', $separate );
		$this->assertStringContainsString( '>One</p>', $excerpt );
	}

	/**
	 * @ticket 66415
	 *
	 * @covers ::excerpt_remove_blocks
	 */
	public function test_excerpt_of_saved_children_skips_the_group_render_filter() {
		$append = static function ( $html ) {
			return $html . ' Subscribe';
		};
		add_filter( 'render_block_core/group', $append );
		$excerpt = excerpt_remove_blocks( $this->bound_group_markup() );
		remove_filter( 'render_block_core/group', $append );

		$this->assertSame( 'Nested own', wp_strip_all_tags( $excerpt ) );
	}

	/**
	 * @ticket 66415
	 *
	 * @covers ::wp_trim_excerpt
	 */
	public function test_bound_excerpt_uses_the_requested_post_inside_a_wrapper() {
		$current   = self::factory()->post->create_and_get();
		$markup    = '<!-- wp:group {"metadata":{"bindings":{"innerBlocks":{"source":"test/parent-post"}}}} --><div></div><!-- /wp:group -->';
		$requested = self::factory()->post->create_and_get(
			array(
				'post_excerpt' => '',
				'post_content' => '<!-- wp:group --><div>' . $markup . '</div><!-- /wp:group -->',
			)
		);
		register_block_bindings_source(
			'test/parent-post',
			array(
				'label'              => 'Post',
				'uses_context'       => array( 'postId', 'postType' ),
				'get_value_callback' => static function ( $args, $block ) {
					return sprintf( '<!-- wp:paragraph --><p>%s %d</p><!-- /wp:paragraph -->', $block->context['postType'], $block->context['postId'] );
				},
			)
		);

		$GLOBALS['post'] = $current;
		$this->assertSame( 'post ' . $requested->ID, get_the_excerpt( $requested ) );
		$this->assertSame( $current, $GLOBALS['post'] );
	}

	/**
	 * @ticket 66415
	 *
	 * @covers ::excerpt_remove_blocks
	 */
	public function test_excerpt_has_the_text_of_the_value() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>Two</p><!-- /wp:paragraph -->';
		$excerpt     = excerpt_remove_blocks( $this->bound_group_markup( array(), 'Default' ) );
		$this->assertStringContainsString( '>One</p>', $excerpt );
		$this->assertStringContainsString( '>Two</p>', $excerpt );
		$this->assertStringNotContainsString( 'Default', $excerpt );
	}

	/**
	 * @ticket 66415
	 *
	 * @covers ::excerpt_remove_blocks
	 */
	public function test_excerpt_of_a_rejected_value_has_the_text_of_the_own_inner_blocks() {
		$this->value = null;
		$excerpt     = excerpt_remove_blocks( $this->bound_group_markup( array(), 'Default' ) );
		$this->assertStringContainsString( '>Default</p>', $excerpt );
	}

	/**
	 * @ticket 66415
	 *
	 * @covers ::excerpt_remove_blocks
	 */
	public function test_excerpt_has_the_html_outside_blocks_of_the_value() {
		$this->value = '<p>One</p>';
		$excerpt     = excerpt_remove_blocks( $this->bound_group_markup( array(), 'Default' ) );
		$this->assertStringContainsString( '<p>One</p>', $excerpt );
		$this->assertStringNotContainsString( 'Default', $excerpt );
	}

	/**
	 * @ticket 66415
	 *
	 * @covers ::excerpt_remove_blocks
	 */
	public function test_excerpt_of_the_value_is_sanitized() {
		$this->value = '<!-- wp:paragraph --><p>One<script>alert(1)</script></p><!-- /wp:paragraph -->';
		$excerpt     = excerpt_remove_blocks( $this->bound_group_markup( array(), 'Default' ) );
		$this->assertStringContainsString( 'One', $excerpt );
		$this->assertStringNotContainsString( '<script', $excerpt );
	}

	/**
	 * @ticket 66415
	 *
	 * @covers ::excerpt_remove_blocks
	 */
	public function test_excerpt_leaves_out_the_blocks_of_the_value_that_excerpts_do_not_allow() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph --><!-- wp:code --><pre class="wp-block-code"><code>Code</code></pre><!-- /wp:code -->';
		$excerpt     = excerpt_remove_blocks( $this->bound_group_markup( array(), 'Default' ) );
		$this->assertStringContainsString( '>One</p>', $excerpt );
		$this->assertStringNotContainsString( 'Code', $excerpt );
	}

	/**
	 * @ticket 66415
	 *
	 * @covers ::excerpt_remove_blocks
	 */
	public function test_excerpt_leaves_out_the_nested_blocks_of_the_value_that_excerpts_do_not_allow() {
		$this->value = '<!-- wp:group --><div class="wp-block-group"><!-- wp:paragraph --><p>One</p><!-- /wp:paragraph --><!-- wp:code --><pre class="wp-block-code"><code>Code</code></pre><!-- /wp:code --></div><!-- /wp:group -->';
		$excerpt     = excerpt_remove_blocks( $this->bound_group_markup( array(), 'Default' ) );
		$this->assertStringContainsString( '>One</p>', $excerpt );
		$this->assertStringNotContainsString( 'Code', $excerpt );
	}

	/**
	 * @ticket 66415
	 *
	 * @covers ::excerpt_remove_blocks
	 */
	public function test_excerpt_leaves_out_the_hidden_blocks_of_the_value() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph --><!-- wp:paragraph {"metadata":{"blockVisibility":false}} --><p>Hidden</p><!-- /wp:paragraph -->';
		$excerpt     = excerpt_remove_blocks( $this->bound_group_markup( array(), 'Default' ) );
		$this->assertStringContainsString( '>One</p>', $excerpt );
		$this->assertStringNotContainsString( 'Hidden', $excerpt );
	}

	/**
	 * @ticket 66415
	 *
	 * @covers ::excerpt_remove_blocks
	 */
	public function test_excerpt_leaves_out_the_blocks_that_excerpts_do_not_allow_from_the_value_of_a_group_without_own_inner_blocks() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph --><!-- wp:code --><pre class="wp-block-code"><code>Code</code></pre><!-- /wp:code -->';
		$excerpt     = excerpt_remove_blocks( '<!-- wp:group {"metadata":{"bindings":{"innerBlocks":{"source":"' . self::SOURCE . '"}}}} --><div class="wp-block-group"></div><!-- /wp:group -->' );
		$this->assertStringContainsString( '>One</p>', $excerpt );
		$this->assertStringNotContainsString( 'Code', $excerpt );
	}

	/**
	 * @ticket 66415
	 *
	 * @covers ::excerpt_remove_blocks
	 */
	public function test_excerpt_has_the_text_of_the_value_of_a_group_inside_another_group() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$excerpt     = excerpt_remove_blocks( '<!-- wp:group --><div class="wp-block-group">' . $this->bound_group_markup( array(), 'Default' ) . '</div><!-- /wp:group -->' );
		$this->assertStringContainsString( '>One</p>', $excerpt );
		$this->assertStringNotContainsString( 'Default', $excerpt );
	}

	/**
	 * @ticket 66415
	 *
	 * @covers ::excerpt_remove_blocks
	 */
	public function test_excerpt_ignores_bindings_to_the_same_source_inside_the_value() {
		$this->value = $this->bound_group_markup();
		$excerpt     = excerpt_remove_blocks( $this->bound_group_markup( array(), 'Default' ) );
		$this->assertStringContainsString( '>Nested own</p>', $excerpt );
		$this->assertStringNotContainsString( 'Default', $excerpt );
		$this->assertSame( 2, substr_count( $excerpt, '<div class="wp-block-group">' ) );
	}

	/**
	 * @ticket 66415
	 */
	public function test_excerpt_that_fails_to_parse_does_not_change_later_parsing() {
		$this->value = '';
		$throws      = static function () {
			throw new Exception( 'Stopped' );
		};
		add_filter( 'block_parser_class', $throws );
		try {
			excerpt_remove_blocks( $this->bound_group_markup() );
		} catch ( Exception $exception ) {
			remove_filter( 'block_parser_class', $throws );
		}

		$this->assertSame( 'core/group', parse_blocks( $this->bound_group_markup() )[0]['blockName'] );
	}

	/**
	 * @ticket 66415
	 */
	public function test_reading_the_blocks_excerpts_allow_does_not_change_parsing() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		apply_filters( 'excerpt_allowed_blocks', array( 'core/group', 'core/paragraph' ) );

		$this->assertSame( 'core/group', parse_blocks( $this->bound_group_markup() )[0]['blockName'] );
		$this->assertSame( 0, $this->inner_blocks_calls );
	}
}
