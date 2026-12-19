<?php

/**
 * Test WP_Theme_JSON_Resolver_Gutenberg class.
 *
 * @package gutenberg
 *
 * @since 5.8.0
 */

class WP_Theme_JSON_Resolver_Gutenberg_Test extends WP_UnitTestCase {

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
	 * WP_Theme_JSON_Resolver_Gutenberg::$merged property.
	 *
	 * @var ReflectionProperty
	 */
	private static $property_merged;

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

	/**
	 * @var array|null
	 */
	private $queries;

	public static function set_up_before_class() {
		parent::set_up_before_class();

		self::$administrator_id = self::factory()->user->create(
			array(
				'role'       => 'administrator',
				'user_email' => 'administrator@example.com',
			)
		);

		static::$property_blocks_cache = new ReflectionProperty( WP_Theme_JSON_Resolver_Gutenberg::class, 'blocks_cache' );
		if ( PHP_VERSION_ID < 80100 ) {
			static::$property_blocks_cache->setAccessible( true );
		}
		static::$property_blocks_cache_orig_value = static::$property_blocks_cache->getValue();

		static::$property_core = new ReflectionProperty( WP_Theme_JSON_Resolver_Gutenberg::class, 'core' );
		if ( PHP_VERSION_ID < 80100 ) {
			static::$property_core->setAccessible( true );
		}
		static::$property_core_orig_value = static::$property_core->getValue();

		static::$property_merged = new ReflectionProperty( WP_Theme_JSON_Resolver_Gutenberg::class, 'merged' );
		if ( PHP_VERSION_ID < 80100 ) {
			static::$property_merged->setAccessible( true );
		}
	}

	public static function tear_down_after_class() {
		static::$property_blocks_cache->setValue( null, static::$property_blocks_cache_orig_value );
		static::$property_core->setValue( null, static::$property_core_orig_value );
		parent::tear_down_after_class();
	}

