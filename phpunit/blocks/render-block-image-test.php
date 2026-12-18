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
	public function tear_down() {
		if ( get_block_bindings_source( 'test/source' ) ) {
			unregister_block_bindings_source( 'test/source' );
		}

		$this->remove_added_uploads();
		parent::tear_down();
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

	private function get_lightbox_metadata( $attachment_id, $src, $override = null ) {
		$attributes = array(
			'id'       => $attachment_id,
			'lightbox' => array( 'enabled' => true ),
		);
		$context    = array();
		if ( null !== $override ) {
			$attributes['metadata']       = array(
				'name'     => 'Image',
				'bindings' => array( '__default' => array( 'source' => 'core/pattern-overrides' ) ),
			);
			$context['pattern/overrides'] = array( 'Image' => $override );
		}

		$parsed_blocks = parse_blocks(
			sprintf(
				'<!-- wp:image %s --><figure class="wp-block-image"><img src="%s" alt="" class="wp-image-%d"/></figure><!-- /wp:image -->',
				wp_json_encode( $attributes ),
				esc_url( $src ),
				$attachment_id
			)
		);
		$block         = new WP_Block( $parsed_blocks[0], $context );
		$before        = wp_interactivity_state( 'core/image' )['metadata'] ?? array();
		$block->render();

		$metadata = array_diff_key( wp_interactivity_state( 'core/image' )['metadata'] ?? array(), $before );
		$this->assertCount( 1, $metadata );
		return reset( $metadata );
	}

	/**
	 * Returns the ID and URL saved in the post before a Media Library edit.
	 */
	private function create_edited_image( $size = 'full', $history = '[{"r":90}]' ) {
		require_once ABSPATH . 'wp-admin/includes/image-edit.php';

		$attachment_id = self::factory()->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg' );
		$original_src  = wp_get_attachment_image_url( $attachment_id, $size );
		$original_full = wp_get_attachment_url( $attachment_id );

		$_REQUEST['target']  = 'all';
		$_REQUEST['history'] = $history;
		wp_save_image( $attachment_id );
		$this->assertNotSame( $original_full, wp_get_attachment_url( $attachment_id ) );

		return array(
			'id'  => $attachment_id,
			'url' => $original_src,
		);
	}

	/**
	 * @covers ::block_core_image_render_lightbox
	 */
	public function test_lightbox_should_preserve_image_source_after_attachment_edit() {
		$original = $this->create_edited_image();
		$image    = $this->get_lightbox_metadata( $original['id'], $original['url'] );

		$this->assertSame( $original['url'], $image['uploadedSrc'] );
		$this->assertFalse( $image['lightboxSrcset'] );
		$this->assertSame( 'none', $image['targetWidth'] );
		$this->assertSame( 'none', $image['targetHeight'] );
	}

	/**
	 * @covers ::block_core_image_render_lightbox
	 */
	public function test_lightbox_should_preserve_overridden_url_after_attachment_edit() {
		$override = $this->create_edited_image();
		$image    = $this->get_lightbox_metadata( $override['id'] + 1, 'original.jpg', $override );

		$this->assertSame( $override['url'], $image['uploadedSrc'] );
	}

	/**
	 * @covers ::block_core_image_render_lightbox
	 */
	public function test_lightbox_should_respect_a_url_override_that_keeps_the_saved_id() {
		$attachment_id = self::factory()->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg' );
		$override      = array( 'url' => 'https://example.org/other.jpg' );
		$image         = $this->get_lightbox_metadata( $attachment_id, wp_get_attachment_url( $attachment_id ), $override );

		$this->assertSame( $override['url'], $image['uploadedSrc'] );
		$this->assertFalse( $image['lightboxSrcset'] );
	}

	/**
	 * @covers ::block_core_image_render_lightbox
	 */
	public function test_lightbox_should_use_full_size_for_an_overridden_id_with_a_rewritten_url() {
		$attachment_id = self::factory()->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg' );
		$full_src      = wp_get_attachment_url( $attachment_id );
		$override      = array(
			'id'  => $attachment_id,
			'url' => 'https://cdn.example.org/canola-300x225.webp',
		);
		$image         = $this->get_lightbox_metadata( $attachment_id + 1, 'original.jpg', $override );

		$this->assertSame( $full_src, $image['uploadedSrc'] );
		$this->assertStringContainsString( $full_src, $image['lightboxSrcset'] );
	}

	/**
	 * @covers ::block_core_image_render_lightbox
	 */
	public function test_lightbox_should_preserve_medium_image_after_a_smaller_crop() {
		$original = $this->create_edited_image( 'medium', '[{"c":{"x":10,"y":10,"w":100,"h":100}}]' );
		// The crop is too small to generate a new medium size, so the old one is still listed.
		$this->assertSame( $original['url'], wp_get_attachment_image_url( $original['id'], 'medium' ) );

		$image = $this->get_lightbox_metadata( $original['id'], $original['url'] );
		$this->assertSame( $original['url'], $image['uploadedSrc'] );
		$this->assertFalse( $image['lightboxSrcset'] );
	}

	/**
	 * @covers ::block_core_image_render_lightbox
	 */
	public function test_lightbox_should_preserve_edited_image_after_restoring_original() {
		$original   = $this->create_edited_image();
		$edited_src = wp_get_attachment_url( $original['id'] );
		wp_restore_image( $original['id'] );
		$this->assertSame( $original['url'], wp_get_attachment_url( $original['id'] ) );

		$image = $this->get_lightbox_metadata( $original['id'], $edited_src );
		$this->assertSame( $edited_src, $image['uploadedSrc'] );
		$this->assertFalse( $image['lightboxSrcset'] );
	}

	/**
	 * @covers ::block_core_image_render_lightbox
	 */
	public function test_lightbox_should_use_full_size_for_a_rewritten_url() {
		$attachment_id = self::factory()->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg' );
		$full_src      = wp_get_attachment_url( $attachment_id );
		$image         = $this->get_lightbox_metadata( $attachment_id, 'https://cdn.example.org/canola-300x225.webp?version=-e1234567890123' );

		$this->assertSame( $full_src, $image['uploadedSrc'] );
		$this->assertStringContainsString( $full_src, $image['lightboxSrcset'] );
	}

	/**
	 * @covers ::block_core_image_render_lightbox
	 */
	public function test_lightbox_should_enlarge_medium_image_from_current_edit() {
		$original   = $this->create_edited_image();
		$medium_src = wp_get_attachment_image_url( $original['id'], 'medium' );
		$full_src   = wp_get_attachment_url( $original['id'] );
		$this->assertNotSame( $full_src, $medium_src );

		$image = $this->get_lightbox_metadata( $original['id'], $medium_src );
		$this->assertSame( $full_src, $image['uploadedSrc'] );
		$this->assertStringContainsString( $full_src, $image['lightboxSrcset'] );
	}

	/**
	 * @covers ::block_core_image_render_lightbox
	 */
	public function test_lightbox_should_use_overridden_image_id() {
		$override = $this->create_edited_image();
		$image    = $this->get_lightbox_metadata( $override['id'] + 1, 'original.jpg', array( 'id' => $override['id'] ) );

		$this->assertSame( wp_get_attachment_url( $override['id'] ), $image['uploadedSrc'] );
	}

	/**
	 * An image overridden with a URL has an empty id. On an attachment page,
	 * an empty id must not resolve to the attachment shown on the page.
	 *
	 * @covers ::block_core_image_render_lightbox
	 */
	public function test_lightbox_should_use_img_src_when_overridden_image_id_is_empty() {
		$GLOBALS['post'] = get_post( self::factory()->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg' ) );
		$image           = $this->get_lightbox_metadata(
			123,
			'original.jpg',
			array(
				'id'  => '',
				'url' => 'https://example.com/override.jpg',
			)
		);
		unset( $GLOBALS['post'] );

		$this->assertSame( 'https://example.com/override.jpg', $image['uploadedSrc'] );
	}
}
