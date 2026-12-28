<?php
/**
 * Swapping the temporary IDs and image URLs of an import.
 *
 * @package docx-review
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Replaces the temporary note and author IDs in converted content.
 *
 * The converter numbers its notes 1, 2, 3, since the real IDs exist only once
 * the notes are stored. Only the numbers are replaced: every other byte stays
 * as the converter wrote it.
 */
class Docx_Review_Remapper {

	/**
	 * Note IDs, temporary => stored.
	 *
	 * @var array<int, int>
	 */
	private $notes;

	/**
	 * Author IDs by stored note ID.
	 *
	 * @var array<int, int>
	 */
	private $authors;

	/**
	 * Image URLs by their part in the Word file.
	 *
	 * @var array<string, string>
	 */
	private $media;

	/**
	 * Stored IDs of notes WordPress refused the suggestion of, as keys.
	 *
	 * @var array<int, true>
	 */
	private $refused = array();

	/**
	 * Constructor.
	 *
	 * @param array<int, int>       $notes   Temporary note ID => stored note ID.
	 * @param array<int, int>       $authors Stored note ID => author ID.
	 * @param array<string, string> $media   Part => image URL. The URL of an
	 *                                       image that is not listed is empty.
	 */
	public function __construct( array $notes, array $authors, array $media = array() ) {
		$this->media   = $media;
		$this->notes   = $notes;
		$this->authors = $authors;
	}

	/**
	 * Leaves the markers of refused changes to a block's attributes out of
	 * the content: nobody could decide them, and without them the block has
	 * the attributes from before the change.
	 *
	 * @param int[] $notes Stored note IDs.
	 */
	public function refuse( array $notes ) {
		$this->refused = array_fill_keys( $notes, true );
	}

	/**
	 * Replaces the IDs in serialized blocks.
	 *
	 * @param string $content Serialized blocks.
	 * @return string
	 */
	public function content( $content ) {
		$content = $this->markers( $content );
		// Only in block delimiters: the same characters in text are text.
		$result = preg_replace_callback(
			'/<!--\s+wp:[a-z][a-z0-9_\/-]*+\s+\{(?:[^}]++|\}(?!\s+\/?-->))*+\}\s+\/?-->/',
			function ( $delimiter ) {
				return $this->delimiter( $delimiter[0] );
			},
			$content
		);
		return null === $result ? $content : $result;
	}

	/**
	 * Replaces the IDs in a suggestion payload.
	 *
	 * @param mixed $value Payload, or any value in it.
	 * @return mixed
	 */
	public function payload( $value ) {
		if ( is_string( $value ) ) {
			return $this->markers( $value );
		}
		if ( is_array( $value ) ) {
			return array_map( array( $this, 'payload' ), $value );
		}
		if ( $value instanceof stdClass ) {
			foreach ( get_object_vars( $value ) as $key => $entry ) {
				$value->$key = $this->payload( $entry );
			}
		}
		return $value;
	}

	/**
	 * Replaces image URLs and the IDs of inline markers, in HTML and in HTML inside the JSON
	 * of a block delimiter, where `<`, `>` and `"` are written `\u003c`,
	 * `\u003e` and `\u0022`.
	 *
	 * @param string $html HTML.
	 * @return string
	 */
	private function markers( $html ) {
		if ( false !== strpos( $html, 'docx-media:' ) ) {
			$html = (string) preg_replace_callback(
				'~docx-media:((?:(?!\\\\u0022)[^"\'<>])*)~',
				function ( $url ) {
					$part = html_entity_decode( $url[1], ENT_QUOTES | ENT_HTML5, 'UTF-8' );
					return isset( $this->media[ $part ] ) ? esc_url_raw( $this->media[ $part ] ) : '';
				},
				$html
			);
		}
		if ( false === strpos( $html, 'mark ' ) ) {
			return $html;
		}
		$result = preg_replace_callback(
			'/(?:<|\\\\u003c)mark\s(?:(?!>|\\\\u003e).)*+/s',
			function ( $tag ) {
				$tag   = $tag[0];
				$quote = '("|\\\\u0022)';
				if ( preg_match( '/\sdata-suggestion-id=' . $quote . '(\d+)\1/', $tag, $id ) ) {
					$note   = $this->note( (int) $id[2] );
					$tag    = str_replace( $id[0], str_replace( $id[1] . $id[2], $id[1] . $note, $id[0] ), $tag );
					$author = isset( $this->authors[ $note ] ) ? $this->authors[ $note ] : 0;
					if ( $author ) {
						$tag = preg_replace( '/(\sdata-author=' . $quote . ')-?\d*(?=\2)/', '${1}' . $author, $tag );
					}
				} elseif ( preg_match( '/\sclass=' . $quote . '(?:[^"\\\\]*\s)?wp-note[\s"\\\\]/', $tag ) ) {
					$tag = preg_replace_callback(
						'/(\sdata-id=' . $quote . ')(\d+)(?=\2)/',
						function ( $found ) {
							return $found[1] . $this->note( (int) $found[3] );
						},
						$tag
					);
				}
				return $tag;
			},
			$html
		);
		return null === $result ? $html : $result;
	}

