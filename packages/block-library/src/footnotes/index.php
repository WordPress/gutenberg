<?php
/**
 * Server-side rendering of the `core/footnotes` block.
 *
 * @package WordPress
 */

/**
 * Renders the `core/footnotes` block on the server.
 *
 * @since 6.3.0
 * @since 7.3.0 Omits the footnotes of blocks that are omitted from the published content.
 *
 * @param array    $attributes Block attributes.
 * @param string   $content    Block default content.
 * @param WP_Block $block      Block instance.
 *
 * @return string Returns the HTML representing the footnotes.
 */
function render_block_core_footnotes( $attributes, $content, $block ) {
	// Bail out early if the post ID is not set for some reason.
	if ( empty( $block->context['postId'] ) ) {
		return '';
	}

	if ( post_password_required( $block->context['postId'] ) ) {
		return '';
	}

	$footnotes = get_post_meta( $block->context['postId'], 'footnotes', true );

	if ( ! $footnotes ) {
		return '';
	}

	$footnotes = json_decode( $footnotes, true );

	if ( ! is_array( $footnotes ) || count( $footnotes ) === 0 ) {
		return '';
	}

	$wrapper_attributes  = get_block_wrapper_attributes();
	$footnote_index      = 1;
	$omitted_ids         = block_core_footnotes_get_omitted_ids( $block->context['postId'] );
	$has_skipped_numbers = false;

	$block_content = '';

	foreach ( $footnotes as $footnote ) {
		// The meta is a string that something else may have written, so an
		// item can be something other than a footnote. Skip it.
		if ( ! is_array( $footnote ) || ! is_string( $footnote['id'] ?? null ) || '' === $footnote['id'] ) {
			continue;
		}

		// The marker is not on the page, so the footnote is not either. The
		// saved markers keep its number, so the next items keep theirs too.
		if ( isset( $omitted_ids[ $footnote['id'] ] ) ) {
			++$footnote_index;
			$has_skipped_numbers = true;
			continue;
		}

		$footnote_content = isset( $footnote['content'] ) && is_string( $footnote['content'] ) ? $footnote['content'] : '';

		// Translators: %d: Integer representing the number of return links on the page.
		$aria_label     = sprintf( __( 'Jump to footnote reference %1$d' ), $footnote_index );
		$block_content .= sprintf(
			'<li id="%1$s"%2$s>%3$s <a href="#%1$s-link" aria-label="%4$s">↩︎</a></li>',
			esc_attr( $footnote['id'] ),
			$has_skipped_numbers ? sprintf( ' value="%d"', $footnote_index ) : '',
			wp_kses_post( $footnote_content ),
			esc_attr( $aria_label )
		);
		++$footnote_index;
	}

	if ( '' === $block_content ) {
		return '';
	}

	return sprintf(
		'<ol %1$s>%2$s</ol>',
		$wrapper_attributes,
		$block_content
	);
}

/**
 * Returns the IDs of the footnotes whose markers are all in blocks omitted
 * from the published content.
 *
 * A footnote whose marker isn't in the content at all is not included, so
 * footnotes meta that is out of sync with the content still renders as before.
 *
 * @since 7.3.0
 *
 * @param int $post_id The post ID.
 * @return array<string, true> The omitted footnote IDs, as keys.
 */
function block_core_footnotes_get_omitted_ids( $post_id ) {
	// A preview renders the autosave's content into the global post, while
	// loading the post by ID returns the saved content.
	$post = get_post();
	if ( ! $post || $post->ID !== (int) $post_id ) {
		$post = get_post( $post_id );
	}
	$content = get_post_field( 'post_content', $post, 'raw' );

	if ( ! is_string( $content ) || ! str_contains( $content, 'data-fn' ) ) {
		return array();
	}

	$visible_ids = array();
	$omitted_ids = array();
	$stack       = array();

	foreach ( parse_blocks( $content ) as $parsed_block ) {
		$stack[] = array( $parsed_block, false );
	}

	while ( $stack ) {
		list( $parsed_block, $is_in_omitted_block ) = array_pop( $stack );

		// Matches `render_block` in the block visibility support, which omits a
		// registered block whether or not its type still supports visibility,
		// and leaves the HTML of an unregistered block in place.
		$is_omitted = $is_in_omitted_block || (
			false === ( $parsed_block['attrs']['metadata']['blockVisibility'] ?? null ) &&
			is_string( $parsed_block['blockName'] ) &&
			WP_Block_Type_Registry::get_instance()->is_registered( $parsed_block['blockName'] )
		);

		// A block's own HTML doesn't include its inner blocks.
		$processor = new WP_HTML_Tag_Processor( $parsed_block['innerHTML'] ?? '' );
		while ( $processor->next_tag() ) {
			$footnote_id = $processor->get_attribute( 'data-fn' );
			if ( is_string( $footnote_id ) && '' !== $footnote_id ) {
				if ( $is_omitted ) {
					$omitted_ids[ $footnote_id ] = true;
				} else {
					$visible_ids[ $footnote_id ] = true;
				}
			}
		}

		foreach ( $parsed_block['innerBlocks'] ?? array() as $inner_block ) {
			$stack[] = array( $inner_block, $is_omitted );
		}
	}

	return array_diff_key( $omitted_ids, $visible_ids );
}

/**
 * Registers the `core/footnotes` block on the server.
 *
 * @since 6.3.0
 */
function register_block_core_footnotes() {
	register_block_type_from_metadata(
		__DIR__ . '/footnotes',
		array(
			'render_callback' => 'render_block_core_footnotes',
		)
	);
}
add_action( 'init', 'register_block_core_footnotes' );


/**
 * Registers the footnotes meta field required for footnotes to work.
 *
 * @since 6.5.0
 */
function register_block_core_footnotes_post_meta() {
	$post_types = get_post_types( array( 'show_in_rest' => true ) );
	foreach ( $post_types as $post_type ) {
		// Only register the meta field if the post type supports the editor, custom fields, and revisions.
		if (
			post_type_supports( $post_type, 'editor' ) &&
			post_type_supports( $post_type, 'custom-fields' ) &&
			post_type_supports( $post_type, 'revisions' )
		) {
			register_post_meta(
				$post_type,
				'footnotes',
				array(
					'show_in_rest'      => true,
					'single'            => true,
					'type'              => 'string',
					'revisions_enabled' => true,
				)
			);
		}
	}
}

/*
 * Most post types are registered at priority 10, so use priority 20 here in
 * order to catch them.
*/
add_action( 'init', 'register_block_core_footnotes_post_meta', 20 );

/**
 * Adds the footnotes field to the revisions display.
 *
 * @since 6.3.0
 *
 * @param array $fields The revision fields.
 * @return array The revision fields.
 */
function wp_add_footnotes_to_revision( $fields ) {
	$fields['footnotes'] = __( 'Footnotes' );
	return $fields;
}
add_filter( '_wp_post_revision_fields', 'wp_add_footnotes_to_revision' );

/**
 * Gets the footnotes field from the revision for the revisions screen.
 *
 * @since 6.3.0
 *
 * @param string $revision_field The field value, but $revision->$field
 *                               (footnotes) does not exist.
 * @param string $field          The field name, in this case "footnotes".
 * @param object $revision       The revision object to compare against.
 * @return string The field value.
 */
function wp_get_footnotes_from_revision( $revision_field, $field, $revision ) {
	return get_metadata( 'post', $revision->ID, $field, true );
}
add_filter( '_wp_post_revision_field_footnotes', 'wp_get_footnotes_from_revision', 10, 3 );
