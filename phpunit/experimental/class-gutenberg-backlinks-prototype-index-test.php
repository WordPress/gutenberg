<?php
/**
 * Tests for the backlinks prototype: the save-time index, the Query Loop "Links to this post" filter, and the Backlink Context block.
 *
 * @package gutenberg
 */

/**
 * @group blocks
 * @group backlinks
 *
 * @covers Gutenberg_Backlinks_Prototype_Index
 */
class Gutenberg_Backlinks_Prototype_Index_Test extends WP_UnitTestCase {

	/**
	 * The post that others link to.
	 *
	 * @var int
	 */
	private static $target_id;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		self::$target_id = $factory->post->create(
			array(
				'post_title'  => 'Target',
				'post_status' => 'publish',
			)
		);
	}

	private function link( $text, $post_id = null ) {
		$post_id = $post_id ? $post_id : self::$target_id;
		return '<a href="' . esc_url( get_permalink( $post_id ) ) . '">' . $text . '</a>';
	}

	public function test_sentence_around_keeps_only_the_sentence_with_the_link() {
		$html    = '<!-- wp:paragraph --><p>First sentence. I wrote about ' . $this->link( 'this idea' ) . ' last week! Third one.</p><!-- /wp:paragraph -->';
		$anchors = Gutenberg_Backlinks_Prototype_Index::extract_anchors( $html );

		$this->assertCount( 1, $anchors );
		$this->assertSame( 'I wrote about this idea last week!', $anchors[0]['context'] );
	}

	public function test_sentence_is_taken_from_the_passage_not_the_whole_post() {
		$html    = '<p>Unrelated paragraph without an ending</p><ul><li>See ' . $this->link( 'the target' ) . '</li></ul><p>After.</p>';
		$anchors = Gutenberg_Backlinks_Prototype_Index::extract_anchors( $html );

		$this->assertSame( 'See the target', $anchors[0]['context'] );
	}

	public function test_entities_are_decoded_and_whitespace_collapsed() {
		$html    = "<p>Tom &amp; Jerry\n   liked " . $this->link( '<strong>this</strong>' ) . '.</p>';
		$anchors = Gutenberg_Backlinks_Prototype_Index::extract_anchors( $html );

		$this->assertSame( 'Tom & Jerry liked this.', $anchors[0]['context'] );
	}

	public function test_long_sentences_are_trimmed_around_the_link() {
		$words   = str_repeat( 'word ', 60 );
		$html    = '<p>' . $words . $this->link( 'here' ) . ' ' . $words . 'end.</p>';
		$context = Gutenberg_Backlinks_Prototype_Index::extract_anchors( $html )[0]['context'];

		$this->assertStringContainsString( 'here', $context );
		$this->assertStringStartsWith( "\u{2026} ", $context );
		$this->assertStringEndsWith( " \u{2026}", $context );
		$this->assertLessThan( 300, mb_strlen( $context ) );
	}

	public function test_extract_links_resolves_internal_links_once_each() {
		$html  = '<p>One ' . $this->link( 'link' ) . '.</p><p>Two ' . $this->link( 'again' ) . '.</p>';
		$html .= '<p>Outside <a href="https://example.org/elsewhere/">link</a>. Anchor <a href="#top">top</a>.</p>';
		$links = Gutenberg_Backlinks_Prototype_Index::extract_links( $html );

		$this->assertSame( array( self::$target_id => 'One link.' ), $links );
	}

	public function test_extract_links_ignores_links_to_itself() {
		$this->assertSame( array(), Gutenberg_Backlinks_Prototype_Index::extract_links( '<p>' . $this->link( 'me' ) . '</p>', self::$target_id ) );
	}

	public function test_extract_links_resolves_plain_permalinks() {
		$html  = '<p>By ID <a href="' . esc_url( home_url( '/?p=' . self::$target_id ) ) . '">link</a>.</p>';
		$links = Gutenberg_Backlinks_Prototype_Index::extract_links( $html );

		$this->assertArrayHasKey( self::$target_id, $links );
	}

	public function test_saving_a_post_indexes_it_and_resaving_without_the_link_removes_it() {
		$source_id = self::factory()->post->create(
			array(
				'post_status'  => 'publish',
				'post_content' => '<p>Read ' . $this->link( 'the target' ) . ' first.</p>',
			)
		);

		$this->assertSame( array( (string) self::$target_id ), get_post_meta( $source_id, Gutenberg_Backlinks_Prototype_Index::TARGET_META_KEY ) );

		wp_update_post(
			array(
				'ID'           => $source_id,
				'post_content' => '<p>No links now.</p>',
			)
		);

		$this->assertSame( array(), get_post_meta( $source_id, Gutenberg_Backlinks_Prototype_Index::TARGET_META_KEY ) );
		$this->assertSame( '', get_post_meta( $source_id, Gutenberg_Backlinks_Prototype_Index::CONTEXT_META_KEY, true ) );
	}

	/**
	 * Runs a "Links to this post" Query Loop query while viewing a post.
	 *
	 * @param int   $viewing Post being viewed.
	 * @param array $query   Extra `query` attributes.
	 * @return int[] Post IDs the Query Loop would show.
	 */
	private function query_loop_ids( $viewing, $query = array() ) {
		$this->go_to( get_permalink( $viewing ) );
		$block = new WP_Block(
			array(
				'blockName'    => 'core/post-template',
				'attrs'        => array(),
				'innerBlocks'  => array(),
				'innerHTML'    => '',
				'innerContent' => array(),
			),
			array(
				'query' => array_merge(
					array(
						'perPage'        => 10,
						'postType'       => 'post',
						'inherit'        => false,
						'linksToCurrent' => true,
					),
					$query
				),
			)
		);
		$posts = new WP_Query( array_merge( build_query_vars_from_query_block( $block, 1 ), array( 'fields' => 'ids' ) ) );
		return array_map( 'intval', $posts->posts );
	}

	public function test_query_loop_filter_shows_only_public_published_sources() {
		$content   = '<p>Read ' . $this->link( 'the target' ) . ' today.</p>';
		$published = self::factory()->post->create(
			array(
				'post_status'  => 'publish',
				'post_content' => $content,
			)
		);
		foreach ( array( 'draft', 'private', 'pending' ) as $status ) {
			self::factory()->post->create(
				array(
					'post_status'  => $status,
					'post_content' => $content,
				)
			);
		}
		self::factory()->post->create(
			array(
				'post_status'   => 'publish',
				'post_password' => 'secret',
				'post_content'  => $content,
			)
		);
		$trashed = self::factory()->post->create(
			array(
				'post_status'  => 'publish',
				'post_content' => $content,
			)
		);
		wp_trash_post( $trashed );
		self::factory()->post->create( array( 'post_status' => 'publish' ) );

		$this->assertSame( array( $published ), $this->query_loop_ids( self::$target_id ) );
		$this->assertSame( 'Read the target today.', Gutenberg_Backlinks_Prototype_Index::get_context( $published, self::$target_id ) );
	}

	public function test_query_loop_filter_respects_items_per_page() {
		self::factory()->post->create_many(
			3,
			array(
				'post_status'  => 'publish',
				'post_content' => '<p>See ' . $this->link( 'target' ) . '.</p>',
			)
		);

		$this->assertCount( 2, $this->query_loop_ids( self::$target_id, array( 'perPage' => 2 ) ) );
	}

	public function test_query_loop_filter_is_off_unless_set() {
		$other = self::factory()->post->create( array( 'post_status' => 'publish' ) );

		$this->assertContains( $other, $this->query_loop_ids( self::$target_id, array( 'linksToCurrent' => null ) ) );
	}

	public function test_query_loop_filter_shows_nothing_off_singular_views() {
		self::factory()->post->create(
			array(
				'post_status'  => 'publish',
				'post_content' => '<p>See ' . $this->link( 'target' ) . '.</p>',
			)
		);
		$this->go_to( home_url( '/' ) );
		$block = new WP_Block(
			array(
				'blockName'    => 'core/post-template',
				'attrs'        => array(),
				'innerBlocks'  => array(),
				'innerHTML'    => '',
				'innerContent' => array(),
			),
			array(
				'query' => array(
					'postType'       => 'post',
					'inherit'        => false,
					'linksToCurrent' => true,
				),
			)
		);

		$this->assertSame( array(), ( new WP_Query( build_query_vars_from_query_block( $block, 1 ) ) )->posts );
	}

	public function test_query_loop_prints_nothing_when_no_posts_link_here() {
		$markup = '<!-- wp:query {"query":{"perPage":5,"postType":"post","inherit":false,"linksToCurrent":true}} --><div class="wp-block-query"><!-- wp:heading --><h2 class="wp-block-heading">Linked from</h2><!-- /wp:heading --><!-- wp:post-template --><!-- wp:post-title /--><!-- /wp:post-template --></div><!-- /wp:query -->';
		$lonely = self::factory()->post->create( array( 'post_status' => 'publish' ) );
		self::factory()->post->create(
			array(
				'post_status'  => 'publish',
				'post_title'   => 'Linking post',
				'post_content' => '<p>See ' . $this->link( 'target' ) . '.</p>',
			)
		);

		$this->go_to( get_permalink( $lonely ) );
		$this->assertSame( '', trim( do_blocks( $markup ) ) );

		$this->go_to( get_permalink( self::$target_id ) );
		$html = do_blocks( $markup );
		$this->assertStringContainsString( 'Linked from', $html );
		$this->assertStringContainsString( 'Linking post', $html );
	}

	public function test_untitled_sources_show_their_opening_words_in_the_loop_only() {
		$markup = '<!-- wp:query {"query":{"perPage":5,"postType":"post","inherit":false,"linksToCurrent":true}} --><div class="wp-block-query"><!-- wp:post-template --><!-- wp:post-title /--><!-- /wp:post-template --></div><!-- /wp:query -->';
		$note   = $this->linking_post(
			array(
				'post_title'   => '',
				'post_content' => '<!-- wp:paragraph --><p>One two three four five six seven eight nine ten, and <a href="' . get_permalink( self::$target_id ) . '">the target</a>.</p><!-- /wp:paragraph -->',
			)
		);

		$this->go_to( get_permalink( self::$target_id ) );
		$html = do_blocks( $markup );
		$this->assertStringContainsString( 'One two three four five six…', $html );

		// Outside the loop, the post is still untitled.
		$this->assertSame( '', get_the_title( $note ) );
	}

	/**
	 * Starts each test with a fresh REST server.
	 *
	 * The backlinks REST filters are added on `rest_api_init`, and the test
	 * framework removes filters between tests, so a server left over from an
	 * earlier test would no longer narrow the collection.
	 */
	public function tear_down() {
		$GLOBALS['wp_rest_server'] = null;
		parent::tear_down();
	}

	public function test_rest_gives_untitled_posts_a_separate_stand_in_title() {
		$note   = $this->linking_post(
			array(
				'post_title'   => '',
				'post_content' => '<!-- wp:paragraph --><p>Short note about <a href="' . get_permalink( self::$target_id ) . '">the target</a>.</p><!-- /wp:paragraph -->',
			)
		);
		$titled = $this->linking_post( array( 'post_title' => 'Titled' ) );

		$request = new WP_REST_Request( 'GET', '/wp/v2/posts' );
		$request->set_param( 'backlinks_to', self::$target_id );
		$data = array_column( rest_get_server()->dispatch( $request )->get_data(), null, 'id' );

		$this->assertSame( 'Short note about the target.', $data[ $note ]['backlinks_title'] );
		$this->assertNull( $data[ $titled ]['backlinks_title'] );
		// The real title is untouched, so other Query Loops still show it as empty.
		$this->assertSame( '', $data[ $note ]['title']['rendered'] );
	}

	public function test_rest_backlinks_to_parameter_narrows_the_collection() {
		$source = self::factory()->post->create(
			array(
				'post_status'  => 'publish',
				'post_content' => '<p>See ' . $this->link( 'target' ) . '.</p>',
			)
		);
		self::factory()->post->create( array( 'post_status' => 'publish' ) );

		$request = new WP_REST_Request( 'GET', '/wp/v2/posts' );
		$request->set_param( 'backlinks_to', self::$target_id );
		$data = rest_get_server()->dispatch( $request )->get_data();

		$this->assertSame( array( $source ), wp_list_pluck( $data, 'id' ) );
	}

	/**
	 * Renders a Backlink Context block for a source post while viewing a target.
	 *
	 * @param int   $source_id  Post in the Query Loop.
	 * @param array $attributes Block attributes.
	 * @return string
	 */
	private function render_context( $source_id, $attributes = array() ) {
		$this->go_to( get_permalink( self::$target_id ) );
		$block = new WP_Block(
			array(
				'blockName'    => 'core/backlink-context',
				'attrs'        => $attributes,
				'innerBlocks'  => array(),
				'innerHTML'    => '',
				'innerContent' => array(),
			),
			array(
				'postId'   => $source_id,
				'postType' => 'post',
			)
		);
		return $block->render();
	}

	public function test_backlink_context_renders_the_sentence() {
		$source = self::factory()->post->create(
			array(
				'post_status'  => 'publish',
				'post_content' => '<p>Before. I liked ' . $this->link( 'this post' ) . ' a lot. After.</p>',
			)
		);

		$html = $this->render_context( $source );
		$this->assertSame( '<p class="wp-block-backlink-context">I liked this post a lot.</p>', $html );

		$linked = $this->render_context( $source, array( 'isLink' => true ) );
		$this->assertStringContainsString( '<a href="' . esc_url( get_permalink( $source ) ) . '">I liked this post a lot.</a>', $linked );
	}

	public function test_backlink_context_escapes_the_sentence() {
		$source = self::factory()->post->create( array( 'post_status' => 'publish' ) );
		$filter = static function () {
			return '<script>alert(1)</script> & more';
		};
		add_filter( 'block_core_backlink_context', $filter );
		$html = $this->render_context( $source );
		remove_filter( 'block_core_backlink_context', $filter );

		$this->assertStringNotContainsString( '<script>', $html );
		$this->assertStringContainsString( '&lt;script&gt;alert(1)&lt;/script&gt; &amp; more', $html );
	}

	public function test_backlink_context_prints_nothing_without_a_sentence() {
		$source = self::factory()->post->create( array( 'post_status' => 'publish' ) );

		$this->assertSame( '', $this->render_context( $source ) );
		$this->assertSame( '', $this->render_context( self::$target_id ) );
	}
	/**
	 * Creates a published post that links to the target.
	 *
	 * @param array $args Extra post args.
	 * @return int Post ID.
	 */
	private function linking_post( $args = array() ) {
		return self::factory()->post->create(
			array_merge(
				array(
					'post_status'  => 'publish',
					'post_content' => '<p>See ' . $this->link( 'the target' ) . '.</p>',
				),
				$args
			)
		);
	}

	public function test_query_loop_filter_hides_private_sources_from_admins() {
		$published = $this->linking_post();
		$this->linking_post( array( 'post_status' => 'private' ) );
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );

		$this->assertSame( array( $published ), $this->query_loop_ids( self::$target_id ) );
	}

	public function test_query_loop_filter_ignores_unrelated_sticky_posts() {
		$published = $this->linking_post();
		$sticky    = self::factory()->post->create( array( 'post_status' => 'publish' ) );
		stick_post( $sticky );

		$this->assertSame( array( $published ), $this->query_loop_ids( self::$target_id ) );
		$this->assertSame( array( $published ), $this->query_loop_ids( self::$target_id, array( 'sticky' => '' ) ) );
	}

	public function test_query_loop_filter_pages_through_results() {
		$ids = array();
		for ( $i = 0; $i < 3; $i++ ) {
			$ids[] = $this->linking_post( array( 'post_date' => '2026-01-0' . ( $i + 1 ) . ' 10:00:00' ) );
		}
		$this->go_to( get_permalink( self::$target_id ) );
		$block    = new WP_Block(
			array(
				'blockName'    => 'core/post-template',
				'attrs'        => array(),
				'innerBlocks'  => array(),
				'innerHTML'    => '',
				'innerContent' => array(),
			),
			array(
				'query' => array(
					'perPage'        => 2,
					'postType'       => 'post',
					'inherit'        => false,
					'linksToCurrent' => true,
				),
			)
		);
		$page_two = new WP_Query( array_merge( build_query_vars_from_query_block( $block, 2 ), array( 'fields' => 'ids' ) ) );

		$this->assertSame( array( $ids[0] ), array_map( 'intval', $page_two->posts ) );
		$this->assertSame( 3, (int) $page_two->found_posts );
	}

	public function test_query_loop_filter_works_for_pages() {
		$page = self::factory()->post->create(
			array(
				'post_type'    => 'page',
				'post_status'  => 'publish',
				'post_content' => '<p>Our ' . $this->link( 'latest post' ) . '.</p>',
			)
		);
		$this->linking_post();

		$this->assertSame( array( $page ), $this->query_loop_ids( self::$target_id, array( 'postType' => 'page' ) ) );
	}

	public function test_scheduled_post_appears_once_published() {
		$future = $this->linking_post(
			array(
				'post_status' => 'future',
				'post_date'   => gmdate( 'Y-m-d H:i:s', time() + DAY_IN_SECONDS ),
			)
		);
		$this->assertSame( array(), $this->query_loop_ids( self::$target_id ) );

		wp_publish_post( $future );
		$this->assertSame( array( $future ), $this->query_loop_ids( self::$target_id ) );
	}

	public function test_trashed_post_returns_when_restored() {
		$source = $this->linking_post();
		wp_trash_post( $source );
		$this->assertSame( array(), $this->query_loop_ids( self::$target_id ) );

		wp_untrash_post( $source );
		wp_publish_post( $source );
		$this->assertSame( array( $source ), $this->query_loop_ids( self::$target_id ) );
	}

	public function test_autosaves_do_not_change_the_index() {
		$source = $this->linking_post();
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		_wp_put_post_revision(
			array(
				'ID'           => $source,
				'post_title'   => 'Draft change',
				'post_content' => '<p>No link here.</p>',
				'post_type'    => 'post',
			),
			true
		);

		$this->assertSame( array( $source ), $this->query_loop_ids( self::$target_id ) );
	}

	public function test_restoring_a_revision_reindexes_links() {
		$source = $this->linking_post();
		// Save once so a revision with the link exists, then remove the link.
		wp_update_post(
			array(
				'ID'         => $source,
				'post_title' => 'Edited',
			)
		);
		wp_update_post(
			array(
				'ID'           => $source,
				'post_content' => '<p>No link now.</p>',
			)
		);
		$this->assertSame( array(), $this->query_loop_ids( self::$target_id ) );

		foreach ( wp_get_post_revisions( $source ) as $revision ) {
			if ( str_contains( $revision->post_content, 'the target' ) ) {
				wp_restore_post_revision( $revision->ID );
				break;
			}
		}
		$this->assertSame( array( $source ), $this->query_loop_ids( self::$target_id ) );
	}

	/**
	 * @dataProvider data_link_forms
	 *
	 * @param callable $href Returns the href for a target ID.
	 */
	public function test_link_forms_resolve_to_the_target( $href ) {
		$html  = '<p>See <a href="' . esc_attr( $href( self::$target_id ) ) . '">this</a>.</p>';
		$links = Gutenberg_Backlinks_Prototype_Index::extract_links( $html );

		$this->assertArrayHasKey( self::$target_id, $links );
	}

	public function data_link_forms() {
		return array(
			'permalink with anchor'    => array(
				static function ( $id ) {
					return get_permalink( $id ) . '#section';
				},
			),
			'permalink with query arg' => array(
				static function ( $id ) {
					return add_query_arg( 'utm_source', 'x', get_permalink( $id ) );
				},
			),
			'relative plain permalink' => array(
				static function ( $id ) {
					return '/?p=' . $id;
				},
			),
			'www host'                 => array(
				static function ( $id ) {
					return str_replace( '://', '://www.', get_permalink( $id ) );
				},
			),
		);
	}

	public function test_editor_data_id_resolves_links_url_to_postid_cannot() {
		$html = '<p>See <a href="' . esc_url( home_url( '/renamed-slug/' ) ) . '" data-id="' . self::$target_id . '">this</a>.</p>';

		$this->assertArrayHasKey( self::$target_id, Gutenberg_Backlinks_Prototype_Index::extract_links( $html ) );
	}

	public function test_links_elsewhere_are_ignored() {
		$html = '<p><a href="https://example.org/?p=' . self::$target_id . '">x</a> <a href="mailto:a@example.org">y</a> <a href="#top">z</a> <a href="">empty</a></p>';

		$this->assertSame( array(), Gutenberg_Backlinks_Prototype_Index::extract_links( $html ) );
	}

	public function test_pingbacks_to_this_site_are_skipped() {
		$links = array(
			get_permalink( self::$target_id ),
			str_replace( '://', '://www.', home_url( '/?p=' . self::$target_id ) ),
			'https://example.org/a-post/',
		);
		$pung  = array();

		do_action_ref_array( 'pre_ping', array( &$links, &$pung, self::$target_id ) );

		$this->assertSame( array( 'https://example.org/a-post/' ), $links );
	}

	public function test_links_inside_synced_patterns_are_indexed() {
		$pattern = self::factory()->post->create(
			array(
				'post_type'    => 'wp_block',
				'post_status'  => 'publish',
				'post_content' => '<!-- wp:paragraph --><p>Pattern links to ' . $this->link( 'the target' ) . '.</p><!-- /wp:paragraph -->',
			)
		);
		$source  = $this->linking_post( array( 'post_content' => '<!-- wp:block {"ref":' . $pattern . '} /-->' ) );

		$this->assertSame( array( $source ), $this->query_loop_ids( self::$target_id ) );
		$this->assertSame( 'Pattern links to the target.', Gutenberg_Backlinks_Prototype_Index::get_context( $source, self::$target_id ) );

		// Editing the pattern re-indexes the posts that use it.
		wp_update_post(
			array(
				'ID'           => $pattern,
				'post_content' => '<!-- wp:paragraph --><p>No link.</p><!-- /wp:paragraph -->',
			)
		);
		$this->assertSame( array(), $this->query_loop_ids( self::$target_id ) );
	}

	public function test_term_links_with_a_data_id_are_not_read_as_post_links() {
		$unrelated = self::factory()->post->create( array( 'post_status' => 'publish' ) );
		$category  = self::factory()->category->create();
		$href      = esc_url( get_category_link( $category ) );

		$this->assertSame( 0, Gutenberg_Backlinks_Prototype_Index::resolve_target( $href, $unrelated, 'category' ) );
		$this->assertSame( $unrelated, Gutenberg_Backlinks_Prototype_Index::resolve_target( home_url( '/no-such-page/' ), $unrelated, 'post' ) );
	}

	public function test_password_protected_text_never_leaks() {
		$protected = $this->linking_post(
			array(
				'post_title'    => '',
				'post_password' => 'secret',
				'post_content'  => '<p>Draft pricing for Acme, see ' . $this->link( 'the target' ) . '.</p>',
			)
		);

		// Not in the REST stand-in title.
		$request = new WP_REST_Request( 'GET', '/wp/v2/posts/' . $protected );
		$this->assertNull( rest_get_server()->dispatch( $request )->get_data()['backlinks_title'] );

		// Not in a Backlink Context block placed in an ordinary Query Loop.
		$this->assertSame( '', $this->render_context( $protected ) );
	}

	public function test_pattern_changes_reach_every_user_and_only_its_users() {
		$pattern = self::factory()->post->create(
			array(
				'post_type'    => 'wp_block',
				'post_status'  => 'publish',
				'post_content' => '<p>No link yet.</p>',
			)
		);
		// A post using a pattern whose ID merely starts with this one's.
		$other_ref = $pattern * 10 + 1;
		$lookalike = $this->linking_post( array( 'post_content' => '<!-- wp:block {"ref":' . $other_ref . '} /-->' ) );
		$users     = array();
		for ( $i = 0; $i < Gutenberg_Backlinks_Prototype_Index::PATTERN_USERS_BATCH + 3; $i++ ) {
			$users[] = $this->linking_post( array( 'post_content' => '<!-- wp:block {"ref":' . $pattern . ',"className":"x"} /-->' ) );
		}

		wp_update_post(
			array(
				'ID'           => $pattern,
				'post_content' => '<p>Now it links to ' . $this->link( 'the target' ) . '.</p>',
			)
		);

		// The first batch is indexed now, the rest are queued.
		$this->assertCount( Gutenberg_Backlinks_Prototype_Index::PATTERN_USERS_BATCH, $this->query_loop_ids( self::$target_id, array( 'perPage' => 500 ) ) );
		$event = wp_get_scheduled_event( Gutenberg_Backlinks_Prototype_Index::REINDEX_HOOK, array( array_slice( $users, Gutenberg_Backlinks_Prototype_Index::PATTERN_USERS_BATCH ) ) );
		$this->assertNotFalse( $event );

		Gutenberg_Backlinks_Prototype_Index::reindex_posts( $event->args[0] );
		$found = $this->query_loop_ids( self::$target_id, array( 'perPage' => 500 ) );
		sort( $found );
		$this->assertSame( $users, $found );
		$this->assertNotContains( $lookalike, $found );
	}

	public function test_backfill_indexes_posts_saved_before_the_index() {
		$source = $this->linking_post();
		delete_post_meta( $source, Gutenberg_Backlinks_Prototype_Index::TARGET_META_KEY );
		delete_post_meta( $source, Gutenberg_Backlinks_Prototype_Index::CONTEXT_META_KEY );
		delete_option( Gutenberg_Backlinks_Prototype_Index::BACKFILL_OPTION );
		$this->assertSame( array(), $this->query_loop_ids( self::$target_id ) );

		Gutenberg_Backlinks_Prototype_Index::backfill( 1000 );

		$this->assertSame( array( $source ), $this->query_loop_ids( self::$target_id ) );
		$this->assertSame( 'done', get_option( Gutenberg_Backlinks_Prototype_Index::BACKFILL_OPTION ) );
	}

	public function test_query_loop_offset_past_the_results_prints_nothing() {
		$this->linking_post( array( 'post_title' => 'Only linking post' ) );
		$markup = '<!-- wp:query {"query":{"perPage":5,"offset":3,"postType":"post","inherit":false,"linksToCurrent":true}} --><div class="wp-block-query"><!-- wp:heading --><h2 class="wp-block-heading">Linked from</h2><!-- /wp:heading --><!-- wp:post-template --><!-- wp:post-title /--><!-- /wp:post-template --></div><!-- /wp:query -->';

		$this->go_to( get_permalink( self::$target_id ) );
		$this->assertSame( '', trim( do_blocks( $markup ) ) );
	}

	public function test_unrelated_sticky_posts_stay_out() {
		$source = $this->linking_post();
		$sticky = self::factory()->post->create( array( 'post_status' => 'publish' ) );
		stick_post( $sticky );

		$this->assertSame( array( $source ), $this->query_loop_ids( self::$target_id, array( 'sticky' => '' ) ) );
		unstick_post( $sticky );
	}

	public function test_an_or_meta_query_from_another_filter_cannot_loosen_the_narrowing() {
		$source    = $this->linking_post();
		$unrelated = self::factory()->post->create( array( 'post_status' => 'publish' ) );
		add_post_meta( $unrelated, 'featured', '1' );

		$vars = Gutenberg_Backlinks_Prototype_Index::narrow_query_to_sources(
			array(
				'post_type'  => 'post',
				'fields'     => 'ids',
				'meta_query' => array(
					'relation' => 'OR',
					array(
						'key'   => 'featured',
						'value' => '1',
					),
					array(
						'key'     => 'other',
						'compare' => 'EXISTS',
					),
				),
			),
			self::$target_id
		);
		$this->assertSame( array(), ( new WP_Query( $vars ) )->posts );

		delete_post_meta( $unrelated, 'featured' );
		add_post_meta( $source, 'featured', '1' );
		$this->assertSame( array( $source ), ( new WP_Query( $vars ) )->posts );
	}

	public function test_sentences_end_at_cjk_full_stops() {
		$html = '<p>最初の文です。この' . $this->link( 'ノート' ) . 'を読んでください。最後の文です。</p>';
		$this->assertSame( 'このノートを読んでください。', Gutenberg_Backlinks_Prototype_Index::extract_anchors( $html )[0]['context'] );
	}

	public function test_saves_that_leave_the_content_alone_skip_indexing() {
		$source = $this->linking_post();
		// Change the stored sentence by hand; a save that leaves the content alone must keep it.
		update_post_meta( $source, Gutenberg_Backlinks_Prototype_Index::CONTEXT_META_KEY, array( self::$target_id => 'kept' ) );

		wp_update_post(
			array(
				'ID'         => $source,
				'post_title' => 'Renamed',
			)
		);
		$this->assertSame( 'kept', Gutenberg_Backlinks_Prototype_Index::get_context( $source, self::$target_id ) );

		wp_update_post(
			array(
				'ID'           => $source,
				'post_content' => '<p>New words about ' . $this->link( 'the target' ) . '.</p>',
			)
		);
		$this->assertSame( 'New words about the target.', Gutenberg_Backlinks_Prototype_Index::get_context( $source, self::$target_id ) );
	}

	public function test_deleting_a_synced_pattern_drops_its_links() {
		$pattern = self::factory()->post->create(
			array(
				'post_type'    => 'wp_block',
				'post_status'  => 'publish',
				'post_content' => '<p>Pattern links to ' . $this->link( 'the target' ) . '.</p>',
			)
		);
		$source  = $this->linking_post( array( 'post_content' => '<!-- wp:block {"ref":' . $pattern . '} /-->' ) );
		$this->assertSame( array( $source ), $this->query_loop_ids( self::$target_id ) );

		wp_delete_post( $pattern, true );
		$this->assertSame( array(), $this->query_loop_ids( self::$target_id ) );
	}

	public function test_turning_the_experiment_on_restarts_the_backfill() {
		update_option( Gutenberg_Backlinks_Prototype_Index::BACKFILL_OPTION, 'done' );
		gutenberg_backlinks_restart_backfill( array( 'gutenberg-backlinks' => 1 ), array( 'gutenberg-backlinks' => 1 ) );
		$this->assertSame( 'done', get_option( Gutenberg_Backlinks_Prototype_Index::BACKFILL_OPTION ) );

		gutenberg_backlinks_restart_backfill( array(), array( 'gutenberg-backlinks' => 1 ) );
		$this->assertFalse( get_option( Gutenberg_Backlinks_Prototype_Index::BACKFILL_OPTION ) );
	}

	public function test_a_no_results_block_shows_when_nothing_links_here() {
		$markup = '<!-- wp:query {"query":{"perPage":5,"postType":"post","inherit":false,"linksToCurrent":true}} --><div class="wp-block-query"><!-- wp:post-template --><!-- wp:post-title /--><!-- /wp:post-template --><!-- wp:query-no-results --><!-- wp:paragraph --><p>Nothing links here yet.</p><!-- /wp:paragraph --><!-- /wp:query-no-results --></div><!-- /wp:query -->';

		$this->go_to( get_permalink( self::$target_id ) );
		$this->assertStringContainsString( 'Nothing links here yet.', do_blocks( $markup ) );
	}

	public function test_pattern_layer_names_stay_valid_json() {
		$text = 'Tom\'s "notes" \\ & <more>';
		$json = gutenberg_backlinks_pattern_json_string( $text );
		$this->assertSame( $text, json_decode( $json ) );
		$this->assertStringNotContainsString( '--', $json );

		$checked = 0;
		foreach ( WP_Block_Patterns_Registry::get_instance()->get_all_registered() as $pattern ) {
			if ( str_starts_with( $pattern['name'], 'core/backlinks' ) ) {
				$block = parse_blocks( $pattern['content'] )[0];
				$this->assertSame( 'core/query', $block['blockName'], $pattern['name'] );
				$this->assertNotEmpty( $block['attrs']['metadata']['name'], $pattern['name'] );
				++$checked;
			}
		}
		$this->assertSame( 6, $checked );
	}

	public function test_saved_loops_print_nothing_while_the_experiment_is_off() {
		$block = parse_blocks( '<!-- wp:query {"query":{"postType":"post","inherit":false,"linksToCurrent":true}} --><div class="wp-block-query"></div><!-- /wp:query -->' )[0];
		$this->assertSame( '', gutenberg_backlinks_hide_while_off( null, $block ) );

		$block['attrs']['query']['linksToCurrent'] = false;
		$this->assertNull( gutenberg_backlinks_hide_while_off( null, $block ) );
	}
}
