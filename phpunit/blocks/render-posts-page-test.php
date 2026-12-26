<?php
/**
 * Tests post blocks in the posts page template.
 *
 * @package gutenberg
 */

class Tests_Render_Posts_Page extends WP_UnitTestCase {
	private $page_id;

	public function set_up() {
		parent::set_up();
		switch_theme( 'block-theme' );

		$this->page_id = self::factory()->post->create(
			array(
				'post_type'    => 'page',
				'post_title'   => 'Blog',
				'post_excerpt' => 'Blog introduction',
			)
		);
		foreach ( array( 'First', 'Second' ) as $label ) {
			self::factory()->post->create(
				array(
					'post_title'   => "$label article",
					'post_excerpt' => "$label summary",
				)
			);
		}

		update_option( 'show_on_front', 'page' );
		update_option( 'page_on_front', self::factory()->post->create( array( 'post_type' => 'page' ) ) );
		update_option( 'page_for_posts', $this->page_id );
		$this->go_to( get_permalink( $this->page_id ) );
	}

	public function test_shows_page_title_and_featured_image_outside_the_loop() {
		$image_id = self::factory()->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg', $this->page_id );
		set_post_thumbnail( $this->page_id, $image_id );

		$html = do_blocks( '<!-- wp:post-title /--><!-- wp:post-featured-image /-->' );

		$this->assertStringContainsString( '>Blog</h2>', $html );
		$this->assertStringContainsString( 'src="' . wp_get_attachment_image_url( $image_id, 'post-thumbnail' ) . '"', $html );
	}

	public function test_shows_page_title_in_a_template_part() {
		$part_id = self::factory()->post->create(
			array(
				'post_type'    => 'wp_template_part',
				'post_name'    => 'blog-header',
				'post_content' => '<!-- wp:post-title /-->',
			)
		);
		wp_set_post_terms( $part_id, array( get_stylesheet() ), 'wp_theme' );

		$html = do_blocks( '<!-- wp:template-part {"slug":"blog-header"} /-->' );

		$this->assertStringContainsString( '>Blog</h2>', $html );
	}

	public function test_shows_page_excerpt_in_a_group_outside_the_loop() {
		$html = do_blocks( '<!-- wp:group --><div class="wp-block-group"><!-- wp:post-excerpt /--></div><!-- /wp:group -->' );

		$this->assertStringContainsString( 'Blog introduction', $html );
	}

	public function test_preserves_explicit_post_context_outside_the_loop() {
		$context = array(
			'postId'   => self::factory()->post->create(),
			'postType' => 'post',
		);

		$this->assertSame( $context, apply_filters( 'render_block_context', $context, array( 'blockName' => 'core/post-excerpt' ), null ) );
	}

	public function test_shows_each_post_title_and_excerpt_inside_the_query_loop() {
		$html = do_blocks( '<!-- wp:query {"query":{"inherit":true}} --><!-- wp:post-template --><!-- wp:post-title /--><!-- wp:post-excerpt /--><!-- /wp:post-template --><!-- /wp:query -->' );

		$this->assertStringContainsString( '>First article</h2>', $html );
		$this->assertStringContainsString( '>Second article</h2>', $html );
		$this->assertStringNotContainsString( '>Blog</h2>', $html );
		$this->assertStringContainsString( 'First summary', $html );
		$this->assertStringContainsString( 'Second summary', $html );
		$this->assertStringNotContainsString( 'Blog introduction', $html );
	}
}
