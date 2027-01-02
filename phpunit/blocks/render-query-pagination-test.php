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
		$_GET['query-0-page']   = '2';
		$original_uri           = $_SERVER['REQUEST_URI'];
		$_SERVER['REQUEST_URI'] = '/archive/?query-0-page=2&query-1-page=4';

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

		$_SERVER['REQUEST_URI'] = $original_uri;
		$processor              = new WP_HTML_Tag_Processor( $content );
		$this->assertTrue( $processor->next_tag( 'a' ), 'The block should render a link.' );

		$query_args = array();
		wp_parse_str( (string) wp_parse_url( $processor->get_attribute( 'href' ), PHP_URL_QUERY ), $query_args );
		$this->assertSame( (string) $page, $query_args['query-0-page'], 'The link should keep its page number.' );
		$this->assertSame( '/archive/', wp_parse_url( $processor->get_attribute( 'href' ), PHP_URL_PATH ) );
		$this->assertSame( '4', $query_args['query-1-page'] );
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

	/**
	 * All four links on page two should point to the page containing the Query Loop.
	 *
	 * @dataProvider data_permalink_structures
	 *
	 * @param string $structure Permalink structure.
	 */
	public function test_custom_query_links_in_rest_content( $structure ) {
		$this->set_permalink_structure( $structure );
		$page_id = self::factory()->post->create(
			array(
				'post_type'    => 'page',
				'post_status'  => 'publish',
				'post_content' => '<!-- wp:query {"queryId":0,"query":{"perPage":1,"postType":"post","inherit":false}} -->' .
					'<!-- wp:post-template --><!-- wp:post-title /--><!-- /wp:post-template -->' .
					'<!-- wp:query-pagination -->' .
					'<!-- wp:query-pagination-previous /--><!-- wp:query-pagination-numbers /--><!-- wp:query-pagination-next /-->' .
					'<!-- /wp:query-pagination --><!-- /wp:query -->',
			)
		);

		$_GET['query-0-page'] = '2';
		$original_uri         = $_SERVER['REQUEST_URI'];
		try {
			$_SERVER['REQUEST_URI'] = '/wp-json/wp/v2/pages/' . $page_id . '?query-0-page=2&context=view';
			$request                = new WP_REST_Request( 'GET', '/wp/v2/pages/' . $page_id );
			$request->set_query_params( $_GET );
			$response = rest_do_request( $request );
		} finally {
			$_SERVER['REQUEST_URI'] = $original_uri;
		}

		$this->assertSame( 200, $response->get_status() );
		$processor = new WP_HTML_Tag_Processor( $response->get_data()['content']['rendered'] );
		$links     = array();
		while ( $processor->next_tag( 'a' ) ) {
			$links[] = $processor->get_attribute( 'href' );
		}

		$first = add_query_arg( 'query-0-page', 1, get_permalink( $page_id ) );
		$last  = add_query_arg( 'query-0-page', 3, get_permalink( $page_id ) );
		$this->assertSame( array( $first, $first, $last, $last ), $links );
	}

	/**
	 * @return array[]
	 */
	public function data_permalink_structures() {
		return array(
			'plain'  => array( '' ),
			'pretty' => array( '/%postname%/' ),
		);
	}
}
