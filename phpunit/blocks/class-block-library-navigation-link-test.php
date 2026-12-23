<?php
/**
 * Tests server side rendering of core/navigation-link
 *
 * @package    gutenberg
 * @subpackage block-library
 */

/**
 * Tests for various cases in Navigation Link rendering
 */
class Block_Library_Navigation_Link_Test extends WP_UnitTestCase {
	private static $category;
	private static $page;
	private static $draft;
	private static $custom_draft;
	private static $custom_post;

	private static $pages;
	private static $terms;
	/**
	 * @var array|null
	 */
	private $original_block_supports;

	public static function wpSetUpBeforeClass() {

		self::$draft   = self::factory()->post->create_and_get(
			array(
				'post_type'    => 'page',
				'post_status'  => 'draft',
				'post_name'    => 'ceilingcat',
				'post_title'   => 'Ceiling Cat',
				'post_content' => 'Ceiling Cat content',
				'post_excerpt' => 'Ceiling Cat',
			)
		);
		self::$pages[] = self::$draft;

		self::$custom_draft = self::factory()->post->create_and_get(
			array(
				'post_type'    => 'cats',
				'post_status'  => 'draft',
				'post_name'    => 'metalcat',
				'post_title'   => 'Metal Cat',
				'post_content' => 'Metal Cat content',
				'post_excerpt' => 'Metal Cat',
			)
		);
		self::$pages[]      = self::$custom_draft;

		self::$custom_post = self::factory()->post->create_and_get(
			array(
				'post_type'    => 'dogs',
				'post_status'  => 'publish',
				'post_name'    => 'metaldog',
				'post_title'   => 'Metal Dog',
				'post_content' => 'Metal Dog content',
				'post_excerpt' => 'Metal Dog',
			)
		);
		self::$pages[]     = self::$custom_post;

		self::$page    = self::factory()->post->create_and_get(
			array(
				'post_type'    => 'page',
				'post_status'  => 'publish',
				'post_name'    => 'tabby',
				'post_title'   => 'Tabby cats',
				'post_content' => 'Tabby cat content',
				'post_excerpt' => 'Tabby cat',
			)
		);
		self::$pages[] = self::$page;

		self::$category = self::factory()->category->create_and_get(
			array(
				'taxonomy'    => 'category',
				'name'        => 'cats',
				'slug'        => 'cats',
				'description' => 'Cats Category',
			)
		);

		self::$terms[] = self::$category;
	}

	public static function wpTearDownAfterClass() {
		foreach ( self::$pages as $page_to_delete ) {
			wp_delete_post( $page_to_delete->ID );
		}
		foreach ( self::$terms as $term_to_delete ) {
			wp_delete_term( $term_to_delete->term_id, $term_to_delete->taxonomy );
		}
	}

	public function set_up() {
		parent::set_up();

		$this->original_block_supports      = WP_Block_Supports::$block_to_render;
		WP_Block_Supports::$block_to_render = array(
			'attrs'     => array(),
			'blockName' => '',
		);
	}

	public function tear_down() {
		WP_Block_Supports::$block_to_render = $this->original_block_supports;
		parent::tear_down();
	}

	public function test_returns_link_when_post_is_published() {
		$page_id = self::$page->ID;
		$url     = 'http://' . WP_TESTS_DOMAIN;

		$parsed_blocks = parse_blocks(
			"<!-- wp:navigation-link {\"label\":\"Sample Page\",\"type\":\"page\",\"id\":{$page_id},\"url\":\"{$url}/?page_id={$page_id}\"} /-->"
		);
		$this->assertCount( 1, $parsed_blocks );

		$navigation_link_block = new WP_Block( $parsed_blocks[0], array() );
		$this->assertStringContainsString(
			'Sample Page',
			gutenberg_render_block_core_navigation_link(
				$navigation_link_block->attributes,
				array(),
				$navigation_link_block
			)
		);
	}

	public function test_returns_empty_when_label_is_missing() {
		$page_id = self::$page->ID;
		$url     = 'http://' . WP_TESTS_DOMAIN;

		$parsed_blocks = parse_blocks(
			"<!-- wp:navigation-link {\"type\":\"page\",\"id\":{$page_id},\"url\":\"{$url}/?page_id={$page_id}\"} /-->"
		);
		$this->assertCount( 1, $parsed_blocks );

		$navigation_link_block = new WP_Block( $parsed_blocks[0], array() );
		$this->assertSame(
			'',
			gutenberg_render_block_core_navigation_link(
				$navigation_link_block->attributes,
				array(),
				$navigation_link_block
			)
		);
	}

