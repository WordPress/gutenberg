<?php
/**
 * Tests for the Query Title block.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests for the Query Title block.
 *
 * @group blocks
 * @covers ::gutenberg_render_block_core_query_title
 */
class Render_Block_Query_Title_Test extends WP_UnitTestCase {

	/**
	 * The term stays plain text inside its own bidirectional isolate.
	 */
	public function test_search_title_isolates_the_escaped_term() {
		$term = 'C++ & <example>';
		$this->go_to( '/?s=' . rawurlencode( $term ) );

		$html = do_blocks( '<!-- wp:query-title {"type":"search"} /-->' );
		$this->assertStringContainsString( '<bdi>C++ &amp; &lt;example&gt;</bdi>', $html );
	}

	/**
	 * Hiding the search term also omits its wrapping element.
	 */
	public function test_search_title_without_a_term_has_no_isolate() {
		$this->go_to( '/?s=C%2B%2B' );

		$html = do_blocks( '<!-- wp:query-title {"type":"search","showSearchTerm":false} /-->' );
		$this->assertStringNotContainsString( '<bdi>', $html );
		$this->assertStringNotContainsString( 'C++', $html );
	}
}
