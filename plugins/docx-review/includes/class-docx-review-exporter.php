<?php
/**
 * What an export needs from the server.
 *
 * @package docx-review
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Collects a post's content, notes, footnotes and original file.
 */
class Docx_Review_Exporter {

	/**
	 * A post's content as the editor loads it, with the proposals in place.
	 *
	 * @param int $post_id Post ID.
	 * @return string
	 */
	public static function editor_content( $post_id ) {
		$request = new WP_REST_Request( 'GET', rest_get_route_for_post( $post_id ) );
		$request->set_param( 'context', 'edit' );
		$request->set_param( '_fields', 'content' );
		$data = rest_do_request( $request )->get_data();
		return isset( $data['content']['raw'] ) && is_string( $data['content']['raw'] ) ? $data['content']['raw'] : '';
	}

	/**
	 * Collects everything.
	 *
	 * @param int $post_id Post ID. Permissions have been checked by the caller.
	 * @return array<string, mixed>|WP_Error
	 */
	public function export( $post_id ) {
		$source    = Docx_Review_Storage::read( $post_id );
		$footnotes = json_decode( (string) get_post_meta( $post_id, 'footnotes', true ), true );
		$report    = json_decode( (string) get_post_meta( $post_id, Docx_Review_Storage::META_REPORT, true ), true );
		$described = Docx_Review_Storage::source( $post_id );
		if ( is_wp_error( $source ) ) {
			return $source;
		}
		return array(
			'title'     => get_post_field( 'post_title', $post_id, 'raw' ),
			'content'   => self::editor_content( $post_id ),
			'notes'     => $this->notes( $post_id ),
			'footnotes' => is_array( $footnotes ) ? $footnotes : array(),
			'report'    => is_array( $report ) ? $report : null,
			'file'      => null === $source ? null : array(
				'name' => isset( $described['name'] ) ? $described['name'] : 'document.docx',
				'data' => base64_encode( $source ), // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode
			),
		);
	}

	/**
	 * The post's notes, in the form the converter reads.
	 *
	 * @param int $post_id Post ID.
	 * @return array<int, array<string, mixed>>
	 */
	private function notes( $post_id ) {
		$notes = array();
		$list  = get_comments(
			array(
				'post_id' => $post_id,
				'type'    => 'note',
				'status'  => 'all',
				'number'  => 0,
				'orderby' => 'comment_ID',
				'order'   => 'ASC',
			)
		);
		foreach ( $list as $comment ) {
			$id      = (int) $comment->comment_ID;
			$word    = Docx_Review_Authors::word_data( $id );
			$raw     = get_comment_meta( $id, '_wp_suggestion', true );
			$payload = is_string( $raw ) && '' !== $raw ? json_decode( $raw ) : null;
			$date    = mysql_to_rfc3339( $comment->comment_date_gmt ) . 'Z';
			if ( $word ) {
				$author = isset( $word['author'] ) && is_string( $word['author'] ) ? $word['author'] : '';
				$date   = isset( $word['date'] ) && is_string( $word['date'] ) ? $word['date'] : null;
			} else {
				$author = $comment->comment_author;
				$word   = array(
					'wordIds' => array(),
					'author'  => $author,
					'date'    => $date,
				);
			}
			$note = array(
				'id'     => $id,
				'kind'   => $payload ? 'suggestion' : 'comment',
				'author' => $author,
				'text'   => self::plain_text( $comment->comment_content ),
				'word'   => $word,
			);
			if ( $date ) {
				$note['date'] = $date;
			}
			if ( (int) $comment->comment_parent ) {
				$note['parent'] = (int) $comment->comment_parent;
			}
			if ( ! empty( $word['resolved'] ) && $comment->comment_parent ) {
				$note['resolved'] = true;
			}
			unset( $note['word']['resolved'] );
			if ( $payload ) {
				$note['payload'] = $payload;
				$status          = (string) get_comment_meta( $id, '_wp_suggestion_status', true );
				if ( in_array( $status, array( 'applied', 'applied-unsaved' ), true ) ) {
					$note['decision'] = 'accepted';
				} elseif ( in_array( $status, array( 'rejected', 'rejected-unsaved' ), true ) ) {
					$note['decision'] = 'rejected';
				}
			} elseif ( '1' === (string) $comment->comment_approved && ! $comment->comment_parent ) {
				$note['resolved'] = true;
			}
			$notes[] = $note;
		}
		return $notes;
	}

	/**
	 * Reads a picture of the media library by its address. It never requests
	 * the address: only a file that an attachment names is read.
	 *
	 * @param string $url Address of the picture, in any of its sizes.
	 * @return array{data: string, contentType: string}|null Null when it is
	 *         not a picture of the media library that the user may see.
	 */
	public static function picture( $url ) {
		$url = (string) strtok( $url, '?#' );
		$id  = attachment_url_to_postid( $url );
		if ( ! $id ) {
			$full = preg_replace( '/-\d+x\d+(?=\.\w+\z)/', '', $url );
			$id   = $full !== $url ? attachment_url_to_postid( $full ) : 0;
			if ( ! $id && $full !== $url ) {
				// A large upload is attached under its scaled name.
				$id = attachment_url_to_postid( (string) preg_replace( '/(?=\.\w+\z)/', '-scaled', $full, 1 ) );
			}
		}
		if ( ! $id || ! wp_attachment_is_image( $id ) || ! current_user_can( 'read_post', $id ) ) {
			return null;
		}
		$path = (string) get_attached_file( $id );
		$name = rawurldecode( wp_basename( $url ) );
		if ( wp_basename( $path ) !== $name ) {
			$meta  = wp_get_attachment_metadata( $id );
			$names = isset( $meta['sizes'] ) && is_array( $meta['sizes'] ) ? wp_list_pluck( $meta['sizes'], 'file' ) : array();
			if ( isset( $meta['original_image'] ) ) {
				$names[] = $meta['original_image'];
			}
			if ( ! in_array( $name, $names, true ) ) {
				return null;
			}
			$path = dirname( $path ) . '/' . wp_basename( $name );
		}
		if ( ! is_file( $path ) || filesize( $path ) > Docx_Review_Storage::max_file_size() ) {
			return null;
		}
		$type = wp_get_image_mime( $path );
		if ( ! isset( Docx_Review_Importer::IMAGE_TYPES[ $type ] ) ) {
			return null;
		}
		return array(
			// phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode, WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
			'data'        => base64_encode( (string) file_get_contents( $path ) ),
			'contentType' => $type,
		);
	}

	/**
	 * The plain text of a note.
	 *
	 * @param string $html Note content.
	 * @return string
	 */
	public static function plain_text( $html ) {
		$html = (string) preg_replace( '~<br\s*/?>(?:\r?\n)?|</p>\s*(?=<p\b)~i', "\n", $html );
		return html_entity_decode( (string) preg_replace( '/<[^>]*>/', '', $html ), ENT_QUOTES | ENT_HTML5, 'UTF-8' );
	}
}
