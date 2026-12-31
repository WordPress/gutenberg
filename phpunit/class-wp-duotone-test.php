<?php

/**
 * Test the block WP_Duotone_Gutenberg class.
 *
 * @package gutenberg
 */

class WP_Duotone_Gutenberg_Test extends WP_UnitTestCase {
	/**
	 * Cleans up CSS added to block-supports from duotone styles. We need to do this
	 * in order to avoid impacting other tests.
	 */
	public static function wpTearDownAfterClass() {
		WP_Style_Engine_CSS_Rules_Store_Gutenberg::remove_all_stores();
	}

	/**
	 * Tests that unsupported duotone attribute types leave the block unchanged.
	 *
	 * @dataProvider data_render_duotone_support_invalid_attribute
	 * @covers WP_Duotone_Gutenberg::render_duotone_support
	 *
	 * @param mixed $duotone Invalid duotone attribute value.
	 */
	public function test_gutenberg_render_duotone_support_invalid_attribute( $duotone ): void {
		$block         = array(
			'blockName' => 'core/image',
			'attrs'     => array( 'style' => array( 'color' => array( 'duotone' => $duotone ) ) ),
		);
		$wp_block      = new WP_Block( $block );
		$block_content = '<figure class="wp-block-image size-full"><img src="/my-image.jpg" /></figure>';

		$this->assertSame( $block_content, WP_Duotone_Gutenberg::render_duotone_support( $block_content, $block, $wp_block ) );
	}

	/**
	 * @return array<string, array{ 0: bool|int|float }>
	 */
	public function data_render_duotone_support_invalid_attribute(): array {
		return array(
			'false'   => array( false ),
			'true'    => array( true ),
			'integer' => array( 1 ),
			'float'   => array( 1.5 ),
		);
	}

	public function test_gutenberg_render_duotone_support_preset() {
		$block         = array(
			'blockName' => 'core/image',
			'attrs'     => array( 'style' => array( 'color' => array( 'duotone' => 'var:preset|duotone|blue-orange' ) ) ),
		);
		$wp_block      = new WP_Block( $block );
		$block_content = '<figure class="wp-block-image size-full"><img src="/my-image.jpg" /></figure>';
		$expected      = '<figure class="wp-block-image size-full wp-duotone-blue-orange"><img src="/my-image.jpg" /></figure>';
		$this->assertSame( $expected, WP_Duotone_Gutenberg::render_duotone_support( $block_content, $block, $wp_block ) );
	}

	public function test_gutenberg_render_duotone_support_css() {
		$block         = array(
			'blockName' => 'core/image',
			'attrs'     => array( 'style' => array( 'color' => array( 'duotone' => 'unset' ) ) ),
		);
		$wp_block      = new WP_Block( $block );
		$block_content = '<figure class="wp-block-image size-full"><img src="/my-image.jpg" /></figure>';
		$expected      = '/<figure class="wp-block-image size-full wp-duotone-unset-\d+"><img src="\\/my-image.jpg" \\/><\\/figure>/';
		$this->assertMatchesRegularExpression( $expected, WP_Duotone_Gutenberg::render_duotone_support( $block_content, $block, $wp_block ) );
	}

	public function test_gutenberg_render_duotone_support_custom() {
		$block         = array(
			'blockName' => 'core/image',
			'attrs'     => array( 'style' => array( 'color' => array( 'duotone' => array( '#FFFFFF', '#000000' ) ) ) ),
		);
		$wp_block      = new WP_Block( $block );
		$block_content = '<figure class="wp-block-image size-full"><img src="/my-image.jpg" /></figure>';
		$expected      = '/<figure class="wp-block-image size-full wp-duotone-ffffff-000000-\d+"><img src="\\/my-image.jpg" \\/><\\/figure>/';
		$this->assertMatchesRegularExpression( $expected, WP_Duotone_Gutenberg::render_duotone_support( $block_content, $block, $wp_block ) );
	}

	public function test_gutenberg_restore_image_outer_container_moves_duotone_class_to_wrapper_in_classic_theme() {
		switch_theme( 'default' );

		$block_content = '<div class="wp-block-image"><figure class="alignright wp-duotone-blue-orange size-full"><img src="/my-image.jpg"></figure></div>';
		$expected      = '<div class="wp-block-image wp-duotone-blue-orange"><figure class="alignright size-full"><img src="/my-image.jpg"></figure></div>';

		$this->assertEqualHTML( $expected, WP_Duotone_Gutenberg::restore_image_outer_container( $block_content ) );
	}