	/**
	 * Replaces the IDs in the JSON of one block delimiter.
	 *
	 * In that JSON a quote inside a string is always escaped, so `"noteId":`
	 * can only be a key.
	 *
	 * @param string $delimiter Block delimiter.
	 * @return string
	 */
	private function delimiter( $delimiter ) {
		$delimiter = preg_replace_callback(
			'/"noteId":(\[[\d,\s]*\]|\d+)/',
			function ( $notes ) {
				return '"noteId":' . preg_replace_callback(
					'/\d+/',
					function ( $id ) {
						return (string) $this->note( (int) $id[0] );
					},
					$notes[1]
				);
			},
			$delimiter
		);
		// Each marker, or entry nested on one, is an object with no brace in
		// its own keys other than `after` and `nested`, so the two IDs are
		// matched through the parsed value rather than by position.
		if ( false === strpos( $delimiter, '"suggestion":' ) ) {
			return $delimiter;
		}
		$start = strpos( $delimiter, '{' );
		$end   = strrpos( $delimiter, '}' );
		$attrs = json_decode( substr( $delimiter, $start, $end - $start + 1 ) );
		if ( ! $attrs instanceof stdClass || ! isset( $attrs->metadata->suggestion ) || ! $attrs->metadata->suggestion instanceof stdClass ) {
			return $delimiter;
		}
		$marker = $attrs->metadata->suggestion;
		$this->structural( $marker );
		// phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase
		if ( isset( $marker->type, $marker->commentId, $this->refused[ $marker->commentId ] ) && 'pending-attributes' === $marker->type && empty( $marker->nested ) ) {
			unset( $attrs->metadata->suggestion );
		}
		return substr( $delimiter, 0, $start ) . self::encode( $attrs ) . substr( $delimiter, $end + 1 );
	}

	/**
	 * Replaces the IDs of a structural marker and the entries nested on it.
	 *
	 * @param stdClass $marker Marker.
	 */
	private function structural( stdClass $marker ) {
		if ( isset( $marker->commentId ) && is_int( $marker->commentId ) ) { // phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase
			$note              = $this->note( $marker->commentId ); // phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase
			$marker->commentId = $note; // phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase
			if ( isset( $this->authors[ $note ] ) ) {
				$marker->authorId = $this->authors[ $note ]; // phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase
			}
		}
		if ( isset( $marker->nested ) && is_array( $marker->nested ) ) {
			foreach ( $marker->nested as $entry ) {
				if ( $entry instanceof stdClass ) {
					$this->structural( $entry );
				}
			}
		}
	}

	/**
	 * Encodes block attributes the way the editor writes them.
	 *
	 * @param stdClass $attrs Attributes.
	 * @return string JSON, safe inside an HTML comment.
	 */
	private static function encode( stdClass $attrs ) {
		return strtr(
			(string) wp_json_encode( $attrs, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION ),
			array(
				'\\\\' => '\\u005c',
				'--'   => '\\u002d\\u002d',
				'<'    => '\\u003c',
				'>'    => '\\u003e',
				'&'    => '\\u0026',
				'\\"'  => '\\u0022',
			)
		);
	}

	/**
	 * The stored ID of a note.
	 *
	 * @param int $id Temporary ID.
	 * @return int The stored ID, or 0 for a note that is not in the import, so
	 *             that a stray number can never name another note.
	 */
	private function note( $id ) {
		return isset( $this->notes[ $id ] ) ? $this->notes[ $id ] : 0;
	}
}
