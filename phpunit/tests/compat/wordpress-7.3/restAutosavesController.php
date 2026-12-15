<?php
/**
 * Unit tests covering Gutenberg_REST_Autosaves_Controller_7_3 functionality.
 *
 * @package gutenberg
 *
 * Lives in `phpunit/tests/`, which runs after the other test files, since
 * the controller defines DOING_AUTOSAVE and that stops revisions from being
 * saved for the rest of the run.
 *
 * @group restapi
 *
 * @coversDefaultClass Gutenberg_REST_Autosaves_Controller_7_3
 */
class Tests_REST_Autosaves_Controller_7_3 extends WP_UnitTestCase {

	private const REVISIONED_META_KEY = 'footnotes';

	private const UNREVISIONED_META_KEY = 'test_unrevisioned_meta';

	protected static int $author_id;

	protected static int $editor_id;

	/**
	 * Meta values read by a `wp_after_insert_post` callback.
	 *
	 * @var array<int, mixed>
	 */
	private array $meta_after_insert = array();

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ): void {
		self::$author_id = $factory->user->create( array( 'role' => 'author' ) );
		self::$editor_id = $factory->user->create( array( 'role' => 'editor' ) );
	}

	public static function wpTearDownAfterClass(): void {
		self::delete_user( self::$author_id );
		self::delete_user( self::$editor_id );
	}

	public function set_up(): void {
		parent::set_up();
		wp_set_current_user( self::$author_id );

		register_post_meta(
			'post',
			self::REVISIONED_META_KEY,
			array(
				'single'            => true,
				'type'              => 'string',
				'show_in_rest'      => true,
				'revisions_enabled' => true,
			)
		);
		register_post_meta(
			'post',
			self::UNREVISIONED_META_KEY,
			array(
				'single'       => true,
				'type'         => 'string',
				'show_in_rest' => true,
			)
		);
	}

	public function tear_down(): void {
		unregister_post_meta( 'post', self::REVISIONED_META_KEY );
		unregister_post_meta( 'post', self::UNREVISIONED_META_KEY );
		parent::tear_down();
	}

	/**
	 * Creates a post by the author.
	 *
	 * @param string $status Post status.
	 * @return int Post ID.
	 */
	private function create_post( string $status ): int {
		return self::factory()->post->create(
			array(
				'post_author'  => self::$author_id,
				'post_content' => '<!-- wp:paragraph --><p>Original content</p><!-- /wp:paragraph -->',
				'post_status'  => $status,
				'post_title'   => 'Original title',
				'post_type'    => 'post',
			)
		);
	}

	/**
	 * Handles an autosave request with the given controller.
	 *
	 * @param int                          $post_id    Post ID.
	 * @param array<string, string>        $meta       Autosaved post meta.
	 * @param WP_REST_Autosaves_Controller $controller Controller handling the request.
	 * @return WP_REST_Response Autosave response.
	 */
	private function dispatch_autosave( int $post_id, array $meta, WP_REST_Autosaves_Controller $controller ): WP_REST_Response {
		$request = new WP_REST_Request( 'POST', "/wp/v2/posts/{$post_id}/autosaves" );
		$request->set_url_params( array( 'id' => $post_id ) );
		$request->set_body_params(
			array(
				'title'   => 'Autosaved title',
				'content' => '<!-- wp:paragraph --><p>Autosaved content<sup data-fn="1"></sup></p><!-- /wp:paragraph -->',
				'meta'    => $meta,
			)
		);

		$response = $controller->create_item( $request );

		if ( is_wp_error( $response ) ) {
			return rest_convert_error_to_response( $response );
		}

		return rest_ensure_response( $response );
	}

	/**
	 * Records the revisioned meta value when the after insert hooks fire.
	 *
	 * @param int $post_id Post ID.
	 */
	public function record_meta_after_insert( int $post_id ): void {
		$this->meta_after_insert[] = get_post_meta( $post_id, self::REVISIONED_META_KEY, true );
	}

	/**
	 * Returns the autosave controllers that update an author's draft directly.
	 *
	 * @return array<string, array{0: class-string<WP_REST_Autosaves_Controller>}>
	 */
	public function data_controllers(): array {
		return array(
			'7.3 controller'         => array( Gutenberg_REST_Autosaves_Controller_7_3::class ),
			'collaboration disabled' => array( Gutenberg_REST_Autosaves_Controller::class ),
		);
	}

	/**
	 * @covers ::create_item
	 * @dataProvider data_controllers
	 *
	 * @param class-string<WP_REST_Autosaves_Controller> $controller_class Controller class.
	 */
	public function test_author_draft_autosave_stores_revisioned_meta( string $controller_class ): void {
		add_filter( 'pre_option_gutenberg-experiments', '__return_empty_array', 11 );

		$post_id   = $this->create_post( 'draft' );
		$footnotes = '[{"id":"1","content":"Footnote text"}]';

		$response = $this->dispatch_autosave(
			$post_id,
			array( self::REVISIONED_META_KEY => $footnotes ),
			new $controller_class( 'post' )
		);

		$this->assertSame( 200, $response->get_status() );
		$data = $response->get_data();
		$this->assertIsArray( $data );
		$this->assertSame( $post_id, $data['id'] );
		$this->assertSame( $footnotes, $data['meta'][ self::REVISIONED_META_KEY ] );
		$this->assertSame( 'Autosaved title', get_post( $post_id )->post_title );
		$this->assertSame( $footnotes, get_post_meta( $post_id, self::REVISIONED_META_KEY, true ) );
		$this->assertFalse( wp_get_post_autosave( $post_id, self::$author_id ) );
	}

	/**
	 * @covers ::create_item
	 */
	public function test_author_draft_autosave_ignores_unrevisioned_meta(): void {
		$post_id = $this->create_post( 'draft' );

		$response = $this->dispatch_autosave(
			$post_id,
			array( self::UNREVISIONED_META_KEY => 'Unrevisioned value' ),
			new Gutenberg_REST_Autosaves_Controller_7_3( 'post' )
		);

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 'Autosaved title', get_post( $post_id )->post_title );
		$this->assertSame( '', get_post_meta( $post_id, self::UNREVISIONED_META_KEY, true ) );
	}

	/**
	 * @covers ::update_parent_draft
	 */
	public function test_author_draft_autosave_fires_after_insert_hooks_once_meta_is_stored(): void {
		$post_id   = $this->create_post( 'draft' );
		$footnotes = '[{"id":"1","content":"Footnote text"}]';

		add_action( 'wp_after_insert_post', array( $this, 'record_meta_after_insert' ) );
		$this->dispatch_autosave(
			$post_id,
			array( self::REVISIONED_META_KEY => $footnotes ),
			new Gutenberg_REST_Autosaves_Controller_7_3( 'post' )
		);
		remove_action( 'wp_after_insert_post', array( $this, 'record_meta_after_insert' ) );

		$this->assertSame( array( $footnotes ), $this->meta_after_insert );
	}

	/**
	 * @covers ::create_item
	 */
	public function test_published_post_autosave_stores_revisioned_meta_on_the_autosave(): void {
		$post_id   = $this->create_post( 'publish' );
		$footnotes = '[{"id":"1","content":"Footnote text"}]';

		$response = $this->dispatch_autosave(
			$post_id,
			array( self::REVISIONED_META_KEY => $footnotes ),
			new Gutenberg_REST_Autosaves_Controller_7_3( 'post' )
		);

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 'Original title', get_post( $post_id )->post_title );
		$this->assertSame( '', get_post_meta( $post_id, self::REVISIONED_META_KEY, true ) );

		$autosave = wp_get_post_autosave( $post_id, self::$author_id );
		$this->assertInstanceOf( WP_Post::class, $autosave );
		$this->assertSame( 'Autosaved title', $autosave->post_title );
		$this->assertSame( $footnotes, get_metadata( 'post', $autosave->ID, self::REVISIONED_META_KEY, true ) );
	}

	/**
	 * @covers ::create_item
	 */
	public function test_other_users_draft_autosave_creates_a_revision(): void {
		$post_id   = $this->create_post( 'draft' );
		$footnotes = '[{"id":"1","content":"Footnote text"}]';

		wp_set_current_user( self::$editor_id );
		$response = $this->dispatch_autosave(
			$post_id,
			array( self::REVISIONED_META_KEY => $footnotes ),
			new Gutenberg_REST_Autosaves_Controller_7_3( 'post' )
		);

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 'Original title', get_post( $post_id )->post_title );
		$this->assertSame( '', get_post_meta( $post_id, self::REVISIONED_META_KEY, true ) );

		$autosave = wp_get_post_autosave( $post_id, self::$editor_id );
		$this->assertInstanceOf( WP_Post::class, $autosave );
		$this->assertSame( $footnotes, get_metadata( 'post', $autosave->ID, self::REVISIONED_META_KEY, true ) );
	}

	/**
	 * @covers ::gutenberg_override_autosaves_rest_controller_7_3
	 */
	public function test_selects_the_controller_for_post_types_using_the_default(): void {
		$args = gutenberg_override_autosaves_rest_controller_7_3( array() );

		$this->assertSame( Gutenberg_REST_Autosaves_Controller_7_3::class, $args['autosave_rest_controller_class'] );
	}

	/**
	 * @covers ::gutenberg_override_autosaves_rest_controller_7_3
	 */
	public function test_keeps_an_explicit_controller(): void {
		$args = gutenberg_override_autosaves_rest_controller_7_3(
			array( 'autosave_rest_controller_class' => Gutenberg_REST_Autosaves_Controller::class )
		);

		$this->assertSame( Gutenberg_REST_Autosaves_Controller::class, $args['autosave_rest_controller_class'] );
	}

	/**
	 * @coversNothing
	 */
	public function test_post_type_autosave_controller_extends_the_7_3_controller(): void {
		$controller = get_post_type_object( 'post' )->get_autosave_rest_controller();

		$this->assertInstanceOf( Gutenberg_REST_Autosaves_Controller_7_3::class, $controller );
	}
}
