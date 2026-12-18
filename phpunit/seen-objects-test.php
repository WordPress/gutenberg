<?php
/**
 * Tests for tracking which objects each user has seen.
 *
 * @package gutenberg
 */

/**
 * @group restapi
 */
class Gutenberg_Seen_Objects_Test extends WP_Test_REST_TestCase {

	/**
	 * Editor user ID.
	 */
	private static int $editor_id;

	/**
	 * Second editor user ID.
	 */
	private static int $other_editor_id;

	/**
	 * Subscriber user ID.
	 */
	private static int $subscriber_id;

	/**
	 * Post ID.
	 */
	private static int $post_id;

	/**
	 * Note ID.
	 */
	private static int $note_id;

	/**
	 * Reply ID.
	 */
	private static int $reply_id;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ): void {
		self::$editor_id       = $factory->user->create( array( 'role' => 'editor' ) );
		self::$other_editor_id = $factory->user->create( array( 'role' => 'editor' ) );
		self::$subscriber_id   = $factory->user->create( array( 'role' => 'subscriber' ) );
		self::$post_id         = $factory->post->create( array( 'post_author' => self::$editor_id ) );
		self::$note_id         = $factory->comment->create(
			array(
				'comment_post_ID'  => self::$post_id,
				'comment_type'     => 'note',
				'comment_approved' => '0',
				'user_id'          => self::$other_editor_id,
			)
		);
		self::$reply_id        = $factory->comment->create(
			array(
				'comment_post_ID'  => self::$post_id,
				'comment_type'     => 'note',
				'comment_approved' => '0',
				'comment_parent'   => self::$note_id,
				'user_id'          => self::$other_editor_id,
			)
		);
	}

	public function set_up(): void {
		parent::set_up();
		wp_set_current_user( self::$editor_id );
	}

	/**
	 * Dispatches a request to mark objects as seen.
	 *
	 * @param array<string, mixed> $params Request body.
	 * @return WP_REST_Response The response.
	 */
	private function mark_seen_request( array $params ): WP_REST_Response {
		$request = new WP_REST_Request( 'POST', '/wp/v2/seen' );
		$request->set_body_params( $params );
		return rest_get_server()->dispatch( $request );
	}

	/**
	 * Returns the `seen` field of a comment fetched in the edit context.
	 *
	 * @param int $comment_id Comment ID.
	 * @return mixed The field value.
	 */
	private function get_comment_seen_field( int $comment_id ) {
		$request = new WP_REST_Request( 'GET', '/wp/v2/comments/' . $comment_id );
		$request->set_query_params( array( 'context' => 'edit' ) );
		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status(), 'The request should succeed.' );

		$data = $response->get_data();
		$this->assertIsArray( $data );
		$this->assertArrayHasKey( 'seen', $data );
		return $data['seen'];
	}

	/**
	 * @dataProvider data_object_types
	 *
	 * @param string $object_type Object type.
	 */
	public function test_object_is_seen_only_by_the_user_who_marked_it( string $object_type ): void {
		$object_id = $this->create_object( $object_type );

		$this->assertFalse( gutenberg_is_object_seen( $object_type, $object_id, self::$editor_id ) );
		$this->assertTrue( gutenberg_mark_object_seen( $object_type, $object_id, self::$editor_id ) );

		$this->assertTrue( gutenberg_is_object_seen( $object_type, $object_id, self::$editor_id ) );
		$this->assertFalse( gutenberg_is_object_seen( $object_type, $object_id, self::$other_editor_id ) );
	}

	/**
	 * @return array<string, array{string}>
	 */
	public function data_object_types(): array {
		return array(
			'post'    => array( 'post' ),
			'comment' => array( 'comment' ),
			'term'    => array( 'term' ),
		);
	}

	/**
	 * Creates an object of the given type.
	 *
	 * @param string $object_type Object type.
	 * @return int Object ID.
	 */
	private function create_object( string $object_type ): int {
		switch ( $object_type ) {
			case 'post':
				return self::factory()->post->create();
			case 'comment':
				return self::factory()->comment->create( array( 'comment_post_ID' => self::$post_id ) );
			default:
				return self::factory()->term->create();
		}
	}

	public function test_defaults_to_the_current_user(): void {
		$this->assertTrue( gutenberg_mark_object_seen( 'comment', self::$note_id ) );

		$this->assertTrue( gutenberg_is_object_seen( 'comment', self::$note_id ) );
		$this->assertTrue( gutenberg_is_object_seen( 'comment', self::$note_id, self::$editor_id ) );
	}

	public function test_marking_twice_stores_one_row(): void {
		gutenberg_mark_object_seen( 'comment', self::$note_id, self::$editor_id );
		gutenberg_mark_object_seen( 'comment', self::$note_id, self::$editor_id );
		gutenberg_mark_object_seen( 'comment', self::$note_id, self::$other_editor_id );

		$this->assertEqualSets(
			array( self::$editor_id, self::$other_editor_id ),
			array_map( 'intval', get_comment_meta( self::$note_id, '_wp_seen_by' ) )
		);
	}

	public function test_unmarking_removes_only_that_users_row(): void {
		gutenberg_mark_object_seen( 'comment', self::$note_id, self::$editor_id );
		gutenberg_mark_object_seen( 'comment', self::$note_id, self::$other_editor_id );

		$this->assertTrue( gutenberg_unmark_object_seen( 'comment', self::$note_id, self::$editor_id ) );

		$this->assertFalse( gutenberg_is_object_seen( 'comment', self::$note_id, self::$editor_id ) );
		$this->assertTrue( gutenberg_is_object_seen( 'comment', self::$note_id, self::$other_editor_id ) );
	}

	public function test_rejects_unknown_types_missing_objects_and_no_user(): void {
		$this->assertFalse( gutenberg_mark_object_seen( 'user', self::$editor_id, self::$editor_id ) );
		$this->assertFalse( gutenberg_mark_object_seen( 'comment', PHP_INT_MAX, self::$editor_id ) );

		wp_set_current_user( 0 );
		$this->assertFalse( gutenberg_mark_object_seen( 'comment', self::$note_id ) );
		$this->assertFalse( gutenberg_is_object_seen( 'comment', self::$note_id ) );
	}

	public function test_deleting_a_user_removes_their_rows(): void {
		$user_id = self::factory()->user->create( array( 'role' => 'editor' ) );
		$term_id = self::factory()->term->create();
		gutenberg_mark_object_seen( 'post', self::$post_id, $user_id );
		gutenberg_mark_object_seen( 'comment', self::$note_id, $user_id );
		gutenberg_mark_object_seen( 'term', $term_id, $user_id );
		gutenberg_mark_object_seen( 'comment', self::$note_id, self::$editor_id );

		if ( is_multisite() ) {
			wpmu_delete_user( $user_id );
		} else {
			wp_delete_user( $user_id );
		}

		$this->assertSame( array(), get_post_meta( self::$post_id, '_wp_seen_by' ) );
		$this->assertSame( array(), get_term_meta( $term_id, '_wp_seen_by' ) );
		$this->assertSame(
			array( self::$editor_id ),
			array_map( 'intval', get_comment_meta( self::$note_id, '_wp_seen_by' ) ),
			'Rows of other users should be kept.'
		);
	}

	public function test_comment_seen_field_is_for_the_current_user(): void {
		$this->assertFalse( $this->get_comment_seen_field( self::$note_id ) );

		gutenberg_mark_object_seen( 'comment', self::$note_id, self::$editor_id );
		$this->assertTrue( $this->get_comment_seen_field( self::$note_id ) );

		wp_set_current_user( self::$other_editor_id );
		$this->assertFalse( $this->get_comment_seen_field( self::$note_id ) );
	}

	public function test_comment_seen_field_is_left_out_of_the_view_context(): void {
		$comment_id = self::factory()->comment->create( array( 'comment_post_ID' => self::$post_id ) );
		$response   = rest_get_server()->dispatch( new WP_REST_Request( 'GET', '/wp/v2/comments/' . $comment_id ) );

		$this->assertSame( 200, $response->get_status() );
		$this->assertIsArray( $response->get_data() );
		$this->assertArrayNotHasKey( 'seen', $response->get_data() );
	}

	public function test_route_marks_several_objects_as_seen(): void {
		$response = $this->mark_seen_request(
			array(
				'object_type' => 'comment',
				'ids'         => array( self::$note_id, self::$reply_id ),
			)
		);

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame(
			array(
				'object_type' => 'comment',
				'ids'         => array( self::$note_id, self::$reply_id ),
				'seen'        => true,
			),
			$response->get_data()
		);
		$this->assertTrue( gutenberg_is_object_seen( 'comment', self::$note_id, self::$editor_id ) );
		$this->assertTrue( gutenberg_is_object_seen( 'comment', self::$reply_id, self::$editor_id ) );
		$this->assertFalse( gutenberg_is_object_seen( 'comment', self::$note_id, self::$other_editor_id ) );
	}

	public function test_route_marks_objects_as_not_seen(): void {
		gutenberg_mark_object_seen( 'comment', self::$note_id, self::$editor_id );

		$response = $this->mark_seen_request(
			array(
				'object_type' => 'comment',
				'ids'         => array( self::$note_id ),
				'seen'        => false,
			)
		);

		$this->assertSame( 200, $response->get_status() );
		$this->assertFalse( gutenberg_is_object_seen( 'comment', self::$note_id, self::$editor_id ) );
	}

	public function test_route_requires_a_logged_in_user(): void {
		wp_set_current_user( 0 );

		$response = $this->mark_seen_request(
			array(
				'object_type' => 'post',
				'ids'         => array( self::$post_id ),
			)
		);

		$this->assertErrorResponse( 'rest_not_logged_in', $response, 401 );
	}

	public function test_route_refuses_a_note_the_user_cannot_read(): void {
		wp_set_current_user( self::$subscriber_id );

		$response = $this->mark_seen_request(
			array(
				'object_type' => 'comment',
				'ids'         => array( self::$note_id ),
			)
		);

		$this->assertErrorResponse( 'rest_cannot_read', $response, 403 );
		$this->assertFalse( gutenberg_is_object_seen( 'comment', self::$note_id, self::$subscriber_id ) );
	}

	public function test_route_marks_nothing_when_one_object_is_missing(): void {
		$response = $this->mark_seen_request(
			array(
				'object_type' => 'comment',
				'ids'         => array( self::$note_id, PHP_INT_MAX ),
			)
		);

		$this->assertErrorResponse( 'rest_seen_object_not_found', $response, 404 );
		$this->assertFalse( gutenberg_is_object_seen( 'comment', self::$note_id, self::$editor_id ) );
	}

	public function test_route_rejects_an_unknown_object_type(): void {
		$response = $this->mark_seen_request(
			array(
				'object_type' => 'user',
				'ids'         => array( self::$editor_id ),
			)
		);

		$this->assertErrorResponse( 'rest_invalid_param', $response, 400 );
	}
}
