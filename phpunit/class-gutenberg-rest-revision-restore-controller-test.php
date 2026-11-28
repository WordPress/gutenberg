<?php
/**
 * Unit tests covering the route to restore a revision.
 *
 * @package gutenberg
 *
 * @group rest-api
 *
 * @covers Gutenberg_REST_Revision_Restore_Controller_7_3
 */
class Gutenberg_REST_Revision_Restore_Controller_Test extends WP_UnitTestCase {

	/**
	 * @var int
	 */
	protected static int $admin_id;

	/**
	 * @var int
	 */
	protected static int $contributor_id;

	/**
	 * @var int
	 */
	protected int $post_id;

	/**
	 * Arguments of each `wp_restore_post_revision` call.
	 *
	 * @var array<int, array{int, int}>
	 */
	protected array $restore_calls = array();

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ): void {
		$admin_id       = $factory->user->create( array( 'role' => 'administrator' ) );
		$contributor_id = $factory->user->create( array( 'role' => 'contributor' ) );
		self::assertIsInt( $admin_id );
		self::assertIsInt( $contributor_id );

		self::$admin_id       = $admin_id;
		self::$contributor_id = $contributor_id;
	}

	public static function wpTearDownAfterClass(): void {
		self::delete_user( self::$admin_id );
		self::delete_user( self::$contributor_id );
	}

	public function set_up(): void {
		parent::set_up();

		// Revisioned, and not shown in REST: the editor can't read or save it.
		register_post_meta(
			'post',
			'gutenberg_test_hidden_meta',
			array(
				'type'              => 'string',
				'single'            => true,
				'revisions_enabled' => true,
			)
		);

		wp_set_current_user( self::$admin_id );

		$this->post_id = $this->create_post(
			array(
				'post_content' => 'Original content',
				'post_title'   => 'Original title',
			)
		);
		update_post_meta( $this->post_id, 'gutenberg_test_hidden_meta', 'Original meta' );
		// The meta is copied to a revision when the post is saved again.
		wp_update_post(
			array(
				'ID'           => $this->post_id,
				'post_content' => 'Original content',
			)
		);

		update_post_meta( $this->post_id, 'gutenberg_test_hidden_meta', 'Updated meta' );
		wp_update_post(
			array(
				'ID'           => $this->post_id,
				'post_content' => 'Updated content',
				'post_title'   => 'Updated title',
			)
		);

		$this->restore_calls = array();
		add_action( 'wp_restore_post_revision', array( $this, 'record_restore_call' ), 10, 2 );

		// Routes are registered when the server is first built.
		global $wp_rest_server;
		$wp_rest_server = null;
	}

	public function tear_down(): void {
		unregister_post_meta( 'post', 'gutenberg_test_hidden_meta' );

		global $wp_rest_server;
		$wp_rest_server = null;

		parent::tear_down();
	}

	/**
	 * Records a `wp_restore_post_revision` call.
	 *
	 * @param int $post_id     Post ID.
	 * @param int $revision_id Post revision ID.
	 */
	public function record_restore_call( $post_id, $revision_id ): void {
		$this->restore_calls[] = array( (int) $post_id, (int) $revision_id );
	}

	/**
	 * Creates a post by the administrator.
	 *
	 * @param array<string, mixed> $args Post arguments.
	 * @return int The post ID.
	 */
	private function create_post( array $args = array() ): int {
		$post_id = self::factory()->post->create( array_merge( array( 'post_author' => self::$admin_id ), $args ) );
		$this->assertIsInt( $post_id );

		return $post_id;
	}

	/**
	 * Returns the saved content of a post.
	 *
	 * @param int $post_id Post ID.
	 * @return string The post content.
	 */
	private function get_content( int $post_id ): string {
		$post = get_post( $post_id );
		$this->assertInstanceOf( WP_Post::class, $post );

		return $post->post_content;
	}

	/**
	 * Returns a value from the data of a response.
	 *
	 * @param WP_REST_Response $response The response.
	 * @param string           ...$path  Keys leading to the value.
	 * @return mixed The value.
	 */
	private function get_response_value( WP_REST_Response $response, string ...$path ) {
		$data = $response->get_data();
		$this->assertIsArray( $data );

		return _wp_array_get( $data, $path );
	}

	/**
	 * Returns the revision holding the original content and meta.
	 *
	 * @return WP_Post The revision.
	 */
	private function get_original_revision(): WP_Post {
		foreach ( wp_get_post_revisions( $this->post_id ) as $revision ) {
			if (
				$revision instanceof WP_Post &&
				'Original content' === $revision->post_content &&
				'Original meta' === get_post_meta( $revision->ID, 'gutenberg_test_hidden_meta', true )
			) {
				return $revision;
			}
		}

		self::fail( 'No revision holds the original content and meta.' );
	}

	/**
	 * Dispatches a request to restore a revision of a post.
	 *
	 * @param int      $revision_id Revision ID.
	 * @param int|null $post_id     Parent post ID. Defaults to the test post.
	 * @return WP_REST_Response The response.
	 */
	private function restore( int $revision_id, ?int $post_id = null ): WP_REST_Response {
		$request = new WP_REST_Request(
			'POST',
			'/wp/v2/posts/' . ( $post_id ?? $this->post_id ) . '/revisions/' . $revision_id . '/restore'
		);

		return rest_get_server()->dispatch( $request );
	}

	public function test_registers_the_route_for_post_types_with_revisions(): void {
		$routes = rest_get_server()->get_routes();

		$this->assertArrayHasKey( '/wp/v2/posts/(?P<parent>[\d]+)/revisions/(?P<id>[\d]+)/restore', $routes );
		$this->assertArrayHasKey( '/wp/v2/pages/(?P<parent>[\d]+)/revisions/(?P<id>[\d]+)/restore', $routes );
	}

	public function test_does_not_register_the_route_for_global_styles(): void {
		$restore_routes = array_filter(
			array_keys( rest_get_server()->get_routes() ),
			static function ( string $route ): bool {
				return str_ends_with( $route, '/restore' ) && str_contains( $route, 'global-styles' );
			}
		);

		$this->assertSame( array(), $restore_routes );
	}

	public function test_restores_post_fields_and_meta_not_shown_in_rest(): void {
		$revision = $this->get_original_revision();

		$response = $this->restore( $revision->ID );

		$this->assertSame( 200, $response->get_status() );

		$this->assertSame( 'Original content', $this->get_content( $this->post_id ) );
		$this->assertSame( 'Original title', get_the_title( $this->post_id ) );
		$this->assertSame( 'Original meta', get_post_meta( $this->post_id, 'gutenberg_test_hidden_meta', true ) );
	}

	public function test_stores_the_restored_meta_in_the_latest_revision(): void {
		$revision = $this->get_original_revision();

		$this->restore( $revision->ID );

		$latest = wp_get_latest_revision_id_and_total_count( $this->post_id );
		$this->assertIsArray( $latest );
		$this->assertNotSame( $revision->ID, $latest['latest_id'] );
		$this->assertSame( 'Original content', $this->get_content( $latest['latest_id'] ) );
		$this->assertSame( array( 'Original meta' ), get_post_meta( $latest['latest_id'], 'gutenberg_test_hidden_meta' ) );
	}

	public function test_stores_a_revision_when_the_restore_only_changes_meta(): void {
		$revision = $this->get_original_revision();
		$this->restore( $revision->ID );

		// The post now matches its latest revision, apart from this meta.
		update_post_meta( $this->post_id, 'gutenberg_test_hidden_meta', 'Later meta' );
		$latest = wp_get_latest_revision_id_and_total_count( $this->post_id );
		$this->assertIsArray( $latest );

		$this->restore( $latest['latest_id'] );

		$this->assertSame( 'Original meta', get_post_meta( $this->post_id, 'gutenberg_test_hidden_meta', true ) );
		$newest = wp_get_latest_revision_id_and_total_count( $this->post_id );
		$this->assertIsArray( $newest );
		$this->assertSame( array( 'Original meta' ), get_post_meta( $newest['latest_id'], 'gutenberg_test_hidden_meta' ) );
	}

	public function test_fires_the_restore_action_once(): void {
		$revision = $this->get_original_revision();

		$this->restore( $revision->ID );

		$this->assertSame( array( array( $this->post_id, $revision->ID ) ), $this->restore_calls );
	}

	public function test_returns_the_restored_post_for_editing(): void {
		$revision = $this->get_original_revision();

		$response = $this->restore( $revision->ID );

		$this->assertSame( $this->post_id, $this->get_response_value( $response, 'id' ) );
		$this->assertSame( 'Original title', $this->get_response_value( $response, 'title', 'raw' ) );
		$this->assertSame( 'Original content', $this->get_response_value( $response, 'content', 'raw' ) );
	}

	public function test_requires_permission_to_edit_the_post(): void {
		$revision = $this->get_original_revision();

		wp_set_current_user( self::$contributor_id );
		$response = $this->restore( $revision->ID );

		$this->assertSame( 403, $response->get_status() );
		$this->assertSame( 'rest_cannot_restore_revision', $this->get_response_value( $response, 'code' ) );
		$this->assertSame( 'Updated content', $this->get_content( $this->post_id ) );
		$this->assertSame( array(), $this->restore_calls );
	}

	public function test_rejects_a_revision_of_another_post(): void {
		$revision   = $this->get_original_revision();
		$other_post = $this->create_post();

		$response = $this->restore( $revision->ID, $other_post );

		$this->assertSame( 404, $response->get_status() );
		$this->assertSame( 'rest_revision_parent_id_mismatch', $this->get_response_value( $response, 'code' ) );
		$this->assertSame( array(), $this->restore_calls );
	}

	public function test_rejects_an_unknown_revision(): void {
		$response = $this->restore( 999999 );

		$this->assertSame( 404, $response->get_status() );
		$this->assertSame( 'rest_post_invalid_id', $this->get_response_value( $response, 'code' ) );
	}

	public function test_rejects_a_post_that_is_not_a_revision(): void {
		$other_post = $this->create_post( array( 'post_parent' => $this->post_id ) );

		$response = $this->restore( $other_post );

		$this->assertSame( 404, $response->get_status() );
		$this->assertSame( 'rest_post_invalid_id', $this->get_response_value( $response, 'code' ) );
	}

	public function test_rejects_a_parent_of_another_post_type(): void {
		$page_id = $this->create_post( array( 'post_type' => 'page' ) );

		$response = $this->restore( $this->get_original_revision()->ID, $page_id );

		$this->assertSame( 404, $response->get_status() );
		$this->assertSame( 'rest_post_invalid_parent', $this->get_response_value( $response, 'code' ) );
	}

	public function test_does_not_restore_while_revisions_are_disabled(): void {
		$revision = $this->get_original_revision();
		add_filter( 'wp_revisions_to_keep', '__return_zero' );

		$response = $this->restore( $revision->ID );

		$this->assertSame( 400, $response->get_status() );
		$this->assertSame( 'rest_revisions_disabled', $this->get_response_value( $response, 'code' ) );
		$this->assertSame( 'Updated content', $this->get_content( $this->post_id ) );
	}

	public function test_does_not_restore_while_another_user_is_editing(): void {
		$revision = $this->get_original_revision();
		update_post_meta( $this->post_id, '_edit_lock', time() . ':' . self::$contributor_id );
		add_filter( 'wp_is_post_type_collaboration_disabled', '__return_true' );

		$response = $this->restore( $revision->ID );

		$this->assertSame( 423, $response->get_status() );
		$this->assertSame( 'rest_post_locked', $this->get_response_value( $response, 'code' ) );
		$this->assertSame( 'Updated content', $this->get_content( $this->post_id ) );
		$this->assertSame( array(), $this->restore_calls );
	}

	public function test_restores_while_the_current_user_holds_the_lock(): void {
		$revision = $this->get_original_revision();
		update_post_meta( $this->post_id, '_edit_lock', time() . ':' . self::$admin_id );

		$response = $this->restore( $revision->ID );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 'Original content', $this->get_content( $this->post_id ) );
	}

	public function test_restores_after_the_lock_of_another_user_expired(): void {
		$revision = $this->get_original_revision();
		update_post_meta( $this->post_id, '_edit_lock', ( time() - DAY_IN_SECONDS ) . ':' . self::$contributor_id );

		$response = $this->restore( $revision->ID );

		$this->assertSame( 200, $response->get_status() );
	}

	public function test_restores_while_another_user_is_editing_with_collaboration(): void {
		$revision = $this->get_original_revision();
		update_post_meta( $this->post_id, '_edit_lock', time() . ':' . self::$contributor_id );
		add_filter(
			'pre_option_gutenberg-experiments',
			static function (): array {
				return array( 'gutenberg-real-time-collaboration' => true );
			},
			20
		);

		$response = $this->restore( $revision->ID );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 'Original content', $this->get_content( $this->post_id ) );
	}

	public function test_restores_a_template_revision(): void {
		$original_content = '<!-- wp:paragraph --><p>Original template</p><!-- /wp:paragraph -->';
		$template_post_id = $this->create_post(
			array(
				'post_type'    => 'wp_template',
				'post_name'    => 'gutenberg-test-restore',
				'post_title'   => 'Restore test',
				'post_content' => $original_content,
				'post_status'  => 'publish',
			)
		);
		wp_set_post_terms( $template_post_id, get_stylesheet(), 'wp_theme' );
		// Store the original content as a revision, then change it.
		wp_save_post_revision( $template_post_id );
		wp_update_post(
			array(
				'ID'           => $template_post_id,
				'post_content' => '<!-- wp:paragraph --><p>Updated template</p><!-- /wp:paragraph -->',
			)
		);
		$revisions = wp_get_post_revisions( $template_post_id, array( 'order' => 'ASC' ) );
		$original  = reset( $revisions );
		$this->assertInstanceOf( WP_Post::class, $original );
		$this->assertSame( $original_content, $original->post_content );

		$template_id = get_stylesheet() . '//gutenberg-test-restore';
		$response    = rest_get_server()->dispatch(
			new WP_REST_Request( 'POST', '/wp/v2/templates/' . $template_id . '/revisions/' . $original->ID . '/restore' )
		);

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( $template_id, $this->get_response_value( $response, 'id' ) );
		$this->assertSame( $original_content, $this->get_response_value( $response, 'content', 'raw' ) );
		$this->assertSame( $original_content, $this->get_content( $template_post_id ) );
		$this->assertSame( array( array( $template_post_id, $original->ID ) ), $this->restore_calls );
	}
}
