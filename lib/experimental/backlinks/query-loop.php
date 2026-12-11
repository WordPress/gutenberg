<?php
/**
 * The Query Loop "Links to this post" filter, for the backlinks prototype.
 *
 * Adds a `linksToCurrent` query key. When it's set, a Query Loop in a singular
 * template lists only the public posts that link to the post being viewed,
 * using the save-time index in class-gutenberg-backlinks-prototype-index.php.
 *
 * @package gutenberg
 */

/**
 * Whether a Query block's query asks for posts that link to the current post.
 *
 * @param array $query The Query block's `query` attribute or context.
 * @return bool
 */
function gutenberg_backlinks_query_links_to_current( $query ) {
	return is_array( $query ) && ! empty( $query['linksToCurrent'] ) && empty( $query['inherit'] );
}

/**
 * Narrows the Query Loop to posts that link to the current post.
 *
 * @param array    $query Query vars.
 * @param WP_Block $block The block that builds the query.
 * @return array
 */
function gutenberg_backlinks_filter_query_loop_vars( $query, $block ) {
	if ( ! isset( $block->context['query'] ) || ! gutenberg_backlinks_query_links_to_current( $block->context['query'] ) ) {
		return $query;
	}

	return Gutenberg_Backlinks_Prototype_Index::narrow_query_to_sources( $query, is_singular() ? get_queried_object_id() : 0 );
}
add_filter( 'query_loop_block_query_vars', 'gutenberg_backlinks_filter_query_loop_vars', 10, 2 );

/**
 * Prints nothing for a "Links to this post" Query Loop with no results.
 *
 * Without this, the Query block's saved wrapper, and any heading inside it,
 * would still print on a post that nothing links to.
 *
 * @param string|null $pre_render   Content to short-circuit rendering with.
 * @param array       $parsed_block The block being rendered.
 * @return string|null
 */
function gutenberg_backlinks_skip_empty_query( $pre_render, $parsed_block ) {
	if ( null !== $pre_render || 'core/query' !== $parsed_block['blockName'] ) {
		return $pre_render;
	}

	$query = isset( $parsed_block['attrs']['query'] ) ? $parsed_block['attrs']['query'] : array();
	if ( ! gutenberg_backlinks_query_links_to_current( $query ) ) {
		return $pre_render;
	}

	// Build the same query the Post Template block will run, then ask for a single ID.
	$stub                   = new WP_Block(
		array(
			'blockName'    => 'core/post-template',
			'attrs'        => array(),
			'innerBlocks'  => array(),
			'innerHTML'    => '',
			'innerContent' => array(),
		),
		array( 'query' => $query )
	);
	$vars                   = build_query_vars_from_query_block( $stub, 1 );
	$vars['posts_per_page'] = 1;
	$vars['offset']         = 0;
	$vars['fields']         = 'ids';
	$vars['no_found_rows']  = true;

	return ( new WP_Query( $vars ) )->have_posts() ? $pre_render : '';
}
// Runs after priority 10 because `_gutenberg_add_block_level_preset_styles()`
// returns null there whatever it's given, which would undo a short-circuit.
add_filter( 'pre_render_block', 'gutenberg_backlinks_skip_empty_query', 20, 2 );

/**
 * Lets the editor preview the filter through the REST API.
 *
 * Adds a `backlinks_to` collection parameter to public post types.
 */
function gutenberg_backlinks_register_rest_param() {
	foreach ( get_post_types(
		array(
			'public'       => true,
			'show_in_rest' => true,
		)
	) as $post_type ) {
		if ( 'attachment' === $post_type ) {
			continue;
		}
		add_filter( "rest_{$post_type}_collection_params", 'gutenberg_backlinks_rest_collection_params' );
		add_filter( "rest_{$post_type}_query", 'gutenberg_backlinks_rest_query', 10, 2 );
	}
}
add_action( 'rest_api_init', 'gutenberg_backlinks_register_rest_param' );

