<?php
/**
 * Navigation block rendering tests.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests for the Navigation block.
 *
 * @group blocks
 */
class Render_Block_Navigation_Test extends WP_UnitTestCase {
	/**
	 * Theme root directory used by tests that need a block theme.
	 *
	 * @var string|null
	 */
	private $theme_root;

	/**
	 * Original theme directories, restored after tests that switch themes.
	 *
	 * @var array|null
	 */
	private $orig_theme_dir;

	public function tear_down() {
		if ( null !== $this->theme_root ) {
			remove_filter( 'theme_root', array( $this, 'filter_set_theme_root' ) );
			remove_filter( 'stylesheet_root', array( $this, 'filter_set_theme_root' ) );
			remove_filter( 'template_root', array( $this, 'filter_set_theme_root' ) );
			$GLOBALS['wp_theme_directories'] = $this->orig_theme_dir;
			wp_clean_themes_cache();
			unset( $GLOBALS['wp_themes'] );
			_gutenberg_clean_theme_json_caches();
			$this->theme_root = null;
		}
		parent::tear_down();
	}

	public function filter_set_theme_root() {
		return $this->theme_root;
	}

	/**
	 * Switches to the `block-theme` test theme from `phpunit/data/themedir1`.
	 */
	private function switch_to_block_theme() {
		$this->theme_root     = realpath( dirname( __DIR__ ) . '/data/themedir1' );
		$this->orig_theme_dir = $GLOBALS['wp_theme_directories'];

		// /themes is necessary as theme.php functions assume /themes is the root if there is only one root.
		$GLOBALS['wp_theme_directories'] = array( WP_CONTENT_DIR . '/themes', $this->theme_root );

		add_filter( 'theme_root', array( $this, 'filter_set_theme_root' ) );
		add_filter( 'stylesheet_root', array( $this, 'filter_set_theme_root' ) );
		add_filter( 'template_root', array( $this, 'filter_set_theme_root' ) );

		wp_clean_themes_cache();
		unset( $GLOBALS['wp_themes'] );

		switch_theme( 'block-theme' );
	}

	/**
	 * @covers gutenberg_block_core_navigation_from_block_get_post_ids
	 */
	public function test_block_core_navigation_get_post_ids_from_block() {
		$parsed_blocks = parse_blocks(
			'<!-- wp:navigation-link {"label":"Sample Page","type":"page","kind":"post-type","id":755,"url":"http://' . WP_TESTS_DOMAIN . '/?page_id=755"} /-->'
		);
		$parsed_block  = $parsed_blocks[0];
		$context       = array();
		$block         = new WP_Block( $parsed_block, $context );

		$post_ids = gutenberg_block_core_navigation_from_block_get_post_ids( $block );
		$this->assertSameSets( array( 755 ), $post_ids );
	}

	/**
	 * @covers gutenberg_block_core_navigation_from_block_get_post_ids
	 */
	public function test_block_core_navigation_get_post_ids_from_block_nested() {
		$parsed_blocks = parse_blocks(
			'<!-- wp:group -->
					<!-- wp:navigation-link {"label":"Sample Page","type":"page","id":20,"url":"http://' . WP_TESTS_DOMAIN . '/?page_id=20","kind":"post-type","isTopLevelLink":true} /-->
					<!-- wp:navigation-link {"label":"Hello world!","type":"post","id":10,"url":"http://' . WP_TESTS_DOMAIN . '/?p=10","kind":"post-type","isTopLevelLink":true} /-->
					<!-- wp:navigation-submenu {"label":"Uncategorized","type":"category","id":1,"url":"http://' . WP_TESTS_DOMAIN . '/?cat=1","kind":"taxonomy","isTopLevelItem":true} -->
					<!-- wp:navigation-link {"label":"Sample Page","type":"page","id":30,"url":"http://' . WP_TESTS_DOMAIN . '/?page_id=30","kind":"post-type","isTopLevelLink":false} /-->
					<!-- wp:navigation-submenu {"label":"Hello world!","type":"post","id":40,"url":"http://' . WP_TESTS_DOMAIN . '/?p=40","kind":"post-type","isTopLevelItem":false} -->
					<!-- wp:navigation-link {"label":"Uncategorized","type":"category","id":5,"url":"http://' . WP_TESTS_DOMAIN . '/?cat=5","kind":"taxonomy","isTopLevelLink":false} /-->
					<!-- wp:navigation-link {"label":"Hello world!","type":"post","id":60,"url":"http:/' . WP_TESTS_DOMAIN . '/?p=60","kind":"post-type","isTopLevelLink":false} /-->
					<!-- /wp:navigation-submenu -->
					<!-- /wp:navigation-submenu -->
					<!-- /wp:group -->'
		);
		$parsed_block  = $parsed_blocks[0];
		$context       = array();
		$block         = new WP_Block( $parsed_block, $context );

		$post_ids = gutenberg_block_core_navigation_from_block_get_post_ids( $block );
		$this->assertSameSets( array( 40, 60, 10, 20, 30 ), $post_ids );
	}

	/**
	 * @covers gutenberg_block_core_navigation_from_block_get_post_ids
	 */
	public function test_block_core_navigation_get_post_ids_from_block_with_submenu() {
		$parsed_blocks = parse_blocks( '<!-- wp:navigation-submenu {"label":"Test","type":"post","id":789,"url":"http://' . WP_TESTS_DOMAIN . '/blog/test-3","kind":"post-type","isTopLevelItem":true} -->\n<!-- wp:navigation-link {"label":"(no title)","type":"post","id":755,"url":"http://' . WP_TESTS_DOMAIN . '/blog/755","kind":"post-type","isTopLevelLink":false} /-->\n<!-- /wp:navigation-submenu -->' );
		$parsed_block  = $parsed_blocks[0];
		$context       = array();
		$block         = new WP_Block( $parsed_block, $context );

		$post_ids = gutenberg_block_core_navigation_from_block_get_post_ids( $block );
		$this->assertSameSetsWithIndex( array( 755, 789 ), $post_ids );
	}

