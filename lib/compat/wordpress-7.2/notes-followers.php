<?php
/**
 * Per-thread follower subscriptions and notifications for notes.
 *
 * Builds on the mention notifications in notes-mentions.php: people who
 * participate in a note thread (starting it, replying to it, or being
 * mentioned in it) are subscribed as "followers" of the thread and emailed
 * about later replies, even when those replies don't mention them.
 *
 * Subscription bookkeeping is deliberately separate from notification
 * sending: follower records are maintained even while the `wp_notes_notify`
 * option is off, so enabling notifications later works for existing threads.
 * Every notification email carries a tokenized unfollow link, handled via
 * admin-post.php, so recipients can opt out of a thread without a UI.
 *
 * @package gutenberg
 * @since   7.2.0
 */

if ( ! function_exists( 'gutenberg_get_note_thread_root_id' ) ) {
	/**
	 * Returns the top-level note ID for a thread.
	 *
	 * Notes are a single level deep: a top-level note (`comment_parent` of 0)
	 * with replies hanging directly off it. Follower records are keyed by that
	 * top-level note so a subscription covers the whole thread.
	 *
	 * @since 7.2.0
	 *
	 * @param WP_Comment $comment A note comment.
	 * @return int The top-level note ID for the thread.
	 */
	function gutenberg_get_note_thread_root_id( WP_Comment $comment ): int {
		$parent = (int) $comment->comment_parent;
		return $parent > 0 ? $parent : (int) $comment->comment_ID;
	}
}

if ( ! function_exists( 'gutenberg_get_note_status_event' ) ) {
	/**
	 * Returns the thread event a note records, if it records one.
	 *
	 * Resolving or reopening a thread posts a child note carrying a
	 * `_wp_note_status` meta value of `resolved` or `reopen` (see the `onEdit`
	 * handler in packages/editor/src/components/collab-sidebar/hooks.js). Those
	 * notes are bookkeeping rather than conversation - the resolve one has no
	 * content at all - so notification handlers treat them as thread events
	 * instead of replies.
	 *
	 * `rest_insert_comment` fires before WP_REST_Comments_Controller saves the
	 * meta, so the request is consulted first and the stored meta only as a
	 * fallback. That way the answer is the same whichever of the two REST
	 * comment hooks the caller runs on.
	 *
	 * @since 7.2.0
	 *
	 * @param WP_Comment $comment The note.
	 * @param mixed      $request The REST request, when the caller has one.
	 * @return string|null 'resolved' or 'reopen', or null for a regular note.
	 * @phpstan-return 'resolved'|'reopen'|null
	 */
	function gutenberg_get_note_status_event( WP_Comment $comment, $request = null ): ?string {
		$event = null;

		if ( $request instanceof WP_REST_Request ) {
			$meta = $request['meta'];
			if ( is_array( $meta ) && isset( $meta['_wp_note_status'] ) ) {
				$event = $meta['_wp_note_status'];
			}
		}

		if ( null === $event ) {
			$event = get_comment_meta( $comment->comment_ID, '_wp_note_status', true );
		}

		return in_array( $event, array( 'resolved', 'reopen' ), true ) ? $event : null;
	}
}

if ( ! function_exists( 'gutenberg_get_note_post' ) ) {
	/**
	 * Returns the post a note belongs to.
	 *
	 * @since 7.2.0
	 *
	 * @param WP_Comment $comment The note.
	 * @return WP_Post|null The post, or null when the note has none.
	 */
	function gutenberg_get_note_post( WP_Comment $comment ): ?WP_Post {
		// get_post( 0 ) falls back to the global post.
		$post_id = (int) $comment->comment_post_ID;
		return $post_id > 0 ? get_post( $post_id ) : null;
	}
}

