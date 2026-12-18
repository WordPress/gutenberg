<?php
/**
 * Post Comments Link block rendering tests.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests for the Post Comments Link block.
 *
 * @group blocks
 */
class Tests_Blocks_Render_Post_Comments_Link extends WP_UnitTestCase {

	/**
	 * Renders the block for a post.
	 *
	 * @param int $post_id The post ID.
	 * @return string The rendered block.
	 */
	private function render_block_for_post( $post_id ) {
		$parsed_blocks = parse_blocks( '<!-- wp:post-comments-link /-->' );
		$block         = new WP_Block( $parsed_blocks[0], array( 'postId' => $post_id ) );
		return $block->render();
	}

	/**
	 * Creates a post with the given comment status and number of approved comments.
	 *
	 * @param string $comment_status The comment status, 'open' or 'closed'.
	 * @param int    $comments       The number of approved comments.
	 * @return int The post ID.
	 */
	private function create_post( $comment_status, $comments ) {
		$post_id = self::factory()->post->create( array( 'comment_status' => $comment_status ) );
		self::factory()->comment->create_post_comments( $post_id, $comments );
		return $post_id;
	}

	/**
	 * @covers ::render_block_core_post_comments_link
	 */
	public function test_renders_nothing_without_a_post() {
		$parsed_blocks = parse_blocks( '<!-- wp:post-comments-link /-->' );
		$block         = new WP_Block( $parsed_blocks[0] );

		$this->assertSame( '', $block->render() );
	}

	/**
	 * @covers ::render_block_core_post_comments_link
	 */
	public function test_renders_no_comments_link_when_comments_are_open() {
		$post_id = $this->create_post( 'open', 0 );

		$this->assertStringContainsString(
			'No comments',
			$this->render_block_for_post( $post_id )
		);
	}

	/**
	 * @covers ::render_block_core_post_comments_link
	 */
	public function test_renders_nothing_when_comments_are_closed_and_there_are_none() {
		$post_id = $this->create_post( 'closed', 0 );

		$this->assertSame( '', $this->render_block_for_post( $post_id ) );
	}

	/**
	 * @covers ::render_block_core_post_comments_link
	 */
	public function test_renders_the_comments_when_comments_are_closed() {
		$post_id = $this->create_post( 'closed', 2 );

		$this->assertStringContainsString(
			'2 comments',
			$this->render_block_for_post( $post_id )
		);
	}

	/**
	 * @covers ::render_block_core_post_comments_link
	 */
	public function test_quotes_the_link() {
		$post_id = $this->create_post( 'open', 1 );

		$this->assertStringContainsString(
			'<a href="' . esc_url( get_comments_link( $post_id ) ) . '">',
			$this->render_block_for_post( $post_id )
		);
	}
}
