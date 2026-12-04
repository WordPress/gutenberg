<?php

/**
 * Test the elements block support.
 *
 * @package gutenberg
 */

class WP_Block_Supports_Elements_Test extends WP_UnitTestCase {
	/**
	 * @var string|null
	 */
	private $test_block_name;

	public function set_up() {
		parent::set_up();
		$this->test_block_name = null;
	}

	public function tear_down() {
		WP_Style_Engine_CSS_Rules_Store_Gutenberg::remove_all_stores();
		unregister_block_type( $this->test_block_name );
		$this->test_block_name = null;
		parent::tear_down();
	}

	/**
	 * Registers a test block type with the provided color block supports.
	 *
	 * @param array $color_settings The color block support settings used for elements.
	 */
	public function register_block_with_color_settings( $color_settings ) {
		$this->test_block_name = 'test/element-block-supports';

		register_block_type(
			$this->test_block_name,
			array(
				'api_version' => 3,
				'attributes'  => array(
					'style' => array(
						'type' => 'object',
					),
				),
				'supports'    => array(
					'color' => $color_settings,
				),
			)
		);
	}

	/**
	 * Tests that elements block support applies the correct classname.
	 *
	 * @covers ::gutenberg_render_elements_support
	 *
	 * @dataProvider data_elements_block_support_class
	 *
	 * @param array  $color_settings  The color block support settings used for elements support.
	 * @param array  $elements_styles The elements styles within the block attributes.
	 * @param string $block_markup    Original block markup.
	 * @param string $expected_markup Resulting markup after application of elements block support.
	 */
	public function test_elements_block_support_class( $color_settings, $elements_styles, $block_markup, $expected_markup ) {
		$this->register_block_with_color_settings( $color_settings );

		$block = array(
			'blockName' => $this->test_block_name,
			'attrs'     => array(
				'style' => array(
					'elements' => $elements_styles,
				),
			),
		);

		/*
		 * To ensure a consistent elements class name it is generated within a
		 * `render_block_data` filter and stored in the `className` attribute.
		 * As a result the block data needs to be passed through the same
		 * function for this test.
		 */
		$filtered_block = gutenberg_render_elements_support_styles( $block );
		$actual         = gutenberg_render_elements_class_name( $block_markup, $filtered_block );

		$this->assertMatchesRegularExpression(
			$expected_markup,
			$actual,
			'Elements block wrapper markup should be correct'
		);
	}

	/**
	 * Tests that a non-string `className` attribute does not cause a fatal
	 * error and the block content is returned unmodified.
	 *
	 * Block attributes such as `className` are always expected to be strings,
	 * however invalid stored data can result in other types being present. The
	 * render filter should fail gracefully rather than passing an array to
	 * `preg_match()`.
	 *
	 * @covers ::gutenberg_render_elements_class_name
	 */
	public function test_elements_block_support_class_with_non_string_class_name() {
		$block = array(
			'blockName' => 'core/paragraph',
			'attrs'     => array(
				'className' => array( '0', '1' ),
			),
		);

		$block_content = "<p class=\"0 1\">Test</p>\n";

		$this->assertSame(
			$block_content,
			gutenberg_render_elements_class_name( $block_content, $block ),
			'Block content should be returned unchanged when className is not a string'
		);
	}

	/**
	 * Tests that a 'my-wp-elements-*' class name is skipped from processing.
	 *
	 * @covers ::gutenberg_render_elements_class_name
	 */
	public function test_elements_block_support_class_with_invalid_elements_prefix() {
		$block = array(
			'blockName' => 'core/paragraph',
			'attrs'     => array(
				'className' => 'my-wp-elements-foo',
			),
		);

		$block_content = "<p>Test</p>\n";

		$this->assertSame(
			$block_content,
			gutenberg_render_elements_class_name( $block_content, $block ),
			'Block content should be returned unchanged when className lacks a class with the expected prefix'
		);
	}

