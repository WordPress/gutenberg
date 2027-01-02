<?php
/**
 * Suggestion mode: telling which decision saved content holds.
 *
 * @package gutenberg
 */

if ( ! class_exists( 'Gutenberg_Suggestion_Outcome' ) ) {
	/**
	 * Tells whether saved content holds what accepting a suggestion leaves, or
	 * what rejecting it leaves.
	 *
	 * Both take the suggestion's anchor away, so a missing anchor alone does
	 * not say which one the content went through. When two reviewers decide
	 * the same suggestion in opposite ways, the note has the later decision
	 * while the post can hold the earlier one.
	 *
	 * `describe()` reads the content from before the decision and notes what
	 * each decision would leave there. `find()` looks for either in the saved
	 * content. An edit next to the suggestion, or to its text, makes neither
	 * match; the answer is then null, never a guess.
	 *
	 * An outcome is one of:
	 *
	 * - `text`: the marked run with a little of the text around it, as each
	 *   decision leaves it. Only one of them when the other is part of it.
	 * - `block`: the text on each side of a suggested, removed or moved block.
	 *   One decision leaves the block between them (`present`), the other
	 *   leaves nothing there.
	 * - `attributes`: the block's name and the values each decision gives it.
	 *   The block is found by its note link.
	 *
	 * @phpstan-type ScannedBlock array{name: string, attrs: array<mixed>, start: int, opener_length: int, closer_start: int|null, closer_length: int|null, end: int|null, parent: int|null, children: list<int>}
	 */
	class Gutenberg_Suggestion_Outcome {

		/**
		 * How much content around a suggestion to compare, in bytes.
		 */
		const CONTEXT = 48;

		/**
		 * The least content to look for, in bytes. Less could be anywhere.
		 */
		const MIN_LENGTH = 8;

		/**
		 * Describes what each decision on a suggestion would leave.
		 *
		 * @param string              $content  Content that holds the suggestion, with full markers.
		 * @param int                 $note_id  Note ID.
		 * @param string              $kind     Anchor kind, see `gutenberg_get_suggestion_anchor_index()`.
		 * @param array<int, mixed>   $gone     Notes that lose their anchors in the same save, by ID.
		 * @param string|null         $original Original run of a formatting suggestion.
		 * @return list<array<string, mixed>> Outcomes, empty when the content cannot tell them apart.
		 */
		public static function describe( string $content, int $note_id, string $kind, array $gone, ?string $original ): array {
			if ( 'inline' === $kind ) {
				return self::describe_inline( $content, $note_id, $gone, $original );
			}
			$content = self::bounded( $content );
			foreach ( (array) Gutenberg_Suggestion_Block_Scanner::scan( $content ) as $block ) {
				$entry = self::entry_of( $block, $note_id, $kind );
				if ( null === $entry || null === $block['end'] ) {
					continue;
				}
				$outcome = 'pending-attributes' === $kind
					? self::describe_attributes( $block, $note_id, $entry )
					: self::describe_block( $content, $block, $kind );
				return null === $outcome ? array() : array( $outcome );
			}
			return array();
		}

		/**
		 * Which decision the saved content holds.
		 *
		 * @param array<mixed> $outcomes Outcomes `describe()` returned.
		 * @param string       $content  Saved content, with full markers.
		 * @return string|null `applied`, `rejected`, or null when it holds neither, or both.
		 */
		public static function find( array $outcomes, string $content ): ?string {
			$found   = array();
			$bounded = null;
			foreach ( $outcomes as $outcome ) {
				if ( ! is_array( $outcome ) || ! isset( $outcome['type'] ) ) {
					continue;
				}
				if ( 'text' === $outcome['type'] ) {
					foreach ( array( 'applied', 'rejected' ) as $decision ) {
						if ( isset( $outcome[ $decision ] ) && is_array( $outcome[ $decision ] ) && self::holds_text( $content, $outcome[ $decision ] ) ) {
							$found[ $decision ] = true;
						}
					}
				} elseif ( 'block' === $outcome['type'] ) {
					$bounded = $bounded ?? self::without_block_attributes( self::bounded( $content ) );
					$held    = null === $bounded ? null : self::find_block( $bounded, $outcome );
					if ( null !== $held ) {
						$found[ $held ] = true;
					}
				} elseif ( 'attributes' === $outcome['type'] ) {
					$held = self::find_attributes( $content, $outcome );
					if ( null !== $held ) {
						$found[ $held ] = true;
					}
				}
			}
			return 1 === count( $found ) ? (string) key( $found ) : null;
		}

		/**
		 * Describes an inline suggestion, one outcome per marker.
		 *
		 * @param string            $content  Content.
		 * @param int               $note_id  Note ID.
		 * @param array<int, mixed> $gone     Notes that lose their anchors in the same save, by ID.
		 * @param string|null       $original Original run of a formatting suggestion.
		 * @return list<array<string, mixed>> Outcomes.
		 */
		private static function describe_inline( string $content, int $note_id, array $gone, ?string $original ): array {
			$own   = array();
			$fixed = array();
			foreach ( (array) gutenberg_pair_inline_suggestion_markers( $content ) as $marker ) {
				if ( ! is_array( $marker ) || ! $marker['balanced'] || null === $marker['end'] || null === $marker['closer'] ) {
					continue;
				}
				if ( $marker['id'] === $note_id ) {
					$own[] = array(
						'kind'        => $marker['kind'],
						'start'       => $marker['start'],
						'end'         => $marker['end'],
						'inner_start' => $marker['start'] + $marker['length'],
						'inner_end'   => $marker['closer'][0],
					);
				} elseif ( isset( $gone[ $marker['id'] ] ) ) {
					// The tags of a marker that goes in the same save: the
					// text can only be compared up to them.
					$fixed[] = array( $marker['start'], $marker['start'] + $marker['length'] );
					$fixed[] = array( $marker['closer'][0], $marker['closer'][0] + $marker['closer'][1] );
				}
			}

			$outcomes = array();
			foreach ( $own as $marker ) {
				if ( 'format' === $marker['kind'] && ( null === $original || count( $own ) > 1 ) ) {
					// Which part of the original belongs to this marker is not known.
					return array();
				}
				$start = max( 0, $marker['start'] - self::CONTEXT );
				$end   = min( strlen( $content ), $marker['end'] + self::CONTEXT );
				// Stay inside the block.
				$before = strrpos( substr( $content, $start, $marker['start'] - $start ), '-->' );
				$after  = strpos( substr( $content, 0, $end ), '<!--', $marker['end'] );
				$start  = false === $before ? $start : $start + $before + 3;
				$end    = false === $after ? $end : $after;
				// Take the note's other markers whole.
				foreach ( $own as $other ) {
					if ( $other['start'] < $start && $other['end'] > $start ) {
						$start = $other['start'];
					}
					if ( $other['start'] < $end && $other['end'] > $end ) {
						$end = $other['end'];
					}
				}
				foreach ( $fixed as list( $tag_start, $tag_end ) ) {
					if ( $tag_end <= $marker['start'] ) {
						$start = max( $start, $tag_end );
					} elseif ( $tag_start >= $marker['end'] ) {
						$end = min( $end, $tag_start );
					}
				}
				list( $start, $end ) = self::character_bounds( $content, $start, $end );

				$applied  = self::decided_text( $content, $start, $end, $own, 'applied', $original );
				$rejected = self::decided_text( $content, $start, $end, $own, 'rejected', $original );
				if ( $applied === $rejected ) {
					continue;
				}
				$texts = array(
					'applied'  => $applied,
					'rejected' => $rejected,
				);
				// Finding the shorter of two says nothing when the longer one
				// holds it.
				if ( str_contains( $applied, $rejected ) ) {
					unset( $texts['rejected'] );
				} elseif ( str_contains( $rejected, $applied ) ) {
					unset( $texts['applied'] );
				}
				$outcome = array( 'type' => 'text' );
				foreach ( $texts as $decision => $text ) {
					// Nor does finding text that is too short, or repeated.
					if ( strlen( $text ) < self::MIN_LENGTH || str_contains( $content, $text ) ) {
						continue 2;
					}
					$outcome[ $decision ] = self::digest( $text );
				}
				$outcomes[] = $outcome;
			}
			return $outcomes;
		}

		/**
		 * A range of content with the note's markers in it decided.
		 *
		 * @param string                                                                                   $content  Content.
		 * @param int                                                                                      $start    Start of the range.
		 * @param int                                                                                      $end      End of the range.
		 * @param list<array{kind: string, start: int, end: int, inner_start: int, inner_end: int}> $markers  The note's markers.
		 * @param string                                                                                   $decision `applied` or `rejected`.
		 * @param string|null                                                                              $original Original run of a formatting suggestion.
		 * @return string Content.
		 */
		private static function decided_text( string $content, int $start, int $end, array $markers, string $decision, ?string $original ): string {
			$text = '';
			$from = $start;
			foreach ( $markers as $marker ) {
				if ( $marker['start'] < $from || $marker['end'] > $end ) {
					continue;
				}
				$text .= substr( $content, $from, $marker['start'] - $from );
				$inner = substr( $content, $marker['inner_start'], $marker['inner_end'] - $marker['inner_start'] );
				if ( 'format' === $marker['kind'] ) {
					$text .= 'applied' === $decision ? $inner : (string) $original;
				} elseif ( ( 'add' === $marker['kind'] ) === ( 'applied' === $decision ) ) {
					$text .= $inner;
				}
				$from = $marker['end'];
			}
			return $text . substr( $content, $from, $end - $from );
		}

		/**
		 * Describes a suggested, removed or moved block.
		 *
		 * @param string       $content Bounded content.
		 * @param ScannedBlock $block   The scanned block.
		 * @param string       $kind    Structural marker type.
		 * @return array<string, mixed>|null Outcome, or null when the content cannot tell.
		 */
		private static function describe_block( string $content, array $block, string $kind ): ?array {
			$start  = $block['start'];
			$end    = $block['end'] ?? strlen( $content );
			$before = self::without_block_attributes( substr( $content, 0, $start ), false );
			$after  = self::without_block_attributes( substr( $content, $end ), false );
			$inner  = null === $block['closer_start'] ? '' : self::without_block_attributes( substr( $content, $start + $block['opener_length'], $block['closer_start'] - $start - $block['opener_length'] ), false );
			if ( null === $before || null === $after || null === $inner ) {
				return null;
			}
			$before         = rtrim( $before );
			$after          = ltrim( $after );
			list( $cut )    = self::character_bounds( $before, max( 0, strlen( $before ) - self::CONTEXT ), strlen( $before ) );
			list( , $stop ) = self::character_bounds( $after, 0, min( strlen( $after ), self::CONTEXT ) );
			$outcome        = array(
				'type'    => 'block',
				'present' => 'pending-remove' === $kind ? 'rejected' : 'applied',
				'name'    => $block['name'],
				'before'  => substr( $before, $cut ),
				'after'   => substr( $after, 0, $stop ),
				'inner'   => self::digest( $inner ),
			);
			$bounded        = self::without_block_attributes( $content );
			if ( null === $bounded || self::find_block( $bounded, $outcome ) !== $outcome['present'] ) {
				// The same surroundings are elsewhere too.
				return null;
			}
			return $outcome;
		}

		/**
		 * Which decision on a block the content holds.
		 *
		 * @param string       $content Bounded content without block attributes.
		 * @param array<mixed> $outcome Outcome.
		 * @return string|null `applied`, `rejected`, or null when it holds neither, or both.
		 */
		private static function find_block( string $content, array $outcome ): ?string {
			if ( ! isset( $outcome['before'], $outcome['after'], $outcome['inner'], $outcome['name'], $outcome['present'] ) || ! is_string( $outcome['before'] ) || ! is_string( $outcome['after'] ) || ! is_string( $outcome['name'] ) || ! is_array( $outcome['inner'] ) || '' === $outcome['before'] || '' === $outcome['after'] ) {
				return null;
			}
			$opener  = '<!-- wp:' . $outcome['name'] . ' ';
			$present = false;
			$absent  = false;
			$offset  = 0;
			while ( true ) {
				$offset = strpos( $content, $outcome['before'], $offset );
				if ( false === $offset ) {
					break;
				}
				$at  = $offset + strlen( $outcome['before'] );
				$at += strspn( $content, " \t\r\n", $at );
				if ( 0 === substr_compare( $content, $outcome['after'], $at, strlen( $outcome['after'] ) ) ) {
					$absent = true;
				} elseif ( 0 === substr_compare( $content, $opener, $at, strlen( $opener ) ) ) {
					$inner_start = strpos( $content, '-->', $at );
					if ( false !== $inner_start && self::has_text_at( $content, $inner_start + 3, $outcome['inner'] ) ) {
						$present = true;
					}
				}
				++$offset;
			}
			if ( $present === $absent ) {
				return null;
			}
			if ( $present ) {
				return 'applied' === $outcome['present'] ? 'applied' : 'rejected';
			}
			return 'applied' === $outcome['present'] ? 'rejected' : 'applied';
		}

		/**
		 * Describes an attribute proposal by the attributes the block delimiter
		 * stores. Others are in the block's HTML, which only the editor reads.
		 *
		 * @param ScannedBlock $block   The scanned block.
		 * @param int          $note_id Note ID.
		 * @param array<mixed> $entry   The note's marker entry.
		 * @return array<string, mixed>|null Outcome, or null when the content cannot tell.
		 */
		private static function describe_attributes( array $block, int $note_id, array $entry ): ?array {
			$applied  = array();
			$rejected = array();
			$attrs    = $block['attrs'];
			foreach ( isset( $entry['after'] ) && is_array( $entry['after'] ) ? $entry['after'] : array() as $name => $value ) {
				$schema = self::delimiter_attribute( $block['name'], (string) $name );
				if ( null === $schema ) {
					continue;
				}
				$proposed = self::comparable( $value ?? $schema['default'] ?? null );
				$current  = self::comparable( $attrs[ $name ] ?? $schema['default'] ?? null );
				if ( $proposed !== $current ) {
					$applied[ $name ]  = $proposed;
					$rejected[ $name ] = $current;
				}
			}
			return $applied ? array(
				'type'     => 'attributes',
				'note'     => $note_id,
				'name'     => $block['name'],
				'applied'  => $applied,
				'rejected' => $rejected,
			) : null;
		}

		/**
		 * Which decision on an attribute proposal the content holds.
		 *
		 * @param string       $content Content.
		 * @param array<mixed> $outcome Outcome.
		 * @return string|null `applied`, `rejected`, or null when it holds neither.
		 */
		private static function find_attributes( string $content, array $outcome ): ?string {
			if ( ! isset( $outcome['note'], $outcome['name'], $outcome['applied'], $outcome['rejected'] ) || ! is_string( $outcome['name'] ) || ! is_array( $outcome['applied'] ) || ! is_array( $outcome['rejected'] ) ) {
				return null;
			}
			$linked = null;
			foreach ( (array) Gutenberg_Suggestion_Block_Scanner::scan( $content ) as $block ) {
				if ( $block['name'] !== $outcome['name'] || ! in_array( $outcome['note'], self::linked_notes( $block ), true ) ) {
					continue;
				}
				if ( null !== $linked ) {
					return null;
				}
				$linked = $block;
			}
			if ( null === $linked ) {
				return null;
			}
			$decisions = array(
				'applied'  => $outcome['applied'],
				'rejected' => $outcome['rejected'],
			);
			foreach ( $decisions as $decision => $values ) {
				foreach ( $values as $name => $value ) {
					$schema = self::delimiter_attribute( $outcome['name'], (string) $name );
					if ( null === $schema || self::comparable( $linked['attrs'][ $name ] ?? $schema['default'] ?? null ) !== $value ) {
						continue 2;
					}
				}
				return $decision;
			}
			return null;
		}

		/**
		 * The schema of an attribute, when the block delimiter stores it.
		 *
		 * @param string $block_name Block name.
		 * @param string $name       Attribute name.
		 * @return array<mixed>|null Schema, or null for an attribute stored elsewhere or not known to the server.
		 */
		private static function delimiter_attribute( string $block_name, string $name ): ?array {
			$type   = WP_Block_Type_Registry::get_instance()->get_registered( $block_name );
			$schema = $type && is_array( $type->attributes ) ? ( $type->attributes[ $name ] ?? null ) : null;
			return 'metadata' !== $name && is_array( $schema ) && ! isset( $schema['source'] ) ? $schema : null;
		}

		/**
		 * The notes a block is linked to by `metadata.noteId`.
		 *
		 * @param array<mixed> $block Scanned block.
		 * @return list<int> Note IDs.
		 */
		private static function linked_notes( array $block ): array {
			return Gutenberg_Suggestion_Block_Scanner::marker_note_ids( $block )[1];
		}

		/**
		 * The entry a note has in a block's marker: the marker itself, or one
		 * nested on it.
		 *
		 * @param array<mixed> $block   Scanned block.
		 * @param int          $note_id Note ID.
		 * @param string       $kind    Anchor kind.
		 * @return array<mixed>|null Entry.
		 */
		private static function entry_of( array $block, int $note_id, string $kind ): ?array {
			$marker = Gutenberg_Suggestion_Block_Scanner::marker( $block );
			if ( null === $marker ) {
				return null;
			}
			list( $comment_id, $linked ) = Gutenberg_Suggestion_Block_Scanner::marker_note_ids( $block );
			$is_own                      = null === $comment_id ? in_array( $note_id, $linked, true ) : $comment_id === $note_id;
			$entries                     = $is_own ? array( $marker ) : array();
			foreach ( isset( $marker['nested'] ) && is_array( $marker['nested'] ) ? $marker['nested'] : array() as $entry ) {
				if ( is_array( $entry ) && isset( $entry['commentId'] ) && is_numeric( $entry['commentId'] ) && (int) $entry['commentId'] === $note_id ) {
					$entries[] = $entry;
				}
			}
			foreach ( $entries as $entry ) {
				if ( 'pending-attributes' === $kind ? ! empty( $entry['after'] ) : ( $entry['type'] ?? null ) === $kind ) {
					return $entry;
				}
			}
			return null;
		}

		/**
		 * Content with a mark at each end, so its start and its end count as
		 * surroundings too.
		 *
		 * @param string $content Content.
		 * @return string Content.
		 */
		private static function bounded( string $content ): string {
			return '<start of content>' . $content . '<end of content>';
		}

		/**
		 * Drops the attributes of every block delimiter: a decision on one
		 * block changes the markers on it, and is not to hide its neighbor's.
		 *
		 * @param string $content  Content.
		 * @param bool   $complete Whether every block must be closed. False for a part of the content.
		 * @return string|null Content, or null when its blocks cannot be read.
		 */
		private static function without_block_attributes( string $content, bool $complete = true ): ?string {
			if ( $complete && null === Gutenberg_Suggestion_Block_Scanner::scan( $content ) ) {
				return null;
			}
			return preg_replace_callback(
				'/<!--\s+wp:([a-z][a-z0-9_-]*\/)?([a-z][a-z0-9_-]*)\s+(?:\{(?:(?!-->).)*\}\s+)?(\/)?-->/s',
				static function ( array $parts ): string {
					return '<!-- wp:' . ( '' === $parts[1] ? 'core/' : $parts[1] ) . $parts[2] . ' ' . ( $parts[3] ?? '' ) . '-->';
				},
				$content
			);
		}

		/**
		 * Moves the ends of a range inwards, off the middle of a character.
		 *
		 * @param string $content Content.
		 * @param int    $start   Start.
		 * @param int    $end     End.
		 * @return array{int, int} Start and end.
		 */
		private static function character_bounds( string $content, int $start, int $end ): array {
			while ( $start < $end && 0x80 === ( ord( $content[ $start ] ) & 0xC0 ) ) {
				++$start;
			}
			while ( $end > $start && $end < strlen( $content ) && 0x80 === ( ord( $content[ $end ] ) & 0xC0 ) ) {
				--$end;
			}
			return array( $start, $end );
		}

		/**
		 * A short form of a text to look for: its start, length and hash.
		 *
		 * @param string $text Text.
		 * @return array{head: string, length: int, hash: string}
		 */
		private static function digest( string $text ): array {
			list( , $stop ) = self::character_bounds( $text, 0, min( strlen( $text ), self::CONTEXT ) );
			return array(
				'head'   => substr( $text, 0, $stop ),
				'length' => strlen( $text ),
				'hash'   => md5( $text ),
			);
		}

		/**
		 * Whether content has a text at an offset.
		 *
		 * @param string       $content Content.
		 * @param int          $offset  Offset.
		 * @param array<mixed> $digest  The text's digest.
		 * @return bool
		 */
		private static function has_text_at( string $content, int $offset, array $digest ): bool {
			return isset( $digest['length'], $digest['hash'] ) && is_int( $digest['length'] ) &&
				strlen( $content ) - $offset >= $digest['length'] &&
				md5( substr( $content, $offset, $digest['length'] ) ) === $digest['hash'];
		}

		/**
		 * Whether content holds a text anywhere.
		 *
		 * @param string       $content Content.
		 * @param array<mixed> $digest  The text's digest.
		 * @return bool
		 */
		private static function holds_text( string $content, array $digest ): bool {
			if ( ! isset( $digest['head'] ) || ! is_string( $digest['head'] ) || '' === $digest['head'] ) {
				return false;
			}
			$offset = 0;
			while ( true ) {
				$offset = strpos( $content, $digest['head'], $offset );
				if ( false === $offset ) {
					return false;
				}
				if ( self::has_text_at( $content, $offset, $digest ) ) {
					return true;
				}
				++$offset;
			}
		}

		/**
		 * A value in a form that compares equal whatever its key order.
		 *
		 * @param mixed $value Value.
		 * @return string JSON.
		 */
		private static function comparable( $value ): string {
			$sort = static function ( $item ) use ( &$sort ) {
				if ( ! is_array( $item ) ) {
					return $item;
				}
				if ( ! array_is_list( $item ) ) {
					ksort( $item );
				}
				return array_map( $sort, $item );
			};
			return (string) wp_json_encode( $sort( $value ) );
		}
	}
}