if ( ! function_exists( 'gutenberg_remember_note_previous_content' ) ) {
	/**
	 * Records a note's content from before an update.
	 *
	 * Lets the `rest_insert_comment` update handlers tell which mentions an
	 * edit added. Hooked on `wp_update_comment_data`, which passes the stored
	 * comment before the update is written.
	 *
	 * @since 7.2.0
	 *
	 * @param mixed $data    The data about to be saved; returned unchanged.
	 * @param mixed $comment The stored comment, as an array.
	 * @return mixed The unchanged data.
	 */
	function gutenberg_remember_note_previous_content( $data, $comment = null ) {
		if (
			is_array( $comment ) &&
			isset( $comment['comment_ID'], $comment['comment_type'], $comment['comment_content'] ) &&
			'note' === $comment['comment_type'] &&
			is_numeric( $comment['comment_ID'] ) &&
			is_string( $comment['comment_content'] )
		) {
			// wp_update_comment() passes the stored comment slashed.
			Gutenberg_Notes_Notification_State::$previous_contents[ (int) $comment['comment_ID'] ] = wp_unslash( $comment['comment_content'] );
		}

		return $data;
	}
	add_filter( 'wp_update_comment_data', 'gutenberg_remember_note_previous_content', 10, 2 );
}

if ( ! function_exists( 'gutenberg_get_note_mentions_added_by_update' ) ) {
	/**
	 * Returns the user IDs an update newly mentions in a note.
	 *
	 * Compares against the content recorded by
	 * gutenberg_remember_note_previous_content(). When none was recorded the
	 * update did not change the content, so nobody is newly mentioned.
	 *
	 * @since 7.2.0
	 *
	 * @param WP_Comment $comment The updated note.
	 * @return list<int> Newly mentioned user IDs.
	 * @phpstan-return list<positive-int>
	 */
	function gutenberg_get_note_mentions_added_by_update( WP_Comment $comment ): array {
		$previous = Gutenberg_Notes_Notification_State::$previous_contents[ (int) $comment->comment_ID ] ?? null;
		if ( ! is_string( $previous ) ) {
			return array();
		}

		return array_values(
			array_diff(
				gutenberg_get_note_mentioned_user_ids( $comment->comment_content ),
				gutenberg_get_note_mentioned_user_ids( $previous )
			)
		);
	}
}

if ( ! function_exists( 'gutenberg_filter_note_post_author_email' ) ) {
	/**
	 * Turns off core's post-author email for notes that sent a mention instead.
	 *
	 * Hooked on `notify_post_author`. Notes are added to the list by
	 * gutenberg_route_post_author_mention_notification().
	 *
	 * @since 7.2.0
	 *
	 * @param mixed $maybe_notify Whether to notify the post author.
	 * @param mixed $comment_id   The comment ID.
	 * @return mixed False for a routed note, otherwise the unchanged value.
	 */
	function gutenberg_filter_note_post_author_email( $maybe_notify, $comment_id = 0 ) {
		if ( is_numeric( $comment_id ) && isset( Gutenberg_Notes_Notification_State::$routed_to_post_author[ (int) $comment_id ] ) ) {
			return false;
		}
		return $maybe_notify;
	}
	add_filter( 'notify_post_author', 'gutenberg_filter_note_post_author_email', 10, 2 );
}

if ( ! function_exists( 'gutenberg_get_note_followers' ) ) {
	/**
	 * Returns the user IDs following a note thread.
	 *
	 * Followers are stored as one meta row per user so that concurrent
	 * replies can subscribe users independently, without the lost updates a
	 * read-modify-write of a single array value would allow.
	 *
	 * @param int $root_id Top-level note ID.
	 * @return list<int> Follower user IDs.
	 * @phpstan-param int|decimal-int-string $root_id
	 * @phpstan-return list<positive-int>
	 */
	function gutenberg_get_note_followers( $root_id ): array {
		$root_id   = (int) $root_id;
		$followers = get_comment_meta( $root_id, '_wp_note_followers' );
		if ( ! is_array( $followers ) ) {
			return array();
		}

		$followers = array_filter(
			array_map(
				fn ( $user_id ) => is_numeric( $user_id ) ? (int) $user_id : 0,
				$followers
			),
			fn ( $user_id ) => $user_id > 0,
		);

		return array_values( array_unique( $followers, SORT_NUMERIC ) );
	}
}

