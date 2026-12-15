<?php
/**
 * REST API: Gutenberg_REST_Autosaves_Controller_7_3 class
 *
 * @package gutenberg
 */

/**
 * Controller which provides a REST endpoint for autosaves.
 *
 * Stores revisioned meta, such as footnotes, when an author's autosave updates
 * their own draft directly. Core drops the request's meta in that case.
 *
 * @since 7.3.0
 *
 * @see WP_REST_Autosaves_Controller
 */
class Gutenberg_REST_Autosaves_Controller_7_3 extends WP_REST_Autosaves_Controller {

	/**
	 * Controller of the parent post type, which core keeps private.
	 *
	 * @var WP_REST_Controller
	 */
	protected WP_REST_Controller $gutenberg_parent_controller;

	/**
	 * Constructor.
	 *
	 * @since 7.3.0
	 *
	 * @param string $parent_post_type Post type of the parent.
	 */
	public function __construct( $parent_post_type ) {
		parent::__construct( $parent_post_type );

		$post_type_object  = get_post_type_object( $parent_post_type );
		$parent_controller = $post_type_object ? $post_type_object->get_rest_controller() : null;

		$this->gutenberg_parent_controller = $parent_controller ?? new WP_REST_Posts_Controller( $parent_post_type );
	}

	/**
	 * Creates, updates or deletes an autosave revision.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return WP_REST_Response|WP_Error Response object on success, or WP_Error object on failure.
	 */
	public function create_item( $request ) {
		if ( ! defined( 'WP_RUN_CORE_TESTS' ) && ! defined( 'DOING_AUTOSAVE' ) ) {
			define( 'DOING_AUTOSAVE', true );
		}

		$post = $this->get_parent( absint( $request->get_param( 'id' ) ) );

		if ( is_wp_error( $post ) ) {
			return $post;
		}

		$prepared_post = $this->gutenberg_parent_controller->prepare_item_for_database( $request );

		if ( is_wp_error( $prepared_post ) ) {
			return $prepared_post;
		}

		$post_data       = (array) $prepared_post;
		$post_data['ID'] = $post->ID;
		$meta            = (array) $request->get_param( 'meta' );

		// The post lock shows whether the author left the post open in another tab.
		if ( ! function_exists( 'wp_check_post_lock' ) ) {
			require_once ABSPATH . 'wp-admin/includes/post.php';
		}

		$is_draft = 'draft' === $post->post_status || 'auto-draft' === $post->post_status;

		/*
		 * When a post is still in draft form, updates from the author can directly update the post.
		 * Other autosaves must be stored as per-user autosave revisions.
		 */
		$should_update_parent_draft_post = (
			$is_draft &&
			get_current_user_id() === (int) $post->post_author &&
			! wp_check_post_lock( $post->ID )
		);

		if ( $should_update_parent_draft_post ) {
			// Store the meta an autosave revision would have stored.
			$revisioned_meta = array();
			foreach ( wp_post_revision_meta_keys( $post->post_type ) as $meta_key ) {
				if ( is_string( $meta_key ) && array_key_exists( $meta_key, $meta ) ) {
					$revisioned_meta[ $meta_key ] = $meta[ $meta_key ];
				}
			}

			$autosave_id = $this->update_parent_draft( $post, $post_data, $revisioned_meta );
		} else {
			$autosave_id = $this->create_post_autosave( $post_data, $meta );
		}

		if ( is_wp_error( $autosave_id ) ) {
			return $autosave_id;
		}

		$autosave = get_post( absint( $autosave_id ) );

		if ( ! $autosave instanceof WP_Post ) {
			return new WP_Error( 'rest_post_invalid_id', __( 'Invalid post ID.', 'gutenberg' ), array( 'status' => 404 ) );
		}

		$request->set_param( 'context', 'edit' );

		$response = $this->prepare_item_for_response( $autosave, $request );

		return rest_ensure_response( $response );
	}

	/**
	 * Updates a draft and its meta directly, in place of an autosave revision.
	 *
	 * The after insert hooks fire once the meta is stored, as they do for a
	 * regular update.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_Post              $post      The parent post, before the update.
	 * @param array<mixed>         $post_data Prepared post data, unslashed.
	 * @param array<string, mixed> $meta      Meta values to store on the post.
	 * @return int|WP_Error The post ID on success, or WP_Error on failure.
	 */
	protected function update_parent_draft( WP_Post $post, array $post_data, array $meta ) {
		/** @var array{ID: int} $postarr Prepared fields, keyed as wp_update_post() expects. */
		$postarr = wp_slash( $post_data );
		$post_id = wp_update_post( $postarr, true, false );

		if ( is_wp_error( $post_id ) ) {
			return $post_id;
		}

		if ( ! empty( $meta ) ) {
			$meta_fields = new WP_REST_Post_Meta_Fields( $post->post_type );
			$meta_update = $meta_fields->update_value( $meta, $post_id );

			if ( is_wp_error( $meta_update ) ) {
				return $meta_update;
			}
		}

		wp_after_insert_post( $post_id, true, $post );

		return $post_id;
	}
}
