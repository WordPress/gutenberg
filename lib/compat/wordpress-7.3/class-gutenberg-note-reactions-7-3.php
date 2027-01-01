<?php
/**
 * Note reactions: Gutenberg_Note_Reactions_7_3 class
 *
 * @package gutenberg
 * @since 7.3.0
 */

/**
 * Shared rules for emoji reactions on notes.
 *
 * A reaction is a `reaction` comment whose parent is a note and whose content
 * is the hex key of one of the allowed emoji. Both the comments route and the
 * note reactions route read and write reactions through this class, so the
 * rules live in one place.
 *
 * @since 7.3.0
 */
final class Gutenberg_Note_Reactions_7_3 {

	/**
	 * Retrieves the hex keys of the emoji a note reaction accepts.
	 *
	 * Each key is the emoji's lowercase code points, padded to four digits,
	 * matching the client's `emojiToHexKey()`.
	 *
	 * @since 7.3.0
	 *
	 * @return string[] Hex keys for thumbs up, plus, heart, celebration, smile, eyes and rocket.
	 *
	 * @phpstan-return non-empty-list<lowercase-string&non-falsy-string>
	 */
	public static function get_keys(): array {
		return array( '1f44d', '2795', '2764', '1f389', '1f604', '1f440', '1f680' );
	}

	/**
	 * Checks whether a note's thread is resolved.
	 *
	 * Resolving a thread approves its root note.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_Comment $note A root note or a reply.
	 * @return bool True if the note's thread is resolved.
	 */
	public static function is_thread_resolved( WP_Comment $note ): bool {
		$thread_root = $note;
		$visited     = array( (int) $thread_root->comment_ID => true );
		while ( $thread_root->comment_parent ) {
			$ancestor = get_comment( $thread_root->comment_parent );

			// Stop at a missing ancestor or a corrupt, cyclic chain.
			if ( ! $ancestor instanceof WP_Comment || isset( $visited[ (int) $ancestor->comment_ID ] ) ) {
				break;
			}

			$visited[ (int) $ancestor->comment_ID ] = true;
			$thread_root                            = $ancestor;
		}

		return '1' === $thread_root->comment_approved;
	}

	/**
	 * Checks that a note can take a new reaction.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_Comment $note The note being reacted to.
	 * @return true|WP_Error True if the note accepts reactions, error object otherwise.
	 */
	public static function check_note_accepts_reactions( WP_Comment $note ) {
		// A reaction under a trashed or spammed note would escape the trash cascade.
		if ( in_array( $note->comment_approved, array( 'trash', 'spam' ), true ) ) {
			return new WP_Error(
				'rest_comment_invalid_parent',
				__( 'A reaction cannot be added to a trashed or spam note.', 'gutenberg' ),
				array( 'status' => 400 )
			);
		}

		/*
		 * Resolving a thread approves its root note, and the editor disables
		 * reactions from then on. Hold requests from stale editor sessions
		 * to that too, for the root note and for every reply in its thread.
		 */
		if ( self::is_thread_resolved( $note ) ) {
			return new WP_Error(
				'rest_comment_invalid_parent',
				__( 'A reaction cannot be added to a resolved note.', 'gutenberg' ),
				array( 'status' => 400 )
			);
		}

		return true;
	}

	/**
	 * Retrieves a user's approved reactions with one emoji on a note.
	 *
	 * Only reactions stored on the note's own post count, matching the
	 * reaction summary.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_Comment $note    The note.
	 * @param int        $user_id User ID.
	 * @param string     $key     Emoji hex key.
	 * @return int[] Matching reaction IDs, lowest first.
	 */
	public static function get_user_reaction_ids( WP_Comment $note, int $user_id, string $key ): array {
		$reactions = get_comments(
			array(
				'post_id' => (int) $note->comment_post_ID,
				'parent'  => (int) $note->comment_ID,
				'user_id' => $user_id,
				'type'    => 'reaction',
				'status'  => 'approve',
				'orderby' => 'comment_ID',
				'order'   => 'ASC',
			)
		);

		$ids = array();
		foreach ( is_array( $reactions ) ? $reactions : array() as $reaction ) {
			if ( $reaction instanceof WP_Comment && wp_strip_all_tags( $reaction->comment_content ) === $key ) {
				$ids[] = (int) $reaction->comment_ID;
			}
		}

		return $ids;
	}

	/**
	 * Retrieves who reacted to a note, grouped by emoji.
	 *
	 * Counts the same reactions as the reaction summary: approved, and stored
	 * on the note's own post.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_Comment $note The note.
	 * @return array<string, list<array{id: int, name: string}>> Reacting users keyed by emoji key, earliest first.
	 */
	public static function get_reactors( WP_Comment $note ): array {
		$reactions = get_comments(
			array(
				'post_id' => (int) $note->comment_post_ID,
				'parent'  => (int) $note->comment_ID,
				'type'    => 'reaction',
				'status'  => 'approve',
				'orderby' => 'comment_ID',
				'order'   => 'ASC',
			)
		);

		$reactors = array();
		foreach ( is_array( $reactions ) ? $reactions : array() as $reaction ) {
			if ( $reaction instanceof WP_Comment ) {
				$reactors[ wp_strip_all_tags( $reaction->comment_content ) ][] = array(
					'id'   => (int) $reaction->user_id,
					'name' => $reaction->comment_author,
				);
			}
		}

		return $reactors;
	}