/**
 * Describes the `backlinks_to` collection parameter.
 *
 * @param array $params Collection parameters.
 * @return array
 */
function gutenberg_backlinks_rest_collection_params( $params ) {
	$params['backlinks_to'] = array(
		'description' => __( 'Limit results to posts that link to this post ID. 0 previews a "Links to this post" loop in a template, where there is no current post, without narrowing it.', 'gutenberg' ),
		'type'        => 'integer',
		'minimum'     => 0,
	);
	return $params;
}

/**
 * Applies the `backlinks_to` collection parameter.
 *
 * @param array           $args    WP_Query vars.
 * @param WP_REST_Request $request The request.
 * @return array
 */
function gutenberg_backlinks_rest_query( $args, $request ) {
	if ( ! isset( $request['backlinks_to'] ) ) {
		return $args;
	}

	// The editor's Post Title block shows `title.rendered`, so untitled posts
	// get the same stand-in title in the editor preview as on the front end.
	add_filter( 'the_title', 'gutenberg_backlinks_untitled_fallback', 10, 2 );

	if ( ! $request['backlinks_to'] ) {
		return $args;
	}
	return Gutenberg_Backlinks_Prototype_Index::narrow_query_to_sources( $args, (int) $request['backlinks_to'] );
}

/**
 * Gives untitled posts a readable title inside a "Links to this post" Query Loop.
 *
 * Short notes often have no title, and the Post Title block prints nothing for
 * them, which leaves a gap in title-led layouts. While one of these loops
 * renders, an untitled post shows the opening words of its content instead, or
 * its date when it has no text. Everywhere else, titles are left alone.
 *
 * @param string|null $pre_render   Content to short-circuit rendering with.
 * @param array       $parsed_block The block being rendered.
 * @return string|null
 */
function gutenberg_backlinks_start_title_fallback( $pre_render, $parsed_block ) {
	if ( null === $pre_render && 'core/query' === $parsed_block['blockName'] && gutenberg_backlinks_query_links_to_current( isset( $parsed_block['attrs']['query'] ) ? $parsed_block['attrs']['query'] : array() ) ) {
		add_filter( 'the_title', 'gutenberg_backlinks_untitled_fallback', 10, 2 );
	}
	return $pre_render;
}
// After the empty-state check, so a skipped loop never adds the filter.
add_filter( 'pre_render_block', 'gutenberg_backlinks_start_title_fallback', 30, 2 );

/**
 * Returns a stand-in title for a post that has none.
 *
 * @param string $title   The post title.
 * @param int    $post_id The post ID.
 * @return string
 */
function gutenberg_backlinks_untitled_fallback( $title, $post_id = 0 ) {
	if ( '' !== trim( (string) $title ) || ! $post_id ) {
		return $title;
	}

	$post = get_post( $post_id );
	if ( ! $post ) {
		return $title;
	}

	$text = trim( wp_strip_all_tags( excerpt_remove_blocks( strip_shortcodes( $post->post_content ) ) ) );
	if ( '' !== $text ) {
		/* translators: Ending for an untitled post's opening words when they're cut short. */
		return esc_html( wp_trim_words( $text, 6, _x( '…', 'untitled post opening words', 'gutenberg' ) ) );
	}

	/* translators: %s: The post's date. */
	return esc_html( sprintf( __( 'Note from %s', 'gutenberg' ), get_the_date( '', $post ) ) );
}

/**
 * Removes the stand-in title filter once a Query Loop has rendered.
 *
 * @param string $content The rendered block.
 * @return string
 */
function gutenberg_backlinks_stop_title_fallback( $content ) {
	remove_filter( 'the_title', 'gutenberg_backlinks_untitled_fallback', 10 );
	return $content;
}
add_filter( 'render_block_core/query', 'gutenberg_backlinks_stop_title_fallback' );
