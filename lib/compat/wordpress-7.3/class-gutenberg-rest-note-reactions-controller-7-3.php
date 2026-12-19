<?php
/**
 * REST API: Gutenberg_REST_Note_Reactions_Controller_7_3 class
 *
 * @package gutenberg
 * @since 7.3.0
 */

/**
 * Core controller used to add and remove emoji reactions on a note.
 *
 * Reactions are addressed by note and emoji, and always act for the current
 * user, so a request carries nothing but the URL:
 *
 * - `GET /wp/v2/notes/<note>/reactions` returns the note's reaction summary.
 * - `PUT /wp/v2/notes/<note>/reactions/<key>` adds the current user's reaction.
 * - `DELETE /wp/v2/notes/<note>/reactions/<key>` removes it.
 *
 * Adding and removing are idempotent, and both return the updated summary.
 * Reactions are stored as `reaction` comments, the same rows the comments
 * route reads and writes, through the rules in Gutenberg_Note_Reactions_7_3.
 *
 * @since 7.3.0
 *
 * @see Gutenberg_Note_Reactions_7_3
 */
class Gutenberg_REST_Note_Reactions_Controller_7_3 extends WP_REST_Controller {

	/**
	 * The namespace the routes are registered under.
	 */
	private const ROUTE_NAMESPACE = 'wp/v2';

	/**
	 * Constructor.
	 *
	 * @since 7.3.0
	 */
	public function __construct() {
		$this->namespace = self::ROUTE_NAMESPACE;
		$this->rest_base = 'notes/(?P<parent>[\d]+)/reactions';
	}

	/**
	 * Registers the routes for note reactions.
	 *
	 * @since 7.3.0
	 *
	 * @see register_rest_route()
	 */
	public function register_routes(): void {
		$parent_arg = array(
			'description' => __( 'The ID of the note.', 'gutenberg' ),
			'type'        => 'integer',
		);

		register_rest_route(
			self::ROUTE_NAMESPACE,
			'/' . $this->rest_base,
			array(
				'args'   => array(
					'parent' => $parent_arg,
				),
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => array( $this, 'get_items' ),
					'permission_callback' => array( $this, 'get_items_permissions_check' ),
				),
				'schema' => array( $this, 'get_public_item_schema' ),
			)
		);