	/**
	 * @covers gutenberg_block_core_navigation_from_block_get_term_ids
	 */
	public function test_block_core_navigation_get_term_ids_from_block_nested() {
		$parsed_blocks = parse_blocks(
			'<!-- wp:group -->
					<!-- wp:navigation-link {"label":"Sample Page","type":"page","id":20,"kind":"post-type"} /-->
					<!-- wp:navigation-submenu {"label":"Uncategorized","type":"category","id":1,"kind":"taxonomy"} -->
					<!-- wp:navigation-link {"label":"Kittens","type":"tag","id":5} /-->
					<!-- wp:navigation-link {"label":"Siamese","type":"breed","id":7,"kind":"taxonomy"} /-->
					<!-- wp:navigation-link {"label":"Former tag","type":"tag","id":9,"kind":"custom","url":"https://example.com"} /-->
					<!-- wp:navigation-link {"label":"Example","url":"https://example.com"} /-->
					<!-- /wp:navigation-submenu -->
					<!-- /wp:group -->'
		);
		$block         = new WP_Block( $parsed_blocks[0], array() );

		$term_ids = gutenberg_block_core_navigation_from_block_get_term_ids( $block );
		$this->assertSameSets( array( 1, 5, 7 ), $term_ids );
	}

	/**
	 * Terms linked from a menu should be fetched in one query, not one per link.
	 */
	public function test_primes_term_caches_for_linked_terms() {
		$category_id   = self::factory()->category->create();
		$tag_id        = self::factory()->tag->create();
		$navigation_id = self::factory()->post->create(
			array(
				'post_type'    => 'wp_navigation',
				'post_status'  => 'publish',
				'post_content' =>
					'<!-- wp:navigation-link {"label":"Category","type":"category","kind":"taxonomy","id":' . $category_id . ',"url":"https://example.com/"} /-->' .
					'<!-- wp:navigation-link {"label":"Tag","type":"tag","kind":"taxonomy","id":' . $tag_id . ',"url":"https://example.com/"} /-->',
			)
		);
		wp_cache_delete( $category_id, 'terms' );
		wp_cache_delete( $tag_id, 'terms' );

		$term_queries = array();
		$record_query = static function ( $query ) use ( &$term_queries ) {
			if ( str_contains( $query, 'term_id IN' ) ) {
				$term_queries[] = $query;
			}
			return $query;
		};
		add_filter( 'query', $record_query );
		do_blocks( '<!-- wp:navigation {"overlayMenu":"never","ref":' . $navigation_id . '} /-->' );
		remove_filter( 'query', $record_query );

		$this->assertCount( 1, $term_queries );
		$this->assertNotFalse( wp_cache_get( $category_id, 'terms' ) );
		$this->assertNotFalse( wp_cache_get( $tag_id, 'terms' ) );
	}

	/**
	 * @covers gutenberg_block_core_navigation_block_tree_has_block_type
	 */
	public function test_block_core_navigation_block_contains_core_navigation() {
		$parsed_blocks = parse_blocks( '<!-- wp:navigation /-->' );
		$inner_blocks  = new WP_Block_List( $parsed_blocks );
		$this->assertTrue( gutenberg_block_core_navigation_block_tree_has_block_type( $inner_blocks, 'core/navigation' ) );
	}

	/**
	 * @covers gutenberg_block_core_navigation_block_tree_has_block_type
	 */
	public function test_block_core_navigation_block_contains_core_navigation_deep() {
		$parsed_blocks = parse_blocks( '<!-- wp:group --><!-- /wp:group --><!-- wp:group --><!-- wp:group --><!-- wp:navigation /--><!-- /wp:group --><!-- /wp:group -->' );
		$inner_blocks  = new WP_Block_List( $parsed_blocks );
		$this->assertTrue( gutenberg_block_core_navigation_block_tree_has_block_type( $inner_blocks, 'core/navigation' ) );
	}

	/**
	 * @covers gutenberg_block_core_navigation_block_tree_has_block_type
	 */
	public function test_block_core_navigation_block_contains_core_navigation_no_navigation() {
		$parsed_blocks = parse_blocks( '<!-- wp:group --><!-- wp:group --><!-- /wp:group --><!-- /wp:group -->' );
		$inner_blocks  = new WP_Block_List( $parsed_blocks );
		$this->assertFalse( gutenberg_block_core_navigation_block_tree_has_block_type( $inner_blocks, 'core/navigation' ) );
	}

	/**
	 * @covers ::block_core_navigation_set_overlay_image_fetch_priority
	 */
	public function test_block_core_navigation_set_overlay_image_fetch_priority_adds_low_priority() {
		$html   = '<div><img src="example.jpg" width="300" height="300" /></div>';
		$result = gutenberg_block_core_navigation_set_overlay_image_fetch_priority( $html );
		$tags   = new WP_HTML_Tag_Processor( $result );
		$this->assertTrue( $tags->next_tag( 'IMG' ) );
		$this->assertSame( 'low', $tags->get_attribute( 'fetchpriority' ) );
		$this->assertNull( $tags->get_attribute( 'loading' ) );
	}

	/**
	 * @covers ::block_core_navigation_set_overlay_image_fetch_priority
	 */
	public function test_block_core_navigation_set_overlay_image_fetch_priority_overrides_high_priority() {
		$html   = '<div><img src="example.jpg" fetchpriority="high" /></div>';
		$result = gutenberg_block_core_navigation_set_overlay_image_fetch_priority( $html );
		$tags   = new WP_HTML_Tag_Processor( $result );
		$this->assertTrue( $tags->next_tag( 'IMG' ) );
		$this->assertSame( 'low', $tags->get_attribute( 'fetchpriority' ) );
	}

	/**
	 * @covers ::block_core_navigation_set_overlay_image_fetch_priority
	 */
	public function test_block_core_navigation_set_overlay_image_fetch_priority_multiple_images() {
		$html   = '<div><img src="a.jpg" /><img src="b.jpg" /></div>';
		$result = gutenberg_block_core_navigation_set_overlay_image_fetch_priority( $html );
		$tags   = new WP_HTML_Tag_Processor( $result );
		$this->assertTrue( $tags->next_tag( 'IMG' ) );
		$this->assertSame( 'low', $tags->get_attribute( 'fetchpriority' ) );
		$this->assertTrue( $tags->next_tag( 'IMG' ) );
		$this->assertSame( 'low', $tags->get_attribute( 'fetchpriority' ) );
	}

	/**
	 * @covers ::block_core_navigation_set_overlay_image_fetch_priority
	 */
	public function test_block_core_navigation_set_overlay_image_fetch_priority_no_images() {
		$html   = '<div><p>No images here</p></div>';
		$result = gutenberg_block_core_navigation_set_overlay_image_fetch_priority( $html );
		$this->assertSame( $html, $result );
	}

