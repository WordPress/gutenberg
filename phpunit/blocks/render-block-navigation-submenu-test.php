<?php
/**
 * Tests server side rendering of core/navigation-submenu
 *
 * @package    gutenberg
 * @subpackage block-library
 */

/**
 * Tests for various cases in Navigation Submenu rendering
 */
class Render_Block_Navigation_Submenu_Test extends WP_UnitTestCase {
	private static $category;
	private static $page;
	private static $draft;
	private static $custom_draft;
	private static $custom_post;


	/**
	 * @var array|null
	 */
	private $original_block_supports;

	public static function set_up_before_class() {
		self::$page = self::factory()->post->create_and_get(
			array(
				'post_type'    => 'page',
				'post_status'  => 'publish',
				'post_name'    => 'tabby',
				'post_title'   => 'Tabby cats',
				'post_content' => 'Tabby cat content',
				'post_excerpt' => 'Tabby cat',
			)
		);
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
		// Block visibility adds its CSS rules to the style engine store.
		WP_Style_Engine_CSS_Rules_Store_Gutenberg::remove_all_stores();
		parent::tear_down();
	}

	/**
	 * @group submenu-color-inheritance
	 * @covers ::gutenberg_render_block_core_navigation_submenu
	 */
	public function test_should_apply_preset_colors_inherited_from_parent_block_via_context() {
		$page_id = self::$page->ID;

		$parsed_blocks = parse_blocks(
			'<!-- wp:navigation-submenu {"label":"Submenu Label","type":"page","id":' . $page_id . ',"url":"http://localhost:8888/?page_id=' . $page_id . '","kind":"post-type"} -->
            <!-- wp:navigation-link {"label":"Submenu Item Link Label","type":"page","id":' . $page_id . ',"url":"http://localhost:8888/?page_id=' . $page_id . '","kind":"post-type"} /-->
        <!-- /wp:navigation-submenu -->'
		);

		$this->assertCount( 1, $parsed_blocks, 'Submenu block not parsable.' );

		$block = $parsed_blocks[0];

		// Colors inherited from parent Navigation block.
		$context = array(
			'overlayTextColor'       => 'purple',
			'overlayBackgroundColor' => 'yellow',
		);

		$navigation_submenu_block = new WP_Block( $block, $context );

		$rendered_html = gutenberg_render_block_core_navigation_submenu(
			$navigation_submenu_block->attributes,
			array(),
			$navigation_submenu_block
		);

		$tags = new WP_HTML_Tag_Processor( $rendered_html );
		$tags->next_tag(
			array(
				'tag_name'   => 'ul',
				'class_name' => 'wp-block-navigation__submenu-container',
			)
		);
		$tags->get_attribute( 'class' );

		$this->assertSame(
			'wp-block-navigation__submenu-container has-text-color has-purple-color has-background has-yellow-background-color',
			$tags->get_attribute( 'class' ),
			'Submenu block colors inherited from context not applied correctly'
		);
	}

