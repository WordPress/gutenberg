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
	 * Creates a category with a published post, so the block has a term to list.
	 */
	private function create_category_with_post() {
		$category_id = self::factory()->category->create(
			array(
				'name' => 'Categories block list type term',
			)
		);

		self::factory()->post->create(
			array(
				'post_status'   => 'publish',
				'post_category' => array( $category_id ),
			)
		);
	}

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
	 */
	public function test_ordered_renders_ordered_list_with_numbering_style() {
		$this->create_category_with_post();

		$block = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => array(
					'ordered' => true,
					'type'    => 'upper-roman',
				),
			)
		);

		$p = new WP_HTML_Tag_Processor( $block->render() );
		$this->assertTrue( $p->next_tag(), 'The block should render a wrapper element.' );
		$this->assertSame( 'OL', $p->get_tag() );
		$this->assertStringContainsString( 'list-style-type:upper-roman', str_replace( ' ', '', (string) $p->get_attribute( 'style' ) ) );
	}

	/**
	 * @covers ::gutenberg_render_block_core_categories
	 */
	public function test_unordered_list_ignores_numbering_style() {
		$block = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => array(
					'type' => 'upper-roman',
				),
			)
		);

		$p = new WP_HTML_Tag_Processor( $block->render() );
		$this->assertTrue( $p->next_tag(), 'The block should render a wrapper element.' );
		$this->assertSame( 'UL', $p->get_tag() );
		$this->assertNull( $p->get_attribute( 'style' ) );
	}

	/**
	 * @covers ::gutenberg_render_block_core_categories
	 */
	public function test_decimal_numbering_style_is_not_output() {
		$this->create_category_with_post();

		$block = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => array(
					'ordered' => true,
					'type'    => 'decimal',
				),
			)
		);

		$output = $block->render();

		$this->assertStringContainsString( '<ol', $output );
		$this->assertStringNotContainsString( 'list-style-type', $output );
	}

	/**
	 * @covers ::gutenberg_render_block_core_categories
	 */
	public function test_unknown_numbering_style_is_not_output() {
		$this->create_category_with_post();

		$block = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => array(
					'ordered' => true,
					'type'    => 'lower-roman; color: red',
				),
			)
		);

		$output = $block->render();

		$this->assertStringNotContainsString( 'list-style-type', $output );
		$this->assertStringNotContainsString( 'color: red', $output );
	}

	/**
	 * @covers ::gutenberg_render_block_core_categories
	 */
	public function test_ordered_list_without_terms_stays_unordered() {
		$block = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => array(
					'ordered' => true,
					'type'    => 'upper-roman',
				),
			)
		);

		$p = new WP_HTML_Tag_Processor( $block->render() );
		$this->assertTrue( $p->next_tag(), 'The block should render a wrapper element.' );
		$this->assertSame( 'UL', $p->get_tag() );
		$this->assertNull( $p->get_attribute( 'style' ) );
		$this->assertTrue(
			$p->next_tag(
				array(
					'tag_name'   => 'li',
					'class_name' => 'cat-item-none',
				)
			),
			'The block should render the no terms message.'
		);
	}

	/**
	 * @covers ::gutenberg_render_block_core_categories
	 */
	public function test_ordered_is_ignored_for_dropdown() {
		$block = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => array(
					'displayAsDropdown' => true,
					'ordered'           => true,
					'type'              => 'upper-roman',
				),
			)
		);

		$output = $block->render();

		$this->assertStringNotContainsString( '<ol', $output );
		$this->assertStringNotContainsString( 'list-style-type', $output );
	}
}