	public function set_up() {
		parent::set_up();
		$this->theme_root = realpath( __DIR__ . '/data/themedir1' );

		$this->orig_theme_dir = $GLOBALS['wp_theme_directories'];

		// /themes is necessary as theme.php functions assume /themes is the root if there is only one root.
		$GLOBALS['wp_theme_directories'] = array( WP_CONTENT_DIR . '/themes', $this->theme_root );

		add_filter( 'theme_root', array( $this, 'filter_set_theme_root' ) );
		add_filter( 'stylesheet_root', array( $this, 'filter_set_theme_root' ) );
		add_filter( 'template_root', array( $this, 'filter_set_theme_root' ) );
		$this->queries = array();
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

	public function filter_set_locale_to_polish() {
		return 'pl_PL';
	}

	public function test_translations_are_applied() {
		add_filter( 'locale', array( $this, 'filter_set_locale_to_polish' ) );
		load_textdomain( 'block-theme', realpath( __DIR__ . '/data/languages/themes/block-theme-pl_PL.mo' ) );

		switch_theme( 'block-theme' );
		$theme_data       = WP_Theme_JSON_Resolver_Gutenberg::get_theme_data();
		$style_variations = WP_Theme_JSON_Resolver_Gutenberg::get_style_variations();

		unload_textdomain( 'block-theme' );
		remove_filter( 'locale', array( $this, 'filter_set_locale_to_polish' ) );

		$this->assertSame( 'block-theme', wp_get_theme()->get( 'TextDomain' ) );
		$this->assertSame( 'Motyw blokowy', $theme_data->get_data()['title'] );
		$this->assertSame(
			array(
				'color'      => array(
					'custom'         => false,
					'customGradient' => false,
					'palette'        => array(
						'theme' => array(
							array(
								'slug'  => 'light',
								'name'  => 'Jasny',
								'color' => '#f5f7f9',
							),
							array(
								'slug'  => 'dark',
								'name'  => 'Ciemny',
								'color' => '#000',
							),
						),
					),
					'gradients'      => array(
						'theme' => array(
							array(
								'name'     => 'Custom gradient',
								'gradient' => 'linear-gradient(135deg,rgba(0,0,0) 0%,rgb(0,0,0) 100%)',
								'slug'     => 'custom-gradient',
							),
						),
					),
					'duotone'        => array(
						'theme' => array(
							array(
								'colors' => array( '#333333', '#aaaaaa' ),
								'slug'   => 'custom-duotone',
								'name'   => 'Custom Duotone',
							),
						),
					),
				),
				'typography' => array(
					'customFontSize' => false,
					'lineHeight'     => true,
					'fontSizes'      => array(
						'theme' => array(
							array(
								'name' => 'Custom',
								'slug' => 'custom',
								'size' => '100px',
							),
						),
					),
				),
				'spacing'    => array(
					'units'    => array( 'rem' ),
					'padding'  => true,
					'blockGap' => true,
				),
				'shadow'     => array(
					'presets' => array(
						'theme' => array(
							array(
								'name'   => 'Natural',
								'slug'   => 'natural',
								'shadow' => '2px 2px 3px #000',
							),
							array(
								'name'   => 'Test',
								'slug'   => 'test',
								'shadow' => '2px 2px 3px #000',
							),
						),
					),
				),
				'blocks'     => array(
					'core/paragraph' => array(
						'color' => array(
							'palette' => array(
								'theme' => array(
									array(
										'slug'  => 'light',
										'name'  => 'Jasny',
										'color' => '#f5f7f9',
									),
								),
							),
						),
					),
				),
			),
			$theme_data->get_settings()
		);

		$custom_templates = $theme_data->get_custom_templates();
		$this->assertArrayHasKey( 'page-home', $custom_templates );
		$this->assertSame(
			array(
				'title'     => 'Szablon strony głównej',
				'postTypes' => array( 'page' ),
			),
			$custom_templates['page-home']
		);

		$this->assertSameSets(
			array(
				'small-header' => array(
					'title' => 'Mały nagłówek',
					'area'  => 'header',
				),
			),
			$theme_data->get_template_parts()
		);

		$this->assertSame(
			'Wariant motywu blokowego',
			$style_variations[2]['title']
		);
	}

	private function get_registered_block_names( $hard_reset = false ) {
		static $expected_block_names;

		if ( ! $hard_reset && ! empty( $expected_block_names ) ) {
			return $expected_block_names;
		}

		$expected_block_names = array();
		$resolver             = WP_Block_Type_Registry::get_instance();
		$blocks               = $resolver->get_all_registered();
		foreach ( array_keys( $blocks ) as $block_name ) {
			$expected_block_names[ $block_name ] = true;
		}

		return $expected_block_names;
	}

	/**
	 * Tests when WP_Theme_JSON_Resolver_Gutenberg::$blocks_cache is empty or
	 * does not match the all registered blocks.
	 *
	 * Though this is a non-public method, it is vital to other functionality.
	 * Therefore, tests are provided to validate it functions as expected.
	 *
	 * @dataProvider data_has_same_registered_blocks_when_all_blocks_not_cached
	 *
	 * @param string $origin The origin to test.
	 */
	public function test_has_same_registered_blocks_when_all_blocks_not_cached( $origin, array $cache = array() ) {
		$has_same_registered_blocks = new ReflectionMethod( WP_Theme_JSON_Resolver_Gutenberg::class, 'has_same_registered_blocks' );
		if ( PHP_VERSION_ID < 80100 ) {
			$has_same_registered_blocks->setAccessible( true );
		}
		$expected_cache = $this->get_registered_block_names();

		// Set up the blocks cache for the origin.
		$blocks_cache            = static::$property_blocks_cache->getValue();
		$blocks_cache[ $origin ] = $cache;
		static::$property_blocks_cache->setValue( null, $blocks_cache );

		$this->assertFalse( $has_same_registered_blocks->invoke( null, $origin ), 'WP_Theme_JSON_Resolver_Gutenberg::has_same_registered_blocks() should return false when same blocks are not cached' );
		$blocks_cache = static::$property_blocks_cache->getValue();
		$this->assertSameSets( $expected_cache, $blocks_cache[ $origin ], 'WP_Theme_JSON_Resolver_Gutenberg::$blocks_cache should contain all expected block names for the given origin' );
	}

	/**
	 * Data provider.
	 *
	 * @return array
	 */
	public function data_has_same_registered_blocks_when_all_blocks_not_cached() {
		return array(
			'origin: core; cache: empty'       => array(
				'origin' => 'core',
			),
			'origin: blocks; cache: empty'     => array(
				'origin' => 'blocks',
			),
			'origin: theme; cache: empty'      => array(
				'origin' => 'theme',
			),
			'origin: user; cache: empty'       => array(
				'origin' => 'user',
			),
			'origin: core; cache: not empty'   => array(
				'origin' => 'core',
				'cache'  => array(
					'core/block' => true,
				),
			),
			'origin: blocks; cache: not empty' => array(
				'origin' => 'blocks',
				'cache'  => array(
					'core/block'    => true,
					'core/comments' => true,
				),
			),
			'origin: theme; cache: not empty'  => array(
				'origin' => 'theme',
				'cache'  => array(
					'core/cover' => true,
				),
			),
			'origin: user; cache: not empty'   => array(
				'origin' => 'user',
				'cache'  => array(
					'core/gallery' => true,
				),
			),
		);
	}

	/**
	 * Tests when WP_Theme_JSON_Resolver_Gutenberg::$blocks_cache is empty or
	 * does not match the all registered blocks.
	 *
	 * Though this is a non-public method, it is vital to other functionality.
	 * Therefore, tests are provided to validate it functions as expected.
	 *
	 * @dataProvider data_has_same_registered_blocks_when_all_blocks_are_cached
	 *
	 * @param string $origin The origin to test.
	 */
	public function test_has_same_registered_blocks_when_all_blocks_are_cached( $origin ) {
		$has_same_registered_blocks = new ReflectionMethod( WP_Theme_JSON_Resolver_Gutenberg::class, 'has_same_registered_blocks' );
		if ( PHP_VERSION_ID < 80100 ) {
			$has_same_registered_blocks->setAccessible( true );
		}
		$expected_cache = $this->get_registered_block_names();

		// Set up the cache with all registered blocks.
		$blocks_cache            = static::$property_blocks_cache->getValue();
		$blocks_cache[ $origin ] = $this->get_registered_block_names();
		static::$property_blocks_cache->setValue( null, $blocks_cache );

		$this->assertTrue( $has_same_registered_blocks->invoke( null, $origin ), 'WP_Theme_JSON_Resolver_Gutenberg::has_same_registered_blocks() should return true when using the cache' );
		$this->assertSameSets( $expected_cache, $blocks_cache[ $origin ], 'WP_Theme_JSON_Resolver_Gutenberg::$blocks_cache should contain all expected block names for the given origin' );
	}

	/**
	 * Data provider.
	 *
	 * @return array
	 */
	public function data_has_same_registered_blocks_when_all_blocks_are_cached() {
		return array(
			'core'   => array( 'core' ),
			'blocks' => array( 'blocks' ),
			'theme'  => array( 'theme' ),
			'user'   => array( 'user' ),
		);
	}

	/**
	 * @dataProvider data_get_core_data
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::get_core_data
	 */
	public function test_get_core_data( $should_fire_filter, $core_is_cached, $blocks_are_cached ) {
		_gutenberg_clean_theme_json_caches();

		// If should cache core, then fire the method to cache it before running the tests.
		if ( $core_is_cached ) {
			WP_Theme_JSON_Resolver_Gutenberg::get_core_data();
		}

		// If should cache registered blocks, then set them up before running the tests.
		if ( $blocks_are_cached ) {
			$blocks_cache         = static::$property_blocks_cache->getValue();
			$blocks_cache['core'] = $this->get_registered_block_names();
			static::$property_blocks_cache->setValue( null, $blocks_cache );
		}

		$expected_filter_count = did_filter( 'wp_theme_json_data_default' );
		$actual                = WP_Theme_JSON_Resolver_Gutenberg::get_core_data();
		if ( $should_fire_filter ) {
			++$expected_filter_count;
		}

		$this->assertSame( $expected_filter_count, did_filter( 'wp_theme_json_data_default' ), 'The filter "wp_theme_json_data_default" should fire the given number of times' );
		$this->assertInstanceOf( WP_Theme_JSON_Gutenberg::class, $actual, 'WP_Theme_JSON_Resolver_Gutenberg::get_core_data() should return instance of WP_Theme_JSON_Gutenberg' );
		$this->assertSame( static::$property_core->getValue(), $actual, 'WP_Theme_JSON_Resolver_Gutenberg::$core property should be the same object as returned from WP_Theme_JSON_Resolver_Gutenberg::get_core_data()' );
	}

	/**
	 * Data provider.
	 *
	 * @return array
	 */
	public function data_get_core_data() {
		return array(
			'When both caches are empty'     => array(
				'should_fire_filter' => true,
				'core_is_cached'     => false,
				'blocks_are_cached'  => false,
			),
			'When the blocks_cache is not empty and matches' => array(
				'should_fire_filter' => true,
				'core_is_cached'     => false,
				'blocks_are_cached'  => true,
			),
			'When blocks_cache is empty but core cache is not' => array(
				'should_fire_filter' => true,
				'core_is_cached'     => true,
				'blocks_are_cached'  => false,
			),
			'When both caches are not empty' => array(
				'should_fire_filter' => true,
				'core_is_cached'     => true,
				'blocks_are_cached'  => false,
			),
		);
	}

	/**
	 * @covers ::add_theme_support
	 */
	public function test_add_theme_supports_are_loaded_for_themes_without_theme_json() {
		switch_theme( 'default' );
		$color_palette = array(
			array(
				'name'  => 'Primary',
				'slug'  => 'primary',
				'color' => '#F00',
			),
			array(
				'name'  => 'Secondary',
				'slug'  => 'secondary',
				'color' => '#0F0',
			),
			array(
				'name'  => 'Tertiary',
				'slug'  => 'tertiary',
				'color' => '#00F',
			),
		);
		add_theme_support( 'editor-color-palette', $color_palette );
		add_theme_support( 'custom-line-height' );
		add_theme_support( 'appearance-tools' );

		$settings = WP_Theme_JSON_Resolver_Gutenberg::get_theme_data()->get_settings();

		remove_theme_support( 'custom-line-height' );
		remove_theme_support( 'editor-color-palette' );
		remove_theme_support( 'appearance-tools' );

		$this->assertFalse( wp_theme_has_theme_json() );
		$this->assertTrue( $settings['typography']['lineHeight'] );
		$this->assertSame( $color_palette, $settings['color']['palette']['theme'] );
		$this->assertTrue( $settings['border']['color'], 'Support for "appearance-tools" was not added.' );
	}

	/**
	 * Tests that classic themes still get core default settings such as color palette and duotone.
	 */
	public function test_core_default_settings_are_loaded_for_themes_without_theme_json() {
		switch_theme( 'default' );

		$settings = WP_Theme_JSON_Resolver_Gutenberg::get_merged_data( 'theme' )->get_settings();

		$this->assertFalse( wp_theme_has_theme_json() );
		$this->assertTrue( $settings['color']['defaultPalette'] );
		$this->assertTrue( $settings['color']['defaultDuotone'] );
		$this->assertTrue( $settings['color']['defaultGradients'] );
	}

	public function test_merges_child_theme_json_into_parent_theme_json() {
		switch_theme( 'block-theme-child' );

		$actual_settings   = WP_Theme_JSON_Resolver_Gutenberg::get_theme_data()->get_settings();
		$expected_settings = array(
			'color'      => array(
				'custom'         => false,
				'customGradient' => false,
				'duotone'        => array(
					'theme' => array(
						array(
							'colors' => array( '#333333', '#aaaaaa' ),
							'name'   => 'Custom Duotone',
							'slug'   => 'custom-duotone',
						),
					),
				),
				'gradients'      => array(
					'theme' => array(
						array(
							'name'     => 'Custom gradient',
							'gradient' => 'linear-gradient(135deg,rgba(0,0,0) 0%,rgb(0,0,0) 100%)',
							'slug'     => 'custom-gradient',
						),
					),
				),
				'palette'        => array(
					'theme' => array(
						array(
							'slug'  => 'light',
							'name'  => 'Light',
							'color' => '#f3f4f6',
						),
						array(
							'slug'  => 'primary',
							'name'  => 'Primary',
							'color' => '#3858e9',
						),
						array(
							'slug'  => 'dark',
							'name'  => 'Dark',
							'color' => '#111827',
						),
					),
				),
				'link'           => true,
			),
			'typography' => array(
				'customFontSize' => false,
				'lineHeight'     => true,
				'fontSizes'      => array(
					'theme' => array(
						array(
							'name' => 'Custom',
							'slug' => 'custom',
							'size' => '100px',
						),
					),
				),
			),
			'shadow'     => array(
				'presets' => array(
					'theme' => array(
						array(
							'name'   => 'Natural',
							'slug'   => 'natural',
							'shadow' => '2px 2px 3px #000',
						),
						array(
							'name'   => 'Test',
							'slug'   => 'test',
							'shadow' => '2px 2px 3px #000',
						),
					),
				),
			),
			'spacing'    => array(
				'blockGap' => true,
				'units'    => array( 'rem' ),
				'padding'  => true,
			),
			'blocks'     => array(
				'core/paragraph'  => array(
					'color' => array(
						'palette' => array(
							'theme' => array(
								array(
									'slug'  => 'light',
									'name'  => 'Light',
									'color' => '#f5f7f9',
								),
							),
						),
					),
				),
				'core/post-title' => array(
					'color' => array(
						'palette' => array(
							'theme' => array(
								array(
									'slug'  => 'light',
									'name'  => 'Light',
									'color' => '#f3f4f6',
								),
							),
						),
					),
				),
			),
		);
		wp_recursive_ksort( $actual_settings );
		wp_recursive_ksort( $expected_settings );

		// Should merge settings.
		$this->assertSame(
			$expected_settings,
			$actual_settings
		);

		$this->assertSame(
			array(
				'page-home'                   => array(
					'title'     => 'Homepage',
					'postTypes' => array( 'page' ),
				),
				'custom-single-post-template' => array(
					'title'     => 'Custom Single Post template',
					'postTypes' => array( 'post' ),
				),
			),
			WP_Theme_JSON_Resolver_Gutenberg::get_theme_data()->get_custom_templates()
		);
	}

	/**
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles
	 */
	public function test_get_user_data_from_wp_global_styles_does_not_use_uncached_queries() {
		// Switch to a theme that does have support.
		switch_theme( 'block-theme' );
		wp_set_current_user( self::$administrator_id );
		$theme = wp_get_theme();
		WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles( $theme );
		$global_styles_query_count = 0;
		add_filter(
			'query',
			static function ( $query ) use ( &$global_styles_query_count ) {
				if ( preg_match( '#post_type = \'wp_global_styles\'#', $query ) ) {
					$global_styles_query_count++;
				}
				return $query;
			}
		);
		for ( $i = 0; $i < 3; $i++ ) {
			WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles( $theme );
			_gutenberg_clean_theme_json_caches();
		}
		$this->assertSame( 0, $global_styles_query_count, 'Unexpected SQL queries detected for the wp_global_style post type prior to creation.' );

		$user_cpt = WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles( $theme );
		$this->assertEmpty( $user_cpt, 'User CPT is expected to be empty.' );

		$user_cpt = WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles( $theme, true );
		$this->assertNotEmpty( $user_cpt, 'User CPT is expected not to be empty.' );

		$global_styles_query_count = 0;
		for ( $i = 0; $i < 3; $i++ ) {
			$new_user_cpt = WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles( $theme );
			_gutenberg_clean_theme_json_caches();
			$this->assertSameSets( $user_cpt, $new_user_cpt, "User CPTs do not match on run {$i}." );
		}
		$this->assertSame( 1, $global_styles_query_count, 'Unexpected SQL queries detected for the wp_global_style post type after creation.' );
	}

	/**
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles
	 */
	public function test_get_user_data_from_wp_global_styles_does_not_use_uncached_queries_for_logged_out_users() {
		// Switch to a theme that does have support.
		switch_theme( 'block-theme' );
		$theme = wp_get_theme();
		WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles( $theme );
		$query_count = get_num_queries();
		for ( $i = 0; $i < 3; $i++ ) {
			WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles( $theme );
			_gutenberg_clean_theme_json_caches();
		}
		$query_count = get_num_queries() - $query_count;
		$this->assertSame( 0, $query_count, 'Unexpected SQL queries detected for the wp_global_style post type prior to creation.' );

		$user_cpt = WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles( $theme );
		$this->assertEmpty( $user_cpt, 'User CPT is expected to be empty.' );
	}

	/**
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles
	 */
	public function test_get_user_data_from_wp_global_styles_runs_for_classic_themes() {
		// The 'default' theme does not support theme.json (classic theme).
		switch_theme( 'default' );
		wp_set_current_user( self::$administrator_id );
		$theme = wp_get_theme();

		// Classic themes should now be able to access user global styles data.
		// When should_create_post is true, it should create a post.
		$user_cpt = WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles( $theme, true );
		$this->assertIsArray( $user_cpt, 'User CPT should be an array for classic themes.' );
		$this->assertArrayHasKey( 'ID', $user_cpt, 'User CPT should have an ID for classic themes.' );

		// Clean up the created post.
		if ( isset( $user_cpt['ID'] ) ) {
			wp_delete_post( $user_cpt['ID'], true );
		}
	}

	/**
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles
	 */
	public function test_get_user_data_from_wp_global_styles_does_exist() {
		// Switch to a theme that does have support.
		switch_theme( 'block-theme' );
		$theme = wp_get_theme();
		$post1 = WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles( $theme, true );
		$this->assertIsArray( $post1 );
		$this->assertArrayHasKey( 'ID', $post1 );
		wp_delete_post( $post1['ID'], true );
		$post2 = WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles( $theme, true );
		$this->assertIsArray( $post2 );
		$this->assertArrayHasKey( 'ID', $post2 );
	}

	/**
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles
	 */
	public function test_get_user_data_from_wp_global_styles_create_post() {
		// Switch to a theme that does have support.
		switch_theme( 'block-theme' );
		$theme = wp_get_theme( 'testing' );
		$post1 = WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles( $theme );
		$this->assertIsArray( $post1 );
		$this->assertSameSets( array(), $post1 );
		$post2 = WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles( $theme );
		$this->assertIsArray( $post2 );
		$this->assertSameSets( array(), $post2 );
		$post3 = WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles( $theme, true );
		$this->assertIsArray( $post3 );
		$this->assertArrayHasKey( 'ID', $post3 );
	}

	/**
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles
	 */
	public function test_get_user_data_from_wp_global_styles_filter_state() {
		// Switch to a theme that does have support.
		switch_theme( 'block-theme' );
		$theme = wp_get_theme( 'foo' );
		$post1 = WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles( $theme, true, array( 'publish' ) );
		$this->assertIsArray( $post1 );
		$this->assertArrayHasKey( 'ID', $post1 );
		$post2 = WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles( $theme, false, array( 'draft' ) );
		$this->assertIsArray( $post2 );
		$this->assertSameSets( array(), $post2 );
	}

	/**
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::get_theme_data
	 */
	public function test_get_theme_data_theme_supports_overrides_theme_json() {
		switch_theme( 'default' );

		// Test that get_theme_data() returns a WP_Theme_JSON_Gutenberg object.
		$theme_json_resolver = new WP_Theme_JSON_Resolver_Gutenberg();
		$theme_json_resolver->get_merged_data();
		$theme_data = $theme_json_resolver->get_theme_data();
		$this->assertInstanceOf( 'WP_Theme_JSON_Gutenberg', $theme_data, 'Theme data should be an instance of WP_Theme_JSON_Gutenberg.' );

		// Test that wp_theme_json_data_theme filter has been called.
		$this->assertGreaterThan( 0, did_filter( 'wp_theme_json_data_default' ), 'The filter "wp_theme_json_data_default" should fire.' );

		// Test that data from theme.json is backfilled from existing theme supports.
		$previous_settings    = $theme_data->get_settings();
		$previous_line_height = $previous_settings['typography']['lineHeight'];
		$this->assertFalse( $previous_line_height, 'lineHeight setting from theme.json should be false.' );

		add_theme_support( 'custom-line-height' );
		$current_settings = $theme_json_resolver->get_theme_data()->get_settings();
		$line_height      = $current_settings['typography']['lineHeight'];
		$this->assertTrue( $line_height, 'lineHeight setting after add_theme_support() should be true.' );
		remove_theme_support( 'custom-line-height' );
	}

	/**
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::get_theme_data
	 */
	public function test_get_theme_data_does_not_parse_theme_json_if_not_present() {
		// The 'default' theme does not support theme.json.
		switch_theme( 'default' );

		$theme_json_resolver = new WP_Theme_JSON_Resolver_Gutenberg();

		// Force-unset $i18n_schema property to "unload" translation schema.
		$property = new ReflectionProperty( $theme_json_resolver, 'i18n_schema' );
		if ( PHP_VERSION_ID < 80100 ) {
			$property->setAccessible( true );
		}
		$property->setValue( null, null );

		// A completely empty theme.json data set still has the 'version' key when parsed.
		$empty_theme_json = array( 'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA );

		// Call using 'with_supports' set to false, so that the method only considers theme.json.
		$theme_data = $theme_json_resolver->get_theme_data( array(), array( 'with_supports' => false ) );
		$this->assertInstanceOf( 'WP_Theme_JSON_Gutenberg', $theme_data, 'Theme data should be an instance of WP_Theme_JSON_Gutenberg.' );
		$this->assertSame( $empty_theme_json, $theme_data->get_raw_data(), 'Theme data should be empty without theme support.' );
		$this->assertNull( $property->getValue(), 'Theme i18n schema should not have been loaded without theme support.' );
	}

	/**
	 * Tests that get_merged_data returns the data merged up to the proper origin.
	 *
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::get_merged_data
	 *
	 * @dataProvider data_get_merged_data_returns_origin
	 *
	 * @param string $origin             What origin to get data from.
	 * @param bool   $core_palette       Whether the core palette is present.
	 * @param string $core_palette_text  Message.
	 * @param string $block_styles       Whether the block styles are present.
	 * @param string $block_styles_text  Message.
	 * @param bool   $theme_palette      Whether the theme palette is present.
	 * @param string $theme_palette_text Message.
	 * @param bool   $user_palette       Whether the user palette is present.
	 * @param string $user_palette_text  Message.
	 */
	public function test_get_merged_data_returns_origin( $origin, $core_palette, $core_palette_text, $block_styles, $block_styles_text, $theme_palette, $theme_palette_text, $user_palette, $user_palette_text ) {
		// Make sure there is data from the blocks origin.
		register_block_type(
			'my/block-with-styles',
			array(
				'api_version' => 3,
				'attributes'  => array(
					'borderColor' => array(
						'type' => 'string',
					),
					'style'       => array(
						'type' => 'object',
					),
				),
				'supports'    => array(
					'__experimentalStyle' => array(
						'typography' => array(
							'fontSize' => '42rem',
						),
					),
				),
			)
		);

		// Make sure there is data from the theme origin.
		switch_theme( 'block-theme' );

		// Make sure there is data from the user origin.
		wp_set_current_user( self::$administrator_id );
		$user_cpt = WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles( wp_get_theme(), true );
		$config   = json_decode( $user_cpt['post_content'], true );
		$config['settings']['color']['palette']['custom'] = array(
			array(
				'color' => 'hotpink',
				'name'  => 'My color',
				'slug'  => 'my-color',
			),
		);
		$user_cpt['post_content']                         = wp_json_encode( $config );
		wp_update_post( $user_cpt, true, false );

		$theme_json = WP_Theme_JSON_Resolver_Gutenberg::get_merged_data( $origin );
		$settings   = $theme_json->get_settings();
		$styles     = $theme_json->get_styles_block_nodes();
		$styles     = array_filter(
			$styles,
			static function ( $element ) {
				return isset( $element['name'] ) && 'my/block-with-styles' === $element['name'];
			}
		);
		unregister_block_type( 'my/block-with-styles' );

		$this->assertSame( $core_palette, isset( $settings['color']['palette']['default'] ), $core_palette_text );
		$this->assertSame( $block_styles, count( $styles ) === 1, $block_styles_text );
		$this->assertSame( $theme_palette, isset( $settings['color']['palette']['theme'] ), $theme_palette_text );
		$this->assertSame( $user_palette, isset( $settings['color']['palette']['custom'] ), $user_palette_text );
	}

	/**
	 * Tests that get_merged_data returns the data merged up to the proper origin
	 * and that the core values have the proper data.
	 *
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::get_merged_data
	 */
	public function test_get_merged_data_returns_origin_proper() {
		// Make sure the theme has a theme.json
		// though it doesn't have any data for styles.spacing.padding.
		switch_theme( 'block-theme' );

		// Make sure the user defined some data for styles.spacing.padding.
		wp_set_current_user( self::$administrator_id );
		$user_cpt                               = WP_Theme_JSON_Resolver_Gutenberg::get_user_data_from_wp_global_styles( wp_get_theme(), true );
		$config                                 = json_decode( $user_cpt['post_content'], true );
		$config['styles']['spacing']['padding'] = array(
			'top'    => '23px',
			'left'   => '23px',
			'bottom' => '23px',
			'right'  => '23px',
		);
		$user_cpt['post_content']               = wp_json_encode( $config );
		wp_update_post( $user_cpt, true, false );

		// Query data from the user origin and then for the theme origin.
		$theme_json_user  = WP_Theme_JSON_Resolver_Gutenberg::get_merged_data( 'custom' );
		$padding_user     = $theme_json_user->get_raw_data()['styles']['spacing']['padding'];
		$theme_json_theme = WP_Theme_JSON_Resolver_Gutenberg::get_merged_data( 'theme' );
		$padding_theme    = $theme_json_theme->get_raw_data()['styles']['spacing']['padding'];

		$this->assertSame( '23px', $padding_user['top'] );
		$this->assertSame( '23px', $padding_user['right'] );
		$this->assertSame( '23px', $padding_user['bottom'] );
		$this->assertSame( '23px', $padding_user['left'] );
		$this->assertSame( '0px', $padding_theme['top'] );
		$this->assertSame( '0px', $padding_theme['right'] );
		$this->assertSame( '0px', $padding_theme['bottom'] );
		$this->assertSame( '0px', $padding_theme['left'] );
	}

	/**
	 * Data provider for test_get_merged_data_returns_origin.
	 *
	 * @return array[]
	 */
	public function data_get_merged_data_returns_origin() {
		return array(
			'origin_default' => array(
				'origin'             => 'default',
				'core_palette'       => true,
				'core_palette_text'  => 'Core palette must be present',
				'block_styles'       => false,
				'block_styles_text'  => 'Block styles should not be present',
				'theme_palette'      => false,
				'theme_palette_text' => 'Theme palette should not be present',
				'user_palette'       => false,
				'user_palette_text'  => 'User palette should not be present',
			),
			'origin_blocks'  => array(
				'origin'             => 'blocks',
				'core_palette'       => true,
				'core_palette_text'  => 'Core palette must be present',
				'block_styles'       => true,
				'block_styles_text'  => 'Block styles must be present',
				'theme_palette'      => false,
				'theme_palette_text' => 'Theme palette should not be present',
				'user_palette'       => false,
				'user_palette_text'  => 'User palette should not be present',
			),
			'origin_theme'   => array(
				'origin'             => 'theme',
				'core_palette'       => true,
				'core_palette_text'  => 'Core palette must be present',
				'block_styles'       => true,
				'block_styles_text'  => 'Block styles must be present',
				'theme_palette'      => true,
				'theme_palette_text' => 'Theme palette must be present',
				'user_palette'       => false,
				'user_palette_text'  => 'User palette should not be present',
			),
			'origin_custom'  => array(
				'origin'             => 'custom',
				'core_palette'       => true,
				'core_palette_text'  => 'Core palette must be present',
				'block_styles'       => true,
				'block_styles_text'  => 'Block styles must be present',
				'theme_palette'      => true,
				'theme_palette_text' => 'Theme palette must be present',
				'user_palette'       => true,
				'user_palette_text'  => 'User palette must be present',
			),
		);
	}

	/**
	 * Tests that `get_style_variations` returns all the appropriate variations,
	 * including parent variations if the theme is a child, and that the child
	 * variation overwrites the parent variation of the same name.
	 *
	 * Note: This covers both theme and block style variations.
	 *
	 * @covers WP_Theme_JSON_Resolver::get_style_variations
	 *
	 * @dataProvider data_get_style_variations
	 *
	 * @since 6.6.0 Added tests for block style variations.
	 *
	 * @param string $theme               Name of the theme to use.
	 * @param string $scope               Scope to filter variations by e.g. theme vs block.
	 * @param array  $expected_variations Collection of expected variations.
	 */
	public function test_get_style_variations( $theme, $scope, $expected_variations ) {
		switch_theme( $theme );
		wp_set_current_user( self::$administrator_id );

		$actual_variations = WP_Theme_JSON_Resolver_Gutenberg::get_style_variations( $scope );

		wp_recursive_ksort( $actual_variations );
		wp_recursive_ksort( $expected_variations );

		$this->assertSame( $expected_variations, $actual_variations );
	}

	/**
	 * Data provider for test_get_style_variations
	 *
	 * @since 6.6.0 Added data provider for testing theme and block style variations.
	 *
	 * @return array
	 */
	public function data_get_style_variations() {
		return array(
			'theme_style_variations' => array(
				'theme'               => 'block-theme-child',
				'scope'               => 'theme',
				'expected_variations' => array(
					array(
						'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
						'title'    => 'variation-a',
						'settings' => array(
							'blocks' => array(
								'core/paragraph' => array(
									'color' => array(
										'palette' => array(
											'theme' => array(
												array(
													'slug' => 'dark',
													'name' => 'Dark',
													'color' => '#010101',
												),
											),
										),
									),
								),
							),
						),
					),
					array(
						'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
						'title'    => 'variation-b',
						'settings' => array(
							'blocks' => array(
								'core/post-title' => array(
									'color' => array(
										'palette' => array(
											'theme' => array(
												array(
													'slug' => 'dark',
													'name' => 'Dark',
													'color' => '#010101',
												),
											),
										),
									),
								),
							),
						),
					),
					array(
						'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
						'title'    => 'Block theme variation',
						'settings' => array(
							'color' => array(
								'palette' => array(
									'theme' => array(
										array(
											'slug'  => 'foreground',
											'name'  => 'Foreground',
											'color' => '#3F67C6',
										),
									),
								),
							),
						),
						'styles'   => array(
							'blocks' => array(
								'core/post-title' => array(
									'typography' => array(
										'fontWeight' => '700',
									),
								),
							),
						),
					),
				),
			),
			'block_style_variations' => array(
				'theme'               => 'block-theme-child-with-block-style-variations',
				'scope'               => 'block',
				'expected_variations' => array(
					array(
						'blockTypes' => array( 'core/group', 'core/columns', 'core/media-text' ),
						'version'    => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
						'title'      => 'block-style-variation-a',
						'styles'     => array(
							'color' => array(
								'background' => 'darkcyan',
								'text'       => 'aliceblue',
							),
						),
					),
					array(
						'blockTypes' => array( 'core/group', 'core/columns' ),
						'version'    => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
						'title'      => 'block-style-variation-b',
						'styles'     => array(
							'color' => array(
								'background' => 'midnightblue',
								'text'       => 'lightblue',
							),
						),
					),
					array(
						'blockTypes' => array( 'core/navigation-link' ),
						'version'    => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
						'slug'       => 'pseudo-variation',
						'title'      => 'Pseudo Variation',
						'styles'     => array(
							'color'   => array(
								'text' => 'red',
							),
							':hover'  => array(
								'color' => array(
									'text' => 'blue',
								),
							),
							'@tablet' => array(
								'color'  => array(
									'text' => 'green',
								),
								':hover' => array(
									'color' => array(
										'text' => 'purple',
									),
								),
							),
						),
					),
					array(
						'blockTypes' => array( 'core/preformatted' ),
						'version'    => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
						'slug'       => 'responsive-variation',
						'title'      => 'Responsive Variation',
						'styles'     => array(
							'typography' => array(
								'fontSize' => '40px',
							),
							'@tablet'    => array(
								'typography' => array(
									'fontSize' => '28px',
								),
							),
							'@mobile'    => array(
								'typography' => array(
									'fontSize' => '16px',
								),
							),
						),
					),
					array(
						'blockTypes' => array( 'core/group', 'core/columns' ),
						'version'    => 3,
						'slug'       => 'WithSlug',
						'title'      => 'With Slug',
						'styles'     => array(
							'color' => array(
								'background' => 'aliceblue',
								'text'       => 'midnightblue',
							),
						),
					),
				),
			),
		);
	}

	public function test_theme_shadow_presets_do_not_override_default_shadow_presets() {
		switch_theme( 'block-theme' );

		$theme_json_resolver = new WP_Theme_JSON_Resolver_Gutenberg();
		$theme_json          = $theme_json_resolver->get_merged_data();
		$actual_settings     = $theme_json->get_settings()['shadow']['presets'];

		$expected_settings = array(
			'default' => array(
				array(
					'name'   => 'Natural',
					'shadow' => '6px 6px 9px rgba(0, 0, 0, 0.2)',
					'slug'   => 'natural',
				),
				array(
					'name'   => 'Deep',
					'shadow' => '12px 12px 50px rgba(0, 0, 0, 0.4)',
					'slug'   => 'deep',
				),
				array(
					'name'   => 'Sharp',
					'shadow' => '6px 6px 0px rgba(0, 0, 0, 0.2)',
					'slug'   => 'sharp',
				),
				array(
					'name'   => 'Outlined',
					'shadow' => '6px 6px 0px -3px rgb(255, 255, 255), 6px 6px rgb(0, 0, 0)',
					'slug'   => 'outlined',
				),
				array(
					'name'   => 'Crisp',
					'shadow' => '6px 6px 0px rgb(0, 0, 0)',
					'slug'   => 'crisp',
				),
			),
			'theme'   => array(
				array(
					'name'   => 'Test',
					'shadow' => '2px 2px 3px #000',
					'slug'   => 'test',
				),
			),
		);

		wp_recursive_ksort( $actual_settings );
		wp_recursive_ksort( $expected_settings );

		$this->assertSame(
			$expected_settings,
			$actual_settings
		);
	}

	public function test_shadow_default_presets_value_for_block_and_classic_themes() {
		$theme_json_resolver = new WP_Theme_JSON_Resolver_Gutenberg();
		$theme_json          = $theme_json_resolver->get_merged_data();

		$default_presets_for_classic = $theme_json->get_settings()['shadow']['defaultPresets'];
		$this->assertFalse( $default_presets_for_classic );

		switch_theme( 'block-theme' );
		$theme_json_resolver = new WP_Theme_JSON_Resolver_Gutenberg();
		$theme_json          = $theme_json_resolver->get_merged_data();

		$default_presets_for_block = $theme_json->get_settings()['shadow']['defaultPresets'];
		$this->assertTrue( $default_presets_for_block );
	}

	/**
	 * Tests that relative paths are resolved and merged into the theme.json data.
	 */
	public function test_resolve_theme_file_uris() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'background' => array(
						'backgroundImage' => array(
							'url' => 'file:./example/img/image.png',
						),
					),
					'blocks'     => array(
						'core/quote' => array(
							'background' => array(
								'backgroundImage' => array(
									'url' => 'file:./example/img/quote.png',
								),
							),
						),
						'core/verse' => array(
							'background' => array(
								'backgroundImage' => array(
									'url' => 'file:./example/img/verse.png',
								),
							),
						),
					),
				),
			)
		);

		$expected_data = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'background' => array(
					'backgroundImage' => array(
						'url' => 'https://example.org/wp-content/themes/example-theme/example/img/image.png',
					),
				),
				'blocks'     => array(
					'core/quote' => array(
						'background' => array(
							'backgroundImage' => array(
								'url' => 'https://example.org/wp-content/themes/example-theme/example/img/quote.png',
							),
						),
					),
					'core/verse' => array(
						'background' => array(
							'backgroundImage' => array(
								'url' => 'https://example.org/wp-content/themes/example-theme/example/img/verse.png',
							),
						),
					),
				),
			),
		);

		/*
		 * This filter callback normalizes the return value from `get_theme_file_uri`
		 * to guard against changes in test environments.
		 * The test suite otherwise returns full system dir path, e.g.,
		 * /wordpress-phpunit/includes/../data/themedir1/default/example/img/image.png
		 */
		$filter_theme_file_uri_callback = function ( $file ) {
			return 'https://example.org/wp-content/themes/example-theme/example/' . explode( 'example/', $file )[1];
		};
		add_filter( 'theme_file_uri', $filter_theme_file_uri_callback );
		$actual = WP_Theme_JSON_Resolver_Gutenberg::resolve_theme_file_uris( $theme_json );
		remove_filter( 'theme_file_uri', $filter_theme_file_uri_callback );

		$this->assertSame( $expected_data, $actual->get_raw_data() );
	}

	/**
	 * Tests that them uris are resolved and bundled with other metadata
	 * in an array.
	 */
	public function test_get_resolved_theme_uris() {
		$theme_json = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array(
					'background' => array(
						'backgroundImage' => array(
							'url' => 'file:./example/img/image.png',
						),
					),
					'blocks'     => array(
						'core/quote' => array(
							'background' => array(
								'backgroundImage' => array(
									'url' => 'file:./example/img/quote.jpg',
								),
							),
						),
						'core/verse' => array(
							'background' => array(
								'backgroundImage' => array(
									'url' => 'file:./example/img/verse.gif',
								),
							),
						),
					),
				),
			)
		);

		$expected_data = array(
			array(
				'name'   => 'file:./example/img/image.png',
				'href'   => 'https://example.org/wp-content/themes/example-theme/example/img/image.png',
				'target' => 'styles.background.backgroundImage.url',
				'type'   => 'image/png',
			),
			array(
				'name'   => 'file:./example/img/quote.jpg',
				'href'   => 'https://example.org/wp-content/themes/example-theme/example/img/quote.jpg',
				'target' => 'styles.blocks.core/quote.background.backgroundImage.url',
				'type'   => 'image/jpeg',
			),
			array(
				'name'   => 'file:./example/img/verse.gif',
				'href'   => 'https://example.org/wp-content/themes/example-theme/example/img/verse.gif',
				'target' => 'styles.blocks.core/verse.background.backgroundImage.url',
				'type'   => 'image/gif',
			),
		);

		/*
		 * This filter callback normalizes the return value from `get_theme_file_uri`
		 * to guard against changes in test environments.
		 * The test suite otherwise returns full system dir path, e.g.,
		 * /wordpress-phpunit/includes/../data/themedir1/default/example/img/image.png
		 */
		$filter_theme_file_uri_callback = function ( $file ) {
			return 'https://example.org/wp-content/themes/example-theme/example/' . explode( 'example/', $file )[1];
		};
		add_filter( 'theme_file_uri', $filter_theme_file_uri_callback );
		$actual = WP_Theme_JSON_Resolver_Gutenberg::get_resolved_theme_uris( $theme_json );
		remove_filter( 'theme_file_uri', $filter_theme_file_uri_callback );

		$this->assertSame( $expected_data, $actual );
	}

	/**
	 * Tests that block style variations data gets merged in the following
	 * priority order, from highest priority to lowest.
	 *
	 * - `styles.blocks.blockType.variations` from theme.json
	 * - `styles.variations` from theme.json
	 * - variations from block style variation files under `/styles`
	 * - variations from `WP_Block_Styles_Registry`
	 */
	public function test_block_style_variation_merge_order() {
		switch_theme( 'block-theme-child-with-block-style-variations' );

		/*
		 * Register style for a block that isn't included in the block style variation's partial
		 * theme.json's blockTypes. The name must match though so we can ensure the partial's
		 * styles do not get applied to this block.
		 */
		register_block_style(
			'core/heading',
			array(
				'name'  => 'block-style-variation-b',
				'label' => 'Heading only variation',
			)
		);

		// Register variation for a block that will be partially overridden at all levels.
		register_block_style(
			'core/media-text',
			array(
				'name'       => 'block-style-variation-a',
				'label'      => 'Block Style Variation A',
				'style_data' => array(
					'color' => array(
						'background' => 'pink',
						'gradient'   => 'var(--custom)',
					),
				),
			)
		);

		$data         = WP_Theme_JSON_Resolver_Gutenberg::get_theme_data()->get_raw_data();
		$block_styles = $data['styles']['blocks'] ?? array();
		$actual       = array_intersect_key(
			$block_styles,
			array_flip( array( 'core/button', 'core/media-text', 'core/heading' ) )
		);
		$expected     = array(
			'core/button'     => array(
				'variations' => array(
					'outline' => array(
						'color' => array(
							'background' => 'red',
							'text'       => 'white',
						),
					),
				),
			),
			'core/media-text' => array(
				'variations' => array(
					'block-style-variation-a' => array(
						'color'      => array(
							'background' => 'blue',
							'gradient'   => 'var(--custom)',
							'text'       => 'aliceblue',
						),
						'typography' => array(
							'fontSize'   => '1.5em',
							'lineHeight' => '1.4em',
						),
					),
				),
			),
			'core/heading'    => array(
				'variations' => array(
					'block-style-variation-b' => array(
						'typography' => array(
							'fontSize' => '3em',
						),
					),
				),
			),
		);

		unregister_block_style( 'core/heading', 'block-style-variation-b' );
		unregister_block_style( 'core/media-text', 'block-style-variation-a' );

		$this->assertSameSetsWithIndex( $expected, $actual, 'Merged variation styles do not match.' );
	}

	/**
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::get_merged_data
	 */
	public function test_get_merged_data_returns_a_separate_instance_per_call() {
		$first  = WP_Theme_JSON_Resolver_Gutenberg::get_merged_data();
		$second = WP_Theme_JSON_Resolver_Gutenberg::get_merged_data();

		$this->assertNotSame( $first, $second, 'Each call should return its own instance.' );
		$this->assertSameSetsWithIndex(
			$first->get_raw_data(),
			$second->get_raw_data(),
			'Repeated calls should return equivalent data.'
		);
	}

	/**
	 * @dataProvider data_merged_data_origins
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::get_merged_data
	 *
	 * @param string $origin Origin to request.
	 */
	public function test_get_merged_data_returns_the_memoized_data( $origin ) {
		WP_Theme_JSON_Resolver_Gutenberg::get_merged_data( $origin );

		$sentinel = $this->replace_merged_data_with_sentinel( $origin );
		$result   = WP_Theme_JSON_Resolver_Gutenberg::get_merged_data( $origin );

		$this->assertSame(
			'sentinel',
			$result->get_raw_data()['styles']['color']['text'] ?? null,
			'The second call should return the data memoized by the first.'
		);
		$this->assertNotSame( $sentinel, $result, 'A copy of the memoized data should be returned, not the memoized instance.' );
	}

	/**
	 * Callers are free to modify the returned data. WP_Theme_JSON_Gutenberg::resolve_variables()
	 * does exactly that, so a modification must not be observable by the next caller.
	 *
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::get_merged_data
	 */
	public function test_get_merged_data_is_not_affected_by_modifying_the_result() {
		// A style referencing a preset is injected because no bundled theme fixture has one that resolves.
		$filter = static function ( $theme_json ) {
			return $theme_json->update_with(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => array(
						'typography' => array(
							'fontFamilies' => array(
								array(
									'slug'       => 'test-font',
									'name'       => 'Test Font',
									'fontFamily' => 'Test Font, sans-serif',
								),
							),
						),
					),
					'styles'   => array(
						'typography' => array( 'fontFamily' => 'var(--wp--preset--font-family--test-font)' ),
					),
				)
			);
		};
		add_filter( 'wp_theme_json_data_theme', $filter );
		$path = array( 'typography', 'fontFamily' );

		try {
			$before   = _wp_array_get( WP_Theme_JSON_Resolver_Gutenberg::get_merged_data()->get_raw_data()['styles'], $path );
			$resolved = _wp_array_get(
				WP_Theme_JSON_Gutenberg::resolve_variables( WP_Theme_JSON_Resolver_Gutenberg::get_merged_data() )->get_raw_data()['styles'],
				$path
			);
			$after    = _wp_array_get( WP_Theme_JSON_Resolver_Gutenberg::get_merged_data()->get_raw_data()['styles'], $path );
		} finally {
			remove_filter( 'wp_theme_json_data_theme', $filter );
		}

		$this->assertSame( 'var(--wp--preset--font-family--test-font)', $before, 'The theme data should reference a preset.' );
		$this->assertSame( 'Test Font, sans-serif', $resolved, 'Expected the preset reference to resolve.' );
		$this->assertSame( $before, $after, 'Resolving variables should not affect subsequent calls.' );
	}

	/**
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::get_merged_data
	 */
	public function test_get_merged_data_reflects_blocks_registered_after_a_previous_call() {
		// The first call records the registered blocks and stores the data; the second returns it.
		WP_Theme_JSON_Resolver_Gutenberg::get_merged_data();
		WP_Theme_JSON_Resolver_Gutenberg::get_merged_data();

		register_block_type(
			'test/block-gap',
			array(
				'supports' => array(
					'__experimentalStyle' => array(
						'spacing' => array( 'blockGap' => '77px' ),
					),
				),
			)
		);

		$styles = WP_Theme_JSON_Resolver_Gutenberg::get_merged_data()->get_raw_data()['styles'];

		unregister_block_type( 'test/block-gap' );

		$this->assertSame(
			'77px',
			$styles['blocks']['test/block-gap']['spacing']['blockGap'] ?? null,
			'Data for a block registered after a previous call should be present.'
		);
	}

	/**
	 * @dataProvider data_merged_data_origins
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data
	 *
	 * @param string $origin Origin to request.
	 */
	public function test_clean_cached_data_refreshes_merged_data( $origin ) {
		WP_Theme_JSON_Resolver_Gutenberg::get_merged_data( $origin );
		$this->replace_merged_data_with_sentinel( $origin );

		WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();

		$this->assertNotSame(
			'sentinel',
			WP_Theme_JSON_Resolver_Gutenberg::get_merged_data( $origin )->get_raw_data()['styles']['color']['text'] ?? null,
			'Cleaning the cached data should discard the memoized merged data.'
		);
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_merged_data_origins() {
		return array(
			'default' => array( 'default' ),
			'blocks'  => array( 'blocks' ),
			'theme'   => array( 'theme' ),
			'custom'  => array( 'custom' ),
		);
	}

	/**
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::get_merged_data
	 */
	public function test_switching_theme_refreshes_merged_data() {
		switch_theme( 'block-theme' );
		$before = wp_list_pluck( WP_Theme_JSON_Resolver_Gutenberg::get_merged_data()->get_settings()['color']['palette']['theme'] ?? array(), 'slug' );

		switch_theme( 'default' );
		$after = wp_list_pluck( WP_Theme_JSON_Resolver_Gutenberg::get_merged_data()->get_settings()['color']['palette']['theme'] ?? array(), 'slug' );

		$this->assertContains( 'light', $before, 'The block theme palette should be present while it is active.' );
		$this->assertNotContains( 'light', $after, 'Switching themes should refresh the merged data.' );
	}

	/**
	 * Replaces the memoized merged data for an origin with a recognizable instance.
	 *
	 * @param string $origin Origin to replace the data for.
	 * @return WP_Theme_JSON_Gutenberg The instance now memoized for the origin.
	 */
	private function replace_merged_data_with_sentinel( $origin ) {
		$sentinel = new WP_Theme_JSON_Gutenberg(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => array( 'color' => array( 'text' => 'sentinel' ) ),
			)
		);

		$merged = static::$property_merged->getValue();
		$this->assertArrayHasKey( $origin, $merged, 'The merged data should be stored for the origin before it is replaced.' );
		$merged[ $origin ] = $sentinel;
		static::$property_merged->setValue( null, $merged );

		return $sentinel;
	}

	/**
	 * @covers WP_Theme_JSON_Resolver_Gutenberg::translate
	 */
	public function test_translate_strips_disabled_font_faces() {
		$translate_method = new ReflectionMethod( WP_Theme_JSON_Resolver_Gutenberg::class, 'translate' );
		if ( PHP_VERSION_ID < 80100 ) {
			$translate_method->setAccessible( true );
		}

		$captured_contexts = array();
		$filter_callback   = static function ( $translation, $text, $context, $domain ) use ( &$captured_contexts ) {
			if ( 'my-theme' !== $domain ) {
				return $translation;
			}

			if ( 'Font family name' === $context && 'Disabled Font' === $text ) {
				return 'Translated Disabled Font';
			}

			if ( str_ends_with( $context, ' font: on or off' ) ) {
				$captured_contexts[] = $context;
				if ( 'Disabled Font font: on or off' === $context || 'Block Disabled Font font: on or off' === $context ) {
					return 'off';
				}
			}

			return $translation;
		};

		add_filter( 'gettext_with_context', $filter_callback, 10, 4 );

		try {
			$theme_json = array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'typography' => array(
						'fontFamilies' => array(
							array(
								'name'       => 'Disabled Font',
								'slug'       => 'disabled-font',
								'fontFamily' => '"Disabled Font", serif',
								'fontFace'   => array(
									array(
										'fontFamily' => 'Disabled Font',
										'src'        => array( 'file:./assets/fonts/disabled.woff2' ),
									),
								),
							),
							array(
								'name'       => 'Enabled Font',
								'slug'       => 'enabled-font',
								'fontFamily' => '"Enabled Font", sans-serif',
								'fontFace'   => array(
									array(
										'fontFamily' => 'Enabled Font',
										'src'        => array( 'file:./assets/fonts/enabled.woff2' ),
									),
								),
							),
							array(
								'name'       => 'System Sans',
								'slug'       => 'system-sans',
								'fontFamily' => 'sans-serif',
							),
						),
					),
					'blocks'     => array(
						'core/paragraph' => array(
							'typography' => array(
								'fontFamilies' => array(
									array(
										'name'       => 'Block Disabled Font',
										'slug'       => 'block-disabled-font',
										'fontFamily' => '"Block Disabled Font", monospace',
										'fontFace'   => array(
											array(
												'fontFamily' => 'Block Disabled Font',
												'src' => array( 'file:./assets/fonts/block-disabled.woff2' ),
											),
										),
									),
								),
							),
						),
					),
				),
			);

			$translated = $translate_method->invoke( null, $theme_json, 'my-theme' );
		} finally {
			remove_filter( 'gettext_with_context', $filter_callback, 10 );
		}

		$top_level_fonts = $translated['settings']['typography']['fontFamilies'];

		// Disabled top level font, fontFace stripped, name translated, slug & fontFamily kept.
		$this->assertArrayNotHasKey( 'fontFace', $top_level_fonts[0] );
		$this->assertSame( 'Translated Disabled Font', $top_level_fonts[0]['name'] );
		$this->assertSame( 'disabled-font', $top_level_fonts[0]['slug'] );
		$this->assertSame( '"Disabled Font", serif', $top_level_fonts[0]['fontFamily'] );

		// Enabled top level font, fontFace kept intact.
		$this->assertArrayHasKey( 'fontFace', $top_level_fonts[1] );
		$this->assertCount( 1, $top_level_fonts[1]['fontFace'] );

		// System font without fontFace, untouched and not queried for on/off.
		$this->assertArrayNotHasKey( 'fontFace', $top_level_fonts[2] );
		$this->assertSame( 'System Sans', $top_level_fonts[2]['name'] );

		// Block level disabled font, fontFace stripped, metadata kept.
		$block_fonts = $translated['settings']['blocks']['core/paragraph']['typography']['fontFamilies'];
		$this->assertArrayNotHasKey( 'fontFace', $block_fonts[0] );
		$this->assertSame( 'Block Disabled Font', $block_fonts[0]['name'] );
		$this->assertSame( 'block-disabled-font', $block_fonts[0]['slug'] );
		$this->assertSame( '"Block Disabled Font", monospace', $block_fonts[0]['fontFamily'] );

		// Contexts used original untranslated names and skipped system fonts without fontFace.
		$this->assertSame(
			array(
				'Disabled Font font: on or off',
				'Enabled Font font: on or off',
				'Block Disabled Font font: on or off',
			),
			$captured_contexts
		);
	}

	/**
	 * @covers ::_gutenberg_filter_disabled_theme_font_faces
	 */
	public function test_wp_theme_json_data_theme_filter_strips_disabled_font_faces() {
		$text_domain     = wp_get_theme()->get( 'TextDomain' );
		$domain          = ! empty( $text_domain ) ? $text_domain : 'default';
		$filter_callback = static function ( $translation, $text, $context, $textdomain ) use ( $domain ) {
			if ( $domain === $textdomain && 'Disabled Core Font font: on or off' === $context ) {
				return 'off';
			}

			return $translation;
		};

		add_filter( 'gettext_with_context', $filter_callback, 10, 4 );

		try {
			$theme_json_data = new WP_Theme_JSON_Data(
				array(
					'version'  => WP_Theme_JSON::LATEST_SCHEMA,
					'settings' => array(
						'typography' => array(
							'fontFamilies' => array(
								array(
									'name'       => 'Disabled Core Font',
									'slug'       => 'disabled-core-font',
									'fontFamily' => '"Disabled Core Font", serif',
									'fontFace'   => array(
										array(
											'fontFamily' => 'Disabled Core Font',
											'src'        => array( 'file:./assets/fonts/disabled-core.woff2' ),
										),
									),
								),
								array(
									'name'       => 'Enabled Core Font',
									'slug'       => 'enabled-core-font',
									'fontFamily' => '"Enabled Core Font", sans-serif',
									'fontFace'   => array(
										array(
											'fontFamily' => 'Enabled Core Font',
											'src'        => array( 'file:./assets/fonts/enabled-core.woff2' ),
										),
									),
								),
							),
						),
					),
				),
				'theme'
			);

			$filtered = apply_filters( 'wp_theme_json_data_theme', $theme_json_data );
		} finally {
			remove_filter( 'gettext_with_context', $filter_callback, 10 );
		}

		$this->assertInstanceOf( WP_Theme_JSON_Data::class, $filtered );

		$font_families = $filtered->get_data()['settings']['typography']['fontFamilies']['theme'];

		$this->assertArrayNotHasKey( 'fontFace', $font_families[0] );
		$this->assertSame( 'Disabled Core Font', $font_families[0]['name'] );
		$this->assertSame( 'disabled-core-font', $font_families[0]['slug'] );
		$this->assertSame( '"Disabled Core Font", serif', $font_families[0]['fontFamily'] );

		$this->assertArrayHasKey( 'fontFace', $font_families[1] );
		$this->assertCount( 1, $font_families[1]['fontFace'] );
	}

	/**
	 * @covers ::_gutenberg_filter_disabled_theme_font_faces
	 */
	public function test_wp_theme_json_data_theme_filter_handles_child_and_parent_textdomains() {
		switch_theme( 'block-theme-child' );

		$filter_callback = static function ( $translation, $text, $context, $textdomain ) {
			if ( 'block-theme' === $textdomain && 'Parent Font font: on or off' === $context ) {
				return 'off';
			}

			return $translation;
		};

		add_filter( 'gettext_with_context', $filter_callback, 10, 4 );

		try {
			$theme_json_data = new WP_Theme_JSON_Data(
				array(
					'version'  => WP_Theme_JSON::LATEST_SCHEMA,
					'settings' => array(
						'typography' => array(
							'fontFamilies' => array(
								array(
									'name'       => 'Parent Font',
									'slug'       => 'parent-font',
									'fontFamily' => '"Parent Font", serif',
									'fontFace'   => array(
										array(
											'fontFamily' => 'Parent Font',
											'src'        => array( 'file:./assets/fonts/parent.woff2' ),
										),
									),
								),
								array(
									'name'       => 'Child Font',
									'slug'       => 'child-font',
									'fontFamily' => '"Child Font", sans-serif',
									'fontFace'   => array(
										array(
											'fontFamily' => 'Child Font',
											'src'        => array( 'file:./assets/fonts/child.woff2' ),
										),
									),
								),
							),
						),
					),
				),
				'theme'
			);

			$filtered = apply_filters( 'wp_theme_json_data_theme', $theme_json_data );
		} finally {
			remove_filter( 'gettext_with_context', $filter_callback, 10 );
			switch_theme( 'default' );
		}

		$font_families = $filtered->get_data()['settings']['typography']['fontFamilies']['theme'];

		$this->assertArrayNotHasKey( 'fontFace', $font_families[0] );
		$this->assertArrayHasKey( 'fontFace', $font_families[1] );
	}
}
