<?php
/**
 * REST API: Gutenberg_REST_Notes_Controller_7_3 class
 *
 * @package gutenberg
 * @since 7.3.0
 */

/**
 * Core controller used to access editorial notes via the REST API.
 *
 * Notes are stored as `note` comments, so this controller extends the comments
 * controller and keeps the same underlying object type: the same comment meta,
 * the same `rest_prepare_comment` filter, and the same fields registered through
 * `register_rest_field( 'comment', ... )` all continue to apply. What changes is
 * the shape of the collection, which is modelled on how notes are used rather
 * than on how comments are:
 *
 * - Notes are always scoped to a post. `post` is required, and access is a
 *   single question: can the current user edit that post?
 * - The collection returns *threads*. Replies are nested under their parent in
 *   a `replies` array instead of being interleaved as sibling rows, so
 *   pagination cuts between threads and never orphans a reply from its parent.
 * - Replies are prepared in the same context as their parent, so a thread
 *   fetched with `context=edit` carries `content.raw` all the way down. The
 *   `_embed` route on `wp/v2/comments` can only return them in `view` context.
 * - `type` is fixed to `note` and `status` defaults to `all`, because a note is
 *   equally interesting whether it is open (`hold`) or resolved (`approved`).
 *
 * Threads are one level deep, matching the editor UI. A reply to a reply is
 * stored fine but is not nested any further than its top-level ancestor.
 *
 * @since 7.3.0
 *
 * @see Gutenberg_REST_Comment_Controller_7_2
 */
class Gutenberg_REST_Notes_Controller_7_3 extends Gutenberg_REST_Comment_Controller_7_2 {

	/**
	 * Constructor.
	 *
	 * @since 7.3.0
	 */
	public function __construct() {
		parent::__construct();

		$this->rest_base = 'notes';
	}

	/**
	 * Checks if a given request has access to read notes.
	 *
	 * Notes live alongside a post and are visible to everyone who can edit that
	 * post, so the check collapses to `edit_post` for every requested post.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return true|WP_Error True if the request has read access, WP_Error object otherwise.
	 */
	public function get_items_permissions_check( $request ) {
		if ( ! is_user_logged_in() ) {
			return new WP_Error(
				'rest_notes_not_logged_in',
				__( 'Sorry, you are not allowed to read notes.', 'gutenberg' ),
				array( 'status' => rest_authorization_required_code() )
			);
		}

		$requested = (array) $request['post'];

		if ( empty( $requested ) ) {
			return new WP_Error(
				'rest_notes_missing_post',
				__( 'Notes must be requested for at least one post.', 'gutenberg' ),
				array( 'status' => 400 )
			);
		}

		// The query receives the request as is, so every ID must be checked.
		$post_ids = array_filter( array_map( 'absint', $requested ) );

		if ( count( $post_ids ) !== count( $requested ) ) {
			return new WP_Error(
				'rest_notes_invalid_post',
				__( 'Invalid post ID.', 'gutenberg' ),
				array( 'status' => 400 )
			);
		}

		foreach ( $post_ids as $post_id ) {
			$check = $this->check_note_post_permission( $post_id );

			if ( is_wp_error( $check ) ) {
				return $check;
			}
		}

		return true;
	}

	/**
	 * Retrieves a list of note threads.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return WP_REST_Response|WP_Error Response object on success, or WP_Error object on failure.
	 */
	public function get_items( $request ) {
		/*
		 * `type` and `parent` are not exposed as collection parameters, so the
		 * comments controller never maps them onto the comment query. They are
		 * pinned here instead: without an explicit `type`, WP_Comment_Query
		 * excludes notes outright.
		 */
		$scope_to_threads = static function ( array $prepared_args ): array {
			$prepared_args['type']   = 'note';
			$prepared_args['parent'] = 0;

			return $prepared_args;
		};

		// Lets the comments controller pre-fetch reaction summaries for the page.
		$request['type'] = 'note';

		add_filter( 'rest_comment_query', $scope_to_threads, PHP_INT_MAX );

		try {
			$response = parent::get_items( $request );
		} finally {
			remove_filter( 'rest_comment_query', $scope_to_threads, PHP_INT_MAX );
		}

		if ( is_wp_error( $response ) ) {
			return $response;
		}

		return $this->attach_replies( $response, $request );
	}

	/**
	 * Retrieves a single note thread.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return WP_REST_Response|WP_Error Response object on success, or WP_Error object on failure.
	 */
	public function get_item( $request ) {
		$response = parent::get_item( $request );

		if ( is_wp_error( $response ) ) {
			return $response;
		}

		return $this->attach_replies( $response, $request );
	}

