<?php

/**
 * Test the position block support.
 *
 * @package gutenberg
 */

class WP_Block_Supports_Position_Test extends WP_UnitTestCase {
	/**
	 * @var string|null
	 */
	private $test_block_name;

	/**
	 * Theme root directory.
	 *
	 * @var string
	 */
	private $theme_root;

	/**
	 * Original theme directory.
	 *
	 * @var string
	 */
	private $orig_theme_dir;

	public function set_up() {
		parent::set_up();
		$this->test_block_name = null;
		$this->theme_root      = realpath( __DIR__ . '/../data/themedir1' );
		$this->orig_theme_dir  = $GLOBALS['wp_theme_directories'];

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
		remove_filter( 'wp_theme_json_data_theme', array( $this, 'filter_enable_fixed_position' ) );
		WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
		WP_Style_Engine_CSS_Rules_Store_Gutenberg::remove_all_stores();
		unregister_block_type( $this->test_block_name );
		$this->test_block_name = null;
		parent::tear_down();
	}

	public function filter_set_theme_root() {
		return $this->theme_root;
	}

	/**
	 * Enables fixed positioning in the theme's settings.
	 *
	 * @param WP_Theme_JSON_Data_Gutenberg $theme_json Theme JSON data.
	 * @return WP_Theme_JSON_Data_Gutenberg Updated theme JSON data.
	 */
	public function filter_enable_fixed_position( $theme_json ) {
		return $theme_json->update_with(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'position' => array(
						'fixed' => true,
					),
				),
			)
		);
	}

	/**
	 * Tests that position block support works as expected.
	 *
	 * @covers ::gutenberg_render_position_support
	 *
	 * @dataProvider data_position_block_support
	 *
	 * @param string $theme_name            The theme to switch to.
	 * @param string $block_name            The test block name to register.
	 * @param mixed  $position_settings     The position block support settings.
	 * @param mixed  $style_attribute       The style attribute of the block.
	 * @param string $expected_wrapper      Expected markup for the block wrapper.
	 * @param string $expected_styles       Expected styles enqueued by the style engine.
	 * @param bool   $enable_fixed_position Whether to enable fixed positioning in the theme.
	 */
	public function test_position_block_support( $theme_name, $block_name, $position_settings, $style_attribute, $expected_wrapper, $expected_styles, $enable_fixed_position = false ) {
		switch_theme( $theme_name );

		if ( $enable_fixed_position ) {
			add_filter( 'wp_theme_json_data_theme', array( $this, 'filter_enable_fixed_position' ) );
			WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
		}

		$this->test_block_name = $block_name;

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
					'position' => $position_settings,
				),
			)
		);

		$block = array(
			'blockName' => 'test/position-rules-are-output',
			'attrs'     => array(
				'style' => $style_attribute,
			),
		);

		$actual = gutenberg_render_position_support( '<div>Content</div>', $block );

		$this->assertMatchesRegularExpression(
			$expected_wrapper,
			$actual,
			'Position block wrapper markup should be correct'
		);

		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertMatchesRegularExpression(
			$expected_styles,
			$actual_stylesheet,
			'Position style rules output should be correct'
		);
	}

	/**
	 * Data provider.
	 *
	 * @return array
	 */
	public function data_position_block_support() {
		$block         = preg_quote( '.wp-container-' ) . '\d+';
		$template_part = preg_quote( ':where(.wp-block-template-part):has(> .wp-container-' ) . '\d+' . preg_quote( ':where(:only-child))' );
		$sticky_top_0  = preg_quote( '{top:calc(0px + var(--wp-admin--admin-bar--position-offset, 0px));position:sticky;z-index:10;}' );
		$sticky_top_2  = preg_quote( '{top:calc(2rem + var(--wp-admin--admin-bar--position-offset, 0px));position:sticky;z-index:10;}' );
		$fixed_top_0   = preg_quote( '{top:calc(0px + var(--wp-admin--admin-bar--position-offset, 0px));position:fixed;z-index:10;}' );
		$sticky_bottom = preg_quote( '{top:auto;bottom:10px;position:sticky;z-index:10;}' );
		$mobile_query  = preg_quote( '@media (width <= 480px){' );
		$tablet_query  = preg_quote( '@media (480px < width <= 782px){' );
		$desktop_query = preg_quote( '@media (width > 782px){' );
		$end_media     = preg_quote( '}' );

		return array(
			'sticky position style is applied' => array(
				'theme_name'        => 'block-theme-child-with-fluid-typography',
				'block_name'        => 'test/position-rules-are-output',
				'position_settings' => true,
				'style_attribute'   => array(
					'position' => array(
						'type' => 'sticky',
						'top'  => '0px',
					),
				),
				'expected_wrapper'  => '/^<div class="wp-container-\d+ is-position-sticky">Content<\/div>$/',
				'expected_styles'   => '/^' . $block . $sticky_top_0 . $template_part . $sticky_top_0 . '$/',
			),
			'sticky position style is not applied if theme does not support it' => array(
				'theme_name'        => 'default',
				'block_name'        => 'test/position-rules-without-theme-support',
				'position_settings' => true,
				'style_attribute'   => array(
					'position' => array(
						'type' => 'sticky',
						'top'  => '0px',
					),
				),
				'expected_wrapper'  => '/^<div>Content<\/div>$/',
				'expected_styles'   => '/^$/',
			),
			'sticky position style is not applied if block does not support it' => array(
				'theme_name'        => 'block-theme-child-with-fluid-typography',
				'block_name'        => 'test/position-rules-without-block-support',
				'position_settings' => false,
				'style_attribute'   => array(
					'position' => array(
						'type' => 'sticky',
						'top'  => '0px',
					),
				),
				'expected_wrapper'  => '/^<div>Content<\/div>$/',
				'expected_styles'   => '/^$/',
			),
			'side values that are not strings or numbers are skipped' => array(
				'theme_name'        => 'block-theme-child-with-fluid-typography',
				'block_name'        => 'test/position-rules-are-output',
				'position_settings' => true,
				'style_attribute'   => array(
					'position' => array(
						'type' => 'sticky',
						'top'  => array( '0px' ),
					),
				),
				'expected_wrapper'  => '/^<div class="wp-container-\d+ is-position-sticky">Content<\/div>$/',
				'expected_styles'   => '/^' . $block . preg_quote( '{position:sticky;z-index:10;}' ) . $template_part . preg_quote( '{position:sticky;z-index:10;}' ) . '$/',
			),
			'sticky position style is not applied if type is not valid' => array(
				'theme_name'        => 'block-theme-child-with-fluid-typography',
				'block_name'        => 'test/position-rules-with-valid-type',
				'position_settings' => true,
				'style_attribute'   => array(
					'position' => array(
						'type' => 'illegal-type',
						'top'  => '0px',
					),
				),
				'expected_wrapper'  => '/^<div>Content<\/div>$/',
				'expected_styles'   => '/^$/',
			),
			'viewport position style is applied within a media query' => array(
				'theme_name'        => 'block-theme-child-with-fluid-typography',
				'block_name'        => 'test/position-rules-are-output',
				'position_settings' => true,
				'style_attribute'   => array(
					'@mobile' => array(
						'position' => array(
							'type' => 'sticky',
							'top'  => '0px',
						),
					),
				),
				'expected_wrapper'  => '/^<div class="wp-container-\d+ is-position-sticky">Content<\/div>$/',
				'expected_styles'   => '/^' . $mobile_query . $block . $sticky_top_0 . $end_media . $mobile_query . $template_part . $sticky_top_0 . $end_media . '$/',
			),
			'viewport position style inherits the default state position type' => array(
				'theme_name'        => 'block-theme-child-with-fluid-typography',
				'block_name'        => 'test/position-rules-are-output',
				'position_settings' => true,
				'style_attribute'   => array(
					'position' => array(
						'type' => 'sticky',
						'top'  => '0px',
					),
					'@tablet'  => array(
						'position' => array(
							'top' => '2rem',
						),
					),
				),
				'expected_wrapper'  => '/^<div class="wp-container-\d+ is-position-sticky">Content<\/div>$/',
				'expected_styles'   => '/^' . $block . $sticky_top_0 . $tablet_query . $block . $sticky_top_2 . $end_media . $mobile_query . $template_part . $sticky_top_0 . $end_media . $tablet_query . $template_part . $sticky_top_2 . $end_media . $desktop_query . $template_part . $sticky_top_0 . $end_media . '$/',
			),
			'viewport position style outputs an auto top without the admin bar offset' => array(
				'theme_name'        => 'block-theme-child-with-fluid-typography',
				'block_name'        => 'test/position-rules-are-output',
				'position_settings' => true,
				'style_attribute'   => array(
					'position' => array(
						'type' => 'sticky',
						'top'  => '0px',
					),
					'@mobile'  => array(
						'position' => array(
							'top'    => 'auto',
							'bottom' => '10px',
						),
					),
				),
				'expected_wrapper'  => '/^<div class="wp-container-\d+ is-position-sticky">Content<\/div>$/',
				'expected_styles'   => '/^' . $block . $sticky_top_0 . $mobile_query . $block . $sticky_bottom . $end_media . $mobile_query . $template_part . $sticky_bottom . $end_media . $tablet_query . $template_part . $sticky_top_0 . $end_media . $desktop_query . $template_part . $sticky_top_0 . $end_media . '$/',
			),
			'viewport position style is not applied if theme does not support it' => array(
				'theme_name'        => 'default',
				'block_name'        => 'test/position-rules-are-output',
				'position_settings' => true,
				'style_attribute'   => array(
					'@mobile' => array(
						'position' => array(
							'type' => 'sticky',
							'top'  => '0px',
						),
					),
				),
				'expected_wrapper'  => '/^<div>Content<\/div>$/',
				'expected_styles'   => '/^$/',
			),
			'viewport position style resets an inherited default state position' => array(
				'theme_name'        => 'block-theme-child-with-fluid-typography',
				'block_name'        => 'test/position-rules-are-output',
				'position_settings' => true,
				'style_attribute'   => array(
					'position' => array(
						'type' => 'sticky',
						'top'  => '0px',
					),
					'@mobile'  => array(
						'position' => array(
							'type' => '',
						),
					),
				),
				'expected_wrapper'  => '/^<div class="wp-container-\d+ is-position-sticky">Content<\/div>$/',
				'expected_styles'   => '/^' . $block . $sticky_top_0 . $mobile_query . $block . preg_quote( '{position:static;}' ) . $end_media . $tablet_query . $template_part . $sticky_top_0 . $end_media . $desktop_query . $template_part . $sticky_top_0 . $end_media . '$/',
			),
			'template part position style is not applied for a fixed position' => array(
				'theme_name'            => 'block-theme-child-with-fluid-typography',
				'block_name'            => 'test/position-rules-are-output',
				'position_settings'     => true,
				'style_attribute'       => array(
					'position' => array(
						'type' => 'fixed',
						'top'  => '0px',
					),
				),
				'expected_wrapper'      => '/^<div class="wp-container-\d+ is-position-fixed">Content<\/div>$/',
				'expected_styles'       => '/^' . $block . $fixed_top_0 . '$/',
				'enable_fixed_position' => true,
			),
			'template part position style is not applied where a viewport state is not sticky' => array(
				'theme_name'            => 'block-theme-child-with-fluid-typography',
				'block_name'            => 'test/position-rules-are-output',
				'position_settings'     => true,
				'style_attribute'       => array(
					'position' => array(
						'type' => 'sticky',
						'top'  => '0px',
					),
					'@tablet'  => array(
						'position' => array(
							'type' => 'fixed',
						),
					),
				),
				'expected_wrapper'      => '/^<div class="wp-container-\d+ is-position-sticky is-position-fixed">Content<\/div>$/',
				'expected_styles'       => '/^' . $block . $sticky_top_0 . $tablet_query . $block . $fixed_top_0 . $end_media . $mobile_query . $template_part . $sticky_top_0 . $end_media . $desktop_query . $template_part . $sticky_top_0 . $end_media . '$/',
				'enable_fixed_position' => true,
			),
		);
	}
}
