<?php
/**
 * Tests for the preloading of the entity fields of the routes of the
 * experimental pages.
 *
 * @package gutenberg
 *
 * @covers ::_gutenberg_get_post_type_fields_preload_paths
 * @covers ::_gutenberg_get_route_post_types
 * @covers ::_gutenberg_get_route_view_config_preload_paths
 * @covers ::_gutenberg_add_route_entity_fields_preload_paths
 */
class Tests_Route_Entity_Fields_Preload extends WP_UnitTestCase {

	/**
	 * The inline scripts of `wp-api-fetch` before a test runs. The WordPress
	 * test environment registers some of its own, and `wp_scripts()` outlives
	 * a test, so a preload is measured against them and undone afterwards.
	 *
	 * @var array|false
	 */
	private $api_fetch_inline_scripts;

	public static function set_up_before_class() {
		parent::set_up_before_class();
		// The experimental pages load their preloading only when one of them
		// is enabled.
		if ( ! function_exists( '_gutenberg_add_route_entity_fields_preload_paths' ) ) {
			require_once dirname( __DIR__, 2 ) . '/lib/experimental/route-entity-fields-preload.php';
			remove_filter( 'gutenberg_site_editor_v2_preload_paths', '_gutenberg_add_route_entity_fields_preload_paths', 10 );
			remove_filter( 'gutenberg_media_editor_wp_admin_preload_paths', '_gutenberg_add_route_entity_fields_preload_paths', 10 );
		}
	}

	public function set_up() {
		parent::set_up();
		$this->api_fetch_inline_scripts = wp_scripts()->get_data( 'wp-api-fetch', 'after' );
	}

	public function tear_down() {
		unset( $_GET['p'] );
		wp_scripts()->add_data( 'wp-api-fetch', 'after', $this->api_fetch_inline_scripts );
		parent::tear_down();
	}

	/**
	 * Returns the inline script the preload added to `wp-api-fetch`, empty
	 * when it added none.
	 *
	 * @return string The inline script.
	 */
	private function get_preloaded_inline_script() {
		$before = false === $this->api_fetch_inline_scripts ? array() : (array) $this->api_fetch_inline_scripts;
		$after  = wp_scripts()->get_data( 'wp-api-fetch', 'after' );
		$after  = false === $after ? array() : (array) $after;

		return implode( '', array_slice( $after, count( $before ) ) );
	}

	/**
	 * A route of the extensible site editor, or of the media editor page,
	 * resolves the post types whose fields its screen shows.
	 *
	 * @dataProvider data_routes_and_their_post_types
	 *
	 * @param array<string, mixed>|null $matched_route The matched route definition.
	 * @param array<string, string>     $route_params  The matched route params.
	 * @param string[]                  $post_types    The post types whose fields are preloaded.
	 */
	public function test_a_route_preloads_the_fields_of_its_post_types( $matched_route, $route_params, $post_types ) {
		$this->assertSame( $post_types, _gutenberg_get_route_post_types( $matched_route, $route_params ) );
	}

	/**
	 * Data provider for test_a_route_preloads_the_fields_of_its_post_types().
	 *
	 * @return array[]
	 */
	public function data_routes_and_their_post_types() {
		return array(
			'posts'              => array( array( 'path' => '/types/$type' ), array( 'type' => 'post' ), array( 'post' ) ),
			'post list'          => array(
				array( 'path' => '/types/$type/list/$slug' ),
				array(
					'type' => 'page',
					'slug' => 'all',
				),
				array( 'page' ),
			),
			'post editor'        => array(
				array( 'path' => '/types/$type/edit/$' ),
				array(
					'type' => 'page',
					'*'    => '12',
				),
				array( 'page' ),
			),
			'new post'           => array( array( 'path' => '/types/$type/new' ), array( 'type' => 'page' ), array( 'page' ) ),
			'custom post type'   => array(
				array( 'path' => '/types/$type/list/$slug' ),
				array(
					'type' => 'acme_book',
					'slug' => 'all',
				),
				array( 'acme_book' ),
			),
			'templates'          => array( array( 'path' => '/templates' ), array(), array( 'wp_template' ) ),
			'template list'      => array( array( 'path' => '/templates/list/$activeView' ), array( 'activeView' => 'all' ), array( 'wp_template' ) ),
			'template parts'     => array( array( 'path' => '/template-parts' ), array(), array( 'wp_template_part' ) ),
			'template part list' => array( array( 'path' => '/template-parts/list/$area' ), array( 'area' => 'header' ), array( 'wp_template_part' ) ),
			'patterns'           => array( array( 'path' => '/patterns' ), array(), array( 'wp_block' ) ),
			'pattern list'       => array( array( 'path' => '/patterns/list/$type' ), array( 'type' => 'user' ), array( 'wp_block' ) ),
			'navigation'         => array( array( 'path' => '/navigation' ), array(), array( 'wp_navigation' ) ),
			'navigation list'    => array( array( 'path' => '/navigation/list' ), array(), array( 'wp_navigation' ) ),
			'navigation edit'    => array( array( 'path' => '/navigation/edit/$id' ), array( 'id' => '12' ), array( 'wp_navigation' ) ),
			'media editor'       => array( array( 'path' => '/media-editor/$id' ), array( 'id' => '12' ), array( 'attachment' ) ),
			'home'               => array( array( 'path' => '/' ), array(), array() ),
			'styles'             => array( array( 'path' => '/styles' ), array(), array() ),
			'unmatched route'    => array( null, array(), array() ),
			'missing type param' => array( array( 'path' => '/types/$type' ), array(), array() ),
		);
	}

