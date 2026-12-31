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

	$wrapper_attributes = get_block_wrapper_attributes();
	$footnote_index     = 1;

	$block_content = '';

	foreach ( $footnotes as $footnote ) {
		// The meta is a string that something else may have written, so an
		// item can be something other than a footnote. Skip it.
		if ( ! is_array( $footnote ) || ! is_string( $footnote['id'] ?? null ) || '' === $footnote['id'] ) {
			continue;
		}

		$footnote_content = isset( $footnote['content'] ) && is_string( $footnote['content'] ) ? $footnote['content'] : '';

		// Translators: %d: Integer representing the number of return links on the page.
		$aria_label     = sprintf( __( 'Jump to footnote reference %1$d' ), $footnote_index );
		$block_content .= sprintf(
			'<li id="%1$s">%2$s <a href="#%1$s-link" aria-label="%3$s">↩︎</a></li>',
			esc_attr( $footnote['id'] ),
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
 * Links footnote references and return links across pages of a post.
 *
 * @since 7.3.0
 *
 * @param string $content Rendered post content for the current page.
 * @return string Post content with cross-page footnote links.
 */
function block_core_footnotes_link_pages( $content ) {
	global $multipage, $page, $pages;

	if ( ! $multipage || ! get_post() || ! is_array( $pages ) ) {
		return $content;
	}

	$current_page = (int) $page;
	if ( ! isset( $pages[ $current_page - 1 ] ) ) {
		return $content;
	}

	// The Footnotes block can be moved to any page of the post.
	$notes_page = 0;
	foreach ( $pages as $index => $part ) {
		if ( has_block( 'core/footnotes', $part ) ) {
			$notes_page = $index + 1;
			break;
		}
	}
	if ( ! $notes_page ) {
		return $content;
	}

	// Only the page containing the notes needs to find references on other pages.
	$reference_pages = $current_page === $notes_page ? $pages : array( $current_page - 1 => $pages[ $current_page - 1 ] );
	$targets         = array();
	foreach ( $reference_pages as $index => $part ) {
		if ( $index + 1 === $notes_page || ! str_contains( $part, 'data-fn' ) ) {
			continue;
		}

		$references = new WP_HTML_Tag_Processor( $part );
		while ( $references->next_tag( 'SUP' ) ) {
			$id = $references->get_attribute( 'data-fn' );
			if ( ! is_string( $id ) || '' === $id ) {
				continue;
			}

			if ( $current_page === $notes_page ) {
				$targets[ "#$id-link" ] = $index + 1;
			} else {
				$targets[ "#$id" ] = $notes_page;
			}
		}
	}

	if ( ! $targets ) {
		return $content;
	}

	$urls  = array();
	$links = new WP_HTML_Tag_Processor( $content );
	while ( $links->next_tag( 'A' ) ) {
		$href = $links->get_attribute( 'href' );
		if ( ! isset( $targets[ $href ] ) ) {
			continue;
		}

		$target = $targets[ $href ];
		if ( ! isset( $urls[ $target ] ) ) {
			// Use the same permalink and preview handling as wp_link_pages().
			$link = new WP_HTML_Tag_Processor( _wp_link_page( $target ) );
			if ( ! $link->next_tag( 'A' ) ) {
				continue;
			}
			$urls[ $target ] = $link->get_attribute( 'href' );
		}
		$links->set_attribute( 'href', $urls[ $target ] . $href );
	}
	return $links->get_updated_html();
}
add_filter( 'the_content', 'block_core_footnotes_link_pages', 12 );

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
