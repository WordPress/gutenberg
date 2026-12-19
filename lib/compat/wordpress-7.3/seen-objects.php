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

	// Meta values are read back as strings.
	return is_array( $seen_by ) && in_array( (string) $user_id, $seen_by, true );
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
 * Removes a user's rows from every object they had seen on the current site.
 *
 * On multisite a user is removed from one site at a time, also when they are
 * deleted from the network, and `remove_user_from_blog` fires on that site.
 *
 * @access private
 *
 * @param int $user_id ID of the user.
 */
function gutenberg_delete_seen_objects_of_user( $user_id ): void {
	foreach ( GUTENBERG_SEEN_OBJECT_TYPES as $object_type ) {
		delete_metadata( $object_type, 0, GUTENBERG_SEEN_BY_META_KEY, (int) $user_id, true );
	}
}
add_action( 'deleted_user', 'gutenberg_delete_seen_objects_of_user' );
add_action( 'remove_user_from_blog', 'gutenberg_delete_seen_objects_of_user' );

/**
 * Adds a `seen` field to comments in the REST API, for the current user.
 *
 * The field is read and written with the comment itself, so the comment's own
 * permission checks apply: a user who can edit a comment can mark it as seen.
 * Only the current user's state is exposed, never the list of users who have
 * seen the comment.
 *
 * @access private
 */
function gutenberg_register_comment_seen_rest_field(): void {
	register_rest_field(
		'comment',
		'seen',
		array(
			'get_callback'    => static function ( $comment ): bool {
				$comment_id = is_array( $comment ) && isset( $comment['id'] ) && is_numeric( $comment['id'] ) ? (int) $comment['id'] : 0;
				return gutenberg_is_object_seen( 'comment', $comment_id );
			},
			'update_callback' => static function ( $seen, $comment ) {
				$comment_id = $comment instanceof WP_Comment ? (int) $comment->comment_ID : 0;
				$updated    = false !== $seen
					? gutenberg_mark_object_seen( 'comment', $comment_id )
					: gutenberg_unmark_object_seen( 'comment', $comment_id );

				return $updated
					? true
					: new WP_Error( 'rest_comment_seen_not_updated', __( 'Could not update whether you have seen this comment.', 'gutenberg' ), array( 'status' => 500 ) );
			},
			'schema'          => array(
				'description' => __( 'Whether the current user has seen the comment.', 'gutenberg' ),
				'type'        => 'boolean',
				'context'     => array( 'edit' ),
			),
		)
	);
}
add_action( 'rest_api_init', 'gutenberg_register_comment_seen_rest_field' );