	public function test_returns_empty_when_draft() {
		$page_id = self::$draft->ID;
		$url     = 'http://' . WP_TESTS_DOMAIN;

		$parsed_blocks = parse_blocks(
			"<!-- wp:navigation-link {\"label\":\"Draft Page\",\"type\":\"page\",\"id\":{$page_id},\"url\":\"{$url}/?page_id={$page_id}\"} /-->"
		);
		$this->assertCount( 1, $parsed_blocks );

		$navigation_link_block = new WP_Block( $parsed_blocks[0], array() );

		$this->assertSame(
			'',
			gutenberg_render_block_core_navigation_link(
				$navigation_link_block->attributes,
				array(),
				$navigation_link_block
			)
		);
	}

	public function test_returns_link_for_category() {
		$category_id = self::$category->term_id;
		$url         = 'http://' . WP_TESTS_DOMAIN;

		$parsed_blocks = parse_blocks(
			"<!-- wp:navigation-link {\"label\":\"Cats\",\"type\":\"category\",\"id\":{$category_id},\"url\":\"{$url}/?cat={$category_id}\"} /-->"
		);
		$this->assertCount( 1, $parsed_blocks );

		$navigation_link_block = new WP_Block( $parsed_blocks[0], array() );
		$this->assertStringContainsString(
			'Cats',
			gutenberg_render_block_core_navigation_link(
				$navigation_link_block->attributes,
				array(),
				$navigation_link_block
			)
		);
	}

	public function test_returns_link_for_plain_link() {
		$parsed_blocks = parse_blocks(
			'<!-- wp:navigation-link {"label":"My Website","url":"https://example.com"} /-->'
		);
		$this->assertCount( 1, $parsed_blocks );

		$navigation_link_block = new WP_Block( $parsed_blocks[0], array() );
		$this->assertStringContainsString(
			'My Website',
			gutenberg_render_block_core_navigation_link(
				$navigation_link_block->attributes,
				array(),
				$navigation_link_block
			)
		);
	}

	public function test_returns_link_for_decoded_link() {

		$urls_before_render = array(
			'https://example.com/?id=10&data=lzB%252Fzd%252FZA%253D%253D',
			'https://example.com/?id=10&data=lzB%2Fzd%FZA%3D%3D',
			'https://example.com/?id=10&data=1234',
			'https://example.com/?arrayParams[]=1&arrayParams[]=2&arrayParams[]=3',
		);

		$urls_after_render = array(
			'https://example.com/?id=10&#038;data=lzB%2Fzd%2FZA%3D%3D',
			'https://example.com/?id=10&#038;data=lzB%2Fzd%FZA%3D%3D',
			'https://example.com/?id=10&#038;data=1234',
			'https://example.com/?arrayParams%5B%5D=1&#038;arrayParams%5B%5D=2&#038;arrayParams%5B%5D=3',
		);

		foreach ( $urls_before_render as $idx => $link ) {
			$parsed_blocks = parse_blocks( '<!-- wp:navigation-link {"label":"test label", "url": "' . $link . '"} /-->' );
			$this->assertCount( 1, $parsed_blocks );
			$block                 = $parsed_blocks[0];
			$navigation_link_block = new WP_Block( $block, array() );
			$this->assertStringContainsString(
				$urls_after_render[ $idx ],
				gutenberg_render_block_core_navigation_link(
					$navigation_link_block->attributes,
					array(),
					$navigation_link_block
				)
			);
		}
	}

	public function test_returns_empty_when_custom_post_type_draft() {
		$page_id = self::$custom_draft->ID;
		$url     = 'http://' . WP_TESTS_DOMAIN;

		$parsed_blocks = parse_blocks(
			"<!-- wp:navigation-link {\"label\":\"Draft Custom Post Type\",\"type\":\"cats\",\"kind\":\"post-type\",\"id\":{$page_id},\"url\":\"{$url}/?page_id={$page_id}\"} /-->"
		);
		$this->assertCount( 1, $parsed_blocks );

		$navigation_link_block = new WP_Block( $parsed_blocks[0], array() );

		$this->assertSame(
			'',
			gutenberg_render_block_core_navigation_link(
				$navigation_link_block->attributes,
				array(),
				$navigation_link_block
			)
		);
	}

