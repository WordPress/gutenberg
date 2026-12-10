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
	 */
	public function test_list_style_type_is_added_to_list_wrapper() {
		$block = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => array(
					'listStyleType' => 'square',
				),
			)
		);

		$p = new WP_HTML_Tag_Processor( $block->render() );
		$this->assertTrue( $p->next_tag( 'ul' ) );
		$this->assertStringContainsString( 'list-style-type:square', str_replace( ' ', '', (string) $p->get_attribute( 'style' ) ) );
	}

	/**
	 * @covers ::gutenberg_render_block_core_categories
	 */
	public function test_unknown_list_style_type_is_not_output() {
		$block = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => array(
					'listStyleType' => 'decimal; color: red',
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
	public function test_list_style_type_is_ignored_for_dropdown() {
		$block = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => array(
					'displayAsDropdown' => true,
					'listStyleType'     => 'square',
				),
			)
		);

		$this->assertStringNotContainsString( 'list-style-type', $block->render() );
	}
}
