<?php
/**
 * Tests for the admin bar "Edit Page" link on a static homepage.
 *
 * @package gutenberg
 *
 * @covers ::gutenberg_admin_bar_edit_front_page_template
 */
class Tests_Admin_Bar_Edit_Front_Page_Template extends WP_UnitTestCase {
	/**
	 * The page set as the homepage.
	 *
	 * @var int
	 */
	private static $front_page_id;

	/**
	 * An administrator.
	 *
	 * @var int
	 */
	private static $admin_id;

	/**
	 * An editor, who can't edit templates.
	 *
	 * @var int
	 */
	private static $editor_id;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		require_once ABSPATH . WPINC . '/class-wp-admin-bar.php';

		self::$admin_id  = $factory->user->create( array( 'role' => 'administrator' ) );
		self::$editor_id = $factory->user->create( array( 'role' => 'editor' ) );

		self::$front_page_id = $factory->post->create(
			array(
				'post_type'  => 'page',
				'post_title' => 'Home',
			)
		);
	}

	public function set_up() {
		parent::set_up();
		switch_theme( 'block-theme' );
		update_option( 'show_on_front', 'page' );
		update_option( 'page_on_front', self::$front_page_id );
		wp_set_current_user( self::$admin_id );
		$this->go_to( home_url() );
	}

	public function tear_down() {
		global $_wp_current_template_id, $_wp_current_template_content;
		$_wp_current_template_id      = null;
		$_wp_current_template_content = null;
		parent::tear_down();
	}

	/**
	 * Builds an admin bar with core's "Edit Page" node, renders the homepage
	 * with the given template, and runs the filter.
	 *
	 * @param string $template_id      The ID of the template used for the homepage.
	 * @param string $template_content The content of that template.
	 * @return stdClass The "Edit Page" node after the filter ran.
	 */
	private function get_edit_node( $template_id, $template_content ) {
		global $_wp_current_template_id, $_wp_current_template_content;
		$_wp_current_template_id      = $template_id;
		$_wp_current_template_content = $template_content;

		$wp_admin_bar = new WP_Admin_Bar();
		$wp_admin_bar->add_node(
			array(
				'id'    => 'edit',
				'title' => 'Edit Page',
				'href'  => get_edit_post_link( self::$front_page_id ),
			)
		);

		gutenberg_admin_bar_edit_front_page_template( $wp_admin_bar );

		return $wp_admin_bar->get_node( 'edit' );
	}

	public function test_links_to_front_page_template_without_post_content() {
		$node = $this->get_edit_node( 'block-theme//front-page', '<!-- wp:paragraph --><p>Hello</p><!-- /wp:paragraph -->' );

		$this->assertSame( 'Edit Page', $node->title );
		$this->assertStringContainsString( 'site-editor.php', $node->href );
		$this->assertStringContainsString( 'p=/wp_template/block-theme//front-page', $node->href );
		$this->assertStringContainsString( 'canvas=edit', $node->href );
	}

	public function test_keeps_edit_page_link_when_template_shows_post_content() {
		$node = $this->get_edit_node( 'block-theme//front-page', '<!-- wp:group --><div class="wp-block-group"><!-- wp:post-content /--></div><!-- /wp:group -->' );

		$this->assertSame( 'Edit Page', $node->title );
		$this->assertSame( get_edit_post_link( self::$front_page_id ), $node->href );
	}

	public function test_keeps_edit_page_link_for_other_templates() {
		$node = $this->get_edit_node( 'block-theme//page', '<!-- wp:paragraph --><p>Hello</p><!-- /wp:paragraph -->' );

		$this->assertSame( 'Edit Page', $node->title );
		$this->assertSame( get_edit_post_link( self::$front_page_id ), $node->href );
	}

	public function test_keeps_edit_page_link_for_template_ids_without_a_theme() {
		$node = $this->get_edit_node( 'front-page', '<!-- wp:paragraph --><p>Hello</p><!-- /wp:paragraph -->' );

		$this->assertSame( 'Edit Page', $node->title );
		$this->assertSame( get_edit_post_link( self::$front_page_id ), $node->href );
	}

	public function test_keeps_edit_page_link_for_users_who_cannot_edit_templates() {
		wp_set_current_user( self::$editor_id );

		$node = $this->get_edit_node( 'block-theme//front-page', '<!-- wp:paragraph --><p>Hello</p><!-- /wp:paragraph -->' );

		$this->assertSame( 'Edit Page', $node->title );
		$this->assertSame( get_edit_post_link( self::$front_page_id ), $node->href );
	}
}