		register_rest_route(
			self::ROUTE_NAMESPACE,
			'/' . $this->rest_base . '/(?P<key>[\da-f]+)',
			array(
				'args'   => array(
					'parent' => $parent_arg,
					'key'    => array(
						'description' => __( 'The hex key of the reaction emoji.', 'gutenberg' ),
						'type'        => 'string',
						'enum'        => Gutenberg_Note_Reactions_7_3::get_keys(),
					),
				),
				array(
					'methods'             => WP_REST_Server::EDITABLE,
					'callback'            => array( $this, 'update_item' ),
					'permission_callback' => array( $this, 'update_item_permissions_check' ),
				),
				array(
					'methods'             => WP_REST_Server::DELETABLE,
					'callback'            => array( $this, 'delete_item' ),
					'permission_callback' => array( $this, 'delete_item_permissions_check' ),
				),
				'schema' => array( $this, 'get_public_item_schema' ),
			)
		);
	}

	/**
	 * Checks if a given request has access to read a note's reactions.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return true|WP_Error True if the request has read access, WP_Error object otherwise.
	 */
	public function get_items_permissions_check( $request ) {
		$note = $this->get_note( $request );

		return is_wp_error( $note ) ? $note : true;
	}

	/**
	 * Retrieves a note's reaction summary.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return WP_REST_Response|WP_Error Response object on success, or WP_Error object on failure.
	 */
	public function get_items( $request ) {
		$note = $this->get_note( $request );
		if ( is_wp_error( $note ) ) {
			return $note;
		}

		return $this->prepare_summary_response( $note );
	}

	/**
	 * Checks if a given request has access to add a reaction.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return true|WP_Error True if the request has access, WP_Error object otherwise.
	 */
	public function update_item_permissions_check( $request ) {
		$note = $this->get_note( $request );
		if ( is_wp_error( $note ) ) {
			return $note;
		}

		if ( 'trash' === get_post_status( (int) $note->comment_post_ID ) ) {
			return new WP_Error(
				'rest_note_trash_post',
				__( 'Sorry, you are not allowed to react to notes on this post.', 'gutenberg' ),
				array( 'status' => 403 )
			);
		}

		return true;
	}

	/**
	 * Adds the current user's reaction to a note.
	 *
	 * Adding a reaction the user already has changes nothing.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return WP_REST_Response|WP_Error Response object on success, or WP_Error object on failure.
	 */
	public function update_item( $request ) {
		$note = $this->get_note( $request );
		if ( is_wp_error( $note ) ) {
			return $note;
		}

		$accepts_reactions = Gutenberg_Note_Reactions_7_3::check_note_accepts_reactions( $note );
		if ( is_wp_error( $accepts_reactions ) ) {
			return $accepts_reactions;
		}

		$key  = $this->get_key( $request );
		$user = wp_get_current_user();

		if ( ! Gutenberg_Note_Reactions_7_3::get_user_reaction_ids( $note, $user->ID, $key ) ) {
			// wp_insert_comment() expects slashed data.
			$reaction_id = wp_insert_comment(
				array(
					'comment_post_ID'      => (int) $note->comment_post_ID,
					'comment_parent'       => (int) $note->comment_ID,
					'comment_type'         => 'reaction',
					'comment_content'      => $key,
					'comment_approved'     => 1,
					'user_id'              => $user->ID,
					'comment_author'       => addslashes( $user->display_name ),
					'comment_author_email' => addslashes( $user->user_email ),
					'comment_author_url'   => addslashes( $user->user_url ),
				)
			);

			if ( ! $reaction_id ) {
				return new WP_Error(
					'rest_reaction_failed_create',
					__( 'Adding the reaction failed.', 'gutenberg' ),
					array( 'status' => 500 )
				);
			}

			Gutenberg_Note_Reactions_7_3::remove_duplicates( $note, $user->ID, $key );
		}

		return $this->prepare_summary_response( $note );
	}

	/**
	 * Checks if a given request has access to remove a reaction.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return true|WP_Error True if the request has access, WP_Error object otherwise.
	 */
	public function delete_item_permissions_check( $request ) {
		$note = $this->get_note( $request );
		if ( is_wp_error( $note ) ) {
			return $note;
		}

		// Reactions on a resolved thread are frozen, like adding new ones.
		if ( Gutenberg_Note_Reactions_7_3::is_thread_resolved( $note ) ) {
			return new WP_Error(
				'rest_cannot_delete',
				__( 'A reaction cannot be removed from a resolved note.', 'gutenberg' ),
				array( 'status' => 403 )
			);
		}

		return true;
	}

	/**
	 * Removes the current user's reaction from a note.
	 *
	 * Only the current user's own reaction is removed. Removing a reaction the
	 * user does not have changes nothing.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return WP_REST_Response|WP_Error Response object on success, or WP_Error object on failure.
	 */
	public function delete_item( $request ) {
		$note = $this->get_note( $request );
		if ( is_wp_error( $note ) ) {
			return $note;
		}

		$reaction_ids = Gutenberg_Note_Reactions_7_3::get_user_reaction_ids( $note, get_current_user_id(), $this->get_key( $request ) );

		foreach ( $reaction_ids as $reaction_id ) {
			if ( ! wp_delete_comment( $reaction_id, true ) ) {
				return new WP_Error(
					'rest_cannot_delete',
					__( 'The reaction cannot be removed.', 'gutenberg' ),
					array( 'status' => 500 )
				);
			}
		}

		return $this->prepare_summary_response( $note );
	}

	/**
	 * Retrieves the note's reactions schema, conforming to JSON Schema.
	 *
	 * @since 7.3.0
	 *
	 * @return array<mixed> Item schema data.
	 */
	public function get_item_schema() {
		if ( $this->schema ) {
			return $this->add_additional_fields_schema( $this->schema );
		}

		$this->schema = array(
			'$schema'    => 'http://json-schema.org/draft-04/schema#',
			'title'      => 'note-reactions',
			'type'       => 'object',
			'properties' => array(
				'note'      => array(
					'description' => __( 'The ID of the note.', 'gutenberg' ),
					'type'        => 'integer',
					'context'     => array( 'view', 'edit' ),
					'readonly'    => true,
				),
				'reactions' => array(
					'description'          => __( 'Reaction counts keyed by emoji hex key, with the ID of the current user\'s own reaction, or 0.', 'gutenberg' ),
					'type'                 => 'object',
					'context'              => array( 'view', 'edit' ),
					'readonly'             => true,
					'additionalProperties' => array(
						'type'       => 'object',
						'properties' => array(
							'count'                 => array(
								'type' => 'integer',
							),
							'current_user_reaction' => array(
								'type' => 'integer',
							),
						),
					),
				),
				'reactors'  => array(
					'description'          => __( 'The users who reacted, keyed by emoji hex key, earliest first.', 'gutenberg' ),
					'type'                 => 'object',
					'context'              => array( 'view', 'edit' ),
					'readonly'             => true,
					'additionalProperties' => array(
						'type'  => 'array',
						'items' => array(
							'type'       => 'object',
							'properties' => array(
								'id'   => array(
									'type' => 'integer',
								),
								'name' => array(
									'type' => 'string',
								),
							),
						),
					),
				),
			),
		);

		return $this->add_additional_fields_schema( $this->schema );
	}

	/**
	 * Gets the note a request addresses, if the current user can see its reactions.
	 *
	 * Reactions are visible to, and added by, the users who can edit the
	 * note's post.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return WP_Comment|WP_Error The note, or WP_Error object on failure.
	 */
	protected function get_note( WP_REST_Request $request ) {
		if ( ! is_user_logged_in() ) {
			return new WP_Error(
				'rest_not_logged_in',
				__( 'Sorry, you must be logged in to react to notes.', 'gutenberg' ),
				array( 'status' => 401 )
			);
		}

		$note = get_comment( absint( $request['parent'] ) );

		if ( ! $note instanceof WP_Comment || 'note' !== $note->comment_type ) {
			return new WP_Error(
				'rest_note_invalid_id',
				__( 'Invalid note ID.', 'gutenberg' ),
				array( 'status' => 404 )
			);
		}

		/*
		 * Without its post, `edit_comment` falls back to `edit_posts`, which
		 * would open an orphaned note to every contributor.
		 */
		$post = get_post( (int) $note->comment_post_ID );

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

		if ( ! current_user_can( 'edit_comment', (int) $note->comment_ID ) ) {
			return new WP_Error(
				'rest_cannot_read_notes',
				__( 'Sorry, you are not allowed to read notes for this post.', 'gutenberg' ),
				array( 'status' => rest_authorization_required_code() )
			);
		}

		return $note;
	}

	/**
	 * Checks if a post type supports notes.
	 *
	 * Matches the comments controller's check.
	 *
	 * @since 7.3.0
	 *
	 * @param string $post_type Post type name.
	 * @return bool True if the post type supports notes, false otherwise.
	 */
	protected function check_post_type_supports_notes( string $post_type ): bool {
		$supports = get_all_post_type_supports( $post_type );

		if ( ! isset( $supports['editor'] ) || ! is_array( $supports['editor'] ) ) {
			return false;
		}

		return array_any( $supports['editor'], fn( $item ) => is_array( $item ) && ! empty( $item['notes'] ) );
	}

	/**
	 * Gets the emoji key a request addresses.
	 *
	 * The route argument's enum has already limited it to the allowed keys.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return string Emoji hex key.
	 */
	protected function get_key( WP_REST_Request $request ): string {
		$key = $request['key'];

		return is_string( $key ) ? $key : '';
	}

	/**
	 * Prepares a note's reaction summary and reacting users for the response.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_Comment $note The note.
	 * @return WP_REST_Response Response object.
	 */
	protected function prepare_summary_response( WP_Comment $note ): WP_REST_Response {
		$note_id   = (int) $note->comment_ID;
		$summaries = Gutenberg_Note_Reactions_7_3::get_summaries( array( $note_id ) );

		return new WP_REST_Response(
			array(
				'note'      => $note_id,
				'reactions' => $summaries[ $note_id ] ?? array(),
				'reactors'  => Gutenberg_Note_Reactions_7_3::get_reactors( $note ),
			)
		);
	}
}
