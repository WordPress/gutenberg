<?php
/**
 * Media & Text block rendering tests.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests for the Media & Text block.
 *
 * @group blocks
 *
 * @covers ::render_block_core_media_text
 */
class Render_Block_MediaText_Test extends WP_UnitTestCase {

	/**
	 * Post object.
	 *
	 * @var WP_Post
	 */
	protected static $post;

	/**
	 * Attachment id.
	 *
	 * @var int
	 */
	protected static $attachment_id;

	/**
	 * Setup method.
	 */
	public static function wpSetUpBeforeClass() {
		self::$post = self::factory()->post->create_and_get();
		$file       = DIR_TESTDATA . '/images/canola.jpg';

		self::$attachment_id = self::factory()->attachment->create_upload_object(
			$file,
			self::$post->ID,
			array(
				'post_mime_type' => 'image/jpeg',
			)
		);

		set_post_thumbnail( self::$post, self::$attachment_id );
	}

	/**
	 * Tear down method.
	 */
	public static function wpTearDownAfterClass() {
		wp_delete_post( self::$post->ID, true );
		wp_delete_post( self::$attachment_id, true );
	}

	/**
	 * Helper method for $wp_query.
	 */
	public static function setup_query() {
		global $wp_query;
		$wp_query->in_the_loop = true;
		$wp_query->post        = self::$post;
		$wp_query->posts       = array( self::$post );
		$GLOBALS['post']       = self::$post;
	}

	/**
	 * Test gutenberg_render_block_core_media_text with the featured image on the left.
	 */
	public function test_render_block_core_media_text_featured_image() {
		self::setup_query();

		$content = '<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media"></figure><div class="wp-block-media-text__content"><p></p></div></div>';

		// Assert that the rendered block contains the featured image.
		$attributes = array(
			'useFeaturedImage' => true,
		);
		$rendered   = gutenberg_render_block_core_media_text( $attributes, $content );
		$this->assertStringContainsString( '<img alt="" src="' . wp_get_attachment_image_url( self::$attachment_id, 'full' ) . '"', $rendered );

		// Assert that the rendered block contains the featured image as an image element,
		// when image fill is true.
		$attributes = array(
			'useFeaturedImage' => true,
			'imageFill'        => true,
		);
		$rendered   = gutenberg_render_block_core_media_text( $attributes, $content );
		$this->assertStringContainsString( '<img alt="" src="' . wp_get_attachment_image_url( self::$attachment_id, 'full' ) . '"', $rendered );
	}

	/**
	 * Test gutenberg_render_block_core_media_text with the featured image on the left,
	 * and a second media & text block nested inside the content area.
	 */
	public function test_render_block_core_media_text_featured_image_nested() {
		self::setup_query();
		$content = '<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media"></figure><div class="wp-block-media-text__content"><div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media"></figure><div class="wp-block-media-text__content"><p></p></div></div></div></div>';

		// Assert that the rendered block contains the featured image.
		$attributes = array(
			'useFeaturedImage' => true,
		);
		$rendered   = gutenberg_render_block_core_media_text( $attributes, $content );
		$this->assertStringContainsString( '<img alt="" src="' . wp_get_attachment_image_url( self::$attachment_id, 'full' ) . '"', $rendered );

		// Assert that the rendered block contains the featured image as an image element,
		// when image fill is true.
		$attributes = array(
			'useFeaturedImage' => true,
			'imageFill'        => true,
		);
		$rendered   = gutenberg_render_block_core_media_text( $attributes, $content );
		$this->assertStringContainsString( '<img alt="" src="' . wp_get_attachment_image_url( self::$attachment_id, 'full' ) . '"', $rendered );
	}

	/**
	 * Test gutenberg_render_block_core_media_text with the featured image on the right.
	 */
	public function test_render_block_core_media_text_featured_image_media_on_right() {
		self::setup_query();

		$content = '<div class="wp-block-media-text has-media-on-the-right is-stacked-on-mobile"><div class="wp-block-media-text__content"><p></p></div><figure class="wp-block-media-text__media"></figure></div>';

		// Assert that the rendered block contains the featured image when media is on the right.
		$attributes = array(
			'useFeaturedImage' => true,
			'mediaPosition'    => 'right',
		);
		$rendered   = gutenberg_render_block_core_media_text( $attributes, $content );
		$this->assertStringContainsString( '<img alt="" src="' . wp_get_attachment_image_url( self::$attachment_id, 'full' ) . '"', $rendered );

		// Assert that the rendered block contains the featured image as an image element,
		// when image fill is true and the media is on the right.
		$attributes = array(
			'useFeaturedImage' => true,
			'mediaPosition'    => 'right',
			'imageFill'        => true,
		);
		$rendered   = gutenberg_render_block_core_media_text( $attributes, $content );
		$this->assertStringContainsString( '<img alt="" src="' . wp_get_attachment_image_url( self::$attachment_id, 'full' ) . '"', $rendered );
	}

