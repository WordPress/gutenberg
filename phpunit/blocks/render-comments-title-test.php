<?php
/**
 * Comments Title block rendering tests.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests for the Comments Title block.
 *
 * @group blocks
 */
class Tests_Blocks_RenderCommentsTitle extends WP_UnitTestCase {
	/**
	 * @var WP_Post
	 */
	protected static $post;

	public static function wpSetUpBeforeClass() {
		self::$post = self::factory()->post->create_and_get();
		self::factory()->comment->create(
			array(
				'comment_post_ID'  => self::$post->ID,
				'comment_approved' => '1',
			)
		);
		// Re-fetch so the post object carries the updated comment count.
		self::$post = get_post( self::$post->ID );
	}

	public static function wpTearDownAfterClass() {
		wp_delete_post( self::$post->ID, true );
	}

	/**
	 * Renders the block for the test post with the given attributes.
	 *
	 * @param array $attributes Block attributes.
	 * @return string Rendered markup.
	 */
	private function render( $attributes ) {
		$GLOBALS['post'] = self::$post;
		setup_postdata( self::$post );

		$rendered = gutenberg_render_block_core_comments_title( $attributes );

		wp_reset_postdata();
		return $rendered;
	}

	/**
	 * @covers ::render_block_core_comments_title
	 *
	 * @dataProvider data_heading_tag
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $tag        Expected tag name.
	 */
	public function test_renders_valid_heading_tag( $attributes, $tag ) {
		$this->assertStringStartsWith( "<$tag ", $this->render( $attributes ) );
	}

	public function data_heading_tag() {
		return array(
			'default'           => array( array(), 'h2' ),
			'level 1'           => array( array( 'level' => 1 ), 'h1' ),
			'level 6'           => array( array( 'level' => 6 ), 'h6' ),
			'level too high'    => array( array( 'level' => 7 ), 'h2' ),
			'level zero'        => array( array( 'level' => 0 ), 'h2' ),
			'level negative'    => array( array( 'level' => -3 ), 'h2' ),
			'level non-integer' => array( array( 'level' => 7.5 ), 'h2' ),
			'level fraction'    => array( array( 'level' => 1.5 ), 'h2' ),
			'level whole float' => array( array( 'level' => 3.0 ), 'h3' ),
		);
	}
}
