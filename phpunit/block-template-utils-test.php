<?php
/**
 * Tests the block template utilities added by Gutenberg.
 *
 * @package gutenberg
 */

/**
 * @group block-templates
 *
 * @covers ::gutenberg_apply_theme_templates_filter_to_block_templates
 */
class Gutenberg_Block_Template_Utils_Test extends WP_UnitTestCase {

	/**
	 * Whether a test switched to the block theme, so that `tear_down()` can
	 * switch back.
	 *
	 * @var bool
	 */
	private $switched_to_block_theme = false;

	public function tear_down() {
		if ( $this->switched_to_block_theme ) {
			remove_theme_support( 'block-templates' );
			switch_theme( WP_DEFAULT_THEME );
			$this->switched_to_block_theme = false;
		}

		parent::tear_down();
	}

	/**
	 * Switches to a block theme that registers custom templates through its
	 * `theme.json`, which is the list the `theme_templates` filter is applied
	 * to.
	 *
	 * `block-templates` support is added by hand because core adds it on
	 * `after_setup_theme`, which has already run by the time a test switches
	 * theme.
	 */
	private function switch_to_block_theme() {
		switch_theme( 'block-theme' );
		add_theme_support( 'block-templates' );
		$this->switched_to_block_theme = true;
	}

	/**
	 * Returns the slugs of the templates the post type can use.
	 *
	 * @param string $post_type Post type to query the templates for.
	 * @return string[] The template slugs.
	 */
	private function get_template_slugs_for( $post_type ) {
		return wp_list_pluck( get_block_templates( array( 'post_type' => $post_type ), 'wp_template' ), 'slug' );
	}

	/**
	 * Removes the theme's `page-home` template, for every post type.
	 *
	 * @param string[] $post_templates Template names keyed by template slug.
	 * @return string[] The templates without `page-home`.
	 */
	public function remove_page_home_template( $post_templates ) {
		unset( $post_templates['page-home'] );
		return $post_templates;
	}

	/**
	 * Removes the theme's `custom-hero-template` template from pages only.
	 *
	 * @param string[]     $post_templates Template names keyed by template slug.
	 * @param WP_Theme     $theme          The theme object.
	 * @param WP_Post|null $post           The post being edited, or null.
	 * @param string       $post_type      The post type the templates are for.
	 * @return string[] The templates the post type can use.
	 */
	public function remove_hero_template_from_pages( $post_templates, $theme, $post, $post_type ) {
		if ( 'page' === $post_type ) {
			unset( $post_templates['custom-hero-template'] );
		}
		return $post_templates;
	}

	/**
	 * The templates a post type can use must be the ones `theme_templates`
	 * allows, so that the editor's template picker does not offer a template
	 * that the posts endpoint rejects on save.
	 */
	public function test_theme_templates_filter_removes_a_template_from_the_post_type() {
		$this->switch_to_block_theme();

		$this->assertContains( 'page-home', $this->get_template_slugs_for( 'page' ), 'The template should be offered before it is filtered out.' );

		add_filter( 'theme_templates', array( $this, 'remove_page_home_template' ) );

		$this->assertNotContains( 'page-home', $this->get_template_slugs_for( 'page' ), 'A template removed by `theme_templates` should not be offered for the post type.' );
	}

	/**
	 * `theme_templates` filters the templates of one post type, so removing a
	 * template for one post type must leave the others alone.
	 */
	public function test_theme_templates_filter_is_applied_per_post_type() {
		$this->switch_to_block_theme();

		add_filter( 'theme_templates', array( $this, 'remove_hero_template_from_pages' ), 10, 4 );

		$this->assertNotContains( 'custom-hero-template', $this->get_template_slugs_for( 'page' ), 'The template should not be offered for the post type it was removed for.' );
		$this->assertContains( 'custom-hero-template', $this->get_template_slugs_for( 'post' ), 'The template should still be offered for the other post types.' );
	}

	/**
	 * A query without a `post_type`, which is what the site editor's template
	 * list asks for, is for every template rather than the ones a post can
	 * use, so `theme_templates` must leave it alone.
	 */
	public function test_theme_templates_filter_leaves_a_query_without_a_post_type_alone() {
		$this->switch_to_block_theme();

		add_filter( 'theme_templates', array( $this, 'remove_page_home_template' ) );

		$slugs = wp_list_pluck( get_block_templates( array(), 'wp_template' ), 'slug' );

		$this->assertContains( 'page-home', $slugs, "The site editor's template list should still hold every template." );
	}

	/**
	 * The post editor reads the templates a post can use from the templates
	 * endpoint, so the filtered list must reach it.
	 */
	public function test_templates_endpoint_applies_the_theme_templates_filter() {
		$this->switch_to_block_theme();
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );

		add_filter( 'theme_templates', array( $this, 'remove_page_home_template' ) );

		$request = new WP_REST_Request( 'GET', '/wp/v2/templates' );
		$request->set_param( 'post_type', 'page' );
		$slugs = wp_list_pluck( rest_get_server()->dispatch( $request )->get_data(), 'slug' );

		$this->assertNotContains( 'page-home', $slugs, 'A template removed by `theme_templates` should not be offered by the templates endpoint.' );
	}

	/**
	 * `WP_Theme::get_post_templates()` and `WP_Theme::get_page_templates()` both
	 * query the block templates again, so a request with nothing hooked to the
	 * filter should not reach them.
	 */
	public function test_does_not_query_the_templates_again_when_no_filter_is_registered() {
		$this->switch_to_block_theme();

		$calls = 0;

		add_filter(
			'get_block_templates',
			static function ( $query_result ) use ( &$calls ) {
				++$calls;

				return $query_result;
			},
			1
		);

		get_block_templates( array( 'post_type' => 'page' ), 'wp_template' );

		$this->assertSame( 1, $calls, 'The templates should be queried once when no filter is registered.' );
	}

	/**
	 * A callback on the filter is free to query the templates of a post type
	 * itself. That query must not run the filters again, which would not end.
	 */
	public function test_a_filter_that_queries_the_templates_does_not_run_again() {
		$this->switch_to_block_theme();

		$depth = 0;

		add_filter(
			'theme_templates',
			static function ( $templates ) use ( &$depth ) {
				++$depth;

				// Bail out rather than recurse without end if the guard regresses.
				if ( $depth < 5 ) {
					get_block_templates( array( 'post_type' => 'page' ), 'wp_template' );
				}

				return $templates;
			}
		);

		get_block_templates( array( 'post_type' => 'page' ), 'wp_template' );

		$this->assertSame( 1, $depth, 'The filter should not run again for the query its own callback makes.' );
	}
}