	public function test_returns_link_when_custom_post_is_published() {
		$page_id = self::$custom_post->ID;
		$url     = 'http://' . WP_TESTS_DOMAIN;

		$parsed_blocks = parse_blocks(
			"<!-- wp:navigation-link {\"label\":\"Metal Dogs\",\"type\":\"dogs\",\"kind\":\"post-type\",\"id\":{$page_id},\"url\":\"{$url}/?page_id={$page_id}\"} /-->"
		);
		$this->assertCount( 1, $parsed_blocks );

		$navigation_link_block = new WP_Block( $parsed_blocks[0], array() );
		$this->assertStringContainsString(
			'Metal Dogs',
			gutenberg_render_block_core_navigation_link(
				$navigation_link_block->attributes,
				array(),
				$navigation_link_block
			)
		);
	}

	/**
	 * Renders a Navigation Link block and returns the class attribute of the
	 * first tag of the given name.
	 *
	 * @param string $block_markup Serialized block markup.
	 * @param string $tag_name     Uppercase tag name, e.g. 'A'.
	 * @return string The tag's class attribute, or an empty string if it has none.
	 */
	private function render_and_get_class( $block_markup, $tag_name ) {
		$parsed_blocks = parse_blocks( $block_markup );
		$block         = new WP_Block( $parsed_blocks[0], array() );
		$html          = gutenberg_render_block_core_navigation_link( $block->attributes, array(), $block );

		$processor = new WP_HTML_Tag_Processor( $html );
		$processor->next_tag( array( 'tag_name' => $tag_name ) );

		return (string) $processor->get_attribute( 'class' );
	}

	/**
	 * Renders a Navigation Link block and returns the style attribute of the
	 * first tag of the given name.
	 *
	 * @param string $block_markup Serialized block markup.
	 * @param string $tag_name     Uppercase tag name, e.g. 'A'.
	 * @return string The tag's style attribute, or an empty string if it has none.
	 */
	private function render_and_get_style( $block_markup, $tag_name ) {
		$parsed_blocks = parse_blocks( $block_markup );
		$block         = new WP_Block( $parsed_blocks[0], array() );
		$html          = gutenberg_render_block_core_navigation_link( $block->attributes, array(), $block );

		$processor = new WP_HTML_Tag_Processor( $html );
		$processor->next_tag( array( 'tag_name' => $tag_name ) );

		return (string) $processor->get_attribute( 'style' );
	}

	/**
	 * A preset colour belongs on the anchor, which is the element a visitor
	 * sees and clicks. Putting it on the list item would paint the wrong box,
	 * and on an item with a submenu it would paint behind the dropdown too.
	 */
	public function test_preset_text_color_is_rendered_on_the_anchor() {
		$markup = '<!-- wp:navigation-link {"label":"Sample Page","url":"https://example.com","textColor":"vivid-red"} /-->';

		$anchor_class = $this->render_and_get_class( $markup, 'A' );

		$this->assertStringContainsString( 'has-text-color', $anchor_class );
		$this->assertStringContainsString( 'has-vivid-red-color', $anchor_class );
	}

	public function test_preset_text_color_is_not_rendered_on_the_list_item() {
		$markup = '<!-- wp:navigation-link {"label":"Sample Page","url":"https://example.com","textColor":"vivid-red"} /-->';

		$list_item_class = $this->render_and_get_class( $markup, 'LI' );

		$this->assertStringNotContainsString( 'has-vivid-red-color', $list_item_class );
	}

	public function test_preset_background_color_is_rendered_on_the_anchor() {
		$markup = '<!-- wp:navigation-link {"label":"Sample Page","url":"https://example.com","backgroundColor":"pale-cyan-blue"} /-->';

		$anchor_class = $this->render_and_get_class( $markup, 'A' );

		$this->assertStringContainsString( 'has-background', $anchor_class );
		$this->assertStringContainsString( 'has-pale-cyan-blue-background-color', $anchor_class );
	}

	public function test_custom_colors_are_rendered_as_inline_styles_on_the_anchor() {
		$markup = '<!-- wp:navigation-link {"label":"Sample Page","url":"https://example.com","style":{"color":{"text":"#ff0000","background":"#00ff00"}}} /-->';

		$anchor_style = $this->render_and_get_style( $markup, 'A' );

		$this->assertStringContainsString( 'color:#ff0000', str_replace( ' ', '', $anchor_style ) );
		$this->assertStringContainsString( 'background-color:#00ff00', str_replace( ' ', '', $anchor_style ) );
	}

