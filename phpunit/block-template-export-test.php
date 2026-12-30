<?php
/**
 * Test block template export utilities.
 *
 * @package gutenberg
 */

/**
 * Tests for gutenberg_generate_block_templates_export_file().
 *
 * @covers ::gutenberg_generate_block_templates_export_file
 */
class Tests_Block_Template_Export extends WP_UnitTestCase {

	/**
	 * Created template and template part post IDs.
	 *
	 * @var int[]
	 */
	protected $created_post_ids = array();

	/**
	 * Temporary files to delete in tear_down.
	 *
	 * @var string[]
	 */
	protected $temp_files = array();

	/**
	 * Set up test environment.
	 */
	public function set_up() {
		parent::set_up();
		switch_theme( 'emptytheme' );
	}

	/**
	 * Tear down test environment.
	 */
	public function tear_down() {
		foreach ( $this->created_post_ids as $post_id ) {
			wp_delete_post( $post_id, true );
		}
		$this->created_post_ids = array();

		foreach ( $this->temp_files as $file ) {
			if ( file_exists( $file ) ) {
				unlink( $file );
			}
		}
		$this->temp_files = array();

		parent::tear_down();
	}

	/**
	 * Tests that template parts strip the "theme" attribute from nested template parts when exported.
	 */
	public function test_template_part_nested_template_part_theme_attribute_is_removed() {
		if ( ! class_exists( 'ZipArchive' ) ) {
			$this->markTestSkipped( 'ZipArchive is required.' );
		}

		$current_theme = get_stylesheet();

		$template_part_id = wp_insert_post(
			array(
				'post_type'    => 'wp_template_part',
				'post_status'  => 'publish',
				'post_title'   => 'Test Template Part With Nested Part',
				'post_name'    => 'test-nested-part',
				'post_content' => '<!-- wp:group --><div class="wp-block-group"><!-- wp:template-part {"slug":"inner-part","theme":"old-theme","area":"header"} /--></div><!-- /wp:group -->',
			),
			true
		);
		$this->assertNotWPError( $template_part_id );
		$this->created_post_ids[] = $template_part_id;

		wp_set_post_terms( $template_part_id, array( $current_theme ), 'wp_theme' );
		wp_set_post_terms( $template_part_id, array( 'header' ), 'wp_template_part_area' );

		$filename = gutenberg_generate_block_templates_export_file();
		$this->assertNotWPError( $filename );
		$this->assertFileExists( $filename );
		$this->temp_files[] = $filename;

		$zip = new ZipArchive();
		$this->assertTrue( $zip->open( $filename ) );

		$part_content = $zip->getFromName( 'parts/test-nested-part.html' );
		$zip->close();

		$this->assertNotEmpty( $part_content );
		$this->assertStringNotContainsString( '"theme":', $part_content );
		$this->assertStringContainsString( '<!-- wp:template-part {"slug":"inner-part","area":"header"} /-->', $part_content );
	}

	/**
	 * Tests that templates still strip the "theme" attribute from nested template parts when exported.
	 */
	public function test_template_nested_template_part_theme_attribute_is_removed() {
		if ( ! class_exists( 'ZipArchive' ) ) {
			$this->markTestSkipped( 'ZipArchive is required.' );
		}

		$current_theme = get_stylesheet();

		$template_id = wp_insert_post(
			array(
				'post_type'    => 'wp_template',
				'post_status'  => 'publish',
				'post_title'   => 'Test Template With Nested Part',
				'post_name'    => 'test-nested-template',
				'post_content' => '<!-- wp:template-part {"slug":"header","theme":"old-theme","area":"header"} /-->',
			),
			true
		);
		$this->assertNotWPError( $template_id );
		$this->created_post_ids[] = $template_id;

		wp_set_post_terms( $template_id, array( $current_theme ), 'wp_theme' );

		$filename = gutenberg_generate_block_templates_export_file();
		$this->assertNotWPError( $filename );
		$this->assertFileExists( $filename );
		$this->temp_files[] = $filename;

		$zip = new ZipArchive();
		$this->assertTrue( $zip->open( $filename ) );

		$template_content = $zip->getFromName( 'templates/test-nested-template.html' );
		$zip->close();

		$this->assertNotEmpty( $template_content );
		$this->assertStringNotContainsString( '"theme":', $template_content );
		$this->assertStringContainsString( '<!-- wp:template-part {"slug":"header","area":"header"} /-->', $template_content );
	}

