<?php
/**
 * Admin bar compatibility.
 *
 * @package gutenberg
 */

/**
 * Points the admin bar's "Edit Page" link at the Front Page template when the
 * homepage is a static page whose content that template doesn't show.
 *
 * In a block theme the template hierarchy always uses the Front Page template
 * for the homepage when one exists. If that template has no Post Content
 * block, the page chosen in Reading settings never appears on the homepage,
 * so editing it can't change what visitors see. The link then opens the
 * template in the Site Editor instead. Its "Edit Page" label is kept.
 *
 * Only users who can edit templates get the new link; everyone else keeps
 * the default one.
 *
 * @see https://github.com/WordPress/gutenberg/issues/66109
 *
 * @global string $_wp_current_template_id      The ID of the block template used to render the current page.
 * @global string $_wp_current_template_content The content of that block template.
 *
 * @param WP_Admin_Bar $wp_admin_bar The WP_Admin_Bar instance.
 */
function gutenberg_admin_bar_edit_front_page_template( WP_Admin_Bar $wp_admin_bar ): void {
	global $_wp_current_template_id, $_wp_current_template_content;

	if (
		is_admin() ||
		! wp_is_block_theme() ||
		! is_front_page() ||
		'page' !== get_option( 'show_on_front' ) ||
		! current_user_can( 'edit_theme_options' )
	) {
		return;
	}

	$node = $wp_admin_bar->get_node( 'edit' );
	if ( ! $node || empty( $_wp_current_template_id ) || ! is_string( $_wp_current_template_id ) ) {
		return;
	}

	// The template ID is `theme//slug`.
	$id_parts = explode( '//', $_wp_current_template_id, 2 );
	if ( 2 !== count( $id_parts ) || 'front-page' !== $id_parts[1] ) {
		return;
	}

	// When the template shows the page content, editing the page is right.
	if ( is_string( $_wp_current_template_content ) && has_block( 'core/post-content', $_wp_current_template_content ) ) {
		return;
	}

	// add_node() merges with the existing node, so core's label is kept.
	$wp_admin_bar->add_node(
		array(
			'id'   => 'edit',
			'href' => add_query_arg(
				array(
					'p'      => '/wp_template/' . $_wp_current_template_id,
					'canvas' => 'edit',
				),
				admin_url( 'site-editor.php' )
			),
		)
	);
}
// Runs after core adds the "Edit Page" node at priority 80.
add_action( 'admin_bar_menu', 'gutenberg_admin_bar_edit_front_page_template', 81 );
