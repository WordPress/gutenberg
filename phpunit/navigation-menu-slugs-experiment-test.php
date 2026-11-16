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
	 * The gate falls back to the `ref`, which is how the block behaved before
	 * slug references existed.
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

	/**
	 * A `ref` on its own never reaches the gate, so it is unaffected.
	 */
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
	 * The gate runs at priority 0 so that a site's own filters still get the
	 * last word on what a slug resolves to.
	 */
	public function test_a_later_filter_can_override_the_gate() {
		$this->disable_experiments();

		$footer_menu_id = self::$footer_menu_id;
		$filter         = static function () use ( $footer_menu_id ) {
			return get_post( $footer_menu_id );
		};

		add_filter( 'block_core_navigation_resolve_menu_by_slug', $filter );

		try {
			$this->assertSame(
				array( 'Footer link' ),
				$this->get_resolved_link_labels( array( 'slug' => 'header' ) )
			);
		} finally {
			remove_filter( 'block_core_navigation_resolve_menu_by_slug', $filter );
		}
	}
}
