<?php
/**
 * Navigation Menu slug uniqueness tests.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Smoke tests for the slug uniqueness a Navigation block slug reference relies on.
 *
 * None of this is Navigation block code. WordPress suffixes a slug on publish
 * when another menu holds it, and the block only resolves published menus, so
 * a slug matches at most one menu. These pin that down for `wp_navigation`.
 *
 * @group blocks
 * @group navigation-slug
 */
class Navigation_Menu_Slug_Uniqueness_Test extends WP_UnitTestCase {

	/**
	 * Published Navigation Menu with the `header` slug.
	 *
	 * @var int
	 */
	private static $header_menu_id;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		self::$header_menu_id = $factory->post->create(
			array(
				'post_type'    => 'wp_navigation',
				'post_title'   => 'Header Menu',
				'post_name'    => 'header',
				'post_status'  => 'publish',
				'post_content' => '<!-- wp:navigation-link {"label":"Header link","url":"/header"} /-->',
			)
		);
	}

	public static function wpTearDownAfterClass() {
		wp_delete_post( self::$header_menu_id, true );
	}

	/**
	 * Creates a Navigation Menu whose single link is labelled after the menu.
	 *
	 * @param string $slug   The requested slug.
	 * @param string $status The post status.
	 * @param string $label  The label of the menu's only link.
	 * @return int The menu post ID.
	 */
	private function create_menu( $slug, $status, $label ) {
		return self::factory()->post->create(
			array(
				'post_type'    => 'wp_navigation',
				'post_title'   => $label,
				'post_name'    => $slug,
				'post_status'  => $status,
				'post_content' => '<!-- wp:navigation-link {"label":"' . $label . '","url":"/"} /-->',
			)
		);
	}

	/**
	 * Gets the link labels a Navigation block with the given slug renders.
	 *
	 * @param string $slug The Navigation block `slug` attribute.
	 * @return array The resolved navigation link labels.
	 */
	private function get_resolved_link_labels( $slug ) {
		$reflection = new ReflectionClass( 'WP_Navigation_Block_Renderer_Gutenberg' );
		$method     = $reflection->getMethod( 'get_inner_blocks_from_navigation_post' );
		if ( PHP_VERSION_ID < 80100 ) {
			$method->setAccessible( true );
		}

		$inner_blocks = $method->invokeArgs( $reflection, array( array( 'slug' => $slug ) ) );

		$labels = array();
		foreach ( $inner_blocks as $inner_block ) {
			$labels[] = $inner_block->attributes['label'] ?? null;
		}

		return $labels;
	}

	/**
	 * Publishing a second menu under a taken slug suffixes the newcomer, so a
	 * block referencing the slug keeps rendering the original.
	 */
	public function test_publishing_a_menu_under_a_taken_slug_suffixes_it() {
		$menu_id = $this->create_menu( 'header', 'publish', 'Second header link' );

		$this->assertSame( 'header-2', get_post( $menu_id )->post_name );
		$this->assertSame( array( 'Header link' ), $this->get_resolved_link_labels( 'header' ) );
	}

	/**
	 * A draft can share a published menu's slug, and is suffixed when it is
	 * published, so the block referencing the slug never changes menu.
	 */
	public function test_publishing_a_draft_that_shares_a_slug_suffixes_it() {
		$draft_menu_id = $this->create_menu( 'header', 'draft', 'Draft header link' );

		$this->assertSame( 'header', get_post( $draft_menu_id )->post_name );

		// The REST API publishes a menu through `wp_update_post()`, which is the
		// path that checks the slug.
		wp_update_post(
			array(
				'ID'          => $draft_menu_id,
				'post_status' => 'publish',
			)
		);

		$this->assertSame( 'header-2', get_post( $draft_menu_id )->post_name );
		$this->assertSame( array( 'Header link' ), $this->get_resolved_link_labels( 'header' ) );
	}
}
