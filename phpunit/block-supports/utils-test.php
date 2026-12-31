<?php

/**
 * Test the block support utility functions.
 *
 * @package gutenberg
 */

class WP_Block_Supports_Utils_Test extends WP_UnitTestCase {
	/**
	 * @covers ::gutenberg_get_block_supports_classes_and_styles
	 *
	 * @dataProvider data_get_block_supports_classes_and_styles
	 *
	 * @param array<string, mixed>|null $block_attributes Block attributes, or null to check the guard.
	 * @param string[]|null             $supports         Supports to include.
	 * @param array<string, string>     $expected         Expected classes and styles.
	 */
	public function test_get_block_supports_classes_and_styles( $block_attributes, $supports, $expected ) {
		$this->assertSame( $expected, gutenberg_get_block_supports_classes_and_styles( $block_attributes, $supports ) );
	}

	/**
	 * Data provider for {@see self::test_get_block_supports_classes_and_styles()}.
	 *
	 * @return array<string, array{ block_attributes: array<string, mixed>|null, supports: string[]|null, expected: array{ class?: non-empty-string, style?: non-empty-string } }>
	 */
	public function data_get_block_supports_classes_and_styles() {
		$block_attributes = array(
			'backgroundColor' => 'contrast',
			'borderColor'     => 'accent-2',
			'style'           => array(
				'background' => array( 'gradient' => 'linear-gradient(#000,#fff)' ),
				'border'     => array( 'width' => '2px' ),
				'shadow'     => '1px 1px 1px #000',
				'spacing'    => array( 'padding' => array( 'top' => '10px' ) ),
				'transform'  => array( 'rotate' => '15deg' ),
			),
		);

		return array(
			'all supports'         => array(
				'block_attributes' => $block_attributes,
				'supports'         => null,
				'expected'         => array(
					'class' => 'has-background has-contrast-background-color has-border-color has-accent-2-border-color has-rotation',
					'style' => 'background-image:linear-gradient(#000,#fff);border-width:2px;box-shadow:1px 1px 1px #000;padding-top:10px;rotate:15deg;',
				),
			),
			'selected supports'    => array(
				'block_attributes' => $block_attributes,
				'supports'         => array( 'shadow', 'border' ),
				'expected'         => array(
					'class' => 'has-border-color has-accent-2-border-color',
					'style' => 'border-width:2px;box-shadow:1px 1px 1px #000;',
				),
			),
			'unknown support'      => array(
				'block_attributes' => $block_attributes,
				'supports'         => array( 'typography' ),
				'expected'         => array(),
			),
			'no supports'          => array(
				'block_attributes' => $block_attributes,
				'supports'         => array(),
				'expected'         => array(),
			),
			'empty attributes'     => array(
				'block_attributes' => array(),
				'supports'         => null,
				'expected'         => array(),
			),
			'non-array attributes' => array(
				'block_attributes' => null,
				'supports'         => null,
				'expected'         => array(),
			),
		);
	}

	/**
	 * Tests that identical blocks get the same hash, numbered 1 and 2.
	 *
	 * @covers ::gutenberg_get_block_instance_class_name
	 */
	public function test_get_block_instance_class_name_numbers_identical_blocks() {
		$block = array(
			'blockName' => 'core/group',
			'attrs'     => array( 'className' => 'is-style-dark' ),
		);
		// A prefix only this test uses, so the count starts at 1.
		$prefix = 'identical-blocks--';
		$hash   = wp_unique_id_from_values( $block, $prefix );

		$this->assertSame( "$hash-1", gutenberg_get_block_instance_class_name( $block, $prefix ), 'The first block should be numbered 1.' );
		$this->assertSame( "$hash-2", gutenberg_get_block_instance_class_name( $block, $prefix ), 'An identical block should be numbered 2.' );
	}

	/**
	 * Tests that different blocks are counted separately, so each one is numbered 1.
	 *
	 * @covers ::gutenberg_get_block_instance_class_name
	 */
	public function test_get_block_instance_class_name_numbers_different_blocks_separately() {
		$first  = array(
			'blockName' => 'core/group',
			'attrs'     => array( 'className' => 'is-style-dark' ),
		);
		$second = array(
			'blockName' => 'core/group',
			'attrs'     => array(
				'className' => 'is-style-dark',
				'tagName'   => 'footer',
			),
		);
		// A prefix only this test uses, so the count starts at 1.
		$prefix = 'different-blocks--';

		$this->assertSame( wp_unique_id_from_values( $first, $prefix ) . '-1', gutenberg_get_block_instance_class_name( $first, $prefix ) );
		$this->assertSame( wp_unique_id_from_values( $second, $prefix ) . '-1', gutenberg_get_block_instance_class_name( $second, $prefix ) );
	}
}
