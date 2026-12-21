<?php
/**
 * Image block rendering tests.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests for the Image block.
 *
 * @group blocks
 */
class Tests_Blocks_Render_Image extends WP_UnitTestCase {
	/**
	 * Attachment used by the `sizes` tests.
	 *
	 * @var int
	 */
	private static $attachment_id;

	/**
	 * Filter that sets the theme's `layout.wideSize`.
	 *
	 * @var callable|null
	 */
	private $wide_size_filter;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		self::$attachment_id = $factory->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg' );
	}

	public static function wpTearDownAfterClass() {
		wp_delete_attachment( self::$attachment_id, true );
	}

	public function tear_down() {
		if ( get_block_bindings_source( 'test/source' ) ) {
			unregister_block_bindings_source( 'test/source' );
		}

		if ( $this->wide_size_filter ) {
			remove_filter( 'wp_theme_json_data_theme', $this->wide_size_filter );
			$this->wide_size_filter = null;
			WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
		}

		parent::tear_down();
	}

	/**
	 * Renders an Image block with the test attachment and the given align value.
	 *
	 * @param string|null $align     The block's `align` attribute.
	 * @param string|null $img_attrs Attributes for the `img` tag other than `src`. Defaults to the attachment class.
	 * @return string The rendered block.
	 */
	private function render_aligned_image( $align, $img_attrs = null ) {
		$attributes = null === $align ? array() : array( 'align' => $align );
		$img_attrs  = $img_attrs ?? 'class="wp-image-' . self::$attachment_id . '"';
		$url        = wp_get_attachment_image_url( self::$attachment_id, 'medium' );
		$content    = '<figure class="wp-block-image"><img src="' . $url . '" ' . $img_attrs . '/></figure>';
		$block      = new WP_Block( parse_blocks( '<!-- wp:image -->' )[0] );

		return gutenberg_render_block_core_image( $attributes, $content, $block );
	}

	/**
	 * Sets the theme's `layout.wideSize`.
	 *
	 * @param string $wide_size The wide size value.
	 */
	private function set_wide_size( $wide_size ) {
		$this->wide_size_filter = static function ( $theme_json ) use ( $wide_size ) {
			return $theme_json->update_with(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => array( 'layout' => array( 'wideSize' => $wide_size ) ),
				)
			);
		};
		add_filter( 'wp_theme_json_data_theme', $this->wide_size_filter );
		WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
	}

	/**
	 * @covers ::render_block_core_image
	 */
	public function test_full_aligned_image_gets_viewport_sizes() {
		$this->assertStringContainsString( 'sizes="100vw"', $this->render_aligned_image( 'full' ) );
	}

	/**
	 * @covers ::render_block_core_image
	 */
	public function test_wide_aligned_image_gets_theme_wide_size() {
		$this->set_wide_size( '1340px' );

		$this->assertStringContainsString( 'sizes="(max-width: 1340px) 100vw, 1340px"', $this->render_aligned_image( 'wide' ) );
	}

	/**
	 * @covers ::render_block_core_image
	 */
	public function test_wide_aligned_image_keeps_default_when_wide_size_is_not_px() {
		$this->set_wide_size( 'clamp(800px, 80vw, 1340px)' );

		$this->assertStringNotContainsString( 'sizes=', $this->render_aligned_image( 'wide' ) );
	}

	/**
	 * @covers ::render_block_core_image
	 */
	public function test_aligned_image_keeps_existing_sizes() {
		$rendered = $this->render_aligned_image( 'full', 'class="wp-image-' . self::$attachment_id . '" sizes="50vw"' );

		$this->assertStringContainsString( 'sizes="50vw"', $rendered );
		$this->assertStringNotContainsString( '100vw', $rendered );
	}

	/**
	 * @covers ::render_block_core_image
	 */
	public function test_aligned_image_without_attachment_class_gets_no_sizes() {
		$this->assertStringNotContainsString( 'sizes=', $this->render_aligned_image( 'full', 'class="external"' ) );
	}

	/**
	 * @covers ::render_block_core_image
	 */
	public function test_unaligned_and_center_images_get_no_sizes() {
		$this->set_wide_size( '1340px' );

		$this->assertStringNotContainsString( 'sizes=', $this->render_aligned_image( null ), 'No alignment' );
		$this->assertStringNotContainsString( 'sizes=', $this->render_aligned_image( 'center' ), 'Center alignment' );
	}

	/**
	 * A `wp_calculate_image_sizes` filter at the default priority overrides the aligned value.
	 *
	 * @covers ::render_block_core_image
	 */
	public function test_aligned_sizes_can_be_filtered() {
		$filter = static function () {
			return '(max-width: 740px) 89vw, 740px';
		};
		add_filter( 'wp_calculate_image_sizes', $filter );
		$rendered = $this->render_aligned_image( 'full' );
		remove_filter( 'wp_calculate_image_sizes', $filter );

		$this->assertStringContainsString( 'sizes="(max-width: 740px) 89vw, 740px"', $rendered );
	}

	/**
	 * Returning false from `wp_calculate_image_sizes` still turns off responsive images.
	 *
	 * @covers ::render_block_core_image
	 */
	public function test_aligned_image_stays_unresponsive_when_sizes_are_disabled() {
		foreach ( array( PHP_INT_MIN, 1, 10 ) as $priority ) {
			add_filter( 'wp_calculate_image_sizes', '__return_false', $priority );
			$filtered = wp_filter_content_tags( $this->render_aligned_image( 'full' ) );
			remove_filter( 'wp_calculate_image_sizes', '__return_false', $priority );

			$this->assertStringNotContainsString( 'sizes=', $filtered, "Priority $priority" );
			$this->assertStringNotContainsString( 'srcset=', $filtered, "Priority $priority" );
		}
	}

	/**
	 * No `sizes` is added where core adds no `srcset`.
	 *
	 * @covers ::render_block_core_image
	 */
	public function test_aligned_image_gets_no_sizes_without_srcset() {
		add_filter( 'wp_calculate_image_srcset', '__return_false' );
		$filtered = wp_filter_content_tags( $this->render_aligned_image( 'full' ) );
		remove_filter( 'wp_calculate_image_srcset', '__return_false' );

		$this->assertStringNotContainsString( 'sizes=', $filtered );
	}

	/**
	 * An image edited after insertion keeps the old file in its markup and gets no `srcset`.
	 *
	 * @covers ::render_block_core_image
	 */
	public function test_edited_image_gets_no_aligned_sizes() {
		$meta           = wp_get_attachment_metadata( self::$attachment_id );
		$edited         = $meta;
		$edited['file'] = preg_replace( '/\.jpg$/', '-e1700000000000.jpg', $meta['file'] );
		wp_update_attachment_metadata( self::$attachment_id, $edited );
		$rendered = $this->render_aligned_image( 'full' );
		wp_update_attachment_metadata( self::$attachment_id, $meta );

		$this->assertStringNotContainsString( 'sizes=', $rendered );
	}

	/**
	 * Core adds `srcset` next to the block's `sizes`, and `auto` in front of it for lazy images.
	 *
	 * @covers ::render_block_core_image
	 */
	public function test_content_filter_keeps_aligned_sizes() {
		$attrs    = 'class="wp-image-' . self::$attachment_id . '" width="300" height="225" loading="lazy"';
		$filtered = wp_filter_content_tags( $this->render_aligned_image( 'full', $attrs ) );

		$this->assertStringContainsString( 'srcset=', $filtered );
		$this->assertStringContainsString( 'sizes="auto, 100vw"', $filtered );
	}

	/**
	 * @covers ::render_block_core_image
	 */
	public function test_should_render_block_core_image_when_src_is_defined() {
		$attributes    = array();
		$content       = '<figure class="wp-block-image"><img src="http://' . WP_TESTS_DOMAIN . '/wp-content/uploads/2021/04/canola.jpg" aria-label="test render"/></figure>';
		$parsed_blocks = parse_blocks(
			'<!-- wp:image -->'
		);
		$parsed_block  = $parsed_blocks[0];
		$block         = new WP_Block( $parsed_block );

		$rendered_block = gutenberg_render_block_core_image( $attributes, $content, $block );
		$this->assertStringContainsString( 'aria-label="test render"', $rendered_block );
	}

	/**
	 * @covers ::render_block_core_image
	 */
	public function test_should_not_render_block_core_image_when_src_is_not_defined() {
		$attributes    = array();
		$content       = '<figure class="wp-block-image"><img /></figure>';
		$parsed_blocks = parse_blocks(
			'<!-- wp:image -->'
		);
		$parsed_block  = $parsed_blocks[0];
		$block         = new WP_Block( $parsed_block );

		$rendered_block = gutenberg_render_block_core_image( $attributes, $content, $block );
		$this->assertSame( '', $rendered_block );
	}

	/**
	 * @covers ::render_block_core_image
	 */
	public function test_should_not_render_block_core_image_when_src_is_empty_string() {
		$attributes    = array();
		$content       = '<figure class="wp-block-image"><img src=""/></figure>';
		$parsed_blocks = parse_blocks(
			'<!-- wp:image -->'
		);
		$parsed_block  = $parsed_blocks[0];
		$block         = new WP_Block( $parsed_block );

		$rendered_block = gutenberg_render_block_core_image( $attributes, $content, $block );
		$this->assertSame( '', $rendered_block );
	}

	public function test_should_use_image_id_from_block_bindings_in_classname() {
		register_block_bindings_source(
			'test/source',
			array(
				'label'              => array( 'label' => 'Test Source' ),
				'get_value_callback' => function () {
					return 123;
				},
			)
		);

		$attributes    = array(
			'metadata' => array(
				'bindings' => array(
					'id' => array(
						'source' => 'test/source',
					),
				),
			),
			'id'       => 456,
		);
		$content       = '<figure class="wp-block-image"><img class="wp-image-123" src="canola.jpg"/></figure>';
		$parsed_blocks = parse_blocks(
			'<!-- wp:image -->'
		);
		$parsed_block  = $parsed_blocks[0];
		$block         = new WP_Block( $parsed_block );

		$rendered_block = gutenberg_render_block_core_image( $attributes, $content, $block );
		$this->assertSame( '<figure class="wp-block-image"><img class="wp-image-456" src="canola.jpg"/></figure>', $rendered_block );
	}

	public function test_should_keep_figcaption_if_it_is_not_empty() {
		$content       = '<figure class="wp-block-image"><img src="canola.jpg"/><figcaption class="wp-element-caption">Image caption</figcaption></figure>';
		$parsed_blocks = parse_blocks(
			'<!-- wp:image -->'
		);
		$parsed_block  = $parsed_blocks[0];
		$block         = new WP_Block( $parsed_block );

		$rendered_block = gutenberg_render_block_core_image( array(), $content, $block );
		$this->assertSame( '<figure class="wp-block-image"><img src="canola.jpg"/><figcaption class="wp-element-caption">Image caption</figcaption></figure>', $rendered_block );
	}

	public function test_should_remove_figcaption_when_caption_is_empty() {
		$attributes    = array(
			'caption' => '',
		);
		$content       = '<figure class="wp-block-image"><img src="canola.jpg"/><figcaption class="wp-element-caption"></figcaption></figure>';
		$parsed_blocks = parse_blocks(
			'<!-- wp:image -->'
		);
		$parsed_block  = $parsed_blocks[0];
		$block         = new WP_Block( $parsed_block );

		$rendered_block = gutenberg_render_block_core_image( $attributes, $content, $block );
		$this->assertSame( '<figure class="wp-block-image"><img src="canola.jpg"/></figure>', $rendered_block );
	}

	/**
	 * Ensures `$`/`\` sequences in image attributes (e.g. a price in the alt
	 * text, or a filename containing `$1`) are not interpreted as regular
	 * expression backreferences when the lightbox trigger button is injected.
	 *
	 * The lightbox button is added by the `render_block_core/image` filter, so
	 * the block must be rendered through `WP_Block::render()` for the filter to
	 * run — calling the render callback directly does not exercise this path.
	 *
	 * @covers ::block_core_image_render_lightbox
	 */
	public function test_should_not_treat_dollar_sequences_in_img_as_backreferences_in_lightbox() {
		$content = '<figure class="wp-block-image"><img src="http://' . WP_TESTS_DOMAIN . '/wp-content/uploads/2021/04/price-$1-canola.jpg" alt="Only $1 today"/></figure>';

		$parsed_blocks = parse_blocks( '<!-- wp:image {"lightbox":{"enabled":true}} -->' . $content . '<!-- /wp:image -->' );
		$parsed_block  = $parsed_blocks[0];
		$block         = new WP_Block( $parsed_block );

		$rendered_block = $block->render();

		// The lightbox trigger button should have been injected.
		$this->assertStringContainsString(
			'class="lightbox-trigger"',
			$rendered_block,
			'The lightbox trigger button was not injected, so the regression path was not exercised.'
		);

		// The `$1` sequences must survive unchanged in both alt and src.
		$this->assertStringContainsString(
			'alt="Only $1 today"',
			$rendered_block,
			'The alt text containing "$1" was corrupted by backreference interpretation.'
		);
		$this->assertStringContainsString(
			'price-$1-canola.jpg',
			$rendered_block,
			'The src filename containing "$1" was corrupted by backreference interpretation.'
		);

		remove_all_filters( 'render_block_core/image' );
	}

	/**
	 * @covers ::block_core_image_render_lightbox
	 */
	public function test_lightbox_should_use_overridden_image_id() {
		$attachment_id = self::factory()->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg' );
		$parsed_blocks = parse_blocks( '<!-- wp:image {"id":123,"lightbox":{"enabled":true},"metadata":{"name":"Image","bindings":{"__default":{"source":"core/pattern-overrides"}}}} --><figure class="wp-block-image"><img src="original.jpg" alt=""/></figure><!-- /wp:image -->' );
		$block         = new WP_Block( $parsed_blocks[0], array( 'pattern/overrides' => array( 'Image' => array( 'id' => $attachment_id ) ) ) );

		$block->render();
		remove_all_filters( 'render_block_core/image' );

		$metadata = wp_interactivity_state( 'core/image' )['metadata'];
		$this->assertSame( wp_get_attachment_url( $attachment_id ), end( $metadata )['uploadedSrc'] );
	}

	/**
	 * An image overridden with a URL has an empty id. On an attachment page,
	 * an empty id must not resolve to the attachment shown on the page.
	 *
	 * @covers ::block_core_image_render_lightbox
	 */
	public function test_lightbox_should_use_img_src_when_overridden_image_id_is_empty() {
		$GLOBALS['post'] = get_post( self::factory()->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg' ) );
		$parsed_blocks   = parse_blocks( '<!-- wp:image {"id":123,"lightbox":{"enabled":true},"metadata":{"name":"Image","bindings":{"__default":{"source":"core/pattern-overrides"}}}} --><figure class="wp-block-image"><img src="original.jpg" alt=""/></figure><!-- /wp:image -->' );
		$block           = new WP_Block(
			$parsed_blocks[0],
			array(
				'pattern/overrides' => array(
					'Image' => array(
						'id'  => '',
						'url' => 'https://example.com/override.jpg',
					),
				),
			)
		);

		$block->render();
		remove_all_filters( 'render_block_core/image' );
		unset( $GLOBALS['post'] );

		$metadata = wp_interactivity_state( 'core/image' )['metadata'];
		$this->assertSame( 'https://example.com/override.jpg', end( $metadata )['uploadedSrc'] );
	}
}