	/**
	 * Checks if a given request has access to read a note.
	 *
	 * Reading a note in any context is the same permission as editing it: the
	 * comments controller's `moderate_comments` gate does not apply, because a
	 * note belongs to whoever is editing the post rather than to the site's
	 * comment moderators.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return true|WP_Error True if the request has read access for the item, WP_Error object otherwise.
	 */
	public function get_item_permissions_check( $request ) {
		$note = $this->get_comment( absint( $request['id'] ) );

		if ( is_wp_error( $note ) ) {
			return $note;
		}

		if ( ! current_user_can( 'edit_comment', $note->comment_ID ) ) {
			return new WP_Error(
				'rest_cannot_read_notes',
				__( 'Sorry, you are not allowed to read notes for this post.', 'gutenberg' ),
				array( 'status' => rest_authorization_required_code() )
			);
		}

		return true;
	}

	/**
	 * Creates a note.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return WP_REST_Response|WP_Error Response object on success, or WP_Error object on failure.
	 */
	public function create_item( $request ) {
		$request['type'] = 'note';

		$this->remove_commenter_fields( $request );

		return parent::create_item( $request );
	}

	/**
	 * Updates a note.
	 *
	 * A note stays on its post and in its thread: replies and reactions are
	 * tied to both, and the editor never moves one.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return WP_REST_Response|WP_Error Response object on success, or WP_Error object on failure.
	 */
	public function update_item( $request ) {
		$note = $this->get_comment( absint( $request['id'] ) );

		if ( is_wp_error( $note ) ) {
			return $note;
		}

		$is_moving = isset( $request['post'] ) && absint( $request['post'] ) !== (int) $note->comment_post_ID;
		$is_moving = $is_moving || ( isset( $request['parent'] ) && absint( $request['parent'] ) !== (int) $note->comment_parent );

		if ( $is_moving ) {
			return new WP_Error(
				'rest_note_cannot_move',
				__( 'A note cannot be moved to another post or thread.', 'gutenberg' ),
				array( 'status' => 400 )
			);
		}

		$this->remove_commenter_fields( $request );

		return parent::update_item( $request );
	}

	/**
	 * Removes the anonymous commenter fields from a write request.
	 *
	 * They are not in the schema, so nothing validates them, but the comments
	 * controller would still store them.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 */
	protected function remove_commenter_fields( WP_REST_Request $request ): void {
		foreach ( array( 'author_email', 'author_ip', 'author_url', 'author_user_agent' ) as $field ) {
			unset( $request[ $field ] );
		}
	}

	/**
	 * Checks if a given request has access to create a note.
	 *
	 * Applies the comments controller's note rules: the user must be logged in
	 * and able to edit a post that supports notes. None of the public
	 * commenting rules apply, so a note is allowed on a draft and on a post
	 * whose discussion is closed.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return true|WP_Error True if the request has access to create items, WP_Error object otherwise.
	 */
	public function create_item_permissions_check( $request ) {
		$request['type'] = 'note';

		return parent::create_item_permissions_check( $request );
	}

	/**
	 * Gets the note, if the ID is valid.
	 *
	 * Guards the single-note routes so `wp/v2/notes/<id>` cannot be used to read
	 * or edit an ordinary comment that happens to share the ID space.
	 *
	 * @since 7.3.0
	 *
	 * @param int $id Supplied ID.
	 * @return WP_Comment|WP_Error Comment object if the ID is a note, WP_Error object otherwise.
	 */
	protected function get_comment( $id ) {
		$comment = parent::get_comment( $id );

		if ( is_wp_error( $comment ) ) {
			return $comment;
		}

		if ( 'note' !== $comment->comment_type ) {
			return new WP_Error(
				'rest_note_invalid_id',
				__( 'Invalid note ID.', 'gutenberg' ),
				array( 'status' => 404 )
			);
		}

		return $comment;
	}

	/**
	 * Prepares links for the request.
	 *
	 * Drops the `children` link the comments controller builds. Replies already
	 * travel inside the response, and assembling that link costs a `COUNT` query
	 * per note, the single most expensive part of rendering a large thread list.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_Comment $comment Comment object.
	 * @return array<mixed> Links for the given note.
	 */
	protected function prepare_links( $comment ) {
		$links = parent::prepare_links( $comment );

		unset( $links['children'] );

		return $links;
	}

