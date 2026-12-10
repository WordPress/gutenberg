<?php
/**
 * Tests for the prototype backlink index used by the experimental core/backlinks block.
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

	public function test_get_items_returns_only_public_published_sources() {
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

		$items = Gutenberg_Backlinks_Prototype_Index::get_items( null, self::$target_id, 10 );

		$this->assertSame(
			array(
				array(
					'post_id' => $published,
					'context' => 'Read the target today.',
				),
			),
			$items
		);
	}

	public function test_get_items_respects_the_limit() {
		self::factory()->post->create_many(
			3,
			array(
				'post_status'  => 'publish',
				'post_content' => '<p>See ' . $this->link( 'target' ) . '.</p>',
			)
		);

		$this->assertCount( 2, Gutenberg_Backlinks_Prototype_Index::get_items( null, self::$target_id, 2 ) );
	}

	public function test_get_items_leaves_other_discovery_layers_alone() {
		$items = array(
			array(
				'post_id' => 1,
				'context' => '',
			),
		);
		$this->assertSame( $items, Gutenberg_Backlinks_Prototype_Index::get_items( $items, self::$target_id, 5 ) );
	}
}
