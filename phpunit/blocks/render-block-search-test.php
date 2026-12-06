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
	 * A percentage width is passed to the block as a custom property, so the
	 * stylesheet can size the block when it floats or sits in a Row. Pixel
	 * widths, and Row children set to Fill or Fixed, keep the width on the
	 * inner wrapper.
	 *
	 * @dataProvider data_width_styles
	 *
	 * @param array       $attributes    Width-related block attributes.
	 * @param string|null $form_style    Expected style on the block.
	 * @param string      $wrapper_style Expected style on the inner wrapper.
	 */
	public function test_width_styles( $attributes, $form_style, $wrapper_style ) {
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
		$this->assertSame( $form_style, $processor->get_attribute( 'style' ) );
		$this->assertTrue( $processor->next_tag( array( 'class_name' => 'wp-block-search__inside-wrapper' ) ) );
		$this->assertSame( $wrapper_style, $processor->get_attribute( 'style' ) );
	}

	public function data_width_styles() {
		return array(
			'percentage'        => array(
				array(
					'width'     => 25,
					'widthUnit' => '%',
				),
				'--wp--block-search--width: 25%',
				'width: var(--wp--block-search--inner-width, 25%)',
			),
			'pixels, aligned'   => array(
				array(
					'align'     => 'left',
					'width'     => 300,
					'widthUnit' => 'px',
				),
				null,
				'width: 300px',
			),
			'percentage, Fill'  => array(
				array(
					'width'     => 50,
					'widthUnit' => '%',
					'style'     => array( 'layout' => array( 'selfStretch' => 'fill' ) ),
				),
				null,
				'width: 50%',
			),
			'percentage, Fixed' => array(
				array(
					'width'     => 50,
					'widthUnit' => '%',
					'style'     => array(
						'layout' => array(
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