	/**
	 * Tests whether the CSS declarations are generated even if the block content is
	 * empty. This is needed to make the CSS output stable across paginations for
	 * features like the enhanced pagination of the Query block.
	 *
	 * @covers ::render_duotone_support
	 */
	public function test_gutenberg_css_declarations_are_generated_even_with_empty_block_content() {
		$block    = array(
			'blockName' => 'core/image',
			'attrs'     => array( 'style' => array( 'color' => array( 'duotone' => 'var:preset|duotone|blue-orange' ) ) ),
		);
		$wp_block = new WP_Block( $block );

		/*
		 * Handling to access the static WP_Duotone::$block_css_declarations property.
		 *
		 * Why is an instance needed?
		 * WP_Duotone is a static class by design, meaning it only contains static properties and methods.
		 * In production, it should not be instantiated. However, as of PHP 8.3, ReflectionProperty::setValue()
		 * needs an object.
		 */
		$wp_duotone                      = new WP_Duotone_Gutenberg();
		$block_css_declarations_property = new ReflectionProperty( 'WP_Duotone_Gutenberg', 'block_css_declarations' );
		if ( PHP_VERSION_ID < 80100 ) {
			$block_css_declarations_property->setAccessible( true );
		}
		$previous_value = $block_css_declarations_property->getValue();
		$block_css_declarations_property->setValue( $wp_duotone, array() );
		WP_Duotone_Gutenberg::render_duotone_support( '', $block, $wp_block );
		$actual = $block_css_declarations_property->getValue();

		// Reset the property.
		$block_css_declarations_property->setValue( $wp_duotone, $previous_value );
		if ( PHP_VERSION_ID < 80100 ) {
			$block_css_declarations_property->setAccessible( false );
		}

		$this->assertNotEmpty( $actual );
	}

	public function data_get_slug_from_attribute() {
		return array(
			'pipe-slug'                       => array( 'var:preset|duotone|blue-orange', 'blue-orange' ),
			'css-var'                         => array( 'var(--wp--preset--duotone--blue-orange)', 'blue-orange' ),
			'css-var-invalid-slug-chars'      => array( 'var(--wp--preset--duotone--.)', '.' ),
			'css-var-missing-end-parenthesis' => array( 'var(--wp--preset--duotone--blue-orange', '' ),
			'invalid'                         => array( 'not a valid attribute', '' ),
			'css-var-no-value'                => array( 'var(--wp--preset--duotone--)', '' ),
			'pipe-slug-no-value'              => array( 'var:preset|duotone|', '' ),
			'css-var-spaces'                  => array( 'var(--wp--preset--duotone--    ', '' ),
			'pipe-slug-spaces'                => array( 'var:preset|duotone|  ', '' ),
			'array-of-colors'                 => array( array( '#000000', '#ffffff' ), '' ),
			'empty-array'                     => array( array(), '' ),
		);
	}

	/**
	 * @dataProvider data_get_slug_from_attribute
	 */
	public function test_get_slug_from_attribute( $data_attr, $expected ) {

		$reflection = new ReflectionMethod( 'WP_Duotone_Gutenberg', 'get_slug_from_attribute' );
		if ( PHP_VERSION_ID < 80100 ) {
			$reflection->setAccessible( true );
		}

		$this->assertSame( $expected, $reflection->invoke( null, $data_attr ) );
	}

	public function data_is_preset() {
		return array(
			'pipe-slug'                       => array( 'var:preset|duotone|blue-orange', true ),
			'css-var'                         => array( 'var(--wp--preset--duotone--blue-orange)', true ),
			'css-var-invalid-slug-chars'      => array( 'var(--wp--preset--duotone--.)', false ),
			'css-var-missing-end-parenthesis' => array( 'var(--wp--preset--duotone--blue-orange', false ),
			'invalid'                         => array( 'not a valid attribute', false ),
			'array-of-colors'                 => array( array( '#000000', '#ffffff' ), false ),
			'empty-array'                     => array( array(), false ),
		);
	}

