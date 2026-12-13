<?php
/**
 * Tests for the inner blocks bindings of the Group and Column blocks.
 *
 * @package gutenberg
 */

class Tests_Block_Bindings_Inner_Blocks extends WP_UnitTestCase {

	const SOURCE = 'test/inner-blocks';

	private $value;

	private $value_callback;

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
		unset( $GLOBALS['gutenberg_block_bindings_rendering_inner_blocks'], $GLOBALS['gutenberg_block_bindings_inner_blocks_budget_spent'] );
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

	private function render_group( $bindings = null, $inner_html = '<!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph -->' ) {
		$bindings = $bindings ?? array( 'innerBlocks' => array( 'source' => self::SOURCE ) );
		$markup   = '<!-- wp:group {"metadata":{"bindings":' . wp_json_encode( $bindings ) . '}} -->';
		$markup  .= '<div class="wp-block-group">' . $inner_html . '</div>';
		$markup  .= '<!-- /wp:group -->';
		$block    = new WP_Block( parse_blocks( $markup )[0] );
		return $block->render();
	}

	private function bound_group_markup( $args = array(), $own_paragraph = 'Nested own', $source = self::SOURCE ) {
		$binding = array( 'source' => $source );
		if ( $args ) {
			$binding['args'] = $args;
		}
		return '<!-- wp:group {"metadata":{"bindings":{"innerBlocks":' . wp_json_encode( $binding ) . '}}} --><div class="wp-block-group"><!-- wp:paragraph --><p>' . $own_paragraph . '</p><!-- /wp:paragraph --></div><!-- /wp:group -->';
	}

	private function register_source( $name, $value ) {
		register_block_bindings_source(
			$name,
			array(
				'label'              => 'Test',
				'get_value_callback' => static function () use ( $value ) {
					return $value;
				},
			)
		);
	}

	private function register_blocks_with_inner_blocks_bindings( ...$block_names ) {
		array_map( 'register_block_type', $block_names );
		add_filter(
			'block_bindings_supported_attributes',
			static function ( $supported_attributes, $block_type ) use ( $block_names ) {
				return in_array( $block_type, $block_names, true ) ? array( 'innerBlocks' ) : $supported_attributes;
			},
			10,
			2
		);
	}

	private function register_throwing_block() {
		register_block_type(
			'test/throws',
			array(
				'render_callback' => static function () {
					throw new Exception( 'Stopped' );
				},
			)
		);
	}

	private function supply_bindings_that_spend_the_budget() {
		$this->value_callback = function () {
			$value = '<!-- wp:paragraph --><p>Supplied</p><!-- /wp:paragraph -->';
			foreach ( range( 1, 6 ) as $variant ) {
				$value .= $this->bound_group_markup( array( 'variant' => $variant ) );
			}
			return $value;
		};
	}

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

