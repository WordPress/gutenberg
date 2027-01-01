<?php

/**
 * Test WP_Theme_JSON_Gutenberg class.
 *
 * @package gutenberg
 *
 * @covers WP_Theme_JSON_Gutenberg
 */

class WP_Theme_JSON_Gutenberg_Test extends WP_UnitTestCase {
	const FIT_CONTENT_EXCLUSIONS = ':not(.alignwide):not(.alignfull):not(.is-layout-flex > *):not(.is-layout-grid > *):not(.has-fit-text):where(.is-layout-flow > *, .wp-site-blocks > *, .wp-block-media-text__content > *)';

	/**
	 * Administrator ID.
	 *
	 * @var int
	 */
	private static $administrator_id;

	/**
	 * User ID.
	 *
	 * @var int
	 */
	private static $user_id;

	/**
	 * Base Styles.
	 *
	 * @var string
	 */
	private static $base_styles = ':where(body) { margin: 0; }.wp-site-blocks > .alignleft { float: left; margin-right: 2em; }.wp-site-blocks > .alignright { float: right; margin-left: 2em; }.wp-site-blocks > .aligncenter { justify-content: center; margin-left: auto; margin-right: auto; }:where(.is-layout-flex){gap: 0.5em;}:where(.is-layout-grid){gap: 0.5em;}.is-layout-flow > .alignleft{float: left;margin-left: 0;margin-right: 2em;}.is-layout-flow > .alignright{float: right;margin-left: 2em;margin-right: 0;}.is-layout-flow > .aligncenter{margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > .alignleft{float: left;margin-left: 0;margin-right: 2em;}.is-layout-constrained > .alignright{float: right;margin-left: 2em;margin-right: 0;}.is-layout-constrained > .aligncenter{margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > :where(:not(.alignleft):not(.alignright):not(.alignfull)){margin-left: auto !important;margin-right: auto !important;}body .is-layout-flex{display: flex;}.is-layout-flex{flex-wrap: wrap;align-items: center;}.is-layout-flex > :is(*, div){margin: 0;}body .is-layout-grid{display: grid;}.is-layout-grid > :is(*, div){margin: 0;}';

	public static function set_up_before_class() {
		parent::set_up_before_class();

		static::$administrator_id = self::factory()->user->create(
			array(
				'role' => 'administrator',
			)
		);

		if ( is_multisite() ) {
			grant_super_admin( self::$administrator_id );
		}

		static::$user_id = self::factory()->user->create();
	}

	public function tear_down() {
		$registry = WP_Block_Type_Registry::get_instance();

		if ( $registry->is_registered( 'test/feature-selector' ) ) {
			unregister_block_type( 'test/feature-selector' );
		}

		parent::tear_down();
	}

	/**
	 * Pretty print CSS in test assertions so that it provides a better diff when a test fails.
	 * Without this: the failing test outputs the entire css string as being different.
	 * With this: the failing test only highlights the specific CSS rule that is different.
	 *
	 * @param string $css A string of raw css with no line breaks.
	 * @return string The css with line breaks.
	 */
	private static function pretty_print_css( $css ) {
		$css = str_replace( '{', " {\n", $css );
		$css = str_replace( '}', "}\n\n", $css );
		$css = str_replace( ';', ";\n", $css );
		return $css;
	}

	/**
	 * Asserts that two CSS strings are equivalent, but outputs
	 * pretty printed test failures along with the raw css.
	 *
	 * - The pretty printed assertions are useful for understanding what actually changed.
	 * - The raw css is included as it's useful for updating the test case's expected CSS.
	 *
	 * Inspired by:
	 * https://stackoverflow.com/questions/6832263/phpunit-assertion-failed-but-i-want-to-continue-testing
	 *
	 * @param string $expected The expected CSS.
	 * @param string $actual   The actual CSS.
	 */
	private function assertSameCSS( $expected, $actual, $message = '' ) {
		$pretty_expected = self::pretty_print_css( $expected );
		$pretty_actual   = self::pretty_print_css( $actual );

		try {
			$this->assertSame( $pretty_expected, $pretty_actual, $message );
		} catch ( PHPUnit_Framework_ExpectationFailedException $e ) {
			// Test failures are thrown as exceptions by PHPUnit.
			// Catch the exception and re-throw it, but with the
			// raw css appended.
			$raw_actual_output =
				"\n\nIf the change is expected, update the test case to this CSS:\n$actual";
			throw new PHPUnit_Framework_ExpectationFailedException(
				"$e$raw_actual_output"
			);
		}
	}

