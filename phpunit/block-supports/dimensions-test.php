<?php

/**
 * Test the dimensions block supports.
 *
 * @package gutenberg
 */

class WP_Block_Supports_Dimensions_Test extends WP_UnitTestCase {
	/**
	 * @var string|null
	 */
	private $test_block_name;

	public function set_up() {
		parent::set_up();
		$this->test_block_name = null;
	}

	public function tear_down() {
		unregister_block_type( $this->test_block_name );
		$this->test_block_name = null;
		parent::tear_down();
	}

	public function test_dimensions_style_is_applied() {
		$this->test_block_name = 'test/dimensions-style-is-applied';
		register_block_type(
			$this->test_block_name,
			array(
				'api_version' => 3,
				'attributes'  => array(
					'style' => array(
						'type' => 'object',
					),
				),
				'supports'    => array(
					'dimensions' => array(
						'height'    => true,
						'minHeight' => true,
						'minWidth'  => true,
						'width'     => true,
					),
				),
			)
		);
		$registry    = WP_Block_Type_Registry::get_instance();
		$block_type  = $registry->get_registered( $this->test_block_name );
		$block_attrs = array(
			'style' => array(
				'dimensions' => array(
					'height'    => '80vh',
					'minHeight' => '50vh',
					'minWidth'  => '200px',
					'width'     => '1000px',
				),
			),
		);

		$actual   = gutenberg_apply_dimensions_support( $block_type, $block_attrs );
		$expected = array(
			'style' => 'height:80vh;min-height:50vh;min-width:200px;width:1000px;',
		);

		$this->assertSame( $expected, $actual );
	}

	public function test_dimensions_with_skipped_serialization_block_supports() {
		$this->test_block_name = 'test/dimensions-with-skipped-serialization-block-supports';
		register_block_type(
			$this->test_block_name,
			array(
				'api_version' => 3,
				'attributes'  => array(
					'style' => array(
						'type' => 'object',
					),
				),
				'supports'    => array(
					'dimensions' => array(
						'height'                          => true,
						'minHeight'                       => true,
						'width'                           => true,
						'__experimentalSkipSerialization' => true,
					),
				),
			)
		);
		$registry    = WP_Block_Type_Registry::get_instance();
		$block_type  = $registry->get_registered( $this->test_block_name );
		$block_attrs = array(
			'style' => array(
				'dimensions' => array(
					'height'    => '70vh',
					'minHeight' => '50vh',
					'width'     => '999px',
				),
			),
		);

		$actual   = gutenberg_apply_dimensions_support( $block_type, $block_attrs );
		$expected = array();

		$this->assertSame( $expected, $actual );
	}

	public function test_min_height_with_individual_skipped_serialization_block_supports() {
		$this->test_block_name = 'test/min-height-with-individual-skipped-serialization-block-supports';
		register_block_type(
			$this->test_block_name,
			array(
				'api_version' => 3,
				'attributes'  => array(
					'style' => array(
						'type' => 'object',
					),
				),
				'supports'    => array(
					'dimensions' => array(
						'minHeight'                       => true,
						'__experimentalSkipSerialization' => array( 'minHeight' ),
					),
				),
			)
		);
		$registry    = WP_Block_Type_Registry::get_instance();
		$block_type  = $registry->get_registered( $this->test_block_name );
		$block_attrs = array(
			'style' => array(
				'dimensions' => array(
					'minHeight' => '50vh',
				),
			),
		);

		$actual = gutenberg_apply_dimensions_support( $block_type, $block_attrs );

		/*
		 * There is currently only one dimensions property available,
		 * so the expected result is an empty array. This test exists
		 * so that as new properties are added, this test can be expanded
		 * to check that skipping individual serialization works as expected.
		 */
		$expected = array();

		$this->assertSame( $expected, $actual );
	}