	public function test_value_replaces_inner_blocks() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>Two</p><!-- /wp:paragraph -->';
		$output      = $this->render_group();
		$this->assertStringContainsString( '>One</p><p', $output );
		$this->assertStringContainsString( '>Two</p></div>', $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	/**
	 * @dataProvider data_values_with_whitespace
	 */
	public function test_value_with_whitespace_replaces_inner_blocks( $value ) {
		$this->value = $value;
		$output      = $this->render_group();
		$this->assertStringContainsString( '>One</p>', $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	public function data_values_with_whitespace() {
		return array(
			'before the value'                   => array( "\n\t<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->" ),
			'newline after the delimiter opener' => array( "<!--\nwp:paragraph --><p>One</p><!-- /wp:paragraph -->" ),
		);
	}

	/**
	 * @dataProvider data_values_without_inner_blocks
	 */
	public function test_value_without_inner_blocks_renders_the_fallback_inner_blocks( $value ) {
		$this->value = $value;
		$output      = $this->render_group();
		$this->assertStringContainsString( '>Default</p>', $output );
		$this->assertStringNotContainsString( 'One', $output );
	}

	public function data_values_without_inner_blocks() {
		return array(
			'no value'                => array( null ),
			'whitespace'              => array( " \n\t" ),
			'plain text'              => array( 'One' ),
			'markup opening a closer' => array( '<!-- /wp:paragraph --><!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->' ),
			'array'                   => array( array( '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->' ) ),
		);
	}

	public function test_empty_value_removes_inner_blocks() {
		$this->value = '';
		$output      = $this->render_group();
		$this->assertStringNotContainsString( '<p', $output );
		$this->assertStringContainsString( 'wp-block-group', $output );
	}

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

	public function test_empty_value_removes_inner_blocks_without_wrapper_markup() {
		$this->value = '';
		$output      = render_block( parse_blocks( '<!-- wp:group {"metadata":{"bindings":{"innerBlocks":{"source":"' . self::SOURCE . '"}}}} --><!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph --><!-- /wp:group -->' )[0] );
		$this->assertSame( '', $output );
	}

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

	public function test_render_block_filters_see_the_markup_around_the_supplied_inner_blocks() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$seen        = null;
		$inspect     = static function ( $block_content, $parsed_block ) use ( &$seen ) {
			if ( 'core/group' === $parsed_block['blockName'] ) {
				$seen = $parsed_block['innerHTML'];
			}
			return $block_content;
		};
		add_filter( 'render_block', $inspect, 10, 2 );
		$this->render_group( null, '<p>Tail' );

		$this->assertSame( '<div class="wp-block-group"><p>Tail</p></div>', $seen );
	}

	public function test_value_does_not_become_an_attribute() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$block       = new WP_Block( parse_blocks( '<!-- wp:group {"metadata":{"bindings":{"innerBlocks":{"source":"' . self::SOURCE . '"}}}} --><div class="wp-block-group"></div><!-- /wp:group -->' )[0] );
		$block->render();
		$this->assertArrayNotHasKey( 'innerBlocks', $block->attributes );
	}

	public function test_default_pattern_overrides_binding_does_not_bind_inner_blocks() {
		$markup  = '<!-- wp:group {"metadata":{"name":"Free","bindings":{"__default":{"source":"core/pattern-overrides"}}}} --><div class="wp-block-group"><!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph --></div><!-- /wp:group -->';
		$context = array( 'pattern/overrides' => array( 'Free' => array( 'innerBlocks' => '<!-- wp:paragraph --><p>Override</p><!-- /wp:paragraph -->' ) ) );
		$values  = array();
		$capture = static function ( $value, $source_name, $source_args, $block_instance, $attribute_name ) use ( &$values ) {
			$values[ $attribute_name ] = $value;
			return $value;
		};
		add_filter( 'block_bindings_source_value', $capture, 5, 5 );
		$output = ( new WP_Block( parse_blocks( $markup )[0], $context ) )->render();
		remove_filter( 'block_bindings_source_value', $capture, 5 );

		$this->assertSame( $context['pattern/overrides']['Free']['innerBlocks'], $values['innerBlocks'] ?? null );
		$this->assertStringContainsString( '>Default</p>', $output );
		$this->assertStringNotContainsString( 'Override', $output );
	}

	public function test_value_is_sanitized() {
		$this->value = '<!-- wp:html --><script>alert(1)</script><iframe src="https://example.org"></iframe><svg><circle r="1"></circle></svg><p>Safe</p><!-- /wp:html -->';
		$output      = $this->render_group();
		$this->assertStringNotContainsString( '<script', $output );
		$this->assertStringNotContainsString( '<iframe', $output );
		$this->assertStringNotContainsString( '<svg', $output );
		$this->assertStringContainsString( '<p>Safe</p>', $output );
	}

	public function test_block_attributes_in_the_value_are_sanitized() {
		$this->value = '<!-- wp:paragraph {"className":"<img src=x onerror=alert(1)>"} --><p>Safe</p><!-- /wp:paragraph -->';
		$output      = $this->render_group();
		$this->assertStringNotContainsString( 'onerror', $output );
		$this->assertStringContainsString( '>Safe</p>', $output );
	}

	public function test_block_attributes_with_escaped_html_in_the_value_are_sanitized() {
		$this->value = '<!-- wp:paragraph {"className":"\u003cimg src=x onerror=alert(1)\u003e"} --><p>Safe</p><!-- /wp:paragraph -->';
		$attributes  = $this->render_group_and_get_supplied_attributes();
		$this->assertCount( 1, $attributes );
		$this->assertArrayHasKey( 'className', $attributes[0] );
		$this->assertStringNotContainsString( 'onerror', $attributes[0]['className'] );
	}

	public function test_bindings_to_the_same_source_inside_the_value_are_ignored() {
		$this->value = $this->bound_group_markup();
		$output      = $this->render_group();
		$this->assertStringContainsString( '>Nested own</p>', $output );
		$this->assertSame( 2, substr_count( $output, '<div class="wp-block-group">' ) );
	}

	public function test_sources_binding_each_other_render_once() {
		$this->register_source( 'test/other-inner-blocks', $this->bound_group_markup( array(), 'From other' ) );
		$this->value = $this->bound_group_markup( array(), 'From test', 'test/other-inner-blocks' );
		$output      = $this->render_group();
		$this->assertStringContainsString( '>From other</p>', $output );
		$this->assertStringNotContainsString( 'From test', $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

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

	public function test_bindings_to_another_source_inside_the_value_resolve() {
		$this->register_source( 'test/other-inner-blocks', '<!-- wp:paragraph --><p>From other</p><!-- /wp:paragraph -->' );
		$this->value = $this->bound_group_markup( array(), 'Nested own', 'test/other-inner-blocks' );
		$output      = $this->render_group();
		$this->assertStringContainsString( '>From other</p>', $output );
		$this->assertStringNotContainsString( 'Nested own', $output );
	}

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

	public function test_bindings_asking_for_the_same_value_with_other_arguments_stop_at_the_budget() {
		$this->supply_bindings_that_spend_the_budget();
		$output = $this->render_group();

		$this->assertSame( 101, substr_count( $output, '>Supplied</p>' ) );
		$this->assertStringContainsString( '>Nested own</p>', $output );
	}

	public function test_bindings_resolve_after_another_bound_block_spent_the_budget() {
		$this->supply_bindings_that_spend_the_budget();
		$this->render_group();

		$this->value_callback = null;
		$this->value          = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$this->assertStringContainsString( '>One</p>', $this->render_group() );
	}

	public function test_bindings_with_other_attributes_inside_the_value_resolve() {
		$this->value = '<!-- wp:group {"tagName":"section","metadata":{"bindings":{"innerBlocks":{"source":"' . self::SOURCE . '"}}}} --><section class="wp-block-group"><!-- wp:paragraph --><p>Nested own</p><!-- /wp:paragraph --></section><!-- /wp:group -->';
		$output      = $this->render_group();
		$this->assertSame( 2, substr_count( $output, '<section class="wp-block-group">' ) );
		$this->assertSame( 1, substr_count( $output, 'Nested own' ) );
	}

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

	public function test_sibling_bindings_each_resolve() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$group       = $this->bound_group_markup( array(), 'Default' );
		$output      = do_blocks( $group . $group );

		$this->assertSame( 2, $this->inner_blocks_calls );
		$this->assertSame( 2, substr_count( $output, '>One</p>' ) );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	public function test_bindings_resolve_again_after_supplied_inner_blocks_render() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$this->render_group();
		$this->assertStringContainsString( '>One</p>', $this->render_group() );
	}

	public function test_rendering_the_same_block_again_without_a_value_keeps_its_own_inner_blocks() {
		$block = new WP_Block( parse_blocks( $this->bound_group_markup( array(), 'Default' ) )[0] );

		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$this->assertStringContainsString( '>One</p>', $block->render() );

		$this->value = null;
		$output      = $block->render();
		$this->assertStringContainsString( '>Default</p>', $output );
		$this->assertStringNotContainsString( 'One', $output );

		$this->value = '<!-- wp:paragraph --><p>Two</p><!-- /wp:paragraph -->';
		$this->assertStringContainsString( '>Two</p>', $block->render() );
	}

	public function test_other_changes_to_the_parsed_block_during_the_render_are_kept() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$block       = new WP_Block( parse_blocks( $this->bound_group_markup( array(), 'Default' ) )[0] );
		$mark        = static function ( $block_content, $parsed_block, $instance ) {
			$instance->parsed_block['attrs']['marked'] = true;
			return $block_content;
		};
		add_filter( 'render_block', $mark, 10, 3 );
		$block->render();

		$this->assertTrue( $block->parsed_block['attrs']['marked'] );
		$this->assertStringContainsString( '>Default</p>', $block->parsed_block['innerBlocks'][0]['innerHTML'] );
	}

	public function test_blocks_that_stop_rendering_inside_a_bound_block_are_forgotten_with_it() {
		$this->register_throwing_block();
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
	 * Accepted, since no hook runs after a block throws.
	 */
	public function test_a_bound_block_that_stops_rendering_with_an_exception_keeps_its_own_inner_blocks_afterwards() {
		$this->register_throwing_block();
		$this->value = '<!-- wp:test/throws /-->';
		$stopped     = null;
		try {
			$this->render_group();
		} catch ( Exception $exception ) {
			$stopped = $exception->getMessage();
		}
		$this->assertSame( 'Stopped', $stopped );

		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$output      = $this->render_group();
		$this->assertStringContainsString( '>Default</p>', $output );
		$this->assertStringNotContainsString( '>One</p>', $output );
	}

	public function test_attribute_bindings_inside_the_value_are_kept() {
		$this->value = '<!-- wp:paragraph {"metadata":{"bindings":{"content":{"source":"' . self::SOURCE . '"}}}} --><p>One</p><!-- /wp:paragraph -->';
		$this->assertStringContainsString( '>Bound text</p>', $this->render_group() );
	}

	public function test_custom_css_in_the_value_is_removed() {
		$this->value = '<!-- wp:paragraph {"style":{"css":"color:red","color":{"text":"#00f"},":hover":{"css":"color:green"}}} --><p>Styled</p><!-- /wp:paragraph -->';
		$attributes  = $this->render_group_and_get_supplied_attributes();
		$this->assertSame( array( 'color' => array( 'text' => '#00f' ) ), $attributes[0]['style'] );
		$this->assertStringNotContainsString( 'wp-custom-css-', $this->render_group() );
	}

	public function test_nested_custom_css_in_the_value_is_removed() {
		$this->value = '<!-- wp:group --><div class="wp-block-group"><!-- wp:paragraph {"style":{"@mobile":{":hover":{"css":"color:red"}}}} --><p>Styled</p><!-- /wp:paragraph --></div><!-- /wp:group -->';
		$output      = $this->render_group();
		$this->assertStringNotContainsString( 'wp-custom-css-', $output );
		$this->assertStringContainsString( '>Styled</p>', $output );
	}

	public function test_value_goes_where_the_first_fallback_inner_block_was() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$default     = '<!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph -->';
		$output      = $this->render_group( null, $default . '<span>Between</span>' . $default . '<span>Tail</span>' );
		$this->assertStringContainsString( '>One</p><span>Between</span><span>Tail</span></div>', $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	public function test_value_preserves_static_markup_between_replaced_inner_blocks() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>Two</p><!-- /wp:paragraph -->';
		$output      = $this->render_group( null, '<!-- wp:paragraph --><p>Default one</p><!-- /wp:paragraph --><hr><!-- wp:paragraph --><p>Default two</p><!-- /wp:paragraph -->' );

		$this->assertStringContainsString( '>One</p><hr><p', $output );
		$this->assertStringContainsString( '>Two</p>', $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	public function test_value_goes_inside_the_inner_container_of_a_legacy_group() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$output      = $this->render_group( null, '<div class="wp-block-group__inner-container"><!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph --></div>' );
		$this->assertSame( 1, substr_count( $output, 'wp-block-group__inner-container' ) );
		$this->assertStringEndsWith( '>One</p></div></div>', $output );
	}

	/**
	 * @dataProvider data_groups_without_inner_blocks
	 */
	public function test_value_goes_before_the_last_closing_tag_of_a_group_without_inner_blocks( $group_html, $expected ) {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$output      = do_blocks( '<!-- wp:group {"metadata":{"bindings":{"innerBlocks":{"source":"' . self::SOURCE . '"}}}} -->' . $group_html . '<!-- /wp:group -->' );
		$this->assertStringContainsString( $expected, $output );
		$this->assertSame( 1, substr_count( $output, '>One</p>' ) );
	}

	public function data_groups_without_inner_blocks() {
		$one = '<p class="wp-block-paragraph">One</p>';
		return array(
			'empty'                                       => array( '<div class="wp-block-group"></div>', '">' . $one . '</div>' ),
			'legacy, with text after the inner container' => array( '<div class="wp-block-group"><div class="wp-block-group__inner-container"></div><p>Tail</p></div>', '<div class="wp-block-group__inner-container"></div><p>Tail</p>' . $one . '</div>' ),
			'followed by a comment with a closing tag'    => array( '<div class="wp-block-group"></div><!-- </p> -->', '">' . $one . '</div><!-- </p> -->' ),
			'with an unclosed element'                    => array( '<div class="wp-block-group"><p>Tail</div>', '<p>Tail</p>' . $one . '</div>' ),
			'after other markup'                          => array( '<span>Pre</span><div class="wp-block-group"></div>', '>Pre</span><div class="wp-block-group">' . $one . '</div>' ),
		);
	}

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
	 * @dataProvider data_markup_without_a_place_for_the_value
	 */
	public function test_value_is_skipped_without_a_place_for_it( $markup, $kept ) {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$output      = render_block(
			array(
				'blockName'    => 'core/group',
				'attrs'        => array( 'metadata' => array( 'bindings' => array( 'innerBlocks' => array( 'source' => self::SOURCE ) ) ) ),
				'innerBlocks'  => array(),
				'innerHTML'    => $markup,
				'innerContent' => array( $markup ),
			)
		);
		$this->assertStringContainsString( $kept, $output );
		$this->assertStringNotContainsString( 'One', $output );
	}

	public function data_markup_without_a_place_for_the_value() {
		return array(
			'no element'                           => array( 'Only text', 'Only text' ),
			'markup ending inside a comment'       => array( '<div class="wp-block-group"><!-- unclosed</div>', '<!-- unclosed</div>' ),
			'markup the HTML API does not support' => array( '<div class="wp-block-group"></div><table><div>Tail</div></table>', '<div>Tail</div></table>' ),
		);
	}

	/**
	 * @dataProvider data_other_block_types
	 */
	public function test_value_replaces_the_inner_blocks_of_other_block_types( $block_name ) {
		$this->register_blocks_with_inner_blocks_bindings( 'test/host' );
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$output      = do_blocks( '<!-- wp:' . $block_name . ' {"metadata":{"bindings":{"innerBlocks":{"source":"' . self::SOURCE . '"}}}} --><div><!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph --></div><!-- /wp:' . $block_name . ' -->' );

		$this->assertStringContainsString( '>One</p></div>', $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	public function data_other_block_types() {
		return array(
			'Column'                                => array( 'column' ),
			'a block that adds innerBlocks support' => array( 'test/host' ),
		);
	}

	public function test_html_outside_blocks_in_the_value_renders() {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph --><h2>Two</h2>';
		$output      = $this->render_group();
		$this->assertStringContainsString( '<h2>Two</h2>', $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

	public function test_binding_of_another_block_type_with_the_same_source_call_inside_the_value_resolves() {
		$this->register_blocks_with_inner_blocks_bindings( 'test/host-a', 'test/host-b' );
		$this->value_callback = static function ( $source_args, $block_instance ) {
			if ( 'test/host-b' === $block_instance->name ) {
				return '<!-- wp:paragraph --><p>From B</p><!-- /wp:paragraph -->';
			}
			return '<!-- wp:test/host-b {"metadata":{"bindings":{"innerBlocks":{"source":"' . self::SOURCE . '"}}}} --><div class="wp-block-test-host-b"><!-- wp:paragraph --><p>Nested own</p><!-- /wp:paragraph --></div><!-- /wp:test/host-b -->';
		};
		$output               = do_blocks( '<!-- wp:test/host-a {"metadata":{"bindings":{"innerBlocks":{"source":"' . self::SOURCE . '"}}}} --><div class="wp-block-test-host-a"><!-- wp:paragraph --><p>Default</p><!-- /wp:paragraph --></div><!-- /wp:test/host-a -->' );

		$this->assertStringContainsString( '>From B</p>', $output );
		$this->assertStringNotContainsString( 'Nested own', $output );
		$this->assertStringNotContainsString( 'Default', $output );
	}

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

	public function test_editor_does_not_offer_inner_blocks_bindings() {
		$settings = get_block_editor_settings( array(), new WP_Block_Editor_Context() );
		$this->assertArrayNotHasKey( 'core/group', $settings['__experimentalBlockBindingsSupportedAttributes'] );
		$this->assertArrayNotHasKey( 'core/column', $settings['__experimentalBlockBindingsSupportedAttributes'] );
		$this->assertSame( array( 'content' ), $settings['__experimentalBlockBindingsSupportedAttributes']['core/paragraph'] );
	}

	public function test_editor_keeps_the_other_attributes_of_the_group_block() {
		$add_tag_name = static function ( $supported_attributes, $block_type ) {
			if ( 'core/group' === $block_type ) {
				$supported_attributes[] = 'tagName';
			}
			return $supported_attributes;
		};
		add_filter( 'block_bindings_supported_attributes', $add_tag_name, 10, 2 );
		$settings = get_block_editor_settings( array(), new WP_Block_Editor_Context() );

		$this->assertSame( array( 'tagName' ), $settings['__experimentalBlockBindingsSupportedAttributes']['core/group'] );
	}

	public function test_editor_offers_inner_blocks_bindings_that_other_blocks_add() {
		$this->register_blocks_with_inner_blocks_bindings( 'test/host' );
		$settings = get_block_editor_settings( array(), new WP_Block_Editor_Context() );

		$this->assertSame( array( 'innerBlocks' ), $settings['__experimentalBlockBindingsSupportedAttributes']['test/host'] );
	}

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
	 * @dataProvider data_render_block_hooks
	 */
	public function test_bindings_inside_render_block_filter_with_the_default_priority_are_ignored( $hook ) {
		$this->value = '<!-- wp:paragraph --><p>One</p><!-- /wp:paragraph -->';
		$filter      = function ( $block_content, $parsed_block ) use ( &$filter, $hook ) {
			if ( 'core/group' === $parsed_block['blockName'] ) {
				remove_filter( $hook, $filter, 10 );
				$block_content .= do_blocks( $this->bound_group_markup( array(), 'Filter own' ) );
			}
			return $block_content;
		};
		add_filter( $hook, $filter, 10, 2 );
		$output = $this->render_group();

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

	public function test_inner_blocks_support_is_not_duplicated() {
		$add_early = static function ( $supported_attributes, $block_type ) {
			if ( 'core/group' === $block_type ) {
				$supported_attributes[] = 'innerBlocks';
			}
			return $supported_attributes;
		};
		add_filter( 'block_bindings_supported_attributes', $add_early, 5, 2 );
		$supported = get_block_bindings_supported_attributes( 'core/group' );
		remove_filter( 'block_bindings_supported_attributes', $add_early, 5 );

		$this->assertSame( array( 'innerBlocks' ), $supported );
	}
}
