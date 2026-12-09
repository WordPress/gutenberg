<?php
/**
 * Tests for the core Search block renderer.
 *
 * @package gutenberg
 * @subpackage block-library
 */

/**
 * @covers ::gutenberg_render_block_core_search
 */
class Render_Block_Search_Test extends WP_UnitTestCase {
	/**
	 * @var array|null
	 */
	private $original_block_to_render;

	public function set_up() {
		parent::set_up();

		$this->original_block_to_render     = WP_Block_Supports::$block_to_render;
		WP_Block_Supports::$block_to_render = array(
			'blockName' => 'core/search',
			'attrs'     => array(),
		);
	}

	public function tear_down() {
		WP_Block_Supports::$block_to_render = $this->original_block_to_render;

		parent::tear_down();
	}

	public function test_shadow_follows_border_on_the_input_and_button() {
		$output = gutenberg_render_block_core_search(
			array(
				'label'          => 'Search',
				'buttonText'     => 'Search',
				'buttonPosition' => 'button-outside',
				'placeholder'    => '',
				'style'          => array(
					'border' => array( 'width' => '2px' ),
					'shadow' => 'var:preset|shadow|natural',
				),
			)
		);

		$processor = new WP_HTML_Tag_Processor( $output );
		$this->assertTrue( $processor->next_tag( 'input' ) );
		$this->assertSame( 'border-width: 2px;box-shadow:var(--wp--preset--shadow--natural)', $processor->get_attribute( 'style' ) );
		$this->assertTrue( $processor->next_tag( 'button' ) );
		$this->assertSame( 'border-width: 2px;box-shadow:var(--wp--preset--shadow--natural)', $processor->get_attribute( 'style' ) );
	}

	/**
	 * Returns the inline style applied to the block's inside wrapper.
	 *
	 * @param array $attributes The block attributes.
	 * @return string The wrapper's style attribute markup.
	 */
	private function get_wrapper_style( $attributes ) {
		$styles = gutenberg_styles_for_block_core_search( $attributes );
		return $styles['wrapper'];
	}

	/**
	 * @covers ::gutenberg_styles_for_block_core_search
	 */
	public function test_no_width_renders_no_width_style() {
		$this->assertStringNotContainsString( 'width: ', $this->get_wrapper_style( array() ) );
	}

	/**
	 * @covers ::gutenberg_styles_for_block_core_search
	 */
	public function test_block_support_width_is_applied() {
		$attributes = array(
			'style' => array(
				'dimensions' => array(
					'width' => '350px',
				),
			),
		);

		$this->assertStringContainsString( 'width: var(--wp--block-search--inner-width, 350px)', $this->get_wrapper_style( $attributes ) );
	}

	/**
	 * @covers ::gutenberg_styles_for_block_core_search
	 */
	public function test_block_support_width_preset_becomes_a_css_variable() {
		$attributes = array(
			'style' => array(
				'dimensions' => array(
					'width' => 'var:preset|dimension|50',
				),
			),
		);

		$this->assertStringContainsString(
			'width: var(--wp--block-search--inner-width, var(--wp--preset--dimension--50))',
			$this->get_wrapper_style( $attributes )
		);
	}

	/**
	 * Content saved before the block support was adopted keeps rendering until
	 * the post is re-opened and re-saved in the editor.
	 *
	 * @covers ::gutenberg_styles_for_block_core_search
	 */
	public function test_legacy_width_attributes_are_still_honored() {
		$percentage = array(
			'width'     => 50,
			'widthUnit' => '%',
		);
		$pixels     = array(
			'width'     => 350,
			'widthUnit' => 'px',
		);

		$this->assertStringContainsString( 'width: var(--wp--block-search--inner-width, 50%)', $this->get_wrapper_style( $percentage ) );
		$this->assertStringContainsString( 'width: var(--wp--block-search--inner-width, 350px)', $this->get_wrapper_style( $pixels ) );
	}

	/**
	 * @covers ::gutenberg_styles_for_block_core_search
	 */
	public function test_legacy_width_attribute_without_a_unit_is_ignored() {
		$attributes = array( 'width' => 50 );

		$this->assertStringNotContainsString( 'width: ', $this->get_wrapper_style( $attributes ) );
	}

	/**
	 * The Width control's leftmost step is labelled "None" and writes the
	 * string '0', which means no width rather than a zero-width field.
	 *
	 * @covers ::gutenberg_styles_for_block_core_search
	 */
	public function test_block_support_width_of_zero_renders_no_width_style() {
		$attributes = array(
			'style' => array(
				'dimensions' => array(
					'width' => '0',
				),
			),
		);

		$this->assertStringNotContainsString( 'width: ', $this->get_wrapper_style( $attributes ) );
	}

	/**
	 * Clearing the width with "None" must not fall back to the legacy
	 * attributes a block carries until it is re-saved.
	 *
	 * @covers ::gutenberg_styles_for_block_core_search
	 */
	public function test_block_support_width_of_zero_does_not_fall_back_to_legacy_attributes() {
		$attributes = array(
			'width'     => 50,
			'widthUnit' => '%',
			'style'     => array(
				'dimensions' => array(
					'width' => '0',
				),
			),
		);

		$this->assertStringNotContainsString( 'width: ', $this->get_wrapper_style( $attributes ) );
	}

