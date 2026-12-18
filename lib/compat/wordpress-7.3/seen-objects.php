<?php
/**
 * Tracks which objects each user has seen, for WordPress 7.3.
 *
 * A user has seen an object once they have opened or reviewed it, which is
 * recorded as one `_wp_seen_by` meta row on the object, holding the user ID.
 * Each user adds and removes only their own row, so two users marking the same
 * object never overwrite each other, and the rows go away with the object.
 *
 * The API is private while its shape settles. Notes are its first consumer.
 *
 * @package gutenberg
 * @link https://github.com/WordPress/gutenberg/pull/85120
 */

/**
 * Meta key of the rows recording who has seen an object.
 *
 * @access private
 */
const GUTENBERG_SEEN_BY_META_KEY = '_wp_seen_by';

/**
 * Object types a user can mark as seen. Each is also the object's meta type.
 *
 * @access private
 */
const GUTENBERG_SEEN_OBJECT_TYPES = array( 'post', 'comment', 'term' );

/**
 * Returns the object of the given type and ID, if it exists.
 *
 * @access private
 *
 * @param string $object_type Object type: 'post', 'comment' or 'term'.
 * @param int    $object_id   Object ID.
 * @return WP_Post|WP_Comment|WP_Term|null The object, or null when there is none.
 */
function gutenberg_get_seen_object( string $object_type, int $object_id ) {
	if ( $object_id <= 0 ) {
		return null;
	}

	switch ( $object_type ) {
		case 'post':
			$object = get_post( $object_id );
			return $object instanceof WP_Post ? $object : null;
		case 'comment':
			$object = get_comment( $object_id );
			return $object instanceof WP_Comment ? $object : null;
		case 'term':
			$object = get_term( $object_id );
			return $object instanceof WP_Term ? $object : null;
	}

	return null;
}

/**
 * Checks whether a user has seen an object.
 *
 * @access private
 *
 * @param string $object_type Object type: 'post', 'comment' or 'term'.
 * @param int    $object_id   Object ID.
 * @param int    $user_id     Optional. User ID. Default is the current user.
 * @return bool Whether the user has seen the object.
 */
function gutenberg_is_object_seen( string $object_type, int $object_id, int $user_id = 0 ): bool {
	$user_id = $user_id > 0 ? $user_id : get_current_user_id();
	if ( $user_id <= 0 || $object_id <= 0 || ! in_array( $object_type, GUTENBERG_SEEN_OBJECT_TYPES, true ) ) {
		return false;
	}

	$seen_by = get_metadata( $object_type, $object_id, GUTENBERG_SEEN_BY_META_KEY );
	if ( ! is_array( $seen_by ) ) {
		return false;
	}

	foreach ( $seen_by as $seen_by_user_id ) {
		if ( is_numeric( $seen_by_user_id ) && (int) $seen_by_user_id === $user_id ) {
			return true;
		}
	}

	return false;
}

/**
 * Records that a user has seen an object.
 *
 * @access private
 *
 * @param string $object_type Object type: 'post', 'comment' or 'term'.
 * @param int    $object_id   Object ID.
 * @param int    $user_id     Optional. User ID. Default is the current user.
 * @return bool Whether the object is now marked as seen by the user.
 */
function gutenberg_mark_object_seen( string $object_type, int $object_id, int $user_id = 0 ): bool {
	$user_id = $user_id > 0 ? $user_id : get_current_user_id();
	if ( $user_id <= 0 || null === gutenberg_get_seen_object( $object_type, $object_id ) ) {
		return false;
	}

	if ( gutenberg_is_object_seen( $object_type, $object_id, $user_id ) ) {
		return true;
	}

	return false !== add_metadata( $object_type, $object_id, GUTENBERG_SEEN_BY_META_KEY, $user_id );
}

/**
 * Records that a user has not seen an object.
 *
 * @access private
 *
 * @param string $object_type Object type: 'post', 'comment' or 'term'.
 * @param int    $object_id   Object ID.
 * @param int    $user_id     Optional. User ID. Default is the current user.
 * @return bool Whether the object is now marked as not seen by the user.
 */
