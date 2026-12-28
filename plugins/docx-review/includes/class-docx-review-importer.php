<?php
/**
 * Importing a converted Word file.
 *
 * @package docx-review
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Stores what the converter made of a Word file: notes, images, footnotes,
 * content and the original.
 *
 * It is all or nothing: see `Docx_Review_Journal`.
 */
class Docx_Review_Importer {

	const MAX_NOTES = 20000;
	const MAX_MEDIA = 2000;

	/**
	 * Largest canvas of an image: 100 megapixels.
	 */
	const MAX_PIXELS = 100000000;

	/**
	 * Images that browsers show, with their extension.
	 */
	const IMAGE_TYPES = array(
		'image/jpeg' => 'jpg',
		'image/png'  => 'png',
		'image/gif'  => 'gif',
		'image/webp' => 'webp',
		'image/avif' => 'avif',
		'image/bmp'  => 'bmp',
	);

	/**
	 * Undoes the import when it does not finish.
	 *
	 * @var Docx_Review_Journal
	 */
	private $journal;

	/**
	 * The original on the server, or null when it is not kept.
	 *
	 * @var array<string, mixed>|null
	 */
	private $source = null;

	/**
	 * Number of images added to the media library.
	 *
	 * @var int
	 */
	private $images = 0;

	/**
	 * Bytes of images this import may still add to the media library.
	 *
	 * @var int
	 */
	private $budget = 0;

	/**
	 * URLs of the stored images, by part.
	 *
	 * @var array<string, string>
	 */
	private $media_urls = array();

	/**
	 * Losses found while storing, by code.
	 *
	 * @var array<string, array<string, mixed>>
	 */
	private $losses = array();

	/**
	 * Runs an import.
	 *
	 * @param array<string, mixed> $data {
	 *     Input. Permissions have been checked by the caller.
	 *
	 *     @type int    $post      Post to replace the content of, or 0 for a new one.
	 *     @type string $post_type Post type of a new post.
	 *     @type string $title     Title, for a post that has none.
	 *     @type string $content   Serialized blocks with temporary note IDs.
	 *     @type array  $notes     Notes (`NoteSpec`).
	 *     @type array  $footnotes Footnotes, each with `id` and `content`.
	 *     @type array  $media     Images, each with `part`, its name in the file, and
	 *                           optionally `data` (base64), else it is read from the file.
	 *     @type string $file      The original file.
	 *     @type string $file_name Its name.
	 *     @type array  $losses    What the converter could not show or keep.
	 *     @type array  $stats     Counts for the report.
	 * }
	 * @return array<string, mixed>|WP_Error
	 */
	public function import( array $data ) {
		wp_raise_memory_limit( 'admin' );
		if ( function_exists( 'set_time_limit' ) ) {
			set_time_limit( 300 );
		}
		$valid = Docx_Review_Storage::validate( $data['file'] );
		if ( is_wp_error( $valid ) ) {
			return $valid;
		}
		$notes = $this->check_notes( $data['notes'] );
		if ( is_wp_error( $notes ) ) {
			return $notes;
		}
		$journal = Docx_Review_Journal::open( $data['post'] );
		if ( is_wp_error( $journal ) ) {
			return $journal;
		}
		$this->journal = $journal;
		try {
			$result = $this->run( $notes, $data );
		} catch ( Docx_Review_Conflict $error ) {
			$this->journal->undo();
			return self::conflict();
		} catch ( Throwable $error ) {
			if ( ! $this->journal->undo() ) {
				throw $error;
			}
			// phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log
			error_log( 'Docx Review could not import a file: ' . $error->getMessage() );
			return self::conflict();
		}
		if ( is_wp_error( $result ) && $this->journal->undo() ) {
			return self::conflict();
		}
		return $result;
	}

	/**
	 * Says that the import failed, and that the post was not put back.
	 *
	 * @return WP_Error
	 */
	private static function conflict() {
		return new WP_Error( 'docx_review_post_changed', __( 'The file was not imported. The post was changed while the import was running, and it stays as it is now. Reload the page to see it, or import the file into a new post.', 'docx-review' ), array( 'status' => 409 ) );
	}

