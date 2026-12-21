<?php
/**
 * REST API: Gutenberg_REST_Block_Renderer_Controller_7_3 class
 *
 * @package gutenberg
 */

/**
 * Controller which renders dynamic blocks for the editor preview.
 *
 * Extends the core controller to accept the block context the block uses, so a
 * block previewed in the editor renders with the same context as on the front
 * end, for example the post of the Query Loop it is in.
 *
 * @since 7.3.0
 *
 * @see WP_REST_Block_Renderer_Controller
 */
class Gutenberg_REST_Block_Renderer_Controller_7_3 extends WP_REST_Block_Renderer_Controller {

	/**
	 * Registers the necessary REST API routes, one for each dynamic block.
	 *
	 * Adds the `block_context` argument to the core route.
	 *
	 * @since 7.3.0
	 *
	 * @see register_rest_route()
	 *
	 * @return void
	 */
	public function register_routes() {
		register_rest_route(
			'wp/v2',
			'/block-renderer/(?P<name>[a-z0-9-]+/[a-z0-9-]+)',
			array(
				'args'   => array(
					'name' => array(
						'description' => __( 'Unique registered name for the block.', 'gutenberg' ),
						'type'        => 'string',
					),
				),
				array(
					'methods'             => array( WP_REST_Server::READABLE, WP_REST_Server::CREATABLE ),
					'callback'            => array( $this, 'get_item' ),
					'permission_callback' => array( $this, 'get_item_permissions_check' ),
					'args'                => array(
						'context'       => $this->get_context_param( array( 'default' => 'view' ) ),
						'attributes'    => array(
							'description'       => __( 'Attributes for the block.', 'gutenberg' ),
							'type'              => 'object',
							'default'           => array(),
							'validate_callback' => static function ( $value, WP_REST_Request $request ) {
								$block = self::get_requested_block_type( $request );

								if ( ! $block ) {
									// This will get rejected in ::get_item().
									return true;
								}

								$schema = array(
									'type'                 => 'object',
									'properties'           => $block->get_attributes(),
									'additionalProperties' => false,
								);

								return rest_validate_value_from_schema( $value, $schema );
							},
							'sanitize_callback' => static function ( $value, WP_REST_Request $request ) {
								$block = self::get_requested_block_type( $request );

								if ( ! $block ) {
									// This will get rejected in ::get_item().
									return true;
								}

								$schema = array(
									'type'                 => 'object',
									'properties'           => $block->get_attributes(),
									'additionalProperties' => false,
								);

								return rest_sanitize_value_from_schema( $value, $schema );
							},
						),
						'block_context' => array(
							'description'       => __( 'Block context values for the block, keyed by context name, as an object or a JSON-encoded object. Only the context the block uses is kept.', 'gutenberg' ),
							'type'              => array( 'object', 'string' ),
							'default'           => array(),
							'validate_callback' => 'rest_validate_request_arg',
							'sanitize_callback' => array( $this, 'sanitize_block_context' ),
						),
						'post_id'       => array(
							'description' => __( 'ID of the post context.', 'gutenberg' ),
							'type'        => 'integer',
						),
					),
				),
				'schema' => array( $this, 'get_public_item_schema' ),
			),
			true
		);
	}

	/**
	 * Returns the block type that a request renders.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request The request.
	 * @return WP_Block_Type|null The block type, or null if it is not registered.
	 */
	private static function get_requested_block_type( $request ) {
		$name = $request['name'];

		return is_string( $name ) ? WP_Block_Type_Registry::get_instance()->get_registered( $name ) : null;
	}

	/**
	 * Keeps only the block context the block uses.
	 *
	 * @since 7.3.0
	 *
	 * A JSON-encoded object keeps the types of the values, which the query
	 * string of a GET request would turn into strings.
	 *
	 * @param array<string, mixed>|string $value   The block context values, or a JSON-encoded object of them.
	 * @param WP_REST_Request             $request The request.
	 * @return array<string, mixed> The block context the block uses.
	 */
	public function sanitize_block_context( $value, $request ) {
		if ( is_string( $value ) ) {
			$value = json_decode( $value, true );
		}

		$block = self::get_requested_block_type( $request );

		if ( ! $block || ! is_array( $value ) ) {
			return array();
		}

		$context = array_intersect_key( $value, array_flip( $block->get_uses_context() ) );

		foreach ( array( 'postId', 'commentId' ) as $id_name ) {
			if ( ! isset( $context[ $id_name ] ) ) {
				continue;
			}

			$id = is_numeric( $context[ $id_name ] ) ? (int) $context[ $id_name ] : 0;

			// The editor uses negative IDs for placeholders, which have no content to render.
			if ( $id > 0 ) {
				$context[ $id_name ] = $id;
			} else {
				unset( $context[ $id_name ] );
			}
		}

		return $context;
	}

	/**
	 * Checks if a given request has access to read blocks.
	 *
	 * Also checks that the user can read the post and the comment that the
	 * block context refers to, as render callbacks trust their block context.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error True if the request has read access, WP_Error object otherwise.
	 */
	public function get_item_permissions_check( $request ) {
		$check = parent::get_item_permissions_check( $request );
		if ( true !== $check ) {
			return $check;
		}

		$context = $request['block_context'];
		if ( empty( $context ) || ! is_array( $context ) ) {
			return true;
		}

		if ( isset( $context['postId'] ) && ! current_user_can( 'read_post', $context['postId'] ) ) {
			return new WP_Error(
				'block_cannot_read',
				__( 'Sorry, you are not allowed to read the post of this block context.', 'gutenberg' ),
				array( 'status' => rest_authorization_required_code() )
			);
		}

		if ( isset( $context['commentId'] ) && ( ! is_int( $context['commentId'] ) || ! $this->can_read_comment( $context['commentId'] ) ) ) {
			return new WP_Error(
				'block_cannot_read',
				__( 'Sorry, you are not allowed to read the comment of this block context.', 'gutenberg' ),
				array( 'status' => rest_authorization_required_code() )
			);
		}

		return true;
	}

	/**
	 * Returns block output from block's registered render_callback.
	 *
	 * Renders the block with the block context it was sent, which takes
	 * precedence over the context derived from the global post.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return WP_REST_Response|WP_Error Response object on success, or WP_Error object on failure.
	 */
	public function get_item( $request ) {
		$block_context = $request['block_context'];

		if ( empty( $block_context ) || ! is_array( $block_context ) ) {
			return parent::get_item( $request );
		}

		$block_name  = $request['name'];
		$add_context = static function ( array $context, array $parsed_block, $parent_block ) use ( $block_context, $block_name ) {
			// Only the rendered block gets the context. Its inner blocks inherit
			// what it provides.
			if ( null !== $parent_block || $block_name !== $parsed_block['blockName'] ) {
				return $context;
			}

			return array_merge( $context, $block_context );
		};

		add_filter( 'render_block_context', $add_context, 10, 3 );
		$response = parent::get_item( $request );
		remove_filter( 'render_block_context', $add_context, 10 );

		return $response;
	}

	/**
	 * Checks whether the current user can read a comment.
	 *
	 * @since 7.3.0
	 *
	 * @param int $comment_id The comment ID.
	 * @return bool Whether the current user can read the comment.
	 */
	protected function can_read_comment( $comment_id ) {
		$comment = get_comment( $comment_id );

		if ( ! $comment ) {
			return false;
		}

		if ( current_user_can( 'edit_comment', $comment->comment_ID ) ) {
			return true;
		}

		return '1' === $comment->comment_approved && current_user_can( 'read_post', $comment->comment_post_ID );
	}
}
