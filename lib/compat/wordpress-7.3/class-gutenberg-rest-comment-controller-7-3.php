<?php
/**
 * REST API comment controller for WordPress 7.3 compatibility.
 *
 * @package gutenberg
 */

/**
 * Lets users who can edit a template list its notes.
 */
class Gutenberg_REST_Comment_Controller_7_3 extends Gutenberg_REST_Comment_Controller_7_2 {

	/**
	 * Checks if a given request has access to read comments.
	 *
	 * Core refuses the `type` and `status` parameters to users without
	 * `edit_posts`. Templates are edited with `edit_theme_options` instead, so
	 * for notes, being able to edit every requested post is enough.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return true|WP_Error True if the request has read access, error object otherwise.
	 *
	 * @phpstan-param WP_REST_Request<array<string, mixed>> $request
	 */
	public function get_items_permissions_check( $request ) {
		$check = parent::get_items_permissions_check( $request );

		if ( ! is_wp_error( $check ) || 'rest_forbidden_param' !== $check->get_error_code() ) {
			return $check;
		}

		if (
			'edit' !== $request['context'] ||
			empty( $request['post'] ) ||
			! $this->is_note_or_reaction( $request['type'] )
		) {
			return $check;
		}

		foreach ( (array) $request['post'] as $post_id ) {
			if ( ! current_user_can( 'edit_post', $post_id ) ) {
				return $check;
			}
		}

		return true;
	}
}
