<?php
/**
 * Example patterns for the backlinks prototype.
 *
 * Each pattern is a Query Loop with the "Links to this post" filter on, so a
 * theme can drop it into a Single template. Because the filter prints nothing
 * when no posts link here, headings inside the Query Loop disappear too.
 *
 * @package gutenberg
 */

/**
 * Encodes a string for a block comment's attribute JSON, the way the editor
 * serializes attributes.
 *
 * @param string $text Text.
 * @return string A quoted JSON string.
 */
function gutenberg_backlinks_pattern_json_string( $text ) {
	return wp_json_encode( $text, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_QUOT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE );
}

/**
 * Returns the `query` attribute for a "Links to this post" Query Loop.
 *
 * @param int $per_page Posts to show.
 * @return string JSON for the block comment.
 */
function gutenberg_backlinks_pattern_query( $per_page ) {
	return wp_json_encode(
		array(
			'perPage'        => $per_page,
			'pages'          => 0,
			'offset'         => 0,
			'postType'       => 'post',
			'order'          => 'desc',
			'orderBy'        => 'date',
			'author'         => '',
			'search'         => '',
			'exclude'        => array(),
			'sticky'         => '',
			'inherit'        => false,
			'linksToCurrent' => true,
		)
	);
}

/**
 * Registers example patterns for backlinks.
 *
 * @since 7.3.0
 */
