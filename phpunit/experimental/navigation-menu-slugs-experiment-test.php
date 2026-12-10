<?php
/**
 * Tests the experiment gate on Navigation block slug references.
 *
 * @package gutenberg
 */

/**
 * @group navigation-slug
 * @group experiments
 */
class Navigation_Menu_Slugs_Experiment_Test extends WP_UnitTestCase {

	/**
	 * Published Navigation Menu with the `header` slug.
	 *
	 * @var int
	 */
	private static $header_menu_id;

	/**
	 * Published Navigation Menu with the `footer` slug.
	 *
	 * @var int
	 */
	private static $footer_menu_id;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		self::$header_menu_id = $factory->post->create(
			array(
				'post_type'    => 'wp_navigation',
				'post_title'   => 'Header Menu',
				'post_name'    => 'header',
				'post_status'  => 'publish',
				'post_content' => '<!-- wp:navigation-link {"label":"Header link","url":"/header"} /-->',
			)
		);

		self::$footer_menu_id = $factory->post->create(
			array(
				'post_type'    => 'wp_navigation',
				'post_title'   => 'Footer Menu',
				'post_name'    => 'footer',
				'post_status'  => 'publish',
				'post_content' => '<!-- wp:navigation-link {"label":"Footer link","url":"/footer"} /-->',
			)
		);
	}

	public static function wpTearDownAfterClass() {
		wp_delete_post( self::$header_menu_id, true );
		wp_delete_post( self::$footer_menu_id, true );
	}

	public function tear_down() {
		remove_filter( 'pre_option_gutenberg-experiments', '__return_empty_array', 11 );

		parent::tear_down();
	}

	/**
	 * Switches every experiment off, including this one.
	 */
	private function disable_experiments() {
		add_filter( 'pre_option_gutenberg-experiments', '__return_empty_array', 11 );
	}

	/**
	 * Gets the labels of the inner blocks resolved for a set of block attributes.
	 *
	 * @param array $attributes The Navigation block attributes.
	 * @return array The resolved navigation link labels.
	 */
	private function get_resolved_link_labels( $attributes ) {
		$reflection = new ReflectionClass( 'WP_Navigation_Block_Renderer_Gutenberg' );
		$method     = $reflection->getMethod( 'get_inner_blocks_from_navigation_post' );
		if ( PHP_VERSION_ID < 80100 ) {
			$method->setAccessible( true );
		}

		$inner_blocks = $method->invokeArgs( $reflection, array( $attributes ) );

		$labels = array();
		foreach ( $inner_blocks as $inner_block ) {
			$labels[] = $inner_block->attributes['label'] ?? null;
		}

		return $labels;
	}

	public function test_slug_resolves_while_the_experiment_is_on() {
		$this->assertTrue(
			gutenberg_is_experiment_enabled( 'gutenberg-navigation-menu-slugs' ),
			'The test suite is expected to run with the experiment on.'
		);

		$this->assertSame(
			array( 'Header link' ),
			$this->get_resolved_link_labels( array( 'slug' => 'header' ) )
		);
	}

	public function test_slug_does_not_resolve_while_the_experiment_is_off() {
		$this->disable_experiments();

		$this->assertSame(
			array(),
			$this->get_resolved_link_labels( array( 'slug' => 'header' ) )
		);
	}

	/**
	 * Without the experiment a `slug` is ignored, so the `ref` beside it
	 * resolves, as it did before slug references existed.
	 */
	public function test_ref_still_resolves_while_the_experiment_is_off() {
		$this->disable_experiments();

		$this->assertSame(
			array( 'Footer link' ),
			$this->get_resolved_link_labels(
				array(
					'slug' => 'header',
					'ref'  => self::$footer_menu_id,
				)
			)
		);
	}

	public function test_ref_only_block_is_unaffected_by_the_experiment() {
		$this->disable_experiments();

		$this->assertSame(
			array( 'Header link' ),
			$this->get_resolved_link_labels(
				array( 'ref' => self::$header_menu_id )
			)
		);
	}

	/**
	 * A slug the experiment ignores is never resolved, so a site's filters
	 * are not asked about it either.
	 */
	public function test_slug_resolution_filter_does_not_run_while_the_experiment_is_off() {
		$this->disable_experiments();

		$filter = new MockAction();
		add_filter( 'block_core_navigation_resolve_menu_by_slug', array( $filter, 'filter' ) );

		try {
			$this->get_resolved_link_labels( array( 'slug' => 'header' ) );
		} finally {
			remove_filter( 'block_core_navigation_resolve_menu_by_slug', array( $filter, 'filter' ) );
		}

		$this->assertSame( 0, $filter->get_call_count() );
	}

	/**
	 * Without the experiment a slug only block renders the fallback, as a
	 * block with no reference does, rather than an empty navigation.
	 */
	public function test_slug_only_block_renders_the_fallback_while_the_experiment_is_off() {
		$this->disable_experiments();

		$with_slug    = do_blocks( '<!-- wp:navigation {"slug":"header"} /-->' );
		$without_slug = do_blocks( '<!-- wp:navigation /-->' );

		$this->assertStringNotContainsString( 'Header link', $with_slug );
		$this->assertSame(
			$this->strip_unique_ids( $without_slug ),
			$this->strip_unique_ids( $with_slug )
		);
	}

	/**
	 * Removes the IDs that differ between two renders of the same block.
	 *
	 * @param string $html The rendered markup.
	 * @return string The markup without unique IDs.
	 */
	private function strip_unique_ids( $html ) {
		// Unnamed navigations are numbered per render, see `get_unique_navigation_name()`.
		$html = preg_replace( '/aria-label="[^"]*\d+"/', 'aria-label="ID"', $html );

		return preg_replace( '/(modal|navigation|wp-block-navigation)-[0-9a-z-]*\d+/', '$1-ID', $html );
	}
}
