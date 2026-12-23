<?php
/**
 * PROTOTYPE backlink discovery for the Query Loop "Links to this post" filter
 * and the experimental `core/backlink-context` block.
 *
 * This is a bounded, replaceable data source for trying the block out. It is
 * not a proposal for how Core should store links. It:
 *
 * - reads a post's own content once, when the post is saved, and records the
 *   posts it links to in two post meta keys on that post;
 * - answers "which posts link to X?" with one bounded WP_Query that only
 *   returns public, published posts without a password.
 *
 * It never scans content while a page renders, and adds no tables. Removing it
 * means deleting the two meta keys below.
 *
 * @package gutenberg
 */

/**
 * Prototype store for backlinks, kept in post meta on the linking post.
 */
class Gutenberg_Backlinks_Prototype_Index {

	/**
	 * Meta key holding one row per post that the source post links to.
	 */
	const TARGET_META_KEY = '_wp_backlink_target';

	/**
	 * Meta key holding a map of linked post ID to the sentence that holds the link.
	 */
	const CONTEXT_META_KEY = '_wp_backlink_contexts';

	/**
	 * Elements whose text forms the passage a sentence is taken from.
	 *
	 * @var string[]
	 */
	const PASSAGE_TAGS = array( 'P', 'LI', 'DD', 'DT', 'TD', 'TH', 'FIGCAPTION', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'PRE' );

	/**
	 * The most characters of a sentence kept on each side of the link.
	 */
	const CONTEXT_SIDE_LENGTH = 140;

	/**
	 * Hooks the index into saving posts and the block into the index.
	 */
	public static function init() {
		add_action( 'wp_after_insert_post', array( __CLASS__, 'index_post' ), 10, 4 );
		add_action( 'deleted_post', array( __CLASS__, 'index_users_of_deleted_pattern' ), 10, 2 );
		add_filter( 'block_core_backlink_context', array( __CLASS__, 'filter_context' ), 10, 3 );
		add_action( self::REINDEX_HOOK, array( __CLASS__, 'reindex_posts' ) );
		add_action( self::BACKFILL_HOOK, array( __CLASS__, 'backfill' ) );
		add_action( 'init', array( __CLASS__, 'maybe_schedule_backfill' ) );
		add_action( 'pre_ping', array( __CLASS__, 'skip_self_pings' ) );
	}

	/**
	 * Stops pingbacks to posts on this site, since the index already links
	 * them. Without this, a site with self-pings on shows a linking post twice
	 * under the post it links to: as a pingback comment and as a backlink.
	 *
	 * Runs on `pre_ping`, which passes the list of URLs about to be pinged by
	 * reference. Pingbacks to other sites are left alone.
	 *
	 * @param string[] $post_links URLs found in the post that are about to be pinged.
	 */
	public static function skip_self_pings( &$post_links ) {
		$post_links = array_values(
			array_filter(
				$post_links,
				static function ( $url ) {
					return ! self::is_same_site( $url );
				}
			)
		);
	}

	/**
	 * Whether a URL points to this site. A relative URL does.
	 *
	 * Ignores a leading `www.` on either side, so links written with or
	 * without it count the same.
	 *
	 * @param string $url URL.
	 * @return bool
	 */
	public static function is_same_site( $url ) {
		$host = wp_parse_url( $url, PHP_URL_HOST );
		if ( ! $host ) {
			return true;
		}
		$strip = static function ( $h ) {
			return strtolower( preg_replace( '/^www\./', '', (string) $h ) );
		};
		return $strip( $host ) === $strip( wp_parse_url( home_url(), PHP_URL_HOST ) );
	}

	/**
	 * Whether a post's links are recorded.
	 *
	 * Every status is indexed so that publishing a draft needs no extra work;
	 * visibility is checked when the index is read.
	 *
	 * @param WP_Post $post Post.
	 * @return bool
	 */
	public static function is_indexable( $post ) {
		return $post instanceof WP_Post
			&& ! wp_is_post_revision( $post )
			&& ! wp_is_post_autosave( $post )
			&& 'attachment' !== $post->post_type
			&& is_post_type_viewable( $post->post_type );
	}

