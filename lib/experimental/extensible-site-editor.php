<?php
/**
 * Extensible Site Editor experiment integration.
 *
 * Only loaded while the `gutenberg-extensible-site-editor` experiment is
 * enabled (see lib/load.php).
 *
 * @package gutenberg
 */

/**
 * Redirect the Appearance > Design menu to the extensible site editor.
 *
 * @global array $submenu WordPress admin submenu array.
 */
function gutenberg_redirect_to_extensible_site_editor() {
	// Update the Design submenu item to point to the extensible site editor.
	global $submenu;
	if ( $submenu && isset( $submenu['themes.php'] ) ) {
		foreach ( $submenu['themes.php'] as $key => $item ) {
			// Find the Design/site-editor menu item and update its URL.
			if ( isset( $item[2] ) && 'site-editor.php' === $item[2] ) {
				$submenu['themes.php'][ $key ][2] = 'admin.php?page=site-editor-v2';
				break;
			}
		}
	}
}
add_action( 'admin_menu', 'gutenberg_redirect_to_extensible_site_editor', 100 );

/**
 * Returns the URL of the extensible site editor opened as the editor of one
 * document, as wp-admin's own editor is: without the site editor's sections.
 *
 * @param string $path The route to open, such as `/types/post/edit/1`.
 * @return string The URL.
 */
function gutenberg_get_extensible_document_editor_url( $path ) {
	return add_query_arg(
		array(
			'page'   => 'site-editor-v2',
			'editor' => 'post',
			'p'      => rawurlencode( $path ),
		),
		admin_url( 'admin.php' )
	);
}

/**
 * Whether the current user can open the extensible site editor to edit
 * posts of a post type there, in place of wp-admin's own editor.
 *
 * @param string $post_type The post type.
 * @return bool Whether they can.
 */
function gutenberg_can_use_extensible_document_editor( $post_type ) {
	return current_user_can( 'manage_options' )
		&& use_block_editor_for_post_type( $post_type );
}

/**
 * Sends wp-admin's editor to the extensible site editor when it is opened to
 * edit a post that uses the block editor.
 *
 * Everything else `post.php` does is left alone: saving, trashing, and the
 * request the block editor makes to it for meta boxes.
 */
function gutenberg_redirect_post_editor_to_extensible_site_editor() {
	// The request only reads: it decides which editor to show.
	// phpcs:disable WordPress.Security.NonceVerification.Recommended
	if (
		! isset( $_SERVER['REQUEST_METHOD'] )
		|| 'GET' !== $_SERVER['REQUEST_METHOD']
		|| ! isset( $_GET['post'] )
		|| isset( $_GET['meta-box-loader'] )
		|| ( isset( $_GET['action'] ) && 'edit' !== $_GET['action'] )
	) {
		return;
	}

	$post_id = absint( $_GET['post'] );
	// phpcs:enable WordPress.Security.NonceVerification.Recommended
	$post = $post_id ? get_post( $post_id ) : null;

	if (
		! $post
		|| 'trash' === $post->post_status
		|| ! current_user_can( 'edit_post', $post_id )
		|| ! gutenberg_can_use_extensible_document_editor( $post->post_type )
		|| ! use_block_editor_for_post( $post )
	) {
		return;
	}

	wp_safe_redirect(
		gutenberg_get_extensible_document_editor_url( '/types/' . $post->post_type . '/edit/' . $post_id )
	);
	exit;
}
add_action( 'load-post.php', 'gutenberg_redirect_post_editor_to_extensible_site_editor' );

/**
 * Sends wp-admin's screen for adding a post to the extensible site editor,
 * for a post type that uses the block editor.
 */
function gutenberg_redirect_new_post_to_extensible_site_editor() {
	// The request only reads: it decides which editor to show.
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended
	$post_type        = isset( $_GET['post_type'] ) ? sanitize_key( $_GET['post_type'] ) : 'post';
	$post_type_object = get_post_type_object( $post_type );

	if (
		! $post_type_object
		|| ! current_user_can( $post_type_object->cap->create_posts )
		|| ! gutenberg_can_use_extensible_document_editor( $post_type )
	) {
		return;
	}

	wp_safe_redirect(
		gutenberg_get_extensible_document_editor_url( '/types/' . $post_type . '/new' )
	);
	exit;
}
add_action( 'load-post-new.php', 'gutenberg_redirect_new_post_to_extensible_site_editor' );

/**
 * Unregisters the "View revisions" action of every post type, so the lists of
 * the extensible site editor do not show it.
 *
 * The registry is the same for every screen, so the lists of the site editor
 * and of the other screens lose it too while the experiment is enabled.
 *
 * Hooked at the default priority, after the core actions are registered, see
 * register_core_entity_actions().
 */
function gutenberg_unregister_view_post_revisions_entity_action() {
	foreach ( get_post_types( array( 'show_in_rest' => true ) ) as $post_type ) {
		wp_unregister_entity_actions( 'postType', $post_type, array( 'view-post-revisions' ) );
	}
}
add_action( 'wp_entity_actions_api_init', 'gutenberg_unregister_view_post_revisions_entity_action' );