	/**
	 * @group submenu-color-inheritance
	 * @covers ::gutenberg_render_block_core_navigation_submenu
	 */
	public function test_should_apply_custom_colors_inherited_from_parent_block_via_context() {
		$page_id = self::$page->ID;

		$parsed_blocks = parse_blocks(
			'<!-- wp:navigation-submenu {"label":"Submenu Label","type":"page","id":' . $page_id . ',"url":"http://localhost:8888/?page_id=' . $page_id . '","kind":"post-type"} -->
            <!-- wp:navigation-link {"label":"Submenu Item Link Label","type":"page","id":' . $page_id . ',"url":"http://localhost:8888/?page_id=' . $page_id . '","kind":"post-type"} /-->
        <!-- /wp:navigation-submenu -->'
		);

		$this->assertCount( 1, $parsed_blocks, 'Submenu block not parsable.' );

		$block = $parsed_blocks[0];

		// Colors inherited from parent Navigation block.
		$context = array(
			'customOverlayTextColor'       => '#BCC60A',
			'customOverlayBackgroundColor' => '#E10E0E',
		);

		$navigation_submenu_block = new WP_Block( $block, $context );

		if ( is_wp_version_compatible( '7.0' ) ) {
			$this->assertStringContainsString(
				'<ul style="color:' . $context['customOverlayTextColor'] . ';background-color:' . $context['customOverlayBackgroundColor'] . '" class="wp-block-navigation__submenu-container has-text-color has-background">',
				gutenberg_render_block_core_navigation_submenu(
					$navigation_submenu_block->attributes,
					array(),
					$navigation_submenu_block
				),
				'Submenu block colors inherited from context not applied correctly'
			);
		} else {
			// Block markup for WP 6.9 (semicolon in style attribute)
			// TODO: Remove the second expected markup after WP 6.9 support is dropped and the old markup is no longer generated.
			$this->assertStringContainsString(
				'<ul style="color:' . $context['customOverlayTextColor'] . ';background-color:' . $context['customOverlayBackgroundColor'] . ';" class="wp-block-navigation__submenu-container has-text-color has-background">',
				gutenberg_render_block_core_navigation_submenu(
					$navigation_submenu_block->attributes,
					array(),
					$navigation_submenu_block
				),
				'Submenu block colors inherited from context not applied correctly'
			);
		}
	}

	/**
	 * @group submenu-color-inheritance
	 * @covers ::gutenberg_render_block_core_navigation_submenu
	 */
	public function test_should_apply_mix_of_preset_and_custom_colors_inherited_from_parent_block_via_context() {
		$page_id = self::$page->ID;

		$parsed_blocks = parse_blocks(
			'<!-- wp:navigation-submenu {"label":"Submenu Label","type":"page","id":' . $page_id . ',"url":"http://localhost:8888/?page_id=' . $page_id . '","kind":"post-type"} -->
            <!-- wp:navigation-link {"label":"Submenu Item Link Label","type":"page","id":' . $page_id . ',"url":"http://localhost:8888/?page_id=' . $page_id . '","kind":"post-type"} /-->
        <!-- /wp:navigation-submenu -->'
		);

		$this->assertCount( 1, $parsed_blocks, 'Submenu block not parsable.' );

		$block = $parsed_blocks[0];

		// Colors inherited from parent Navigation block.
		$context = array(
			'overlayTextColor'             => 'purple',
			'customOverlayBackgroundColor' => '#E10E0E',
		);

		$navigation_submenu_block = new WP_Block( $block, $context );

		if ( is_wp_version_compatible( '7.0' ) ) {
			$this->assertStringContainsString(
				'<ul style="background-color:' . $context['customOverlayBackgroundColor'] . '" class="wp-block-navigation__submenu-container has-text-color has-' . $context['overlayTextColor'] . '-color has-background">',
				gutenberg_render_block_core_navigation_submenu(
					$navigation_submenu_block->attributes,
					array(),
					$navigation_submenu_block
				),
				'Submenu block colors inherited from context not applied correctly'
			);
		} else {
			// Block markup for WP 6.9 (semicolon in style attribute)
			// TODO: Remove the second expected markup after WP 6.9 support is dropped and the old markup is no longer generated.
			$this->assertStringContainsString(
				'<ul style="background-color:' . $context['customOverlayBackgroundColor'] . ';" class="wp-block-navigation__submenu-container has-text-color has-' . $context['overlayTextColor'] . '-color has-background">',
				gutenberg_render_block_core_navigation_submenu(
					$navigation_submenu_block->attributes,
					array(),
					$navigation_submenu_block
				),
				'Submenu block colors inherited from context not applied correctly'
			);
		}
	}

