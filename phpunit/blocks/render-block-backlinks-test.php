<?php
/**
 * Tests for the experimental core/backlinks block's rendering.
 *
 * Discovery is replaced with a filter here, so these tests cover rendering only.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * @group blocks
 * @group backlinks
 */
class Tests_Blocks_Render_Backlinks extends WP_UnitTestCase {

	/**
	 * @var int
	 */
	private static $target_id;

	/**
	 * @var int
	 */
	private static $titled_id;

	/**
	 * @var int
	 */
	private static $untitled_id;

	/**
	 * Items the fake discovery layer returns.
	 *
	 * @var array[]
	 */
	private $items = array();

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		self::$target_id   = $factory->post->create(
			array(
				'post_title'  => 'Target',
				'post_status' => 'publish',
			)
		);
		self::$titled_id   = $factory->post->create(
			array(
				'post_title'  => 'Titled <script>alert(1)</script>post',
				'post_status' => 'publish',
			)
		);
		self::$untitled_id = $factory->post->create(
			array(
				'post_title'  => '',
				'post_status' => 'publish',
				'post_date'   => '2026-12-03 10:00:00',
			)
		);
	}

	public function set_up() {
		parent::set_up();
		// Run before the prototype index so these tests don't depend on it.
		add_filter( 'block_core_backlinks_items', array( $this, 'fake_items' ), 5 );
		$GLOBALS['post'] = get_post( self::$target_id );
	}

	public function tear_down() {
		unset( $GLOBALS['post'] );
		parent::tear_down();
	}

	public function fake_items() {
		return $this->items;
	}

	private function render( $attributes = array() ) {
		return do_blocks( '<!-- wp:backlinks ' . wp_json_encode( (object) $attributes ) . ' /-->' );
	}

	public function test_renders_nothing_when_nothing_links_here() {
		$this->items = array();
		$this->assertSame( '', trim( $this->render( array( 'heading' => 'Linked from' ) ) ) );
	}

	public function test_renders_default_heading_list_and_context() {
		$this->items = array(
			array(
				'post_id' => self::$titled_id,
				'context' => 'Read <the target> & more.',
			),
			array(
				'post_id' => self::$untitled_id,
				'context' => 'A short note.',
			),
		);

		$output = $this->render();

		$this->assertStringContainsString( '<h2 class="wp-block-backlinks__heading">Linked from</h2>', $output );
		$this->assertSame( 2, substr_count( $output, '<li class="wp-block-backlinks__item">' ) );
		$this->assertStringContainsString( 'Read &lt;the target&gt; &amp; more.', $output );
		$this->assertStringNotContainsString( '<script>', $output );
		$this->assertStringContainsString( 'Untitled, December 3, 2026', $output );
		$this->assertStringContainsString( esc_url( get_permalink( self::$untitled_id ) ), $output );
	}

	public function test_custom_heading_level_and_hidden_context() {
		$this->items = array(
			array(
				'post_id' => self::$titled_id,
				'context' => 'Hidden sentence.',
			),
		);

		$output = $this->render(
			array(
				'heading'     => 'Mentioned in',
				'level'       => 3,
				'showContext' => false,
			)
		);

		$this->assertStringContainsString( '<h3 class="wp-block-backlinks__heading">Mentioned in</h3>', $output );
		$this->assertStringNotContainsString( 'Hidden sentence.', $output );
	}

	public function test_empty_heading_renders_no_heading() {
		$this->items = array(
			array(
				'post_id' => self::$titled_id,
				'context' => '',
			),
		);

		$this->assertStringNotContainsString( '<h2', $this->render( array( 'heading' => '' ) ) );
	}

	public function test_limit_duplicates_self_and_hidden_sources_are_dropped() {
		$draft       = self::factory()->post->create( array( 'post_status' => 'draft' ) );
		$this->items = array(
			array(
				'post_id' => self::$titled_id,
				'context' => 'First.',
			),
			array(
				'post_id' => self::$titled_id,
				'context' => 'Duplicate.',
			),
			array(
				'post_id' => self::$target_id,
				'context' => 'Self.',
			),
			array(
				'post_id' => $draft,
				'context' => 'Draft.',
			),
			array(
				'post_id' => self::$untitled_id,
				'context' => 'Second.',
			),
		);

		$output = $this->render( array( 'postsToShow' => 1 ) );

		$this->assertSame( 1, substr_count( $output, '<li ' ) );
		$this->assertStringContainsString( 'First.', $output );
		foreach ( array( 'Duplicate.', 'Self.', 'Draft.', 'Second.' ) as $hidden ) {
			$this->assertStringNotContainsString( $hidden, $output );
		}
	}
}