	/**
	 * The filter appends the entity-fields path for a matched post-type route.
	 */
	public function test_a_route_appends_the_preloaded_fields() {
		$paths = _gutenberg_add_route_entity_fields_preload_paths(
			array( '/wp/v2/settings' ),
			array( 'path' => '/types/$type/list/$slug' ),
			array(
				'type' => 'page',
				'slug' => 'all',
			)
		);

		$this->assertSame(
			array(
				'/wp/v2/settings',
				'/wp/v2/entity-fields?kind=postType&name=page',
			),
			$paths
		);
	}

	/**
	 * Only the media editor route preloads a view config: the form its loader
	 * resolves before the route renders.
	 */
	public function test_the_media_editor_route_preloads_the_attachment_form() {
		$this->assertSame(
			array( '/wp/v2/view-config?kind=postType&name=attachment&_fields=form' ),
			_gutenberg_get_route_view_config_preload_paths( array( 'path' => '/media-editor/$id' ) )
		);

		$this->assertSame(
			array(),
			_gutenberg_get_route_view_config_preload_paths( array( 'path' => '/types/$type/list/$slug' ) )
		);

		$this->assertSame(
			array(),
			_gutenberg_get_route_view_config_preload_paths( null )
		);
	}

	/**
	 * The attachment form is appended along with the attachment fields on the media editor route.
	 */
	public function test_the_media_editor_route_appends_fields_and_form() {
		$paths = _gutenberg_add_route_entity_fields_preload_paths(
			array(),
			array( 'path' => '/media-editor/$id' ),
			array( 'id' => '12' )
		);

		$this->assertSame(
			array(
				'/wp/v2/entity-fields?kind=postType&name=attachment',
				'/wp/v2/view-config?kind=postType&name=attachment&_fields=form',
			),
			$paths
		);
	}

	/**
	 * A route that shows no post fields leaves the preload paths unchanged.
	 */
	public function test_a_route_without_post_fields_preloads_nothing() {
		$initial = array( '/wp/v2/settings' );

		$this->assertSame(
			$initial,
			_gutenberg_add_route_entity_fields_preload_paths( $initial, array( 'path' => '/styles' ), array() )
		);
	}

	/**
	 * A post type that is not registered adds no preload paths.
	 */
	public function test_an_unregistered_post_type_preloads_nothing() {
		$initial = array( '/wp/v2/settings' );

		$this->assertSame(
			$initial,
			_gutenberg_add_route_entity_fields_preload_paths(
				$initial,
				array( 'path' => '/types/$type/list/$slug' ),
				array(
					'type' => 'acme_not_registered',
					'slug' => 'all',
				)
			)
		);
	}

	/**
	 * End-to-end: the generated site-editor-v2 preload function matches `$_GET['p']`
	 * against registered routes and embeds the entity fields in its single middleware.
	 */
	public function test_site_editor_v2_preload_data_includes_route_entity_fields() {
		if ( ! function_exists( 'gutenberg_site_editor_v2_preload_data' ) ) {
			$this->markTestSkipped( 'Built site-editor-v2 page is not available.' );
		}

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );
		add_filter( 'gutenberg_site_editor_v2_preload_paths', '_gutenberg_add_route_entity_fields_preload_paths', 10, 3 );

		try {
			// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores -- Generated wp-build hook name.
			do_action( 'site-editor-v2_init' );
			$_GET['p'] = '/types/page/list/all?page=2';

			gutenberg_site_editor_v2_preload_data();
			$script = $this->get_preloaded_inline_script();

			$this->assertSame( 1, substr_count( $script, 'wp.apiFetch.createPreloadingMiddleware(' ) );
			$this->assertStringContainsString( 'fields?kind=postType&name=page', $script );
			$this->assertStringContainsString( '"body"', $script );
		} finally {
			remove_filter( 'gutenberg_site_editor_v2_preload_paths', '_gutenberg_add_route_entity_fields_preload_paths', 10 );
		}
	}
}