	/**
	 * Test that original markup is returned when there are no state classes.
	 *
	 * @covers ::gutenberg_block_core_navigation_add_support_classes_to_container
	 */
	public function test_no_state_class_preserves_block_markup() {
		$block_content = '<nav class="wp-block-navigation"><ul class="wp-block-navigation__container wp-block-navigation"><li class="wp-block-navigation-item">Item</li></ul></nav>';
		$block         = array( 'blockName' => 'core/navigation' );

		$actual = gutenberg_block_core_navigation_add_support_classes_to_container( $block_content, $block );

		$this->assertSame( $block_content, $actual );
	}

	/**
	 * Test that Navigation state classes are copied to inner list containers.
	 *
	 * @covers ::gutenberg_block_core_navigation_add_support_classes_to_container
	 */
	public function test_state_class_is_added_to_inner_list_container() {
		$block_content = '<nav class="wp-block-navigation wp-states-1234abcd"><ul class="wp-block-navigation__container wp-block-navigation"><li class="wp-block-navigation-item">Item</li></ul></nav>';
		$block         = array( 'blockName' => 'core/navigation' );

		$actual = gutenberg_block_core_navigation_add_support_classes_to_container( $block_content, $block );

		$this->assertSame(
			'<nav class="wp-block-navigation wp-states-1234abcd"><ul class="wp-block-navigation__container wp-block-navigation wp-states-1234abcd"><li class="wp-block-navigation-item">Item</li></ul></nav>',
			$actual
		);
	}

	/**
	 * Test that non-Navigation blocks are unchanged.
	 *
	 * @covers ::gutenberg_block_core_navigation_add_support_classes_to_container
	 */
	public function test_state_class_is_not_added_to_non_navigation_blocks() {
		$block_content = '<nav class="wp-block-navigation wp-states-1234abcd"><ul class="wp-block-navigation__container wp-block-navigation"><li class="wp-block-navigation-item">Item</li></ul></nav>';
		$block         = array( 'blockName' => 'core/group' );

		$actual = gutenberg_block_core_navigation_add_support_classes_to_container( $block_content, $block );

		$this->assertSame( $block_content, $actual );
	}

	/**
	 * Test that existing inner state classes are preserved.
	 *
	 * @covers ::gutenberg_block_core_navigation_add_support_classes_to_container
	 */
	public function test_existing_inner_state_class_is_preserved() {
		$block_content = '<nav class="wp-block-navigation wp-states-1234abcd"><ul class="wp-block-navigation__container wp-block-navigation wp-states-abcd1234"><li class="wp-block-navigation-item">Item</li></ul></nav>';
		$block         = array( 'blockName' => 'core/navigation' );

		$actual = gutenberg_block_core_navigation_add_support_classes_to_container( $block_content, $block );

		$this->assertSame( $block_content, $actual );
	}

	/**
	 * Test that Navigation state classes are copied to multiple inner list containers.
	 *
	 * Navigation can emit more than one list container when listable menu items
	 * are separated by non-listable blocks.
	 *
	 * @covers ::gutenberg_block_core_navigation_add_support_classes_to_container
	 */
	public function test_state_class_is_added_to_multiple_inner_list_containers() {
		$block_content = '<nav class="wp-block-navigation wp-states-1234abcd"><ul class="wp-block-navigation__container wp-block-navigation"><li class="wp-block-navigation-item">One</li></ul><div>Separator</div><ul class="wp-block-navigation__container wp-block-navigation"><li class="wp-block-navigation-item">Two</li></ul></nav>';
		$block         = array( 'blockName' => 'core/navigation' );

		$actual = gutenberg_block_core_navigation_add_support_classes_to_container( $block_content, $block );

		$this->assertSame(
			'<nav class="wp-block-navigation wp-states-1234abcd"><ul class="wp-block-navigation__container wp-block-navigation wp-states-1234abcd"><li class="wp-block-navigation-item">One</li></ul><div>Separator</div><ul class="wp-block-navigation__container wp-block-navigation wp-states-1234abcd"><li class="wp-block-navigation-item">Two</li></ul></nav>',
			$actual
		);
	}

	/**
	 * Test that Navigation state classes are not copied to nested Navigation blocks.
	 *
	 * @covers ::gutenberg_block_core_navigation_add_support_classes_to_container
	 */
	public function test_state_class_is_not_added_to_nested_navigation_containers() {
		$block_content = '<nav class="wp-block-navigation wp-states-1234abcd"><ul class="wp-block-navigation__container wp-block-navigation"><li class="wp-block-navigation-item">Parent</li></ul><div class="wp-block-navigation__overlay-container"><nav class="wp-block-navigation"><ul class="wp-block-navigation__container wp-block-navigation"><li class="wp-block-navigation-item">Nested</li></ul></nav></div></nav>';
		$block         = array( 'blockName' => 'core/navigation' );

		$actual = gutenberg_block_core_navigation_add_support_classes_to_container( $block_content, $block );

		$this->assertSame(
			'<nav class="wp-block-navigation wp-states-1234abcd"><ul class="wp-block-navigation__container wp-block-navigation wp-states-1234abcd"><li class="wp-block-navigation-item">Parent</li></ul><div class="wp-block-navigation__overlay-container"><nav class="wp-block-navigation"><ul class="wp-block-navigation__container wp-block-navigation"><li class="wp-block-navigation-item">Nested</li></ul></nav></div></nav>',
			$actual
		);
	}

	/**
	 * Test that nested Navigation blocks preserve their own state classes.
	 *
	 * @covers ::gutenberg_block_core_navigation_add_support_classes_to_container
	 */
	public function test_nested_navigation_preserves_its_own_state_class() {
		$block_content = '<nav class="wp-block-navigation wp-states-1234abcd"><ul class="wp-block-navigation__container wp-block-navigation"><li class="wp-block-navigation-item">Parent</li></ul><div class="wp-block-navigation__overlay-container"><nav class="wp-block-navigation wp-states-abcd1234"><ul class="wp-block-navigation__container wp-block-navigation wp-states-abcd1234"><li class="wp-block-navigation-item">Nested</li></ul></nav></div></nav>';
		$block         = array( 'blockName' => 'core/navigation' );

		$actual = gutenberg_block_core_navigation_add_support_classes_to_container( $block_content, $block );

		$this->assertSame(
			'<nav class="wp-block-navigation wp-states-1234abcd"><ul class="wp-block-navigation__container wp-block-navigation wp-states-1234abcd"><li class="wp-block-navigation-item">Parent</li></ul><div class="wp-block-navigation__overlay-container"><nav class="wp-block-navigation wp-states-abcd1234"><ul class="wp-block-navigation__container wp-block-navigation wp-states-abcd1234"><li class="wp-block-navigation-item">Nested</li></ul></nav></div></nav>',
			$actual
		);
	}

