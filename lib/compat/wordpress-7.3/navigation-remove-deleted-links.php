<?php
/**
 * Navigation menus: remove links to deleted posts and terms.
 *
 * When a post or term is permanently deleted, every Navigation Link block
 * bound to it is removed from every Navigation Menu, the way
 * `_wp_delete_post_menu_item()` and `_wp_delete_tax_menu_item()` remove
 * classic menu items. A link is bound when its URL follows the post or term
 * through a `core/post-data` or `core/term-data` block binding, which is what
 * the link UI sets up for a link picked from the site's content. A link whose
 * URL was typed in is left alone, even when it carries the ID. A Navigation
 * Submenu bound to the deleted object keeps its label and inner blocks and
 * loses only its link, so the structure of the menu stays in place. Trashing
 * or unpublishing changes nothing here: the blocks already skip a link to an
 * unpublished post when they render.
 *
 * @package gutenberg
 */

/**
 * Checks whether a block is a Navigation Link or Submenu bound to a post or
 * term.
 *
 * @param array<mixed> $block Parsed block.
 * @param string       $kind  Either 'post-type' or 'taxonomy'.
 * @param int          $id    Post or term ID.
 * @return bool Whether the block's URL is bound to the object.
 */
function gutenberg_navigation_block_links_to_object( $block, $kind, $id ) {
	if ( ! in_array( $block['blockName'] ?? null, array( 'core/navigation-link', 'core/navigation-submenu' ), true ) ) {
		return false;
	}
	$attrs = isset( $block['attrs'] ) && is_array( $block['attrs'] ) ? $block['attrs'] : array();
	if ( ! isset( $attrs['id'] ) || ! is_numeric( $attrs['id'] ) || (int) $attrs['id'] !== $id ) {
		return false;
	}
	$source = 'taxonomy' === $kind ? 'core/term-data' : 'core/post-data';
	return _wp_array_get( $attrs, array( 'metadata', 'bindings', 'url', 'source' ) ) === $source;
}

/**
 * Removes the links bound to a post or term from a tree of blocks.
 *
 * A Navigation Link bound to the object is removed. A Navigation Submenu
 * bound to it keeps its label and inner blocks and loses its link attributes.
 *
 * @param array<mixed>      $blocks        Parsed blocks, modified in place.
 * @param string            $kind          Either 'post-type' or 'taxonomy'.
 * @param int               $id            Post or term ID.
 * @param array<mixed>|null $inner_content The parent block's `innerContent`, modified in
 *                                         place so that its `null` placeholders keep
 *                                         matching the remaining inner blocks.
 * @return bool Whether any block changed.
 */
function gutenberg_navigation_remove_links_to_object( &$blocks, $kind, $id, &$inner_content = null ) {
	$changed = false;
	$removed = array();
	foreach ( $blocks as $index => &$block ) {
		if ( ! is_array( $block ) ) {
			continue;
		}
		if ( gutenberg_navigation_block_links_to_object( $block, $kind, $id ) ) {
			if ( 'core/navigation-link' === $block['blockName'] ) {
				$removed[] = $index;
				continue;
			}
			$changed = true;
			$attrs   = isset( $block['attrs'] ) && is_array( $block['attrs'] ) ? $block['attrs'] : array();
			unset( $attrs['id'], $attrs['url'], $attrs['kind'], $attrs['type'] );
			$metadata = isset( $attrs['metadata'] ) && is_array( $attrs['metadata'] ) ? $attrs['metadata'] : array();
			$bindings = isset( $metadata['bindings'] ) && is_array( $metadata['bindings'] ) ? $metadata['bindings'] : array();
			unset( $bindings['url'] );
			if ( empty( $bindings ) ) {
				unset( $metadata['bindings'] );
			} else {
				$metadata['bindings'] = $bindings;
			}
			if ( empty( $metadata ) ) {
				unset( $attrs['metadata'] );
			} else {
				$attrs['metadata'] = $metadata;
			}
			$block['attrs'] = $attrs;
		}
		$inner_blocks = isset( $block['innerBlocks'] ) && is_array( $block['innerBlocks'] ) ? $block['innerBlocks'] : array();
		if ( empty( $inner_blocks ) ) {
			continue;
		}
		$block_inner_content = isset( $block['innerContent'] ) && is_array( $block['innerContent'] ) ? $block['innerContent'] : null;
		if ( gutenberg_navigation_remove_links_to_object( $inner_blocks, $kind, $id, $block_inner_content ) ) {
			$block['innerBlocks']  = $inner_blocks;
			$block['innerContent'] = $block_inner_content;
			$changed               = true;
		}
	}
	unset( $block );

	if ( empty( $removed ) ) {
		return $changed;
	}

	// The n-th `null` in the parent's `innerContent` stands for its n-th inner
	// block; drop the placeholders of the removed blocks and keep the HTML
	// around them.
	if ( is_array( $inner_content ) ) {
		$position = 0;
		foreach ( $inner_content as $key => $chunk ) {
			if ( null !== $chunk ) {
				continue;
			}
			if ( in_array( $position, $removed, true ) ) {
				unset( $inner_content[ $key ] );
			}
			++$position;
		}
		$inner_content = array_values( $inner_content );
	}
	foreach ( $removed as $index ) {
		unset( $blocks[ $index ] );
	}
	$blocks = array_values( $blocks );

	return true;
}