	/**
	 * Test gutenberg_render_block_core_media_text with the featured image on the right,
	 * and a second media & text block nested inside the content area.
	 */
	public function test_render_block_core_media_text_featured_image_media_on_right_nested() {
		self::setup_query();

		$content = '<div class="wp-block-media-text has-media-on-the-right is-stacked-on-mobile"><div class="wp-block-media-text__content"><div class="wp-block-media-text is-stacked-on-mobile"><div class="wp-block-media-text__content"><p></p></div><figure class="wp-block-media-text__media"></figure></div></div><figure class="wp-block-media-text__media"></figure></div>';

		// Assert that the rendered block contains the featured image when media is on the right.
		$attributes = array(
			'useFeaturedImage' => true,
			'mediaPosition'    => 'right',
		);

		$rendered = gutenberg_render_block_core_media_text( $attributes, $content );
		$this->assertStringContainsString( '<img alt="" src="' . wp_get_attachment_image_url( self::$attachment_id, 'full' ) . '"', $rendered );

		// Assert that the rendered block contains the featured image as an image element,
		// when image fill is true and the media is on the right.
		$attributes = array(
			'useFeaturedImage' => true,
			'mediaPosition'    => 'right',
			'imageFill'        => true,
		);

		$rendered = gutenberg_render_block_core_media_text( $attributes, $content );
		$this->assertStringContainsString( '<img alt="" src="' . wp_get_attachment_image_url( self::$attachment_id, 'full' ) . '"', $rendered );
	}
	/**
	 * Test gutenberg_render_block_core_media_text when the media wrapper carries
	 * the `is-aspect-ratio-aware` class added by the current block version.
	 */
	public function test_render_block_core_media_text_featured_image_aspect_ratio_aware() {
		$this->setup_query();

		$content = '<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media is-aspect-ratio-aware"></figure><div class="wp-block-media-text__content"><p></p></div></div>';

		$attributes = array(
			'useFeaturedImage' => true,
		);
		$rendered   = gutenberg_render_block_core_media_text( $attributes, $content );
		$this->assertStringContainsString( '<img alt="" src="' . wp_get_attachment_image_url( self::$attachment_id, 'full' ) . '"', $rendered );

		// The class must survive so the paired `object-fit` still applies.
		$this->assertStringContainsString( 'is-aspect-ratio-aware', $rendered );
	}

	/**
	 * Test that a focal point reaches the injected featured image when the
	 * ratio can come from Global Styles, and only for blocks saved with the
	 * aspect ratio support.
	 */
	public function test_render_block_core_media_text_featured_image_focal_point_without_block_aspect_ratio() {
		$this->setup_query();

		$content = '<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media is-aspect-ratio-aware"></figure><div class="wp-block-media-text__content"><p></p></div></div>';

		$attributes = array(
			'useFeaturedImage' => true,
			'focalPoint'       => array(
				'x' => 0.25,
				'y' => 0.75,
			),
		);
		$rendered   = gutenberg_render_block_core_media_text( $attributes, $content );
		$this->assertStringContainsString( 'object-position:25% 75%', $rendered );
		$this->assertStringNotContainsString( 'aspect-ratio:', $rendered );

		// Without a focal point no empty style attribute is added.
		unset( $attributes['focalPoint'] );
		$rendered = gutenberg_render_block_core_media_text( $attributes, $content );
		$this->assertStringNotContainsString( 'style=', $rendered );

		// Older markup without the class is left alone.
		$attributes['focalPoint'] = array(
			'x' => 0.25,
			'y' => 0.75,
		);
		$legacy_content           = '<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media"></figure><div class="wp-block-media-text__content"><p></p></div></div>';
		$rendered                 = gutenberg_render_block_core_media_text( $attributes, $legacy_content );
		$this->assertStringNotContainsString( 'object-position', $rendered );
	}

