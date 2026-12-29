<?php
/**
 * Categories block rendering tests.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests for the Categories block.
 *
 * @group blocks
 */
class Tests_Blocks_Render_Categories extends WP_UnitTestCase {

	/**
	 * @covers ::gutenberg_render_block_core_categories
	 */
	public function test_invalid_taxonomy_returns_empty_string() {
		$attributes = array(
			'taxonomy' => 'nonexistent-taxonomy',
		);
		$block      = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => $attributes,
			)
		);

		$output = $block->render();

		$this->assertSame( '', $output );
	}

	/**
	 * @covers ::gutenberg_render_block_core_categories
	 */
	public function test_valid_taxonomy_renders_list_markup() {
		$category_id = self::factory()->category->create(
			array(
				'name' => 'Categories block test term',
				'slug' => 'categories-block-test-term',
			)
		);

		self::factory()->post->create(
			array(
				'post_status'   => 'publish',
				'post_category' => array( $category_id ),
			)
		);

		$block = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => array(
					'taxonomy'          => 'category',
					'displayAsDropdown' => false,
				),
			)
		);

		$output = $block->render();

		$this->assertStringContainsString( 'wp-block-categories-list', $output );
		$this->assertStringContainsString( 'Categories block test term', $output );
	}

	/**
	 * @covers ::gutenberg_render_block_core_categories
	 *
	 * @dataProvider data_nav_tag_name
	 *
	 * @param bool   $display_as_dropdown Whether the terms are shown in a dropdown.
	 * @param string $block_tag           The tag of the block inside the `<nav>` element.
	 */
	public function test_nav_tag_name_wraps_the_block_in_a_labelled_nav( $display_as_dropdown, $block_tag ) {
		$category_id = self::factory()->category->create();
		self::factory()->post->create( array( 'post_category' => array( $category_id ) ) );

		$block = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => array(
					'displayAsDropdown' => $display_as_dropdown,
					'tagName'           => 'nav',
				),
			)
		);

		$processor = new WP_HTML_Tag_Processor( $block->render() );

		$this->assertTrue( $processor->next_tag() );
		$this->assertSame( 'NAV', $processor->get_tag() );
		$this->assertSame( 'Categories', $processor->get_attribute( 'aria-label' ) );
		$this->assertTrue( $processor->has_class( 'wp-block-categories__nav' ) );
		$this->assertFalse( $processor->has_class( 'wp-block-categories' ) );
		$this->assertTrue( $processor->next_tag() );
		$this->assertSame( $block_tag, $processor->get_tag() );
		$this->assertTrue( $processor->has_class( 'wp-block-categories' ) );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_nav_tag_name() {
		return array(
			'list'     => array( false, 'UL' ),
			'dropdown' => array( true, 'DIV' ),
		);
	}

	/**
	 * @covers ::gutenberg_block_core_categories_wrap_in_nav
	 */
	public function test_nav_takes_the_alignment_and_block_margins() {
		$attributes = array(
			'align' => 'wide',
			'style' => array(
				'spacing' => array(
					'margin' => array(
						'top'  => '10px',
						'left' => '20px',
					),
				),
			),
		);

		$processor = new WP_HTML_Tag_Processor(
			gutenberg_block_core_categories_wrap_in_nav( '<ul class="alignwide kept"></ul>', $attributes, 'Test' )
		);

		$this->assertTrue( $processor->next_tag() );
		$this->assertTrue( $processor->has_class( 'alignwide' ) );
		$this->assertSame( 'margin-top:10px;', $processor->get_attribute( 'style' ) );
		$this->assertTrue( $processor->next_tag() );
		$this->assertFalse( $processor->has_class( 'alignwide' ) );
		$this->assertTrue( $processor->has_class( 'kept' ) );
	}

	/**
	 * @covers ::gutenberg_render_block_core_categories
	 */
	public function test_unsupported_tag_name_keeps_the_list_wrapper() {
		$block = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => array( 'tagName' => 'script' ),
			)
		);

		$processor = new WP_HTML_Tag_Processor( $block->render() );

		$this->assertTrue( $processor->next_tag() );
		$this->assertSame( 'UL', $processor->get_tag() );
		$this->assertNull( $processor->get_attribute( 'aria-label' ) );
	}
}
