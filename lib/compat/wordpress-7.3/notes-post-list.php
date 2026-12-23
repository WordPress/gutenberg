<?php
/**
 * Unseen notes indicator on the posts list screen.
 *
 * Activity is unseen when someone else adds a note or reply to an unresolved
 * thread after the user's `notesLastSeen` timestamp for the post.
 *
 * @see https://github.com/WordPress/gutenberg/issues/81948
 *
 * @package gutenberg
 */

/**
 * Returns when a user last looked at the notes of each post.
 *
 * Reads the untrusted `notesLastSeen` preference, dropping malformed entries.
 *
 * @param int $user_id User ID.
 * @return array<int, string> `date_gmt` values in the `Y-m-d\TH:i:s` format, keyed by post ID.
 */
function gutenberg_get_notes_last_seen( $user_id ) {
	global $wpdb;

	$preferences = get_user_meta( $user_id, $wpdb->get_blog_prefix() . 'persisted_preferences', true );
	$last_seen   = $preferences['core']['notesLastSeen'] ?? null;
	if ( ! is_array( $last_seen ) ) {
		return array();
	}

	$sanitized = array();
	foreach ( $last_seen as $post_id => $date_gmt ) {
		if (
			is_numeric( $post_id ) &&
			(int) $post_id > 0 &&
			is_string( $date_gmt ) &&
			preg_match( '/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/', $date_gmt )
		) {
			$sanitized[ (int) $post_id ] = $date_gmt;
		}
	}

	return $sanitized;
}

/**
 * Lists the posts whose notes carry activity a user has not seen yet.
 *
 * Leaves out posts the user cannot edit, since they cannot read their notes.
 *
 * @param int[] $post_ids Post IDs to check.
 * @param int   $user_id  User the activity is unseen by.
 * @return int[] IDs of the posts with unseen note activity.
 */
function gutenberg_get_posts_with_unseen_notes( $post_ids, $user_id ) {
	$post_ids = array_values( array_unique( array_filter( array_map( 'intval', (array) $post_ids ) ) ) );
	$user_id  = (int) $user_id;
	if ( ! $post_ids || ! $user_id ) {
		return array();
	}

	// The default 'all' status leaves out trashed and spam notes.
	$notes = get_comments(
		array(
			'post__in'                  => $post_ids,
			'type'                      => 'note',
			'no_found_rows'             => true,
			'update_comment_meta_cache' => false,
			'update_comment_post_cache' => false,
		)
	);
	if ( ! $notes ) {
		return array();
	}

	// Unresolved threads are top-level notes with the "hold" status ('0').
	$open_threads = array();
	foreach ( $notes as $note ) {
		if ( 0 === (int) $note->comment_parent && '0' === $note->comment_approved ) {
			$open_threads[ (int) $note->comment_ID ] = true;
		}
	}

	$last_seen = gutenberg_get_notes_last_seen( $user_id );
	$unseen    = array();
	foreach ( $notes as $note ) {
		$post_id   = (int) $note->comment_post_ID;
		$thread_id = (int) $note->comment_parent ? (int) $note->comment_parent : (int) $note->comment_ID;
		if (
			isset( $unseen[ $post_id ] ) ||
			! isset( $open_threads[ $thread_id ] ) ||
			(int) $note->user_id === $user_id
		) {
			continue;
		}
		// Same fixed-width format, so string comparison is chronological.
		$date_gmt = str_replace( ' ', 'T', $note->comment_date_gmt );
		if ( isset( $last_seen[ $post_id ] ) && $date_gmt <= $last_seen[ $post_id ] ) {
			continue;
		}
		$unseen[ $post_id ] = true;
	}

	return array_values(
		array_filter(
			array_keys( $unseen ),
			static function ( $post_id ) use ( $user_id ) {
				return user_can( $user_id, 'edit_post', $post_id );
			}
		)
	);
}

/**
 * Returns the markup of the unseen notes indicator for a post.
 *
 * @param WP_Post $post Post with unseen note activity.
 * @return string Indicator markup.
 */