if ( ! function_exists( 'gutenberg_add_note_followers' ) ) {
	/**
	 * Adds user IDs to a note thread's follower list.
	 *
	 * @param int   $root_id  Top-level note ID.
	 * @param int[] $user_ids User IDs to subscribe to the thread.
	 * @return list<int> The updated follower list.
	 * @phpstan-param int|decimal-int-string $root_id
	 * @phpstan-param array<int|decimal-int-string> $user_ids
	 * @phpstan-return list<positive-int>
	 */
	function gutenberg_add_note_followers( $root_id, array $user_ids ): array {
		$root_id   = (int) $root_id;
		$followers = gutenberg_get_note_followers( $root_id );

		foreach ( $user_ids as $user_id ) {
			$user_id = (int) $user_id;
			if ( $user_id > 0 && ! in_array( $user_id, $followers, true ) ) {
				add_comment_meta( $root_id, '_wp_note_followers', $user_id );
				$followers[] = $user_id;
			}
		}

		return $followers;
	}
}

if ( ! function_exists( 'gutenberg_remove_note_followers' ) ) {
	/**
	 * Removes user IDs from a note thread's follower list.
	 *
	 * Lets a user unfollow a thread. The follower meta is removed with the
	 * rest of the thread's comment meta when the thread is permanently
	 * deleted, so this only needs to handle explicit unsubscribes.
	 *
	 * @param int|decimal-int-string        $root_id  Top-level note ID.
	 * @param array<int|decimal-int-string> $user_ids User IDs to unsubscribe from the thread.
	 * @return list<int> The updated follower list.
	 * @phpstan-return list<positive-int>
	 */
	function gutenberg_remove_note_followers( $root_id, array $user_ids ): array {
		$root_id = (int) $root_id;
		if ( $root_id <= 0 ) {
			return array();
		}

		foreach ( $user_ids as $user_id ) {
			$user_id = (int) $user_id;
			if ( $user_id > 0 ) {
				delete_comment_meta( $root_id, '_wp_note_followers', $user_id );
			}
		}

		return gutenberg_get_note_followers( $root_id );
	}
}

if ( ! function_exists( 'gutenberg_register_note_followers_meta' ) ) {
	/**
	 * Registers the note followers meta so it is available through the REST API.
	 *
	 * The list is readable wherever the note itself is readable (core's
	 * comments controller exposes a note to its author and to users who can
	 * edit it) and editable by users who can edit the note.
	 *
	 * Note that writing the registered meta through the REST API replaces the
	 * whole list, which reintroduces the read-modify-write race the per-row
	 * storage exists to avoid. Interfaces managing a single user's
	 * subscription should use gutenberg_add_note_followers() /
	 * gutenberg_remove_note_followers() (or the tokenized unfollow endpoint)
	 * rather than writing the full list.
	 */
	function gutenberg_register_note_followers_meta(): void {
		register_meta(
			'comment',
			'_wp_note_followers',
			array(
				'type'          => 'integer',
				'description'   => __( 'User IDs following the note thread.', 'gutenberg' ),
				'single'        => false,
				'show_in_rest'  => array(
					'schema' => array(
						'type'    => 'integer',
						'minimum' => 1,
					),
				),
				'auth_callback' => static fn ( $allowed, $meta_key, $object_id ) => current_user_can( 'edit_comment', $object_id ),
			)
		);
	}
	add_action( 'init', 'gutenberg_register_note_followers_meta' );
}