	/**
	 * @group submenu-color-inheritance
	 * @covers ::gutenberg_render_block_core_navigation_submenu
	 */
	public function test_should_not_apply_custom_colors_if_missing_from_context() {
		$page_id = self::$page->ID;

		$parsed_blocks = parse_blocks(
			'<!-- wp:navigation-submenu {"label":"Submenu Label","type":"page","id":' . $page_id . ',"url":"http://localhost:8888/?page_id=' . $page_id . '","kind":"post-type"} -->
            <!-- wp:navigation-link {"label":"Submenu Item Link Label","type":"page","id":' . $page_id . ',"url":"http://localhost:8888/?page_id=' . $page_id . '","kind":"post-type"} /-->
        <!-- /wp:navigation-submenu -->'
		);

		$this->assertCount( 1, $parsed_blocks, 'Submenu block not parsable.' );

		$block = $parsed_blocks[0];

		// Intentionally empty - no colors.
		$context = array();

		$navigation_submenu_block = new WP_Block( $block, $context );

		$actual = gutenberg_render_block_core_navigation_submenu(
			$navigation_submenu_block->attributes,
			array(),
			$navigation_submenu_block
		);

		$this->assertStringContainsString(
			'<ul class="wp-block-navigation__submenu-container">',
			$actual,
			'Submenu block should not apply colors if missing from context'
		);
	}

	/**
	 * Test backward compatibility for blocks saved with legacy openSubmenusOnClick attribute.
	 *
	 * This test verifies that navigation blocks saved with the old openSubmenusOnClick: true
	 * attribute still render correctly with the "open-on-click" class, even though
	 * openSubmenusOnClick was removed from the context pipeline.
	 *
	 * @group submenu-backward-compatibility
	 * @covers ::gutenberg_render_block_core_navigation_submenu
	 */
	public function test_should_apply_open_on_click_for_legacy_openSubmenusOnClick_attribute() {
		$page_id = self::$page->ID;

		// Test the full rendering pipeline with a Navigation block containing a submenu.
		// The Navigation block has the legacy openSubmenusOnClick: true attribute.
		// This tests that the context is correctly passed from parent to child.
		$markup = '<!-- wp:navigation {"openSubmenusOnClick":true,"overlayMenu":"never"} -->
<!-- wp:navigation-submenu {"label":"Submenu Label","type":"page","id":' . $page_id . ',"url":"http://localhost:8888/?page_id=' . $page_id . '","kind":"post-type"} -->
<!-- wp:navigation-link {"label":"Submenu Item","type":"page","id":' . $page_id . ',"url":"http://localhost:8888/?page_id=' . $page_id . '","kind":"post-type"} /-->
<!-- /wp:navigation-submenu -->
<!-- /wp:navigation -->';

		$rendered_html = do_blocks( $markup );

		// The submenu should have the "open-on-click" class for backward compatibility.
		$this->assertStringContainsString(
			'open-on-click',
			$rendered_html,
			'Submenu should apply "open-on-click" class for blocks saved with legacy openSubmenusOnClick: true attribute'
		);

		// It should NOT have the hover-click class.
		$this->assertStringNotContainsString(
			'open-on-hover-click',
			$rendered_html,
			'Submenu should not have "open-on-hover-click" class when legacy openSubmenusOnClick was true'
		);
	}

