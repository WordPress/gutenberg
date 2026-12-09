<?php
/**
 * Test the custom CSS block support.
 *
 * @package gutenberg
 */

class WP_Block_Supports_Custom_CSS_Test extends WP_UnitTestCase {
	/**
	 * @var string|null
	 */
	private $test_block_name;

	public function set_up() {
		parent::set_up();
		$this->test_block_name = null;

		global $wp_styles;
		$wp_styles = null;
	}

	public function tear_down() {
		if ( $this->test_block_name ) {
			unregister_block_type( $this->test_block_name );
		}
		$this->test_block_name = null;

		global $wp_styles;
		$wp_styles = null;

		// Rendering blocks with layout adds rules to the static Style Engine store.
		WP_Style_Engine_CSS_Rules_Store_Gutenberg::remove_all_stores();

		parent::tear_down();
	}

	/**
	 * Registers a new block for testing custom CSS support.
	 *
	 * @param string $block_name Name for the test block.
	 * @param array  $supports   Array defining block support configuration.
	 */
	private function register_custom_css_block_with_support( $block_name, $supports = array() ) {
		$this->test_block_name = $block_name;
		register_block_type(
			$this->test_block_name,
			array(
				'api_version' => 3,
				'attributes'  => array(
					'style' => array(
						'type' => 'object',
					),
				),
				'supports'    => $supports,
			)
		);
		$registry = WP_Block_Type_Registry::get_instance();

		return $registry->get_registered( $this->test_block_name );
	}

	/**
	 * Tests that custom CSS support adds class name when block has custom CSS.
	 *
	 * @covers ::gutenberg_render_custom_css_support_styles
	 */
	public function test_custom_css_support_adds_class_name_when_css_present() {
		$this->register_custom_css_block_with_support(
			'test/custom-css-block',
			array( 'customCSS' => true )
		);

		$parsed_block = array(
			'blockName' => 'test/custom-css-block',
			'attrs'     => array(
				'style' => array(
					'css' => 'color: red;',
				),
			),
		);

		$result = gutenberg_render_custom_css_support_styles( $parsed_block );

		$this->assertArrayHasKey( 'className', $result['attrs'], 'Block should have className added.' );
		$this->assertMatchesRegularExpression( '/wp-custom-css-/', $result['attrs']['className'], 'className should contain wp-custom-css- prefix.' );
	}

	/**
	 * Tests that custom CSS which produces no rules does not add a class name.
	 *
	 * @covers ::gutenberg_render_custom_css_support_styles
	 */
	public function test_custom_css_support_does_not_add_class_name_when_processing_produces_no_css() {
		$this->register_custom_css_block_with_support(
			'test/custom-css-empty-output',
			array( 'customCSS' => true )
		);

		$parsed_block = array(
			'blockName' => 'test/custom-css-empty-output',
			'attrs'     => array(
				'style' => array(
					'css' => '&',
				),
			),
		);

		$result = gutenberg_render_custom_css_support_styles( $parsed_block );

		$this->assertArrayNotHasKey( 'className', $result['attrs'] );
	}

	/**
	 * Tests that custom CSS support preserves existing className.
	 *
	 * @covers ::gutenberg_render_custom_css_support_styles
	 */
	public function test_custom_css_support_preserves_existing_class_name() {
		$this->register_custom_css_block_with_support(
			'test/custom-css-block-existing',
			array( 'customCSS' => true )
		);

		$parsed_block = array(
			'blockName' => 'test/custom-css-block-existing',
			'attrs'     => array(
				'className' => 'my-existing-class',
				'style'     => array(
					'css' => 'color: blue;',
				),
			),
		);

		$result = gutenberg_render_custom_css_support_styles( $parsed_block );

		$this->assertStringContainsString( 'my-existing-class', $result['attrs']['className'], 'Existing className should be preserved.' );
		$this->assertMatchesRegularExpression( '/wp-custom-css-/', $result['attrs']['className'], 'className should also contain wp-custom-css- prefix.' );
	}