if ( ! function_exists( 'gutenberg_get_note_unfollow_token' ) ) {
	/**
	 * Builds the token authorizing an email unfollow link.
	 *
	 * The token is an HMAC of the thread and user (keyed with the site's auth
	 * salts via wp_hash()), so it cannot be guessed but does not expire the
	 * way a nonce would; unsubscribe links in old emails keep working.
	 *
	 * @param int $root_id Top-level note ID.
	 * @param int $user_id Follower user ID.
	 * @return string The unfollow token.
	 */
	function gutenberg_get_note_unfollow_token( int $root_id, int $user_id ): string {
		return wp_hash( "wp_note_unfollow|{$root_id}|{$user_id}", 'auth' );
	}
}

if ( ! function_exists( 'gutenberg_get_note_unfollow_url' ) ) {
	/**
	 * Builds the unfollow URL included in note notification emails.
	 *
	 * @param int $root_id Top-level note ID.
	 * @param int $user_id Follower user ID.
	 * @return string The unfollow URL.
	 */
	function gutenberg_get_note_unfollow_url( int $root_id, int $user_id ): string {
		return add_query_arg(
			array(
				'action'  => 'wp_note_unfollow',
				'comment' => $root_id,
				'uid'     => $user_id,
				'token'   => gutenberg_get_note_unfollow_token( $root_id, $user_id ),
			),
			admin_url( 'admin-post.php' )
		);
	}
}

