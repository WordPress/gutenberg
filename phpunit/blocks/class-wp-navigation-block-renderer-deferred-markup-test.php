<?php
/**
 * Tests for deferring the hidden markup of the Navigation block with out-of-order streaming.
 *
 * @package gutenberg
 */

/**
 * @group navigation-renderer
 * @group navigation-deferred-markup
 */
class WP_Navigation_Block_Renderer_Deferred_Markup_Test extends WP_UnitTestCase {

	/**
	 * The renderer class, as renamed by the build.
	 *
	 * @var string
	 */
	const RENDERER = 'WP_Navigation_Block_Renderer_Gutenberg';

	/**
	 * Pattern matching a marker, capturing its name.
	 *
	 * @var string
	 */
	const MARKER_PATTERN = '/<\?marker name="(wp-navigation-[^"]+)">/';

	/**
	 * Attachment ID of an image with intermediate sizes.
	 *
	 * @var int
	 */
	private static $attachment_id;

	/**
	 * Post ID, for an embed URL.
	 *
	 * @var int
	 */
	private static $post_id;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ): void {
		$attachment_id = $factory->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg' );
		$post_id       = $factory->post->create();
		if ( ! is_int( $attachment_id ) || ! is_int( $post_id ) ) {
			throw new Exception( 'The fixtures could not be created.' );
		}
		self::$attachment_id = $attachment_id;
		self::$post_id       = $post_id;
	}

	public static function wpTearDownAfterClass(): void {
		wp_delete_attachment( self::$attachment_id, true );
		wp_delete_post( self::$post_id, true );
	}

	public function set_up(): void {
		parent::set_up();

		// Discard any markup a previous test deferred without printing it.
		$property = new ReflectionProperty( self::RENDERER, 'deferred_markup' );
		if ( PHP_VERSION_ID < 80100 ) {
			$property->setAccessible( true );
		}
		$property->setValue( null, array() );
	}

	/**
	 * Data provider for test_should_defer_markup.
	 *
	 * @return array<non-falsy-string, array{ 0: bool, 1: Closure( WP_Navigation_Block_Renderer_Deferred_Markup_Test ): array<string, mixed> }>
	 */
	public function data_should_defer_markup(): array {
		return array(
			'front end after template_redirect'   => array(
				true,
				static function (): array {
					return array();
				},
			),
			'before template_redirect'            => array(
				false,
				static function (): array {
					self::set_action_count( 'template_redirect', 0 );
					return array();
				},
			),
			'during wp_footer'                    => array(
				false,
				static function (): array {
					self::start_doing_action( 'wp_footer' );
					return array();
				},
			),
			'after wp_footer'                     => array(
				false,
				static function (): array {
					self::set_action_count( 'wp_footer', 1 );
					return array();
				},
			),
			'admin'                               => array(
				false,
				static function (): array {
					set_current_screen( 'dashboard' );
					return array();
				},
			),
			'feed'                                => array(
				false,
				static function ( WP_Navigation_Block_Renderer_Deferred_Markup_Test $test ): array {
					$test->go_to( get_feed_link() );
					return array();
				},
			),
			'embed'                               => array(
				false,
				static function ( WP_Navigation_Block_Renderer_Deferred_Markup_Test $test ): array {
					$test->go_to( (string) get_post_embed_url( self::$post_id ) );
					return array();
				},
			),
			'Ajax'                                => array(
				false,
				static function (): array {
					add_filter( 'wp_doing_ajax', '__return_true' );
					return array();
				},
			),
			'within an overlay template part'     => array(
				false,
				static function (): array {
					return array( '_isWithinOverlayTemplatePart' => true );
				},
			),
			'turned off with the filter'          => array(
				false,
				static function (): array {
					add_filter( 'block_core_navigation_defer_markup', '__return_false' );
					return array();
				},
			),
			'turned on with the filter in a feed' => array(
				true,
				static function ( WP_Navigation_Block_Renderer_Deferred_Markup_Test $test ): array {
					$test->go_to( get_feed_link() );
					add_filter( 'block_core_navigation_defer_markup', '__return_true' );
					return array();
				},
			),
		);
	}

	/**
	 * Tests the conditions for deferring markup.
	 *
	 * @dataProvider data_should_defer_markup
	 *
	 * @covers WP_Navigation_Block_Renderer::should_defer_markup
	 *
	 * @param bool    $expected Whether the markup is expected to be deferred.
	 * @param Closure $set_up   Sets up the conditions, and returns the block attributes.
	 */
	public function test_should_defer_markup( bool $expected, Closure $set_up ): void {
		self::set_action_count( 'template_redirect', 1 );
		$attributes = $set_up( $this );

		$this->assertSame( $expected, $this->invoke_private_method( 'should_defer_markup', $attributes ) );
	}

	/**
	 * Tests that the contents of each submenu are moved to a template, while the top-level links stay in place.
	 *
	 * @covers WP_Navigation_Block_Renderer::render
	 * @covers WP_Navigation_Block_Renderer::print_deferred_markup
	 */
	public function test_submenu_contents_are_deferred(): void {
		list( $html, $templates, $footer ) = $this->render_deferred(
			'<!-- wp:navigation {"overlayMenu":"never"} -->' .
			'<!-- wp:navigation-link {"label":"Home","url":"/"} /-->' .
			'<!-- wp:navigation-submenu {"label":"About","url":"/about"} --><!-- wp:navigation-link {"label":"Team","url":"/team"} /--><!-- /wp:navigation-submenu -->' .
			'<!-- wp:navigation-submenu {"label":"Shop","url":"/shop"} --><!-- wp:navigation-link {"label":"Cart","url":"/cart"} /--><!-- /wp:navigation-submenu -->' .
			'<!-- /wp:navigation -->'
		);

		$this->assertStringContainsString( 'href="/"', $html, 'The top-level link should stay in place.' );
		$this->assertStringContainsString( 'href="/about"', $html, 'The submenu parent link should stay in place.' );
		$this->assertStringNotContainsString( 'href="/team"', $html, 'The submenu links should be moved out.' );
		$this->assertStringNotContainsString( 'href="/cart"', $html, 'The submenu links should be moved out.' );

		$this->assertSame( 2, preg_match_all( self::MARKER_PATTERN, $html, $matches ), 'There should be a marker for each submenu.' );
		$this->assertMatchesRegularExpression( '/-submenu-0$/', $matches[1][0] );
		$this->assertMatchesRegularExpression( '/-submenu-1$/', $matches[1][1] );
		$this->assertEqualsCanonicalizing( $matches[1], array_keys( $templates ), 'There should be a template for each marker, in any order.' );
		$this->assertStringContainsString( 'href="/team"', $templates[ $matches[1][0] ] );
		$this->assertStringContainsString( 'href="/cart"', $templates[ $matches[1][1] ] );

		$processor = new WP_HTML_Tag_Processor( $html );
		$this->assertTrue( $processor->next_tag( array( 'class_name' => 'wp-block-navigation__submenu-container' ) ), 'The submenu container should stay in place.' );

		$this->assertStringContainsString( '<script id="wp-template-for-polyfill">', $footer, 'The polyfill should be printed after the templates.' );
		$this->assertGreaterThan( strrpos( $footer, '</template>' ), strpos( $footer, '<script id="wp-template-for-polyfill">' ), 'The polyfill should come after the templates.' );
	}

	/**
	 * Tests that a nested submenu moves with the contents of its outermost submenu.
	 *
	 * @covers WP_Navigation_Block_Renderer::render
	 */
	public function test_nested_submenu_moves_with_its_outermost_submenu(): void {
		list( $html, $templates ) = $this->render_deferred(
			'<!-- wp:navigation {"overlayMenu":"never"} -->' .
			'<!-- wp:navigation-submenu {"label":"About","url":"/about"} -->' .
			'<!-- wp:navigation-submenu {"label":"Company","url":"/company"} --><!-- wp:navigation-link {"label":"History","url":"/history"} /--><!-- /wp:navigation-submenu -->' .
			'<!-- /wp:navigation-submenu -->' .
			'<!-- /wp:navigation -->'
		);

		$this->assertSame( 1, preg_match_all( self::MARKER_PATTERN, $html ), 'Only the outermost submenu should get a marker.' );
		$this->assertCount( 1, $templates );
		$template = (string) reset( $templates );
		$this->assertStringContainsString( 'href="/company"', $template );
		$this->assertStringContainsString( 'href="/history"', $template );
		$this->assertStringContainsString( 'wp-block-navigation__submenu-container', $template, 'The nested submenu container should move with its parent.' );
	}

	/**
	 * Tests that the markers of different navigation blocks have different names.
	 *
	 * @covers WP_Navigation_Block_Renderer::render
	 */
	public function test_markers_are_unique_across_navigation_blocks(): void {
		$markup = '<!-- wp:navigation {"overlayMenu":"never"} --><!-- wp:navigation-submenu {"label":"About","url":"/about"} --><!-- wp:navigation-link {"label":"Team","url":"/team"} /--><!-- /wp:navigation-submenu --><!-- /wp:navigation -->';

		list( $html, $templates ) = $this->render_deferred( $markup . $markup );

		$this->assertSame( 2, preg_match_all( self::MARKER_PATTERN, $html, $matches ) );
		$this->assertNotSame( $matches[1][0], $matches[1][1] );
		$this->assertCount( 2, $templates );
	}

	/**
	 * Tests that nothing is deferred for a navigation block without hidden markup.
	 *
	 * @covers WP_Navigation_Block_Renderer::render
	 * @covers WP_Navigation_Block_Renderer::print_deferred_markup
	 */
	public function test_navigation_without_hidden_markup_is_not_changed(): void {
		$markup = '<!-- wp:navigation {"overlayMenu":"never"} --><!-- wp:navigation-link {"label":"Home","url":"/"} /--><!-- /wp:navigation -->';

		list( $html, $templates, $footer ) = $this->render_deferred( $markup );

		$this->assertStringNotContainsString( '<?marker', $html );
		$this->assertSame( array(), $templates );
		$this->assertSame( '', $footer, 'Neither templates nor the polyfill should be printed.' );
	}

	/**
	 * Tests that the markup is not deferred when the conditions for it are not met.
	 *
	 * @covers WP_Navigation_Block_Renderer::render
	 */
	public function test_markup_is_not_deferred_before_template_redirect(): void {
		$html   = do_blocks( '<!-- wp:navigation {"overlayMenu":"never"} --><!-- wp:navigation-submenu {"label":"About","url":"/about"} --><!-- wp:navigation-link {"label":"Team","url":"/team"} /--><!-- /wp:navigation-submenu --><!-- /wp:navigation -->' );
		$footer = get_echo( array( self::RENDERER, 'print_deferred_markup' ) );

		$this->assertStringNotContainsString( '<?marker', $html );
		$this->assertStringContainsString( 'href="/team"', $html );
		$this->assertSame( '', $footer );
	}

	/**
	 * Tests that a custom overlay is deferred, with a navigation block inside it kept intact.
	 *
	 * @covers WP_Navigation_Block_Renderer::render
	 * @covers WP_Navigation_Block_Renderer::get_responsive_container_markup
	 */
	public function test_custom_overlay_is_deferred(): void {
		$slug             = 'test-deferred-overlay';
		$template_part_id = self::factory()->post->create(
			array(
				'post_type'    => 'wp_template_part',
				'post_status'  => 'publish',
				'post_title'   => 'Test Deferred Overlay',
				'post_name'    => $slug,
				'post_content' => '<!-- wp:paragraph --><p>Overlay content</p><!-- /wp:paragraph -->' .
					'<!-- wp:navigation {"overlayMenu":"never"} --><!-- wp:navigation-submenu {"label":"Overlay About","url":"/overlay-about"} --><!-- wp:navigation-link {"label":"Overlay Team","url":"/overlay-team"} /--><!-- /wp:navigation-submenu --><!-- /wp:navigation -->',
			)
		);
		$this->assertIsInt( $template_part_id );
		wp_set_post_terms( $template_part_id, array( get_stylesheet() ), 'wp_theme' );
		wp_set_post_terms( $template_part_id, array( 'navigation-overlay' ), 'wp_template_part_area' );

		list( $html, $templates ) = $this->render_deferred(
			'<!-- wp:navigation {"overlay":"' . $slug . '","overlayMenu":"always"} --><!-- wp:navigation-link {"label":"Home","url":"/"} /--><!-- /wp:navigation -->'
		);

		$this->assertStringNotContainsString( 'Overlay content', $html, 'The custom overlay should be moved out.' );
		$this->assertStringContainsString( 'href="/"', $html, 'The inner blocks should stay in place.' );

		$processor = new WP_HTML_Tag_Processor( $html );
		$this->assertTrue( $processor->next_tag( array( 'class_name' => 'wp-block-navigation__responsive-container-content' ) ) );

		$this->assertSame( 1, preg_match( self::MARKER_PATTERN, $html, $matches ) );
		$this->assertDoesNotMatchRegularExpression( '/-submenu-\d+$/', $matches[1], 'The overlay marker should be named after the navigation block.' );
		$this->assertArrayHasKey( $matches[1], $templates );

		$overlay = $templates[ $matches[1] ];
		$this->assertStringContainsString( 'Overlay content', $overlay );
		$this->assertStringContainsString( 'href="/overlay-team"', $overlay, 'The submenus of a navigation block in the overlay should stay in the overlay.' );
		$this->assertStringNotContainsString( '<?marker', $overlay, 'Nothing in the overlay should be deferred separately.' );
	}

	/**
	 * Tests that images in deferred markup get their content tags filtered, without being lazy-loaded.
	 *
	 * @covers WP_Navigation_Block_Renderer::render
	 */
	public function test_images_in_deferred_markup_are_filtered(): void {
		add_filter(
			'render_block_core/navigation-link',
			static function ( string $content ): string {
				$image = wp_get_attachment_image( self::$attachment_id, 'large', false, array( 'class' => 'wp-image-' . self::$attachment_id ) );
				$image = preg_replace( '/ (srcset|sizes|loading|decoding|fetchpriority)="[^"]*"/', '', $image );
				return str_replace( '</a>', $image . '</a>', $content );
			}
		);

		list( , $templates ) = $this->render_deferred(
			'<!-- wp:navigation {"overlayMenu":"never"} --><!-- wp:navigation-submenu {"label":"About","url":"/about"} --><!-- wp:navigation-link {"label":"Team","url":"/team"} /--><!-- /wp:navigation-submenu --><!-- /wp:navigation -->'
		);

		$this->assertCount( 1, $templates );
		$processor = new WP_HTML_Tag_Processor( (string) reset( $templates ) );
		$this->assertTrue( $processor->next_tag( 'IMG' ), 'The deferred submenu should contain the image.' );
		$this->assertIsString( $processor->get_attribute( 'srcset' ) );
		$this->assertIsString( $processor->get_attribute( 'sizes' ) );
		$this->assertSame( 'async', $processor->get_attribute( 'decoding' ) );
		$this->assertNull( $processor->get_attribute( 'loading' ), 'A hidden image should not be lazy-loaded, so that it is loaded before it is shown.' );
		$this->assertNull( $processor->get_attribute( 'fetchpriority' ) );
	}

	/**
	 * Tests that the deferred markup is printed only once.
	 *
	 * @covers WP_Navigation_Block_Renderer::print_deferred_markup
	 */
	public function test_deferred_markup_is_printed_once(): void {
		list( , $templates ) = $this->render_deferred(
			'<!-- wp:navigation {"overlayMenu":"never"} --><!-- wp:navigation-submenu {"label":"About","url":"/about"} --><!-- wp:navigation-link {"label":"Team","url":"/team"} /--><!-- /wp:navigation-submenu --><!-- /wp:navigation -->'
		);

		$this->assertCount( 1, $templates );
		$this->assertSame( '', get_echo( array( self::RENDERER, 'print_deferred_markup' ) ) );
	}

	/**
	 * Data provider for test_get_submenu_content_ranges.
	 *
	 * @return array<non-falsy-string, array{ 0: string, 1: list<string> }>
	 */
	public function data_get_submenu_content_ranges(): array {
		return array(
			'no submenus'       => array(
				'<nav><ul><li><a href="/">Home</a></li></ul></nav>',
				array(),
			),
			'two submenus'      => array(
				'<ul><li><ul class="wp-block-navigation__submenu-container"><li>A</li></ul></li><li><ul class="wp-block-navigation__submenu-container"><li>B</li></ul></li></ul>',
				array( '<li>A</li>', '<li>B</li>' ),
			),
			'nested submenu'    => array(
				'<ul class="wp-block-navigation__submenu-container"><li><ul class="wp-block-navigation__submenu-container"><li>A</li></ul></li></ul>',
				array( '<li><ul class="wp-block-navigation__submenu-container"><li>A</li></ul></li>' ),
			),
			'nested plain list' => array(
				'<ul class="wp-block-navigation__submenu-container"><li><ul><li>A</li></ul></li></ul><ul><li>B</li></ul>',
				array( '<li><ul><li>A</li></ul></li>' ),
			),
			'unclosed submenu'  => array(
				'<ul class="wp-block-navigation__submenu-container"><li>A</li>',
				array(),
			),
			'incomplete tag'    => array(
				'<ul class="wp-block-navigation__submenu-container"><li>A</li></ul><a href="/',
				array(),
			),
		);
	}

	/**
	 * Tests finding the contents of the outermost submenu containers.
	 *
	 * @dataProvider data_get_submenu_content_ranges
	 *
	 * @covers WP_Navigation_Block_Renderer::get_submenu_content_ranges
	 *
	 * @param string       $html     The markup.
	 * @param list<string> $expected The expected contents of the outermost submenu containers.
	 */
	public function test_get_submenu_content_ranges( string $html, array $expected ): void {
		/** @var array<int, array{int, int}> $ranges */
		$ranges = $this->invoke_private_method( 'get_submenu_content_ranges', $html );

		$contents = array();
		foreach ( $ranges as list( $start, $end ) ) {
			$contents[] = substr( $html, $start, $end - $start );
		}
		$this->assertSame( $expected, $contents );
	}

	/**
	 * Renders blocks with deferral enabled, then prints the deferred markup.
	 *
	 * @param string $markup The block markup.
	 * @return array{ 0: string, 1: array<string, string>, 2: string } The rendered markup, the contents of the
	 *                                                                templates keyed by marker name, and the
	 *                                                                printed footer markup.
	 */
	private function render_deferred( string $markup ): array {
		self::set_action_count( 'template_redirect', 1 );

		$html   = do_blocks( $markup );
		$footer = get_echo( array( self::RENDERER, 'print_deferred_markup' ) );

		$templates = array();
		preg_match_all( '#<template for="([^"]+)">(.*?)</template>\n#s', $footer, $matches, PREG_SET_ORDER );
		foreach ( $matches as $match ) {
			$templates[ $match[1] ] = $match[2];
		}
		return array( $html, $templates, $footer );
	}

	/**
	 * Sets how many times an action was done, as reported by did_action().
	 *
	 * The test case restores the counts after each test.
	 *
	 * @param string $hook_name The action name.
	 * @param int    $count     The number of times the action was done. Zero removes it.
	 */
	private static function set_action_count( string $hook_name, int $count ): void {
		global $wp_actions;
		/** @var array<string, int> $wp_actions */
		if ( $count > 0 ) {
			$wp_actions[ $hook_name ] = $count;
		} else {
			unset( $wp_actions[ $hook_name ] );
		}
	}

	/**
	 * Marks an action as being done, as reported by doing_action().
	 *
	 * The test case restores the current actions after each test.
	 *
	 * @param string $hook_name The action name.
	 */
	private static function start_doing_action( string $hook_name ): void {
		global $wp_current_filter;
		/** @var list<string> $wp_current_filter */
		$wp_current_filter[] = $hook_name;
	}

	/**
	 * Invokes a private static method of the renderer.
	 *
	 * @param string $method_name The method name.
	 * @param mixed  ...$args     The arguments.
	 * @return mixed The return value.
	 */
	private function invoke_private_method( string $method_name, ...$args ) {
		$method = new ReflectionMethod( self::RENDERER, $method_name );
		if ( PHP_VERSION_ID < 80100 ) {
			$method->setAccessible( true );
		}
		return $method->invoke( null, ...$args );
	}
}
