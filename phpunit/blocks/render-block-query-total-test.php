<?php
/**
 * Tests for the Query Total block rendering.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests for the Query Total block.
 *
 * @group blocks
 */
class Tests_Blocks_RenderQueryTotalBlock extends WP_UnitTestCase {

	/**
	 * Result counts should use the site's number format.
	 *
	 * @covers ::render_block_core_query_total
	 *
	 * @dataProvider data_counts_are_formatted
	 *
	 * @param string $display_type Value of the displayType attribute.
	 * @param string $expected     Expected text.
	 */
	public function test_counts_are_formatted( $display_type, $expected ) {
		add_filter(
			'found_posts',
			static function () {
				return 12345;
			}
		);
		self::factory()->post->create();

		$block = new WP_Block(
			array(
				'blockName' => 'core/query-total',
				'attrs'     => array( 'displayType' => $display_type ),
			),
			array(
				'query' => array(
					'inherit'  => false,
					'perPage'  => 10,
					'postType' => 'post',
				),
			)
		);

		$rendered_output = gutenberg_render_block_core_query_total( array( 'displayType' => $display_type ), '', $block );

		$this->assertStringContainsString( $expected, $rendered_output );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_counts_are_formatted() {
		return array(
			'total results' => array( 'total-results', '12,345 results found' ),
			'range display' => array( 'range-display', 'Displaying 1 – 10 of 12,345' ),
		);
	}
}
