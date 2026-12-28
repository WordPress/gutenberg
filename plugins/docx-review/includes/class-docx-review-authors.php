<?php
/**
 * People named in a Word file.
 *
 * @package docx-review
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Gives the people named in a Word file an identity in the editor.
 *
 * They are not users of the site, so their notes have no user ID and carry
 * their name as the comment author. The editor tells suggesters apart by a
 * number, though: on each marker (`data-author`, `authorId`) and on each note
 * (`author`). Each person gets one far above any user ID, so nothing counts as
 * the importing user's own, and two people are never taken for one.
 */
class Docx_Review_Authors {

	/**
	 * First ID. The largest one, this plus 2^32 and the bumps, stays exact in
	 * a JavaScript number (below 2^53).
	 */
	const FIRST_ID = 9000000000000;

	const META_ID      = '_docx_review_author_id';
	const META_WORD    = '_docx_review_word';
	const META_NO_DATE = '_docx_review_no_date';

	/**
	 * Registers the private note meta and the REST filter.
	 */
	public static function register() {
		$private = array(
			'type'          => 'string',
			'single'        => true,
			'show_in_rest'  => false,
			'auth_callback' => '__return_false',
		);
		register_meta( 'comment', self::META_WORD, $private + array( 'description' => __( 'The change or comment exactly as the Word file has it (JSON).', 'docx-review' ) ) );
		register_meta( 'comment', self::META_ID, array( 'type' => 'integer' ) + $private );
		register_meta( 'comment', self::META_NO_DATE, array( 'type' => 'boolean' ) + $private );
		add_filter( 'rest_prepare_comment', array( __CLASS__, 'prepare_note' ), 10, 2 );
	}

	/**
	 * Assigns an ID to every name.
	 *
	 * The same name gets the same ID in every file. A name whose ID is taken by
	 * another name on the post gets the next free one. A missing name is a
	 * person of its own.
	 *
	 * @param string[]           $names Names, exactly as in the file.
	 * @param array<string, int> $taken Names that already have an ID on the post.
	 * @param callable|null      $hash  Hash to a number up to 2^32. For tests.
	 * @return array<string, int> Name => ID, `$taken` included.
	 */
	public static function assign( array $names, array $taken = array(), $hash = null ) {
		$hash = $hash ? $hash : static function ( $name ) {
			return hexdec( hash( 'crc32b', '' === $name ? "\0" : $name ) );
		};
		$used = array_flip( $taken );
		foreach ( $names as $name ) {
			$name = (string) $name;
			if ( isset( $taken[ $name ] ) ) {
				continue;
			}
			$id = self::FIRST_ID + (int) $hash( $name );
			while ( isset( $used[ $id ] ) ) {
				++$id;
			}
			$taken[ $name ] = $id;
			$used[ $id ]    = $name;
		}
		return $taken;
	}

	/**
	 * The people earlier imports named on a post.
	 *
	 * @param int $post_id Post ID.
	 * @return array<string, int> Name => ID.
	 */
	public static function on_post( $post_id ) {
		$known = array();
		$notes = get_comments(
			array(
				'post_id'      => $post_id,
				'type'         => 'note',
				'status'       => 'any',
				'number'       => 0,
				'meta_key'     => self::META_ID, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_key
				'meta_compare' => 'EXISTS',
			)
		);
		foreach ( $notes as $note ) {
			$word = self::word_data( $note->comment_ID );
			$id   = (int) get_comment_meta( $note->comment_ID, self::META_ID, true );
			if ( $id && isset( $word['author'] ) && is_string( $word['author'] ) ) {
				$known[ $word['author'] ] = $id;
			}
		}
		return $known;
	}

	/**
	 * What the Word file said about a note.
	 *
	 * @param int $note_id Note ID.
	 * @return array<string, mixed> Empty for a note that was not imported.
	 */
	public static function word_data( $note_id ) {
		$raw     = get_comment_meta( (int) $note_id, self::META_WORD, true );
		$decoded = is_string( $raw ) && '' !== $raw ? json_decode( $raw, true ) : null;
		return is_array( $decoded ) ? $decoded : array();
	}

	/**
	 * Gives an imported note its author's ID in REST responses, marks it
	 * as imported, and leaves out the date where the file has none.
	 *
	 * @param WP_REST_Response $response Response.
	 * @param WP_Comment       $comment  Comment.
	 * @return WP_REST_Response
	 */
	public static function prepare_note( $response, $comment ) {
		if ( ! $response instanceof WP_REST_Response || 'note' !== $comment->comment_type || (int) $comment->user_id ) {
			return $response;
		}
		$id = (int) get_comment_meta( (int) $comment->comment_ID, self::META_ID, true );
		if ( ! $id ) {
			return $response;
		}
		$data = $response->get_data();
		if ( isset( $data['author'] ) ) {
			$data['author'] = $id;
		}
		if ( isset( $data['author_name'] ) ) {
			// The name is only what the file says: nobody checked who it was,
			// and a user of the site may have the same name.
			// So the editor labels it: see src/editor/imported-label.ts.
			$data['docx_review_imported'] = true;
			// Stored escaped. Shown with signs that never become a tag.
			$data['author_name'] = strtr(
				html_entity_decode( $data['author_name'], ENT_QUOTES | ENT_HTML5, 'UTF-8' ),
				array(
					'<' => '‹',
					'>' => '›',
				)
			);
		}
		if ( get_comment_meta( (int) $comment->comment_ID, self::META_NO_DATE, true ) ) {
			foreach ( array( 'date', 'date_gmt' ) as $key ) {
				if ( array_key_exists( $key, $data ) ) {
					$data[ $key ] = null;
				}
			}
		}
		$response->set_data( $data );
		return $response;
	}
}
