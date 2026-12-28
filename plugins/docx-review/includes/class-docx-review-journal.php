<?php
/**
 * Undoing an import that did not finish.
 *
 * @package docx-review
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Makes an import all or nothing, without touching the work of anyone else.
 *
 * Before an import changes anything, the journal stores how the post was, and
 * a token. Everything the import creates carries the token, and only what
 * carries it is ever deleted. Before each change, the journal stores what is
 * about to be written. A field is only put back while it still holds exactly
 * that: in doubt, what is in the post now stays. The import is undone when it fails, when PHP
 * ends early (a time or memory limit) and, when PHP could not even do that,
 * as soon as somebody opens a post or imports again, or an hour later.
 *
 * The import holds a lock of the database, which ends with its connection. So
 * a free lock means that nothing runs any more. Where the database has no such
 * locks, or where `$wpdb` is not the one of WordPress, only the hour counts: a
 * class such as HyperDB can ask one server for the lock and another one whether
 * it is free.
 *
 * Restoring writes to the database directly: a plugin's hook may be what made
 * the import fail, and it would fail again.
 */
class Docx_Review_Journal {

	const OPTION     = 'docx_review_import_';
	const META_TOKEN = '_docx_review_import';
	const HOOK       = 'docx_review_sweep';
	const MAX_AGE    = HOUR_IN_SECONDS;

	/**
	 * Columns of the post that an import changes.
	 */
	const COLUMNS = array( 'post_content', 'post_title', 'post_status', 'post_name', 'post_date', 'post_date_gmt', 'post_modified', 'post_modified_gmt' );

	/**
	 * Token of this import, 32 hexadecimal digits.
	 *
	 * @var string
	 */
	private $token;

	/**
	 * What is stored.
	 *
	 * @var array<string, mixed>
	 */
	private $data;

	/**
	 * The post the import created, or 0.
	 *
	 * @var int
	 */
	private $new_post = 0;

	/**
	 * Memory for undoing after the memory limit was reached.
	 *
	 * @var string
	 */
	private $reserve = '';

	/**
	 * Whether the import still can be undone.
	 *
	 * @var bool
	 */
	private $is_open = true;

	/**
	 * Constructor.
	 *
	 * @param string               $token Token.
	 * @param array<string, mixed> $data  What is stored.
	 */
	private function __construct( $token, array $data ) {
		$this->token = $token;
		$this->data  = $data;
	}

	/**
	 * Registers the clean-up of imports that ended early.
	 */
	public static function register() {
		add_action( self::HOOK, array( __CLASS__, 'sweep' ) );
		// Before an editor reads the post.
		add_action( 'load-post.php', array( __CLASS__, 'sweep' ) );
		add_action( 'load-site-editor.php', array( __CLASS__, 'sweep' ) );
	}

	/**
	 * Starts a journal.
	 *
	 * @param int $post_id Post that is imported into, or 0 for a new one.
	 * @return self|WP_Error An error when another import into the post is open.
	 */
	public static function open( $post_id ) {
		self::sweep();
		self::use_main_server();
		$data   = array(
			'started'   => time(),
			'post'      => $post_id,
			'before'    => array(),
			'wrote'     => array(),
			'footnotes' => null,
			'notes'     => array(),
			'file'      => null,
		);
		$before = $post_id ? self::row( $post_id ) : null;
		if ( $before ) {
			$data['before']    = $before;
			$data['footnotes'] = self::footnotes_of( $post_id );
			$data['notes']     = self::notes_of( $post_id );
		}
		$journal = new self( bin2hex( random_bytes( 16 ) ), $data );
		$journal->lock();
		$journal->save();
		if ( $post_id && $journal->is_second() ) {
			$journal->is_open = false;
			$journal->close();
			return new WP_Error( 'docx_review_import_open', __( 'Another import into this post is not finished yet. Try again later, or import the file into a new post.', 'docx-review' ), array( 'status' => 409 ) );
		}
		wp_schedule_single_event( time() + self::MAX_AGE + MINUTE_IN_SECONDS, self::HOOK );

		$journal->reserve = str_repeat( 'x', 2 * MB_IN_BYTES );
		$journal->watch( 'add_filter' );
		register_shutdown_function( array( $journal, 'shutdown' ) );
		return $journal;
	}