	/**
	 * Data provider.
	 *
	 * @return array
	 */
	public function data_elements_block_support_class() {
		$color_styles = array(
			'text'       => 'var:preset|color|vivid-red',
			'background' => '#fff',
		);

		// The `wp-elements-*` class suffix is an md5 hash on older WordPress and a
		// sequential id (via `wp_unique_prefixed_id()`) on newer cores, so the
		// patterns below accept either form to stay green across supported versions.
		return array(
			'button element styles with serialization skipped' => array(
				'color_settings'  => array(
					'button'                          => true,
					'__experimentalSkipSerialization' => true,
				),
				'elements_styles' => array(
					'button' => array( 'color' => $color_styles ),
				),
				'block_markup'    => '<p>Hello <a href="http://www.wordpress.org/">WordPress</a>!</p>',
				'expected_markup' => '/^<p>Hello <a href="http:\/\/www.wordpress.org\/">WordPress<\/a>!<\/p>$/',
			),
			'link element styles with serialization skipped' => array(
				'color_settings'  => array(
					'link'                            => true,
					'__experimentalSkipSerialization' => true,
				),
				'elements_styles' => array(
					'link' => array( 'color' => $color_styles ),
				),
				'block_markup'    => '<p>Hello <a href="http://www.wordpress.org/">WordPress</a>!</p>',
				'expected_markup' => '/^<p>Hello <a href="http:\/\/www.wordpress.org\/">WordPress<\/a>!<\/p>$/',
			),
			'heading element styles with serialization skipped' => array(
				'color_settings'  => array(
					'heading'                         => true,
					'__experimentalSkipSerialization' => true,
				),
				'elements_styles' => array(
					'heading' => array( 'color' => $color_styles ),
				),
				'block_markup'    => '<p>Hello <a href="http://www.wordpress.org/">WordPress</a>!</p>',
				'expected_markup' => '/^<p>Hello <a href="http:\/\/www.wordpress.org\/">WordPress<\/a>!<\/p>$/',
			),
			'button element styles apply class to wrapper' => array(
				'color_settings'  => array( 'button' => true ),
				'elements_styles' => array(
					'button' => array( 'color' => $color_styles ),
				),
				'block_markup'    => '<p>Hello <a href="http://www.wordpress.org/">WordPress</a>!</p>',
				'expected_markup' => '/^<p class="wp-elements-(?:[a-f0-9]{32}|[0-9]+)">Hello <a href="http:\/\/www.wordpress.org\/">WordPress<\/a>!<\/p>$/',
			),
			'link element styles apply class to wrapper'   => array(
				'color_settings'  => array( 'link' => true ),
				'elements_styles' => array(
					'link' => array( 'color' => $color_styles ),
				),
				'block_markup'    => '<p>Hello <a href="http://www.wordpress.org/">WordPress</a>!</p>',
				'expected_markup' => '/^<p class="wp-elements-(?:[a-f0-9]{32}|[0-9]+)">Hello <a href="http:\/\/www.wordpress.org\/">WordPress<\/a>!<\/p>$/',
			),
			'heading element styles apply class to wrapper' => array(
				'color_settings'  => array( 'heading' => true ),
				'elements_styles' => array(
					'heading' => array( 'color' => $color_styles ),
				),
				'block_markup'    => '<p>Hello <a href="http://www.wordpress.org/">WordPress</a>!</p>',
				'expected_markup' => '/^<p class="wp-elements-(?:[a-f0-9]{32}|[0-9]+)">Hello <a href="http:\/\/www.wordpress.org\/">WordPress<\/a>!<\/p>$/',
			),
			'element styles apply class to wrapper when it has other classes' => array(
				'color_settings'  => array( 'link' => true ),
				'elements_styles' => array(
					'link' => array( 'color' => $color_styles ),
				),
				'block_markup'    => '<p class="has-dark-gray-background-color has-background">Hello <a href="http://www.wordpress.org/">WordPress</a>!</p>',
				'expected_markup' => '/^<p class="has-dark-gray-background-color has-background wp-elements-(?:[a-f0-9]{32}|[0-9]+)">Hello <a href="http:\/\/www.wordpress.org\/">WordPress<\/a>!<\/p>$/',
			),
			'element styles apply class to wrapper when it has other attributes' => array(
				'color_settings'  => array( 'link' => true ),
				'elements_styles' => array(
					'link' => array( 'color' => $color_styles ),
				),
				'block_markup'    => '<p id="anchor">Hello <a href="http://www.wordpress.org/">WordPress</a>!</p>',
				'expected_markup' => '/^<p class="wp-elements-(?:[a-f0-9]{32}|[0-9]+)" id="anchor">Hello <a href="http:\/\/www.wordpress.org\/">WordPress<\/a>!<\/p>$/',
			),
			'non color element styles alone apply class to wrapper' => array(
				'color_settings'  => array( 'link' => true ),
				'elements_styles' => array(
					'link' => array(
						'typography' => array(
							'textDecoration' => 'none',
						),
					),
				),
				'block_markup'    => '<p>Hello <a href="http://www.wordpress.org/">WordPress</a>!</p>',
				'expected_markup' => '/^<p class="wp-elements-(?:[a-f0-9]{32}|[0-9]+)">Hello <a href="http:\/\/www.wordpress.org\/">WordPress<\/a>!<\/p>$/',
			),
			'caption element styles apply class to wrapper' => array(
				'color_settings'  => array( 'caption' => true ),
				'elements_styles' => array(
					'caption' => array( 'color' => $color_styles ),
				),
				'block_markup'    => '<figure class="wp-block-image"><img src="test.jpg" /><figcaption>Caption</figcaption></figure>',
				'expected_markup' => '/^<figure class="wp-block-image wp-elements-(?:[a-f0-9]{32}|[0-9]+)"><img src="test.jpg" \/><figcaption>Caption<\/figcaption><\/figure>$/',
			),
		);
	}