function gutenberg_unmark_object_seen( string $object_type, int $object_id, int $user_id = 0 ): bool {
	$user_id = $user_id > 0 ? $user_id : get_current_user_id();
	if ( $user_id <= 0 || $object_id <= 0 || null === gutenberg_get_seen_object( $object_type, $object_id ) ) {
		return false;
	}

	if ( ! gutenberg_is_object_seen( $object_type, $object_id, $user_id ) ) {
		return true;
	}

	return delete_metadata( $object_type, $object_id, GUTENBERG_SEEN_BY_META_KEY, $user_id );
}

/**
 * Removes a deleted user's rows from every object they had seen.
 *
 * On multisite this covers the current site only.
 *
 * @access private
 *
 * @param int $user_id ID of the deleted user.
 */
function gutenberg_delete_seen_objects_of_deleted_user( $user_id ): void {
	foreach ( GUTENBERG_SEEN_OBJECT_TYPES as $object_type ) {
		delete_metadata( $object_type, 0, GUTENBERG_SEEN_BY_META_KEY, (int) $user_id, true );
	}
}
add_action( 'deleted_user', 'gutenberg_delete_seen_objects_of_deleted_user' );

/**
 * Checks whether the current user may read an object, and so mark it as seen.
 *
 * @access private
 *
 * @param WP_Post|WP_Comment|WP_Term $seen_object The object.
 * @return bool Whether the current user may read the object.
 */
function gutenberg_current_user_can_read_seen_object( $seen_object ): bool {
	if ( $seen_object instanceof WP_Post ) {
		return current_user_can( 'read_post', $seen_object->ID );
	}

	if ( $seen_object instanceof WP_Term ) {
		return is_taxonomy_viewable( $seen_object->taxonomy ) || current_user_can( 'edit_term', $seen_object->term_id );
	}

	if ( current_user_can( 'edit_comment', (int) $seen_object->comment_ID ) ) {
		return true;
	}

	// Notes and reactions are only visible to users who can edit their post.
	if ( in_array( $seen_object->comment_type, array( 'note', 'reaction' ), true ) ) {
		return false;
	}

	return '1' === $seen_object->comment_approved && current_user_can( 'read_post', (int) $seen_object->comment_post_ID );
}

/**
 * Adds a `seen` field to comments in the REST API, for the current user.
 *
 * Only whether the current user has seen the comment is exposed, never the
 * list of users who have.
 *
 * @access private
 */
function gutenberg_register_comment_seen_rest_field(): void {
	register_rest_field(
		'comment',
		'seen',
		array(
			'get_callback' => static function ( $comment ): bool {
				$comment_id = is_array( $comment ) && isset( $comment['id'] ) && is_numeric( $comment['id'] ) ? (int) $comment['id'] : 0;
				return gutenberg_is_object_seen( 'comment', $comment_id );
			},
			'schema'       => array(
				'description' => __( 'Whether the current user has seen the comment.', 'gutenberg' ),
				'type'        => 'boolean',
				'context'     => array( 'edit' ),
				'readonly'    => true,
			),
		)
	);
}
add_action( 'rest_api_init', 'gutenberg_register_comment_seen_rest_field' );

/**
 * Registers the REST API route that marks objects as seen by the current user.
 *
 * @access private
 */
function gutenberg_register_seen_rest_route(): void {
	register_rest_route(
		'wp/v2',
		'/seen',
		array(
			'methods'             => WP_REST_Server::CREATABLE,
			'callback'            => 'gutenberg_rest_mark_objects_seen',
			'permission_callback' => 'gutenberg_rest_mark_objects_seen_permissions_check',
			'args'                => array(
				'object_type' => array(
					'description' => __( 'Type of the objects.', 'gutenberg' ),
					'type'        => 'string',
					'enum'        => GUTENBERG_SEEN_OBJECT_TYPES,
					'required'    => true,
				),
				'ids'         => array(
					'description' => __( 'IDs of the objects.', 'gutenberg' ),
					'type'        => 'array',
					'items'       => array(
						'type'    => 'integer',
						'minimum' => 1,
					),
					'minItems'    => 1,
					'maxItems'    => 100,
					'uniqueItems' => true,
					'required'    => true,
				),
				'seen'        => array(
					'description' => __( 'Whether the current user has seen the objects.', 'gutenberg' ),
					'type'        => 'boolean',
					'default'     => true,
				),
			),
		)
	);
}
add_action( 'rest_api_init', 'gutenberg_register_seen_rest_route' );