	/**
	 * Test that layout values are converted to the Navigation custom properties.
	 *
	 * @covers ::gutenberg_block_core_navigation_get_layout_custom_property_declarations
	 */
	public function test_get_layout_custom_property_declarations() {
		$actual = gutenberg_block_core_navigation_get_layout_custom_property_declarations(
			array(
				'orientation'    => 'vertical',
				'justifyContent' => 'right',
				'flexWrap'       => 'nowrap',
			)
		);

		$this->assertSame(
			array(
				'--navigation-layout-justification-setting' => 'flex-end',
				'--navigation-layout-direction' => 'column',
				'--navigation-layout-wrap'      => 'nowrap',
				'--navigation-layout-justify'   => 'flex-end',
				'--navigation-layout-align'     => 'flex-end',
			),
			$actual
		);
	}

	/**
	 * Test that horizontal justification values are mapped to Navigation custom properties.
	 *
	 * @dataProvider data_horizontal_justification_values
	 *
	 * @covers ::gutenberg_block_core_navigation_get_layout_custom_property_declarations
	 *
	 * @param string $justify_content Justification value.
	 * @param string $justify         Expected CSS value.
	 */
	public function test_get_horizontal_layout_custom_property_declarations( $justify_content, $justify ) {
		$actual = gutenberg_block_core_navigation_get_layout_custom_property_declarations(
			array( 'justifyContent' => $justify_content )
		);

		$this->assertSame(
			array(
				'--navigation-layout-justification-setting' => $justify,
				'--navigation-layout-direction' => 'row',
				'--navigation-layout-wrap'      => 'wrap',
				'--navigation-layout-justify'   => $justify,
				'--navigation-layout-align'     => 'center',
			),
			$actual
		);
	}

	/**
	 * Data provider for horizontal Navigation justification values.
	 *
	 * @return array
	 */
	public function data_horizontal_justification_values() {
		return array(
			'left'          => array( 'left', 'flex-start' ),
			'center'        => array( 'center', 'center' ),
			'right'         => array( 'right', 'flex-end' ),
			'space between' => array( 'space-between', 'space-between' ),
			'space around'  => array( 'space-around', 'space-around' ),
			'space evenly'  => array( 'space-evenly', 'space-evenly' ),
		);
	}

	/**
	 * Test responsive layout styles and classes on local Navigation containers.
	 *
	 * @covers ::gutenberg_block_core_navigation_add_support_classes_to_container
	 */
	public function test_add_layout_custom_properties_updates_navigation_containers_only() {
		$block_content = '<nav class="wp-block-navigation"><ul class="wp-block-navigation__container wp-block-navigation items-justified-right"><li>One</li></ul><div>Separator</div><ul class="wp-block-navigation__container wp-block-navigation items-justified-right"><li>Two</li></ul><div class="wp-block-navigation__overlay-container"><nav class="wp-block-navigation"><ul class="wp-block-navigation__container wp-block-navigation"><li>Nested</li></ul></nav></div></nav>';
		$attributes    = array(
			'layout' => array(
				'justifyContent' => 'right',
				'flexWrap'       => 'nowrap',
			),
			'style'  => array(
				'@mobile' => array(
					'layout' => array( 'orientation' => 'vertical' ),
				),
			),
		);

		$actual = gutenberg_block_core_navigation_add_support_classes_to_container(
			$block_content,
			array(
				'blockName' => 'core/navigation',
				'attrs'     => $attributes,
			)
		);
		$this->assertMatchesRegularExpression( '/\bwp-block-navigation-(\d+)\b/', $actual );
		preg_match( '/\bwp-block-navigation-(\d+)\b/', $actual, $matches );
		$responsive_class = $matches[0];

		$this->assertSame(
			'<nav class="wp-block-navigation ' . $responsive_class . '"><ul class="wp-block-navigation__container wp-block-navigation items-justified-right ' . $responsive_class . '"><li>One</li></ul><div>Separator</div><ul class="wp-block-navigation__container wp-block-navigation items-justified-right ' . $responsive_class . '"><li>Two</li></ul><div class="wp-block-navigation__overlay-container"><nav class="wp-block-navigation"><ul class="wp-block-navigation__container wp-block-navigation"><li>Nested</li></ul></nav></div></nav>',
			$actual
		);
	}

	/**
	 * @covers ::gutenberg_block_core_navigation_add_support_classes_to_container
	 */
	public function test_custom_css_targets_only_the_navigation_wrapper() {
		$markup = do_blocks( '<!-- wp:navigation {"overlayMenu":"never","style":{"css":"border: 1px solid pink; padding: 10px;"}} --><!-- wp:navigation-link {"label":"Home","url":"/","kind":"custom"} /--><!-- /wp:navigation -->' );

		$processor = new WP_HTML_Tag_Processor( $markup );
		$this->assertTrue( $processor->next_tag( 'nav' ) );
		$this->assertSame( 1, preg_match( '/\bwp-custom-css-[a-f0-9]+\b/', $processor->get_attribute( 'class' ), $matches ) );

		$this->assertTrue( $processor->next_tag( 'ul' ) );
		$this->assertFalse( $processor->has_class( $matches[0] ), 'The Navigation block custom CSS must not also target its inner list.' );
	}

	/**
	 * Renders a Navigation block containing a submenu and returns whether the
	 * submenu's item has the `open-inline` class.
	 *
	 * @param string $attributes JSON-encoded Navigation block attributes.
	 * @return bool Whether the item has the class.
	 */
	private function submenu_item_has_open_inline_class( $attributes ) {
		$markup = do_blocks( '<!-- wp:navigation ' . $attributes . ' --><!-- wp:navigation-submenu {"label":"About","url":"/about","kind":"custom"} --><!-- wp:navigation-link {"label":"Team","url":"/team","kind":"custom"} /--><!-- /wp:navigation-submenu --><!-- /wp:navigation -->' );

		$processor = new WP_HTML_Tag_Processor( $markup );
		$this->assertTrue(
			$processor->next_tag(
				array(
					'tag_name'   => 'LI',
					'class_name' => 'has-child',
				)
			)
		);
		return (bool) $processor->has_class( 'open-inline' );
	}