	/**
	 * Tests that custom CSS support returns unchanged block when support is disabled.
	 *
	 * @covers ::gutenberg_render_custom_css_support_styles
	 */
	public function test_custom_css_support_returns_unchanged_when_support_disabled() {
		$this->register_custom_css_block_with_support(
			'test/custom-css-disabled',
			array( 'customCSS' => false )
		);

		$parsed_block = array(
			'blockName' => 'test/custom-css-disabled',
			'attrs'     => array(
				'style' => array(
					'css' => 'color: green;',
				),
			),
		);

		$result = gutenberg_render_custom_css_support_styles( $parsed_block );

		$this->assertArrayNotHasKey( 'className', $result['attrs'], 'Block should not have className added when support is disabled.' );
	}

	/**
	 * Tests that custom CSS support returns unchanged block when no CSS attribute present.
	 *
	 * @covers ::gutenberg_render_custom_css_support_styles
	 */
	public function test_custom_css_support_returns_unchanged_when_no_css() {
		$this->register_custom_css_block_with_support(
			'test/custom-css-no-css',
			array( 'customCSS' => true )
		);

		$parsed_block = array(
			'blockName' => 'test/custom-css-no-css',
			'attrs'     => array(
				'style' => array(
					'color' => 'red',
				),
			),
		);

		$result = gutenberg_render_custom_css_support_styles( $parsed_block );

		$this->assertArrayNotHasKey( 'className', $result['attrs'], 'Block should not have className added when no CSS attribute.' );
	}

	/**
	 * Tests that custom CSS support returns unchanged block when CSS is empty.
	 *
	 * @covers ::gutenberg_render_custom_css_support_styles
	 */
	public function test_custom_css_support_returns_unchanged_when_css_empty() {
		$this->register_custom_css_block_with_support(
			'test/custom-css-empty',
			array( 'customCSS' => true )
		);

		$parsed_block = array(
			'blockName' => 'test/custom-css-empty',
			'attrs'     => array(
				'style' => array(
					'css' => '',
				),
			),
		);

		$result = gutenberg_render_custom_css_support_styles( $parsed_block );

		$this->assertArrayNotHasKey( 'className', $result['attrs'], 'Block should not have className added when CSS is empty.' );
	}

	/**
	 * Tests that custom CSS support returns unchanged block when CSS is whitespace only.
	 *
	 * @covers ::gutenberg_render_custom_css_support_styles
	 */
	public function test_custom_css_support_returns_unchanged_when_css_whitespace_only() {
		$this->register_custom_css_block_with_support(
			'test/custom-css-whitespace',
			array( 'customCSS' => true )
		);

		$parsed_block = array(
			'blockName' => 'test/custom-css-whitespace',
			'attrs'     => array(
				'style' => array(
					'css' => '   ',
				),
			),
		);

		$result = gutenberg_render_custom_css_support_styles( $parsed_block );

		$this->assertArrayNotHasKey( 'className', $result['attrs'], 'Block should not have className added when CSS is whitespace only.' );
	}

	/**
	 * Tests that custom CSS support returns unchanged block when style attribute is missing.
	 *
	 * @covers ::gutenberg_render_custom_css_support_styles
	 */
	public function test_custom_css_support_returns_unchanged_when_no_style_attribute() {
		$this->register_custom_css_block_with_support(
			'test/custom-css-no-style',
			array( 'customCSS' => true )
		);

		$parsed_block = array(
			'blockName' => 'test/custom-css-no-style',
			'attrs'     => array(),
		);

		$result = gutenberg_render_custom_css_support_styles( $parsed_block );

		$this->assertArrayNotHasKey( 'className', $result['attrs'], 'Block should not have className added when no style attribute.' );
	}

