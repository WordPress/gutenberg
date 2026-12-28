<?php
/**
 * Tests for the Query Pagination blocks rendering.
 *
 * @package WordPress
 * @subpackage Blocks
 *
 * @group blocks
 */
class Tests_Blocks_RenderQueryPagination extends WP_UnitTestCase {

	public function set_up() {
		parent::set_up();

		self::factory()->post->create_many( 3 );
	}

	public function tear_down() {
		unset( $_GET['query-0-page'] );

		parent::tear_down();
	}

	/**
	 * Tests that the links of a custom query run the `paginate_links` filter, like the page numbers do.
	 *
	 * @dataProvider data_paginate_links_filter
	 *
	 * @param string $block_name The name of the pagination block.
	 * @param int    $page       The number of the page it should link to from page 2.
	 */
	public function test_custom_query_links_run_the_paginate_links_filter( $block_name, $page ) {
		$_GET['query-0-page'] = '2';

		add_filter(
			'paginate_links',
			static function ( $link ) {
				return add_query_arg( 'genre', 'jazz', $link );
			}
		);

		$content = do_blocks(
			'<!-- wp:query {"queryId":0,"query":{"perPage":1,"postType":"post","inherit":false}} -->' .
			"<div class=\"wp-block-query\"><!-- wp:query-pagination --><!-- wp:$block_name /--><!-- /wp:query-pagination --></div>" .
			'<!-- /wp:query -->'
		);

		$processor = new WP_HTML_Tag_Processor( $content );
		$this->assertTrue( $processor->next_tag( 'a' ), 'The block should render a link.' );

		$query_args = array();
		wp_parse_str( (string) wp_parse_url( $processor->get_attribute( 'href' ), PHP_URL_QUERY ), $query_args );
		$this->assertSame( (string) $page, $query_args['query-0-page'], 'The link should keep its page number.' );
		$this->assertArrayHasKey( 'genre', $query_args, 'The link should be filtered.' );
		$this->assertSame( 'jazz', $query_args['genre'] );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_paginate_links_filter() {
		return array(
			'next'     => array( 'query-pagination-next', 3 ),
			'previous' => array( 'query-pagination-previous', 1 ),
		);
	}
}