	public function test_get_settings() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color'       => array(
						'custom' => false,
					),
					'layout'      => array(
						'contentSize' => 'value',
						'invalid/key' => 'value',
					),
					'invalid/key' => 'value',
					'blocks'      => array(
						'core/group' => array(
							'color'       => array(
								'custom' => false,
							),
							'invalid/key' => 'value',
						),
					),
				),
				'styles'   => array(
					'elements' => array(
						'link' => array(
							'color' => array(
								'text' => '#111',
							),
						),
					),
				),
			)
		);

		$actual = $theme_json->get_settings();

		$expected = array(
			'color'  => array(
				'custom' => false,
			),
			'layout' => array(
				'contentSize' => 'value',
			),
			'blocks' => array(
				'core/group' => array(
					'color' => array(
						'custom' => false,
					),
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_get_settings_block_visibility_allow_editing() {
		// Test that the value passes through the full sanitization pipeline,
		// including remove_insecure_properties (called when saving global styles).
		$theme_json_data = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'blockVisibility' => array(
					'allowEditing' => false,
				),
				'blocks'          => array(
					'core/group' => array(
						'blockVisibility' => array(
							'allowEditing' => true,
						),
					),
				),
			),
		);
		$sanitized       = WP_Theme_JSON_Gutenberg::remove_insecure_properties( $theme_json_data );
		$theme_json      = new WP_Theme_JSON_Gutenberg( $sanitized );
		$actual          = $theme_json->get_settings();

		$this->assertFalse( $actual['blockVisibility']['allowEditing'] );
		// The setting is global-only: block-scoped values are stripped during sanitization.
		$this->assertArrayNotHasKey( 'blockVisibility', $actual['blocks']['core/group'] ?? array() );
	}

	public function test_remove_insecure_properties_keeps_text_wrap() {
		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/list' => array(
							'typography' => array(
								'textWrap' => 'balance',
							),
						),
					),
				),
			)
		);

		$this->assertSame( 'balance', $actual['styles']['blocks']['core/list']['typography']['textWrap'] ?? null );
	}

	public function test_get_settings_presets_are_keyed_by_origin() {
		$default_origin = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color'       => array(
						'palette' => array(
							array(
								'slug'  => 'white',
								'color' => 'white',
							),
						),
					),
					'invalid/key' => 'value',
					'blocks'      => array(
						'core/group' => array(
							'color' => array(
								'palette' => array(
									array(
										'slug'  => 'white',
										'color' => 'white',
									),
								),
							),
						),
					),
				),
			),
			'default'
		);
		$no_origin      = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color'       => array(
						'palette' => array(
							array(
								'slug'  => 'black',
								'color' => 'black',
							),
						),
					),
					'invalid/key' => 'value',
					'blocks'      => array(
						'core/group' => array(
							'color' => array(
								'palette' => array(
									array(
										'slug'  => 'black',
										'color' => 'black',
									),
								),
							),
						),
					),
				),
			)
		);

		$actual_default   = $default_origin->get_raw_data();
		$actual_no_origin = $no_origin->get_raw_data();

		$expected_default   = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color'  => array(
					'palette' => array(
						'default' => array(
							array(
								'slug'  => 'white',
								'color' => 'white',
							),
						),
					),
				),
				'blocks' => array(
					'core/group' => array(
						'color' => array(
							'palette' => array(
								'default' => array(
									array(
										'slug'  => 'white',
										'color' => 'white',
									),
								),
							),
						),
					),
				),
			),
		);
		$expected_no_origin = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color'  => array(
					'palette' => array(
						'theme' => array(
							array(
								'slug'  => 'black',
								'color' => 'black',
							),
						),
					),
				),
				'blocks' => array(
					'core/group' => array(
						'color' => array(
							'palette' => array(
								'theme' => array(
									array(
										'slug'  => 'black',
										'color' => 'black',
									),
								),
							),
						),
					),
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected_default, $actual_default );
		$this->assertEqualSetsWithIndex( $expected_no_origin, $actual_no_origin );
	}

	public function test_get_settings_appearance_true_opts_in() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'appearanceTools' => true,
					'spacing'         => array(
						'blockGap' => false, // This should override appearanceTools.
					),
					'blocks'          => array(
						'core/paragraph' => array(
							'typography' => array(
								'lineHeight' => false,
							),
						),
						'core/group'     => array(
							'appearanceTools' => true,
							'typography'      => array(
								'lineHeight' => false, // This should override appearanceTools.
							),
							'spacing'         => array(
								'blockGap' => null,
							),
						),
					),
				),
			)
		);

		$actual   = $theme_json->get_settings();
		$expected = array(
			'background' => array(
				'backgroundImage' => true,
				'backgroundSize'  => true,
				'gradient'        => true,
			),
			'border'     => array(
				'width'  => true,
				'style'  => true,
				'radius' => true,
				'color'  => true,
			),
			'color'      => array(
				'link'    => true,
				'heading' => true,
				'button'  => true,
				'caption' => true,
			),
			'dimensions' => array(
				'aspectRatio' => true,
				'height'      => true,
				'minHeight'   => true,
				'minWidth'    => true,
				'width'       => true,
			),
			'position'   => array(
				'sticky' => true,
				'fixed'  => true,
			),
			'spacing'    => array(
				'blockGap' => false,
				'margin'   => true,
				'padding'  => true,
			),
			'transform'  => array(
				'rotate'    => true,
				'translate' => true,
				'scale'     => true,
			),
			'typography' => array(
				'lineHeight'  => true,
				'textColumns' => true,
			),
			'blocks'     => array(
				'core/paragraph' => array(
					'typography' => array(
						'lineHeight' => false,
					),
				),
				'core/group'     => array(
					'background' => array(
						'backgroundImage' => true,
						'backgroundSize'  => true,
						'gradient'        => true,
					),
					'border'     => array(
						'width'  => true,
						'style'  => true,
						'radius' => true,
						'color'  => true,
					),
					'color'      => array(
						'link'    => true,
						'heading' => true,
						'button'  => true,
						'caption' => true,
					),
					'dimensions' => array(
						'aspectRatio' => true,
						'height'      => true,
						'minHeight'   => true,
						'minWidth'    => true,
						'width'       => true,
					),
					'position'   => array(
						'sticky' => true,
						'fixed'  => true,
					),
					'spacing'    => array(
						'blockGap' => false,
						'margin'   => true,
						'padding'  => true,
					),
					'transform'  => array(
						'rotate'    => true,
						'translate' => true,
						'scale'     => true,
					),
					'typography' => array(
						'lineHeight'  => false,
						'textColumns' => true,
					),
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_get_settings_appearance_false_does_not_opt_in() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'appearanceTools' => false,
					'border'          => array(
						'width' => true,
					),
					'blocks'          => array(
						'core/paragraph' => array(
							'typography' => array(
								'lineHeight' => false,
							),
						),
						'core/group'     => array(
							'typography' => array(
								'lineHeight' => false,
							),
						),
					),
				),
			)
		);

		$actual   = $theme_json->get_settings();
		$expected = array(
			'appearanceTools' => false,
			'border'          => array(
				'width' => true,
			),
			'blocks'          => array(
				'core/paragraph' => array(
					'typography' => array(
						'lineHeight' => false,
					),
				),
				'core/group'     => array(
					'typography' => array(
						'lineHeight' => false,
					),
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_get_stylesheet() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color'      => array(
						'text'      => 'value',
						'palette'   => array(
							array(
								'slug'  => 'grey',
								'color' => 'grey',
							),
						),
						'gradients' => array(
							array(
								'gradient' => 'linear-gradient(135deg,rgba(0,0,0) 0%,rgb(0,0,0) 100%)',
								'name'     => 'Custom gradient',
								'slug'     => 'custom-gradient',
							),
						),
						'duotone'   => array(
							array(
								'colors' => array( '#333333', '#aaaaaa' ),
								'name'   => 'Custom Duotone',
								'slug'   => 'custom-duotone',
							),
						),
					),
					'typography' => array(
						'fontFamilies' => array(
							array(
								'name'       => 'Arial',
								'slug'       => 'arial',
								'fontFamily' => 'Arial, serif',
							),
						),
						'fontSizes'    => array(
							array(
								'slug' => 'small',
								'size' => '14px',
							),
							array(
								'slug' => 'big',
								'size' => '41px',
							),
						),
					),
					'misc'       => 'value',
					'blocks'     => array(
						'core/group' => array(
							'custom' => array(
								'base-font'   => 16,
								'line-height' => array(
									'small'  => 1.2,
									'medium' => 1.4,
									'large'  => 1.8,
								),
							),
						),
					),
				),
				'styles'   => array(
					'color'    => array(
						'text' => 'var:preset|color|grey',
					),
					'misc'     => 'value',
					'elements' => array(
						'link'   => array(
							'color' => array(
								'text'       => '#111',
								'background' => '#333',
							),
						),
						'button' => array(
							'shadow' => '10px 10px 5px 0px rgba(0,0,0,0.66)',
						),
					),
					'blocks'   => array(
						'core/cover'        => array(
							'dimensions' => array(
								'aspectRatio' => '16/9',
							),
						),
						'core/group'        => array(
							'color'      => array(
								'gradient' => 'var:preset|gradient|custom-gradient',
							),
							'border'     => array(
								'radius' => '10px',
							),
							'dimensions' => array(
								'minHeight' => '50vh',
							),
							'elements'   => array(
								'link' => array(
									'color' => array(
										'text' => '#111',
									),
								),
							),
							'spacing'    => array(
								'padding' => '24px',
							),
						),
						'core/heading'      => array(
							'color'      => array(
								'text' => '#123456',
							),
							'typography' => array(
								'textWrap' => 'balance',
							),
							'elements'   => array(
								'link' => array(
									'color'      => array(
										'text'       => '#111',
										'background' => '#333',
									),
									'typography' => array(
										'fontSize' => '60px',
									),
								),
							),
						),
						'core/media-text'   => array(
							'typography' => array(
								'textAlign' => 'center',
							),
						),
						'core/paragraph'    => array(
							'typography' => array(
								'textShadow' => '1px 1px 2px rgba(0,0,0,0.3)',
							),
						),
						'core/post-date'    => array(
							'color'    => array(
								'text' => '#123456',
							),
							'elements' => array(
								'link' => array(
									'color' => array(
										'background' => '#777',
										'text'       => '#555',
									),
								),
							),
						),
						'core/post-excerpt' => array(
							'typography' => array(
								'textColumns' => 2,
							),
						),
						'core/image'        => array(
							'border'  => array(
								'radius' => array(
									'topLeft'     => '10px',
									'bottomRight' => '1em',
								),
							),
							'spacing' => array(
								'margin' => array(
									'bottom' => '30px',
								),
							),
							'filter'  => array(
								'duotone' => 'var:preset|duotone|custom-duotone',
							),
						),
					),
					'spacing'  => array(
						'blockGap' => '24px',
					),
				),
				'misc'     => 'value',
			)
		);

		$variables = ':root{--wp--preset--color--grey: grey;--wp--preset--gradient--custom-gradient: linear-gradient(135deg,rgba(0,0,0) 0%,rgb(0,0,0) 100%);--wp--preset--font-size--small: 14px;--wp--preset--font-size--big: 41px;--wp--preset--font-family--arial: Arial, serif;}.wp-block-group{--wp--custom--base-font: 16;--wp--custom--line-height--small: 1.2;--wp--custom--line-height--medium: 1.4;--wp--custom--line-height--large: 1.8;}';
		$styles    = static::$base_styles . 'body{color: var(--wp--preset--color--grey);}a:where(:not(.wp-element-button)){background-color: #333;color: #111;}:root :where(.wp-element-button, .wp-block-button__link){box-shadow: 10px 10px 5px 0px rgba(0,0,0,0.66);}:root :where(.wp-block-cover){min-height: unset;aspect-ratio: 16/9;}:root :where(.wp-block-group){background: var(--wp--preset--gradient--custom-gradient);border-radius: 10px;min-height: 50vh;padding: 24px;}:root :where(.wp-block-group a:where(:not(.wp-element-button))){color: #111;}:root :where(.wp-block-heading){color: #123456;text-wrap: balance;}:root :where(.wp-block-heading a:where(:not(.wp-element-button))){background-color: #333;color: #111;font-size: 60px;}:root :where(.wp-block-media-text){text-align: center;}:root :where(p){text-shadow: 1px 1px 2px rgba(0,0,0,0.3);}:root :where(.wp-block-post-date){color: #123456;}:root :where(.wp-block-post-date a:where(:not(.wp-element-button))){background-color: #777;color: #555;}:root :where(.wp-block-post-excerpt){column-count: 2;}:root :where(.wp-block-image){margin-bottom: 30px;}:root :where(.wp-block-image img, .wp-block-image .wp-block-image__crop-area, .wp-block-image .components-placeholder){border-top-left-radius: 10px;border-bottom-right-radius: 1em;}:root :where(.wp-block-image img, .wp-block-image .components-placeholder){filter: var(--wp--preset--duotone--custom-duotone);}';
		$presets   = '.has-grey-color{color: var(--wp--preset--color--grey) !important;}.has-grey-background-color{background-color: var(--wp--preset--color--grey) !important;}.has-grey-border-color{border-color: var(--wp--preset--color--grey) !important;}.has-custom-gradient-gradient-background{background: var(--wp--preset--gradient--custom-gradient) !important;}.has-small-font-size{font-size: var(--wp--preset--font-size--small) !important;}.has-big-font-size{font-size: var(--wp--preset--font-size--big) !important;}.has-arial-font-family{font-family: var(--wp--preset--font-family--arial) !important;}';
		$all       = $variables . $styles . $presets;

		$this->assertSameCSS( $variables, $theme_json->get_stylesheet( array( 'variables' ) ) );
		$this->assertSameCSS( $styles, $theme_json->get_stylesheet( array( 'styles' ) ) );
		$this->assertSameCSS( $presets, $theme_json->get_stylesheet( array( 'presets' ) ) );
		$this->assertSameCSS( $all, $theme_json->get_stylesheet() );
	}

	public function test_get_styles_for_block_support_for_shorthand_and_longhand_values() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/group' => array(
							'border'  => array(
								'radius' => '10px',
							),
							'spacing' => array(
								'padding' => '24px',
								'margin'  => '1em',
							),
						),
						'core/image' => array(
							'border'  => array(
								'radius' => array(
									'topLeft'     => '10px',
									'bottomRight' => '1em',
								),
							),
							'spacing' => array(
								'padding' => array(
									'top' => '15px',
								),
								'margin'  => array(
									'bottom' => '30px',
								),
							),
						),
					),
				),
			)
		);

		$group_node = array(
			'name'      => 'core/group',
			'path'      => array( 'styles', 'blocks', 'core/group' ),
			'selector'  => '.wp-block-group',
			'selectors' => array(
				'root' => '.wp-block-group',
			),
		);
		$image_node = array(
			'name'      => 'core/image',
			'path'      => array( 'styles', 'blocks', 'core/image' ),
			'selector'  => '.wp-block-image',
			'selectors' => array(
				'root'   => '.wp-block-image',
				'border' => '.wp-block-image img, .wp-block-image .wp-block-image__crop-area, .wp-block-image .components-placeholder',
			),
		);

		$group_styles = ':root :where(.wp-block-group){border-radius: 10px;margin: 1em;padding: 24px;}';
		$image_styles = ':root :where(.wp-block-image){margin-bottom: 30px;padding-top: 15px;}:root :where(.wp-block-image img, .wp-block-image .wp-block-image__crop-area, .wp-block-image .components-placeholder){border-top-left-radius: 10px;border-bottom-right-radius: 1em;}';
		$this->assertSameCSS( $group_styles, $theme_json->get_styles_for_block( $group_node ) );
		$this->assertSameCSS( $image_styles, $theme_json->get_styles_for_block( $image_node ) );
	}

	public function test_get_stylesheet_skips_disabled_protected_properties() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'spacing' => array(
						'blockGap' => null,
					),
				),
				'styles'   => array(
					'spacing' => array(
						'blockGap' => '1em',
					),
					'blocks'  => array(
						'core/columns' => array(
							'spacing' => array(
								'blockGap' => '24px',
							),
						),
					),
				),
			)
		);

		$expected = static::$base_styles . ':where(.wp-block-columns.is-layout-flex){gap: 2em;}:where(.wp-block-columns.is-layout-grid){gap: 2em;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet() );
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ) ) );
	}

	public function test_get_stylesheet_renders_enabled_protected_properties() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'spacing' => array(
						'blockGap' => true,
					),
				),
				'styles'   => array(
					'spacing' => array(
						'blockGap' => '1em',
					),
				),
			)
		);

		$expected = ':where(body) { margin: 0; }.wp-site-blocks > .alignleft { float: left; margin-right: 2em; }.wp-site-blocks > .alignright { float: right; margin-left: 2em; }.wp-site-blocks > .aligncenter { justify-content: center; margin-left: auto; margin-right: auto; }:where(.wp-site-blocks) > * { margin-block-start: 1em; margin-block-end: 0; }:where(.wp-site-blocks) > :first-child { margin-block-start: 0; }:where(.wp-site-blocks) > :last-child { margin-block-end: 0; }:root { --wp--style--block-gap: 1em; }:root :where(.is-layout-flow) > :first-child{margin-block-start: 0;}:root :where(.is-layout-flow) > :last-child{margin-block-end: 0;}:root :where(.is-layout-flow) > *{margin-block-start: 1em;margin-block-end: 0;}:root :where(.is-layout-constrained) > :first-child{margin-block-start: 0;}:root :where(.is-layout-constrained) > :last-child{margin-block-end: 0;}:root :where(.is-layout-constrained) > *{margin-block-start: 1em;margin-block-end: 0;}:root :where(.is-layout-flex){gap: 1em;}:root :where(.is-layout-grid){gap: 1em;}.is-layout-flow > .alignleft{float: left;margin-left: 0;margin-right: 2em;}.is-layout-flow > .alignright{float: right;margin-left: 2em;margin-right: 0;}.is-layout-flow > .aligncenter{margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > .alignleft{float: left;margin-left: 0;margin-right: 2em;}.is-layout-constrained > .alignright{float: right;margin-left: 2em;margin-right: 0;}.is-layout-constrained > .aligncenter{margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > :where(:not(.alignleft):not(.alignright):not(.alignfull)){margin-left: auto !important;margin-right: auto !important;}body .is-layout-flex{display: flex;}.is-layout-flex{flex-wrap: wrap;align-items: center;}.is-layout-flex > :is(*, div){margin: 0;}body .is-layout-grid{display: grid;}.is-layout-grid > :is(*, div){margin: 0;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet() );
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ) ) );
	}

	public function test_get_stylesheet_preset_classes_work_with_compounded_selectors() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'blocks' => array(
						'core/heading' => array(
							'color' => array(
								'palette' => array(
									array(
										'slug'  => 'white',
										'color' => '#fff',
									),
								),
							),
						),
					),
				),
			)
		);

		$this->assertSameCSS(
			':where(.wp-block-heading).has-white-color{color: var(--wp--preset--color--white) !important;}:where(.wp-block-heading).has-white-background-color{background-color: var(--wp--preset--color--white) !important;}:where(.wp-block-heading).has-white-border-color{border-color: var(--wp--preset--color--white) !important;}',
			$theme_json->get_stylesheet( array( 'presets' ) )
		);
	}

	public function test_get_stylesheet_preset_css_vars_use_feature_selector() {
		register_block_type(
			'test/feature-selector',
			array(
				'api_version' => 3,
				'selectors'   => array(
					'root'       => '.wp-block-test-feature-selector .wp-block-test-feature-selector__inner',
					'dimensions' => array(
						'root' => '.wp-block-test-feature-selector',
					),
				),
			)
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'blocks' => array(
						'test/feature-selector' => array(
							'dimensions' => array(
								'dimensionSizes' => array(
									array(
										'slug' => '25',
										'size' => '25%',
									),
									array(
										'slug' => '50',
										'size' => '50%',
									),
								),
							),
						),
					),
				),
			)
		);

		$variables = $theme_json->get_stylesheet( array( 'variables' ) );

		// Dimension preset CSS vars should be on the feature selector,
		// not the block's root selector.
		$this->assertStringContainsString(
			'.wp-block-test-feature-selector{--wp--preset--dimension--25: 25%;--wp--preset--dimension--50: 50%;}',
			$variables
		);
		$this->assertStringNotContainsString(
			'.wp-block-test-feature-selector .wp-block-test-feature-selector__inner{--wp--preset--dimension',
			$variables
		);
	}

	public function test_get_stylesheet_preset_rules_come_after_block_rules() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'blocks' => array(
						'core/group' => array(
							'color' => array(
								'palette' => array(
									array(
										'slug'  => 'grey',
										'color' => 'grey',
									),
								),
							),
						),
					),
				),
				'styles'   => array(
					'blocks' => array(
						'core/group' => array(
							'color' => array(
								'text' => 'red',
							),
						),
					),
				),
			)
		);

		$styles    = ':root :where(.wp-block-group){color: red;}';
		$presets   = ':where(.wp-block-group).has-grey-color{color: var(--wp--preset--color--grey) !important;}:where(.wp-block-group).has-grey-background-color{background-color: var(--wp--preset--color--grey) !important;}:where(.wp-block-group).has-grey-border-color{border-color: var(--wp--preset--color--grey) !important;}';
		$variables = '.wp-block-group{--wp--preset--color--grey: grey;}';

		$all = $variables . $styles . $presets;

		$this->assertSameCSS( $all, $theme_json->get_stylesheet( array( 'styles', 'presets', 'variables' ), null, array( 'skip_root_layout_styles' => true ) ) );
		$this->assertSameCSS( $styles, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
		$this->assertSameCSS( $presets, $theme_json->get_stylesheet( array( 'presets' ) ) );
		$this->assertSameCSS( $variables, $theme_json->get_stylesheet( array( 'variables' ) ) );
	}

	public function test_get_stylesheet_generates_proper_classes_and_css_vars_from_slugs() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color'  => array(
						'palette' => array(
							array(
								'slug'  => 'grey',
								'color' => 'grey',
							),
							array(
								'slug'  => 'dark grey',
								'color' => 'grey',
							),
							array(
								'slug'  => 'light-grey',
								'color' => 'grey',
							),
							array(
								'slug'  => 'white2black',
								'color' => 'grey',
							),
						),
					),
					'custom' => array(
						'white2black' => 'value',
					),
				),
			)
		);

		$this->assertSameCSS(
			'.has-grey-color{color: var(--wp--preset--color--grey) !important;}.has-dark-grey-color{color: var(--wp--preset--color--dark-grey) !important;}.has-light-grey-color{color: var(--wp--preset--color--light-grey) !important;}.has-white-2-black-color{color: var(--wp--preset--color--white-2-black) !important;}.has-grey-background-color{background-color: var(--wp--preset--color--grey) !important;}.has-dark-grey-background-color{background-color: var(--wp--preset--color--dark-grey) !important;}.has-light-grey-background-color{background-color: var(--wp--preset--color--light-grey) !important;}.has-white-2-black-background-color{background-color: var(--wp--preset--color--white-2-black) !important;}.has-grey-border-color{border-color: var(--wp--preset--color--grey) !important;}.has-dark-grey-border-color{border-color: var(--wp--preset--color--dark-grey) !important;}.has-light-grey-border-color{border-color: var(--wp--preset--color--light-grey) !important;}.has-white-2-black-border-color{border-color: var(--wp--preset--color--white-2-black) !important;}',
			$theme_json->get_stylesheet( array( 'presets' ) )
		);
		$this->assertSameCSS(
			':root{--wp--preset--color--grey: grey;--wp--preset--color--dark-grey: grey;--wp--preset--color--light-grey: grey;--wp--preset--color--white-2-black: grey;--wp--custom--white-2-black: value;}',
			$theme_json->get_stylesheet( array( 'variables' ) )
		);
	}

	/**
	 * References to presets (`var:preset|type|slug`) are converted using the
	 * same kebab-cased slug as the custom properties generated from the
	 * presets, so both sides match for slugs that change when kebab-cased.
	 */
	public function test_get_stylesheet_kebab_cases_preset_reference_slugs() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'typography' => array(
						'fontFamilies' => array(
							array(
								'name'       => 'N27',
								'slug'       => 'n27',
								'fontFamily' => 'N27, sans-serif',
							),
						),
					),
					'spacing'    => array(
						'spacingSizes' => array(
							array(
								'name' => 'Small 2',
								'slug' => 'small2',
								'size' => '8px',
							),
						),
					),
					'color'      => array(
						'duotone' => array(
							array(
								'colors' => array( '#000000', '#ffffff' ),
								'name'   => 'Blue Orange 2',
								'slug'   => 'blueOrange2',
							),
						),
					),
				),
				'styles'   => array(
					'typography' => array(
						'fontFamily' => 'var:preset|font-family|n27',
					),
					'spacing'    => array(
						'padding' => array(
							'top' => 'var:preset|spacing|small2',
						),
					),
					'blocks'     => array(
						'core/image' => array(
							'filter' => array(
								'duotone' => 'var:preset|duotone|blueOrange2',
							),
						),
					),
				),
			)
		);

		$stylesheet = $theme_json->get_stylesheet();

		// The custom properties generated from the presets kebab-case the slug.
		$this->assertStringContainsString(
			'--wp--preset--font-family--n-27: N27, sans-serif',
			$stylesheet
		);
		// References resolve to the same kebab-cased custom property names.
		$this->assertStringContainsString(
			'font-family: var(--wp--preset--font-family--n-27)',
			$stylesheet
		);
		$this->assertStringContainsString(
			'padding-top: var(--wp--preset--spacing--small-2)',
			$stylesheet
		);
		$this->assertStringContainsString(
			'var(--wp--preset--duotone--blue-orange-2)',
			$stylesheet
		);
	}

	public function test_get_styles_for_block_handles_whitelisted_element_pseudo_selectors() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'elements' => array(
						'link' => array(
							'color'  => array(
								'text'       => 'green',
								'background' => 'red',
							),
							':hover' => array(
								'color'      => array(
									'text'       => 'red',
									'background' => 'green',
								),
								'typography' => array(
									'textTransform' => 'uppercase',
									'fontSize'      => '10em',
								),
							),
							':focus' => array(
								'color' => array(
									'text'       => 'yellow',
									'background' => 'black',
								),
							),
						),
					),
				),
			)
		);

		$link_node  = array(
			'path'     => array( 'styles', 'elements', 'link' ),
			'selector' => 'a:where(:not(.wp-element-button))',
		);
		$hover_node = array(
			'path'     => array( 'styles', 'elements', 'link' ),
			'selector' => 'a:where(:not(.wp-element-button)):hover',
		);
		$focus_node = array(
			'path'     => array( 'styles', 'elements', 'link' ),
			'selector' => 'a:where(:not(.wp-element-button)):focus',
		);

		$link_style  = 'a:where(:not(.wp-element-button)){background-color: red;color: green;}';
		$hover_style = ':root :where(a:where(:not(.wp-element-button)):hover){background-color: green;color: red;font-size: 10em;text-transform: uppercase;}';
		$focus_style = ':root :where(a:where(:not(.wp-element-button)):focus){background-color: black;color: yellow;}';

		$this->assertSameCSS( $link_style, $theme_json->get_styles_for_block( $link_node ) );
		$this->assertSameCSS( $hover_style, $theme_json->get_styles_for_block( $hover_node ) );
		$this->assertSameCSS( $focus_style, $theme_json->get_styles_for_block( $focus_node ) );
	}

	public function test_get_styles_for_block_responsive_feature_selector_not_duplicated_on_base_selector() {
		register_block_type(
			'test/responsive-feature',
			array(
				'api_version' => 3,
				'selectors'   => array(
					'root'  => '.wp-block-test-responsive-feature',
					'color' => '.wp-block-test-responsive-feature .color-target',
				),
			)
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'test/responsive-feature' => array(
							'@mobile' => array(
								'color' => array(
									'text' => 'red',
								),
							),
						),
					),
				),
			)
		);

		$base_metadata = array(
			'name'      => 'test/responsive-feature',
			'path'      => array( 'styles', 'blocks', 'test/responsive-feature' ),
			'selector'  => '.wp-block-test-responsive-feature',
			'selectors' => array(
				'color' => '.wp-block-test-responsive-feature .color-target',
			),
		);

		$mobile_metadata = array(
			'name'        => 'test/responsive-feature',
			'path'        => array( 'styles', 'blocks', 'test/responsive-feature', '@mobile' ),
			'selector'    => '.wp-block-test-responsive-feature',
			'selectors'   => array(
				'color' => '.wp-block-test-responsive-feature .color-target',
			),
			'media_query' => '@media (width <= 480px)',
		);

		$actual_styles  = $theme_json->get_styles_for_block( $base_metadata );
		$actual_styles .= $theme_json->get_styles_for_block( $mobile_metadata );

		unregister_block_type( 'test/responsive-feature' );

		$this->assertStringContainsString(
			'@media (width <= 480px){:root :where(.wp-block-test-responsive-feature .color-target){color: red;}}',
			$actual_styles
		);
		$this->assertStringNotContainsString(
			'@media (width <= 480px){:root :where(.wp-block-test-responsive-feature){color: red;}}',
			$actual_styles
		);
	}

	public function test_get_viewport_media_queries_uses_valid_custom_breakpoint_without_merging_defaults() {
		$this->assertSame(
			array(
				'@mobile'  => '@media (width <= 640px)',
				'@desktop' => '@media (width > 640px)',
			),
			WP_Theme_JSON_Gutenberg::get_viewport_media_queries(
				array(
					'mobile'  => ' 640px ',
					'tablet'  => 'calc(100% - 1rem)',
					'desktop' => '1200px',
				),
				array(
					'include_desktop' => true,
				)
			)
		);
	}

	public function test_gutenberg_get_viewport_media_queries_returns_media_queries() {
		$this->assertSame(
			array(
				'@mobile'  => '@media (width <= 640px)',
				'@tablet'  => '@media (640px < width <= 960px)',
				'@desktop' => '@media (width > 960px)',
			),
			gutenberg_get_viewport_media_queries(
				array(
					'mobile' => '640px',
					'tablet' => '960px',
				),
				array(
					'include_desktop' => true,
				)
			)
		);
	}

	public function test_get_viewport_media_queries_uses_defaults_when_no_custom_breakpoints_are_valid() {
		$this->assertSame(
			array(
				'@mobile'  => '@media (width <= 480px)',
				'@tablet'  => '@media (480px < width <= 782px)',
				'@desktop' => '@media (width > 782px)',
			),
			WP_Theme_JSON_Gutenberg::get_viewport_media_queries(
				array(
					'mobile' => '100%',
					'tablet' => 'auto',
				),
				array(
					'include_desktop' => true,
				)
			)
		);
	}

	public function test_get_viewport_media_queries_uses_valid_tablet_breakpoint_with_single_max_width_query_when_mobile_is_invalid() {
		$this->assertSame(
			array(
				'@tablet'  => '@media (width <= 64rem)',
				'@desktop' => '@media (width > 64rem)',
			),
			WP_Theme_JSON_Gutenberg::get_viewport_media_queries(
				array(
					'mobile' => '100%',
					'tablet' => '64rem',
				),
				array(
					'include_desktop' => true,
				)
			)
		);
	}

	public function test_viewport_settings_preserve_valid_tablet_breakpoint_when_mobile_is_invalid() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'viewport' => array(
						'mobile' => '100%',
						'tablet' => '64rem',
					),
				),
			)
		);

		$this->assertSame(
			array(
				'tablet' => '64rem',
			),
			$theme_json->get_raw_data()['settings']['viewport']
		);
	}

	public function test_viewport_settings_use_defaults_when_no_custom_breakpoints_are_valid() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'viewport' => array(
						'mobile'  => '100%',
						'tablet'  => 'auto',
						'desktop' => '1200px',
					),
				),
			)
		);

		$this->assertSame(
			array(
				'mobile' => '480px',
				'tablet' => '782px',
			),
			$theme_json->get_raw_data()['settings']['viewport']
		);
	}

	public function test_get_viewport_media_queries_omits_tablet_when_its_breakpoint_is_not_larger_than_mobile() {
		$this->assertSame(
			array(
				'@mobile'  => '@media (width <= 64rem)',
				'@desktop' => '@media (width > 64rem)',
			),
			WP_Theme_JSON_Gutenberg::get_viewport_media_queries(
				array(
					'mobile' => '64rem',
					'tablet' => '40rem',
				),
				array(
					'include_desktop' => true,
				)
			)
		);
	}

	public function test_get_stylesheet_uses_custom_viewport_breakpoints_for_responsive_block_styles() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'viewport' => array(
						'mobile' => '640px',
						'tablet' => '960px',
					),
				),
				'styles'   => array(
					'blocks' => array(
						'core/group' => array(
							'@mobile' => array(
								'color' => array(
									'text' => 'red',
								),
							),
							'@tablet' => array(
								'color' => array(
									'text' => 'blue',
								),
							),
						),
					),
				),
			)
		);

		$stylesheet = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );

		$this->assertStringContainsString(
			'@media (width <= 640px){:root :where(.wp-block-group){color: red;}}',
			$stylesheet
		);
		$this->assertStringContainsString(
			'@media (640px < width <= 960px){:root :where(.wp-block-group){color: blue;}}',
			$stylesheet
		);
	}

	/**
	 * Builds a Paragraph stylesheet with a text gradient and the given states.
	 *
	 * @param array $state_styles State styles to merge into the block styles.
	 * @return string Generated stylesheet.
	 */
	private function get_text_clip_stylesheet( $state_styles ) {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array( 'viewport' => array( 'mobile' => '480px' ) ),
				'styles'   => array(
					'blocks' => array(
						'core/paragraph' => array_merge(
							array(
								'background' => array(
									'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
									'backgroundClip' => 'text',
								),
							),
							$state_styles
						),
					),
				),
			)
		);

		return $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );
	}

	public function test_breakpoint_escaping_a_text_clip_clears_the_inherited_gradient() {
		$stylesheet = $this->get_text_clip_stylesheet(
			array(
				'@mobile' => array(
					'background' => array( 'backgroundClip' => 'border-box' ),
				),
			)
		);

		$this->assertStringContainsString(
			'@media (width <= 480px){:root :where(p){background-clip: border-box;-webkit-text-fill-color: currentColor;background-image: unset;}}',
			$stylesheet
		);
	}

	public function test_breakpoint_painting_its_own_background_keeps_it() {
		$stylesheet = $this->get_text_clip_stylesheet(
			array(
				'@mobile' => array(
					'background' => array(
						'gradient'       => 'linear-gradient(135deg,#00ff00,#ffff00)',
						'backgroundClip' => 'border-box',
					),
				),
			)
		);

		$this->assertStringNotContainsString( 'background-image: unset', $stylesheet );
	}

	public function test_breakpoint_text_color_under_a_text_clip_gets_its_fill_back() {
		$stylesheet = $this->get_text_clip_stylesheet(
			array( '@mobile' => array( 'color' => array( 'text' => '#00ff00' ) ) )
		);

		$this->assertStringContainsString(
			'@media (width <= 480px){:root :where(p){color: #00ff00;-webkit-text-fill-color: currentColor;}}',
			$stylesheet
		);
	}

	public function test_breakpoint_keeping_the_text_clip_needs_no_escape() {
		$stylesheet = $this->get_text_clip_stylesheet(
			array(
				'@mobile' => array(
					'background' => array(
						'gradient'       => 'linear-gradient(135deg,#00ff00,#ffff00)',
						'backgroundClip' => 'text',
					),
				),
			)
		);

		$this->assertStringNotContainsString( 'background-image: unset', $stylesheet );
		$this->assertStringNotContainsString( '-webkit-text-fill-color: currentColor', $stylesheet );
	}

	public function test_breakpoint_element_styles_read_the_element_clip() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array( 'viewport' => array( 'mobile' => '480px' ) ),
				'styles'   => array(
					'blocks' => array(
						'core/group' => array(
							'elements' => array(
								'link' => array(
									'background' => array(
										'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
										'backgroundClip' => 'text',
									),
								),
							),
							'@mobile'  => array(
								'elements' => array(
									'link' => array( 'color' => array( 'text' => '#00ff00' ) ),
								),
							),
						),
					),
				),
			)
		);

		$stylesheet = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );

		// The state key sits in the middle of this node's path, not at its end.
		$this->assertStringContainsString(
			'@media (width <= 480px){:root :where(.wp-block-group a:where(:not(.wp-element-button))){color: #00ff00;-webkit-text-fill-color: currentColor;}}',
			$stylesheet
		);
	}

	public function test_breakpoint_variation_styles_read_the_variation_clip() {
		register_block_style(
			'core/group',
			array(
				'name'  => 'flashy',
				'label' => 'Flashy',
			)
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array( 'viewport' => array( 'mobile' => '480px' ) ),
				'styles'   => array(
					'blocks' => array(
						'core/group' => array(
							'variations' => array(
								'flashy' => array(
									'background' => array(
										'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
										'backgroundClip' => 'text',
									),
									'@mobile'    => array(
										'background' => array( 'backgroundClip' => 'border-box' ),
									),
								),
							),
						),
					),
				),
			)
		);

		$actual_styles = $theme_json->get_styles_for_block(
			array(
				'name'       => 'core/group',
				'path'       => array( 'styles', 'blocks', 'core/group' ),
				'selector'   => '.wp-block-group',
				'css'        => '.wp-block-group',
				'variations' => array(
					array(
						'path'     => array( 'styles', 'blocks', 'core/group', 'variations', 'flashy' ),
						'selector' => '.is-style-flashy.wp-block-group',
					),
				),
			)
		);

		unregister_block_style( 'core/group', 'flashy' );

		$this->assertStringContainsString(
			'@media (width <= 480px){:root :where(.is-style-flashy.wp-block-group){background-clip: border-box;-webkit-text-fill-color: currentColor;background-image: unset;}}',
			$actual_styles
		);
	}

	public function test_breakpoint_variation_styles_read_the_block_clip() {
		register_block_style(
			'core/group',
			array(
				'name'  => 'flashy',
				'label' => 'Flashy',
			)
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array( 'viewport' => array( 'mobile' => '480px' ) ),
				'styles'   => array(
					'blocks' => array(
						'core/group' => array(
							'background' => array(
								'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
								'backgroundClip' => 'text',
							),
							'variations' => array(
								'flashy' => array(
									'@mobile' => array(
										'background' => array( 'backgroundClip' => 'border-box' ),
									),
								),
							),
						),
					),
				),
			)
		);

		$actual_styles = $theme_json->get_styles_for_block(
			array(
				'name'       => 'core/group',
				'path'       => array( 'styles', 'blocks', 'core/group' ),
				'selector'   => '.wp-block-group',
				'css'        => '.wp-block-group',
				'variations' => array(
					array(
						'path'     => array( 'styles', 'blocks', 'core/group', 'variations', 'flashy' ),
						'selector' => '.is-style-flashy.wp-block-group',
					),
				),
			)
		);

		unregister_block_style( 'core/group', 'flashy' );

		$this->assertStringContainsString(
			'@media (width <= 480px){:root :where(.is-style-flashy.wp-block-group){background-clip: border-box;-webkit-text-fill-color: currentColor;background-image: unset;}}',
			$actual_styles
		);
	}

	public function test_variation_pseudo_state_reads_the_block_clip() {
		register_block_style(
			'core/button',
			array(
				'name'  => 'flashy',
				'label' => 'Flashy',
			)
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/button' => array(
							'background' => array(
								'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
								'backgroundClip' => 'text',
							),
							'variations' => array(
								'flashy' => array(
									':hover' => array(
										'background' => array( 'backgroundClip' => 'border-box' ),
									),
								),
							),
						),
					),
				),
			)
		);

		$actual_styles = $theme_json->get_styles_for_block(
			array(
				'name'       => 'core/button',
				'path'       => array( 'styles', 'blocks', 'core/button' ),
				'selector'   => '.wp-block-button',
				'css'        => '.wp-block-button',
				'variations' => array(
					array(
						'path'     => array( 'styles', 'blocks', 'core/button', 'variations', 'flashy' ),
						'selector' => '.is-style-flashy.wp-block-button',
					),
				),
			)
		);

		unregister_block_style( 'core/button', 'flashy' );

		$this->assertStringContainsString(
			':root :where(.is-style-flashy.wp-block-button:hover){background-clip: border-box;-webkit-text-fill-color: currentColor;background-image: unset;}',
			$actual_styles
		);
	}

	public function test_variation_rule_from_a_pseudo_node_ignores_the_pseudo_clip() {
		register_block_style(
			'core/button',
			array(
				'name'  => 'flashy',
				'label' => 'Flashy',
			)
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/button' => array(
							'background' => array(
								'gradient' => 'linear-gradient(135deg,#ff0000,#0000ff)',
							),
							':hover'     => array(
								'background' => array( 'backgroundClip' => 'text' ),
							),
							'variations' => array(
								'flashy' => array(
									'background' => array( 'backgroundClip' => 'padding-box' ),
								),
							),
						),
					),
				),
			)
		);

		$actual_styles = $theme_json->get_styles_for_block(
			array(
				'name'       => 'core/button',
				'path'       => array( 'styles', 'blocks', 'core/button', ':hover' ),
				'selector'   => '.wp-block-button:hover',
				'css'        => '.wp-block-button:hover',
				'variations' => array(
					array(
						'path'     => array( 'styles', 'blocks', 'core/button', 'variations', 'flashy' ),
						'selector' => '.is-style-flashy.wp-block-button',
					),
				),
			)
		);

		unregister_block_style( 'core/button', 'flashy' );

		$this->assertStringNotContainsString( 'background-image: unset', $actual_styles );
	}

	public function test_variation_breakpoint_pseudo_state_reads_the_block_clip() {
		register_block_style(
			'core/button',
			array(
				'name'  => 'flashy',
				'label' => 'Flashy',
			)
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array( 'viewport' => array( 'mobile' => '480px' ) ),
				'styles'   => array(
					'blocks' => array(
						'core/button' => array(
							'background' => array(
								'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
								'backgroundClip' => 'text',
							),
							'variations' => array(
								'flashy' => array(
									'@mobile' => array(
										':hover' => array(
											'background' => array( 'backgroundClip' => 'border-box' ),
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$actual_styles = $theme_json->get_styles_for_block(
			array(
				'name'       => 'core/button',
				'path'       => array( 'styles', 'blocks', 'core/button' ),
				'selector'   => '.wp-block-button',
				'css'        => '.wp-block-button',
				'variations' => array(
					array(
						'path'     => array( 'styles', 'blocks', 'core/button', 'variations', 'flashy' ),
						'selector' => '.is-style-flashy.wp-block-button',
					),
				),
			)
		);

		unregister_block_style( 'core/button', 'flashy' );

		$this->assertStringContainsString(
			'@media (width <= 480px){:root :where(.is-style-flashy.wp-block-button:hover){background-clip: border-box;-webkit-text-fill-color: currentColor;background-image: unset;}}',
			$actual_styles
		);
	}

	public function test_pseudo_state_reads_the_clip_its_own_breakpoint_sets() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array( 'viewport' => array( 'mobile' => '480px' ) ),
				'styles'   => array(
					'blocks' => array(
						'core/button' => array(
							'background' => array( 'backgroundClip' => 'border-box' ),
							'@mobile'    => array(
								'background' => array(
									'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
									'backgroundClip' => 'text',
								),
								':hover'     => array( 'color' => array( 'text' => '#00ff00' ) ),
							),
						),
					),
				),
			)
		);

		$stylesheet = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );

		$this->assertStringContainsString(
			'@media (width <= 480px){:root :where(.wp-block-button .wp-block-button__link:hover){color: #00ff00;-webkit-text-fill-color: currentColor;}}',
			$stylesheet
		);
	}

	public function test_pseudo_state_inside_a_breakpoint_reads_the_breakpoint_clip() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array( 'viewport' => array( 'mobile' => '480px' ) ),
				'styles'   => array(
					'blocks' => array(
						'core/button' => array(
							'background' => array(
								'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
								'backgroundClip' => 'text',
							),
							'@mobile'    => array(
								'background' => array( 'backgroundClip' => 'border-box' ),
								':hover'     => array( 'color' => array( 'text' => '#00ff00' ) ),
							),
						),
					),
				),
			)
		);

		$stylesheet = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );

		// The breakpoint already escaped the clip, so no fill is needed.
		$this->assertStringContainsString(
			'@media (width <= 480px){:root :where(.wp-block-button .wp-block-button__link:hover){color: #00ff00;}}',
			$stylesheet
		);
	}

	public function test_breakpoint_text_color_gets_its_fill_back_on_the_color_feature_selector() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array( 'viewport' => array( 'mobile' => '480px' ) ),
				'styles'   => array(
					'blocks' => array(
						'core/search' => array(
							'background' => array(
								'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
								'backgroundClip' => 'text',
							),
							'@mobile'    => array( 'color' => array( 'text' => '#00ff00' ) ),
						),
					),
				),
			)
		);

		$stylesheet = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );

		$this->assertStringContainsString(
			'@media (width <= 480px){:root :where(.wp-block-search .wp-block-search__button, .wp-block-search.wp-block-search__no-button .wp-block-search__input){color: #00ff00;-webkit-text-fill-color: currentColor;}}',
			$stylesheet
		);
	}

	public function test_variation_text_color_gets_its_fill_back_on_the_color_feature_selector() {
		register_block_style(
			'core/search',
			array(
				'name'  => 'flashy',
				'label' => 'Flashy',
			)
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/search' => array(
							'background' => array(
								'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
								'backgroundClip' => 'text',
							),
							'variations' => array(
								'flashy' => array( 'color' => array( 'text' => '#00ff00' ) ),
							),
						),
					),
				),
			)
		);

		$stylesheet = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );

		unregister_block_style( 'core/search', 'flashy' );

		$this->assertStringContainsString(
			':root :where(.wp-block-search.is-style-flashy .wp-block-search__button, .wp-block-search.wp-block-search__no-button.is-style-flashy .wp-block-search__input){color: #00ff00;-webkit-text-fill-color: currentColor;}',
			$stylesheet
		);
	}

	public function test_variation_text_clip_check_keeps_the_variation_gradient() {
		register_block_style(
			'core/post-navigation-link',
			array(
				'name'  => 'flashy',
				'label' => 'Flashy',
			)
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array( 'viewport' => array( 'mobile' => '480px' ) ),
				'styles'   => array(
					'blocks' => array(
						'core/post-navigation-link' => array(
							'background' => array(
								'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
								'backgroundClip' => 'text',
							),
							'variations' => array(
								'flashy' => array(
									'background' => array( 'gradient' => 'linear-gradient(135deg,#00ff00,#ffff00)' ),
									'color'      => array( 'text' => '#00ff00' ),
									'@mobile'    => array( 'color' => array( 'text' => '#0000ff' ) ),
								),
							),
						),
					),
				),
			)
		);

		$stylesheet = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );

		unregister_block_style( 'core/post-navigation-link', 'flashy' );

		// The variation paints its own gradient, so only its mobile text color needs the fill.
		$this->assertStringContainsString(
			':root :where(.wp-block-post-navigation-link.is-style-flashy){color: #00ff00;}',
			$stylesheet
		);
		$this->assertStringContainsString(
			'@media (width <= 480px){:root :where(.wp-block-post-navigation-link.is-style-flashy){color: #0000ff;-webkit-text-fill-color: currentColor;}}',
			$stylesheet
		);
	}

	public function test_breakpoint_pseudo_state_reads_the_default_pseudo_state_clip() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array( 'viewport' => array( 'mobile' => '480px' ) ),
				'styles'   => array(
					'blocks' => array(
						'core/button' => array(
							':hover'  => array(
								'background' => array(
									'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
									'backgroundClip' => 'text',
								),
							),
							'@mobile' => array(
								':hover' => array( 'color' => array( 'text' => '#00ff00' ) ),
							),
						),
					),
				),
			)
		);

		$stylesheet = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );

		$this->assertStringContainsString(
			'@media (width <= 480px){:root :where(.wp-block-button .wp-block-button__link:hover){color: #00ff00;-webkit-text-fill-color: currentColor;}}',
			$stylesheet
		);
	}

	public function test_variation_breakpoint_pseudo_state_reads_the_variation_pseudo_state_clip() {
		register_block_style(
			'core/button',
			array(
				'name'  => 'flashy',
				'label' => 'Flashy',
			)
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array( 'viewport' => array( 'mobile' => '480px' ) ),
				'styles'   => array(
					'blocks' => array(
						'core/button' => array(
							'variations' => array(
								'flashy' => array(
									':hover'  => array(
										'background' => array(
											'gradient' => 'linear-gradient(135deg,#ff0000,#0000ff)',
											'backgroundClip' => 'text',
										),
									),
									'@mobile' => array(
										':hover' => array( 'color' => array( 'text' => '#00ff00' ) ),
									),
								),
							),
						),
					),
				),
			)
		);

		$actual_styles = $theme_json->get_styles_for_block(
			array(
				'name'       => 'core/button',
				'path'       => array( 'styles', 'blocks', 'core/button' ),
				'selector'   => '.wp-block-button',
				'css'        => '.wp-block-button',
				'variations' => array(
					array(
						'path'     => array( 'styles', 'blocks', 'core/button', 'variations', 'flashy' ),
						'selector' => '.is-style-flashy.wp-block-button',
					),
				),
			)
		);

		unregister_block_style( 'core/button', 'flashy' );

		$this->assertStringContainsString(
			'@media (width <= 480px){:root :where(.is-style-flashy.wp-block-button:hover){color: #00ff00;-webkit-text-fill-color: currentColor;}}',
			$actual_styles
		);
	}

	public function test_get_stylesheet_omits_tablet_styles_when_its_breakpoint_is_not_larger_than_mobile() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'viewport' => array(
						'mobile' => '960px',
						'tablet' => '640px',
					),
				),
				'styles'   => array(
					'blocks' => array(
						'core/group' => array(
							'@mobile' => array(
								'color' => array(
									'text' => 'red',
								),
							),
							'@tablet' => array(
								'color' => array(
									'text' => 'blue',
								),
							),
						),
					),
				),
			)
		);

		$stylesheet = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );

		$this->assertSame(
			array(
				'mobile' => '960px',
			),
			$theme_json->get_raw_data()['settings']['viewport']
		);
		$this->assertStringContainsString(
			'@media (width <= 960px){:root :where(.wp-block-group){color: red;}}',
			$stylesheet
		);
		$this->assertStringNotContainsString(
			'color: blue',
			$stylesheet
		);
	}

	public function test_get_stylesheet_uses_single_max_width_tablet_query_when_mobile_is_invalid() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'viewport' => array(
						'mobile' => '100%',
						'tablet' => '64rem',
					),
				),
				'styles'   => array(
					'blocks' => array(
						'core/group' => array(
							'@mobile' => array(
								'color' => array(
									'text' => 'red',
								),
							),
							'@tablet' => array(
								'color' => array(
									'text' => 'blue',
								),
							),
						),
					),
				),
			)
		);

		$stylesheet = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );

		$this->assertSame(
			array(
				'tablet' => '64rem',
			),
			$theme_json->get_raw_data()['settings']['viewport']
		);
		$this->assertStringContainsString(
			'@media (width <= 64rem){:root :where(.wp-block-group){color: blue;}}',
			$stylesheet
		);
		$this->assertStringNotContainsString(
			'color: red',
			$stylesheet
		);
	}

	public function test_get_styles_for_block_outputs_responsive_block_gap_after_default_gap() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'spacing' => array(
						'blockGap' => true,
					),
				),
				'styles'   => array(
					'blocks' => array(
						'core/group' => array(
							'spacing' => array(
								'blockGap' => '5rem',
							),
							'@mobile' => array(
								'spacing' => array(
									'blockGap' => '2rem',
								),
							),
						),
					),
				),
			)
		);

		$base_metadata = array(
			'name'     => 'core/group',
			'path'     => array( 'styles', 'blocks', 'core/group' ),
			'selector' => '.wp-block-group',
			'css'      => '.wp-block-group',
		);

		$mobile_metadata = array(
			'name'        => 'core/group',
			'path'        => array( 'styles', 'blocks', 'core/group', '@mobile' ),
			'selector'    => '.wp-block-group',
			'css'         => '.wp-block-group',
			'media_query' => '@media (width <= 480px)',
		);

		$actual_styles  = $theme_json->get_styles_for_block( $base_metadata );
		$actual_styles .= $theme_json->get_styles_for_block( $mobile_metadata );

		$default_gap = ':root :where(.wp-block-group-is-layout-flex){gap: 5rem;}';
		$mobile_gap  = ':root :where(.wp-block-group-is-layout-flex){gap: 2rem;}';

		$this->assertStringContainsString( $default_gap, $actual_styles );
		$this->assertStringContainsString( '@media (width <= 480px)', $actual_styles );
		$this->assertStringContainsString( $mobile_gap, $actual_styles );
		$this->assertLessThan( strpos( $actual_styles, $mobile_gap ), strpos( $actual_styles, $default_gap ) );
	}

	public function test_get_stylesheet_renders_element_styles_defined_only_in_a_breakpoint() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/group' => array(
							'@mobile' => array(
								'elements' => array(
									'link' => array(
										'color' => array(
											'text' => 'red',
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = '@media (width <= 480px){:root :where(.wp-block-group a:where(:not(.wp-element-button))){color: red;}}';

		$this->assertSameCSS(
			$expected,
			$theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) )
		);
	}

	public function test_get_stylesheet_renders_element_pseudo_styles_defined_only_in_a_breakpoint() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/group' => array(
							'@mobile' => array(
								'elements' => array(
									'link' => array(
										':hover' => array(
											'color' => array(
												'text' => 'red',
											),
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = '@media (width <= 480px){:root :where(.wp-block-group a:where(:not(.wp-element-button)):hover){color: red;}}';

		$this->assertSameCSS(
			$expected,
			$theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) )
		);
	}

	public function test_get_stylesheet_renders_element_styles_defined_only_in_separate_breakpoints() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/group' => array(
							'@mobile' => array(
								'elements' => array(
									'link' => array(
										'color' => array(
											'text' => 'red',
										),
									),
								),
							),
							'@tablet' => array(
								'elements' => array(
									'link' => array(
										'color' => array(
											'text' => 'blue',
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$link_selector = ':root :where(.wp-block-group a:where(:not(.wp-element-button)))';
		$expected      = '@media (width <= 480px){' . $link_selector . '{color: red;}}' .
			'@media (480px < width <= 782px){' . $link_selector . '{color: blue;}}';

		$this->assertSameCSS(
			$expected,
			$theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) )
		);
	}

	public function test_get_stylesheet_does_not_duplicate_base_element_styles_into_pseudo_rule() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/group' => array(
							'elements' => array(
								'link' => array(
									'color' => array(
										'text' => 'blue',
									),
								),
							),
							'@mobile'  => array(
								'elements' => array(
									'link' => array(
										':hover' => array(
											'color' => array(
												'text' => 'darkred',
											),
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$link_selector = ':root :where(.wp-block-group a:where(:not(.wp-element-button)))';
		$expected      = $link_selector . '{color: blue;}' .
			'@media (width <= 480px){:root :where(.wp-block-group a:where(:not(.wp-element-button)):hover){color: darkred;}}';

		$this->assertSameCSS(
			$expected,
			$theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) )
		);
	}

	public function test_get_styles_for_block_responsive_element_pseudo_styles_preserve_order_and_do_not_duplicate_pseudo() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/group' => array(
							'elements' => array(
								'link' => array(
									'color'  => array(
										'text' => 'blue',
									),
									':hover' => array(
										'color' => array(
											'text' => 'navy',
										),
									),
								),
							),
							'@mobile'  => array(
								'elements' => array(
									'link' => array(
										'color'  => array(
											'text' => 'red',
										),
										':hover' => array(
											'color' => array(
												'text' => 'darkred',
											),
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$link_selector = '.wp-block-group a:where(:not(.wp-element-button))';

		// Nodes are assembled in cascade order: default → responsive → pseudo → responsive pseudo.
		$link_node = array(
			'path'     => array( 'styles', 'blocks', 'core/group', 'elements', 'link' ),
			'selector' => $link_selector,
		);

		$mobile_link_node = array(
			'path'        => array( 'styles', 'blocks', 'core/group', '@mobile', 'elements', 'link' ),
			'selector'    => $link_selector,
			'media_query' => '@media (width <= 480px)',
		);

		$hover_node = array(
			'path'     => array( 'styles', 'blocks', 'core/group', 'elements', 'link' ),
			'selector' => $link_selector . ':hover',
		);

		$mobile_hover_node = array(
			'path'        => array( 'styles', 'blocks', 'core/group', '@mobile', 'elements', 'link' ),
			'selector'    => $link_selector . ':hover',
			'media_query' => '@media (width <= 480px)',
		);

		$actual_styles  = $theme_json->get_styles_for_block( $link_node );
		$actual_styles .= $theme_json->get_styles_for_block( $mobile_link_node );
		$actual_styles .= $theme_json->get_styles_for_block( $hover_node );
		$actual_styles .= $theme_json->get_styles_for_block( $mobile_hover_node );

		$default_link = ':root :where(.wp-block-group a:where(:not(.wp-element-button))){color: blue;}';
		$mobile_link  = '@media (width <= 480px){:root :where(.wp-block-group a:where(:not(.wp-element-button))){color: red;}}';
		$default_hov  = ':root :where(.wp-block-group a:where(:not(.wp-element-button)):hover){color: navy;}';
		$mobile_hov   = '@media (width <= 480px){:root :where(.wp-block-group a:where(:not(.wp-element-button)):hover){color: darkred;}}';

		$this->assertStringContainsString( $default_link, $actual_styles );
		$this->assertStringContainsString( $mobile_link, $actual_styles );
		$this->assertStringContainsString( $default_hov, $actual_styles );
		$this->assertStringContainsString( $mobile_hov, $actual_styles );

		$this->assertLessThan( strpos( $actual_styles, $mobile_link ), strpos( $actual_styles, $default_link ) );
		$this->assertLessThan( strpos( $actual_styles, $default_hov ), strpos( $actual_styles, $mobile_link ) );
		$this->assertLessThan( strpos( $actual_styles, $mobile_hov ), strpos( $actual_styles, $default_hov ) );
		$this->assertStringNotContainsString( ':hover:hover', $actual_styles );
	}

	public function test_get_styles_for_block_with_style_variations_and_responsive_block_gap() {
		register_block_style(
			'core/group',
			array(
				'name'  => 'withGap',
				'label' => 'With Gap',
			)
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'spacing' => array(
						'blockGap' => true,
					),
				),
				'styles'   => array(
					'blocks' => array(
						'core/group' => array(
							'variations' => array(
								'withGap' => array(
									'spacing' => array(
										'blockGap' => '5rem',
									),
									'@mobile' => array(
										'spacing' => array(
											'blockGap' => '2rem',
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$metadata = array(
			'name'       => 'core/group',
			'path'       => array( 'styles', 'blocks', 'core/group' ),
			'selector'   => '.wp-block-group',
			'css'        => '.wp-block-group',
			'variations' => array(
				array(
					'path'     => array( 'styles', 'blocks', 'core/group', 'variations', 'withGap' ),
					'selector' => '.is-style-withGap.wp-block-group',
				),
			),
		);

		$actual_styles = $theme_json->get_styles_for_block( $metadata );

		unregister_block_style( 'core/group', 'withGap' );

		$default_gap = ':root :where(.is-style-withGap.wp-block-group.wp-block-group-is-layout-flex){gap: 5rem;}';
		$mobile_gap  = ':root :where(.is-style-withGap.wp-block-group.wp-block-group-is-layout-flex){gap: 2rem;}';

		$this->assertStringContainsString( $default_gap, $actual_styles );
		$this->assertStringContainsString( '@media (width <= 480px)', $actual_styles );
		$this->assertStringContainsString( $mobile_gap, $actual_styles );
		$this->assertLessThan( strpos( $actual_styles, $mobile_gap ), strpos( $actual_styles, $default_gap ) );
	}

	public function test_get_styles_for_block_outputs_tablet_responsive_styles_only() {
		register_block_type(
			'test/tablet-only',
			array(
				'api_version' => 3,
			)
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'test/tablet-only' => array(
							'@tablet' => array(
								'color' => array(
									'text' => 'purple',
								),
							),
						),
					),
				),
			)
		);

		$tablet_metadata = array(
			'name'        => 'test/tablet-only',
			'path'        => array( 'styles', 'blocks', 'test/tablet-only', '@tablet' ),
			'selector'    => '.wp-block-test-tablet-only',
			'media_query' => '@media (480px < width <= 782px)',
		);

		$actual_styles = $theme_json->get_styles_for_block( $tablet_metadata );

		unregister_block_type( 'test/tablet-only' );

		$this->assertStringContainsString(
			'@media (480px < width <= 782px){:root :where(.wp-block-test-tablet-only){color: purple;}}',
			$actual_styles
		);
		$this->assertStringNotContainsString( '@media (width <= 480px)', $actual_styles );
	}

	/**
	 * Tests that if an element has nothing but pseudo selector styles, they are still output by get_stylesheet.
	 */
	public function test_get_stylesheet_handles_only_pseudo_selector_rules_for_given_property() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'elements' => array(
						'link' => array(
							':hover' => array(
								'color'      => array(
									'text'       => 'red',
									'background' => 'green',
								),
								'typography' => array(
									'textTransform' => 'uppercase',
									'fontSize'      => '10em',
								),
							),
							':focus' => array(
								'color' => array(
									'text'       => 'yellow',
									'background' => 'black',
								),
							),
						),
					),
				),
			)
		);

		$expected = ':root :where(a:where(:not(.wp-element-button)):hover){background-color: green;color: red;font-size: 10em;text-transform: uppercase;}:root :where(a:where(:not(.wp-element-button)):focus){background-color: black;color: yellow;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	public function test_get_stylesheet_ignores_pseudo_selectors_on_non_whitelisted_elements() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'elements' => array(
						'h4' => array(
							'color'  => array(
								'text'       => 'green',
								'background' => 'red',
							),
							':hover' => array(
								'color' => array(
									'text'       => 'red',
									'background' => 'green',
								),
							),
							':focus' => array(
								'color' => array(
									'text'       => 'yellow',
									'background' => 'black',
								),
							),
						),
					),
				),
			)
		);

		$expected = 'h4{background-color: red;color: green;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	public function test_get_stylesheet_handles_select_pseudo_selectors() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'elements' => array(
						'select' => array(
							'color'          => array(
								'text' => 'green',
							),
							':hover'         => array(
								'color' => array(
									'background' => 'blue',
								),
							),
							':focus'         => array(
								'outline' => array(
									'style' => 'dotted',
								),
							),
							':focus-visible' => array(
								'outline' => array(
									'style' => 'solid',
								),
							),
							':active'        => array(
								'color' => array(
									'background' => 'yellow',
								),
							),
							':visited'       => array(
								'color' => array(
									'text' => 'red',
								),
							),
						),
					),
				),
			)
		);

		$expected = 'select{color: green;}:root :where(select:hover){background-color: blue;}:root :where(select:focus){outline-style: dotted;}:root :where(select:focus-visible){outline-style: solid;}:root :where(select:active){background-color: yellow;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	public function test_get_stylesheet_handles_block_level_select_pseudo_selectors() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/categories' => array(
							'elements' => array(
								'select' => array(
									'color'  => array(
										'text' => 'green',
									),
									':hover' => array(
										'color' => array(
											'background' => 'blue',
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = ':root :where(.wp-block-categories select){color: green;}:root :where(.wp-block-categories select:hover){background-color: blue;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	public function test_get_stylesheet_ignores_non_whitelisted_pseudo_selectors() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'elements' => array(
						'link' => array(
							'color'     => array(
								'text'       => 'green',
								'background' => 'red',
							),
							':hover'    => array(
								'color' => array(
									'text'       => 'red',
									'background' => 'green',
								),
							),
							':levitate' => array(
								'color' => array(
									'text'       => 'yellow',
									'background' => 'black',
								),
							),
						),
					),
				),
			)
		);

		$expected = 'a:where(:not(.wp-element-button)){background-color: red;color: green;}:root :where(a:where(:not(.wp-element-button)):hover){background-color: green;color: red;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
		$this->assertStringNotContainsString( 'a:levitate{', $theme_json->get_stylesheet( array( 'styles' ) ) );
	}

	public function test_get_stylesheet_renders_text_input_focus_color_styles() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'elements' => array(
						'textInput' => array(
							':focus' => array(
								'color' => array(
									'text' => 'blue',
								),
							),
						),
					),
				),
			)
		);

		$expected = ':root :where(textarea:focus, input:where([type=email],[type=number],[type=password],[type=search],[type=text],[type=tel],[type=url]):focus){color: blue;}';

		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	public function test_get_stylesheet_renders_text_input_user_invalid_spacing_styles() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'elements' => array(
						'textInput' => array(
							':user-invalid' => array(
								'spacing' => array(
									'padding' => array(
										'top' => '1rem',
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = ':root :where(textarea:user-invalid, input:where([type=email],[type=number],[type=password],[type=search],[type=text],[type=tel],[type=url]):user-invalid){padding-top: 1rem;}';

		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	public function test_get_stylesheet_renders_text_input_placeholder_typography_styles() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'elements' => array(
						'textInput' => array(
							'::placeholder' => array(
								'typography' => array(
									'fontStyle' => 'italic',
								),
							),
						),
					),
				),
			)
		);

		$expected = ':root :where(textarea, input:where([type=email],[type=number],[type=password],[type=search],[type=text],[type=tel],[type=url]))::placeholder{font-style: italic;}';

		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	public function test_get_stylesheet_renders_variation_responsive_text_input_pseudo_selectors() {
		register_block_style(
			'core/group',
			array(
				'name'  => 'section-1',
				'label' => 'Section 1',
			)
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/group' => array(
							'variations' => array(
								'section-1' => array(
									'@mobile' => array(
										'elements' => array(
											'textInput' => array(
												':focus' => array(
													'color' => array(
														'text' => 'blue',
													),
												),
												'::placeholder' => array(
													'color' => array(
														'text' => 'green',
													),
												),
											),
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$actual = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );

		unregister_block_style( 'core/group', 'section-1' );

		$focus       = '@media (width <= 480px){:root :where(.wp-block-group.is-style-section-1 textarea:focus, .wp-block-group.is-style-section-1 input:where([type=email],[type=number],[type=password],[type=search],[type=text],[type=tel],[type=url]):focus){color: blue;}}';
		$placeholder = '@media (width <= 480px){:root :where(.wp-block-group.is-style-section-1 textarea, .wp-block-group.is-style-section-1 input:where([type=email],[type=number],[type=password],[type=search],[type=text],[type=tel],[type=url]))::placeholder{color: green;}}';

		$this->assertStringContainsString( $focus, $actual );
		$this->assertStringContainsString( $placeholder, $actual );
	}

	/**
	 * Tests that text input focus styles are output after validation styles, so focus wins when both match.
	 */
	public function test_get_stylesheet_outputs_text_input_focus_after_validation_states() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'elements' => array(
						'textInput' => array(
							':focus'        => array(
								'color' => array(
									'text' => 'blue',
								),
							),
							':user-valid'   => array(
								'color' => array(
									'text' => 'green',
								),
							),
							':user-invalid' => array(
								'color' => array(
									'text' => 'red',
								),
							),
						),
					),
				),
			)
		);

		$expected = ':root :where(textarea:user-valid, input:where([type=email],[type=number],[type=password],[type=search],[type=text],[type=tel],[type=url]):user-valid){color: green;}:root :where(textarea:user-invalid, input:where([type=email],[type=number],[type=password],[type=search],[type=text],[type=tel],[type=url]):user-invalid){color: red;}:root :where(textarea:focus, input:where([type=email],[type=number],[type=password],[type=search],[type=text],[type=tel],[type=url]):focus){color: blue;}';

		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	public function test_get_stylesheet_renders_block_text_input_placeholder_styles() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/search' => array(
							'elements' => array(
								'textInput' => array(
									'::placeholder' => array(
										'color' => array(
											'text' => 'green',
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = ':root :where(.wp-block-search textarea, .wp-block-search input:where([type=email],[type=number],[type=password],[type=search],[type=text],[type=tel],[type=url]))::placeholder{color: green;}';

		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	/**
	 * Tests that element pseudo selectors are output before block element pseudo selectors, and that whitelisted
	 * block element pseudo selectors are output correctly.
	 */
	public function test_get_stylesheet_handles_priority_of_elements_vs_block_elements_pseudo_selectors() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/group' => array(
							'elements' => array(
								'link' => array(
									'color'  => array(
										'text'       => 'green',
										'background' => 'red',
									),
									':hover' => array(
										'color'      => array(
											'text'       => 'red',
											'background' => 'green',
										),
										'typography' => array(
											'textTransform' => 'uppercase',
											'fontSize' => '10em',
										),
									),
									':focus' => array(
										'color' => array(
											'text'       => 'yellow',
											'background' => 'black',
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = ':root :where(.wp-block-group a:where(:not(.wp-element-button))){background-color: red;color: green;}:root :where(.wp-block-group a:where(:not(.wp-element-button)):hover){background-color: green;color: red;font-size: 10em;text-transform: uppercase;}:root :where(.wp-block-group a:where(:not(.wp-element-button)):focus){background-color: black;color: yellow;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	/**
	 * This test checks that feature selectors defined as `__experimentalSelector` inside
	 * the `supports` property are correctly output in the stylesheet.
	 */
	public function test_get_stylesheet_with_deprecated_feature_level_selectors() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color'      => array(
						'custom'  => false,
						'palette' => array(
							array(
								'slug'  => 'green',
								'color' => 'green',
							),
						),
					),
					'typography' => array(
						'fontSize' => true,
					),
				),
				'styles'   => array(
					'blocks' => array(
						'core/calendar' => array(
							'color'      => array(
								'text' => 'green',
							),
							'typography' => array(
								'fontSize' => '3em',
							),
						),
					),
				),
			)
		);

		$base_styles   = ':root{--wp--preset--color--green: green;}';
		$block_styles  = ':root :where(.wp-block-calendar){font-size: 3em;}:root :where(.wp-block-calendar table, .wp-block-calendar th){color: green;}';
		$preset_styles = '.has-green-color{color: var(--wp--preset--color--green) !important;}.has-green-background-color{background-color: var(--wp--preset--color--green) !important;}.has-green-border-color{border-color: var(--wp--preset--color--green) !important;}';
		$expected      = $base_styles . $block_styles . $preset_styles;
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles', 'presets', 'variables' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}


	/**
	 * This test checks that feature selectors defined in the stable `selectors`
	 * property are correctly output in the stylesheet.
	 */
	public function test_get_stylesheet_with_block_json_selectors() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'border' => array(
						'radius' => true,
					),
				),
				'styles'   => array(
					'blocks' => array(
						'core/image' => array(
							'border' => array(
								'radius' => '374px',
							),
						),
					),
				),
			)
		);

		$expected = ':root :where(.wp-block-image img, .wp-block-image .wp-block-image__crop-area, .wp-block-image .components-placeholder){border-radius: 374px;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles', 'presets', 'variables' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	/**
	 * This test checks that feature selectors for core/navigation-submenu
	 * defined in block.json are correctly output in the stylesheet targeting
	 * the submenu container instead of the parent list item.
	 */
	public function test_get_stylesheet_with_navigation_submenu_selectors() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/navigation-submenu' => array(
							'border'   => array(
								'color' => '#0000ff',
								'style' => 'solid',
								'width' => '4px',
							),
							'color'    => array(
								'background' => '#ff0000',
								'text'       => '#ffffff',
							),
							'spacing'  => array(
								'margin'  => array(
									'top' => '10px',
								),
								'padding' => array(
									'left' => '32px',
								),
							),
							'elements' => array(
								'link' => array(
									'color'  => array(
										'text' => '#00ff00',
									),
									':hover' => array(
										'color' => array(
											'text' => '#ff00ff',
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = ':root :where(.wp-block-navigation-submenu){margin-top: 10px;}:root :where(.wp-block-navigation-submenu > .wp-block-navigation__submenu-container){border-color: #0000ff;border-width: 4px;border-style: solid;background-color: #ff0000;color: #ffffff;padding-left: 32px;}:root :where(.wp-block-navigation-submenu a:where(:not(.wp-element-button))){color: #00ff00;}:root :where(.wp-block-navigation-submenu a:where(:not(.wp-element-button)):hover){color: #ff00ff;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	public function test_get_stylesheet_generates_layout_styles() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'layout'  => array(
						'contentSize' => '640px',
						'wideSize'    => '1200px',
					),
					'spacing' => array(
						'blockGap' => true,
					),
				),
				'styles'   => array(
					'spacing' => array(
						'blockGap' => '1em',
					),
				),
			),
			'default'
		);

		// Results also include root site blocks styles.
		$this->assertSameCSS(
			':root { --wp--style--global--content-size: 640px;--wp--style--global--wide-size: 1200px; }:where(body) { margin: 0; }.wp-site-blocks > .alignleft { float: left; margin-right: 2em; }.wp-site-blocks > .alignright { float: right; margin-left: 2em; }.wp-site-blocks > .aligncenter { justify-content: center; margin-left: auto; margin-right: auto; }:where(.wp-site-blocks) > * { margin-block-start: 1em; margin-block-end: 0; }:where(.wp-site-blocks) > :first-child { margin-block-start: 0; }:where(.wp-site-blocks) > :last-child { margin-block-end: 0; }:root { --wp--style--block-gap: 1em; }:root :where(.is-layout-flow) > :first-child{margin-block-start: 0;}:root :where(.is-layout-flow) > :last-child{margin-block-end: 0;}:root :where(.is-layout-flow) > *{margin-block-start: 1em;margin-block-end: 0;}:root :where(.is-layout-constrained) > :first-child{margin-block-start: 0;}:root :where(.is-layout-constrained) > :last-child{margin-block-end: 0;}:root :where(.is-layout-constrained) > *{margin-block-start: 1em;margin-block-end: 0;}:root :where(.is-layout-flex){gap: 1em;}:root :where(.is-layout-grid){gap: 1em;}.is-layout-flow > .alignleft{float: left;margin-left: 0;margin-right: 2em;}.is-layout-flow > .alignright{float: right;margin-left: 2em;margin-right: 0;}.is-layout-flow > .aligncenter{margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > .alignleft{float: left;margin-left: 0;margin-right: 2em;}.is-layout-constrained > .alignright{float: right;margin-left: 2em;margin-right: 0;}.is-layout-constrained > .aligncenter{margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > :where(:not(.alignleft):not(.alignright):not(.alignfull)){max-width: var(--wp--style--global--content-size);margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > .alignwide{max-width: var(--wp--style--global--wide-size);}body .is-layout-flex{display: flex;}.is-layout-flex{flex-wrap: wrap;align-items: center;}.is-layout-flex > :is(*, div){margin: 0;}body .is-layout-grid{display: grid;}.is-layout-grid > :is(*, div){margin: 0;}',
			$theme_json->get_stylesheet( array( 'styles' ) )
		);
	}

	public function test_get_stylesheet_generates_layout_styles_with_axial_block_gap() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'spacing' => array(
						'blockGap' => true,
					),
				),
				'styles'   => array(
					'blocks' => array(
						'core/group' => array(
							'spacing' => array(
								'blockGap' => array(
									'top'  => '1em',
									'left' => '2em',
								),
							),
						),
					),
				),
			),
			'default'
		);

		$this->assertSameCSS(
			':root :where(.wp-block-group-is-layout-flow) > :first-child{margin-block-start: 0;}:root :where(.wp-block-group-is-layout-flow) > :last-child{margin-block-end: 0;}:root :where(.wp-block-group-is-layout-flow) > *{margin-block-start: 1em;margin-block-end: 0;}:root :where(.wp-block-group-is-layout-constrained) > :first-child{margin-block-start: 0;}:root :where(.wp-block-group-is-layout-constrained) > :last-child{margin-block-end: 0;}:root :where(.wp-block-group-is-layout-constrained) > *{margin-block-start: 1em;margin-block-end: 0;}:root :where(.wp-block-group-is-layout-flex){gap: 1em 2em;}:root :where(.wp-block-group-is-layout-grid){gap: 1em 2em;}',
			$theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) )
		);
	}

	/**
	 * @dataProvider data_get_stylesheet_with_single_axial_block_gap_value
	 *
	 * @param array  $block_gap Block gap value.
	 * @param string $expected  Expected stylesheet.
	 */
	public function test_get_stylesheet_uses_zero_for_unset_axis_when_single_axial_block_gap_value_is_set( $block_gap, $expected ) {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'spacing' => array(
						'blockGap' => true,
					),
				),
				'styles'   => array(
					'spacing' => array(
						'blockGap' => '3em',
					),
					'blocks'  => array(
						'core/group' => array(
							'spacing' => array(
								'blockGap' => $block_gap,
							),
						),
					),
				),
			),
			'default'
		);

		$this->assertSameCSS(
			$expected,
			$theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) )
		);
	}

	/**
	 * Data provider for test_get_stylesheet_uses_zero_for_unset_axis_when_single_axial_block_gap_value_is_set().
	 *
	 * @return array[]
	 */
	public function data_get_stylesheet_with_single_axial_block_gap_value() {
		return array(
			'row gap only'    => array(
				array( 'top' => '1em' ),
				':root :where(.wp-block-group-is-layout-flow) > :first-child{margin-block-start: 0;}:root :where(.wp-block-group-is-layout-flow) > :last-child{margin-block-end: 0;}:root :where(.wp-block-group-is-layout-flow) > *{margin-block-start: 1em;margin-block-end: 0;}:root :where(.wp-block-group-is-layout-constrained) > :first-child{margin-block-start: 0;}:root :where(.wp-block-group-is-layout-constrained) > :last-child{margin-block-end: 0;}:root :where(.wp-block-group-is-layout-constrained) > *{margin-block-start: 1em;margin-block-end: 0;}:root :where(.wp-block-group-is-layout-flex){gap: 1em 0;}:root :where(.wp-block-group-is-layout-grid){gap: 1em 0;}',
			),
			'column gap only' => array(
				array( 'left' => '2em' ),
				':root :where(.wp-block-group-is-layout-flow) > :first-child{margin-block-start: 0;}:root :where(.wp-block-group-is-layout-flow) > :last-child{margin-block-end: 0;}:root :where(.wp-block-group-is-layout-flow) > *{margin-block-start: 0;margin-block-end: 0;}:root :where(.wp-block-group-is-layout-constrained) > :first-child{margin-block-start: 0;}:root :where(.wp-block-group-is-layout-constrained) > :last-child{margin-block-end: 0;}:root :where(.wp-block-group-is-layout-constrained) > *{margin-block-start: 0;margin-block-end: 0;}:root :where(.wp-block-group-is-layout-flex){gap: 0 2em;}:root :where(.wp-block-group-is-layout-grid){gap: 0 2em;}',
			),
		);
	}

	public function test_get_stylesheet_generates_layout_styles_with_spacing_presets() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'layout'  => array(
						'contentSize' => '640px',
						'wideSize'    => '1200px',
					),
					'spacing' => array(
						'blockGap' => true,
					),
				),
				'styles'   => array(
					'spacing' => array(
						'blockGap' => 'var:preset|spacing|60',
					),
				),
			),
			'default'
		);

		// Results also include root site blocks styles.
		$this->assertSameCSS(
			':root { --wp--style--global--content-size: 640px;--wp--style--global--wide-size: 1200px; }:where(body) { margin: 0; }.wp-site-blocks > .alignleft { float: left; margin-right: 2em; }.wp-site-blocks > .alignright { float: right; margin-left: 2em; }.wp-site-blocks > .aligncenter { justify-content: center; margin-left: auto; margin-right: auto; }:where(.wp-site-blocks) > * { margin-block-start: var(--wp--preset--spacing--60); margin-block-end: 0; }:where(.wp-site-blocks) > :first-child { margin-block-start: 0; }:where(.wp-site-blocks) > :last-child { margin-block-end: 0; }:root { --wp--style--block-gap: var(--wp--preset--spacing--60); }:root :where(.is-layout-flow) > :first-child{margin-block-start: 0;}:root :where(.is-layout-flow) > :last-child{margin-block-end: 0;}:root :where(.is-layout-flow) > *{margin-block-start: var(--wp--preset--spacing--60);margin-block-end: 0;}:root :where(.is-layout-constrained) > :first-child{margin-block-start: 0;}:root :where(.is-layout-constrained) > :last-child{margin-block-end: 0;}:root :where(.is-layout-constrained) > *{margin-block-start: var(--wp--preset--spacing--60);margin-block-end: 0;}:root :where(.is-layout-flex){gap: var(--wp--preset--spacing--60);}:root :where(.is-layout-grid){gap: var(--wp--preset--spacing--60);}.is-layout-flow > .alignleft{float: left;margin-left: 0;margin-right: 2em;}.is-layout-flow > .alignright{float: right;margin-left: 2em;margin-right: 0;}.is-layout-flow > .aligncenter{margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > .alignleft{float: left;margin-left: 0;margin-right: 2em;}.is-layout-constrained > .alignright{float: right;margin-left: 2em;margin-right: 0;}.is-layout-constrained > .aligncenter{margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > :where(:not(.alignleft):not(.alignright):not(.alignfull)){max-width: var(--wp--style--global--content-size);margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > .alignwide{max-width: var(--wp--style--global--wide-size);}body .is-layout-flex{display: flex;}.is-layout-flex{flex-wrap: wrap;align-items: center;}.is-layout-flex > :is(*, div){margin: 0;}body .is-layout-grid{display: grid;}.is-layout-grid > :is(*, div){margin: 0;}',
			$theme_json->get_stylesheet( array( 'styles' ) )
		);
	}

	public function test_get_stylesheet_generates_fallback_gap_layout_styles() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'layout'  => array(
						'contentSize' => '640px',
						'wideSize'    => '1200px',
					),
					'spacing' => array(
						'blockGap' => null,
					),
				),
				'styles'   => array(
					'spacing' => array(
						'blockGap' => '1em',
					),
				),
			),
			'default'
		);
		$stylesheet = $theme_json->get_stylesheet( array( 'styles' ) );

		// Results also include root site blocks styles.
		$this->assertSameCSS(
			':root { --wp--style--global--content-size: 640px;--wp--style--global--wide-size: 1200px; }:where(body) { margin: 0; }.wp-site-blocks > .alignleft { float: left; margin-right: 2em; }.wp-site-blocks > .alignright { float: right; margin-left: 2em; }.wp-site-blocks > .aligncenter { justify-content: center; margin-left: auto; margin-right: auto; }:where(.is-layout-flex){gap: 0.5em;}:where(.is-layout-grid){gap: 0.5em;}.is-layout-flow > .alignleft{float: left;margin-left: 0;margin-right: 2em;}.is-layout-flow > .alignright{float: right;margin-left: 2em;margin-right: 0;}.is-layout-flow > .aligncenter{margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > .alignleft{float: left;margin-left: 0;margin-right: 2em;}.is-layout-constrained > .alignright{float: right;margin-left: 2em;margin-right: 0;}.is-layout-constrained > .aligncenter{margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > :where(:not(.alignleft):not(.alignright):not(.alignfull)){max-width: var(--wp--style--global--content-size);margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > .alignwide{max-width: var(--wp--style--global--wide-size);}body .is-layout-flex{display: flex;}.is-layout-flex{flex-wrap: wrap;align-items: center;}.is-layout-flex > :is(*, div){margin: 0;}body .is-layout-grid{display: grid;}.is-layout-grid > :is(*, div){margin: 0;}',
			$stylesheet
		);
	}

	public function test_get_stylesheet_generates_base_fallback_gap_layout_styles() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'spacing' => array(
						'blockGap' => null,
					),
				),
				'styles'   => array(
					'spacing' => array(
						'blockGap' => '1em',
					),
				),
			),
			'default'
		);
		// Set base_layout_styles to true to generate only base layout styles without alignment rules.
		$stylesheet = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'base_layout_styles' => true ) );

		// Verify that layout styles are still generated, but without .wp-site-blocks alignment rules and flow/constrained base styles.
		$this->assertSameCSS(
			':where(body) { margin: 0; }:where(.is-layout-flex){gap: 0.5em;}:where(.is-layout-grid){gap: 0.5em;}body .is-layout-flex{display: flex;}.is-layout-flex{flex-wrap: wrap;align-items: center;}.is-layout-flex > :is(*, div){margin: 0;}body .is-layout-grid{display: grid;}.is-layout-grid > :is(*, div){margin: 0;}',
			$stylesheet
		);
	}

	public function test_get_stylesheet_skips_layout_styles() {
		add_theme_support( 'disable-layout-styles' );
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'spacing' => array(
						'blockGap' => null,
					),
				),
			),
			'default'
		);
		$stylesheet = $theme_json->get_stylesheet( array( 'styles' ), array( 'default' ) );
		remove_theme_support( 'disable-layout-styles' );

		// All Layout styles should be skipped when disable-layout-styles theme support is added.
		$this->assertSameCSS(
			'',
			$stylesheet
		);
	}

	public function test_get_stylesheet_generates_valid_block_gap_values_and_skips_null_or_false_values() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'layout'  => array(
						'contentSize' => '640px',
						'wideSize'    => '1200px',
					),
					'spacing' => array(
						'blockGap' => true,
					),
				),
				'styles'   => array(
					'spacing' => array(
						'blockGap' => '1rem',
					),
					'blocks'  => array(
						'core/post-content' => array(
							'color' => array(
								'text' => 'gray', // This value should not render block layout styles.
							),
						),
						'core/social-links' => array(
							'spacing' => array(
								'blockGap' => '0', // This value should render block layout gap as zero.
							),
						),
						'core/buttons'      => array(
							'spacing' => array(
								'blockGap' => 0, // This value should render block layout gap as zero.
							),
						),
						'core/columns'      => array(
							'spacing' => array(
								'blockGap' => false, // This value should be ignored. The block will use the global layout value.
							),
						),
					),
				),
			),
			'default'
		);

		$this->assertSameCSS(
			':root { --wp--style--global--content-size: 640px;--wp--style--global--wide-size: 1200px; }:where(body) { margin: 0; }.wp-site-blocks > .alignleft { float: left; margin-right: 2em; }.wp-site-blocks > .alignright { float: right; margin-left: 2em; }.wp-site-blocks > .aligncenter { justify-content: center; margin-left: auto; margin-right: auto; }:where(.wp-site-blocks) > * { margin-block-start: 1rem; margin-block-end: 0; }:where(.wp-site-blocks) > :first-child { margin-block-start: 0; }:where(.wp-site-blocks) > :last-child { margin-block-end: 0; }:root { --wp--style--block-gap: 1rem; }:root :where(.is-layout-flow) > :first-child{margin-block-start: 0;}:root :where(.is-layout-flow) > :last-child{margin-block-end: 0;}:root :where(.is-layout-flow) > *{margin-block-start: 1rem;margin-block-end: 0;}:root :where(.is-layout-constrained) > :first-child{margin-block-start: 0;}:root :where(.is-layout-constrained) > :last-child{margin-block-end: 0;}:root :where(.is-layout-constrained) > *{margin-block-start: 1rem;margin-block-end: 0;}:root :where(.is-layout-flex){gap: 1rem;}:root :where(.is-layout-grid){gap: 1rem;}.is-layout-flow > .alignleft{float: left;margin-left: 0;margin-right: 2em;}.is-layout-flow > .alignright{float: right;margin-left: 2em;margin-right: 0;}.is-layout-flow > .aligncenter{margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > .alignleft{float: left;margin-left: 0;margin-right: 2em;}.is-layout-constrained > .alignright{float: right;margin-left: 2em;margin-right: 0;}.is-layout-constrained > .aligncenter{margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > :where(:not(.alignleft):not(.alignright):not(.alignfull)){max-width: var(--wp--style--global--content-size);margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > .alignwide{max-width: var(--wp--style--global--wide-size);}body .is-layout-flex{display: flex;}.is-layout-flex{flex-wrap: wrap;align-items: center;}.is-layout-flex > :is(*, div){margin: 0;}body .is-layout-grid{display: grid;}.is-layout-grid > :is(*, div){margin: 0;}:root :where(.wp-block-post-content){color: gray;}:root :where(.wp-block-social-links-is-layout-flow) > :first-child{margin-block-start: 0;}:root :where(.wp-block-social-links-is-layout-flow) > :last-child{margin-block-end: 0;}:root :where(.wp-block-social-links-is-layout-flow) > *{margin-block-start: 0;margin-block-end: 0;}:root :where(.wp-block-social-links-is-layout-constrained) > :first-child{margin-block-start: 0;}:root :where(.wp-block-social-links-is-layout-constrained) > :last-child{margin-block-end: 0;}:root :where(.wp-block-social-links-is-layout-constrained) > *{margin-block-start: 0;margin-block-end: 0;}:root :where(.wp-block-social-links-is-layout-flex){gap: 0;}:root :where(.wp-block-social-links-is-layout-grid){gap: 0;}:root :where(.wp-block-buttons-is-layout-flow) > :first-child{margin-block-start: 0;}:root :where(.wp-block-buttons-is-layout-flow) > :last-child{margin-block-end: 0;}:root :where(.wp-block-buttons-is-layout-flow) > *{margin-block-start: 0;margin-block-end: 0;}:root :where(.wp-block-buttons-is-layout-constrained) > :first-child{margin-block-start: 0;}:root :where(.wp-block-buttons-is-layout-constrained) > :last-child{margin-block-end: 0;}:root :where(.wp-block-buttons-is-layout-constrained) > *{margin-block-start: 0;margin-block-end: 0;}:root :where(.wp-block-buttons-is-layout-flex){gap: 0;}:root :where(.wp-block-buttons-is-layout-grid){gap: 0;}',
			$theme_json->get_stylesheet()
		);
	}

	public function test_get_stylesheet_returns_outline_styles() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'elements' => array(
						'button' => array(
							'outline' => array(
								'offset' => '3px',
								'width'  => '3px',
								'style'  => 'dashed',
								'color'  => 'red',
							),
							':hover'  => array(
								'outline' => array(
									'offset' => '3px',
									'width'  => '3px',
									'style'  => 'solid',
									'color'  => 'blue',
								),
							),
						),
					),
				),
			)
		);

		$expected = ':root :where(.wp-element-button, .wp-block-button__link){outline-color: red;outline-offset: 3px;outline-style: dashed;outline-width: 3px;}:root :where(.wp-element-button:hover, .wp-block-button__link:hover){outline-color: blue;outline-offset: 3px;outline-style: solid;outline-width: 3px;}';

		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	/**
	 * Tests that when a block with a custom feature selector (e.g. core/button's writingMode
	 * uses '.wp-block-button' rather than the root '.wp-block-button .wp-block-button__link')
	 * has pseudo-state styles, the feature selector CSS is scoped to the pseudo-state and not
	 * output under the block's default-state selector.
	 */
	public function test_get_stylesheet_pseudo_selector_scopes_feature_selector_css() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/button' => array(
							':hover' => array(
								'typography' => array(
									'writingMode' => 'vertical-rl',
								),
							),
						),
					),
				),
			),
			'default'
		);

		$css = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );

		// writing-mode should be scoped to :hover, not the root block selector.
		$this->assertStringContainsString( '.wp-block-button:hover', $css );
		$this->assertSameCSS( ':root :where(.wp-block-button:hover){writing-mode: vertical-rl;}', $css );
	}

	/**
	 * Tests that responsive block pseudo-selector styles are output even when the
	 * default pseudo-selector state does not have styles.
	 */
	public function test_get_stylesheet_outputs_responsive_block_pseudo_selector_without_default_pseudo_selector() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/button' => array(
							'@mobile' => array(
								':hover' => array(
									'typography' => array(
										'writingMode' => 'vertical-rl',
									),
								),
							),
						),
					),
				),
			),
			'default'
		);

		$css = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );

		$this->assertSameCSS(
			'@media (width <= 480px){:root :where(.wp-block-button:hover){writing-mode: vertical-rl;}}',
			$css
		);
	}

	/**
	 * Tests that block transforms output the individual `rotate` property, under
	 * feature selectors, for block styles, block states and block style variations.
	 */
	public function test_get_stylesheet_outputs_rotate_for_block_styles_states_and_variations() {
		register_block_style(
			'core/group',
			array(
				'name'  => 'tilted',
				'label' => 'Tilted',
			)
		);
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/group'  => array(
							'transform'  => array( 'rotate' => '0.25turn' ),
							'@mobile'    => array(
								'transform' => array( 'rotate' => '0' ),
							),
							'variations' => array(
								'tilted' => array(
									'transform' => array( 'rotate' => '-5deg' ),
								),
							),
						),
						'core/button' => array(
							':hover'  => array(
								'transform' => array( 'rotate' => '3deg' ),
							),
							'@mobile' => array(
								':hover' => array(
									'transform' => array( 'rotate' => '6deg' ),
								),
							),
						),
					),
				),
			),
			'default'
		);

		$css = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );
		unregister_block_style( 'core/group', 'tilted' );

		$this->assertStringContainsString( ':root :where(.wp-block-group){rotate: 0.25turn;}', $css );
		$this->assertStringContainsString( '@media (width <= 480px){:root :where(.wp-block-group){rotate: 0;}', $css );
		$this->assertStringContainsString( ':root :where(.wp-block-group.is-style-tilted){rotate: -5deg;}', $css );
		$this->assertStringContainsString( ':root :where(.wp-block-button .wp-block-button__link:hover){rotate: 3deg;}', $css );
		$this->assertStringContainsString( '@media (width <= 480px){:root :where(.wp-block-button .wp-block-button__link:hover){rotate: 6deg;}}', $css );
		$this->assertStringNotContainsString( 'transform', $css );
	}

	public function test_get_stylesheet_keeps_the_width_of_a_rotated_video() {
		register_block_style(
			'core/video',
			array(
				'name'  => 'tilted',
				'label' => 'Tilted',
			)
		);
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/video' => array(
							'transform'  => array( 'rotate' => '4deg' ),
							'@mobile'    => array(
								'transform' => array( 'rotate' => '2deg' ),
							),
							'variations' => array(
								'tilted' => array(
									'transform' => array( 'rotate' => '-4deg' ),
								),
							),
						),
					),
				),
			),
			'default'
		);

		$css = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );
		unregister_block_style( 'core/video', 'tilted' );

		$this->assertStringContainsString( ':root :where(.wp-block-video){rotate: 4deg;}', $css );
		$this->assertStringContainsString( ':root :where(.wp-block-video.is-style-tilted){rotate: -4deg;}', $css );
		$this->assertStringContainsString( '@media (width <= 480px){:root :where(.wp-block-video){rotate: 2deg;}}', $css );
		$this->assertStringNotContainsString( 'fit-content', $css );
	}

	public function test_get_stylesheet_fits_rotated_blocks_to_their_content() {
		register_block_style(
			array( 'core/group', 'core/heading', 'core/paragraph' ),
			array(
				'name'  => 'tilted',
				'label' => 'Tilted',
			)
		);
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/heading'   => array(
							'transform'  => array( 'rotate' => '15deg' ),
							'@mobile'    => array(
								'transform' => array( 'rotate' => '5deg' ),
							),
							'variations' => array(
								'tilted' => array(
									'transform' => array( 'rotate' => '-5deg' ),
								),
							),
						),
						'core/group'     => array(
							'transform'  => array( 'rotate' => '15deg' ),
							'variations' => array(
								'tilted' => array(
									'transform' => array( 'rotate' => '-5deg' ),
								),
							),
						),
						'core/paragraph' => array(
							'variations' => array(
								'tilted' => array(
									'transform' => array( 'rotate' => '-5deg' ),
								),
							),
						),
					),
				),
			),
			'default'
		);

		$css = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );
		unregister_block_style( 'core/group', 'tilted' );
		unregister_block_style( 'core/heading', 'tilted' );
		unregister_block_style( 'core/paragraph', 'tilted' );

		$this->assertStringContainsString( ':root :where(.wp-block-heading){rotate: 15deg;}' . $this->get_fit_content_ruleset( '.wp-block-heading' ), $css );
		$this->assertStringContainsString( '@media (width <= 480px){:root :where(.wp-block-heading){rotate: 5deg;}' . $this->get_fit_content_ruleset( '.wp-block-heading' ) . '}', $css );
		$this->assertStringContainsString( ':root :where(.wp-block-heading.is-style-tilted){rotate: -5deg;}' . $this->get_fit_content_ruleset( '.wp-block-heading.is-style-tilted' ), $css );
		$this->assertStringContainsString( ':root :where(.wp-block-group){rotate: 15deg;}', $css );
		$this->assertStringContainsString( ':root :where(p.is-style-tilted){rotate: -5deg;}', $css );
		$this->assertStringNotContainsString( '.wp-block-group:not', $css );
		$this->assertStringNotContainsString( '.wp-block-group.is-style-tilted:not', $css );
		$this->assertStringNotContainsString( 'p.is-style-tilted:not', $css );
	}

	/**
	 * Returns the ruleset that fits a rotated block to its content.
	 *
	 * @param string $selector Block or block style variation selector.
	 * @return string The ruleset.
	 */
	private function get_fit_content_ruleset( $selector ) {
		$fit_selector = ':root :where(' . $selector . self::FIT_CONTENT_EXCLUSIONS . ':not([style*="rotate:"]))';

		return $fit_selector . '{width: fit-content;}' .
			$fit_selector . ':where(.has-text-align-center){margin-left: auto !important;margin-right: auto !important;}' .
			$fit_selector . ':where(.has-text-align-right){margin-left: auto !important;}' .
			$fit_selector . ':where(.has-text-align-left){margin-right: auto !important;}';
	}

	public function test_get_stylesheet_moves_a_fitted_block_to_its_text_alignment() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/heading' => array(
							'typography' => array( 'textAlign' => 'center' ),
							'@mobile'    => array(
								'transform' => array( 'rotate' => '5deg' ),
							),
						),
					),
				),
			),
			'default'
		);

		$css = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );

		$text_align_selector = '.wp-block-heading' . self::FIT_CONTENT_EXCLUSIONS . ':not(.has-text-align-left):not(.has-text-align-center):not(.has-text-align-right)';
		$this->assertStringContainsString( ':root :where(.wp-block-heading){text-align: center;}:root :where(' . $text_align_selector . '.has-rotation){margin-left: auto !important;margin-right: auto !important;}', $css );
		$this->assertStringContainsString( '@media (width <= 480px){:root :where(.wp-block-heading){rotate: 5deg;}' . $this->get_fit_content_ruleset( '.wp-block-heading' ) . ':root :where(' . $text_align_selector . ':where(.has-rotation, :not([style*="rotate:"]))){margin-left: auto !important;margin-right: auto !important;}}', $css );
	}

	public function test_get_stylesheet_leaves_a_rotated_block_to_a_width_from_its_block_type() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/heading' => array(
							'transform' => array( 'rotate' => '15deg' ),
						),
					),
				),
			),
			'default'
		);

		$css = $theme_json->get_stylesheet(
			array( 'styles' ),
			null,
			array(
				'skip_root_layout_styles' => true,
				'text_clip_base_blocks'   => array(
					'core/heading' => array(
						'dimensions' => array( 'width' => '20rem' ),
					),
				),
			)
		);

		$this->assertStringContainsString( ':root :where(.wp-block-heading){rotate: 15deg;}', $css );
		$this->assertStringNotContainsString( 'fit-content', $css );
	}

	public function test_get_stylesheet_leaves_a_rotated_block_to_its_width() {
		register_block_style(
			'core/heading',
			array(
				'name'  => 'tilted',
				'label' => 'Tilted',
			)
		);
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/heading' => array(
							'dimensions' => array( 'width' => '20rem' ),
							'transform'  => array( 'rotate' => '15deg' ),
							'variations' => array(
								'tilted' => array(
									'transform' => array( 'rotate' => '-5deg' ),
								),
							),
						),
					),
				),
			),
			'default'
		);

		$css = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );
		unregister_block_style( 'core/heading', 'tilted' );

		$this->assertStringContainsString( ':root :where(.wp-block-heading.is-style-tilted){rotate: -5deg;}', $css );
		$this->assertStringNotContainsString( 'fit-content', $css );
	}

	/**
	 * Tests that a zero rotation does not fit the block to its content.
	 *
	 * @dataProvider data_zero_rotate_values
	 *
	 * @param string $rotate Rotation value.
	 */
	public function test_get_stylesheet_does_not_fit_a_zero_rotation( $rotate ) {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/heading' => array(
							'transform' => array( 'rotate' => $rotate ),
						),
					),
				),
			),
			'default'
		);

		$css = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );

		$this->assertStringContainsString( ':root :where(.wp-block-heading){rotate: ' . $rotate . ';}', $css );
		$this->assertStringNotContainsString( 'fit-content', $css );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_zero_rotate_values() {
		return array(
			'unitless zero'       => array( '0' ),
			'zero degrees'        => array( '0deg' ),
			'negative zero'       => array( '-0deg' ),
			'signed zero radians' => array( '+0.0rad' ),
			'zero gradians'       => array( '.0grad' ),
			'zero turns'          => array( '0TURN' ),
		);
	}

	/**
	 * Tests that a rotation that is not a single angle is not output.
	 *
	 * @dataProvider data_invalid_rotate_values
	 *
	 * @param mixed $rotate Rotation value.
	 */
	public function test_get_stylesheet_skips_invalid_rotate_values( $rotate ) {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/group' => array(
							'transform' => array( 'rotate' => $rotate ),
						),
					),
				),
			),
			'default'
		);

		$this->assertStringNotContainsString( 'rotate', $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_invalid_rotate_values() {
		return array(
			'bare number' => array( '45' ),
			'calc()'      => array( 'calc(10deg + 5deg)' ),
			'var()'       => array( 'var(--angle)' ),
			'axis list'   => array( 'x 45deg' ),
			'number type' => array( 45 ),
		);
	}

	/**
	 * Tests that transform styles are kept for blocks and block style variations
	 * only, and that the transform setting is kept at every level.
	 */
	public function test_sanitize_keeps_transform_styles_for_blocks_and_variations_only() {
		register_block_style(
			'core/group',
			array(
				'name'  => 'tilted',
				'label' => 'Tilted',
			)
		);
		$rotate     = array( 'rotate' => '15deg' );
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'transform' => array( 'rotate' => false ),
					'blocks'    => array(
						'core/group' => array(
							'transform' => array( 'rotate' => true ),
						),
					),
				),
				'styles'   => array(
					'transform' => $rotate,
					'elements'  => array(
						'link' => array( 'transform' => $rotate ),
					),
					'blocks'    => array(
						'core/group' => array(
							'transform'  => $rotate,
							'variations' => array(
								'tilted' => array( 'transform' => $rotate ),
							),
						),
					),
				),
			)
		);
		unregister_block_style( 'core/group', 'tilted' );

		$this->assertEqualSetsWithIndex(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'transform' => array( 'rotate' => false ),
					'blocks'    => array(
						'core/group' => array(
							'transform' => array( 'rotate' => true ),
						),
					),
				),
				'styles'   => array(
					'blocks' => array(
						'core/group' => array(
							'transform'  => $rotate,
							'variations' => array(
								'tilted' => array( 'transform' => $rotate ),
							),
						),
					),
				),
			),
			$theme_json->get_raw_data()
		);
	}

	/**
	 * Tests that block offsets output a custom property for each axis they set
	 * and the `translate` property, for block styles, states and style
	 * variations, and combine with a rotation.
	 */
	public function test_get_stylesheet_outputs_translate_for_block_styles_states_and_variations() {
		register_block_style(
			'core/group',
			array(
				'name'  => 'raised',
				'label' => 'Raised',
			)
		);
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/group'  => array(
							'transform'  => array(
								'rotate'    => '5deg',
								'translate' => array(
									'x' => '10px',
									'y' => '-50%',
								),
							),
							'@mobile'    => array(
								'transform' => array( 'translate' => array( 'x' => '0' ) ),
							),
							'variations' => array(
								'raised' => array(
									'transform' => array( 'translate' => array( 'y' => '-1rem' ) ),
								),
							),
						),
						'core/button' => array(
							':hover'  => array(
								'transform' => array( 'translate' => array( 'y' => '-4px' ) ),
							),
							'@mobile' => array(
								':hover' => array(
									'transform' => array( 'translate' => array( 'x' => '2px' ) ),
								),
							),
						),
					),
				),
			),
			'default'
		);

		$css = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );
		unregister_block_style( 'core/group', 'raised' );

		$this->assertStringContainsString( ':root :where(.wp-block-group){rotate: 5deg;--wp--style--translate-x: 10px;--wp--style--translate-y: -50%;translate: var(--wp--style--translate-x, 0) var(--wp--style--translate-y, 0);}', $css );
		$this->assertStringContainsString( '@media (width <= 480px){:root :where(.wp-block-group){--wp--style--translate-x: 0;translate: var(--wp--style--translate-x, 0) var(--wp--style--translate-y, 0);}}', $css );
		$this->assertStringContainsString( ':root :where(.wp-block-group.is-style-raised){--wp--style--translate-y: -1rem;translate: var(--wp--style--translate-x, 0) var(--wp--style--translate-y, 0);}', $css );
		$this->assertStringContainsString( ':root :where(.wp-block-button .wp-block-button__link:hover){--wp--style--translate-y: -4px;translate: var(--wp--style--translate-x, 0) var(--wp--style--translate-y, 0);}', $css );
		$this->assertStringContainsString( '@media (width <= 480px){:root :where(.wp-block-button .wp-block-button__link:hover){--wp--style--translate-x: 2px;translate: var(--wp--style--translate-x, 0) var(--wp--style--translate-y, 0);}}', $css );
		$this->assertStringNotContainsString( 'transform', $css );
	}

	/**
	 * Tests that an offset with an axis that is not a single length or percentage is not output.
	 *
	 * @dataProvider data_invalid_translate_values
	 *
	 * @param mixed $translate Offset value.
	 */
	public function test_get_stylesheet_skips_invalid_translate_values( $translate ) {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/group' => array(
							'transform' => array( 'translate' => $translate ),
						),
					),
				),
			),
			'default'
		);

		$this->assertStringNotContainsString( 'translate', $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_invalid_translate_values() {
		return array(
			'string'      => array( '10px 20px' ),
			'bare number' => array( array( 'x' => '10' ) ),
			'calc()'      => array( array( 'x' => 'calc(1px + 2px)' ) ),
			'var()'       => array( array( 'y' => 'var(--offset)' ) ),
			'list'        => array( array( 'x' => '1px 2px' ) ),
			'angle'       => array( array( 'x' => '5deg' ) ),
			'number type' => array( array( 'x' => 10 ) ),
			'z only'      => array( array( 'z' => '5px' ) ),
		);
	}

	/**
	 * Tests that sanitizing keeps the `x` and `y` offset axes only, and drops an
	 * offset that is not an object.
	 */
	public function test_sanitize_keeps_translate_axes_only() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'transform' => array( 'translate' => false ),
				),
				'styles'   => array(
					'elements' => array(
						'link' => array( 'transform' => array( 'translate' => array( 'x' => '1px' ) ) ),
					),
					'blocks'   => array(
						'core/heading' => array(
							'transform' => array(
								'translate' => array(
									'x' => '10px',
									'z' => '5px',
								),
							),
						),
						'core/group'   => array(
							'transform' => array( 'translate' => '10px 20px' ),
						),
					),
				),
			)
		);

		$this->assertEqualSetsWithIndex(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'transform' => array( 'translate' => false ),
				),
				'styles'   => array(
					'blocks' => array(
						'core/heading' => array(
							'transform' => array(
								'translate' => array( 'x' => '10px' ),
							),
						),
					),
				),
			),
			$theme_json->get_raw_data()
		);
	}

	/**
	 * Tests that removing insecure properties keeps a valid offset object, and
	 * drops an offset with an invalid axis.
	 *
	 * @dataProvider data_remove_insecure_properties_translate
	 *
	 * @param array      $translate Offset to save.
	 * @param array|null $expected  Offset expected after removing insecure properties.
	 */
	public function test_remove_insecure_properties_keeps_valid_translate( $translate, $expected ) {
		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/heading' => array(
							'transform' => array(
								'rotate'    => '5deg',
								'translate' => $translate,
							),
						),
					),
				),
			)
		);

		$transform = array( 'rotate' => '5deg' );
		if ( null !== $expected ) {
			$transform['translate'] = $expected;
		}
		$this->assertSame( $transform, $actual['styles']['blocks']['core/heading']['transform'] );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_remove_insecure_properties_translate() {
		return array(
			'one axis'     => array( array( 'x' => '3rem' ), array( 'x' => '3rem' ) ),
			'two axes'     => array(
				array(
					'x' => '10px',
					'y' => '-50%',
				),
				array(
					'x' => '10px',
					'y' => '-50%',
				),
			),
			'calc() axis'  => array( array( 'x' => 'calc(1px + 2px)' ), null ),
			'invalid axis' => array(
				array(
					'x' => '10px',
					'y' => 'url(x)',
				),
				null,
			),
		);
	}

	/**
	 * Tests that removing insecure properties keeps a single uniform scale,
	 * and drops any other scale.
	 *
	 * @dataProvider data_remove_insecure_properties_scale
	 *
	 * @param mixed $scale    Scale to save.
	 * @param bool  $is_kept  Whether the scale is kept.
	 */
	public function test_remove_insecure_properties_keeps_valid_scale( $scale, $is_kept ) {
		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/heading' => array(
							'transform' => array(
								'rotate' => '5deg',
								'scale'  => $scale,
							),
						),
					),
				),
			)
		);

		$transform = array( 'rotate' => '5deg' );
		if ( $is_kept ) {
			$transform['scale'] = $scale;
		}
		$this->assertSame( $transform, $actual['styles']['blocks']['core/heading']['transform'] );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_remove_insecure_properties_scale() {
		return array(
			'number'     => array( 1.2, true ),
			'zero'       => array( 0, true ),
			'string'     => array( '0.75', true ),
			'percentage' => array( '120%', true ),
			'negative'   => array( -1, false ),
			'two values' => array( '1.2 1.5', false ),
			'calc()'     => array( 'calc(1 + 0.2)', false ),
			'var()'      => array( 'var(--scale)', false ),
		);
	}

	/**
	 * Tests that a block's scale outputs the individual `scale` property in
	 * Global Styles.
	 */
	public function test_get_stylesheet_outputs_block_scale() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/heading' => array(
							'transform' => array(
								'rotate' => '5deg',
								'scale'  => 1.2,
							),
						),
						'core/group'   => array(
							'transform' => array( 'scale' => 'calc(1 + 1)' ),
						),
					),
				),
			)
		);

		$stylesheet = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );

		$this->assertStringContainsString( ':root :where(.wp-block-heading){rotate: 5deg;scale: 1.2;}', $stylesheet );
		$this->assertStringNotContainsString( 'calc(1 + 1)', $stylesheet );
		$this->assertStringNotContainsString( 'transform', $stylesheet );
	}

	public function test_get_stylesheet_custom_root_selector() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'color' => array(
						'text' => 'teal',
					),
				),
			),
			'default'
		);

		// Custom root selector is unrelated to root layout styles so they don't need to be output for this test.
		$options = array(
			'root_selector'           => '.custom',
			'skip_root_layout_styles' => true,
		);
		$actual  = $theme_json->get_stylesheet( array( 'styles' ), null, $options );

		$this->assertSameCSS(
			':root :where(.custom){color: teal;}',
			$actual
		);
	}

	public function test_get_stylesheet_generates_fluid_typography_values() {
		register_block_type(
			'test/clamp-me',
			array(
				'api_version' => 3,
			)
		);
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'typography' => array(
						'fluid'     => true,
						'fontSizes' => array(
							array(
								'size' => '16px',
								'slug' => 'pickles',
								'name' => 'Pickles',
							),
							array(
								'size' => '22px',
								'slug' => 'toast',
								'name' => 'Toast',
							),
						),
					),
				),
				'styles'   => array(
					'typography' => array(
						'fontSize' => '1em',
					),
					'elements'   => array(
						'h1' => array(
							'typography' => array(
								'fontSize' => '100px',
							),
						),
					),
					'blocks'     => array(
						'test/clamp-me' => array(
							'typography' => array(
								'fontSize' => '48px',
							),
						),
					),
				),
			),
			'default'
		);

		unregister_block_type( 'test/clamp-me' );

		$this->assertSameCSS(
			':root{--wp--preset--font-size--pickles: clamp(14px, 0.875rem + ((1vw - 3.2px) * 0.156), 16px);--wp--preset--font-size--toast: clamp(14.642px, 0.915rem + ((1vw - 3.2px) * 0.575), 22px);}body{font-size: clamp(0.875em, 0.875rem + ((1vw - 0.2em) * 0.156), 1em);}h1{font-size: clamp(50.171px, 3.136rem + ((1vw - 3.2px) * 3.893), 100px);}:root :where(.wp-block-test-clamp-me){font-size: clamp(27.894px, 1.743rem + ((1vw - 3.2px) * 1.571), 48px);}.has-pickles-font-size{font-size: var(--wp--preset--font-size--pickles) !important;}.has-toast-font-size{font-size: var(--wp--preset--font-size--toast) !important;}',
			$theme_json->get_stylesheet( array( 'styles', 'variables', 'presets' ), null, array( 'skip_root_layout_styles' => true ) )
		);
	}

	public function test_allow_indirect_properties() {
		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'   => array(
					'blocks'  => array(
						'core/social-links' => array(
							'spacing' => array(
								'blockGap' => array(
									'top'  => '1em',
									'left' => '2em',
								),
							),
						),
					),
					'spacing' => array(
						'blockGap' => '3em',
					),
				),
				'settings' => array(
					'layout' => array(
						'contentSize' => '800px',
						'wideSize'    => '1000px',
					),
				),
			)
		);

		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'   => array(
				'blocks'  => array(
					'core/social-links' => array(
						'spacing' => array(
							'blockGap' => array(
								'top'  => '1em',
								'left' => '2em',
							),
						),
					),
				),
				'spacing' => array(
					'blockGap' => '3em',
				),
			),
			'settings' => array(
				'layout' => array(
					'contentSize' => '800px',
					'wideSize'    => '1000px',
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_merge_incoming_data() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color'  => array(
						'custom'  => false,
						'palette' => array(
							array(
								'slug'  => 'red',
								'color' => 'red',
							),
							array(
								'slug'  => 'green',
								'color' => 'green',
							),
						),
					),
					'blocks' => array(
						'core/paragraph' => array(
							'color' => array(
								'custom' => false,
							),
						),
					),
				),
				'styles'   => array(
					'typography' => array(
						'fontSize' => '12',
					),
				),
			)
		);

		$add_new_block = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'blocks' => array(
					'core/list' => array(
						'color' => array(
							'custom' => false,
						),
					),
				),
			),
			'styles'   => array(
				'blocks' => array(
					'core/list' => array(
						'typography' => array(
							'fontSize' => '12',
						),
						'color'      => array(
							'background' => 'brown',
						),
					),
				),
			),
		);

		$add_key_in_settings = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color' => array(
					'customGradient' => true,
				),
			),
		);

		$update_key_in_settings = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color' => array(
					'custom' => true,
				),
			),
		);

		$add_styles = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'blocks' => array(
					'core/group' => array(
						'spacing' => array(
							'padding' => array(
								'top' => '12px',
							),
						),
					),
				),
			),
		);

		$add_key_in_styles = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'blocks' => array(
					'core/group' => array(
						'spacing' => array(
							'padding' => array(
								'bottom' => '12px',
							),
						),
					),
				),
			),
		);

		$add_invalid_context = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'blocks' => array(
					'core/para' => array(
						'typography' => array(
							'lineHeight' => '12',
						),
					),
				),
			),
		);

		$update_presets = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color'      => array(
					'palette'   => array(
						array(
							'slug'  => 'blue',
							'color' => 'blue',
						),
					),
					'gradients' => array(
						array(
							'slug'     => 'gradient',
							'gradient' => 'gradient',
						),
					),
				),
				'typography' => array(
					'fontSizes'    => array(
						array(
							'slug' => 'fontSize',
							'size' => 'fontSize',
						),
					),
					'fontFamilies' => array(
						array(
							'slug'       => 'fontFamily',
							'fontFamily' => 'fontFamily',
						),
					),
				),
			),
		);

		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color'      => array(
					'custom'         => true,
					'customGradient' => true,
					'palette'        => array(
						'theme' => array(
							array(
								'slug'  => 'blue',
								'color' => 'blue',
							),
						),
					),
					'gradients'      => array(
						'theme' => array(
							array(
								'slug'     => 'gradient',
								'gradient' => 'gradient',
							),
						),
					),
				),
				'typography' => array(
					'fontSizes'    => array(
						'theme' => array(
							array(
								'slug' => 'fontSize',
								'size' => 'fontSize',
							),
						),
					),
					'fontFamilies' => array(
						'theme' => array(
							array(
								'slug'       => 'fontFamily',
								'fontFamily' => 'fontFamily',
							),
						),
					),
				),
				'blocks'     => array(
					'core/paragraph' => array(
						'color' => array(
							'custom' => false,
						),
					),
					'core/list'      => array(
						'color' => array(
							'custom' => false,
						),
					),
				),
			),
			'styles'   => array(
				'typography' => array(
					'fontSize' => '12',
				),
				'blocks'     => array(
					'core/group' => array(
						'spacing' => array(
							'padding' => array(
								'top'    => '12px',
								'bottom' => '12px',
							),
						),
					),
					'core/list'  => array(
						'typography' => array(
							'fontSize' => '12',
						),
						'color'      => array(
							'background' => 'brown',
						),
					),
				),
			),
		);

		$theme_json->merge( new WP_Theme_JSON_Gutenberg( $add_new_block ) );
		$theme_json->merge( new WP_Theme_JSON_Gutenberg( $add_key_in_settings ) );
		$theme_json->merge( new WP_Theme_JSON_Gutenberg( $update_key_in_settings ) );
		$theme_json->merge( new WP_Theme_JSON_Gutenberg( $add_styles ) );
		$theme_json->merge( new WP_Theme_JSON_Gutenberg( $add_key_in_styles ) );
		$theme_json->merge( new WP_Theme_JSON_Gutenberg( $add_invalid_context ) );
		$theme_json->merge( new WP_Theme_JSON_Gutenberg( $update_presets ) );
		$actual = $theme_json->get_raw_data();

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_merge_incoming_data_empty_presets() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color'      => array(
						'duotone'   => array(
							array(
								'slug'   => 'value',
								'colors' => array( 'red', 'green' ),
							),
						),
						'gradients' => array(
							array(
								'slug'     => 'gradient',
								'gradient' => 'gradient',
							),
						),
						'palette'   => array(
							array(
								'slug'  => 'red',
								'color' => 'red',
							),
						),
					),
					'spacing'    => array(
						'units' => array( 'px', 'em' ),
					),
					'typography' => array(
						'fontSizes' => array(
							array(
								'slug'  => 'size',
								'value' => 'size',
							),
						),
					),
				),
			)
		);

		$theme_json->merge(
			new WP_Theme_JSON_Gutenberg(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => array(
						'color'      => array(
							'duotone'   => array(),
							'gradients' => array(),
							'palette'   => array(),
						),
						'spacing'    => array(
							'units' => array(),
						),
						'typography' => array(
							'fontSizes' => array(),
						),
					),
				)
			)
		);

		$actual   = $theme_json->get_raw_data();
		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color'      => array(
					'duotone'   => array(
						'theme' => array(),
					),
					'gradients' => array(
						'theme' => array(),
					),
					'palette'   => array(
						'theme' => array(),
					),
				),
				'spacing'    => array(
					'units' => array(),
				),
				'typography' => array(
					'fontSizes' => array(
						'theme' => array(),
					),
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_merge_incoming_data_null_presets() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color'      => array(
						'duotone'   => array(
							array(
								'slug'   => 'value',
								'colors' => array( 'red', 'green' ),
							),
						),
						'gradients' => array(
							array(
								'slug'     => 'gradient',
								'gradient' => 'gradient',
							),
						),
						'palette'   => array(
							array(
								'slug'  => 'red',
								'color' => 'red',
							),
						),
					),
					'spacing'    => array(
						'units' => array( 'px', 'em' ),
					),
					'typography' => array(
						'fontSizes' => array(
							array(
								'slug'  => 'size',
								'value' => 'size',
							),
						),
					),
				),
			)
		);

		$theme_json->merge(
			new WP_Theme_JSON_Gutenberg(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => array(
						'color'      => array(
							'custom' => false,
						),
						'spacing'    => array(
							'margin' => false,
						),
						'typography' => array(
							'lineHeight' => false,
						),
					),
				)
			)
		);

		$actual   = $theme_json->get_raw_data();
		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color'      => array(
					'custom'    => false,
					'duotone'   => array(
						'theme' => array(
							array(
								'slug'   => 'value',
								'colors' => array( 'red', 'green' ),
							),
						),
					),
					'gradients' => array(
						'theme' => array(
							array(
								'slug'     => 'gradient',
								'gradient' => 'gradient',
							),
						),
					),
					'palette'   => array(
						'theme' => array(
							array(
								'slug'  => 'red',
								'color' => 'red',
							),
						),
					),
				),
				'spacing'    => array(
					'margin' => false,
					'units'  => array( 'px', 'em' ),
				),
				'typography' => array(
					'lineHeight' => false,
					'fontSizes'  => array(
						'theme' => array(
							array(
								'slug'  => 'size',
								'value' => 'size',
							),
						),
					),
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_merge_incoming_data_color_presets_with_same_slugs_as_default_are_removed() {
		$defaults = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color'  => array(
						'defaultPalette' => true,
						'palette'        => array(
							array(
								'slug'  => 'red',
								'color' => 'red',
								'name'  => 'Red',
							),
							array(
								'slug'  => 'green',
								'color' => 'green',
								'name'  => 'Green',
							),
						),
					),
					'blocks' => array(
						'core/paragraph' => array(
							'color' => array(
								'palette' => array(
									array(
										'slug'  => 'blue',
										'color' => 'blue',
										'name'  => 'Blue',
									),
								),
							),
						),
					),
				),
			),
			'default'
		);
		$theme    = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color'  => array(
						'palette' => array(
							array(
								'slug'  => 'pink',
								'color' => 'pink',
								'name'  => 'Pink',
							),
							array(
								'slug'  => 'green',
								'color' => 'green',
								'name'  => 'Greenish',
							),
						),
					),
					'blocks' => array(
						'core/paragraph' => array(
							'color' => array(
								'palette' => array(
									array(
										'slug'  => 'blue',
										'color' => 'blue',
										'name'  => 'Bluish',
									),
									array(
										'slug'  => 'yellow',
										'color' => 'yellow',
										'name'  => 'Yellow',
									),
									array(
										'slug'  => 'green',
										'color' => 'green',
										'name'  => 'Block Green',
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color'  => array(
					'palette'        => array(
						'default' => array(
							array(
								'slug'  => 'red',
								'color' => 'red',
								'name'  => 'Red',
							),
							array(
								'slug'  => 'green',
								'color' => 'green',
								'name'  => 'Green',
							),
						),
						'theme'   => array(
							array(
								'slug'  => 'pink',
								'color' => 'pink',
								'name'  => 'Pink',
							),
						),
					),
					'defaultPalette' => true,
				),
				'blocks' => array(
					'core/paragraph' => array(
						'color' => array(
							'palette' => array(
								'default' => array(
									array(
										'slug'  => 'blue',
										'color' => 'blue',
										'name'  => 'Blue',
									),
								),
								'theme'   => array(
									array(
										'slug'  => 'yellow',
										'color' => 'yellow',
										'name'  => 'Yellow',
									),
								),
							),
						),
					),
				),
			),
		);

		$defaults->merge( $theme );
		$actual = $defaults->get_raw_data();

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_merge_incoming_data_color_presets_with_same_slugs_as_default_are_not_removed_if_defaults_are_disabled() {
		$defaults = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color'  => array(
						'defaultPalette' => true, // Emulate the defaults from core theme.json.
						'palette'        => array(
							array(
								'slug'  => 'red',
								'color' => 'red',
								'name'  => 'Red',
							),
							array(
								'slug'  => 'green',
								'color' => 'green',
								'name'  => 'Green',
							),
						),
					),
					'blocks' => array(
						'core/paragraph' => array(
							'color' => array(
								'palette' => array(
									array(
										'slug'  => 'blue',
										'color' => 'blue',
										'name'  => 'Blue',
									),
								),
							),
						),
					),
				),
			),
			'default'
		);
		$theme    = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color'  => array(
						'defaultPalette' => false,
						'palette'        => array(
							array(
								'slug'  => 'pink',
								'color' => 'pink',
								'name'  => 'Pink',
							),
							array(
								'slug'  => 'green',
								'color' => 'green',
								'name'  => 'Greenish',
							),
						),
					),
					'blocks' => array(
						'core/paragraph' => array(
							'color' => array(
								'palette' => array(
									array(
										'slug'  => 'blue',
										'color' => 'blue',
										'name'  => 'Bluish',
									),
									array(
										'slug'  => 'yellow',
										'color' => 'yellow',
										'name'  => 'Yellow',
									),
									array(
										'slug'  => 'green',
										'color' => 'green',
										'name'  => 'Block Green',
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color'  => array(
					'defaultPalette' => false,
					'palette'        => array(
						'default' => array(
							array(
								'slug'  => 'red',
								'color' => 'red',
								'name'  => 'Red',
							),
							array(
								'slug'  => 'green',
								'color' => 'green',
								'name'  => 'Green',
							),
						),
						'theme'   => array(
							array(
								'slug'  => 'pink',
								'color' => 'pink',
								'name'  => 'Pink',
							),
							array(
								'slug'  => 'green',
								'color' => 'green',
								'name'  => 'Greenish',
							),
						),
					),
				),
				'blocks' => array(
					'core/paragraph' => array(
						'color' => array(
							'palette' => array(
								'default' => array(
									array(
										'slug'  => 'blue',
										'color' => 'blue',
										'name'  => 'Blue',
									),
								),
								'theme'   => array(
									array(
										'slug'  => 'blue',
										'color' => 'blue',
										'name'  => 'Bluish',
									),
									array(
										'slug'  => 'yellow',
										'color' => 'yellow',
										'name'  => 'Yellow',
									),
									array(
										'slug'  => 'green',
										'color' => 'green',
										'name'  => 'Block Green',
									),
								),
							),
						),
					),
				),
			),
		);

		$defaults->merge( $theme );
		$actual = $defaults->get_raw_data();

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_merge_incoming_data_presets_use_default_names() {
		$defaults   = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'typography' => array(
						'fontSizes' => array(
							array(
								'name' => 'Small',
								'slug' => 'small',
								'size' => '12px',
							),
							array(
								'name' => 'Large',
								'slug' => 'large',
								'size' => '20px',
							),
						),
					),
				),
			),
			'default'
		);
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'typography' => array(
						'fontSizes' => array(
							array(
								'slug' => 'small',
								'size' => '1.1rem',
							),
							array(
								'slug' => 'large',
								'size' => '1.75rem',
							),
							array(
								'name' => 'Huge',
								'slug' => 'huge',
								'size' => '3rem',
							),
						),
					),
				),
			),
			'theme'
		);
		$expected   = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'typography' => array(
					'fontSizes' => array(
						'default' => array(
							array(
								'name' => 'Small',
								'slug' => 'small',
								'size' => '12px',
							),
							array(
								'name' => 'Large',
								'slug' => 'large',
								'size' => '20px',
							),
						),
						'theme'   => array(
							array(
								'slug' => 'small',
								'size' => '1.1rem',
								'name' => 'Small',
							),
							array(
								'slug' => 'large',
								'size' => '1.75rem',
								'name' => 'Large',
							),
							array(
								'name' => 'Huge',
								'slug' => 'huge',
								'size' => '3rem',
							),
						),
					),
				),
			),
		);
		$defaults->merge( $theme_json );
		$actual = $defaults->get_raw_data();
		$this->assertSameSetsWithIndex( $expected, $actual );
	}

	public function test_merge_incoming_background_styles() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'background' => array(
						'backgroundImage' => array(
							'id'     => 'uploaded',
							'source' => 'file',
							'url'    => 'http://example.org/quote.png',
						),
						'backgroundSize'  => 'cover',
					),
					'blocks'     => array(
						'core/group' => array(
							'background' => array(
								'backgroundImage'      => array(
									'ref' => 'styles.blocks.core/verse.background.backgroundImage',
								),
								'backgroundAttachment' => 'fixed',
							),
						),
						'core/quote' => array(
							'background' => array(
								'backgroundImage'      => array(
									'url' => 'http://example.org/quote.png',
								),
								'backgroundAttachment' => array(
									'ref' => 'styles.blocks.core/group.background.backgroundAttachment',
								),
							),
						),
					),
				),
			)
		);

		$update_background_image_styles = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'background' => array(
					'backgroundImage' => array(
						'url' => 'http://example.org/site.png',
					),
					'backgroundSize'  => 'contain',
				),
				'blocks'     => array(
					'core/group' => array(
						'background' => array(
							'backgroundImage' => array(
								'url' => 'http://example.org/group.png',
							),
						),
					),
					'core/quote' => array(
						'background' => array(
							'backgroundAttachment' => 'fixed',
						),
					),
					'core/verse' => array(
						'background' => array(
							'backgroundImage' => array(
								'ref' => 'styles.blocks.core/group.background.backgroundImage',
							),
						),
					),
				),
			),
		);
		$expected                       = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'background' => array(
					'backgroundImage' => array(
						'url' => 'http://example.org/site.png',
					),
					'backgroundSize'  => 'contain',
				),
				'blocks'     => array(
					'core/group' => array(
						'background' => array(
							'backgroundImage'      => array(
								'url' => 'http://example.org/group.png',
							),
							'backgroundAttachment' => 'fixed',
						),
					),
					'core/quote' => array(
						'background' => array(
							'backgroundImage'      => array(
								'url' => 'http://example.org/quote.png',
							),
							'backgroundAttachment' => 'fixed',
						),
					),
					'core/verse' => array(
						'background' => array(
							'backgroundImage' => array(
								'ref' => 'styles.blocks.core/group.background.backgroundImage',
							),
						),
					),
				),
			),
		);
		$theme_json->merge( new WP_Theme_JSON_Gutenberg( $update_background_image_styles ) );
		$actual = $theme_json->get_raw_data();

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_remove_insecure_properties_removes_unsafe_styles() {
		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'color'    => array(
						'gradient' => 'url(\'data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPScxMCcgaGVpZ2h0PScxMCc+PHNjcmlwdD5hbGVydCgnb2snKTwvc2NyaXB0PjxsaW5lYXJHcmFkaWVudCBpZD0nZ3JhZGllbnQnPjxzdG9wIG9mZnNldD0nMTAlJyBzdG9wLWNvbG9yPScjRjAwJy8+PHN0b3Agb2Zmc2V0PSc5MCUnIHN0b3AtY29sb3I9JyNmY2MnLz4gPC9saW5lYXJHcmFkaWVudD48cmVjdCBmaWxsPSd1cmwoI2dyYWRpZW50KScgeD0nMCcgeT0nMCcgd2lkdGg9JzEwMCUnIGhlaWdodD0nMTAwJScvPjwvc3ZnPg==\')',
						'text'     => 'var:preset|color|dark-red',
					),
					'elements' => array(
						'link' => array(
							'color' => array(
								'gradient'   => 'url(\'data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPScxMCcgaGVpZ2h0PScxMCc+PHNjcmlwdD5hbGVydCgnb2snKTwvc2NyaXB0PjxsaW5lYXJHcmFkaWVudCBpZD0nZ3JhZGllbnQnPjxzdG9wIG9mZnNldD0nMTAlJyBzdG9wLWNvbG9yPScjRjAwJy8+PHN0b3Agb2Zmc2V0PSc5MCUnIHN0b3AtY29sb3I9JyNmY2MnLz4gPC9saW5lYXJHcmFkaWVudD48cmVjdCBmaWxsPSd1cmwoI2dyYWRpZW50KScgeD0nMCcgeT0nMCcgd2lkdGg9JzEwMCUnIGhlaWdodD0nMTAwJScvPjwvc3ZnPg==\')',
								'text'       => 'var:preset|color|dark-pink',
								'background' => 'var:preset|color|dark-red',
							),
						),
					),
					'blocks'   => array(
						'core/image'  => array(
							'filter' => array(
								'duotone' => 'var:preset|duotone|blue-red',
							),
						),
						'core/cover'  => array(
							'filter' => array(
								'duotone' => 'var(--invalid',
							),
						),
						'core/group'  => array(
							'color'    => array(
								'gradient' => 'url(\'data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPScxMCcgaGVpZ2h0PScxMCc+PHNjcmlwdD5hbGVydCgnb2snKTwvc2NyaXB0PjxsaW5lYXJHcmFkaWVudCBpZD0nZ3JhZGllbnQnPjxzdG9wIG9mZnNldD0nMTAlJyBzdG9wLWNvbG9yPScjRjAwJy8+PHN0b3Agb2Zmc2V0PSc5MCUnIHN0b3AtY29sb3I9JyNmY2MnLz4gPC9saW5lYXJHcmFkaWVudD48cmVjdCBmaWxsPSd1cmwoI2dyYWRpZW50KScgeD0nMCcgeT0nMCcgd2lkdGg9JzEwMCUnIGhlaWdodD0nMTAwJScvPjwvc3ZnPg==\')',
								'text'     => 'var:preset|color|dark-gray',
							),
							'elements' => array(
								'link' => array(
									'color' => array(
										'gradient' => 'url(\'data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPScxMCcgaGVpZ2h0PScxMCc+PHNjcmlwdD5hbGVydCgnb2snKTwvc2NyaXB0PjxsaW5lYXJHcmFkaWVudCBpZD0nZ3JhZGllbnQnPjxzdG9wIG9mZnNldD0nMTAlJyBzdG9wLWNvbG9yPScjRjAwJy8+PHN0b3Agb2Zmc2V0PSc5MCUnIHN0b3AtY29sb3I9JyNmY2MnLz4gPC9saW5lYXJHcmFkaWVudD48cmVjdCBmaWxsPSd1cmwoI2dyYWRpZW50KScgeD0nMCcgeT0nMCcgd2lkdGg9JzEwMCUnIGhlaWdodD0nMTAwJScvPjwvc3ZnPg==\')',
										'text'     => 'var:preset|color|dark-pink',
									),
								),
							),
						),
						'invalid/key' => array(
							'background' => 'green',
						),
					),
				),
			)
		);

		$expected = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'color'    => array(
					'text' => 'var(--wp--preset--color--dark-red)',
				),
				'elements' => array(
					'link' => array(
						'color' => array(
							'text'       => 'var(--wp--preset--color--dark-pink)',
							'background' => 'var(--wp--preset--color--dark-red)',
						),
					),
				),
				'blocks'   => array(
					'core/image' => array(
						'filter' => array(
							'duotone' => 'var(--wp--preset--duotone--blue-red)',
						),
					),
					'core/group' => array(
						'color'    => array(
							'text' => 'var(--wp--preset--color--dark-gray)',
						),
						'elements' => array(
							'link' => array(
								'color' => array(
									'text' => 'var(--wp--preset--color--dark-pink)',
								),
							),
						),
					),
				),
			),
		);
		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_remove_insecure_properties_removes_unsafe_styles_sub_properties() {
		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'border'   => array(
						'radius' => array(
							'topLeft'     => '6px',
							'topRight'    => 'var(--invalid',
							'bottomRight' => '6px',
							'bottomLeft'  => '6px',
						),
					),
					'spacing'  => array(
						'padding' => array(
							'top'    => '1px',
							'right'  => '1px',
							'bottom' => 'var(--invalid',
							'left'   => '1px',
						),
					),
					'elements' => array(
						'link' => array(
							'spacing' => array(
								'padding' => array(
									'top'    => '2px',
									'right'  => '2px',
									'bottom' => 'var(--invalid',
									'left'   => '2px',
								),
							),
						),
					),
					'blocks'   => array(
						'core/group' => array(
							'border'   => array(
								'radius' => array(
									'topLeft'     => '5px',
									'topRight'    => 'var(--invalid',
									'bottomRight' => '5px',
									'bottomLeft'  => '5px',
								),
							),
							'spacing'  => array(
								'padding' => array(
									'top'    => '3px',
									'right'  => '3px',
									'bottom' => 'var(--invalid',
									'left'   => '3px',
								),
							),
							'elements' => array(
								'link' => array(
									'spacing' => array(
										'padding' => array(
											'top'    => '4px',
											'right'  => '4px',
											'bottom' => 'var(--invalid',
											'left'   => '4px',
										),
									),
								),
							),
						),
					),
				),
			),
			true
		);

		$expected = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'border'   => array(
					'radius' => array(
						'topLeft'     => '6px',
						'bottomRight' => '6px',
						'bottomLeft'  => '6px',
					),
				),
				'spacing'  => array(
					'padding' => array(
						'top'   => '1px',
						'right' => '1px',
						'left'  => '1px',
					),
				),
				'elements' => array(
					'link' => array(
						'spacing' => array(
							'padding' => array(
								'top'   => '2px',
								'right' => '2px',
								'left'  => '2px',
							),
						),
					),
				),
				'blocks'   => array(
					'core/group' => array(
						'border'   => array(
							'radius' => array(
								'topLeft'     => '5px',
								'bottomRight' => '5px',
								'bottomLeft'  => '5px',
							),
						),
						'spacing'  => array(
							'padding' => array(
								'top'   => '3px',
								'right' => '3px',
								'left'  => '3px',
							),
						),
						'elements' => array(
							'link' => array(
								'spacing' => array(
									'padding' => array(
										'top'   => '4px',
										'right' => '4px',
										'left'  => '4px',
									),
								),
							),
						),
					),
				),
			),
		);
		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	/**
	 * @covers WP_Theme_JSON_Gutenberg::remove_insecure_properties
	 */
	public function test_remove_insecure_properties_preserves_responsive_block_element_styles() {
		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/group' => array(
							'elements' => array(
								'link' => array(
									'color'   => array(
										'text' => 'var:preset|color|dark-gray',
									),
									'@mobile' => array(
										'color' => array(
											'text' => 'var:preset|color|dark-pink',
										),
									),
									'@tablet' => array(
										'color' => array(
											'text' => 'var:preset|color|dark-red',
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'blocks' => array(
					'core/group' => array(
						'elements' => array(
							'link' => array(
								'color'   => array(
									'text' => 'var(--wp--preset--color--dark-gray)',
								),
								'@mobile' => array(
									'color' => array(
										'text' => 'var(--wp--preset--color--dark-pink)',
									),
								),
								'@tablet' => array(
									'color' => array(
										'text' => 'var(--wp--preset--color--dark-red)',
									),
								),
							),
						),
					),
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	/**
	 * @covers WP_Theme_JSON_Gutenberg::remove_insecure_properties
	 */
	public function test_remove_insecure_properties_preserves_responsive_elements_within_block_state() {
		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/group' => array(
							'@mobile' => array(
								'elements' => array(
									'link' => array(
										'color' => array(
											'text' => 'var:preset|color|dark-pink',
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'blocks' => array(
					'core/group' => array(
						'@mobile' => array(
							'elements' => array(
								'link' => array(
									'color' => array(
										'text' => 'var(--wp--preset--color--dark-pink)',
									),
								),
							),
						),
					),
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_remove_insecure_properties_removes_non_preset_settings() {
		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color'   => array(
						'custom'  => true,
						'palette' => array(
							'custom' => array(
								array(
									'name'  => 'Red',
									'slug'  => 'red',
									'color' => '#ff0000',
								),
								array(
									'name'  => 'Green',
									'slug'  => 'green',
									'color' => '#00ff00',
								),
								array(
									'name'  => 'Blue',
									'slug'  => 'blue',
									'color' => '#0000ff',
								),
							),
						),
					),
					'spacing' => array(
						'padding' => false,
					),
					'blocks'  => array(
						'core/group' => array(
							'color'   => array(
								'custom'  => true,
								'palette' => array(
									'custom' => array(
										array(
											'name'  => 'Yellow',
											'slug'  => 'yellow',
											'color' => '#ff0000',
										),
										array(
											'name'  => 'Pink',
											'slug'  => 'pink',
											'color' => '#00ff00',
										),
										array(
											'name'  => 'Orange',
											'slug'  => 'orange',
											'color' => '#0000ff',
										),
									),
								),
							),
							'spacing' => array(
								'padding' => false,
							),
						),
					),
				),
			)
		);

		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color'  => array(
					'palette' => array(
						'custom' => array(
							array(
								'name'  => 'Red',
								'slug'  => 'red',
								'color' => '#ff0000',
							),
							array(
								'name'  => 'Green',
								'slug'  => 'green',
								'color' => '#00ff00',
							),
							array(
								'name'  => 'Blue',
								'slug'  => 'blue',
								'color' => '#0000ff',
							),
						),
					),
				),
				'blocks' => array(
					'core/group' => array(
						'color' => array(
							'palette' => array(
								'custom' => array(
									array(
										'name'  => 'Yellow',
										'slug'  => 'yellow',
										'color' => '#ff0000',
									),
									array(
										'name'  => 'Pink',
										'slug'  => 'pink',
										'color' => '#00ff00',
									),
									array(
										'name'  => 'Orange',
										'slug'  => 'orange',
										'color' => '#0000ff',
									),
								),
							),
						),
					),
				),
			),
		);
		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_remove_insecure_properties_removes_unsafe_preset_settings() {
		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color'      => array(
						'palette' => array(
							'custom' => array(
								array(
									'name'  => 'Red/><b>ok</ok>',
									'slug'  => 'red',
									'color' => '#ff0000',
								),
								array(
									'name'  => 'Green',
									'slug'  => 'a" attr',
									'color' => '#00ff00',
								),
								array(
									'name'  => 'Blue',
									'slug'  => 'blue',
									'color' => 'var(--invalid',
								),
								array(
									'name'  => 'Pink',
									'slug'  => 'pink',
									'color' => '#FFC0CB',
								),
							),
						),
					),
					'typography' => array(
						'fontFamilies' => array(
							'custom' => array(
								array(
									'name'       => 'Helvetica Arial/><b>test</b>',
									'slug'       => 'helvetica-arial',
									'fontFamily' => 'Helvetica Neue, Helvetica, Arial, sans-serif',
								),
								array(
									'name'       => 'Geneva',
									'slug'       => 'geneva#asa',
									'fontFamily' => 'Geneva, Tahoma, Verdana, sans-serif',
								),
								array(
									'name'       => 'Cambria',
									'slug'       => 'cambria',
									'fontFamily' => 'Cambria, Georgia, serif',
								),
								array(
									'name'       => 'Helvetica Arial',
									'slug'       => 'helvetica-arial',
									'fontFamily' => 'var(--invalid',
								),
							),
						),
					),
					'blocks'     => array(
						'core/group' => array(
							'color' => array(
								'palette' => array(
									'custom' => array(
										array(
											'name'  => 'Red/><b>ok</ok>',
											'slug'  => 'red',
											'color' => '#ff0000',
										),
										array(
											'name'  => 'Green',
											'slug'  => 'a" attr',
											'color' => '#00ff00',
										),
										array(
											'name'  => 'Blue',
											'slug'  => 'blue',
											'color' => 'var(--invalid',
										),
										array(
											'name'  => 'Pink',
											'slug'  => 'pink',
											'color' => '#FFC0CB',
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color'      => array(
					'palette' => array(
						'custom' => array(
							array(
								'name'  => 'Pink',
								'slug'  => 'pink',
								'color' => '#FFC0CB',
							),
						),
					),
				),
				'typography' => array(
					'fontFamilies' => array(
						'custom' => array(
							array(
								'name'       => 'Cambria',
								'slug'       => 'cambria',
								'fontFamily' => 'Cambria, Georgia, serif',
							),
						),
					),
				),
				'blocks'     => array(
					'core/group' => array(
						'color' => array(
							'palette' => array(
								'custom' => array(
									array(
										'name'  => 'Pink',
										'slug'  => 'pink',
										'color' => '#FFC0CB',
									),
								),
							),
						),
					),
				),
			),
		);
		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_remove_insecure_properties_applies_safe_styles() {
		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'color' => array(
						'text' => '#abcabc ', // Trailing space.
					),
				),
			),
			true
		);

		$expected = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'color' => array(
					'text' => '#abcabc ',
				),
			),
		);
		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	/**
	 * @covers WP_Theme_JSON_Gutenberg::remove_insecure_properties
	 */
	public function test_remove_insecure_properties_allows_combined_background_gradient_and_image() {
		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'background' => array(
						'backgroundImage' => array(
							'url' => 'https://example.com/image.jpg',
						),
						'gradient'        => 'linear-gradient(135deg, rgba(0,0,0,0.8) 0%, rgba(0,0,0,0) 100%)',
					),
				),
			),
			true
		);

		$expected = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'background' => array(
					'backgroundImage' => array(
						'url' => 'https://example.com/image.jpg',
					),
					'gradient'        => 'linear-gradient(135deg, rgba(0,0,0,0.8) 0%, rgba(0,0,0,0) 100%)',
				),
			),
		);
		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	/**
	 * @covers WP_Theme_JSON_Gutenberg::remove_insecure_properties
	 */
	public function test_remove_insecure_properties_allows_background_gradient_only() {
		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'background' => array(
						'gradient' => 'linear-gradient(135deg, #fff 0%, #000 100%)',
					),
				),
			),
			true
		);

		$expected = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'background' => array(
					'gradient' => 'linear-gradient(135deg, #fff 0%, #000 100%)',
				),
			),
		);
		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	/**
	 * @covers WP_Theme_JSON_Gutenberg::remove_insecure_properties
	 */
	public function test_remove_insecure_properties_should_allow_indirect_properties() {
		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'   => array(
					'spacing' => array(
						'blockGap' => '3em',
					),
					'blocks'  => array(
						'core/social-links' => array(
							'spacing' => array(
								'blockGap' => array(
									'left' => '2em',
									'top'  => '1em',
								),
							),
						),
					),
				),
				'settings' => array(
					'layout' => array(
						'contentSize' => '800px',
						'wideSize'    => '1000px',
					),
				),
			)
		);

		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'   => array(
				'spacing' => array(
					'blockGap' => '3em',
				),
				'blocks'  => array(
					'core/social-links' => array(
						'spacing' => array(
							'blockGap' => array(
								'left' => '2em',
								'top'  => '1em',
							),
						),
					),
				),
			),
			'settings' => array(
				'layout' => array(
					'contentSize' => '800px',
					'wideSize'    => '1000px',
				),
			),
		);

		$this->assertSameSetsWithIndex( $expected, $actual );
	}

	public function test_remove_invalid_element_pseudo_selectors() {
		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'elements' => array(
						'link' => array(
							'color'  => array(
								'text'       => 'hotpink',
								'background' => 'yellow',
							),
							':hover' => array(
								'color' => array(
									'text'       => 'red',
									'background' => 'blue',
								),
							),
							':seen'  => array(
								'color' => array(
									'background' => 'ivory',
								),
							),
						),
					),
				),
			),
			true
		);

		$expected = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'elements' => array(
					'link' => array(
						'color'  => array(
							'text'       => 'hotpink',
							'background' => 'yellow',
						),
						':hover' => array(
							'color' => array(
								'text'       => 'red',
								'background' => 'blue',
							),
						),
					),
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_remove_insecure_properties_preserves_supported_text_input_pseudo_selectors() {
		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'elements' => array(
						'textInput' => array(
							':focus'        => array(
								'color' => array(
									'text' => 'blue',
								),
							),
							':user-invalid' => array(
								'spacing' => array(
									'padding' => array(
										'top' => '1rem',
									),
								),
							),
							'::placeholder' => array(
								'typography' => array(
									'fontStyle' => 'italic',
								),
							),
						),
					),
				),
			),
			'theme'
		);

		$expected = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'elements' => array(
					'textInput' => array(
						':focus'        => array(
							'color' => array(
								'text' => 'blue',
							),
						),
						':user-invalid' => array(
							'spacing' => array(
								'padding' => array(
									'top' => '1rem',
								),
							),
						),
						'::placeholder' => array(
							'typography' => array(
								'fontStyle' => 'italic',
							),
						),
					),
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_get_custom_templates() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'         => 1,
				'customTemplates' => array(
					array(
						'name'  => 'page-home',
						'title' => 'Homepage template',
					),
				),
			)
		);

		$page_templates = $theme_json->get_custom_templates();

		$this->assertEqualSetsWithIndex(
			$page_templates,
			array(
				'page-home' => array(
					'title'     => 'Homepage template',
					'postTypes' => array( 'page' ),
				),
			)
		);
	}

	public function test_get_template_parts() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'       => 1,
				'templateParts' => array(
					array(
						'name'  => 'small-header',
						'title' => 'Small Header',
						'area'  => 'header',
					),
				),
			)
		);

		$template_parts = $theme_json->get_template_parts();

		$this->assertEqualSetsWithIndex(
			$template_parts,
			array(
				'small-header' => array(
					'title' => 'Small Header',
					'area'  => 'header',
				),
			)
		);
	}

	public function test_get_from_editor_settings() {
		$input = array(
			'disableCustomColors'    => true,
			'disableCustomGradients' => true,
			'disableCustomFontSizes' => true,
			'enableCustomLineHeight' => true,
			'enableCustomUnits'      => true,
			'colors'                 => array(
				array(
					'slug'  => 'color-slug',
					'name'  => 'Color Name',
					'color' => 'colorvalue',
				),
			),
			'gradients'              => array(
				array(
					'slug'     => 'gradient-slug',
					'name'     => 'Gradient Name',
					'gradient' => 'gradientvalue',
				),
			),
			'fontSizes'              => array(
				array(
					'slug' => 'size-slug',
					'name' => 'Size Name',
					'size' => 'sizevalue',
				),
			),
		);

		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color'      => array(
					'custom'         => false,
					'customGradient' => false,
					'gradients'      => array(
						array(
							'slug'     => 'gradient-slug',
							'name'     => 'Gradient Name',
							'gradient' => 'gradientvalue',
						),
					),
					'palette'        => array(
						array(
							'slug'  => 'color-slug',
							'name'  => 'Color Name',
							'color' => 'colorvalue',
						),
					),
				),
				'spacing'    => array(
					'units' => array( 'px', 'em', 'rem', 'vh', 'vw', '%' ),
				),
				'typography' => array(
					'customFontSize' => false,
					'lineHeight'     => true,
					'fontSizes'      => array(
						array(
							'slug' => 'size-slug',
							'name' => 'Size Name',
							'size' => 'sizevalue',
						),
					),
				),
			),
		);

		$actual = WP_Theme_JSON_Gutenberg::get_from_editor_settings( $input );

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_get_editor_settings_no_theme_support() {
		$input = array(
			'__unstableEnableFullSiteEditingBlocks' => false,
			'disableCustomColors'                   => false,
			'disableCustomFontSizes'                => false,
			'disableCustomGradients'                => false,
			'enableCustomLineHeight'                => false,
			'enableCustomUnits'                     => false,
			'imageSizes'                            => array(
				array(
					'slug' => 'thumbnail',
					'name' => 'Thumbnail',
				),
				array(
					'slug' => 'medium',
					'name' => 'Medium',
				),
				array(
					'slug' => 'large',
					'name' => 'Large',
				),
				array(
					'slug' => 'full',
					'name' => 'Full Size',
				),
			),
			'isRTL'                                 => false,
			'maxUploadFileSize'                     => 123,
		);

		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color'      => array(
					'custom'         => true,
					'customGradient' => true,
				),
				'spacing'    => array(
					'units' => false,
				),
				'typography' => array(
					'customFontSize' => true,
					'lineHeight'     => false,
				),
			),
		);

		$actual = WP_Theme_JSON_Gutenberg::get_from_editor_settings( $input );

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_get_editor_settings_blank() {
		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(),
		);
		$actual   = WP_Theme_JSON_Gutenberg::get_from_editor_settings( array() );

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_get_editor_settings_custom_units_can_be_disabled() {
		add_theme_support( 'custom-units', array() );
		$actual = WP_Theme_JSON_Gutenberg::get_from_editor_settings( get_classic_theme_supports_block_editor_settings() );
		remove_theme_support( 'custom-units' );

		$expected = array(
			'units'   => array( array() ),
			'padding' => false,
		);

		$this->assertEqualSetsWithIndex( $expected, $actual['settings']['spacing'] );
	}

	public function test_get_editor_settings_custom_units_can_be_enabled() {
		add_theme_support( 'custom-units' );
		$actual = WP_Theme_JSON_Gutenberg::get_from_editor_settings( get_classic_theme_supports_block_editor_settings() );
		remove_theme_support( 'custom-units' );

		$expected = array(
			'units'   => array( 'px', 'em', 'rem', 'vh', 'vw', '%' ),
			'padding' => false,
		);

		$this->assertEqualSetsWithIndex( $expected, $actual['settings']['spacing'] );
	}

	public function test_get_editor_settings_custom_units_can_be_filtered() {
		add_theme_support( 'custom-units', 'rem', 'em' );
		$actual = WP_Theme_JSON_Gutenberg::get_from_editor_settings( get_classic_theme_supports_block_editor_settings() );
		remove_theme_support( 'custom-units' );

		$expected = array(
			'units'   => array( 'rem', 'em' ),
			'padding' => false,
		);
		$this->assertEqualSetsWithIndex( $expected, $actual['settings']['spacing'] );
	}

	public function test_export_data() {
		$theme = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color' => array(
						'palette' => array(
							array(
								'slug'  => 'white',
								'color' => 'white',
								'label' => 'White',
							),
							array(
								'slug'  => 'black',
								'color' => 'black',
								'label' => 'Black',
							),
						),
					),
				),
			)
		);
		$user  = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color' => array(
						'palette' => array(
							array(
								'slug'  => 'white',
								'color' => '#fff',
								'label' => 'User White',
							),
							array(
								'slug'  => 'hotpink',
								'color' => 'hotpink',
								'label' => 'hotpink',
							),
						),
					),
				),
			),
			'custom'
		);

		$theme->merge( $user );
		$actual   = $theme->get_data();
		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color' => array(
					'palette' => array(
						array(
							'slug'  => 'white',
							'color' => '#fff',
							'label' => 'User White',
						),
						array(
							'slug'  => 'black',
							'color' => 'black',
							'label' => 'Black',
						),
						array(
							'slug'  => 'hotpink',
							'color' => 'hotpink',
							'label' => 'hotpink',
						),
					),
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_export_data_deals_with_empty_user_data() {
		$theme = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color' => array(
						'palette' => array(
							array(
								'slug'  => 'white',
								'color' => 'white',
								'label' => 'White',
							),
							array(
								'slug'  => 'black',
								'color' => 'black',
								'label' => 'Black',
							),
						),
					),
				),
			)
		);

		$actual   = $theme->get_data();
		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color' => array(
					'palette' => array(
						array(
							'slug'  => 'white',
							'color' => 'white',
							'label' => 'White',
						),
						array(
							'slug'  => 'black',
							'color' => 'black',
							'label' => 'Black',
						),
					),
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_export_data_deals_with_empty_theme_data() {
		$user = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color' => array(
						'palette' => array(
							array(
								'slug'  => 'white',
								'color' => '#fff',
								'label' => 'User White',
							),
							array(
								'slug'  => 'hotpink',
								'color' => 'hotpink',
								'label' => 'hotpink',
							),
						),
					),
				),
			),
			'custom'
		);

		$actual   = $user->get_data();
		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color' => array(
					'palette' => array(
						array(
							'slug'  => 'white',
							'color' => '#fff',
							'label' => 'User White',
						),
						array(
							'slug'  => 'hotpink',
							'color' => 'hotpink',
							'label' => 'hotpink',
						),
					),
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_export_data_deals_with_empty_data() {
		$theme    = new WP_Theme_JSON_Gutenberg(
			array( 'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA ),
			'theme'
		);
		$actual   = $theme->get_data();
		$expected = array( 'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA );
		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_export_data_sets_appearance_tools() {
		$theme = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'appearanceTools' => true,
					'blocks'          => array(
						'core/paragraph' => array(
							'appearanceTools' => true,
						),
					),
				),
			)
		);

		$actual   = $theme->get_data();
		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'appearanceTools' => true,
				'blocks'          => array(
					'core/paragraph' => array(
						'appearanceTools' => true,
					),
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_export_data_sets_use_root_padding_aware_alignments() {
		$theme = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'useRootPaddingAwareAlignments' => true,
					'blocks'                        => array(
						'core/paragraph' => array(
							'useRootPaddingAwareAlignments' => true,
						),
					),
				),
			)
		);

		$actual   = $theme->get_data();
		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'useRootPaddingAwareAlignments' => true,
				'blocks'                        => array(
					'core/paragraph' => array(
						'useRootPaddingAwareAlignments' => true,
					),
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_remove_invalid_font_family_settings() {
		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'typography' => array(
						'fontFamilies' => array(
							'custom' => array(
								array(
									'name'       => 'Open Sans',
									'slug'       => 'open-sans',
									'fontFamily' => '"Open Sans", sans-serif</style><script>alert("xss")</script>',
								),
								array(
									'name'       => 'Arial',
									'slug'       => 'arial',
									'fontFamily' => 'Arial, serif',
								),
							),
						),
					),
				),
			),
			true
		);

		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'typography' => array(
					'fontFamilies' => array(
						'custom' => array(
							array(
								'name'       => 'Arial',
								'slug'       => 'arial',
								'fontFamily' => 'Arial, serif',
							),
						),
					),
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_get_element_class_name_button() {
		$expected = 'wp-element-button';
		$actual   = WP_Theme_JSON_Gutenberg::get_element_class_name( 'button' );

		$this->assertSame( $expected, $actual );
	}

	public function test_get_element_class_name_invalid() {
		$expected = '';
		$actual   = WP_Theme_JSON_Gutenberg::get_element_class_name( 'unknown-element' );

		$this->assertSame( $expected, $actual );
	}

	/**
	 * Testing that dynamic properties in theme.json return the value they reference,
	 * e.g. array( 'ref' => 'styles.color.background' ) => "#ffffff".
	 */
	public function test_get_property_value_valid() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'color'    => array(
						'background' => '#ffffff',
						'text'       => '#000000',
					),
					'elements' => array(
						'button' => array(
							'color' => array(
								'background' => array( 'ref' => 'styles.color.text' ),
								'text'       => array( 'ref' => 'styles.color.background' ),
							),
						),
					),
				),
			)
		);

		$expected = 'body{background-color: #ffffff;color: #000000;}:root :where(.wp-element-button, .wp-block-button__link){background-color: #000000;color: #ffffff;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	/**
	 * Tests that get_property_value() static method returns an empty string
	 * if the path is invalid or the value is null.
	 *
	 * Also, tests that PHP 8.1 "passing null to non-nullable" deprecation notice
	 * is not thrown when passing the value to strncmp() in the method.
	 *
	 * The notice that we should not see:
	 * `Deprecated: strncmp(): Passing null to parameter #1 ($string1) of type string is deprecated`.
	 *
	 * @dataProvider data_get_property_value_should_return_string_for_invalid_paths_or_null_values
	 *
	 * @covers WP_Theme_JSON_Gutenberg::get_property_value
	 *
	 * @param array $styles An array with style definitions.
	 * @param array $path   Path to the desired properties.
	 */
	public function test_get_property_value_should_return_string_for_invalid_paths_or_null_values( $styles, $path ) {
		$reflection_class = new ReflectionClass( WP_Theme_JSON_Gutenberg::class );

		$get_property_value_method = $reflection_class->getMethod( 'get_property_value' );
		if ( PHP_VERSION_ID < 80100 ) {
			$get_property_value_method->setAccessible( true );
		}
		$result = $get_property_value_method->invoke( null, $styles, $path );

		$this->assertSame( '', $result );
	}

	/**
	 * Data provider for test_get_property_value_should_return_string_for_invalid_paths_or_null_values().
	 *
	 * @return array
	 */
	public function data_get_property_value_should_return_string_for_invalid_paths_or_null_values() {
		return array(
			'empty string' => array(
				'styles' => array(),
				'path'   => array( 'non_existent_path' ),
			),
			'null'         => array(
				'styles' => array( 'some_null_value' => null ),
				'path'   => array( 'some_null_value' ),
			),
		);
	}

	/**
	 * Testing that dynamic properties in theme.json that
	 * refer to other dynamic properties in a loop
	 * should be left untouched.
	 *
	 * @expectedIncorrectUsage get_property_value
	 */
	public function test_get_property_value_loop() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'color'    => array(
						'background' => '#ffffff',
						'text'       => array( 'ref' => 'styles.elements.button.color.background' ),
					),
					'elements' => array(
						'button' => array(
							'color' => array(
								'background' => array( 'ref' => 'styles.color.text' ),
								'text'       => array( 'ref' => 'styles.color.background' ),
							),
						),
					),
				),
			)
		);

		$expected = 'body{background-color: #ffffff;}:root :where(.wp-element-button, .wp-block-button__link){color: #ffffff;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	/**
	 * Testing that dynamic properties in theme.json that
	 * refer to other dynamic properties
	 * should be left unprocessed.
	 *
	 * @expectedIncorrectUsage get_property_value
	 */
	public function test_get_property_value_recursion() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'color'    => array(
						'background' => '#ffffff',
						'text'       => array( 'ref' => 'styles.color.background' ),
					),
					'elements' => array(
						'button' => array(
							'color' => array(
								'background' => array( 'ref' => 'styles.color.text' ),
								'text'       => array( 'ref' => 'styles.color.background' ),
							),
						),
					),
				),
			)
		);

		$expected = 'body{background-color: #ffffff;color: #ffffff;}:root :where(.wp-element-button, .wp-block-button__link){color: #ffffff;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	/**
	 * Testing that dynamic properties in theme.json that
	 * refer to themselves should be left unprocessed.
	 *
	 * @expectedIncorrectUsage get_property_value
	 */
	public function test_get_property_value_self() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'color' => array(
						'background' => '#ffffff',
						'text'       => array( 'ref' => 'styles.color.text' ),
					),
				),
			)
		);

		$expected = 'body{background-color: #ffffff;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	public function test_get_styles_for_block_with_padding_aware_alignments() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'   => array(
					'spacing' => array(
						'padding' => array(
							'top'    => '10px',
							'right'  => '12px',
							'bottom' => '10px',
							'left'   => '12px',
						),
					),
				),
				'settings' => array(
					'useRootPaddingAwareAlignments' => true,
				),
			)
		);

		$metadata = array(
			'path'     => array( 'styles' ),
			'selector' => 'body',
		);

		$expected    = ':where(body) { margin: 0; }.wp-site-blocks { padding-top: var(--wp--style--root--padding-top); padding-bottom: var(--wp--style--root--padding-bottom); }.has-global-padding { padding-right: var(--wp--style--root--padding-right); padding-left: var(--wp--style--root--padding-left); }.has-global-padding > .alignfull { margin-right: calc(var(--wp--style--root--padding-right) * -1); margin-left: calc(var(--wp--style--root--padding-left) * -1); }.has-global-padding :where(:not(.alignfull.is-layout-flow) > .has-global-padding:not(.wp-block-block, .alignfull)) { padding-right: 0; padding-left: 0; }.has-global-padding :where(:not(.alignfull.is-layout-flow) > .has-global-padding:not(.wp-block-block, .alignfull)) > .alignfull { margin-left: 0; margin-right: 0; }.wp-site-blocks > .alignleft { float: left; margin-right: 2em; }.wp-site-blocks > .alignright { float: right; margin-left: 2em; }.wp-site-blocks > .aligncenter { justify-content: center; margin-left: auto; margin-right: auto; }:where(.is-layout-flex){gap: 0.5em;}:where(.is-layout-grid){gap: 0.5em;}.is-layout-flow > .alignleft{float: left;margin-left: 0;margin-right: 2em;}.is-layout-flow > .alignright{float: right;margin-left: 2em;margin-right: 0;}.is-layout-flow > .aligncenter{margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > .alignleft{float: left;margin-left: 0;margin-right: 2em;}.is-layout-constrained > .alignright{float: right;margin-left: 2em;margin-right: 0;}.is-layout-constrained > .aligncenter{margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > :where(:not(.alignleft):not(.alignright):not(.alignfull)){margin-left: auto !important;margin-right: auto !important;}body .is-layout-flex{display: flex;}.is-layout-flex{flex-wrap: wrap;align-items: center;}.is-layout-flex > :is(*, div){margin: 0;}body .is-layout-grid{display: grid;}.is-layout-grid > :is(*, div){margin: 0;}body{--wp--style--root--padding-top: 10px;--wp--style--root--padding-right: 12px;--wp--style--root--padding-bottom: 10px;--wp--style--root--padding-left: 12px;}';
		$root_rules  = $theme_json->get_root_layout_rules( WP_Theme_JSON_Gutenberg::ROOT_BLOCK_SELECTOR, $metadata );
		$style_rules = $theme_json->get_styles_for_block( $metadata );
		$this->assertSameCSS( $expected, $root_rules . $style_rules );
	}

	public function test_get_styles_for_block_without_padding_aware_alignments() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'spacing' => array(
						'padding' => array(
							'top'    => '10px',
							'right'  => '12px',
							'bottom' => '10px',
							'left'   => '12px',
						),
					),
				),
			)
		);

		$metadata = array(
			'path'     => array( 'styles' ),
			'selector' => 'body',
		);

		$expected    = static::$base_styles . 'body{padding-top: 10px;padding-right: 12px;padding-bottom: 10px;padding-left: 12px;}';
		$root_rules  = $theme_json->get_root_layout_rules( WP_Theme_JSON_Gutenberg::ROOT_BLOCK_SELECTOR, $metadata );
		$style_rules = $theme_json->get_styles_for_block( $metadata );
		$this->assertSameCSS( $expected, $root_rules . $style_rules );
	}

	public function test_get_styles_with_content_width() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'layout' => array(
						'contentSize' => '800px',
						'wideSize'    => '1000px',
					),
				),
			)
		);

		$metadata = array(
			'path'     => array( 'settings' ),
			'selector' => 'body',
		);

		$expected = ':root { --wp--style--global--content-size: 800px;--wp--style--global--wide-size: 1000px; }:where(body) { margin: 0; }.wp-site-blocks > .alignleft { float: left; margin-right: 2em; }.wp-site-blocks > .alignright { float: right; margin-left: 2em; }.wp-site-blocks > .aligncenter { justify-content: center; margin-left: auto; margin-right: auto; }:where(.is-layout-flex){gap: 0.5em;}:where(.is-layout-grid){gap: 0.5em;}.is-layout-flow > .alignleft{float: left;margin-left: 0;margin-right: 2em;}.is-layout-flow > .alignright{float: right;margin-left: 2em;margin-right: 0;}.is-layout-flow > .aligncenter{margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > .alignleft{float: left;margin-left: 0;margin-right: 2em;}.is-layout-constrained > .alignright{float: right;margin-left: 2em;margin-right: 0;}.is-layout-constrained > .aligncenter{margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > :where(:not(.alignleft):not(.alignright):not(.alignfull)){max-width: var(--wp--style--global--content-size);margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > .alignwide{max-width: var(--wp--style--global--wide-size);}body .is-layout-flex{display: flex;}.is-layout-flex{flex-wrap: wrap;align-items: center;}.is-layout-flex > :is(*, div){margin: 0;}body .is-layout-grid{display: grid;}.is-layout-grid > :is(*, div){margin: 0;}';
		$this->assertSameCSS( $expected, $theme_json->get_root_layout_rules( WP_Theme_JSON_Gutenberg::ROOT_BLOCK_SELECTOR, $metadata ) );
	}

	public function test_get_styles_with_appearance_tools() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'appearanceTools' => true,
				),
			)
		);

		$metadata = array(
			'path'     => array( 'styles' ),
			'selector' => 'body',
		);

		$expected = ':where(body) { margin: 0; }.wp-site-blocks > .alignleft { float: left; margin-right: 2em; }.wp-site-blocks > .alignright { float: right; margin-left: 2em; }.wp-site-blocks > .aligncenter { justify-content: center; margin-left: auto; margin-right: auto; }:where(.wp-site-blocks) > * { margin-block-start: ; margin-block-end: 0; }:where(.wp-site-blocks) > :first-child { margin-block-start: 0; }:where(.wp-site-blocks) > :last-child { margin-block-end: 0; }:root { --wp--style--block-gap: ; }.is-layout-flow > .alignleft{float: left;margin-left: 0;margin-right: 2em;}.is-layout-flow > .alignright{float: right;margin-left: 2em;margin-right: 0;}.is-layout-flow > .aligncenter{margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > .alignleft{float: left;margin-left: 0;margin-right: 2em;}.is-layout-constrained > .alignright{float: right;margin-left: 2em;margin-right: 0;}.is-layout-constrained > .aligncenter{margin-left: auto !important;margin-right: auto !important;}.is-layout-constrained > :where(:not(.alignleft):not(.alignright):not(.alignfull)){margin-left: auto !important;margin-right: auto !important;}body .is-layout-flex{display: flex;}.is-layout-flex{flex-wrap: wrap;align-items: center;}.is-layout-flex > :is(*, div){margin: 0;}body .is-layout-grid{display: grid;}.is-layout-grid > :is(*, div){margin: 0;}';
		$this->assertSameCSS( $expected, $theme_json->get_root_layout_rules( WP_Theme_JSON_Gutenberg::ROOT_BLOCK_SELECTOR, $metadata ) );
	}

	public function test_sanitization() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'spacing' => array(
						'blockGap' => 'valid value',
					),
					'blocks'  => array(
						'core/group' => array(
							'spacing' => array(
								'margin'  => 'valid value',
								'display' => 'none',
							),
						),
					),
				),
			)
		);

		$actual   = $theme_json->get_raw_data();
		$expected = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'spacing' => array(
					'blockGap' => 'valid value',
				),
				'blocks'  => array(
					'core/group' => array(
						'spacing' => array(
							'margin' => 'valid value',
						),
					),
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_sanitize_for_unregistered_style_variations() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/quote' => array(
							'variations' => array(
								'unregisteredVariation' => array(
									'color' => array(
										'background' => 'hotpink',
									),
								),
								'plain'                 => array(
									'color' => array(
										'background' => 'hotpink',
									),
								),
							),
						),
					),
				),
			)
		);

		$sanitized_theme_json = $theme_json->get_raw_data();
		$expected             = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'blocks' => array(
					'core/quote' => array(
						'variations' => array(
							'plain' => array(
								'color' => array(
									'background' => 'hotpink',
								),
							),
						),
					),
				),
			),
		);
		$this->assertSameSetsWithIndex( $expected, $sanitized_theme_json, 'Sanitized theme.json styles does not match' );
	}

	public function test_unwraps_block_style_variations() {
		gutenberg_register_block_style(
			array( 'core/paragraph', 'core/group' ),
			array(
				'name'  => 'myVariation',
				'label' => 'My variation',
			)
		);

		$input = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'variations' => array(
						'myVariation' => array(
							'color'      => array(
								'background' => 'topLevel',
								'gradient'   => 'topLevel',
							),
							'typography' => array(
								'fontFamily' => 'topLevel',
							),
						),
					),
					'blocks'     => array(
						'core/paragraph' => array(
							'variations' => array(
								'myVariation' => array(
									'color'   => array(
										'background' => 'blockLevel',
										'text'       => 'blockLevel',
									),
									'outline' => array(
										'offset' => 'blockLevel',
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'blocks' => array(
					'core/paragraph' => array(
						'variations' => array(
							'myVariation' => array(
								'color'      => array(
									'background' => 'blockLevel',
									'gradient'   => 'topLevel',
									'text'       => 'blockLevel',
								),
								'typography' => array(
									'fontFamily' => 'topLevel',
								),
								'outline'    => array(
									'offset' => 'blockLevel',
								),
							),
						),
					),
					'core/group'     => array(
						'variations' => array(
							'myVariation' => array(
								'color'      => array(
									'background' => 'topLevel',
									'gradient'   => 'topLevel',
								),
								'typography' => array(
									'fontFamily' => 'topLevel',
								),
							),
						),
					),
				),
			),
		);
		$this->assertSameSetsWithIndex( $expected, $input->get_raw_data(), 'Unwrapped block style variations do not match' );
	}

	/**
	 * @dataProvider data_sanitize_for_block_with_style_variations
	 *
	 * @param array $theme_json_variations Theme.json variations to test.
	 * @param array $expected_sanitized    Expected results after sanitizing.
	 */
	public function test_sanitize_for_block_with_style_variations( $theme_json_variations, $expected_sanitized ) {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/quote' => $theme_json_variations,
					),
				),
			)
		);

		// Validate structure is sanitized.
		$sanitized_theme_json = $theme_json->get_raw_data();
		$this->assertIsArray( $sanitized_theme_json, 'Sanitized theme.json is not an array data type' );
		$this->assertArrayHasKey( 'styles', $sanitized_theme_json, 'Sanitized theme.json does not have an "styles" key' );
		$this->assertSameSetsWithIndex( $expected_sanitized, $sanitized_theme_json['styles'], 'Sanitized theme.json styles does not match' );
	}

	/**
	 * Data provider.
	 *
	 * @return array
	 */
	public function data_sanitize_for_block_with_style_variations() {
		return array(
			'1 variation with 1 valid property'     => array(
				'theme_json_variations' => array(
					'variations' => array(
						'plain' => array(
							'color' => array(
								'background' => 'hotpink',
							),
						),
					),
				),
				'expected_sanitized'    => array(
					'blocks' => array(
						'core/quote' => array(
							'variations' => array(
								'plain' => array(
									'color' => array(
										'background' => 'hotpink',
									),
								),
							),
						),
					),
				),
			),
			'1 variation with 2 invalid properties' => array(
				'theme_json_variations' => array(
					'variations' => array(
						'plain' => array(
							'color'            => array(
								'background' => 'hotpink',
							),
							'invalidProperty1' => 'value1',
							'invalidProperty2' => 'value2',
						),
					),
				),
				'expected_sanitized'    => array(
					'blocks' => array(
						'core/quote' => array(
							'variations' => array(
								'plain' => array(
									'color' => array(
										'background' => 'hotpink',
									),
								),
							),
						),
					),
				),
			),
		);
	}

	/**
	 * Tests that invalid properties are removed from the theme.json inside indexed arrays as settings.typography.fontFamilies.
	 */
	public function test_sanitize_indexed_arrays() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'badKey2'  => 'I am Evil!',
				'settings' => array(
					'badKey3'    => 'I am Evil!',
					'typography' => array(
						'badKey4'      => 'I am Evil!',
						'fontFamilies' => array(
							'custom' => array(
								array(
									'badKey4'    => 'I am Evil!',
									'name'       => 'Arial',
									'slug'       => 'arial',
									'fontFamily' => 'Arial, sans-serif',
								),
							),
							'theme'  => array(
								array(
									'badKey5'    => 'I am Evil!',
									'name'       => 'Piazzolla',
									'slug'       => 'piazzolla',
									'fontFamily' => 'Piazzolla',
									'fontFace'   => array(
										array(
											'badKey6'    => 'I am Evil!',
											'fontFamily' => 'Piazzolla',
											'fontStyle'  => 'italic',
											'fontWeight' => '400',
											'src'        => 'https://example.com/font.ttf',
										),
										array(
											'badKey7'    => 'I am Evil!',
											'fontFamily' => 'Piazzolla',
											'fontStyle'  => 'italic',
											'fontWeight' => '400',
											'src'        => 'https://example.com/font.ttf',
										),
									),
								),
								array(
									'badKey8'    => 'I am Evil!',
									'name'       => 'Inter',
									'slug'       => 'Inter',
									'fontFamily' => 'Inter',
									'fontFace'   => array(
										array(
											'badKey9'    => 'I am Evil!',
											'fontFamily' => 'Inter',
											'fontStyle'  => 'italic',
											'fontWeight' => '400',
											'src'        => 'https://example.com/font.ttf',
										),
										array(
											'badKey10'   => 'I am Evil!',
											'fontFamily' => 'Inter',
											'fontStyle'  => 'italic',
											'fontWeight' => '400',
											'src'        => 'https://example.com/font.ttf',
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$expected_sanitized   = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'typography' => array(
					'fontFamilies' => array(
						'custom' => array(
							array(
								'name'       => 'Arial',
								'slug'       => 'arial',
								'fontFamily' => 'Arial, sans-serif',
							),
						),
						'theme'  => array(
							array(
								'name'       => 'Piazzolla',
								'slug'       => 'piazzolla',
								'fontFamily' => 'Piazzolla',
								'fontFace'   => array(
									array(
										'fontFamily' => 'Piazzolla',
										'fontStyle'  => 'italic',
										'fontWeight' => '400',
										'src'        => 'https://example.com/font.ttf',
									),
									array(
										'fontFamily' => 'Piazzolla',
										'fontStyle'  => 'italic',
										'fontWeight' => '400',
										'src'        => 'https://example.com/font.ttf',
									),
								),
							),
							array(
								'name'       => 'Inter',
								'slug'       => 'Inter',
								'fontFamily' => 'Inter',
								'fontFace'   => array(
									array(
										'fontFamily' => 'Inter',
										'fontStyle'  => 'italic',
										'fontWeight' => '400',
										'src'        => 'https://example.com/font.ttf',
									),
									array(
										'fontFamily' => 'Inter',
										'fontStyle'  => 'italic',
										'fontWeight' => '400',
										'src'        => 'https://example.com/font.ttf',
									),
								),
							),
						),
					),
				),
			),
		);
		$sanitized_theme_json = $theme_json->get_raw_data();
		$this->assertSameSetsWithIndex( $expected_sanitized, $sanitized_theme_json, 'Sanitized theme.json does not match' );
	}

	/**
	 * @dataProvider data_sanitize_with_invalid_style_variation
	 *
	 * @param array $theme_json_variations The theme.json variations to test.
	 */
	public function test_sanitize_with_invalid_style_variation( $theme_json_variations ) {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/quote' => $theme_json_variations,
					),
				),
			)
		);

		// Validate structure is sanitized.
		$sanitized_theme_json = $theme_json->get_raw_data();
		$this->assertIsArray( $sanitized_theme_json, 'Sanitized theme.json is not an array data type' );
		$this->assertArrayNotHasKey( 'styles', $sanitized_theme_json, 'Sanitized theme.json should not have a "styles" key' );
	}

	/**
	 * Data provider.
	 *
	 * @return array
	 */
	public function data_sanitize_with_invalid_style_variation() {
		return array(
			'empty string variation' => array(
				array(
					'variations' => '',
				),
			),
			'boolean variation'      => array(
				array(
					'variations' => false,
				),
			),
		);
	}

	/**
	 * @dataProvider data_get_stylesheet_ignores_values_of_unexpected_types
	 *
	 * @param array $theme_json_data The theme.json data, without the version.
	 */
	public function test_get_stylesheet_ignores_values_of_unexpected_types( $theme_json_data ) {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array_merge( array( 'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA ), $theme_json_data )
		);

		$this->assertIsString( $theme_json->get_stylesheet() );
	}

	/**
	 * Data provider.
	 *
	 * @return array
	 */
	public function data_get_stylesheet_ignores_values_of_unexpected_types() {
		return array(
			'element custom css as an object'       => array(
				array( 'styles' => array( 'elements' => array( 'link' => array( 'css' => array( 'color' => 'red' ) ) ) ) ),
			),
			'block custom css as a list'            => array(
				array( 'styles' => array( 'blocks' => array( 'core/paragraph' => array( 'css' => array( 'color: red;' ) ) ) ) ),
			),
			'ref as an array'                       => array(
				array( 'styles' => array( 'color' => array( 'text' => array( 'ref' => array( 'styles', 'color' ) ) ) ) ),
			),
			'palette as a list of strings'          => array(
				array( 'settings' => array( 'color' => array( 'palette' => array( '#000', '#fff' ) ) ) ),
			),
			'palette keyed by origin with a string' => array(
				array( 'settings' => array( 'color' => array( 'palette' => array( 'custom' => array( '#000' ) ) ) ) ),
			),
			'palette mixing a list and an origin'   => array(
				array(
					'settings' => array(
						'color' => array(
							'palette' => array(
								0       => '#000',
								'theme' => '#fff',
							),
						),
					),
				),
			),
			'preset slug as an array'               => array(
				array(
					'settings' => array(
						'typography' => array(
							'fontSizes' => array(
								array(
									'slug' => array( 'small' ),
									'size' => '1rem',
								),
							),
						),
					),
				),
			),
			'font families as a list of strings'    => array(
				array( 'settings' => array( 'typography' => array( 'fontFamilies' => array( 'Inter' ) ) ) ),
			),
			'spacing scale as a string'             => array(
				array( 'settings' => array( 'spacing' => array( 'spacingScale' => '1.5' ) ) ),
			),
			'spacing scale unit as an array'        => array(
				array(
					'settings' => array(
						'spacing' => array(
							'spacingScale' => array(
								'operator'   => '*',
								'increment'  => 1.5,
								'steps'      => 7,
								'mediumStep' => 1.5,
								'unit'       => array( 'rem' ),
							),
						),
					),
				),
			),
			'shared style variation as a string'    => array(
				array( 'styles' => array( 'variations' => array( 'plain' => 'red' ) ) ),
			),
			'block types item as an array'          => array(
				array( 'blockTypes' => array( array( 'core/button' ) ) ),
			),
		);
	}

	public function test_sanitize_removes_preset_items_of_unexpected_types() {
		$valid_color = array(
			'slug'  => 'black',
			'color' => '#000',
			'name'  => 'Black',
		);
		$int_slug    = array(
			'slug'  => 50,
			'color' => '#888',
			'name'  => 'Grey',
		);
		$invalid     = array(
			'#fff',
			array(
				'slug'  => array( 'white' ),
				'color' => '#fff',
			),
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color'  => array( 'palette' => array_merge( $invalid, array( $valid_color, $int_slug ) ) ),
					'blocks' => array(
						'core/paragraph' => array(
							'color' => array( 'palette' => array( 'custom' => array_merge( $invalid, array( $valid_color, $int_slug ) ) ) ),
						),
					),
				),
			)
		);
		$settings   = $theme_json->get_settings();

		$this->assertSame( array( $valid_color, $int_slug ), $settings['color']['palette']['theme'], 'Top-level preset list' );
		$this->assertSame( array( $valid_color, $int_slug ), $settings['blocks']['core/paragraph']['color']['palette']['custom'], 'Block-level presets keyed by origin' );
	}

	public function test_remove_insecure_properties_removes_preset_items_of_unexpected_types() {
		$valid_color = array(
			'slug'  => 'black',
			'color' => '#000',
			'name'  => 'Black',
		);

		$sanitized = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array( 'color' => array( 'palette' => array( 'custom' => array( '#fff', $valid_color ) ) ) ),
			),
			'custom'
		);

		$this->assertSame( array( $valid_color ), $sanitized['settings']['color']['palette']['custom'] );
	}

	public function test_merge_does_not_generate_spacing_sizes_from_a_non_array_per_origin_spacing_scale() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'spacing' => array(
						'spacingScale' => array(
							'operator'   => '*',
							'increment'  => 1.5,
							'steps'      => 3,
							'mediumStep' => 1.5,
							'unit'       => 'rem',
						),
					),
				),
			),
			'default'
		);
		$theme_json->merge(
			new WP_Theme_JSON_Gutenberg(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => array( 'spacing' => array( 'spacingScale' => array( 'theme' => '1.5' ) ) ),
				)
			)
		);
		$spacing_sizes = $theme_json->get_settings()['spacing']['spacingSizes'];

		$this->assertSame( array(), $spacing_sizes['theme'], 'The theme layer with a non-array spacing scale should generate no sizes.' );
		$this->assertSame(
			array(
				array(
					'name' => 'Small',
					'slug' => '40',
					'size' => '1rem',
				),
				array(
					'name' => 'Medium',
					'slug' => '50',
					'size' => '1.5rem',
				),
				array(
					'name' => 'Large',
					'slug' => '60',
					'size' => '2.25rem',
				),
			),
			$spacing_sizes['default'],
			'The default layer sizes should be unaffected.'
		);
	}

	/**
	 * @dataProvider data_get_styles_for_block_with_style_variations
	 *
	 * @param array  $theme_json_variations Theme.json variations to test.
	 * @param string $metadata_variations   Style variations to test.
	 * @param string $expected              Expected results for styling.
	 */
	public function test_get_styles_for_block_with_style_variations( $theme_json_variations, $metadata_variations, $expected ) {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/quote' => $theme_json_variations,
					),
				),
			)
		);

		// Validate styles are generated properly.
		$metadata      = array(
			'path'       => array( 'styles', 'blocks', 'core/quote' ),
			'selector'   => '.wp-block-quote',
			'variations' => $metadata_variations,
		);
		$actual_styles = $theme_json->get_styles_for_block( $metadata );
		$this->assertSame( $expected, $actual_styles );
	}

	/**
	 * Data provider.
	 *
	 * @return array
	 */
	public function data_get_styles_for_block_with_style_variations() {
		$plain = array(
			'metadata' => array(
				'path'     => array( 'styles', 'blocks', 'core/quote', 'variations', 'plain' ),
				'selector' => '.is-style-plain.wp-block-quote',
			),
			'styles'   => ':root :where(.is-style-plain.wp-block-quote){background-color: hotpink;}',
		);

		return array(
			'1 variation with 1 invalid property'   => array(
				'theme_json_variations' => array(
					'variations' => array(
						'plain' => array(
							'color' => array(
								'background' => 'hotpink',
							),
						),
					),
				),
				'metadata_variation'    => array( $plain['metadata'] ),
				'expected'              => $plain['styles'],
			),
			'1 variation with 2 invalid properties' => array(
				'theme_json_variations' => array(
					'variations' => array(
						'plain' => array(
							'color'            => array(
								'background' => 'hotpink',
							),
							'invalidProperty1' => 'value1',
							'invalidProperty2' => 'value2',
						),
					),
				),
				'metadata_variation'    => array( $plain['metadata'] ),
				'expected'              => $plain['styles'],
			),
		);
	}

	public function test_get_styles_for_block_with_style_variations_and_custom_selectors() {
		$color_selector = '.wp-block-test-milk .liquid, .wp-block-test-milk:is(.frothed, .steamed) .foam, .wp-block-test-milk:not(.spoiled), .wp-block-test-milk.in-bottle';

		register_block_type(
			'test/milk',
			array(
				'api_version' => 3,
				'selectors'   => array(
					'root'  => '.milk',
					'color' => $color_selector,
				),
			)
		);

		register_block_style(
			'test/milk',
			array(
				'name'  => 'chocolate',
				'label' => 'Chocolate',
			)
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'test/milk' => array(
							'color'      => array(
								'background' => 'white',
							),
							'variations' => array(
								'chocolate' => array(
									'color' => array(
										'background' => '#35281E',
									),
								),
							),
						),
					),
				),
			)
		);

		$metadata = array(
			'name'       => 'test/milk',
			'path'       => array( 'styles', 'blocks', 'test/milk' ),
			'selector'   => '.wp-block-test-milk',
			'selectors'  => array(
				'color' => $color_selector,
			),
			'variations' => array(
				'chocolate' => array(
					'path'     => array( 'styles', 'blocks', 'test/milk', 'variations', 'chocolate' ),
					'selector' => '.is-style-chocolate.wp-block-test-milk',
				),
			),
		);

		$actual_styles    = $theme_json->get_styles_for_block( $metadata );
		$default_styles   = ':root :where(.wp-block-test-milk .liquid, .wp-block-test-milk:is(.frothed, .steamed) .foam, .wp-block-test-milk:not(.spoiled), .wp-block-test-milk.in-bottle){background-color: white;}';
		$variation_styles = ':root :where(.wp-block-test-milk.is-style-chocolate .liquid, .wp-block-test-milk.is-style-chocolate:is(.frothed, .steamed) .foam, .wp-block-test-milk.is-style-chocolate:not(.spoiled), .wp-block-test-milk.in-bottle.is-style-chocolate){background-color: #35281E;}';
		$expected         = $default_styles . $variation_styles;

		unregister_block_style( 'test/milk', 'chocolate' );
		unregister_block_type( 'test/milk' );

		$this->assertSame( $expected, $actual_styles );
	}

	public function test_get_styles_for_block_with_style_variation_width_and_custom_selector() {
		register_block_style(
			'core/button',
			array(
				'name'  => 'outline',
				'label' => 'Outline',
			)
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/button' => array(
							'variations' => array(
								'outline' => array(
									'dimensions' => array(
										'width' => '10rem',
									),
									':hover'     => array(
										'dimensions' => array(
											'width' => '20rem',
										),
										'color'      => array(
											'background' => 'red',
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$metadata = array(
			'name'       => 'core/button',
			'path'       => array( 'styles', 'blocks', 'core/button' ),
			'selector'   => '.wp-block-button .wp-block-button__link',
			'selectors'  => array(
				'dimensions' => array(
					'root'  => '.wp-block-button',
					'width' => '.wp-block-button',
				),
			),
			'variations' => array(
				'outline' => array(
					'path'     => array( 'styles', 'blocks', 'core/button', 'variations', 'outline' ),
					'selector' => '.wp-block-button.is-style-outline .wp-block-button__link',
				),
			),
		);

		$actual_styles = $theme_json->get_styles_for_block( $metadata );
		$expected      = ':root :where(.wp-block-button.is-style-outline){width: 10rem;}:root :where(.wp-block-button.is-style-outline:hover){width: 20rem;}:root :where(.wp-block-button.is-style-outline .wp-block-button__link:hover){background-color: red;}';

		unregister_block_style( 'core/button', 'outline' );

		$this->assertSame( $expected, $actual_styles );
	}

	public function test_get_stylesheet_with_scoped_style_variation_width_and_custom_selector() {
		register_block_style(
			'core/button',
			array(
				'name'  => 'outline--3',
				'label' => 'Outline',
			)
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/button' => array(
							'variations' => array(
								'outline--3' => array(
									'dimensions' => array(
										'width' => '10rem',
									),
									':hover'     => array(
										'dimensions' => array(
											'width' => '20rem',
										),
										'color'      => array(
											'background' => 'red',
										),
									),
									'@tablet'    => array(
										'dimensions' => array(
											'width' => '30rem',
										),
										':hover'     => array(
											'dimensions' => array(
												'width' => '40rem',
											),
											'color'      => array(
												'background' => 'blue',
											),
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$actual_styles = $theme_json->get_stylesheet(
			array( 'styles' ),
			array( 'custom' ),
			array(
				'include_block_style_variations' => true,
				'skip_root_layout_styles'        => true,
				'scope'                          => '.is-style-outline--3',
			)
		);
		$expected      = ':root :where(.wp-block-button.is-style-outline--3){width: 10rem;}@media (480px < width <= 782px){:root :where(.wp-block-button.is-style-outline--3){width: 30rem;}}:root :where(.wp-block-button.is-style-outline--3:hover){width: 20rem;}:root :where(.wp-block-button.is-style-outline--3 .wp-block-button__link:hover){background-color: red;}@media (480px < width <= 782px){:root :where(.wp-block-button.is-style-outline--3:hover){width: 40rem;}}@media (480px < width <= 782px){:root :where(.wp-block-button.is-style-outline--3 .wp-block-button__link:hover){background-color: blue;}}';

		unregister_block_style( 'core/button', 'outline--3' );

		$this->assertSame( $expected, $actual_styles );
	}

	public function test_get_styles_for_block_with_style_variations_and_block_gap() {
		register_block_style(
			'core/group',
			array(
				'name'  => 'withGap',
				'label' => 'With Gap',
			)
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'spacing' => array(
						'blockGap' => true,
					),
				),
				'styles'   => array(
					'blocks' => array(
						'core/group' => array(
							'variations' => array(
								'withGap' => array(
									'color'   => array(
										'background' => 'tomato',
									),
									'spacing' => array(
										'blockGap' => '5rem',
									),
								),
							),
						),
					),
				),
			)
		);

		$metadata = array(
			'name'       => 'core/group',
			'path'       => array( 'styles', 'blocks', 'core/group' ),
			'selector'   => '.wp-block-group',
			'css'        => '.wp-block-group',
			'variations' => array(
				array(
					'path'     => array( 'styles', 'blocks', 'core/group', 'variations', 'withGap' ),
					'selector' => '.is-style-withGap.wp-block-group',
				),
			),
		);

		$actual_styles = $theme_json->get_styles_for_block( $metadata );

		unregister_block_style( 'core/group', 'withGap' );

		$expected = ':root :where(.is-style-withGap.wp-block-group){background-color: tomato;}:root :where(.is-style-withGap.wp-block-group.wp-block-group-is-layout-flow) > :first-child{margin-block-start: 0;}:root :where(.is-style-withGap.wp-block-group.wp-block-group-is-layout-flow) > :last-child{margin-block-end: 0;}:root :where(.is-style-withGap.wp-block-group.wp-block-group-is-layout-flow) > *{margin-block-start: 5rem;margin-block-end: 0;}:root :where(.is-style-withGap.wp-block-group.wp-block-group-is-layout-constrained) > :first-child{margin-block-start: 0;}:root :where(.is-style-withGap.wp-block-group.wp-block-group-is-layout-constrained) > :last-child{margin-block-end: 0;}:root :where(.is-style-withGap.wp-block-group.wp-block-group-is-layout-constrained) > *{margin-block-start: 5rem;margin-block-end: 0;}:root :where(.is-style-withGap.wp-block-group.wp-block-group-is-layout-flex){gap: 5rem;}:root :where(.is-style-withGap.wp-block-group.wp-block-group-is-layout-grid){gap: 5rem;}';
		$this->assertSame( $expected, $actual_styles );
	}

	public function test_block_style_variations() {
		wp_set_current_user( static::$administrator_id );

		$expected = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'blocks' => array(
					'core/button' => array(
						'color'      => array(
							'background' => 'blue',
						),
						'variations' => array(
							'outline' => array(
								'color' => array(
									'background' => 'purple',
								),
							),
						),
					),
				),
			),
		);

		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties( $expected );

		$this->assertSameSetsWithIndex( $expected, $actual );
	}

	public function test_block_style_variations_with_invalid_properties() {
		wp_set_current_user( static::$administrator_id );

		$partially_invalid_variation = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'blocks' => array(
					'core/button' => array(
						'color'      => array(
							'background' => 'blue',
						),
						'variations' => array(
							'outline' => array(
								'color'   => array(
									'background' => 'purple',
								),
								'invalid' => array(
									'value' => 'should be stripped',
								),
							),
						),
					),
				),
			),
		);

		$expected = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'blocks' => array(
					'core/button' => array(
						'color'      => array(
							'background' => 'blue',
						),
						'variations' => array(
							'outline' => array(
								'color' => array(
									'background' => 'purple',
								),
							),
						),
					),
				),
			),
		);

		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties( $partially_invalid_variation );

		$this->assertSameSetsWithIndex( $expected, $actual );
	}

	public function test_block_style_variations_with_inner_blocks_and_elements() {
		wp_set_current_user( static::$administrator_id );
		gutenberg_register_block_style(
			array( 'core/group' ),
			array(
				'name'  => 'custom-group',
				'label' => 'Custom Group',
			)
		);

		$expected = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'blocks' => array(
					'core/group' => array(
						'color'      => array(
							'background' => 'blue',
						),
						'variations' => array(
							'custom-group' => array(
								'color'    => array(
									'background' => 'purple',
								),
								'blocks'   => array(
									'core/paragraph' => array(
										'color'    => array(
											'text' => 'red',
										),
										'elements' => array(
											'link' => array(
												'color'  => array(
													'text' => 'blue',
												),
												':hover' => array(
													'color' => array(
														'text' => 'green',
													),
												),
											),
										),
									),
									'core/heading'   => array(
										'typography' => array(
											'fontSize' => '24px',
										),
									),
								),
								'elements' => array(
									'link' => array(
										'color'  => array(
											'text' => 'yellow',
										),
										':hover' => array(
											'color' => array(
												'text' => 'orange',
											),
										),
									),
								),
							),
						),
					),
				),
			),
		);

		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties( $expected );

		// The sanitization processes blocks in a specific order which might differ to the theme.json input.
		$this->assertEqualsCanonicalizing(
			$expected,
			$actual,
			'Block style variations data does not match when inner blocks or element styles present'
		);
	}

	public function test_block_style_variations_with_invalid_inner_block_or_element_styles() {
		wp_set_current_user( static::$administrator_id );
		gutenberg_register_block_style(
			array( 'core/group' ),
			array(
				'name'  => 'custom-group',
				'label' => 'Custom Group',
			)
		);

		$input = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'blocks' => array(
					'core/group' => array(
						'variations' => array(
							'custom-group' => array(
								'blocks'   => array(
									'core/paragraph' => array(
										'color'      => array(
											'text' => 'red',
										),
										'typography' => array(
											'fontSize' => 'alert(1)', // Should be removed.
										),
										'elements'   => array(
											'link' => array(
												'color' => array(
													'text' => 'blue',
												),
												'css'   => 'unsafe-value', // Should be removed.
											),
										),
										'custom'     => 'unsafe-value', // Should be removed.
									),
								),
								'elements' => array(
									'link' => array(
										'color'      => array(
											'text' => 'yellow',
										),
										'javascript' => 'alert(1)', // Should be removed.
									),
								),
							),
						),
					),
				),
			),
		);

		$expected = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'blocks' => array(
					'core/group' => array(
						'variations' => array(
							'custom-group' => array(
								'blocks'   => array(
									'core/paragraph' => array(
										'color'    => array(
											'text' => 'red',
										),
										'elements' => array(
											'link' => array(
												'color' => array(
													'text' => 'blue',
												),
											),
										),
									),
								),
								'elements' => array(
									'link' => array(
										'color' => array(
											'text' => 'yellow',
										),
									),
								),
							),
						),
					),
				),
			),
		);

		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties( $input );

		// The sanitization processes blocks in a specific order which might differ to the theme.json input.
		$this->assertEqualsCanonicalizing(
			$expected,
			$actual,
			'Insecure properties were not removed from block style variation inner block types or elements'
		);
	}

	/**
	 * Tests generating the spacing presets array based on the spacing scale provided.
	 *
	 * @dataProvider data_set_spacing_sizes
	 */
	public function test_set_spacing_sizes( $spacing_scale, $expected_output ) {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'spacing' => array(
						'spacingScale' => $spacing_scale,
					),
				),
			),
			'default'
		);

		$this->assertSame( $expected_output, _wp_array_get( $theme_json->get_raw_data(), array( 'settings', 'spacing', 'spacingSizes', 'default' ) ) );
	}

	/**
	 * Data provider for spacing scale tests.
	 *
	 * @return array
	 */
	public function data_set_spacing_sizes() {
		return array(
			'only one value when single step in spacing scale' => array(
				'spacing_scale'   => array(
					'operator'   => '+',
					'increment'  => 1.5,
					'steps'      => 1,
					'mediumStep' => 4,
					'unit'       => 'rem',
				),
				'expected_output' => array(
					array(
						'name' => 'Medium',
						'slug' => '50',
						'size' => '4rem',
					),
				),
			),
			'one step above medium when two steps in spacing scale' => array(
				'spacing_scale'   => array(
					'operator'   => '+',
					'increment'  => 1.5,
					'steps'      => 2,
					'mediumStep' => 4,
					'unit'       => 'rem',
				),
				'expected_output' => array(
					array(
						'name' => 'Medium',
						'slug' => '50',
						'size' => '4rem',
					),
					array(
						'name' => 'Large',
						'slug' => '60',
						'size' => '5.5rem',
					),
				),
			),
			'one step above medium and one below when three steps in spacing scale' => array(
				'spacing_scale'   => array(
					'operator'   => '+',
					'increment'  => 1.5,
					'steps'      => 3,
					'mediumStep' => 4,
					'unit'       => 'rem',
				),
				'expected_output' => array(
					array(
						'name' => 'Small',
						'slug' => '40',
						'size' => '2.5rem',
					),
					array(
						'name' => 'Medium',
						'slug' => '50',
						'size' => '4rem',
					),
					array(
						'name' => 'Large',
						'slug' => '60',
						'size' => '5.5rem',
					),
				),
			),
			'extra step added above medium when an even number of steps > 2 specified' => array(
				'spacing_scale'   => array(
					'operator'   => '+',
					'increment'  => 1.5,
					'steps'      => 4,
					'mediumStep' => 4,
					'unit'       => 'rem',
				),
				'expected_output' => array(
					array(
						'name' => 'Small',
						'slug' => '40',
						'size' => '2.5rem',
					),
					array(
						'name' => 'Medium',
						'slug' => '50',
						'size' => '4rem',
					),
					array(
						'name' => 'Large',
						'slug' => '60',
						'size' => '5.5rem',
					),
					array(
						'name' => 'X-Large',
						'slug' => '70',
						'size' => '7rem',
					),
				),
			),
			'extra steps above medium if bottom end will go below zero' => array(
				'spacing_scale'   => array(
					'operator'   => '+',
					'increment'  => 2.5,
					'steps'      => 5,
					'mediumStep' => 5,
					'unit'       => 'rem',
				),
				'expected_output' => array(
					array(
						'name' => 'Small',
						'slug' => '40',
						'size' => '2.5rem',
					),
					array(
						'name' => 'Medium',
						'slug' => '50',
						'size' => '5rem',
					),
					array(
						'name' => 'Large',
						'slug' => '60',
						'size' => '7.5rem',
					),
					array(
						'name' => 'X-Large',
						'slug' => '70',
						'size' => '10rem',
					),
					array(
						'name' => '2X-Large',
						'slug' => '80',
						'size' => '12.5rem',
					),
				),
			),
			'multiplier correctly calculated above and below medium' => array(
				'spacing_scale'   => array(
					'operator'   => '*',
					'increment'  => 1.5,
					'steps'      => 5,
					'mediumStep' => 1.5,
					'unit'       => 'rem',
				),
				'expected_output' => array(
					array(
						'name' => 'X-Small',
						'slug' => '30',
						'size' => '0.67rem',
					),
					array(
						'name' => 'Small',
						'slug' => '40',
						'size' => '1rem',
					),
					array(
						'name' => 'Medium',
						'slug' => '50',
						'size' => '1.5rem',
					),
					array(
						'name' => 'Large',
						'slug' => '60',
						'size' => '2.25rem',
					),
					array(
						'name' => 'X-Large',
						'slug' => '70',
						'size' => '3.38rem',
					),
				),
			),
			'increment < 1 combined showing * operator acting as divisor above and below medium' => array(
				'spacing_scale'   => array(
					'operator'   => '*',
					'increment'  => 0.25,
					'steps'      => 5,
					'mediumStep' => 1.5,
					'unit'       => 'rem',
				),
				'expected_output' => array(
					array(
						'name' => 'X-Small',
						'slug' => '30',
						'size' => '0.09rem',
					),
					array(
						'name' => 'Small',
						'slug' => '40',
						'size' => '0.38rem',
					),
					array(
						'name' => 'Medium',
						'slug' => '50',
						'size' => '1.5rem',
					),
					array(
						'name' => 'Large',
						'slug' => '60',
						'size' => '6rem',
					),
					array(
						'name' => 'X-Large',
						'slug' => '70',
						'size' => '24rem',
					),
				),
			),
			't-shirt sizing used if more than 7 steps in scale' => array(
				'spacing_scale'   => array(
					'operator'   => '*',
					'increment'  => 1.5,
					'steps'      => 8,
					'mediumStep' => 1.5,
					'unit'       => 'rem',
				),
				'expected_output' => array(
					array(
						'name' => '2X-Small',
						'slug' => '20',
						'size' => '0.44rem',
					),
					array(
						'name' => 'X-Small',
						'slug' => '30',
						'size' => '0.67rem',
					),
					array(
						'name' => 'Small',
						'slug' => '40',
						'size' => '1rem',
					),
					array(
						'name' => 'Medium',
						'slug' => '50',
						'size' => '1.5rem',
					),
					array(
						'name' => 'Large',
						'slug' => '60',
						'size' => '2.25rem',
					),
					array(
						'name' => 'X-Large',
						'slug' => '70',
						'size' => '3.38rem',
					),
					array(
						'name' => '2X-Large',
						'slug' => '80',
						'size' => '5.06rem',
					),
					array(
						'name' => '3X-Large',
						'slug' => '90',
						'size' => '7.59rem',
					),
				),
			),
		);
	}

	/**
	 * Tests generating the spacing presets array based on the spacing scale provided.
	 *
	 * @dataProvider data_set_spacing_sizes_when_invalid
	 *
	 * @param array $spacing_scale   Example spacing scale definitions from the data provider.
	 * @param array $expected_output Expected output from data provider.
	 */
	public function test_set_spacing_sizes_when_invalid( $spacing_scale, $expected_output ) {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'spacing' => array(
						'spacingScale' => $spacing_scale,
					),
				),
			),
			'default'
		);

		$this->assertSame( $expected_output, _wp_array_get( $theme_json->get_raw_data(), array( 'settings', 'spacing', 'spacingSizes', 'default' ) ) );
	}

	/**
	 * Data provider for spacing scale tests.
	 *
	 * @return array
	 */
	public function data_set_spacing_sizes_when_invalid() {
		return array(
			'missing operator value'  => array(
				'spacing_scale'   => array(
					'operator'   => '',
					'increment'  => 1.5,
					'steps'      => 1,
					'mediumStep' => 4,
					'unit'       => 'rem',
				),
				'expected_output' => array(),
			),
			'non numeric increment'   => array(
				'spacing_scale'   => array(
					'operator'   => '+',
					'increment'  => 'add two to previous value',
					'steps'      => 1,
					'mediumStep' => 4,
					'unit'       => 'rem',
				),
				'expected_output' => array(),
			),
			'non numeric steps'       => array(
				'spacing_scale'   => array(
					'operator'   => '+',
					'increment'  => 1.5,
					'steps'      => 'spiral staircase preferred',
					'mediumStep' => 4,
					'unit'       => 'rem',
				),
				'expected_output' => array(),
			),
			'non numeric medium step' => array(
				'spacing_scale'   => array(
					'operator'   => '+',
					'increment'  => 1.5,
					'steps'      => 5,
					'mediumStep' => 'That which is just right',
					'unit'       => 'rem',
				),
				'expected_output' => array(),
			),
			'missing unit value'      => array(
				'spacing_scale'   => array(
					'operator'   => '+',
					'increment'  => 1.5,
					'steps'      => 5,
					'mediumStep' => 4,
				),
				'expected_output' => array(),
			),
			'zero multiplier'         => array(
				'spacing_scale'   => array(
					'operator'   => '*',
					'increment'  => 0,
					'steps'      => 7,
					'mediumStep' => 1.5,
					'unit'       => 'rem',
				),
				'expected_output' => array(),
			),
		);
	}

	/**
	 * Tests the core separator block output based on various provided settings.
	 *
	 * @dataProvider data_update_separator_declarations
	 *
	 * @param array $separator_block_settings Example separator block settings from the data provider.
	 * @param array $expected_output          Expected output from data provider.
	 */
	public function test_update_separator_declarations( $separator_block_settings, $expected_output ) {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/separator' => $separator_block_settings,
					),
				),
			),
			'default'
		);

		$separator_node = array(
			'path'     => array( 'styles', 'blocks', 'core/separator' ),
			'selector' => '.wp-block-separator',
		);
		$this->assertSame( $expected_output, $theme_json->get_styles_for_block( $separator_node ) );
	}

	/**
	 * Data provider for separator declaration tests.
	 *
	 * @return array
	 */
	public function data_update_separator_declarations() {
		return array(
			// If only background is defined, test that includes border-color to the style so it is applied on the front end.
			'only background'                      => array(
				array(
					'color' => array(
						'background' => 'blue',
					),
				),
				'expected_output' => ':root :where(.wp-block-separator){background-color: blue;color: blue;}',
			),
			// If background and text are defined, do not include border-color, as text color is enough.
			'background and text, no border-color' => array(
				array(
					'color' => array(
						'background' => 'blue',
						'text'       => 'red',
					),
				),
				'expected_output' => ':root :where(.wp-block-separator){background-color: blue;color: red;}',
			),
			// If only text is defined, do not include border-color, as by itself is enough.
			'only text'                            => array(
				array(
					'color' => array(
						'text' => 'red',
					),
				),
				'expected_output' => ':root :where(.wp-block-separator){color: red;}',
			),
			// If background, text, and border-color are defined, include everything, CSS specificity will decide which to apply.
			'background, text, and border-color'   => array(
				array(
					'color'  => array(
						'background' => 'blue',
						'text'       => 'red',
					),
					'border' => array(
						'color' => 'pink',
					),
				),
				'expected_output' => ':root :where(.wp-block-separator){background-color: blue;border-color: pink;color: red;}',
			),
			// If background and border color are defined, include everything, CSS specificity will decide which to apply.
			'background, and border-color'         => array(
				array(
					'color'  => array(
						'background' => 'blue',
					),
					'border' => array(
						'color' => 'pink',
					),
				),
				'expected_output' => ':root :where(.wp-block-separator){background-color: blue;border-color: pink;}',
			),
		);
	}

	/**
	 * Tests that button block width declarations are updated for percentage values.
	 *
	 * @dataProvider data_update_button_width_declarations
	 *
	 * @param array  $theme_json_args Theme JSON arguments including styles and optional settings.
	 * @param string $expected_output Expected CSS output.
	 */
	public function test_update_button_width_declarations( $theme_json_args, $expected_output ) {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array_merge(
				array( 'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA ),
				$theme_json_args
			),
			'default'
		);

		$button_node = array(
			'name'       => 'core/button',
			'path'       => array( 'styles', 'blocks', 'core/button' ),
			'selector'   => '.wp-block-button .wp-block-button__link',
			'selectors'  => array(
				'root'       => '.wp-block-button .wp-block-button__link',
				'dimensions' => array(
					'root'  => '.wp-block-button',
					'width' => '.wp-block-button',
				),
			),
			'duotone'    => null,
			'variations' => array(),
			'css'        => '.wp-block-button .wp-block-button__link',
		);
		$this->assertSame( $expected_output, $theme_json->get_styles_for_block( $button_node ) );
	}

	/**
	 * Data provider for button width declaration tests.
	 *
	 * @return array
	 */
	public function data_update_button_width_declarations() {
		return array(
			'direct percentage value'                   => array(
				array(
					'styles' => array(
						'blocks' => array(
							'core/button' => array(
								'dimensions' => array(
									'width' => '25%',
								),
							),
						),
					),
				),
				'expected_output' => ':root :where(.wp-block-button){width: calc(25 * 1% - (var(--wp--style--block-gap, 0.5em) * (1 - 25 / 100)));}',
			),
			'decimal percentage value'                  => array(
				array(
					'styles' => array(
						'blocks' => array(
							'core/button' => array(
								'dimensions' => array(
									'width' => '33.33%',
								),
							),
						),
					),
				),
				'expected_output' => ':root :where(.wp-block-button){width: calc(33.33 * 1% - (var(--wp--style--block-gap, 0.5em) * (1 - 33.33 / 100)));}',
			),
			'non-percentage value is unchanged'         => array(
				array(
					'styles' => array(
						'blocks' => array(
							'core/button' => array(
								'dimensions' => array(
									'width' => '200px',
								),
							),
						),
					),
				),
				'expected_output' => ':root :where(.wp-block-button){width: 200px;}',
			),
			'preset dimension with percentage size (block-level settings)' => array(
				array(
					'settings' => array(
						'blocks' => array(
							'core/button' => array(
								'dimensions' => array(
									'dimensionSizes' => array(
										array(
											'slug' => '50',
											'name' => '50%',
											'size' => '50%',
										),
									),
								),
							),
						),
					),
					'styles'   => array(
						'blocks' => array(
							'core/button' => array(
								'dimensions' => array(
									'width' => 'var(--wp--preset--dimension--50)',
								),
							),
						),
					),
				),
				'expected_output' => ':root :where(.wp-block-button){width: calc(50 * 1% - (var(--wp--style--block-gap, 0.5em) * (1 - 50 / 100)));}',
			),
			'preset dimension with percentage size (top-level settings)' => array(
				array(
					'settings' => array(
						'dimensions' => array(
							'dimensionSizes' => array(
								array(
									'slug' => '25',
									'name' => '25%',
									'size' => '25%',
								),
							),
						),
					),
					'styles'   => array(
						'blocks' => array(
							'core/button' => array(
								'dimensions' => array(
									'width' => 'var(--wp--preset--dimension--25)',
								),
							),
						),
					),
				),
				'expected_output' => ':root :where(.wp-block-button){width: calc(25 * 1% - (var(--wp--style--block-gap, 0.5em) * (1 - 25 / 100)));}',
			),
			'preset dimension with non-percentage size' => array(
				array(
					'settings' => array(
						'blocks' => array(
							'core/button' => array(
								'dimensions' => array(
									'dimensionSizes' => array(
										array(
											'slug' => 'wide',
											'name' => 'Wide',
											'size' => '400px',
										),
									),
								),
							),
						),
					),
					'styles'   => array(
						'blocks' => array(
							'core/button' => array(
								'dimensions' => array(
									'width' => 'var(--wp--preset--dimension--wide)',
								),
							),
						),
					),
				),
				'expected_output' => ':root :where(.wp-block-button){width: var(--wp--preset--dimension--wide);}',
			),
		);
	}

	public function test_shadow_preset_styles() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'shadow' => array(
						'presets' => array(
							array(
								'slug'   => 'natural',
								'shadow' => '5px 5px 5px 0 black',
							),
							array(
								'slug'   => 'sharp',
								'shadow' => '5px 5px black',
							),
						),
					),
				),
			)
		);

		$expected_styles = ':root{--wp--preset--shadow--natural: 5px 5px 5px 0 black;--wp--preset--shadow--sharp: 5px 5px black;}';
		$this->assertSameCSS( $expected_styles, $theme_json->get_stylesheet(), 'Styles returned from "::get_stylesheet()" does not match expectations' );
		$this->assertSameCSS( $expected_styles, $theme_json->get_stylesheet( array( 'variables' ) ), 'Styles returned from "::get_stylesheet()" when requiring "variables" type does not match expectations' );
	}

	public function test_get_shadow_styles_for_blocks() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'shadow' => array(
						'presets' => array(
							array(
								'slug'   => 'natural',
								'shadow' => '5px 5px 0 0 black',
							),
						),
					),
				),
				'styles'   => array(
					'blocks'   => array(
						'core/paragraph' => array(
							'shadow' => 'var(--wp--preset--shadow--natural)',
						),
					),
					'elements' => array(
						'button' => array(
							'shadow' => 'var:preset|shadow|natural',
						),
						'link'   => array(
							'shadow' => array( 'ref' => 'styles.elements.button.shadow' ),
						),
					),
				),
			)
		);

		$variable_styles = ':root{--wp--preset--shadow--natural: 5px 5px 0 0 black;}';
		$element_styles  = 'a:where(:not(.wp-element-button)){box-shadow: var(--wp--preset--shadow--natural);}:root :where(.wp-element-button, .wp-block-button__link){box-shadow: var(--wp--preset--shadow--natural);}:root :where(p){box-shadow: var(--wp--preset--shadow--natural);}';
		$expected_styles = $variable_styles . $element_styles;
		$this->assertSameCSS( $expected_styles, $theme_json->get_stylesheet( array( 'styles', 'presets', 'variables' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	public function test_get_top_level_background_image_styles() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'background' => array(
						'backgroundImage'      => array(
							'url' => 'http://example.org/image.png',
						),
						'backgroundRepeat'     => 'no-repeat',
						'backgroundPosition'   => 'center center',
						'backgroundAttachment' => 'fixed',
					),
				),
			)
		);

		$body_node = array(
			'path'     => array( 'styles' ),
			'selector' => 'body',
		);

		$expected_styles = "html{min-height: calc(100% - var(--wp-admin--admin-bar--height, 0px));}body{background-image: url('http://example.org/image.png');background-position: center center;background-repeat: no-repeat;background-attachment: fixed;}";
		$this->assertSameCSS( $expected_styles, $theme_json->get_styles_for_block( $body_node ), 'Styles returned from "::get_styles_for_block()" with top-level background styles do not match expectations' );

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'background' => array(
						'backgroundImage'      => "url('http://example.org/image.png')",
						'backgroundSize'       => 'contain',
						'backgroundRepeat'     => 'no-repeat',
						'backgroundPosition'   => 'center center',
						'backgroundAttachment' => 'fixed',
					),
				),
			)
		);

		$expected_styles = "html{min-height: calc(100% - var(--wp-admin--admin-bar--height, 0px));}body{background-image: url('http://example.org/image.png');background-position: center center;background-repeat: no-repeat;background-size: contain;background-attachment: fixed;}";
		$this->assertSameCSS( $expected_styles, $theme_json->get_styles_for_block( $body_node ), 'Styles returned from "::get_styles_for_block()" with top-level background image as string type do not match expectations' );
	}

	public function test_get_block_background_image_styles() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/group' => array(
							'background' => array(
								'backgroundImage'      => "url('http://example.org/group.png')",
								'backgroundRepeat'     => 'no-repeat',
								'backgroundPosition'   => 'center center',
								'backgroundAttachment' => 'fixed',
							),
						),
						'core/quote' => array(
							'background' => array(
								'backgroundImage' => array(
									'url' => 'http://example.org/quote.png',
									'id'  => 321,
								),
								'backgroundSize'  => 'contain',
							),
						),
						'core/verse' => array(
							'background' => array(
								'backgroundImage' => array(
									'url' => 'http://example.org/verse.png',
									'id'  => 123,
								),
							),
						),
					),
				),
			)
		);

		$group_node = array(
			'name'      => 'core/group',
			'path'      => array( 'styles', 'blocks', 'core/group' ),
			'selector'  => '.wp-block-group',
			'selectors' => array(
				'root' => '.wp-block-group',
			),
		);

		$group_styles = ":root :where(.wp-block-group){background-image: url('http://example.org/group.png');background-position: center center;background-repeat: no-repeat;background-attachment: fixed;}";
		$this->assertSameCSS( $group_styles, $theme_json->get_styles_for_block( $group_node ), 'Styles returned from "::get_styles_for_block()" with core/group background styles as string type do not match expectations' );

		$quote_node = array(
			'name'      => 'core/quote',
			'path'      => array( 'styles', 'blocks', 'core/quote' ),
			'selector'  => '.wp-block-quote',
			'selectors' => array(
				'root' => '.wp-block-quote',
			),
		);

		$quote_styles = ":root :where(.wp-block-quote){background-image: url('http://example.org/quote.png');background-position: 50% 50%;background-size: contain;}";
		$this->assertSameCSS( $quote_styles, $theme_json->get_styles_for_block( $quote_node ), 'Styles returned from "::get_styles_for_block()" with core/quote default background styles do not match expectations' );

		$verse_node = array(
			'name'      => 'core/verse',
			'path'      => array( 'styles', 'blocks', 'core/verse' ),
			'selector'  => '.wp-block-verse',
			'selectors' => array(
				'root' => '.wp-block-verse',
			),
		);

		$verse_styles = ":root :where(.wp-block-verse){background-image: url('http://example.org/verse.png');background-size: cover;}";
		$this->assertSameCSS( $verse_styles, $theme_json->get_styles_for_block( $verse_node ), 'Styles returned from "::get_styles_for_block()" with default core/verse background styles as string type do not match expectations' );
	}

	/**
	 * Testing background dynamic properties in theme.json.
	 */
	public function test_get_resolved_background_image_styles() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'background' => array(
						'backgroundImage'      => array(
							'url' => 'http://example.org/top.png',
						),
						'backgroundSize'       => 'contain',
						'backgroundRepeat'     => 'repeat',
						'backgroundPosition'   => '10% 20%',
						'backgroundAttachment' => 'scroll',
					),
					'blocks'     => array(
						'core/group'        => array(
							'background' => array(
								'backgroundImage' => array(
									'id'  => 123,
									'url' => 'http://example.org/group.png',
								),
							),
						),
						'core/post-content' => array(
							'background' => array(
								'backgroundImage'      => array(
									'ref' => 'styles.background.backgroundImage',
								),
								'backgroundSize'       => array(
									'ref' => 'styles.background.backgroundSize',
								),
								'backgroundRepeat'     => array(
									'ref' => 'styles.background.backgroundRepeat',
								),
								'backgroundPosition'   => array(
									'ref' => 'styles.background.backgroundPosition',
								),
								'backgroundAttachment' => array(
									'ref' => 'styles.background.backgroundAttachment',
								),
							),
						),
					),
				),
			)
		);

		$expected = "html{min-height: calc(100% - var(--wp-admin--admin-bar--height, 0px));}body{background-image: url('http://example.org/top.png');background-position: 10% 20%;background-repeat: repeat;background-size: contain;background-attachment: scroll;}:root :where(.wp-block-group){background-image: url('http://example.org/group.png');background-size: cover;}:root :where(.wp-block-post-content){background-image: url('http://example.org/top.png');background-position: 10% 20%;background-repeat: repeat;background-size: contain;background-attachment: scroll;}";
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	/**
	 * Tests that background gradient styles are output correctly in theme.json.
	 */
	public function test_get_background_gradient_styles() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'background' => array(
						'gradient' => 'linear-gradient(135deg,rgb(255,0,0) 0%,rgb(0,0,255) 100%)',
					),
				),
			)
		);

		$body_node = array(
			'path'     => array( 'styles' ),
			'selector' => 'body',
		);

		$expected_styles = 'html{min-height: calc(100% - var(--wp-admin--admin-bar--height, 0px));}body{background-image: linear-gradient(135deg,rgb(255,0,0) 0%,rgb(0,0,255) 100%);}';
		$this->assertSameCSS( $expected_styles, $theme_json->get_styles_for_block( $body_node ), 'Styles returned from "::get_styles_for_block()" with top-level background gradient do not match expectations' );
	}

	/**
	 * Tests that background gradient preset slug styles are resolved correctly in theme.json.
	 */
	public function test_get_background_gradient_preset_slug_styles() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'background' => array(
						'gradient' => 'var:preset|gradient|vivid-cyan-blue',
					),
				),
			)
		);

		$body_node = array(
			'path'     => array( 'styles' ),
			'selector' => 'body',
		);

		$expected_styles = 'html{min-height: calc(100% - var(--wp-admin--admin-bar--height, 0px));}body{background-image: var(--wp--preset--gradient--vivid-cyan-blue);}';
		$this->assertSameCSS( $expected_styles, $theme_json->get_styles_for_block( $body_node ), 'Styles returned from "::get_styles_for_block()" with background gradient preset slug do not match expectations' );
	}

	/**
	 * Tests that background gradient and image are combined correctly in theme.json.
	 */
	public function test_get_background_gradient_and_image_combined_styles() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/group' => array(
							'background' => array(
								'gradient'        => 'linear-gradient(135deg,rgb(255,0,0) 0%,rgb(0,0,255) 100%)',
								'backgroundImage' => array(
									'url' => 'http://example.org/image.png',
								),
							),
						),
					),
				),
			)
		);

		$group_node = array(
			'name'      => 'core/group',
			'path'      => array( 'styles', 'blocks', 'core/group' ),
			'selector'  => '.wp-block-group',
			'selectors' => array(
				'root' => '.wp-block-group',
			),
		);

		$expected_styles = ":root :where(.wp-block-group){background-image: linear-gradient(135deg,rgb(255,0,0) 0%,rgb(0,0,255) 100%), url('http://example.org/image.png');}";
		$this->assertSameCSS( $expected_styles, $theme_json->get_styles_for_block( $group_node ), 'Styles returned from "::get_styles_for_block()" with combined background gradient and image do not match expectations' );
	}

	/**
	 * Tests that base custom CSS is generated correctly.
	 */
	public function test_get_stylesheet_handles_base_custom_css() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'css' => 'body {color:purple;}',
				),
			)
		);

		$custom_css = 'body {color:purple;}';
		$this->assertSame( $custom_css, $theme_json->get_stylesheet( array( 'custom-css' ) ) );
	}

	/**
	 * Tests that block custom CSS is generated correctly.
	 */
	public function test_get_styles_for_block_handles_block_custom_css() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/paragraph' => array(
							'css' => 'color:red;',
						),
					),
				),
			)
		);

		$paragraph_node = array(
			'name'      => 'core/paragraph',
			'path'      => array( 'styles', 'blocks', 'core/paragraph' ),
			'selector'  => 'p',
			'selectors' => array(
				'root' => 'p',
			),
		);

		$custom_css = ':root :where(p){color:red;}';
		$this->assertSame( $custom_css, $theme_json->get_styles_for_block( $paragraph_node ) );
	}

	/**
	 * Tests that block custom CSS uses the css feature selector when defined
	 * in block metadata selectors config.
	 */
	public function test_get_styles_for_block_custom_css_uses_css_feature_selector() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/paragraph' => array(
							'css' => 'color:red;',
						),
					),
				),
			)
		);

		$paragraph_node = array(
			'name'      => 'core/paragraph',
			'path'      => array( 'styles', 'blocks', 'core/paragraph' ),
			'selector'  => 'p',
			'selectors' => array(
				'root' => 'p',
				'css'  => '.custom-p',
			),
		);

		$this->assertSame(
			':root :where(.custom-p){color:red;}',
			$theme_json->get_styles_for_block( $paragraph_node )
		);
	}

	/**
	 * Tests that block custom CSS falls back to the root selector when no
	 * css feature selector is defined in block metadata selectors config.
	 */
	public function test_get_styles_for_block_custom_css_falls_back_to_root_selector() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/paragraph' => array(
							'css' => 'color:red;',
						),
					),
				),
			)
		);

		$paragraph_node = array(
			'name'      => 'core/paragraph',
			'path'      => array( 'styles', 'blocks', 'core/paragraph' ),
			'selector'  => 'p',
			'selectors' => array(
				'root' => 'p',
			),
		);

		$this->assertSame(
			':root :where(p){color:red;}',
			$theme_json->get_styles_for_block( $paragraph_node )
		);
	}

	/**
	 * Tests that block custom CSS uses the css feature selector when defined
	 * as an object with a root subkey in block metadata selectors config.
	 */
	public function test_get_styles_for_block_custom_css_uses_css_feature_selector_object_form() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/paragraph' => array(
							'css' => 'color:red;',
						),
					),
				),
			)
		);

		$paragraph_node = array(
			'name'      => 'core/paragraph',
			'path'      => array( 'styles', 'blocks', 'core/paragraph' ),
			'selector'  => 'p',
			'selectors' => array(
				'root' => 'p',
				'css'  => array(
					'root' => '.custom-p',
				),
			),
		);

		$this->assertSame(
			':root :where(.custom-p){color:red;}',
			$theme_json->get_styles_for_block( $paragraph_node )
		);
	}

	/**
	 * Tests that block style variation custom CSS, including breakpoint custom
	 * CSS, uses the block's css feature selector when defined.
	 */
	public function test_get_styles_for_block_variation_custom_css_uses_css_feature_selector() {
		register_block_style(
			'core/paragraph',
			array(
				'name'  => 'fancy',
				'label' => 'Fancy',
			)
		);

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/paragraph' => array(
							'variations' => array(
								'fancy' => array(
									'css'     => 'color:red;',
									'@tablet' => array(
										'css' => 'color:blue;',
									),
								),
							),
						),
					),
				),
			)
		);

		$paragraph_node = array(
			'name'       => 'core/paragraph',
			'path'       => array( 'styles', 'blocks', 'core/paragraph' ),
			'selector'   => 'p',
			'selectors'  => array(
				'root' => 'p',
				'css'  => '.custom-p',
			),
			'variations' => array(
				array(
					'path'     => array( 'styles', 'blocks', 'core/paragraph', 'variations', 'fancy' ),
					'selector' => 'p.is-style-fancy',
				),
			),
		);

		$actual = $theme_json->get_styles_for_block( $paragraph_node );

		unregister_block_style( 'core/paragraph', 'fancy' );

		$this->assertStringContainsString( ':root :where(.custom-p.is-style-fancy){color:red;}', $actual );
		$this->assertStringContainsString( '{:root :where(.custom-p.is-style-fancy){color:blue;}}', $actual );
		$this->assertStringNotContainsString( ':root :where(p.is-style-fancy){color:', $actual );
	}

	/**
	 * Tests that custom CSS is kept for users with correct capabilities and removed for others.
	 *
	 * @dataProvider data_custom_css_for_user_caps
	 *
	 * @param string $user_property The property name for current user.
	 * @param array  $expected      Expected results.
	 */
	public function test_custom_css_for_user_caps( $user_property, array $expected ) {
		wp_set_current_user( static::${$user_property} );

		$actual = WP_Theme_JSON_Gutenberg::remove_insecure_properties(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'css'    => 'body { color:purple; }',
					'blocks' => array(
						'core/separator' => array(
							'color' => array(
								'background' => 'blue',
							),
						),
					),
				),
			)
		);

		$this->assertSameSetsWithIndex( $expected, $actual );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_custom_css_for_user_caps() {
		return array(
			'allows custom css for users with caps'     => array(
				'user_property' => 'administrator_id',
				'expected'      => array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'css'    => 'body { color:purple; }',
						'blocks' => array(
							'core/separator' => array(
								'color' => array(
									'background' => 'blue',
								),
							),
						),
					),
				),
			),
			'removes custom css for users without caps' => array(
				'user_property' => 'user_id',
				'expected'      => array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'blocks' => array(
							'core/separator' => array(
								'color' => array(
									'background' => 'blue',
								),
							),
						),
					),
				),
			),
		);
	}

	/**
	 * @dataProvider data_process_blocks_custom_css
	 *
	 * @param array  $input    An array containing the selector and css to test.
	 * @param string $expected Expected results.
	 */
	public function test_process_blocks_custom_css( $input, $expected ) {
		$this->assertSame( $expected, WP_Theme_JSON_Gutenberg::process_blocks_custom_css( $input['css'], $input['selector'] ) );
	}

	/**
	 * Tests that a long quoted string, such as a data URI, is kept.
	 */
	public function test_process_blocks_custom_css_long_string() {
		$url = 'url("data:image/png;base64,' . str_repeat( 'A', 10000 ) . '")';

		$this->assertSame(
			':root :where(.foo img){background: ' . $url . ';}',
			WP_Theme_JSON_Gutenberg::process_blocks_custom_css( 'img{background: ' . $url . ';}', '.foo' )
		);
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_process_blocks_custom_css() {
		return array(
			// Simple CSS without any nested selectors.
			'empty css'                    => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => '',
				),
				'expected' => '',
			),
			'css as an object'             => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => array( 'color' => 'red' ),
				),
				'expected' => '',
			),
			'css as a list of strings'     => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => array( 'color: red;' ),
				),
				'expected' => '',
			),
			'no nested selectors'          => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => 'color: red; margin: auto;',
				),
				'expected' => ':root :where(.foo){color: red; margin: auto;}',
			),
			'no root styles'               => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => '&::before{color: red;}',
				),
				'expected' => ':root :where(.foo)::before{color: red;}',
			),
			// CSS with nested selectors.
			'with nested selector'         => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => 'color: red; margin: auto; &.one{color: blue;} & .two{color: green;}',
				),
				'expected' => ':root :where(.foo){color: red; margin: auto;}:root :where(.foo.one){color: blue;}:root :where(.foo .two){color: green;}',
			),
			// CSS with pseudo elements.
			'with pseudo elements'         => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => 'color: red; margin: auto; &::before{color: blue;} & ::before{color: green;}  &.one::before{color: yellow;} & .two::before{color: purple;}',
				),
				'expected' => ':root :where(.foo){color: red; margin: auto;}:root :where(.foo)::before{color: blue;}:root :where(.foo) ::before{color: green;}:root :where(.foo.one)::before{color: yellow;}:root :where(.foo .two)::before{color: purple;}',
			),
			// CSS with multiple root selectors.
			'with multiple root selectors' => array(
				'input'    => array(
					'selector' => '.foo, .bar',
					'css'      => 'color: red; margin: auto; &.one{color: blue;} & .two{color: green;} &::before{color: yellow;} & ::before{color: purple;}  &.three::before{color: orange;} & .four::before{color: skyblue;}',
				),
				'expected' => ':root :where(.foo, .bar){color: red; margin: auto;}:root :where(.foo.one, .bar.one){color: blue;}:root :where(.foo .two, .bar .two){color: green;}:root :where(.foo, .bar)::before{color: yellow;}:root :where(.foo, .bar) ::before{color: purple;}:root :where(.foo.three, .bar.three)::before{color: orange;}:root :where(.foo .four, .bar .four)::before{color: skyblue;}',
			),
			// CSS with nested selectors without `&`.
			'nested without &'             => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => 'color: red; img{color: blue;}',
				),
				'expected' => ':root :where(.foo){color: red;}:root :where(.foo img){color: blue;}',
			),
			'only nested without &'        => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => 'img{color: blue;}',
				),
				'expected' => ':root :where(.foo img){color: blue;}',
			),
			'mixed nested selectors'       => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => 'color: red; &.one{color: blue;} .two{color: green;} > img{color: yellow;} ::before{color: purple;}',
				),
				'expected' => ':root :where(.foo){color: red;}:root :where(.foo.one){color: blue;}:root :where(.foo .two){color: green;}:root :where(.foo > img){color: yellow;}:root :where(.foo) ::before{color: purple;}',
			),
			'nested without & inside &'    => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => '& { color: red; img { color: blue; } }',
				),
				'expected' => ':root :where(.foo){color: red;}:root :where(.foo img){color: blue;}',
			),
			'nested without & multi root'  => array(
				'input'    => array(
					'selector' => '.foo, .bar',
					'css'      => 'color: red; img{color: blue;}',
				),
				'expected' => ':root :where(.foo, .bar){color: red;}:root :where(.foo img, .bar img){color: blue;}',
			),
			// Rules without `&` at the very start keep their existing output.
			'leading pseudo-class'         => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => ':hover{color: red;}',
				),
				'expected' => ':root :where(.foo:hover){color: red;}',
			),
			'leading class'                => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => '.is-style-x{color: red;}',
				),
				'expected' => ':root :where(.foo.is-style-x){color: red;}',
			),
			'leading newline'              => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => "\n:hover{color: red;}",
				),
				'expected' => ":root :where(.foo\n:hover){color: red;}",
			),
			'leading newline type'         => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => "\nimg{color: red;}",
				),
				'expected' => ':root :where(.foo img){color: red;}',
			),
			// Comments are kept and skipped like strings.
			'comment with ;'               => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => '/* note; see docs */ .is-style-x{color: red;}',
				),
				'expected' => ':root :where(.foo/* note; see docs */ .is-style-x){color: red;}',
			),
			'comment before :hover'        => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => "/* hover; state */\n:hover{color: red;}",
				),
				'expected' => ":root :where(.foo/* hover; state */\n:hover){color: red;}",
			),
			'comment touching class'       => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => '/* x */.is-style-x{color: red;}',
				),
				'expected' => ':root :where(.foo/* x */.is-style-x){color: red;}',
			),
			'comment with ; and }'         => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => 'color: red; /* a; } */ img{color: blue;}',
				),
				'expected' => ':root :where(.foo){color: red;}:root :where(.foo /* a;  */ img){color: blue;}',
			),
			'comment-like string'          => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => 'img::after{content: "/* x */";}',
				),
				'expected' => ':root :where(.foo img)::after{content: "/* x */";}',
			),
			// Declarations after a nested rule apply to the block.
			'declarations after rule'      => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => 'img{color: blue;} color: red;',
				),
				'expected' => ':root :where(.foo img){color: blue;}:root :where(.foo){color: red;}',
			),
			'declarations after rule in &' => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => '& { img { color: blue; } color: red; }',
				),
				'expected' => ':root :where(.foo img){color: blue;}:root :where(.foo){color: red;}',
			),
			'declarations after & rule'    => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => '&.x{margin: 0;} color: red;',
				),
				'expected' => ':root :where(.foo.x){margin: 0; color: red;}',
			),
			'after leading space rule'     => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => ' img{color: blue;} color: red;',
				),
				'expected' => ':root :where(.foo img){color: blue; color: red;}',
			),
			'after leading newline rule'   => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => "\nimg{color: blue;} color: red;",
				),
				'expected' => ':root :where(.foo img){color: blue; color: red;}',
			),
			'& block after & rule'         => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => '&:hover { color: blue; } & { color: red; }',
				),
				'expected' => ':root :where(.foo:hover ){color: blue;}:root :where(.foo){color: red;}',
			),
			'semicolon in unquoted url'    => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => 'background: url(data:image/png;base64,AAA) &:hover { color: red; }',
				),
				'expected' => ':root :where(.foo){background: url(data:image/png;base64,AAA)}:root :where(.foo:hover ){color: red;}',
			),
			// Rules nested in a rule without `&` aren't flattened.
			'nested in rule'               => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => 'figure { img { color: blue; } }',
				),
				'expected' => '',
			),
			'nested in rule with sibling'  => array(
				'input'    => array(
					'selector' => '.foo',
					'css'      => 'figure { img { color: blue; } } p{color: red;}',
				),
				'expected' => ':root :where(.foo p){color: red;}',
			),
			'twenty twenty-four calendar'  => array(
				'input'    => array(
					'selector' => '.wp-block-calendar',
					'css'      => '.wp-block-calendar table:where(:not(.has-text-color)) th{background-color:var(--wp--preset--color--contrast-2);color:var(--wp--preset--color--base);border-color:var(--wp--preset--color--contrast-2)} & table:where(:not(.has-text-color)) td{border-color:var(--wp--preset--color--contrast-2)}',
				),
				'expected' => ':root :where(.wp-block-calendar.wp-block-calendar table:where(:not(.has-text-color)) th){background-color:var(--wp--preset--color--contrast-2);color:var(--wp--preset--color--base);border-color:var(--wp--preset--color--contrast-2)}:root :where(.wp-block-calendar table:where(:not(.has-text-color)) td){border-color:var(--wp--preset--color--contrast-2)}',
			),
		);
	}

	public function test_internal_syntax_is_converted_to_css_variables() {
		$result = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'color'    => array(
						'background' => 'var:preset|color|primary',
						'text'       => 'var(--wp--preset--color--secondary)',
					),
					'elements' => array(
						'link' => array(
							'color' => array(
								'background' => 'var:preset|color|pri',
								'text'       => 'var(--wp--preset--color--sec)',
							),
						),
					),
					'blocks'   => array(
						'core/post-terms' => array(
							'typography' => array( 'fontSize' => 'var(--wp--preset--font-size--small)' ),
							'color'      => array( 'background' => 'var:preset|color|secondary' ),
						),
						'core/navigation' => array(
							'elements' => array(
								'link' => array(
									'color' => array(
										'background' => 'var:preset|color|p',
										'text'       => 'var(--wp--preset--color--s)',
									),
								),
							),
						),
						'core/quote'      => array(
							'typography' => array( 'fontSize' => 'var(--wp--preset--font-size--d)' ),
							'color'      => array( 'background' => 'var:preset|color|d' ),
							'variations' => array(
								'plain' => array(
									'typography' => array( 'fontSize' => 'var(--wp--preset--font-size--s)' ),
									'color'      => array( 'background' => 'var:preset|color|s' ),
								),
							),
						),
					),
				),
			)
		);
		$styles = $result->get_raw_data()['styles'];

		$this->assertSame( 'var(--wp--preset--color--primary)', $styles['color']['background'], 'Top level: Assert the originally correct values are still correct.' );
		$this->assertSame( 'var(--wp--preset--color--secondary)', $styles['color']['text'], 'Top level: Assert the originally correct values are still correct.' );

		$this->assertSame( 'var(--wp--preset--color--pri)', $styles['elements']['link']['color']['background'], 'Element top level: Assert the originally correct values are still correct.' );
		$this->assertSame( 'var(--wp--preset--color--sec)', $styles['elements']['link']['color']['text'], 'Element top level: Assert the originally correct values are still correct.' );

		$this->assertSame( 'var(--wp--preset--font-size--small)', $styles['blocks']['core/post-terms']['typography']['fontSize'], 'Top block level: Assert the originally correct values are still correct.' );
		$this->assertSame( 'var(--wp--preset--color--secondary)', $styles['blocks']['core/post-terms']['color']['background'], 'Top block level: Assert the internal variables are convert to CSS custom variables.' );

		$this->assertSame( 'var(--wp--preset--color--p)', $styles['blocks']['core/navigation']['elements']['link']['color']['background'], 'Elements block level: Assert the originally correct values are still correct.' );
		$this->assertSame( 'var(--wp--preset--color--s)', $styles['blocks']['core/navigation']['elements']['link']['color']['text'], 'Elements block level: Assert the originally correct values are still correct.' );

		$this->assertSame( 'var(--wp--preset--font-size--s)', $styles['blocks']['core/quote']['variations']['plain']['typography']['fontSize'], 'Style variations: Assert the originally correct values are still correct.' );
		$this->assertSame( 'var(--wp--preset--color--s)', $styles['blocks']['core/quote']['variations']['plain']['color']['background'], 'Style variations: Assert the internal variables are convert to CSS custom variables.' );
	}

	/*
	 * Tests that the theme.json file is correctly parsed and the variables are resolved.
	 *
	 * @ticket 58588
	 *
	 * @covers WP_Theme_JSON_Gutenberg::resolve_variables
	 * @covers WP_Theme_JSON_Gutenberg::convert_variables_to_value
	 */
	public function test_resolve_variables() {
		$primary_color   = '#9DFF20';
		$secondary_color = '#9DFF21';
		$contrast_color  = '#000';
		$raw_color_value = '#efefef';
		$large_font      = '18px';
		$small_font      = '12px';
		$spacing         = 'clamp(1.5rem, 5vw, 2rem)';
		$theme_json      = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color'      => array(
						'palette' => array(
							'theme' => array(
								array(
									'color' => $primary_color,
									'name'  => 'Primary',
									'slug'  => 'primary',
								),
								array(
									'color' => $secondary_color,
									'name'  => 'Secondary',
									'slug'  => 'secondary',
								),
								array(
									'color' => $contrast_color,
									'name'  => 'Contrast',
									'slug'  => 'contrast',
								),
							),
						),
					),
					'typography' => array(
						'fontSizes' => array(
							array(
								'size' => $small_font,
								'name' => 'Font size small',
								'slug' => 'small',
							),
							array(
								'size' => $large_font,
								'name' => 'Font size large',
								'slug' => 'large',
							),
						),
					),
					'spacing'    => array(
						'spacingSizes' => array(
							array(
								'size' => $spacing,
								'name' => '100',
								'slug' => '100',
							),
						),
					),
				),
				'styles'   => array(
					'color'    => array(
						'background' => 'var(--wp--preset--color--primary)',
						'text'       => $raw_color_value,
					),
					'elements' => array(
						'button' => array(
							'color'      => array(
								'text' => 'var(--wp--preset--color--contrast)',
							),
							'typography' => array(
								'fontSize' => 'var(--wp--preset--font-size--small)',
							),
						),
					),
					'blocks'   => array(
						'core/post-terms'      => array(
							'typography' => array( 'fontSize' => 'var(--wp--preset--font-size--small)' ),
							'color'      => array( 'background' => $raw_color_value ),
						),
						'core/more'            => array(
							'typography' => array( 'fontSize' => 'var(--undefined--font-size--small)' ),
							'color'      => array( 'background' => 'linear-gradient(90deg, var(--wp--preset--color--primary) 0%, var(--wp--preset--color--secondary) 35%, var(--wp--undefined--color--secondary) 100%)' ),
						),
						'core/comment-content' => array(
							'typography' => array( 'fontSize' => 'calc(var(--wp--preset--font-size--small, 12px) + 20px)' ),
							'color'      => array(
								'text'       => 'var(--wp--preset--color--primary, red)',
								'background' => 'var(--wp--preset--color--primary, var(--wp--preset--font-size--secondary))',
								'link'       => 'var(--undefined--color--primary, var(--wp--preset--font-size--secondary))',
							),
						),
						'core/comments'        => array(
							'color' => array(
								'text'       => 'var(--undefined--color--primary, var(--wp--preset--font-size--small))',
								'background' => 'var(--wp--preset--color--primary, var(--undefined--color--primary))',
							),
						),
						'core/navigation'      => array(
							'elements' => array(
								'link' => array(
									'color'      => array(
										'background' => 'var(--wp--preset--color--primary)',
										'text'       => 'var(--wp--preset--color--secondary)',
									),
									'typography' => array(
										'fontSize' => 'var(--wp--preset--font-size--large)',
									),
								),
							),
						),
						'core/quote'           => array(
							'typography' => array( 'fontSize' => 'var(--wp--preset--font-size--large)' ),
							'color'      => array( 'background' => 'var(--wp--preset--color--primary)' ),
							'variations' => array(
								'plain' => array(
									'typography' => array( 'fontSize' => 'var(--wp--preset--font-size--small)' ),
									'color'      => array( 'background' => 'var(--wp--preset--color--secondary)' ),
								),
							),
						),
						'core/post-template'   => array(
							'spacing' => array(
								'blockGap' => null,
							),
						),
						'core/columns'         => array(
							'spacing' => array(
								'blockGap' => 'var(--wp--preset--spacing--100)',
							),
						),
					),
				),
			)
		);

		$styles = $theme_json::resolve_variables( $theme_json )->get_raw_data()['styles'];

		$this->assertSame( $primary_color, $styles['color']['background'], 'Top level: Assert values are converted' );
		$this->assertSame( $raw_color_value, $styles['color']['text'], 'Top level: Assert raw values stay intact' );

		$this->assertSame( $contrast_color, $styles['elements']['button']['color']['text'], 'Elements: color' );
		$this->assertSame( $small_font, $styles['elements']['button']['typography']['fontSize'], 'Elements: font-size' );

		$this->assertSame( $large_font, $styles['blocks']['core/quote']['typography']['fontSize'], 'Blocks: font-size' );
		$this->assertSame( $primary_color, $styles['blocks']['core/quote']['color']['background'], 'Blocks: color' );
		$this->assertSame( $raw_color_value, $styles['blocks']['core/post-terms']['color']['background'], 'Blocks: Raw color value stays intact' );
		$this->assertSame( $small_font, $styles['blocks']['core/post-terms']['typography']['fontSize'], 'Block core/post-terms: font-size' );
		$this->assertSame(
			"linear-gradient(90deg, $primary_color 0%, $secondary_color 35%, var(--wp--undefined--color--secondary) 100%)",
			$styles['blocks']['core/more']['color']['background'],
			'Blocks: multiple colors and undefined color'
		);
		$this->assertSame( 'var(--undefined--font-size--small)', $styles['blocks']['core/more']['typography']['fontSize'], 'Blocks: undefined font-size ' );
		$this->assertSame( "calc($small_font + 20px)", $styles['blocks']['core/comment-content']['typography']['fontSize'], 'Blocks: font-size in random place' );
		$this->assertSame( $primary_color, $styles['blocks']['core/comment-content']['color']['text'], 'Blocks: text color with fallback' );
		$this->assertSame( $primary_color, $styles['blocks']['core/comment-content']['color']['background'], 'Blocks: background color with var as fallback' );
		$this->assertSame( $primary_color, $styles['blocks']['core/navigation']['elements']['link']['color']['background'], 'Block element: background color' );
		$this->assertSame( $secondary_color, $styles['blocks']['core/navigation']['elements']['link']['color']['text'], 'Block element: text color' );
		$this->assertSame( $large_font, $styles['blocks']['core/navigation']['elements']['link']['typography']['fontSize'], 'Block element: font-size' );

		$this->assertSame(
			"var(--undefined--color--primary, $small_font)",
			$styles['blocks']['core/comments']['color']['text'],
			'Blocks: text color with undefined var and fallback'
		);
		$this->assertSame(
			$primary_color,
			$styles['blocks']['core/comments']['color']['background'],
			'Blocks: background color with variable and undefined fallback'
		);

		$this->assertSame( $small_font, $styles['blocks']['core/quote']['variations']['plain']['typography']['fontSize'], 'Block variations: font-size' );
		$this->assertSame( $secondary_color, $styles['blocks']['core/quote']['variations']['plain']['color']['background'], 'Block variations: color' );
		/*
		 * WP_Theme_JSON_Gutenberg::resolve_variables may be called with merged data from WP_Theme_JSON_Resolver_Gutenberg::get_merged_data()
		 * WP_Theme_JSON_Resolver_Gutenberg::get_block_data() sets blockGap for supported blocks to `null` if the value is not defined.
		 */
		$this->assertNull( $styles['blocks']['core/post-template']['spacing']['blockGap'], 'core/post-template block: blockGap' );
		$this->assertSame( $spacing, $styles['blocks']['core/columns']['spacing']['blockGap'], 'core/columns block: blockGap' );
	}

	/**
	 * Tests the correct application of a block style variation's selector to
	 * a block's selector.
	 *
	 * @dataProvider data_get_block_style_variation_selector
	 *
	 * @param string $selector CSS selector.
	 * @param string $expected Expected block style variation CSS selector.
	 */
	public function test_get_block_style_variation_selector( $selector, $expected ) {
		$theme_json = new ReflectionClass( 'WP_Theme_JSON_Gutenberg' );

		$func = $theme_json->getMethod( 'get_block_style_variation_selector' );
		if ( PHP_VERSION_ID < 80100 ) {
			$func->setAccessible( true );
		}

		$actual = $func->invoke( null, 'custom', $selector );

		$this->assertSame( $expected, $actual );
	}

	/**
	 * Data provider for generating block style variation selectors.
	 *
	 * @return array[]
	 */
	public function data_get_block_style_variation_selector() {
		return array(
			'empty block selector'     => array(
				'selector' => '',
				'expected' => '.is-style-custom',
			),
			'class selector'           => array(
				'selector' => '.wp-block',
				'expected' => '.wp-block.is-style-custom',
			),
			'id selector'              => array(
				'selector' => '#wp-block',
				'expected' => '#wp-block.is-style-custom',
			),
			'element tag selector'     => array(
				'selector' => 'p',
				'expected' => 'p.is-style-custom',
			),
			'attribute selector'       => array(
				'selector' => '[style*="color"]',
				'expected' => '[style*="color"].is-style-custom',
			),
			'descendant selector'      => array(
				'selector' => '.wp-block .inner',
				'expected' => '.wp-block.is-style-custom .inner',
			),
			'comma separated selector' => array(
				'selector' => '.wp-block .inner, .wp-block .alternative',
				'expected' => '.wp-block.is-style-custom .inner, .wp-block.is-style-custom .alternative',
			),
			'pseudo selector'          => array(
				'selector' => 'div:first-child',
				'expected' => 'div.is-style-custom:first-child',
			),
			':is selector'             => array(
				'selector' => '.wp-block:is(.outer .inner:first-child)',
				'expected' => '.wp-block.is-style-custom:is(.outer .inner:first-child)',
			),
			':is selector list'        => array(
				'selector' => '.wp-block:is(.outer, .inner:first-child) .content, .wp-block-alternative',
				'expected' => '.wp-block.is-style-custom:is(.outer, .inner:first-child) .content, .wp-block-alternative.is-style-custom',
			),
			':not selector'            => array(
				'selector' => '.wp-block:not(.outer .inner:first-child)',
				'expected' => '.wp-block.is-style-custom:not(.outer .inner:first-child)',
			),
			':has selector'            => array(
				'selector' => '.wp-block:has(.outer .inner:first-child)',
				'expected' => '.wp-block.is-style-custom:has(.outer .inner:first-child)',
			),
			':where selector'          => array(
				'selector' => '.wp-block:where(.outer .inner:first-child)',
				'expected' => '.wp-block.is-style-custom:where(.outer .inner:first-child)',
			),
			'wrapping :where selector' => array(
				'selector' => ':where(.outer .inner:first-child)',
				'expected' => ':where(.outer.is-style-custom .inner:first-child)',
			),
			'complex'                  => array(
				'selector' => '.wp:where(.something):is(.test:not(.nothing p)):has(div[style]) .content, .wp:where(.nothing):not(.test:is(.something div)):has(span[style]) .inner',
				'expected' => '.wp.is-style-custom:where(.something):is(.test:not(.nothing p)):has(div[style]) .content, .wp.is-style-custom:where(.nothing):not(.test:is(.something div)):has(span[style]) .inner',
			),
		);
	}

	/**
	 * Tests the correct scoping of selectors for a style node.
	 */
	public function test_scope_style_node_selectors() {
		$theme_json = new ReflectionClass( 'WP_Theme_JSON_Gutenberg' );

		$func = $theme_json->getMethod( 'scope_style_node_selectors' );
		if ( PHP_VERSION_ID < 80100 ) {
			$func->setAccessible( true );
		}

		$node = array(
			'name'      => 'core/image',
			'path'      => array( 'styles', 'blocks', 'core/image' ),
			'selector'  => '.wp-block-image',
			'selectors' => array(
				'root'       => '.wp-block-image',
				'border'     => '.wp-block-image img, .wp-block-image .wp-block-image__crop-area, .wp-block-image .components-placeholder',
				'typography' => array(
					'textDecoration' => '.wp-block-image caption',
				),
				'filter'     => array(
					'duotone' => '.wp-block-image img, .wp-block-image .components-placeholder',
				),
			),
		);

		$actual   = $func->invoke( null, '.custom-scope', $node );
		$expected = array(
			'name'      => 'core/image',
			'path'      => array( 'styles', 'blocks', 'core/image' ),
			'selector'  => '.custom-scope .wp-block-image',
			'selectors' => array(
				'root'       => '.custom-scope .wp-block-image',
				'border'     => '.custom-scope .wp-block-image img, .custom-scope .wp-block-image .wp-block-image__crop-area, .custom-scope .wp-block-image .components-placeholder',
				'typography' => array(
					'textDecoration' => '.custom-scope .wp-block-image caption',
				),
				'filter'     => array(
					'duotone' => '.custom-scope .wp-block-image img, .custom-scope .wp-block-image .components-placeholder',
				),
			),
		);

		$this->assertSame( $expected, $actual );
	}

	/**
	 * Block style variations styles aren't generated by default. This test covers
	 * the `get_block_nodes` does not include variations by default, preventing
	 * the inclusion of their styles.
	 */
	public function test_opt_out_of_block_style_variations_by_default() {
		$theme_json = new ReflectionClass( 'WP_Theme_JSON_Gutenberg' );

		$func = $theme_json->getMethod( 'get_block_nodes' );
		if ( PHP_VERSION_ID < 80100 ) {
			$func->setAccessible( true );
		}

		$theme_json = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'blocks' => array(
					'core/button' => array(
						'variations' => array(
							'outline' => array(
								'color' => array(
									'background' => 'red',
								),
							),
						),
					),
				),
			),
		);
		$selectors  = array();

		$block_nodes       = $func->invoke( null, $theme_json, $selectors );
		$button_variations = $block_nodes[0]['variations'] ?? array();

		$this->assertSame( array(), $button_variations );
	}

	/**
	 * Block style variations styles aren't generated by default. This test ensures
	 * variations are included by `get_block_nodes` when requested.
	 */
	public function test_opt_in_to_block_style_variations() {
		$theme_json = new ReflectionClass( 'WP_Theme_JSON_Gutenberg' );

		$func = $theme_json->getMethod( 'get_block_nodes' );
		if ( PHP_VERSION_ID < 80100 ) {
			$func->setAccessible( true );
		}

		$theme_json = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'blocks' => array(
					'core/button' => array(
						'variations' => array(
							'outline' => array(
								'color' => array(
									'background' => 'red',
								),
							),
						),
					),
				),
			),
		);
		$selectors  = array();
		$options    = array( 'include_block_style_variations' => true );

		$block_nodes       = $func->invoke( null, $theme_json, $selectors, $options );
		$button_variations = $block_nodes[0]['variations'] ?? array();

		$expected = array(
			array(
				'name'     => 'outline',
				'path'     => array( 'styles', 'blocks', 'core/button', 'variations', 'outline' ),
				'selector' => '.wp-block-button.is-style-outline .wp-block-button__link',
			),
		);

		$this->assertSame( $expected, $button_variations );
	}

	/**
	 * Tests that a block style variation declaring `spacing.blockGap` emits a layout
	 * gap rule scoped to the variation.
	 *
	 * The variation node carries the variation slug in its `name`, which
	 * `get_layout_styles()` reads as a block name. A slug is never a registered block,
	 * so without care the layout rules for every variation are dropped.
	 *
	 * @covers WP_Theme_JSON_Gutenberg::get_styles_for_block
	 */
	public function test_block_style_variation_with_block_gap_emits_layout_styles() {
		$registry = WP_Block_Styles_Registry::get_instance();
		$registry->register( 'core/group', array( 'name' => 'custom-group' ) );

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'spacing' => array(
						'blockGap' => true,
					),
				),
				'styles'   => array(
					'blocks' => array(
						'core/group' => array(
							'variations' => array(
								'custom-group' => array(
									'spacing' => array(
										'blockGap' => '3em',
									),
								),
							),
						),
					),
				),
			),
			'blocks'
		);

		$stylesheet = $theme_json->get_stylesheet(
			array( 'styles' ),
			array( 'custom' ),
			array(
				'include_block_style_variations' => true,
				'skip_root_layout_styles'        => true,
			)
		);

		$registry->unregister( 'core/group', 'custom-group' );

		$this->assertStringContainsString(
			':root :where(.wp-block-group.is-style-custom-group.wp-block-group-is-layout-flex){gap: 3em;}',
			$stylesheet,
			'The variation should emit a gap rule scoped to itself.'
		);
	}

	/**
	 * Tests that a block style variation declaring `spacing.blockGap` inside a
	 * viewport breakpoint emits a layout gap rule within the media query.
	 *
	 * The responsive branch takes its own copy of the variation metadata, so it
	 * needs the variation slug removed for the same reason the base branch does.
	 *
	 * @covers WP_Theme_JSON_Gutenberg::get_styles_for_block
	 */
	public function test_block_style_variation_with_responsive_block_gap_emits_layout_styles() {
		$registry = WP_Block_Styles_Registry::get_instance();
		$registry->register( 'core/group', array( 'name' => 'custom-group' ) );

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'spacing'  => array(
						'blockGap' => true,
					),
					'viewport' => array(
						'mobile' => '599px',
					),
				),
				'styles'   => array(
					'blocks' => array(
						'core/group' => array(
							'variations' => array(
								'custom-group' => array(
									'spacing' => array(
										'blockGap' => '3em',
									),
									'@mobile' => array(
										'spacing' => array(
											'blockGap' => '1em',
										),
									),
								),
							),
						),
					),
				),
			),
			'blocks'
		);

		$stylesheet = $theme_json->get_stylesheet(
			array( 'styles' ),
			array( 'custom' ),
			array(
				'include_block_style_variations' => true,
				'skip_root_layout_styles'        => true,
			)
		);

		$registry->unregister( 'core/group', 'custom-group' );

		$this->assertStringContainsString(
			'@media (width <= 599px)',
			$stylesheet,
			'The breakpoint media query should be emitted.'
		);
		$this->assertStringContainsString(
			':root :where(.wp-block-group.is-style-custom-group.wp-block-group-is-layout-flex){gap: 1em;}',
			$stylesheet,
			'The variation should emit a gap rule inside the breakpoint.'
		);
	}

	/**
	 * Tests that the layout support check still applies to a variation's blockGap.
	 *
	 * The variation metadata carries the block it belongs to, so a block without
	 * layout support emits no gap rule -- the check is answered, not skipped.
	 *
	 * @covers WP_Theme_JSON_Gutenberg::get_styles_for_block
	 */
	public function test_block_style_variation_block_gap_respects_layout_support() {
		$registry = WP_Block_Styles_Registry::get_instance();
		$registry->register( 'core/paragraph', array( 'name' => 'custom-paragraph' ) );

		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'spacing' => array(
						'blockGap' => true,
					),
				),
				'styles'   => array(
					'blocks' => array(
						'core/paragraph' => array(
							'variations' => array(
								'custom-paragraph' => array(
									'spacing' => array(
										'blockGap' => '3em',
									),
								),
							),
						),
					),
				),
			),
			'blocks'
		);

		$stylesheet = $theme_json->get_stylesheet(
			array( 'styles' ),
			array( 'custom' ),
			array(
				'include_block_style_variations' => true,
				'skip_root_layout_styles'        => true,
			)
		);

		$registry->unregister( 'core/paragraph', 'custom-paragraph' );

		$this->assertStringNotContainsString(
			'is-style-custom-paragraph',
			$stylesheet,
			'core/paragraph has no layout support, so its variation should emit no gap rule.'
		);
	}

	/**
	 * This test covers `get_block_nodes` with the `$include_node_paths_only` option.
	 * When `true`, `$include_node_paths_only` should return only the paths of the block nodes.
	 */
	public function test_return_block_node_paths() {
		$theme_json = new ReflectionClass( 'WP_Theme_JSON_Gutenberg' );

		$func = $theme_json->getMethod( 'get_block_nodes' );
		if ( PHP_VERSION_ID < 80100 ) {
			$func->setAccessible( true );
		}

		$theme_json = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'typography' => array(
					'fontSize' => '16px',
				),
				'blocks'     => array(
					'core/button' => array(
						'color' => array(
							'background' => 'red',
						),
					),
					'core/group'  => array(
						'elements' => array(
							'link' => array(
								'color' => array(
									'background' => 'blue',
								),
							),
						),
					),
				),
			),
		);

		$block_nodes = $func->invoke( null, $theme_json, array(), array( 'include_node_paths_only' => true ) );

		$expected = array(
			array(
				'path' => array( 'styles', 'blocks', 'core/button' ),
			),
			array(
				'path' => array( 'styles', 'blocks', 'core/group' ),
			),
			array(
				'path' => array( 'styles', 'blocks', 'core/group', 'elements', 'link' ),
			),
		);

		$this->assertSame( $expected, $block_nodes );
	}

	/**
	 * This test covers `get_block_nodes` with the `$include_node_paths_only`
	 * and `include_block_style_variations` options.
	 */
	public function test_return_block_node_paths_with_variations() {
		$theme_json = new ReflectionClass( 'WP_Theme_JSON_Gutenberg' );

		$func = $theme_json->getMethod( 'get_block_nodes' );
		if ( PHP_VERSION_ID < 80100 ) {
			$func->setAccessible( true );
		}

		$theme_json = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'typography' => array(
					'fontSize' => '16px',
				),
				'blocks'     => array(
					'core/button' => array(
						'color'      => array(
							'background' => 'red',
						),
						'variations' => array(
							'cheese' => array(
								'color' => array(
									'background' => 'cheese',
								),
							),
						),
					),
					'core/group'  => array(
						'color'      => array(
							'background' => 'blue',
						),
						'variations' => array(
							'apricot' => array(
								'color' => array(
									'background' => 'apricot',
								),
							),
						),
					),
				),
			),
		);

		$block_nodes = $func->invoke(
			null,
			$theme_json,
			array(),
			array(
				'include_node_paths_only'        => true,
				'include_block_style_variations' => true,
			)
		);

		$expected = array(
			array(
				'path'       => array( 'styles', 'blocks', 'core/button' ),
				'variations' => array(
					array(
						'path' => array( 'styles', 'blocks', 'core/button', 'variations', 'cheese' ),
					),
				),
			),
			array(
				'path'       => array( 'styles', 'blocks', 'core/group' ),
				'variations' => array(
					array(
						'path' => array( 'styles', 'blocks', 'core/group', 'variations', 'apricot' ),
					),
				),
			),
		);

		$this->assertSame( $expected, $block_nodes );
	}

	public function test_merge_incoming_data_duotone_presets_with_block_level_default_disabled() {
		$defaults = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color' => array(
						'defaultDuotone' => true,
						'duotone'        => array(
							array(
								'slug'   => 'dark-grayscale',
								'colors' => array( '#000000', '#7f7f7f' ),
								'name'   => 'Default Dark grayscale',
							),
							array(
								'slug'   => 'blue-orange',
								'colors' => array( '#0000ff', '#ff8800' ),
								'name'   => 'Blue Orange',
							),
						),
					),
				),
			),
			'default'
		);
		$theme    = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'blocks' => array(
						'core/image' => array(
							'color' => array(
								'defaultDuotone' => false,
								'duotone'        => array(
									array(
										'slug'   => 'dark-grayscale',
										'colors' => array( '#000000', '#7f7f7f' ),
										'name'   => 'Theme Dark grayscale',
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color'  => array(
					'defaultDuotone' => true,
					'duotone'        => array(
						'default' => array(
							array(
								'slug'   => 'dark-grayscale',
								'colors' => array( '#000000', '#7f7f7f' ),
								'name'   => 'Default Dark grayscale',
							),
							array(
								'slug'   => 'blue-orange',
								'colors' => array( '#0000ff', '#ff8800' ),
								'name'   => 'Blue Orange',
							),
						),
					),
				),
				'blocks' => array(
					'core/image' => array(
						'color' => array(
							'defaultDuotone' => false,
							'duotone'        => array(
								'theme' => array(
									array(
										'slug'   => 'dark-grayscale',
										'colors' => array( '#000000', '#7f7f7f' ),
										'name'   => 'Theme Dark grayscale',
									),
								),
							),
						),
					),
				),
			),
		);

		$defaults->merge( $theme );
		$actual = $defaults->get_raw_data();

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	/**
	 * Test that block pseudo selectors are processed correctly.
	 */
	public function test_block_pseudo_selectors_are_processed() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/button' => array(
							'color'  => array(
								'text'       => 'white',
								'background' => 'blue',
							),
							':hover' => array(
								'color' => array(
									'text'       => 'blue',
									'background' => 'white',
								),
							),
							':focus' => array(
								'color' => array(
									'text'       => 'red',
									'background' => 'yellow',
								),
							),
						),
					),
				),
			)
		);

		$expected = ':root :where(.wp-block-button .wp-block-button__link){background-color: blue;color: white;}:root :where(.wp-block-button .wp-block-button__link:hover){background-color: white;color: blue;}:root :where(.wp-block-button .wp-block-button__link:focus){background-color: yellow;color: red;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	/**
	 * Test that block pseudo selectors are processed correctly within variations.
	 */
	public function test_block_variation_pseudo_selectors_are_processed() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/button' => array(
							'color'      => array(
								'text'       => 'white',
								'background' => 'blue',
							),
							'variations' => array(
								'outline' => array(
									'color'  => array(
										'text'       => 'currentColor',
										'background' => 'transparent',
									),
									'border' => array(
										'color' => 'currentColor',
										'width' => '1px',
										'style' => 'solid',
									),
									':hover' => array(
										'color' => array(
											'text'       => 'white',
											'background' => 'red',
										),
									),
									':focus' => array(
										'color' => array(
											'text'       => 'black',
											'background' => 'yellow',
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = ':root :where(.wp-block-button .wp-block-button__link){background-color: blue;color: white;}:root :where(.wp-block-button.is-style-outline .wp-block-button__link){background-color: transparent;border-color: currentColor;border-width: 1px;border-style: solid;color: currentColor;}:root :where(.wp-block-button.is-style-outline .wp-block-button__link:hover){background-color: red;color: white;}:root :where(.wp-block-button.is-style-outline .wp-block-button__link:focus){background-color: yellow;color: black;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	/**
	 * Test that non-whitelisted pseudo selectors are ignored for blocks.
	 */
	public function test_block_pseudo_selectors_ignores_non_whitelisted() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/button' => array(
							'color'     => array(
								'text'       => 'white',
								'background' => 'blue',
							),
							':hover'    => array(
								'color' => array(
									'text'       => 'blue',
									'background' => 'white',
								),
							),
							':levitate' => array(
								'color' => array(
									'text'       => 'yellow',
									'background' => 'black',
								),
							),
						),
					),
				),
			)
		);

		$expected = ':root :where(.wp-block-button .wp-block-button__link){background-color: blue;color: white;}:root :where(.wp-block-button .wp-block-button__link:hover){background-color: white;color: blue;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
		$this->assertStringNotContainsString( '.wp-block-button .wp-block-button__link:levitate{', $theme_json->get_stylesheet( array( 'styles' ) ) );
	}

	/**
	 * Test that blocks without pseudo selector support ignore pseudo selectors.
	 */
	public function test_blocks_without_pseudo_support_ignore_pseudo_selectors() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/paragraph' => array(
							'color'  => array(
								'text' => 'black',
							),
							':hover' => array(
								'color' => array(
									'text' => 'red',
								),
							),
						),
					),
				),
			)
		);

		$expected = ':root :where(p){color: black;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
		$this->assertStringNotContainsString( 'p:hover{', $theme_json->get_stylesheet( array( 'styles' ) ) );
	}

	/**
	 * Tests that responsive pseudo-states are kept only for supported blocks.
	 *
	 * @covers WP_Theme_JSON_Gutenberg::sanitize
	 */
	public function test_sanitize_keeps_responsive_pseudo_states_on_supported_blocks_only() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/button'          => array(
							'@mobile' => array(
								':hover' => array(
									'color' => array(
										'text' => 'blue',
									),
								),
							),
						),
						'core/paragraph'       => array(
							'color'   => array(
								'text' => 'black',
							),
							'@mobile' => array(
								'color'  => array(
									'text' => 'green',
								),
								':hover' => array(
									'color' => array(
										'text' => 'red',
									),
								),
							),
						),
						'core/navigation-link' => array(
							'-current' => array(
								'color' => array(
									'text' => 'purple',
								),
							),
						),
					),
				),
			)
		);

		$actual = $theme_json->get_raw_data();

		$expected = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'blocks' => array(
					'core/button'          => array(
						'@mobile' => array(
							':hover' => array(
								'color' => array(
									'text' => 'blue',
								),
							),
						),
					),
					'core/paragraph'       => array(
						'color'   => array(
							'text' => 'black',
						),
						'@mobile' => array(
							'color' => array(
								'text' => 'green',
							),
						),
					),
					'core/navigation-link' => array(
						'-current' => array(
							'color' => array(
								'text' => 'purple',
							),
						),
					),
				),
			),
		);

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	/**
	 * Test that block pseudo selectors work with elements within blocks.
	 */
	public function test_block_pseudo_selectors_with_elements() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/button' => array(
							'color'    => array(
								'text'       => 'white',
								'background' => 'blue',
							),
							':hover'   => array(
								'color' => array(
									'text'       => 'blue',
									'background' => 'white',
								),
							),
							'elements' => array(
								'button' => array(
									'color'  => array(
										'text' => 'green',
									),
									':hover' => array(
										'color' => array(
											'text' => 'orange',
										),
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = ':root :where(.wp-block-button .wp-block-button__link){background-color: blue;color: white;}:root :where(.wp-block-button .wp-block-button__link:hover){background-color: white;color: blue;}:root :where(.wp-block-button .wp-block-button__link .wp-element-button,.wp-block-button .wp-block-button__link  .wp-block-button__link){color: green;}:root :where(.wp-block-button .wp-block-button__link .wp-element-button:hover,.wp-block-button .wp-block-button__link  .wp-block-button__link:hover){color: orange;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	/**
	 * Test that block custom states (e.g. -current) are processed correctly.
	 */
	public function test_block_custom_states_are_processed() {
		// Only -current styles — no base block styles — so we can assert the
		// output uses the current-menu-item selector and not the block selector.
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/navigation-link' => array(
							'-current' => array(
								'color' => array(
									'text'       => 'red',
									'background' => 'blue',
								),
							),
						),
					),
				),
			)
		);

		$stylesheet = $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );
		$expected   = ':root :where(.wp-block-navigation .current-menu-item){background-color: blue;color: red;}';
		$this->assertSameCSS( $expected, $stylesheet );
	}

	/**
	 * Test that block custom states compound correctly with pseudo-selectors (e.g. -current + :hover).
	 */
	public function test_block_custom_states_compound_with_pseudo_selectors() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/navigation-link' => array(
							'-current' => array(
								'color'  => array(
									'text'       => 'red',
									'background' => 'blue',
								),
								':hover' => array(
									'color' => array(
										'text'       => 'blue',
										'background' => 'white',
									),
								),
								':focus' => array(
									'color' => array(
										'text'       => 'green',
										'background' => 'yellow',
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = ':root :where(.wp-block-navigation .current-menu-item){background-color: blue;color: red;}:root :where(.wp-block-navigation .current-menu-item:hover){background-color: white;color: blue;}:root :where(.wp-block-navigation .current-menu-item:focus){background-color: yellow;color: green;}';
		$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
	}

	/**
	 * Resets the cached block metadata so a change to a registered block type's
	 * selectors is picked up. `get_blocks_metadata` only builds metadata for
	 * blocks it has not seen before, so an already-cached block keeps its old
	 * selectors otherwise.
	 */
	private function reset_blocks_metadata() {
		$property = new ReflectionProperty( WP_Theme_JSON_Gutenberg::class, 'blocks_metadata' );
		if ( PHP_VERSION_ID < 80100 ) {
			$property->setAccessible( true );
		}
		$property->setValue( null, array() );
	}

	/**
	 * Test that a feature selector is scoped to the custom state's selector.
	 *
	 * A feature selector targets an inner element, e.g. the anchor inside a
	 * Navigation Link's list item. Left unscoped it would style that element in
	 * every instance of the block rather than only the ones in the custom state.
	 */
	public function test_block_custom_states_scope_feature_selectors() {
		$block_type         = WP_Block_Type_Registry::get_instance()->get_registered( 'core/navigation-link' );
		$original_selectors = $block_type->selectors;

		$block_type->selectors = array_merge(
			$original_selectors,
			array( 'color' => '.wp-block-navigation-item__content' )
		);
		$this->reset_blocks_metadata();

		try {
			$theme_json = new WP_Theme_JSON_Gutenberg(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'blocks' => array(
							'core/navigation-link' => array(
								'-current' => array(
									'color' => array(
										'text' => 'red',
									),
								),
							),
						),
					),
				)
			);

			$expected = ':root :where(.wp-block-navigation .current-menu-item .wp-block-navigation-item__content){color: red;}';
			$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
		} finally {
			$block_type->selectors = $original_selectors;
			$this->reset_blocks_metadata();
		}
	}

	/**
	 * Test that a feature selector is scoped to a custom state compounded with
	 * a pseudo-selector, e.g. the current menu item while hovered.
	 */
	public function test_block_custom_states_scope_feature_selectors_with_pseudo_selectors() {
		$block_type         = WP_Block_Type_Registry::get_instance()->get_registered( 'core/navigation-link' );
		$original_selectors = $block_type->selectors;

		$block_type->selectors = array_merge(
			$original_selectors,
			array( 'color' => '.wp-block-navigation-item__content' )
		);
		$this->reset_blocks_metadata();

		try {
			$theme_json = new WP_Theme_JSON_Gutenberg(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'blocks' => array(
							'core/navigation-link' => array(
								'-current' => array(
									'color'  => array(
										'text' => 'red',
									),
									':hover' => array(
										'color' => array(
											'text' => 'blue',
										),
									),
								),
							),
						),
					),
				)
			);

			$expected = ':root :where(.wp-block-navigation .current-menu-item .wp-block-navigation-item__content){color: red;}:root :where(.wp-block-navigation .current-menu-item:hover .wp-block-navigation-item__content){color: blue;}';
			$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
		} finally {
			$block_type->selectors = $original_selectors;
			$this->reset_blocks_metadata();
		}
	}

	/**
	 * Test that a feature selector prefixed with the block's own root class is
	 * scoped to the custom state's element, not to a descendant of it.
	 *
	 * Core blocks prefix their feature selectors with their root class, e.g.
	 * `.wp-block-navigation-link > .wp-block-navigation-item__content` as
	 * proposed for Navigation Link in #83457. The custom state's selector
	 * already matches the block's root element (the `<li>` carries both
	 * `wp-block-navigation-link` and `current-menu-item`), so nesting the full
	 * feature selector under it produces a selector that requires a second
	 * Navigation Link inside the current one, and never matches the current
	 * item's own link.
	 */
	public function test_block_custom_states_scope_root_prefixed_feature_selectors() {
		$block_type         = WP_Block_Type_Registry::get_instance()->get_registered( 'core/navigation-link' );
		$original_selectors = $block_type->selectors;

		$block_type->selectors = array_merge(
			$original_selectors,
			array(
				'color' => array(
					'background' => '.wp-block-navigation-link > .wp-block-navigation-item__content',
				),
			)
		);
		$this->reset_blocks_metadata();

		try {
			$theme_json = new WP_Theme_JSON_Gutenberg(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'blocks' => array(
							'core/navigation-link' => array(
								'-current' => array(
									'color' => array(
										'background' => 'red',
									),
								),
							),
						),
					),
				)
			);

			$expected = ':root :where(.wp-block-navigation .current-menu-item > .wp-block-navigation-item__content){background-color: red;}';
			$this->assertSameCSS( $expected, $theme_json->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) ) );
		} finally {
			$block_type->selectors = $original_selectors;
			$this->reset_blocks_metadata();
		}
	}

	/**
	 * Test how feature selectors are scoped to a custom state's selector.
	 *
	 * @dataProvider data_scope_feature_selectors_to_custom_state
	 *
	 * @covers WP_Theme_JSON_Gutenberg::scope_feature_selectors_to_custom_state
	 *
	 * @param string $state_selector    The custom state's selector.
	 * @param array  $feature_selectors Map of feature selectors to scope.
	 * @param array  $expected          Expected map of scoped feature selectors.
	 */
	public function test_scope_feature_selectors_to_custom_state( $state_selector, $feature_selectors, $expected ) {
		$reflection = new ReflectionMethod( WP_Theme_JSON_Gutenberg::class, 'scope_feature_selectors_to_custom_state' );
		if ( PHP_VERSION_ID < 80100 ) {
			$reflection->setAccessible( true );
		}

		$this->assertSame(
			$expected,
			$reflection->invoke( null, $state_selector, '.wp-block-navigation-link', $feature_selectors )
		);
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_scope_feature_selectors_to_custom_state() {
		$state = '.wp-block-navigation .current-menu-item';

		return array(
			'longer class is not treated as the root'    => array(
				$state,
				array( 'color' => '.wp-block-navigation-link-foo .x' ),
				array( 'color' => '.wp-block-navigation .current-menu-item .wp-block-navigation-link-foo .x' ),
			),
			'root with an extra class'                   => array(
				$state,
				array( 'color' => '.wp-block-navigation-link.has-child > .x' ),
				array( 'color' => '.wp-block-navigation .current-menu-item.has-child > .x' ),
			),
			'list mixing a prefixed and a relative part' => array(
				$state,
				array( 'color' => '.wp-block-navigation-link > .a, .b' ),
				array( 'color' => '.wp-block-navigation .current-menu-item > .a, .wp-block-navigation .current-menu-item .b' ),
			),
			'subfeature selectors'                       => array(
				$state,
				array(
					'color' => array(
						'root' => '.wp-block-navigation-link',
						'text' => '.x',
					),
				),
				array(
					'color' => array(
						'root' => '.wp-block-navigation .current-menu-item',
						'text' => '.wp-block-navigation .current-menu-item .x',
					),
				),
			),
			'state selector list'                        => array(
				'.a, .b',
				array( 'color' => '.wp-block-navigation-link > .c, .d' ),
				array( 'color' => '.a > .c, .a .d, .b > .c, .b .d' ),
			),
			'states are left as they are'                => array(
				$state,
				array(
					'states' => array( '-current' => $state ),
					'color'  => '.x',
				),
				array(
					'states' => array( '-current' => $state ),
					'color'  => '.wp-block-navigation .current-menu-item .x',
				),
			),
		);
	}

	/**
	 * Test that non-whitelisted custom states are ignored, and that custom states
	 * are ignored on blocks that do not declare support for them.
	 */
	public function test_block_custom_states_ignores_non_whitelisted() {
		// A non-whitelisted state key on a block that supports custom states.
		$theme_json_bogus_state = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/navigation-link' => array(
							'color'  => array(
								'text' => 'black',
							),
							'-bogus' => array(
								'color' => array(
									'text' => 'yellow',
								),
							),
						),
					),
				),
			)
		);

		$stylesheet_bogus = $theme_json_bogus_state->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );
		$expected_bogus   = ':root :where(.wp-block-navigation-link){color: black;}';
		$this->assertSameCSS( $expected_bogus, $stylesheet_bogus );
		$this->assertStringNotContainsString( '-bogus', $stylesheet_bogus );
		$this->assertStringNotContainsString( 'yellow', $stylesheet_bogus );

		// A valid custom state key on a block that does not support custom states.
		$theme_json_unsupported_block = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'blocks' => array(
						'core/paragraph' => array(
							'color'    => array(
								'text' => 'black',
							),
							'-current' => array(
								'color' => array(
									'text' => 'red',
								),
							),
						),
					),
				),
			)
		);

		$stylesheet_unsupported = $theme_json_unsupported_block->get_stylesheet( array( 'styles' ), null, array( 'skip_root_layout_styles' => true ) );
		$expected               = ':root :where(p){color: black;}';
		$this->assertSameCSS( $expected, $stylesheet_unsupported );
		$this->assertStringNotContainsString( '-current', $stylesheet_unsupported );
		$this->assertStringNotContainsString( 'current-menu-item', $stylesheet_unsupported );
	}

	public function test_merge_incoming_data_block_level_inherits_global_default_setting() {
		$defaults = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color' => array(
						'defaultDuotone' => true,
						'duotone'        => array(
							array(
								'slug'   => 'dark-grayscale',
								'colors' => array( '#000000', '#7f7f7f' ),
								'name'   => 'Default Dark grayscale',
							),
						),
					),
				),
			),
			'default'
		);
		$theme    = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color'  => array(
						'defaultDuotone' => false,
					),
					'blocks' => array(
						'core/image' => array(
							'color' => array(
								// No defaultDuotone setting - should inherit global (false) set by theme.
								'duotone' => array(
									array(
										'slug'   => 'dark-grayscale',
										'colors' => array( '#000000', '#7f7f7f' ),
										'name'   => 'Theme Dark grayscale',
									),
								),
							),
						),
						'core/cover' => array(
							'color' => array(
								'defaultDuotone' => true, // Explicitly enabled at block level
								'duotone'        => array(
									array(
										'slug'   => 'dark-grayscale',
										'colors' => array( '#000000', '#7f7f7f' ),
										'name'   => 'Cover Dark grayscale',
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color'  => array(
					'defaultDuotone' => false,
					'duotone'        => array(
						'default' => array(
							array(
								'slug'   => 'dark-grayscale',
								'colors' => array( '#000000', '#7f7f7f' ),
								'name'   => 'Default Dark grayscale',
							),
						),
					),
				),
				'blocks' => array(
					'core/image' => array(
						'color' => array(
							'duotone' => array(
								'theme' => array(
									array(
										'slug'   => 'dark-grayscale',
										'colors' => array( '#000000', '#7f7f7f' ),
										'name'   => 'Theme Dark grayscale',
									),
								),
							),
						),
					),
					'core/cover' => array(
						'color' => array(
							'defaultDuotone' => true,
							'duotone'        => array(
								'theme' => array(
									// Should be filtered out because block-level defaults are enabled
									// and slug matches default
								),
							),
						),
					),
				),
			),
		);

		$defaults->merge( $theme );
		$actual = $defaults->get_raw_data();

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	public function test_merge_incoming_data_unique_slugs_always_preserved() {
		$defaults = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'color' => array(
						'defaultDuotone' => true, // Defaults enabled
						'duotone'        => array(
							array(
								'slug'   => 'dark-grayscale',
								'colors' => array( '#000000', '#7f7f7f' ),
								'name'   => 'Default Dark grayscale',
							),
						),
					),
				),
			),
			'default'
		);
		$theme    = new WP_Theme_JSON_Gutenberg(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'blocks' => array(
						'core/image' => array(
							'color' => array(
								'defaultDuotone' => true, // Block-level defaults enabled
								'duotone'        => array(
									array(
										'slug'   => 'custom-unique',
										'colors' => array( '#ff0000', '#00ff00' ),
										'name'   => 'Custom Unique',
									),
									array(
										'slug'   => 'dark-grayscale', // Matches default slug
										'colors' => array( '#111111', '#888888' ),
										'name'   => 'Theme Dark grayscale',
									),
								),
							),
						),
					),
				),
			)
		);

		$expected = array(
			'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'settings' => array(
				'color'  => array(
					'defaultDuotone' => true,
					'duotone'        => array(
						'default' => array(
							array(
								'slug'   => 'dark-grayscale',
								'colors' => array( '#000000', '#7f7f7f' ),
								'name'   => 'Default Dark grayscale',
							),
						),
					),
				),
				'blocks' => array(
					'core/image' => array(
						'color' => array(
							'defaultDuotone' => true,
							'duotone'        => array(
								'theme' => array(
									array(
										'slug'   => 'custom-unique', // Should always be preserved
										'colors' => array( '#ff0000', '#00ff00' ),
										'name'   => 'Custom Unique',
									),
									// 'dark-grayscale' should be filtered out due to slug match
								),
							),
						),
					),
				),
			),
		);

		$defaults->merge( $theme );
		$actual = $defaults->get_raw_data();

		$this->assertEqualSetsWithIndex( $expected, $actual );
	}

	/**
	 * @covers WP_Theme_JSON_Gutenberg::to_ruleset
	 */
	public function test_to_ruleset_skips_non_scalar_values_and_casts_numerics() {
		$reflection = new ReflectionMethod( WP_Theme_JSON_Gutenberg::class, 'to_ruleset' );
		if ( PHP_VERSION_ID < 80100 ) {
			$reflection->setAccessible( true );
		}
		$declarations = array(
			array(
				'name'  => 'color',
				'value' => 'red',
			),
			array(
				'name'  => 'opacity',
				'value' => true,
			),
			array(
				'name'  => 'margin',
				'value' => 0,
			),
			array(
				'name'  => 'padding',
				'value' => false,
			),
			array(
				'name'  => 'gap',
				'value' => array(),
			),
		);
		$result       = $reflection->invoke( null, '.test', $declarations );
		$this->assertStringContainsString( 'color: red;', $result, 'Color declaration should be included' );
		$this->assertStringContainsString( 'margin: 0;', $result, 'Numeric value should be cast to string' );
		$this->assertStringNotContainsString( 'opacity', $result, 'Boolean value should be skipped' );
		$this->assertStringNotContainsString( 'padding', $result, 'Boolean value should be skipped' );
		$this->assertStringNotContainsString( 'gap', $result, 'Array value should be skipped' );
	}

	/**
	 * Tests that prepend_to_selector correctly prepends to single and
	 * compound (comma-separated) selectors.
	 *
	 * @dataProvider data_prepend_to_selector
	 *
	 * @param string $selector   Original CSS selector.
	 * @param string $to_prepend Selector to prepend.
	 * @param string $expected   Expected resulting selector.
	 */
	public function test_prepend_to_selector( $selector, $to_prepend, $expected ) {
		$theme_json = new ReflectionClass( 'WP_Theme_JSON_Gutenberg' );

		$func = $theme_json->getMethod( 'prepend_to_selector' );
		if ( PHP_VERSION_ID < 80100 ) {
			$func->setAccessible( true );
		}

		$actual = $func->invoke( null, $selector, $to_prepend );

		$this->assertSame( $expected, $actual );
	}

	/**
	 * Data provider for prepend_to_selector tests.
	 *
	 * @return array[]
	 */
	public function data_prepend_to_selector() {
		return array(
			'single class selector'                        => array(
				'selector'   => '.inner',
				'to_prepend' => '.wrapper ',
				'expected'   => '.wrapper .inner',
			),
			'single element selector'                      => array(
				'selector'   => 'p',
				'to_prepend' => '.wrapper ',
				'expected'   => '.wrapper p',
			),
			'single id selector'                           => array(
				'selector'   => '#main',
				'to_prepend' => '.wrapper ',
				'expected'   => '.wrapper #main',
			),
			'two comma-separated selectors without spaces' => array(
				'selector'   => 'h1,h2',
				'to_prepend' => '.wrapper ',
				'expected'   => '.wrapper h1,.wrapper h2',
			),
			'three comma-separated selectors without spaces' => array(
				'selector'   => 'h1,h2,h3',
				'to_prepend' => '.some-class ',
				'expected'   => '.some-class h1,.some-class h2,.some-class h3',
			),
			'comma-separated class selectors without spaces' => array(
				'selector'   => '.foo,.bar',
				'to_prepend' => '.prefix ',
				'expected'   => '.prefix .foo,.prefix .bar',
			),
			'prepend without trailing space'               => array(
				'selector'   => '.child',
				'to_prepend' => '.parent',
				'expected'   => '.parent.child',
			),
			'compound selector without trailing space no comma spaces' => array(
				'selector'   => '.a,.b',
				'to_prepend' => '.parent',
				'expected'   => '.parent.a,.parent.b',
			),
			'descendant selector prepended'                => array(
				'selector'   => '.block .inner',
				'to_prepend' => '.scope ',
				'expected'   => '.scope .block .inner',
			),
			'descendant selectors comma-separated without spaces' => array(
				'selector'   => '.block .inner,.block .alt',
				'to_prepend' => '.scope ',
				'expected'   => '.scope .block .inner,.scope .block .alt',
			),
			'empty selector'                               => array(
				'selector'   => '',
				'to_prepend' => '.prefix ',
				'expected'   => '.prefix ',
			),
			'empty prepend'                                => array(
				'selector'   => '.child',
				'to_prepend' => '',
				'expected'   => '.child',
			),
			'both empty'                                   => array(
				'selector'   => '',
				'to_prepend' => '',
				'expected'   => '',
			),
			'attribute selector'                           => array(
				'selector'   => '[data-type="example"]',
				'to_prepend' => '.scope ',
				'expected'   => '.scope [data-type="example"]',
			),
			'pseudo-class selector'                        => array(
				'selector'   => ':where(.is-layout-flex)',
				'to_prepend' => '.editor ',
				'expected'   => '.editor :where(.is-layout-flex)',
			),
			'many comma-separated selectors without spaces' => array(
				'selector'   => 'h1,h2,h3,h4,h5,h6',
				'to_prepend' => '.content ',
				'expected'   => '.content h1,.content h2,.content h3,.content h4,.content h5,.content h6',
			),
			'real world block element selector'            => array(
				'selector'   => 'p',
				'to_prepend' => '.wp-block-group ',
				'expected'   => '.wp-block-group p',
			),
			'real world compound block element selectors'  => array(
				'selector'   => 'a,.wp-element-button',
				'to_prepend' => '.wp-block-group ',
				'expected'   => '.wp-block-group a,.wp-block-group .wp-element-button',
			),
			'spaces after commas are preserved'            => array(
				'selector'   => 'h1, h2, h3',
				'to_prepend' => '.some-class ',
				'expected'   => '.some-class h1,.some-class  h2,.some-class  h3',
			),
			'spaces after commas preserved with class selectors' => array(
				'selector'   => '.foo, .bar',
				'to_prepend' => '.prefix ',
				'expected'   => '.prefix .foo,.prefix  .bar',
			),
			'mixed whitespace around commas preserved'     => array(
				'selector'   => '.a ,  .b , .c',
				'to_prepend' => '.pre ',
				'expected'   => '.pre .a ,.pre   .b ,.pre  .c',
			),
			'where with internal commas and no top-level comma' => array(
				'selector'   => ':where(.a, .b)',
				'to_prepend' => '.scope ',
				'expected'   => '.scope :where(.a, .b)',
			),
			'where with internal commas and top-level comma' => array(
				'selector'   => ':where(.a, .b),.c',
				'to_prepend' => '.scope ',
				'expected'   => '.scope :where(.a, .b), .scope .c',
			),
			'is with internal commas and top-level comma'  => array(
				'selector'   => ':is(.x, .y),.z',
				'to_prepend' => '.wrapper ',
				'expected'   => '.wrapper :is(.x, .y), .wrapper .z',
			),
			'multiple parenthesized selectors with top-level comma' => array(
				'selector'   => ':where(.a, .b),:is(.c, .d)',
				'to_prepend' => '.scope ',
				'expected'   => '.scope :where(.a, .b), .scope :is(.c, .d)',
			),
			'nested parentheses with commas'               => array(
				'selector'   => ':where(:not(.a, .b), .c),.d',
				'to_prepend' => '.scope ',
				'expected'   => '.scope :where(:not(.a, .b), .c), .scope .d',
			),
		);
	}
}
