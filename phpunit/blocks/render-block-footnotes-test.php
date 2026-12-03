<?php
/**
 * Tests for the core/footnotes block rendering.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Class for testing the core/footnotes block.
 *
 * @group blocks
 */
class Tests_Blocks_Render_Footnotes extends WP_UnitTestCase {

	/**
	 * Administrator user ID.
	 *
	 * @var int
	 */
	private static $admin_id;

	/**
	 * Creates an administrator, who can save footnotes meta without it being
	 * sanitized.
	 *
	 * @param WP_UnitTest_Factory $factory Helper that creates fake data.
	 */
	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		self::$admin_id = $factory->user->create( array( 'role' => 'administrator' ) );
		if ( is_multisite() ) {
			grant_super_admin( self::$admin_id );
		}
	}

	/**
	 * @dataProvider data_items_that_are_not_footnotes
	 * @covers ::gutenberg_render_block_core_footnotes
	 *
	 * @link https://github.com/WordPress/gutenberg/issues/86713
	 *
	 * @param string $footnotes The footnotes meta, as JSON.
	 */
	public function test_skips_items_that_are_not_footnotes( $footnotes ) {
		$post_id = $this->create_post_with_footnotes_meta( $footnotes );

		$this->assertSame( '', $this->render_footnotes_block( $post_id ) );
	}

	/**
	 * Data provider for test_skips_items_that_are_not_footnotes().
	 *
	 * @return array[]
	 */
	public function data_items_that_are_not_footnotes() {
		return array(
			'a string'                   => array( '["text"]' ),
			'null'                       => array( '[null]' ),
			'a number'                   => array( '[1]' ),
			'a footnote without an id'   => array( '[{"content":"No id"}]' ),
			'an id that is not a string' => array( '[{"id":["x"],"content":"x"}]' ),
			'an empty id'                => array( '[{"id":"","content":"x"}]' ),
		);
	}

	/**
	 * @covers ::gutenberg_render_block_core_footnotes
	 *
	 * @link https://github.com/WordPress/gutenberg/issues/86713
	 */
	public function test_numbers_footnotes_without_the_items_that_are_skipped() {
		$post_id = $this->create_post_with_footnotes_meta( '[null,{"id":"fn-a","content":"A note."}]' );

		$output = $this->render_footnotes_block( $post_id );

		$this->assertSame( 1, substr_count( $output, '<li' ) );
		$this->assertStringContainsString(
			'<li id="fn-a">A note. <a href="#fn-a-link" aria-label="Jump to footnote reference 1">',
			$output
		);
	}

	/**
	 * @covers ::gutenberg_render_block_core_footnotes
	 *
	 * @link https://github.com/WordPress/gutenberg/issues/86713
	 */
	public function test_renders_a_footnote_without_content() {
		$post_id = $this->create_post_with_footnotes_meta( '[{"id":"fn-a"}]' );

		$this->assertStringContainsString(
			'<li id="fn-a"> <a href="#fn-a-link"',
			$this->render_footnotes_block( $post_id )
		);
	}

	/**
	 * @dataProvider data_hidden_blocks
	 * @covers ::gutenberg_render_block_core_footnotes
	 *
	 * @param string $hidden_block Block markup that is omitted from the published content, with the marker of `fn-a`.
	 */
	public function test_omits_the_footnote_of_a_hidden_block( $hidden_block ) {
		$post_id = $this->create_post_with_footnotes_meta(
			'[{"id":"fn-a","content":"Hidden note."},{"id":"fn-b","content":"Visible note."}]',
			$hidden_block . $this->get_paragraph_with_footnote( 'fn-b', 2 )
		);

		$output = $this->render_footnotes_block( $post_id );

		$this->assertStringNotContainsString( 'Hidden note.', $output );
		$this->assertSame( 1, substr_count( $output, '<li' ) );
		// The saved marker of `fn-b` shows 2, so the list item keeps that number.
		$this->assertStringContainsString(
			'<li id="fn-b" value="2">Visible note. <a href="#fn-b-link" aria-label="Jump to footnote reference 2">',
			$output
		);
	}

	/**
	 * Data provider for test_omits_the_footnote_of_a_hidden_block().
	 *
	 * @return array[]
	 */
	public function data_hidden_blocks() {
		$hidden_paragraph = $this->get_paragraph_with_footnote( 'fn-a', 1, '{"metadata":{"blockVisibility":false}}' );

		return array(
			'a hidden paragraph'          => array( $hidden_paragraph ),
			'a paragraph in hidden group' => array(
				'<!-- wp:group {"metadata":{"blockVisibility":false}} --><div class="wp-block-group">'
				. $this->get_paragraph_with_footnote( 'fn-a', 1 )
				. '</div><!-- /wp:group -->',
			),
		);
	}

	/**
	 * @covers ::gutenberg_render_block_core_footnotes
	 */
	public function test_renders_nothing_when_every_footnote_is_hidden() {
		$post_id = $this->create_post_with_footnotes_meta(
			'[{"id":"fn-a","content":"Hidden note."}]',
			'<!-- wp:paragraph --><p>Public claim.</p><!-- /wp:paragraph -->'
			. $this->get_paragraph_with_footnote( 'fn-a', 1, '{"metadata":{"blockVisibility":false}}' )
		);

		$this->assertSame( '', $this->render_footnotes_block( $post_id ) );
	}

	/**
	 * A block hidden on some viewports is still in the HTML, and so is its
	 * marker.
	 *
	 * @covers ::gutenberg_render_block_core_footnotes
	 */
	public function test_keeps_the_footnote_of_a_block_hidden_on_some_viewports() {
		$post_id = $this->create_post_with_footnotes_meta(
			'[{"id":"fn-a","content":"A note."}]',
			$this->get_paragraph_with_footnote( 'fn-a', 1, '{"metadata":{"blockVisibility":{"viewport":{"mobile":false}}}}' )
		);

		$this->assertStringContainsString(
			'<li id="fn-a">A note. <a href="#fn-a-link"',
			$this->render_footnotes_block( $post_id )
		);
	}

	/**
	 * The block visibility support leaves the HTML of an unregistered block in
	 * place, so the marker inside it is on the page.
	 *
	 * @covers ::gutenberg_render_block_core_footnotes
	 */
	public function test_keeps_the_footnote_of_an_unregistered_hidden_block() {
		$post_id = $this->create_post_with_footnotes_meta(
			'[{"id":"fn-a","content":"A note."}]',
			'<!-- wp:test/unregistered-container {"metadata":{"blockVisibility":false}} --><div>'
			. $this->get_paragraph_with_footnote( 'fn-a', 1 )
			. '</div><!-- /wp:test/unregistered-container -->'
		);

		$this->assertStringContainsString(
			'<li id="fn-a">A note. <a href="#fn-a-link"',
			$this->render_footnotes_block( $post_id )
		);
	}

	/**
	 * A preview renders the autosave's content into the global post.
	 *
	 * @covers ::gutenberg_render_block_core_footnotes
	 */
	public function test_uses_the_content_of_the_global_post_in_a_preview() {
		$post_id = $this->create_post_with_footnotes_meta(
			'[{"id":"fn-a","content":"A note."}]',
			$this->get_paragraph_with_footnote( 'fn-a', 1, '{"metadata":{"blockVisibility":false}}' )
		);

		// The autosave shows the paragraph that the saved post hides.
		$preview               = get_post( $post_id );
		$preview->post_content = $this->get_paragraph_with_footnote( 'fn-a', 1 );
		$GLOBALS['post']       = $preview;

		$this->assertStringContainsString(
			'<li id="fn-a">A note. <a href="#fn-a-link"',
			$this->render_footnotes_block( $post_id )
		);
	}

	/**
	 * Returns the markup of a paragraph with a footnote marker.
	 *
	 * @param string $footnote_id The footnote ID.
	 * @param int    $number      The number the marker shows.
	 * @param string $attributes  The block attributes, as JSON.
	 * @return string The block markup.
	 */
	private function get_paragraph_with_footnote( $footnote_id, $number, $attributes = '' ) {
		return sprintf(
			'<!-- wp:paragraph %1$s--><p>Claim.<sup data-fn="%2$s" class="fn"><a href="#%2$s" id="%2$s-link">%3$d</a></sup></p><!-- /wp:paragraph -->',
			$attributes ? $attributes . ' ' : '',
			$footnote_id,
			$number
		);
	}

	/**
	 * Creates a post and saves the footnotes meta as given.
	 *
	 * @param string $footnotes The footnotes meta, as JSON.
	 * @param string $content   The post content.
	 * @return int The post ID.
	 */
	private function create_post_with_footnotes_meta( $footnotes, $content = '' ) {
		$post_id = self::factory()->post->create( array( 'post_content' => $content ) );

		// Without `unfiltered_html`, saving drops the items that aren't
		// footnotes, and the tests would pass for the wrong reason.
		wp_set_current_user( self::$admin_id );
		update_post_meta( $post_id, 'footnotes', wp_slash( $footnotes ) );
		wp_set_current_user( 0 );

		$this->assertSame(
			$footnotes,
			get_post_meta( $post_id, 'footnotes', true ),
			'The footnotes meta should be saved without changes.'
		);

		return $post_id;
	}

	/**
	 * Renders a Footnotes block for a post.
	 *
	 * @param int $post_id The post ID.
	 * @return string The rendered block.
	 */
	private function render_footnotes_block( $post_id ) {
		$block = new WP_Block(
			parse_blocks( '<!-- wp:footnotes /-->' )[0],
			array(
				'postId'   => $post_id,
				'postType' => 'post',
			)
		);

		return $block->render();
	}
}