	/**
	 * @covers ::gutenberg_styles_for_block_core_search
	 */
	public function test_block_support_width_wins_over_legacy_attributes() {
		$attributes = array(
			'width'     => 50,
			'widthUnit' => '%',
			'style'     => array(
				'dimensions' => array(
					'width' => '350px',
				),
			),
		);

		$style = $this->get_wrapper_style( $attributes );

		$this->assertStringContainsString( 'width: var(--wp--block-search--inner-width, 350px)', $style );
		$this->assertStringNotContainsString( '50%', $style );
	}

	/**
	 * `dimensions` opts out of serializing `width`, so the block wrapper must
	 * not pick it up as a `width` declaration. It only gets the width as a
	 * custom property, which the stylesheet reads when the block floats or
	 * sits in a Row.
	 *
	 * @covers ::gutenberg_render_block_core_search
	 */
	public function test_width_is_applied_to_the_inside_wrapper_only() {
		$html = do_blocks( '<!-- wp:search {"style":{"dimensions":{"width":"350px"}}} /-->' );

		$this->assertMatchesRegularExpression(
			'/<div class="wp-block-search__inside-wrapper"[^>]*style="[^"]*width: var\(--wp--block-search--inner-width, 350px\)/',
			$html
		);
		$this->assertDoesNotMatchRegularExpression(
			'/<(?:form|search)[^>]*style="(?:[^"]*;)?\s*width\s*:/',
			$html
		);
	}

	/**
	 * The width is passed to the block as a custom property, so the stylesheet
	 * can size the block when it floats or sits in a Row. Row children set to
	 * Fill or Fixed keep the width on the inner wrapper only.
	 *
	 * @dataProvider data_width_styles
	 *
	 * @covers ::gutenberg_render_block_core_search
	 *
	 * @param array       $attributes    Width-related block attributes.
	 * @param string|null $block_style   Expected style on the block.
	 * @param string      $wrapper_style Expected style on the inner wrapper.
	 */
	public function test_width_styles( $attributes, $block_style, $wrapper_style ) {
		$output = gutenberg_render_block_core_search(
			array_merge(
				array(
					'label'          => 'Search',
					'buttonText'     => 'Search',
					'buttonPosition' => 'button-outside',
					'placeholder'    => '',
				),
				$attributes
			)
		);

		$processor = new WP_HTML_Tag_Processor( $output );
		$this->assertTrue( $processor->next_tag( 'form' ) );
		$this->assertSame( self::normalize_style( $block_style ), self::normalize_style( $processor->get_attribute( 'style' ) ) );
		$this->assertTrue( $processor->next_tag( array( 'class_name' => 'wp-block-search__inside-wrapper' ) ) );
		$this->assertSame( self::normalize_style( $wrapper_style ), self::normalize_style( $processor->get_attribute( 'style' ) ) );
	}

	/**
	 * Removes the spaces and trailing semicolon that WordPress versions format
	 * differently, so style attributes can be compared.
	 *
	 * @param string|null $style Style attribute value.
	 * @return string|null Normalized value.
	 */
	private static function normalize_style( $style ) {
		return null === $style ? null : rtrim( preg_replace( '/\s+/', '', $style ), ';' );
	}

	public function data_width_styles() {
		return array(
			'percentage'                      => array(
				array( 'style' => array( 'dimensions' => array( 'width' => '25%' ) ) ),
				'--wp--block-search--width: 25%',
				'width: var(--wp--block-search--inner-width, 25%)',
			),
			'preset'                          => array(
				array( 'style' => array( 'dimensions' => array( 'width' => 'var:preset|dimension|50' ) ) ),
				'--wp--block-search--width: var(--wp--preset--dimension--50)',
				'width: var(--wp--block-search--inner-width, var(--wp--preset--dimension--50))',
			),
			'clamp()'                         => array(
				array( 'style' => array( 'dimensions' => array( 'width' => 'clamp(200px, 50%, 600px)' ) ) ),
				'--wp--block-search--width: clamp(200px, 50%, 600px)',
				'width: var(--wp--block-search--inner-width, clamp(200px, 50%, 600px))',
			),
			'percentage with a minimum width' => array(
				array(
					'style' => array(
						'dimensions' => array(
							'width'    => '25%',
							'minWidth' => '300px',
						),
					),
				),
				'--wp--block-search--width: 25%; --wp--block-search--min-width: 300px',
				'width: var(--wp--block-search--inner-width, 25%); min-width: 300px',
			),
			'legacy percentage attributes'    => array(
				array(
					'width'     => 25,
					'widthUnit' => '%',
				),
				'--wp--block-search--width: 25%',
				'width: var(--wp--block-search--inner-width, 25%)',
			),
			'percentage, Fill'                => array(
				array(
					'style' => array(
						'dimensions' => array( 'width' => '50%' ),
						'layout'     => array( 'selfStretch' => 'fill' ),
					),
				),
				null,
				'width: 50%',
			),
			'percentage, Fixed'               => array(
				array(
					'style' => array(
						'dimensions' => array( 'width' => '50%' ),
						'layout'     => array(
							'selfStretch' => 'fixedNoShrink',
							'flexSize'    => '300px',
						),
					),
				),
				null,
				'width: 50%',
			),
		);
	}
}