/**
 * Removes the links bound to a deleted post or term from every Navigation
 * Menu.
 *
 * @param string $kind Either 'post-type' or 'taxonomy'.
 * @param int    $id   Post or term ID.
 * @return void
 */
function gutenberg_navigation_remove_links_to_deleted_object( $kind, $id ) {
	$menus = get_posts(
		array(
			'post_type'              => 'wp_navigation',
			'post_status'            => 'any',
			'posts_per_page'         => -1,
			'no_found_rows'          => true,
			'update_post_term_cache' => false,
			'update_post_meta_cache' => false,
		)
	);

	foreach ( $menus as $menu ) {
		// A link block carries the ID as `"id":<id>`; skip the parse when it cannot be there.
		if ( ! preg_match( '/"id"\s*:\s*' . (int) $id . '(?!\d)/', $menu->post_content ) ) {
			continue;
		}
		$blocks = parse_blocks( $menu->post_content );
		if ( ! gutenberg_navigation_remove_links_to_object( $blocks, $kind, $id ) ) {
			continue;
		}
		/**
		 * The parsed blocks, without the links.
		 *
		 * @var array<int|string, array{blockName: string|null, attrs: array<mixed>, innerBlocks: array<array<mixed>>, innerHTML: string, innerContent: array<mixed>}> $blocks
		 */
		wp_update_post(
			array(
				'ID'           => $menu->ID,
				'post_content' => wp_slash( serialize_blocks( $blocks ) ),
			)
		);
	}
}

/**
 * Removes the links bound to a post from every Navigation Menu when the post
 * is permanently deleted.
 *
 * Runs for the post types a link can point at. Revisions, menu items and
 * Navigation Menus themselves are deleted far more often and never linked.
 *
 * @param int     $post_id Post ID.
 * @param WP_Post $post    The post being deleted.
 * @return void
 */
function gutenberg_navigation_remove_links_to_deleted_post( $post_id, $post ) {
	if ( ! $post instanceof WP_Post || ! is_post_type_viewable( $post->post_type ) ) {
		return;
	}
	gutenberg_navigation_remove_links_to_deleted_object( 'post-type', $post_id );
}
add_action( 'delete_post', 'gutenberg_navigation_remove_links_to_deleted_post', 10, 2 );

/**
 * Removes the links bound to a term from every Navigation Menu when the term
 * is deleted.
 *
 * @param int    $term_id  Term ID.
 * @param int    $tt_id    Term taxonomy ID. Unused.
 * @param string $taxonomy Taxonomy slug.
 * @return void
 */
function gutenberg_navigation_remove_links_to_deleted_term( $term_id, $tt_id, $taxonomy ) {
	if ( ! is_taxonomy_viewable( $taxonomy ) ) {
		return;
	}
	gutenberg_navigation_remove_links_to_deleted_object( 'taxonomy', $term_id );
}
add_action( 'delete_term', 'gutenberg_navigation_remove_links_to_deleted_term', 10, 3 );