	/**
	 * Tests that elements block support generates appropriate styles.
	 *
	 * @covers ::gutenberg_render_elements_support_styles
	 *
	 * @dataProvider data_elements_block_support_styles
	 *
	 * @param mixed  $color_settings  The color block support settings used for elements support.
	 * @param mixed  $elements_styles The elements styles within the block attributes.
	 * @param string $expected_styles Expected styles enqueued by the style engine.
	 */
	public function test_elements_block_support_styles( $color_settings, $elements_styles, $expected_styles ) {
		$this->register_block_with_color_settings( $color_settings );

		$block = array(
			'blockName' => $this->test_block_name,
			'attrs'     => array(
				'style' => array(
					'elements' => $elements_styles,
				),
			),
		);

		gutenberg_render_elements_support_styles( $block );
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertMatchesRegularExpression(
			$expected_styles,
			$actual_stylesheet,
			'Elements style rules output should be correct'
		);
	}

	/**
	 * Data provider.
	 *
	 * @return array
	 */
	public function data_elements_block_support_styles() {
		$color_styles    = array(
			'text'       => 'var:preset|color|vivid-red',
			'background' => '#fff',
		);
		$color_css_rules = preg_quote( '{color:var(--wp--preset--color--vivid-red);background-color:#fff;}' );

		// The `wp-elements-*` class suffix is an md5 hash on older WordPress and a
		// sequential id (via `wp_unique_prefixed_id()`) on newer cores, so the
		// patterns below accept either form to stay green across supported versions.
		return array(
			'button element styles are not applied if serialization is skipped' => array(
				'color_settings'  => array(
					'button'                          => true,
					'__experimentalSkipSerialization' => true,
				),
				'elements_styles' => array(
					'button' => array( 'color' => $color_styles ),
				),
				'expected_styles' => '/^$/',
			),
			'link element styles are not applied if serialization is skipped' => array(
				'color_settings'  => array(
					'link'                            => true,
					'__experimentalSkipSerialization' => true,
				),
				'elements_styles' => array(
					'link' => array(
						'color'  => $color_styles,
						':hover' => array(
							'color' => $color_styles,
						),
					),
				),
				'expected_styles' => '/^$/',
			),
			'heading element styles are not applied if serialization is skipped' => array(
				'color_settings'  => array(
					'heading'                         => true,
					'__experimentalSkipSerialization' => true,
				),
				'elements_styles' => array(
					'heading' => array( 'color' => $color_styles ),
					'h1'      => array( 'color' => $color_styles ),
					'h2'      => array( 'color' => $color_styles ),
					'h3'      => array( 'color' => $color_styles ),
					'h4'      => array( 'color' => $color_styles ),
					'h5'      => array( 'color' => $color_styles ),
					'h6'      => array( 'color' => $color_styles ),
				),
				'expected_styles' => '/^$/',
			),
			'button element styles are applied'          => array(
				'color_settings'  => array( 'button' => true ),
				'elements_styles' => array(
					'button' => array( 'color' => $color_styles ),
				),
				'expected_styles' => '/^.wp-elements-(?:[a-f0-9]{32}|[0-9]+) .wp-element-button, .wp-elements-(?:[a-f0-9]{32}|[0-9]+) .wp-block-button__link' . $color_css_rules . '$/',
			),
			'button element styles with pseudo states are applied' => array(
				'color_settings'  => array( 'button' => true ),
				'elements_styles' => array(
					'button' => array(
						'color'          => $color_styles,
						':hover'         => array( 'color' => array( 'text' => '#111' ) ),
						':focus'         => array( 'color' => array( 'text' => '#222' ) ),
						':focus-visible' => array( 'color' => array( 'text' => '#444' ) ),
						':active'        => array( 'color' => array( 'text' => '#333' ) ),
					),
				),
				'expected_styles' => '/^.wp-elements-(?:[a-f0-9]{32}|[0-9]+) .wp-element-button, .wp-elements-(?:[a-f0-9]{32}|[0-9]+) .wp-block-button__link' . $color_css_rules .
					'.wp-elements-(?:[a-f0-9]{32}|[0-9]+) .wp-element-button:hover, .wp-elements-(?:[a-f0-9]{32}|[0-9]+) .wp-block-button__link:hover\{color:#111;\}' .
					'.wp-elements-(?:[a-f0-9]{32}|[0-9]+) .wp-element-button:focus, .wp-elements-(?:[a-f0-9]{32}|[0-9]+) .wp-block-button__link:focus\{color:#222;\}' .
					'.wp-elements-(?:[a-f0-9]{32}|[0-9]+) .wp-element-button:focus-visible, .wp-elements-(?:[a-f0-9]{32}|[0-9]+) .wp-block-button__link:focus-visible\{color:#444;\}' .
					'.wp-elements-(?:[a-f0-9]{32}|[0-9]+) .wp-element-button:active, .wp-elements-(?:[a-f0-9]{32}|[0-9]+) .wp-block-button__link:active\{color:#333;\}$/',
			),
			'link element styles with pseudo states are applied' => array(
				'color_settings'  => array( 'link' => true ),
				'elements_styles' => array(
					'link' => array(
						'color'          => $color_styles,
						':hover'         => array( 'color' => array( 'text' => '#111' ) ),
						':focus'         => array( 'color' => array( 'text' => '#222' ) ),
						':focus-visible' => array( 'color' => array( 'text' => '#444' ) ),
						':active'        => array( 'color' => array( 'text' => '#333' ) ),
					),
				),
				'expected_styles' => '/^.wp-elements-(?:[a-f0-9]{32}|[0-9]+) a:where\(:not\(.wp-element-button\)\)' . $color_css_rules .
					'.wp-elements-(?:[a-f0-9]{32}|[0-9]+) a:where\(:not\(.wp-element-button\)\):hover\{color:#111;\}' .
					'.wp-elements-(?:[a-f0-9]{32}|[0-9]+) a:where\(:not\(.wp-element-button\)\):focus\{color:#222;\}' .
					'.wp-elements-(?:[a-f0-9]{32}|[0-9]+) a:where\(:not\(.wp-element-button\)\):focus-visible\{color:#444;\}' .
					'.wp-elements-(?:[a-f0-9]{32}|[0-9]+) a:where\(:not\(.wp-element-button\)\):active\{color:#333;\}$/',
			),
			'caption element styles are applied'         => array(
				'color_settings'  => array( 'caption' => true ),
				'elements_styles' => array(
					'caption' => array( 'color' => $color_styles ),
				),
				'expected_styles' => '/^.wp-elements-(?:[a-f0-9]{32}|[0-9]+) figcaption, .wp-elements-(?:[a-f0-9]{32}|[0-9]+) .wp-element-caption' . $color_css_rules . '$/',
			),
			'non color element styles alone generate css rules' => array(
				'color_settings'  => array( 'link' => true ),
				'elements_styles' => array(
					'link' => array(
						'typography' => array(
							'textDecoration' => 'none',
						),
					),
				),
				'expected_styles' => '/^.wp-elements-(?:[a-f0-9]{32}|[0-9]+) a:where\(:not\(.wp-element-button\)\)\{text-decoration:none;\}$/',
			),
			'current parity: non color element styles are skipped when color serialization is skipped' => array(
				'color_settings'  => array(
					'link'                            => true,
					'__experimentalSkipSerialization' => true,
				),
				'elements_styles' => array(
					'link' => array(
						'typography' => array(
							'textDecoration' => 'none',
						),
					),
				),
				'expected_styles' => '/^$/',
			),
			'generic heading element styles are applied' => array(
				'color_settings'  => array( 'heading' => true ),
				'elements_styles' => array(
					'heading' => array( 'color' => $color_styles ),
				),
				'expected_styles' => '/^.wp-elements-(?:[a-f0-9]{32}|[0-9]+) h1, .wp-elements-(?:[a-f0-9]{32}|[0-9]+) h2, .wp-elements-(?:[a-f0-9]{32}|[0-9]+) h3, .wp-elements-(?:[a-f0-9]{32}|[0-9]+) h4, .wp-elements-(?:[a-f0-9]{32}|[0-9]+) h5, .wp-elements-(?:[a-f0-9]{32}|[0-9]+) h6' . $color_css_rules . '$/',
			),
			'individual heading element styles are applied' => array(
				'color_settings'  => array( 'heading' => true ),
				'elements_styles' => array(
					'h1' => array( 'color' => $color_styles ),
					'h2' => array( 'color' => $color_styles ),
					'h3' => array( 'color' => $color_styles ),
					'h4' => array( 'color' => $color_styles ),
					'h5' => array( 'color' => $color_styles ),
					'h6' => array( 'color' => $color_styles ),
				),
				'expected_styles' => '/^.wp-elements-(?:[a-f0-9]{32}|[0-9]+) h1' . $color_css_rules .
					'.wp-elements-(?:[a-f0-9]{32}|[0-9]+) h2' . $color_css_rules .
					'.wp-elements-(?:[a-f0-9]{32}|[0-9]+) h3' . $color_css_rules .
					'.wp-elements-(?:[a-f0-9]{32}|[0-9]+) h4' . $color_css_rules .
					'.wp-elements-(?:[a-f0-9]{32}|[0-9]+) h5' . $color_css_rules .
					'.wp-elements-(?:[a-f0-9]{32}|[0-9]+) h6' . $color_css_rules . '$/',
			),
			'non color styles on heading levels generate css rules' => array(
				'color_settings'  => array( 'heading' => true ),
				'elements_styles' => array(
					'h1' => array( 'typography' => array( 'fontSize' => '2rem' ) ),
					'h2' => array( 'typography' => array( 'fontSize' => '1.5rem' ) ),
					'h3' => array( 'typography' => array( 'fontSize' => '1.25rem' ) ),
					'h4' => array( 'typography' => array( 'fontSize' => '1.1rem' ) ),
					'h5' => array( 'typography' => array( 'fontSize' => '1rem' ) ),
					'h6' => array( 'typography' => array( 'fontSize' => '0.875rem' ) ),
				),
				'expected_styles' => '/^.wp-elements-(?:[a-f0-9]{32}|[0-9]+) h1\{font-size:2rem;\}' .
					'.wp-elements-(?:[a-f0-9]{32}|[0-9]+) h2\{font-size:1.5rem;\}' .
					'.wp-elements-(?:[a-f0-9]{32}|[0-9]+) h3\{font-size:1.25rem;\}' .
					'.wp-elements-(?:[a-f0-9]{32}|[0-9]+) h4\{font-size:1.1rem;\}' .
					'.wp-elements-(?:[a-f0-9]{32}|[0-9]+) h5\{font-size:1rem;\}' .
					'.wp-elements-(?:[a-f0-9]{32}|[0-9]+) h6\{font-size:0.875rem;\}$/',
			),
			'element transform styles are not applied'   => array(
				'color_settings'  => array(
					'button'  => true,
					'link'    => true,
					'heading' => true,
				),
				'elements_styles' => array(
					'button'  => array( 'transform' => array( 'rotate' => '10deg' ) ),
					'link'    => array(
						'color'     => $color_styles,
						'transform' => array( 'rotate' => '10deg' ),
						':hover'    => array( 'transform' => array( 'rotate' => '20deg' ) ),
					),
					'heading' => array( 'transform' => array( 'rotate' => '10deg' ) ),
					'h1'      => array( 'transform' => array( 'rotate' => '10deg' ) ),
					'h2'      => array( 'transform' => array( 'translate' => array( 'x' => '10px' ) ) ),
					'h3'      => array( 'transform' => array( 'scale' => 2 ) ),
				),
				'expected_styles' => '/^.wp-elements-(?:[a-f0-9]{32}|[0-9]+) a:where\(:not\(.wp-element-button\)\)' . $color_css_rules . '$/',
			),
		);
	}

	/**
	 * Tests gutenberg_has_element_styles() edge cases.
	 *
	 * @dataProvider data_has_element_styles
	 *
	 * @param mixed $styles   Element styles input.
	 * @param bool  $expected Expected result.
	 */
	public function test_has_element_styles( $styles, $expected ) {
		$this->assertSame( $expected, gutenberg_has_element_styles( $styles ) );
	}

	/**
	 * Data provider for test_has_element_styles.
	 *
	 * @return array
	 */
	public function data_has_element_styles() {
		return array(
			'empty array'         => array( array(), false ),
			'empty string'        => array( '', false ),
			'boolean false'       => array( false, false ),
			'null'                => array( null, false ),
			'string zero'         => array( '0', true ),
			'nested empty arrays' => array(
				array(
					'color'      => array( 'text' => '' ),
					'typography' => array(
						'fontSize'   => null,
						'lineHeight' => false,
					),
				),
				false,
			),
			'nested string zero'  => array(
				array(
					'spacing' => array( 'padding' => array( 'top' => '0' ) ),
				),
				true,
			),
		);
	}
}