	/**
	 * Tests that render_block filter adds custom CSS class to block content.
	 *
	 * @covers ::gutenberg_render_custom_css_class_name
	 */
	public function test_render_custom_css_class_name_adds_class_to_content() {
		$block_content = '<div class="wp-block-paragraph">Test content</div>';
		$block         = array(
			'blockName' => 'core/paragraph',
			'attrs'     => array(
				'className' => 'wp-custom-css-123abc',
			),
		);

		$result = gutenberg_render_custom_css_class_name( $block_content, $block );

		$this->assertStringContainsString( 'wp-custom-css-123abc', $result, 'Custom CSS class should be added to block content.' );
	}

	/**
	 * Tests that render_block filter preserves existing classes when adding custom CSS class.
	 *
	 * @covers ::gutenberg_render_custom_css_class_name
	 */
	public function test_render_custom_css_class_name_preserves_existing_classes() {
		$block_content = '<div class="existing-class another-class">Test content</div>';
		$block         = array(
			'blockName' => 'core/paragraph',
			'attrs'     => array(
				'className' => 'wp-custom-css-456def',
			),
		);

		$result = gutenberg_render_custom_css_class_name( $block_content, $block );

		$this->assertStringContainsString( 'existing-class', $result, 'Existing classes should be preserved.' );
		$this->assertStringContainsString( 'another-class', $result, 'All existing classes should be preserved.' );
		$this->assertStringContainsString( 'wp-custom-css-456def', $result, 'Custom CSS class should be added.' );
	}

	/**
	 * Tests that render_block filter returns unchanged content when no custom CSS class in attrs.
	 *
	 * @covers ::gutenberg_render_custom_css_class_name
	 */
	public function test_render_custom_css_class_name_returns_unchanged_when_no_custom_css_class() {
		$block_content = '<div class="wp-block-paragraph">Test content</div>';
		$block         = array(
			'blockName' => 'core/paragraph',
			'attrs'     => array(
				'className' => 'some-other-class',
			),
		);

		$result = gutenberg_render_custom_css_class_name( $block_content, $block );

		$this->assertSame( $block_content, $result, 'Block content should remain unchanged when no custom CSS class.' );
	}

	/**
	 * Tests that render_block filter returns unchanged content when className is empty.
	 *
	 * @covers ::gutenberg_render_custom_css_class_name
	 */
	public function test_render_custom_css_class_name_returns_unchanged_when_classname_empty() {
		$block_content = '<div class="wp-block-paragraph">Test content</div>';
		$block         = array(
			'blockName' => 'core/paragraph',
			'attrs'     => array(),
		);

		$result = gutenberg_render_custom_css_class_name( $block_content, $block );

		$this->assertSame( $block_content, $result, 'Block content should remain unchanged when className is empty.' );
	}

	/**
	 * Tests that render_block filter returns empty string when content is empty.
	 *
	 * @covers ::gutenberg_render_custom_css_class_name
	 */
	public function test_render_custom_css_class_name_returns_empty_when_content_empty() {
		$block_content = '';
		$block         = array(
			'blockName' => 'core/paragraph',
			'attrs'     => array(
				'className' => 'wp-custom-css-789ghi',
			),
		);

		$result = gutenberg_render_custom_css_class_name( $block_content, $block );

		$this->assertSame( '', $result, 'Result should be empty when block content is empty.' );
	}

	/**
	 * Tests that custom CSS class is extracted correctly when mixed with other classes.
	 *
	 * @covers ::gutenberg_render_custom_css_class_name
	 */
	public function test_render_custom_css_class_name_extracts_class_from_mixed_classnames() {
		$block_content = '<p>Test content</p>';
		$block         = array(
			'blockName' => 'core/paragraph',
			'attrs'     => array(
				'className' => 'my-class wp-custom-css-mixed123 another-class',
			),
		);

		$result = gutenberg_render_custom_css_class_name( $block_content, $block );

		$this->assertStringContainsString( 'wp-custom-css-mixed123', $result, 'Custom CSS class should be extracted and added.' );
	}

