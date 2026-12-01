<?php
/**
 * Navigation menus: the "Auto add new pages" setting.
 *
 * While the setting is on, publishing a new page adds a link for it to the
 * menu, the way classic menus do with their "Automatically add new top-level
 * pages" option. A top-level page is added to the menu; a child page is
 * nested under its parent's link when the menu has one, which turns that link
 * into a submenu. Existing items are never reordered, renamed or removed.
 *
 * @package gutenberg
 */

/**
 * Registers the `wp_navigation_auto_add_pages` meta on Navigation Menus.
 *
 * The posts REST controller only exposes `meta` for post types that support
 * custom fields, so that support is added to `wp_navigation` as well.
 *
 * @return void
 */
function gutenberg_register_navigation_auto_add_pages_meta() {
	if ( registered_meta_key_exists( 'post', 'wp_navigation_auto_add_pages', 'wp_navigation' ) ) {
		return;
	}

	add_post_type_support( 'wp_navigation', 'custom-fields' );

	register_post_meta(
		'wp_navigation',
		'wp_navigation_auto_add_pages',
		array(
			'type'              => 'boolean',
			'description'       => __( 'Whether newly published pages are added to the menu.', 'gutenberg' ),
			'single'            => true,
			'default'           => false,
			'sanitize_callback' => 'rest_sanitize_boolean',
			'show_in_rest'      => true,
		)
	);
}
add_action( 'init', 'gutenberg_register_navigation_auto_add_pages_meta' );

/**
 * Builds a Navigation Link block (or a Navigation Submenu block, when it has
 * inner blocks) pointing at a post.
 *
 * For a page, matches the blocks the Page List block creates when it is
 * detached into links, including the URL binding that keeps the link in step
 * with the post's permalink.
 *
 * @param WP_Post      $page         The post to link to.
 * @param array<mixed> $inner_blocks Optional. Parsed blocks nested under the link.
 * @return array<string, mixed> A parsed block.
 */
function gutenberg_navigation_build_page_link_block( $page, $inner_blocks = array() ) {
	return array(
		'blockName'    => empty( $inner_blocks ) ? 'core/navigation-link' : 'core/navigation-submenu',
		'attrs'        => array(
			'label'    => '' !== $page->post_title ? $page->post_title : __( '(no title)', 'gutenberg' ),
			'type'     => $page->post_type,
			'id'       => (int) $page->ID,
			'url'      => get_permalink( $page ),
			'kind'     => 'post-type',
			'metadata' => array(
				'bindings' => array(
					'url' => array(
						'source' => 'core/post-data',
						'args'   => array( 'field' => 'link' ),
					),
				),
			),
		),
		'innerBlocks'  => $inner_blocks,
		'innerHTML'    => '',
		'innerContent' => array_fill( 0, count( $inner_blocks ), null ),
	);
}

/**
 * Checks whether a block is a Navigation Link or Submenu pointing at a page.
 *
 * @param array<mixed> $block   Parsed block.
 * @param int          $page_id Page ID.
 * @return bool Whether the block links to the page.
 */
function gutenberg_navigation_block_links_to_page( $block, $page_id ) {
	if ( ! in_array( $block['blockName'] ?? null, array( 'core/navigation-link', 'core/navigation-submenu' ), true ) ) {
		return false;
	}
	$attrs = isset( $block['attrs'] ) && is_array( $block['attrs'] ) ? $block['attrs'] : array();
	if ( ! isset( $attrs['id'] ) || ! is_numeric( $attrs['id'] ) || (int) $attrs['id'] !== $page_id ) {
		return false;
	}
	$kind = isset( $attrs['kind'] ) ? $attrs['kind'] : '';
	$type = isset( $attrs['type'] ) ? $attrs['type'] : '';
	return 'post-type' === $kind || 'page' === $type;
}

/**
 * Checks whether any block in a tree links to the given page.
 *
 * @param array<mixed> $blocks  Parsed blocks.
 * @param int          $page_id Page ID.
 * @return bool Whether a Navigation Link or Submenu for the page exists.
 */
function gutenberg_navigation_blocks_link_to_page( $blocks, $page_id ) {
	foreach ( $blocks as $block ) {
		if ( ! is_array( $block ) ) {
			continue;
		}
		if ( gutenberg_navigation_block_links_to_page( $block, $page_id ) ) {
			return true;
		}
		if ( ! empty( $block['innerBlocks'] ) && is_array( $block['innerBlocks'] ) && gutenberg_navigation_blocks_link_to_page( $block['innerBlocks'], $page_id ) ) {
			return true;
		}
	}

	return false;
}

