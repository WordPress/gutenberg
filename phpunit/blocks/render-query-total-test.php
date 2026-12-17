<?php
/**
 * Tests for the Query Total block rendering.
 *
 * @package WordPress
 * @subpackage Blocks
 *
 * @group blocks
 */
class Tests_Blocks_Render_Query_Total extends WP_UnitTestCase {

	/**
	 * Creates 8 published posts.
	 *
	 * @param WP_UnitTest_Factory $factory Helper that lets us create fake data.
	 */
	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		$factory->post->create_many( 8 );
	}

	public function tear_down() {
		unset( $_GET['query-1-page'] );
		parent::tear_down();
	}

	/**
	 * Renders a Query Total block inside a custom query with 3 posts per page.
	 *
	 * @return string The rendered block.
	 */
	private function render_query_total() {
		$parsed = parse_blocks( '<!-- wp:query-total {"displayType":"range-display"} /-->' );
		$block  = new WP_Block(
			$parsed[0],
			array(
				'queryId' => 1,
				'query'   => array(
					'perPage'  => 3,
					'postType' => 'post',
					'inherit'  => false,
				),
			)
		);

		return $block->render();
	}

	public function test_renders_range_for_requested_page() {
		$_GET['query-1-page'] = '2';

		$this->assertStringContainsString( 'Displaying 4 – 6 of 8', $this->render_query_total() );
	}

	/**
	 * @dataProvider data_invalid_page_numbers
	 *
	 * @param string $page Page number in the URL.
	 */
	public function test_invalid_page_number_counts_from_first_page( $page ) {
		$_GET['query-1-page'] = $page;

		$this->assertStringContainsString( 'Displaying 1 – 3 of 8', $this->render_query_total() );
	}

	/**
	 * Data provider.
	 *
	 * @return array
	 */
	public function data_invalid_page_numbers() {
		return array(
			'zero'       => array( '0' ),
			'negative'   => array( '-2' ),
			'not number' => array( 'abc' ),
		);
	}
}
