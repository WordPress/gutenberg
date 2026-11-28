<?php
/**
 * REST API: Gutenberg_REST_Revision_Restore_Controller_7_3 class
 *
 * @package gutenberg
 */

/**
 * Controller which provides a REST endpoint for restoring a revision.
 *
 * The restore runs through wp_restore_post_revision(), like the classic
 * revisions screen, so the `wp_restore_post_revision` action fires and all
 * revisioned meta is restored, including meta that is not shown in REST.
 *
 * @since 7.3.0
 */
class Gutenberg_REST_Revision_Restore_Controller_7_3 extends WP_REST_Controller {

	/**
	 * Post type of the revisions' parent.
	 *
	 * @since 7.3.0
	 * @var string
	 */
	protected string $parent_post_type;

	/**
	 * REST base of the parent post type.
	 *
	 * @since 7.3.0
	 * @var string
	 */
	protected string $parent_base;

	/**
	 * The parent post type when it is a template or a template part, which
	 * are addressed by a `theme//slug` ID.
	 *
	 * @since 7.3.0
	 * @var 'wp_template'|'wp_template_part'|null
	 */
	protected ?string $template_type = null;

	/**
	 * REST controller of the parent post type.
	 *
	 * @since 7.3.0
	 * @var WP_REST_Controller
	 */
	protected WP_REST_Controller $parent_controller;

	/**
	 * Constructor.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_Post_Type       $post_type_object  Post type of the revisions' parent.
	 * @param WP_REST_Controller $parent_controller REST controller of that post type.
	 */
	public function __construct( WP_Post_Type $post_type_object, WP_REST_Controller $parent_controller ) {
		$this->parent_post_type  = $post_type_object->name;
		$this->parent_controller = $parent_controller;
		$this->rest_base         = 'revisions';
		$this->parent_base       = ! empty( $post_type_object->rest_base ) && is_string( $post_type_object->rest_base ) ? $post_type_object->rest_base : $post_type_object->name;
		$this->namespace         = ! empty( $post_type_object->rest_namespace ) && is_string( $post_type_object->rest_namespace ) ? $post_type_object->rest_namespace : 'wp/v2';

		if (
			$parent_controller instanceof WP_REST_Templates_Controller &&
			( 'wp_template' === $post_type_object->name || 'wp_template_part' === $post_type_object->name )
		) {
			$this->template_type = $post_type_object->name;
		}
	}

	/**
	 * Registers the route to restore a revision.
	 *
	 * @since 7.3.0
	 *
	 * @return void
	 */
	public function register_routes() {
		if ( null !== $this->template_type ) {
			$parent_pattern = sprintf(
				'(?P<parent>%s%s)',
				/*
				 * Matches theme's directory: `/themes/<subdirectory>/<theme>/` or `/themes/<theme>/`.
				 * Excludes invalid directory name characters: `/:<>*?"|`.
				 */
				'([^\/:<>\*\?"\|]+(?:\/[^\/:<>\*\?"\|]+)?)',
				// Matches the template name.
				'[\/\w%-]+'
			);
			$parent_args = array(
				'description'       => __( 'The id of a template', 'gutenberg' ),
				'type'              => 'string',
				'sanitize_callback' => array( $this->parent_controller, '_sanitize_template_id' ),
			);
		} else {
			$parent_pattern = '(?P<parent>[\d]+)';
			$parent_args    = array(
				'description' => __( 'The ID for the parent of the revision.', 'gutenberg' ),
				'type'        => 'integer',
			);
		}

		register_rest_route(
			$this->namespace ? $this->namespace : 'wp/v2',
			'/' . $this->parent_base . '/' . $parent_pattern . '/' . $this->rest_base . '/(?P<id>[\d]+)/restore',
			array(
				'args' => array(
					'parent' => $parent_args,
					'id'     => array(
						'description' => __( 'Unique identifier for the revision.', 'gutenberg' ),
						'type'        => 'integer',
					),
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( $this, 'restore_item' ),
					'permission_callback' => array( $this, 'restore_item_permissions_check' ),
				),
			)
		);
	}

	/**
	 * Checks if a given request has access to restore a revision.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return true|WP_Error True if the request has access to restore the revision, WP_Error object otherwise.
	 */
	public function restore_item_permissions_check( $request ) {
		$parent_post = $this->get_parent( $request['parent'] );
		if ( is_wp_error( $parent_post ) ) {
			return $parent_post;
		}

		if ( ! current_user_can( 'edit_post', $parent_post->ID ) ) {
			return new WP_Error(
				'rest_cannot_restore_revision',
				__( 'Sorry, you are not allowed to restore revisions of this post.', 'gutenberg' ),
				array( 'status' => rest_authorization_required_code() )
			);
		}

		return true;
	}

