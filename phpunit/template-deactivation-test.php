<?php
/**
 * Tests for deactivating templates.
 *
 * @package gutenberg
 *
 * @covers ::gutenberg_get_inactive_templates
 * @covers ::gutenberg_filter_inactive_templates
 * @covers ::gutenberg_register_template_deactivation_rest_api
 * @covers ::gutenberg_add_inactive_templates_to_wp_template_view_config
 */
class Tests_Template_Deactivation extends WP_UnitTestCase {

	/**
	 * Administrator user id.
	 *
	 * @var int
	 */
	protected static $admin_id;

	/**
	 * Editor user id, without `edit_theme_options`.
	 *
	 * @var int
	 */
	protected static $editor_id;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		self::$admin_id  = $factory->user->create( array( 'role' => 'administrator' ) );
		self::$editor_id = $factory->user->create( array( 'role' => 'editor' ) );
	}

	public static function wpTearDownAfterClass() {
		self::delete_user( self::$admin_id );
		self::delete_user( self::$editor_id );
	}

	public function set_up() {
		parent::set_up();
		$GLOBALS['wp_rest_server'] = null;
		switch_theme( 'block-theme' );
	}

	public function tear_down() {
		remove_theme_mod( 'inactive_templates' );
		self::reset_actions_registry();
		$GLOBALS['wp_rest_server'] = null;
		parent::tear_down();
	}

	/**
	 * Resets the actions registry, so its next read registers the actions for
	 * the current user.
	 */
	private static function reset_actions_registry() {
		$instance = new ReflectionProperty( WP_Entity_Actions_Registry::class, 'instance' );
		if ( PHP_VERSION_ID < 80100 ) {
			$instance->setAccessible( true );
		}
		$instance->setValue( null, null );
		WP_Entity_Actions_Registry_Gutenberg::get_instance();
	}

	private function resolve( $hierarchy ) {
		return resolve_block_template( 'page', $hierarchy, '' )->slug;
	}

	private function set_active( $slugs, $active ) {
		$request = new WP_REST_Request( 'POST', '/wp/v2/inactive-templates' );
		$request->set_body_params(
			array(
				'slugs'  => $slugs,
				'active' => $active,
			)
		);
		return rest_get_server()->dispatch( $request );
	}

	public function test_inactive_templates_are_skipped_by_the_hierarchy() {
		$hierarchy = array( 'page-home', 'page', 'index' );
		$this->assertSame( 'page-home', $this->resolve( $hierarchy ) );

		set_theme_mod( 'inactive_templates', array( 'page-home' ) );
		$this->assertSame( 'page', $this->resolve( $hierarchy ) );

		set_theme_mod( 'inactive_templates', array( 'page-home', 'page', 'index' ) );
		$this->assertSame( 'index', $this->resolve( $hierarchy ), '`index` is always active.' );
	}

	public function test_inactive_customized_templates_are_skipped() {
		$post_id = self::factory()->post->create(
			array(
				'post_type'    => 'wp_template',
				'post_name'    => 'page-home',
				'post_status'  => 'publish',
				'post_content' => 'Customized',
			)
		);
		wp_set_post_terms( $post_id, get_stylesheet(), 'wp_theme' );

		set_theme_mod( 'inactive_templates', array( 'page-home' ) );
		$this->assertSame( 'page', $this->resolve( array( 'page-home', 'page', 'index' ) ) );
	}

	public function test_template_lists_include_inactive_templates() {
		set_theme_mod( 'inactive_templates', array( 'page-home' ) );

		$this->assertContains( 'page-home', wp_list_pluck( get_block_templates(), 'slug' ) );
	}

	public function test_route_activates_and_deactivates_templates() {
		wp_set_current_user( self::$admin_id );

		$response = $this->set_active( array( 'page-home', 'page', 'index' ), false );
		$this->assertSame( array( 'page-home', 'page' ), $response->get_data() );

		$response = $this->set_active( array( 'page' ), true );
		$this->assertSame( array( 'page-home' ), $response->get_data() );

		$request  = new WP_REST_Request( 'GET', '/wp/v2/templates' );
		$statuses = array_column( rest_get_server()->dispatch( $request )->get_data(), 'is_active', 'slug' );
		$this->assertFalse( $statuses['page-home'] );
		$this->assertTrue( $statuses['page'] );
		$this->assertTrue( $statuses['index'] );
	}

	public function test_route_requires_edit_theme_options() {
		wp_set_current_user( self::$editor_id );

		$this->assertSame( 403, $this->set_active( array( 'page' ), false )->get_status() );
	}

	public function test_inactive_templates_are_kept_per_theme() {
		set_theme_mod( 'inactive_templates', array( 'page-home' ) );
		switch_theme( 'block-theme-child' );

		$this->assertSame( array(), gutenberg_get_inactive_templates() );
	}

	public function test_actions_are_registered_for_users_who_can_edit_templates() {
		foreach ( array(
			self::$admin_id  => true,
			self::$editor_id => false,
		) as $user_id => $expected ) {
			wp_set_current_user( $user_id );
			self::reset_actions_registry();

			$ids = array_column( wp_get_registered_entity_actions( 'postType', 'wp_template' ), 'id' );
			$this->assertSame( $expected, in_array( 'deactivate-template', $ids, true ) );
		}
	}

	public function test_view_config_shows_the_status_and_an_inactive_view() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'GET', '/wp/v2/view-config' );
		$request->set_param( 'kind', 'postType' );
		$request->set_param( 'name', 'wp_template' );
		$data = rest_get_server()->dispatch( $request )->get_data();

		$this->assertContains( 'is_active', $data['default_view']['fields'] );
		$views = array_column( $data['view_list'], null, 'slug' );
		$this->assertFalse( $views['inactive']['view']['filters'][0]['value'] );
	}
}
