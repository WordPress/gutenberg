<?php
/**
 * Categories block rendering tests.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests for the Categories block.
 *
 * @group blocks
 */
class Tests_Blocks_Render_Categories extends WP_UnitTestCase {

	/**
	 * @covers ::gutenberg_render_block_core_categories
	 */
	public function test_invalid_taxonomy_returns_empty_string() {
		$attributes = array(
			'taxonomy' => 'nonexistent-taxonomy',
		);
		$block      = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => $attributes,
			)
		);

		$output = $block->render();

		$this->assertSame( '', $output );
	}

	/**
	 * @covers ::gutenberg_render_block_core_categories
	 */
	public function test_valid_taxonomy_renders_list_markup() {
		$category_id = self::factory()->category->create(
			array(
				'name' => 'Categories block test term',
				'slug' => 'categories-block-test-term',
			)
		);

		self::factory()->post->create(
			array(
				'post_status'   => 'publish',
				'post_category' => array( $category_id ),
			)
		);

		$block = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => array(
					'taxonomy'          => 'category',
					'displayAsDropdown' => false,
				),
			)
		);

		$output = $block->render();

		$this->assertStringContainsString( 'wp-block-categories-list', $output );
		$this->assertStringContainsString( 'Categories block test term', $output );
	}

	/**
	 * @covers ::gutenberg_render_block_core_categories
	 *
	 * @dataProvider data_nav_tag_name
	 *
	 * @param bool   $display_as_dropdown Whether the terms are shown in a dropdown.
	 * @param string $block_tag           The tag of the block inside the `<nav>` element.
	 */
	public function test_block_is_wrapped_in_a_labelled_nav_by_default( $display_as_dropdown, $block_tag ) {
		$category_id = self::factory()->category->create();
		self::factory()->post->create( array( 'post_category' => array( $category_id ) ) );

		$block = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => array( 'displayAsDropdown' => $display_as_dropdown ),
			)
		);

		$processor = new WP_HTML_Tag_Processor( $block->render() );

		$this->assertTrue( $processor->next_tag() );
		$this->assertSame( 'NAV', $processor->get_tag() );
		$this->assertSame( 'Categories', $processor->get_attribute( 'aria-label' ) );
		$this->assertTrue( $processor->has_class( 'wp-block-categories__nav' ) );
		$this->assertFalse( $processor->has_class( 'wp-block-categories' ) );
		$this->assertTrue( $processor->next_tag() );
		$this->assertSame( $block_tag, $processor->get_tag() );
		$this->assertTrue( $processor->has_class( 'wp-block-categories' ) );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_nav_tag_name() {
		return array(
			'list'     => array( false, 'UL' ),
			'dropdown' => array( true, 'DIV' ),
		);
	}

	/**
	 * @covers ::gutenberg_block_core_shared_wrap_in_nav
	 */
	public function test_nav_takes_only_what_positions_the_block() {
		$category_id = self::factory()->category->create();
		self::factory()->post->create( array( 'post_category' => array( $category_id ) ) );

		$processor = new WP_HTML_Tag_Processor(
			do_blocks(
				get_comment_delimited_block_content(
					'core/categories',
					array(
						'tagName'  => 'nav',
						'align'    => 'wide',
						'metadata' => array( 'blockVisibility' => array( 'viewport' => array( 'mobile' => false ) ) ),
						'style'    => array(
							'background' => array( 'gradient' => 'linear-gradient(90deg,#000,#fff)' ),
							'css'        => 'padding: 10px;',
							'spacing'    => array(
								'margin' => array(
									'top'  => '10px',
									'left' => '20px',
								),
							),
							'@mobile'    => array( 'spacing' => array( 'padding' => array( 'left' => '40px' ) ) ),
						),
					),
					''
				)
			)
		);

		$this->assertTrue( $processor->next_tag( 'nav' ) );
		$this->assertSame( 'wp-block-categories__nav alignwide wp-block-hidden-mobile', $processor->get_attribute( 'class' ) );
		$this->assertSame( 'margin-top:10px;margin-left:20px;', $processor->get_attribute( 'style' ) );

		$this->assertTrue( $processor->next_tag( 'ul' ) );
		$this->assertTrue( $processor->has_class( 'has-background' ) );
		$this->assertTrue( $processor->has_class( 'has-custom-css' ) );
		$this->assertFalse( $processor->has_class( 'alignwide' ) );
		$this->assertFalse( $processor->has_class( 'wp-block-hidden-mobile' ) );
		$this->assertStringContainsString( 'margin-top:0;', $processor->get_attribute( 'style' ) );
		$this->assertStringContainsString( 'margin-left:0;', $processor->get_attribute( 'style' ) );
		$this->assertStringContainsString( 'linear-gradient', $processor->get_attribute( 'style' ) );
	}

	/**
	 * @covers ::gutenberg_block_core_shared_move_viewport_margins_to_nav
	 */
	public function test_margins_for_a_screen_size_replace_the_default_ones_on_the_nav() {
		$category_id = self::factory()->category->create();
		self::factory()->post->create( array( 'post_category' => array( $category_id ) ) );
		WP_Style_Engine_CSS_Rules_Store_Gutenberg::remove_all_stores();

		$processor = new WP_HTML_Tag_Processor(
			do_blocks(
				get_comment_delimited_block_content(
					'core/categories',
					array(
						'tagName' => 'nav',
						'style'   => array(
							'spacing' => array( 'margin' => array( 'left' => '20px' ) ),
							'@mobile' => array( 'spacing' => array( 'margin' => array( 'left' => '40px' ) ) ),
						),
					),
					''
				)
			)
		);

		$this->assertTrue( $processor->next_tag( 'nav' ) );
		$this->assertSame( 'margin-left:20px;', $processor->get_attribute( 'style' ) );
		$this->assertSame( 1, preg_match( '/wp-block-categories__nav-[a-f0-9]{8}/', $processor->get_attribute( 'class' ), $matches ) );

		$stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );
		$this->assertStringContainsString( ".{$matches[0]}{margin-left:40px !important;}", $stylesheet );
		$this->assertStringContainsString( "nav.{$matches[0]} > *{margin-left:0 !important;}", $stylesheet );
	}

	/**
	 * @covers ::gutenberg_block_core_shared_wrap_in_nav
	 */
	public function test_center_alignment_applies_to_the_nav_and_the_block() {
		$category_id = self::factory()->category->create();
		self::factory()->post->create( array( 'post_category' => array( $category_id ) ) );

		$processor = new WP_HTML_Tag_Processor( do_blocks( '<!-- wp:categories {"tagName":"nav","align":"center"} /-->' ) );

		$this->assertTrue( $processor->next_tag( 'nav' ) );
		$this->assertTrue( $processor->has_class( 'aligncenter' ) );
		$this->assertTrue( $processor->next_tag( 'ul' ) );
		$this->assertTrue( $processor->has_class( 'aligncenter' ) );
	}

	/**
	 * @covers ::gutenberg_block_core_shared_wrap_in_nav
	 */
	public function test_nav_is_added_only_once() {
		$category_id = self::factory()->category->create();
		self::factory()->post->create( array( 'post_category' => array( $category_id ) ) );
		$block = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => array( 'tagName' => 'nav' ),
			)
		);

		$output = $block->render();

		$this->assertSame( $output, gutenberg_block_core_shared_wrap_in_nav( $output, $block->parsed_block, $block ) );
	}

	/**
	 * @covers ::gutenberg_block_core_shared_wrap_in_nav
	 *
	 * @dataProvider data_nav_tag_name
	 *
	 * @param bool $display_as_dropdown Whether the terms are shown in a dropdown.
	 */
	public function test_nav_is_left_out_when_there_are_no_terms( $display_as_dropdown ) {
		$block = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => array(
					'displayAsDropdown' => $display_as_dropdown,
					'tagName'           => 'nav',
				),
			)
		);

		$output = $block->render();

		$this->assertStringContainsString( 'wp-block-categories', $output );
		$this->assertStringNotContainsString( '<nav', $output );
	}

	/**
	 * A Navigation block's overlay can hold any block, and is inside its `<nav>`.
	 *
	 * @covers ::gutenberg_block_core_shared_wrap_in_nav
	 *
	 * @dataProvider data_link_list_blocks
	 *
	 * @param string $block_name The name of the block.
	 * @param string $class_name The class of the block's own element.
	 */
	public function test_nav_is_left_out_in_a_navigation_overlay( $block_name, $class_name ) {
		$this->create_content_to_link_to();
		$block = get_comment_delimited_block_content( $block_name, array( 'tagName' => 'nav' ), '' );
		$this->create_template_part( 'test-navigation-overlay', '<!-- wp:group --><div class="wp-block-group">' . $block . '</div><!-- /wp:group -->' );

		$output = do_blocks( '<!-- wp:navigation {"overlay":"test-navigation-overlay"} --><!-- wp:navigation-link {"label":"Home","url":"/"} /--><!-- /wp:navigation -->' );

		$this->assertStringContainsString( $class_name, $output );
		$this->assertSame( 1, substr_count( $output, '<nav' ) );
	}

	/**
	 * Patterns and template parts don't pass on the context of the Navigation block.
	 *
	 * @covers ::gutenberg_block_core_shared_remove_nested_nav_landmarks
	 *
	 * @dataProvider data_link_list_blocks
	 *
	 * @param string $block_name The name of the block.
	 * @param string $class_name The class of the block's own element.
	 */
	public function test_nav_is_no_landmark_in_a_pattern_or_template_part_in_a_navigation_overlay( $block_name, $class_name ) {
		$this->create_content_to_link_to();
		$block = get_comment_delimited_block_content( $block_name, array( 'tagName' => 'nav' ), '' );
		register_block_pattern(
			'test/link-list',
			array(
				'title'   => 'Link list',
				'content' => $block,
			)
		);
		$this->create_template_part( 'test-link-list', $block );
		$this->create_template_part( 'test-navigation-overlay', '<!-- wp:pattern {"slug":"test/link-list"} /--><!-- wp:template-part {"slug":"test-link-list"} /-->' );

		$output = do_blocks( '<!-- wp:navigation {"overlay":"test-navigation-overlay"} --><!-- wp:navigation-link {"label":"Home","url":"/"} /--><!-- /wp:navigation -->' . $block );
		unregister_block_pattern( 'test/link-list' );

		$roles     = array();
		$labels    = array();
		$processor = new WP_HTML_Tag_Processor( $output );
		while ( $processor->next_tag(
			array(
				'tag_name'   => 'NAV',
				'class_name' => $class_name . '__nav',
			)
		) ) {
			$roles[]  = $processor->get_attribute( 'role' );
			$labels[] = null !== $processor->get_attribute( 'aria-label' );
		}

		// The last one is outside the Navigation block.
		$this->assertSame( array( 'presentation', 'presentation', null ), $roles );
		$this->assertSame( array( false, false, true ), $labels );
	}

	/**
	 * Creates a term and a page, so that every block has something to link to.
	 */
	private function create_content_to_link_to() {
		$category_id = self::factory()->category->create();
		self::factory()->post->create(
			array(
				'post_category' => array( $category_id ),
				'tags_input'    => array( 'Navigation overlay test term' ),
			)
		);
		self::factory()->post->create( array( 'post_type' => 'page' ) );
	}

	/**
	 * Creates a template part for the current theme.
	 *
	 * @param string $slug    The slug of the template part.
	 * @param string $content The blocks in the template part.
	 */
	private function create_template_part( $slug, $content ) {
		$template_part_id = self::factory()->post->create(
			array(
				'post_type'    => 'wp_template_part',
				'post_name'    => $slug,
				'post_content' => $content,
			)
		);
		wp_set_object_terms( $template_part_id, get_stylesheet(), 'wp_theme' );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_link_list_blocks() {
		return array(
			'Terms List' => array( 'core/categories', 'wp-block-categories' ),
			'Tag Cloud'  => array( 'core/tag-cloud', 'wp-block-tag-cloud' ),
			'Page List'  => array( 'core/page-list', 'wp-block-page-list' ),
		);
	}

	/**
	 * @covers ::gutenberg_render_block_core_categories
	 */
	public function test_unsupported_tag_name_keeps_the_list_wrapper() {
		$block = new WP_Block(
			array(
				'blockName' => 'core/categories',
				'attrs'     => array( 'tagName' => 'script' ),
			)
		);

		$processor = new WP_HTML_Tag_Processor( $block->render() );

		$this->assertTrue( $processor->next_tag() );
		$this->assertSame( 'UL', $processor->get_tag() );
		$this->assertNull( $processor->get_attribute( 'aria-label' ) );
	}
}
