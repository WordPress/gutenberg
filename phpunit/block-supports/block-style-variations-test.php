<?php

/**
 * Test the block style variations block support.
 *
 * @package gutenberg
 * @since 6.6.0
 */

class WP_Block_Supports_Block_Style_Variations_Test extends WP_UnitTestCase {
	/**
	 * Administrator ID.
	 *
	 * @var int
	 */
	protected static $administrator_id;

	/**
	 * WP_Theme_JSON_Resolver_Gutenberg::$blocks_cache property.
	 *
	 * @var ReflectionProperty
	 */
	private static $property_blocks_cache;

	/**
	 * Original value of the WP_Theme_JSON_Resolver_Gutenberg::$blocks_cache property.
	 *
	 * @var array
	 */
	private static $property_blocks_cache_orig_value;

	/**
	 * WP_Theme_JSON_Resolver_Gutenberg::$core property.
	 *
	 * @var ReflectionProperty
	 */
	private static $property_core;

	/**
	 * Original value of the WP_Theme_JSON_Resolver_Gutenberg::$core property.
	 *
	 * @var WP_Theme_JSON_Gutenberg
	 */
	private static $property_core_orig_value;

	/**
	 * Theme root directory.
	 *
	 * @var string|null
	 */
	private $theme_root;

	/**
	 * Original theme directory.
	 *
	 * @var array|null
	 */
	private $orig_theme_dir;

	public function set_up() {
		parent::set_up();
		$this->theme_root = realpath( dirname( __DIR__ ) . '/data/themedir1' );

		$this->orig_theme_dir = $GLOBALS['wp_theme_directories'];

		// /themes is necessary as theme.php functions assume /themes is the root if there is only one root.
		$GLOBALS['wp_theme_directories'] = array( WP_CONTENT_DIR . '/themes', $this->theme_root );

		add_filter( 'theme_root', array( $this, 'filter_set_theme_root' ) );
		add_filter( 'stylesheet_root', array( $this, 'filter_set_theme_root' ) );
		add_filter( 'template_root', array( $this, 'filter_set_theme_root' ) );

		// Clear caches.
		wp_clean_themes_cache();
		unset( $GLOBALS['wp_themes'] );
	}

	public function tear_down() {
		$GLOBALS['wp_theme_directories'] = $this->orig_theme_dir;
		wp_clean_themes_cache();
		unset( $GLOBALS['wp_themes'] );

		// Reset data between tests.
		_gutenberg_clean_theme_json_caches();
		parent::tear_down();
	}

	public function filter_set_theme_root() {
		return $this->theme_root;
	}

	/**
	 * Tests that block style variations registered via either
	 * `gutenberg_register_block_style` with a style object, or a standalone
	 * block style variation file within `/styles`, are added to the theme data.
	 */
	public function test_add_registered_block_styles_to_theme_data() {
		switch_theme( 'block-theme' );

		$variation_styles_data = array(
			'color'    => array(
				'background' => 'darkslateblue',
				'text'       => 'lavender',
			),
			'blocks'   => array(
				'core/heading' => array(
					'color' => array(
						'text' => 'violet',
					),
				),
			),
			'elements' => array(
				'link' => array(
					'color'  => array(
						'text' => 'fuchsia',
					),
					':hover' => array(
						'color' => array(
							'text' => 'deeppink',
						),
					),
				),
			),
		);

		/*
		 * This style is to be deliberately overwritten by the theme.json partial
		 * See `phpunit/data/themedir1/block-theme/styles/block-style-variation-with-slug.json`.
		 */
		register_block_style(
			'core/group',
			array(
				'name'       => 'WithSlug',
				'style_data' => array(
					'color' => array(
						'background' => 'whitesmoke',
						'text'       => 'black',
					),
				),
			)
		);
		register_block_style(
			'core/group',
			array(
				'name'       => 'my-variation',
				'style_data' => $variation_styles_data,
			)
		);

		$theme_json   = WP_Theme_JSON_Resolver_Gutenberg::get_theme_data()->get_raw_data();
		$group_styles = $theme_json['styles']['blocks']['core/group'] ?? array();
		$expected     = array(
			'variations' => array(

				/*
				 * The following block style variations are registered
				 * automatically from their respective JSON files within the
				 * theme's `/styles` directory.
				 */
				'block-style-variation-a' => array(
					'color' => array(
						'background' => 'indigo',
						'text'       => 'plum',
					),
				),
				'block-style-variation-b' => array(
					'color' => array(
						'background' => 'midnightblue',
						'text'       => 'lightblue',
					),
				),

				/*
				 * Manually registered variations.
				 */
				'WithSlug'                => array(
					'color' => array(
						'background' => 'aliceblue',
						'text'       => 'midnightblue',
					),
				),
				'my-variation'            => $variation_styles_data,
			),
		);

		unregister_block_style( 'core/group', 'my-variation' );
		unregister_block_style( 'core/group', 'WithSlug' );

		$this->assertSameSetsWithIndex( $expected, $group_styles, 'Variation data does not match' );
	}

