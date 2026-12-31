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

	public function test_first_image_fallback_skips_password_protected_post() {
		$content = '<!-- wp:image --><figure class="wp-block-image"><img src="https://example.org/first.jpg" alt=""/></figure><!-- /wp:image -->';
		$render  = static function ( $post_id ) {
			$block = new WP_Block(
				array(
					'blockName' => 'core/post-featured-image',
					'attrs'     => array( 'useFirstImageFromPost' => true ),
				),
				array( 'postId' => $post_id )
			);
			return $block->render();
		};

		$open_post      = self::factory()->post->create( array( 'post_content' => $content ) );
		$protected_post = self::factory()->post->create(
			array(
				'post_content'  => $content,
				'post_password' => 'secret',
			)
		);

		$this->assertStringContainsString( 'https://example.org/first.jpg', $render( $open_post ) );
		$this->assertSame( '', $render( $protected_post ) );
	}

	/**
	 * @dataProvider data_first_image_fallback_attributes
	 *
	 * @param string $content_alt    Alt text of the image in the post content.
	 * @param string $content_class  Class of the image in the post content.
	 * @param array  $attributes     Block attributes.
	 * @param string $expected_alt   Expected alt text.
	 * @param string $expected_class Expected class.
	 */
	public function test_first_image_fallback_gets_the_block_alt_text_and_border_classes( $content_alt, $content_class, $attributes, $expected_alt, $expected_class ) {
		$post_id = self::factory()->post->create(
			array(
				'post_title'   => 'Linked post',
				'post_content' => '<!-- wp:image --><figure class="wp-block-image"><img src="https://example.org/first.jpg" alt="' . $content_alt . '" class="' . $content_class . '"/></figure><!-- /wp:image -->',
			)
		);
		$block   = new WP_Block(
			array(
				'blockName' => 'core/post-featured-image',
				'attrs'     => array( 'useFirstImageFromPost' => true ) + $attributes,
			),
			array( 'postId' => $post_id )
		);

		$processor = new WP_HTML_Tag_Processor( $block->render() );
		$this->assertTrue( $processor->next_tag( 'img' ) );
		$this->assertSame( $expected_alt, $processor->get_attribute( 'alt' ) );
		$this->assertSame( $expected_class, $processor->get_attribute( 'class' ) );
	}

	public function data_first_image_fallback_attributes() {
		return array(
			'linked, empty alt'                         => array( '', 'wp-image-1', array( 'isLink' => true ), 'Linked post', 'wp-image-1' ),
			'linked, alt text'                          => array( 'A cat', 'wp-image-1', array( 'isLink' => true ), 'Linked post', 'wp-image-1' ),
			'unlinked, alt text'                        => array( 'A cat', 'wp-image-1', array(), 'A cat', 'wp-image-1' ),
			'unlinked, empty alt'                       => array( '', 'wp-image-1', array(), '', 'wp-image-1' ),
			'block border color'                        => array( '', 'wp-image-1', array( 'borderColor' => 'accent-2' ), '', 'wp-image-1 has-border-color has-accent-2-border-color' ),
			'block border color replaces the image\'s'  => array( '', 'wp-image-1 has-border-color has-accent-6-border-color', array( 'borderColor' => 'accent-2' ), '', 'wp-image-1 has-border-color has-accent-2-border-color' ),
			'custom border color replaces the image\'s' => array( '', 'wp-image-1 has-border-color has-accent-6-border-color', array( 'style' => array( 'border' => array( 'color' => '#ff0000' ) ) ), '', 'wp-image-1 has-border-color' ),
			'no block border color keeps the image\'s'  => array( '', 'wp-image-1 has-border-color has-accent-6-border-color', array(), '', 'wp-image-1 has-border-color has-accent-6-border-color' ),
		);
	}
}