	/**
	 * Tests that custom CSS class surrounded by ASCII whitespace (other than space) is extracted.
	 *
	 * @covers ::gutenberg_render_custom_css_class_name
	 */
	public function test_render_custom_css_class_name_extracts_class_between_whitespace() {
		$block_content = '<div class="wp-block-paragraph">Test content</div>';
		$block         = array(
			'blockName' => 'core/paragraph',
			'attrs'     => array(
				'className' => "\twp-custom-css-123abc\t",
			),
		);

		$result = gutenberg_render_custom_css_class_name( $block_content, $block );

		$this->assertStringContainsString( 'wp-custom-css-123abc', $result, 'Custom CSS class should be extracted from between whitespace.' );
	}

	/**
	 * Tests that a class merely prefixed with wp-custom-css- (e.g. via a hyphen) is not treated as the custom CSS class.
	 *
	 * @covers ::gutenberg_render_custom_css_class_name
	 */
	public function test_render_custom_css_class_name_returns_unchanged_for_prefixed_class() {
		$block_content = '<div class="wp-block-paragraph">Test content</div>';
		$block         = array(
			'blockName' => 'core/paragraph',
			'attrs'     => array(
				'className' => 'my-wp-custom-css-456def',
			),
		);

		$result = gutenberg_render_custom_css_class_name( $block_content, $block );

		$this->assertSame( $block_content, $result, 'Block content should remain unchanged when wp-custom-css- only appears as a substring of another class.' );
	}

	/**
	 * Tests that custom CSS support is enabled by default.
	 *
	 * @covers ::gutenberg_render_custom_css_support_styles
	 */
	public function test_custom_css_support_enabled_by_default() {
		$this->register_custom_css_block_with_support(
			'test/custom-css-default',
			array() // No explicit customCSS support defined.
		);

		$parsed_block = array(
			'blockName' => 'test/custom-css-default',
			'attrs'     => array(
				'style' => array(
					'css' => 'font-weight: bold;',
				),
			),
		);

		$result = gutenberg_render_custom_css_support_styles( $parsed_block );

		$this->assertArrayHasKey( 'className', $result['attrs'], 'Block should have className added by default when customCSS support is not explicitly set.' );
	}

	/**
	 * Tests that custom CSS containing HTML opening tags is rejected.
	 *
	 * @covers ::gutenberg_render_custom_css_support_styles
	 */
	public function test_custom_css_rejects_html_opening_tags() {
		$this->register_custom_css_block_with_support(
			'test/custom-css-html-open',
			array( 'customCSS' => true )
		);

		$parsed_block = array(
			'blockName' => 'test/custom-css-html-open',
			'attrs'     => array(
				'style' => array(
					'css' => '<script>alert(1)</script>',
				),
			),
		);

		$result = gutenberg_render_custom_css_support_styles( $parsed_block );

		$this->assertArrayNotHasKey( 'className', $result['attrs'], 'Block should not have className added when CSS contains HTML opening tags.' );
	}

	/**
	 * Tests that custom CSS containing HTML closing tags is rejected.
	 *
	 * @covers ::gutenberg_render_custom_css_support_styles
	 */
	public function test_custom_css_rejects_html_closing_tags() {
		$this->register_custom_css_block_with_support(
			'test/custom-css-html-close',
			array( 'customCSS' => true )
		);

		$parsed_block = array(
			'blockName' => 'test/custom-css-html-close',
			'attrs'     => array(
				'style' => array(
					'css' => 'color: red;</style><script>alert(1)</script>',
				),
			),
		);

		$result = gutenberg_render_custom_css_support_styles( $parsed_block );

		$this->assertArrayNotHasKey( 'className', $result['attrs'], 'Block should not have className added when CSS contains HTML closing tags.' );
	}