	/**
	 * Restores a revision and returns the updated parent.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return WP_REST_Response|WP_Error The parent as its own endpoint returns it for editing, or WP_Error object on failure.
	 */
	public function restore_item( $request ) {
		$parent_post = $this->get_parent( $request['parent'] );
		if ( is_wp_error( $parent_post ) ) {
			return $parent_post;
		}

		$revision_id = $request['id'];
		$revision    = is_numeric( $revision_id ) ? get_post( (int) $revision_id ) : null;
		if ( ! $revision instanceof WP_Post || 'revision' !== $revision->post_type ) {
			return new WP_Error(
				'rest_post_invalid_id',
				__( 'Invalid revision ID.', 'gutenberg' ),
				array( 'status' => 404 )
			);
		}

		if ( $parent_post->ID !== $revision->post_parent ) {
			return new WP_Error(
				'rest_revision_parent_id_mismatch',
				/* translators: %d: A post id. */
				sprintf( __( 'The revision does not belong to the specified parent with id of "%d"', 'gutenberg' ), $parent_post->ID ),
				array( 'status' => 404 )
			);
		}

		// The classic revisions screen only restores autosaves while revisions are disabled.
		if ( ! wp_revisions_enabled( $parent_post ) && ! wp_is_post_autosave( $revision ) ) {
			return new WP_Error(
				'rest_revisions_disabled',
				__( 'Revisions are disabled for this post.', 'gutenberg' ),
				array( 'status' => 400 )
			);
		}

		if ( $this->is_locked_by_another_user( $parent_post ) ) {
			return new WP_Error(
				'rest_post_locked',
				__( 'The revision could not be restored because someone else is currently editing this post.', 'gutenberg' ),
				array( 'status' => WP_Http::LOCKED )
			);
		}

		$latest_before = wp_get_latest_revision_id_and_total_count( $parent_post->ID );

		$result = wp_restore_post_revision( $revision->ID );
		if ( ! $result ) {
			return new WP_Error(
				'rest_cannot_restore_revision',
				__( 'The revision could not be restored.', 'gutenberg' ),
				array( 'status' => 500 )
			);
		}

		$this->store_restored_meta_in_latest_revision( $parent_post->ID, is_wp_error( $latest_before ) ? 0 : $latest_before['latest_id'] );

		$template_id = $request['parent'];
		$item        = null !== $this->template_type && is_string( $template_id )
			? get_block_template( $template_id, $this->template_type )
			: get_post( $parent_post->ID );
		if ( ! $item ) {
			return new WP_Error(
				'rest_post_invalid_parent',
				__( 'Invalid post parent ID.', 'gutenberg' ),
				array( 'status' => 404 )
			);
		}

		$item_request = new WP_REST_Request( 'GET' );
		$item_request->set_param( 'context', 'edit' );

		return rest_ensure_response( $this->parent_controller->prepare_item_for_response( $item, $item_request ) );
	}

	/**
	 * Whether another user holds the edit lock of a post, as the classic
	 * revisions screen checks before it restores.
	 *
	 * With real-time collaboration several users edit a post at once while one
	 * of them holds the lock, so the lock does not stop a restore there.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_Post $post The post to restore.
	 * @return bool Whether another user is editing the post.
	 */
	protected function is_locked_by_another_user( WP_Post $post ): bool {
		if ( wp_is_collaboration_enabled() && ! wp_is_post_type_collaboration_disabled( $post->post_type ) ) {
			return false;
		}

		if ( ! function_exists( 'wp_check_post_lock' ) ) {
			require_once ABSPATH . 'wp-admin/includes/post.php';
		}

		return (bool) wp_check_post_lock( $post->ID );
	}

	/**
	 * Makes the latest revision hold the meta that a restore put back.
	 *
	 * wp_restore_post_revision() stores the restored post as a new revision
	 * before the `wp_restore_post_revision` action restores the meta, so that
	 * revision is left with the meta from before the restore.
	 *
	 * @since 7.3.0
	 *
	 * @param int $post_id          ID of the restored post.
	 * @param int $latest_before_id ID of the latest revision before the restore.
	 * @return void
	 */
	protected function store_restored_meta_in_latest_revision( int $post_id, int $latest_before_id ): void {
		$latest = wp_get_latest_revision_id_and_total_count( $post_id );
		if ( is_wp_error( $latest ) || $latest['latest_id'] <= 0 ) {
			return;
		}

		// No revision was stored when the restore only changed meta. Store one now, if anything differs.
		if ( $latest['latest_id'] === $latest_before_id ) {
			wp_save_post_revision( $post_id );
			return;
		}

		// Meta is copied, not replaced, so clear what the revision holds first.
		foreach ( wp_post_revision_meta_keys( $this->parent_post_type ) as $meta_key ) {
			if ( is_string( $meta_key ) ) {
				delete_metadata( 'post', $latest['latest_id'], $meta_key );
			}
		}
		wp_save_revisioned_meta_fields( $latest['latest_id'], $post_id );
	}

	/**
	 * Gets the parent post of a revision, if the ID is valid.
	 *
	 * @since 7.3.0
	 *
	 * @param mixed $parent_id Post ID, or template ID, as given in the request.
	 * @return WP_Post|WP_Error Post object if the ID is valid, WP_Error otherwise.
	 */
	protected function get_parent( $parent_id ) {
		$error = new WP_Error(
			'rest_post_invalid_parent',
			__( 'Invalid post parent ID.', 'gutenberg' ),
			array( 'status' => 404 )
		);

		if ( null !== $this->template_type ) {
			$template = is_string( $parent_id ) ? get_block_template( $parent_id, $this->template_type ) : null;
			if ( ! $template ) {
				return $error;
			}

			if ( empty( $template->wp_id ) ) {
				return new WP_Error(
					'rest_invalid_template',
					__( 'Templates based on theme files can\'t have revisions.', 'gutenberg' ),
					array( 'status' => 400 )
				);
			}

			$parent_id = $template->wp_id;
		}

		$parent_post = is_numeric( $parent_id ) && (int) $parent_id > 0 ? get_post( (int) $parent_id ) : null;
		if ( ! $parent_post instanceof WP_Post || $this->parent_post_type !== $parent_post->post_type ) {
			return $error;
		}

		return $parent_post;
	}
}
