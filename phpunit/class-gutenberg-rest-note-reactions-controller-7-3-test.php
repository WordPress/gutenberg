<?php
/**
 * Unit tests covering Gutenberg_REST_Note_Reactions_Controller_7_3 functionality.
 *
 * @package gutenberg
 *
 * @group restapi
 * @group notes
 *
 * @coversDefaultClass Gutenberg_REST_Note_Reactions_Controller_7_3
 */
class Tests_REST_Note_Reactions_Controller_7_3 extends WP_Test_REST_TestCase {

	/**
	 * Editor who can edit the test post.
	 */
	protected static int $editor_id;

	/**
	 * A second editor, whose reactions must be left alone.
	 */
	protected static int $other_editor_id;

	/**
	 * Subscriber who cannot edit the test post.
	 */
	protected static int $subscriber_id;

	/**
	 * Post the notes belong to.
	 */
	protected static int $post_id;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ): void {
		self::$editor_id       = $factory->user->create( array( 'role' => 'editor' ) );
		self::$other_editor_id = $factory->user->create( array( 'role' => 'editor' ) );
		self::$subscriber_id   = $factory->user->create( array( 'role' => 'subscriber' ) );
		self::$post_id         = $factory->post->create( array( 'post_author' => self::$editor_id ) );
	}

	/**
	 * Creates an open note on the test post.
	 *
	 * @param int $parent_id Optional. Parent note ID. Default 0.
	 * @return int Note ID.
	 */
	private function create_note( int $parent_id = 0 ): int {
		return self::factory()->comment->create(
			array(
				'comment_post_ID'  => self::$post_id,
				'comment_parent'   => $parent_id,
				'comment_type'     => 'note',
				'comment_approved' => 0,
				'user_id'          => self::$editor_id,
			)
		);
	}

	/**
	 * Dispatches a request to the reactions route.
	 *
	 * @param string $method  HTTP method.
	 * @param int    $note_id Note ID.
	 * @param string $key     Optional. Emoji key. Default empty, for the collection.
	 * @return WP_REST_Response Response object.
	 */
	private function dispatch( string $method, int $note_id, string $key = '' ): WP_REST_Response {
		$route = '/wp/v2/notes/' . $note_id . '/reactions' . ( $key ? '/' . $key : '' );

		return rest_get_server()->dispatch( new WP_REST_Request( $method, $route ) );
	}

	/**
	 * Reads a nested value from response data, asserting each step exists.
	 *
	 * @param mixed      $data Response data.
	 * @param int|string ...$keys Keys to follow.
	 * @return mixed The value at the end of the path.
	 */
	private function get_path( $data, ...$keys ) {
		foreach ( $keys as $key ) {
			$this->assertIsArray( $data );
			$this->assertArrayHasKey( $key, $data );
			$data = $data[ $key ];
		}

		return $data;
	}

	/**
	 * @coversNothing
	 */
	public function test_register_routes(): void {
		$routes = rest_get_server()->get_routes();

		$this->assertArrayHasKey( '/wp/v2/notes/(?P<parent>[\d]+)/reactions', $routes );
		$this->assertArrayHasKey( '/wp/v2/notes/(?P<parent>[\d]+)/reactions/(?P<key>[\da-f]+)', $routes );
	}

	/**
	 * @covers ::update_item
	 */
	public function test_add_reaction_returns_summary(): void {
		wp_set_current_user( self::$editor_id );
		$note_id = $this->create_note();

		$response = $this->dispatch( 'PUT', $note_id, '2764' );

		$this->assertSame( 200, $response->get_status() );
		$data = $response->get_data();
		$this->assertSame( $note_id, $this->get_path( $data, 'note' ) );
		$this->assertSame( 1, $this->get_path( $data, 'reactions', '2764', 'count' ) );

		$reaction_id = $this->get_path( $data, 'reactions', '2764', 'current_user_reaction' );
		$this->assertIsInt( $reaction_id );
		$reaction = get_comment( $reaction_id );
		$this->assertInstanceOf( WP_Comment::class, $reaction );
		$this->assertSame( 'reaction', $reaction->comment_type );
		$this->assertSame( '2764', $reaction->comment_content );
		$this->assertSame( (string) self::$editor_id, $reaction->user_id );
		$this->assertSame( '1', $reaction->comment_approved );
	}

	/**
	 * @covers ::update_item
	 */
	public function test_add_reaction_twice_keeps_one(): void {
		wp_set_current_user( self::$editor_id );
		$note_id = $this->create_note();

		$first  = $this->dispatch( 'PUT', $note_id, '1f389' )->get_data();
		$second = $this->dispatch( 'PUT', $note_id, '1f389' )->get_data();

		$this->assertSame( 1, $this->get_path( $second, 'reactions', '1f389', 'count' ) );
		$this->assertSame(
			$this->get_path( $first, 'reactions', '1f389', 'current_user_reaction' ),
			$this->get_path( $second, 'reactions', '1f389', 'current_user_reaction' )
		);
	}

	/**
	 * @covers ::register_routes
	 */
	public function test_add_reaction_rejects_unknown_key(): void {
		wp_set_current_user( self::$editor_id );
		$note_id = $this->create_note();

		$this->assertErrorResponse( 'rest_invalid_param', $this->dispatch( 'PUT', $note_id, 'abc123' ), 400 );
	}

	/**
	 * @covers ::update_item
	 */
	public function test_add_reaction_to_resolved_thread_is_rejected(): void {
		wp_set_current_user( self::$editor_id );
		$note_id  = $this->create_note();
		$reply_id = $this->create_note( $note_id );
		wp_set_comment_status( $note_id, 'approve' );

		$this->assertErrorResponse( 'rest_comment_invalid_parent', $this->dispatch( 'PUT', $note_id, '2764' ), 400 );
		$this->assertErrorResponse( 'rest_comment_invalid_parent', $this->dispatch( 'PUT', $reply_id, '2764' ), 400 );
	}

	/**
	 * @covers ::update_item
	 */
	public function test_add_reaction_to_trashed_note_is_rejected(): void {
		wp_set_current_user( self::$editor_id );
		$note_id = $this->create_note();
		wp_trash_comment( $note_id );

		$this->assertErrorResponse( 'rest_comment_invalid_parent', $this->dispatch( 'PUT', $note_id, '2764' ), 400 );
	}

	/**
	 * @covers ::update_item_permissions_check
	 */
	public function test_add_reaction_on_trashed_post_is_rejected(): void {
		wp_set_current_user( self::$editor_id );
		$note_id = $this->create_note();
		wp_trash_post( self::$post_id );

		$response = $this->dispatch( 'PUT', $note_id, '2764' );

		wp_untrash_post( self::$post_id );
		$this->assertErrorResponse( 'rest_note_trash_post', $response, 403 );
	}

	/**
	 * @covers ::get_note
	 */
	public function test_requires_login(): void {
		$note_id = $this->create_note();

		$this->assertErrorResponse( 'rest_not_logged_in', $this->dispatch( 'GET', $note_id ), 401 );
		$this->assertErrorResponse( 'rest_not_logged_in', $this->dispatch( 'PUT', $note_id, '2764' ), 401 );
		$this->assertErrorResponse( 'rest_not_logged_in', $this->dispatch( 'DELETE', $note_id, '2764' ), 401 );
	}

	/**
	 * @covers ::get_note
	 */
	public function test_requires_edit_access_to_the_post(): void {
		$note_id = $this->create_note();
		wp_set_current_user( self::$subscriber_id );

		$this->assertErrorResponse( 'rest_cannot_read_notes', $this->dispatch( 'GET', $note_id ), 403 );
		$this->assertErrorResponse( 'rest_cannot_read_notes', $this->dispatch( 'PUT', $note_id, '2764' ), 403 );
	}

	/**
	 * @covers ::get_note
	 */
	public function test_ordinary_comment_is_not_a_note(): void {
		wp_set_current_user( self::$editor_id );
		$comment_id = self::factory()->comment->create( array( 'comment_post_ID' => self::$post_id ) );

		$this->assertErrorResponse( 'rest_note_invalid_id', $this->dispatch( 'PUT', $comment_id, '2764' ), 404 );
	}

	/**
	 * @covers ::delete_item
	 */
	public function test_remove_reaction_leaves_other_users_alone(): void {
		$note_id = $this->create_note();

		wp_set_current_user( self::$other_editor_id );
		$this->dispatch( 'PUT', $note_id, '1f44d' );

		wp_set_current_user( self::$editor_id );
		$this->dispatch( 'PUT', $note_id, '1f44d' );
		$response = $this->dispatch( 'DELETE', $note_id, '1f44d' );

		$this->assertSame( 200, $response->get_status() );
		$data = $response->get_data();
		$this->assertSame( 1, $this->get_path( $data, 'reactions', '1f44d', 'count' ) );
		$this->assertSame( 0, $this->get_path( $data, 'reactions', '1f44d', 'current_user_reaction' ) );
	}

	/**
	 * @covers ::delete_item
	 */
	public function test_remove_missing_reaction_changes_nothing(): void {
		wp_set_current_user( self::$editor_id );
		$note_id = $this->create_note();

		$response = $this->dispatch( 'DELETE', $note_id, '1f440' );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( array(), $this->get_path( $response->get_data(), 'reactions' ) );
	}

	/**
	 * @covers ::delete_item_permissions_check
	 */
	public function test_remove_reaction_from_resolved_thread_is_rejected(): void {
		wp_set_current_user( self::$editor_id );
		$note_id = $this->create_note();
		$this->dispatch( 'PUT', $note_id, '2764' );
		wp_set_comment_status( $note_id, 'approve' );

		$this->assertErrorResponse( 'rest_cannot_delete', $this->dispatch( 'DELETE', $note_id, '2764' ), 403 );
	}

	/**
	 * @covers ::get_items
	 */
	public function test_summary_matches_the_comments_route(): void {
		wp_set_current_user( self::$editor_id );
		$note_id = $this->create_note();
		$this->dispatch( 'PUT', $note_id, '2764' );
		$this->dispatch( 'PUT', $note_id, '1f680' );

		$summary = $this->dispatch( 'GET', $note_id )->get_data();

		$request = new WP_REST_Request( 'GET', '/wp/v2/comments/' . $note_id );
		$request->set_param( 'context', 'edit' );
		$comment = rest_get_server()->dispatch( $request )->get_data();

		$this->assertSame( $this->get_path( $comment, 'reaction_summary' ), $this->get_path( $summary, 'reactions' ) );
	}

	/**
	 * @covers ::get_items
	 * @covers Gutenberg_Note_Reactions_7_3::get_reactors
	 */
	public function test_get_items_lists_reactors_by_emoji(): void {
		$note_id = $this->create_note();

		wp_set_current_user( self::$other_editor_id );
		$this->dispatch( 'PUT', $note_id, '2764' );

		wp_set_current_user( self::$editor_id );
		$this->dispatch( 'PUT', $note_id, '2764' );
		$this->dispatch( 'PUT', $note_id, '1f680' );

		$data = $this->dispatch( 'GET', $note_id )->get_data();

		$other_editor = get_userdata( self::$other_editor_id );
		$editor       = get_userdata( self::$editor_id );
		$this->assertInstanceOf( WP_User::class, $other_editor );
		$this->assertInstanceOf( WP_User::class, $editor );

		$this->assertSame(
			array(
				'2764'  => array(
					array(
						'id'   => self::$other_editor_id,
						'name' => $other_editor->display_name,
					),
					array(
						'id'   => self::$editor_id,
						'name' => $editor->display_name,
					),
				),
				'1f680' => array(
					array(
						'id'   => self::$editor_id,
						'name' => $editor->display_name,
					),
				),
			),
			$this->get_path( $data, 'reactors' )
		);
	}

	/**
	 * @covers ::delete_item
	 */
	public function test_remove_reaction_drops_the_user_from_reactors(): void {
		$note_id = $this->create_note();

		wp_set_current_user( self::$other_editor_id );
		$this->dispatch( 'PUT', $note_id, '1f44d' );

		wp_set_current_user( self::$editor_id );
		$this->dispatch( 'PUT', $note_id, '1f44d' );
		$data = $this->dispatch( 'DELETE', $note_id, '1f44d' )->get_data();

		$other_editor = get_userdata( self::$other_editor_id );
		$this->assertInstanceOf( WP_User::class, $other_editor );

		$this->assertSame(
			array(
				array(
					'id'   => self::$other_editor_id,
					'name' => $other_editor->display_name,
				),
			),
			$this->get_path( $data, 'reactors', '1f44d' )
		);
	}

	/**
	 * @covers Gutenberg_REST_Notes_Controller_7_3::get_items
	 */
	public function test_notes_route_includes_reaction_summaries_for_replies(): void {
		wp_set_current_user( self::$editor_id );
		$note_id  = $this->create_note();
		$reply_id = $this->create_note( $note_id );
		$this->dispatch( 'PUT', $reply_id, '1f604' );

		$request = new WP_REST_Request( 'GET', '/wp/v2/notes' );
		$request->set_param( 'post', self::$post_id );
		$threads = rest_get_server()->dispatch( $request )->get_data();

		$this->assertSame( array(), $this->get_path( $threads, 0, 'reaction_summary' ) );
		$this->assertSame( 1, $this->get_path( $threads, 0, 'replies', 0, 'reaction_summary', '1f604', 'count' ) );
	}

	/**
	 * @covers ::get_items
	 */
	public function test_note_on_a_missing_post_is_rejected(): void {
		$contributor_id = self::factory()->user->create( array( 'role' => 'contributor' ) );
		$note_id        = self::factory()->comment->create(
			array(
				'comment_post_ID' => PHP_INT_MAX,
				'comment_type'    => 'note',
				'user_id'         => self::$editor_id,
			)
		);

		wp_set_current_user( $contributor_id );

		$this->assertErrorResponse( 'rest_post_invalid_id', $this->dispatch( 'GET', $note_id ), 404 );
		$this->assertErrorResponse( 'rest_post_invalid_id', $this->dispatch( 'PUT', $note_id, '2764' ), 404 );
	}

	/**
	 * @covers ::update_item
	 */
	public function test_note_on_a_post_type_without_notes_is_rejected(): void {
		register_post_type(
			'no_notes',
			array(
				'show_in_rest' => true,
				'supports'     => array( 'title', 'editor' ),
			)
		);
		$post_id = self::factory()->post->create(
			array(
				'post_type'   => 'no_notes',
				'post_author' => self::$editor_id,
			)
		);
		$note_id = self::factory()->comment->create(
			array(
				'comment_post_ID' => $post_id,
				'comment_type'    => 'note',
				'user_id'         => self::$editor_id,
			)
		);

		wp_set_current_user( self::$editor_id );

		$this->assertErrorResponse( 'rest_note_not_supported_post_type', $this->dispatch( 'PUT', $note_id, '2764' ), 403 );

		unregister_post_type( 'no_notes' );
	}
}
