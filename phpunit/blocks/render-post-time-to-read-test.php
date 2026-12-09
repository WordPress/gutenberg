<?php
/**
 * Post Time To Read block rendering tests.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests for the Post Time To Read block.
 *
 * @group blocks
 */
class Tests_Blocks_Render_Post_Time_To_Read extends WP_UnitTestCase {
	/**
	 * @var array
	 */
	protected static $posts;
	/**
	 * @var WP_Post
	 */
	protected static $no_content_post;
	/**
	 * @var WP_Post
	 */
	protected static $less_than_one_minute_post;
	/**
	 * @var WP_Post
	 */
	protected static $one_minute_post;
	/**
	 * @var WP_Post
	 */
	protected static $two_minutes_post;
	/**
	 * @var array|null
	 */
	private $original_block_supports;

	public static function wpSetUpBeforeClass() {
		$content = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.';

		self::$no_content_post = self::factory()->post->create_and_get(
			array(
				'post_type'    => 'post',
				'post_title'   => 'Post without content',
				'post_content' => '',
			)
		);
		self::$posts[]         = self::$no_content_post;

		self::$less_than_one_minute_post = self::factory()->post->create_and_get(
			array(
				'post_type'    => 'post',
				'post_title'   => 'Post that takes less than 1 minute to read',
				'post_content' => $content,
			)
		);
		self::$posts[]                   = self::$less_than_one_minute_post;

		self::$one_minute_post = self::factory()->post->create_and_get(
			array(
				'post_type'    => 'post',
				'post_title'   => 'Post that takes 1 minute to read',
				'post_content' => str_repeat( $content, 2 ),
			)
		);
		self::$posts[]         = self::$one_minute_post;

		self::$two_minutes_post = self::factory()->post->create_and_get(
			array(
				'post_type'    => 'post',
				'post_title'   => 'Post that takes 2 minutes to read',
				'post_content' => str_repeat( $content, 5 ),
			)
		);
		self::$posts[]          = self::$two_minutes_post;
	}

	public static function wpTearDownAfterClass() {
		foreach ( self::$posts as $post_to_delete ) {
			wp_delete_post( $post_to_delete->ID, true );
		}
	}

	public function set_up() {
		parent::set_up();
		$this->original_block_supports      = WP_Block_Supports::$block_to_render;
		WP_Block_Supports::$block_to_render = array(
			'attrs'     => array(),
			'blockName' => 'core/post-time-to-read',
		);
	}

	public function tear_down() {
		WP_Block_Supports::$block_to_render = $this->original_block_supports;
		parent::tear_down();
	}

	/**
	 * @covers ::render_block_core_post_time_to_read
	 */
	public function test_no_content_post() {
		global $wp_query;

		$wp_query->post  = self::$no_content_post;
		$GLOBALS['post'] = self::$no_content_post;

		$page_id       = self::$no_content_post->ID;
		$attributes    = array(
			'displayMode' => 'time',
		);
		$parsed_blocks = parse_blocks( '<!-- wp:post-time-to-read /-->' );
		$parsed_block  = $parsed_blocks[0];
		$context       = array( 'postId' => $page_id );
		$block         = new WP_Block( $parsed_block, $context );

		$actual   = gutenberg_render_block_core_post_time_to_read( $attributes, '', $block );
		$expected = '<div class="wp-block-post-time-to-read">1 minute</div>';

		$this->assertSame( $expected, $actual );
	}

	/**
	 * @covers ::render_block_core_post_time_to_read
	 */
	public function test_less_than_one_minute_post() {
		global $wp_query;

		$wp_query->post  = self::$less_than_one_minute_post;
		$GLOBALS['post'] = self::$less_than_one_minute_post;

		$page_id       = self::$less_than_one_minute_post->ID;
		$attributes    = array(
			'displayMode' => 'time',
		);
		$parsed_blocks = parse_blocks( '<!-- wp:post-time-to-read /-->' );
		$parsed_block  = $parsed_blocks[0];
		$context       = array( 'postId' => $page_id );
		$block         = new WP_Block( $parsed_block, $context );

		$actual   = gutenberg_render_block_core_post_time_to_read( $attributes, '', $block );
		$expected = '<div class="wp-block-post-time-to-read">1 minute</div>';

		$this->assertSame( $expected, $actual );
	}

