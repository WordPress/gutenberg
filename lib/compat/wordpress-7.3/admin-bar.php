<?php
/**
 * Admin bar compatibility.
 *
 * @package gutenberg
 */

/**
 * Records which posts a Post Content block rendered during this request.
 *
 * The admin bar is drawn after the block template, so by then this list says
 * whether the template showed a given post's content. It counts Post Content
 * blocks wherever they sit, including inside patterns, synced patterns and
 * template parts, which a search of the template's own markup would miss.
 *
 * Nothing is recorded when the admin bar isn't showing, since only the admin
 * bar uses the list, or when the block is hidden with block visibility. A
 * Post Content block inside a hidden parent block is still recorded, so the
 * admin bar keeps its default link then.
 *
 * @param string               $block_content The rendered block content.
 * @param array<string, mixed> $parsed_block  The parsed block.
 * @param WP_Block             $block         The block instance.
 * @return string The rendered block content, unchanged.
 */
function gutenberg_admin_bar_record_post_content( $block_content, $parsed_block, $block ) {
	global $gutenberg_rendered_post_content_ids;

	if ( ! is_admin_bar_showing() ) {
		return $block_content;
	}

	// A block hidden with block visibility renders nothing.
	$attrs    = $parsed_block['attrs'] ?? null;
	$metadata = is_array( $attrs ) ? ( $attrs['metadata'] ?? null ) : null;
	if ( is_array( $metadata ) && false === ( $metadata['blockVisibility'] ?? null ) ) {
		return $block_content;
	}

	// Block context is untrusted, so only a positive numeric ID is recorded.
	$post_id = $block->context['postId'] ?? null;
	if ( ! is_numeric( $post_id ) ) {
		return $block_content;
	}

	$post_id = absint( $post_id );
	if ( $post_id > 0 ) {
		if ( ! is_array( $gutenberg_rendered_post_content_ids ) ) {
			$gutenberg_rendered_post_content_ids = array();
		}
		$gutenberg_rendered_post_content_ids[ $post_id ] = true;
	}

	return $block_content;
}
add_filter( 'render_block_core/post-content', 'gutenberg_admin_bar_record_post_content', 10, 3 );

/**
 * Points the admin bar's "Edit Page" link at the Front Page template when the
 * homepage is a static page whose content that template doesn't show.
 *
 * In a block theme the template hierarchy always uses the Front Page template
 * for the homepage when one exists. If that template doesn't render the
 * page's content, the page chosen in Reading settings never appears on the
 * homepage, so editing it can't change what visitors see. The link then
 * opens the template in the Site Editor instead. Its "Edit Page" label is
 * kept.
 *
 * Only users who can edit templates get the new link; everyone else keeps
 * the default one.
 *
 * @see https://github.com/WordPress/gutenberg/issues/66109
 *
 * @global string $_wp_current_template_id             The ID of the block template used to render the current page.
 * @global array  $gutenberg_rendered_post_content_ids Post IDs whose content a Post Content block rendered, as keys.
 *
 * @param WP_Admin_Bar $wp_admin_bar The WP_Admin_Bar instance.
 */
function gutenberg_admin_bar_edit_front_page_template( WP_Admin_Bar $wp_admin_bar ): void {
	global $_wp_current_template_id, $gutenberg_rendered_post_content_ids;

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

	// When the template showed the page's content, editing the page is right.
	$page_id = get_queried_object_id();
	if ( is_array( $gutenberg_rendered_post_content_ids ) && isset( $gutenberg_rendered_post_content_ids[ $page_id ] ) ) {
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