	/**
	 * Tests that custom CSS is correctly scoped for style states.
	 *
	 * @covers ::gutenberg_process_custom_css_state_entries
	 */
	public function test_custom_css_processes_style_state_entries() {
		$entries = array(
			array(
				'css'         => 'color: red;',
				'pseudo'      => null,
				'media_query' => null,
			),
			array(
				'css'         => 'color: blue;',
				'pseudo'      => ':hover',
				'media_query' => null,
			),
			array(
				'css'         => 'color: green;',
				'pseudo'      => null,
				'media_query' => '@media (width <= 480px)',
			),
			array(
				'css'         => 'color: purple;',
				'pseudo'      => ':focus',
				'media_query' => '@media (width <= 480px)',
			),
		);

		$result = gutenberg_process_custom_css_state_entries( $entries, '.test-block' );

		$this->assertSame(
			':root :where(.test-block){color: red;}' .
			':root :where(.test-block:hover){color: blue;}' .
			'@media (width <= 480px){:root :where(.test-block){color: green;}}' .
			'@media (width <= 480px){:root :where(.test-block:focus){color: purple;}}',
			$result
		);
	}

	/**
	 * Tests that valid CSS state entries are processed when another state contains HTML.
	 *
	 * @covers ::gutenberg_process_custom_css_state_entries
	 */
	public function test_custom_css_processes_valid_state_entries_when_another_state_contains_html() {
		$valid_entry = array(
			'css'         => 'color: red;',
			'pseudo'      => null,
			'media_query' => null,
		);

		$entries = array(
			$valid_entry,
			array(
				'css'         => '<script>alert(1)</script>',
				'pseudo'      => ':hover',
				'media_query' => null,
			),
		);

		$result = gutenberg_process_custom_css_state_entries( $entries, '.test-block' );

		$this->assertStringContainsString( 'color: red', $result );
		$this->assertStringNotContainsString( '<script>', $result );
	}

	/**
	 * Tests that valid CSS without HTML markup is accepted.
	 *
	 * @covers ::gutenberg_render_custom_css_support_styles
	 */
	public function test_custom_css_accepts_valid_css() {
		$this->register_custom_css_block_with_support(
			'test/custom-css-valid',
			array( 'customCSS' => true )
		);

		$parsed_block = array(
			'blockName' => 'test/custom-css-valid',
			'attrs'     => array(
				'style' => array(
					'css' => 'color: red; background: url("image.png"); font-size: 16px;',
				),
			),
		);

		$result = gutenberg_render_custom_css_support_styles( $parsed_block );

		$this->assertArrayHasKey( 'className', $result['attrs'], 'Block should have className added for valid CSS.' );
	}

	/**
	 * Tests that style.css is stripped from a single block.
	 *
	 * @covers ::gutenberg_strip_custom_css_from_blocks
	 */
	public function test_strip_custom_css_removes_css_from_block() {
		$content = '<!-- wp:paragraph {"style":{"css":"color: red;"}} --><p>Hello</p><!-- /wp:paragraph -->';

		$result = wp_unslash( gutenberg_strip_custom_css_from_blocks( $content ) );
		$blocks = parse_blocks( $result );

		$this->assertArrayNotHasKey( 'css', $blocks[0]['attrs']['style'] ?? array(), 'style.css should be stripped from block attributes.' );
	}

	/**
	 * Tests that style.css is stripped from nested inner blocks.
	 *
	 * @covers ::gutenberg_strip_custom_css_from_blocks
	 */
	public function test_strip_custom_css_removes_css_from_inner_blocks() {
		$content = '<!-- wp:group --><div class="wp-block-group"><!-- wp:paragraph {"style":{"css":"color: red;"}} --><p>Hello</p><!-- /wp:paragraph --></div><!-- /wp:group -->';

		$result = wp_unslash( gutenberg_strip_custom_css_from_blocks( $content ) );
		$blocks = parse_blocks( $result );

		$inner_block = $blocks[0]['innerBlocks'][0];
		$this->assertArrayNotHasKey( 'css', $inner_block['attrs']['style'] ?? array(), 'style.css should be stripped from inner block attributes.' );
	}