	/**
	 * @covers ::render_block_core_post_time_to_read
	 */
	public function test_one_minute_post() {
		global $wp_query;

		$wp_query->post  = self::$one_minute_post;
		$GLOBALS['post'] = self::$one_minute_post;

		$page_id       = self::$one_minute_post->ID;
		$attributes    = array(
			'displayMode' => 'time',
		);
		$parsed_blocks = parse_blocks( '<!-- wp:post-time-to-read /-->' );
		$parsed_block  = $parsed_blocks[0];
		$context       = array( 'postId' => $page_id );
		$block         = new WP_Block( $parsed_block, $context );

		$actual   = gutenberg_render_block_core_post_time_to_read( $attributes, '', $block );
		$expected = '<div class="wp-block-post-time-to-read">1 minute</div>';

		$this->assertSame( $expected, $actual );
	}

	/**
	 * @covers ::render_block_core_post_time_to_read
	 */
	public function test_two_minutes_post() {
		global $wp_query;

		$wp_query->post  = self::$two_minutes_post;
		$GLOBALS['post'] = self::$two_minutes_post;

		$page_id       = self::$two_minutes_post->ID;
		$attributes    = array(
			'displayMode' => 'time',
		);
		$parsed_blocks = parse_blocks( '<!-- wp:post-time-to-read /-->' );
		$parsed_block  = $parsed_blocks[0];
		$context       = array( 'postId' => $page_id );
		$block         = new WP_Block( $parsed_block, $context );

		$actual   = gutenberg_render_block_core_post_time_to_read( $attributes, '', $block );
		$expected = '<div class="wp-block-post-time-to-read">2 minutes</div>';

		$this->assertSame( $expected, $actual );
	}

	/**
	 * @covers ::render_block_core_post_time_to_read
	 */
	public function test_custom_average_reading_speed() {
		global $wp_query;

		$wp_query->post  = self::$two_minutes_post;
		$GLOBALS['post'] = self::$two_minutes_post;

		$attributes    = array(
			'displayMode'         => 'time',
			'averageReadingSpeed' => 100,
		);
		$parsed_blocks = parse_blocks( '<!-- wp:post-time-to-read /-->' );
		$parsed_block  = $parsed_blocks[0];
		$context       = array( 'postId' => self::$two_minutes_post->ID );
		$block         = new WP_Block( $parsed_block, $context );

		$actual   = gutenberg_render_block_core_post_time_to_read( $attributes, '', $block );
		$expected = '<div class="wp-block-post-time-to-read">3 minutes</div>';

		$this->assertSame( $expected, $actual );
	}

