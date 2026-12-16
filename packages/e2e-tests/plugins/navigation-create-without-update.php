<?php
/**
 * Plugin Name: Gutenberg Test Navigation Create Without Update
 * Plugin URI: https://github.com/WordPress/gutenberg
 * Author: Gutenberg Team
 *
 * @package gutenberg-test-navigation-create-without-update
 */

/**
 * The role of a user who can create Navigation Menus but cannot update or
 * delete menus that another user created.
 */
const GUTENBERG_TEST_NAVIGATION_CREATOR_ROLE = 'navigation_menu_creator';

/**
 * Registers a role cloned from Editor that can also create Navigation Menus.
 * All `wp_navigation` capabilities map to `edit_theme_options` in WordPress,
 * so the role gets it to be able to create menus.
 */
function gutenberg_test_navigation_create_without_update_add_role() {
	if ( get_role( GUTENBERG_TEST_NAVIGATION_CREATOR_ROLE ) ) {
		return;
	}

	$editor = get_role( 'editor' );
	add_role(
		GUTENBERG_TEST_NAVIGATION_CREATOR_ROLE,
		'Navigation Menu Creator',
		array_merge(
			$editor ? $editor->capabilities : array(),
			array( 'edit_theme_options' => true )
		)
	);
}
add_action( 'init', 'gutenberg_test_navigation_create_without_update_add_role' );

register_deactivation_hook(
	__FILE__,
	static function () {
		remove_role( GUTENBERG_TEST_NAVIGATION_CREATOR_ROLE );
	}
);

/**
 * Stops users with the test role from updating or deleting Navigation Menus
 * that another user created, while they can still create and edit their own.
 *
 * @param string[] $caps    Primitive capabilities the user needs.
 * @param string   $cap     Capability being checked.
 * @param int      $user_id ID of the user.
 * @param array    $args    Arguments, such as the post ID.
 * @return string[] Filtered primitive capabilities.
 */
function gutenberg_test_navigation_create_without_update_map_meta_cap( $caps, $cap, $user_id, $args ) {
	if ( ! in_array( $cap, array( 'edit_post', 'delete_post' ), true ) || empty( $args[0] ) ) {
		return $caps;
	}

	$post = get_post( $args[0] );
	if ( ! $post || 'wp_navigation' !== $post->post_type || (int) $post->post_author === (int) $user_id ) {
		return $caps;
	}

	$user = get_userdata( $user_id );
	if ( $user && in_array( GUTENBERG_TEST_NAVIGATION_CREATOR_ROLE, (array) $user->roles, true ) ) {
		return array( 'do_not_allow' );
	}

	return $caps;
}
add_filter( 'map_meta_cap', 'gutenberg_test_navigation_create_without_update_map_meta_cap', 10, 4 );