	public function test_width_style_is_applied() {
		$this->test_block_name = 'test/width-style-is-applied';
		register_block_type(
			$this->test_block_name,
			array(
				'api_version' => 3,
				'attributes'  => array(
					'style' => array(
						'type' => 'object',
					),
				),
				'supports'    => array(
					'dimensions' => array(
						'width' => true,
					),
				),
			)
		);
		$registry    = WP_Block_Type_Registry::get_instance();
		$block_type  = $registry->get_registered( $this->test_block_name );
		$block_attrs = array(
			'style' => array(
				'dimensions' => array(
					'width' => '300px',
				),
			),
		);

		$actual   = gutenberg_apply_dimensions_support( $block_type, $block_attrs );
		$expected = array(
			'style' => 'width:300px;',
		);

		$this->assertSame( $expected, $actual );
	}

	public function test_width_with_individual_skipped_serialization_block_supports() {
		$this->test_block_name = 'test/width-with-individual-skipped-serialization-block-supports';
		register_block_type(
			$this->test_block_name,
			array(
				'api_version' => 3,
				'attributes'  => array(
					'style' => array(
						'type' => 'object',
					),
				),
				'supports'    => array(
					'dimensions' => array(
						'width'                           => true,
						'__experimentalSkipSerialization' => array( 'width' ),
					),
				),
			)
		);
		$registry    = WP_Block_Type_Registry::get_instance();
		$block_type  = $registry->get_registered( $this->test_block_name );
		$block_attrs = array(
			'style' => array(
				'dimensions' => array(
					'width' => '300px',
				),
			),
		);

		$actual   = gutenberg_apply_dimensions_support( $block_type, $block_attrs );
		$expected = array();

		$this->assertSame( $expected, $actual );
	}

	public function test_height_style_is_applied() {
		$this->test_block_name = 'test/height-style-is-applied';
		register_block_type(
			$this->test_block_name,
			array(
				'api_version' => 3,
				'attributes'  => array(
					'style' => array(
						'type' => 'object',
					),
				),
				'supports'    => array(
					'dimensions' => array(
						'height' => true,
					),
				),
			)
		);
		$registry    = WP_Block_Type_Registry::get_instance();
		$block_type  = $registry->get_registered( $this->test_block_name );
		$block_attrs = array(
			'style' => array(
				'dimensions' => array(
					'height' => '400px',
				),
			),
		);

		$actual   = gutenberg_apply_dimensions_support( $block_type, $block_attrs );
		$expected = array(
			'style' => 'height:400px;',
		);

		$this->assertSame( $expected, $actual );
	}

	public function test_height_with_individual_skipped_serialization_block_supports() {
		$this->test_block_name = 'test/height-with-individual-skipped-serialization-block-supports';
		register_block_type(
			$this->test_block_name,
			array(
				'api_version' => 3,
				'attributes'  => array(
					'style' => array(
						'type' => 'object',
					),
				),
				'supports'    => array(
					'dimensions' => array(
						'height'                          => true,
						'__experimentalSkipSerialization' => array( 'height' ),
					),
				),
			)
		);
		$registry    = WP_Block_Type_Registry::get_instance();
		$block_type  = $registry->get_registered( $this->test_block_name );
		$block_attrs = array(
			'style' => array(
				'dimensions' => array(
					'height' => '400px',
				),
			),
		);

		$actual   = gutenberg_apply_dimensions_support( $block_type, $block_attrs );
		$expected = array();

		$this->assertSame( $expected, $actual );
	}

	public function test_min_width_style_is_applied() {
		$this->test_block_name = 'test/min-width-style-is-applied';
		register_block_type(
			$this->test_block_name,
			array(
				'api_version' => 3,
				'attributes'  => array(
					'style' => array(
						'type' => 'object',
					),
				),
				'supports'    => array(
					'dimensions' => array(
						'minWidth' => true,
					),
				),
			)
		);
		$registry    = WP_Block_Type_Registry::get_instance();
		$block_type  = $registry->get_registered( $this->test_block_name );
		$block_attrs = array(
			'style' => array(
				'dimensions' => array(
					'minWidth' => '200px',
				),
			),
		);

		$actual   = gutenberg_apply_dimensions_support( $block_type, $block_attrs );
		$expected = array(
			'style' => 'min-width:200px;',
		);

		$this->assertSame( $expected, $actual );
	}