	/**
	 * Retrieves the note's schema, conforming to JSON Schema.
	 *
	 * @since 7.3.0
	 *
	 * @return array<mixed> Item schema data.
	 */
	public function get_item_schema() {
		/*
		 * The schema title stays `comment`: a note is a comment record, so
		 * comment meta and anything registered through
		 * `register_rest_field( 'comment', ... )` must keep applying here.
		 */
		$schema     = parent::get_item_schema();
		$properties = isset( $schema['properties'] ) && is_array( $schema['properties'] ) ? $schema['properties'] : array();

		/*
		 * Notes are authored by logged-in users, so the anonymous commenter
		 * identity fields never carry a value, and a note has no permalink.
		 */
		unset(
			$properties['author_email'],
			$properties['author_ip'],
			$properties['author_url'],
			$properties['author_user_agent'],
			$properties['link']
		);

		$properties['reply_count'] = array(
			'description' => __( 'The number of replies written in the thread, not counting the entries that record a resolution.', 'gutenberg' ),
			'type'        => 'integer',
			'context'     => array( 'view', 'edit' ),
			'readonly'    => true,
		);

		$properties['replies'] = array(
			'description' => __( 'The replies in the thread, oldest first.', 'gutenberg' ),
			'type'        => 'array',
			'context'     => array( 'view', 'edit' ),
			'readonly'    => true,
			'items'       => array(
				'type' => 'object',
			),
		);

		$schema['properties'] = $properties;

		return $schema;
	}

	/**
	 * Retrieves the query params for the notes collection.
	 *
	 * @since 7.3.0
	 *
	 * @return array<mixed> Collection parameters.
	 */
	public function get_collection_params() {
		$query_params = parent::get_collection_params();

		// A note is always read by someone editing the post it belongs to.
		if ( isset( $query_params['context'] ) && is_array( $query_params['context'] ) ) {
			$query_params['context']['default'] = 'edit';
		}

		/*
		 * The collection is threads-only and always `note` typed, so the
		 * parameters that would let a client ask for anything else are not
		 * exposed.
		 */
		unset(
			$query_params['type'],
			$query_params['parent'],
			$query_params['parent_exclude'],
			$query_params['author_email'],
			$query_params['password']
		);

		/*
		 * Dropping the default is what makes `required` bite: an empty array
		 * would otherwise satisfy the presence check.
		 */
		if ( isset( $query_params['post'] ) && is_array( $query_params['post'] ) ) {
			unset( $query_params['post']['default'] );
			$query_params['post']['required'] = true;
		}

		/*
		 * Open and resolved notes are both interesting, so `approve` is not a
		 * useful default for a collection that models a review workflow.
		 */
		if ( isset( $query_params['status'] ) && is_array( $query_params['status'] ) ) {
			$query_params['status']['default'] = 'all';
		}

		return $query_params;
	}

	/**
	 * Checks that a post exists, supports notes, and is editable by the current user.
	 *
	 * @since 7.3.0
	 *
	 * @param int $post_id Post ID.
	 * @return true|WP_Error True when notes on the post are readable, WP_Error object otherwise.
	 */
	protected function check_note_post_permission( $post_id ) {
		$post = get_post( $post_id );

		if ( ! $post ) {
			return new WP_Error(
				'rest_post_invalid_id',
				__( 'Invalid post ID.', 'gutenberg' ),
				array( 'status' => 404 )
			);
		}

		if ( ! $this->check_post_type_supports_notes( $post->post_type ) ) {
			return new WP_Error(
				'rest_note_not_supported_post_type',
				__( 'Sorry, this post type does not support notes.', 'gutenberg' ),
				array( 'status' => 403 )
			);
		}

		if ( ! current_user_can( 'edit_post', $post->ID ) ) {
			return new WP_Error(
				'rest_cannot_read_notes',
				__( 'Sorry, you are not allowed to read notes for this post.', 'gutenberg' ),
				array( 'status' => rest_authorization_required_code() )
			);
		}

		return true;
	}

