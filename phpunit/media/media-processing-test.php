<?php

/**
 * Tests for client-side media processing.
 *
 * Client-side media processing is a core feature that uses the browser's
 * capabilities to handle tasks like image resizing and compression before
 * uploading to the server. It can be disabled via the
 * 'wp_client_side_media_processing_enabled' filter or checked using
 * the gutenberg_is_client_side_media_processing_enabled() helper function.
 *
 * @package gutenberg
 */
class Media_Processing_Test extends WP_UnitTestCase {
	/**
	 * @var int Administrator ID.
	 */
	protected static $admin_id;

	/**
	 * @var string Image file path.
	 */
	private static $image_file;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		self::$admin_id = $factory->user->create(
			array(
				'role' => 'administrator',
			)
		);
	}

	public function set_up() {
		parent::set_up();

		self::$image_file = get_temp_dir() . 'canola.jpg';
		if ( ! file_exists( self::$image_file ) ) {
			copy( DIR_TESTDATA . '/images/canola.jpg', self::$image_file );
		}
	}

	public function tear_down() {
		$this->remove_added_uploads();

		parent::tear_down();
	}

	/**
	 * @covers gutenberg_get_all_image_sizes
	 */
	public function test_get_all_image_sizes() {
		$sizes = gutenberg_get_all_image_sizes();
		$this->assertNotEmpty( $sizes );
		foreach ( $sizes as $size ) {
			$this->assertIsInt( $size['width'] );
			$this->assertIsInt( $size['height'] );
			$this->assertIsString( $size['name'] );
		}
	}

	/**
	 * @covers gutenberg_filter_attachment_post_type_args
	 */
	public function test_filter_attachment_post_type_args() {
		$post_type_object = get_post_type_object( 'attachment' );
		$this->assertInstanceOf( Gutenberg_REST_Attachments_Controller::class, $post_type_object->get_rest_controller() );

		$this->assertSame(
			array( 'rest_controller_class' => Gutenberg_REST_Attachments_Controller::class ),
			gutenberg_filter_attachment_post_type_args( array(), 'attachment' )
		);
		$this->assertSame(
			array(),
			gutenberg_filter_attachment_post_type_args( array(), 'post' )
		);
	}

	/**
	 * Ensures the media endpoint returns the attachment's original file name and file size.
	 */
	public function test_get_item_returns_filename_and_filesize() {
		$attachment_id = $this->create_attachment_with_filesize_meta( null );

		$data = $this->get_media_item( $attachment_id );

		$this->assertSame( 'canola.jpg', $data['filename'] );
		$this->assertSame( wp_filesize( self::$image_file ), $data['filesize'] );
	}

	/**
	 * Ensures numeric `filesize` metadata values are returned as an integer.
	 *
	 * @ticket 89138
	 *
	 * @dataProvider data_numeric_filesize_meta
	 *
	 * @param mixed $stored_filesize   Stored `filesize` metadata value.
	 * @param int   $expected_filesize Expected file size.
	 */
	public function test_get_item_casts_numeric_filesize_meta( $stored_filesize, int $expected_filesize ) {
		$attachment_id = $this->create_attachment_with_filesize_meta( $stored_filesize );

		$this->assertSame( $expected_filesize, $this->get_media_item( $attachment_id )['filesize'] );
	}

	/**
	 * Data provider.
	 *
	 * @return array<string, array{ 0: mixed, 1: int }>
	 */
	public function data_numeric_filesize_meta(): array {
		return array(
			'integer'             => array( 123456, 123456 ),
			'integer string'      => array( '123456', 123456 ),
			'float string'        => array( '123.4', 123 ),
			'scientific notation' => array( '1e3', 1000 ),
			'float'               => array( 123.0, 123 ),
		);
	}

	/**
	 * Ensures invalid `filesize` metadata values fall back to the size of the file on disk
	 * instead of causing a fatal error.
	 *
	 * @ticket 89138
	 *
	 * @dataProvider data_invalid_filesize_meta
	 *
	 * @param mixed $stored_filesize Stored `filesize` metadata value.
	 */
	public function test_get_item_ignores_invalid_filesize_meta( $stored_filesize ) {
		$attachment_id = $this->create_attachment_with_filesize_meta( $stored_filesize );

		$this->assertSame( wp_filesize( self::$image_file ), $this->get_media_item( $attachment_id )['filesize'] );
	}

	/**
	 * Data provider.
	 *
	 * @return array<string, array{ 0: mixed }>
	 */
	public function data_invalid_filesize_meta(): array {
		return array(
			'non-numeric string'      => array( 'unknown' ),
			'empty string'            => array( '' ),
			'string with unit'        => array( '12 KB' ),
			'boolean'                 => array( true ),
			'array'                   => array( array( 123 ) ),
			'zero'                    => array( 0 ),
			'zero string'             => array( '0' ),
			'negative integer'        => array( -5 ),
			'negative integer string' => array( '-5' ),
		);
	}

	/**
	 * Ensures an attachment with invalid `filesize` metadata does not break the media collection endpoint.
	 *
	 * @ticket 89138
	 */
	public function test_get_items_with_invalid_filesize_meta() {
		$attachment_id = $this->create_attachment_with_filesize_meta( 'unknown' );

		$request  = new WP_REST_Request( 'GET', '/wp/v2/media' );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( $attachment_id, $data[0]['id'] );
		$this->assertSame( wp_filesize( self::$image_file ), $data[0]['filesize'] );
	}

	/**
	 * Creates an image attachment, optionally storing the given `filesize` metadata value for it.
	 *
	 * @param mixed $filesize Value to store as `filesize` metadata, or null to store none.
	 * @return int Attachment ID.
	 */
	private function create_attachment_with_filesize_meta( $filesize ): int {
		$attachment_id = self::factory()->attachment->create_object(
			self::$image_file,
			0,
			array(
				'post_mime_type' => 'image/jpeg',
				'post_status'    => 'inherit',
			)
		);

		if ( null !== $filesize ) {
			$meta             = wp_get_attachment_metadata( $attachment_id );
			$meta             = is_array( $meta ) ? $meta : array();
			$meta['filesize'] = $filesize;
			wp_update_attachment_metadata( $attachment_id, $meta );
		}

		return $attachment_id;
	}

	/**
	 * Requests a single attachment from the media endpoint.
	 *
	 * @param int $attachment_id Attachment ID.
	 * @return array Response data.
	 */
	private function get_media_item( int $attachment_id ): array {
		$request  = new WP_REST_Request( 'GET', '/wp/v2/media/' . $attachment_id );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 200, $response->get_status() );

		return $response->get_data();
	}

	/**
	 * @covers ::gutenberg_media_processing_filter_rest_index
	 */
	public function test_get_rest_index_should_return_additional_settings() {
		$server = new WP_REST_Server();

		$request = new WP_REST_Request( 'GET', '/' );
		$index   = $server->dispatch( $request );
		$data    = $index->get_data();

		$this->assertArrayNotHasKey( 'image_size_threshold', $data );
		$this->assertArrayNotHasKey( 'image_output_formats', $data );
		$this->assertArrayNotHasKey( 'jpeg_interlaced', $data );
		$this->assertArrayNotHasKey( 'png_interlaced', $data );
		$this->assertArrayNotHasKey( 'gif_interlaced', $data );
		$this->assertArrayNotHasKey( 'image_sizes', $data );
		$this->assertArrayNotHasKey( 'image_strip_meta', $data );
		$this->assertArrayNotHasKey( 'image_max_bit_depth', $data );
		$this->assertArrayNotHasKey( 'generate_animated_image_subsizes', $data );
	}

	/**
	 * @covers ::gutenberg_media_processing_filter_rest_index
	 */
	public function test_get_rest_index_should_return_additional_settings_can_upload_files() {
		wp_set_current_user( self::$admin_id );

		$server = new WP_REST_Server();

		$request = new WP_REST_Request( 'GET', '/' );
		$index   = $server->dispatch( $request );
		$data    = $index->get_data();

		$this->assertArrayHasKey( 'image_size_threshold', $data );
		/*
		 * TODO: Reactivate these assertions once the Core PR below merges into trunk:
		 * https://github.com/WordPress/wordpress-develop/pull/12007
		 *
		 * Core's re-introduced client-side media processing still exposes these
		 * file-less output-format settings on the REST API root index. PR #12007
		 * removes them in favor of the per-attachment `image_output_format` and
		 * `image_save_progressive` response fields (completing the migration from
		 * Gutenberg #75793). Until that lands in Core, these keys are present when
		 * running against Core trunk, so the assertions are temporarily disabled.
		 */
		// $this->assertArrayNotHasKey( 'image_output_formats', $data );
		// $this->assertArrayNotHasKey( 'jpeg_interlaced', $data );
		// $this->assertArrayNotHasKey( 'png_interlaced', $data );
		// $this->assertArrayNotHasKey( 'gif_interlaced', $data );
		$this->assertArrayHasKey( 'image_sizes', $data );
		$this->assertArrayHasKey( 'image_strip_meta', $data );
		$this->assertTrue( $data['image_strip_meta'] );
		$this->assertArrayHasKey( 'image_max_bit_depth', $data );
		$this->assertSame( 16, $data['image_max_bit_depth'] );
		$this->assertArrayHasKey( 'generate_animated_image_subsizes', $data );
		$this->assertTrue( $data['generate_animated_image_subsizes'] );
	}

	/**
	 * @covers ::gutenberg_media_processing_filter_rest_index
	 */
	public function test_get_rest_index_honors_image_strip_meta_filter() {
		wp_set_current_user( self::$admin_id );

		add_filter( 'image_strip_meta', '__return_false' );

		$server = new WP_REST_Server();

		$request = new WP_REST_Request( 'GET', '/' );
		$index   = $server->dispatch( $request );
		$data    = $index->get_data();

		$this->assertFalse( $data['image_strip_meta'] );
	}

	/**
	 * @covers ::gutenberg_media_processing_filter_rest_index
	 */
	public function test_get_rest_index_honors_image_max_bit_depth_filter() {
		wp_set_current_user( self::$admin_id );

		add_filter(
			'image_max_bit_depth',
			static function ( $max_depth ) {
				return min( 8, $max_depth );
			}
		);

		$server = new WP_REST_Server();

		$request = new WP_REST_Request( 'GET', '/' );
		$index   = $server->dispatch( $request );
		$data    = $index->get_data();

		$this->assertSame( 8, $data['image_max_bit_depth'] );
	}

	/**
	 * @covers ::gutenberg_media_processing_filter_rest_index
	 */
	public function test_get_rest_index_honors_generate_animated_image_subsizes_filter() {
		wp_set_current_user( self::$admin_id );

		add_filter( 'wp_generate_animated_image_subsizes', '__return_false' );

		$server = new WP_REST_Server();

		$request = new WP_REST_Request( 'GET', '/' );
		$index   = $server->dispatch( $request );
		$data    = $index->get_data();

		$this->assertFalse( $data['generate_animated_image_subsizes'] );
	}

	/**
	 * Tests that the media template processing strips the crossorigin
	 * attribute WordPress 7.1 forces onto AUDIO, IMG, and VIDEO tags, leaves
	 * other crossorigin values alone, and does not touch non-template scripts.
	 *
	 * @covers ::gutenberg_remove_media_template_crossorigin_attributes
	 */
	public function test_gutenberg_remove_media_template_crossorigin_attributes(): void {
		$html = <<<HTML
<script type="text/html" id="tmpl-test-media">
	<img crossorigin="anonymous" src="{{ data.url }}" draggable="false" alt="" />
	<audio crossorigin="anonymous" controls src="{{ data.url }}"></audio>
	<audio crossorigin="use-credentials" controls src="{{ data.url }}"></audio>
	<video crossorigin="anonymous" controls src="{{ data.url }}"></video>
</script>
<script type="text/javascript">var notATemplate = '<img crossorigin="anonymous" src="test.jpg" />';</script>
HTML;

		$actual = gutenberg_remove_media_template_crossorigin_attributes( $html );

		$this->assertSame(
			2,
			substr_count( $actual, 'crossorigin' ),
			'Only the use-credentials value and the non-template script should keep a crossorigin attribute.'
		);
		$this->assertStringContainsString(
			'<audio crossorigin="use-credentials" controls src="{{ data.url }}"></audio>',
			$actual,
			'Other crossorigin values must be preserved.'
		);
		$this->assertStringContainsString(
			"var notATemplate = '<img crossorigin=\"anonymous\" src=\"test.jpg\" />';",
			$actual,
			'Script tags that are not text/html templates must not be modified.'
		);
	}

	/**
	 * Tests that client-side media processing is enabled by default in the Gutenberg plugin.
	 *
	 * @covers ::gutenberg_is_client_side_media_processing_enabled
	 */
	public function test_client_side_media_processing_enabled_by_default_in_plugin() {
		$this->assertTrue( gutenberg_is_client_side_media_processing_enabled() );
	}

	/**
	 * Tests that client-side media processing can be disabled via filter.
	 *
	 * @covers ::gutenberg_is_client_side_media_processing_enabled
	 */
	public function test_client_side_media_processing_can_be_disabled_via_filter() {
		add_filter( 'wp_client_side_media_processing_enabled', '__return_false' );
		$this->assertFalse( gutenberg_is_client_side_media_processing_enabled() );
		remove_filter( 'wp_client_side_media_processing_enabled', '__return_false' );
	}
}