	/**
	 * The steps of an import.
	 *
	 * @param array<int, array<string, mixed>> $notes Notes by temporary ID.
	 * @param array<string, mixed>             $data  See `import()`.
	 * @return array<string, mixed>|WP_Error
	 */
	private function run( array $notes, array $data ) {
		if ( '' === $data['title'] ) {
			// WordPress does not store a post that is empty altogether.
			$data['title'] = sanitize_text_field( pathinfo( $data['file_name'], PATHINFO_FILENAME ) );
		}
		$file = Docx_Review_Storage::describe( $data['file'], $data['file_name'] );
		// A file on the server takes up space like an upload, so it needs the
		// same permission.
		if ( current_user_can( 'upload_files' ) ) {
			$this->journal->will_write( $file );
			$written = Docx_Review_Storage::write( $file, $data['file'] );
			if ( is_wp_error( $written ) ) {
				return $written;
			}
			$this->source = $file;
			$this->budget = Docx_Review_Storage::max_media_size( $file['size'] );
		}

		// A new post drops every proposal in its content, since it cannot have
		// notes yet. So the post comes first, then the notes, then the content.
		$post_id = $data['post'];
		if ( ! $post_id ) {
			$post_id = wp_insert_post(
				wp_slash(
					array(
						'post_type'   => $data['post_type'],
						'post_status' => 'draft',
						'post_title'  => $data['title'],
						'meta_input'  => $this->journal->mark(),
					)
				),
				true
			);
			if ( is_wp_error( $post_id ) ) {
				return $post_id;
			}
			$this->journal->created( $post_id );
		}
		$post = get_post( $post_id );

		$content = $this->store_media( $data['content'], $data['media'], $post_id );
		$stored  = $this->store_notes( $notes, $post_id );
		if ( is_wp_error( $stored ) ) {
			return $stored;
		}
		$remapper = new Docx_Review_Remapper( $stored['ids'], $stored['authors'], $this->media_urls );
		$remapper->refuse( $this->store_payloads( $notes, $stored['ids'], $remapper ) );
		$content = $remapper->content( $content );

		$footnotes = array();
		foreach ( $data['footnotes'] as $footnote ) {
			if ( is_array( $footnote ) && isset( $footnote['id'], $footnote['content'] ) && is_string( $footnote['id'] ) && is_string( $footnote['content'] ) ) {
				$footnotes[] = array(
					'id'      => sanitize_text_field( $footnote['id'] ),
					'content' => $remapper->payload( $footnote['content'] ),
				);
			}
		}
		// Before the content, so that the revision of this save holds it too.
		$this->journal->write_footnotes( $post_id, $footnotes ? (string) wp_json_encode( $footnotes, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) : null );

		$update = array(
			'ID'           => $post_id,
			'post_content' => $content,
		);
		if ( 'auto-draft' === $post->post_status ) {
			$update['post_status'] = 'draft';
		}
		if ( '' !== $data['title'] && ( '' === $post->post_title || 'auto-draft' === $post->post_status ) ) {
			$update['post_title'] = $data['title'];
		}
		$updated = wp_update_post( wp_slash( $update ), true );
		if ( is_wp_error( $updated ) ) {
			return $updated;
		}
		// The post is complete. What follows only describes it, so a failure
		// there must not take the notes away from the new content.
		$this->journal->commit();
		try {
			$this->check_result( $post_id, $content, $stored['ids'], $notes );
		} catch ( Throwable $error ) {
			$this->lose( 'not-checked', 'lost', __( 'The saved post could not be compared with your file. Compare them yourself.', 'docx-review' ) );
		}
		if ( $this->source ) {
			Docx_Review_Storage::attach( $post_id, $this->source );
		} else {
			// The one from an earlier import belongs to content that is gone.
			Docx_Review_Storage::detach( $post_id );
			$this->lose( 'original-not-kept', 'lost', __( 'The original Word file is not kept, because you do not have permission to upload files. An export makes a new Word document, without the parts of the original that are not shown here.', 'docx-review' ) );
		}
		$losses = array_merge( $this->clean_losses( $data['losses'] ), array_values( $this->losses ) );
		if ( ! $this->source ) {
			foreach ( $losses as &$loss ) {
				// Without the original there is nothing left to restore them from.
				$loss['severity'] = 'lost';
			}
			unset( $loss );
		}
		$report = array(
			'fileName' => $file['name'],
			'imported' => $file['imported'],
			'stats'    => $this->clean_stats( $data['stats'] ),
			'losses'   => $losses,
		);
		update_post_meta( $post_id, Docx_Review_Storage::META_REPORT, wp_slash( wp_json_encode( $report ) ) );

		return array(
			'post'   => $post_id,
			'link'   => (string) get_edit_post_link( $post_id, 'raw' ),
			'notes'  => (object) $stored['ids'],
			'report' => $report + array( 'hasSource' => (bool) $this->source ),
		);
	}