/**
 * Checks whether any block in a tree is a Page List block.
 *
 * @param array<mixed> $blocks Parsed blocks.
 * @return bool Whether the tree has a Page List block.
 */
function gutenberg_navigation_blocks_have_page_list( $blocks ) {
	foreach ( $blocks as $block ) {
		if ( ! is_array( $block ) ) {
			continue;
		}
		if ( 'core/page-list' === ( $block['blockName'] ?? null ) ) {
			return true;
		}
		if ( ! empty( $block['innerBlocks'] ) && is_array( $block['innerBlocks'] ) && gutenberg_navigation_blocks_have_page_list( $block['innerBlocks'] ) ) {
			return true;
		}
	}

	return false;
}

/**
 * Inserts a link to a page among its sibling blocks in page order.
 *
 * The link goes before the first link to a page that sorts after it by menu
 * order and then title, as the Page List block sorts pages. When no linked
 * page sorts after it, it goes after the last link to a page, or at the end
 * when there is none. Other blocks keep their places.
 *
 * @param array<mixed>         $blocks Parsed sibling blocks, modified in place.
 * @param WP_Post              $page   The page the link points at.
 * @param array<string, mixed> $link   Parsed block linking to the page.
 * @return void
 */
function gutenberg_navigation_insert_page_link( &$blocks, $page, $link ) {
	$before = null;
	$after  = null;
	foreach ( array_values( $blocks ) as $index => $block ) {
		if ( ! is_array( $block ) ) {
			continue;
		}
		$attrs      = isset( $block['attrs'] ) && is_array( $block['attrs'] ) ? $block['attrs'] : array();
		$sibling_id = isset( $attrs['id'] ) && is_numeric( $attrs['id'] ) ? (int) $attrs['id'] : 0;
		$sibling    = $sibling_id && gutenberg_navigation_block_links_to_page( $block, $sibling_id )
			? get_post( $sibling_id )
			: null;
		if ( ! $sibling || 'page' !== $sibling->post_type ) {
			continue;
		}
		$order = $sibling->menu_order <=> $page->menu_order;
		if ( 0 === $order ) {
			$order = strcasecmp( $sibling->post_title, $page->post_title );
		}
		if ( $order > 0 ) {
			$before = $index;
			break;
		}
		$after = $index + 1;
	}

	array_splice( $blocks, $before ?? $after ?? count( $blocks ), 0, array( $link ) );
}

/**
 * Nests a link to a page under the first block in a tree that links to the
 * page's parent, in page order among the parent's other links.
 *
 * A Navigation Link for the page becomes a Navigation Submenu with the same
 * attributes, so the link keeps working as before and gains a submenu.
 *
 * @param array<mixed>         $blocks Parsed blocks, modified in place.
 * @param WP_Post              $page   The child page.
 * @param array<string, mixed> $link   Parsed block linking to the page.
 * @return bool Whether a parent block was found.
 */
function gutenberg_navigation_nest_block_under_page( &$blocks, $page, $link ) {
	foreach ( $blocks as &$block ) {
		if ( ! is_array( $block ) ) {
			continue;
		}
		$inner_blocks = isset( $block['innerBlocks'] ) && is_array( $block['innerBlocks'] ) ? $block['innerBlocks'] : array();
		if ( gutenberg_navigation_block_links_to_page( $block, $page->post_parent ) ) {
			gutenberg_navigation_insert_page_link( $inner_blocks, $page, $link );
			$block['blockName']    = 'core/navigation-submenu';
			$block['innerBlocks']  = $inner_blocks;
			$block['innerHTML']    = '';
			$block['innerContent'] = array_fill( 0, count( $inner_blocks ), null );
			return true;
		}
		if ( ! empty( $inner_blocks ) && gutenberg_navigation_nest_block_under_page( $inner_blocks, $page, $link ) ) {
			$block['innerBlocks'] = $inner_blocks;
			return true;
		}
	}

	return false;
}