	/**
	 * @covers ::render_block_core_navigation_submenu
	 */
	public function test_open_inline_class_added_for_vertical_click_menu() {
		$this->assertTrue( $this->submenu_item_has_open_inline_class( '{"overlayMenu":"never","submenuDisplay":"inline","submenuVisibility":"click","layout":{"type":"flex","orientation":"vertical"}}' ) );
	}

	/**
	 * @covers ::render_block_core_navigation_submenu
	 */
	public function test_open_inline_class_not_added_for_hover() {
		$this->assertFalse( $this->submenu_item_has_open_inline_class( '{"overlayMenu":"never","submenuDisplay":"inline","submenuVisibility":"hover","layout":{"type":"flex","orientation":"vertical"}}' ) );
	}

	/**
	 * @covers ::render_block_core_navigation_submenu
	 */
	public function test_open_inline_class_added_for_horizontal_click_menu() {
		$this->assertTrue( $this->submenu_item_has_open_inline_class( '{"overlayMenu":"never","submenuDisplay":"inline","submenuVisibility":"click"}' ) );
	}

	/**
	 * @covers ::render_block_core_navigation_submenu
	 */
	public function test_row_display_unfolds_submenus_inline() {
		$this->assertTrue( $this->submenu_item_has_open_inline_class( '{"overlayMenu":"never","submenuDisplay":"row","submenuVisibility":"click"}' ) );
		$this->assertTrue( $this->submenu_item_has_open_inline_class( '{"overlayMenu":"never","submenuDisplay":"row","submenuVisibility":"click","layout":{"type":"flex","orientation":"vertical"}}' ) );
	}

	/**
	 * @covers ::render_block_core_navigation_submenu
	 */
	public function test_open_inline_class_not_added_for_always() {
		$this->assertFalse( $this->submenu_item_has_open_inline_class( '{"overlayMenu":"never","submenuDisplay":"inline","submenuVisibility":"always"}' ) );
	}

	/**
	 * @covers ::render_block_core_navigation_submenu
	 */
	public function test_open_inline_class_not_added_by_default() {
		$this->assertFalse( $this->submenu_item_has_open_inline_class( '{"overlayMenu":"never","submenuVisibility":"click","layout":{"type":"flex","orientation":"vertical"}}' ) );
	}

	/**
	 * The markup is the same on every viewport, so a menu that a viewport
	 * turns horizontal can't have inline submenus.
	 *
	 * @covers WP_Navigation_Block_Renderer_Gutenberg::has_inline_submenus
	 */
	public function test_open_inline_class_not_added_when_a_viewport_is_horizontal() {
		$this->assertFalse( $this->submenu_item_has_open_inline_class( '{"overlayMenu":"never","submenuDisplay":"inline","submenuVisibility":"click","layout":{"type":"flex","orientation":"vertical"},"style":{"@mobile":{"layout":{"orientation":"horizontal"}}}}' ) );
	}

	/**
	 * The same goes for a horizontal menu that a viewport turns vertical.
	 *
	 * @covers WP_Navigation_Block_Renderer_Gutenberg::has_inline_submenus
	 */
	public function test_open_inline_class_not_added_when_a_viewport_is_vertical() {
		$this->assertFalse( $this->submenu_item_has_open_inline_class( '{"overlayMenu":"never","submenuDisplay":"inline","submenuVisibility":"click","style":{"@mobile":{"layout":{"orientation":"vertical"}}}}' ) );
	}

	/**
	 * @covers WP_Navigation_Block_Renderer_Gutenberg::has_inline_submenus
	 */
	public function test_open_inline_class_added_when_a_viewport_keeps_the_orientation() {
		$this->assertTrue( $this->submenu_item_has_open_inline_class( '{"overlayMenu":"never","submenuDisplay":"inline","submenuVisibility":"click","layout":{"type":"flex","orientation":"vertical"},"style":{"@mobile":{"layout":{"justifyContent":"center"}}}}' ) );
	}

	/**
	 * @covers ::block_core_page_list_render_nested_page_list
	 */
	public function test_open_inline_class_added_to_page_list_items() {
		$parent_id = self::factory()->post->create(
			array(
				'post_type'  => 'page',
				'post_title' => 'Parent',
			)
		);
		self::factory()->post->create(
			array(
				'post_type'   => 'page',
				'post_title'  => 'Child',
				'post_parent' => $parent_id,
			)
		);

		$markup = do_blocks( '<!-- wp:navigation {"overlayMenu":"never","submenuDisplay":"inline","submenuVisibility":"click","layout":{"type":"flex","orientation":"vertical"}} --><!-- wp:page-list /--><!-- /wp:navigation -->' );

		$processor = new WP_HTML_Tag_Processor( $markup );
		$this->assertTrue(
			$processor->next_tag(
				array(
					'tag_name'   => 'LI',
					'class_name' => 'has-child',
				)
			)
		);
		$this->assertTrue( $processor->has_class( 'open-inline' ) );
	}

	/**
	 * Renders a Navigation block with a submenu and a list from another block,
	 * and returns what the Row submenu display added to its markup.
	 *
	 * @param string $attributes JSON-encoded Navigation block attributes.
	 * @return array Whether the menu has the rows class, whether the menu
	 *               list, the submenu list and the other list have a row
	 *               context, and whether the submenu item has a row ID and
	 *               the row watches.
	 */
	private function get_submenu_rows_markup( $attributes ) {
		$markup = do_blocks( '<!-- wp:navigation ' . $attributes . ' --><!-- wp:navigation-submenu {"label":"About","url":"/about","kind":"custom"} --><!-- wp:navigation-link {"label":"Team","url":"/team","kind":"custom"} /--><!-- /wp:navigation-submenu --><!-- wp:html --><ul class="other-list"><li>Other</li></ul><!-- /wp:html --><!-- /wp:navigation -->' );

		$result    = array();
		$processor = new WP_HTML_Tag_Processor( $markup );
		$this->assertTrue( $processor->next_tag( 'NAV' ) );
		$result['rows_class'] = (bool) $processor->has_class( 'has-submenu-rows' );
		while ( $processor->next_tag( 'UL' ) ) {
			$has_row_context = '{ "openRow": null }' === $processor->get_attribute( 'data-wp-context' );
			if ( $processor->has_class( 'wp-block-navigation__container' ) ) {
				$result['menu_list'] = $has_row_context;
			} elseif ( $processor->has_class( 'wp-block-navigation__submenu-container' ) ) {
				$result['submenu_list'] = $has_row_context;
			} elseif ( $processor->has_class( 'other-list' ) ) {
				$result['other_list'] = $has_row_context;
			}
		}

		$processor = new WP_HTML_Tag_Processor( $markup );
		$this->assertTrue( $processor->next_tag( array( 'class_name' => 'has-child' ) ) );
		$result['row_id']      = str_contains( (string) $processor->get_attribute( 'data-wp-context' ), '"rowId"' );
		$result['row_watches'] = null !== $processor->get_attribute( 'data-wp-init---submenu-row' ) &&
			null !== $processor->get_attribute( 'data-wp-watch---replaced-row' );

		return $result;
	}

