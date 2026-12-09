<?php
/**
 * Post Featured Image block rendering tests.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests for the Post Featured Image block.
 *
 * @group blocks
 *
 * @covers ::gutenberg_render_block_core_post_featured_image
 */
class Render_Block_Post_Featured_Image_Test extends WP_UnitTestCase {

	/**
	 * @var int
	 */
	private static $post_id;

	/**
	 * @var int
	 */
	private static $attachment_id;

	public static function wpSetUpBeforeClass( $factory ) {
		self::$post_id       = $factory->post->create();
		self::$attachment_id = $factory->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg', self::$post_id );
		set_post_thumbnail( self::$post_id, self::$attachment_id );
	}

	public static function wpTearDownAfterClass() {
		wp_delete_post( self::$attachment_id, true );
	}

	/**
	 * Renders a Post Featured Image block and returns the image's class and style attributes.
	 *
	 * @param array $attributes Block attributes.
	 * @return array Class and style of the image.
	 */
	private function render_image_attributes( $attributes ) {
		$block = new WP_Block(
			array(
				'blockName' => 'core/post-featured-image',
				'attrs'     => $attributes,
			),
			array( 'postId' => self::$post_id )
		);

		$processor = new WP_HTML_Tag_Processor( $block->render() );
		$this->assertTrue( $processor->next_tag( 'img' ) );

		return array(
			'class' => $processor->get_attribute( 'class' ),
			'style' => $processor->get_attribute( 'style' ),
		);
	}

	public function test_shadow_follows_border_on_the_image() {
		$actual = $this->render_image_attributes(
			array(
				'style' => array(
					'border' => array(
						'radius' => '10px',
						'color'  => '#ff0000',
					),
					'shadow' => '1px 1px 1px #000',
				),
			)
		);

		$this->assertSame( 'has-border-color wp-post-image', $actual['class'] );
		$this->assertSame( 'border-color:#ff0000;border-radius:10px;object-fit:cover;box-shadow:1px 1px 1px #000;', $actual['style'] );
	}

	public function test_image_and_overlay_border_styles() {
		$block = new WP_Block(
			array(
				'blockName' => 'core/post-featured-image',
				'attrs'     => array(
					'dimRatio'    => 50,
					'borderColor' => 'accent-2',
					'style'       => array(
						'border' => array(
							'radius' => 5,
							'top'    => array(
								'style' => 'dashed',
								'width' => '3px',
							),
						),
						'shadow' => '10px 10px 5px #000000',
					),
				),
			),
			array( 'postId' => self::$post_id )
		);

		$processor = new WP_HTML_Tag_Processor( $block->render() );
		$this->assertTrue( $processor->next_tag( 'img' ) );
		$image = array(
			'class' => $processor->get_attribute( 'class' ),
			'style' => $processor->get_attribute( 'style' ),
		);
		$this->assertTrue( $processor->next_tag( 'span' ) );
		$overlay = array(
			'class' => $processor->get_attribute( 'class' ),
			'style' => $processor->get_attribute( 'style' ),
		);

		$this->assertSame(
			array(
				'class' => 'has-border-color has-accent-2-border-color wp-post-image',
				'style' => 'border-radius:5px;border-top-width:3px;border-top-style:dashed;object-fit:cover;box-shadow:10px 10px 5px #000000;',
			),
			$image
		);
		$this->assertSame(
			array(
				'class' => 'wp-block-post-featured-image__overlay has-border-color has-accent-2-border-color has-background-dim has-background-dim-50',
				'style' => 'border-radius:5px;border-top-width:3px;border-top-style:dashed',
			),
			$overlay
		);
	}