if ( ! function_exists( 'gutenberg_handle_note_unfollow' ) ) {
	/**
	 * Handles the tokenized unfollow link from notification emails.
	 *
	 * Registered for both `admin_post_wp_note_unfollow` and its `nopriv`
	 * variant: like a standard email unsubscribe, following the link works
	 * without logging in because the token itself proves the request came
	 * from the notification email.
	 */
	function gutenberg_handle_note_unfollow(): void {
		/*
		 * Opening the link only asks for confirmation; the unfollow happens on
		 * the POST it submits. Mail scanners and link prefetchers follow links
		 * with GET, so a GET must not change anything.
		 */
		$is_post = isset( $_SERVER['REQUEST_METHOD'] ) && 'POST' === $_SERVER['REQUEST_METHOD'];
		$args    = $is_post ? $_POST : $_GET; // phpcs:ignore WordPress.Security.NonceVerification -- The token authorizes the request.

		$root_id = isset( $args['comment'] ) && is_string( $args['comment'] ) ? (int) $args['comment'] : 0;
		$user_id = isset( $args['uid'] ) && is_string( $args['uid'] ) ? (int) $args['uid'] : 0;
		$token   = isset( $args['token'] ) && is_string( $args['token'] ) ? (string) wp_unslash( $args['token'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Compared with hash_equals() only.

		if (
			$root_id <= 0 ||
			$user_id <= 0 ||
			'' === $token ||
			! hash_equals( gutenberg_get_note_unfollow_token( $root_id, $user_id ), $token )
		) {
			wp_die(
				esc_html__( 'This unfollow link is not valid.', 'gutenberg' ),
				esc_html__( 'Unfollow note thread', 'gutenberg' ),
				array( 'response' => 400 )
			);
		}

		if ( ! $is_post ) {
			$form = sprintf(
				'<p>%1$s</p><form method="post" action="%2$s"><input type="hidden" name="action" value="wp_note_unfollow" /><input type="hidden" name="comment" value="%3$d" /><input type="hidden" name="uid" value="%4$d" /><input type="hidden" name="token" value="%5$s" /><p><button type="submit" class="button button-primary">%6$s</button></p></form>',
				esc_html__( 'Stop receiving notifications about new activity on this note thread?', 'gutenberg' ),
				esc_url( admin_url( 'admin-post.php' ) ),
				$root_id,
				$user_id,
				esc_attr( $token ),
				esc_html__( 'Unfollow', 'gutenberg' )
			);

			wp_die(
				$form, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Each part is escaped above.
				esc_html__( 'Unfollow note thread', 'gutenberg' ),
				array( 'response' => 200 )
			);
		}

		gutenberg_remove_note_followers( $root_id, array( $user_id ) );

		wp_die(
			esc_html__( 'You will no longer be notified about new activity on this note thread.', 'gutenberg' ),
			esc_html__( 'Unfollow note thread', 'gutenberg' ),
			array( 'response' => 200 )
		);
	}
	add_action( 'admin_post_wp_note_unfollow', 'gutenberg_handle_note_unfollow' );
	add_action( 'admin_post_nopriv_wp_note_unfollow', 'gutenberg_handle_note_unfollow' );
}

if ( ! function_exists( 'gutenberg_add_note_unfollow_link_to_email' ) ) {
	/**
	 * Appends the unfollow link to mention notification emails.
	 *
	 * Mentioned users are auto-subscribed to the thread (see
	 * gutenberg_maintain_note_followers()), so their mention email must carry
	 * the opt-out for the subscription it implies. Hooked on the
	 * `wp_note_notification_text` filter from notes-mentions.php.
	 *
	 * The post author is left out: core emails them about every note whether
	 * or not they follow the thread, so the link could not deliver what it
	 * promises.
	 *
	 * @param mixed $body    Email body.
	 * @param mixed $user    Recipient.
	 * @param mixed $comment The note.
	 * @return mixed Email body, with the unfollow footer for non-authors.
	 */
	function gutenberg_add_note_unfollow_link_to_email( $body, $user = null, $comment = null ) {
		if ( ! is_string( $body ) || ! $user instanceof WP_User || ! $comment instanceof WP_Comment ) {
			return $body;
		}

		$post = gutenberg_get_note_post( $comment );
		if ( $post && (int) $post->post_author === (int) $user->ID ) {
			return $body;
		}

		$root_id = gutenberg_get_note_thread_root_id( $comment );

		$body .= "\n\n";
		$body .= __( 'You are subscribed to this note thread. To stop receiving notifications about it, follow this link:', 'gutenberg' );
		$body .= "\n" . gutenberg_get_note_unfollow_url( $root_id, (int) $user->ID );

		return $body;
	}
	add_filter( 'wp_note_notification_text', 'gutenberg_add_note_unfollow_link_to_email', 10, 3 );
}

if ( ! function_exists( 'gutenberg_route_post_author_mention_notification' ) ) {
	/**
	 * Sends the post author a mention email instead of core's generic one.
	 *
	 * Core notifies the post author about every new note with a generic "new
	 * note" email (`wp_new_comment_via_rest_notify_postauthor()`), which is
	 * why the mention path skips them. But when the post author is the one
	 * being mentioned, the generic email would swallow the higher-signal
	 * mention: this handler, hooked before core's, sends them the mention
	 * email and suppresses core's generic one for this comment via the same
	 * `notify_post_author` filter core consults.
	 *
	 * Core also emails the post author when a note is updated, so an edit that
	 * newly mentions them is routed the same way.
	 *
	 * @param WP_Comment|null $comment  The note that was just inserted or updated. Null if it was deleted in the meantime.
	 * @param mixed           $request  The REST request (unused).
	 * @param bool            $creating Whether this is a create (true) or update (false).
	 */
	function gutenberg_route_post_author_mention_notification( ?WP_Comment $comment = null, $request = null, bool $creating = true ): void {
		unset( $request );

		if ( ! $comment || 'note' !== $comment->comment_type ) {
			return;
		}

		if ( ! get_option( 'wp_notes_notify', 1 ) ) {
			return;
		}

		$post = gutenberg_get_note_post( $comment );
		if ( ! $post ) {
			return;
		}

		$mentioned = $creating
			? gutenberg_get_note_mentioned_user_ids( $comment->comment_content )
			: gutenberg_get_note_mentions_added_by_update( $comment );

		$post_author_id = (int) $post->post_author;
		if (
			$post_author_id <= 0 ||
			$post_author_id === (int) $comment->user_id ||
			! in_array( $post_author_id, $mentioned, true )
		) {
			return;
		}

		$user = get_userdata( $post_author_id );
		if ( ! $user || empty( $user->user_email ) ) {
			return;
		}

		if ( ! user_can( $post_author_id, 'edit_comment', $comment->comment_ID ) ) {
			return;
		}

		gutenberg_send_note_notification( $user, $comment, $post, 'post_author_mention' );

		// Read by gutenberg_filter_note_post_author_email().
		Gutenberg_Notes_Notification_State::$routed_to_post_author[ (int) $comment->comment_ID ] = true;
	}
	add_action( 'rest_insert_comment', 'gutenberg_route_post_author_mention_notification', 9, 3 );
}

if ( ! function_exists( 'gutenberg_notify_note_followers' ) ) {
	/**
	 * Notifies a thread's existing followers about a new note in it.
	 *
	 * Runs after the mention notifications: followers minus the users this
	 * note mentions (they just received the mention email), minus the note's
	 * own author, minus the post author when core is already emailing them
	 * about this note.
	 *
	 * @param WP_Comment|null $comment  The note that was just inserted. Null if it was deleted in the meantime.
	 * @param mixed           $request  The REST request, used to recognize system notes.
	 * @param bool            $creating Whether this is a create (true) or update (false).
	 */
	function gutenberg_notify_note_followers( ?WP_Comment $comment = null, $request = null, bool $creating = true ): void {
		if ( ! $creating || ! $comment || 'note' !== $comment->comment_type ) {
			return;
		}

		if ( ! get_option( 'wp_notes_notify', 1 ) ) {
			return;
		}

		/*
		 * Resolving or reopening a thread posts a system note. That is a thread
		 * event rather than a reply, and announcing it as "added a note" would
		 * mail followers a body with nothing in it, since resolve notes have no
		 * content. Whoever announces thread events owns this case.
		 */
		if ( null !== gutenberg_get_note_status_event( $comment, $request ) ) {
			return;
		}

		$root_id   = gutenberg_get_note_thread_root_id( $comment );
		$followers = gutenberg_get_note_followers( $root_id );
		$mentioned = gutenberg_get_note_mentioned_user_ids( $comment->comment_content );

		$author_id      = (int) $comment->user_id;
		$post           = gutenberg_get_note_post( $comment );
		$post_author_id = $post ? (int) $post->post_author : 0;

		/*
		 * Whether core is sending the post author its own email about this
		 * note; mirrors the option + filter checks in
		 * wp_new_comment_notify_postauthor() so suppressing one path cannot
		 * silently strand the other.
		 */
		/** This filter is documented in wp-includes/comment.php */
		$core_notifies_post_author = (bool) apply_filters(
			'notify_post_author',
			(bool) get_option( 'wp_notes_notify', 1 ),
			$comment->comment_ID
		);

		/**
		 * Filters the user IDs notified about a new note in a thread they follow.
		 *
		 * @since 7.2.0
		 *
		 * @param int[]      $follower_ids Candidate follower user IDs.
		 * @param WP_Comment $comment      The note that was inserted.
		 * @param int        $root_id      The thread's top-level note ID.
		 */
		$follower_ids = apply_filters( 'wp_note_follower_notification_recipients', $followers, $comment, $root_id );

		foreach ( $follower_ids as $user_id ) {
			$user_id = (int) $user_id;

			if ( $user_id === $author_id ) {
				continue;
			}

			// The mention email already covered them.
			if ( in_array( $user_id, $mentioned, true ) ) {
				continue;
			}

			if ( $user_id === $post_author_id && $core_notifies_post_author ) {
				continue;
			}

			$user = get_userdata( $user_id );
			if ( ! $user || empty( $user->user_email ) ) {
				continue;
			}

			// Same visibility bar as the mention path: never email note
			// content to a user who cannot read the note.
			if ( ! user_can( $user_id, 'edit_comment', $comment->comment_ID ) ) {
				continue;
			}

			gutenberg_send_note_follower_notification( $user, $comment, $post, $root_id );
		}
	}
	add_action( 'rest_insert_comment', 'gutenberg_notify_note_followers', 11, 3 );
}

if ( ! function_exists( 'gutenberg_notify_new_mentions_on_note_update' ) ) {
	/**
	 * Notifies users newly mentioned by an edit to an existing note.
	 *
	 * Only mentions the edit added are notified, so fixing a typo does not
	 * re-send mentions people already received or reach users who unfollowed.
	 * A newly mentioned post author is handled by
	 * gutenberg_route_post_author_mention_notification().
	 *
	 * @param WP_Comment|null $comment  The note that was just updated. Null if it was deleted in the meantime.
	 * @param mixed           $request  The REST request (unused).
	 * @param bool            $creating Whether this is a create (true) or update (false).
	 */
	function gutenberg_notify_new_mentions_on_note_update( ?WP_Comment $comment = null, $request = null, bool $creating = true ): void {
		unset( $request );

		if ( $creating || ! $comment || 'note' !== $comment->comment_type ) {
			return;
		}

		if ( ! get_option( 'wp_notes_notify', 1 ) ) {
			return;
		}

		$new_mentioned = gutenberg_get_note_mentions_added_by_update( $comment );
		if ( array() === $new_mentioned ) {
			return;
		}

		$author_id      = (int) $comment->user_id;
		$post           = gutenberg_get_note_post( $comment );
		$post_author_id = $post ? (int) $post->post_author : 0;

		foreach ( $new_mentioned as $user_id ) {
			$user_id = (int) $user_id;

			if ( $user_id === $author_id || $user_id === $post_author_id ) {
				continue;
			}

			$user = get_userdata( $user_id );
			if ( ! $user || empty( $user->user_email ) ) {
				continue;
			}

			if ( ! user_can( $user_id, 'edit_comment', $comment->comment_ID ) ) {
				continue;
			}

			gutenberg_send_note_notification( $user, $comment, $post );
		}
	}
	add_action( 'rest_insert_comment', 'gutenberg_notify_new_mentions_on_note_update', 11, 3 );
}

if ( ! function_exists( 'gutenberg_maintain_note_followers' ) ) {
	/**
	 * Keeps a thread's follower list in sync as notes are created and edited.
	 *
	 * The note author and everyone mentioned are subscribed to the thread; an
	 * edit subscribes only the users it newly mentions. Removing
	 * a mention on a later edit intentionally does not unfollow: once pulled
	 * into a thread a user stays subscribed until they explicitly opt out
	 * (via the emailed unfollow link, gutenberg_remove_note_followers(), or
	 * the registered meta).
	 *
	 * Bookkeeping is intentionally NOT gated on the `wp_notes_notify` option:
	 * that option controls whether emails are sent, not who participates in a
	 * thread, and follower lists must stay correct so enabling notifications
	 * later works for existing threads.
	 *
	 * Runs at priority 12, after the notification handlers, so "existing
	 * followers" still means "before this note" while they run.
	 *
	 * @param WP_Comment|null $comment  The note that was just inserted or updated. Null if it was deleted in the meantime.
	 * @param mixed           $request  The REST request (unused).
	 * @param bool            $creating Whether this is a create (true) or update (false).
	 */
	function gutenberg_maintain_note_followers( ?WP_Comment $comment = null, $request = null, bool $creating = true ): void {
		unset( $request );

		if ( ! $comment || 'note' !== $comment->comment_type ) {
			return;
		}

		$root_id = gutenberg_get_note_thread_root_id( $comment );

		if ( $creating ) {
			$new_followers = gutenberg_get_note_mentioned_user_ids( $comment->comment_content );
			$author_id     = (int) $comment->user_id;
			if ( $author_id > 0 ) {
				$new_followers[] = $author_id;
			}
		} else {
			$new_followers = gutenberg_get_note_mentions_added_by_update( $comment );
			// The last handler to need it for this update.
			unset( Gutenberg_Notes_Notification_State::$previous_contents[ (int) $comment->comment_ID ] );
		}

		if ( array() !== $new_followers ) {
			gutenberg_add_note_followers( $root_id, $new_followers );
		}
	}
	add_action( 'rest_insert_comment', 'gutenberg_maintain_note_followers', 12, 3 );
}

if ( ! function_exists( 'gutenberg_send_note_follower_notification' ) ) {
	/**
	 * Sends a single follower notification email.
	 *
	 * @param WP_User      $user    The recipient.
	 * @param WP_Comment   $comment The note that triggered the notification.
	 * @param WP_Post|null $post    The post the note belongs to.
	 * @param int          $root_id The thread's top-level note ID.
	 * @return bool Whether the email was accepted for delivery by wp_mail().
	 */
	function gutenberg_send_note_follower_notification( WP_User $user, WP_Comment $comment, ?WP_Post $post, int $root_id ): bool {
		$switched_locale = switch_to_user_locale( $user->ID );

		$blogname    = wp_specialchars_decode( get_bloginfo( 'name' ), ENT_QUOTES );
		$post_title  = $post ? wp_specialchars_decode( get_the_title( $post ), ENT_QUOTES ) : '';
		$author_name = $comment->comment_author ? $comment->comment_author : __( 'Someone', 'gutenberg' );
		// Strip before decoding, so escaped text such as "&lt;code&gt;" survives.
		$content = wp_specialchars_decode( wp_strip_all_tags( $comment->comment_content ) );

		/*
		 * Composed for the recipient, like the rest of the message:
		 * get_edit_post_link() answers for whoever is current, which here is
		 * the replying user over REST and nobody at all under WP-Cron. This
		 * mirrors gutenberg_send_note_notification(); the editor has no
		 * per-thread deep link to point at yet.
		 */
		$edit_link = '';
		if ( $post ) {
			$previous_user_id = get_current_user_id();
			wp_set_current_user( $user->ID );
			$edit_link = (string) get_edit_post_link( $post->ID, 'url' );
			wp_set_current_user( $previous_user_id );
		}

		/* translators: %1$s: commenter name, %2$s: post title. */
		$message = sprintf( __( '%1$s added a note to a thread you follow on "%2$s".', 'gutenberg' ), $author_name, $post_title );
		/* translators: %1$s: site name, %2$s: post title. */
		$subject = sprintf( __( '[%1$s] New activity on a note you follow on "%2$s"', 'gutenberg' ), $blogname, $post_title );

		$lines = array( $message, '' );
		if ( '' !== $content ) {
			$lines[] = $content;
			$lines[] = '';
		}
		if ( $edit_link ) {
			$lines[] = $edit_link;
		}

		$body  = implode( "\n", $lines );
		$body .= "\n\n";
		$body .= __( 'You are subscribed to this note thread. To stop receiving notifications about it, follow this link:', 'gutenberg' );
		$body .= "\n" . gutenberg_get_note_unfollow_url( $root_id, (int) $user->ID );

		/**
		 * Filters the follower notification email subject.
		 *
		 * @since 7.2.0
		 *
		 * @param string     $subject Email subject.
		 * @param WP_User    $user    Recipient.
		 * @param WP_Comment $comment The note.
		 */
		$subject = apply_filters( 'wp_note_follower_notification_subject', $subject, $user, $comment );

		/**
		 * Filters the follower notification email body.
		 *
		 * @since 7.2.0
		 *
		 * @param string     $body    Email body.
		 * @param WP_User    $user    Recipient.
		 * @param WP_Comment $comment The note.
		 */
		$body = apply_filters( 'wp_note_follower_notification_text', $body, $user, $comment );

		// Declared explicitly so a filtered default cannot turn the message into HTML.
		$headers = 'Content-Type: text/plain; charset="' . get_bloginfo( 'charset' ) . '"';

		$sent = wp_mail( $user->user_email, $subject, $body, $headers );

		if ( $switched_locale ) {
			restore_previous_locale();
		}

		/** This action is documented in lib/compat/wordpress-7.1/notes-mentions.php */
		do_action( 'wp_note_notification_sent', $user->ID, $comment, 'follower', $sent );

		return $sent;
	}
}