/**
 * Returns the objects a request to mark objects as seen refers to.
 *
 * @access private
 *
 * @param WP_REST_Request $request Full details about the request.
 * @return array<int, WP_Post|WP_Comment|WP_Term>|WP_Error Objects keyed by ID, or an error when one does not exist.
 *
 * @phpstan-param WP_REST_Request<array<string, mixed>> $request
 */
function gutenberg_rest_get_seen_objects( WP_REST_Request $request ) {
	$object_type = $request['object_type'];
	$ids         = $request['ids'];
	if ( ! is_string( $object_type ) || ! is_array( $ids ) ) {
		return new WP_Error( 'rest_invalid_param', __( 'Invalid parameter(s).', 'gutenberg' ), array( 'status' => 400 ) );
	}

	$objects = array();
	foreach ( $ids as $id ) {
		$seen_object = is_numeric( $id ) ? gutenberg_get_seen_object( $object_type, (int) $id ) : null;
		if ( null === $seen_object ) {
			return new WP_Error( 'rest_seen_object_not_found', __( 'Object not found.', 'gutenberg' ), array( 'status' => 404 ) );
		}
		$objects[ (int) $id ] = $seen_object;
	}

	return $objects;
}

/**
 * Checks whether the current user may mark the requested objects as seen.
 *
 * @access private
 *
 * @param WP_REST_Request $request Full details about the request.
 * @return true|WP_Error True when the user may read every object, otherwise an error.
 *
 * @phpstan-param WP_REST_Request<array<string, mixed>> $request
 */
function gutenberg_rest_mark_objects_seen_permissions_check( WP_REST_Request $request ) {
	if ( ! is_user_logged_in() ) {
		return new WP_Error( 'rest_not_logged_in', __( 'You are not currently logged in.', 'gutenberg' ), array( 'status' => 401 ) );
	}

	$objects = gutenberg_rest_get_seen_objects( $request );
	if ( is_wp_error( $objects ) ) {
		return $objects;
	}

	foreach ( $objects as $seen_object ) {
		if ( ! gutenberg_current_user_can_read_seen_object( $seen_object ) ) {
			return new WP_Error( 'rest_cannot_read', __( 'Sorry, you are not allowed to read this object.', 'gutenberg' ), array( 'status' => rest_authorization_required_code() ) );
		}
	}

	return true;
}

/**
 * Marks the requested objects as seen, or not seen, by the current user.
 *
 * @access private
 *
 * @param WP_REST_Request $request Full details about the request.
 * @return WP_REST_Response|WP_Error The object type, IDs and seen state, or an error.
 *
 * @phpstan-param WP_REST_Request<array<string, mixed>> $request
 */
function gutenberg_rest_mark_objects_seen( WP_REST_Request $request ) {
	$objects = gutenberg_rest_get_seen_objects( $request );
	if ( is_wp_error( $objects ) ) {
		return $objects;
	}

	$object_type = is_string( $request['object_type'] ) ? $request['object_type'] : '';
	$seen        = false !== $request['seen'];

	foreach ( array_keys( $objects ) as $object_id ) {
		$updated = $seen
			? gutenberg_mark_object_seen( $object_type, $object_id )
			: gutenberg_unmark_object_seen( $object_type, $object_id );
		if ( ! $updated ) {
			return new WP_Error( 'rest_seen_object_not_updated', __( 'Could not update the object.', 'gutenberg' ), array( 'status' => 500 ) );
		}
	}

	return new WP_REST_Response(
		array(
			'object_type' => $object_type,
			'ids'         => array_keys( $objects ),
			'seen'        => $seen,
		)
	);
}