	public function test_returns_link_for_existing_tag() {
		$tag_id = self::factory()->tag->create( array( 'name' => 'Kittens' ) );

		$this->assertStringContainsString(
			'Kittens',
			$this->render_term_link( 'Kittens', 'tag', $tag_id, array( 'kind' => 'taxonomy' ) )
		);
	}

	public function test_returns_empty_when_category_is_deleted() {
		$category_id = self::factory()->category->create( array( 'name' => 'Lions' ) );
		wp_delete_term( $category_id, 'category' );

		$this->assertSame( '', $this->render_term_link( 'Lions', 'category', $category_id, array( 'kind' => 'taxonomy' ) ) );
	}

	public function test_returns_empty_when_tag_without_kind_is_deleted() {
		$tag_id = self::factory()->tag->create( array( 'name' => 'Tigers' ) );
		wp_delete_term( $tag_id, 'post_tag' );

		$this->assertSame( '', $this->render_term_link( 'Tigers', 'tag', $tag_id ) );
	}

	/**
	 * A custom link may still carry the `type` and `id` of a term it used to
	 * link to. It points at its own URL, so the term doesn't affect it.
	 */
	public function test_returns_link_when_custom_link_has_type_of_deleted_category() {
		$category_id = self::factory()->category->create( array( 'name' => 'Leopards' ) );
		wp_delete_term( $category_id, 'category' );

		$this->assertStringContainsString(
			'Leopards',
			$this->render_term_link( 'Leopards', 'category', $category_id, array( 'kind' => 'custom' ) )
		);
	}

	public function test_returns_empty_when_bound_category_is_deleted() {
		$category_id = self::factory()->category->create( array( 'name' => 'Pumas' ) );
		wp_delete_term( $category_id, 'category' );

		$extra = array(
			'kind'     => 'taxonomy',
			'metadata' => array(
				'bindings' => array(
					'url' => array(
						'source' => 'core/term-data',
						'args'   => array( 'field' => 'link' ),
					),
				),
			),
		);

		$this->assertSame( '', $this->render_term_link( 'Pumas', 'category', $category_id, $extra ) );
	}

	/**
	 * The editor stores `type` with the first hyphen of the taxonomy slug
	 * replaced, so it can't be used to look the term up.
	 */
	public function test_custom_taxonomy_term_with_hyphenated_slug() {
		register_taxonomy( 'cat-breed', 'post', array( 'public' => true ) );
		$term_id = self::factory()->term->create(
			array(
				'taxonomy' => 'cat-breed',
				'name'     => 'Siamese',
			)
		);

		$rendered_before_delete = $this->render_term_link( 'Siamese', 'cat_breed', $term_id, array( 'kind' => 'taxonomy' ) );
		wp_delete_term( $term_id, 'cat-breed' );
		$rendered_after_delete = $this->render_term_link( 'Siamese', 'cat_breed', $term_id, array( 'kind' => 'taxonomy' ) );
		unregister_taxonomy( 'cat-breed' );

		$this->assertStringContainsString( 'Siamese', $rendered_before_delete );
		$this->assertSame( '', $rendered_after_delete );
	}

	public function test_returns_empty_when_taxonomy_is_unregistered() {
		register_taxonomy( 'cat-coat', 'post', array( 'public' => true ) );
		$term_id = self::factory()->term->create(
			array(
				'taxonomy' => 'cat-coat',
				'name'     => 'Tabby',
			)
		);
		unregister_taxonomy( 'cat-coat' );
		clean_term_cache( $term_id );

		$this->assertSame( '', $this->render_term_link( 'Tabby', 'cat_coat', $term_id, array( 'kind' => 'taxonomy' ) ) );
	}

	/**
	 * Renders a navigation link that points at a term.
	 *
	 * @param string $label   The link label.
	 * @param string $type    The block's `type` attribute.
	 * @param int    $term_id The term ID.
	 * @param array  $extra   Other block attributes, such as `kind` or `metadata`.
	 * @return string The rendered block.
	 */
	private function render_term_link( $label, $type, $term_id, $extra = array() ) {
		$attributes = array_merge(
			array(
				'label' => $label,
				'type'  => $type,
				'id'    => $term_id,
				'url'   => 'https://example.com/?term=' . $term_id,
			),
			$extra
		);

		$parsed_blocks = parse_blocks( '<!-- wp:navigation-link ' . wp_json_encode( $attributes ) . ' /-->' );
		$block         = new WP_Block( $parsed_blocks[0], array() );

		return $block->render();
	}
}