	public function test_min_width_with_individual_skipped_serialization_block_supports() {
		$this->test_block_name = 'test/min-width-with-individual-skipped-serialization-block-supports';
		register_block_type(
			$this->test_block_name,
			array(
				'api_version' => 3,
				'attributes'  => array(
					'style' => array(
						'type' => 'object',
					),
				),
				'supports'    => array(
					'dimensions' => array(
						'minWidth'                        => true,
						'__experimentalSkipSerialization' => array( 'minWidth' ),
					),
				),
			)
		);
		$registry    = WP_Block_Type_Registry::get_instance();
		$block_type  = $registry->get_registered( $this->test_block_name );
		$block_attrs = array(
			'style' => array(
				'dimensions' => array(
					'minWidth' => '200px',
				),
			),
		);

		$actual   = gutenberg_apply_dimensions_support( $block_type, $block_attrs );
		$expected = array();

		$this->assertSame( $expected, $actual );
	}

	public function test_default_aspect_ratio_does_not_unset_height_styles() {
		$this->test_block_name = 'test/default-aspect-ratio-does-not-unset-height-styles';
		register_block_type(
			$this->test_block_name,
			array(
				'api_version' => 3,
				'attributes'  => array(
					'style' => array(
						'type' => 'object',
					),
				),
				'supports'    => array(
					'dimensions' => array(
						'aspectRatio' => true,
					),
				),
			)
		);

		$actual = gutenberg_render_dimensions_support(
			'<div class="wp-block-test">Hello</div>',
			array(
				'blockName' => $this->test_block_name,
				'attrs'     => array(
					'style' => array(
						'dimensions' => array(
							'aspectRatio' => 'auto',
						),
					),
				),
			)
		);

		$this->assertStringNotContainsString( 'height:unset', $actual );
		$this->assertStringNotContainsString( 'min-height:unset', $actual );
	}

	public function test_min_height_does_not_unset_aspect_ratio_when_unused() {
		$this->test_block_name = 'test/min-height-does-not-unset-aspect-ratio-when-unused';
		register_block_type(
			$this->test_block_name,
			array(
				'api_version' => 3,
				'attributes'  => array(
					'style' => array(
						'type' => 'object',
					),
				),
				'supports'    => array(
					'dimensions' => array(
						'aspectRatio' => true,
						'minHeight'   => true,
					),
				),
			)
		);

		$actual = gutenberg_render_dimensions_support(
			'<div class="wp-block-test" style="min-height:300px">Hello</div>',
			array(
				'blockName' => $this->test_block_name,
				'attrs'     => array(
					'style' => array(
						'dimensions' => array(
							'minHeight' => '300px',
						),
					),
				),
			)
		);

		$this->assertStringNotContainsString( 'aspect-ratio:unset', $actual );
		$this->assertStringNotContainsString( 'aspect-ratio: unset', $actual );
	}

	/**
	 * A Global Styles aspect ratio is cleared when the block sets a minimum height.
	 *
	 * The local height has to win in the rendered markup. Without the unset, a
	 * square global ratio sizes the wrapper from its width instead.
	 */
	public function test_min_height_unsets_global_aspect_ratio() {
		$this->test_block_name = 'test/min-height-unsets-global-aspect-ratio';
		register_block_type(
			$this->test_block_name,
			array(
				'api_version' => 3,
				'attributes'  => array(
					'style' => array(
						'type' => 'object',
					),
				),
				'supports'    => array(
					'dimensions' => array(
						'aspectRatio' => true,
						'minHeight'   => true,
					),
				),
			)
		);

		$block_name = $this->test_block_name;
		$filter     = static function ( $theme_json ) use ( $block_name ) {
			return $theme_json->update_with(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'blocks' => array(
							$block_name => array(
								'dimensions' => array(
									'aspectRatio' => '1/1',
								),
							),
						),
					),
				)
			);
		};

		add_filter( 'wp_theme_json_data_theme', $filter );
		WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();

		try {
			$actual = gutenberg_render_dimensions_support(
				'<div class="wp-block-test" style="min-height:180px">Hello</div>',
				array(
					'blockName' => $block_name,
					'attrs'     => array(
						'style' => array(
							'dimensions' => array(
								'minHeight' => '180px',
							),
						),
					),
				)
			);
		} finally {
			remove_filter( 'wp_theme_json_data_theme', $filter );
			WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
		}

		$this->assertStringContainsString( 'aspect-ratio:unset', $actual );
	}
}
