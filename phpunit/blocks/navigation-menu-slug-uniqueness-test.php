<?php
/**
 * Navigation Menu slug uniqueness tests.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Documents the slug uniqueness a Navigation block slug reference relies on.
 *
 * None of this is Navigation block code. WordPress keeps published slugs
 * unique within a post type and leaves draft slugs alone. The block only
 * resolves published menus, so a slug matches at most one menu. These tests
 * pin that down for `wp_navigation` posts, so a change shows up here first.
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
	 * Publishing a second menu under a slug a published menu holds suffixes the
	 * newcomer, so the block referencing the slug keeps rendering the original.
	 */
	public function test_publishing_a_menu_under_a_taken_slug_suffixes_it() {
		$menu_id = $this->create_menu( 'header', 'publish', 'Second header link' );

		$this->assertSame( 'header-2', get_post( $menu_id )->post_name );
		$this->assertSame( array( 'Header link' ), $this->get_resolved_link_labels( 'header' ) );
		$this->assertSame( array( 'Second header link' ), $this->get_resolved_link_labels( 'header-2' ) );
	}

	/**
	 * WordPress only disambiguates published slugs, so a draft can hold the same
	 * slug as a published menu. The published menu is the one that resolves.
	 */
	public function test_a_draft_can_share_a_published_menu_slug_and_does_not_resolve() {
		$draft_menu_id = $this->create_menu( 'header', 'draft', 'Draft header link' );

		$this->assertSame( 'header', get_post( $draft_menu_id )->post_name );
		$this->assertSame( array( 'Header link' ), $this->get_resolved_link_labels( 'header' ) );
	}

	/**
	 * The shared slug is resolved the moment the draft is published, so the
	 * block referencing the slug never changes which menu it renders.
	 */
	public function test_publishing_a_draft_that_shares_a_slug_suffixes_it() {
		$draft_menu_id = $this->create_menu( 'header', 'draft', 'Draft header link' );

		// The editor publishes a menu through the REST API, which saves it with
		// `wp_update_post()`. That is the path that checks the slug.
		// `wp_publish_post()` writes the status straight to the database and
		// skips the check, but nothing publishes a Navigation Menu that way.
		wp_update_post(
			array(
				'ID'          => $draft_menu_id,
				'post_status' => 'publish',
			)
		);

		$this->assertSame( 'header-2', get_post( $draft_menu_id )->post_name );
		$this->assertSame( array( 'Header link' ), $this->get_resolved_link_labels( 'header' ) );
		$this->assertSame( array( 'Draft header link' ), $this->get_resolved_link_labels( 'header-2' ) );
	}

	/**
	 * The uniqueness check on publish counts drafts too, so a draft that was
	 * abandoned under a slug costs the next published menu that slug.
	 */
	public function test_publishing_a_menu_under_a_slug_a_draft_holds_suffixes_it() {
		$this->create_menu( 'sidebar', 'draft', 'Abandoned sidebar link' );
		$menu_id = $this->create_menu( 'sidebar', 'publish', 'Sidebar link' );

		$this->assertSame( 'sidebar-2', get_post( $menu_id )->post_name );
		$this->assertSame( array(), $this->get_resolved_link_labels( 'sidebar' ) );
		$this->assertSame( array( 'Sidebar link' ), $this->get_resolved_link_labels( 'sidebar-2' ) );
	}

	/**
	 * Two drafts can share a slug indefinitely. Neither resolves, so the
	 * reference is unambiguous all the same.
	 */
	public function test_two_drafts_can_share_a_slug_and_neither_resolves() {
		$first_draft_id  = $this->create_menu( 'sidebar', 'draft', 'First sidebar link' );
		$second_draft_id = $this->create_menu( 'sidebar', 'draft', 'Second sidebar link' );

		$this->assertSame( 'sidebar', get_post( $first_draft_id )->post_name );
		$this->assertSame( 'sidebar', get_post( $second_draft_id )->post_name );
		$this->assertSame( array(), $this->get_resolved_link_labels( 'sidebar' ) );
	}

	/**
	 * A menu never clashes with itself, so saving it does not renumber its slug
	 * and break every block referencing it.
	 */
	public function test_updating_a_published_menu_keeps_its_own_slug() {
		wp_update_post(
			array(
				'ID'         => self::$header_menu_id,
				'post_title' => 'Primary Menu',
			)
		);

		$this->assertSame( 'header', get_post( self::$header_menu_id )->post_name );
		$this->assertSame( array( 'Header link' ), $this->get_resolved_link_labels( 'header' ) );
	}

	/**
	 * Renaming a published menu's slug to one another published menu holds
	 * suffixes the renamed menu, which is what the rename modal reports.
	 */
	public function test_renaming_a_published_menu_slug_to_a_taken_one_suffixes_it() {
		$footer_menu_id = $this->create_menu( 'footer', 'publish', 'Footer link' );

		wp_update_post(
			array(
				'ID'        => $footer_menu_id,
				'post_name' => 'header',
			)
		);

		$this->assertSame( 'header-2', get_post( $footer_menu_id )->post_name );
		$this->assertSame( array( 'Header link' ), $this->get_resolved_link_labels( 'header' ) );
		$this->assertSame( array( 'Footer link' ), $this->get_resolved_link_labels( 'header-2' ) );
		$this->assertSame( array(), $this->get_resolved_link_labels( 'footer' ) );
	}
}
