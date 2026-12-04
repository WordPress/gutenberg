<?php
/**
 * Tests for the Term Count block rendering.
 *
 * @package WordPress
 * @subpackage Blocks
 *
 * @covers ::render_block_core_term_count
 *
 * @group blocks
 */
class Tests_Blocks_Render_Term_Count extends WP_UnitTestCase {

	/**
	 * Category used for the tests.
	 *
	 * @var int
	 */
	private static $category_id;

	/**
	 * Number format of the locale before each test.
	 *
	 * @var array
	 */
	private $original_number_format;

	/**
	 * Creates a category for the tests.
	 *
	 * @param WP_UnitTest_Factory $factory Test factory.
	 */
	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		self::$category_id = $factory->category->create( array( 'name' => 'Counted category' ) );
	}

	/**
	 * Removes the category created for the class.
	 */
	public static function wpTearDownAfterClass() {
		wp_delete_term( self::$category_id, 'category' );
	}

	/**
	 * Saves the locale number format, which some tests change.
	 */
	public function set_up() {
		parent::set_up();

		global $wp_locale;
		$this->original_number_format = $wp_locale->number_format;
	}

	/**
	 * Restores the locale number format.
	 */
	public function tear_down() {
		global $wp_locale;
		$wp_locale->number_format = $this->original_number_format;

		parent::tear_down();
	}

	/**
	 * Renders a Term Count block for the test category with the given count.
	 *
	 * @param int    $count        Count to give the term.
	 * @param string $bracket_type Bracket type attribute.
	 *
	 * @return string Rendered block HTML.
	 */
	private function render_term_count( $count, $bracket_type = 'none' ) {
		$term        = get_term( self::$category_id, 'category' );
		$term->count = $count;

		$block = new WP_Block(
			array(
				'blockName'    => 'core/term-count',
				'attrs'        => array( 'bracketType' => $bracket_type ),
				'innerBlocks'  => array(),
				'innerHTML'    => '',
				'innerContent' => array(),
			),
			array( 'termData' => $term )
		);

		return $block->render();
	}

	/**
	 * Tests that the count uses the thousands separator of the site's locale.
	 */
	public function test_should_format_the_count_with_a_thousands_separator() {
		$output = $this->render_term_count( 1234 );

		$this->assertStringContainsString( '>1,234</div>', $output );
	}

	/**
	 * Tests that the count follows the number format of the site's locale.
	 */
	public function test_should_format_the_count_for_the_site_locale() {
		global $wp_locale;
		$wp_locale->number_format['thousands_sep'] = '.';
		$wp_locale->number_format['decimal_point'] = ',';

		$output = $this->render_term_count( 1234 );

		$this->assertStringContainsString( '>1.234</div>', $output );
	}

	/**
	 * Tests that a thousands separator given as an HTML entity, as some
	 * translations do, is not escaped a second time.
	 */
	public function test_should_not_double_escape_an_entity_thousands_separator() {
		global $wp_locale;
		$wp_locale->number_format['thousands_sep'] = '&nbsp;';

		$output = $this->render_term_count( 1234 );

		$this->assertStringContainsString( '>1&nbsp;234</div>', $output );
	}

	/**
	 * Tests that each bracket type wraps the formatted count, escaped.
	 *
	 * @dataProvider data_bracket_types
	 *
	 * @param string $bracket_type Bracket type attribute.
	 * @param string $expected     Expected content of the block wrapper.
	 */
	public function test_should_wrap_the_formatted_count_in_brackets( $bracket_type, $expected ) {
		$output = $this->render_term_count( 1234, $bracket_type );

		$this->assertStringContainsString( '>' . $expected . '</div>', $output );
	}

	/**
	 * Data provider for bracket types.
	 *
	 * @return array[]
	 */
	public function data_bracket_types() {
		return array(
			'none'   => array( 'none', '1,234' ),
			'round'  => array( 'round', '(1,234)' ),
			'square' => array( 'square', '[1,234]' ),
			'curly'  => array( 'curly', '{1,234}' ),
			'angle'  => array( 'angle', '&lt;1,234&gt;' ),
		);
	}
}