	/**
	 * Records which posts a saved post links to, replacing what was there.
	 *
	 * Skips the work when a save leaves the content as it was (a status
	 * change, a scheduled publish, a quick edit) and the post is already indexed.
	 *
	 * @param int|WP_Post  $post        Post ID or object.
	 * @param WP_Post      $post_obj    Optional. Post object, as passed by `wp_after_insert_post`.
	 * @param bool         $update      Optional. Whether this is an update, as passed by `wp_after_insert_post`.
	 * @param WP_Post|null $post_before Optional. The post before the save, as passed by `wp_after_insert_post`.
	 */
	public static function index_post( $post, $post_obj = null, $update = false, $post_before = null ) {
		$post = $post_obj instanceof WP_Post ? $post_obj : get_post( $post );
		if ( ! $post instanceof WP_Post || wp_is_post_revision( $post ) ) {
			return;
		}
		$unchanged = $post_before instanceof WP_Post && $post_before->post_content === $post->post_content;

		if ( 'wp_block' === $post->post_type ) {
			// A pattern's users only change when its content or whether it's published does.
			if ( ! $unchanged || $post_before->post_status !== $post->post_status ) {
				self::index_pattern_users( $post->ID );
			}
			return;
		}
		if ( ! self::is_indexable( $post ) ) {
			return;
		}
		if ( $unchanged && metadata_exists( 'post', $post->ID, self::CONTEXT_META_KEY ) ) {
			return;
		}

		$links = self::extract_links( self::expand_synced_patterns( $post->post_content ), $post->ID );

		delete_post_meta( $post->ID, self::TARGET_META_KEY );
		foreach ( array_keys( $links ) as $target_id ) {
			add_post_meta( $post->ID, self::TARGET_META_KEY, (string) $target_id );
		}

		if ( empty( $links ) ) {
			delete_post_meta( $post->ID, self::CONTEXT_META_KEY );
		} else {
			// Meta values are unslashed on save; slash them so backslashes in a sentence survive.
			update_post_meta( $post->ID, self::CONTEXT_META_KEY, wp_slash( $links ) );
		}
	}

	/**
	 * The most posts re-indexed during the request that saves a synced pattern.
	 * The rest are re-indexed in the background by WP-Cron, in batches this size.
	 */
	const PATTERN_USERS_BATCH = 100;

	/**
	 * WP-Cron hook that re-indexes a list of posts.
	 */
	const REINDEX_HOOK = 'gutenberg_backlinks_reindex_posts';

	/**
	 * WP-Cron hook that indexes posts saved before the index existed.
	 */
	const BACKFILL_HOOK = 'gutenberg_backlinks_backfill';

	/**
	 * Option holding the highest post ID the backfill has reached, or `done`.
	 */
	const BACKFILL_OPTION = 'gutenberg_backlinks_backfill_cursor';

	/**
	 * Appends the content of the synced patterns a post uses, so links inside
	 * them count as links from the post.
	 *
	 * @param string $content Post content.
	 * @param int    $depth   Nesting depth, to stop pattern loops.
	 * @return string
	 */
	public static function expand_synced_patterns( $content, $depth = 0 ) {
		if ( $depth > 2 || ! str_contains( $content, '<!-- wp:block ' ) ) {
			return $content;
		}

		$refs  = array();
		$stack = parse_blocks( $content );
		while ( $stack ) {
			$block = array_pop( $stack );
			if ( 'core/block' === $block['blockName'] && ! empty( $block['attrs']['ref'] ) ) {
				$refs[] = (int) $block['attrs']['ref'];
			}
			foreach ( $block['innerBlocks'] as $inner ) {
				$stack[] = $inner;
			}
		}

		foreach ( array_unique( $refs ) as $ref ) {
			$pattern = get_post( $ref );
			if ( $pattern && 'wp_block' === $pattern->post_type && 'publish' === $pattern->post_status ) {
				$content .= "\n" . self::expand_synced_patterns( $pattern->post_content, $depth + 1 );
			}
		}

		return $content;
	}