	/**
	 * Exports the current theme with a template that has the given content, and returns the exported content.
	 *
	 * @param string $content Template content.
	 * @return string Exported template content.
	 */
	private function export_template_content( $content ) {
		$template_id = wp_insert_post(
			array(
				'post_type'    => 'wp_template',
				'post_status'  => 'publish',
				'post_title'   => 'Test Export Template',
				'post_name'    => 'test-export-template',
				'post_content' => $content,
			),
			true
		);
		$this->assertNotWPError( $template_id );
		$this->created_post_ids[] = $template_id;

		wp_set_post_terms( $template_id, array( get_stylesheet() ), 'wp_theme' );

		$filename = gutenberg_generate_block_templates_export_file();
		$this->assertNotWPError( $filename );
		$this->assertFileExists( $filename );
		$this->temp_files[] = $filename;

		$zip = new ZipArchive();
		$this->assertTrue( $zip->open( $filename ) );

		$template_content = $zip->getFromName( 'templates/test-export-template.html' );
		$zip->close();

		return $template_content;
	}

	/**
	 * Tests that attachment IDs are removed from the Image and Cover blocks of an exported template.
	 *
	 * @covers ::_gutenberg_prepare_block_for_theme_export
	 */
	public function test_template_attachment_ids_are_removed() {
		if ( ! class_exists( 'ZipArchive' ) ) {
			$this->markTestSkipped( 'ZipArchive is required.' );
		}

		$template_content = $this->export_template_content(
			'<!-- wp:cover {"url":"https://example.org/cover.jpg","id":34,"dimRatio":50} --><div class="wp-block-cover"><img class="wp-block-cover__image-background wp-image-34" alt="" src="https://example.org/cover.jpg" data-object-fit="cover"/><span aria-hidden="true" class="wp-block-cover__background has-background-dim"></span><div class="wp-block-cover__inner-container"><!-- wp:image {"id":12} --><figure class="wp-block-image"><img src="https://example.org/image.jpg" alt="" class="wp-image-12"/></figure><!-- /wp:image --></div></div><!-- /wp:cover -->'
		);

		$this->assertNotEmpty( $template_content );
		$this->assertStringNotContainsString( '"id":', $template_content );
		$this->assertStringNotContainsString( 'wp-image-', $template_content );
		$this->assertStringContainsString( '<!-- wp:cover {"url":"https://example.org/cover.jpg","dimRatio":50} -->', $template_content );
		$this->assertStringContainsString( 'https://example.org/image.jpg', $template_content );
	}