	/**
	 * Renders a Post Featured Image block for a post with an image in its
	 * content and no featured image.
	 *
	 * @param array $attributes    Block attributes.
	 * @param array $post_args     Optional. Overrides for the post.
	 * @param bool  $in_query_loop Optional. Whether to render with the context a
	 *                             Query block provides. Default true.
	 * @return string Rendered block.
	 */
	private function render_for_post_without_featured_image( $attributes, $post_args = array(), $in_query_loop = true ) {
		$post_id = self::factory()->post->create(
			array_merge(
				array(
					'post_content' => '<!-- wp:paragraph --><p>Intro</p><!-- /wp:paragraph --><!-- wp:image --><figure class="wp-block-image"><img src="https://example.org/first.jpg" alt="First"/></figure><!-- /wp:image --><!-- wp:image --><figure class="wp-block-image"><img src="https://example.org/second.jpg" alt="Second"/></figure><!-- /wp:image -->',
				),
				$post_args
			)
		);

		$context = array( 'postId' => $post_id );
		if ( $in_query_loop ) {
			$context['query'] = array( 'postType' => 'post' );
		}

		$block = new WP_Block(
			array(
				'blockName' => 'core/post-featured-image',
				'attrs'     => $attributes,
			),
			$context
		);

		return $block->render();
	}

	/**
	 * Sets global settings for an origin for the rest of the test.
	 *
	 * @param string $origin   Either 'theme' or 'user'.
	 * @param array  $settings Settings to merge in.
	 */
	private function set_global_settings( $origin, $settings ) {
		add_filter(
			'wp_theme_json_data_' . $origin,
			static function ( $theme_json ) use ( $settings ) {
				return $theme_json->update_with(
					array(
						'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
						'settings' => $settings,
					)
				);
			}
		);
		WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
	}

	public function tear_down() {
		remove_all_filters( 'wp_theme_json_data_theme' );
		remove_all_filters( 'wp_theme_json_data_user' );
		WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
		parent::tear_down();
	}

	/**
	 * Returns the src of the first image in rendered markup, or null.
	 *
	 * @param string $html Rendered markup.
	 * @return string|null Image src.
	 */
	private function get_image_src( $html ) {
		$processor = new WP_HTML_Tag_Processor( $html );
		return $processor->next_tag( 'img' ) ? $processor->get_attribute( 'src' ) : null;
	}

	public function test_renders_nothing_without_featured_image_or_fallback() {
		$this->assertSame( '', $this->render_for_post_without_featured_image( array() ) );
	}

	public function test_attribute_uses_first_image_from_post() {
		$html = $this->render_for_post_without_featured_image( array( 'useFirstImageFromPost' => true ) );
		$this->assertSame( 'https://example.org/first.jpg', $this->get_image_src( $html ) );
	}

	public function test_theme_block_setting_uses_first_image_from_post() {
		$this->set_global_settings(
			'theme',
			array(
				'blocks' => array(
					'core/post-featured-image' => array(
						'featuredImage' => array( 'fallback' => array( 'source' => 'firstImageInContent' ) ),
					),
				),
			)
		);

		$html = $this->render_for_post_without_featured_image( array() );
		$this->assertSame( 'https://example.org/first.jpg', $this->get_image_src( $html ) );
	}

	public function test_theme_top_level_setting_uses_first_image_from_post() {
		$this->set_global_settings(
			'theme',
			array(
				'featuredImage' => array( 'fallback' => array( 'source' => 'firstImageInContent' ) ),
			)
		);

		$html = $this->render_for_post_without_featured_image( array() );
		$this->assertSame( 'https://example.org/first.jpg', $this->get_image_src( $html ) );
	}

	public function test_attribute_false_overrides_theme_setting() {
		$this->set_global_settings(
			'theme',
			array(
				'blocks' => array(
					'core/post-featured-image' => array(
						'featuredImage' => array( 'fallback' => array( 'source' => 'firstImageInContent' ) ),
					),
				),
			)
		);

		$this->assertSame( '', $this->render_for_post_without_featured_image( array( 'useFirstImageFromPost' => false ) ) );
	}

	public function test_user_setting_overrides_theme_setting() {
		$this->set_global_settings(
			'theme',
			array(
				'blocks' => array(
					'core/post-featured-image' => array(
						'featuredImage' => array( 'fallback' => array( 'source' => 'firstImageInContent' ) ),
					),
				),
			)
		);
		$this->set_global_settings(
			'user',
			array(
				'blocks' => array(
					'core/post-featured-image' => array(
						'featuredImage' => array( 'fallback' => array( 'source' => 'none' ) ),
					),
				),
			)
		);

		$this->assertSame( '', $this->render_for_post_without_featured_image( array() ) );
	}