	/**
	 * Collapses a user's duplicate reactions with one emoji to a single row.
	 *
	 * Checking for an existing reaction before inserting is not atomic, so two
	 * concurrent requests can both insert one. Every request keeps the earliest
	 * row (lowest ID) and deletes the rest, so they all settle on the same row.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_Comment $note    The note.
	 * @param int        $user_id User ID.
	 * @param string     $key     Emoji hex key.
	 * @return int ID of the surviving reaction, or 0 if none remains.
	 */
	public static function remove_duplicates( WP_Comment $note, int $user_id, string $key ): int {
		$ids = self::get_user_reaction_ids( $note, $user_id, $key );

		$survivor_id = (int) array_shift( $ids );
		foreach ( $ids as $duplicate_id ) {
			wp_delete_comment( $duplicate_id, true );
		}

		return $survivor_id;
	}

	/**
	 * Retrieves reaction summaries for a set of notes.
	 *
	 * Runs two aggregated queries, one for the per-emoji counts and one for
	 * the current user's own reactions, whatever the number of notes.
	 *
	 * @since 7.3.0
	 *
	 * @global wpdb $wpdb WordPress database abstraction object.
	 *
	 * @param int[] $note_ids Note IDs.
	 * @return array<int, array<string, array{count: int, current_user_reaction: int}>> Summaries keyed by note ID, then emoji key.
	 */
	public static function get_summaries( array $note_ids ): array {
		global $wpdb;

		$summaries = array();
		foreach ( $note_ids as $note_id ) {
			$summaries[ $note_id ] = array();
		}

		if ( empty( $note_ids ) || ! $wpdb instanceof wpdb ) {
			return $summaries;
		}

		$current_user_id = get_current_user_id();

		// Only reactions stored on their note's post count, which is what creating a reaction writes.
		$from   = "FROM $wpdb->comments AS r INNER JOIN $wpdb->comments AS n";
		$from  .= " ON n.comment_ID = r.comment_parent AND n.comment_post_ID = r.comment_post_ID AND n.comment_type = 'note'";
		$where  = "WHERE r.comment_type = 'reaction' AND r.comment_approved = '1' AND ";
		$where .= $wpdb->prepare(
			'r.comment_parent IN (' . implode( ',', array_fill( 0, count( $note_ids ), '%d' ) ) . ')',
			...$note_ids
		);

		$query = "SELECT r.comment_parent, r.comment_content, COUNT(*) AS reaction_count $from $where GROUP BY r.comment_parent, r.comment_content";
		/** @var list<object{ comment_parent: decimal-int-string, comment_content: string, reaction_count: decimal-int-string }&stdClass>|null $counts */
		$counts = $wpdb->get_results( $query ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- It is prepared above.

		if ( ! $counts ) {
			return $summaries;
		}

		$my_reactions = array();
		if ( $current_user_id ) {
			$query  = "SELECT r.comment_ID, r.comment_parent, r.comment_content $from $where";
			$query .= $wpdb->prepare( ' AND r.user_id = %d', $current_user_id );
			/** @var list<object{ comment_ID: decimal-int-string, comment_parent: decimal-int-string, comment_content: string }&stdClass>|null $user_rows */
			$user_rows = $wpdb->get_results( $query ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- It is prepared above.

			foreach ( $user_rows ? $user_rows : array() as $row ) {
				$key                  = (int) $row->comment_parent . ':' . wp_strip_all_tags( $row->comment_content );
				$my_reactions[ $key ] = (int) $row->comment_ID;
			}
		}

		$allowed_keys = self::get_keys();

		foreach ( $counts as $row ) {
			$note_id   = (int) $row->comment_parent;
			$emoji_key = wp_strip_all_tags( $row->comment_content );
			$key       = $note_id . ':' . $emoji_key;

			// Only allowed emoji keys are summarized.
			if ( ! in_array( $emoji_key, $allowed_keys, true ) ) {
				continue;
			}

			// Rows are grouped on the raw content, so several groups can strip to one key.
			if ( ! isset( $summaries[ $note_id ][ $emoji_key ] ) ) {
				$summaries[ $note_id ][ $emoji_key ] = array(
					'count'                 => 0,
					'current_user_reaction' => $my_reactions[ $key ] ?? 0,
				);
			}

			$summaries[ $note_id ][ $emoji_key ]['count'] += (int) $row->reaction_count;
		}

		return $summaries;
	}
}