	/**
	 * Re-indexes the posts that use a synced pattern, after the pattern changes.
	 *
	 * The first batch runs now; the rest are queued for WP-Cron, so a pattern
	 * used on thousands of posts can't slow down the save. Patterns that use
	 * this pattern pass the change on to their own users.
	 *
	 * @param int $pattern_id The `wp_block` post.
	 * @param int $depth      Nesting depth, matching `expand_synced_patterns()`.
	 */
	public static function index_pattern_users( $pattern_id, $depth = 0 ) {
		global $wpdb;

		if ( $depth > 2 ) {
			return;
		}

		// Match the whole ID: `{"ref":12}` or `{"ref":12,…`, but not `{"ref":123}`.
		$ref = '<!-- wp:block {"ref":' . (int) $pattern_id;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Save-time lookup; no API searches post_content for block attributes.
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT ID, post_type FROM {$wpdb->posts} WHERE post_type <> 'revision' AND ( post_content LIKE %s OR post_content LIKE %s ) ORDER BY ID",
				'%' . $wpdb->esc_like( $ref . '}' ) . '%',
				'%' . $wpdb->esc_like( $ref . ',' ) . '%'
			)
		);

		$ids = array();
		foreach ( $rows as $row ) {
			if ( 'wp_block' === $row->post_type ) {
				self::index_pattern_users( (int) $row->ID, $depth + 1 );
			} else {
				$ids[] = (int) $row->ID;
			}
		}

		self::reindex_posts( array_slice( $ids, 0, self::PATTERN_USERS_BATCH ) );
		foreach ( array_chunk( array_slice( $ids, self::PATTERN_USERS_BATCH ), self::PATTERN_USERS_BATCH ) as $batch ) {
			wp_schedule_single_event( time(), self::REINDEX_HOOK, array( $batch ) );
		}
	}

	/**
	 * Re-indexes the posts that used a synced pattern once it's deleted, so
	 * its links stop counting.
	 *
	 * @param int     $post_id The deleted post.
	 * @param WP_Post $post    The deleted post object.
	 */
	public static function index_users_of_deleted_pattern( $post_id, $post ) {
		if ( $post instanceof WP_Post && 'wp_block' === $post->post_type ) {
			// `deleted_post` fires before core clears the cache, so clear it now or
			// the re-index would still find the pattern.
			clean_post_cache( $post );
			self::index_pattern_users( (int) $post_id );
		}
	}

	/**
	 * Re-indexes a list of posts. Also the WP-Cron callback for queued batches.
	 *
	 * @param int[] $ids Post IDs.
	 */
	public static function reindex_posts( $ids ) {
		foreach ( (array) $ids as $id ) {
			self::index_post( (int) $id );
		}
	}

	/**
	 * Queues indexing of the posts saved before the index existed, once.
	 */
	public static function maybe_schedule_backfill() {
		// The 'done' value is autoloaded, so finished sites pay nothing here.
		if ( 'done' !== get_option( self::BACKFILL_OPTION ) && ! wp_next_scheduled( self::BACKFILL_HOOK ) ) {
			wp_schedule_single_event( time(), self::BACKFILL_HOOK );
		}
	}

	/**
	 * Indexes the next batch of existing posts, oldest first, and queues the
	 * batch after it until every post is done. The WP-Cron callback for the backfill.
	 *
	 * @param int $batch_size Posts per run.
	 */
	public static function backfill( $batch_size = 100 ) {
		$cursor = get_option( self::BACKFILL_OPTION, 0 );
		if ( 'done' === $cursor ) {
			return;
		}

		global $wpdb;
		$types = array_values( array_diff( get_post_types( array( 'public' => true ) ), array( 'attachment' ) ) );
		$in    = implode( ',', array_fill( 0, count( $types ), '%s' ) );
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Keyset paging by ID; the IN () placeholders are built above.
		$ids = $wpdb->get_col( $wpdb->prepare( "SELECT ID FROM {$wpdb->posts} WHERE ID > %d AND post_type IN ($in) ORDER BY ID LIMIT %d", array_merge( array( (int) $cursor ), $types, array( $batch_size ) ) ) );

		self::reindex_posts( $ids );

		if ( count( $ids ) < $batch_size ) {
			update_option( self::BACKFILL_OPTION, 'done', true );
			return;
		}
		update_option( self::BACKFILL_OPTION, (int) end( $ids ), false );
		wp_schedule_single_event( time(), self::BACKFILL_HOOK );
	}

	/**
	 * Finds the posts on this site that some HTML links to.
	 *
	 * @param string $html      Post content.
	 * @param int    $source_id The post the content belongs to; links to itself are ignored.
	 * @return array<int,string> Map of linked post ID to the sentence around its first link.
	 */
	public static function extract_links( $html, $source_id = 0 ) {
		$links    = array();
		$resolved = array();
		foreach ( self::extract_anchors( $html ) as $anchor ) {
			// Resolving walks the rewrite rules, so many links to the same page resolve once.
			$key = $anchor['href'] . '|' . $anchor['data_id'] . '|' . $anchor['data_type'];
			if ( ! isset( $resolved[ $key ] ) ) {
				$resolved[ $key ] = self::resolve_target( $anchor['href'], $anchor['data_id'], $anchor['data_type'] );
			}
			$target_id = $resolved[ $key ];
			if ( ! $target_id || $target_id === (int) $source_id || isset( $links[ $target_id ] ) ) {
				continue;
			}
			$links[ $target_id ] = $anchor['context'];
		}

		return $links;
	}

	/**
	 * Lists the links in some HTML with the sentence each one sits in.
	 *
	 * @param string $html HTML.
	 * @return array[] Each with `href`, `data_id`, and `context`.
	 */
	public static function extract_anchors( $html ) {
		$processor = new WP_HTML_Tag_Processor( $html );

		// A stack of passages; index 0 collects text outside any passage element.
		$passages = array(
			array(
				'text'  => '',
				'links' => array(),
			),
		);
		$open     = array();
		$anchors  = array();

		while ( $processor->next_token() ) {
			$type = $processor->get_token_type();
			$top  = count( $passages ) - 1;

			if ( '#text' === $type ) {
				$passages[ $top ]['text'] .= $processor->get_modifiable_text();
				continue;
			}
			if ( '#tag' !== $type ) {
				continue;
			}

			$tag    = $processor->get_tag();
			$closer = $processor->is_tag_closer();

			if ( in_array( $tag, self::PASSAGE_TAGS, true ) ) {
				if ( ! $closer ) {
					$passages[] = array(
						'text'  => '',
						'links' => array(),
					);
				} elseif ( $top > 0 ) {
					$anchors = array_merge( $anchors, self::close_passage( array_pop( $passages ) ) );
				}
				continue;
			}

			if ( 'BR' === $tag ) {
				$passages[ $top ]['text'] .= ' ';
				continue;
			}

			if ( 'A' !== $tag ) {
				continue;
			}

			if ( ! $closer ) {
				$href = $processor->get_attribute( 'href' );
				if ( ! is_string( $href ) || '' === trim( $href ) ) {
					continue;
				}
				$data_id                     = $processor->get_attribute( 'data-id' );
				$data_type                   = $processor->get_attribute( 'data-type' );
				$passages[ $top ]['links'][] = array(
					'href'      => trim( $href ),
					'data_id'   => is_string( $data_id ) ? absint( $data_id ) : 0,
					'data_type' => is_string( $data_type ) ? sanitize_key( $data_type ) : '',
					'start'     => strlen( $passages[ $top ]['text'] ),
					'end'       => null,
				);
				$open[]                      = array( $top, count( $passages[ $top ]['links'] ) - 1 );
			} elseif ( $open ) {
				list( $level, $index ) = array_pop( $open );
				if ( isset( $passages[ $level ]['links'][ $index ] ) ) {
					$passages[ $level ]['links'][ $index ]['end'] = strlen( $passages[ $level ]['text'] );
				}
			}
		}

		// Flush anything left open, innermost first, then the root.
		while ( $passages ) {
			$anchors = array_merge( $anchors, self::close_passage( array_pop( $passages ) ) );
		}

		return $anchors;
	}

	/**
	 * Turns a finished passage into anchors with their sentences.
	 *
	 * @param array $passage Passage with `text` and `links`.
	 * @return array[]
	 */
	private static function close_passage( $passage ) {
		$anchors = array();
		foreach ( $passage['links'] as $link ) {
			$end       = null === $link['end'] ? strlen( $passage['text'] ) : $link['end'];
			$anchors[] = array(
				'href'      => $link['href'],
				'data_id'   => $link['data_id'],
				'data_type' => $link['data_type'],
				'context'   => self::sentence_around( $passage['text'], $link['start'], $end ),
			);
		}

		return $anchors;
	}

	/**
	 * Cuts the sentence (or sentences) holding a span of text out of a passage.
	 *
	 * @param string $text  Passage text, decoded.
	 * @param int    $start Byte offset where the link text starts.
	 * @param int    $end   Byte offset where the link text ends.
	 * @return string The sentence, whitespace collapsed, at most about 280 characters.
	 */
	public static function sentence_around( $text, $start, $end ) {
		$sentence_start = 0;
		$sentence_end   = strlen( $text );

		// A sentence ends at ., !, ?, or … (plus closing quotes or brackets) followed by whitespace or
		// the end, or at a full stop from a script that doesn't put spaces between sentences:
		// 。！？ (CJK), ؟ (Arabic), and । ॥ (Devanagari).
		if ( preg_match_all( '/[.!?\x{2026}]+["\'\x{201D}\x{2019})\]]*(?=\s|$)|[\x{3002}\x{FF01}\x{FF1F}\x{061F}\x{0964}\x{0965}]+["\'\x{201D}\x{2019}\x{300D}\x{300F})\]\x{FF09}]*/u', $text, $matches, PREG_OFFSET_CAPTURE ) ) {
			foreach ( $matches[0] as $match ) {
				$boundary_end = $match[1] + strlen( $match[0] );
				if ( $boundary_end <= $start ) {
					$sentence_start = $boundary_end;
				} elseif ( $boundary_end >= $end ) {
					$sentence_end = $boundary_end;
					break;
				}
			}
		}

		$before = self::collapse( substr( $text, $sentence_start, $start - $sentence_start ), 'left' );
		$link   = self::collapse( substr( $text, $start, $end - $start ), 'both' );
		$after  = self::collapse( substr( $text, $end, $sentence_end - $end ), 'right' );

		// Long sentences keep the words nearest the link.
		if ( mb_strlen( $before ) > self::CONTEXT_SIDE_LENGTH ) {
			$cut    = mb_substr( $before, -self::CONTEXT_SIDE_LENGTH );
			$before = "\u{2026} " . ltrim( (string) preg_replace( '/^\S*\s/u', '', $cut ) );
		}
		if ( mb_strlen( $after ) > self::CONTEXT_SIDE_LENGTH ) {
			$cut   = mb_substr( $after, 0, self::CONTEXT_SIDE_LENGTH );
			$after = rtrim( (string) preg_replace( '/\s\S*$/u', '', $cut ) ) . " \u{2026}";
		}

		return trim( $before . $link . $after );
	}

	/**
	 * Collapses runs of whitespace, keeping a single space at the edges that touch the link.
	 *
	 * @param string $text Text.
	 * @param string $side Which outer edge to trim: left, right, or both.
	 * @return string
	 */
	private static function collapse( $text, $side ) {
		$text = (string) preg_replace( '/\s+/u', ' ', $text );
		if ( 'left' === $side ) {
			return ltrim( $text );
		}
		if ( 'right' === $side ) {
			return rtrim( $text );
		}

		return $text;
	}

	/**
	 * Resolves a link to a post on this site.
	 *
	 * @param string $href    The link's href.
	 * @param int    $data_id   The link's data-id, set by the editor's link control.
	 * @param string $data_type The link's data-type. For links to a category or
	 *                          tag, data-id is a term ID, not a post ID.
	 * @return int Post ID, or 0 when the link goes elsewhere.
	 */
	public static function resolve_target( $href, $data_id = 0, $data_type = '' ) {
		if ( str_starts_with( $href, '#' ) || str_starts_with( $href, 'mailto:' ) || str_starts_with( $href, 'tel:' ) ) {
			return 0;
		}

		$href = html_entity_decode( $href, ENT_QUOTES );
		if ( ! self::is_same_site( $href ) ) {
			return 0;
		}

		$target_id = url_to_postid( $href );
		if ( ! $target_id && $data_id && get_post( $data_id ) && ( ! $data_type || get_post_type( $data_id ) === $data_type ) ) {
			// url_to_postid() can't resolve every permalink; the editor's data-id is the fallback.
			$target_id = $data_id;
		}

		return (int) $target_id;
	}

	/**
	 * Narrows a set of query vars to the public posts that link to a target.
	 *
	 * Used by the Query Loop "Links to this post" filter and its REST preview.
	 * The query itself keeps its own post type, status, order, and paging.
	 *
	 * @param array $query     WP_Query vars.
	 * @param int   $target_id The post being linked to.
	 * @return array The narrowed query vars.
	 */
	public static function narrow_query_to_sources( $query, $target_id ) {
		$target_id = (int) $target_id;
		if ( ! $target_id ) {
			// No current post to link to, so nothing can match.
			$query['post__in'] = array( 0 );
			return $query;
		}

		$clause = array(
			'key'   => self::TARGET_META_KEY,
			'value' => (string) $target_id,
		);
		// Wrap any existing clauses, so an 'OR' relation from another filter can't loosen the narrowing.
		$query['meta_query'] = ! empty( $query['meta_query'] ) && is_array( $query['meta_query'] ) // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- Bounded prototype lookup; see the architecture notes.
			? array(
				'relation' => 'AND',
				$query['meta_query'],
				$clause,
			)
			: array( $clause );
		// Sticky posts are fetched apart from the meta query, so keep them out.
		$query['ignore_sticky_posts'] = true;

		$query['post__not_in']   = isset( $query['post__not_in'] ) ? (array) $query['post__not_in'] : array();
		$query['post__not_in'][] = $target_id;
		$query['has_password']   = false;
		// The Query Loop sets no status, so WP_Query would add private posts
		// for users who can read them. Backlinks only ever list public posts.
		$query['post_status'] = 'publish';

		return $query;
	}

	/**
	 * Returns the sentence in a source post that links to a target post.
	 *
	 * @param int $source_id The linking post.
	 * @param int $target_id The post it links to.
	 * @return string The sentence, or an empty string.
	 */
	public static function get_context( $source_id, $target_id ) {
		$contexts = get_post_meta( (int) $source_id, self::CONTEXT_META_KEY, true );
		return is_array( $contexts ) && isset( $contexts[ (int) $target_id ] ) ? (string) $contexts[ (int) $target_id ] : '';
	}

	/**
	 * Supplies the Backlink Context block with its sentence.
	 *
	 * @param string $context   A sentence from another source, if any.
	 * @param int    $source_id The linking post.
	 * @param int    $target_id The post it links to.
	 * @return string
	 */
	public static function filter_context( $context, $source_id, $target_id ) {
		return '' !== $context ? $context : self::get_context( $source_id, $target_id );
	}

	/**
	 * Re-indexes every viewable post, a batch at a time. For tests and local fixtures.
	 *
	 * @param int $batch_size Posts per query.
	 * @return int Number of posts indexed.
	 */
	public static function reindex_all( $batch_size = 100 ) {
		$count = 0;
		$page  = 1;
		do {
			$ids = get_posts(
				array(
					'post_type'      => array_values( array_diff( get_post_types( array( 'public' => true ) ), array( 'attachment' ) ) ),
					'post_status'    => 'any',
					'fields'         => 'ids',
					'posts_per_page' => $batch_size,
					'paged'          => $page,
					'orderby'        => 'ID',
					'order'          => 'ASC',
				)
			);
			foreach ( $ids as $id ) {
				self::index_post( $id );
				++$count;
			}
			++$page;
		} while ( count( $ids ) === $batch_size );

		return $count;
	}
}

Gutenberg_Backlinks_Prototype_Index::init();
