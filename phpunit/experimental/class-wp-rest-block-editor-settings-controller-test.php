<?php
/**
 * Unit tests covering WP_REST_Block_Editor_Settings_Controller functionality.
 *
 * @package gutenberg
 */

/**
 * Unit tests for the block editor settings endpoint.
 *
 * @covers WP_REST_Block_Editor_Settings_Controller
 */
class Gutenberg_REST_Block_Editor_Settings_Controller_Test extends WP_Test_REST_Controller_Testcase {
	/**
	 * @var int
	 */
	protected static $admin_id;

	/**
	 * @var int
	 */
	protected static $editor_id;

	public function set_up() {
		parent::set_up();
		switch_theme( 'block-theme' );
		remove_action( 'wp_print_styles', 'print_emoji_styles' );
		wp_scripts();
	}

	/**
	 * Create fake admin user before our tests run.
	 *
	 * @param WP_UnitTest_Factory $factory Helper that lets us create fake data.
	 */
	public static function wpSetupBeforeClass( $factory ) {
		self::$admin_id  = $factory->user->create(
			array(
				'role' => 'administrator',
			)
		);
		self::$editor_id = $factory->user->create(
			array(
				'role' => 'editor',
			)
		);
	}

	public static function wpTearDownAfterClass() {
		// Delete the test user.
		self::delete_user( self::$admin_id );
		self::delete_user( self::$editor_id );
	}

	public function test_register_routes() {
		$routes = rest_get_server()->get_routes();
		$this->assertArrayHasKey(
			'/wp-block-editor/v1/settings',
			$routes
		);
	}

	public function test_get_items() {
		wp_set_current_user( self::$admin_id );
		$request = new WP_REST_Request( 'GET', '/wp-block-editor/v1/settings' );
		$request->set_param( 'context', 'mobile' );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertArrayHasKey( '__experimentalStyles', $data, '__experimentalStyles should be in the returned data' );
		$this->assertArrayHasKey( '__experimentalFeatures', $data, '__experimentalFeatures should be in the returned data' );
		$this->assertArrayHasKey( '__experimentalEnableQuoteBlockV2', $data, '__experimentalEnableQuoteBlockV2 should be in the returned data' );
		$this->assertArrayHasKey( '__experimentalEnableListBlockV2', $data, '__experimentalEnableListBlockV2 should be in the returned data' );
		$this->assertArrayHasKey( 'colors', $data, 'colors should be in the returned data' );
		$this->assertArrayHasKey( 'gradients', $data, 'gradients should be in the returned data' );
		$this->assertArrayHasKey( 'fontSizes', $data, 'fontSizes should be in the returned data' );
	}

	public function test_get_items_lets_users_who_can_edit_theme_options_update_block_bindings() {
		wp_set_current_user( self::$admin_id );
		$request  = new WP_REST_Request( 'GET', '/wp-block-editor/v1/settings' );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertTrue( $data['canUpdateBlockBindings'] );
	}

	public function test_get_items_does_not_let_users_who_cannot_edit_theme_options_update_block_bindings() {
		wp_set_current_user( self::$editor_id );
		$request  = new WP_REST_Request( 'GET', '/wp-block-editor/v1/settings' );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertFalse( $data['canUpdateBlockBindings'] );
	}

	public function test_get_items_lets_filters_change_can_update_block_bindings() {
		wp_set_current_user( self::$admin_id );
		$filter = static function ( $settings ) {
			$settings['canUpdateBlockBindings'] = false;
			return $settings;
		};
		add_filter( 'block_editor_settings_all', $filter );
		$request  = new WP_REST_Request( 'GET', '/wp-block-editor/v1/settings' );
		$response = rest_get_server()->dispatch( $request );
		remove_filter( 'block_editor_settings_all', $filter );
		$data = $response->get_data();

		$this->assertFalse( $data['canUpdateBlockBindings'] );
	}

	public function test_get_items_includes_canvas_assets_added_only_in_the_block_editor_screen() {
		wp_set_current_user( self::$admin_id );
		$enqueue = static function () {
			$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
			if ( is_admin() && $screen && $screen->is_block_editor() ) {
				wp_enqueue_style( 'test-admin-only-canvas-style', 'https://cdn.example.com/canvas.css', array(), '1.0' );
			}
		};
		add_action( 'enqueue_block_assets', $enqueue );
		$request  = new WP_REST_Request( 'GET', '/wp-block-editor/v1/settings' );
		$response = rest_get_server()->dispatch( $request );
		remove_action( 'enqueue_block_assets', $enqueue );
		$data = $response->get_data();

		$this->assertStringContainsString( 'https://cdn.example.com/canvas.css', $data['__unstableResolvedAssets']['styles'] );
	}

	public function test_get_items_restores_the_previous_screen() {
		wp_set_current_user( self::$admin_id );
		$previous_screen = $GLOBALS['current_screen'] ?? null;
		$request         = new WP_REST_Request( 'GET', '/wp-block-editor/v1/settings' );
		rest_get_server()->dispatch( $request );

		$this->assertSame( $previous_screen, $GLOBALS['current_screen'] ?? null );
	}

	public function test_get_items_does_not_check_block_bindings_with_the_site_editor_context_for_mobile() {
		wp_set_current_user( self::$admin_id );
		$request = new WP_REST_Request( 'GET', '/wp-block-editor/v1/settings' );
		$request->set_param( 'context', 'mobile' );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertFalse( $data['canUpdateBlockBindings'] );
	}

	/**
	 * @doesNotPerformAssertions
	 */
	public function test_context_param() {
		// Covered by the core test.
	}

	/**
	 * @doesNotPerformAssertions
	 */
	public function test_prepare_item() {
		// Controller does not implement prepare_item().
	}

	/**
	 * @doesNotPerformAssertions
	 */
	public function test_get_item() {
		// Controller does not implement get_item().
	}

	/**
	 * @doesNotPerformAssertions
	 */
	public function test_create_item() {
		// Controller does not implement create_item().
	}

	/**
	 * @doesNotPerformAssertions
	 */
	public function test_update_item() {
		// Controller does not implement update_item().
	}

	/**
	 * @doesNotPerformAssertions
	 */
	public function test_delete_item() {
		// Controller does not implement delete_item().
	}

	/**
	 * @doesNotPerformAssertions
	 */
	public function test_get_item_schema() {
		// The controller's schema is hardcoded, so tests would not be meaningful.
	}
}
