<?php
/**
 * WordPress 7.3 compatibility functions for the Gutenberg
 * editor plugin changes related to REST API.
 *
 * @package gutenberg
 */

/**
 * Registers the View Config REST API routes.
 *
 * Replaces the 7.2 registration so the route is served by the 7.3 controller.
 *
 * @return void
 */
function gutenberg_register_view_config_controller_endpoints_7_3() {
	$view_config_controller = new Gutenberg_REST_View_Config_Controller_7_3();
	$view_config_controller->register_routes();
}
remove_action( 'rest_api_init', 'gutenberg_register_view_config_controller_endpoints_7_2', PHP_INT_MAX );
add_action( 'rest_api_init', 'gutenberg_register_view_config_controller_endpoints_7_3', PHP_INT_MAX );

/**
 * Registers the routes to restore a revision.
 *
 * The editor restores a revision through these routes instead of saving the
 * revision's fields onto the post, so that the restore runs through
 * wp_restore_post_revision().
 *
 * @return void
 */
function gutenberg_register_revision_restore_routes() {
	foreach ( get_post_types( array( 'show_in_rest' => true ), 'objects' ) as $post_type_object ) {
		$revisions_controller = $post_type_object->get_revisions_rest_controller();

		// Global styles revisions hold styles, not post content, and are restored by the client.
		if ( ! $revisions_controller instanceof WP_REST_Revisions_Controller || $revisions_controller instanceof WP_REST_Global_Styles_Revisions_Controller ) {
			continue;
		}

		$parent_controller = $post_type_object->get_rest_controller();
		if ( ! $parent_controller ) {
			continue;
		}

		$restore_controller = new Gutenberg_REST_Revision_Restore_Controller_7_3( $post_type_object, $parent_controller );
		$restore_controller->register_routes();
	}
}
add_action( 'rest_api_init', 'gutenberg_register_revision_restore_routes' );