	/**
	 * Test that an aspect ratio set on the block reaches the injected featured image.
	 */
	public function test_render_block_core_media_text_featured_image_aspect_ratio() {
		$this->setup_query();

		$content = '<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media is-aspect-ratio-aware"></figure><div class="wp-block-media-text__content"><p></p></div></div>';

		$attributes = array(
			'useFeaturedImage' => true,
			'style'            => array(
				'dimensions' => array(
					'aspectRatio' => '16/9',
				),
			),
		);
		$rendered   = gutenberg_render_block_core_media_text( $attributes, $content );
		$this->assertStringContainsString( 'aspect-ratio:16/9', $rendered );
		$this->assertStringContainsString( 'has-aspect-ratio', $rendered );

		// A focal point is carried alongside the ratio, matching the JS `save`.
		$attributes['focalPoint'] = array(
			'x' => 0.25,
			'y' => 0.75,
		);
		$rendered                 = gutenberg_render_block_core_media_text( $attributes, $content );
		$this->assertStringContainsString( 'object-position:25% 75%', $rendered );

		// "Original" adds nothing. The block is saved without the
		// `is-aspect-ratio-aware` class, so a ratio from Global Styles is not
		// applied either.
		$content    = '<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media"></figure><div class="wp-block-media-text__content"><p></p></div></div>';
		$attributes = array(
			'useFeaturedImage' => true,
			'style'            => array(
				'dimensions' => array(
					'aspectRatio' => 'auto',
				),
			),
		);
		$rendered   = gutenberg_render_block_core_media_text( $attributes, $content );
		$this->assertStringNotContainsString( 'aspect-ratio', $rendered );
	}

	/**
	 * Test that an aspect ratio turns "Crop image to fill" off, as in the JS `save`.
	 */
	public function test_render_block_core_media_text_featured_image_aspect_ratio_with_image_fill() {
		$this->setup_query();

		$content = '<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media is-aspect-ratio-aware"></figure><div class="wp-block-media-text__content"><p></p></div></div>';

		$attributes = array(
			'useFeaturedImage' => true,
			'imageFill'        => true,
			'style'            => array(
				'dimensions' => array(
					'aspectRatio' => '4/3',
				),
			),
		);
		$rendered   = gutenberg_render_block_core_media_text( $attributes, $content );
		$this->assertStringContainsString( 'aspect-ratio:4/3', $rendered );
		$this->assertStringNotContainsString( 'is-image-fill-element', $rendered );
	}

	/**
	 * Test that a numeric aspect ratio is applied, as in the editor.
	 *
	 * @dataProvider data_numeric_aspect_ratios
	 *
	 * @param int|float $aspect_ratio The aspect ratio.
	 */
	public function test_render_block_core_media_text_featured_image_numeric_aspect_ratio( $aspect_ratio ) {
		$this->setup_query();

		$content = '<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media is-aspect-ratio-aware"></figure><div class="wp-block-media-text__content"><p></p></div></div>';

		$attributes = array(
			'useFeaturedImage' => true,
			'style'            => array(
				'dimensions' => array(
					'aspectRatio' => $aspect_ratio,
				),
			),
		);
		$rendered   = gutenberg_render_block_core_media_text( $attributes, $content );
		$this->assertStringContainsString( 'aspect-ratio:' . $aspect_ratio, $rendered );
		$this->assertStringContainsString( 'has-aspect-ratio', $rendered );
	}

	/**
	 * Data provider for the numeric aspect ratio test.
	 *
	 * @return array[]
	 */
	public function data_numeric_aspect_ratios() {
		return array(
			'integer' => array( 1 ),
			'float'   => array( 1.5 ),
		);
	}

	/**
	 * Test that an aspect ratio that is neither a string nor a number is ignored.
	 */
	public function test_render_block_core_media_text_featured_image_invalid_aspect_ratio() {
		$this->setup_query();

		$content = '<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media is-aspect-ratio-aware"></figure><div class="wp-block-media-text__content"><p></p></div></div>';

		$attributes = array(
			'useFeaturedImage' => true,
			'style'            => array(
				'dimensions' => array(
					'aspectRatio' => array( '16/9' ),
				),
			),
		);
		$rendered   = gutenberg_render_block_core_media_text( $attributes, $content );
		$this->assertStringNotContainsString( 'aspect-ratio:', $rendered );
		$this->assertStringNotContainsString( 'has-aspect-ratio', $rendered );
	}
}