	/**
	 * Records something that could not be stored.
	 *
	 * @param string $code     Stable name.
	 * @param string $severity `lost` or `preserved`.
	 * @param string $message  Plain sentence for the user.
	 */
	private function lose( $code, $severity, $message ) {
		$key = $code . $message;
		if ( isset( $this->losses[ $key ] ) ) {
			++$this->losses[ $key ]['count'];
			return;
		}
		$this->losses[ $key ] = array(
			'severity' => $severity,
			'code'     => $code,
			'message'  => $message,
			'count'    => 1,
		);
	}

	/**
	 * Checks the notes and orders them: threads before replies, each by their
	 * temporary ID. The editor nests overlapping suggestions by ID, so their
	 * order has to survive the swap.
	 *
	 * @param array<mixed> $notes Notes from the request.
	 * @return array<int, array<string, mixed>>|WP_Error Notes by temporary ID.
	 */
	private function check_notes( array $notes ) {
		$invalid = new WP_Error( 'docx_review_invalid_notes', __( 'The notes of this file could not be read. Reload the page and try again.', 'docx-review' ), array( 'status' => 400 ) );
		if ( count( $notes ) > self::MAX_NOTES ) {
			return new WP_Error( 'docx_review_too_many_notes', __( 'This file has too many changes and comments to import at once.', 'docx-review' ), array( 'status' => 413 ) );
		}
		$roots   = array();
		$replies = array();
		foreach ( $notes as $note ) {
			if ( ! is_array( $note ) || ! isset( $note['id'], $note['kind'] ) || ! is_int( $note['id'] ) || $note['id'] < 1 || isset( $roots[ $note['id'] ] ) || isset( $replies[ $note['id'] ] ) ) {
				return $invalid;
			}
			$clean = array(
				'id'       => $note['id'],
				'kind'     => 'suggestion' === $note['kind'] ? 'suggestion' : 'comment',
				'parent'   => isset( $note['parent'] ) && is_int( $note['parent'] ) ? $note['parent'] : 0,
				'author'   => isset( $note['author'] ) && is_string( $note['author'] ) ? $note['author'] : '',
				'date'     => isset( $note['date'] ) && is_string( $note['date'] ) ? $note['date'] : '',
				'text'     => isset( $note['text'] ) && is_string( $note['text'] ) ? $note['text'] : '',
				'resolved' => ! empty( $note['resolved'] ),
				'payload'  => isset( $note['payload'] ) && is_array( $note['payload'] ) ? $note['payload'] : null,
				'word'     => isset( $note['word'] ) && is_array( $note['word'] ) ? $note['word'] : array(),
			);
			// The exact name, for telling people apart and for export.
			if ( $clean['resolved'] ) {
				// WordPress resolves whole threads. Word also marks each reply.
				$clean['word']['resolved'] = true;
			}
			$clean['word']['author'] = isset( $clean['word']['author'] ) && is_string( $clean['word']['author'] ) ? $clean['word']['author'] : $clean['author'];
			if ( $clean['parent'] ) {
				$replies[ $note['id'] ] = $clean;
			} else {
				$roots[ $note['id'] ] = $clean;
			}
		}
		ksort( $roots );
		ksort( $replies );
		$all = $roots + $replies;
		foreach ( $replies as $id => $reply ) {
			// Threads are one level deep in WordPress; a reply to a reply
			// joins its thread.
			$parent = $reply['parent'];
			for ( $i = 0; isset( $replies[ $parent ] ) && $i < 100; $i++ ) {
				$parent = $replies[ $parent ]['parent'];
			}
			if ( ! isset( $roots[ $parent ] ) ) {
				return $invalid;
			}
			$all[ $id ]['parent'] = $parent;
		}
		return $all;
	}

