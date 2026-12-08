<?php
/**
 * Suggestion mode: the save pass.
 *
 * @package gutenberg
 */

if ( ! class_exists( 'Gutenberg_Suggestion_Reconciler' ) ) {
	/**
	 * Reconciles suggestion notes with the content of every post write.
	 *
	 * Post content is the source of truth for a suggestion: its anchor (an
	 * inline marker, a structural `metadata.suggestion` marker, or the proposal
	 * in that marker's `after`) is what Accept and Reject change, and that
	 * change only exists once the post is saved. The pass runs in two phases:
	 *
	 * - `wp_insert_post_data` (late, after kses) moves what the suggestions
	 *   propose out of the incoming content (see `Gutenberg_Suggestion_Content`)
	 *   so the stored `post_content` holds the public baseline plus anchors,
	 *   and records the content the post had before this write. A new post
	 *   has no notes, and a post type without notes never has any, so what
	 *   their content proposes is dropped.
	 * - `wp_insert_post` (early, after the row is written and before a REST
	 *   response is prepared) stores the extracted proposals on their notes,
	 *   then compares the anchors of the previous and the saved content and
	 *   updates the notes:
	 *   - a provisional decision (`applied-unsaved` / `rejected-unsaved`) whose
	 *     anchor is gone becomes final, whoever saved;
	 *   - another author's pending suggestion whose anchor this write removed
	 *     becomes `outdated` rather than being lost. The saver's own pending
	 *     notes are left to the editor's note collector.
	 * - `wp_after_insert_post` finalizes post-field suggestions (title, terms,
	 *   meta, featured image), since REST writes terms and meta after the row.
	 *
	 * A proposal already in anchor form (a plugin, the classic editor or the
	 * code editor sending the stored content back) keeps what its note stores.
	 * Edit-context REST responses of the post, its autosaves and revisions put
	 * the proposals back for users who can read suggestions, so the editor
	 * loads and saves full markers and never sees the anchors.
	 *
	 * Revisions and autosave revisions are not post writes: their proposals
	 * are stored on the revision (`_wp_suggestion_snapshot`) and they neither
	 * finalize nor outdate anything. An own-draft autosave updates the post
	 * itself and counts as a post write.
	 */
	class Gutenberg_Suggestion_Reconciler {

		/**
		 * Pending writes per post, a stack so a nested `wp_update_post()` from
		 * a `save_post` handler pairs with its own commit. Each entry holds the
		 * content the post had before the write (`previous`, as stored, and
		 * `previous_full`, re-inflated), the stored items before the write
		 * (`stored`), every item the write may keep (`candidates`), the
		 * suggestion notes of the post (`notes`) and the notes whose proposals
		 * were too large to extract (`skipped`).
		 *
		 * @var array<int, list<array{previous: string, previous_full: string, stored: array<int, array<array<mixed>>>, candidates: array<int, array<array<mixed>>>, notes: array<int, string>, skipped: array<int, true>}>>
		 */
		private static $previous = array();

		/**
		 * Items a pending revision write may keep, per parent post.
		 *
		 * @var array<int, list<array<int, array<array<mixed>>>>>
		 */
		private static $revisions = array();

		/**
		 * Posts whose pending write found no provisional decision, so the
		 * post-field phase of that write need not ask again.
		 *
		 * @var array<int, true>
		 */
		private static $undecided = array();

		/**
		 * Hooks the pass.
		 */
		public static function register(): void {
			add_filter( 'wp_insert_post_data', array( __CLASS__, 'transform' ), 999, 4 );
			add_action( 'wp_insert_post', array( __CLASS__, 'commit' ), 1 );
			add_action( 'wp_after_insert_post', array( __CLASS__, 'finalize_post_fields' ), 10, 3 );
			add_action( 'wp_restore_post_revision', array( __CLASS__, 'reseed_from_revision' ), 10, 2 );
			add_action( 'registered_post_type', array( __CLASS__, 'register_rest_filter' ) );
			foreach ( get_post_types() as $post_type ) {
				self::register_rest_filter( $post_type );
			}
			add_filter( 'rest_prepare_autosave', array( __CLASS__, 'inflate_response' ), 10, 3 );
			add_filter( 'rest_prepare_revision', array( __CLASS__, 'inflate_response' ), 10, 3 );
		}

		/**
		 * Whether the pass runs: only with the Suggestion mode experiment on.
		 *
		 * With it off nothing is extracted, finalized or put back, so the
		 * editor loads and saves the stored content as it is. The render
		 * filters still hide any proposal that content carries.
		 *
		 * @return bool
		 */
		private static function is_enabled(): bool {
			return gutenberg_is_experiment_enabled( 'gutenberg-suggestion-mode' );
		}

		/**
		 * Whether a post type supports notes (`editor` support with `notes`).
		 *
		 * @param string $post_type Post type.
		 * @return bool
		 */
		public static function post_type_supports_notes( $post_type ) {
			$supports = get_all_post_type_supports( $post_type );
			if ( ! isset( $supports['editor'] ) || ! is_array( $supports['editor'] ) ) {
				return false;
			}
			foreach ( $supports['editor'] as $item ) {
				if ( is_array( $item ) && ! empty( $item['notes'] ) ) {
					return true;
				}
			}
			return false;
		}

		/**
		 * Transform phase: moves proposals out of the incoming content and
		 * remembers the content the post had before the write.
		 *
		 * Runs after kses (`content_save_pre`), so every extracted proposal is
		 * exactly what kses let through for the saving user.
		 *
		 * @param array<string, mixed> $data                Slashed post data about to be written.
		 * @param array<string, mixed> $postarr             Sanitized post array.
		 * @param array<string, mixed> $unsanitized_postarr Unsanitized post array. Unused.
		 * @param bool                 $update              Whether this is an update.
		 * @return array<string, mixed> Post data, its content anchored.
		 */
		public static function transform( $data, $postarr, $unsanitized_postarr = array(), $update = false ) {
			if ( ! self::is_enabled() || ! isset( $data['post_type'] ) ) {
				return $data;
			}
			if ( ! is_string( $data['post_type'] ) ) {
				return $data;
			}
			$incoming = isset( $data['post_content'] ) && is_string( $data['post_content'] ) ? wp_unslash( $data['post_content'] ) : '';

			if ( 'revision' === $data['post_type'] ) {
				$parent_id = isset( $data['post_parent'] ) && is_scalar( $data['post_parent'] ) ? (int) $data['post_parent'] : 0;
				if ( $parent_id <= 0 || ! self::post_type_supports_notes( (string) get_post_type( $parent_id ) ) || ! Gutenberg_Suggestion_Content::may_carry_proposals( $incoming ) ) {
					return $data;
				}
				$state     = self::stored_state( $parent_id, Gutenberg_Suggestion_Content::note_ids( $incoming ) );
				$extracted = self::extract( $incoming, $state['notes'], $state['originals'], $state['deltas'] );

				self::$revisions[ $parent_id ][] = self::merge_items( $state['items'], $extracted['items'] );
				$data['post_content']            = wp_slash( $extracted['content'] );
				return $data;
			}

			/*
			 * A new post has no notes, and a post type without notes never
			 * has any: proposals in its content were copied from another post
			 * (a duplicated post, a pattern or template part made from marked
			 * blocks) or captured where nobody can decide them.
			 */
			if ( ! $update || ! self::post_type_supports_notes( $data['post_type'] ) ) {
				$stripped = Gutenberg_Suggestion_Content::strip( $incoming );
				if ( $stripped !== $incoming ) {
					$data['post_content'] = wp_slash( $stripped );
				}
				return $data;
			}

			$post_id = isset( $postarr['ID'] ) && is_scalar( $postarr['ID'] ) ? (int) $postarr['ID'] : 0;
			if ( $post_id <= 0 ) {
				return $data;
			}
			unset( self::$undecided[ $post_id ] );
			$previous = (string) get_post_field( 'post_content', $post_id, 'raw' );
			if ( ! Gutenberg_Suggestion_Content::may_carry_proposals( $previous ) && ! Gutenberg_Suggestion_Content::may_carry_proposals( $incoming ) && ! self::has_provisional_notes( $post_id ) ) {
				self::$undecided[ $post_id ] = true;
				return $data;
			}

			$state     = self::stored_state( $post_id, Gutenberg_Suggestion_Content::note_ids( $previous ) + Gutenberg_Suggestion_Content::note_ids( $incoming ) );
			$extracted = self::extract( $incoming, $state['notes'], $state['originals'], $state['deltas'] );

			self::$previous[ $post_id ][] = array(
				'previous'      => $previous,
				'previous_full' => Gutenberg_Suggestion_Content::inflate( $previous, $state['items'] ),
				'stored'        => $state['items'],
				'candidates'    => self::merge_items( $state['items'], $extracted['items'] ),
				'notes'         => $state['notes'],
				'skipped'       => $extracted['skipped'],
			);
			$data['post_content']         = wp_slash( $extracted['content'] );
			return $data;
		}

		/**
		 * Commit phase: stores the proposals and updates the post's notes.
		 *
		 * The post is read again rather than taken from the hook: a nested
		 * write from a `save_post` handler may have replaced its content since,
		 * so only the items whose anchors are in the saved content are kept.
		 *
		 * @param int $post_id Post ID.
		 */
		public static function commit( $post_id ): void {
			$saved = get_post( $post_id );
			if ( ! $saved ) {
				return;
			}
			if ( 'revision' === $saved->post_type ) {
				self::commit_revision( $saved );
				return;
			}
			if ( empty( self::$previous[ $post_id ] ) ) {
				return;
			}
			$entry = array_pop( self::$previous[ $post_id ] );
			if ( empty( self::$previous[ $post_id ] ) ) {
				unset( self::$previous[ $post_id ] );
			}

			$effective = Gutenberg_Suggestion_Content::filter_present( $entry['candidates'], $saved->post_content );
			$touched   = array_unique( array_merge( array_keys( $entry['stored'] ), array_keys( $effective ) ) );
			foreach ( $touched as $note_id ) {
				$stored = self::meta_string( $note_id, '_wp_suggestion_content' );
				if ( empty( $effective[ $note_id ] ) ) {
					if ( '' !== $stored ) {
						gutenberg_delete_suggestion_server_meta( (int) $note_id, '_wp_suggestion_content' );
					}
					continue;
				}
				$encoded = Gutenberg_Suggestion_Content::encode( $effective[ $note_id ] );
				if ( $encoded !== $stored ) {
					gutenberg_update_suggestion_server_meta( (int) $note_id, '_wp_suggestion_content', wp_slash( $encoded ) );
				}
			}
			foreach ( array_keys( $entry['notes'] ) as $note_id ) {
				if ( isset( $entry['skipped'][ $note_id ] ) ) {
					gutenberg_update_suggestion_server_meta( (int) $note_id, '_wp_suggestion_extraction_skipped', true );
				} elseif ( '' !== self::meta_string( $note_id, '_wp_suggestion_extraction_skipped' ) ) {
					gutenberg_delete_suggestion_server_meta( (int) $note_id, '_wp_suggestion_extraction_skipped' );
				}
			}

			if ( self::saver_can_change_notes( $post_id ) ) {
				self::reconcile( $saved, $entry['previous'], $entry['previous_full'], $effective );
			}
		}

		/**
		 * Whether the current write may change the post's note statuses.
		 *
		 * Finalizing and outdating change notes on the saver's behalf, so they
		 * are held to the gate a REST write of those notes needs
		 * (`edit_comment`, which maps to `edit_post`). `wp_insert_post()`
		 * itself checks no capability, so a write a plugin makes during another
		 * user's request leaves the statuses alone; its proposals are still
		 * stored, since the content it wrote holds their anchors. A write with
		 * no user (cron, WP-CLI) is server code and still acts.
		 *
		 * @param int $post_id Post ID.
		 * @return bool
		 */
		private static function saver_can_change_notes( $post_id ) {
			return 0 === get_current_user_id() || current_user_can( 'edit_post', $post_id );
		}

		/**
		 * Applies the finalize and outdate rules to a post's notes.
		 *
		 * Idempotent: running it again on the same content changes nothing. A
		 * note's anchor counts as present when it is in the stored content in
		 * any form, or nested inside another note's stored proposal (a
		 * suggestion made inside someone else's suggested block).
		 *
		 * @param WP_Post                         $post          The saved post.
		 * @param string                          $previous      Content the post had before the write.
		 * @param string|null                     $previous_full The same, re-inflated. Defaults to `$previous`.
		 * @param array<int, array<array<mixed>>> $items         Proposals stored for the saved content.
		 */
		public static function reconcile( $post, $previous, $previous_full = null, $items = array() ): void {
			$before = self::merge_indexes(
				gutenberg_get_suggestion_anchor_index( $previous ),
				gutenberg_get_suggestion_anchor_index( null === $previous_full ? $previous : $previous_full )
			);
			$after  = self::merge_indexes(
				gutenberg_get_suggestion_anchor_index( $post->post_content ),
				gutenberg_get_suggestion_anchor_index( Gutenberg_Suggestion_Content::inflate( $post->post_content, $items ) )
			);

			/*
			 * Only two kinds of note can change: one with a provisional
			 * decision, and one that lost an anchor in this write. Decided
			 * notes and notes whose anchors are all still there are not
			 * loaded.
			 */
			$query = array(
				'post_id' => $post->ID,
				'type'    => 'note',
				'parent'  => 0,
				'status'  => 'all',
				'number'  => 0,
			);
			$lost  = array();
			foreach ( $before as $note_id => $kinds ) {
				$kept = $after[ $note_id ] ?? array();
				if ( is_array( $kinds ) && is_array( $kept ) && array_diff_key( $kinds, $kept ) ) {
					$lost[] = $note_id;
				}
			}
			$notes = get_comments(
				$query + array(
					'meta_query' => array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_query
						array(
							'key'     => '_wp_suggestion_status',
							'value'   => gutenberg_get_provisional_suggestion_statuses(),
							'compare' => 'IN',
						),
					),
				)
			);
			if ( $lost ) {
				$notes = array_merge(
					$notes,
					get_comments(
						$query + array(
							'comment__in'  => $lost,
							'meta_key'     => '_wp_suggestion', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_key
							'meta_compare' => 'EXISTS',
						)
					)
				);
			}
			$user_id = get_current_user_id();
			$seen    = array();

			foreach ( $notes as $note ) {
				$note_id = (int) $note->comment_ID;
				if ( isset( $seen[ $note_id ] ) ) {
					continue;
				}
				$seen[ $note_id ] = true;
				$raw              = get_comment_meta( $note_id, '_wp_suggestion', true );
				$payload          = json_decode( is_string( $raw ) ? $raw : '', true );
				$kind             = self::anchor_kind( $payload );
				// Post-field suggestions have no anchor; see `finalize_post_fields()`.
				if ( null === $kind || 'post' === $kind ) {
					continue;
				}
				$status = self::status_of( $note_id );

				if ( in_array( $status, gutenberg_get_provisional_suggestion_statuses(), true ) ) {
					if ( ! isset( $after[ $note_id ][ $kind ] ) ) {
						self::resolve( $note_id, 'applied-unsaved' === $status ? 'applied' : 'rejected', $user_id );
					}
					continue;
				}

				if (
					'pending' === $status &&
					isset( $before[ $note_id ][ $kind ] ) &&
					! isset( $after[ $note_id ][ $kind ] ) &&
					( 0 === $user_id || (int) $note->user_id !== $user_id )
				) {
					self::resolve( $note_id, 'outdated', $user_id );
				}
			}
		}

		/**
		 * Finalizes provisional post-field decisions once the post holds them.
		 *
		 * Runs on `wp_after_insert_post`, which a REST write fires only after it
		 * has saved the post's terms, meta and featured image.
		 *
		 * @param int     $post_id Post ID.
		 * @param WP_Post $post    Post.
		 * @param bool    $update  Whether this is an update. A new post has no notes.
		 */
		public static function finalize_post_fields( $post_id, $post, $update = true ): void {
			$undecided = isset( self::$undecided[ $post_id ] );
			unset( self::$undecided[ $post_id ] );
			if ( ! $update || $undecided ) {
				return;
			}
			if ( ! self::is_enabled() || ! $post instanceof WP_Post || 'revision' === $post->post_type || ! self::post_type_supports_notes( $post->post_type ) ) {
				return;
			}
			if ( ! self::saver_can_change_notes( $post_id ) || ! self::has_provisional_notes( $post_id ) ) {
				return;
			}
			$notes   = get_comments(
				array(
					'post_id'    => $post_id,
					'type'       => 'note',
					'parent'     => 0,
					'status'     => 'hold',
					'number'     => 0,
					'meta_query' => array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_query
						array(
							'key'     => '_wp_suggestion_status',
							'value'   => gutenberg_get_provisional_suggestion_statuses(),
							'compare' => 'IN',
						),
					),
				)
			);
			$post    = get_post( $post_id );
			$applied = false;
			foreach ( $notes as $note ) {
				$note_id = (int) $note->comment_ID;
				$raw     = get_comment_meta( $note_id, '_wp_suggestion', true );
				$payload = json_decode( is_string( $raw ) ? $raw : '', true );
				if ( ! is_array( $payload ) || 'post' !== self::anchor_kind( $payload ) ) {
					continue;
				}
				$status = self::status_of( $note_id );
				if ( 'rejected-unsaved' === $status || ( $post instanceof WP_Post && self::post_holds_proposal( $post, $payload ) ) ) {
					self::resolve( $note_id, 'applied-unsaved' === $status ? 'applied' : 'rejected', get_current_user_id() );
					$applied = $applied || 'applied-unsaved' === $status;
				}
			}
			if ( $applied && $post instanceof WP_Post ) {
				self::outdate_held_post_field_proposals( $post );
			}
		}

		/**
		 * Marks `outdated` another author's pending post-field suggestion that
		 * an accepted one left with nothing to change: the post already holds
		 * every value it proposes. The saver's own notes are left to the editor,
		 * as on the content save pass.
		 *
		 * @param WP_Post $post Post.
		 */
		private static function outdate_held_post_field_proposals( WP_Post $post ): void {
			$user_id = get_current_user_id();
			$pending = get_comments(
				array(
					'post_id'      => $post->ID,
					'type'         => 'note',
					'parent'       => 0,
					'status'       => 'hold',
					'meta_key'     => '_wp_suggestion', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_key
					'meta_compare' => 'EXISTS',
					'number'       => 0,
				)
			);
			foreach ( $pending as $note ) {
				$note_id = (int) $note->comment_ID;
				if ( 'pending' !== self::status_of( $note_id ) || ( 0 !== $user_id && (int) $note->user_id === $user_id ) ) {
					continue;
				}
				$raw     = get_comment_meta( $note_id, '_wp_suggestion', true );
				$payload = json_decode( is_string( $raw ) ? $raw : '', true );
				if ( is_array( $payload ) && 'post' === self::anchor_kind( $payload ) && self::post_holds_proposal( $post, $payload ) ) {
					self::resolve( $note_id, 'outdated', $user_id );
				}
			}
		}

		/**
		 * Puts back the proposals of a restored revision.
		 *
		 * The restore writes the revision's anchored content; the commit keeps
		 * whatever the notes still store for those anchors. Anchors whose note
		 * no longer stores them get the revision's copy. Nothing is overwritten
		 * and no status changes.
		 *
		 * @param int $post_id     Post ID.
		 * @param int $revision_id Revision ID.
		 */
		public static function reseed_from_revision( $post_id, $revision_id ): void {
			if ( ! self::is_enabled() ) {
				return;
			}
			$snapshot = self::read_snapshot( $revision_id );
			$post     = get_post( $post_id );
			if ( ! $snapshot || ! $post ) {
				return;
			}
			$notes   = self::suggestion_notes( $post_id, array_fill_keys( array_keys( $snapshot ), true ) );
			$present = Gutenberg_Suggestion_Content::anchor_runs( $post->post_content );
			foreach ( $snapshot as $note_id => $items ) {
				if ( ! isset( $notes[ $note_id ] ) ) {
					continue;
				}
				$stored = Gutenberg_Suggestion_Content::decode( get_comment_meta( $note_id, '_wp_suggestion_content', true ) );
				$keys   = array();
				foreach ( $stored as $item ) {
					$keys[ self::item_key( $item ) ] = true;
				}
				$changed = false;
				foreach ( $items as $item ) {
					$key = self::item_key( $item );
					if ( isset( $present[ $note_id ][ $key ] ) && ! isset( $keys[ $key ] ) ) {
						$stored[]     = $item;
						$keys[ $key ] = true;
						$changed      = true;
					}
				}
				if ( $changed ) {
					gutenberg_update_suggestion_server_meta( $note_id, '_wp_suggestion_content', wp_slash( Gutenberg_Suggestion_Content::encode( $stored ) ) );
				}
			}
		}

		/**
		 * Hooks the re-inflation of a post type's edit-context REST responses.
		 *
		 * Every type is hooked, since `notes` support can be added after a type
		 * registers; `inflate_response()` checks it.
		 *
		 * @param string $post_type Post type.
		 */
		public static function register_rest_filter( $post_type ): void {
			if ( 'revision' !== $post_type ) {
				add_filter( "rest_prepare_{$post_type}", array( __CLASS__, 'inflate_response' ), 10, 3 );
			}
		}

		/**
		 * Puts the proposals back into `content.raw` of an edit-context
		 * response, for a user who can read the post's suggestions.
		 *
		 * `content.rendered` is left alone: it went through the render strip.
		 * A revision or autosave is inflated from its own snapshot, falling
		 * back to what the notes store. Only notes that pass
		 * `gutenberg_can_render_suggestion_note()` are inflated, so proposals
		 * of trashed or spam notes, or of notes trashed with the post, stay
		 * out until the note is restored. The proposals of an author without
		 * `unfiltered_html` go through kses again on the way in.
		 *
		 * @param WP_REST_Response $response Response.
		 * @param WP_Post          $post     Post, autosave or revision.
		 * @param WP_REST_Request  $request  Request.
		 * @return WP_REST_Response Response.
		 */
		public static function inflate_response( $response, $post, $request ) {
			if ( ! self::is_enabled() || ! $response instanceof WP_REST_Response || ! $post instanceof WP_Post ) {
				return $response;
			}
			if ( 'edit' !== ( isset( $request['context'] ) ? $request['context'] : 'view' ) ) {
				return $response;
			}
			$data = $response->get_data();
			if ( ! is_array( $data ) || ! isset( $data['content'] ) || ! is_array( $data['content'] ) || ! isset( $data['content']['raw'] ) || ! is_string( $data['content']['raw'] ) || ! Gutenberg_Suggestion_Content::may_carry_proposals( $data['content']['raw'] ) ) {
				return $response;
			}
			$is_revision = 'revision' === $post->post_type;
			$parent_id   = $is_revision ? (int) $post->post_parent : (int) $post->ID;
			if ( ! self::post_type_supports_notes( (string) get_post_type( $parent_id ) ) || ! gutenberg_can_read_suggestions( $parent_id ) ) {
				return $response;
			}

			$notes = self::suggestion_notes( $parent_id, Gutenberg_Suggestion_Content::note_ids( $data['content']['raw'] ) );
			$items = $is_revision ? self::read_snapshot( $post->ID ) : null;
			if ( ! $items ) {
				$items = self::load_items( $notes );
			}
			foreach ( array_keys( $items ) as $note_id ) {
				if ( ! isset( $notes[ $note_id ] ) || ! gutenberg_can_render_suggestion_note( $note_id, $parent_id ) ) {
					unset( $items[ $note_id ] );
				}
			}

			/*
			 * A stored proposal is held to what its author may publish: a
			 * reviewer with `unfiltered_html` saves the content they load
			 * without kses, whoever proposed it.
			 */
			foreach ( $items as $note_id => $list ) {
				$note = get_comment( $note_id );
				if ( $note && (int) $note->user_id > 0 && user_can( (int) $note->user_id, 'unfiltered_html' ) ) {
					continue;
				}
				foreach ( $list as $index => $item ) {
					if ( is_array( $item ) ) {
						$items[ $note_id ][ $index ] = Gutenberg_Suggestion_Content::kses_item( $item );
					}
				}
			}

			$data['content']['raw'] = Gutenberg_Suggestion_Content::inflate( $data['content']['raw'], $items );
			$response->set_data( $data );
			return $response;
		}

		/**
		 * Stores a revision's proposals on the revision.
		 *
		 * @param WP_Post $revision Revision or autosave.
		 */
		private static function commit_revision( $revision ): void {
			$parent_id = (int) $revision->post_parent;
			if ( empty( self::$revisions[ $parent_id ] ) ) {
				return;
			}
			$candidates = array_pop( self::$revisions[ $parent_id ] );
			if ( empty( self::$revisions[ $parent_id ] ) ) {
				unset( self::$revisions[ $parent_id ] );
			}
			$snapshot = Gutenberg_Suggestion_Content::filter_present( $candidates, $revision->post_content );
			// Not `update_post_meta()`, which writes a revision's meta to its parent.
			if ( $snapshot ) {
				update_metadata( 'post', $revision->ID, '_wp_suggestion_snapshot', wp_slash( self::encode_snapshot( $snapshot ) ) );
			} else {
				delete_metadata( 'post', $revision->ID, '_wp_suggestion_snapshot' );
			}
		}

		/**
		 * Extracts proposals, leaving any note whose proposals would exceed the
		 * size limit in full form.
		 *
		 * @param string             $content   Content.
		 * @param array<int, mixed>  $notes     Suggestion notes of the post, by note ID.
		 * @param array<int, string> $originals Original run of each formatting suggestion.
		 * @param array<int, array<mixed>> $deltas Delta of each formatting suggestion that recorded one.
		 * @return array{content: string, items: array<int, array<array<mixed>>>, skipped: array<int, true>}
		 */
		private static function extract( $content, $notes, $originals, $deltas ) {
			$notes   = array_fill_keys( array_keys( $notes ), true );
			$exclude = array();
			while ( true ) {
				$result = Gutenberg_Suggestion_Content::extract( $content, $notes, $exclude, $originals, $deltas );
				$over   = array();
				foreach ( $result['items'] as $note_id => $items ) {
					if ( strlen( Gutenberg_Suggestion_Content::encode( $items ) ) > GUTENBERG_SUGGESTION_CONTENT_MAX_BYTES ) {
						$over[ $note_id ] = true;
					}
				}
				if ( ! $over ) {
					$result['skipped'] = $exclude;
					return $result;
				}
				$exclude += $over;
			}
		}

		/**
		 * The suggestion notes of a post that content names and what they
		 * store, preferring the items of a write still being committed (a
		 * nested write sees the outer write's proposals as stored).
		 *
		 * @param int              $post_id Post ID.
		 * @param array<int, true> $ids     Note ids the content names.
		 * @return array{notes: array<int, string>, items: array<int, array<array<mixed>>>, originals: array<int, string>, deltas: array<int, array<mixed>>}
		 */
		private static function stored_state( $post_id, $ids ) {
			$notes     = self::suggestion_notes( $post_id, $ids );
			$originals = array();
			$deltas    = array();
			foreach ( array_keys( $notes ) as $note_id ) {
				$operation = self::format_operation( $note_id );
				if ( null !== $operation ) {
					$originals[ $note_id ] = $operation['beforeHTML'];
					if ( null !== $operation['delta'] ) {
						$deltas[ $note_id ] = $operation['delta'];
					}
				}
			}
			if ( ! empty( self::$previous[ $post_id ] ) ) {
				$pending = end( self::$previous[ $post_id ] );
				$items   = $pending['candidates'];
			} else {
				$items = self::load_items( $notes );
			}
			return array(
				'notes'     => $notes,
				'items'     => $items,
				'originals' => $originals,
				'deltas'    => $deltas,
			);
		}

		/**
		 * The operation of a formatting suggestion that recorded its original
		 * run (`beforeHTML`).
		 *
		 * @param int $note_id Note ID.
		 * @return array{beforeHTML: string, delta: array<mixed>|null}|null The original run and the delta, if one was recorded, or null for any other suggestion.
		 */
		private static function format_operation( $note_id ) {
			$raw     = get_comment_meta( $note_id, '_wp_suggestion', true );
			$payload = json_decode( is_string( $raw ) ? $raw : '', true );
			if ( ! is_array( $payload ) || ! isset( $payload['operations'] ) || ! is_array( $payload['operations'] ) ) {
				return null;
			}
			foreach ( $payload['operations'] as $operation ) {
				if ( is_array( $operation ) && isset( $operation['suggestionType'], $operation['beforeHTML'] ) && 'format' === $operation['suggestionType'] && is_string( $operation['beforeHTML'] ) ) {
					return array(
						'beforeHTML' => $operation['beforeHTML'],
						'delta'      => isset( $operation['delta'] ) && is_array( $operation['delta'] ) ? $operation['delta'] : null,
					);
				}
			}
			return null;
		}

		/**
		 * The root suggestion notes of a post among a set of ids, in any
		 * status. Only the notes content names are asked for, so a post's
		 * decided suggestions and their meta are not loaded on every write.
		 *
		 * @param int              $post_id Post ID.
		 * @param array<int, true> $ids     Note ids to look for.
		 * @return array<int, string> Note ID => comment status, as
		 *                            `wp_get_comment_status()` names it.
		 */
		private static function suggestion_notes( $post_id, $ids ) {
			if ( ! $ids ) {
				return array();
			}
			$comments = get_comments(
				array(
					'post_id'      => $post_id,
					'comment__in'  => array_keys( $ids ),
					'type'         => 'note',
					'parent'       => 0,
					'status'       => 'any',
					'meta_key'     => '_wp_suggestion', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_key
					'meta_compare' => 'EXISTS',
					'number'       => 0,
				)
			);
			$notes    = array();
			foreach ( $comments as $comment ) {
				$notes[ (int) $comment->comment_ID ] = (string) wp_get_comment_status( $comment );
			}
			return $notes;
		}

		/**
		 * Reads what a set of notes store.
		 *
		 * @param array<int, string> $notes Note ID => status.
		 * @return array<int, array<array<mixed>>> Items per note id.
		 */
		private static function load_items( $notes ) {
			$items = array();
			foreach ( array_keys( $notes ) as $note_id ) {
				$list = Gutenberg_Suggestion_Content::decode( get_comment_meta( $note_id, '_wp_suggestion_content', true ) );
				if ( $list ) {
					$items[ $note_id ] = $list;
				}
			}
			return $items;
		}

		/**
		 * Overlays newly extracted items on stored ones, by run.
		 *
		 * @param array<int, array<array<mixed>>> $stored    Stored items per note id.
		 * @param array<int, array<array<mixed>>> $extracted Extracted items per note id.
		 * @return array<int, array<array<mixed>>> Items per note id.
		 */
		private static function merge_items( $stored, $extracted ) {
			$merged = array();
			foreach ( array( $stored, $extracted ) as $source ) {
				foreach ( $source as $note_id => $items ) {
					foreach ( $items as $item ) {
						$merged[ $note_id ][ self::item_key( $item ) ] = $item;
					}
				}
			}
			foreach ( $merged as $note_id => $items ) {
				$merged[ $note_id ] = array_values( $items );
			}
			return $merged;
		}

		/**
		 * The key of an item among a note's items: its kind and run.
		 *
		 * @param array<mixed> $item Item.
		 * @return string `kind:run`.
		 */
		private static function item_key( array $item ): string {
			$kind = isset( $item['kind'] ) && is_scalar( $item['kind'] ) ? (string) $item['kind'] : '';
			$run  = isset( $item['run'] ) && is_scalar( $item['run'] ) ? (int) $item['run'] : 0;
			return $kind . ':' . $run;
		}

		/**
		 * Reads a revision's snapshot.
		 *
		 * @param int $revision_id Revision ID.
		 * @return array<int, array<array<mixed>>> Items per note id.
		 */
		private static function read_snapshot( $revision_id ) {
			$raw     = get_metadata( 'post', $revision_id, '_wp_suggestion_snapshot', true );
			$decoded = json_decode( is_string( $raw ) ? $raw : '', true );
			if ( ! is_array( $decoded ) || ! isset( $decoded['notes'] ) || ! is_array( $decoded['notes'] ) ) {
				return array();
			}
			$items = array();
			foreach ( $decoded['notes'] as $note_id => $list ) {
				$list = Gutenberg_Suggestion_Content::decode( wp_json_encode( $list ) );
				if ( $list ) {
					$items[ (int) $note_id ] = $list;
				}
			}
			return $items;
		}

		/**
		 * Encodes a revision snapshot.
		 *
		 * @param array<int, array<array<mixed>>> $items Items per note id.
		 * @return string JSON.
		 */
		private static function encode_snapshot( $items ) {
			$notes = array();
			foreach ( $items as $note_id => $list ) {
				$notes[ (string) $note_id ] = json_decode( Gutenberg_Suggestion_Content::encode( $list ), true );
			}
			return (string) wp_json_encode( array( 'notes' => $notes ) );
		}

		/**
		 * Unions two anchor indexes.
		 *
		 * @param array<int, array<string, true>> $a Index.
		 * @param array<int, array<string, true>> $b Index.
		 * @return array<int, array<string, true>> Index.
		 */
		private static function merge_indexes( $a, $b ) {
			foreach ( $b as $note_id => $kinds ) {
				$a[ $note_id ] = isset( $a[ $note_id ] ) ? $a[ $note_id ] + $kinds : $kinds;
			}
			return $a;
		}

		/**
		 * The status of a note, `pending` when unset.
		 *
		 * @param int $note_id Note ID.
		 * @return string
		 */
		private static function status_of( $note_id ) {
			$status = self::meta_string( $note_id, '_wp_suggestion_status' );
			return '' === $status ? 'pending' : $status;
		}

		/**
		 * A note's meta value as a string, empty when unset.
		 *
		 * @param int    $note_id Note ID.
		 * @param string $key     Meta key.
		 * @return string
		 */
		private static function meta_string( $note_id, $key ): string {
			$value = get_comment_meta( $note_id, $key, true );
			return is_scalar( $value ) ? (string) $value : '';
		}

		/**
		 * The anchor kind a note's payload is held by, matching the editor's
		 * note collector: `inline`, a structural marker type, `pending-attributes`
		 * for an attribute proposal, or `post` for a post field (no anchor).
		 *
		 * @param mixed $payload Decoded `_wp_suggestion` payload.
		 * @return string|null Anchor kind, or null for an unreadable payload.
		 */
		private static function anchor_kind( $payload ) {
			if ( ! is_array( $payload ) || ! isset( $payload['operations'] ) || ! is_array( $payload['operations'] ) ) {
				return null;
			}
			$structural = array(
				'block-remove'       => 'pending-remove',
				'block-insert-after' => 'pending-insert',
				'block-move'         => 'pending-move',
			);
			$types      = array();
			foreach ( $payload['operations'] as $operation ) {
				if ( is_array( $operation ) && isset( $operation['type'] ) && is_string( $operation['type'] ) ) {
					$types[] = $operation['type'];
				}
			}
			foreach ( $types as $type ) {
				if ( isset( $structural[ $type ] ) ) {
					return $structural[ $type ];
				}
			}
			if ( in_array( 'inline-suggestion', $types, true ) ) {
				return 'inline';
			}
			if ( in_array( 'post-attribute-set', $types, true ) ) {
				return 'post';
			}
			return 'pending-attributes';
		}

		/**
		 * Whether a post holds every value a post-field suggestion proposes.
		 *
		 * @param WP_Post      $post    Post.
		 * @param array<mixed> $payload Decoded payload.
		 * @return bool
		 */
		private static function post_holds_proposal( $post, $payload ) {
			if ( ! isset( $payload['operations'] ) || ! is_array( $payload['operations'] ) ) {
				return false;
			}
			$fields = array(
				'title'   => 'post_title',
				'excerpt' => 'post_excerpt',
				'slug'    => 'post_name',
			);
			$found  = false;
			foreach ( $payload['operations'] as $operation ) {
				if ( ! is_array( $operation ) || ! isset( $operation['type'], $operation['attribute'] ) || 'post-attribute-set' !== $operation['type'] || ! array_key_exists( 'after', $operation ) ) {
					continue;
				}
				$found     = true;
				$attribute = $operation['attribute'];
				$after     = $operation['after'];
				if ( ! is_string( $attribute ) ) {
					return false;
				}
				if ( isset( $fields[ $attribute ] ) ) {
					if ( ! is_string( $after ) || $post->{ $fields[ $attribute ] } !== $after ) {
						return false;
					}
					continue;
				}
				if ( 'featured_media' === $attribute ) {
					if ( (int) get_post_thumbnail_id( $post ) !== ( is_scalar( $after ) ? (int) $after : 0 ) ) {
						return false;
					}
					continue;
				}
				if ( 'meta' === $attribute ) {
					$key = isset( $operation['key'] ) && is_string( $operation['key'] ) ? $operation['key'] : '';
					if ( '' === $key || ! self::values_match( get_post_meta( $post->ID, $key, true ), $after ) ) {
						return false;
					}
					continue;
				}
				if ( ! self::post_holds_terms( $post, $attribute, $after ) ) {
					return false;
				}
			}
			return $found;
		}

		/**
		 * Whether a post's terms in the taxonomy exposed as `$rest_base` are
		 * exactly the proposed ones (term ids, or `{ name }` for a term the
		 * proposal creates).
		 *
		 * @param WP_Post $post      Post.
		 * @param string  $rest_base Taxonomy REST base.
		 * @param mixed   $proposed  Proposed terms.
		 * @return bool
		 */
		private static function post_holds_terms( $post, $rest_base, $proposed ) {
			if ( ! is_array( $proposed ) ) {
				return false;
			}
			foreach ( get_object_taxonomies( $post->post_type, 'objects' ) as $taxonomy ) {
				if ( empty( $taxonomy->show_in_rest ) || ( $taxonomy->rest_base ? $taxonomy->rest_base : $taxonomy->name ) !== $rest_base ) {
					continue;
				}
				$terms = wp_get_object_terms( $post->ID, $taxonomy->name );
				if ( is_wp_error( $terms ) || count( $terms ) !== count( $proposed ) ) {
					return false;
				}
				$ids   = wp_list_pluck( $terms, 'term_id' );
				$names = array_map( 'strtolower', array_filter( wp_list_pluck( $terms, 'name' ), 'is_string' ) );
				foreach ( $proposed as $term ) {
					if ( is_int( $term ) ? ! in_array( $term, $ids, true ) : ! ( is_array( $term ) && isset( $term['name'] ) && is_scalar( $term['name'] ) && in_array( strtolower( (string) $term['name'] ), $names, true ) ) ) {
						return false;
					}
				}
				return true;
			}
			return false;
		}

		/**
		 * Loose comparison of a stored meta value with a proposed one.
		 *
		 * @param mixed $stored   Stored value.
		 * @param mixed $proposed Proposed value.
		 * @return bool
		 */
		private static function values_match( $stored, $proposed ) {
			if ( is_scalar( $proposed ) || null === $proposed ) {
				$expected = is_bool( $proposed ) ? ( $proposed ? '1' : '' ) : (string) $proposed;
				return is_scalar( $stored ) && strval( $stored ) === $expected;
			}
			return maybe_serialize( $stored ) === maybe_serialize( $proposed );
		}

		/**
		 * Writes a final status and resolves the note.
		 *
		 * The note keeps its thread; its comment status goes `approved`, the same
		 * resolved state a reviewer's manual resolve gives it, and nobody is
		 * emailed about it. A decided note's stored proposal is dropped: it is
		 * now real content, or gone.
		 *
		 * @param int    $note_id Note ID.
		 * @param string $status  Final status.
		 * @param int    $user_id User whose write resolved it.
		 */
		private static function resolve( $note_id, $status, $user_id ): void {
			gutenberg_update_suggestion_server_meta( $note_id, '_wp_suggestion_status', $status );
			gutenberg_update_suggestion_server_meta( $note_id, '_wp_suggestion_resolved_by', $user_id );
			if ( 'outdated' !== $status ) {
				gutenberg_delete_suggestion_server_meta( $note_id, '_wp_suggestion_content' );
				gutenberg_delete_suggestion_server_meta( $note_id, '_wp_suggestion_extraction_skipped' );
			}

			/*
			 * Approving a comment emails the post author about it as a new
			 * comment, and leaves that notification hooked for every later
			 * status change in the request. A decided suggestion is not a new
			 * note.
			 */
			$was_hooked = has_action( 'wp_set_comment_status', 'wp_new_comment_notify_postauthor' );
			$silence    = static function ( $notify, $comment_id ) use ( $note_id ) {
				return is_numeric( $comment_id ) && (int) $comment_id === (int) $note_id ? false : $notify;
			};
			add_filter( 'notify_post_author', $silence, PHP_INT_MAX, 2 );
			wp_set_comment_status( $note_id, 'approve' );
			remove_filter( 'notify_post_author', $silence, PHP_INT_MAX );
			if ( false === $was_hooked ) {
				remove_action( 'wp_set_comment_status', 'wp_new_comment_notify_postauthor' );
			}

			$note = get_comment( $note_id );
			/**
			 * Fires when a post save makes a suggestion's outcome final.
			 *
			 * @since 7.3.0
			 *
			 * @param int    $note_id Note ID.
			 * @param string $status  Final status: `applied`, `rejected` or `outdated`.
			 * @param int    $post_id ID of the post the note belongs to.
			 * @param int    $user_id User whose write made it final, 0 when there is none.
			 */
			do_action( 'gutenberg_suggestion_finalized', $note_id, $status, $note ? (int) $note->comment_post_ID : 0, $user_id );
		}

		/**
		 * Whether the post has a provisional decision waiting for a save. Covers
		 * post-field suggestions, which leave nothing in the content to probe.
		 *
		 * @param int $post_id Post ID.
		 * @return bool
		 */
		private static function has_provisional_notes( $post_id ) {
			return (bool) get_comments(
				array(
					'post_id'    => $post_id,
					'type'       => 'note',
					'parent'     => 0,
					'status'     => 'hold',
					'count'      => true,
					'meta_query' => array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_query
						array(
							'key'     => '_wp_suggestion_status',
							'value'   => gutenberg_get_provisional_suggestion_statuses(),
							'compare' => 'IN',
						),
					),
				)
			);
		}
	}
}
