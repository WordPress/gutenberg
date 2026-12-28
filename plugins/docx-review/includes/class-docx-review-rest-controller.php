<?php
/**
 * REST routes.
 *
 * @package docx-review
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * `docx-review/v1`: import, export data, the import report and the original.
 *
 * Like every REST route, these need a nonce (`X-WP-Nonce`) with a cookie
 * login. An import acts on one post, or creates one, and an export reads one:
 * each asks for the capability on that post.
 */
class Docx_Review_REST_Controller extends WP_REST_Controller {

	/**
	 * Constructor.
	 */
	public function __construct() {
		$this->namespace = 'docx-review/v1';
	}

	/**
	 * Registers the routes.
	 */
	public function register_routes() {
		$post = array(
			'description'       => __( 'Post ID.', 'docx-review' ),
			'type'              => 'integer',
			'minimum'           => 1,
			'required'          => true,
			'validate_callback' => 'rest_validate_request_arg',
			'sanitize_callback' => 'absint',
		);
		register_rest_route(
			$this->namespace,
			'/import',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'import' ),
				'permission_callback' => array( $this, 'import_permissions' ),
				'args'                => $this->import_args(),
			)
		);
		register_rest_route(
			$this->namespace,
			'/export-data/(?P<post>\d+)',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $this, 'export_data' ),
				'permission_callback' => array( $this, 'edit_permissions' ),
				'args'                => array( 'post' => $post ),
			)
		);
		register_rest_route(
			$this->namespace,
			'/picture/(?P<post>\d+)',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $this, 'picture' ),
				'permission_callback' => array( $this, 'edit_permissions' ),
				'args'                => array(
					'post' => $post,
					'url'  => array(
						'type'      => 'string',
						'required'  => true,
						'maxLength' => 2000,
					),
				),
			)
		);
		register_rest_route(
			$this->namespace,
			'/original/(?P<post>\d+)',
			array(
				'methods'             => WP_REST_Server::DELETABLE,
				'callback'            => array( $this, 'delete_original' ),
				'permission_callback' => array( $this, 'edit_permissions' ),
				'args'                => array( 'post' => $post ),
			)
		);
		register_rest_route(
			$this->namespace,
			'/report/(?P<post>\d+)',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $this, 'report' ),
				'permission_callback' => array( $this, 'edit_permissions' ),
				'args'                => array( 'post' => $post ),
			)
		);
	}

	/**
	 * Arguments of an import.
	 *
	 * @return array<string, array<string, mixed>>
	 */
	private function import_args() {
		$list = array(
			'type'    => 'array',
			'items'   => array( 'type' => 'object' ),
			'default' => array(),
		);
		return array(
			'post'      => array(
				'description' => __( 'Post to import into. Its content is replaced. Leave it out for a new post.', 'docx-review' ),
				'type'        => 'integer',
				'minimum'     => 0,
				'default'     => 0,
			),
			'postType'  => array(
				'description' => __( 'Post type of a new post.', 'docx-review' ),
				'type'        => 'string',
				'default'     => 'post',
			),
			'title'     => array(
				'type'              => 'string',
				'default'           => '',
				'sanitize_callback' => 'sanitize_text_field',
			),
			'content'   => array(
				'description' => __( 'Blocks with temporary note IDs.', 'docx-review' ),
				'type'        => 'string',
				'required'    => true,
			),
			'notes'     => $list,
			'footnotes' => $list,
			'media'     => array( 'maxItems' => Docx_Review_Importer::MAX_MEDIA ) + $list,
			'losses'    => $list,
			'stats'     => array(
				'type'    => 'object',
				'default' => array(),
			),
			'file'      => array(
				'description' => __( 'The original file.', 'docx-review' ),
				'type'        => 'object',
				'required'    => true,
				'properties'  => array(
					'name' => array(
						'type'     => 'string',
						'required' => true,
					),
					'data' => array(
						'description' => __( 'Base64.', 'docx-review' ),
						'type'        => 'string',
						'required'    => true,
					),
				),
			),
		);
	}

	/**
	 * Whether the user can import.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public function import_permissions( $request ) {
		$post_id = absint( $request['post'] );
		if ( $post_id ) {
			return $this->edit_permissions( $request );
		}
		$type = get_post_type_object( sanitize_key( $request['postType'] ) );
		if ( ! $type || ! $type->show_in_rest || ! current_user_can( $type->cap->create_posts ) || ! current_user_can( $type->cap->edit_posts ) ) {
			return new WP_Error( 'rest_cannot_create', __( 'Sorry, you are not allowed to create posts as this user.', 'docx-review' ), array( 'status' => rest_authorization_required_code() ) );
		}
		return true;
	}

	/**
	 * Whether the user can edit the post, and so read its proposals and its
	 * original file.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public function edit_permissions( $request ) {
		$post_id = absint( $request['post'] );
		// The same answer for a post that does not exist, so this says nothing
		// about which ones do.
		if ( ! current_user_can( 'edit_post', $post_id ) || ! gutenberg_can_read_suggestions( $post_id ) ) {
			return new WP_Error( 'rest_cannot_edit', __( 'Sorry, you are not allowed to edit this post.', 'docx-review' ), array( 'status' => rest_authorization_required_code() ) );
		}
		return true;
	}

	/**
	 * Imports a converted file.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function import( $request ) {
		$post_id   = absint( $request['post'] );
		$post_type = $post_id ? get_post_type( $post_id ) : sanitize_key( $request['postType'] );
		if ( $post_id && ( ! gutenberg_suggestions_enabled( $post_id ) || 'trash' === get_post_status( $post_id ) ) || ! Gutenberg_Suggestion_Reconciler::post_type_supports_notes( $post_type ) ) {
			return new WP_Error( 'docx_review_unsupported_post', __( 'You can only import a Word file into a post or page that supports notes.', 'docx-review' ), array( 'status' => 400 ) );
		}
		$lock = $post_id ? $this->locked_by( $post_id ) : '';
		if ( $lock ) {
			return new WP_Error(
				'docx_review_locked',
				/* translators: %s: User name. */
				sprintf( __( '%s is editing this post. Import the file into a new post, or try again later.', 'docx-review' ), $lock ),
				array( 'status' => 409 )
			);
		}
		$file = $request['file'];
		// Checked before decoding: base64 is a third longer than the file.
		if ( strlen( $file['data'] ) > 1.4 * Docx_Review_Storage::max_file_size() ) {
			return new WP_Error( 'docx_review_file_too_large', __( 'The file is too large to import.', 'docx-review' ), array( 'status' => 413 ) );
		}
		$bytes = base64_decode( $file['data'], true ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_decode
		if ( ! $bytes ) {
			return new WP_Error( 'docx_review_not_a_word_file', __( 'The file is empty or was damaged on its way to the server. Try again.', 'docx-review' ), array( 'status' => 400 ) );
		}
		$importer = new Docx_Review_Importer();
		$result   = $importer->import(
			array(
				'post'      => $post_id,
				'post_type' => $post_type,
				'title'     => $request['title'],
				'content'   => $request['content'],
				'notes'     => $request['notes'],
				'footnotes' => $request['footnotes'],
				'media'     => $request['media'],
				'losses'    => $request['losses'],
				'stats'     => (array) $request['stats'],
				'file'      => $bytes,
				'file_name' => $file['name'],
			)
		);
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		$response = rest_ensure_response( $result );
		$response->set_status( $post_id ? 200 : 201 );
		return $response;
	}

	/**
	 * Who else is editing a post.
	 *
	 * @param int $post_id Post ID.
	 * @return string Name, or '' when nobody is.
	 */
	private function locked_by( $post_id ) {
		require_once ABSPATH . 'wp-admin/includes/post.php';
		$user = get_userdata( (int) wp_check_post_lock( $post_id ) );
		return $user ? $user->display_name : '';
	}

	/**
	 * Returns everything an export needs.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function export_data( $request ) {
		$data = ( new Docx_Review_Exporter() )->export( absint( $request['post'] ) );
		if ( is_wp_error( $data ) ) {
			return $data;
		}
		$response = rest_ensure_response( $data );
		$response->header( 'Cache-Control', 'no-store, private' );
		return $response;
	}

	/**
	 * Returns a picture of the media library, for an export to hold.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function picture( $request ) {
		$picture = Docx_Review_Exporter::picture( $request['url'] );
		return $picture ? rest_ensure_response( $picture ) : new WP_Error(
			'docx_review_no_picture',
			__( 'This picture is not in the media library.', 'docx-review' ),
			array( 'status' => 404 )
		);
	}

	/**
	 * Deletes the original of a post. The post and its notes stay.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response
	 */
	public function delete_original( $request ) {
		$post_id = absint( $request['post'] );
		$deleted = (bool) Docx_Review_Storage::source( $post_id );
		Docx_Review_Storage::detach( $post_id );
		return rest_ensure_response( array( 'deleted' => $deleted ) );
	}

	/**
	 * Returns what the last import of a post reported.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response
	 */
	public function report( $request ) {
		$post_id = absint( $request['post'] );
		$report  = json_decode( (string) get_post_meta( $post_id, Docx_Review_Storage::META_REPORT, true ), true );
		return rest_ensure_response(
			array(
				'report'    => is_array( $report ) ? $report : null,
				'hasSource' => (bool) Docx_Review_Storage::source( $post_id ),
			)
		);
	}
}