	/**
	 * Tests that state styles in block style variations use custom viewport breakpoints.
	 */
	public function test_block_style_variation_state_styles_use_custom_viewport_breakpoints() {
		switch_theme( 'block-theme' );

		register_block_style(
			'core/group',
			array(
				'name'       => 'custom-breakpoint-variation',
				'style_data' => array(
					'color'   => array(
						'text' => 'blue',
					),
					'@mobile' => array(
						'color' => array(
							'text' => 'red',
						),
					),
					'@tablet' => array(
						'color' => array(
							'text' => 'green',
						),
					),
				),
			)
		);

		$filter = static function ( $theme_json ) {
			return $theme_json->update_with(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => array(
						'viewport' => array(
							'mobile' => '640px',
							'tablet' => '960px',
						),
					),
				)
			);
		};

		add_filter( 'wp_theme_json_data_theme', $filter );
		WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();

		try {
			$parsed_block = array(
				'blockName' => 'core/group',
				'attrs'     => array(
					'className' => 'wp-block-group is-style-custom-breakpoint-variation',
				),
			);

			gutenberg_render_block_style_variation_support_styles( $parsed_block );
			$inline_styles     = wp_styles()->get_data( 'block-style-variation-styles', 'after' );
			$actual_stylesheet = is_array( $inline_styles ) ? implode( '', $inline_styles ) : '';

			$this->assertStringContainsString(
				'@media (width <= 640px)',
				$actual_stylesheet,
				'CSS should contain the custom mobile viewport media query.'
			);
			$this->assertStringContainsString(
				'@media (640px < width <= 960px)',
				$actual_stylesheet,
				'CSS should contain the custom tablet viewport media query.'
			);
			$this->assertStringNotContainsString(
				'@media (width <= 480px)',
				$actual_stylesheet,
				'CSS should not use the default mobile viewport media query.'
			);
			$this->assertStringNotContainsString(
				'@media (480px < width <= 782px)',
				$actual_stylesheet,
				'CSS should not use the default tablet viewport media query.'
			);
		} finally {
			remove_filter( 'wp_theme_json_data_theme', $filter );
			unregister_block_style( 'core/group', 'custom-breakpoint-variation' );
			wp_deregister_style( 'block-style-variation-styles' );
			WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
		}
	}

	/**
	 * Tests that responsive breakpoint styles defined in a standalone block style
	 * variation partial within a theme's `styles` directory are preserved when
	 * the partial is sanitized.
	 *
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::get_style_variations
	 */
	public function test_block_style_variation_partial_retains_responsive_styles() {
		switch_theme( 'block-theme' );

		$variations = WP_Theme_JSON_Resolver_Gutenberg::get_style_variations( 'block' );
		$actual     = null;

		foreach ( $variations as $variation ) {
			if ( isset( $variation['slug'] ) && 'responsive-variation' === $variation['slug'] ) {
				$actual = $variation;
				break;
			}
		}

		$this->assertNotNull( $actual, 'The responsive block style variation partial was not found.' );
		$this->assertSame(
			array( 'fontSize' => '28px' ),
			$actual['styles']['@tablet']['typography'] ?? null,
			'Tablet styles should be preserved when reading a block style variation partial.'
		);
		$this->assertSame(
			array( 'fontSize' => '16px' ),
			$actual['styles']['@mobile']['typography'] ?? null,
			'Mobile styles should be preserved when reading a block style variation partial.'
		);
	}

	/**
	 * Tests that responsive breakpoint styles defined in a standalone block style
	 * variation partial generate the expected media query CSS.
	 *
	 * @covers ::gutenberg_render_block_style_variation_support_styles
	 */
	public function test_block_style_variation_partial_responsive_styles_generate_css() {
		switch_theme( 'block-theme' );

		try {
			$parsed_block = array(
				'blockName' => 'core/preformatted',
				'attrs'     => array(
					'className' => 'wp-block-preformatted is-style-responsive-variation',
				),
			);

			gutenberg_render_block_style_variation_support_styles( $parsed_block );
			$inline_styles     = wp_styles()->get_data( 'block-style-variation-styles', 'after' );
			$actual_stylesheet = is_array( $inline_styles ) ? implode( '', $inline_styles ) : '';

			$this->assertStringContainsString(
				'@media (480px < width <= 782px)',
				$actual_stylesheet,
				'CSS should contain the tablet viewport media query.'
			);
			$this->assertStringContainsString(
				'@media (width <= 480px)',
				$actual_stylesheet,
				'CSS should contain the mobile viewport media query.'
			);
		} finally {
			wp_deregister_style( 'block-style-variation-styles' );
			WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
		}
	}

	/**
	 * Tests that pseudo-selector styles defined in a standalone block style
	 * variation partial are preserved when the partial is sanitized, both at
	 * the root of `styles` and within a responsive breakpoint state.
	 *
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::get_style_variations
	 */
	public function test_block_style_variation_partial_retains_pseudo_selector_styles() {
		switch_theme( 'block-theme' );

		$actual = null;
		foreach ( WP_Theme_JSON_Resolver_Gutenberg::get_style_variations( 'block' ) as $variation ) {
			if ( isset( $variation['slug'] ) && 'pseudo-variation' === $variation['slug'] ) {
				$actual = $variation;
				break;
			}
		}

		$this->assertNotNull( $actual, 'The pseudo-selector block style variation partial was not found.' );
		$this->assertSame(
			array( 'text' => 'blue' ),
			$actual['styles'][':hover']['color'] ?? null,
			'Pseudo-selector styles should be preserved when reading a block style variation partial.'
		);
		$this->assertSame(
			array( 'text' => 'purple' ),
			$actual['styles']['@tablet'][':hover']['color'] ?? null,
			'Pseudo-selector styles within a breakpoint state should be preserved.'
		);
	}

	/**
	 * Tests that pseudo-selector styles defined in a standalone block style
	 * variation partial generate the expected CSS, including within a
	 * responsive breakpoint state.
	 *
	 * @covers ::gutenberg_render_block_style_variation_support_styles
	 */
	public function test_block_style_variation_partial_pseudo_selector_styles_generate_css() {
		switch_theme( 'block-theme' );

		try {
			$parsed_block = array(
				'blockName' => 'core/navigation-link',
				'attrs'     => array(
					'className' => 'wp-block-navigation-link is-style-pseudo-variation',
				),
			);

			gutenberg_render_block_style_variation_support_styles( $parsed_block );
			$inline_styles     = wp_styles()->get_data( 'block-style-variation-styles', 'after' );
			$actual_stylesheet = is_array( $inline_styles ) ? implode( '', $inline_styles ) : '';

			$this->assertStringContainsString(
				':hover',
				$actual_stylesheet,
				'CSS should contain the pseudo-selector rule.'
			);
			$this->assertStringContainsString(
				'blue',
				$actual_stylesheet,
				'CSS should contain the pseudo-selector declaration value.'
			);
			$this->assertStringContainsString(
				'purple',
				$actual_stylesheet,
				'CSS should contain the pseudo-selector declaration value from the breakpoint state.'
			);
		} finally {
			wp_deregister_style( 'block-style-variation-styles' );
			WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
		}
	}

	/**
	 * Tests that the block style variation states allowed at the root of a
	 * partial are not allowed at the root of a regular theme.json file, which
	 * has no `blockTypes` property.
	 *
	 * @covers WP_Theme_JSON_Gutenberg::sanitize
	 */
	public function test_theme_json_root_styles_do_not_allow_variation_states() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'color'   => array( 'text' => 'red' ),
					'@tablet' => array( 'color' => array( 'text' => 'green' ) ),
					':hover'  => array( 'color' => array( 'text' => 'blue' ) ),
				),
			)
		);

		$actual = $theme_json->get_raw_data()['styles'];

		$this->assertSame(
			array( 'text' => 'red' ),
			$actual['color'] ?? null,
			'Base root styles should be retained.'
		);
		$this->assertArrayNotHasKey(
			'@tablet',
			$actual,
			'Responsive breakpoint states should not be allowed at the root of a regular theme.json.'
		);
		$this->assertArrayNotHasKey(
			':hover',
			$actual,
			'Pseudo-selectors should not be allowed at the root of a regular theme.json.'
		);
	}

	/**
	 * Tests that `blocks` nested within a responsive breakpoint state is not
	 * retained for a block style variation partial, since that shape generates
	 * no CSS. The supported shape nests the breakpoint state within `blocks`.
	 *
	 * @covers WP_Theme_JSON_Gutenberg::sanitize
	 */
	public function test_block_style_variation_partial_does_not_allow_blocks_within_breakpoint_state() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version'    => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'blockTypes' => array( 'core/group' ),
				'styles'     => array(
					'blocks'  => array(
						'core/heading' => array(
							'@mobile' => array(
								'typography' => array( 'fontSize' => '18px' ),
							),
						),
					),
					'@mobile' => array(
						'blocks' => array(
							'core/heading' => array(
								'typography' => array( 'fontSize' => '18px' ),
							),
						),
					),
				),
			)
		);

		$actual = $theme_json->get_raw_data()['styles'];

		$this->assertSame(
			array( 'fontSize' => '18px' ),
			$actual['blocks']['core/heading']['@mobile']['typography'] ?? null,
			'A breakpoint state nested within `blocks` should be retained.'
		);
		$this->assertArrayNotHasKey(
			'blocks',
			$actual['@mobile'] ?? array(),
			'`blocks` nested within a breakpoint state should not be retained.'
		);
	}

	/**
	 * Tests that `blocks` nested within a responsive breakpoint state is not
	 * retained for a block style variation declared inline in theme.json,
	 * matching the behaviour for variation partials.
	 *
	 * @covers WP_Theme_JSON_Gutenberg::sanitize
	 */
	public function test_block_style_variation_does_not_allow_blocks_within_breakpoint_state() {
		register_block_style(
			'core/group',
			array(
				'name'  => 'blocks-in-breakpoint',
				'label' => 'Blocks In Breakpoint',
			)
		);

		try {
			$theme_json = new WP_Theme_JSON_Gutenberg(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'blocks' => array(
							'core/group' => array(
								'variations' => array(
									'blocks-in-breakpoint' => array(
										'@mobile' => array(
											'color'  => array( 'text' => 'red' ),
											'blocks' => array(
												'core/heading' => array(
													'typography' => array( 'fontSize' => '18px' ),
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

			$variation = $theme_json->get_raw_data()['styles']['blocks']['core/group']['variations']['blocks-in-breakpoint'] ?? array();

			$this->assertSame(
				array( 'text' => 'red' ),
				$variation['@mobile']['color'] ?? null,
				'Style properties within a breakpoint state should be retained.'
			);
			$this->assertArrayNotHasKey(
				'blocks',
				$variation['@mobile'] ?? array(),
				'`blocks` nested within a breakpoint state should not be retained.'
			);
		} finally {
			unregister_block_style( 'core/group', 'blocks-in-breakpoint' );
		}
	}

	/**
	 * Tests that block style variations resolve any `ref` values when generating styles.
	 */
	public function test_block_style_variation_ref_values() {
		switch_theme( 'block-theme' );

		$variation_data = array(
			'color'    => array(
				'text'       => array(
					'ref' => 'styles.does-not-exist',
				),
				'background' => array(
					'ref' => 'styles.blocks.core/group.variations.block-style-variation-a.color.text',
				),
			),
			'blocks'   => array(
				'core/heading' => array(
					'color' => array(
						'text'       => array(
							'ref' => 'styles.blocks.core/group.variations.block-style-variation-a.color.background',
						),
						'background' => array(
							'ref' => '',
						),
					),
				),
			),
			'elements' => array(
				'link' => array(
					'color'  => array(
						'text'       => array(
							'ref' => 'styles.blocks.core/group.variations.block-style-variation-b.color.text',
						),
						'background' => array(
							'ref' => null,
						),
					),
					':hover' => array(
						'color' => array(
							'text' => array(
								'ref' => 'styles.blocks.core/group.variations.block-style-variation-b.color.background',
							),
						),
					),
				),
			),
		);

		$theme_json = WP_Theme_JSON_Resolver_Gutenberg::get_theme_data()->get_raw_data();

		gutenberg_resolve_block_style_variation_ref_values( $variation_data, $theme_json );

		$expected = array(
			'color'    => array( 'background' => 'plum' ),
			'blocks'   => array(
				'core/heading' => array(
					'color' => array( 'text' => 'indigo' ),
				),
			),
			'elements' => array(
				'link' => array(
					'color'  => array( 'text' => 'lightblue' ),
					':hover' => array(
						'color' => array( 'text' => 'midnightblue' ),
					),
				),
			),
		);

		$this->assertSameSetsWithIndex( $expected, $variation_data, 'Variation data with resolved ref values does not match' );
	}

	/**
	 * Tests that a non-string `className` attribute does not cause a fatal
	 * error and the block content is returned unmodified.
	 *
	 * @covers ::gutenberg_render_block_style_variation_class_name
	 */
	public function test_block_style_variation_class_name_with_non_string_class_name() {
		$block = array(
			'blockName' => 'core/paragraph',
			'attrs'     => array(
				'className' => array( '0', '1' ),
			),
		);

		$block_content = "<p class=\"0 1\">Test</p>\n";

		$this->assertSame(
			$block_content,
			gutenberg_render_block_style_variation_class_name( $block_content, $block ),
			'Block content should be returned unchanged when className is not a string'
		);
	}

	/**
	 * Tests to ensure that there are no references to an undefined array key
	 * if `className` is not assigned.
	 *
	 * @covers ::gutenberg_render_block_style_variation_class_name
	 */
	public function test_block_style_variation_class_name_with_missing_class_name() {
		$block = array(
			'blockName' => 'core/paragraph',
			'attrs'     => array(),
		);

		$block_content = "<p>Test</p>\n";

		$this->assertSame(
			$block_content,
			gutenberg_render_block_style_variation_class_name( $block_content, $block )
		);
	}

	/**
	 * Tests that the variation instance class is added to the block markup,
	 * and that a class without a hash is not.
	 *
	 * @covers ::gutenberg_render_block_style_variation_class_name
	 *
	 * @dataProvider data_block_style_variation_class_name_in_markup
	 *
	 * @param string $class_name Block class name.
	 * @param string $expected   Expected block markup.
	 */
	public function test_block_style_variation_class_name_in_markup( $class_name, $expected ) {
		$block = array(
			'blockName' => 'core/group',
			'attrs'     => array( 'className' => $class_name ),
		);

		$this->assertSame(
			$expected,
			gutenberg_render_block_style_variation_class_name( '<div class="wp-block-group is-style-dark">Test</div>', $block )
		);
	}

	/**
	 * Data provider for {@see self::test_block_style_variation_class_name_in_markup()}.
	 *
	 * @return array<string, array{ class_name: string, expected: string }>
	 */
	public function data_block_style_variation_class_name_in_markup() {
		return array(
			'instance class'       => array(
				'class_name' => 'is-style-dark is-style-dark--1a2b3c4d-1',
				'expected'   => '<div class="wp-block-group is-style-dark is-style-dark--1a2b3c4d-1">Test</div>',
			),
			'class without a hash' => array(
				'class_name' => 'is-style-dark is-style-dark--3',
				'expected'   => '<div class="wp-block-group is-style-dark">Test</div>',
			),
		);
	}

	/**
	 * Tests that the variation class of a block does not change when other
	 * blocks with the variation render before it, as the posts of a Query Loop
	 * page render before a footer.
	 *
	 * @covers ::gutenberg_render_block_style_variation_support_styles
	 */
	public function test_block_style_variation_class_name_ignores_blocks_rendered_before() {
		switch_theme( 'block-theme' );
		register_block_style(
			'core/group',
			array(
				'name'       => 'rendered-before',
				'style_data' => array(
					'color' => array( 'background' => '#000000' ),
				),
			)
		);
		WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();

		$row    = array(
			'blockName' => 'core/group',
			'attrs'     => array( 'className' => 'is-style-rendered-before' ),
		);
		$footer = array(
			'blockName' => 'core/group',
			'attrs'     => array(
				'className' => 'is-style-rendered-before',
				'tagName'   => 'footer',
			),
		);

		try {
			gutenberg_render_block_style_variation_support_styles( $row );
			gutenberg_render_block_style_variation_support_styles( $row );
			$actual = gutenberg_render_block_style_variation_support_styles( $footer );
		} finally {
			unregister_block_style( 'core/group', 'rendered-before' );
			wp_deregister_style( 'block-style-variation-styles' );
			WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
		}

		$this->assertSame(
			'is-style-rendered-before is-style-' . wp_unique_id_from_values( $footer, 'rendered-before--' ) . '-1',
			$actual['attrs']['className'],
			'The footer should be numbered 1, however many other blocks render before it.'
		);
	}

	/**
	 * Tests that the class element styles add in the same filter does not
	 * change the variation class.
	 *
	 * @covers ::gutenberg_render_block_style_variation_support_styles
	 */
	public function test_block_style_variation_class_name_ignores_element_styles_class() {
		switch_theme( 'block-theme' );
		register_block_style(
			'core/group',
			array(
				'name'       => 'with-elements',
				'style_data' => array(
					'color' => array( 'background' => '#000000' ),
				),
			)
		);
		WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();

		$block = array(
			'blockName'    => 'core/group',
			'attrs'        => array(
				'className' => 'is-style-with-elements',
				'style'     => array(
					'elements' => array(
						'link' => array(
							'color' => array( 'text' => '#ff0000' ),
						),
					),
				),
			),
			'innerBlocks'  => array(),
			'innerHTML'    => '<div class="wp-block-group is-style-with-elements"></div>',
			'innerContent' => array( '<div class="wp-block-group is-style-with-elements"></div>' ),
		);

		try {
			// Element styles run first and add a counter-based class.
			$actual = apply_filters( 'render_block_data', $block, $block, null );
		} finally {
			unregister_block_style( 'core/group', 'with-elements' );
			wp_deregister_style( 'block-style-variation-styles' );
			WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
		}

		$this->assertMatchesRegularExpression(
			'/\bwp-elements-[0-9a-f]+-\d+\b/',
			$actual['attrs']['className'],
			'The element styles should add a class.'
		);
		$this->assertStringContainsString(
			'is-style-' . wp_unique_id_from_values( $block, 'with-elements--' ) . '-1',
			$actual['attrs']['className'],
			'The variation class should be named from the block as parsed.'
		);
	}

	/**
	 * Renders a block's style variation and returns the instance stylesheet,
	 * with the given block type styles in the theme origin.
	 *
	 * @param string $block_name  Block name.
	 * @param string $class_name  Block class name.
	 * @param array  $block_types Block type styles to merge into the theme origin.
	 * @return string The block style variation instance stylesheet.
	 */
	private function render_variation_styles_with_block_type_styles( $block_name, $class_name, $block_types ) {
		$filter = static function ( $theme_json ) use ( $block_types ) {
			return $theme_json->update_with(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'blocks' => $block_types,
					),
				)
			);
		};

		add_filter( 'wp_theme_json_data_theme', $filter );
		WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();

		try {
			gutenberg_render_block_style_variation_support_styles(
				array(
					'blockName' => $block_name,
					'attrs'     => array(
						'className' => $class_name,
					),
				)
			);
			$inline_styles = wp_styles()->get_data( 'block-style-variation-styles', 'after' );
			return is_array( $inline_styles ) ? implode( '', $inline_styles ) : '';
		} finally {
			remove_filter( 'wp_theme_json_data_theme', $filter );
			wp_deregister_style( 'block-style-variation-styles' );
			WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
		}
	}

	/**
	 * Returns block type styles with a text gradient for the given block.
	 *
	 * @param string $block_name Block name.
	 * @return array Block type styles.
	 */
	private static function get_text_gradient_block_type_styles( $block_name ) {
		return array(
			$block_name => array(
				'background' => array(
					'gradient'       => 'linear-gradient(90deg, #ff0000 0%, #0000ff 100%)',
					'backgroundClip' => 'text',
				),
			),
		);
	}

	/**
	 * Tests that a variation text color refills the letters over a block type text gradient.
	 *
	 * @covers ::gutenberg_render_block_style_variation_support_styles
	 */
	public function test_block_style_variation_text_color_escapes_block_type_text_clip() {
		switch_theme( 'block-theme' );
		register_block_style(
			'core/paragraph',
			array(
				'name'       => 'clip-text-color',
				'style_data' => array(
					'color' => array(
						'text' => '#00aa00',
					),
				),
			)
		);

		try {
			$actual = $this->render_variation_styles_with_block_type_styles(
				'core/paragraph',
				'is-style-clip-text-color',
				self::get_text_gradient_block_type_styles( 'core/paragraph' )
			);
		} finally {
			unregister_block_style( 'core/paragraph', 'clip-text-color' );
		}

		$this->assertMatchesRegularExpression(
			'/:root :where\(p\.is-style-clip-text-color--[0-9a-f]+-\d+\)\{color: #00aa00;-webkit-text-fill-color: currentColor;\}/',
			$actual
		);
	}
	/**
	 * Tests that an inner block color in a variation shared by several blocks
	 * refills the letters over the inner block type text gradient.
	 *
	 * @covers ::gutenberg_render_block_style_variation_support_styles
	 */
	public function test_block_style_variation_inner_block_text_color_escapes_block_type_text_clip() {
		switch_theme( 'block-theme' );
		register_block_style(
			array( 'core/group', 'core/columns' ),
			array(
				'name'       => 'clip-section',
				'style_data' => array(
					'blocks' => array(
						'core/paragraph' => array(
							'color' => array(
								'text' => '#aa00aa',
							),
						),
					),
				),
			)
		);

		try {
			$actual = $this->render_variation_styles_with_block_type_styles(
				'core/group',
				'is-style-clip-section',
				self::get_text_gradient_block_type_styles( 'core/paragraph' )
			);
		} finally {
			unregister_block_style( 'core/group', 'clip-section' );
			unregister_block_style( 'core/columns', 'clip-section' );
		}

		$this->assertMatchesRegularExpression(
			'/:root :where\(\.is-style-clip-section--[0-9a-f]+-\d+ p\)\{color: #aa00aa;-webkit-text-fill-color: currentColor;\}/',
			$actual
		);
	}
	/**
	 * Tests that a variation breakpoint text color refills the letters over a
	 * block type text gradient.
	 *
	 * @covers ::gutenberg_render_block_style_variation_support_styles
	 */
	public function test_block_style_variation_breakpoint_text_color_escapes_block_type_text_clip() {
		switch_theme( 'block-theme' );
		register_block_style(
			'core/paragraph',
			array(
				'name'       => 'clip-mobile',
				'style_data' => array(
					'@mobile' => array(
						'color' => array(
							'text' => '#0000aa',
						),
					),
				),
			)
		);

		try {
			$actual = $this->render_variation_styles_with_block_type_styles(
				'core/paragraph',
				'is-style-clip-mobile',
				self::get_text_gradient_block_type_styles( 'core/paragraph' )
			);
		} finally {
			unregister_block_style( 'core/paragraph', 'clip-mobile' );
		}

		$this->assertMatchesRegularExpression(
			'/@media \(width <= 480px\)\{:root :where\(p\.is-style-clip-mobile--[0-9a-f]+-\d+\)\{color: #0000aa;-webkit-text-fill-color: currentColor;\}\}/',
			$actual
		);
	}

	/**
	 * Tests that a variation pseudo-state text color refills the letters over
	 * a block type text gradient.
	 *
	 * @covers ::gutenberg_render_block_style_variation_support_styles
	 */
	public function test_block_style_variation_pseudo_state_text_color_escapes_block_type_text_clip() {
		switch_theme( 'block-theme' );
		register_block_style(
			'core/button',
			array(
				'name'       => 'clip-hover',
				'style_data' => array(
					':hover' => array(
						'color' => array(
							'text' => '#aa0000',
						),
					),
				),
			)
		);

		try {
			$actual = $this->render_variation_styles_with_block_type_styles(
				'core/button',
				'is-style-clip-hover',
				self::get_text_gradient_block_type_styles( 'core/button' )
			);
		} finally {
			unregister_block_style( 'core/button', 'clip-hover' );
		}

		$this->assertMatchesRegularExpression(
			'/:root :where\(\.wp-block-button\.is-style-clip-hover--[0-9a-f]+-\d+ \.wp-block-button__link:hover\)\{color: #aa0000;-webkit-text-fill-color: currentColor;\}/',
			$actual
		);
	}

	/**
	 * Tests that variation styles are unchanged when no block type sets a text clip.
	 *
	 * @covers ::gutenberg_render_block_style_variation_support_styles
	 */
	public function test_block_style_variation_without_block_type_text_clip_is_unchanged() {
		switch_theme( 'block-theme' );
		register_block_style(
			'core/paragraph',
			array(
				'name'       => 'no-clip',
				'style_data' => array(
					'color' => array(
						'text' => '#00aa00',
					),
				),
			)
		);

		try {
			$actual = $this->render_variation_styles_with_block_type_styles(
				'core/paragraph',
				'is-style-no-clip',
				array(
					'core/paragraph' => array(
						'background' => array(
							'gradient' => 'linear-gradient(90deg, #ff0000 0%, #0000ff 100%)',
						),
					),
				)
			);
		} finally {
			unregister_block_style( 'core/paragraph', 'no-clip' );
		}

		$this->assertMatchesRegularExpression( '/:root :where\(p\.is-style-no-clip--[0-9a-f]+-\d+\)\{color: #00aa00;\}/', $actual );
	}
}