	/**
	 * Tests that content without blocks is returned unchanged.
	 *
	 * @covers ::gutenberg_strip_custom_css_from_blocks
	 */
	public function test_strip_custom_css_returns_non_block_content_unchanged() {
		$content = '<p>This is plain HTML content with no blocks.</p>';

		$result = gutenberg_strip_custom_css_from_blocks( $content );

		$this->assertSame( $content, $result, 'Non-block content should be returned unchanged.' );
	}

	/**
	 * Tests that content without style.css attributes is returned unchanged.
	 *
	 * @covers ::gutenberg_strip_custom_css_from_blocks
	 */
	public function test_strip_custom_css_returns_unchanged_when_no_css_attributes() {
		$content = '<!-- wp:paragraph {"style":{"color":{"text":"#ff0000"}}} --><p class="has-text-color" style="color:#ff0000">Hello</p><!-- /wp:paragraph -->';

		$result = gutenberg_strip_custom_css_from_blocks( $content );

		$this->assertSame( $content, $result, 'Content without style.css attributes should be returned unchanged.' );
	}

	/**
	 * Tests that other style properties are preserved when css is stripped.
	 *
	 * @covers ::gutenberg_strip_custom_css_from_blocks
	 */
	public function test_strip_custom_css_preserves_other_style_properties() {
		$content = '<!-- wp:paragraph {"style":{"css":"color: red;","color":{"text":"#ff0000"}}} --><p>Hello</p><!-- /wp:paragraph -->';

		$result = wp_unslash( gutenberg_strip_custom_css_from_blocks( $content ) );
		$blocks = parse_blocks( $result );

		$this->assertArrayNotHasKey( 'css', $blocks[0]['attrs']['style'], 'style.css should be stripped.' );
		$this->assertSame( '#ff0000', $blocks[0]['attrs']['style']['color']['text'], 'Other style properties should be preserved.' );
	}

	/**
	 * Tests that empty style object is cleaned up after stripping css.
	 *
	 * @covers ::gutenberg_strip_custom_css_from_blocks
	 */
	public function test_strip_custom_css_cleans_up_empty_style_object() {
		$content = '<!-- wp:paragraph {"style":{"css":"color: red;"}} --><p>Hello</p><!-- /wp:paragraph -->';

		$result = wp_unslash( gutenberg_strip_custom_css_from_blocks( $content ) );
		$blocks = parse_blocks( $result );

		$this->assertArrayNotHasKey( 'style', $blocks[0]['attrs'], 'Empty style object should be cleaned up after stripping css.' );
	}

	/**
	 * Tests that slashed content is handled correctly.
	 *
	 * @covers ::gutenberg_strip_custom_css_from_blocks
	 */
	public function test_strip_custom_css_handles_slashed_content() {
		$content = '<!-- wp:paragraph {"style":{"css":"color: red;"}} --><p>Hello</p><!-- /wp:paragraph -->';
		$slashed = wp_slash( $content );

		$result = gutenberg_strip_custom_css_from_blocks( $slashed );
		$blocks = parse_blocks( wp_unslash( $result ) );

		$this->assertArrayNotHasKey( 'css', $blocks[0]['attrs']['style'] ?? array(), 'style.css should be stripped even from slashed content.' );
	}

	/**
	 * Returns the custom CSS class name found in a string of rendered markup.
	 *
	 * @param string $markup Rendered block markup.
	 * @return string|null The custom CSS class name, or null if there is none.
	 */
	private function get_custom_css_class_name_from_markup( $markup ) {
		return preg_match( '/\bwp-custom-css-[0-9a-f]+\b/', $markup, $matches ) ? $matches[0] : null;
	}

