<?php
/**
 * REST API: Gutenberg_REST_Autosaves_Controller_7_3 class
 *
 * @package gutenberg
 */

/**
 * Controller which provides a REST endpoint for autosaves.
 *
 * Adds the `author` collection parameter, which limits the response to the
 * autosaves of the given authors.
 *
 * @since 7.3.0
 *
 * @see WP_REST_Autosaves_Controller
 * @see https://core.trac.wordpress.org/ticket/62057
 */
class Gutenberg_REST_Autosaves_Controller_7_3 extends WP_REST_Autosaves_Controller {

	/**
	 * Gets a collection of autosaves for the parent post.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request $request Full details about the request.
	 * @return WP_REST_Response|WP_Error Response object on success, or WP_Error object on failure.
	 */
	public function get_items( $request ) {
		$author_ids = $request->get_param( 'author' );

		if ( ! is_array( $author_ids ) || ! $author_ids || $request->is_method( 'HEAD' ) ) {
			return parent::get_items( $request );
		}

		$parent = $this->get_parent( absint( $request->get_param( 'id' ) ) );
		if ( is_wp_error( $parent ) ) {
			return $parent;
		}

		$response = array();
		foreach ( wp_parse_id_list( $author_ids ) as $author_id ) {
			$autosave = wp_get_post_autosave( $parent->ID, $author_id );
			if ( $autosave ) {
				$data       = $this->prepare_item_for_response( $autosave, $request );
				$response[] = $this->prepare_response_for_collection( $data );
			}
		}

		return rest_ensure_response( $response );
	}

	/**
	 * Retrieves the query params for the autosaves collection.
	 *
	 * @since 7.3.0
	 *
	 * @return array<mixed> Collection parameters.
	 */
	public function get_collection_params() {
		$params = parent::get_collection_params();

		$params['author'] = array(
			'description' => __( 'Limit result set to autosaves assigned to specific authors.', 'gutenberg' ),
			'type'        => 'array',
			'items'       => array(
				'type'    => 'integer',
				'minimum' => 1,
			),
			'default'     => array(),
		);

		return $params;
	}
}