/**
 * Adds a link to a post to a Navigation Menu.
 *
 * The link is nested under the link to the post's parent when the menu has
 * one, which turns that link into a submenu, and added to the top level of
 * the menu otherwise, in page order either way. A menu that already links to
 * the post is left unchanged.
 *
 * This is the way for a plugin to put a link to one of its pages into a menu
 * it knows the ID of, such as a menu the "Auto add new pages" setting is on for,
 * without parsing the menu itself.
 *
 * @param int         $menu_id The `wp_navigation` post ID.
 * @param int|WP_Post $post    The post to link to.
 * @return bool|WP_Error True when the link was added, false when the menu
 *                       already links to the post, or a WP_Error when the
 *                       menu or post does not exist or the menu cannot be
 *                       saved.
 */
function gutenberg_navigation_add_post_link( $menu_id, $post ) {
	$menu = get_post( $menu_id );
	if ( ! $menu || 'wp_navigation' !== $menu->post_type ) {
		return new WP_Error( 'navigation_menu_not_found', __( 'Navigation Menu not found.', 'gutenberg' ) );
	}

	$post = get_post( $post );
	if ( ! $post ) {
		return new WP_Error( 'post_not_found', __( 'Post not found.', 'gutenberg' ) );
	}

	$blocks = parse_blocks( $menu->post_content );
	if ( gutenberg_navigation_blocks_link_to_page( $blocks, $post->ID ) ) {
		return false;
	}

	$link = gutenberg_navigation_build_page_link_block( $post );
	if ( empty( $post->post_parent ) || ! gutenberg_navigation_nest_block_under_page( $blocks, $post, $link ) ) {
		gutenberg_navigation_insert_page_link( $blocks, $post, $link );
	}

	/**
	 * The parsed blocks, with the link added.
	 *
	 * @var array<int|string, array{blockName: string|null, attrs: array<mixed>, innerBlocks: array<array<mixed>>, innerHTML: string, innerContent: array<mixed>}> $blocks
	 */
	$result = wp_update_post(
		array(
			'ID'           => $menu->ID,
			'post_content' => wp_slash( serialize_blocks( $blocks ) ),
		),
		true
	);

	return is_wp_error( $result ) ? $result : true;
}

/**
 * Adds a link to a newly published page to the Navigation Menus chosen for
 * it, or to every menu that has "Auto add new pages" switched on.
 *
 * With a choice (see `gutenberg_navigation_publish_menu_choice()`), the page
 * is added to exactly the chosen menus the current user can edit, nested
 * under the link to its parent when the menu has one and added to the top
 * level otherwise. The setting of the menus is not changed, so a menu left
 * out of the choice still gets the next page.
 *
 * Without a choice, a top-level page is added in page order to each menu
 * with the setting on. A child page is nested under the link to its parent,
 * which becomes a submenu; a menu with no link to the parent is left alone,
 * and so is a menu with a Page List block, which already shows the page.
 * Like `_wp_auto_add_pages_to_menu()` for classic menus, only the transition
 * into `publish` counts, and a page the menu already links to is not added
 * again.
 *
 * @param string  $new_status New post status.
 * @param string  $old_status Old post status.
 * @param WP_Post $post       The post being transitioned.
 * @return void
 */
function gutenberg_navigation_auto_add_page_on_publish( $new_status, $old_status, $post ) {
	if ( 'publish' !== $new_status || 'publish' === $old_status || 'page' !== $post->post_type ) {
		return;
	}

	$choice = gutenberg_navigation_publish_menu_choice( $post->ID );
	if ( null !== $choice ) {
		foreach ( $choice as $menu_id ) {
			if ( ! current_user_can( 'edit_post', $menu_id ) ) {
				continue;
			}
			gutenberg_navigation_add_post_link( $menu_id, $post );
		}
		return;
	}

	$menus = get_posts(
		array(
			'post_type'              => 'wp_navigation',
			'post_status'            => 'any',
			'posts_per_page'         => -1,
			'meta_key'               => 'wp_navigation_auto_add_pages',
			'meta_value'             => '1',
			'no_found_rows'          => true,
			'update_post_term_cache' => false,
		)
	);

	foreach ( $menus as $menu ) {
		$blocks = parse_blocks( $menu->post_content );
		if (
			gutenberg_navigation_blocks_have_page_list( $blocks ) ||
			( ! empty( $post->post_parent ) && ! gutenberg_navigation_blocks_link_to_page( $blocks, $post->post_parent ) )
		) {
			continue;
		}
		gutenberg_navigation_add_post_link( $menu->ID, $post );
	}
}
add_action( 'transition_post_status', 'gutenberg_navigation_auto_add_page_on_publish', 10, 3 );