	/**
	 * Returns the custom CSS rules currently attached to the custom CSS stylesheet.
	 *
	 * @return string The inline custom CSS.
	 */
	private function get_enqueued_custom_css() {
		$after = wp_styles()->get_data( 'wp-block-custom-css', 'after' );

		return is_array( $after ) ? implode( "\n", $after ) : '';
	}

	/**
	 * Tests that the class name and stylesheet are still generated for blocks that
	 * are rendered without the `render_block_data` filter running.
	 *
	 * Direct `WP_Block::render()` calls skip `render_block_data` for the block
	 * itself, as when `core/navigation` renders a `wp_navigation` post's blocks.
	 *
	 * @covers ::gutenberg_render_custom_css_class_name
	 */
	public function test_render_custom_css_class_name_generates_class_when_render_block_data_skipped() {
		$this->register_custom_css_block_with_support(
			'test/custom-css-skipped-block-data',
			array( 'customCSS' => true )
		);

		$block = array(
			'blockName' => 'test/custom-css-skipped-block-data',
			'attrs'     => array(
				'style' => array(
					'css' => 'padding: 0;',
				),
			),
		);

		$result     = gutenberg_render_custom_css_class_name( '<li class="wp-block-navigation-item">Home</li>', $block );
		$class_name = $this->get_custom_css_class_name_from_markup( $result );

		$this->assertNotNull( $class_name, 'A custom CSS class should be added even though render_block_data did not run.' );
		$this->assertStringContainsString( 'has-custom-css', $result, 'The has-custom-css class should be added.' );
		$this->assertStringContainsString( 'wp-block-navigation-item', $result, 'Existing classes should be preserved.' );
		$this->assertStringContainsString(
			'.' . $class_name,
			$this->get_enqueued_custom_css(),
			'The custom CSS stylesheet should contain a rule for the generated class.'
		);
	}

	/**
	 * Tests that a block is not given a second class name when `render_block_data`
	 * has already generated one.
	 *
	 * @covers ::gutenberg_render_custom_css_class_name
	 */
	public function test_render_custom_css_class_name_does_not_regenerate_existing_class() {
		$this->register_custom_css_block_with_support(
			'test/custom-css-existing-class',
			array( 'customCSS' => true )
		);

		$parsed_block = array(
			'blockName' => 'test/custom-css-existing-class',
			'attrs'     => array(
				'style' => array(
					'css' => 'padding: 0;',
				),
			),
		);

		$filtered = gutenberg_render_custom_css_support_styles( $parsed_block );
		$result   = gutenberg_render_custom_css_class_name( '<p>Test content</p>', $filtered );

		$this->assertSame(
			1,
			preg_match_all( '/wp-custom-css-[0-9a-f]+/', $result ),
			'Only the class name generated by render_block_data should be added.'
		);
		$this->assertStringContainsString(
			$filtered['attrs']['className'],
			$result,
			'The class name generated by render_block_data should be the one added to the markup.'
		);
	}

	/**
	 * Tests that blocks inside a navigation menu get their custom CSS on the front end.
	 *
	 * @covers ::gutenberg_render_custom_css_class_name
	 */
	public function test_custom_css_is_rendered_for_blocks_inside_a_navigation_menu() {
		/*
		 * Custom CSS is stripped on save for users without the `edit_css` capability,
		 * which the default test user does not have. Hooks are restored on tear down.
		 */
		remove_filter( 'content_save_pre', 'gutenberg_strip_custom_css_from_blocks', 8 );
		remove_filter( 'content_save_pre', 'wp_strip_custom_css_from_blocks', 8 );

		$navigation_id = self::factory()->post->create(
			array(
				'post_type'    => 'wp_navigation',
				'post_title'   => 'Custom CSS Menu',
				'post_status'  => 'publish',
				'post_content' => '<!-- wp:navigation-link {"label":"Home","url":"/","kind":"custom","isTopLevelLink":true,"style":{"css":"padding: 0;"}} /-->',
			)
		);

		$rendered = do_blocks( '<!-- wp:navigation {"ref":' . $navigation_id . '} /-->' );

		$class_name = $this->get_custom_css_class_name_from_markup( $rendered );

		$this->assertNotNull( $class_name, 'The navigation link should be given a custom CSS class.' );
		$this->assertStringContainsString(
			'.' . $class_name,
			$this->get_enqueued_custom_css(),
			'The custom CSS stylesheet should contain a rule for the navigation link.'
		);
	}

