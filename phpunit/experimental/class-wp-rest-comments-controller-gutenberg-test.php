<?php
/**
 * Unit tests covering WP_Test_REST_Comments_Controller_Gutenberg functionality.
 *
 * @package gutenberg
 */
class WP_Test_REST_Comments_Controller_Gutenberg extends WP_Test_REST_TestCase {
	protected static $admin_id;
	protected static $editor_id;
	protected static $contributor_id;
	protected static $subscriber_id;
	protected static $author_id;
	protected static $moderator_id;
	protected static $user_ids = array();
	protected static $post_id;
	protected static $num_notes = 10;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		add_role(
			'comment_moderator',
			'Comment Moderator',
			array(
				'read'              => true,
				'moderate_comments' => true,
			)
		);

		self::$admin_id       = $factory->user->create(
			array(
				'role' => 'administrator',
			)
		);
		self::$editor_id      = $factory->user->create(
			array(
				'role' => 'editor',
			)
		);
		self::$contributor_id = $factory->user->create(
			array(
				'role' => 'contributor',
			)
		);
		self::$subscriber_id  = $factory->user->create(
			array(
				'role' => 'subscriber',
			)
		);
		self::$author_id      = $factory->user->create(
			array(
				'role' => 'author',
			)
		);
		self::$moderator_id   = $factory->user->create(
			array(
				'role' => 'comment_moderator',
			)
		);

