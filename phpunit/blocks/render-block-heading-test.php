<?php
/**
 * Heading block rendering tests.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests for the Heading block.
 *
 * @group blocks
 */
class Render_Block_Heading_Test extends WP_UnitTestCase {


	/**
	 * @covers ::gutenberg_block_core_heading_render
	 * @dataProvider add_css_class_test_examples
	 */
	public function test_block_core_heading_render_appends_css_class_to_a_vanilla_element( $input, $expected_result ) {
		$actual = gutenberg_block_core_heading_render( array(), $input );
		$this->assertSame( $expected_result, $actual );
	}

	public function add_css_class_test_examples() {
		return array(
			'should add a class name to a vanilla h2 element' => array(
				'<h2>Hello World</h2>',
				'<h2 class="wp-block-heading">Hello World</h2>',
			),
			'should not add a class name to a header element' => array(
				'<header>Hello World</header>',
				'<header>Hello World</header>',
			),
			'should not add a class name to a span element' => array(
				'<span>Hello World</span>',
				'<span>Hello World</span>',
			),
			'should not add a class name to an invalid h7 element' => array(
				'<h7>Hello World</h7>',
				'<h7>Hello World</h7>',
			),
			'should add a class name even when the class attribute is already defined' => array(
				'<h2 class="is-align-right">Hello World</h2>',
				'<h2 class="is-align-right wp-block-heading">Hello World</h2>',
			),
			'should handle single quotes'                => array(
				"<h2 class='is-align-right'>Hello World</h2>",
				'<h2 class="is-align-right wp-block-heading">Hello World</h2>',
			),
			'should handle single quotes with double quotes inside' => array(
				"<h2 class='\" is-align-right'>Hello World</h2>",
				'<h2 class="&quot; is-align-right wp-block-heading">Hello World</h2>',
			),
			'should not add a class name even when it is already defined' => array(
				'<h2 class="is-align-right wp-block-heading">Hello World</h2>',
				'<h2 class="is-align-right wp-block-heading">Hello World</h2>',
			),
			'should add a class name even when there are other HTML attributes present' => array(
				'<h2 style="display: block">Hello World</h2>',
				'<h2 class="wp-block-heading" style="display: block">Hello World</h2>',
			),
			'should add a class name even when the class attribute is already defined and has many entries' => array(
				'<h2 class="is-align-right custom   classes">Hello World</h2>',
				'<h2 class="is-align-right custom   classes wp-block-heading">Hello World</h2>',
			),
			'should not add a class name to a nested h2' => array(
				'<h2 class="is-align-right custom classes"><h2>Hello World</h2></h2>',
				'<h2 class="is-align-right custom classes wp-block-heading"><h2>Hello World</h2></h2>',
			),
			'should not add a class name to a nested h2 when the parent has another attribute' => array(
				'<h2 style="display: block" class="is-align-right"><h2>Hello World</h2></h2>',
				'<h2 style="display: block" class="is-align-right wp-block-heading"><h2>Hello World</h2></h2>',
			),
			'should add a class name even when the class attribute is surrounded by other attributes' => array(
				'<h2 style="display: block" class="is-align-right" data-class="corner case!"><h2>Hello World</h2></h2>',
				'<h2 style="display: block" class="is-align-right wp-block-heading" data-class="corner case!"><h2>Hello World</h2></h2>',
			),
			'should add a class name without getting confused when there is a tricky data-class attribute present' => array(
				'<h2 data-class="corner case!" style="display: block" class="is-align-right"><h2>Hello World</h2></h2>',
				'<h2 data-class="corner case!" style="display: block" class="is-align-right wp-block-heading"><h2>Hello World</h2></h2>',
			),
		);
	}

	/**
	 * @covers ::gutenberg_block_core_heading_render
	 * @dataProvider empty_heading_examples
	 */
	public function test_block_core_heading_render_returns_nothing_for_an_empty_heading( $input ) {
		$this->assertSame( '', gutenberg_block_core_heading_render( array(), $input ) );
	}

	public function empty_heading_examples() {
		return array(
			'an empty heading'                          => array( '<h2 class="wp-block-heading"></h2>' ),
			'a heading with only whitespace'            => array( "<h3>  \n\t </h3>" ),
			'a heading with only a non-breaking space entity' => array( '<h2>&nbsp;</h2>' ),
			'a heading with only a non-breaking space character' => array( "<h2>\u{00A0}</h2>" ),
			'a heading with only a zero-width space'    => array( "<h2>\u{200B}</h2>" ),
			'a heading with only a line break'          => array( '<h2><br></h2>' ),
			'a heading with only empty formatting'      => array( '<h2><strong> </strong><a href="https://example.com"></a></h2>' ),
			'an empty heading with an anchor'           => array( '<h2 id="section" class="wp-block-heading"></h2>' ),
			'an empty heading surrounded by whitespace' => array( "\n<h2></h2>\n" ),
		);
	}

	/**
	 * @covers ::gutenberg_block_core_heading_render
	 * @dataProvider non_empty_heading_examples
	 */
	public function test_block_core_heading_render_keeps_a_heading_with_content( $input, $expected_result ) {
		$this->assertSame( $expected_result, gutenberg_block_core_heading_render( array(), $input ) );
	}

	public function non_empty_heading_examples() {
		return array(
			'a heading with text'           => array(
				'<h2>Hello World</h2>',
				'<h2 class="wp-block-heading">Hello World</h2>',
			),
			'a heading with the number 0'   => array(
				'<h2>0</h2>',
				'<h2 class="wp-block-heading">0</h2>',
			),
			'a heading with only an entity' => array(
				'<h2>&amp;</h2>',
				'<h2 class="wp-block-heading">&amp;</h2>',
			),
			'a heading with only an image'  => array(
				'<h2><img src="https://example.com/icon.png" alt="Icon"></h2>',
				'<h2 class="wp-block-heading"><img src="https://example.com/icon.png" alt="Icon"></h2>',
			),
			'a heading with only an SVG'    => array(
				'<h2><svg viewBox="0 0 1 1"></svg></h2>',
				'<h2 class="wp-block-heading"><svg viewBox="0 0 1 1"></svg></h2>',
			),
		);
	}

	/**
	 * Tests that a value supplied by Block Bindings is checked, not the saved
	 * content, which is usually empty for a bound heading.
	 *
	 * @covers ::gutenberg_block_core_heading_render
	 */
	public function test_block_core_heading_render_checks_the_bound_value() {
		$source_name = 'test/heading-value';
		register_block_bindings_source(
			$source_name,
			array(
				'label'              => 'Test heading value',
				'get_value_callback' => static function ( $source_args ) {
					return $source_args['value'];
				},
			)
		);

		$render = static function ( $value ) use ( $source_name ) {
			$markup = sprintf(
				'<!-- wp:heading {"metadata":{"bindings":{"content":{"source":"%1$s","args":{"value":"%2$s"}}}}} --><h2 class="wp-block-heading"></h2><!-- /wp:heading -->',
				$source_name,
				$value
			);
			$blocks = parse_blocks( $markup );
			return ( new WP_Block( $blocks[0] ) )->render();
		};

		try {
			$this->assertSame( '<h2 class="wp-block-heading">Bound title</h2>', $render( 'Bound title' ) );
			$this->assertSame( '', $render( '' ) );
		} finally {
			unregister_block_bindings_source( $source_name );
		}
	}
}