	/**
	 * @covers ::gutenberg_block_core_navigation_add_submenu_row_directives
	 */
	public function test_submenu_rows_add_row_directives_to_menu_lists_only() {
		$this->assertSame(
			array(
				'rows_class'   => true,
				'menu_list'    => true,
				'submenu_list' => true,
				'other_list'   => false,
				'row_id'       => true,
				'row_watches'  => true,
			),
			$this->get_submenu_rows_markup( '{"overlayMenu":"never","submenuDisplay":"row","submenuVisibility":"click"}' )
		);
	}

	/**
	 * @dataProvider data_submenu_rows_not_applied
	 *
	 * @covers ::gutenberg_block_core_navigation_add_submenu_row_directives
	 *
	 * @param string $attributes JSON-encoded Navigation block attributes.
	 */
	public function test_submenu_rows_not_applied( $attributes ) {
		$this->assertSame(
			array(
				'rows_class'   => false,
				'menu_list'    => false,
				'submenu_list' => false,
				'other_list'   => false,
				'row_id'       => false,
				'row_watches'  => false,
			),
			$this->get_submenu_rows_markup( $attributes )
		);
	}

	/**
	 * Data provider for test_submenu_rows_not_applied.
	 *
	 * @return array[]
	 */
	public function data_submenu_rows_not_applied() {
		return array(
			'inline display'               => array( '{"overlayMenu":"never","submenuDisplay":"inline","submenuVisibility":"click"}' ),
			'dropdown display'             => array( '{"overlayMenu":"never","submenuVisibility":"click"}' ),
			'vertical menu'                => array( '{"overlayMenu":"never","submenuDisplay":"row","submenuVisibility":"click","layout":{"type":"flex","orientation":"vertical"}}' ),
			'always visible'               => array( '{"overlayMenu":"never","submenuDisplay":"row","submenuVisibility":"always"}' ),
			'hover visible'                => array( '{"overlayMenu":"never","submenuDisplay":"row","submenuVisibility":"hover"}' ),
			'a viewport turns it vertical' => array( '{"overlayMenu":"never","submenuDisplay":"row","submenuVisibility":"click","style":{"@mobile":{"layout":{"orientation":"vertical"}}}}' ),
		);
	}

	/**
	 * @covers ::gutenberg_block_core_navigation_add_submenu_row_directives
	 */
	public function test_submenu_rows_open_one_row_per_list_and_skip_nested_menus() {
		$open   = '{"submenuOpenedBy":{"click":true,"hover":false,"focus":false},"type":"submenu"}';
		$markup = gutenberg_block_core_navigation_add_submenu_row_directives(
			'<ul class="wp-block-navigation__container">' .
			"<li class=\"has-child first\" data-wp-context='$open'><ul class=\"wp-block-navigation__submenu-container\"><li class=\"has-child inner\" data-wp-context='$open'></li></ul></li>" .
			"<li class=\"has-child second\" data-wp-context='$open'></li>" .
			'</ul>' .
			'<nav class="wp-block-navigation"><ul class="wp-block-navigation__container nested-list">' .
			"<li class=\"has-child nested\" data-wp-context='$open'></li>" .
			'</ul></nav>'
		);

		$processor = new WP_HTML_Tag_Processor( $markup );
		$items     = array();
		while ( $processor->next_tag( 'LI' ) ) {
			$context = json_decode( $processor->get_attribute( 'data-wp-context' ), true );
			$items[] = array(
				'opened_by_click' => $context['submenuOpenedBy']['click'],
				'row_id'          => isset( $context['rowId'] ),
			);
		}
		$this->assertSame(
			array(
				array(
					'opened_by_click' => true,
					'row_id'          => true,
				),
				array(
					'opened_by_click' => true,
					'row_id'          => true,
				),
				array(
					'opened_by_click' => false,
					'row_id'          => true,
				),
				array(
					'opened_by_click' => true,
					'row_id'          => false,
				),
			),
			$items,
			'Only the first row of each list should start open, and a nested menu should keep its items as they are.'
		);

		$processor = new WP_HTML_Tag_Processor( $markup );
		$this->assertTrue( $processor->next_tag( array( 'class_name' => 'nested-list' ) ) );
		$this->assertNull( $processor->get_attribute( 'data-wp-context' ), 'A nested menu list should get no row context.' );
	}

	/**
	 * @covers ::gutenberg_block_core_navigation_add_submenu_row_directives
	 */
	public function test_submenu_rows_of_a_page_list_share_the_level_of_its_menu_list() {
		$open   = '{"submenuOpenedBy":{"click":true,"hover":false,"focus":false},"type":"submenu"}';
		$markup = gutenberg_block_core_navigation_add_submenu_row_directives(
			'<ul class="wp-block-navigation__container">' .
			"<li class=\"has-child link\" data-wp-context='$open'></li>" .
			'<ul class="wp-block-page-list">' .
			"<li class=\"has-child page\" data-wp-context='$open'></li>" .
			'</ul>' .
			'</ul>'
		);

		$processor = new WP_HTML_Tag_Processor( $markup );
		$this->assertTrue( $processor->next_tag( array( 'class_name' => 'wp-block-page-list' ) ) );
		$this->assertNull( $processor->get_attribute( 'data-wp-context' ), 'A Page List in a menu list should share the open row of the menu list.' );
		$this->assertTrue( $processor->next_tag( array( 'class_name' => 'page' ) ) );
		$context = json_decode( $processor->get_attribute( 'data-wp-context' ), true );
		$this->assertArrayHasKey( 'rowId', $context, 'A Page List item should get a row ID.' );
		$this->assertFalse( $context['submenuOpenedBy']['click'], 'Only the first row of a menu level should start open, across the Page List too.' );
	}