	/**
	 * @dataProvider data_is_preset
	 */
	public function test_is_preset( $data_attr, $expected ) {
		$reflection = new ReflectionMethod( 'WP_Duotone_Gutenberg', 'is_preset' );
		if ( PHP_VERSION_ID < 80100 ) {
			$reflection->setAccessible( true );
		}

		$this->assertSame( $expected, $reflection->invoke( null, $data_attr ) );
	}

	public function data_get_custom_filter_id() {
		return array(
			'hex'               => array( array( '#000000', '#FFFFFF' ), 'wp-duotone-custom-000000-ffffff' ),
			'short-hex'         => array( array( '#000', '#fff' ), 'wp-duotone-custom-000000-ffffff' ),
			'rgb-and-hsl'       => array( array( 'rgb(255, 0, 0)', 'hsl(240, 100%, 50%)' ), 'wp-duotone-custom-ff0000-0000ff' ),
			'alpha'             => array( array( '#000000', 'rgba(255, 255, 255, 0.5)' ), 'wp-duotone-custom-000000-ffffff80' ),
			'three-colors'      => array( array( '#000', '#f00', '#fff' ), 'wp-duotone-custom-000000-ff0000-ffffff' ),
			'named-color'       => array( array( 'red', '#fff' ), null ),
			'markup'            => array( array( '#000', '<script>' ), null ),
			'trailing-newline'  => array( array( "#000\n", '#fff' ), null ),
			'nested-array'      => array( array( array( '#000' ), '#fff' ), null ),
			'single-color'      => array( array( '#000' ), null ),
			'associative-array' => array(
				array(
					'dark'  => '#000',
					'light' => '#fff',
				),
				null,
			),
			'string'            => array( 'var:preset|duotone|blue-orange', null ),
			'empty-array'       => array( array(), null ),
		);
	}

	/**
	 * @dataProvider data_get_custom_filter_id
	 *
	 * @covers ::get_custom_filter_id
	 */
	public function test_get_custom_filter_id( $colors, $expected ) {
		$this->assertSame( $expected, WP_Duotone_Gutenberg::get_custom_filter_id( $colors ) );
	}

	/**
	 * Runs a callback with the given user global styles, then resets the cached data.
	 *
	 * @param array    $styles   The user global styles.
	 * @param callable $callback Receives the reflected duotone properties.
	 * @return mixed The callback's return value.
	 */
	private function with_user_global_styles( $styles, $callback ) {
		$set_user_styles = static function ( $theme_json ) use ( $styles ) {
			return $theme_json->update_with(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => $styles,
				)
			);
		};
		$wp_duotone      = new WP_Duotone_Gutenberg();
		$properties      = array();
		foreach ( array( 'global_styles_presets', 'global_styles_block_names', 'global_styles_variation_filters', 'used_svg_filter_data', 'used_global_styles_presets', 'block_css_declarations' ) as $name ) {
			$properties[ $name ] = new ReflectionProperty( 'WP_Duotone_Gutenberg', $name );
			if ( PHP_VERSION_ID < 80100 ) {
				$properties[ $name ]->setAccessible( true );
			}
		}
		$reset = static function () use ( $properties, $wp_duotone ) {
			foreach ( $properties as $name => $property ) {
				$property->setValue( $wp_duotone, str_starts_with( $name, 'global_' ) ? null : array() );
			}
		};

		add_filter( 'wp_theme_json_data_user', $set_user_styles );
		WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
		$reset();

		$result = $callback( $properties );

		remove_filter( 'wp_theme_json_data_user', $set_user_styles );
		WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
		$reset();