	/**
	 * Click submenus with a URL render a link and an icon toggle.
	 *
	 * @covers ::gutenberg_render_block_core_navigation_submenu
	 */
	public function test_should_render_parent_link_and_icon_toggle_when_open_on_click_with_url() {
		$page_id = self::$page->ID;
		$url     = 'http://localhost:8888/?page_id=' . $page_id;

		$parsed_blocks = parse_blocks(
			'<!-- wp:navigation-submenu {"label":"Submenu Label","type":"page","id":' . $page_id . ',"url":"' . $url . '","kind":"post-type"} -->
            <!-- wp:navigation-link {"label":"Submenu Item Link Label","type":"page","id":' . $page_id . ',"url":"' . $url . '","kind":"post-type"} /-->
        <!-- /wp:navigation-submenu -->'
		);

		$navigation_submenu_block = new WP_Block(
			$parsed_blocks[0],
			array(
				'submenuVisibility' => 'click',
				'showSubmenuIcon'   => true,
			)
		);

		$tags = new WP_HTML_Tag_Processor(
			gutenberg_render_block_core_navigation_submenu(
				$navigation_submenu_block->attributes,
				array(),
				$navigation_submenu_block
			)
		);

		$this->assertTrue( $tags->next_tag( 'li' ), 'Submenu should render a list item.' );
		$this->assertTrue( $tags->has_class( 'open-on-click' ), 'Submenu should have the "open-on-click" class.' );

		$this->assertTrue(
			$tags->next_tag(
				array(
					'tag_name'   => 'a',
					'class_name' => 'wp-block-navigation-item__content',
				)
			),
			'Parent item should render as a link.'
		);
		$this->assertSame( $url, $tags->get_attribute( 'href' ), 'Parent link should point to the submenu URL.' );

		$this->assertTrue(
			$tags->next_tag(
				array(
					'tag_name'   => 'button',
					'class_name' => 'wp-block-navigation-submenu__toggle',
				)
			),
			'Submenu should render a toggle button.'
		);
		$this->assertTrue( $tags->has_class( 'wp-block-navigation__submenu-icon' ), 'Toggle button should be the submenu icon.' );
		$this->assertFalse( $tags->has_class( 'wp-block-navigation-item__content' ), 'Toggle button should not be the parent item.' );
	}

	/**
	 * Click submenus without a URL render the whole item as the toggle.
	 *
	 * @covers ::gutenberg_render_block_core_navigation_submenu
	 */
	public function test_should_render_parent_as_toggle_when_open_on_click_without_url() {
		$parsed_blocks = parse_blocks(
			'<!-- wp:navigation-submenu {"label":"Submenu Label"} -->
            <!-- wp:navigation-link {"label":"Submenu Item Link Label","url":"http://localhost:8888/"} /-->
        <!-- /wp:navigation-submenu -->'
		);

		$navigation_submenu_block = new WP_Block(
			$parsed_blocks[0],
			array(
				'submenuVisibility' => 'click',
				'showSubmenuIcon'   => true,
			)
		);

		$tags = new WP_HTML_Tag_Processor(
			gutenberg_render_block_core_navigation_submenu(
				$navigation_submenu_block->attributes,
				array(),
				$navigation_submenu_block
			)
		);

		$this->assertTrue(
			$tags->next_tag( array( 'class_name' => 'wp-block-navigation-item__content' ) ),
			'Submenu should render the parent item.'
		);
		$this->assertSame( 'BUTTON', $tags->get_tag(), 'Parent item should render as a button without a URL.' );
		$this->assertTrue( $tags->has_class( 'wp-block-navigation-submenu__toggle' ), 'Parent item should be the submenu toggle.' );
	}

	/**
	 * @covers ::gutenberg_render_block_core_navigation_submenu
	 */
	public function test_should_apply_shadow_to_the_submenu_container() {
		$page_id = self::$page->ID;

		$parsed_blocks = parse_blocks(
			'<!-- wp:navigation-submenu {"label":"Submenu Label","type":"page","id":' . $page_id . ',"url":"http://localhost:8888/?page_id=' . $page_id . '","kind":"post-type","style":{"shadow":"var:preset|shadow|natural"}} -->
            <!-- wp:navigation-link {"label":"Submenu Item Link Label","type":"page","id":' . $page_id . ',"url":"http://localhost:8888/?page_id=' . $page_id . '","kind":"post-type"} /-->
        <!-- /wp:navigation-submenu -->'
		);

		$navigation_submenu_block = new WP_Block( $parsed_blocks[0], array( 'overlayTextColor' => 'purple' ) );

		$tags = new WP_HTML_Tag_Processor(
			gutenberg_render_block_core_navigation_submenu(
				$navigation_submenu_block->attributes,
				array(),
				$navigation_submenu_block
			)
		);
		$this->assertTrue(
			$tags->next_tag(
				array(
					'tag_name'   => 'ul',
					'class_name' => 'wp-block-navigation__submenu-container',
				)
			)
		);
		$this->assertSame( 'box-shadow:var(--wp--preset--shadow--natural)', $tags->get_attribute( 'style' ) );
	}

