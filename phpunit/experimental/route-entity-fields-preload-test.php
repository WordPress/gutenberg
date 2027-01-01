<?php
/**
 * Tests for route-level entity-fields and view-config preloading on the
 * experimental site-editor-v2 and media-editor-wp-admin pages.
 *
 * @package gutenberg
 */
class Tests_Route_Entity_Fields_Preload extends WP_UnitTestCase {

	/**
	 * The inline scripts of `wp-api-fetch` before a test runs.
	 *
	 * @var array|false
	 */
	private $api_fetch_inline_scripts;

	public function set_up() {
		parent::set_up();
		if ( ! function_exists( 'gutenberg_site_editor_v2_preload_data' ) || ! function_exists( 'gutenberg_media_editor_wp_admin_preload_data' ) ) {
			$this->markTestSkipped( 'Built experimental page files are not available.' );
		}

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		$this->api_fetch_inline_scripts = wp_scripts()->get_data( 'wp-api-fetch', 'after' );

		// Reset route registries before registering via the page init hooks.
		$GLOBALS['gutenberg_site_editor_v2_routes']        = array();
		$GLOBALS['gutenberg_media_editor_wp_admin_routes'] = array();
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores -- Generated wp-build hook name.
		do_action( 'site-editor-v2_init' );
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores -- Generated wp-build hook name.
		do_action( 'media-editor-wp-admin_init' );
	}

	public function tear_down() {
		unset( $_GET['p'] );
		wp_scripts()->add_data( 'wp-api-fetch', 'after', $this->api_fetch_inline_scripts );
		parent::tear_down();
	}

	/**
	 * Returns the inline script added to `wp-api-fetch` during a test.
	 *
	 * @return string
	 */
	private function get_preloaded_inline_script() {
		$before = false === $this->api_fetch_inline_scripts ? array() : (array) $this->api_fetch_inline_scripts;
		$after  = wp_scripts()->get_data( 'wp-api-fetch', 'after' );
		$after  = false === $after ? array() : (array) $after;

		return implode( '', array_slice( $after, count( $before ) ) );
	}

	/**
	 * Site-editor-v2 routes preload their entity fields in a single middleware.
	 *
	 * @dataProvider data_site_editor_v2_routes
	 *
	 * @param string      $path              The `p` query arg.
	 * @param string|null $expected_fragment Expected entity-fields query fragment, or null if none.
	 */
	public function test_site_editor_v2_preloads_route_entity_fields( $path, $expected_fragment ) {
		$_GET['p'] = $path;

		gutenberg_site_editor_v2_preload_data();
		$script = $this->get_preloaded_inline_script();

		$this->assertSame( 1, substr_count( $script, 'wp.apiFetch.createPreloadingMiddleware(' ) );
		if ( null === $expected_fragment ) {
			$this->assertStringNotContainsString( 'entity-fields?kind=postType', $script );
		} else {
			$this->assertStringContainsString( $expected_fragment, $script );
		}
	}

	/**
	 * Data provider for test_site_editor_v2_preloads_route_entity_fields().
	 *
	 * @return array[]
	 */
	public function data_site_editor_v2_routes() {
		return array(
			'post list with query'    => array( '/types/page/list/all?page=2', 'entity-fields?kind=postType&name=page' ),
			'post editor splat'       => array( '/types/page/edit/12', 'entity-fields?kind=postType&name=page' ),
			'template list'           => array( '/templates/list/all', 'entity-fields?kind=postType&name=wp_template' ),
			'template parts redirect' => array( '/template-parts', 'entity-fields?kind=postType&name=wp_template_part' ),
			'patterns list'           => array( '/patterns/list/user', 'entity-fields?kind=postType&name=wp_block' ),
			'navigation edit'         => array( '/navigation/edit/12', 'entity-fields?kind=postType&name=wp_navigation' ),
			'styles has no fields'    => array( '/styles', null ),
			'unregistered post type'  => array( '/types/acme_not_registered/list/all', null ),
		);
	}

	/**
	 * The media editor route preloads both attachment fields and its form view config.
	 */
	public function test_media_editor_preloads_attachment_fields_and_view_config() {
		$_GET['p'] = '/media-editor/12';

		gutenberg_media_editor_wp_admin_preload_data();
		$script = $this->get_preloaded_inline_script();

		$this->assertSame( 1, substr_count( $script, 'wp.apiFetch.createPreloadingMiddleware(' ) );
		$this->assertStringContainsString( 'entity-fields?kind=postType&name=attachment', $script );
		$this->assertStringContainsString( 'view-config?kind=postType&name=attachment&_fields=form', $script );
	}
}