	/**
	 * @covers ::gutenberg_block_core_navigation_add_directives_to_submenu
	 */
	public function test_submenu_directives_skip_items_of_nested_menus() {
		$nested_context = '{"submenuOpenedBy":{"click":false,"hover":false,"focus":false},"type":"submenu"}';
		$markup         = gutenberg_block_core_navigation_add_directives_to_submenu(
			new WP_HTML_Tag_Processor( "<ul><li class=\"has-child\" data-wp-interactive=\"core/navigation\" data-wp-context='$nested_context'></li></ul>" ),
			array( 'submenuVisibility' => 'hover' )
		);

		$processor = new WP_HTML_Tag_Processor( $markup );
		$this->assertTrue( $processor->next_tag( 'LI' ) );
		$this->assertSame( $nested_context, $processor->get_attribute( 'data-wp-context' ), 'A nested menu item should keep its own context.' );
		$this->assertNull( $processor->get_attribute( 'data-wp-on--pointerenter' ), 'A nested menu item should get no directives from the outer menu.' );
	}

	/**
	 * Renders a Navigation block with two submenus while viewing a page linked
	 * from the first one, and returns the initial state of each submenu.
	 *
	 * @param string $attributes JSON-encoded Navigation block attributes.
	 * @return array[] For each submenu, whether it starts opened by click, whether
	 *                 it closes when focus leaves it, and the `aria-expanded`
	 *                 value of its toggle.
	 */
	private function get_submenu_states_on_child_page( $attributes ) {
		$page_id = self::factory()->post->create( array( 'post_type' => 'page' ) );
		$this->go_to( get_permalink( $page_id ) );

		$markup = do_blocks(
			'<!-- wp:navigation ' . $attributes . ' -->' .
			'<!-- wp:navigation-submenu {"label":"About","url":"/about","kind":"custom"} --><!-- wp:navigation-link {"label":"Team","id":' . $page_id . ',"type":"page","kind":"post-type","url":"/team"} /--><!-- /wp:navigation-submenu -->' .
			'<!-- wp:navigation-submenu {"label":"Services","url":"/services","kind":"custom"} --><!-- wp:navigation-link {"label":"Design","url":"/design","kind":"custom"} /--><!-- /wp:navigation-submenu -->' .
			'<!-- /wp:navigation -->'
		);

		$states    = array();
		$processor = new WP_HTML_Tag_Processor( $markup );
		while ( $processor->next_tag(
			array(
				'tag_name'   => 'LI',
				'class_name' => 'has-child',
			)
		) ) {
			$context            = json_decode( $processor->get_attribute( 'data-wp-context' ), true );
			$closes_on_focusout = null !== $processor->get_attribute( 'data-wp-on--focusout' );
			$this->assertTrue(
				$processor->next_tag(
					array(
						'tag_name'   => 'BUTTON',
						'class_name' => 'wp-block-navigation-submenu__toggle',
					)
				)
			);
			$states[] = array(
				'opened_by_click'    => $context['submenuOpenedBy']['click'],
				'closes_on_focusout' => $closes_on_focusout,
				'aria_expanded'      => $processor->get_attribute( 'aria-expanded' ),
			);
		}

		return $states;
	}

	/**
	 * @dataProvider data_inline_submenu_attributes
	 *
	 * @covers ::block_core_navigation_add_directives_to_submenu
	 *
	 * @param string $attributes JSON-encoded Navigation block attributes.
	 */
	public function test_inline_submenu_containing_current_page_starts_open( $attributes ) {
		$states = $this->get_submenu_states_on_child_page( $attributes );

		$this->assertSame(
			array(
				array(
					'opened_by_click'    => true,
					'closes_on_focusout' => false,
					'aria_expanded'      => 'true',
				),
				array(
					'opened_by_click'    => false,
					'closes_on_focusout' => false,
					'aria_expanded'      => 'false',
				),
			),
			$states,
			'Only the inline submenu containing the current page should start open, and both should stay open when focus leaves them.'
		);
	}

	/**
	 * @covers ::block_core_navigation_add_directives_to_submenu
	 */
	public function test_dropdown_submenu_containing_current_page_starts_closed() {
		$states = $this->get_submenu_states_on_child_page( '{"overlayMenu":"never","submenuVisibility":"click","layout":{"type":"flex","orientation":"vertical"}}' );

		$this->assertSame(
			array(
				array(
					'opened_by_click'    => false,
					'closes_on_focusout' => true,
					'aria_expanded'      => 'false',
				),
				array(
					'opened_by_click'    => false,
					'closes_on_focusout' => true,
					'aria_expanded'      => 'false',
				),
			),
			$states,
			'Dropdown submenus should start closed.'
		);
	}

	/**
	 * The server state that expands inline submenus is shared by every menu on
	 * the page, so it must leave the menus that are not inline closed.
	 *
	 * @covers ::block_core_navigation_add_directives_to_submenu
	 */
	public function test_dropdown_submenu_stays_closed_after_an_inline_menu_is_rendered() {
		$this->get_submenu_states_on_child_page( '{"overlayMenu":"never","submenuDisplay":"inline","submenuVisibility":"click","layout":{"type":"flex","orientation":"vertical"}}' );
		$states = $this->get_submenu_states_on_child_page( '{"overlayMenu":"never","submenuVisibility":"click","layout":{"type":"flex","orientation":"vertical"}}' );

		$this->assertSame(
			array( 'false', 'false' ),
			wp_list_pluck( $states, 'aria_expanded' ),
			'A dropdown menu rendered after an inline menu should start closed.'
		);
	}