	/**
	 * Test that Login/out is wrapped in a list item, so the submenu stays a
	 * valid list, while a Navigation Link keeps its own list item.
	 *
	 * @covers ::gutenberg_render_block_core_navigation_submenu
	 */
	public function test_should_wrap_loginout_in_a_list_item() {
		$html = do_blocks(
			'<!-- wp:navigation-submenu {"label":"Submenu"} -->
			<!-- wp:navigation-link {"label":"Link","url":"https://example.com"} /-->
			<!-- wp:loginout /-->
			<!-- /wp:navigation-submenu -->'
		);

		$tags = new WP_HTML_Tag_Processor( $html );
		$tags->next_tag( array( 'class_name' => 'wp-block-navigation__submenu-container' ) );

		$tags->next_tag();
		$this->assertTrue( $tags->has_class( 'wp-block-navigation-link' ), 'The Navigation Link should not be wrapped in another list item.' );

		$tags->next_tag( 'li' );
		$this->assertSame( 'wp-block-navigation-item', $tags->get_attribute( 'class' ), 'Login/out should be wrapped in a list item.' );

		$tags->next_tag();
		$this->assertTrue( $tags->has_class( 'wp-block-loginout' ), 'The list item should contain the Login/out block.' );
	}

	/**
	 * Test that blocks added to the `block_core_navigation_listable_blocks`
	 * filter are wrapped in a list item inside a submenu too.
	 *
	 * @covers ::gutenberg_render_block_core_navigation_submenu
	 */
	public function test_should_wrap_blocks_added_through_the_listable_blocks_filter() {
		add_filter(
			'block_core_navigation_listable_blocks',
			static function ( $blocks ) {
				$blocks[] = 'core/paragraph';
				return $blocks;
			}
		);

		$html = do_blocks(
			'<!-- wp:navigation-submenu {"label":"Submenu"} -->
			<!-- wp:paragraph --><p>Hello</p><!-- /wp:paragraph -->
			<!-- /wp:navigation-submenu -->'
		);

		$tags = new WP_HTML_Tag_Processor( $html );
		$tags->next_tag( array( 'class_name' => 'wp-block-navigation__submenu-container' ) );

		$tags->next_tag();
		$this->assertSame( 'wp-block-navigation-item', $tags->get_attribute( 'class' ), 'The paragraph should be wrapped in a list item.' );

		$tags->next_tag();
		$this->assertSame( 'P', $tags->get_tag(), 'The list item should contain the paragraph.' );
	}

	/**
	 * Test that a block hidden on a viewport hides its list item too, so it
	 * doesn't leave an empty list item in the submenu.
	 *
	 * @covers ::gutenberg_render_block_core_navigation_submenu
	 */
	public function test_should_add_block_visibility_classes_to_the_list_item() {
		$html = do_blocks(
			'<!-- wp:navigation-submenu {"label":"Submenu"} -->
			<!-- wp:loginout {"metadata":{"blockVisibility":{"viewport":{"mobile":false}}}} /-->
			<!-- /wp:navigation-submenu -->'
		);

		$tags = new WP_HTML_Tag_Processor( $html );
		$tags->next_tag( array( 'class_name' => 'wp-block-navigation__submenu-container' ) );

		$tags->next_tag();
		$this->assertSame( 'wp-block-navigation-item wp-block-hidden-mobile', $tags->get_attribute( 'class' ), 'The list item should be hidden on mobile, like the block.' );
	}
}
