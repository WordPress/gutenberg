<?php
/**
 * Tests for the admin bar "Edit Page" link on a static homepage.
 *
 * @package gutenberg
 *
 * @covers ::gutenberg_admin_bar_edit_front_page_template
 * @covers ::gutenberg_admin_bar_record_post_content
 */
class Tests_Admin_Bar_Edit_Front_Page_Template extends WP_UnitTestCase {
	/**
	 * The page set as the homepage.
	 *
	 * @var int
	 */
	private static $front_page_id;

	/**
	 * A post shown by a Query Loop.
	 *
	 * @var int
	 */
	private static $post_id;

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

	/**
	 * The theme directories before the test.
	 *
	 * @var array
	 */
	private $orig_theme_dir;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		self::$admin_id  = $factory->user->create( array( 'role' => 'administrator' ) );
		self::$editor_id = $factory->user->create( array( 'role' => 'editor' ) );

		self::$front_page_id = $factory->post->create(
			array(
				'post_type'    => 'page',
				'post_title'   => 'Home',
				'post_content' => '<!-- wp:paragraph --><p>Home page content</p><!-- /wp:paragraph -->',
			)
		);

		self::$post_id = $factory->post->create(
			array(
				'post_type'    => 'post',
				'post_title'   => 'A post',
				'post_content' => '<!-- wp:paragraph --><p>Post content</p><!-- /wp:paragraph -->',
			)
		);
	}

	public function set_up() {
		parent::set_up();
		// WP_Admin_Bar is only loaded when the admin bar is initialized.
		require_once ABSPATH . WPINC . '/class-wp-admin-bar.php';

		$this->orig_theme_dir            = $GLOBALS['wp_theme_directories'];
		$GLOBALS['wp_theme_directories'] = array( WP_CONTENT_DIR . '/themes', realpath( __DIR__ . '/data/themedir1' ) );
		add_filter( 'theme_root', array( $this, 'filter_set_theme_root' ) );
		add_filter( 'stylesheet_root', array( $this, 'filter_set_theme_root' ) );
		add_filter( 'template_root', array( $this, 'filter_set_theme_root' ) );
		wp_clean_themes_cache();
		unset( $GLOBALS['wp_themes'] );

		switch_theme( 'block-theme' );
		update_option( 'show_on_front', 'page' );
		update_option( 'page_on_front', self::$front_page_id );
		wp_set_current_user( self::$admin_id );
		show_admin_bar( true );
		$this->go_to( home_url() );
	}

	public function tear_down() {
		global $_wp_current_template_id, $_wp_current_template_content, $gutenberg_rendered_post_content_ids;
		$_wp_current_template_id             = null;
		$_wp_current_template_content        = null;
		$gutenberg_rendered_post_content_ids = null;
		unset( $GLOBALS['show_admin_bar'] );

		if ( WP_Block_Patterns_Registry::get_instance()->is_registered( 'gutenberg-test/home' ) ) {
			unregister_block_pattern( 'gutenberg-test/home' );
		}

		$GLOBALS['wp_theme_directories'] = $this->orig_theme_dir;
		wp_clean_themes_cache();
		unset( $GLOBALS['wp_themes'] );
		parent::tear_down();
	}

	public function filter_set_theme_root() {
		return realpath( __DIR__ . '/data/themedir1' );
	}

	/**
	 * Renders the homepage with the given template, builds an admin bar with
	 * core's "Edit Page" node, and runs the filter.
	 *
	 * @param string $template_id      The ID of the template used for the homepage.
	 * @param string $template_content The content of that template.
	 * @return stdClass The "Edit Page" node after the filter ran.
	 */
	private function get_edit_node( $template_id, $template_content ) {
		global $_wp_current_template_id, $_wp_current_template_content, $post;
		$_wp_current_template_id      = $template_id;
		$_wp_current_template_content = $template_content;

		// Render the template as the homepage would, with the page as the
		// current post, so Post Content blocks get it as their context.
		$post = get_post( self::$front_page_id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		setup_postdata( $post );
		do_blocks( $template_content );
		wp_reset_postdata();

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

	/**
	 * Asserts that the node still opens the page in the editor.
	 *
	 * @param stdClass $node The "Edit Page" node.
	 */
	private function assert_edits_page( $node ) {
		$this->assertSame( 'Edit Page', $node->title );
		$this->assertSame( get_edit_post_link( self::$front_page_id ), $node->href );
	}

	/**
	 * Asserts that the node opens the Front Page template in the Site Editor.
	 *
	 * @param stdClass $node The "Edit Page" node.
	 */
	private function assert_edits_template( $node ) {
		$this->assertSame( 'Edit Page', $node->title );
		$this->assertStringContainsString( 'site-editor.php', $node->href );
		$this->assertStringContainsString( 'p=/wp_template/block-theme//front-page', $node->href );
		$this->assertStringContainsString( 'canvas=edit', $node->href );
	}

	public function test_runs_after_core_adds_the_edit_node() {
		// Core adds the "Edit Page" node in wp_admin_bar_edit_menu() at priority 80.
		$this->assertSame( 81, has_action( 'admin_bar_menu', 'gutenberg_admin_bar_edit_front_page_template' ) );
	}

	public function test_links_to_front_page_template_without_post_content() {
		$node = $this->get_edit_node( 'block-theme//front-page', '<!-- wp:paragraph --><p>Hello</p><!-- /wp:paragraph -->' );

		$this->assert_edits_template( $node );
	}

	public function test_keeps_edit_page_link_when_template_shows_post_content() {
		$node = $this->get_edit_node( 'block-theme//front-page', '<!-- wp:group --><div class="wp-block-group"><!-- wp:post-content /--></div><!-- /wp:group -->' );

		$this->assert_edits_page( $node );
	}

	public function test_keeps_edit_page_link_when_a_pattern_shows_post_content() {
		register_block_pattern(
			'gutenberg-test/home',
			array(
				'title'   => 'Home',
				'content' => '<!-- wp:group --><div class="wp-block-group"><!-- wp:post-content /--></div><!-- /wp:group -->',
			)
		);

		$node = $this->get_edit_node( 'block-theme//front-page', '<!-- wp:pattern {"slug":"gutenberg-test/home"} /-->' );

		$this->assert_edits_page( $node );
	}

	public function test_keeps_edit_page_link_when_a_template_part_shows_post_content() {
		$part_id = self::factory()->post->create(
			array(
				'post_type'    => 'wp_template_part',
				'post_name'    => 'home-content',
				'post_title'   => 'Home content',
				'post_content' => '<!-- wp:post-content /-->',
			)
		);
		wp_set_post_terms( $part_id, 'block-theme', 'wp_theme' );
		wp_set_post_terms( $part_id, 'uncategorized', 'wp_template_part_area' );

		$node = $this->get_edit_node( 'block-theme//front-page', '<!-- wp:template-part {"slug":"home-content","theme":"block-theme"} /-->' );

		$this->assert_edits_page( $node );
	}

	public function test_links_to_template_when_post_content_is_hidden() {
		$node = $this->get_edit_node( 'block-theme//front-page', '<!-- wp:post-content {"metadata":{"blockVisibility":false}} /-->' );

		$this->assert_edits_template( $node );
	}

	public function test_keeps_edit_page_link_when_post_content_is_hidden_on_some_viewports() {
		$node = $this->get_edit_node( 'block-theme//front-page', '<!-- wp:post-content {"metadata":{"blockVisibility":{"viewport":{"mobile":false}}}} /-->' );

		$this->assert_edits_page( $node );
	}

	public function test_records_nothing_when_the_admin_bar_is_hidden() {
		global $gutenberg_rendered_post_content_ids;
		show_admin_bar( false );

		$this->get_edit_node( 'block-theme//front-page', '<!-- wp:post-content /-->' );

		$this->assertNull( $gutenberg_rendered_post_content_ids );
	}

	public function test_links_to_template_when_post_content_only_shows_other_posts() {
		$template = '<!-- wp:query {"queryId":1,"query":{"postType":"post","perPage":1,"inherit":false}} --><div class="wp-block-query">'
			. '<!-- wp:post-template --><!-- wp:post-content /--><!-- /wp:post-template -->'
			. '</div><!-- /wp:query -->';

		$node = $this->get_edit_node( 'block-theme//front-page', $template );

		$this->assert_edits_template( $node );
	}

	public function test_keeps_edit_page_link_for_other_templates() {
		$node = $this->get_edit_node( 'block-theme//page', '<!-- wp:paragraph --><p>Hello</p><!-- /wp:paragraph -->' );

		$this->assert_edits_page( $node );
	}

	public function test_keeps_edit_page_link_for_template_ids_without_a_theme() {
		$node = $this->get_edit_node( 'front-page', '<!-- wp:paragraph --><p>Hello</p><!-- /wp:paragraph -->' );

		$this->assert_edits_page( $node );
	}

	public function test_keeps_edit_page_link_for_users_who_cannot_edit_templates() {
		wp_set_current_user( self::$editor_id );

		$node = $this->get_edit_node( 'block-theme//front-page', '<!-- wp:paragraph --><p>Hello</p><!-- /wp:paragraph -->' );

		$this->assert_edits_page( $node );
	}

	public function test_keeps_edit_page_link_in_classic_themes() {
		switch_theme( 'default' );

		$node = $this->get_edit_node( 'block-theme//front-page', '<!-- wp:paragraph --><p>Hello</p><!-- /wp:paragraph -->' );

		$this->assert_edits_page( $node );
	}

	public function test_keeps_edit_page_link_when_homepage_shows_latest_posts() {
		update_option( 'show_on_front', 'posts' );

		$node = $this->get_edit_node( 'block-theme//front-page', '<!-- wp:paragraph --><p>Hello</p><!-- /wp:paragraph -->' );

		$this->assert_edits_page( $node );
	}
}
