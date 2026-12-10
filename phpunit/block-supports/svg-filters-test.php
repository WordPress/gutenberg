<?php
/**
 * Tests for the SVG filters block support.
 *
 * @package gutenberg
 *
 * @covers ::gutenberg_render_svg_filters_support
 */
class WP_Block_Supports_SVG_Filters_Test extends WP_UnitTestCase {

	public function set_up() {
		parent::set_up();
		WP_Style_Engine_CSS_Rules_Store_Gutenberg::remove_all_stores();
		register_block_svg_filter(
			'test/blur',
			array(
				'label'      => 'Blur',
				'primitives' => '<feGaussianBlur stdDeviation="4" />',
			)
		);
		register_block_svg_filter(
			'test/grain',
			array(
				'label'      => 'Grain',
				'primitives' => '<feTurbulence baseFrequency="0.7" />',
			)
		);
	}

	public function tear_down() {
		unregister_block_svg_filter( 'test/blur' );
		unregister_block_svg_filter( 'test/grain' );
		WP_Style_Engine_CSS_Rules_Store_Gutenberg::remove_all_stores();
		parent::tear_down();
	}

	/**
	 * Renders an Image block with Duotone, then the SVG filters support.
	 *
	 * @param array $style The block's style attribute.
	 * @return string The rendered block.
	 */
	private function render_image( $style ) {
		$block         = array(
			'blockName' => 'core/image',
			'attrs'     => array( 'style' => $style ),
		);
		$wp_block      = new WP_Block( $block );
		$block_content = '<figure class="wp-block-image size-full"><img src="/my-image.jpg" /></figure>';
		$block_content = WP_Duotone_Gutenberg::render_duotone_support( $block_content, $block, $wp_block );
		return gutenberg_render_svg_filters_support( $block_content, $block, $wp_block );
	}

	/**
	 * Returns the filter list of the rendered blocks.
	 *
	 * @return string The `filter` declaration.
	 */
	private function get_filter_declaration() {
		$stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );
		preg_match( '/\.(wp-svg-filters-\d+)\.\1\.wp-block-image img[^{]*\{filter:([^;}]+)/', $stylesheet, $matches );
		return $matches[2] ?? '';
	}

	public function test_adds_a_class_and_the_filter_list() {
		$this->assertMatchesRegularExpression(
			'/^<figure class="wp-block-image size-full wp-svg-filters-\d+"><img src="\/my-image.jpg" \/><\/figure>$/',
			$this->render_image( array( 'filter' => array( 'svg' => array( 'test/blur' ) ) ) )
		);
		$this->assertSame( 'url(#wp-svg-filter-test-blur)', $this->get_filter_declaration() );
	}

	public function test_puts_the_block_duotone_first() {
		$this->render_image(
			array(
				'color'  => array( 'duotone' => 'var:preset|duotone|blue-orange' ),
				'filter' => array( 'svg' => array( 'test/blur' ) ),
			)
		);
		$this->assertSame( 'url(#wp-duotone-blue-orange) url(#wp-svg-filter-test-blur)', $this->get_filter_declaration() );
	}

	public function test_puts_custom_duotone_colors_first() {
		$this->render_image(
			array(
				'color'  => array( 'duotone' => array( '#FFFFFF', '#000000' ) ),
				'filter' => array( 'svg' => array( 'test/blur' ) ),
			)
		);
		$this->assertMatchesRegularExpression( '/^url\(#wp-duotone-ffffff-000000-\d+\) url\(#wp-svg-filter-test-blur\)$/', $this->get_filter_declaration() );
	}

	public function test_leaves_out_duotone_set_to_unset() {
		$this->render_image(
			array(
				'color'  => array( 'duotone' => 'unset' ),
				'filter' => array( 'svg' => array( 'test/blur' ) ),
			)
		);
		$this->assertSame( 'url(#wp-svg-filter-test-blur)', $this->get_filter_declaration() );
	}

	public function test_applies_filters_in_registration_order() {
		$this->render_image( array( 'filter' => array( 'svg' => array( 'test/grain', 'test/blur' ) ) ) );
		$this->assertSame( 'url(#wp-svg-filter-test-blur) url(#wp-svg-filter-test-grain)', $this->get_filter_declaration() );
	}

	public function test_skips_unregistered_filters() {
		$block_content = '<figure class="wp-block-image size-full"><img src="/my-image.jpg" /></figure>';
		$this->assertSame( $block_content, $this->render_image( array( 'filter' => array( 'svg' => array( 'test/unknown' ) ) ) ) );
		$this->assertSame( '', $this->get_filter_declaration() );
	}

	public function test_skips_blocks_without_duotone_support() {
		$block         = array(
			'blockName' => 'core/paragraph',
			'attrs'     => array( 'style' => array( 'filter' => array( 'svg' => array( 'test/blur' ) ) ) ),
		);
		$block_content = '<p>Text</p>';
		$this->assertSame( $block_content, gutenberg_render_svg_filters_support( $block_content, $block, new WP_Block( $block ) ) );
	}

	public function test_prints_used_filters_in_the_footer() {
		$this->render_image( array( 'filter' => array( 'svg' => array( 'test/grain' ) ) ) );

		$footer = get_echo( 'gutenberg_output_svg_filters' );

		$this->assertStringContainsString( '<filter id="wp-svg-filter-test-grain" color-interpolation-filters="sRGB"><feTurbulence baseFrequency="0.7" /></filter>', $footer );
	}
}