	/**
	 * Tests that attachment IDs are removed from Image and Cover blocks.
	 *
	 * @dataProvider data_attachment_id_is_removed
	 *
	 * @covers ::_gutenberg_remove_attachment_id_from_exported_block
	 *
	 * @param string $content  Block markup.
	 * @param string $expected Expected block markup.
	 */
	public function test_attachment_id_is_removed( $content, $expected ) {
		$this->assertSame(
			$expected,
			traverse_and_serialize_blocks( parse_blocks( $content ), '_gutenberg_remove_attachment_id_from_exported_block' )
		);
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_attachment_id_is_removed() {
		return array(
			'image block'                               => array(
				'<!-- wp:image {"id":12,"sizeSlug":"large","linkDestination":"none"} --><figure class="wp-block-image size-large"><img src="https://example.org/image.jpg" alt="" class="wp-image-12"/></figure><!-- /wp:image -->',
				'<!-- wp:image {"sizeSlug":"large","linkDestination":"none"} --><figure class="wp-block-image size-large"><img src="https://example.org/image.jpg" alt="" /></figure><!-- /wp:image -->',
			),
			'image block with another class on the img' => array(
				'<!-- wp:image {"id":12} --><figure class="wp-block-image"><img src="https://example.org/image.jpg" alt="" class="wp-image-12 custom"/></figure><!-- /wp:image -->',
				'<!-- wp:image --><figure class="wp-block-image"><img src="https://example.org/image.jpg" alt="" class="custom"/></figure><!-- /wp:image -->',
			),
			'image block with similar text elsewhere'   => array(
				'<!-- wp:image {"id":12} --><figure class="wp-block-image"><img src="https://example.org/wp-image-12.jpg" alt="wp-image-12" class="wp-image-123 wp-image-12"/><figcaption class="wp-element-caption">wp-image-12</figcaption></figure><!-- /wp:image -->',
				'<!-- wp:image --><figure class="wp-block-image"><img src="https://example.org/wp-image-12.jpg" alt="wp-image-12" class="wp-image-123"/><figcaption class="wp-element-caption">wp-image-12</figcaption></figure><!-- /wp:image -->',
			),
			'image block without an ID'                 => array(
				'<!-- wp:image --><figure class="wp-block-image"><img src="https://example.org/image.jpg" alt="" class="wp-image-12"/></figure><!-- /wp:image -->',
				'<!-- wp:image --><figure class="wp-block-image"><img src="https://example.org/image.jpg" alt="" class="wp-image-12"/></figure><!-- /wp:image -->',
			),
			'cover block with nested image block'       => array(
				'<!-- wp:cover {"url":"https://example.org/cover.jpg","id":34,"dimRatio":50} --><div class="wp-block-cover"><img class="wp-block-cover__image-background wp-image-34" alt="" src="https://example.org/cover.jpg" data-object-fit="cover"/><span aria-hidden="true" class="wp-block-cover__background has-background-dim"></span><div class="wp-block-cover__inner-container"><!-- wp:image {"id":12} --><figure class="wp-block-image"><img src="https://example.org/image.jpg" alt="" class="wp-image-12"/></figure><!-- /wp:image --></div></div><!-- /wp:cover -->',
				'<!-- wp:cover {"url":"https://example.org/cover.jpg","dimRatio":50} --><div class="wp-block-cover"><img class="wp-block-cover__image-background" alt="" src="https://example.org/cover.jpg" data-object-fit="cover"/><span aria-hidden="true" class="wp-block-cover__background has-background-dim"></span><div class="wp-block-cover__inner-container"><!-- wp:image --><figure class="wp-block-image"><img src="https://example.org/image.jpg" alt="" /></figure><!-- /wp:image --></div></div><!-- /wp:cover -->',
			),
			'cover block with fixed background'         => array(
				'<!-- wp:cover {"url":"https://example.org/cover.jpg","id":34,"hasParallax":true} --><div class="wp-block-cover has-parallax"><div class="wp-block-cover__image-background wp-image-34 has-parallax" style="background-position:50% 50%;background-image:url(https://example.org/cover.jpg)"></div><span aria-hidden="true" class="wp-block-cover__background has-background-dim"></span><div class="wp-block-cover__inner-container"></div></div><!-- /wp:cover -->',
				'<!-- wp:cover {"url":"https://example.org/cover.jpg","hasParallax":true} --><div class="wp-block-cover has-parallax"><div class="wp-block-cover__image-background has-parallax" style="background-position:50% 50%;background-image:url(https://example.org/cover.jpg)"></div><span aria-hidden="true" class="wp-block-cover__background has-background-dim"></span><div class="wp-block-cover__inner-container"></div></div><!-- /wp:cover -->',
			),
			'other blocks keep their ID'                => array(
				'<!-- wp:group {"id":12} --><div class="wp-block-group wp-image-12"></div><!-- /wp:group -->',
				'<!-- wp:group {"id":12} --><div class="wp-block-group wp-image-12"></div><!-- /wp:group -->',
			),
		);
	}
}
