<?php
/**
 * Example patterns for the experimental Backlinks block.
 *
 * Each pattern is the Backlinks block on its own, styled only with block
 * supports. Nothing wraps it, so an empty list still prints nothing.
 *
 * @package gutenberg
 */

/**
 * Registers example patterns for the Backlinks block.
 *
 * @since 7.3.0
 */
function gutenberg_register_backlinks_block_patterns() {
	if ( ! WP_Block_Type_Registry::get_instance()->is_registered( 'core/backlinks' ) ) {
		return;
	}

	$category_registry = WP_Block_Pattern_Categories_Registry::get_instance();
	if ( ! $category_registry->is_registered( 'posts' ) ) {
		register_block_pattern_category(
			'posts',
			array(
				'label' => _x( 'Posts', 'Block pattern category', 'gutenberg' ),
			)
		);
	}

	register_block_pattern(
		'core/backlinks-rule-above',
		array(
			'title'       => __( 'Linked from, under a rule', 'gutenberg' ),
			'description' => _x( 'A quiet list of the posts that link here, set off by a thin line above it.', 'Block pattern description', 'gutenberg' ),
			'content'     => '<!-- wp:backlinks {"level":3,"style":{"border":{"top":{"width":"1px","style":"solid"},"right":{},"bottom":{},"left":{}},"spacing":{"padding":{"top":"var:preset|spacing|40"},"margin":{"top":"var:preset|spacing|60"}}}} /-->',
			'categories'  => array( 'posts' ),
			'blockTypes'  => array( 'core/backlinks' ),
			'source'      => 'core',
		)
	);

	register_block_pattern(
		'core/backlinks-card',
		array(
			'title'       => __( 'Linked from, in a card', 'gutenberg' ),
			'description' => _x( 'The posts that link here, with their sentences, inside an outlined card.', 'Block pattern description', 'gutenberg' ),
			'content'     => '<!-- wp:backlinks {"level":3,"style":{"border":{"width":"1px","style":"solid","radius":"8px"},"spacing":{"padding":{"top":"var:preset|spacing|40","right":"var:preset|spacing|40","bottom":"var:preset|spacing|40","left":"var:preset|spacing|40"}}}} /-->',
			'categories'  => array( 'posts' ),
			'blockTypes'  => array( 'core/backlinks' ),
			'source'      => 'core',
		)
	);

	register_block_pattern(
		'core/backlinks-titles-only',
		array(
			'title'       => __( 'Mentioned in, titles only', 'gutenberg' ),
			'description' => _x( 'A compact list of the titles that link here, without their sentences.', 'Block pattern description', 'gutenberg' ),
			'content'     => '<!-- wp:backlinks {"heading":"' . esc_attr( __( 'Mentioned in', 'gutenberg' ) ) . '","level":3,"showContext":false,"postsToShow":10} /-->',
			'categories'  => array( 'posts' ),
			'blockTypes'  => array( 'core/backlinks' ),
			'source'      => 'core',
		)
	);
}
// After the block itself registers on init at priority 20.
add_action( 'init', 'gutenberg_register_backlinks_block_patterns', 25 );