function gutenberg_register_backlinks_block_patterns() {
	if ( ! WP_Block_Type_Registry::get_instance()->is_registered( 'core/backlink-context' ) ) {
		return;
	}

	$category_registry = WP_Block_Pattern_Categories_Registry::get_instance();
	if ( ! $category_registry->is_registered( 'query' ) ) {
		register_block_pattern_category(
			'query',
			array(
				'label' => _x( 'Posts', 'Block pattern category', 'gutenberg' ),
			)
		);
	}

	$linked_from  = esc_html__( 'Linked from', 'gutenberg' );
	$mentioned_in = esc_html__( 'Mentioned in', 'gutenberg' );
	// Layer names go inside the block comment's JSON, so they're JSON-encoded, not HTML-escaped.
	$linked_from_name  = gutenberg_backlinks_pattern_json_string( __( 'Linked from', 'gutenberg' ) );
	$mentioned_in_name = gutenberg_backlinks_pattern_json_string( __( 'Mentioned in', 'gutenberg' ) );

	register_block_pattern(
		'core/backlinks-list',
		array(
			'title'       => __( 'Linked from: list', 'gutenberg' ),
			'description' => _x( 'The posts that link here, each with its title, the sentence that links here, and its date.', 'Block pattern description', 'gutenberg' ),
			'content'     => '<!-- wp:query {"query":' . gutenberg_backlinks_pattern_query( 5 ) . ',"metadata":{"name":' . $linked_from_name . '},"style":{"spacing":{"margin":{"top":"var:preset|spacing|60"}}}} -->
<div class="wp-block-query" style="margin-top:var(--wp--preset--spacing--60)"><!-- wp:heading {"fontSize":"large"} -->
<h2 class="wp-block-heading has-large-font-size">' . $linked_from . '</h2>
<!-- /wp:heading -->

<!-- wp:post-template {"style":{"spacing":{"blockGap":"var:preset|spacing|40"}}} -->
<!-- wp:group {"style":{"spacing":{"blockGap":"var:preset|spacing|20"}},"layout":{"type":"flex","orientation":"vertical"}} -->
<div class="wp-block-group"><!-- wp:post-title {"level":3,"isLink":true,"fontSize":"medium"} /-->

<!-- wp:backlink-context /-->

<!-- wp:post-date {"isLink":true,"fontSize":"small"} /--></div>
<!-- /wp:group -->
<!-- /wp:post-template --></div>
<!-- /wp:query -->',
			'categories'  => array( 'query' ),
			'blockTypes'  => array( 'core/query' ),
			'source'      => 'core',
		)
	);

	register_block_pattern(
		'core/backlinks-cards',
		array(
			'title'       => __( 'Linked from: cards with images', 'gutenberg' ),
			'description' => _x( 'A grid of the posts that link here, with featured images.', 'Block pattern description', 'gutenberg' ),
			'content'     => '<!-- wp:query {"query":' . gutenberg_backlinks_pattern_query( 6 ) . ',"metadata":{"name":' . $linked_from_name . '},"align":"wide","style":{"spacing":{"margin":{"top":"var:preset|spacing|60"}}}} -->
<div class="wp-block-query alignwide" style="margin-top:var(--wp--preset--spacing--60)"><!-- wp:heading {"fontSize":"large"} -->
<h2 class="wp-block-heading has-large-font-size">' . $linked_from . '</h2>
<!-- /wp:heading -->

<!-- wp:post-template {"style":{"spacing":{"blockGap":"var:preset|spacing|40"}},"layout":{"type":"grid","columnCount":3}} -->
<!-- wp:post-featured-image {"isLink":true,"aspectRatio":"3/2"} /-->

<!-- wp:post-title {"level":3,"isLink":true,"fontSize":"medium"} /-->

<!-- wp:backlink-context {"fontSize":"small"} /-->

<!-- wp:post-date {"isLink":true,"fontSize":"small"} /-->
<!-- /wp:post-template --></div>
<!-- /wp:query -->',
			'categories'  => array( 'query' ),
			'blockTypes'  => array( 'core/query' ),
			'source'      => 'core',
		)
	);

	register_block_pattern(
		'core/backlinks-quotes',
		array(
			'title'       => __( 'Linked from: sentences first', 'gutenberg' ),
			'description' => _x( 'Each linking sentence, set large and linked to its post. Works well for notes without titles.', 'Block pattern description', 'gutenberg' ),
			'content'     => '<!-- wp:query {"query":' . gutenberg_backlinks_pattern_query( 5 ) . ',"metadata":{"name":' . $linked_from_name . '},"style":{"spacing":{"margin":{"top":"var:preset|spacing|60"}}}} -->
<div class="wp-block-query" style="margin-top:var(--wp--preset--spacing--60)"><!-- wp:heading {"fontSize":"large"} -->
<h2 class="wp-block-heading has-large-font-size">' . $linked_from . '</h2>
<!-- /wp:heading -->

<!-- wp:post-template {"style":{"spacing":{"blockGap":"var:preset|spacing|50"}}} -->
<!-- wp:group {"style":{"border":{"top":{"width":"1px","style":"solid"}},"spacing":{"padding":{"top":"var:preset|spacing|40"},"blockGap":"var:preset|spacing|20"}},"layout":{"type":"flex","orientation":"vertical"}} -->
<div class="wp-block-group" style="border-top-style:solid;border-top-width:1px;padding-top:var(--wp--preset--spacing--40)"><!-- wp:backlink-context {"isLink":true,"fontSize":"large"} /-->

<!-- wp:post-date {"fontSize":"small"} /--></div>
<!-- /wp:group -->
<!-- /wp:post-template --></div>
<!-- /wp:query -->',
			'categories'  => array( 'query' ),
			'blockTypes'  => array( 'core/query' ),
			'source'      => 'core',
		)
	);

	register_block_pattern(
		'core/backlinks-media',
		array(
			'title'       => __( 'Linked from: media list', 'gutenberg' ),
			'description' => _x( 'Each post that links here as a row, with a small image beside its title and sentence.', 'Block pattern description', 'gutenberg' ),
			'content'     => '<!-- wp:query {"query":' . gutenberg_backlinks_pattern_query( 5 ) . ',"metadata":{"name":' . $linked_from_name . '},"style":{"spacing":{"margin":{"top":"var:preset|spacing|60"}}}} -->
<div class="wp-block-query" style="margin-top:var(--wp--preset--spacing--60)"><!-- wp:heading {"fontSize":"large"} -->
<h2 class="wp-block-heading has-large-font-size">' . $linked_from . '</h2>
<!-- /wp:heading -->

<!-- wp:post-template {"style":{"spacing":{"blockGap":"var:preset|spacing|40"}}} -->
<!-- wp:group {"style":{"spacing":{"blockGap":"var:preset|spacing|40"}},"layout":{"type":"flex","flexWrap":"nowrap","verticalAlignment":"center"}} -->
<div class="wp-block-group"><!-- wp:post-featured-image {"isLink":true,"aspectRatio":"1","width":"96px","height":"96px","style":{"layout":{"selfStretch":"fixedNoShrink","flexSize":"96px"}}} /-->

<!-- wp:group {"style":{"spacing":{"blockGap":"var:preset|spacing|20"}},"layout":{"type":"flex","orientation":"vertical"}} -->
<div class="wp-block-group"><!-- wp:post-title {"level":3,"isLink":true,"fontSize":"medium"} /-->

<!-- wp:backlink-context {"fontSize":"small"} /-->

<!-- wp:post-date {"isLink":true,"fontSize":"small"} /--></div>
<!-- /wp:group --></div>
<!-- /wp:group -->
<!-- /wp:post-template --></div>
<!-- /wp:query -->',
			'categories'  => array( 'query' ),
			'blockTypes'  => array( 'core/query' ),
			'source'      => 'core',
		)
	);

	register_block_pattern(
		'core/backlinks-inline',
		array(
			'title'       => __( 'Mentioned in: links in a row', 'gutenberg' ),
			'description' => _x( 'The posts that link here as small outlined links in a wrapping row. Fits under a post byline.', 'Block pattern description', 'gutenberg' ),
			'content'     => '<!-- wp:query {"query":' . gutenberg_backlinks_pattern_query( 8 ) . ',"metadata":{"name":' . $mentioned_in_name . '},"style":{"spacing":{"margin":{"top":"var:preset|spacing|50"},"blockGap":"var:preset|spacing|20"}}} -->
<div class="wp-block-query" style="margin-top:var(--wp--preset--spacing--50)"><!-- wp:paragraph {"fontSize":"small"} -->
<p class="has-small-font-size">' . $mentioned_in . '</p>
<!-- /wp:paragraph -->

<!-- wp:post-template {"style":{"spacing":{"blockGap":"var:preset|spacing|20"}},"layout":{"type":"flex","flexWrap":"wrap","verticalAlignment":"center"}} -->
<!-- wp:group {"style":{"border":{"width":"1px","style":"solid","radius":"100px"},"spacing":{"padding":{"top":"var:preset|spacing|10","bottom":"var:preset|spacing|10","left":"var:preset|spacing|30","right":"var:preset|spacing|30"}}},"layout":{"type":"constrained"}} -->
<div class="wp-block-group" style="border-style:solid;border-width:1px;border-radius:100px;padding-top:var(--wp--preset--spacing--10);padding-right:var(--wp--preset--spacing--30);padding-bottom:var(--wp--preset--spacing--10);padding-left:var(--wp--preset--spacing--30)"><!-- wp:post-title {"level":0,"isLink":true,"fontSize":"small"} /--></div>
<!-- /wp:group -->
<!-- /wp:post-template --></div>
<!-- /wp:query -->',
			'categories'  => array( 'query' ),
			'blockTypes'  => array( 'core/query' ),
			'source'      => 'core',
		)
	);

	register_block_pattern(
		'core/backlinks-titles',
		array(
			'title'       => __( 'Mentioned in: titles only', 'gutenberg' ),
			'description' => _x( 'A compact list of the posts that link here, with titles and dates.', 'Block pattern description', 'gutenberg' ),
			'content'     => '<!-- wp:query {"query":' . gutenberg_backlinks_pattern_query( 10 ) . ',"metadata":{"name":' . $mentioned_in_name . '},"style":{"spacing":{"margin":{"top":"var:preset|spacing|60"}}}} -->
<div class="wp-block-query" style="margin-top:var(--wp--preset--spacing--60)"><!-- wp:heading {"fontSize":"large"} -->
<h2 class="wp-block-heading has-large-font-size">' . $mentioned_in . '</h2>
<!-- /wp:heading -->

<!-- wp:post-template {"style":{"spacing":{"blockGap":"var:preset|spacing|20"}}} -->
<!-- wp:group {"style":{"spacing":{"blockGap":"var:preset|spacing|30"}},"layout":{"type":"flex","flexWrap":"wrap","verticalAlignment":"center"}} -->
<div class="wp-block-group"><!-- wp:post-title {"level":0,"isLink":true,"fontSize":"medium"} /-->

<!-- wp:post-date {"isLink":true,"fontSize":"small"} /--></div>
<!-- /wp:group -->
<!-- /wp:post-template --></div>
<!-- /wp:query -->',
			'categories'  => array( 'query' ),
			'blockTypes'  => array( 'core/query' ),
			'source'      => 'core',
		)
	);
}
// After the blocks register on init at priority 20.
add_action( 'init', 'gutenberg_register_backlinks_block_patterns', 25 );