	/**
	 * @dataProvider data_invalid_average_reading_speed
	 *
	 * @covers ::render_block_core_post_time_to_read
	 *
	 * @param mixed  $average_reading_speed Value of the averageReadingSpeed attribute.
	 * @param bool   $display_as_range      Whether to display the time as a range.
	 * @param string $expected              Expected block output.
	 */
	public function test_invalid_average_reading_speed_falls_back_to_default( $average_reading_speed, $display_as_range, $expected ) {
		global $wp_query;

		$wp_query->post  = self::$two_minutes_post;
		$GLOBALS['post'] = self::$two_minutes_post;

		$attributes    = array(
			'displayMode'         => 'time',
			'displayAsRange'      => $display_as_range,
			'averageReadingSpeed' => $average_reading_speed,
		);
		$parsed_blocks = parse_blocks( '<!-- wp:post-time-to-read /-->' );
		$parsed_block  = $parsed_blocks[0];
		$context       = array( 'postId' => self::$two_minutes_post->ID );
		$block         = new WP_Block( $parsed_block, $context );

		$actual = gutenberg_render_block_core_post_time_to_read( $attributes, '', $block );

		$this->assertSame( $expected, $actual );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_invalid_average_reading_speed() {
		return array(
			'zero'               => array( 0, false, '<div class="wp-block-post-time-to-read">2 minutes</div>' ),
			'zero, as range'     => array( 0, true, '<div class="wp-block-post-time-to-read">1–2 minutes</div>' ),
			'negative'           => array( -100, false, '<div class="wp-block-post-time-to-read">2 minutes</div>' ),
			'non-numeric string' => array( 'fast', false, '<div class="wp-block-post-time-to-read">2 minutes</div>' ),
		);
	}

	/**
	 * @covers ::render_block_core_post_time_to_read
	 */
	public function test_show_word_count_only() {
		global $wp_query;

		$wp_query->post  = self::$two_minutes_post;
		$GLOBALS['post'] = self::$two_minutes_post;

		$page_id       = self::$two_minutes_post->ID;
		$attributes    = array(
			'displayMode' => 'words',
		);
		$parsed_blocks = parse_blocks( '<!-- wp:post-time-to-read /-->' );
		$parsed_block  = $parsed_blocks[0];
		$context       = array( 'postId' => $page_id );
		$block         = new WP_Block( $parsed_block, $context );

		$actual   = gutenberg_render_block_core_post_time_to_read( $attributes, '', $block );
		$expected = '<div class="wp-block-post-time-to-read">341 words</div>';

		$this->assertSame( $expected, $actual );
	}

	/**
	 * @dataProvider data_hidden_blocks
	 *
	 * @covers ::render_block_core_post_time_to_read
	 *
	 * @param string $content  Post content.
	 * @param string $expected Expected block output.
	 */
	public function test_hidden_blocks( $content, $expected ) {
		global $wp_query;

		$post = self::factory()->post->create_and_get(
			array(
				'post_content' => $content,
			)
		);

		$wp_query->post  = $post;
		$GLOBALS['post'] = $post;

		$attributes    = array(
			'displayMode' => 'words',
		);
		$parsed_blocks = parse_blocks( '<!-- wp:post-time-to-read /-->' );
		$parsed_block  = $parsed_blocks[0];
		$context       = array( 'postId' => $post->ID );
		$block         = new WP_Block( $parsed_block, $context );

		$actual = gutenberg_render_block_core_post_time_to_read( $attributes, '', $block );

		$this->assertSame( $expected, $actual );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_hidden_blocks() {
		return array(
			'hidden block'                => array(
				'<!-- wp:paragraph --><p>One two</p><!-- /wp:paragraph -->' .
				'<!-- wp:paragraph {"metadata":{"blockVisibility":false}} --><p>Three four</p><!-- /wp:paragraph -->',
				'<div class="wp-block-post-time-to-read">2 words</div>',
			),
			'block inside a hidden block' => array(
				'<!-- wp:paragraph --><p>One two</p><!-- /wp:paragraph -->' .
				'<!-- wp:group {"metadata":{"blockVisibility":false}} --><div class="wp-block-group">' .
				'<!-- wp:paragraph --><p>Three four</p><!-- /wp:paragraph -->' .
				'</div><!-- /wp:group -->',
				'<div class="wp-block-post-time-to-read">2 words</div>',
			),
			'block hidden on mobile only' => array(
				'<!-- wp:paragraph --><p>One two</p><!-- /wp:paragraph -->' .
				'<!-- wp:paragraph {"metadata":{"blockVisibility":{"viewport":{"mobile":false}}}} --><p>Three four</p><!-- /wp:paragraph -->',
				'<div class="wp-block-post-time-to-read">4 words</div>',
			),
			'hidden unregistered block'   => array(
				'<!-- wp:paragraph --><p>One two</p><!-- /wp:paragraph -->' .
				'<!-- wp:test/unregistered {"metadata":{"blockVisibility":false}} --><p>Three four</p><!-- /wp:test/unregistered -->',
				'<div class="wp-block-post-time-to-read">4 words</div>',
			),
		);
	}
}