function gutenberg_get_unseen_notes_indicator_html( $post ) {
	$edit_link = get_edit_post_link( $post->ID, 'url' );
	if ( ! $edit_link ) {
		return '';
	}

	return sprintf(
		'<a class="wp-note-unseen-indicator" href="%1$s"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" focusable="false"><path d="M18 5.5H6C5.30964 5.5 4.75 6.05964 4.75 6.75V16V18.4096C4.75 18.8725 5.32471 19.0869 5.62784 18.7371L8 16H18C18.6904 16 19.25 15.4404 19.25 14.75V6.75C19.25 6.05964 18.6904 5.5 18 5.5Z" /></svg><span class="screen-reader-text">%2$s</span></a>',
		esc_url( add_query_arg( 'notes', 'open', $edit_link ) ),
		sprintf(
			/* translators: %s: Post title. */
			esc_html__( 'New note activity on “%s”', 'gutenberg' ),
			// Already escaped.
			_draft_or_post_title( $post )
		)
	);
}

/**
 * Appends the unseen notes indicator after a post's title and post states.
 *
 * Looks up the whole screen's posts on the first row to avoid a query per row.
 *
 * @param string  $post_states_html HTML of the post states.
 * @param array   $post_states      Post state labels, keyed by slug.
 * @param WP_Post $post             Post the states belong to.
 * @return string HTML of the post states, followed by the indicator when the post has unseen notes.
 */
function gutenberg_add_unseen_notes_indicator_to_post_states( $post_states_html, $post_states, $post ) {
	global $wp_query;
	static $cache_key = null;
	static $unseen    = array();

	if ( ! $post instanceof WP_Post || 'trash' === $post->post_status ) {
		return $post_states_html;
	}

	// Hierarchical post types query partial posts, so only rely on the IDs.
	$post_ids = $wp_query instanceof WP_Query && $wp_query->posts ? array_map( 'intval', wp_list_pluck( $wp_query->posts, 'ID' ) ) : array();
	if ( ! in_array( $post->ID, $post_ids, true ) ) {
		$post_ids[] = $post->ID;
	}
	$user_id = get_current_user_id();
	$key     = $user_id . ':' . implode( ',', $post_ids );
	if ( $key !== $cache_key ) {
		$cache_key = $key;
		$unseen    = array_flip( gutenberg_get_posts_with_unseen_notes( $post_ids, $user_id ) );
	}

	if ( ! isset( $unseen[ $post->ID ] ) || ! use_block_editor_for_post( $post ) ) {
		return $post_states_html;
	}

	return $post_states_html . gutenberg_get_unseen_notes_indicator_html( $post );
}

/**
 * Adds the styles of the unseen notes indicator to the list table styles.
 */
function gutenberg_add_unseen_notes_indicator_styles() {
	wp_add_inline_style(
		'list-tables',
		'.wp-note-unseen-indicator {
			position: relative;
			display: inline-flex;
			margin-inline-start: 4px;
			vertical-align: middle;
		}
		.wp-note-unseen-indicator::after {
			content: "";
			position: absolute;
			top: 0;
			inset-inline-end: -1px;
			width: 8px;
			height: 8px;
			border-radius: 50%;
			box-shadow: 0 0 0 2px #fff;
			background: var(--wp-admin-theme-color, #3858e9);
		}
		@media (forced-colors: active) {
			.wp-note-unseen-indicator::after {
				forced-color-adjust: none;
				background: Highlight;
				box-shadow: 0 0 0 2px Canvas;
			}
		}'
	);
}

/**
 * Sets up the unseen notes indicator for post types that support notes.
 *
 * Mirrors `WP_REST_Comments_Controller::check_post_type_supports_notes()`, as
 * `post_type_supports()` cannot check `editor` support arguments.
 */
function gutenberg_setup_unseen_notes_indicator() {
	$screen   = get_current_screen();
	$supports = $screen && $screen->post_type ? get_all_post_type_supports( $screen->post_type ) : array();
	if ( ! isset( $supports['editor'] ) || ! is_array( $supports['editor'] ) ) {
		return;
	}

	foreach ( $supports['editor'] as $args ) {
		if ( is_array( $args ) && ! empty( $args['notes'] ) ) {
			add_filter( 'post_states_html', 'gutenberg_add_unseen_notes_indicator_to_post_states', 10, 3 );
			add_action( 'admin_enqueue_scripts', 'gutenberg_add_unseen_notes_indicator_styles' );
			return;
		}
	}
}
add_action( 'load-edit.php', 'gutenberg_setup_unseen_notes_indicator' );