	/**
	 * Only menus with inline submenus register the server state that expands
	 * them, and the others must start closed.
	 *
	 * @dataProvider data_non_inline_submenu_attributes
	 *
	 * @covers ::block_core_navigation_add_directives_to_submenu
	 *
	 * @param string $attributes JSON-encoded Navigation block attributes.
	 */
	public function test_non_inline_submenu_containing_current_page_starts_closed( $attributes ) {
		$states = $this->get_submenu_states_on_child_page( $attributes );

		$this->assertSame(
			array(
				array(
					'opened_by_click'    => false,
					'closes_on_focusout' => true,
					'aria_expanded'      => 'false',
				),
				array(
					'opened_by_click'    => false,
					'closes_on_focusout' => true,
					'aria_expanded'      => 'false',
				),
			),
			$states,
			'Submenus that are not inline should start closed and close when focus leaves them.'
		);
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_inline_submenu_attributes() {
		return array(
			'vertical'   => array( '{"overlayMenu":"never","submenuDisplay":"inline","submenuVisibility":"click","layout":{"type":"flex","orientation":"vertical"}}' ),
			'horizontal' => array( '{"overlayMenu":"never","submenuDisplay":"inline","submenuVisibility":"click"}' ),
		);
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_non_inline_submenu_attributes() {
		return array(
			'horizontal, hover'                            => array( '{"overlayMenu":"never"}' ),
			'horizontal, click'                            => array( '{"overlayMenu":"never","submenuVisibility":"click"}' ),
			'vertical, hover'                              => array( '{"overlayMenu":"never","layout":{"type":"flex","orientation":"vertical"}}' ),
			'inline ignored for hover'                     => array( '{"overlayMenu":"never","submenuDisplay":"inline","layout":{"type":"flex","orientation":"vertical"}}' ),
			'inline ignored when a viewport is horizontal' => array( '{"overlayMenu":"never","submenuDisplay":"inline","submenuVisibility":"click","layout":{"type":"flex","orientation":"vertical"},"style":{"@tablet":{"layout":{"orientation":"horizontal"}}}}' ),
		);
	}

	/**
	 * @covers WP_Theme_JSON_Gutenberg::get_styles_for_block
	 */
	public function test_global_styles_custom_css_targets_only_the_navigation_wrapper() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/navigation' => array(
							'css' => 'border: 1px solid pink;',
						),
					),
				),
			)
		);

		$this->assertStringContainsString(
			':root :where(.wp-block-navigation:not(.wp-block-navigation__container)){border: 1px solid pink;}',
			$theme_json->get_stylesheet( array( 'styles' ) ),
			'Global Styles custom CSS for Navigation must not also target its inner list.'
		);
	}

	/**
	 * Tests that block style variations applied to blocks inside a navigation
	 * menu post are generated on the frontend.
	 *
	 * @ticket 85833
	 *
	 * @covers ::gutenberg_block_core_navigation_filter_block_data
	 */
	public function test_block_style_variation_is_rendered_for_blocks_inside_a_navigation_menu() {
		$this->switch_to_block_theme();
		$original_styles = clone wp_styles();
		register_block_style(
			'core/navigation-link',
			array(
				'name'       => 'pill',
				'style_data' => array(
					'color' => array(
						'text' => '#123456',
					),
				),
			)
		);
		WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();

		try {
			wp_deregister_style( 'block-style-variation-styles' );
			$navigation_id = self::factory()->post->create(
				array(
					'post_type'    => 'wp_navigation',
					'post_status'  => 'publish',
					'post_content' => '<!-- wp:navigation-link {"label":"Home","url":"https://example.org","className":"is-style-pill"} /-->',
				)
			);

			$html       = do_blocks( '<!-- wp:navigation {"overlayMenu":"never","ref":' . $navigation_id . '} /-->' );
			$styles     = wp_styles()->get_data( 'block-style-variation-styles', 'after' );
			$stylesheet = is_array( $styles ) ? implode( '', $styles ) : '';

			$this->assertStringContainsString( 'is-style-pill--', $html );
			$this->assertStringContainsString( 'color: #123456', $stylesheet );
		} finally {
			unregister_block_style( 'core/navigation-link', 'pill' );
			WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
			$GLOBALS['wp_styles'] = $original_styles;
		}
	}

	/**
	 * Tests that referenced submenu variations precede their children's styles.
	 *
	 * @ticket 85833
	 *
	 * @covers ::gutenberg_block_core_navigation_filter_block_data
	 */
	public function test_referenced_navigation_variation_styles_preserve_nested_order() {
		$this->switch_to_block_theme();
		$original_styles = clone wp_styles();
		register_block_style(
			'core/navigation-submenu',
			array(
				'name'       => 'navigation-parent-test',
				'style_data' => array(
					'blocks' => array(
						'core/navigation-link' => array(
							'color' => array(
								'text' => '#ff0000',
							),
						),
					),
				),
			)
		);
		register_block_style(
			'core/navigation-link',
			array(
				'name'       => 'navigation-child-test',
				'style_data' => array(
					'color' => array(
						'text' => '#0000ff',
					),
				),
			)
		);
		WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();

		try {
			wp_deregister_style( 'block-style-variation-styles' );
			$navigation_id = self::factory()->post->create(
				array(
					'post_type'    => 'wp_navigation',
					'post_status'  => 'publish',
					'post_content' => '<!-- wp:navigation-submenu {"label":"Parent","className":"is-style-navigation-parent-test"} --><!-- wp:navigation-link {"label":"Child","url":"https://example.org/child","kind":"custom","className":"is-style-navigation-child-test"} /--><!-- /wp:navigation-submenu -->',
				)
			);
			$html          = do_blocks( '<!-- wp:navigation {"overlayMenu":"never","ref":' . $navigation_id . '} /-->' );
			$styles        = wp_styles()->get_data( 'block-style-variation-styles', 'after' );
			$stylesheet    = is_array( $styles ) ? implode( '', $styles ) : '';
			$parent_rule   = strpos( $stylesheet, 'color: #ff0000' );
			$child_rule    = strpos( $stylesheet, 'color: #0000ff' );

			$this->assertStringContainsString( 'is-style-navigation-parent-test--', $html );
			$this->assertStringContainsString( 'is-style-navigation-child-test--', $html );
			$this->assertNotFalse( $parent_rule );
			$this->assertNotFalse( $child_rule );
			$this->assertLessThan( $child_rule, $parent_rule, 'The child variation must be able to override its parent.' );
		} finally {
			unregister_block_style( 'core/navigation-submenu', 'navigation-parent-test' );
			unregister_block_style( 'core/navigation-link', 'navigation-child-test' );
			WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
			$GLOBALS['wp_styles'] = $original_styles;
		}
	}

	/**
	 * @covers ::gutenberg_render_block_core_navigation
	 */
	public function test_ref_only_loads_navigation_posts() {
		$page_id = self::factory()->post->create(
			array(
				'post_type'    => 'page',
				'post_status'  => 'publish',
				'post_title'   => 'Page as menu',
				'post_content' => '<!-- wp:navigation-link {"label":"Link in a page","url":"https://example.org"} /-->',
			)
		);

		$html = do_blocks( '<!-- wp:navigation {"overlayMenu":"never","ref":' . $page_id . '} /-->' );

		$this->assertStringNotContainsString( 'Link in a page', $html );
		$this->assertStringNotContainsString( 'aria-label="Page as menu"', $html );
	}
}
