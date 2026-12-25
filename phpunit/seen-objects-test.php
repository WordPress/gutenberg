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

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ): void {
		self::$editor_id       = self::id( $factory->user->create( array( 'role' => 'editor' ) ) );
		self::$other_editor_id = self::id( $factory->user->create( array( 'role' => 'editor' ) ) );
		self::$subscriber_id   = self::id( $factory->user->create( array( 'role' => 'subscriber' ) ) );
		self::$post_id         = self::id( $factory->post->create( array( 'post_author' => self::$editor_id ) ) );
		self::$note_id         = self::id(
			$factory->comment->create(
				array(
					'comment_post_ID'  => self::$post_id,
					'comment_type'     => 'note',
					'comment_approved' => '0',
					'user_id'          => self::$other_editor_id,
				)
			)
		);
	}

	/**
	 * Returns the ID a factory created, failing the test if it returned an error.
	 *
	 * @param int|WP_Error $id Factory result.
	 * @return int The ID.
	 */
	private static function id( $id ): int {
		self::assertIsInt( $id );
		return $id;
	}

	/**
	 * Returns the IDs of the users who have seen an object, one per stored row.
	 *
	 * @param string $meta_type Meta type of the object.
	 * @param int    $object_id Object ID.
	 * @return int[] User IDs.
	 */
	private static function get_seen_by( string $meta_type, int $object_id ): array {
		$rows = get_metadata( $meta_type, $object_id, '_wp_seen_by' );
		self::assertIsArray( $rows );
		return array_map( 'absint', $rows );
	}

	public function set_up(): void {
		parent::set_up();
		wp_set_current_user( self::$editor_id );
	}

	/**
	 * Dispatches a request that sets the `seen` field of a comment.
	 *
	 * @param int  $comment_id Comment ID.
	 * @param bool $seen       Value of the field.
	 * @return WP_REST_Response The response.
	 */
	private function set_comment_seen_request( int $comment_id, bool $seen ): WP_REST_Response {
		$request = new WP_REST_Request( 'POST', '/wp/v2/comments/' . $comment_id );
		$request->set_body_params( array( 'seen' => $seen ) );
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
				return self::id( self::factory()->post->create() );
			case 'comment':
				return self::id( self::factory()->comment->create( array( 'comment_post_ID' => self::$post_id ) ) );
			default:
				return self::id( self::factory()->term->create() );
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
			self::get_seen_by( 'comment', self::$note_id )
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

	public function test_unseen_object_post_ids_lists_each_post_with_unseen_comments_once(): void {
		$seen_post_id   = self::id( self::factory()->post->create() );
		$unseen_post_id = self::id( self::factory()->post->create() );
		$seen_id        = self::id( self::factory()->comment->create( array( 'comment_post_ID' => $seen_post_id ) ) );
		$partly_seen_id = self::id( self::factory()->comment->create( array( 'comment_post_ID' => $unseen_post_id ) ) );
		self::factory()->comment->create_many( 2, array( 'comment_post_ID' => $unseen_post_id ) );
		gutenberg_mark_object_seen( 'comment', $seen_id, self::$editor_id );
		gutenberg_mark_object_seen( 'comment', $partly_seen_id, self::$editor_id );

		$args = array( 'post__in' => array( $seen_post_id, $unseen_post_id ) );

		$this->assertSame( array( $unseen_post_id ), gutenberg_get_unseen_object_post_ids( 'comment', $args ), 'The user should default to the current user.' );
		$this->assertEqualSets(
			array( $seen_post_id, $unseen_post_id ),
			gutenberg_get_unseen_object_post_ids( 'comment', $args, self::$other_editor_id ),
			'Comments seen by someone else should still be unseen.'
		);
	}

	public function test_unseen_object_post_ids_only_checks_comments_matching_the_query(): void {
		$comment_post_id = self::id( self::factory()->post->create() );
		self::factory()->comment->create( array( 'comment_post_ID' => $comment_post_id ) );

		$this->assertSame( array( self::$post_id ), gutenberg_get_unseen_object_post_ids( 'comment', array( 'type' => 'note' ) ) );
		$this->assertSame(
			array(),
			gutenberg_get_unseen_object_post_ids(
				'comment',
				array(
					'type'           => 'note',
					'author__not_in' => array( self::$other_editor_id ),
				)
			)
		);
	}

	public function test_unseen_object_post_ids_ignores_arguments_that_change_the_result_format(): void {
		foreach ( array( array( 'count' => true ), array( 'fields' => 'ids' ), array( 'hierarchical' => 'threaded' ) ) as $args ) {
			$this->assertSame( array( self::$post_id ), gutenberg_get_unseen_object_post_ids( 'comment', array_merge( array( 'type' => 'note' ), $args ) ) );
		}
	}

	public function test_unseen_object_post_ids_lists_unseen_posts(): void {
		$seen_id   = self::id( self::factory()->post->create() );
		$unseen_id = self::id( self::factory()->post->create() );
		gutenberg_mark_object_seen( 'post', $seen_id, self::$editor_id );

		$this->assertSame( array( $unseen_id ), gutenberg_get_unseen_object_post_ids( 'post', array( 'post__in' => array( $seen_id, $unseen_id ) ) ) );
	}

	public function test_unseen_object_post_ids_does_not_limit_the_number_of_posts(): void {
		update_option( 'posts_per_page', 2 );
		$post_ids = self::factory()->post->create_many( 3 );

		$this->assertEqualSets( $post_ids, gutenberg_get_unseen_object_post_ids( 'post', array( 'post__in' => $post_ids ) ) );
	}

	public function test_unseen_object_post_ids_lists_the_post_of_an_unseen_revision(): void {
		$revision_id = wp_save_post_revision( self::$post_id );
		$this->assertIsInt( $revision_id );
		$args = array(
			'post_type'   => 'revision',
			'post_status' => 'inherit',
			'post_parent' => self::$post_id,
		);

		$this->assertSame( array( self::$post_id ), gutenberg_get_unseen_object_post_ids( 'post', $args ) );

		gutenberg_mark_object_seen( 'post', $revision_id, self::$editor_id );
		$this->assertSame( array(), gutenberg_get_unseen_object_post_ids( 'post', $args ) );
	}

	public function test_unseen_object_post_ids_lists_the_requested_posts_of_an_unseen_term(): void {
		$seen_term_id   = self::id( self::factory()->term->create( array( 'taxonomy' => 'post_tag' ) ) );
		$unseen_term_id = self::id( self::factory()->term->create( array( 'taxonomy' => 'post_tag' ) ) );
		$seen_post_id   = self::id( self::factory()->post->create() );
		$draft_ids      = self::factory()->post->create_many( 3, array( 'post_status' => 'draft' ) );
		wp_set_object_terms( $seen_post_id, $seen_term_id, 'post_tag' );
		foreach ( $draft_ids as $draft_id ) {
			wp_set_object_terms( self::id( $draft_id ), array( $seen_term_id, $unseen_term_id ), 'post_tag' );
		}
		gutenberg_mark_object_seen( 'term', $seen_term_id, self::$editor_id );

		$this->assertEqualSets(
			array( $draft_ids[0], $draft_ids[1] ),
			gutenberg_get_unseen_object_post_ids(
				'term',
				array(
					'taxonomy'   => 'post_tag',
					'object_ids' => array( $seen_post_id, $draft_ids[0], $draft_ids[1] ),
				)
			)
		);
	}

	public function test_unseen_object_post_ids_needs_posts_to_check_terms(): void {
		wp_set_object_terms( self::$post_id, self::id( self::factory()->term->create( array( 'taxonomy' => 'post_tag' ) ) ), 'post_tag' );

		$this->assertSame( array(), gutenberg_get_unseen_object_post_ids( 'term', array( 'taxonomy' => 'post_tag' ) ) );
	}

	/**
	 * @dataProvider data_object_types
	 *
	 * @param string $object_type Object type.
	 */
	public function test_unseen_object_post_ids_does_not_query_meta_per_object( string $object_type ): void {
		$post_ids = self::factory()->post->create_many( 5 );
		foreach ( $post_ids as $post_id ) {
			self::factory()->comment->create( array( 'comment_post_ID' => $post_id ) );
			wp_set_object_terms( self::id( $post_id ), "tag-$post_id", 'post_tag' );
		}
		$args = array(
			'post'    => array( 'post__in' => $post_ids ),
			'comment' => array( 'post__in' => $post_ids ),
			'term'    => array(
				'taxonomy'   => 'post_tag',
				'object_ids' => $post_ids,
			),
		);
		wp_cache_flush();

		$meta_table   = _get_meta_table( $object_type );
		$meta_queries = 0;
		$count_query  = static function ( string $query ) use ( &$meta_queries, $meta_table ): string {
			$meta_queries += is_string( $meta_table ) && str_contains( $query, $meta_table ) ? 1 : 0;
			return $query;
		};
		add_filter( 'query', $count_query );
		$unseen = gutenberg_get_unseen_object_post_ids( $object_type, $args[ $object_type ] );
		remove_filter( 'query', $count_query );

		$this->assertEqualSets( $post_ids, $unseen );
		$this->assertSame( 1, $meta_queries );
	}

	public function test_unseen_object_post_ids_is_empty_for_unknown_types_and_no_user(): void {
		$this->assertSame( array(), gutenberg_get_unseen_object_post_ids( 'user' ) );

		wp_set_current_user( 0 );
		$this->assertSame( array(), gutenberg_get_unseen_object_post_ids( 'comment', array( 'type' => 'note' ) ) );
	}

	public function test_deleting_a_user_removes_their_rows(): void {
		$user_id = self::id( self::factory()->user->create( array( 'role' => 'editor' ) ) );
		$term_id = self::id( self::factory()->term->create() );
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
			self::get_seen_by( 'comment', self::$note_id ),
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
		$comment_id = self::id( self::factory()->comment->create( array( 'comment_post_ID' => self::$post_id ) ) );
		$response   = rest_get_server()->dispatch( new WP_REST_Request( 'GET', '/wp/v2/comments/' . $comment_id ) );

		$this->assertSame( 200, $response->get_status() );
		$this->assertIsArray( $response->get_data() );
		$this->assertArrayNotHasKey( 'seen', $response->get_data() );
	}

	public function test_comment_seen_field_marks_the_comment_for_the_current_user(): void {
		$comment = get_comment( self::$note_id );
		$this->assertInstanceOf( WP_Comment::class, $comment );
		$content  = $comment->comment_content;
		$response = $this->set_comment_seen_request( self::$note_id, true );

		$this->assertSame( 200, $response->get_status() );
		$data = $response->get_data();
		$this->assertIsArray( $data );
		$this->assertTrue( $data['seen'] );
		$this->assertTrue( gutenberg_is_object_seen( 'comment', self::$note_id, self::$editor_id ) );
		$this->assertFalse( gutenberg_is_object_seen( 'comment', self::$note_id, self::$other_editor_id ) );
		$comment = get_comment( self::$note_id );
		$this->assertInstanceOf( WP_Comment::class, $comment );
		$this->assertSame( $content, $comment->comment_content, 'The comment itself should not change.' );
	}

	public function test_comment_seen_field_marks_the_comment_as_not_seen(): void {
		gutenberg_mark_object_seen( 'comment', self::$note_id, self::$editor_id );

		$response = $this->set_comment_seen_request( self::$note_id, false );

		$this->assertSame( 200, $response->get_status() );
		$this->assertFalse( gutenberg_is_object_seen( 'comment', self::$note_id, self::$editor_id ) );
	}

	public function test_comment_seen_field_follows_the_comment_permissions(): void {
		wp_set_current_user( self::$subscriber_id );

		$response = $this->set_comment_seen_request( self::$note_id, true );

		$this->assertErrorResponse( 'rest_cannot_edit', $response, 403 );
		$this->assertFalse( gutenberg_is_object_seen( 'comment', self::$note_id, self::$subscriber_id ) );
	}

	public function test_comment_seen_field_requires_a_logged_in_user(): void {
		wp_set_current_user( 0 );

		$response = $this->set_comment_seen_request( self::$note_id, true );

		$this->assertErrorResponse( 'rest_cannot_edit', $response, 401 );
		$this->assertSame( array(), get_comment_meta( self::$note_id, '_wp_seen_by' ) );
	}

	/**
	 * @group multisite
	 * @group ms-required
	 */
	public function test_deleting_a_network_user_removes_their_rows_on_every_site(): void {
		$user_id = self::id( self::factory()->user->create( array( 'role' => 'editor' ) ) );
		$blog_id = self::id( self::factory()->blog->create() );
		add_user_to_blog( $blog_id, $user_id, 'editor' );

		switch_to_blog( $blog_id );
		$other_site_post_id = self::id( self::factory()->post->create() );
		gutenberg_mark_object_seen( 'post', $other_site_post_id, $user_id );
		gutenberg_mark_object_seen( 'post', $other_site_post_id, self::$editor_id );
		restore_current_blog();

		wpmu_delete_user( $user_id );

		switch_to_blog( $blog_id );
		$seen_by = self::get_seen_by( 'post', $other_site_post_id );
		restore_current_blog();

		$this->assertSame( array( self::$editor_id ), $seen_by );
	}
}