	/**
	 * Adds or removes the hooks that say what WordPress writes for the import.
	 *
	 * @param callable $change `add_filter` or `remove_filter`.
	 */
	private function watch( $change ) {
		$change( '_wp_put_post_revision', array( $this, 'mark_revision' ), 10, 2 );
		$change( 'pre_post_update', array( $this, 'will_update' ), PHP_INT_MAX, 2 );
		$change( 'wp_revisions_to_keep', array( $this, 'keep_revisions' ), PHP_INT_MAX, 2 );
		$change( 'added_comment_meta', array( $this, 'note_meta_changed' ), 10, 4 );
		$change( 'updated_comment_meta', array( $this, 'note_meta_changed' ), 10, 4 );
		$change( 'deleted_comment_meta', array( $this, 'note_meta_changed' ), 10, 4 );
		$change( 'transition_comment_status', array( $this, 'note_status_changed' ), 10, 3 );
	}

	/**
	 * Whether an import into the same post started before this one and is not
	 * over. Both are stored by now, so of two at once, only one goes on.
	 *
	 * @return bool
	 */
	private function is_second() {
		foreach ( self::stored() as $journal ) {
			if ( $journal->token === $this->token ) {
				return false;
			}
			if ( (int) $journal->data['post'] === (int) $this->data['post'] && ! $journal->is_over() ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * The journals in the database, from the oldest on.
	 *
	 * @return self[]
	 */
	private static function stored() {
		global $wpdb;
		$journals = array();
		foreach ( $wpdb->get_results( $wpdb->prepare( "SELECT option_name, option_value FROM $wpdb->options WHERE option_name LIKE %s ORDER BY option_id", $wpdb->esc_like( self::OPTION ) . '%' ) ) as $option ) {
			$token = substr( $option->option_name, strlen( self::OPTION ) );
			$data  = json_decode( $option->option_value, true );
			if ( preg_match( '/^[0-9a-f]{32}\z/', $token ) && is_array( $data ) && isset( $data['started'], $data['post'], $data['before'], $data['notes'] ) ) {
				$journals[] = new self( $token, $data + array( 'wrote' => array() ) );
			}
		}
		return $journals;
	}

	/**
	 * Reads from the main database server from here on: a copy may be behind.
	 */
	private static function use_main_server() {
		global $wpdb;
		if ( method_exists( $wpdb, 'send_reads_to_masters' ) ) {
			$wpdb->send_reads_to_masters();
		}
	}

	/**
	 * A post as it is in the database now, whatever a cache says.
	 *
	 * @param int $post_id Post ID.
	 * @return array<string, string>|null
	 */
	private static function row( $post_id ) {
		global $wpdb;
		$row = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM $wpdb->posts WHERE ID = %d", $post_id ), ARRAY_A );
		return $row ? array_intersect_key( $row, array_flip( self::COLUMNS ) ) : null;
	}

	/**
	 * The stored footnotes of a post, as they are in the database now.
	 *
	 * @param int $post_id Post ID.
	 * @return string|null
	 */
	private static function footnotes_of( $post_id ) {
		global $wpdb;
		return $wpdb->get_var( $wpdb->prepare( "SELECT meta_value FROM $wpdb->postmeta WHERE post_id = %d AND meta_key = 'footnotes' ORDER BY meta_id LIMIT 1", $post_id ) );
	}

	/**
	 * A row with a hash for its content, so that the journal stays small.
	 *
	 * @param array<string, string> $row Row.
	 * @return array<string, string>
	 */
	private static function hashed( array $row ) {
		$row['post_content'] = hash( 'sha256', $row['post_content'] );
		return $row;
	}

	/**
	 * Whether nobody saved a post since. A save always has a new date, even one
	 * that leaves the text alone.
	 *
	 * @param array<string, string> $row   Row.
	 * @param array<string, string> $other Another state of it.
	 * @return bool
	 */
	private static function is_same( array $row, array $other ) {
		foreach ( array( 'post_content', 'post_title', 'post_status', 'post_modified', 'post_modified_gmt' ) as $column ) {
			if ( ! isset( $other[ $column ] ) || (string) $row[ $column ] !== (string) $other[ $column ] ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * The states of the notes already on a post: replacing its content makes
	 * WordPress close the suggestions that are no longer in it.
	 *
	 * @param int $post_id Post ID.
	 * @return array<int, array<string, mixed>>
	 */
	private static function notes_of( $post_id ) {
		global $wpdb;
		$notes = array();
		foreach ( $wpdb->get_results( $wpdb->prepare( "SELECT comment_ID, comment_approved FROM $wpdb->comments WHERE comment_post_ID = %d AND comment_type = 'note'", $post_id ) ) as $note ) {
			$notes[ (int) $note->comment_ID ] = array(
				'approved' => $note->comment_approved,
				'meta'     => $wpdb->get_results( $wpdb->prepare( "SELECT meta_key, meta_value FROM $wpdb->commentmeta WHERE comment_id = %d AND meta_key LIKE %s", $note->comment_ID, $wpdb->esc_like( '_wp_suggestion' ) . '%' ), ARRAY_A ),
			);
		}
		return $notes;
	}

	/**
	 * Takes the lock that says that this import runs.
	 */
	private function lock() {
		global $wpdb;
		$this->data['locked'] = false;
		/**
		 * Filters whether locks of the database tell if an import still runs.
		 * Without them, an import that was cut off is undone an hour later.
		 * Return false when queries can go to different database servers.
		 *
		 * @param bool $use_locks Default: true for the database class of
		 *                        WordPress, false for any other.
		 */
		if ( ! apply_filters( 'docx_review_use_database_locks', 'wpdb' === get_class( $wpdb ) ) ) {
			return;
		}
		$shown                = $wpdb->suppress_errors();
		$this->data['locked'] = '1' === $wpdb->get_var( $wpdb->prepare( 'SELECT GET_LOCK( %s, 0 )', self::OPTION . $this->token ) );
		$wpdb->suppress_errors( $shown );
	}

	/**
	 * Whether the import has surely ended.
	 *
	 * @return bool
	 */
	private function is_over() {
		global $wpdb;
		if ( $this->data['started'] <= time() - self::MAX_AGE ) {
			return true;
		}
		if ( empty( $this->data['locked'] ) ) {
			return false;
		}
		$shown   = $wpdb->suppress_errors();
		$is_free = '1' === $wpdb->get_var( $wpdb->prepare( 'SELECT IS_FREE_LOCK( %s )', self::OPTION . $this->token ) );
		$wpdb->suppress_errors( $shown );
		return $is_free;
	}

	/**
	 * Whether nobody undid the import while it ran, which can happen when the
	 * database connection, and the lock with it, was lost for a moment.
	 *
	 * @return bool
	 */
	public function is_intact() {
		global $wpdb;
		return (bool) $wpdb->get_var( $wpdb->prepare( "SELECT 1 FROM $wpdb->options WHERE option_name = %s", self::OPTION . $this->token ) );
	}

	/**
	 * Stores the journal, without loading it on every page.
	 */
	private function save() {
		update_option( self::OPTION . $this->token, wp_json_encode( $this->data ), false );
	}

	/**
	 * Meta for what the import creates.
	 *
	 * @return array<string, string>
	 */
	public function mark() {
		return array( self::META_TOKEN => $this->token );
	}

	/**
	 * Marks a revision as created by the import.
	 *
	 * @param int $revision_id Revision ID.
	 * @param int $post_id     Post it is of.
	 */
	public function mark_revision( $revision_id, $post_id = 0 ) {
		// A hook of another plugin may save other posts too.
		$is_ours = $this->data['post']
			? (int) $post_id === (int) $this->data['post']
			: get_post_meta( $post_id, self::META_TOKEN, true ) === $this->token;
		if ( $this->is_open && $is_ours ) {
			// Not add_post_meta(), which writes to a revision's parent.
			add_metadata( 'post', $revision_id, self::META_TOKEN, $this->token, true );
		}
	}

	/**
	 * Notes the post the import created, as it is before anyone can see it.
	 *
	 * @param int $post_id Post ID.
	 */
	public function created( $post_id ) {
		$this->new_post        = $post_id;
		$this->data['created'] = self::hashed( (array) self::row( $post_id ) );
		$this->save();
	}

	/**
	 * Notes what is about to be written to the post, and stops the import when
	 * someone else saved the post since it began.
	 *
	 * @param int                   $post_id Post ID.
	 * @param array<string, string> $data    Row, as it goes to the database.
	 * @throws Docx_Review_Conflict When the post was changed.
	 */
	public function will_update( $post_id, $data ) {
		$own_post = $this->data['post'] ? (int) $this->data['post'] : $this->new_post;
		if ( ! $this->is_open || ! $own_post || (int) $post_id !== $own_post ) {
			return;
		}
		if ( ! $this->data['wrote'] ) {
			$this->check_unchanged( $post_id );
		}
		$this->data['wrote'] = self::hashed( array_intersect_key( $data, array_flip( self::COLUMNS ) ) );
		$this->save();
	}

	/**
	 * Stops the import when the post is not as it was when it began.
	 *
	 * @param int $post_id Post ID.
	 * @throws Docx_Review_Conflict When it is not.
	 */
	private function check_unchanged( $post_id ) {
		$row = self::row( $post_id );
		if ( $this->data['before'] ) {
			$is_unchanged = $row && self::is_same( $row, $this->data['before'] );
		} else {
			$is_unchanged = $row && ! empty( $this->data['created'] ) && self::is_same( self::hashed( $row ), $this->data['created'] );
		}
		if ( ! $is_unchanged || ! $this->is_intact() ) {
			throw new Docx_Review_Conflict( 'The post was changed during the import.' );
		}
	}

	/**
	 * Writes the footnotes of the post.
	 *
	 * @param int         $post_id Post ID.
	 * @param string|null $value   JSON, or null for none.
	 * @throws Docx_Review_Conflict When the post was changed.
	 */
	public function write_footnotes( $post_id, $value ) {
		$this->check_unchanged( $post_id );
		if ( self::footnotes_of( $post_id ) !== $this->data['footnotes'] ) {
			throw new Docx_Review_Conflict( 'The footnotes were changed during the import.' );
		}
		$this->data['wrote_footnotes'] = array( 'value' => $value );
		$this->save();
		if ( null === $value ) {
			delete_post_meta( $post_id, 'footnotes' );
		} else {
			update_post_meta( $post_id, 'footnotes', wp_slash( $value ) );
		}
		// WordPress may have changed it on the way.
		$stored = self::footnotes_of( $post_id );
		if ( $stored !== $value ) {
			$this->data['wrote_footnotes'] = array( 'value' => $stored );
			$this->save();
		}
	}

	/**
	 * Keeps old revisions of the post until the import is complete. WordPress
	 * deletes the oldest ones when a post is saved, and they could not be
	 * brought back. The next save does it.
	 *
	 * @param int     $number Number of revisions to keep, or -1 for all.
	 * @param WP_Post $post   Post.
	 * @return int
	 */
	public function keep_revisions( $number, $post ) {
		return (int) $number && $post instanceof WP_Post && (int) $post->ID === (int) $this->data['post'] ? -1 : $number;
	}

	/**
	 * Notes a change WordPress makes to a note that was on the post before, such
	 * as closing a suggestion that is no longer in the content.
	 *
	 * @param int|int[] $meta_id Unused.
	 * @param int       $note_id Note ID.
	 * @param string    $key     Meta key.
	 * @param mixed     $value   Meta value.
	 */
	public function note_meta_changed( $meta_id, $note_id, $key, $value ) {
		if ( isset( $this->data['notes'][ $note_id ] ) && 0 === strpos( $key, '_wp_suggestion' ) ) {
			$this->data['wrote_notes'][ $note_id ][ $key ] = 'deleted_comment_meta' === current_action() ? null : (string) maybe_serialize( $value );
		}
	}

	/**
	 * Notes a change of a note's status.
	 *
	 * @param string     $status  Unused.
	 * @param string     $old     Unused.
	 * @param WP_Comment $comment Comment.
	 */
	public function note_status_changed( $status, $old, $comment ) {
		if ( isset( $this->data['notes'][ $comment->comment_ID ] ) ) {
			$this->data['wrote_notes'][ $comment->comment_ID ]['approved'] = (string) $comment->comment_approved;
		}
	}

	/**
	 * Notes the original's file name. Call before the file is written.
	 *
	 * @param array<string, mixed> $source Description of the file.
	 */
	public function will_write( array $source ) {
		$this->data['file'] = $source;
		$this->save();
	}

	/**
	 * Ends the journal: the post has the new content, so nothing is undone
	 * from here on.
	 */
	public function commit() {
		$this->is_open = false;
		$this->close();
	}

	/**
	 * Undoes the import when PHP ends before it did.
	 */
	public function shutdown() {
		if ( ! $this->is_open ) {
			return;
		}
		$this->reserve = '';
		if ( function_exists( 'set_time_limit' ) ) {
			set_time_limit( 60 );
		}
		$this->undo();
	}

	/**
	 * Undoes the import: deletes what it created and puts back what it
	 * changed. Does nothing after `commit()`.
	 *
	 * @return bool Whether someone else saved the post in the meantime, so that
	 *              it stays as it is now.
	 */
	public function undo() {
		if ( ! $this->is_open ) {
			return false;
		}
		$this->is_open = false;
		self::use_main_server();
		// Should this be cut off too, the next clean-up knows as much.
		$this->save();
		$is_kept = $this->settle( true );
		$this->close();
		return $is_kept;
	}

	/**
	 * Undoes imports that ended without a chance to do so.
	 *
	 * By now someone may have worked on the post. Where the content of the
	 * import is in it, the import is as good as complete, and all of it stays.
	 */
	public static function sweep() {
		$journals = self::stored();
		if ( $journals ) {
			self::use_main_server();
		}
		foreach ( $journals as $journal ) {
			if ( $journal->is_over() && $journal->is_intact() ) {
				$journal->settle( false );
				$journal->close();
			}
		}
	}

	/**
	 * Undoes the import as far as nobody else has worked on its result.
	 *
	 * @param bool $take_back Whether to take back content that the import wrote.
	 * @return bool Whether someone else saved the post in the meantime.
	 */
	private function settle( $take_back ) {
		$post_id = $this->data['post'] ? (int) $this->data['post'] : $this->find_new_post();
		$row     = $post_id ? self::row( $post_id ) : null;
		if ( ! $row ) {
			$this->delete_created();
			return false;
		}
		$wrote   = $this->data['wrote'];
		$is_ours = $wrote && self::is_same( self::hashed( $row ), $wrote );

		if ( ! $this->data['post'] ) {
			$created = isset( $this->data['created'] ) ? $this->data['created'] : null;
			if ( ( $is_ours && $take_back || self::is_untouched( $row, $created ) ) && ! $this->has_work_of_others( $post_id ) ) {
				$this->delete_created( $post_id );
				return false;
			}
			if ( $wrote && ( ! $created || ! self::is_same( self::hashed( $row ), $created ) ) ) {
				$this->adopt_file( $post_id, $is_ours );
			} else {
				$this->delete_created();
			}
			return true;
		}

		$is_before = self::is_same( $row, $this->data['before'] );
		if ( $wrote && ! $is_before && ( ! $take_back || ! $is_ours || ! $this->restore_post( $post_id, $row ) ) ) {
			$this->adopt_file( $post_id, $is_ours );
			return true;
		}
		// The content of the import is not in the post, or not any more.
		$this->restore_footnotes( $post_id );
		if ( $wrote ) {
			$this->restore_notes();
		}
		$this->delete_created();
		return ! $wrote && ! $is_before;
	}

	/**
	 * Whether a new post is as the import made it.
	 *
	 * @param array<string, string>      $row     Row.
	 * @param array<string, string>|null $created The row at first, if it was stored.
	 * @return bool
	 */
	private static function is_untouched( array $row, $created ) {
		return $created
			? self::is_same( self::hashed( $row ), $created )
			: '' === $row['post_content'] && 'draft' === $row['post_status'] && $row['post_date'] === $row['post_modified'];
	}

	/**
	 * Whether somebody added something to the post the import created, such as
	 * a note, a file or an autosave.
	 *
	 * @param int $post_id Post ID.
	 * @return bool
	 */
	private function has_work_of_others( $post_id ) {
		global $wpdb;
		return (bool) $wpdb->get_var( $wpdb->prepare( "SELECT 1 FROM $wpdb->posts p LEFT JOIN $wpdb->postmeta m ON m.post_id = p.ID AND m.meta_key = %s AND m.meta_value = %s WHERE p.post_parent = %d AND m.meta_id IS NULL LIMIT 1", self::META_TOKEN, $this->token, $post_id ) )
			|| (bool) $wpdb->get_var( $wpdb->prepare( "SELECT 1 FROM $wpdb->comments c LEFT JOIN $wpdb->commentmeta m ON m.comment_id = c.comment_ID AND m.meta_key = %s AND m.meta_value = %s WHERE c.comment_post_ID = %d AND m.meta_id IS NULL LIMIT 1", self::META_TOKEN, $this->token, $post_id ) );
	}

	/**
	 * Gives the post its original, when the content of the import stays.
	 *
	 * @param int  $post_id Post ID.
	 * @param bool $is_ours Whether the content is exactly that of the import.
	 */
	private function adopt_file( $post_id, $is_ours ) {
		$file = $this->data['file'];
		if ( ! $file ) {
			return;
		}
		if ( $is_ours || ! Docx_Review_Storage::source( $post_id ) ) {
			Docx_Review_Storage::attach( $post_id, $file );
		} else {
			// It has one, and nothing says which of the two its text is from.
			Docx_Review_Storage::remove( $file );
		}
	}

	/**
	 * The post the import created.
	 *
	 * @return int Post ID, or 0.
	 */
	private function find_new_post() {
		foreach ( $this->created_posts() as $post_id ) {
			if ( ! in_array( get_post_type( $post_id ), array( 'attachment', 'revision', false ), true ) ) {
				return $post_id;
			}
		}
		return 0;
	}

	/**
	 * Posts, attachments and revisions with the token.
	 *
	 * @return int[]
	 */
	private function created_posts() {
		global $wpdb;
		return array_map( 'intval', $wpdb->get_col( $wpdb->prepare( "SELECT post_id FROM $wpdb->postmeta WHERE meta_key = %s AND meta_value = %s", self::META_TOKEN, $this->token ) ) );
	}

	/**
	 * Deletes what carries the token, and the file.
	 *
	 * @param int $new_post The post the import created, when that goes too.
	 */
	private function delete_created( $new_post = 0 ) {
		global $wpdb;
		$notes = $wpdb->get_col( $wpdb->prepare( "SELECT comment_id FROM $wpdb->commentmeta WHERE meta_key = %s AND meta_value = %s ORDER BY comment_id DESC", self::META_TOKEN, $this->token ) );
		foreach ( $notes as $note_id ) {
			$this->attempt( 'wp_delete_comment', array( (int) $note_id, true ) );
		}
		$images = array();
		foreach ( $this->created_posts() as $post_id ) {
			$type = get_post_type( $post_id );
			if ( 'attachment' === $type ) {
				$images[] = $post_id;
			} elseif ( 'revision' === $type ) {
				$this->attempt( 'wp_delete_post_revision', array( $post_id ) );
			}
		}
		if ( $new_post ) {
			$this->attempt( 'wp_delete_post', array( $new_post, true ) );
		}
		// Last, so that only content that stays can still show them.
		foreach ( $images as $image_id ) {
			if ( ! self::is_used( $image_id ) ) {
				$this->attempt( 'wp_delete_attachment', array( $image_id, true ) );
			}
		}
		if ( ! empty( $this->data['file'] ) ) {
			Docx_Review_Storage::remove( $this->data['file'] );
		}
	}

	/**
	 * Whether some content shows an image, which anyone can find in the media
	 * library while an import runs.
	 *
	 * @param int $image_id Attachment ID.
	 * @return bool
	 */
	private static function is_used( $image_id ) {
		global $wpdb;
		$name = pathinfo( (string) get_attached_file( $image_id ), PATHINFO_FILENAME );
		// Large images get a smaller copy with this ending.
		$name = preg_replace( '/-scaled\z/', '', $name );
		return '' !== $name && $wpdb->get_var( $wpdb->prepare( "SELECT 1 FROM $wpdb->posts WHERE post_content LIKE %s LIMIT 1", '%' . $wpdb->esc_like( '/' . $name ) . '%' ) )
			|| $wpdb->get_var( $wpdb->prepare( "SELECT 1 FROM $wpdb->postmeta WHERE meta_key = '_thumbnail_id' AND meta_value = %s LIMIT 1", $image_id ) );
	}

	/**
	 * Calls a function whatever another plugin's hook throws, so that one
	 * failure does not stop the rest of the clean-up.
	 *
	 * @param callable $callback Function.
	 * @param mixed[]  $args     Its arguments.
	 */
	private function attempt( $callback, array $args ) {
		try {
			call_user_func_array( $callback, $args );
		} catch ( Throwable $error ) {
			// phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log
			error_log( 'Docx Review could not undo part of an import: ' . $error->getMessage() );
		}
	}

	/**
	 * Puts back the fields of the post that hold what the import wrote.
	 *
	 * @param int                   $post_id Post ID.
	 * @param array<string, string> $row     The post as it is now.
	 * @return bool False when someone saved the post at this very moment.
	 */
	private function restore_post( $post_id, array $row ) {
		global $wpdb;
		$fields = array();
		foreach ( self::hashed( $row ) as $column => $value ) {
			if ( isset( $this->data['wrote'][ $column ] ) && (string) $this->data['wrote'][ $column ] === (string) $value ) {
				$fields[ $column ] = $this->data['before'][ $column ];
			}
		}
		$where   = array(
			'ID'                => $post_id,
			'post_content'      => $row['post_content'],
			'post_status'       => $row['post_status'],
			'post_modified'     => $row['post_modified'],
			'post_modified_gmt' => $row['post_modified_gmt'],
		);
		$changed = $wpdb->update( $wpdb->posts, $fields, $where );
		clean_post_cache( $post_id );
		return (bool) $changed;
	}

	/**
	 * Puts the footnotes back, if they are still those of the import.
	 *
	 * @param int $post_id Post ID.
	 */
	private function restore_footnotes( $post_id ) {
		global $wpdb;
		$before = $this->data['footnotes'];
		if ( ! isset( $this->data['wrote_footnotes'] ) ) {
			return;
		}
		$wrote = $this->data['wrote_footnotes']['value'];
		if ( $wrote === $before || self::footnotes_of( $post_id ) !== $wrote ) {
			return;
		}
		// phpcs:disable WordPress.DB.SlowDBQuery.slow_db_query_meta_key, WordPress.DB.SlowDBQuery.slow_db_query_meta_value
		$where = array(
			'post_id'    => $post_id,
			'meta_key'   => 'footnotes',
			'meta_value' => $wrote,
		);
		if ( null === $wrote ) {
			$wpdb->insert( $wpdb->postmeta, array( 'meta_value' => $before ) + $where );
		} elseif ( null === $before ) {
			$wpdb->delete( $wpdb->postmeta, $where );
		} else {
			$wpdb->update( $wpdb->postmeta, array( 'meta_value' => $before ), $where );
		}
		// phpcs:enable
		wp_cache_delete( $post_id, 'post_meta' );
	}

	/**
	 * Puts back the states of notes that changed because the import replaced the
	 * content, where nobody has decided otherwise since.
	 */
	private function restore_notes() {
		global $wpdb;
		foreach ( isset( $this->data['wrote_notes'] ) ? $this->data['wrote_notes'] : array() as $note_id => $wrote ) {
			$note_id = (int) $note_id;
			$note    = $this->data['notes'][ $note_id ];
			$before  = array_column( $note['meta'], 'meta_value', 'meta_key' );
			$now     = array_column( $wpdb->get_results( $wpdb->prepare( "SELECT meta_key, meta_value FROM $wpdb->commentmeta WHERE comment_id = %d", $note_id ), ARRAY_A ), 'meta_value', 'meta_key' );
			if ( isset( $wrote['approved'] ) ) {
				$wpdb->update(
					$wpdb->comments,
					array( 'comment_approved' => $note['approved'] ),
					array(
						'comment_ID'       => $note_id,
						'comment_approved' => $wrote['approved'],
					)
				);
				unset( $wrote['approved'] );
			}
			foreach ( $wrote as $key => $value ) {
				if ( ( isset( $now[ $key ] ) ? $now[ $key ] : null ) !== $value ) {
					// The state of a note is one thing: it stays as it is now.
					continue 2;
				}
			}
			foreach ( $wrote as $key => $value ) {
				// phpcs:disable WordPress.DB.SlowDBQuery.slow_db_query_meta_key, WordPress.DB.SlowDBQuery.slow_db_query_meta_value
				$where = array(
					'comment_id' => $note_id,
					'meta_key'   => $key,
				);
				$old   = array( 'meta_value' => isset( $before[ $key ] ) ? $before[ $key ] : null );
				// phpcs:enable
				if ( ! isset( $before[ $key ] ) ) {
					$wpdb->delete( $wpdb->commentmeta, $where );
				} elseif ( null === $value ) {
					$wpdb->insert( $wpdb->commentmeta, $where + $old );
				} else {
					$wpdb->update( $wpdb->commentmeta, $old, $where );
				}
			}
			wp_cache_delete( $note_id, 'comment_meta' );
			clean_comment_cache( $note_id );
		}
	}

	/**
	 * Removes the journal and the tokens.
	 */
	private function close() {
		global $wpdb;
		$this->reserve = '';
		$this->watch( 'remove_filter' );
		delete_option( self::OPTION . $this->token );
		if ( ! empty( $this->data['locked'] ) ) {
			$wpdb->query( $wpdb->prepare( 'DO RELEASE_LOCK( %s )', self::OPTION . $this->token ) );
		}
		foreach ( array( $wpdb->postmeta, $wpdb->commentmeta ) as $table ) {
			// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- A table name.
			$wpdb->query( $wpdb->prepare( "DELETE FROM $table WHERE meta_key = %s AND meta_value = %s", self::META_TOKEN, $this->token ) );
		}
	}
}
