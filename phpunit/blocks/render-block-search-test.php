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
	 * The button-only block must keep the attributes of its collapsed state
	 * once the Interactivity API has processed its directives on the server.
	 */
	public function test_button_only_keeps_its_collapsed_attributes_after_directive_processing(): void {
		$rendered = do_blocks( '<!-- wp:search {"buttonPosition":"button-only","buttonUseIcon":true} /-->' );

		$processor = new WP_HTML_Tag_Processor( $rendered );
		$this->assertTrue( $processor->next_tag( array( 'class_name' => 'wp-block-search__input' ) ) );
		$input_id = $processor->get_attribute( 'id' );
		$this->assertSame( 'true', $processor->get_attribute( 'aria-hidden' ) );
		$this->assertSame( '-1', $processor->get_attribute( 'tabindex' ) );

		$this->assertTrue( $processor->next_tag( 'BUTTON' ) );
		$this->assertSame( 'Expand search field', $processor->get_attribute( 'aria-label' ) );
		$this->assertSame( $input_id, $processor->get_attribute( 'aria-controls' ) );
		$this->assertSame( 'false', $processor->get_attribute( 'aria-expanded' ) );
		$this->assertSame( 'button', $processor->get_attribute( 'type' ) );
	}

	/**
	 * Each button-only block must resolve its own input, and a block with a
	 * visible input must be left as it is.
	 */
	public function test_each_button_only_block_controls_its_own_input(): void {
		$rendered = do_blocks(
			'<!-- wp:search {"buttonPosition":"button-only","buttonUseIcon":true} /-->' .
			'<!-- wp:search {"buttonPosition":"button-outside"} /-->' .
			'<!-- wp:search {"buttonPosition":"button-only","buttonUseIcon":true} /-->'
		);

		$input_ids      = array();
		$controlled_ids = array();
		$types          = array();
		$processor      = new WP_HTML_Tag_Processor( $rendered );
		while ( $processor->next_tag() ) {
			if ( 'INPUT' === $processor->get_tag() && $processor->has_class( 'wp-block-search__input' ) ) {
				$input_ids[] = $processor->get_attribute( 'id' );
			}
			if ( 'BUTTON' === $processor->get_tag() ) {
				$controlled_ids[] = $processor->get_attribute( 'aria-controls' );
				$types[]          = $processor->get_attribute( 'type' );
			}
		}

		$this->assertCount( 3, $input_ids );
		$this->assertSame( array( $input_ids[0], null, $input_ids[2] ), $controlled_ids );
		$this->assertSame( array( 'button', 'submit', 'button' ), $types );
	}

	/**
	 * The attributes set by the render function are what is left when the
	 * directives aren't processed, so they must be correct on their own.
	 */
	public function test_button_only_controls_its_input_when_directives_are_not_processed(): void {
		add_filter( 'interactivity_process_directives', '__return_false' );

		$rendered = do_blocks( '<!-- wp:search {"buttonPosition":"button-only","buttonUseIcon":true} /-->' );

		$processor = new WP_HTML_Tag_Processor( $rendered );
		$this->assertTrue( $processor->next_tag( array( 'class_name' => 'wp-block-search__input' ) ) );
		$input_id = $processor->get_attribute( 'id' );

		$this->assertTrue( $processor->next_tag( 'BUTTON' ) );
		$this->assertSame( $input_id, $processor->get_attribute( 'aria-controls' ) );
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
			return trim( $matches[1] );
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
}