		self::$user_ids = array(
			'administrator' => self::$admin_id,
			'editor'        => self::$editor_id,
			'contributor'   => self::$contributor_id,
			'subscriber'    => self::$subscriber_id,
			'author'        => self::$author_id,
		);
	}

	public static function wpTearDownAfterClass() {
		remove_role( 'comment_moderator' );

		self::delete_user( self::$admin_id );
		self::delete_user( self::$editor_id );
		self::delete_user( self::$contributor_id );
		self::delete_user( self::$subscriber_id );
		self::delete_user( self::$author_id );
		self::delete_user( self::$moderator_id );
	}

	/**
	 * Create a test post with note.
	 *
	 * @param int $user_id Post author's user ID.
	 * @return int Post ID.
	 */
	protected function create_test_post_with_note( $role ) {
		$user_id = self::$user_ids[ $role ];
		$post_id = self::factory()->post->create(
			array(
				'post_title'   => 'Test Post for Notes',
				'post_content' => 'This is a test post to check note permissions.',
				'post_status'  => 'contributor' === $role ? 'draft' : 'publish',
				'post_author'  => $user_id,
			)
		);

		for ( $i = 0; $i < self::$num_notes; $i++ ) {
			self::factory()->comment->create(
				array(
					'comment_post_ID'  => $post_id,
					'comment_type'     => 'note',
					'comment_approved' => 0 === $i % 2 ? 1 : 0,
				)
			);
		}

		return $post_id;
	}

	public function test_cannot_read_note_without_post_type_support() {
		register_post_type(
			'no-notes',
			array(
				'label'        => 'No Notes',
				'supports'     => array( 'title', 'editor', 'author', 'comments' ),
				'show_in_rest' => true,
				'public'       => true,
			)
		);

		// Core calls this method but it fails for gutenberg tests.
		// See: https://github.com/WordPress/wordpress-develop/blob/8c2ec298ad82d32f6bd66fae5ec567d287bd6bbf/tests/phpunit/tests/rest-api/rest-comments-controller.php#L3461-L3470.
		// create_initial_rest_routes();

		wp_set_current_user( self::$admin_id );

		$post_id = self::factory()->post->create( array( 'post_type' => 'no-notes' ) );
		$request = new WP_REST_Request( 'GET', '/wp/v2/comments' );
		$request->set_param( 'post', $post_id );
		$request->set_param( 'type', 'note' );
		$request->set_param( 'context', 'edit' );

		$response = rest_get_server()->dispatch( $request );
		$this->assertErrorResponse( 'rest_comment_not_supported_post_type', $response, 403 );

		_unregister_post_type( 'no-notes' );
	}

	public function test_create_note_require_login() {
		wp_set_current_user( 0 );

		$post_id = self::factory()->post->create();
		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->set_param( 'post', $post_id );
		$request->set_param( 'type', 'note' );
		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_comment_login_required', $response, 401 );
	}

	public function test_cannot_create_note_without_post_type_support() {
		register_post_type(
			'no-note',
			array(
				'label'        => 'No Notes',
				'supports'     => array( 'title', 'editor', 'author', 'comments' ),
				'show_in_rest' => true,
				'public'       => true,
			)
		);

		wp_set_current_user( self::$admin_id );
		$post_id = self::factory()->post->create( array( 'post_type' => 'no-note' ) );
		$params  = array(
			'post'         => $post_id,
			'author_name'  => 'Ishmael',
			'author_email' => 'herman-melville@earthlink.net',
			'author_url'   => 'https://en.wikipedia.org/wiki/Herman_Melville',
			'content'      => 'Call me Ishmael.',
			'author'       => self::$admin_id,
			'type'         => 'note',
		);

		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );
		$response = rest_get_server()->dispatch( $request );
		$this->assertErrorResponse( 'rest_comment_not_supported_post_type', $response, 403 );

		_unregister_post_type( 'no-note' );
	}

	public function test_create_note_draft_post() {
		wp_set_current_user( self::$editor_id );
		$draft_id = self::factory()->post->create(
			array(
				'post_status' => 'draft',
			)
		);
		$params   = array(
			'post'         => $draft_id,
			'author_name'  => 'Ishmael',
			'author_email' => 'herman-melville@earthlink.net',
			'author_url'   => 'https://en.wikipedia.org/wiki/Herman_Melville',
			'content'      => 'Call me Ishmael.',
			'author'       => self::$editor_id,
			'type'         => 'note',
		);

		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );

		$response    = rest_get_server()->dispatch( $request );
		$data        = $response->get_data();
		$new_comment = get_comment( $data['id'] );
		$this->assertSame( 'Call me Ishmael.', $new_comment->comment_content );
		$this->assertSame( 'note', $new_comment->comment_type );
	}

	public function test_create_note_status() {
		wp_set_current_user( self::$author_id );
		$post_id = self::factory()->post->create( array( 'post_author' => self::$author_id ) );

		$params = array(
			'post'         => $post_id,
			'author_name'  => 'Ishmael',
			'author_email' => 'herman-melville@earthlink.net',
			'author_url'   => 'https://en.wikipedia.org/wiki/Herman_Melville',
			'content'      => 'Comic Book Guy',
			'author'       => self::$author_id,
			'type'         => 'note',
			'status'       => 'hold',
		);

		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );

		$response    = rest_get_server()->dispatch( $request );
		$data        = $response->get_data();
		$new_comment = get_comment( $data['id'] );

		$this->assertSame( '0', $new_comment->comment_approved );
		$this->assertSame( 'note', $new_comment->comment_type );
	}

	public function test_cannot_create_with_non_valid_comment_type() {
		wp_set_current_user( self::$admin_id );
		$post_id = self::factory()->post->create();

		$params = array(
			'post'         => $post_id,
			'author_name'  => 'Ishmael',
			'author_email' => 'herman-melville@earthlink.net',
			'author_url'   => 'https://en.wikipedia.org/wiki/Herman_Melville',
			'content'      => 'Comic Book Guy',
			'author'       => self::$admin_id,
			'type'         => 'review',
		);

		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_invalid_comment_type', $response, 400 );
	}

	public function test_create_assigns_default_type() {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create();

		$params = array(
			'post'         => $post_id,
			'author_name'  => 'Ishmael',
			'author_email' => 'herman-melville@earthlink.net',
			'author_url'   => 'https://en.wikipedia.org/wiki/Herman_Melville',
			'content'      => 'Comic Book Guy',
			'author'       => self::$editor_id,
		);

		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );

		$response    = rest_get_server()->dispatch( $request );
		$data        = $response->get_data();
		$new_comment = get_comment( $data['id'] );

		$this->assertSame( 'comment', $new_comment->comment_type );
	}

	/**
	 * @dataProvider data_note_status_provider
	 */
	public function test_create_empty_note_with_resolution_meta( $status ) {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create();
		$params  = array(
			'post'         => $post_id,
			'author_name'  => 'Editor',
			'author_email' => 'editor@example.com',
			'author_url'   => 'https://example.com',
			'author'       => self::$editor_id,
			'type'         => 'note',
			'content'      => '',
			'meta'         => array(
				'_wp_note_status' => $status,
			),
		);
		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );

		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 201, $response->get_status() );
	}

	public function test_cannot_create_empty_note_without_resolution_meta() {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create();
		$params  = array(
			'post'         => $post_id,
			'author_name'  => 'Editor',
			'author_email' => 'editor@example.com',
			'author_url'   => 'https://example.com',
			'author'       => self::$editor_id,
			'type'         => 'note',
			'content'      => '',
		);
		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );
		$response = rest_get_server()->dispatch( $request );
		$this->assertErrorResponse( 'rest_comment_content_invalid', $response, 400 );
	}

	public function test_cannot_create_empty_note_with_invalid_resolution_meta() {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create();
		$params  = array(
			'post'         => $post_id,
			'author_name'  => 'Editor',
			'author_email' => 'editor@example.com',
			'author_url'   => 'https://example.com',
			'author'       => self::$editor_id,
			'type'         => 'note',
			'content'      => '',
			'meta'         => array(
				'_wp_note_status' => 'invalid',
			),
		);
		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );
		$response = rest_get_server()->dispatch( $request );
		$this->assertErrorResponse( 'rest_comment_content_invalid', $response, 400 );
	}

	public function test_create_duplicate_note() {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create();

		for ( $i = 0; $i < 2; $i++ ) {
			$params  = array(
				'post'         => $post_id,
				'author_name'  => 'Editor',
				'author_email' => 'editor@example.com',
				'author_url'   => 'https://example.com',
				'author'       => self::$editor_id,
				'type'         => 'note',
				'content'      => 'Doplicated comment',
			);
			$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
			$request->add_header( 'Content-Type', 'application/json' );
			$request->set_body( wp_json_encode( $params ) );
			$response = rest_get_server()->dispatch( $request );
			$this->assertSame( 201, $response->get_status() );
		}
	}

	/**
	 * @dataProvider data_note_get_items_permissions_data_provider
	 */
	public function test_note_get_items_permissions_edit_context( $role, $post_author_role, $can_read ) {
		wp_set_current_user( self::$user_ids[ $role ] );
		$post_id = $this->create_test_post_with_note( $post_author_role );

		$request = new WP_REST_Request( 'GET', '/wp/v2/comments' );
		$request->set_param( 'post', $post_id );
		$request->set_param( 'type', 'note' );
		$request->set_param( 'status', 'all' );
		$request->set_param( 'per_page', 100 );
		$request->set_param( 'context', 'edit' );
		$response = rest_get_server()->dispatch( $request );

		if ( $can_read ) {
			$comments = $response->get_data();
			$this->assertCount( self::$num_notes, $comments );

		} else {
			$this->assertErrorResponse( 'rest_forbidden_context', $response, 403 );
		}

		wp_delete_post( $post_id, true );
	}

	public function test_note_get_items_permissions_mixed_post_authors() {
		$author_post_id = $this->create_test_post_with_note( 'author' );
		$editor_post_id = $this->create_test_post_with_note( 'editor' );

		wp_set_current_user( self::$author_id );

		$request = new WP_REST_Request( 'GET', '/wp/v2/comments' );
		$request->set_param( 'post', array( $author_post_id, $editor_post_id ) );
		$request->set_param( 'type', 'note' );
		$request->set_param( 'status', 'all' );
		$request->set_param( 'per_page', 100 );
		$request->set_param( 'context', 'edit' );
		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_forbidden_context', $response, 403 );

		wp_delete_post( $author_post_id, true );
		wp_delete_post( $editor_post_id, true );
	}

	/**
	 * @dataProvider data_note_get_items_permissions_data_provider
	 */
	public function test_note_get_item_permissions_edit_context( $role, $post_author_role, $can_read ) {
		wp_set_current_user( self::$user_ids[ $role ] );

		$post_id = self::factory()->post->create(
			array(
				'post_title'   => 'Test Post for Block Comments',
				'post_content' => 'This is a test post to check block comment permissions.',
				'post_status'  => 'contributor' === $post_author_role ? 'draft' : 'publish',
				'post_author'  => self::$user_ids[ $post_author_role ],
			)
		);

		$comment_id = self::factory()->comment->create(
			array(
				'comment_post_ID'  => $post_id,
				'comment_type'     => 'note',
				// Test with unapproved comment, which is more restrictive.
				'comment_approved' => 0,
				'user_id'          => self::$user_ids[ $post_author_role ],
			)
		);

		$request = new WP_REST_Request( 'GET', '/wp/v2/comments/' . $comment_id );
		$request->set_param( 'context', 'edit' );
		$response = rest_get_server()->dispatch( $request );

		if ( $can_read ) {
			$comment = $response->get_data();
			$this->assertSame( $comment_id, $comment['id'] );

		} else {
			$this->assertErrorResponse( 'rest_forbidden_context', $response, 403 );
		}

		wp_delete_post( $post_id, true );
	}

	public function data_note_get_items_permissions_data_provider() {
		return array(
			'Administrator can see note on other posts'  => array( 'administrator', 'author', true ),
			'Editor can see note on other posts'         => array( 'editor', 'contributor', true ),
			'Author cannot see note on other posts'      => array( 'author', 'editor', false ),
			'Contributor cannot see note on other posts' => array( 'contributor', 'author', false ),
			'Subscriber cannot see note'                 => array( 'subscriber', 'author', false ),
			'Author can see note on own post'            => array( 'author', 'author', true ),
			'Contributor can see note on own post'       => array( 'contributor', 'contributor', true ),
		);
	}

	public function data_note_status_provider() {
		return array(
			'resolved' => array( 'resolved' ),
			'reopen'   => array( 'reopen' ),
		);
	}

	/**
	 * Helper to create a note on a post.
	 *
	 * @param int $post_id Post ID.
	 * @param int $user_id User ID.
	 * @return int Note comment ID.
	 */
	protected function create_note( $post_id, $user_id ) {
		wp_set_current_user( $user_id );
		$params  = array(
			'post'    => $post_id,
			'content' => 'Test note for reactions',
			'author'  => $user_id,
			'type'    => 'note',
			// Open, like the editor creates it: an approved note is resolved.
			'status'  => 'hold',
		);
		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );
		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 201, $response->get_status(), 'Failed to create note for test setup.' );
		$data = $response->get_data();
		return $data['id'];
	}

	public function test_create_reaction() {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create();
		$note_id = $this->create_note( $post_id, self::$editor_id );

		$params = array(
			'post'    => $post_id,
			'type'    => 'reaction',
			'parent'  => $note_id,
			'content' => '2764',
			'author'  => self::$editor_id,
		);

		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 201, $response->get_status() );

		$data        = $response->get_data();
		$new_comment = get_comment( $data['id'] );
		$this->assertSame( 'reaction', $new_comment->comment_type );
		$this->assertSame( '2764', $new_comment->comment_content );
		$this->assertSame( (string) $note_id, $new_comment->comment_parent );
		$this->assertSame( '1', $new_comment->comment_approved );
	}

	/**
	 * The comments API accepts `content` as a string or as `{ raw }`, so a
	 * reaction submitted either way must validate and store the same key.
	 *
	 * @dataProvider data_reaction_raw_content_slugs
	 *
	 * @param string $slug The reaction slug to submit as `content.raw`.
	 */
	public function test_create_reaction_with_raw_content( $slug ) {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create();
		$note_id = $this->create_note( $post_id, self::$editor_id );
		wp_set_current_user( self::$editor_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body(
			wp_json_encode(
				array(
					'post'    => $post_id,
					'type'    => 'reaction',
					'parent'  => $note_id,
					'content' => array( 'raw' => $slug ),
					'author'  => self::$editor_id,
				)
			)
		);
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 201, $response->get_status() );
		$reaction = get_comment( $response->get_data()['id'] );
		$this->assertSame( $slug, $reaction->comment_content );
	}

	public function data_reaction_raw_content_slugs() {
		return array(
			'curated emoji' => array( '2764' ),
		);
	}

	/**
	 * WordPress 7.2 sanitizes `status` to an array, so the default must still
	 * pass the check for users who cannot edit posts.
	 *
	 * @link https://core.trac.wordpress.org/changeset/64494
	 *
	 * @dataProvider data_get_items_status_without_edit_posts
	 *
	 * @param string|null $role   User role, null when logged out.
	 * @param string|null $status Status param, null for the default.
	 * @param int         $code   Expected response status code.
	 */
	public function test_get_items_status_without_edit_posts( $role, $status, $code ) {
		wp_set_current_user( $role ? self::$user_ids[ $role ] : 0 );

		$request = new WP_REST_Request( 'GET', '/wp/v2/comments' );
		if ( null !== $status ) {
			$request->set_param( 'status', $status );
		}
		$response = rest_get_server()->dispatch( $request );

		if ( 200 === $code ) {
			$this->assertSame( 200, $response->get_status() );
		} else {
			$this->assertErrorResponse( 'rest_forbidden_param', $response, $code );
		}
	}

	public function data_get_items_status_without_edit_posts() {
		return array(
			'logged out, default status' => array( null, null, 200 ),
			'logged out, approve'        => array( null, 'approve', 200 ),
			'logged out, hold'           => array( null, 'hold', 401 ),
			'subscriber, default status' => array( 'subscriber', null, 200 ),
			'subscriber, approve'        => array( 'subscriber', 'approve', 200 ),
			'subscriber, hold'           => array( 'subscriber', 'hold', 403 ),
		);
	}

	/**
	 * Reactions are an internal comment type and must not be world-readable,
	 * even when approved on a public post. Only the reacting user or a user who
	 * can edit the comment may read a reaction via GET /wp/v2/comments/{id}.
	 */
	public function test_reaction_not_publicly_readable() {
		$post_id     = self::factory()->post->create(
			array(
				'post_status' => 'publish',
				'post_author' => self::$editor_id,
			)
		);
		$note_id     = $this->create_note( $post_id, self::$editor_id );
		$reaction_id = self::factory()->comment->create(
			array(
				'comment_post_ID'  => $post_id,
				'comment_type'     => 'reaction',
				'comment_approved' => 1,
				'comment_parent'   => $note_id,
				'comment_content'  => '2764',
				'user_id'          => self::$editor_id,
			)
		);

		$request = new WP_REST_Request( 'GET', '/wp/v2/comments/' . $reaction_id );

		// Logged-out users cannot read the reaction.
		wp_set_current_user( 0 );
		$response = rest_get_server()->dispatch( $request );
		$this->assertErrorResponse( 'rest_cannot_read', $response, 401 );

		// A subscriber without edit access cannot read the reaction.
		wp_set_current_user( self::$subscriber_id );
		$response = rest_get_server()->dispatch( $request );
		$this->assertErrorResponse( 'rest_cannot_read', $response, 403 );

		// The reacting user can read their own reaction.
		wp_set_current_user( self::$editor_id );
		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( $reaction_id, $response->get_data()['id'] );

		// An administrator who can edit the comment can read the reaction.
		wp_set_current_user( self::$admin_id );
		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status() );

		wp_delete_post( $post_id, true );
	}

	/**
	 * A reaction whose parent note belongs to a different post is rejected.
	 */
	public function test_cannot_create_reaction_on_note_from_different_post() {
		wp_set_current_user( self::$editor_id );
		$post_id       = self::factory()->post->create();
		$other_post_id = self::factory()->post->create();
		$note_id       = $this->create_note( $other_post_id, self::$editor_id );

		// `create_note()` flips the current user; reset for the reaction request.
		wp_set_current_user( self::$editor_id );

		$params = array(
			'post'    => $post_id,
			'type'    => 'reaction',
			'parent'  => $note_id,
			'content' => '2764',
			'author'  => self::$editor_id,
		);

		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_comment_invalid_parent', $response, 400 );
	}

	/**
	 * A user who can only edit their own post gets the same error for a note
	 * on another post whatever that note's status, so its status doesn't leak.
	 *
	 * @dataProvider data_other_post_note_statuses
	 *
	 * @param string $status Status to move the other post's note to.
	 */
	public function test_reaction_on_note_from_other_post_does_not_leak_note_status( $status ) {
		$own_post_id = self::factory()->post->create(
			array(
				'post_author' => self::$contributor_id,
				'post_status' => 'draft',
			)
		);
		$other_post  = self::factory()->post->create( array( 'post_author' => self::$editor_id ) );
		$note_id     = $this->create_note( $other_post, self::$editor_id );
		wp_set_comment_status( $note_id, $status );

		wp_set_current_user( self::$contributor_id );
		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body(
			wp_json_encode(
				array(
					'post'    => $own_post_id,
					'type'    => 'reaction',
					'parent'  => $note_id,
					'content' => '2764',
				)
			)
		);
		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_comment_invalid_parent', $response, 400 );
		$this->assertSame( 'A reaction must be attached to a note on the same post.', $response->as_error()->get_error_message() );
	}

	/**
	 * Data provider for test_reaction_on_note_from_other_post_does_not_leak_note_status().
	 *
	 * @return array[]
	 */
	public function data_other_post_note_statuses() {
		return array(
			'open'     => array( 'hold' ),
			'resolved' => array( 'approve' ),
			'trashed'  => array( 'trash' ),
		);
	}

	/**
	 * A reaction created under a hidden note would never be reached by the
	 * trash cascade, so the note must be live.
	 *
	 * @dataProvider data_hidden_note_statuses
	 *
	 * @param string $status Status to move the parent note to.
	 */
	public function test_cannot_create_reaction_on_hidden_note( $status ) {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create( array( 'post_author' => self::$editor_id ) );
		$note_id = $this->create_note( $post_id, self::$editor_id );
		wp_set_comment_status( $note_id, $status );

		wp_set_current_user( self::$editor_id );
		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body(
			wp_json_encode(
				array(
					'post'    => $post_id,
					'type'    => 'reaction',
					'parent'  => $note_id,
					'content' => '2764',
					'author'  => self::$editor_id,
				)
			)
		);
		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_comment_invalid_parent', $response, 400 );
	}

	/**
	 * Data provider for test_cannot_create_reaction_on_hidden_note().
	 *
	 * @return array[]
	 */
	public function data_hidden_note_statuses() {
		return array(
			'trash' => array( 'trash' ),
			'spam'  => array( 'spam' ),
		);
	}

	/**
	 * Creating a note requires edit access to the target post.
	 */
	public function test_cannot_create_note_without_edit_post_capability() {
		$post_id = self::factory()->post->create( array( 'post_author' => self::$editor_id ) );

		wp_set_current_user( self::$subscriber_id );

		$params = array(
			'post'    => $post_id,
			'content' => 'Subscriber note attempt',
			'type'    => 'note',
		);

		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_cannot_create_note', $response, rest_authorization_required_code() );
	}

	/**
	 * @dataProvider data_invalid_reaction_inputs
	 *
	 * @param string $parent_kind  One of 'none', 'note', or 'comment' - what the
	 *                             reaction's `parent` field references.
	 * @param string|array $content The reaction storage key to submit,
	 *                              as a string or as `{ raw }`.
	 * @param bool   $authenticate Whether to set the current user before posting.
	 * @param string $error_code   Expected WP_Error code on the REST response.
	 * @param int    $status       Expected HTTP status code.
	 */
	public function test_cannot_create_reaction_with_invalid_input( $parent_kind, $content, $authenticate, $error_code, $status ) {
		if ( $authenticate ) {
			wp_set_current_user( self::$editor_id );
		} else {
			wp_set_current_user( 0 );
		}

		$post_id = self::factory()->post->create();

		$params = array(
			'post'    => $post_id,
			'type'    => 'reaction',
			'content' => $content,
		);
		if ( $authenticate ) {
			$params['author'] = self::$editor_id;
		}

		if ( 'note' === $parent_kind ) {
			$params['parent'] = $this->create_note( $post_id, self::$editor_id );
		} elseif ( 'comment' === $parent_kind ) {
			$params['parent'] = self::factory()->comment->create(
				array(
					'comment_post_ID' => $post_id,
					'comment_type'    => 'comment',
				)
			);
		}

		// `create_note()` flips the current user; reset for the actual reaction request.
		if ( $authenticate ) {
			wp_set_current_user( self::$editor_id );
		}

		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( $error_code, $response, $status );
	}

	public function data_invalid_reaction_inputs() {
		return array(
			'no parent'                     => array( 'none', '2764', true, 'rest_comment_invalid_parent', 400 ),
			'parent is a regular comment'   => array( 'comment', '2764', true, 'rest_comment_invalid_parent', 400 ),
			'content is not in emoji list'  => array( 'note', 'invalid_emoji', true, 'rest_comment_invalid_reaction', 400 ),
			'emoji outside the curated set' => array( 'note', '1f525', true, 'rest_comment_invalid_reaction', 400 ),
			'uppercase hex key'             => array( 'note', '1F680', true, 'rest_comment_invalid_reaction', 400 ),
			'emoji name instead of hex'     => array( 'note', 'heart', true, 'rest_comment_invalid_reaction', 400 ),
			'markup around a valid key'     => array( 'note', '<b>2764</b>', true, 'rest_comment_invalid_reaction', 400 ),
			'anonymous user'                => array( 'none', '2764', false, 'rest_comment_login_required', 401 ),
			'raw content not a key'         => array( 'note', array( 'raw' => 'invalid_emoji' ), true, 'rest_comment_invalid_reaction', 400 ),
			'content without raw'           => array( 'note', array( 'rendered' => '2764' ), true, 'rest_comment_invalid_reaction', 400 ),
		);
	}

	public function test_cannot_create_duplicate_reaction() {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create();
		$note_id = $this->create_note( $post_id, self::$editor_id );

		$params = array(
			'post'    => $post_id,
			'type'    => 'reaction',
			'parent'  => $note_id,
			'content' => '1f680',
			'author'  => self::$editor_id,
		);

		// First reaction should succeed.
		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );
		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 201, $response->get_status() );

		// Duplicate reaction should fail.
		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );
		$response = rest_get_server()->dispatch( $request );
		$this->assertErrorResponse( 'rest_comment_duplicate_reaction', $response, 409 );
	}

	/**
	 * The pre-insert uniqueness check is not atomic. Simulate a concurrent
	 * request winning the race - inserting the same reaction after this
	 * request's check but before its own insert - and assert the post-insert
	 * cleanup converges on a single surviving row.
	 */
	public function test_concurrent_duplicate_reaction_converges_to_single_row() {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create();
		$note_id = $this->create_note( $post_id, self::$editor_id );

		/*
		 * Insert a competing reaction while the request is mid-flight (after
		 * its pre-insert check, before its own insert).
		 */
		$injected = false;
		$inject   = function ( $prepared ) use ( $note_id, $post_id, &$injected ) {
			if ( ! $injected && isset( $prepared['comment_type'] ) && 'reaction' === $prepared['comment_type'] ) {
				$injected = true;
				wp_insert_comment(
					array(
						'comment_post_ID'  => $post_id,
						'comment_parent'   => $note_id,
						'comment_type'     => 'reaction',
						'comment_content'  => '2764',
						'comment_approved' => 1,
						'user_id'          => self::$editor_id,
					)
				);
			}
			return $prepared;
		};
		add_filter( 'rest_pre_insert_comment', $inject );

		try {
			$params  = array(
				'post'    => $post_id,
				'type'    => 'reaction',
				'parent'  => $note_id,
				'content' => '2764',
				'author'  => self::$editor_id,
			);
			$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
			$request->add_header( 'Content-Type', 'application/json' );
			$request->set_body( wp_json_encode( $params ) );
			$response = rest_get_server()->dispatch( $request );
			$this->assertSame( 201, $response->get_status() );
		} finally {
			remove_filter( 'rest_pre_insert_comment', $inject );
		}

		// Exactly one approved heart reaction should remain for this user/note.
		$remaining = get_comments(
			array(
				'parent'  => $note_id,
				'user_id' => self::$editor_id,
				'type'    => 'reaction',
				'status'  => 'approve',
			)
		);
		$hearts    = array_values(
			array_filter(
				$remaining,
				function ( $comment ) {
					return '2764' === $comment->comment_content;
				}
			)
		);
		$this->assertCount( 1, $hearts, 'Concurrent duplicate reactions should converge to a single row.' );

		// The response must reference the surviving (earliest) row.
		$this->assertSame( (int) $hearts[0]->comment_ID, $response->get_data()['id'] );
	}

	/**
	 * @dataProvider data_valid_reaction_emojis
	 */
	public function test_create_reaction_valid_emojis( $emoji ) {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create();
		$note_id = $this->create_note( $post_id, self::$editor_id );

		$params = array(
			'post'    => $post_id,
			'type'    => 'reaction',
			'parent'  => $note_id,
			'content' => $emoji,
			'author'  => self::$editor_id,
		);

		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 201, $response->get_status() );
		$this->assertSame( $emoji, get_comment( $response->get_data()['id'] )->comment_content );
	}

	public function data_valid_reaction_emojis() {
		// The seven quick reactions: thumbs up, plus, heart, celebration, smile, eyes, rocket.
		return array(
			'thumbs up'   => array( '1f44d' ),
			'plus'        => array( '2795' ),
			'heart'       => array( '2764' ),
			'celebration' => array( '1f389' ),
			'smile'       => array( '1f604' ),
			'eyes'        => array( '1f440' ),
			'rocket'      => array( '1f680' ),
		);
	}

	public function test_note_response_includes_reaction_summary() {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create();
		$note_id = $this->create_note( $post_id, self::$editor_id );

		// Add a reaction from the current user.
		$params  = array(
			'post'    => $post_id,
			'type'    => 'reaction',
			'parent'  => $note_id,
			'content' => '2764',
			'author'  => self::$editor_id,
		);
		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );
		$response    = rest_get_server()->dispatch( $request );
		$reaction_id = $response->get_data()['id'];

		// Fetch the note and verify reaction_summary is included.
		$request = new WP_REST_Request( 'GET', '/wp/v2/comments/' . $note_id );
		$request->set_param( 'context', 'edit' );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertArrayHasKey( 'reaction_summary', $data );
		$this->assertArrayHasKey( '2764', $data['reaction_summary'] );
		$this->assertSame( 1, $data['reaction_summary']['2764']['count'] );
		$this->assertSame( $reaction_id, $data['reaction_summary']['2764']['current_user_reaction'] );
		$this->assertArrayNotHasKey( 'reacted', $data['reaction_summary']['2764'] );
		$this->assertArrayNotHasKey( 'my_reaction_id', $data['reaction_summary']['2764'] );
	}

	public function test_reaction_summary_shows_not_reacted_for_other_user() {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create();
		$note_id = $this->create_note( $post_id, self::$editor_id );

		// Add a reaction from the editor.
		$params  = array(
			'post'    => $post_id,
			'type'    => 'reaction',
			'parent'  => $note_id,
			'content' => '2764',
			'author'  => self::$editor_id,
		);
		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );
		rest_get_server()->dispatch( $request );

		// Switch to admin user and fetch the note.
		wp_set_current_user( self::$admin_id );
		$request = new WP_REST_Request( 'GET', '/wp/v2/comments/' . $note_id );
		$request->set_param( 'context', 'edit' );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertArrayHasKey( 'reaction_summary', $data );
		$this->assertSame( 1, $data['reaction_summary']['2764']['count'] );
		$this->assertSame( 0, $data['reaction_summary']['2764']['current_user_reaction'] );
	}

	/**
	 * The batch prefetch must cover the notes on the requested page, not the
	 * first page, or every note falls back to its own summary queries.
	 */
	public function test_second_page_of_notes_keeps_reaction_summary_queries_bounded() {
		wp_set_current_user( self::$editor_id );
		$post_id  = self::factory()->post->create();
		$note_ids = array();
		for ( $i = 0; $i < 4; $i++ ) {
			$note_ids[] = $this->create_note( $post_id, self::$editor_id );
		}
		foreach ( $note_ids as $note_id ) {
			$this->create_reaction( $post_id, $note_id, self::$editor_id );
		}

		$summary_queries = 0;
		$count_queries   = static function ( $query ) use ( &$summary_queries ) {
			if ( str_contains( $query, "comment_type = 'reaction'" ) ) {
				++$summary_queries;
			}
			return $query;
		};
		add_filter( 'query', $count_queries );

		$request = new WP_REST_Request( 'GET', '/wp/v2/comments' );
		$request->set_param( 'post', $post_id );
		$request->set_param( 'type', 'note' );
		$request->set_param( 'status', 'all' );
		$request->set_param( 'context', 'edit' );
		$request->set_param( 'per_page', 2 );
		$request->set_param( 'page', 2 );
		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'query', $count_queries );

		$data = $response->get_data();
		$this->assertCount( 2, $data );
		foreach ( $data as $note ) {
			$this->assertSame( 1, $note['reaction_summary']['2764']['count'] );
			$this->assertGreaterThan( 0, $note['reaction_summary']['2764']['current_user_reaction'] );
		}
		// One counts query and one current-user query for the whole page.
		$this->assertSame( 2, $summary_queries );
	}

	public function test_notes_and_reactions_excluded_from_comment_count() {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create();

		self::factory()->comment->create(
			array(
				'comment_post_ID'  => $post_id,
				'comment_approved' => 1,
			)
		);
		$note_id = $this->create_note( $post_id, self::$editor_id );
		self::factory()->comment->create(
			array(
				'comment_post_ID'  => $post_id,
				'comment_type'     => 'reaction',
				'comment_parent'   => $note_id,
				'comment_content'  => '2764',
				'comment_approved' => 1,
				'user_id'          => self::$editor_id,
			)
		);

		/*
		 * Recount from the database so the assertion exercises the
		 * filtered `wp_update_comment_count_now()` query directly rather
		 * than the incremental adjustments comment creation applied.
		 */
		wp_update_comment_count_now( $post_id );
		clean_post_cache( $post_id );

		$this->assertSame(
			'1',
			get_post( $post_id )->comment_count,
			'Only the regular comment should be counted; notes and reactions must be excluded.'
		);
	}

	/**
	 * Creates an approved reaction row directly, bypassing REST validation.
	 *
	 * @param int    $post_id Post the parent note belongs to.
	 * @param int    $note_id Parent note comment ID.
	 * @param int    $user_id Reacting user ID.
	 * @param string $slug    Reaction storage slug.
	 * @return int Reaction comment ID.
	 */
	protected function create_reaction( $post_id, $note_id, $user_id, $slug = '2764' ) {
		return wp_insert_comment(
			array(
				'comment_post_ID'  => $post_id,
				'comment_parent'   => $note_id,
				'comment_type'     => 'reaction',
				'comment_content'  => $slug,
				'comment_approved' => 1,
				'user_id'          => $user_id,
			)
		);
	}

	/**
	 * Reactions are validated as a set on create and the generic update route
	 * re-validates none of it, so updating one is not allowed at all.
	 */
	public function test_cannot_update_reaction() {
		wp_set_current_user( self::$editor_id );
		$post_id     = self::factory()->post->create( array( 'post_author' => self::$editor_id ) );
		$note_id     = $this->create_note( $post_id, self::$editor_id );
		$reaction_id = $this->create_reaction( $post_id, $note_id, self::$editor_id );

		wp_set_current_user( self::$editor_id );
		$request = new WP_REST_Request( 'PUT', '/wp/v2/comments/' . $reaction_id );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( array( 'content' => '1f680' ) ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_comment_update_not_allowed', $response, 403 );
		$this->assertSame( '2764', get_comment( $reaction_id )->comment_content );
	}

	/**
	 * Resolving approves the thread's root note and the editor disables
	 * reactions from then on, so the server rejects them too, on the root
	 * note and on its replies.
	 *
	 * @dataProvider data_resolved_thread_targets
	 *
	 * @param bool $on_reply Whether to react to a reply rather than the root note.
	 */
	public function test_cannot_create_reaction_on_resolved_thread( $on_reply ) {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create( array( 'post_author' => self::$editor_id ) );
		$note_id = $this->create_note( $post_id, self::$editor_id );
		$target  = $note_id;
		if ( $on_reply ) {
			$target = self::factory()->comment->create(
				array(
					'comment_post_ID'  => $post_id,
					'comment_parent'   => $note_id,
					'comment_type'     => 'note',
					'comment_approved' => 0,
					'user_id'          => self::$editor_id,
				)
			);
		}
		wp_set_comment_status( $note_id, 'approve' );

		wp_set_current_user( self::$editor_id );
		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body(
			wp_json_encode(
				array(
					'post'    => $post_id,
					'type'    => 'reaction',
					'parent'  => $target,
					'content' => '2764',
				)
			)
		);
		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_comment_invalid_parent', $response, 400 );
	}

	/**
	 * Data provider for test_cannot_create_reaction_on_resolved_thread().
	 *
	 * @return array[]
	 */
	public function data_resolved_thread_targets() {
		return array(
			'root note' => array( false ),
			'reply'     => array( true ),
		);
	}

	/**
	 * Dispatches a request to permanently delete a comment.
	 *
	 * @param int $comment_id Comment ID.
	 * @return WP_REST_Response Response object.
	 */
	protected function delete_comment_request( $comment_id ) {
		$request = new WP_REST_Request( 'DELETE', '/wp/v2/comments/' . $comment_id );
		$request->set_param( 'force', true );
		return rest_get_server()->dispatch( $request );
	}

	public function test_can_delete_own_reaction() {
		wp_set_current_user( self::$editor_id );
		$post_id     = self::factory()->post->create( array( 'post_author' => self::$editor_id ) );
		$note_id     = $this->create_note( $post_id, self::$editor_id );
		$reaction_id = $this->create_reaction( $post_id, $note_id, self::$editor_id );

		wp_set_current_user( self::$editor_id );
		$response = $this->delete_comment_request( $reaction_id );

		$this->assertSame( 200, $response->get_status() );
		$this->assertNull( get_comment( $reaction_id ) );
	}

	/**
	 * A reaction speaks for its author, so editing the post is not enough to
	 * remove someone else's.
	 */
	public function test_cannot_delete_another_users_reaction() {
		$post_id     = self::factory()->post->create( array( 'post_author' => self::$author_id ) );
		$note_id     = $this->create_note( $post_id, self::$editor_id );
		$reaction_id = $this->create_reaction( $post_id, $note_id, self::$editor_id );

		wp_set_current_user( self::$author_id );
		$response = $this->delete_comment_request( $reaction_id );

		$this->assertErrorResponse( 'rest_cannot_delete', $response, 403 );
		$this->assertNotNull( get_comment( $reaction_id ) );
	}

	/**
	 * Reactions on a resolved thread are frozen, like adding new ones.
	 *
	 * @dataProvider data_resolved_thread_targets
	 *
	 * @param bool $on_reply Whether the reaction is on a reply rather than the root note.
	 */
	public function test_cannot_delete_reaction_on_resolved_thread( $on_reply ) {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create( array( 'post_author' => self::$editor_id ) );
		$note_id = $this->create_note( $post_id, self::$editor_id );
		$target  = $note_id;
		if ( $on_reply ) {
			$target = self::factory()->comment->create(
				array(
					'comment_post_ID'  => $post_id,
					'comment_parent'   => $note_id,
					'comment_type'     => 'note',
					'comment_approved' => 0,
					'user_id'          => self::$editor_id,
				)
			);
		}
		$reaction_id = $this->create_reaction( $post_id, $target, self::$editor_id );
		wp_set_comment_status( $note_id, 'approve' );

		wp_set_current_user( self::$editor_id );
		$response = $this->delete_comment_request( $reaction_id );

		$this->assertErrorResponse( 'rest_cannot_delete', $response, 403 );
		$this->assertNotNull( get_comment( $reaction_id ) );
	}

	/**
	 * Notes remain editable - only reactions are locked down.
	 */
	public function test_can_still_update_note() {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create( array( 'post_author' => self::$editor_id ) );
		$note_id = $this->create_note( $post_id, self::$editor_id );

		wp_set_current_user( self::$editor_id );
		$request = new WP_REST_Request( 'PUT', '/wp/v2/comments/' . $note_id );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( array( 'content' => 'Edited note' ) ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 200, $response->get_status() );
	}

	/**
	 * A user with moderate_comments but no editing capabilities cannot remove a
	 * reaction on a post they cannot edit.
	 */
	public function test_moderator_cannot_delete_reaction() {
		$post_id     = self::factory()->post->create( array( 'post_author' => self::$editor_id ) );
		$note_id     = $this->create_note( $post_id, self::$editor_id );
		$reaction_id = $this->create_reaction( $post_id, $note_id, self::$editor_id );

		wp_set_current_user( self::$moderator_id );
		$request = new WP_REST_Request( 'DELETE', '/wp/v2/comments/' . $reaction_id );
		$request->set_param( 'force', true );
		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_cannot_delete', $response, 403 );
		$this->assertNotNull( get_comment( $reaction_id ), 'Reaction must still exist.' );
	}

	/**
	 * `wp_delete_comment()` reparents children rather than deleting them, so
	 * without a cascade the reactions would outlive their note as orphan rows.
	 */
	public function test_permanently_deleting_note_deletes_its_reactions() {
		wp_set_current_user( self::$editor_id );
		$post_id     = self::factory()->post->create( array( 'post_author' => self::$editor_id ) );
		$note_id     = $this->create_note( $post_id, self::$editor_id );
		$reaction_id = $this->create_reaction( $post_id, $note_id, self::$editor_id );
		$other_id    = $this->create_reaction( $post_id, $note_id, self::$author_id, '1f680' );

		wp_delete_comment( $note_id, true );

		$this->assertNull( get_comment( $reaction_id ), 'Reaction outlived its note.' );
		$this->assertNull( get_comment( $other_id ), 'Reaction outlived its note.' );
		$this->assertEmpty(
			get_comments(
				array(
					'post_id' => $post_id,
					'type'    => 'reaction',
					'status'  => 'all',
				)
			),
			'Reaction rows remained after permanent cleanup.'
		);
	}

	/**
	 * Deleting a reply must take that reply's own reactions with it.
	 */
	public function test_permanently_deleting_note_reply_deletes_its_reactions() {
		wp_set_current_user( self::$editor_id );
		$post_id  = self::factory()->post->create( array( 'post_author' => self::$editor_id ) );
		$note_id  = $this->create_note( $post_id, self::$editor_id );
		$reply_id = wp_insert_comment(
			array(
				'comment_post_ID'  => $post_id,
				'comment_parent'   => $note_id,
				'comment_type'     => 'note',
				'comment_content'  => 'A reply',
				'comment_approved' => 0,
				'user_id'          => self::$editor_id,
			)
		);

		$note_reaction_id  = $this->create_reaction( $post_id, $note_id, self::$editor_id );
		$reply_reaction_id = $this->create_reaction( $post_id, $reply_id, self::$editor_id );

		wp_delete_comment( $reply_id, true );

		$this->assertNull( get_comment( $reply_reaction_id ), 'Reply reaction outlived its reply.' );
		$this->assertNotNull( get_comment( $note_reaction_id ), 'Root note reaction should be untouched.' );
	}

	/**
	 * Core cascades a trashed note to its `note` children only, so
	 * reactions need their own trash cascade.
	 */
	public function test_trashing_note_trashes_its_reactions() {
		if ( ! EMPTY_TRASH_DAYS ) {
			$this->markTestSkipped( 'Trash is disabled; trashing force-deletes.' );
		}

		wp_set_current_user( self::$editor_id );
		$post_id     = self::factory()->post->create( array( 'post_author' => self::$editor_id ) );
		$note_id     = $this->create_note( $post_id, self::$editor_id );
		$reaction_id = $this->create_reaction( $post_id, $note_id, self::$editor_id );

		wp_trash_comment( $note_id );
		$this->assertSame( 'trash', wp_get_comment_status( $reaction_id ), 'Reaction stayed approved under a trashed note.' );
	}

	/**
	 * Akismet's spam cleanup fires `delete_comment` and `deleted_comment` with
	 * whatever `get_comment()` returned for each row, which is null once the
	 * row is already gone, so the cascades cannot require a `WP_Comment`.
	 *
	 * @dataProvider data_reaction_cascade_hooks
	 *
	 * @param non-falsy-string $hook The comment lifecycle action to fire.
	 */
	public function test_reaction_cascade_tolerates_missing_comment( string $hook ) {
		wp_set_current_user( self::$editor_id );
		$post_id     = self::factory()->post->create( array( 'post_author' => self::$editor_id ) );
		$note_id     = $this->create_note( $post_id, self::$editor_id );
		$reaction_id = $this->create_reaction( $post_id, $note_id, self::$editor_id );

		do_action( $hook, (string) ( $note_id + 1000 ), null );

		$this->assertSame( '1', get_comment( $reaction_id )->comment_approved, 'Reaction was touched by a cascade for a missing comment.' );
	}

	/**
	 * Data provider for {@see self::test_reaction_cascade_tolerates_missing_comment()}.
	 *
	 * @return array<non-falsy-string, array{ non-falsy-string }>
	 */
	public function data_reaction_cascade_hooks(): array {
		return array(
			'delete_comment'  => array( 'delete_comment' ),
			'trashed_comment' => array( 'trashed_comment' ),
		);
	}

	/**
	 * Trashing a note trashes its reactions, so permanently deleting it
	 * afterwards must still find and delete them.
	 */
	public function test_permanently_deleting_trashed_note_deletes_its_reactions() {
		if ( ! EMPTY_TRASH_DAYS ) {
			$this->markTestSkipped( 'Trash is disabled; trashing force-deletes.' );
		}

		wp_set_current_user( self::$editor_id );
		$post_id     = self::factory()->post->create( array( 'post_author' => self::$editor_id ) );
		$note_id     = $this->create_note( $post_id, self::$editor_id );
		$reaction_id = $this->create_reaction( $post_id, $note_id, self::$editor_id );
		$removed_id  = $this->create_reaction( $post_id, $note_id, self::$author_id, '1f680' );
		wp_trash_comment( $removed_id );

		wp_trash_comment( $note_id );
		wp_delete_comment( $note_id, true );

		$this->assertNull( get_comment( $reaction_id ), 'A reaction trashed with its note outlived it.' );
		$this->assertNull( get_comment( $removed_id ), 'A previously removed reaction outlived its note.' );
	}

	/**
	 * A reaction may only be added on the current user's own behalf, even by
	 * a moderator.
	 */
	public function test_cannot_create_reaction_for_another_user() {
		wp_set_current_user( self::$admin_id );
		$post_id = self::factory()->post->create();
		$note_id = $this->create_note( $post_id, self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body(
			wp_json_encode(
				array(
					'post'    => $post_id,
					'parent'  => $note_id,
					'content' => '2764',
					'type'    => 'reaction',
					'author'  => self::$editor_id,
				)
			)
		);
		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_comment_invalid_author', $response, 403 );
		$this->assertEmpty(
			get_comments(
				array(
					'parent' => $note_id,
					'type'   => 'reaction',
					'status' => 'all',
				)
			),
			'No reaction should have been stored.'
		);
	}

	/**
	 * Author fields in the request must not detach a reaction from its user,
	 * which would hide it from the uniqueness check and the summary.
	 */
	public function test_create_reaction_ignores_request_author_fields() {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create();
		$note_id = $this->create_note( $post_id, self::$editor_id );

		$body = wp_json_encode(
			array(
				'post'         => $post_id,
				'parent'       => $note_id,
				'content'      => '2764',
				'type'         => 'reaction',
				'author_name'  => 'Someone Else',
				'author_email' => 'someone@example.com',
			)
		);

		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body( $body );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 201, $response->get_status() );
		$reaction = get_comment( $response->get_data()['id'] );
		$this->assertSame( (string) self::$editor_id, $reaction->user_id, 'The reaction should belong to the current user.' );
		$this->assertNotSame( 'someone@example.com', $reaction->comment_author_email );

		$duplicate = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$duplicate->add_header( 'Content-Type', 'application/json' );
		$duplicate->set_body( $body );

		$this->assertErrorResponse( 'rest_comment_duplicate_reaction', rest_get_server()->dispatch( $duplicate ), 409 );
	}

	/**
	 * The cleanup in create_item() must repoint to the surviving row even when
	 * a competing request has already deleted this request's own row - the
	 * losing side of the same race the sibling test covers from the winner.
	 */
	public function test_concurrent_cleanup_deleting_own_row_still_returns_survivor() {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create();
		$note_id = $this->create_note( $post_id, self::$editor_id );

		$survivor_id = 0;
		$deleted     = false;

		/*
		 * Stand in for the competing request's cleanup: it keeps the earliest
		 * row and deletes this request's later one, which lands first.
		 */
		$race = function ( $comment_id, $comment ) use ( &$survivor_id, &$deleted ) {
			if ( ! $deleted && 'reaction' === $comment->comment_type && (int) $comment_id !== $survivor_id ) {
				$deleted = true;
				wp_delete_comment( $comment_id, true );
			}
		};

		/*
		 * Insert the competing row after this request's pre-insert uniqueness
		 * check has passed, so it takes the earlier ID. Arm the cleanup only
		 * once that row exists, so its own insert does not trigger it.
		 */
		$inject = function ( $prepared ) use ( $note_id, $post_id, $race, &$survivor_id ) {
			if ( ! $survivor_id && isset( $prepared['comment_type'] ) && 'reaction' === $prepared['comment_type'] ) {
				$survivor_id = wp_insert_comment(
					array(
						'comment_post_ID'  => $post_id,
						'comment_parent'   => $note_id,
						'comment_type'     => 'reaction',
						'comment_content'  => '2764',
						'comment_approved' => 1,
						'user_id'          => self::$editor_id,
					)
				);
				add_action( 'wp_insert_comment', $race, 10, 2 );
			}
			return $prepared;
		};
		add_filter( 'rest_pre_insert_comment', $inject );

		try {
			$params  = array(
				'post'    => $post_id,
				'type'    => 'reaction',
				'parent'  => $note_id,
				'content' => '2764',
				'author'  => self::$editor_id,
			);
			$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
			$request->add_header( 'Content-Type', 'application/json' );
			$request->set_body( wp_json_encode( $params ) );
			$response = rest_get_server()->dispatch( $request );
		} finally {
			remove_filter( 'rest_pre_insert_comment', $inject );
			remove_action( 'wp_insert_comment', $race, 10 );
		}

		$this->assertTrue( $deleted, 'The race injection did not delete this request\'s row.' );
		$this->assertSame( 201, $response->get_status() );
		$this->assertSame( $survivor_id, $response->get_data()['id'], 'Response did not repoint to the surviving row.' );
	}

	/**
	 * Whitespace around the reaction key is trimmed before it is validated
	 * and stored.
	 */
	public function test_create_reaction_trims_key() {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create();
		$note_id = $this->create_note( $post_id, self::$editor_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body(
			wp_json_encode(
				array(
					'post'    => $post_id,
					'type'    => 'reaction',
					'parent'  => $note_id,
					'content' => " 2764\n",
				)
			)
		);
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 201, $response->get_status() );
		$this->assertSame( '2764', get_comment( $response->get_data()['id'] )->comment_content );
	}

	/**
	 * A reaction can only be created approved.
	 *
	 * Held, spammed or trashed reactions are invisible to the uniqueness check
	 * and the reaction summary, so repeated requests could pile them up.
	 *
	 * @dataProvider data_create_reaction_status
	 *
	 * @param string $status          Requested status.
	 * @param int    $expected_status Expected HTTP status.
	 */
	public function test_create_reaction_only_allows_approved_status( $status, $expected_status ) {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create();
		$note_id = $this->create_note( $post_id, self::$editor_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->add_header( 'Content-Type', 'application/json' );
		$request->set_body(
			wp_json_encode(
				array(
					'post'    => $post_id,
					'type'    => 'reaction',
					'parent'  => $note_id,
					'content' => '2764',
					'status'  => $status,
				)
			)
		);
		$response = rest_get_server()->dispatch( $request );

		if ( 201 === $expected_status ) {
			$this->assertSame( 201, $response->get_status() );
			$this->assertSame( '1', get_comment( $response->get_data()['id'] )->comment_approved );
			return;
		}

		$this->assertErrorResponse( 'rest_comment_invalid_status', $response, $expected_status );
		$this->assertSame(
			array(),
			get_comments(
				array(
					'parent' => $note_id,
					'type'   => 'reaction',
					'status' => 'any',
					'fields' => 'ids',
				)
			),
			'No reaction should have been stored.'
		);
	}

	public function data_create_reaction_status() {
		return array(
			'approve' => array( 'approve', 201 ),
			'hold'    => array( 'hold', 400 ),
			'spam'    => array( 'spam', 400 ),
			'trash'   => array( 'trash', 400 ),
		);
	}

	/**
	 * A note's `children` link keeps targeting its reply notes once reactions
	 * exist, and a note with only reactions does not advertise one.
	 */
	public function test_note_children_link_ignores_reactions() {
		wp_set_current_user( self::$editor_id );
		$post_id = self::factory()->post->create();
		$note_id = $this->create_note( $post_id, self::$editor_id );

		self::factory()->comment->create(
			array(
				'comment_post_ID'  => $post_id,
				'comment_type'     => 'reaction',
				'comment_parent'   => $note_id,
				'comment_approved' => 1,
				'user_id'          => self::$editor_id,
				'comment_content'  => '2764',
			)
		);

		$request = new WP_REST_Request( 'GET', '/wp/v2/comments/' . $note_id );
		$request->set_param( 'context', 'edit' );
		$response = rest_get_server()->dispatch( $request );

		$this->assertArrayNotHasKey( 'children', $response->get_links(), 'A note with only reactions should not advertise children.' );

		self::factory()->comment->create(
			array(
				'comment_post_ID'  => $post_id,
				'comment_type'     => 'note',
				'comment_parent'   => $note_id,
				'comment_approved' => 1,
				'user_id'          => self::$editor_id,
				'comment_content'  => 'Reply note',
			)
		);

		$response = rest_get_server()->dispatch( $request );
		$links    = $response->get_links();

		$this->assertArrayHasKey( 'children', $links, 'A note with a reply should advertise children.' );
		$href = $links['children'][0]['href'];
		$this->assertStringContainsString( 'type=note', $href );
		$this->assertStringNotContainsString( 'type=reaction', $href );
	}

	/**
	 * The curated reaction key for the heart emoji, as stored in a reaction's content.
	 */
	private const HEART_REACTION_KEY = '2764';

	/**
	 * Makes the editor the current user.
	 */
	private function act_as_editor(): void {
		$this->assertIsInt( self::$editor_id );
		wp_set_current_user( self::$editor_id );
	}

	/**
	 * Creates an open note by the editor on a new post.
	 *
	 * @return array{int, int} The post ID and the note ID.
	 */
	private function create_editor_note(): array {
		$post_id = self::factory()->post->create();
		$note_id = self::factory()->comment->create(
			array(
				'comment_post_ID'  => $post_id,
				'comment_type'     => 'note',
				'comment_approved' => 0,
				'user_id'          => self::$editor_id,
				'comment_content'  => 'Test note',
			)
		);

		$this->assertIsInt( $post_id );
		$this->assertIsInt( $note_id );

		return array( $post_id, $note_id );
	}

	/**
	 * Reads a note's reaction summary as the editor.
	 *
	 * @param int $note_id The note ID.
	 * @return array<array-key, array{count: int, current_user_reaction: int}>
	 */
	private function get_reaction_summary( int $note_id ): array {
		$this->act_as_editor();

		$request = new WP_REST_Request( 'GET', '/wp/v2/comments/' . $note_id );
		$request->set_param( 'context', 'edit' );

		$data = rest_get_server()->dispatch( $request )->get_data();
		$this->assertIsArray( $data );
		$this->assertArrayHasKey( 'reaction_summary', $data );
		$this->assertIsArray( $data['reaction_summary'] );

		/** @var array<array-key, array{count: int, current_user_reaction: int}> $summary */
		$summary = $data['reaction_summary'];

		return $summary;
	}

	/**
	 * A reaction stored against another post is not a reaction to this note,
	 * whatever its parent says.
	 */
	public function test_reaction_summary_ignores_reactions_stored_on_another_post(): void {
		list( , $note_id ) = $this->create_editor_note();
		$other_post_id     = self::factory()->post->create();

		self::factory()->comment->create(
			array(
				'comment_post_ID'  => $other_post_id,
				'comment_type'     => 'reaction',
				'comment_parent'   => $note_id,
				'comment_approved' => 1,
				'user_id'          => self::$subscriber_id,
				'comment_content'  => self::HEART_REACTION_KEY,
			)
		);

		$this->assertSame( array(), $this->get_reaction_summary( $note_id ) );
	}

	/**
	 * Only the curated emoji keys are summarized.
	 */
	public function test_reaction_summary_ignores_uncurated_keys(): void {
		list( $post_id, $note_id ) = $this->create_editor_note();

		self::factory()->comment->create(
			array(
				'comment_post_ID'  => $post_id,
				'comment_type'     => 'reaction',
				'comment_parent'   => $note_id,
				'comment_approved' => 1,
				'user_id'          => self::$subscriber_id,
				'comment_content'  => 'not-an-emoji-key',
			)
		);

		$this->assertSame( array(), $this->get_reaction_summary( $note_id ) );
	}

	/**
	 * A row holding markup around a curated key is not that key, so it is
	 * left out and does not add to the real key's count.
	 */
	public function test_reaction_summary_ignores_markup_around_a_curated_key(): void {
		list( $post_id, $note_id ) = $this->create_editor_note();

		$heart_id = self::factory()->comment->create(
			array(
				'comment_post_ID'  => $post_id,
				'comment_type'     => 'reaction',
				'comment_parent'   => $note_id,
				'comment_approved' => 1,
				'user_id'          => self::$editor_id,
				'comment_content'  => self::HEART_REACTION_KEY,
			)
		);

		self::factory()->comment->create(
			array(
				'comment_post_ID'  => $post_id,
				'comment_type'     => 'reaction',
				'comment_parent'   => $note_id,
				'comment_approved' => 1,
				'user_id'          => self::$subscriber_id,
				'comment_content'  => '<b>' . self::HEART_REACTION_KEY . '</b>',
			)
		);

		$summary = $this->get_reaction_summary( $note_id );

		$this->assertCount( 1, $summary );
		$this->assertArrayHasKey( self::HEART_REACTION_KEY, $summary );
		$this->assertSame( 1, $summary[ self::HEART_REACTION_KEY ]['count'] );
		$this->assertSame( $heart_id, $summary[ self::HEART_REACTION_KEY ]['current_user_reaction'] );
	}

	/**
	 * A note reply has to sit on the same post as the note it answers, or a
	 * user could thread their own note under one on a post they cannot read.
	 */
	public function test_cannot_create_note_reply_under_note_on_another_post(): void {
		list( , $note_id ) = $this->create_editor_note();
		$post_b_id         = self::factory()->post->create();

		$this->act_as_editor();

		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->set_param( 'type', 'note' );
		$request->set_param( 'post', $post_b_id );
		$request->set_param( 'parent', $note_id );
		$request->set_param( 'content', 'Reply from another post' );

		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_comment_invalid_parent', $response, 400 );
	}

	/**
	 * The same-post rule for note replies holds on update too.
	 */
	public function test_cannot_update_note_parent_to_note_on_another_post(): void {
		list( , $note_a_id ) = $this->create_editor_note();
		list( , $note_b_id ) = $this->create_editor_note();

		$this->act_as_editor();

		$request = new WP_REST_Request( 'PUT', '/wp/v2/comments/' . $note_b_id );
		$request->set_param( 'parent', $note_a_id );

		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_comment_invalid_parent', $response, 400 );

		$note_b = get_comment( $note_b_id );
		$this->assertInstanceOf( WP_Comment::class, $note_b );
		$this->assertSame( '0', $note_b->comment_parent );
	}

	/**
	 * A note cannot be threaded under a regular comment by an update.
	 */
	public function test_cannot_update_note_parent_to_a_comment(): void {
		list( $post_id, $note_id ) = $this->create_editor_note();
		$comment_id                = self::factory()->comment->create( array( 'comment_post_ID' => $post_id ) );

		$this->act_as_editor();

		$request = new WP_REST_Request( 'PUT', '/wp/v2/comments/' . $note_id );
		$request->set_param( 'parent', $comment_id );

		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_comment_invalid_parent', $response, 400 );
	}

	/**
	 * Moving a note reply to another post would leave it under a note on the
	 * post it left.
	 */
	public function test_cannot_move_note_reply_away_from_its_parent(): void {
		list( $post_id, $note_id ) = $this->create_editor_note();
		$other_post_id             = self::factory()->post->create();
		$reply_id                  = self::factory()->comment->create(
			array(
				'comment_post_ID'  => $post_id,
				'comment_type'     => 'note',
				'comment_parent'   => $note_id,
				'comment_approved' => 0,
				'user_id'          => self::$editor_id,
			)
		);
		$this->assertIsInt( $reply_id );

		$this->act_as_editor();

		$request = new WP_REST_Request( 'PUT', '/wp/v2/comments/' . $reply_id );
		$request->set_param( 'post', $other_post_id );

		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_comment_invalid_parent', $response, 400 );

		$reply = get_comment( $reply_id );
		$this->assertInstanceOf( WP_Comment::class, $reply );
		$this->assertSame( (string) $post_id, $reply->comment_post_ID );
	}

	/**
	 * A note's replies and reactions stay on its post, so moving the note
	 * would separate them and empty its reaction summary.
	 *
	 * @dataProvider data_note_child_types
	 *
	 * @param string $child_type Comment type of the note's child.
	 */
	public function test_cannot_move_note_that_has_children( string $child_type ): void {
		list( $post_id, $note_id ) = $this->create_editor_note();
		$other_post_id             = self::factory()->post->create();

		self::factory()->comment->create(
			array(
				'comment_post_ID'  => $post_id,
				'comment_type'     => $child_type,
				'comment_parent'   => $note_id,
				'comment_approved' => 'reaction' === $child_type ? 1 : 0,
				'user_id'          => self::$subscriber_id,
				'comment_content'  => 'reaction' === $child_type ? self::HEART_REACTION_KEY : 'Reply',
			)
		);

		$this->act_as_editor();

		$request = new WP_REST_Request( 'PUT', '/wp/v2/comments/' . $note_id );
		$request->set_param( 'post', $other_post_id );

		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_comment_has_children', $response, 400 );

		$note = get_comment( $note_id );
		$this->assertInstanceOf( WP_Comment::class, $note );
		$this->assertSame( (string) $post_id, $note->comment_post_ID );
	}

	/**
	 * Data provider.
	 *
	 * @return array<string, array{string}>
	 */
	public function data_note_child_types(): array {
		return array(
			'a reaction' => array( 'reaction' ),
			'a reply'    => array( 'note' ),
		);
	}

	/**
	 * A note with no replies or reactions can still move.
	 */
	public function test_can_move_note_without_children(): void {
		list( , $note_id ) = $this->create_editor_note();
		$other_post_id     = self::factory()->post->create();
		$this->assertIsInt( $other_post_id );

		$this->act_as_editor();

		$request = new WP_REST_Request( 'PUT', '/wp/v2/comments/' . $note_id );
		$request->set_param( 'post', $other_post_id );

		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 200, $response->get_status() );

		$note = get_comment( $note_id );
		$this->assertInstanceOf( WP_Comment::class, $note );
		$this->assertSame( (string) $other_post_id, $note->comment_post_ID );
	}

	/**
	 * The reaction summary ignores a reaction stored on another post, so the
	 * uniqueness check has to as well, or the user is refused a reaction they
	 * cannot see.
	 */
	public function test_reaction_stored_on_another_post_does_not_block_a_new_reaction(): void {
		list( $post_id, $note_id ) = $this->create_editor_note();
		$other_post_id             = self::factory()->post->create();

		self::factory()->comment->create(
			array(
				'comment_post_ID'  => $other_post_id,
				'comment_type'     => 'reaction',
				'comment_parent'   => $note_id,
				'comment_approved' => 1,
				'user_id'          => self::$editor_id,
				'comment_content'  => self::HEART_REACTION_KEY,
			)
		);

		$this->act_as_editor();

		$request = new WP_REST_Request( 'POST', '/wp/v2/comments' );
		$request->set_param( 'type', 'reaction' );
		$request->set_param( 'post', $post_id );
		$request->set_param( 'parent', $note_id );
		$request->set_param( 'content', self::HEART_REACTION_KEY );

		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 201, $response->get_status() );
		$this->assertArrayHasKey( self::HEART_REACTION_KEY, $this->get_reaction_summary( $note_id ) );
	}

	/**
	 * Moving a note reply to no post would leave it under a note on the post
	 * it left. WordPress 7.1.0 does not check the target post's permissions, so
	 * the controller is called directly.
	 */
	public function test_cannot_detach_note_reply_from_its_post(): void {
		list( $post_id, $note_id ) = $this->create_editor_note();
		$reply_id                  = self::factory()->comment->create(
			array(
				'comment_post_ID'  => $post_id,
				'comment_type'     => 'note',
				'comment_parent'   => $note_id,
				'comment_approved' => 0,
				'user_id'          => self::$editor_id,
			)
		);
		$this->assertIsInt( $reply_id );

		$this->act_as_editor();

		$request = new WP_REST_Request( 'PUT', '/wp/v2/comments/' . $reply_id );
		$request->set_param( 'id', $reply_id );
		$request->set_param( 'post', 0 );

		$controller = new Gutenberg_REST_Comment_Controller_7_2();

		$this->assertErrorResponse( 'rest_comment_invalid_parent', $controller->update_item( $request ), 400 );
	}

	/**
	 * The database can treat a key with another case or a trailing space as
	 * equal to the curated one, which must not hide or inflate the real count.
	 *
	 * @dataProvider data_lookalike_reaction_keys
	 *
	 * @param string $lookalike Stored content the database compares as equal to "1f44d".
	 */
	public function test_reaction_summary_ignores_lookalike_keys( string $lookalike ): void {
		list( $post_id, $note_id ) = $this->create_editor_note();

		foreach ( array( $lookalike, '1f44d' ) as $content ) {
			self::factory()->comment->create(
				array(
					'comment_post_ID'  => $post_id,
					'comment_type'     => 'reaction',
					'comment_parent'   => $note_id,
					'comment_approved' => 1,
					'user_id'          => self::$subscriber_id,
					'comment_content'  => $content,
				)
			);
		}

		$summary = $this->get_reaction_summary( $note_id );

		$this->assertSame( array( '1f44d' ), array_keys( $summary ) );
		$this->assertSame( 1, $summary['1f44d']['count'] );
	}

	/**
	 * Data provider.
	 *
	 * @return array<string, array{string}>
	 */
	public function data_lookalike_reaction_keys(): array {
		return array(
			'uppercase'      => array( '1F44D' ),
			'trailing space' => array( '1f44d ' ),
		);
	}
}
