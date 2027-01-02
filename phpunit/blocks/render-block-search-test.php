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
	 * Returns the name and value of every hidden input in the rendered markup.
	 *
	 * @param string $markup Rendered block markup.
	 * @return array[] List of `array( name, value )` pairs.
	 */
	private function get_hidden_inputs( string $markup ): array {
		$inputs    = array();
		$processor = new WP_HTML_Tag_Processor( $markup );
		while ( $processor->next_tag( 'INPUT' ) ) {
			if ( 'hidden' === $processor->get_attribute( 'type' ) ) {
				$inputs[] = array( $processor->get_attribute( 'name' ), $processor->get_attribute( 'value' ) );
			}
		}
		return $inputs;
	}

	public function test_should_render_a_hidden_input_for_a_scalar_query_param(): void {
		$rendered = do_blocks( '<!-- wp:search {"query":{"post_type":"page"}} /-->' );

		$this->assertSame(
			array( array( 'post_type', 'page' ) ),
			$this->get_hidden_inputs( $rendered )
		);
	}

	public function test_should_render_a_hidden_input_per_value_for_an_array_query_param(): void {
		$rendered = do_blocks( '<!-- wp:search {"query":{"post_type":["post","page"]}} /-->' );

		$this->assertSame(
			array(
				array( 'post_type[]', 'post' ),
				array( 'post_type[]', 'page' ),
			),
			$this->get_hidden_inputs( $rendered )
		);
	}

	public function test_should_skip_nested_array_values_in_query_params(): void {
		$rendered = do_blocks( '<!-- wp:search {"query":{"post_type":["post",["page"]]}} /-->' );

		$this->assertSame(
			array( array( 'post_type[]', 'post' ) ),
			$this->get_hidden_inputs( $rendered )
		);
	}

	/**
	 * Returns the `width` declared on the block's inside wrapper. `min-width`
	 * and `border-width` are not matched.
	 *
	 * @param array $attributes The block attributes.
	 * @return string|null The width, or null when none is declared.
	 */
	private function get_wrapper_width( $attributes ) {
		$styles = gutenberg_styles_for_block_core_search( $attributes );
		if ( preg_match( '/[";]\s*width:\s*([^;"]+)/', $styles['wrapper'], $matches ) ) {
			$width = trim( $matches[1] );
			// A percentage width the stylesheet can override, for blocks it
			// sizes from their parent.
			if ( preg_match( '/^var\(--wp--block-search--inner-width,\s*(.+)\)$/', $width, $inner ) ) {
				return trim( $inner[1] );
			}
			return $width;
		}
		return null;
	}

	/**
	 * @covers ::gutenberg_styles_for_block_core_search
	 */
	public function test_no_width_renders_no_width_style() {
		$this->assertNull( $this->get_wrapper_width( array() ) );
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

		$this->assertSame( '350px', $this->get_wrapper_width( $attributes ) );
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

		$this->assertSame(
			'var(--wp--preset--dimension--50)',
			$this->get_wrapper_width( $attributes )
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

		$this->assertSame( '50%', $this->get_wrapper_width( $percentage ) );
		$this->assertSame( '350px', $this->get_wrapper_width( $pixels ) );
	}

	/**
	 * Legacy values of the wrong type are ignored rather than rendered.
	 *
	 * @dataProvider data_legacy_width_attributes_of_the_wrong_type
	 *
	 * @covers ::gutenberg_styles_for_block_core_search
	 *
	 * @param array $attributes The block attributes.
	 */
	public function test_legacy_width_attributes_of_the_wrong_type_are_ignored( $attributes ) {
		$this->assertNull( $this->get_wrapper_width( $attributes ) );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_legacy_width_attributes_of_the_wrong_type() {
		return array(
			'width is an array'       => array(
				array(
					'width'     => array( 50 ),
					'widthUnit' => '%',
				),
			),
			'width is not numeric'    => array(
				array(
					'width'     => 'wide',
					'widthUnit' => '%',
				),
			),
			'unit is an array'        => array(
				array(
					'width'     => 50,
					'widthUnit' => array( '%' ),
				),
			),
			'unit is a number'        => array(
				array(
					'width'     => 50,
					'widthUnit' => 1,
				),
			),
			'unit is an empty string' => array(
				array(
					'width'     => 50,
					'widthUnit' => '',
				),
			),
		);
	}

	/**
	 * @covers ::gutenberg_styles_for_block_core_search
	 */
	public function test_legacy_width_attribute_without_a_unit_is_ignored() {
		$attributes = array( 'width' => 50 );

		$this->assertNull( $this->get_wrapper_width( $attributes ) );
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

		$this->assertNull( $this->get_wrapper_width( $attributes ) );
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

		$this->assertNull( $this->get_wrapper_width( $attributes ) );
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

		$this->assertSame( '350px', $this->get_wrapper_width( $attributes ) );
	}

	/**
	 * `dimensions` opts out of serializing `width`, so the block wrapper must
	 * not pick it up alongside the inside wrapper that the block styles itself.
	 *
	 * @covers ::gutenberg_render_block_core_search
	 */
	public function test_width_is_applied_to_the_inside_wrapper_only() {
		$html = do_blocks( '<!-- wp:search {"style":{"dimensions":{"width":"350px"}}} /-->' );

		$this->assertMatchesRegularExpression(
			'/<div class="wp-block-search__inside-wrapper"[^>]*style="(?:[^"]*;)?\s*width:\s*350px/',
			$html
		);
		$this->assertDoesNotMatchRegularExpression(
			'/<(?:form|search)[^>]*style="[^"]*width/',
			$html
		);
	}

	/**
	 * A floated block or a flex item can't resolve a percentage width set on
	 * the inner wrapper, so the block's own percentage width is passed to the
	 * block as a custom property and a class, which the stylesheet reads.
	 * Every other width renders as before, and Row children set to Fill or
	 * Fixed keep the width on the inner wrapper only.
	 *
	 * @dataProvider data_width_styles
	 *
	 * @covers ::gutenberg_render_block_core_search
	 *
	 * @param array       $attributes     Width-related block attributes.
	 * @param string|null $block_style    Expected style on the block.
	 * @param string|null $wrapper_style  Expected style on the inner wrapper.
	 * @param bool        $has_percentage Whether the block gets the percentage class.
	 */
	public function test_width_styles( $attributes, $block_style, $wrapper_style, $has_percentage ) {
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
		$this->assertSame( $has_percentage, (bool) $processor->has_class( 'wp-block-search__percentage-width' ) );
		$this->assertTrue( $processor->next_tag( array( 'class_name' => 'wp-block-search__inside-wrapper' ) ) );
		$this->assertSame( self::normalize_style( $wrapper_style ), self::normalize_style( $processor->get_attribute( 'style' ) ) );
	}

	/**
	 * A width from Global Styles reaches the inner wrapper through the global
	 * stylesheet, as before, so a section style or a block style variation
	 * that sets its own width still wins. The block gets no custom property.
	 *
	 * @covers ::gutenberg_render_block_core_search
	 */
	public function test_global_styles_width_is_left_to_the_stylesheet() {
		$filter = static function ( $theme_json ) {
			return $theme_json->update_with(
				array(
					'version' => 3,
					'styles'  => array(
						'blocks' => array(
							'core/search' => array(
								'dimensions' => array( 'width' => '60%' ),
							),
						),
					),
				)
			);
		};
		add_filter( 'wp_theme_json_data_user', $filter );
		wp_clean_theme_json_cache();

		$output = gutenberg_render_block_core_search(
			array(
				'label'          => 'Search',
				'buttonText'     => 'Search',
				'buttonPosition' => 'button-outside',
				'placeholder'    => '',
				'align'          => 'left',
			)
		);

		remove_filter( 'wp_theme_json_data_user', $filter );
		wp_clean_theme_json_cache();

		$processor = new WP_HTML_Tag_Processor( $output );
		$this->assertTrue( $processor->next_tag( 'form' ) );
		$this->assertNull( $processor->get_attribute( 'style' ) );
		$this->assertFalse( (bool) $processor->has_class( 'wp-block-search__percentage-width' ) );
		$this->assertTrue( $processor->next_tag( array( 'class_name' => 'wp-block-search__inside-wrapper' ) ) );
		$this->assertNull( $processor->get_attribute( 'style' ) );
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
			'no width'                         => array( array(), null, null, false ),
			'pixels'                           => array(
				array( 'style' => array( 'dimensions' => array( 'width' => '300px' ) ) ),
				null,
				'width: 300px',
				false,
			),
			'pixels with a minimum width'      => array(
				array(
					'style' => array(
						'dimensions' => array(
							'width'    => '300px',
							'minWidth' => '200px',
						),
					),
				),
				null,
				'min-width: 200px; width: 300px',
				false,
			),
			'percentage'                       => array(
				array( 'style' => array( 'dimensions' => array( 'width' => '25%' ) ) ),
				'--wp--block-search--width: 25%',
				'width: var(--wp--block-search--inner-width, 25%)',
				true,
			),
			'preset'                           => array(
				array( 'style' => array( 'dimensions' => array( 'width' => 'var:preset|dimension|50' ) ) ),
				'--wp--block-search--width: 50%',
				'width: var(--wp--block-search--inner-width, var(--wp--preset--dimension--50))',
				true,
			),
			'preset the block does not define' => array(
				array( 'style' => array( 'dimensions' => array( 'width' => 'var:preset|dimension|unknown' ) ) ),
				null,
				'width: var(--wp--preset--dimension--unknown)',
				false,
			),
			'calc()'                           => array(
				array( 'style' => array( 'dimensions' => array( 'width' => 'calc(40% - 20px)' ) ) ),
				'--wp--block-search--width: calc(40% - 20px)',
				'width: var(--wp--block-search--inner-width, calc(40% - 20px))',
				true,
			),
			'clamp()'                          => array(
				array( 'style' => array( 'dimensions' => array( 'width' => 'clamp(200px, 50%, 600px)' ) ) ),
				'--wp--block-search--width: clamp(200px, 50%, 600px)',
				'width: var(--wp--block-search--inner-width, clamp(200px, 50%, 600px))',
				true,
			),
			'percentage with a minimum width'  => array(
				array(
					'style' => array(
						'dimensions' => array(
							'width'    => '25%',
							'minWidth' => '300px',
						),
					),
				),
				'--wp--block-search--width: 25%',
				'width: var(--wp--block-search--inner-width, 25%); min-width: 300px',
				true,
			),
			'legacy percentage attributes'     => array(
				array(
					'width'     => 25,
					'widthUnit' => '%',
				),
				'--wp--block-search--width: 25%',
				'width: var(--wp--block-search--inner-width, 25%)',
				true,
			),
			'legacy pixel attributes'          => array(
				array(
					'width'     => 300,
					'widthUnit' => 'px',
				),
				null,
				'width: 300px',
				false,
			),
			'percentage, Fill'                 => array(
				array(
					'style' => array(
						'dimensions' => array( 'width' => '50%' ),
						'layout'     => array( 'selfStretch' => 'fill' ),
					),
				),
				null,
				'width: 50%',
				false,
			),
			'percentage, Fixed'                => array(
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
				false,
			),
		);
	}
}
