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
	if ( ! gutenberg_backlinks_query_links_to_current( $query ) || gutenberg_backlinks_has_no_results_block( $parsed_block ) ) {
		// A "No results" block inside the loop is the author's own empty state, so let it show.
		return $pre_render;
	}

	// Build the same query the Post Template block will run, then ask for a single ID.
	$stub = new WP_Block(
		array(
			'blockName'    => 'core/post-template',
			'attrs'        => array(),
			'innerBlocks'  => array(),
			'innerHTML'    => '',
			'innerContent' => array(),
		),
		array( 'query' => $query )
	);
	$vars = build_query_vars_from_query_block( $stub, 1 );
	// Keep the block's own offset: with offset 3 and two linking posts, the
	// real loop is empty too.
	$vars['posts_per_page'] = 1;
	$vars['fields']         = 'ids';
	$vars['no_found_rows']  = true;

	return ( new WP_Query( $vars ) )->have_posts() ? $pre_render : '';
}
/**
 * Whether a block holds a Query No Results block.
 *
 * @param array $parsed_block A parsed block.
 * @return bool
 */
function gutenberg_backlinks_has_no_results_block( $parsed_block ) {
	foreach ( $parsed_block['innerBlocks'] as $inner ) {
		if ( 'core/query-no-results' === $inner['blockName'] || gutenberg_backlinks_has_no_results_block( $inner ) ) {
			return true;
		}
	}
	return false;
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
		register_rest_field(
			$post_type,
			'backlinks_title',
			array(
				'get_callback' => 'gutenberg_backlinks_rest_title_field',
				'schema'       => array(
					'description' => __( 'For an untitled post, the stand-in title a "Links to this post" Query Loop shows. Null when the post has a title.', 'gutenberg' ),
					'type'        => array( 'string', 'null' ),
					'context'     => array( 'view', 'edit', 'embed' ),
					'readonly'    => true,
				),
			)
		);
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
		'description' => __( 'Limit results to posts that link to this post ID.', 'gutenberg' ),
		'type'        => 'integer',
		'minimum'     => 1,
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
	if ( empty( $request['backlinks_to'] ) ) {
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
 * Starts on `render_block_data`, which only runs for a block that actually
 * renders (a `pre_render_block` short-circuit skips it), and counts open loops
 * so a nested Query block can't switch it off early.
 *
 * @param array $parsed_block The block about to render.
 * @return array
 */
function gutenberg_backlinks_start_title_fallback( $parsed_block ) {
	global $gutenberg_backlinks_open_loops;

	if ( 'core/query' === $parsed_block['blockName'] && gutenberg_backlinks_query_links_to_current( isset( $parsed_block['attrs']['query'] ) ? $parsed_block['attrs']['query'] : array() ) ) {
		$gutenberg_backlinks_open_loops = (int) $gutenberg_backlinks_open_loops + 1;
		add_filter( 'the_title', 'gutenberg_backlinks_untitled_fallback', 10, 2 );
	}
	return $parsed_block;
}
add_filter( 'render_block_data', 'gutenberg_backlinks_start_title_fallback' );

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

	// `the_title` runs several times per post in a loop, so work each one out once.
	static $titles = array();
	if ( ! isset( $titles[ $post_id ] ) ) {
		$post               = get_post( $post_id );
		$titles[ $post_id ] = $post ? esc_html( gutenberg_backlinks_untitled_text( $post ) ) : '';
	}
	return '' !== $titles[ $post_id ] ? $titles[ $post_id ] : $title;
}

/**
 * Returns the `backlinks_title` REST field.
 *
 * It's a separate field, not a change to `title`, so the editor's Post Title
 * block can show it inside "Links to this post" loops only, and every other
 * Query Loop keeps showing the real (empty) title.
 *
 * @param array $data Prepared post data.
 * @return string|null
 */
function gutenberg_backlinks_rest_title_field( $data ) {
	$post = get_post( $data['id'] );
	if ( ! $post || '' !== trim( $post->post_title ) || ! gutenberg_backlinks_can_show_text( $post ) ) {
		return null;
	}
	return esc_html( gutenberg_backlinks_untitled_text( $post ) );
}

/**
 * Whether the current visitor may read a post's text: it isn't behind a
 * password, and it's public or they can read it.
 *
 * @param WP_Post $post The post.
 * @return bool
 */
function gutenberg_backlinks_can_show_text( $post ) {
	if ( post_password_required( $post ) ) {
		return false;
	}
	return is_post_publicly_viewable( $post ) || current_user_can( 'read_post', $post->ID );
}

/**
 * Returns the stand-in title for an untitled post, as plain text.
 *
 * Callers escape it for their context. A password-protected post's text is
 * never used; it gets the date form instead.
 *
 * @param WP_Post $post The post.
 * @return string
 */
function gutenberg_backlinks_untitled_text( $post ) {
	$text = gutenberg_backlinks_can_show_text( $post ) ? trim( wp_strip_all_tags( excerpt_remove_blocks( strip_shortcodes( $post->post_content ) ) ) ) : '';
	if ( '' !== $text ) {
		/* translators: Ending for an untitled post's opening words when they're cut short. */
		return wp_trim_words( $text, 6, _x( '…', 'untitled post opening words', 'gutenberg' ) );
	}

	/* translators: %s: The post's date. */
	return sprintf( __( 'Note from %s', 'gutenberg' ), get_the_date( '', $post ) );
}

/**
 * Removes the stand-in title filter once the outermost "Links to this post"
 * Query Loop has rendered.
 *
 * @param string $content      The rendered block.
 * @param array  $parsed_block The block that rendered.
 * @return string
 */
function gutenberg_backlinks_stop_title_fallback( $content, $parsed_block ) {
	global $gutenberg_backlinks_open_loops;

	if ( $gutenberg_backlinks_open_loops > 0 && gutenberg_backlinks_query_links_to_current( isset( $parsed_block['attrs']['query'] ) ? $parsed_block['attrs']['query'] : array() ) ) {
		--$gutenberg_backlinks_open_loops;
		if ( 0 === $gutenberg_backlinks_open_loops ) {
			remove_filter( 'the_title', 'gutenberg_backlinks_untitled_fallback', 10 );
		}
	}
	return $content;
}
add_filter( 'render_block_core/query', 'gutenberg_backlinks_stop_title_fallback', 10, 2 );
