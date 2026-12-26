<?php
/**
 * Tests for the Term Template block rendering.
 *
 * @package WordPress
 * @subpackage Blocks
 *
 * @group blocks
 */
class Tests_Blocks_RenderTermTemplateBlock extends WP_UnitTestCase {

	/**
	 * Categories that have a published post, in creation order.
	 *
	 * @var int[]
	 */
	private static $populated_category_ids = array();

	/**
	 * Posts created for the populated categories.
	 *
	 * @var int[]
	 */
	private static $post_ids = array();

	/**
	 * Categories without any posts.
	 *
	 * @var int[]
	 */
	private static $empty_category_ids = array();

	/**
	 * Creates six populated categories and two empty ones, named so that they
	 * sort predictably around each other and around the default category.
	 *
	 * @param WP_UnitTest_Factory $factory Test factory.
	 */
	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		for ( $i = 1; $i <= 6; $i++ ) {
			$category_id      = $factory->category->create( array( 'name' => sprintf( 'Populated %d', $i ) ) );
			self::$post_ids[] = $factory->post->create(
				array(
					'post_status'   => 'publish',
					'post_category' => array( $category_id ),
				)
			);

			self::$populated_category_ids[] = $category_id;
		}

		self::$empty_category_ids[] = $factory->category->create( array( 'name' => 'Empty category' ) );
		self::$empty_category_ids[] = $factory->category->create( array( 'name' => 'Quiet empty category' ) );
	}

	/**
	 * Removes the posts and categories created for the class.
	 */
	public static function wpTearDownAfterClass() {
		foreach ( self::$post_ids as $post_id ) {
			wp_delete_post( $post_id, true );
		}
		foreach ( array_merge( self::$populated_category_ids, self::$empty_category_ids ) as $category_id ) {
			wp_delete_term( $category_id, 'category' );
		}
	}

	/**
	 * Markup written by hand or shipped in a pattern can leave out `termQuery`
	 * keys. The renderer must then fall back to what the editor shows for such
	 * markup (ordered by name, ascending, empty terms included) instead of
	 * reading undefined keys.
	 *
	 * @covers ::gutenberg_render_block_core_term_template
	 */
	public function test_partial_term_query_falls_back_to_the_editor_defaults() {
		$markup = '<!-- wp:terms-query {"termQuery":{"taxonomy":"category","perPage":5}} --><!-- wp:term-template --><!-- wp:term-name /--><!-- /wp:term-template --><!-- /wp:terms-query -->';
		$output = do_blocks( $markup );

		$this->assertSame( 5, substr_count( $output, '<li class="wp-block-term ' ), 'Only perPage terms are rendered.' );
		$this->assertStringContainsString( 'Empty category', $output, 'Empty terms are rendered when hideEmpty is not set.' );

		preg_match_all( '/Populated \d/', $output, $matches );
		$this->assertSame(
			array( 'Populated 1', 'Populated 2', 'Populated 3', 'Populated 4' ),
			$matches[0],
			'Terms are ordered by name, ascending, when order and orderBy are not set.'
		);
	}

	/**
	 * Values present in the markup keep taking precedence over the fallbacks.
	 *
	 * @covers ::gutenberg_render_block_core_term_template
	 */
	public function test_explicit_term_query_values_are_kept() {
		$markup = '<!-- wp:terms-query {"termQuery":{"taxonomy":"category","perPage":2,"hideEmpty":true,"orderBy":"name","order":"desc"}} --><!-- wp:term-template --><!-- wp:term-name /--><!-- /wp:term-template --><!-- /wp:terms-query -->';
		$output = do_blocks( $markup );

		$this->assertSame( 2, substr_count( $output, '<li class="wp-block-term ' ), 'Only perPage terms are rendered.' );
		$this->assertStringNotContainsString( 'Quiet empty category', $output, 'Empty terms are hidden when hideEmpty is true.' );
		$this->assertStringContainsString( 'Populated 6', $output, 'Terms are ordered by name, descending.' );
		$this->assertStringNotContainsString( 'Populated 1', $output, 'Terms past perPage are not rendered.' );
	}

	/**
	 * A custom `termQuery` key has no effect by itself, but a callback can read
	 * it from the block context and turn it into a `get_terms()` argument. Only
	 * the block that has the key is changed.
	 *
	 * @covers ::gutenberg_render_block_core_term_template
	 */
	public function test_query_vars_filter_can_apply_a_custom_term_query_key() {
		$inner  = '<!-- wp:term-template --><!-- wp:term-name /--><!-- /wp:term-template -->';
		$custom = '<!-- wp:terms-query {"termQuery":{"taxonomy":"category","perPage":10,"nameLike":"Populated 3"}} -->' . $inner . '<!-- /wp:terms-query -->';
		$plain  = '<!-- wp:terms-query {"termQuery":{"taxonomy":"category","perPage":10}} -->' . $inner . '<!-- /wp:terms-query -->';

		$unfiltered = do_blocks( $plain );
		$this->assertSame( $unfiltered, do_blocks( $custom ), 'A custom key is ignored when no callback handles it.' );

		add_filter(
			'terms_query_block_query_vars',
			static function ( $query_args, $block ) {
				if ( isset( $block->context['termQuery']['nameLike'] ) ) {
					$query_args['name__like'] = $block->context['termQuery']['nameLike'];
				}
				return $query_args;
			},
			10,
			2
		);

		$output = do_blocks( $custom );
		$this->assertSame( 1, substr_count( $output, '<li class="wp-block-term ' ), 'Only the matching term is rendered.' );
		$this->assertStringContainsString( 'Populated 3', $output, 'The matching term is rendered.' );
		$this->assertSame( $unfiltered, do_blocks( $plain ), 'A block without the custom key is not changed.' );
	}

	/**
	 * The filter runs once per block, after the block has built its arguments.
	 *
	 * @covers ::gutenberg_render_block_core_term_template
	 */
	public function test_query_vars_filter_receives_the_final_arguments_and_the_block() {
		$filter = new MockAction();
		add_filter( 'terms_query_block_query_vars', array( $filter, 'filter' ), 10, 2 );

		do_blocks( '<!-- wp:terms-query {"termQuery":{"taxonomy":"category","perPage":2,"hideEmpty":true,"orderBy":"count","order":"desc"}} --><!-- wp:term-template --><!-- wp:term-name /--><!-- /wp:term-template --><!-- /wp:terms-query -->' );

		$this->assertSame( 1, $filter->get_call_count(), 'The filter runs once.' );

		list( $query_args, $block ) = $filter->get_args()[0];
		$this->assertSameSetsWithIndex(
			array(
				'number'     => 2,
				'order'      => 'desc',
				'orderby'    => 'count',
				'hide_empty' => true,
				'taxonomy'   => 'category',
				'parent'     => 0,
			),
			$query_args,
			'The filter receives the arguments built from the block.'
		);
		$this->assertInstanceOf( WP_Block::class, $block );
		$this->assertSame( 'core/term-template', $block->name );
	}
}
