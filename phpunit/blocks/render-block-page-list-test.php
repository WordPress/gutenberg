<?php
/**
 * Tests server side rendering of core/page-list
 *
 * @package    gutenberg
 * @subpackage block-library
 */

/**
 * Tests that the Navigation block's overlay colors are rendered on the submenu
 * container, the same way the Navigation Submenu block renders them.
 */
class Render_Block_Page_List_Test extends WP_UnitTestCase {

	/**
	 * Overlay colors in the shape block_core_page_list_build_css_colors() returns.
	 *
	 * @var array
	 */
	private static $overlay_colors = array(
		'css_classes'           => array(),
		'inline_styles'         => '',
		'overlay_css_classes'   => array( 'has-text-color', 'has-background' ),
		'overlay_inline_styles' => 'color: #ffffff;background-color: #00aa44;',
	);

	/**
	 * A parent page with one child, in the shape block_core_page_list_nest_pages() returns.
	 *
	 * @return array
	 */
	private function get_nested_pages() {
		return array(
			array(
				'page_id'   => 1,
				'title'     => 'Parent Page',
				'link'      => 'https://example.com/parent-page/',
				'is_active' => false,
				'children'  => array(
					array(
						'page_id'   => 2,
						'title'     => 'First Child Page',
						'link'      => 'https://example.com/first-child-page/',
						'is_active' => false,
					),
					array(
						'page_id'   => 3,
						'title'     => 'Second Child Page',
						'link'      => 'https://example.com/second-child-page/',
						'is_active' => false,
					),
				),
			),
		);
	}

	/**
	 * @covers ::gutenberg_block_core_page_list_render_nested_page_list
	 */
	public function test_should_render_overlay_colors_on_the_submenu_container() {
		$markup = gutenberg_block_core_page_list_render_nested_page_list(
			'hover',
			true,
			true,
			$this->get_nested_pages(),
			false,
			array(),
			self::$overlay_colors
		);

		$this->assertStringContainsString(
			'<ul class="wp-block-navigation__submenu-container has-text-color has-background" style="color: #ffffff;background-color: #00aa44;">',
			$markup,
			'The submenu container should carry the overlay color classes and inline styles.'
		);
	}

	/**
	 * The items inherit color from the container, so repeating the colors on each
	 * one is what made the Page List fallback differ from a custom menu.
	 *
	 * @covers ::gutenberg_block_core_page_list_render_nested_page_list
	 */
	public function test_should_not_render_overlay_colors_on_the_submenu_items() {
		$markup = gutenberg_block_core_page_list_render_nested_page_list(
			'hover',
			true,
			true,
			$this->get_nested_pages(),
			false,
			array(),
			self::$overlay_colors
		);

		$this->assertStringContainsString(
			'<li class="wp-block-pages-list__item wp-block-navigation-item open-on-hover-click">',
			$markup,
			'A submenu item should render without the overlay color classes or inline styles.'
		);
		$this->assertSame(
			1,
			substr_count( $markup, 'has-background' ),
			'The overlay background class should be rendered once, on the container, not once per item.'
		);
		$this->assertSame(
			1,
			substr_count( $markup, 'background-color: #00aa44;' ),
			'The overlay inline styles should be rendered once, on the container, not once per item.'
		);
	}

	/**
	 * @covers ::gutenberg_block_core_page_list_render_nested_page_list
	 */
	public function test_should_render_a_plain_submenu_container_without_overlay_colors() {
		$markup = gutenberg_block_core_page_list_render_nested_page_list(
			'hover',
			true,
			true,
			$this->get_nested_pages(),
			false,
			array(),
			array(
				'css_classes'           => array(),
				'inline_styles'         => '',
				'overlay_css_classes'   => array(),
				'overlay_inline_styles' => '',
			)
		);

		$this->assertStringContainsString(
			'<ul class="wp-block-navigation__submenu-container">',
			$markup,
			'The submenu container should carry no color classes when no overlay colors are set.'
		);
		$this->assertStringNotContainsString(
			'has-background',
			$markup,
			'No color classes should be rendered when no overlay colors are set.'
		);
	}

	/**
	 * A Page List nested inside a Navigation Submenu renders with $is_nested true,
	 * where every level is a submenu.
	 *
	 * @covers ::gutenberg_block_core_page_list_render_nested_page_list
	 */
	public function test_should_render_overlay_colors_on_nested_submenu_containers() {
		$markup = gutenberg_block_core_page_list_render_nested_page_list(
			'hover',
			true,
			true,
			$this->get_nested_pages(),
			true,
			array(),
			self::$overlay_colors
		);

		$this->assertStringContainsString(
			'<ul class="wp-block-navigation__submenu-container has-text-color has-background" style="color: #ffffff;background-color: #00aa44;">',
			$markup,
			'A nested submenu container should carry the overlay colors too.'
		);
		$this->assertSame(
			1,
			substr_count( $markup, 'has-background' ),
			'A nested submenu item should not repeat the overlay color classes.'
		);
	}

	/**
	 * Page titles go through the_title, as they do in wp_list_pages() and in the
	 * editor, which shows each page's rendered title. Markup a filter adds is kept
	 * in the link and the submenu button, and stripped from the aria-label.
	 *
	 * @covers ::gutenberg_render_block_core_page_list
	 */
	public function test_should_apply_the_title_filter_to_page_titles() {
		$parent_id = self::factory()->post->create(
			array(
				'post_type'  => 'page',
				'post_title' => 'About',
			)
		);
		$child_id  = self::factory()->post->create(
			array(
				'post_type'   => 'page',
				'post_title'  => 'Team',
				'post_parent' => $parent_id,
			)
		);
		add_filter(
			'the_title',
			static function ( $title, $post_id ) {
				return "<em>$post_id</em> $title";
			},
			10,
			2
		);

		$list = do_blocks( '<!-- wp:page-list /-->' );

		$this->assertStringContainsString( "><em>$parent_id</em> About</a>", $list, 'A top-level page link should show the filtered title.' );
		$this->assertStringContainsString( "><em>$child_id</em> Team</a>", $list, 'A child page link should show the filtered title.' );

		$in_navigation = new WP_Block(
			parse_blocks( '<!-- wp:page-list /-->' )[0],
			array(
				'showSubmenuIcon'   => true,
				'submenuVisibility' => 'click',
			)
		);
		$menu          = $in_navigation->render();

		$this->assertStringContainsString( "aria-expanded=\"false\"><em>$parent_id</em> About</button>", $menu, 'The submenu button should show the filtered title.' );
		$this->assertStringContainsString( "aria-label=\"$parent_id About submenu\"", $menu, 'The submenu aria-label should use the filtered title without markup.' );
	}
}