	/**
	 * Nests each thread's replies into the prepared response.
	 *
	 * Replies for the whole page are fetched in one query, so the cost does not
	 * grow with the number of threads on the page.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Response $response Prepared response holding one thread or a page of them.
	 * @param WP_REST_Request  $request  Full details about the request.
	 * @return WP_REST_Response Response with `replies` and `reply_count` filled in.
	 */
	protected function attach_replies( $response, $request ) {
		if ( $request->is_method( 'HEAD' ) ) {
			return $response;
		}

		$fields       = $this->get_fields_for_response( $request );
		$want_replies = rest_is_field_included( 'replies', $fields );
		$want_count   = rest_is_field_included( 'reply_count', $fields );

		if ( ! $want_replies && ! $want_count ) {
			return $response;
		}

		$data = $response->get_data();
		if ( ! is_array( $data ) ) {
			return $response;
		}

		$is_single = ! wp_is_numeric_array( $data );
		$threads   = $is_single ? array( $data ) : $data;

		/*
		 * `_fields` can omit the ID, and without it there is nothing to hang
		 * replies off of.
		 */
		$thread_ids = array();
		foreach ( $threads as $index => $thread ) {
			if ( is_array( $thread ) && isset( $thread['id'] ) ) {
				$thread_ids[ $index ] = absint( $thread['id'] );
			}
		}

		if ( empty( $thread_ids ) ) {
			return $response;
		}

		list( $replies_by_parent, $counts_by_parent ) = $this->get_replies( array_values( $thread_ids ), $request );

		foreach ( $thread_ids as $index => $thread_id ) {
			$thread = $threads[ $index ];
			if ( ! is_array( $thread ) ) {
				continue;
			}

			if ( $want_replies ) {
				$thread['replies'] = $replies_by_parent[ $thread_id ] ?? array();
			}

			if ( $want_count ) {
				$thread['reply_count'] = $counts_by_parent[ $thread_id ] ?? 0;
			}

			$threads[ $index ] = $thread;
		}

		$response->set_data( $is_single ? $threads[0] : $threads );

		return $response;
	}

	/**
	 * Fetches and prepares the replies belonging to a set of threads.
	 *
	 * @since 7.3.0
	 *
	 * @param int[]           $thread_ids Top-level note IDs.
	 * @param WP_REST_Request $request    Full details about the request.
	 * @return array{0: array<int, list<mixed>>, 1: array<int, int>} {
	 *     Two maps, both keyed by parent note ID.
	 *
	 *     @type array $0 Prepared reply arrays, oldest first.
	 *     @type array $1 Written reply counts.
	 * }
	 */
	protected function get_replies( $thread_ids, $request ) {
		$query = new WP_Comment_Query();

		$replies = $query->query(
			array(
				'parent__in'                => $thread_ids,
				'type'                      => 'note',
				'status'                    => 'all',
				'orderby'                   => 'comment_date_gmt',
				'order'                     => 'ASC',
				'number'                    => 0,
				'no_found_rows'             => true,
				'update_comment_post_cache' => true,
			)
		);

		$replies_by_parent = array();
		$counts_by_parent  = array();

		// A reply only belongs to a thread on its own post.
		$notes = array();
		foreach ( $replies as $reply ) {
			if ( ! $reply instanceof WP_Comment ) {
				continue;
			}

			$thread = get_comment( (int) $reply->comment_parent );
			if ( $thread && $thread->comment_post_ID === $reply->comment_post_ID ) {
				$notes[] = $reply;
			}
		}

		if ( rest_is_field_included( 'reaction_summary', $this->get_fields_for_response( $request ) ) ) {
			$note_ids = array();
			foreach ( $notes as $note ) {
				$note_ids[] = (int) $note->comment_ID;
			}
			$this->reaction_summaries = Gutenberg_Note_Reactions_7_3::get_summaries( $note_ids );
		}

		foreach ( $notes as $reply ) {
			if ( ! $this->check_read_permission( $reply, $request ) ) {
				continue;
			}

			$parent_id = (int) $reply->comment_parent;

			$prepared = $this->prepare_item_for_response( $reply, $request );

			$replies_by_parent[ $parent_id ][] = $this->prepare_response_for_collection( $prepared );

			/*
			 * Resolving or reopening a thread records a reply of its own, marked
			 * with `_wp_note_status`. The thread needs those to render its
			 * history, but they are not something anyone wrote, so they stay out
			 * of the count a caller shows as "N replies". The meta cache is
			 * primed by the query above, so this costs no extra round trip.
			 */
			$note_status = get_comment_meta( (int) $reply->comment_ID, '_wp_note_status', true );
			if ( ! in_array( $note_status, array( 'resolved', 'reopen' ), true ) ) {
				$counts_by_parent[ $parent_id ] = isset( $counts_by_parent[ $parent_id ] ) ? $counts_by_parent[ $parent_id ] + 1 : 1;
			}
		}

		$this->reaction_summaries = null;

		return array( $replies_by_parent, $counts_by_parent );
	}
}
