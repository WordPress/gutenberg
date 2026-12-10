<?php
/**
 * Tests for deactivating theme templates.
 *
 * @package gutenberg
 *
 * @covers ::gutenberg_sanitize_inactive_templates
 * @covers ::gutenberg_get_inactive_templates
 * @covers ::gutenberg_is_template_active
 * @covers ::gutenberg_get_inactive_templates_option
 * @covers ::gutenberg_update_inactive_templates_option
 * @covers ::gutenberg_reset_inactive_templates_setting
 * @covers ::gutenberg_filter_inactive_templates
 * @covers ::gutenberg_register_template_is_active_rest_field
 * @covers ::gutenberg_register_template_deactivation_entity_actions
 * @covers ::gutenberg_add_template_status_to_wp_template_view_config
 */
class Tests_Template_Deactivation extends WP_UnitTestCase {

	/**
	 * Administrator user id.
	 *
	 * @var int
	 */
	protected static $admin_id;

	/**
	 * Editor user id.
	 *
	 * @var int
	 */
	protected static $editor_id;

	/**
	 * The hooks of the experiment, as hook name, callback, priority, and
	 * number of arguments. They are added for the tests of this class only, so
	 * the other tests see WordPress without the experiment.
	 *
	 * @var array[]
	 */
	private static $hooks = array(
		array( 'init', 'gutenberg_register_inactive_templates_setting', 10, 1 ),
		array( 'pre_option_inactive_templates', 'gutenberg_get_inactive_templates_option', 10, 1 ),
		array( 'pre_update_option_inactive_templates', 'gutenberg_update_inactive_templates_option', 10, 2 ),
		array( 'rest_pre_update_setting', 'gutenberg_reset_inactive_templates_setting', 10, 3 ),
		array( 'get_block_templates', 'gutenberg_filter_inactive_templates', 10, 3 ),
		array( 'rest_api_init', 'gutenberg_register_template_is_active_rest_field', 10, 1 ),
		array( 'wp_entity_fields_api_init', 'gutenberg_register_template_is_active_entity_field', 10, 1 ),
		array( 'wp_entity_actions_api_init', 'gutenberg_register_template_deactivation_entity_actions', 10, 1 ),
	);

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		// The experiment loads the file only when it is enabled.
		if ( ! function_exists( 'gutenberg_get_inactive_templates' ) ) {
			require_once dirname( __DIR__, 2 ) . '/lib/experimental/template-deactivation.php';
		}
		self::$admin_id  = $factory->user->create( array( 'role' => 'administrator' ) );
		self::$editor_id = $factory->user->create( array( 'role' => 'editor' ) );
	}

	public static function wpTearDownAfterClass() {
		self::delete_user( self::$admin_id );
		self::delete_user( self::$editor_id );
		self::remove_hooks();
	}

	private static function remove_hooks() {
		foreach ( self::$hooks as list( $hook, $callback, $priority ) ) {
			remove_filter( $hook, $callback, $priority );
		}
		remove_filter(
			gutenberg_get_entity_view_config_hook_name( 'postType', 'wp_template' ),
			'gutenberg_add_template_status_to_wp_template_view_config',
			7
		);
	}

	public function set_up() {
		parent::set_up();
		foreach ( self::$hooks as list( $hook, $callback, $priority, $accepted_args ) ) {
			add_filter( $hook, $callback, $priority, $accepted_args );
		}
		add_filter(
			gutenberg_get_entity_view_config_hook_name( 'postType', 'wp_template' ),
			'gutenberg_add_template_status_to_wp_template_view_config',
			7,
			1
		);
		gutenberg_register_inactive_templates_setting();
		switch_theme( 'block-theme' );
	}

	public function tear_down() {
		$GLOBALS['wp_rest_server'] = null;
		remove_theme_mod( 'inactive_templates' );
		self::remove_hooks();
		self::reset_entity_registries();
		parent::tear_down();
	}

	/**
	 * Resets the actions and fields registries, so their next read fires
	 * their init action again, for the current user.
	 */
	private static function reset_entity_registries() {
		foreach ( array( WP_Entity_Actions_Registry::class, WP_Entity_Fields_Registry::class ) as $class ) {
			$instance = new ReflectionProperty( $class, 'instance' );
			if ( PHP_VERSION_ID < 80100 ) {
				$instance->setAccessible( true );
			}
			$instance->setValue( null, null );
		}
		WP_Entity_Actions_Registry_Gutenberg::get_instance();
		WP_Entity_Fields_Registry_Gutenberg::get_instance();
	}

	/**
	 * Returns the slug of the template resolving the given hierarchy.
	 *
	 * @param string[] $hierarchy The template hierarchy.
	 * @return string|null The slug, or null when no template resolves it.
	 */
	private function resolve( $hierarchy ) {
		$template = resolve_block_template( 'page', $hierarchy, '' );
		return $template ? $template->slug : null;
	}

	public function test_sanitize_keeps_unique_slugs_without_index() {
		$this->assertSame(
			array( 'front-page', 'home' ),
			gutenberg_sanitize_inactive_templates( array( 'front-page', 'index', 'home', 'front-page', '', 3, 'Home' ) )
		);
		$this->assertSame( array(), gutenberg_sanitize_inactive_templates( 'front-page' ) );
	}

	public function test_option_is_stored_in_a_theme_mod() {
		update_option( 'inactive_templates', array( 'page-home', 'index' ) );

		$this->assertSame( array( 'page-home' ), get_theme_mod( 'inactive_templates' ) );
		$this->assertSame( array( 'page-home' ), get_option( 'inactive_templates' ) );
		global $wpdb;
		$this->assertNull(
			$wpdb->get_var( $wpdb->prepare( "SELECT option_value FROM $wpdb->options WHERE option_name = %s", 'inactive_templates' ) ),
			'The option itself should not be written.'
		);
	}

	public function test_null_through_the_rest_api_activates_every_template() {
		wp_set_current_user( self::$admin_id );
		update_option( 'inactive_templates', array( 'page-home' ) );

		$request = new WP_REST_Request( 'POST', '/wp/v2/settings' );
		$request->set_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( array( 'inactive_templates' => null ) ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( array(), $response->get_data()['inactive_templates'] );
		$this->assertSame( 'page-home', $this->resolve( array( 'page-home', 'index' ) ) );
	}

	public function test_inactive_templates_follow_the_theme() {
		update_option( 'inactive_templates', array( 'page-home' ) );
		switch_theme( 'block-theme-child' );

		$this->assertSame( array(), get_option( 'inactive_templates' ) );
	}

	public function test_inactive_template_is_skipped_by_the_hierarchy() {
		$hierarchy = array( 'page-home', 'page', 'index' );
		$this->assertSame( 'page-home', $this->resolve( $hierarchy ) );

		// The next template of the hierarchy renders the request.
		update_option( 'inactive_templates', array( 'page-home' ) );
		$this->assertSame( 'page', $this->resolve( $hierarchy ) );

		update_option( 'inactive_templates', array( 'page-home', 'page' ) );
		$this->assertSame( 'index', $this->resolve( $hierarchy ) );

		update_option( 'inactive_templates', array() );
		$this->assertSame( 'page-home', $this->resolve( $hierarchy ) );
	}

	public function test_inactive_customized_template_is_skipped_by_the_hierarchy() {
		$post_id = self::factory()->post->create(
			array(
				'post_type'    => 'wp_template',
				'post_name'    => 'page-home',
				'post_status'  => 'publish',
				'post_content' => 'Customized',
			)
		);
		wp_set_post_terms( $post_id, get_stylesheet(), 'wp_theme' );
		$hierarchy = array( 'page-home', 'page', 'index' );
		$this->assertSame( 'Customized', resolve_block_template( 'page', $hierarchy, '' )->content );

		update_option( 'inactive_templates', array( 'page-home' ) );
		$this->assertSame( 'page', $this->resolve( $hierarchy ) );
	}

	public function test_index_cannot_be_deactivated() {
		set_theme_mod( 'inactive_templates', array( 'index' ) );

		$this->assertSame( 'index', $this->resolve( array( 'index' ) ) );
	}

	public function test_template_lists_include_inactive_templates() {
		update_option( 'inactive_templates', array( 'page-home' ) );

		$this->assertContains( 'page-home', wp_list_pluck( get_block_templates(), 'slug' ) );
	}

	public function test_custom_template_can_be_deactivated() {
		update_option( 'inactive_templates', array( 'custom-hero-template' ) );

		// The posts assigned to it are rendered by the template hierarchy.
		$this->assertSame( 'index', $this->resolve( array( 'custom-hero-template', 'index' ) ) );
	}

	public function test_rest_field_and_setting() {
		wp_set_current_user( self::$admin_id );
		// A fresh server, so `rest_api_init` registers the field.
		$GLOBALS['wp_rest_server'] = null;

		$request = new WP_REST_Request( 'POST', '/wp/v2/settings' );
		$request->set_body_params( array( 'inactive_templates' => array( 'page-home' ) ) );
		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( array( 'page-home' ), $response->get_data()['inactive_templates'] );

		$request  = new WP_REST_Request( 'GET', '/wp/v2/templates' );
		$response = rest_get_server()->dispatch( $request );
		$statuses = array_column( $response->get_data(), 'is_active', 'slug' );
		$this->assertFalse( $statuses['page-home'] );
		$this->assertTrue( $statuses['index'] );
	}

	public function test_actions_are_registered_for_administrators_on_block_themes() {
		wp_set_current_user( self::$admin_id );
		self::reset_entity_registries();
		$ids = array_column( wp_get_registered_entity_actions( 'postType', 'wp_template' ), 'id' );
		$this->assertContains( 'deactivate-template', $ids );
		$this->assertContains( 'activate-template', $ids );

		wp_set_current_user( self::$editor_id );
		self::reset_entity_registries();
		$ids = array_column( wp_get_registered_entity_actions( 'postType', 'wp_template' ), 'id' );
		$this->assertNotContains( 'deactivate-template', $ids );
	}

	public function test_status_field_is_registered() {
		self::reset_entity_registries();
		$this->assertContains( 'is_active', array_column( wp_get_registered_entity_fields( 'postType', 'wp_template' ), 'id' ) );
	}

	public function test_view_config_shows_the_status_and_an_inactive_view() {
		wp_set_current_user( self::$admin_id );
		$GLOBALS['wp_rest_server'] = null;

		$request = new WP_REST_Request( 'GET', '/wp/v2/view-config' );
		$request->set_param( 'kind', 'postType' );
		$request->set_param( 'name', 'wp_template' );
		$data = rest_get_server()->dispatch( $request )->get_data();

		$this->assertContains( 'is_active', $data['default_view']['fields'] );
		$views = array_column( $data['view_list'], null, 'slug' );
		$this->assertArrayHasKey( 'inactive', $views );
		$this->assertFalse( $views['inactive']['view']['filters'][0]['value'] );
	}
}