		return $result;
	}

	/**
	 * Renders a block with the given user global styles, then resets the cached data.
	 *
	 * @param array $styles The user global styles.
	 * @param array $block  The parsed block.
	 * @return array The rendered block HTML, the footer assets, the used preset filter IDs and the block CSS rules.
	 */
	private function render_with_user_global_styles( $styles, $block ) {
		return $this->with_user_global_styles(
			$styles,
			static function ( $properties ) use ( $block ) {
				$block_content = '<figure class="wp-block-image size-full"><img src="/my-image.jpg" /></figure>';
				$html          = WP_Duotone_Gutenberg::render_duotone_support( $block_content, $block, new WP_Block( $block ) );
				$used_presets  = array_keys( $properties['used_global_styles_presets']->getValue() );
				$css_rules     = $properties['block_css_declarations']->getValue();

				ob_start();
				WP_Duotone_Gutenberg::output_footer_assets();
				$footer = ob_get_clean();

				return array( $html, $footer, $used_presets, $css_rules );
			}
		);
	}

	public function data_global_styles_duotone() {
		return array(
			'custom colors' => array( array( '#000000', '#ff0000' ), 'wp-duotone-custom-000000-ff0000', array() ),
			'preset'        => array( 'var:preset|duotone|blue-orange', 'wp-duotone-blue-orange', array( 'wp-duotone-blue-orange' ) ),
		);
	}

	/**
	 * The theme.json stylesheet applies a block type's duotone, so a block
	 * style variation can follow it at the same specificity. Only the SVG and
	 * the preset custom property come from here.
	 *
	 * @dataProvider data_global_styles_duotone
	 *
	 * @covers ::render_duotone_support
	 */
	public function test_gutenberg_render_duotone_support_global_styles_adds_no_class_or_block_css( $duotone, $filter_id, $expected_presets ) {
		list( $html, $footer, $used_presets, $css_rules ) = $this->render_with_user_global_styles(
			array(
				'blocks' => array(
					'core/image' => array(
						'filter' => array( 'duotone' => $duotone ),
					),
				),
			),
			array(
				'blockName' => 'core/image',
				'attrs'     => array(),
			)
		);

		$this->assertSame( '<figure class="wp-block-image size-full"><img src="/my-image.jpg" /></figure>', $html );
		$this->assertSame( array(), $css_rules );
		$this->assertStringContainsString( '<filter id="' . $filter_id . '">', $footer );
		$this->assertSame( $expected_presets, $used_presets );
	}

	/**
	 * @covers ::render_duotone_support
	 */
	public function test_gutenberg_render_duotone_support_instance_keeps_its_class_and_block_css_over_global_styles() {
		list( $html, , , $css_rules ) = $this->render_with_user_global_styles(
			array(
				'blocks' => array(
					'core/image' => array(
						'filter' => array( 'duotone' => 'var:preset|duotone|blue-orange' ),
					),
				),
			),
			array(
				'blockName' => 'core/image',
				'attrs'     => array( 'style' => array( 'color' => array( 'duotone' => array( '#000000', '#ff0000' ) ) ) ),
			)
		);

		$this->assertMatchesRegularExpression( '/class="wp-block-image size-full (wp-duotone-000000-ff0000-\d+)"/', $html );
		$this->assertCount( 1, $css_rules );
		$this->assertMatchesRegularExpression( '/^\.wp-duotone-000000-ff0000-\d+\.wp-block-image img/', $css_rules[0]['selector'] );
	}

	/**
	 * @covers ::render_duotone_support
	 */
	public function test_gutenberg_render_duotone_support_global_styles_variations() {
		register_block_style(
			'core/image',
			array(
				'name'  => 'duotone-preset',
				'label' => 'Duotone preset',
			)
		);
		register_block_style(
			'core/group',
			array(
				'name'  => 'duotone-section',
				'label' => 'Duotone section',
			)
		);

		list( $html, $footer, $used_presets ) = $this->render_with_user_global_styles(
			array(
				'blocks' => array(
					'core/image' => array(
						'variations' => array(
							'rounded'        => array(
								'filter' => array( 'duotone' => array( '#000000', '#ff0000' ) ),
							),
							'duotone-preset' => array(
								'filter' => array( 'duotone' => 'var:preset|duotone|midnight' ),
							),
						),
					),
					'core/cover' => array(
						'variations' => array(
							'rounded' => array(
								'filter' => array( 'duotone' => array( '#0000ff', '#ffffff' ) ),
							),
						),
					),
					'core/group' => array(
						'variations' => array(
							'duotone-section' => array(
								'blocks' => array(
									'core/image' => array(
										'filter' => array( 'duotone' => 'var:preset|duotone|blue-orange' ),
									),
								),
							),
						),
					),
				),
			),
			array(
				'blockName' => 'core/image',
				'attrs'     => array( 'className' => 'is-style-rounded' ),
			)
		);

		unregister_block_style( 'core/image', 'duotone-preset' );
		unregister_block_style( 'core/group', 'duotone-section' );

		// The variation CSS comes from theme.json, so the block gets no class.
		$this->assertSame( '<figure class="wp-block-image size-full"><img src="/my-image.jpg" /></figure>', $html );
		$this->assertStringContainsString( '<filter id="wp-duotone-custom-000000-ff0000">', $footer );
		$this->assertStringContainsString( '<filter id="wp-duotone-midnight">', $footer );
		$this->assertStringContainsString( '<filter id="wp-duotone-blue-orange">', $footer );
		$this->assertSame( array( 'wp-duotone-midnight', 'wp-duotone-blue-orange' ), $used_presets );
		$this->assertStringNotContainsString( 'wp-duotone-custom-0000ff-ffffff', $footer, 'A variation filter for another block type is not output.' );
	}

	/**
	 * @covers ::render_duotone_support
	 */
	public function test_gutenberg_render_duotone_support_global_styles_refs() {
		list( , $footer, $used_presets ) = $this->render_with_user_global_styles(
			array(
				'blocks' => array(
					'core/cover'               => array(
						'filter' => array( 'duotone' => 'var:preset|duotone|blue-orange' ),
					),
					'core/post-featured-image' => array(
						'filter' => array( 'duotone' => 'var:preset|duotone|midnight' ),
					),
					'core/image'               => array(
						'filter'     => array(
							'duotone' => array( 'ref' => 'styles.blocks.core/cover.filter.duotone' ),
						),
						'variations' => array(
							'rounded' => array(
								'filter' => array(
									'duotone' => array( 'ref' => 'styles.blocks.core/post-featured-image.filter.duotone' ),
								),
							),
						),
					),
				),
			),
			array(
				'blockName' => 'core/image',
				'attrs'     => array(),
			)
		);

		$this->assertStringContainsString( '<filter id="wp-duotone-blue-orange">', $footer );
		$this->assertStringContainsString( '<filter id="wp-duotone-midnight">', $footer );
		$this->assertEqualSets( array( 'wp-duotone-blue-orange', 'wp-duotone-midnight' ), $used_presets );
	}

	public function data_add_editor_settings_custom_filters() {
		return array(
			'classic theme' => array( 'default', 1 ),
			// Block themes get these SVGs from the JS Global Styles output.
			'block theme'   => array( 'block-theme', 0 ),
		);
	}

	/**
	 * @dataProvider data_add_editor_settings_custom_filters
	 *
	 * @covers ::add_editor_settings
	 *
	 * @param string $theme          The theme to switch to.
	 * @param int    $expected_count How many times each custom filter is expected.
	 */
	public function test_add_editor_settings_adds_custom_global_styles_filters_for_classic_themes( $theme, $expected_count ) {
		$theme_root                      = static function () {
			return realpath( __DIR__ . '/data/themedir1' );
		};
		$orig_theme_directories          = $GLOBALS['wp_theme_directories'];
		$GLOBALS['wp_theme_directories'] = array( WP_CONTENT_DIR . '/themes', $theme_root() );
		add_filter( 'theme_root', $theme_root );
		add_filter( 'stylesheet_root', $theme_root );
		add_filter( 'template_root', $theme_root );
		wp_clean_themes_cache();
		switch_theme( $theme );

		$assets = $this->with_user_global_styles(
			array(
				'blocks' => array(
					'core/image' => array(
						'filter'     => array( 'duotone' => array( '#000000', '#ff0000' ) ),
						'variations' => array(
							'rounded' => array(
								'filter' => array( 'duotone' => array( '#0000ff', '#ffffff' ) ),
							),
						),
					),
				),
			),
			static function () {
				$settings = WP_Duotone_Gutenberg::add_editor_settings( array() );
				$svgs     = wp_list_filter( $settings['styles'] ?? array(), array( '__unstableType' => 'svgs' ) );
				return implode( '', wp_list_pluck( $svgs, 'assets' ) );
			}
		);

		remove_filter( 'theme_root', $theme_root );
		remove_filter( 'stylesheet_root', $theme_root );
		remove_filter( 'template_root', $theme_root );
		$GLOBALS['wp_theme_directories'] = $orig_theme_directories;
		wp_clean_themes_cache();

		$this->assertSame( $expected_count, substr_count( $assets, '<filter id="wp-duotone-custom-000000-ff0000">' ), 'Block type filter' );
		$this->assertSame( $expected_count, substr_count( $assets, '<filter id="wp-duotone-custom-0000ff-ffffff">' ), 'Style variation filter' );
	}
}