	/**
	 * Tests that block custom CSS is printed after the block supports styles,
	 * so it can override layout styles of the same specificity.
	 *
	 * @see https://core.trac.wordpress.org/ticket/66846
	 *
	 * @covers ::gutenberg_enqueue_block_custom_css
	 * @covers ::gutenberg_print_block_custom_css_after_block_supports
	 *
	 * @dataProvider data_themes
	 *
	 * @param string $theme Theme to switch to.
	 */
	public function test_custom_css_is_printed_after_block_supports_styles( $theme ) {
		$printed_styles = $this->render_grid_group_with_custom_css_and_print_styles( $theme );

		$custom_css_position     = strpos( $printed_styles, 'wp-block-custom-css-inline-css' );
		$block_supports_position = strpos( $printed_styles, 'core-block-supports-inline-css' );

		$this->assertNotFalse( $custom_css_position, 'The block custom CSS should be printed.' );
		$this->assertNotFalse( $block_supports_position, 'The block supports styles should be printed.' );
		$this->assertGreaterThan(
			$block_supports_position,
			$custom_css_position,
			'The block custom CSS should be printed after the block supports styles.'
		);
	}

	/**
	 * Tests that block custom CSS can still be dequeued at the default
	 * `wp_enqueue_scripts` priority.
	 *
	 * @covers ::gutenberg_enqueue_block_custom_css
	 * @covers ::gutenberg_print_block_custom_css_after_block_supports
	 *
	 * @dataProvider data_themes
	 *
	 * @param string $theme Theme to switch to.
	 */
	public function test_custom_css_can_be_dequeued_at_default_priority( $theme ) {
		$dequeue = static function () {
			wp_dequeue_style( 'wp-block-custom-css' );
		};
		add_action( 'wp_enqueue_scripts', $dequeue );

		$printed_styles = $this->render_grid_group_with_custom_css_and_print_styles( $theme );

		remove_action( 'wp_enqueue_scripts', $dequeue );

		$this->assertStringContainsString( 'core-block-supports-inline-css', $printed_styles, 'The block supports styles should be printed.' );
		$this->assertStringNotContainsString( 'wp-block-custom-css-inline-css', $printed_styles, 'The dequeued block custom CSS should not be printed.' );
	}

	/**
	 * Renders a grid Group block with custom CSS the way the theme would, and
	 * returns the styles printed for it.
	 *
	 * @param string $theme Theme to switch to.
	 * @return string The printed styles.
	 */
	private function render_grid_group_with_custom_css_and_print_styles( $theme ) {
		switch_theme( $theme );

		$block_content = '<!-- wp:group {"style":{"css":"grid-template-columns: 60% 40%;"},"layout":{"type":"grid","columnCount":2}} --><div class="wp-block-group"></div><!-- /wp:group -->';

		if ( wp_is_block_theme() ) {
			// Block themes render the blocks before the styles are enqueued.
			do_blocks( $block_content );
			do_action( 'wp_enqueue_scripts' );
			return get_echo( 'wp_print_styles' );
		}

		// Classic themes render the blocks after the styles are enqueued.
		do_action( 'wp_enqueue_scripts' );
		do_blocks( $block_content );
		return get_echo( 'do_action', array( 'wp_footer' ) );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_themes() {
		return array(
			'block theme'   => array( 'block-theme' ),
			'classic theme' => array( 'default' ),
		);
	}
}
