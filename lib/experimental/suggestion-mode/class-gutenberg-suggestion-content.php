<?php
/**
 * Suggestion mode: moving proposals out of post content and back.
 *
 * @package gutenberg
 */

if ( ! class_exists( 'Gutenberg_Suggestion_Content' ) ) {
	/**
	 * Extracts what suggestions propose from serialized content, and puts it
	 * back.
	 *
	 * `extract()` turns content the editor saved, with full suggestion markers,
	 * into the public baseline plus content-free anchors, and returns what it
	 * took out as items to store on each suggestion's note. `inflate()` is its
	 * exact inverse: given the anchored content and the stored items it returns
	 * the original bytes. Both edit the input by byte range and never
	 * re-serialize a region they do not change.
	 *
	 * | Proposal                         | Anchor left in content                                      | Item `kind` |
	 * |----------------------------------|-------------------------------------------------------------|-------------|
	 * | Inline addition                  | the same `<mark>` with `data-suggestion-run="k"`, emptied   | `inline`    |
	 * | Suggested block (pending-insert) | `<!-- wp:suggestion-placeholder {"id":N,"type":"pending-insert","run":k} /-->` | `block` |
	 * | Proposed attributes (`after`)    | the block opener with `after` replaced by `"run":k`         | `after`     |
 * | Formatting change                | the same `<mark>` with `data-suggestion-run="k"` around the original run | `inline` |
	 * | Moved block (pending-move)       | its sibling list back in the original order, plus `<!-- wp:suggestion-placeholder {"id":N,"type":"pending-move","run":k} /-->` at the proposed position | `move` |
	 *
	 * `k` is a short hash of what was taken out, moved up by one while the note
	 * already has an anchor with that number. The same proposal gets the same
	 * anchor on every save, and a changed one gets another, so an anchor never
	 * names a proposal from an older or a competing write. Each item
	 * keeps the exact anchor it left and the exact original bytes. Inflating an
	 * anchor whose item is missing, or that changed since by more than the
	 * spelling kses gives it, fails closed:
	 * an addition and a suggested block come back as nothing, a formatting
	 * change comes back as the original run, and an attribute proposal is
	 * merged back into the changed opener.
	 *
	 * Order matters, and inflation runs it backwards: block-level extraction
	 * first (a suggested block takes everything inside it, inline markers
	 * included, verbatim), then inline, then moves, whose stored region holds
	 * the anchors the earlier steps left.
	 */
	class Gutenberg_Suggestion_Content {

		/**
		 * Name of the void block that holds a suggested block's place.
		 */
		const PLACEHOLDER = 'core/suggestion-placeholder';

		/**
		 * Version of the stored item format.
		 */
		const VERSION = 1;

		/**
		 * Moves proposals out of content.
		 *
		 * A proposal is only moved out for a suggestion note on the post
		 * (`$notes`). A marker naming any other id proposes nothing anyone can
		 * decide: an addition and a suggested block are dropped with it (which
		 * is what the front end showed of them), and an attribute proposal is
		 * removed from its opener. A structural marker with no id yet (its note
		 * is still being created) is left as it is, as is anything already in
		 * anchor form, any marker the pairing walk sees as unbalanced, any
		 * inline marker whose run holds a block delimiter, and the markers of
		 * `$exclude`d notes.
		 *
		 * An addition takes every marker inside it verbatim, so suggestions
		 * nested in another addition (more additions, deletions) are stored on
		 * the outermost addition's note, and the anchor index finds them in the
		 * re-inflated content.
		 *
		 * A formatting change is only moved out when its note recorded the
		 * original run (`$originals`, the payload's `beforeHTML`), the marked
		 * run is that original plus what the suggestion changed (see
		 * `is_original_of()`), and no other marker sits inside it. Otherwise it
		 * stays in full form for the render strip, so a stale original never
		 * replaces text or markup that was edited since.
		 *
		 * A formatting change that reaches into an addition is in several
		 * marks, and the addition takes some of them away. Each mark left gets
		 * its own part of the original (see `split_formats()`).
		 *
		 * @param string                $content   Serialized content, as kses left it.
		 * @param array<int, true>      $notes     Suggestion note ids of the post.
		 * @param array<int, true>      $exclude   Note ids whose markers to leave in full form.
		 * @param array<int, string>    $originals Original run of each formatting suggestion.
		 * @param array<int, array<mixed>> $deltas Delta of each formatting suggestion that recorded one.
		 * @return array{content: string, items: array<int, array<array<mixed>>>} The
		 *         anchored content and, per note, the extracted items.
		 */
		public static function extract( $content, $notes, $exclude = array(), $originals = array(), $deltas = array() ) {
			$result = array(
				'content' => $content,
				'items'   => array(),
			);
			if ( ! self::may_carry_proposals( $content ) ) {
				return $result;
			}

			$used     = self::anchor_runs( $content );
			$next_run = static function ( int $note_id, string $proposal ) use ( &$used ): int {
				// Seven hex digits fit an integer on 32-bit PHP too.
				$run = (int) hexdec( substr( md5( $proposal ), 0, 7 ) );
				while ( isset( $used[ $note_id ][ $run ] ) ) {
					++$run;
				}
				$used[ $note_id ][ $run ] = true;
				return $run;
			};

			$content = self::extract_blocks( $content, $notes, $exclude, $next_run, $result['items'] );
			$content = self::extract_inline( $content, $notes, $exclude, $originals, $deltas, $next_run, $result['items'] );
			$content = self::extract_moves( $content, $notes, $exclude, $next_run, $result['items'] );

			$result['content'] = $content;
			return $result;
		}

		/**
		 * Drops what content proposes, for content no note can belong to: a
		 * new post, or a post type without notes.
		 *
		 * Every marker is treated as naming no note of the post, one with no
		 * note id yet included: additions and suggested blocks go with their
		 * text, and attribute proposals are removed. Deletions keep their
		 * text, and anything `extract()` would leave alone stays as it is.
		 *
		 * @param string $content Serialized content, as kses left it.
		 * @return string Content.
		 */
		public static function strip( $content ) {
			if ( ! is_string( $content ) || ! self::may_carry_proposals( $content ) ) {
				return $content;
			}
			$items    = array();
			$next_run = static function (): int {
				return 0;
			};
			$content  = self::extract_blocks( $content, array(), array(), $next_run, $items, true );
			return self::extract_inline( $content, array(), array(), array(), array(), $next_run, $items );
		}

		/**
		 * Puts stored proposals back into anchored content.
		 *
		 * @param string                          $content Anchored content.
		 * @param array<int, array<array<mixed>>> $items   Items per note id.
		 * @param bool                            $partial Whether to leave the anchors `$items` has nothing for as
		 *                                                 they are. By default they come back as proposing nothing.
		 * @return string The content as the editor saved it.
		 */
		public static function inflate( $content, $items, bool $partial = false ) {
			if ( ! is_string( $content ) || ! self::may_carry_proposals( $content ) ) {
				return $content;
			}
			$lookup = array();
			foreach ( $items as $note_id => $list ) {
				foreach ( (array) $list as $item ) {
					$key = is_array( $item ) ? self::item_key( $item ) : null;
					if ( null !== $key ) {
						$lookup[ (int) $note_id ][ $key ] = $item;
					}
				}
			}

			$content = self::inflate_moves( $content, $lookup, $partial );
			$content = self::inflate_blocks( $content, $lookup, $partial );
			return self::inflate_inline( $content, $lookup, $partial );
		}

		/**
		 * Lists the anchors in content.
		 *
		 * @param string $content Content.
		 * @return array<int, array<int|string, true>> Note id => set of runs,
		 *         and of `kind:run` keys.
		 */
		public static function anchor_runs( $content ) {
			$runs = array();
			if ( ! is_string( $content ) || ! self::may_carry_proposals( $content ) ) {
				return $runs;
			}
			$add = static function ( int $note_id, string $kind, $run ) use ( &$runs ): void {
				if ( $note_id > 0 && is_numeric( $run ) ) {
					$runs[ $note_id ][ (int) $run ]               = true;
					$runs[ $note_id ][ $kind . ':' . (int) $run ] = true;
				}
			};

			$blocks = self::scan( $content );
			foreach ( (array) $blocks as $block ) {
				if ( self::PLACEHOLDER === $block['name'] ) {
					if ( isset( $block['attrs']['id'], $block['attrs']['run'] ) && is_numeric( $block['attrs']['id'] ) ) {
						$kind = isset( $block['attrs']['type'] ) && 'pending-move' === $block['attrs']['type'] ? 'move' : 'block';
						$add( (int) $block['attrs']['id'], $kind, $block['attrs']['run'] );
					}
					continue;
				}
				$marker = Gutenberg_Suggestion_Block_Scanner::marker( $block );
				if ( ! $marker ) {
					continue;
				}
				if ( isset( $marker['run'] ) ) {
					list( $comment_id, $note_ids ) = Gutenberg_Suggestion_Block_Scanner::marker_note_ids( $block );
					foreach ( null !== $comment_id ? array( $comment_id ) : $note_ids as $note_id ) {
						$add( $note_id, 'after', $marker['run'] );
					}
				}
				// Each nested entry is anchored on its own, whether or not the
				// marker it sits on proposes anything.
				foreach ( isset( $marker['nested'] ) && is_array( $marker['nested'] ) ? $marker['nested'] : array() as $entry ) {
					if ( is_array( $entry ) && isset( $entry['commentId'], $entry['run'] ) && is_numeric( $entry['commentId'] ) ) {
						$add( (int) $entry['commentId'], 'after', $entry['run'] );
					}
				}
			}

			if ( false !== strpos( $content, 'data-suggestion-run' ) ) {
				foreach ( (array) gutenberg_pair_inline_suggestion_markers( $content ) as $marker ) {
					if ( null !== $marker['run'] && $marker['balanced'] ) {
						$add( $marker['id'], 'inline', $marker['run'] );
					}
				}
			}

			return $runs;
		}

		/**
		 * Lists the notes content names: on inline markers and anchors, on
		 * structural markers (their own id, the block's `noteId`s and the
		 * suggestions nested on them) and on placeholders.
		 *
		 * @param string $content Content.
		 * @return array<int, true> Set of note ids.
		 */
		public static function note_ids( $content ) {
			$ids = array();
			if ( ! is_string( $content ) || ! self::may_carry_proposals( $content ) ) {
				return $ids;
			}

			if ( false !== strpos( $content, 'wp-suggestion' ) ) {
				$processor = new WP_HTML_Tag_Processor( $content );
				while ( $processor->next_tag( 'MARK' ) ) {
					$id = $processor->get_attribute( 'data-suggestion-id' );
					if ( is_string( $id ) && (int) $id > 0 ) {
						$ids[ (int) $id ] = true;
					}
				}
			}

			foreach ( (array) self::scan( $content ) as $block ) {
				if ( self::PLACEHOLDER === $block['name'] ) {
					$id = is_array( $block['attrs'] ) && isset( $block['attrs']['id'] ) ? $block['attrs']['id'] : null;
					if ( is_numeric( $id ) && (int) $id > 0 ) {
						$ids[ (int) $id ] = true;
					}
					continue;
				}
				$marker = Gutenberg_Suggestion_Block_Scanner::marker( $block );
				if ( ! $marker ) {
					continue;
				}
				list( $comment_id, $note_ids ) = Gutenberg_Suggestion_Block_Scanner::marker_note_ids( $block );
				if ( null !== $comment_id ) {
					$note_ids[] = $comment_id;
				}
				foreach ( isset( $marker['nested'] ) && is_array( $marker['nested'] ) ? $marker['nested'] : array() as $entry ) {
					if ( is_array( $entry ) && isset( $entry['commentId'] ) && is_numeric( $entry['commentId'] ) && (int) $entry['commentId'] > 0 ) {
						$note_ids[] = (int) $entry['commentId'];
					}
				}
				$ids += array_fill_keys( $note_ids, true );
			}

			return $ids;
		}

		/**
		 * Keeps the items whose anchors are in content.
		 *
		 * @param array<int, array<array<mixed>>> $items   Items per note id.
		 * @param string                          $content Anchored content.
		 * @return array<int, array<array<mixed>>> Items per note id, notes without any left out.
		 */
		public static function filter_present( $items, $content ) {
			$runs     = self::anchor_runs( $content );
			$filtered = array();
			foreach ( $items as $note_id => $list ) {
				foreach ( (array) $list as $item ) {
					$key = is_array( $item ) ? self::item_key( $item ) : null;
					if ( null !== $key && isset( $runs[ $note_id ][ $key ] ) ) {
						$filtered[ $note_id ][] = $item;
					}
				}
			}
			return $filtered;
		}

		/**
		 * Encodes one note's items for storage.
		 *
		 * @param array<array<mixed>> $items Items.
		 * @return string JSON.
		 */
		public static function encode( $items ) {
			return (string) wp_json_encode(
				array(
					'v'     => self::VERSION,
					'items' => array_values( $items ),
				)
			);
		}

		/**
		 * Decodes stored items.
		 *
		 * @param mixed $json Stored JSON.
		 * @return list<array<mixed>> Items, empty for anything unreadable.
		 */
		public static function decode( $json ) {
			$decoded = is_string( $json ) && '' !== $json ? json_decode( $json, true ) : null;
			if ( ! is_array( $decoded ) || ! isset( $decoded['v'], $decoded['items'] ) || self::VERSION !== $decoded['v'] || ! is_array( $decoded['items'] ) ) {
				return array();
			}
			$items = array();
			foreach ( $decoded['items'] as $item ) {
				if ( is_array( $item ) && isset( $item['kind'], $item['run'], $item['anchor'], $item['original'] ) && is_string( $item['anchor'] ) && is_string( $item['original'] ) ) {
					$items[] = $item;
				}
			}
			return $items;
		}

		/**
		 * Filters a stored item to what kses lets an author without
		 * `unfiltered_html` publish.
		 *
		 * An item the save pass extracted from that author's own save is
		 * unchanged by this. An attribute proposal's opener is only rewritten
		 * when one of its values changed, so its bytes stay exact otherwise.
		 *
		 * @param array<mixed> $item Item.
		 * @return array<mixed> Item.
		 */
		public static function kses_item( array $item ): array {
			if ( ! isset( $item['kind'], $item['original'] ) || ! is_string( $item['original'] ) ) {
				return $item;
			}
			if ( 'after' !== $item['kind'] ) {
				// Kses also reorders and re-encodes what it keeps. The exact
				// bytes stay unless it took something out.
				$clean = wp_kses_post( $item['original'] );
				if ( self::markup_signature( $clean ) !== self::markup_signature( $item['original'] ) ) {
					$item['original'] = $clean;
				}
				return $item;
			}

			if ( isset( $item['after'] ) ) {
				$item['after'] = gutenberg_kses_suggestion_value( $item['after'] );
			}
			$attrs  = Gutenberg_Suggestion_Block_Scanner::opener_attributes( $item['original'] );
			$values = $attrs ? json_decode( (string) wp_json_encode( $attrs ), true ) : null;
			$clean  = is_array( $values ) ? gutenberg_kses_suggestion_value( $values ) : null;
			if ( null === $clean ) {
				// Not an opener that can be read: put nothing back.
				$item['original'] = isset( $item['anchor'] ) && is_string( $item['anchor'] ) ? $item['anchor'] : '';
			} elseif ( $clean !== $values ) {
				$opener           = Gutenberg_Suggestion_Block_Scanner::rewrite_opener( $item['original'], $clean );
				$item['original'] = null === $opener && isset( $item['anchor'] ) && is_string( $item['anchor'] ) ? $item['anchor'] : (string) $opener;
			}
			return $item;
		}

		/**
		 * Whether two fragments are the same markup, however it is spelled:
		 * kses writes attributes in its own order and encodes text its own way.
		 *
		 * @param string $a HTML.
		 * @param string $b HTML.
		 * @return bool
		 */
		private static function is_same_markup( string $a, string $b ): bool {
			return $a === $b || self::markup_signature( $a ) === self::markup_signature( $b );
		}

		/**
		 * Reduces HTML to its tags, their attributes in name order, and its
		 * decoded text, so two spellings of the same markup compare equal.
		 *
		 * @param string $html HTML.
		 * @return string Signature.
		 */
		private static function markup_signature( string $html ): string {
			$processor = new WP_HTML_Tag_Processor( $html );
			$tokens    = array();
			while ( $processor->next_token() ) {
				if ( '#tag' !== $processor->get_token_type() ) {
					$tokens[] = array( $processor->get_token_type(), $processor->get_modifiable_text() );
					continue;
				}
				$attributes = array();
				foreach ( (array) $processor->get_attribute_names_with_prefix( '' ) as $name ) {
					$attributes[ $name ] = $processor->get_attribute( $name );
				}
				ksort( $attributes );
				$tokens[] = array( $processor->get_tag(), $processor->is_tag_closer(), $attributes, $processor->get_modifiable_text() );
			}
			return md5( serialize( $tokens ) );
		}

		/**
		 * Cheap probe for content that may hold markers or anchors.
		 *
		 * @param string $content Content.
		 * @return bool
		 */
		public static function may_carry_proposals( $content ) {
			return false !== strpos( $content, 'wp-suggestion-' )
				|| false !== strpos( $content, '"suggestion":' )
				|| false !== strpos( $content, 'wp:suggestion-placeholder' );
		}

		/**
		 * The void block that holds a suggested block's place.
		 *
		 * @param int    $note_id Note id.
		 * @param string $type    Structural marker type.
		 * @param int    $run     Run.
		 * @return string Serialized placeholder.
		 */
		public static function placeholder( $note_id, $type, $run ) {
			return '<!-- wp:suggestion-placeholder ' . serialize_block_attributes(
				array(
					'id'   => (int) $note_id,
					'type' => $type,
					'run'  => (int) $run,
				)
			) . ' /-->';
		}

		/**
		 * Block-level extraction: suggested blocks and attribute proposals.
		 *
		 * @param string             $content  Content.
		 * @param array<int, true>   $notes    Suggestion note ids of the post.
		 * @param array<int, true>   $exclude  Note ids to leave in full form.
		 * @param callable( int, string ): int $next_run Run allocator.
		 * @param array<int, array<array<mixed>>> $items Items per note id, added to.
		 * @param bool               $unowned  Whether a marker naming no note yet is treated as naming one that is not on the post.
		 * @return string Content.
		 */
		private static function extract_blocks( $content, $notes, $exclude, $next_run, &$items, $unowned = false ) {
			if ( false === strpos( $content, '"suggestion":' ) ) {
				return $content;
			}
			$blocks = self::scan( $content );
			if ( null === $blocks ) {
				return $content;
			}

			$edits   = array();
			$swallow = -1;
			foreach ( $blocks as $block ) {
				if ( $block['start'] < $swallow || self::PLACEHOLDER === $block['name'] ) {
					continue;
				}
				$marker = Gutenberg_Suggestion_Block_Scanner::marker( $block );
				if ( ! $marker ) {
					continue;
				}
				$owner = self::block_owner( $block, $notes );
				if ( 0 === $owner && $unowned ) {
					$owner = -1;
				}
				$is_owned = 0 !== $owner && ! isset( $exclude[ $owner ] );

				if ( $is_owned && 'pending-insert' === $marker['type'] ) {
					$swallow = $block['end'];
					if ( $owner < 0 ) {
						$edits[] = array( $block['start'], $block['end'], '' );
						continue;
					}
					$original          = substr( $content, $block['start'], $block['end'] - $block['start'] );
					$run               = $next_run( $owner, $original );
					$anchor            = self::placeholder( $owner, 'pending-insert', $run );
					$edits[]           = array( $block['start'], $block['end'], $anchor );
					$items[ $owner ][] = array(
						'kind'     => 'block',
						'run'      => $run,
						'anchor'   => $anchor,
						'original' => $original,
					);
					continue;
				}

				/*
				 * Attribute proposals: the marker's own, and those of other
				 * authors nested on it, each moved onto its note. One rewrite
				 * of the opener anchors them all.
				 */
				$proposals = array();
				if ( $is_owned && isset( $marker['after'] ) && is_array( $marker['after'] ) && ! empty( $marker['after'] ) ) {
					$proposals[] = array( null, $owner, $marker['after'] );
				}
				foreach ( isset( $marker['nested'] ) && is_array( $marker['nested'] ) ? $marker['nested'] : array() as $index => $entry ) {
					if ( ! is_array( $entry ) || ! isset( $entry['after'] ) || ! is_array( $entry['after'] ) || empty( $entry['after'] ) ) {
						continue;
					}
					$entry_owner = self::nested_owner( $entry, $notes );
					if ( 0 === $entry_owner && $unowned ) {
						$entry_owner = -1;
					}
					if ( 0 !== $entry_owner && ! isset( $exclude[ $entry_owner ] ) ) {
						$proposals[] = array( $index, $entry_owner, $entry['after'] );
					}
				}
				if ( ! $proposals ) {
					continue;
				}
				$opener = substr( $content, $block['start'], $block['opener_length'] );
				$attrs  = Gutenberg_Suggestion_Block_Scanner::opener_attributes( $opener );
				$outer  = self::opener_marker( $attrs );
				if ( null === $outer ) {
					continue;
				}
				$nested = isset( $outer->nested ) && is_array( $outer->nested ) ? $outer->nested : array();
				$runs   = array();
				foreach ( $proposals as $key => $proposal ) {
					list( $index, $note_id ) = $proposal;
					$target                  = null === $index ? $outer : ( $nested[ $index ] ?? null );
					if ( ! $target instanceof stdClass ) {
						continue;
					}
					unset( $target->after );
					if ( $note_id > 0 ) {
						$runs[ $key ] = $next_run( $note_id, $opener );
						$target->run  = $runs[ $key ];
					}
				}
				$anchor = Gutenberg_Suggestion_Block_Scanner::rewrite_opener( $opener, $attrs );
				if ( null === $anchor ) {
					continue;
				}
				$edits[] = array( $block['start'], $block['start'] + $block['opener_length'], $anchor );
				foreach ( $runs as $key => $run ) {
					$items[ $proposals[ $key ][1] ][] = array(
						'kind'     => 'after',
						'run'      => $run,
						'anchor'   => $anchor,
						'original' => $opener,
						'after'    => $proposals[ $key ][2],
					);
				}
			}

			return gutenberg_apply_suggestion_splices( $content, $edits );
		}

		/**
		 * Inline extraction: additions and formatting changes.
		 *
		 * @param string             $content   Content.
		 * @param array<int, true>   $notes     Suggestion note ids of the post.
		 * @param array<int, true>   $exclude   Note ids to leave in full form.
		 * @param array<int, string> $originals Original run of each formatting suggestion.
		 * @param array<int, array<mixed>> $deltas Delta of each formatting suggestion that recorded one.
		 * @param callable( int, string ): int $next_run Run allocator.
		 * @param array<int, array<array<mixed>>> $items Items per note id, added to.
		 * @return string Content.
		 */
		private static function extract_inline( $content, $notes, $exclude, $originals, $deltas, $next_run, &$items ) {
			if ( false === strpos( $content, 'wp-suggestion-' ) ) {
				return $content;
			}
			$markers = gutenberg_pair_inline_suggestion_markers( $content );
			if ( null === $markers ) {
				return $content;
			}

			$split = self::split_formats( $content, $markers, $exclude, $originals, $deltas );

			$edits = array();
			// End of the last run taken whole: markers inside it go with it.
			$covered = -1;
			foreach ( $markers as $marker ) {
				if ( $marker['start'] < $covered ) {
					continue;
				}
				if ( null !== $marker['run'] || ! $marker['balanced'] || 'del' === $marker['kind'] ) {
					continue;
				}
				// A balanced marker has both; the checks tell static analysis so.
				if ( null === $marker['end'] || null === $marker['closer'] || self::spans_block_delimiter( $content, $marker['start'], $marker['end'] ) ) {
					continue;
				}
				$note_id = (int) $marker['id'];
				if ( isset( $exclude[ $note_id ] ) ) {
					continue;
				}
				if ( isset( $split['keep'][ $marker['start'] ] ) ) {
					$covered = $marker['end'];
					continue;
				}
				$inner = '';
				if ( 'format' === $marker['kind'] ) {
					$inner_start = $marker['start'] + $marker['length'];
					$slice       = $split['slices'][ $marker['start'] ] ?? null;
					if ( isset( $notes[ $note_id ] ) && null !== $slice ) {
						$inner = $slice;
					} elseif (
						! isset( $notes[ $note_id ], $originals[ $note_id ] ) ||
						! is_string( $originals[ $note_id ] ) ||
						$marker['inner_markers'] > 0 ||
						! self::is_original_of( $originals[ $note_id ], substr( $content, $inner_start, $marker['closer'][0] - $inner_start ), $deltas[ $note_id ] ?? null )
					) {
						continue;
					} else {
						$inner = $originals[ $note_id ];
					}
				}
				$covered = $marker['end'];
				if ( ! isset( $notes[ $note_id ] ) ) {
					$edits[] = array( $marker['start'], $marker['end'], '' );
					continue;
				}
				$original = substr( $content, $marker['start'], $marker['end'] - $marker['start'] );
				$run      = $next_run( $note_id, $original . $inner );
				$anchor   = self::anchor_opener( substr( $content, $marker['start'], $marker['length'] ), $run )
					. $inner
					. substr( $content, $marker['closer'][0], $marker['closer'][1] );

				$edits[]             = array( $marker['start'], $marker['end'], $anchor );
				$items[ $note_id ][] = array(
					'kind'     => 'inline',
					'run'      => $run,
					'anchor'   => $anchor,
					'original' => $original,
				);
			}

			return gutenberg_apply_suggestion_splices( $content, $edits );
		}

		/**
		 * Move extraction: a pending move goes back to its original position.
		 *
		 * A move is stored as the block at its proposed position with
		 * `metadata.suggestion.fromIndex` recording where it came from. A
		 * sibling list is put back in its original order under the same rules
		 * the front-end restore (`gutenberg_restore_pending_move_block_order()`)
		 * applies: exactly one pending move in the list, no `crossedParents`,
		 * an origin on the same side of the root boundary, a `fromIndex` in
		 * range. It also needs only whitespace between the siblings, so moving
		 * block substrings never moves other markup. Anything else stays in the
		 * proposed order, as before.
		 *
		 * The region between the move's two positions is rewritten with the
		 * same separators in the same places, and a placeholder marks the
		 * proposed position. The item keeps the exact region before and after,
		 * and where the placeholder sits in it.
		 *
		 * @param string             $content  Content.
		 * @param array<int, true>   $notes    Suggestion note ids of the post.
		 * @param array<int, true>   $exclude  Note ids to leave in full form.
		 * @param callable( int, string ): int $next_run Run allocator.
		 * @param array<int, array<array<mixed>>> $items Items per note id, added to.
		 * @return string Content.
		 */
		private static function extract_moves( $content, $notes, $exclude, $next_run, &$items ) {
			if ( false === strpos( $content, '"pending-move"' ) ) {
				return $content;
			}
			$blocks = self::scan( $content );
			if ( null === $blocks ) {
				return $content;
			}

			$lists = array( array( true, array() ) );
			foreach ( $blocks as $index => $block ) {
				if ( null === $block['parent'] ) {
					$lists[0][1][] = $index;
				}
				if ( count( $block['children'] ) > 1 ) {
					$lists[] = array( false, $block['children'] );
				}
			}

			$candidates = array();
			foreach ( $lists as $list ) {
				list( $is_root, $siblings ) = $list;
				$count                      = count( $siblings );
				if ( $count < 2 ) {
					continue;
				}
				$moves = array();
				foreach ( $siblings as $offset => $index ) {
					$block = $blocks[ $index ];
					if ( self::PLACEHOLDER === $block['name'] ) {
						if ( isset( $block['attrs']['type'] ) && 'pending-move' === $block['attrs']['type'] ) {
							// Already in anchor form.
							continue 2;
						}
						continue;
					}
					$marker = Gutenberg_Suggestion_Block_Scanner::marker( $block );
					if ( $marker && 'pending-move' === $marker['type'] ) {
						$moves[] = $offset;
					}
				}
				if ( 1 !== count( $moves ) ) {
					continue;
				}
				$current = $moves[0];
				$block   = $blocks[ $siblings[ $current ] ];
				$marker  = Gutenberg_Suggestion_Block_Scanner::marker( $block );
				if ( ! isset( $marker['fromIndex'] ) || ! is_numeric( $marker['fromIndex'] ) || ! empty( $marker['crossedParents'] ) ) {
					continue;
				}
				$from_parent = isset( $marker['fromParentClientId'] ) ? $marker['fromParentClientId'] : null;
				if ( ( null === $from_parent || '' === $from_parent ) !== $is_root ) {
					continue;
				}
				// The editor counts markup before the first block as a Classic
				// block, which the scan does not list.
				$has_classic = $is_root && '' !== trim( substr( $content, 0, $blocks[ $siblings[0] ]['start'] ) );
				$from        = (int) $marker['fromIndex'] - ( $has_classic ? 1 : 0 );
				if ( $from < 0 || $from >= $count || $from === $current ) {
					continue;
				}
				$owner = self::block_owner( $block, $notes );
				if ( $owner <= 0 || isset( $exclude[ $owner ] ) ) {
					continue;
				}

				$gaps = array();
				for ( $offset = 0; $offset < $count - 1; $offset++ ) {
					$gap_start = $blocks[ $siblings[ $offset ] ]['end'];
					$gap       = substr( $content, $gap_start, $blocks[ $siblings[ $offset + 1 ] ]['start'] - $gap_start );
					if ( '' !== trim( $gap ) ) {
						continue 2;
					}
					$gaps[ $offset ] = $gap;
				}

				$low   = min( $current, $from );
				$high  = max( $current, $from );
				$order = range( $low, $high );
				array_splice( $order, $current - $low, 1 );
				array_splice( $order, $from - $low, 0, array( $current ) );
				$baseline = '';
				foreach ( $order as $slot => $offset ) {
					$block     = $blocks[ $siblings[ $offset ] ];
					$baseline .= substr( $content, $block['start'], $block['end'] - $block['start'] );
					if ( $low + $slot < $high ) {
						$baseline .= $gaps[ $low + $slot ];
					}
				}
				$start = $blocks[ $siblings[ $low ] ]['start'];
				$end   = $blocks[ $siblings[ $high ] ]['end'];

				$candidates[] = array( $start, $end, $owner, $baseline, $gaps[ $low ], $current < $from );
			}

			// A move nested inside another move's region goes with that region.
			$edits = array();
			foreach ( $candidates as $candidate ) {
				foreach ( $candidates as $other ) {
					if ( $other !== $candidate && $other[0] <= $candidate[0] && $candidate[1] <= $other[1] ) {
						continue 2;
					}
				}
				list( $start, $end, $owner, $baseline, $separator, $moved_up ) = $candidate;

				$original    = substr( $content, $start, $end - $start );
				$run         = $next_run( $owner, $original );
				$placeholder = self::placeholder( $owner, 'pending-move', $run );
				$anchor      = $moved_up ? $placeholder . $separator . $baseline : $baseline . $separator . $placeholder;

				$edits[]           = array( $start, $end, $anchor );
				$items[ $owner ][] = array(
					'kind'     => 'move',
					'run'      => $run,
					'anchor'   => $anchor,
					'original' => $original,
					'offset'   => $moved_up ? 0 : strlen( $baseline . $separator ),
				);
			}

			return gutenberg_apply_suggestion_splices( $content, $edits );
		}

		/**
		 * Move inflation: puts a moved block back at its proposed position.
		 *
		 * The region around the placeholder must still be exactly what the
		 * extraction left; otherwise the placeholder is dropped and the blocks
		 * stay in the original order.
		 *
		 * @param string                                  $content Content.
		 * @param array<int, array<string, array<mixed>>> $lookup  Items by note id and `kind:run`.
		 * @param bool                                    $partial Whether to leave anchors without an item as they are.
		 * @return string Content.
		 */
		private static function inflate_moves( $content, $lookup, bool $partial ) {
			if ( false === strpos( $content, '"type":"pending-move"' ) ) {
				return $content;
			}
			$blocks = self::scan( $content );
			if ( null === $blocks ) {
				return $content;
			}

			$edits = array();
			foreach ( $blocks as $block ) {
				if ( self::PLACEHOLDER !== $block['name'] || ! isset( $block['attrs']['type'] ) || 'pending-move' !== $block['attrs']['type'] ) {
					continue;
				}
				$note_id = isset( $block['attrs']['id'] ) && is_numeric( $block['attrs']['id'] ) ? (int) $block['attrs']['id'] : 0;
				$run     = isset( $block['attrs']['run'] ) && is_numeric( $block['attrs']['run'] ) ? (int) $block['attrs']['run'] : -1;
				$item    = $lookup[ $note_id ][ 'move:' . $run ] ?? null;
				if ( $item && isset( $item['offset'], $item['anchor'], $item['original'] ) && is_scalar( $item['offset'] ) && is_string( $item['anchor'] ) && is_string( $item['original'] ) ) {
					foreach ( self::move_anchor_spellings( $item['anchor'], (int) $item['offset'] ) as list( $anchor, $offset ) ) {
						$start = $block['start'] - $offset;
						if ( $start >= 0 && substr( $content, $start, strlen( $anchor ) ) === $anchor ) {
							$edits[] = array( $start, $start + strlen( $anchor ), $item['original'] );
							continue 2;
						}
					}
				}
				if ( $partial && ! $item ) {
					continue;
				}
				$edits[] = array( $block['start'], $block['end'], '' );
			}

			return gutenberg_apply_suggestion_splices( $content, $edits );
		}

		/**
		 * The bytes a move's anchor can have in stored content: as the
		 * extraction left it, and as kses writes it back when an author
		 * without `unfiltered_html` saves the stored content.
		 *
		 * @param string $anchor The anchor the extraction left.
		 * @param int    $offset Where the placeholder sits in it.
		 * @return list<array{string, int}> Each spelling, with its placeholder's offset.
		 */
		private static function move_anchor_spellings( string $anchor, int $offset ): array {
			$spellings = array( array( $anchor, $offset ) );
			$filtered  = wp_kses_post( $anchor );
			// The blocks around the placeholder are not part of the proposal,
			// so one kses took something out of is not put back.
			if ( $filtered !== $anchor && self::markup_signature( $filtered ) === self::markup_signature( $anchor ) ) {
				$spellings[] = array( $filtered, strlen( wp_kses_post( substr( $anchor, 0, $offset ) ) ) );
			}
			return $spellings;
		}

		/**
		 * Block-level inflation.
		 *
		 * @param string                                  $content Content.
		 * @param array<int, array<string, array<mixed>>> $lookup  Items by note id and `kind:run`.
		 * @param bool                                    $partial Whether to leave anchors without an item as they are.
		 * @return string Content.
		 */
		private static function inflate_blocks( $content, $lookup, bool $partial ) {
			if ( false === strpos( $content, 'wp:suggestion-placeholder' ) && false === strpos( $content, '"run":' ) ) {
				return $content;
			}
			$blocks = self::scan( $content );
			if ( null === $blocks ) {
				return $content;
			}

			$edits = array();
			foreach ( $blocks as $block ) {
				if ( self::PLACEHOLDER === $block['name'] ) {
					$note_id = isset( $block['attrs']['id'] ) && is_numeric( $block['attrs']['id'] ) ? (int) $block['attrs']['id'] : 0;
					$run     = isset( $block['attrs']['run'] ) && is_numeric( $block['attrs']['run'] ) ? (int) $block['attrs']['run'] : -1;
					$is_move = isset( $block['attrs']['type'] ) && 'pending-move' === $block['attrs']['type'];
					$item    = $is_move ? null : ( $lookup[ $note_id ][ 'block:' . $run ] ?? null );
					if ( $partial && ! $item ) {
						continue;
					}
					// The placeholder carries nothing but its id, type and run,
					// so a re-encoded copy still names the same item. A move's
					// placeholder still here could not be restored, so the
					// blocks stay in the original order.
					$edits[] = array( $block['start'], $block['end'], $item && isset( $item['original'] ) && is_string( $item['original'] ) ? $item['original'] : '' );
					continue;
				}

				$marker = Gutenberg_Suggestion_Block_Scanner::marker( $block );
				if ( ! $marker ) {
					continue;
				}
				// The proposal items anchored here: the marker's own (key
				// `outer`) and each nested entry's (key: its index).
				$found = array();
				if ( isset( $marker['run'] ) && is_numeric( $marker['run'] ) ) {
					list( $comment_id, $note_ids ) = Gutenberg_Suggestion_Block_Scanner::marker_note_ids( $block );
					foreach ( null !== $comment_id ? array( $comment_id ) : $note_ids as $note_id ) {
						if ( isset( $lookup[ $note_id ][ 'after:' . (int) $marker['run'] ] ) ) {
							$found['outer'] = $lookup[ $note_id ][ 'after:' . (int) $marker['run'] ];
							break;
						}
					}
				}
				foreach ( isset( $marker['nested'] ) && is_array( $marker['nested'] ) ? $marker['nested'] : array() as $index => $entry ) {
					if ( is_array( $entry ) && isset( $entry['run'], $entry['commentId'] ) && is_numeric( $entry['run'] ) && is_numeric( $entry['commentId'] ) ) {
						$item = $lookup[ (int) $entry['commentId'] ][ 'after:' . (int) $entry['run'] ] ?? null;
						if ( $item ) {
							$found[ $index ] = $item;
						}
					}
				}
				if ( ! $found ) {
					continue;
				}
				$opener = substr( $content, $block['start'], $block['opener_length'] );
				// The original opener has every proposal of the block, so it
				// only fits when all of them go back.
				$is_whole = ! $partial || count( $found ) === count( array_filter( array_merge( array( $marker ), array_values( (array) ( $marker['nested'] ?? array() ) ) ), static fn( $entry ) => is_array( $entry ) && isset( $entry['run'] ) ) );
				foreach ( $is_whole ? $found : array() as $item ) {
					if ( isset( $item['anchor'], $item['original'] ) && is_string( $item['original'] ) && $opener === $item['anchor'] ) {
						$edits[] = array( $block['start'], $block['start'] + $block['opener_length'], $item['original'] );
						continue 2;
					}
				}
				// The opener changed since (another writer re-encoded or edited
				// it), or holds anchors to leave alone: put each proposal back
				// into what is there now.
				$attrs = Gutenberg_Suggestion_Block_Scanner::opener_attributes( $opener );
				$outer = self::opener_marker( $attrs );
				if ( null === $outer ) {
					continue;
				}
				$nested = isset( $outer->nested ) && is_array( $outer->nested ) ? $outer->nested : array();
				foreach ( $found as $key => $item ) {
					$target = 'outer' === $key ? $outer : ( $nested[ $key ] ?? null );
					if ( ! $target instanceof stdClass || ! isset( $item['after'] ) ) {
						continue;
					}
					unset( $target->run );
					$target->after = self::original_after( $item, 'outer' === $key ? null : $target ) ?? json_decode( (string) wp_json_encode( $item['after'] ) );
				}
				$merged = Gutenberg_Suggestion_Block_Scanner::rewrite_opener( $opener, $attrs );
				if ( null !== $merged ) {
					$edits[] = array( $block['start'], $block['start'] + $block['opener_length'], $merged );
				}
			}

			return gutenberg_apply_suggestion_splices( $content, $edits );
		}

		/**
		 * Inline inflation.
		 *
		 * @param string                                  $content Content.
		 * @param array<int, array<string, array<mixed>>> $lookup  Items by note id and `kind:run`.
		 * @param bool                                    $partial Whether to leave anchors without an item as they are.
		 * @return string Content.
		 */
		private static function inflate_inline( $content, $lookup, bool $partial ) {
			if ( false === strpos( $content, 'data-suggestion-run' ) ) {
				return $content;
			}
			$markers = gutenberg_pair_inline_suggestion_markers( $content );
			if ( null === $markers ) {
				return $content;
			}

			$edits = array();
			foreach ( $markers as $marker ) {
				if ( null === $marker['run'] || ! $marker['balanced'] || ! is_numeric( $marker['run'] ) ) {
					continue;
				}
				if ( null === $marker['end'] || self::spans_block_delimiter( $content, $marker['start'], $marker['end'] ) ) {
					continue;
				}
				$span = substr( $content, $marker['start'], $marker['end'] - $marker['start'] );
				$item = $lookup[ $marker['id'] ][ 'inline:' . (int) $marker['run'] ] ?? null;
				if ( $item && isset( $item['anchor'], $item['original'] ) && is_string( $item['anchor'] ) && is_string( $item['original'] ) && self::is_same_markup( $span, $item['anchor'] ) ) {
					$edits[] = array( $marker['start'], $marker['end'], $item['original'] );
					continue;
				}
				if ( $partial && ! $item ) {
					continue;
				}
				if ( 'add' === $marker['kind'] ) {
					// Fail closed: an anchor nobody can vouch for proposes nothing.
					$edits[] = array( $marker['start'], $marker['end'], '' );
				} elseif ( 'format' === $marker['kind'] && null !== $marker['closer'] ) {
					// Fail closed: keep the original run the anchor holds.
					$edits[] = array( $marker['start'], $marker['start'] + $marker['length'], '' );
					$edits[] = array( $marker['closer'][0], $marker['closer'][0] + $marker['closer'][1], '' );
				}
			}

			return gutenberg_apply_suggestion_splices( $content, $edits );
		}

		/**
		 * Scans content, keeping the scan only when every block has the offsets
		 * the scanner gives a closed block.
		 *
		 * @param string $content Serialized blocks.
		 * @return array<int, array{name: string, attrs: array<mixed>, start: int, opener_length: int, closer_start: int|null, closer_length: int|null, end: int, parent: int|null, children: list<int>}>|null
		 *         Blocks as `Gutenberg_Suggestion_Block_Scanner::scan()` lists
		 *         them, or null when it returns null.
		 */
		private static function scan( string $content ): ?array {
			$scanned = Gutenberg_Suggestion_Block_Scanner::scan( $content );
			if ( null === $scanned ) {
				return null;
			}
			$blocks = array();
			foreach ( $scanned as $index => $block ) {
				if ( null === $block['end'] ) {
					return null;
				}
				$blocks[ $index ] = $block;
			}
			return $blocks;
		}

		/**
		 * The `metadata.suggestion` marker of decoded opener attributes.
		 *
		 * @param object|null $attrs Attributes, as `Gutenberg_Suggestion_Block_Scanner::opener_attributes()` decodes them.
		 * @return stdClass|null Marker, or null when the attributes have none.
		 */
		private static function opener_marker( $attrs ): ?stdClass {
			$metadata = $attrs instanceof stdClass && isset( $attrs->metadata ) ? $attrs->metadata : null;
			$marker   = $metadata instanceof stdClass && isset( $metadata->suggestion ) ? $metadata->suggestion : null;
			return $marker instanceof stdClass ? $marker : null;
		}

		/**
		 * The proposal an item's original opener holds for a marker entry.
		 *
		 * The item's `after` is stored as arrays, where an empty object reads
		 * as an empty list; the original opener still has the JSON the editor
		 * wrote.
		 *
		 * @param array<mixed>  $item   Item.
		 * @param stdClass|null $nested The nested entry now in the opener, or null for the marker.
		 * @return mixed The proposal, or null when the original has none for it.
		 */
		private static function original_after( array $item, ?stdClass $nested ) {
			$original = isset( $item['original'] ) && is_string( $item['original'] ) ? $item['original'] : '';
			$marker   = self::opener_marker( Gutenberg_Suggestion_Block_Scanner::opener_attributes( $original ) );
			if ( null === $marker ) {
				return null;
			}
			if ( null === $nested ) {
				return $marker->after ?? null;
			}
			$comment_id = get_object_vars( $nested )['commentId'] ?? null;
			foreach ( isset( $marker->nested ) && is_array( $marker->nested ) ? $marker->nested : array() as $entry ) {
				$entry = $entry instanceof stdClass ? get_object_vars( $entry ) : array();
				if ( null !== $comment_id && ( $entry['commentId'] ?? null ) === $comment_id ) {
					return $entry['after'] ?? null;
				}
			}
			return null;
		}

		/**
		 * The `kind:run` key of an item.
		 *
		 * @param array<mixed> $item Item.
		 * @return string|null Key, or null when the item has no kind or run.
		 */
		private static function item_key( array $item ): ?string {
			if ( ! isset( $item['kind'], $item['run'] ) || ! is_string( $item['kind'] ) || ! is_scalar( $item['run'] ) ) {
				return null;
			}
			return $item['kind'] . ':' . (int) $item['run'];
		}

		/**
		 * The note a block's structural marker belongs to.
		 *
		 * @param array<mixed>     $block Scanned block.
		 * @param array<int, true> $notes Suggestion note ids of the post.
		 * @return int The note id; 0 when the marker names no note yet; -1 when
		 *             its `commentId` is not a suggestion note of the post.
		 */
		private static function block_owner( $block, $notes ) {
			list( $comment_id, $note_ids ) = Gutenberg_Suggestion_Block_Scanner::marker_note_ids( $block );
			if ( null !== $comment_id && $comment_id > 0 ) {
				return isset( $notes[ $comment_id ] ) ? $comment_id : -1;
			}
			// Notes of suggestions nested on the marker are not the marker's.
			$marker = Gutenberg_Suggestion_Block_Scanner::marker( $block );
			$nested = array();
			foreach ( $marker && isset( $marker['nested'] ) && is_array( $marker['nested'] ) ? $marker['nested'] : array() as $entry ) {
				if ( is_array( $entry ) && isset( $entry['commentId'] ) && is_numeric( $entry['commentId'] ) ) {
					$nested[ (int) $entry['commentId'] ] = true;
				}
			}
			foreach ( $note_ids as $note_id ) {
				if ( isset( $notes[ $note_id ] ) && ! isset( $nested[ $note_id ] ) ) {
					return $note_id;
				}
			}
			return 0;
		}

		/**
		 * The note a suggestion nested on a block's marker belongs to.
		 *
		 * @param array<mixed>     $entry Nested marker entry.
		 * @param array<int, true> $notes Suggestion note ids of the post.
		 * @return int The note id; 0 when the entry names no note yet; -1 when
		 *             its `commentId` is not a suggestion note of the post.
		 */
		private static function nested_owner( array $entry, array $notes ): int {
			if ( ! isset( $entry['commentId'] ) || ! is_numeric( $entry['commentId'] ) || (int) $entry['commentId'] <= 0 ) {
				return 0;
			}
			return isset( $notes[ (int) $entry['commentId'] ] ) ? (int) $entry['commentId'] : -1;
		}

		/**
		 * Whether a byte range of serialized content holds a block delimiter.
		 *
		 * Inline markers are paired across the whole content, but a marker's
		 * run never leaves its block. A span that does is markup one block
		 * opens and another closes, and replacing it would take the blocks in
		 * between with it.
		 *
		 * @param string $content Serialized content.
		 * @param int    $start   Start of the range.
		 * @param int    $end     Offset just past the range.
		 * @return bool
		 */
		private static function spans_block_delimiter( string $content, int $start, int $end ): bool {
			return 1 === preg_match( '/<!--\s+\/?wp:/', substr( $content, $start, $end - $start ) );
		}

		/**
		 * Divides the originals of formatting changes that reach into an
		 * addition.
		 *
		 * The render strip compares all marks of a change with its original.
		 * Once the addition has moved out with some of them, the others no
		 * longer match and would show the proposed formatting, so each needs
		 * its own part of the original in its anchor. When a change cannot be
		 * divided, the additions it reaches into stay in the content instead.
		 *
		 * @param string             $content   Content.
		 * @param array<int, array{kind: string, id: int, start: int, length: int, end: int|null, closer: array{0: int, 1: int}|null, balanced: bool, run: string|null, inner_markers: int}> $markers Paired markers.
		 * @param array<int, true>   $exclude   Note ids to leave in full form.
		 * @param array<int, string> $originals Original run of each formatting suggestion.
		 * @param array<int, array<mixed>> $deltas Delta of each formatting suggestion that recorded one.
		 * @return array{slices: array<int, string>, keep: array<int, true>} The
		 *         original of each mark outside the additions, and the
		 *         outermost additions to leave alone, by offset.
		 */
		private static function split_formats( string $content, array $markers, array $exclude, array $originals, array $deltas ): array {
			$split = array(
				'slices' => array(),
				'keep'   => array(),
			);
			// Marks and outermost additions of each change, in order.
			$marks     = array();
			$additions = array();
			$outside   = array();
			$add       = array( -1, -1 );
			foreach ( $markers as $marker ) {
				$is_inside = $marker['start'] < $add[1];
				if ( 'add' === $marker['kind'] && ! $is_inside ) {
					$add = array( $marker['start'], $marker['end'] ?? strlen( $content ) );
				} elseif ( 'format' === $marker['kind'] && null === $marker['run'] && isset( $originals[ $marker['id'] ] ) ) {
					$marks[ $marker['id'] ][] = $marker;
					if ( $is_inside ) {
						$additions[ $marker['id'] ][ $add[0] ] = true;
					} else {
						$outside[ $marker['id'] ][ $marker['start'] ] = true;
					}
				}
			}

			foreach ( array_intersect_key( $additions, $outside ) as $note_id => $starts ) {
				$slices = isset( $exclude[ $note_id ] ) ? null : self::slice_original( $content, $marks[ $note_id ], $outside[ $note_id ], $originals[ $note_id ], $deltas[ $note_id ] ?? null );
				if ( null === $slices ) {
					$split['keep'] += $starts;
				} else {
					$split['slices'] += $slices;
				}
			}
			return $split;
		}

		/**
		 * The part of a formatting change's original each of its marks covers.
		 *
		 * @param string            $content  Content.
		 * @param array<int, array{start: int, length: int, closer: array{0: int, 1: int}|null, balanced: bool, inner_markers: int}> $marks The change's marks, in order.
		 * @param array<int, true>  $wanted   Offsets of the marks to return.
		 * @param string            $original Recorded original of all of them.
		 * @param array<mixed>|null $delta    Recorded delta, if any.
		 * @return array<int, string>|null Original by mark offset, or null when
		 *                                 any mark cannot be told apart.
		 */
		private static function slice_original( string $content, array $marks, array $wanted, string $original, ?array $delta ): ?array {
			$characters = gutenberg_get_inline_suggestion_characters( $original );
			if ( null === $characters ) {
				return null;
			}
			$slices = array();
			$offset = 0;
			// A delta counts UTF-16 code units, as the editor's rich text does.
			$units = 0;
			foreach ( $marks as $mark ) {
				$inner_start = $mark['start'] + $mark['length'];
				if ( ! $mark['balanced'] || null === $mark['closer'] ) {
					return null;
				}
				$run = substr( $content, $inner_start, $mark['closer'][0] - $inner_start );
				$now = gutenberg_get_inline_suggestion_characters( $run );
				if ( null === $now ) {
					return null;
				}
				$part = array_slice( $characters, $offset, count( $now ) );
				if ( isset( $wanted[ $mark['start'] ] ) ) {
					$slice   = gutenberg_serialize_inline_suggestion_characters( $part );
					$shifted = null;
					if ( null !== $delta ) {
						$shifted = array();
						foreach ( $delta as $entry ) {
							if ( is_array( $entry ) && isset( $entry['offset'] ) && is_int( $entry['offset'] ) ) {
								$entry['offset'] -= $units;
								$shifted[]        = $entry;
							}
						}
					}
					if ( $mark['inner_markers'] > 0 || ! self::is_original_of( $slice, $run, $shifted ) ) {
						return null;
					}
					$slices[ $mark['start'] ] = $slice;
				}
				$offset += count( $now );
				foreach ( $now as $character ) {
					$units += self::utf16_length( $character['html'] );
				}
			}
			return count( $characters ) === $offset ? $slices : null;
		}

		/**
		 * How many UTF-16 code units a split character takes.
		 *
		 * @param string $html Character, as `gutenberg_get_inline_suggestion_characters()` lists it.
		 * @return int
		 */
		private static function utf16_length( string $html ): int {
			return 4 === strlen( $html ) && ord( $html[0] ) >= 0xF0 ? 2 : 1;
		}

		/**
		 * Whether a formatting suggestion's recorded original is the marked
		 * run without the suggestion.
		 *
		 * Both must hold the same characters, and each character's formatting
		 * may differ only by what the suggestion changed there: as many
		 * elements more and fewer as the delta adds and removes at that
		 * offset. Without a delta, a character must not swap an element for
		 * the same element with other attributes (a link whose address
		 * changed), which is an edit to the text's own markup. Anything the
		 * character split does not understand counts as a mismatch.
		 *
		 * @param string $original Recorded original (`beforeHTML`).
		 * @param string $run      Marked run, with the proposed formatting.
		 * @param mixed  $delta    The suggestion's delta, or null when it recorded none.
		 * @return bool
		 */
		private static function is_original_of( string $original, string $run, $delta ): bool {
			$before = gutenberg_get_inline_suggestion_characters( $original );
			$now    = gutenberg_get_inline_suggestion_characters( $run );
			if ( null === $before || null === $now || count( $before ) !== count( $now ) ) {
				return false;
			}

			// A delta counts UTF-16 code units, as the editor's rich text does.
			$offset = 0;
			foreach ( $now as $index => $character ) {
				if ( $character['html'] !== $before[ $index ]['html'] ) {
					return false;
				}
				$was     = self::formatting_of( $before[ $index ]['stack'] );
				$is      = self::formatting_of( $character['stack'] );
				$added   = array_diff_key( $is, $was );
				$removed = array_diff_key( $was, $is );
				if ( $added || $removed ) {
					if ( ! is_array( $delta ) ) {
						if ( array_intersect( $added, $removed ) ) {
							return false;
						}
					} else {
						$may_add    = 0;
						$may_remove = 0;
						foreach ( $delta as $entry ) {
							if ( is_array( $entry ) && isset( $entry['offset'], $entry['length'] ) && is_int( $entry['offset'] ) && is_int( $entry['length'] ) && $entry['offset'] <= $offset && $offset < $entry['offset'] + $entry['length'] ) {
								$may_add    += isset( $entry['added'] ) && is_array( $entry['added'] ) ? count( $entry['added'] ) : 0;
								$may_remove += isset( $entry['removed'] ) && is_array( $entry['removed'] ) ? count( $entry['removed'] ) : 0;
							}
						}
						if ( count( $added ) > $may_add || count( $removed ) > $may_remove ) {
							return false;
						}
					}
				}
				$offset += self::utf16_length( $character['html'] );
			}
			return true;
		}

		/**
		 * The elements formatting a character, tag name by opener. Markers
		 * and note highlights are not the text's formatting.
		 *
		 * @param list<array{tag: string, opener: string, kind: string|null, id: int, run: bool, note: bool}> $stack Elements open around the character.
		 * @return array<string, string>
		 */
		private static function formatting_of( array $stack ): array {
			$elements = array();
			foreach ( $stack as $element ) {
				if ( null === $element['kind'] && ! $element['note'] ) {
					$elements[ $element['opener'] ] = $element['tag'];
				}
			}
			return $elements;
		}

		/**
		 * Adds the run attribute to an inline marker opener.
		 *
		 * @param string $opener Exact opener.
		 * @param int    $run    Run.
		 * @return string Opener in anchor form.
		 */
		private static function anchor_opener( $opener, $run ) {
			$processor = new WP_HTML_Tag_Processor( $opener );
			$processor->next_tag();
			$processor->set_attribute( 'data-suggestion-run', (string) $run );
			return $processor->get_updated_html();
		}
	}
}