	public function test_user_setting_turns_fallback_on() {
		$this->set_global_settings(
			'user',
			array(
				'blocks' => array(
					'core/post-featured-image' => array(
						'featuredImage' => array( 'fallback' => array( 'source' => 'firstImageInContent' ) ),
					),
				),
			)
		);

		$html = $this->render_for_post_without_featured_image( array() );
		$this->assertSame( 'https://example.org/first.jpg', $this->get_image_src( $html ) );
	}

	public function test_attribute_true_wins_when_user_turns_setting_off() {
		$this->set_global_settings(
			'user',
			array(
				'blocks' => array(
					'core/post-featured-image' => array(
						'featuredImage' => array( 'fallback' => array( 'source' => 'none' ) ),
					),
				),
			)
		);

		$html = $this->render_for_post_without_featured_image( array( 'useFirstImageFromPost' => true ) );
		$this->assertSame( 'https://example.org/first.jpg', $this->get_image_src( $html ) );
	}

	public function test_featured_image_wins_over_fallback_setting() {
		$this->set_global_settings(
			'theme',
			array(
				'blocks' => array(
					'core/post-featured-image' => array(
						'featuredImage' => array( 'fallback' => array( 'source' => 'firstImageInContent' ) ),
					),
				),
			)
		);

		$block = new WP_Block(
			array( 'blockName' => 'core/post-featured-image' ),
			array( 'postId' => self::$post_id )
		);
		$this->assertStringContainsString( 'canola', (string) $this->get_image_src( $block->render() ) );
	}

	public function test_fallback_renders_nothing_when_post_has_no_image() {
		$html = $this->render_for_post_without_featured_image(
			array( 'useFirstImageFromPost' => true ),
			array( 'post_content' => '<!-- wp:paragraph --><p>No images here.</p><!-- /wp:paragraph -->' )
		);
		$this->assertSame( '', $html );
	}

	public function test_fallback_hides_image_of_password_protected_post() {
		$html = $this->render_for_post_without_featured_image(
			array( 'useFirstImageFromPost' => true ),
			array( 'post_password' => 'secret' )
		);
		$this->assertSame( '', $html );
	}

	public function test_setting_does_not_apply_outside_a_query_loop() {
		$this->set_global_settings(
			'theme',
			array(
				'blocks' => array(
					'core/post-featured-image' => array(
						'featuredImage' => array( 'fallback' => array( 'source' => 'firstImageInContent' ) ),
					),
				),
			)
		);

		$this->assertSame( '', $this->render_for_post_without_featured_image( array(), array(), false ) );
	}

	public function test_attribute_applies_outside_a_query_loop() {
		$html = $this->render_for_post_without_featured_image( array( 'useFirstImageFromPost' => true ), array(), false );
		$this->assertSame( 'https://example.org/first.jpg', $this->get_image_src( $html ) );
	}

	public function test_setting_applies_inside_a_rendered_query_loop() {
		$this->set_global_settings(
			'theme',
			array(
				'blocks' => array(
					'core/post-featured-image' => array(
						'featuredImage' => array( 'fallback' => array( 'source' => 'firstImageInContent' ) ),
					),
				),
			)
		);
		self::factory()->post->create(
			array(
				'post_title'   => 'AAA first by title',
				'post_content' => '<!-- wp:image --><figure class="wp-block-image"><img src="https://example.org/loop.jpg" alt=""/></figure><!-- /wp:image -->',
			)
		);

		// The Featured Image block sits in a Group, so the context has to reach nested blocks.
		$html = do_blocks( '<!-- wp:query {"query":{"perPage":1,"postType":"post","orderBy":"title","order":"asc","inherit":false}} --><div class="wp-block-query"><!-- wp:post-template --><!-- wp:group --><div class="wp-block-group"><!-- wp:post-featured-image /--></div><!-- /wp:group --><!-- /wp:post-template --></div><!-- /wp:query -->' );

		$this->assertSame( 'https://example.org/loop.jpg', $this->get_image_src( $html ) );
	}
}
