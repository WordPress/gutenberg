<?php
/**
 * Tests for the `include` query property of the Query Loop block.
 *
 * @package gutenberg
 */

class Gutenberg_Query_Block_Include_Test extends WP_UnitTestCase {
	/**
	 * Builds the query vars for a Post Template block with the given query context.
	 *
	 * @param array $query Query block `query` attribute.
	 * @return array Query vars.
	 */
	private function build_query_vars( $query ) {
		$parsed_blocks = parse_blocks( '<!-- wp:post-template /-->' );
		$block         = new WP_Block( $parsed_blocks[0], array( 'query' => $query ) );

		return build_query_vars_from_query_block( $block, 1 );
	}

	public function test_include_is_mapped_to_post__in() {
		$query = $this->build_query_vars(
			array(
				'include' => array( 5, 2, 4 ),
				'orderBy' => 'include',
			)
		);

		$this->assertSame( array( 5, 2, 4 ), $query['post__in'] );
		$this->assertSame( 'post__in', $query['orderby'] );
		$this->assertSame( 1, $query['ignore_sticky_posts'] );
	}

	public function test_include_skips_excluded_posts() {
		$query = $this->build_query_vars(
			array(
				'include' => array( 5, 2, 4 ),
				'exclude' => array( 2 ),
			)
		);

		$this->assertSame( array( 5, 4 ), $query['post__in'] );
		$this->assertSame( 'date', $query['orderby'] );
	}
}
