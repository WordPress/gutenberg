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
	 * Renders a Page List block for the current query.
	 *
	 * @return string The block markup.
	 */
	private function render_page_list() {
		$block = new WP_Block( array( 'blockName' => 'core/page-list' ) );

		return gutenberg_render_block_core_page_list( array(), '', $block );
	}

	/**
	 * @covers ::gutenberg_render_block_core_page_list
	 */
	public function test_should_mark_the_queried_page_as_current() {
		$page_id = self::factory()->post->create( array( 'post_type' => 'page' ) );
		$this->go_to( get_permalink( $page_id ) );

		$markup = $this->render_page_list();

		$this->assertStringContainsString( 'aria-current="page"', $markup, 'The link to the queried page should be marked as current.' );
		$this->assertStringContainsString( 'current-menu-item', $markup, 'The item of the queried page should be marked as current.' );
	}

	/**
	 * Terms and users have their own IDs, which can match the ID of a page.
	 *
	 * @dataProvider data_archives
	 *
	 * @covers ::gutenberg_render_block_core_page_list
	 *
	 * @param string $type Type of the archive, 'category' or 'author'.
	 */
	public function test_should_not_mark_a_page_with_the_id_of_the_queried_archive_as_current( $type ) {
		$page_id = self::factory()->post->create( array( 'post_type' => 'page' ) );

		if ( 'category' === $type ) {
			$link = get_category_link( self::factory()->category->create() );
		} else {
			$user_id = self::factory()->user->create();
			$link    = get_author_posts_url( $user_id );
			self::factory()->post->create( array( 'post_author' => $user_id ) );
		}

		$this->go_to( $link );
		$this->assertNotInstanceOf( WP_Post::class, get_queried_object(), 'The archive should be queried.' );

		// Give the queried term or user the ID of the page.
		$GLOBALS['wp_query']->queried_object_id = $page_id;
		$this->assertSame( $page_id, get_queried_object_id(), 'The archive should have the ID of the page.' );

		$markup = $this->render_page_list();

		$this->assertStringContainsString( 'wp-block-pages-list__item', $markup, 'The page should be listed.' );
		$this->assertStringNotContainsString( 'aria-current', $markup, 'No link should be marked as current.' );
		$this->assertStringNotContainsString( 'current-menu-item', $markup, 'No item should be marked as current.' );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_archives() {
		return array(
			'category archive' => array( 'category' ),
			'author archive'   => array( 'author' ),
		);
	}
}