	/**
	 * Creates the notes, without their payloads.
	 *
	 * @param array<int, array<string, mixed>> $notes   Notes by temporary ID.
	 * @param int                              $post_id Post ID.
	 * @return array{ids: array<int, int>, authors: array<int, int>}|WP_Error
	 *         Temporary ID => note ID, and note ID => author ID.
	 */
	private function store_notes( array $notes, $post_id ) {
		$ids     = array();
		$authors = array();
		$names   = array();
		foreach ( $notes as $note ) {
			$names[] = $note['word']['author'];
		}
		$people = Docx_Review_Authors::assign( $names, Docx_Review_Authors::on_post( $post_id ) );
		wp_defer_comment_counting( true );
		foreach ( $notes as $id => $note ) {
			// Word may put an address after the name, in `<` and `>`. Core stores
			// names escaped, and the editor decodes them.
			$name = self::escape_name( $note['author'] );
			$date = self::parse_date( $note['date'] );
			$gmt  = $date ? $date : current_time( 'mysql', true );
			$meta = array(
				Docx_Review_Authors::META_WORD => wp_json_encode( $note['word'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ),
				Docx_Review_Authors::META_ID   => $people[ $note['word']['author'] ],
			);
			if ( ! $date ) {
				$meta[ Docx_Review_Authors::META_NO_DATE ] = true;
			}
			$note_id = wp_insert_comment(
				wp_slash(
					array(
						'comment_post_ID'      => $post_id,
						'comment_type'         => 'note',
						'comment_parent'       => $note['parent'] ? $ids[ $note['parent'] ] : 0,
						'comment_author'       => '' === $name ? __( 'Unknown author', 'docx-review' ) : $name,
						'comment_author_email' => '',
						'comment_author_url'   => '',
						'comment_author_IP'    => '',
						'comment_agent'        => 'docx-review',
						'comment_date'         => get_date_from_gmt( $gmt ),
						'comment_date_gmt'     => $gmt,
						// Plain text: whatever looks like markup in it is text.
						'comment_content'      => esc_html( $note['text'] ),
						// Only a comment thread can be closed on import; a
						// suggestion waits for its decision.
						'comment_approved'     => ! $note['parent'] && $note['resolved'] && 'comment' === $note['kind'] ? '1' : '0',
						'user_id'              => 0,
						'comment_meta'         => $meta + $this->journal->mark(),
					)
				)
			);
			if ( ! $note_id ) {
				wp_defer_comment_counting( false );
				return new WP_Error( 'docx_review_note_failed', __( 'The changes and comments could not be stored. Nothing was imported.', 'docx-review' ), array( 'status' => 500 ) );
			}
			$ids[ $id ]          = (int) $note_id;
			$authors[ $note_id ] = $people[ $note['word']['author'] ];
			if ( '' !== $note['date'] && ! $date ) {
				$this->lose( 'note-date', 'preserved', __( 'A change or comment has a date that WordPress cannot show. The date is kept for export.', 'docx-review' ) );
			}
		}
		wp_defer_comment_counting( false );
		return compact( 'ids', 'authors' );
	}

	/**
	 * Escapes a name, to fit the database column.
	 *
	 * @param string $name Name in the file.
	 * @return string
	 */
	private static function escape_name( $name ) {
		$name    = trim( (string) preg_replace( '/[\x00-\x20\x7f]+/', ' ', wp_check_invalid_utf8( $name, true ) ) );
		$escaped = _wp_specialchars( $name );
		for ( $length = 245; strlen( $escaped ) > 245; $length -= 5 ) {
			$escaped = _wp_specialchars( mb_strcut( $name, 0, $length ) );
		}
		return $escaped;
	}

	/**
	 * Turns the notes of tracked changes into suggestions.
	 *
	 * Gutenberg checks each payload as it is written, as the importing user.
	 *
	 * @param array<int, array<string, mixed>> $notes    Notes by temporary ID.
	 * @param array<int, int>                  $ids      Temporary ID => note ID.
	 * @param Docx_Review_Remapper             $remapper ID swap.
	 * @return int[] IDs of the notes Gutenberg refused the suggestion of.
	 */
	private function store_payloads( array $notes, array $ids, Docx_Review_Remapper $remapper ) {
		$refused = array();
		foreach ( $notes as $id => $note ) {
			if ( 'suggestion' !== $note['kind'] || ! $note['payload'] ) {
				continue;
			}
			$json = wp_json_encode( $remapper->payload( $note['payload'] ), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE );
			update_comment_meta( $ids[ $id ], '_wp_suggestion', wp_slash( (string) $json ) );
			if ( '' === (string) get_comment_meta( $ids[ $id ], '_wp_suggestion', true ) ) {
				delete_comment_meta( $ids[ $id ], '_wp_suggestion' );
				$message = __( 'A tracked change is too large, or holds a value WordPress does not allow, so it is not in the post as a suggestion. The text shown is the text before that change.', 'docx-review' );
				$this->lose( 'suggestion-refused', 'lost', $message );
				wp_update_comment(
					wp_slash(
						array(
							'comment_ID'      => $ids[ $id ],
							'comment_content' => esc_html( $message ),
						)
					)
				);
				$refused[] = $ids[ $id ];
				continue;
			}
			update_comment_meta( $ids[ $id ], '_wp_suggestion_status', 'pending' );
		}
		return $refused;
	}

	/**
	 * Adds the images to the media library, and names them in image blocks. The
	 * remapper then replaces the `docx-media:<part>` URLs.
	 *
	 * @param string       $content Content with `docx-media:<part>` URLs.
	 * @param array<mixed> $media   Images.
	 * @param int          $post_id Post ID.
	 * @return string Content.
	 */
	private function store_media( $content, array $media, $post_id ) {
		$stored = array();
		foreach ( array_slice( $media, 0, self::MAX_MEDIA ) as $item ) {
			if ( ! is_array( $item ) || ! isset( $item['part'] ) || ! is_string( $item['part'] ) || isset( $stored[ $item['part'] ] ) ) {
				continue;
			}
			if ( ! $this->source ) {
				$this->lose( 'image', 'lost', __( 'An image is not shown because you do not have permission to upload files.', 'docx-review' ) );
				continue;
			}
			$bytes = isset( $item['data'] ) && is_string( $item['data'] )
				? base64_decode( $item['data'], true ) // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_decode
				: Docx_Review_Storage::read_part( $this->source, $item['part'], $this->budget );
			if ( is_string( $bytes ) && strlen( $bytes ) <= $this->budget ) {
				$attachment = strlen( $bytes ) < 12 ? null : $this->sideload( $item['part'], $bytes, $post_id );
				if ( $attachment ) {
					$this->budget           -= strlen( $bytes );
					$stored[ $item['part'] ] = $attachment;
					++$this->images;
					continue;
				}
				$this->lose(
					'image',
					'preserved',
					sprintf(
						/* translators: %s: File type, for example "emf". */
						__( 'An image of type "%s" cannot be shown in WordPress. It is kept for export.', 'docx-review' ),
						strtolower( sanitize_key( pathinfo( $item['part'], PATHINFO_EXTENSION ) ) )
					)
				);
				continue;
			}
			$this->lose( 'image-limit', 'preserved', __( 'An image is not shown because the images in this file take up too much space on the server. It is kept for export.', 'docx-review' ) );
		}

		// Image blocks also name their media item, which gives them their sizes.
		$content          = (string) preg_replace_callback(
			'~<!-- wp:image (?:(\{(?:[^}]++|\}(?!\s+/?-->))*+\}) )?-->(\s*<figure[^>]*>\s*(?:<a [^>]*>)?\s*<img )([^>]*?)(/?>)~',
			static function ( $image ) use ( $stored ) {
				if ( ! preg_match( '/src="docx-media:([^"]*)"/', $image[3], $src ) || false !== strpos( $image[1], '"id":' ) ) {
					return $image[0];
				}
				$part = html_entity_decode( $src[1], ENT_QUOTES | ENT_HTML5, 'UTF-8' );
				if ( ! isset( $stored[ $part ] ) || false !== strpos( $image[3], 'class=' ) ) {
					return $image[0];
				}
				$id    = $stored[ $part ]['id'];
				$attrs = '' === $image[1] || '{}' === $image[1] ? '{"id":' . $id . '}' : '{"id":' . $id . ',' . substr( $image[1], 1 );
				return '<!-- wp:image ' . $attrs . ' -->' . $image[2] . rtrim( $image[3] ) . ' class="wp-image-' . $id . '"' . $image[4];
			},
			$content
		);
		$this->media_urls = wp_list_pluck( $stored, 'url' );
		return $content;
	}

	/**
	 * Adds one image to the media library.
	 *
	 * @param string $part    Name in the Word file.
	 * @param string $bytes   Content.
	 * @param int    $post_id Post ID.
	 * @return array{id: int, url: string}|null Null when the site does not take
	 *                                          this file.
	 */
	private function sideload( $part, $bytes, $post_id ) {
		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/media.php';
		require_once ABSPATH . 'wp-admin/includes/image.php';
		$path = wp_tempnam( 'docx-review' );
		if ( ! $path ) {
			return null;
		}
		file_put_contents( $path, $bytes ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
		// By content, not by name: a file that is no image would be published
		// in the media library, and one with a huge canvas can use up all
		// memory when WordPress makes smaller sizes of it.
		$type = wp_get_image_mime( $path );
		$size = wp_getimagesize( $path );
		if ( ! isset( self::IMAGE_TYPES[ $type ] ) || ! $size || $size[0] * $size[1] > self::MAX_PIXELS ) {
			wp_delete_file( $path );
			return null;
		}
		$name = sanitize_file_name( pathinfo( wp_basename( $part ), PATHINFO_FILENAME ) . '.' . self::IMAGE_TYPES[ $type ] );
		// Checks the type by content, and the site's allowed types and size.
		$attachment_id = media_handle_sideload(
			array(
				'name'     => $name,
				'tmp_name' => $path,
			),
			$post_id,
			null,
			array( 'meta_input' => $this->journal->mark() )
		);
		if ( file_exists( $path ) ) {
			wp_delete_file( $path );
		}
		if ( is_wp_error( $attachment_id ) ) {
			return null;
		}
		$url = wp_get_attachment_url( $attachment_id );
		if ( ! $url || ! wp_attachment_is_image( $attachment_id ) ) {
			// Nothing in the post would show it.
			wp_delete_attachment( $attachment_id, true );
			return null;
		}
		return array(
			'id'  => $attachment_id,
			'url' => $url,
		);
	}

	/**
	 * Compares what was stored with what was sent, so that nothing WordPress
	 * filtered out goes unreported.
	 *
	 * @param int                              $post_id Post ID.
	 * @param string                           $sent    Content as sent.
	 * @param array<int, int>                  $ids     Temporary ID => note ID.
	 * @param array<int, array<string, mixed>> $notes   Notes by temporary ID.
	 */
	private function check_result( $post_id, $sent, array $ids, array $notes ) {
		$loaded = Docx_Review_Exporter::editor_content( $post_id );
		if ( $loaded === $sent || self::tags( $loaded ) === self::tags( $sent ) && self::text( $loaded ) === self::text( $sent ) ) {
			return;
		}
		$anchors = gutenberg_get_suggestion_anchor_index( $loaded );
		foreach ( $notes as $id => $note ) {
			if ( 'suggestion' === $note['kind'] && ! isset( $anchors[ $ids[ $id ] ] ) && get_comment_meta( $ids[ $id ], '_wp_suggestion', true ) ) {
				$this->lose( 'suggestion-unanchored', 'lost', __( 'A tracked change could not be placed in the post.', 'docx-review' ) );
			}
		}
		if ( self::text( $loaded ) !== self::text( $sent ) ) {
			$this->lose( 'content-text', 'lost', __( 'WordPress changed some text while saving the post. Compare the post with your file.', 'docx-review' ) );
		} else {
			$this->lose( 'content-markup', 'lost', __( 'WordPress removed formatting that your role is not allowed to publish.', 'docx-review' ) );
		}
	}

	/**
	 * The text of some HTML.
	 *
	 * @param string $html HTML.
	 * @return string
	 */
	private static function text( $html ) {
		return (string) preg_replace( '/\s+/', ' ', html_entity_decode( wp_strip_all_tags( $html ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ) );
	}

	/**
	 * The tags of some HTML with their attributes, in a form that is the same
	 * for the same markup: Gutenberg writes a proposal's attributes back in
	 * another order.
	 *
	 * @param string $html HTML.
	 * @return string[]
	 */
	private static function tags( $html ) {
		$tags      = array();
		$processor = new WP_HTML_Tag_Processor( $html );
		while ( $processor->next_tag() ) {
			$tag   = array( $processor->get_tag() );
			$names = (array) $processor->get_attribute_names_with_prefix( '' );
			sort( $names );
			foreach ( $names as $name ) {
				$value = (string) $processor->get_attribute( $name );
				$tag[] = $name . '=' . ( 'style' === $name ? rtrim( (string) preg_replace( '/\s*([:;])\s*/', '$1', $value ), '; ' ) : $value );
			}
			$tags[] = implode( ' ', $tag );
		}
		return $tags;
	}

	/**
	 * Reads a date from a Word file.
	 *
	 * @param string $date ISO 8601 date. Without a time zone it is taken as UTC.
	 * @return string|null `Y-m-d H:i:s` in UTC, or null when it is not a date.
	 */
	public static function parse_date( $date ) {
		if ( ! preg_match( '/^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?)?(Z|[+-]\d\d:\d\d)?\z/', trim( $date ), $part ) || ! checkdate( (int) $part[2], (int) $part[3], (int) $part[1] ) || (int) $part[1] < 1000 ) {
			return null;
		}
		try {
			$parsed = new DateTimeImmutable( trim( $date ), new DateTimeZone( 'UTC' ) );
		} catch ( Exception $error ) {
			return null;
		}
		return $parsed->setTimezone( new DateTimeZone( 'UTC' ) )->format( 'Y-m-d H:i:s' );
	}

	/**
	 * Keeps only the known fields of the converter's losses, as plain text.
	 *
	 * @param array<mixed> $losses Losses.
	 * @return array<int, array<string, mixed>>
	 */
	private function clean_losses( array $losses ) {
		$clean = array();
		foreach ( array_slice( $losses, 0, 1000 ) as $loss ) {
			if ( ! is_array( $loss ) || ! isset( $loss['message'], $loss['code'] ) || ! is_string( $loss['message'] ) || ! is_string( $loss['code'] ) ) {
				continue;
			}
			$clean[] = array(
				'severity' => isset( $loss['severity'] ) && 'preserved' === $loss['severity'] ? 'preserved' : 'lost',
				'code'     => sanitize_key( $loss['code'] ),
				'message'  => sanitize_textarea_field( $loss['message'] ),
				'count'    => isset( $loss['count'] ) ? absint( $loss['count'] ) : 1,
			);
		}
		return $clean;
	}

	/**
	 * Keeps the numbers and names of the converter's counts.
	 *
	 * @param array<mixed> $stats Counts.
	 * @return array<string, mixed>
	 */
	private function clean_stats( array $stats ) {
		$clean = array();
		foreach ( array( 'paragraphs', 'tables', 'suggestions', 'comments', 'footnotes' ) as $key ) {
			$clean[ $key ] = isset( $stats[ $key ] ) ? absint( $stats[ $key ] ) : 0;
		}
		$clean['images']  = $this->images;
		$clean['authors'] = array();
		foreach ( array_slice( isset( $stats['authors'] ) && is_array( $stats['authors'] ) ? $stats['authors'] : array(), 0, 500 ) as $author ) {
			if ( is_string( $author ) ) {
				$clean['authors'][] = sanitize_text_field( $author );
			}
		}
		return $clean;
	}
}
