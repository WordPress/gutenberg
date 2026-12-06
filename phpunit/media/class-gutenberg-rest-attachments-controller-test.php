<?php
/**
 * Tests for Gutenberg_REST_Attachments_Controller.
 *
 * Tests the REST API controller for media attachments which provides
 * client-side media processing functionality including sideload support
 * and sub-size generation control.
 *
 * @package gutenberg
 */

/**
 * @coversDefaultClass \Gutenberg_REST_Attachments_Controller
 */
class Gutenberg_REST_Attachments_Controller_Test extends WP_Test_REST_Post_Type_Controller_Testcase {
	/**
	 * @var int Administrator ID.
	 */
	protected static $admin_id;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		self::$admin_id = $factory->user->create(
			array(
				'role' => 'administrator',
			)
		);
	}

	public function set_up() {
		parent::set_up();

		$this->remove_added_uploads();
	}

	public function tear_down() {
		$this->remove_added_uploads();

		parent::tear_down();
	}

	/**
	 * Creates an attachment through the REST API without server-side sub-sizes,
	 * leaving it in the state a client-side processing flow would finalize.
	 *
	 * @param string $filename File name to upload as.
	 * @return int Attachment ID.
	 */
	private function create_attachment_for_sideload( $filename = 'canola.jpg' ) {
		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', "attachment; filename={$filename}" );
		$request->set_param( 'generate_sub_sizes', false );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 201, $response->get_status(), 'Creating the attachment should succeed.' );

		return $response->get_data()['id'];
	}

	/**
	 * @covers ::register_routes
	 */
	public function test_register_routes() {
		$routes = rest_get_server()->get_routes();
		$this->assertArrayHasKey( '/wp/v2/media', $routes );
		$this->assertCount( 2, $routes['/wp/v2/media'] );
		$this->assertArrayHasKey( '/wp/v2/media/(?P<id>[\d]+)', $routes );
		$this->assertCount( 3, $routes['/wp/v2/media/(?P<id>[\d]+)'] );
		$this->assertArrayHasKey( '/wp/v2/media/(?P<id>[\d]+)/sideload', $routes );
		// Core may already register the sideload route; Gutenberg only adds it when core doesn't have it.
		$this->assertGreaterThanOrEqual( 1, count( $routes['/wp/v2/media/(?P<id>[\d]+)/sideload'] ) );
	}

	public function test_get_items() {
		$this->markTestSkipped( 'No need to implement' );
	}

	public function test_get_item() {
		$this->markTestSkipped( 'No need to implement' );
	}

	public function test_update_item() {
		$this->markTestSkipped( 'No need to implement' );
	}

	public function test_delete_item() {
		$this->markTestSkipped( 'No need to implement' );
	}

	public function test_get_item_schema() {
		$this->markTestSkipped( 'No need to implement' );
	}

	public function test_context_param() {
		$this->markTestSkipped( 'No need to implement' );
	}

	/**
	 * Verifies that the permissions check bypasses the image editor support check
	 * when generate_sub_sizes is false (client handles processing).
	 *
	 * Tests the permissions check directly with file params set, since the core
	 * check uses get_file_params() which is only populated for multipart uploads.
	 *
	 * @covers ::create_item_permissions_check
	 */
	public function test_create_item_skips_image_editor_support_check_when_not_generating_sub_sizes() {
		wp_set_current_user( self::$admin_id );

		// Remove all image editors so wp_image_editor_supports() returns false.
		add_filter( 'wp_image_editors', '__return_empty_array' );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_file_params(
			array(
				'file' => array(
					'name'     => 'canola.jpg',
					'type'     => 'image/jpeg',
					'tmp_name' => DIR_TESTDATA . '/images/canola.jpg',
					'error'    => 0,
					'size'     => filesize( DIR_TESTDATA . '/images/canola.jpg' ),
				),
			)
		);
		$request->set_param( 'generate_sub_sizes', false );

		$controller = new Gutenberg_REST_Attachments_Controller( 'attachment' );
		$result     = $controller->create_item_permissions_check( $request );

		// Should pass because the bypass filter was applied (client handles processing).
		$this->assertTrue( $result );
	}

	/**
	 * Verifies that the permissions check still enforces the image editor support check
	 * when generate_sub_sizes is true (server handles processing).
	 *
	 * Tests the permissions check directly with file params set, since the core
	 * check uses get_file_params() which is only populated for multipart uploads.
	 *
	 * @covers ::create_item_permissions_check
	 */
	public function test_create_item_enforces_image_editor_support_check_when_generating_sub_sizes() {
		wp_set_current_user( self::$admin_id );

		// Remove all image editors so wp_image_editor_supports() returns false.
		add_filter( 'wp_image_editors', '__return_empty_array' );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_file_params(
			array(
				'file' => array(
					'name'     => 'canola.jpg',
					'type'     => 'image/jpeg',
					'tmp_name' => DIR_TESTDATA . '/images/canola.jpg',
					'error'    => 0,
					'size'     => filesize( DIR_TESTDATA . '/images/canola.jpg' ),
				),
			)
		);
		// Explicitly set generate_sub_sizes since defaults aren't applied outside REST dispatch.
		$request->set_param( 'generate_sub_sizes', true );

		$controller = new Gutenberg_REST_Attachments_Controller( 'attachment' );
		$result     = $controller->create_item_permissions_check( $request );

		// Should fail because the server needs to generate sub-sizes but can't.
		$this->assertWPError( $result );
		$this->assertSame( 'rest_upload_image_type_not_supported', $result->get_error_code() );
	}

	/**
	 * Verifies that still HEIC/HEIF uploads bypass the image editor support
	 * check even when generate_sub_sizes is not false.
	 *
	 * The browser's canvas fallback can always decode still HEIC/HEIF, so the
	 * upload is allowed even when the server has no editor that supports it.
	 *
	 * @covers ::create_item_permissions_check
	 *
	 * @dataProvider data_still_heic_mime_types
	 *
	 * @param string $mime_type Still HEIC/HEIF mime type.
	 */
	public function test_create_item_still_heic_bypasses_unsupported_image_type_check( $mime_type ) {
		wp_set_current_user( self::$admin_id );

		// Remove all image editors so wp_image_editor_supports() returns false.
		add_filter( 'wp_image_editors', '__return_empty_array' );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_file_params(
			array(
				'file' => array(
					'name'     => 'canola.heic',
					'type'     => $mime_type,
					'tmp_name' => DIR_TESTDATA . '/images/canola.jpg',
					'error'    => 0,
					'size'     => filesize( DIR_TESTDATA . '/images/canola.jpg' ),
				),
			)
		);
		$request->set_param( 'generate_sub_sizes', true );

		$controller = new Gutenberg_REST_Attachments_Controller( 'attachment' );
		$result     = $controller->create_item_permissions_check( $request );

		// Should pass because the browser can decode still HEIC/HEIF client-side.
		$this->assertTrue( $result );
	}

	/**
	 * Data provider for still HEIC/HEIF mime types.
	 *
	 * @return array[]
	 */
	public function data_still_heic_mime_types() {
		return array(
			'heic' => array( 'image/heic' ),
			'heif' => array( 'image/heif' ),
		);
	}

	/**
	 * Verifies that HEIC/HEIF sequence uploads do not bypass the editor support check.
	 *
	 * The multi-frame '-sequence' variants (Live Photos) cannot be processed by
	 * the server or decoded by the browser fallback, so they should fall through
	 * to the standard unsupported mime-type error rather than be stored.
	 *
	 * @covers ::create_item_permissions_check
	 *
	 * @dataProvider data_heic_sequence_mime_types
	 *
	 * @param string $mime_type HEIC/HEIF sequence mime type.
	 */
	public function test_create_item_heic_sequence_is_not_bypassed( $mime_type ) {
		wp_set_current_user( self::$admin_id );

		// Remove all image editors so wp_image_editor_supports() returns false.
		add_filter( 'wp_image_editors', '__return_empty_array' );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_file_params(
			array(
				'file' => array(
					'name'     => 'live-photo.heic',
					'type'     => $mime_type,
					'tmp_name' => DIR_TESTDATA . '/images/canola.jpg',
					'error'    => 0,
					'size'     => filesize( DIR_TESTDATA . '/images/canola.jpg' ),
				),
			)
		);
		$request->set_param( 'generate_sub_sizes', true );

		$controller = new Gutenberg_REST_Attachments_Controller( 'attachment' );
		$result     = $controller->create_item_permissions_check( $request );

		// Should fail: sequences are unsupported by both the server and the fallback.
		$this->assertWPError( $result );
		$this->assertSame( 'rest_upload_image_type_not_supported', $result->get_error_code() );
	}

	/**
	 * Data provider for HEIC/HEIF sequence mime types.
	 *
	 * @return array[]
	 */
	public function data_heic_sequence_mime_types() {
		return array(
			'heic-sequence' => array( 'image/heic-sequence' ),
			'heif-sequence' => array( 'image/heif-sequence' ),
		);
	}

	/**
	 * Verifies that skipping sub-size generation works.
	 *
	 * @covers ::create_item
	 * @covers ::create_item_permissions_check
	 */
	public function test_create_item() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola.jpg' );
		$request->set_param( 'title', 'My title is very cool' );
		$request->set_param( 'caption', 'This is a better caption.' );
		$request->set_param( 'description', 'Without a description, my attachment is descriptionless.' );
		$request->set_param( 'alt_text', 'Alt text is stored outside post schema.' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 201, $response->get_status() );
		$this->assertSame( 'image', $data['media_type'] );
		$this->assertArrayHasKey( 'missing_image_sizes', $data );
		$this->assertNotEmpty( $data['missing_image_sizes'] );
	}

	/**
	 * Verifies that skipping sub-size generation works.
	 *
	 * @covers ::create_item
	 * @covers ::create_item_permissions_check
	 */
	public function test_create_item_insert_additional_metadata() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola.jpg' );
		$request->set_param( 'title', 'My title is very cool' );
		$request->set_param( 'caption', 'This is a better caption.' );
		$request->set_param( 'description', 'Without a description, my attachment is descriptionless.' );
		$request->set_param( 'alt_text', 'Alt text is stored outside post schema.' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 201, $response->get_status() );

		$data = $response->get_data();

		$this->assertArrayHasKey( 'media_details', $data );
		$this->assertArrayHasKey( 'image_meta', $data['media_details'] );
	}

	public function test_prepare_item() {
		$this->markTestSkipped( 'No need to implement' );
	}

	/**
	 * @covers ::prepare_item_for_response
	 */
	public function test_prepare_item_lists_missing_image_sizes_for_pdfs() {
		wp_set_current_user( self::$admin_id );

		$attachment_id = self::factory()->attachment->create_object(
			DIR_TESTDATA . '/images/test-alpha.pdf',
			0,
			array(
				'post_mime_type' => 'application/pdf',
				'post_excerpt'   => 'A sample caption',
			)
		);

		$request = new WP_REST_Request( 'GET', sprintf( '/wp/v2/media/%d', $attachment_id ) );
		$request->set_param( 'context', 'edit' );

		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertArrayHasKey( 'missing_image_sizes', $data );
		$this->assertNotEmpty( $data['missing_image_sizes'] );
		$this->assertArrayHasKey( 'filename', $data );
		$this->assertArrayHasKey( 'filesize', $data );
	}

	/**
	 * @covers ::sideload_item
	 * @covers ::sideload_item_permissions_check
	 */
	public function test_sideload_item() {
		wp_set_current_user( self::$admin_id );

		// Upload with client-side processing (no server-generated sub-sizes).
		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=sideload-test.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response      = rest_get_server()->dispatch( $request );
		$attachment_id = $response->get_data()['id'];

		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=sideload-test-777x777.jpg' );
		$request->set_param( 'image_size', 'medium' );

		// Use test-image.jpg (50x50) which fits within thumbnail constraints (150x150 max).
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 200, $response->get_status() );

		// Sideload now returns sub-size data instead of a full attachment.
		$this->assertSame( 'medium', $data['image_size'] );
		$this->assertSame( 'sideload-test-777x777.jpg', $data['file'] );
		$this->assertSame( 'image/jpeg', $data['mime_type'] );
		$this->assertArrayHasKey( 'width', $data );
		$this->assertArrayHasKey( 'height', $data );
		$this->assertArrayHasKey( 'filesize', $data );
		$this->assertGreaterThan( 0, $data['width'] );
		$this->assertGreaterThan( 0, $data['height'] );
		$this->assertGreaterThan( 0, $data['filesize'] );

		// Sideload should NOT have written metadata — that happens in finalize.
		$metadata = wp_get_attachment_metadata( $attachment_id, true );
		$this->assertArrayNotHasKey( 'medium', $metadata['sizes'] ?? array(), 'Sideload should not write metadata; finalize does.' );
	}

	/**
	 * @covers ::sideload_item
	 * @covers ::sideload_item_permissions_check
	 */
	public function test_sideload_item_year_month_based_folders() {
		if ( version_compare( get_bloginfo( 'version' ), '6.6-beta1', '<' ) ) {
			$this->markTestSkipped( 'This test requires WordPress 6.6+' );
		}

		update_option( 'uploads_use_yearmonth_folders', 1 );

		wp_set_current_user( self::$admin_id );

		$published_post = self::factory()->post->create(
			array(
				'post_status'   => 'publish',
				'post_date'     => '2017-02-14 00:00:00',
				'post_date_gmt' => '2017-02-14 00:00:00',
			)
		);

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola-year-month.jpg' );
		$request->set_param( 'post', $published_post );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$attachment_id = $data['id'];

		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola-year-month-150x150.jpg' );
		$request->set_param( 'image_size', 'thumbnail' );

		// Use test-image.jpg (50x50) which fits within thumbnail constraints.
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		update_option( 'uploads_use_yearmonth_folders', 0 );

		$this->assertSame( 200, $response->get_status() );

		// Sideload returns sub-size data; verify the file was saved correctly.
		$this->assertSame( 'thumbnail', $data['image_size'] );
		$this->assertSame( 'canola-year-month-150x150.jpg', $data['file'] );

		// Verify the sideloaded file was placed in the parent post's year/month folder.
		$attachment     = get_post( $attachment_id );
		$attachment_url = wp_get_attachment_url( $attachment->ID );
		$this->assertSame( $attachment->post_parent, $published_post );
		$this->assertStringContainsString( '2017/02', $attachment_url );
	}

	/**
	 * @covers ::sideload_item
	 * @covers ::sideload_item_permissions_check
	 */
	public function test_sideload_item_year_month_based_folders_page_post_type() {
		if ( version_compare( get_bloginfo( 'version' ), '6.6-beta1', '<' ) ) {
			$this->markTestSkipped( 'This test requires WordPress 6.6+' );
		}

		update_option( 'uploads_use_yearmonth_folders', 1 );

		wp_set_current_user( self::$admin_id );

		$published_post = self::factory()->post->create(
			array(
				'post_type'     => 'page',
				'post_status'   => 'publish',
				'post_date'     => '2017-02-14 00:00:00',
				'post_date_gmt' => '2017-02-14 00:00:00',
			)
		);

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola-year-month-page.jpg' );
		$request->set_param( 'post', $published_post );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$attachment_id = $data['id'];

		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola-year-month-page-150x150.jpg' );
		$request->set_param( 'image_size', 'thumbnail' );

		// Use test-image.jpg (50x50) which fits within thumbnail constraints.
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		update_option( 'uploads_use_yearmonth_folders', 0 );

		$time   = current_time( 'mysql' );
		$y      = substr( $time, 0, 4 );
		$m      = substr( $time, 5, 2 );
		$subdir = "/$y/$m";

		$this->assertSame( 200, $response->get_status() );

		// Sideload returns sub-size data.
		$this->assertSame( 'thumbnail', $data['image_size'] );

		// Verify the file is in the current year/month folder (not the page's post date).
		$attachment     = get_post( $attachment_id );
		$attachment_url = wp_get_attachment_url( $attachment->ID );
		$this->assertSame( $attachment->post_parent, $published_post );
		$this->assertStringNotContainsString( '2017/02', $attachment_url );
		$this->assertStringContainsString( $subdir, $attachment_url );
	}

	/**
	 * Verifies that exif_orientation field is returned in REST API response.
	 *
	 * @covers ::prepare_item_for_response
	 * @covers ::get_item_schema
	 */
	public function test_exif_orientation_field_returned_in_response() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 201, $response->get_status() );
		$this->assertArrayHasKey( 'exif_orientation', $data );
		// canola.jpg has no EXIF orientation, so it should default to 1.
		$this->assertSame( 1, $data['exif_orientation'] );
	}

	/**
	 * Verifies that exif_orientation field is returned for image with non-1 orientation.
	 *
	 * Uses test-image-upside-down.jpg which has EXIF orientation value 3 (180° rotation).
	 *
	 * @covers ::prepare_item_for_response
	 * @covers ::create_item
	 * @requires extension exif
	 */
	public function test_exif_orientation_returned_for_rotated_image() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=test-image-upside-down.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image-upside-down.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 201, $response->get_status() );
		$this->assertArrayHasKey( 'exif_orientation', $data );
		// test-image-upside-down.jpg has EXIF orientation 3 (180° rotation).
		$this->assertSame( 3, $data['exif_orientation'] );
	}

	/**
	 * Verifies that server-side EXIF rotation is disabled when generate_sub_sizes is false.
	 *
	 * When client-side processing is enabled (generate_sub_sizes=false), the server should
	 * NOT rotate the image based on EXIF orientation. The original orientation value should
	 * be preserved in metadata so the client can handle rotation.
	 *
	 * @covers ::create_item
	 * @requires extension exif
	 */
	public function test_server_side_exif_rotation_disabled_for_client_side_processing() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=test-image-upside-down.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image-upside-down.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 201, $response->get_status() );

		// Get the attachment metadata directly from the database.
		$metadata = wp_get_attachment_metadata( $data['id'], true );

		// The orientation should still be 3 (not reset to 1) because server-side rotation was disabled.
		$this->assertArrayHasKey( 'image_meta', $metadata );
		$this->assertArrayHasKey( 'orientation', $metadata['image_meta'] );
		$this->assertSame( '3', $metadata['image_meta']['orientation'] );

		// The exif_orientation in the REST response should also be 3.
		$this->assertSame( 3, $data['exif_orientation'] );
	}

	/**
	 * Verifies that full EXIF metadata is extracted and stored during client-side upload flow.
	 *
	 * Uses 2004-07-22-DSC_0008.jpg which has rich EXIF data from a Nikon D70 camera.
	 *
	 * @covers ::create_item
	 * @covers ::prepare_item_for_response
	 * @requires extension exif
	 */
	public function test_full_exif_metadata_extracted_for_client_side_upload() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=2004-07-22-DSC_0008.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/2004-07-22-DSC_0008.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 201, $response->get_status() );
		$this->assertArrayHasKey( 'media_details', $data );
		$this->assertArrayHasKey( 'image_meta', $data['media_details'] );

		$image_meta = $data['media_details']['image_meta'];

		// Verify the full EXIF data is extracted (same data as server-side upload).
		$this->assertSame( '6.3', $image_meta['aperture'] );
		$this->assertSame( 'NIKON D70', $image_meta['camera'] );
		$this->assertSame( '27', $image_meta['focal_length'] );
		$this->assertSame( '400', $image_meta['iso'] );
		// Verify timestamp is set (Nikon D70 image has created_timestamp).
		$this->assertNotEmpty( $image_meta['created_timestamp'] );
	}

	/**
	 * Verifies that EXIF metadata with IPTC data is extracted correctly.
	 *
	 * Uses 2004-07-22-DSC_0007.jpg which has both EXIF and IPTC data.
	 *
	 * @covers ::create_item
	 * @covers ::prepare_item_for_response
	 * @requires extension exif
	 */
	public function test_exif_and_iptc_metadata_extracted() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=2004-07-22-DSC_0007.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/2004-07-22-DSC_0007.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 201, $response->get_status() );

		$image_meta = $data['media_details']['image_meta'];

		// Verify EXIF data from camera.
		$this->assertSame( '6.3', $image_meta['aperture'] );
		$this->assertSame( 'NIKON D70', $image_meta['camera'] );
		$this->assertSame( '18', $image_meta['focal_length'] );
		$this->assertSame( '200', $image_meta['iso'] );

		// Verify IPTC data.
		$this->assertSame( 'IPTC Creator', $image_meta['credit'] );
		$this->assertSame( 'IPTC Caption', $image_meta['caption'] );
		$this->assertSame( 'IPTC Copyright', $image_meta['copyright'] );
		$this->assertSame( 'IPTC Headline', $image_meta['title'] );
	}

	/**
	 * Verifies that sideloading sub-sizes does not modify existing image_meta.
	 *
	 * Since sideload no longer writes metadata, the image_meta should remain
	 * untouched in the database after a sideload.
	 *
	 * @covers ::sideload_item
	 * @requires extension exif
	 */
	public function test_sideload_preserves_image_meta() {
		wp_set_current_user( self::$admin_id );

		// First, upload an image with EXIF data using client-side upload flow.
		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=2004-07-22-DSC_0008.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/2004-07-22-DSC_0008.jpg' ) );
		$response      = rest_get_server()->dispatch( $request );
		$data          = $response->get_data();
		$attachment_id = $data['id'];

		// Record the original metadata.
		$original_metadata = wp_get_attachment_metadata( $attachment_id, true );

		// Now sideload a sub-size.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=2004-07-22-DSC_0008-150x150.jpg' );
		$request->set_param( 'image_size', 'thumbnail' );

		// Use test-image.jpg (50x50) which fits within thumbnail constraints (150x150 max).
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image.jpg' ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 200, $response->get_status() );

		// Verify the metadata is untouched — sideload should not write metadata.
		$metadata_after = wp_get_attachment_metadata( $attachment_id, true );
		$this->assertSame( $original_metadata['image_meta'], $metadata_after['image_meta'] );
		$this->assertArrayNotHasKey( 'thumbnail', $metadata_after['sizes'] ?? array() );
	}

	/**
	 * Verifies that sideload response includes all expected sub-size data fields.
	 *
	 * @covers ::sideload_item
	 */
	public function test_sideloaded_subsize_has_complete_metadata() {
		wp_set_current_user( self::$admin_id );

		/*
		 * Upload through the REST API without server-side sub-sizes, which is the
		 * state a client-side processing flow sideloads into. Generating them
		 * server-side would leave a thumbnail already occupying the sub-size name,
		 * and the sideload keeps the numeric suffix rather than writing over a
		 * file that already exists.
		 */
		$attachment_id = $this->create_attachment_for_sideload();

		/*
		 * Other test files upload canola.jpg from a static fixture, which can
		 * leave one in the uploads directory that the per-test cleanup does not
		 * remove, in which case this attachment is stored as canola-1.jpg. The
		 * sub-size name follows the attachment's own name, so derive it here
		 * rather than assuming a pristine uploads directory.
		 */
		$attachment_name = pathinfo( get_attached_file( $attachment_id ), PATHINFO_FILENAME );
		$sub_size_file   = "$attachment_name-150x150.jpg";

		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', "attachment; filename=$sub_size_file" );
		$request->set_param( 'image_size', 'thumbnail' );

		// Use test-image.jpg (50x50) which fits within thumbnail constraints (150x150 max).
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 200, $response->get_status() );

		// Verify all expected sub-size data fields are present.
		$this->assertArrayHasKey( 'image_size', $data );
		$this->assertArrayHasKey( 'file', $data );
		$this->assertArrayHasKey( 'width', $data );
		$this->assertArrayHasKey( 'height', $data );
		$this->assertArrayHasKey( 'mime_type', $data );
		$this->assertArrayHasKey( 'filesize', $data );

		$this->assertSame( 'thumbnail', $data['image_size'] );
		$this->assertSame( $sub_size_file, $data['file'] );
		$this->assertSame( 'image/jpeg', $data['mime_type'] );
		$this->assertGreaterThan( 0, $data['filesize'] );
	}

	/**
	 * Verifies that exif_orientation is in the schema for images.
	 *
	 * @covers ::get_item_schema
	 */
	public function test_exif_orientation_in_schema() {
		$controller = new Gutenberg_REST_Attachments_Controller( 'attachment' );
		$schema     = $controller->get_item_schema();

		$this->assertArrayHasKey( 'exif_orientation', $schema['properties'] );
		$this->assertSame( 'integer', $schema['properties']['exif_orientation']['type'] );
		$this->assertContains( 'edit', $schema['properties']['exif_orientation']['context'] );
		$this->assertTrue( $schema['properties']['exif_orientation']['readonly'] );
	}

	/**
	 * Verifies that sideloading a scaled image updates the attached file
	 * and returns the correct sub-size data including original_image.
	 *
	 * @link https://github.com/WordPress/wordpress-develop/blob/trunk/tests/phpunit/tests/media.php
	 *      For similar core media tests that verify equivalent server-side behavior.
	 *
	 * @covers ::sideload_item
	 */
	public function test_sideload_scaled_updates_attached_file() {
		wp_set_current_user( self::$admin_id );

		// Upload the original image with client-side processing.
		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=my-photo.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 201, $response->get_status() );
		$attachment_id = $data['id'];

		// Sideload the -scaled version (simulating client-side big image threshold resize).
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=my-photo-scaled.jpg' );
		$request->set_param( 'image_size', 'scaled' );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 200, $response->get_status() );

		// Verify sub-size data includes original_image and dimensions.
		$this->assertSame( 'scaled', $data['image_size'] );
		$this->assertArrayHasKey( 'original_image', $data );
		$this->assertSame( 'my-photo.jpg', $data['original_image'] );
		$this->assertArrayHasKey( 'width', $data );
		$this->assertArrayHasKey( 'height', $data );
		$this->assertArrayHasKey( 'filesize', $data );
		$this->assertGreaterThan( 0, $data['width'] );
		$this->assertGreaterThan( 0, $data['height'] );
		$this->assertGreaterThan( 0, $data['filesize'] );

		// Verify the attached file now points to the scaled version.
		$new_attached_file = get_attached_file( $attachment_id, true );
		$this->assertSame( 'my-photo-scaled.jpg', wp_basename( $new_attached_file ) );
	}

	/**
	 * Verifies that sideloading with image_size=original makes the uploaded
	 * file the attachment's main file and records the current attached file as
	 * `original_image`, mirroring core's _wp_image_meta_replace_original().
	 *
	 * @covers ::sideload_item
	 */
	public function test_sideload_original_replaces_the_attached_file() {
		wp_set_current_user( self::$admin_id );

		// Upload via REST so the file is in the uploads directory.
		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 201, $response->get_status() );
		$attachment_id = $data['id'];

		// The attached file before sideload.
		$attached_file_before = get_attached_file( $attachment_id, true );

		// Sideload the "original" (rotated) version. canola.jpg is 640x480,
		// matching the stored dimensions, so validation passes.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola-original.jpg' );
		$request->set_param( 'image_size', 'original' );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 200, $response->get_status() );

		// The current attached file is recorded as the original_image, and the
		// new main file's dimensions are returned for finalize. Compare against
		// the actual attached file: the stored names may gain a numeric suffix
		// from wp_unique_filename() when earlier tests uploaded the same file.
		$this->assertSame( 'original', $data['image_size'] );
		$this->assertSame( wp_basename( $attached_file_before ), $data['original_image'] );
		$this->assertSame( 640, $data['width'] );
		$this->assertSame( 480, $data['height'] );
		$this->assertGreaterThan( 0, $data['filesize'] );

		// Verify the attached file was replaced by the sideloaded version.
		$attached_file_after = get_attached_file( $attachment_id, true );
		$this->assertSame( wp_basename( $data['file'] ), wp_basename( $attached_file_after ) );
		$this->assertNotSame( $attached_file_before, $attached_file_after, 'Attached file should be replaced by the sideloaded original.' );
	}

	/**
	 * Verifies that sideloading with image_size=original accepts a rotated file
	 * whose dimensions are the transpose of the stored dimensions (EXIF
	 * orientations 5/6/7/8 swap width and height) and makes it the main file.
	 *
	 * Regression test: a strict equality check rejected quarter-turn rotations
	 * with rest_upload_dimension_mismatch.
	 *
	 * @covers ::sideload_item
	 * @covers ::validate_image_dimensions
	 * @covers ::finalize_item
	 */
	public function test_sideload_original_accepts_transposed_dimensions() {
		if ( ! wp_image_editor_supports( array( 'methods' => array( 'rotate' ) ) ) ) {
			$this->markTestSkipped( 'This test requires an image editor with rotation support.' );
		}

		wp_set_current_user( self::$admin_id );

		// Upload a 640x480 image with client-side processing (no server-side
		// rotation), so the stored dimensions stay 640x480.
		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response      = rest_get_server()->dispatch( $request );
		$attachment_id = $response->get_data()['id'];
		$this->assertSame( 201, $response->get_status() );

		// The attached file before sideload becomes the original_image. Its
		// stored name may gain a numeric suffix from wp_unique_filename() when
		// earlier tests uploaded the same file.
		$attached_file_before = get_attached_file( $attachment_id, true );

		// Build a rotated (transposed) version of the source: 640x480 -> 480x640.
		// Save it to a temp file so the source fixture directory is untouched.
		$editor = wp_get_image_editor( DIR_TESTDATA . '/images/canola.jpg' );
		$this->assertNotWPError( $editor );
		$editor->rotate( 90 );
		$saved = $editor->save( wp_tempnam( 'rotated.jpg' ), 'image/jpeg' );
		$this->assertNotWPError( $saved );
		$rotated_path = $saved['path'];
		$rotated_size = getimagesize( $rotated_path );
		$this->assertSame( 480, $rotated_size[0] );
		$this->assertSame( 640, $rotated_size[1] );

		// Sideload the rotated file as the original.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola-rotated.jpg' );
		$request->set_param( 'image_size', 'original' );
		$request->set_body( file_get_contents( $rotated_path ) );
		$response      = rest_get_server()->dispatch( $request );
		$original_data = $response->get_data();

		unlink( $rotated_path );

		// The transposed dimensions must be accepted, not rejected with a 400.
		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 480, $original_data['width'] );
		$this->assertSame( 640, $original_data['height'] );
		$this->assertSame( wp_basename( $attached_file_before ), $original_data['original_image'] );

		// Finalize and confirm the rotated dimensions replace the stored ones.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/finalize" );
		$request->set_param( 'sub_sizes', array( $original_data ) );
		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status() );

		$metadata = wp_get_attachment_metadata( $attachment_id, true );
		$this->assertSame( 480, $metadata['width'] );
		$this->assertSame( 640, $metadata['height'] );
		$this->assertSame( wp_basename( $attached_file_before ), $metadata['original_image'] );
		// The rotated file becomes the main file. Its stored name may gain a
		// numeric suffix (core reserves the `-rotated` suffix), so compare against
		// the file the sideload returned rather than a fixed basename.
		$this->assertSame( $original_data['file'], $metadata['file'] );
	}

	/**
	 * Verifies that the client-side 'original' sideload of an EXIF-rotated image
	 * produces the same attachment metadata as a normal server-side upload of
	 * the same file.
	 *
	 * Uses test-image-rotated-90ccw.jpg (1200x1800, EXIF orientation 6), a
	 * quarter turn that swaps width and height to 1800x1200. The browser rotates
	 * and strips the EXIF orientation; wp_get_image_editor() does the same here,
	 * so no JavaScript is required.
	 *
	 * @covers ::sideload_item
	 * @covers ::finalize_item
	 * @covers ::validate_image_dimensions
	 */
	public function test_original_sideload_matches_server_side_rotation() {
		if ( ! function_exists( 'exif_read_data' ) || ! wp_image_editor_supports( array( 'methods' => array( 'rotate' ) ) ) ) {
			$this->markTestSkipped( 'This test requires the exif extension and an image editor with rotation support.' );
		}

		wp_set_current_user( self::$admin_id );

		$fixture = DIR_TESTDATA . '/images/test-image-rotated-90ccw.jpg';

		// Reference: a normal upload with server-side processing (the classic
		// path). generate_sub_sizes defaults to true, so wp_create_image_subsizes()
		// applies the EXIF rotation.
		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=reference.jpg' );
		$request->set_body( file_get_contents( $fixture ) );
		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 201, $response->get_status() );
		$reference_meta = wp_get_attachment_metadata( $response->get_data()['id'], true );

		// Sanity check that the reference actually rotated, in case the image
		// editor lacks EXIF rotation support.
		$this->assertSame( 1800, $reference_meta['width'], 'Server-side rotation should swap the dimensions.' );
		$this->assertSame( 1200, $reference_meta['height'] );
		$this->assertNotEmpty( $reference_meta['original_image'] );
		$this->assertSame( 1, (int) $reference_meta['image_meta']['orientation'] );

		// Client-side path: upload without server-side processing, so the stored
		// dimensions stay at the un-rotated 1200x1800 and orientation stays 6.
		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=client.jpg' );
		$request->set_param( 'generate_sub_sizes', false );
		$request->set_body( file_get_contents( $fixture ) );
		$response      = rest_get_server()->dispatch( $request );
		$attachment_id = $response->get_data()['id'];
		$this->assertSame( 201, $response->get_status() );

		// Simulate the browser: apply the EXIF orientation and strip the tag.
		$editor = wp_get_image_editor( $fixture );
		$this->assertNotWPError( $editor );
		$editor->maybe_exif_rotate();
		$saved = $editor->save( wp_tempnam( 'client-rotated.jpg' ), 'image/jpeg' );
		$this->assertNotWPError( $saved );

		// Sideload the rotated file as the original, then finalize.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=client-rotated.jpg' );
		$request->set_param( 'image_size', 'original' );
		$request->set_body( file_get_contents( $saved['path'] ) );
		$response      = rest_get_server()->dispatch( $request );
		$original_data = $response->get_data();
		$this->assertSame( 200, $response->get_status() );

		unlink( $saved['path'] );

		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/finalize" );
		$request->set_param( 'sub_sizes', array( $original_data ) );
		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status() );

		$client_meta = wp_get_attachment_metadata( $attachment_id, true );

		// The two paths should produce the same metadata. The filenames differ
		// (reference.jpg vs client.jpg, and the rotated file gets a `-rotated`
		// suffix), so compare dimensions, orientation, and original_image instead
		// of exact filenames.
		$this->assertSame( $reference_meta['width'], $client_meta['width'] );
		$this->assertSame( $reference_meta['height'], $client_meta['height'] );
		$this->assertSame(
			(int) $reference_meta['image_meta']['orientation'],
			(int) $client_meta['image_meta']['orientation']
		);
		$this->assertNotEmpty( $client_meta['original_image'], 'The original file must be preserved as original_image.' );

		// original_image must resolve to the un-rotated 1200x1800 source.
		$client_original = getimagesize( wp_get_original_image_path( $attachment_id ) );
		$this->assertSame( 1200, $client_original[0] );
		$this->assertSame( 1800, $client_original[1] );
	}

	/**
	 * Verifies the full client-side upload flow with scaled image:
	 * upload original, sideload sub-sizes, sideload scaled version, then finalize.
	 *
	 * After finalize, metadata should match core's server-side behavior:
	 * - original_image points to the unscaled original
	 * - attached file points to -scaled version
	 * - sub-sizes are present in metadata
	 *
	 * @covers ::create_item
	 * @covers ::sideload_item
	 * @covers ::finalize_item
	 */
	public function test_full_client_side_upload_flow_with_scaled_image() {
		wp_set_current_user( self::$admin_id );

		// Step 1: Upload the original image with client-side processing.
		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=landscape.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 201, $response->get_status() );
		$attachment_id = $data['id'];
		$this->assertNotEmpty( $data['missing_image_sizes'], 'Should have missing image sizes after client-side upload.' );

		// Step 2: Sideload a thumbnail sub-size (file saved, no metadata written).
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=landscape-150x150.jpg' );
		$request->set_param( 'image_size', 'thumbnail' );

		// Use test-image.jpg (50x50) which fits within thumbnail constraints (150x150 max).
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image.jpg' ) );
		$response       = rest_get_server()->dispatch( $request );
		$thumbnail_data = $response->get_data();
		$this->assertSame( 200, $response->get_status() );

		// Step 3: Sideload the scaled version (big image threshold).
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=landscape-scaled.jpg' );
		$request->set_param( 'image_size', 'scaled' );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response    = rest_get_server()->dispatch( $request );
		$scaled_data = $response->get_data();
		$this->assertSame( 200, $response->get_status() );

		// Before finalize: metadata should NOT have the sub-sizes.
		$metadata_before = wp_get_attachment_metadata( $attachment_id, true );
		$this->assertArrayNotHasKey( 'thumbnail', $metadata_before['sizes'] ?? array() );

		// Step 4: Finalize with all collected sub-size data.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/finalize" );
		$request->set_param( 'sub_sizes', array( $thumbnail_data, $scaled_data ) );

		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status() );

		// Verify final metadata matches expected state.
		$metadata = wp_get_attachment_metadata( $attachment_id, true );

		// original_image should point to the original unscaled file.
		$this->assertArrayHasKey( 'original_image', $metadata );
		$this->assertSame( 'landscape.jpg', $metadata['original_image'], 'original_image should be the original filename.' );

		// The attached file should now be the scaled version.
		$attached_file = get_attached_file( $attachment_id, true );
		$this->assertSame( 'landscape-scaled.jpg', wp_basename( $attached_file ), 'Attached file should be the -scaled version.' );

		// The metadata file should reflect the scaled version.
		$this->assertStringContainsString( 'landscape-scaled.jpg', $metadata['file'] );

		// Sub-sizes should be present after finalize.
		$this->assertArrayHasKey( 'thumbnail', $metadata['sizes'] );
		$this->assertSame( 'landscape-150x150.jpg', $metadata['sizes']['thumbnail']['file'] );

		// wp_get_original_image_path should resolve to the original.
		$original_path = wp_get_original_image_path( $attachment_id );
		$this->assertSame( 'landscape.jpg', wp_basename( $original_path ) );
	}

	/**
	 * Verifies that the scaled sideload filename filter works correctly
	 * and prevents WordPress from adding numeric suffixes to -scaled filenames.
	 *
	 * @covers ::sideload_item
	 */
	public function test_sideload_scaled_filename_not_suffixed() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=test-photo.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 201, $response->get_status() );
		$attachment_id = $data['id'];

		// Sideload the scaled version.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=test-photo-scaled.jpg' );
		$request->set_param( 'image_size', 'scaled' );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 200, $response->get_status() );

		// The filename should not have a numeric suffix like -scaled-1.jpg.
		$attached_file = get_attached_file( $attachment_id, true );
		$this->assertSame( 'test-photo-scaled.jpg', wp_basename( $attached_file ), 'Scaled filename should not have a numeric suffix.' );
		$this->assertStringNotContainsString( '-scaled-1', wp_basename( $attached_file ) );
	}

	/**
	 * Verifies that the server leaves the uploaded full-size image untouched
	 * when the client generates the sub-sizes.
	 *
	 * Scaling it here would create a `-scaled` file that the client's own
	 * scaled sideload then collides with.
	 *
	 * @link https://core.trac.wordpress.org/ticket/65708
	 *
	 * @covers ::create_item
	 */
	public function test_create_item_does_not_scale_when_client_generates_sub_sizes() {
		wp_set_current_user( self::$admin_id );

		// canola.jpg is 640x480, so a 100px threshold would scale it down.
		add_filter( 'big_image_size_threshold', array( $this, 'filter_low_big_image_size_threshold' ) );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=big-photo.jpg' );
		$request->set_param( 'generate_sub_sizes', false );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 201, $response->get_status() );
		$attachment_id = $response->get_data()['id'];

		$this->assertSame( 'big-photo.jpg', wp_basename( get_attached_file( $attachment_id, true ) ), 'The upload should be stored untouched.' );

		$metadata = wp_get_attachment_metadata( $attachment_id, true );
		$this->assertArrayNotHasKey( 'original_image', $metadata, 'No original_image should be recorded when the server does not scale the upload.' );
	}

	/**
	 * Verifies that the full client-side flow for an image over the "big image"
	 * threshold writes only files that the metadata tracks.
	 *
	 * When the server scales the upload as well, its full-size file is left
	 * orphaned on disk, the client's scaled sideload is renamed `-scaled-1`,
	 * and the sub-sizes inherit the numbered name.
	 *
	 * @link https://core.trac.wordpress.org/ticket/65708
	 *
	 * @covers ::create_item
	 * @covers ::sideload_item
	 * @covers ::finalize_item
	 */
	public function test_client_side_big_image_flow_leaves_no_orphaned_files() {
		wp_set_current_user( self::$admin_id );

		add_filter( 'big_image_size_threshold', array( $this, 'filter_low_big_image_size_threshold' ) );

		$upload_dir   = wp_upload_dir();
		$files_before = glob( $upload_dir['path'] . '/*' );

		// 1. Upload the full-size image; the client owns all derivatives.
		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=big-photo.jpg' );
		$request->set_param( 'generate_sub_sizes', false );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 201, $response->get_status() );
		$attachment_id = $response->get_data()['id'];

		// 2. Sideload a thumbnail, as the client does for each missing size.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=big-photo-150x150.jpg' );
		$request->set_param( 'image_size', 'thumbnail' );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image.jpg' ) );
		$response       = rest_get_server()->dispatch( $request );
		$thumbnail_data = $response->get_data();

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 'big-photo-150x150.jpg', $thumbnail_data['file'], 'The thumbnail should not inherit a numeric collision suffix.' );

		// 3. Sideload the scaled full-size image.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=big-photo-scaled.jpg' );
		$request->set_param( 'image_size', 'scaled' );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response    = rest_get_server()->dispatch( $request );
		$scaled_data = $response->get_data();

		$this->assertSame( 200, $response->get_status() );

		// 4. Finalize, writing the collected sub-size metadata in one pass.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/finalize" );
		$request->set_param( 'sub_sizes', array( $thumbnail_data, $scaled_data ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 200, $response->get_status() );

		$metadata = wp_get_attachment_metadata( $attachment_id, true );

		$this->assertSame( 'big-photo.jpg', $metadata['original_image'], 'The untouched upload should be recorded as original_image.' );
		$this->assertSame( 'big-photo-scaled.jpg', wp_basename( $metadata['file'] ), 'The scaled image should become the attached file.' );
		$this->assertSame( 'big-photo-150x150.jpg', $metadata['sizes']['thumbnail']['file'], 'The thumbnail should keep its dimension-based name.' );

		// Every file written for this attachment must be reachable from the
		// metadata, otherwise it is orphaned on disk.
		$written = array_map( 'wp_basename', array_diff( glob( $upload_dir['path'] . '/*' ), (array) $files_before ) );
		sort( $written );
		$this->assertSame(
			array( 'big-photo-150x150.jpg', 'big-photo-scaled.jpg', 'big-photo.jpg' ),
			$written,
			'The flow should write only the full-size upload, its scaled copy, and the sub-sizes.'
		);

		// Deleting the attachment should clean all of them up.
		wp_delete_attachment( $attachment_id, true );

		$remaining = array_diff( glob( $upload_dir['path'] . '/*' ), (array) $files_before );
		$this->assertSame( array(), array_values( $remaining ), 'Deleting the attachment should leave no files behind.' );
	}

	/**
	 * Returns a "big image" threshold low enough that the test images exceed it.
	 *
	 * @return int Threshold in pixels.
	 */
	public function filter_low_big_image_size_threshold() {
		return 100;
	}

	/**
	 * Verifies that the sideload route declares `convert_format` as a boolean arg.
	 *
	 * Without this declaration, multipart/form-data requests deliver the value as
	 * a string ("false") which evaluates truthy in PHP, so the sideload handler's
	 * `if ( ! $request['convert_format'] )` check never fires and the
	 * `image_editor_output_format` filter is never suppressed — meaning the
	 * server still performs the format conversion the client opted out of.
	 *
	 * @covers ::register_routes
	 */
	public function test_sideload_route_declares_convert_format_boolean() {
		$routes = rest_get_server()->get_routes();
		$this->assertArrayHasKey( '/wp/v2/media/(?P<id>[\d]+)/sideload', $routes );

		$creatable = null;
		foreach ( $routes['/wp/v2/media/(?P<id>[\d]+)/sideload'] as $route ) {
			if ( in_array( WP_REST_Server::CREATABLE, (array) $route['methods'], true ) ||
				! empty( $route['methods'][ WP_REST_Server::CREATABLE ] ) ) {
				$creatable = $route;
				break;
			}
		}

		$this->assertNotNull( $creatable, 'The sideload route should register a CREATABLE handler.' );
		$this->assertArrayHasKey( 'convert_format', $creatable['args'] );
		$this->assertSame( 'boolean', $creatable['args']['convert_format']['type'] );
		$this->assertSame( true, $creatable['args']['convert_format']['default'] );
	}

	/**
	 * Verifies that the sideload route does not advertise a generate_sub_sizes arg.
	 *
	 * sideload_item() never reads generate_sub_sizes, so advertising it on the
	 * route would silently mislead clients into expecting server-side sub-size
	 * generation. That arg only does real work on create_item() (POST /wp/v2/media).
	 *
	 * @covers ::register_routes
	 */
	public function test_sideload_route_omits_generate_sub_sizes() {
		$routes = rest_get_server()->get_routes();
		$this->assertArrayHasKey( '/wp/v2/media/(?P<id>[\d]+)/sideload', $routes );

		foreach ( $routes['/wp/v2/media/(?P<id>[\d]+)/sideload'] as $route ) {
			$this->assertArrayNotHasKey(
				'generate_sub_sizes',
				$route['args'],
				'Sideload route should not advertise the unused generate_sub_sizes arg.'
			);
		}
	}

	/**
	 * Verifies that sideloading with `convert_format=false` (as a string, matching
	 * multipart/form-data semantics) suppresses the alt-extension collision check
	 * inside `wp_unique_filename()`, so a companion file that shares the attachment's
	 * basename does not get a numeric suffix.
	 *
	 * This mirrors the HEIC companion upload flow: the client uploads a JPEG
	 * derivative via the create endpoint, then sideloads the original HEIC under
	 * the same stem. Without the arg declared as boolean, "false" coerces truthy
	 * and the filter is never added, so the HEIC gets bumped to `-1` while the
	 * JPEG stays at no suffix — and the two companion files drift further apart
	 * on subsequent uploads.
	 *
	 * Uses PNG as a stand-in because a) the test environment may not ship a
	 * fully decodable HEIC via wp_handle_sideload, and b) WordPress core's
	 * default `image_editor_output_format` only maps HEIC/HEIF → JPEG. A local
	 * filter adds a PNG → JPEG mapping so PNG triggers the same alt-ext check
	 * the HEIC flow does in production.
	 *
	 * @covers ::sideload_item
	 * @covers ::register_routes
	 */
	public function test_sideload_convert_format_false_suppresses_alt_ext_suffix() {
		wp_set_current_user( self::$admin_id );

		// Upload a JPEG "parent" attachment the way client-side uploads do.
		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=heic-companion.jpg' );
		$request->set_param( 'generate_sub_sizes', false );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );

		$response      = rest_get_server()->dispatch( $request );
		$attachment_id = $response->get_data()['id'];
		$this->assertSame( 201, $response->get_status() );

		// Simulate an alt-ext conversion mapping so an alt-extension companion
		// (PNG here, HEIC in production) would otherwise get a `-1` suffix.
		$add_png_mapping = static function ( $formats ) {
			$formats['image/png'] = 'image/jpeg';
			return $formats;
		};
		add_filter( 'image_editor_output_format', $add_png_mapping, 5 );

		// Sideload a companion sharing the same basename. Pass `convert_format`
		// as the string "false" to match multipart/form-data request semantics.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/png' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=heic-companion.png' );
		$request->set_param( 'image_size', Gutenberg_REST_Attachments_Controller::IMAGE_SIZE_SOURCE_ORIGINAL );
		$request->set_param( 'convert_format', 'false' );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/one-blue-pixel-100x100.png' ) );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'image_editor_output_format', $add_png_mapping, 5 );

		$this->assertSame( 200, $response->get_status() );

		$data = $response->get_data();
		$this->assertSame(
			'heic-companion.png',
			$data['file'],
			'Companion file should share the attachment basename without a numeric suffix.'
		);
	}

	/**
	 * Verifies that a source-format original sideload succeeds even when
	 * wp_getimagesize() cannot read the file's dimensions.
	 *
	 * The `source_original` companion (e.g. the HEIC kept next to its JPEG
	 * derivative) is stored byte-for-byte: its dimensions are neither validated
	 * nor recorded, and servers without HEIC/HEIF support cannot read them at
	 * all. The dimension read must therefore be skipped entirely - running it
	 * would reject the companion as "corrupted or unsupported" on exactly the
	 * servers the client-side flow is designed to help.
	 *
	 * @covers ::sideload_item
	 * @covers ::validate_image_dimensions
	 */
	public function test_sideload_source_original_skips_dimension_read() {
		if ( ! file_exists( DIR_TESTDATA . '/images/test-image.heic' ) ) {
			$this->markTestSkipped( 'The HEIC test fixture is not available.' );
		}

		wp_set_current_user( self::$admin_id );

		// Upload the JPEG derivative the way client-side uploads do.
		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=heic-source.jpg' );
		$request->set_param( 'generate_sub_sizes', false );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );

		$response      = rest_get_server()->dispatch( $request );
		$attachment_id = $response->get_data()['id'];
		$this->assertSame( 201, $response->get_status() );

		// Sideload the real HEIC companion. On servers without HEIC support
		// wp_getimagesize() returns false for this file, so the sideload only
		// succeeds when the dimension read is skipped for source originals.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/heic' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=heic-source.heic' );
		$request->set_param( 'image_size', Gutenberg_REST_Attachments_Controller::IMAGE_SIZE_SOURCE_ORIGINAL );
		$request->set_param( 'convert_format', false );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image.heic' ) );

		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 200, $response->get_status(), 'Sideloading a source-format original should succeed regardless of server-side HEIC support.' );

		$data = $response->get_data();
		$this->assertSame( Gutenberg_REST_Attachments_Controller::IMAGE_SIZE_SOURCE_ORIGINAL, $data['image_size'], 'Response should echo the image_size.' );
		$this->assertMatchesRegularExpression( '/heic-source.*\.heic$/', $data['file'], 'Response file should reference the HEIC filename.' );
		$this->assertArrayNotHasKey( 'width', $data, 'Source originals should not record dimensions.' );
	}

	/**
	 * Verifies that sideloading with an array of size names returns the array
	 * preserved in the sub_size response, and that finalize registers the same
	 * file under every name.
	 *
	 * This supports deduplication of client-side generated sub-sizes when multiple
	 * registered sizes share identical dimensions (e.g. Twenty Eleven's `large`
	 * is 768x1024, matching core's `medium_large`). One physical file should be
	 * registered under every matching size name.
	 *
	 * @covers ::sideload_item
	 * @covers ::finalize_item
	 * @covers ::register_routes
	 */
	public function test_sideload_item_accepts_array_of_image_sizes() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=dedup-array.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response      = rest_get_server()->dispatch( $request );
		$data          = $response->get_data();
		$attachment_id = $data['id'];

		// Register a custom size with the same dimensions as `medium` so both
		// sizes resolve to one sideloaded file.
		add_image_size( 'duplicate_of_medium', 300, 300, false );

		// Sideload one physical file for both sizes.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=dedup-array-300x200.jpg' );
		$request->set_param( 'image_size', array( 'medium', 'duplicate_of_medium' ) );

		// Use test-image.jpg (50x50) which fits within medium (300x300) and duplicate_of_medium (300x300).
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image.jpg' ) );
		$response      = rest_get_server()->dispatch( $request );
		$sub_size_data = $response->get_data();

		$this->assertSame( 200, $response->get_status() );
		// The sideload response should preserve the array of size names so the
		// client can forward it to finalize as a single sub-size entry.
		$this->assertSame(
			array( 'medium', 'duplicate_of_medium' ),
			$sub_size_data['image_size']
		);
		$this->assertSame( 'dedup-array-300x200.jpg', $sub_size_data['file'] );

		// Finalize: one sub-size entry with an array of names should register
		// the same file under each name.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/finalize" );
		$request->set_param( 'sub_sizes', array( $sub_size_data ) );

		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status() );

		remove_image_size( 'duplicate_of_medium' );

		$metadata = wp_get_attachment_metadata( $attachment_id, true );
		$this->assertArrayHasKey( 'medium', $metadata['sizes'] );
		$this->assertArrayHasKey( 'duplicate_of_medium', $metadata['sizes'] );
		$this->assertSame( 'dedup-array-300x200.jpg', $metadata['sizes']['medium']['file'] );
		$this->assertSame( 'dedup-array-300x200.jpg', $metadata['sizes']['duplicate_of_medium']['file'] );
		$this->assertSame(
			$metadata['sizes']['medium']['file'],
			$metadata['sizes']['duplicate_of_medium']['file']
		);
	}

	/**
	 * Verifies that sideloading with a single-element array of size names
	 * returns sub_size_data that finalize applies equivalently to a plain string.
	 *
	 * @covers ::sideload_item
	 * @covers ::finalize_item
	 */
	public function test_sideload_item_accepts_single_element_array() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=dedup-single.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response      = rest_get_server()->dispatch( $request );
		$data          = $response->get_data();
		$attachment_id = $data['id'];

		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=dedup-single-thumb.jpg' );
		$request->set_param( 'image_size', array( 'thumbnail' ) );

		// Use test-image.jpg (50x50) which fits within thumbnail constraints (150x150 max).
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image.jpg' ) );
		$response      = rest_get_server()->dispatch( $request );
		$sub_size_data = $response->get_data();

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( array( 'thumbnail' ), $sub_size_data['image_size'] );

		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/finalize" );
		$request->set_param( 'sub_sizes', array( $sub_size_data ) );

		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status() );

		$metadata = wp_get_attachment_metadata( $attachment_id, true );
		$this->assertArrayHasKey( 'thumbnail', $metadata['sizes'] );
		$this->assertSame( 'dedup-single-thumb.jpg', $metadata['sizes']['thumbnail']['file'] );
	}

	/**
	 * Verifies that finalize writes sub-size metadata from the sub_sizes parameter.
	 *
	 * @covers ::finalize_item
	 */
	public function test_finalize_writes_regular_sub_sizes() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=finalize-test.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response      = rest_get_server()->dispatch( $request );
		$data          = $response->get_data();
		$attachment_id = $data['id'];

		// Sideload the sub-sizes so finalize has provenance-backed entries to
		// store. test-image.jpg is 50x50, within both size maximums.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=finalize-test-150x150.jpg' );
		$request->set_param( 'image_size', 'thumbnail' );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image.jpg' ) );
		$response       = rest_get_server()->dispatch( $request );
		$thumbnail_data = $response->get_data();
		$this->assertSame( 200, $response->get_status(), 'Sideloading the thumbnail should succeed.' );

		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=finalize-test-300x200.jpg' );
		$request->set_param( 'image_size', 'medium' );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image.jpg' ) );
		$response    = rest_get_server()->dispatch( $request );
		$medium_data = $response->get_data();
		$this->assertSame( 200, $response->get_status(), 'Sideloading the medium size should succeed.' );

		// Call finalize with sub_sizes.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/finalize" );
		$request->set_param( 'sub_sizes', array( $thumbnail_data, $medium_data ) );

		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status() );

		$metadata = wp_get_attachment_metadata( $attachment_id, true );

		// Verify both sub-sizes were written.
		$this->assertArrayHasKey( 'thumbnail', $metadata['sizes'] );
		$this->assertArrayHasKey( 'medium', $metadata['sizes'] );

		// Verify thumbnail metadata.
		$this->assertSame( $thumbnail_data['width'], $metadata['sizes']['thumbnail']['width'] );
		$this->assertSame( $thumbnail_data['height'], $metadata['sizes']['thumbnail']['height'] );
		$this->assertSame( 'finalize-test-150x150.jpg', $metadata['sizes']['thumbnail']['file'] );
		$this->assertSame( 'image/jpeg', $metadata['sizes']['thumbnail']['mime-type'] );
		$this->assertSame( $thumbnail_data['filesize'], $metadata['sizes']['thumbnail']['filesize'] );

		// Verify medium metadata.
		$this->assertSame( $medium_data['width'], $metadata['sizes']['medium']['width'] );
		$this->assertSame( $medium_data['height'], $metadata['sizes']['medium']['height'] );
		$this->assertSame( 'finalize-test-300x200.jpg', $metadata['sizes']['medium']['file'] );
		$this->assertSame( 'image/jpeg', $metadata['sizes']['medium']['mime-type'] );
		$this->assertSame( $medium_data['filesize'], $metadata['sizes']['medium']['filesize'] );
	}

	/**
	 * Verifies that the finalize response carries the generated sub-sizes.
	 *
	 * The response is prepared after the sub-size metadata has been written, so
	 * it is the finished attachment record. The editor stores it as-is instead
	 * of fetching the attachment again to pick the sizes up, which is what
	 * keeps a client-side upload correct when a refetch would be answered with
	 * the pre-finalize record - either by an out-of-order response or by a host
	 * cache keyed on the request URL.
	 *
	 * @link https://github.com/WordPress/gutenberg/issues/81844
	 *
	 * @covers ::finalize_item
	 */
	public function test_finalize_response_contains_generated_sub_sizes() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=finalize-response-test.jpg' );
		$request->set_param( 'generate_sub_sizes', false );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );

		$response      = rest_get_server()->dispatch( $request );
		$data          = $response->get_data();
		$attachment_id = $data['id'];

		// Nothing has generated sub-sizes yet, which is the window in which the
		// editor's first read of the attachment happens.
		$this->assertEmpty(
			(array) $data['media_details']['sizes'],
			'The create response should not carry sub-sizes yet.'
		);

		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=finalize-response-test-150x150.jpg' );
		$request->set_param( 'image_size', 'thumbnail' );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image.jpg' ) );

		$response       = rest_get_server()->dispatch( $request );
		$thumbnail_data = $response->get_data();
		$this->assertSame( 200, $response->get_status(), 'Sideloading the thumbnail should succeed.' );

		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/finalize" );
		$request->set_param( 'sub_sizes', array( $thumbnail_data ) );

		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status() );

		$data = $response->get_data();
		$this->assertArrayHasKey( 'media_details', $data );
		$this->assertArrayHasKey(
			'thumbnail',
			$data['media_details']['sizes'],
			'The finalize response should list the sideloaded sub-size.'
		);

		// source_url is what the Image block's Resolution control offers.
		$this->assertArrayHasKey(
			'source_url',
			$data['media_details']['sizes']['thumbnail'],
			'Each sub-size in the finalize response should carry its URL.'
		);
		$this->assertStringEndsWith(
			'finalize-response-test-150x150.jpg',
			$data['media_details']['sizes']['thumbnail']['source_url']
		);

		// The finalize response must match what a later read would return, as
		// the editor stores it in place of that read.
		$request = new WP_REST_Request( 'GET', "/wp/v2/media/$attachment_id" );
		$request->set_param( 'context', 'view' );
		$fetched = rest_get_server()->dispatch( $request )->get_data();

		$this->assertSame(
			array_keys( (array) $fetched['media_details']['sizes'] ),
			array_keys( (array) $data['media_details']['sizes'] ),
			'The finalize response should carry the same sizes a refetch would.'
		);
	}

	/**
	 * Verifies that the finalize response reflects the post row as it stands
	 * after the metadata has been generated.
	 *
	 * finalize_item() applies the 'wp_generate_attachment_metadata' filter
	 * before preparing its response, and a callback is free to rewrite the
	 * attachment's post row - an optimizer that converts the file updates
	 * post_mime_type, for instance. The editor stores this response as its
	 * copy of the record rather than reading the attachment again, so
	 * anything stale here is what the block keeps for the session.
	 *
	 * @link https://github.com/WordPress/gutenberg/issues/81844
	 *
	 * @covers ::finalize_item
	 */
	public function test_finalize_response_reflects_post_row_changed_by_metadata_filter() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=filtered-post-row.jpg' );
		$request->set_param( 'generate_sub_sizes', false );
		$request->set_param( 'title', 'Original title' );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );

		$attachment_id = rest_get_server()->dispatch( $request )->get_data()['id'];

		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=filtered-post-row-150x150.jpg' );
		$request->set_param( 'image_size', 'thumbnail' );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image.jpg' ) );

		$thumbnail_data = rest_get_server()->dispatch( $request )->get_data();

		// Stands in for a plugin that rewrites the post row as the metadata is
		// generated. Added after the upload so only finalize runs it.
		add_filter(
			'wp_generate_attachment_metadata',
			static function ( $metadata, $id ) {
				wp_update_post(
					array(
						'ID'         => $id,
						'post_title' => 'Rewritten while generating metadata',
					)
				);
				return $metadata;
			},
			10,
			2
		);

		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/finalize" );
		$request->set_param( 'sub_sizes', array( $thumbnail_data ) );

		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status() );

		$this->assertSame(
			'Rewritten while generating metadata',
			get_post( $attachment_id )->post_title,
			'The filter should have rewritten the stored post row.'
		);

		$this->assertSame(
			'Rewritten while generating metadata',
			$response->get_data()['title']['raw'],
			'The finalize response should carry the rewritten post row, not the row as it was before the metadata was generated.'
		);
	}

	/**
	 * Verifies that finalize fails when the attachment no longer exists by the
	 * time its response is prepared.
	 *
	 * A 'wp_generate_attachment_metadata' callback that rejects the file and
	 * deletes the attachment must not be answered with a 200 built from the row
	 * as it was before the callback ran: the editor would store that stale
	 * record and report the upload as complete.
	 *
	 * @link https://github.com/WordPress/gutenberg/issues/81844
	 *
	 * @covers ::finalize_item
	 */
	public function test_finalize_fails_when_metadata_filter_deletes_attachment() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=deleted-while-finalizing.jpg' );
		$request->set_param( 'generate_sub_sizes', false );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );

		$attachment_id = rest_get_server()->dispatch( $request )->get_data()['id'];

		add_filter(
			'wp_generate_attachment_metadata',
			static function ( $metadata, $id ) {
				wp_delete_attachment( $id, true );
				return $metadata;
			},
			10,
			2
		);

		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/finalize" );
		$request->set_param( 'sub_sizes', array() );

		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_post_invalid_id', $response, 404 );
	}

	/**
	 * Verifies that finalize writes scaled sub-size metadata correctly.
	 *
	 * @covers ::finalize_item
	 */
	public function test_finalize_writes_scaled_metadata() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=big-photo.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response      = rest_get_server()->dispatch( $request );
		$data          = $response->get_data();
		$attachment_id = $data['id'];

		// Sideload the client-scaled image so finalize has a provenance-backed
		// 'scaled' entry to store.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=big-photo-scaled.jpg' );
		$request->set_param( 'image_size', 'scaled' );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status(), 'Sideloading the scaled image should succeed.' );
		$sub_size = $response->get_data();

		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/finalize" );
		$request->set_param( 'sub_sizes', array( $sub_size ) );

		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status() );

		$metadata = wp_get_attachment_metadata( $attachment_id, true );

		$this->assertSame( 'big-photo.jpg', $metadata['original_image'] );
		$this->assertSame( $sub_size['width'], $metadata['width'] );
		$this->assertSame( $sub_size['height'], $metadata['height'] );
		$this->assertSame( $sub_size['filesize'], $metadata['filesize'] );
		$this->assertSame( $sub_size['file'], $metadata['file'] );
		$this->assertStringEndsWith( 'big-photo-scaled.jpg', $metadata['file'] );
	}

	/**
	 * Verifies that finalize resets the stored EXIF orientation for `scaled`
	 * sub-sizes. The client (vips) applies the EXIF rotation when scaling, so
	 * the stored orientation must be reset to 1 as wp_create_image_subsizes()
	 * does, or exif_orientation would keep reporting the pre-rotation value.
	 *
	 * @covers ::finalize_item
	 */
	public function test_finalize_scaled_resets_orientation() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=big-rotated-photo.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response      = rest_get_server()->dispatch( $request );
		$attachment_id = $response->get_data()['id'];

		// Simulate an EXIF-rotated upload: canola.jpg carries no orientation
		// tag, so store the pre-rotation value directly.
		$metadata                              = wp_get_attachment_metadata( $attachment_id, true );
		$metadata['image_meta']['orientation'] = 6;
		wp_update_attachment_metadata( $attachment_id, $metadata );

		// Sideload the client-scaled image so finalize has a provenance-backed
		// 'scaled' entry to store.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=big-rotated-photo-scaled.jpg' );
		$request->set_param( 'image_size', 'scaled' );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status(), 'Sideloading the scaled image should succeed.' );
		$sub_size = $response->get_data();

		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/finalize" );
		$request->set_param( 'sub_sizes', array( $sub_size ) );

		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status() );

		$metadata = wp_get_attachment_metadata( $attachment_id, true );
		$this->assertSame( 1, (int) $metadata['image_meta']['orientation'], 'Finalizing a scaled sub-size should reset the stored EXIF orientation.' );
	}

	/**
	 * Verifies that finalize ignores an `original`/`scaled` entry that is
	 * missing the file name, so a malformed payload cannot blank out the main
	 * file metadata.
	 *
	 * @covers ::finalize_item
	 */
	public function test_finalize_ignores_main_file_entry_without_file() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=guarded.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response      = rest_get_server()->dispatch( $request );
		$attachment_id = $response->get_data()['id'];

		$metadata_before = wp_get_attachment_metadata( $attachment_id, true );

		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/finalize" );
		$request->set_param(
			'sub_sizes',
			array(
				array(
					'image_size' => 'original',
					'width'      => 9999,
					'height'     => 9999,
				),
			)
		);

		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status() );

		$metadata = wp_get_attachment_metadata( $attachment_id, true );
		$this->assertSame( $metadata_before['file'], $metadata['file'], 'The main file must not be blanked by an entry without a file.' );
		$this->assertSame( $metadata_before['width'], $metadata['width'] );
		$this->assertSame( $metadata_before['height'], $metadata['height'] );
		$this->assertArrayNotHasKey( 'original_image', $metadata );
	}

	/**
	 * Verifies that finalize applies the `original` sub-size metadata: the
	 * sideloaded (rotated) file becomes the main file and the current attached
	 * file is recorded as `original_image`.
	 *
	 * @covers ::finalize_item
	 */
	public function test_finalize_writes_original_metadata() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=rotated-photo.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response      = rest_get_server()->dispatch( $request );
		$data          = $response->get_data();
		$attachment_id = $data['id'];

		// Sideload the "original" version (simulating a rotated image).
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=rotated-photo-original.jpg' );
		$request->set_param( 'image_size', 'original' );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response      = rest_get_server()->dispatch( $request );
		$original_data = $response->get_data();

		$this->assertSame( 200, $response->get_status() );

		// Finalize with the original sub-size data.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/finalize" );
		$request->set_param( 'sub_sizes', array( $original_data ) );

		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status() );

		$metadata = wp_get_attachment_metadata( $attachment_id, true );
		// The rotated file becomes the main file; the original is kept as original_image.
		$this->assertSame( 'rotated-photo.jpg', $metadata['original_image'] );
		$this->assertSame( 640, $metadata['width'] );
		$this->assertSame( 480, $metadata['height'] );
		$this->assertStringEndsWith( 'rotated-photo-original.jpg', $metadata['file'] );
	}

	/**
	 * Verifies that finalize with empty sub_sizes still triggers the
	 * wp_generate_attachment_metadata filter.
	 *
	 * @covers ::finalize_item
	 */
	public function test_finalize_with_empty_sub_sizes() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=simple.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response      = rest_get_server()->dispatch( $request );
		$data          = $response->get_data();
		$attachment_id = $data['id'];

		$filter_called = false;
		add_filter(
			'wp_generate_attachment_metadata',
			function ( $metadata ) use ( &$filter_called ) {
				$filter_called = true;
				return $metadata;
			}
		);

		$request  = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/finalize" );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 200, $response->get_status() );
		$this->assertTrue( $filter_called, 'wp_generate_attachment_metadata filter should be triggered.' );
	}

	/**
	 * Verifies that finalize preserves existing image_meta when adding sub-sizes.
	 *
	 * @covers ::finalize_item
	 * @requires extension exif
	 */
	public function test_finalize_preserves_image_meta() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=2004-07-22-DSC_0008.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/2004-07-22-DSC_0008.jpg' ) );
		$response      = rest_get_server()->dispatch( $request );
		$data          = $response->get_data();
		$attachment_id = $data['id'];

		$original_image_meta = wp_get_attachment_metadata( $attachment_id, true )['image_meta'];

		// Sideload a thumbnail sub-size so finalize has a provenance-backed file
		// to store. test-image.jpg is 50x50, within the thumbnail maximum.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=2004-07-22-DSC_0008-thumb.jpg' );
		$request->set_param( 'image_size', 'thumbnail' );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status(), 'Sideloading a thumbnail should succeed.' );
		$sub_size = $response->get_data();

		// Finalize with the sideloaded thumbnail sub-size.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/finalize" );
		$request->set_param( 'sub_sizes', array( $sub_size ) );

		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status() );

		$metadata = wp_get_attachment_metadata( $attachment_id, true );

		// Sub-size should be present.
		$this->assertArrayHasKey( 'thumbnail', $metadata['sizes'] );

		// EXIF data should be preserved.
		$this->assertSame( $original_image_meta['aperture'], $metadata['image_meta']['aperture'] );
		$this->assertSame( $original_image_meta['camera'], $metadata['image_meta']['camera'] );
		$this->assertSame( $original_image_meta['focal_length'], $metadata['image_meta']['focal_length'] );
		$this->assertSame( $original_image_meta['iso'], $metadata['image_meta']['iso'] );
	}

	/**
	 * Verifies metadata consistency between server-side and client-side upload flows.
	 *
	 * The same image uploaded with server-side processing (generate_sub_sizes=true)
	 * should have the same image_meta as when uploaded with client-side processing
	 * (generate_sub_sizes=false).
	 *
	 * @covers ::create_item
	 * @requires extension exif
	 */
	public function test_metadata_consistency_between_upload_flows() {
		wp_set_current_user( self::$admin_id );

		// Upload with server-side processing (default).
		$request_server = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request_server->set_header( 'Content-Type', 'image/jpeg' );
		$request_server->set_header( 'Content-Disposition', 'attachment; filename=server-side-upload.jpg' );
		$request_server->set_body( file_get_contents( DIR_TESTDATA . '/images/2004-07-22-DSC_0008.jpg' ) );
		$response_server = rest_get_server()->dispatch( $request_server );
		$data_server     = $response_server->get_data();

		// Upload with client-side processing.
		$request_client = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request_client->set_header( 'Content-Type', 'image/jpeg' );
		$request_client->set_header( 'Content-Disposition', 'attachment; filename=client-side-upload.jpg' );
		$request_client->set_param( 'generate_sub_sizes', false );

		$request_client->set_body( file_get_contents( DIR_TESTDATA . '/images/2004-07-22-DSC_0008.jpg' ) );
		$response_client = rest_get_server()->dispatch( $request_client );
		$data_client     = $response_client->get_data();

		$this->assertSame( 201, $response_server->get_status() );
		$this->assertSame( 201, $response_client->get_status() );

		$meta_server = $data_server['media_details']['image_meta'];
		$meta_client = $data_client['media_details']['image_meta'];

		// The core EXIF fields should be identical.
		$this->assertSame( $meta_server['aperture'], $meta_client['aperture'] );
		$this->assertSame( $meta_server['camera'], $meta_client['camera'] );
		$this->assertSame( $meta_server['focal_length'], $meta_client['focal_length'] );
		$this->assertSame( $meta_server['iso'], $meta_client['iso'] );
		$this->assertSame( $meta_server['shutter_speed'], $meta_client['shutter_speed'] );
		$this->assertSame( $meta_server['created_timestamp'], $meta_client['created_timestamp'] );
	}

	/**
	 * @covers ::sideload_item
	 * @covers ::validate_image_dimensions
	 */
	public function test_sideload_item_rejects_oversized_dimensions() {
		wp_set_current_user( self::$admin_id );

		// create_upload_object() puts the file in the uploads directory, as a
		// real upload does. Sideloads are placed alongside the attachment, so a
		// fixture pointing outside the uploads directory is not a state the
		// endpoint accepts.
		$attachment_id = self::factory()->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg' );

		// Upload a large image claiming it's a thumbnail (typically 150x150 max).
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola-150x150.jpg' );
		$request->set_param( 'image_size', 'thumbnail' );

		// canola.jpg is 1024x768, much larger than thumbnail dimensions.
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 400, $response->get_status() );
		$this->assertSame( 'rest_upload_dimension_mismatch', $response->get_data()['code'] );
	}

	/**
	 * @covers ::sideload_item
	 * @covers ::validate_image_dimensions
	 */
	public function test_sideload_item_accepts_valid_dimensions() {
		wp_set_current_user( self::$admin_id );

		// create_upload_object() puts the file in the uploads directory, as a
		// real upload does. Sideloads are placed alongside the attachment, so a
		// fixture pointing outside the uploads directory is not a state the
		// endpoint accepts.
		$attachment_id = self::factory()->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg' );

		// Use a small test image that fits within thumbnail constraints.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=test-thumbnail.jpg' );
		$request->set_param( 'image_size', 'thumbnail' );

		// test-image.jpg is 50x50, valid for thumbnail (max 150x150).
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image.jpg' ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 200, $response->get_status() );
	}

	/**
	 * Verifies that sideloading the 'original' size rejects an image whose
	 * dimensions do not match the original attachment dimensions.
	 *
	 * @covers ::sideload_item
	 * @covers ::validate_image_dimensions
	 */
	public function test_sideload_item_rejects_original_dimension_mismatch() {
		wp_set_current_user( self::$admin_id );

		// create_upload_object() puts the file in the uploads directory, as a
		// real upload does. Sideloads are placed alongside the attachment, so a
		// fixture pointing outside the uploads directory is not a state the
		// endpoint accepts.
		$attachment_id = self::factory()->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg' );

		// Sideload a 50x50 image as the original; it does not match canola.jpg.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola.jpg' );
		$request->set_param( 'image_size', 'original' );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image.jpg' ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 400, $response->get_status(), 'Mismatched original sideload should be rejected.' );
		$this->assertSame( 'rest_upload_dimension_mismatch', $response->get_data()['code'] );
	}

	/**
	 * Verifies that sideloading the 'original' size accepts an image whose
	 * dimensions match the original attachment dimensions.
	 *
	 * @covers ::sideload_item
	 * @covers ::validate_image_dimensions
	 */
	public function test_sideload_item_accepts_matching_original_dimensions() {
		wp_set_current_user( self::$admin_id );

		// create_upload_object() puts the file in the uploads directory, as a
		// real upload does. Sideloads are placed alongside the attachment, so a
		// fixture pointing outside the uploads directory is not a state the
		// endpoint accepts.
		$attachment_id = self::factory()->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg' );

		// Sideload the same image as the original; dimensions match.
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola-original.jpg' );
		$request->set_param( 'image_size', 'original' );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 200, $response->get_status(), 'Matching original sideload should succeed.' );
	}

	/**
	 * Verifies that sideloading a file whose dimensions cannot be read is
	 * rejected rather than stored with zero dimensions.
	 *
	 * The body is a JFIF header with no frame data: its magic bytes identify it
	 * as a JPEG so the upload itself succeeds, but wp_getimagesize() cannot
	 * determine dimensions, which is the corrupted/unsupported-format case.
	 *
	 * @covers ::sideload_item
	 */
	public function test_sideload_item_rejects_unreadable_image() {
		wp_set_current_user( self::$admin_id );

		// create_upload_object() puts the file in the uploads directory, as a
		// real upload does. Sideloads are placed alongside the attachment, so a
		// fixture pointing outside the uploads directory is not a state the
		// endpoint accepts.
		$attachment_id = self::factory()->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg' );

		// A JPEG SOI + JFIF APP0 marker followed immediately by EOI: valid magic
		// bytes, but no SOF marker, so wp_getimagesize() returns false.
		$unreadable = "\xFF\xD8\xFF\xE0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xFF\xD9";

		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola-thumbnail.jpg' );
		$request->set_param( 'image_size', 'thumbnail' );
		$request->set_body( $unreadable );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 400, $response->get_status(), 'Unreadable image sideload should be rejected.' );
		$this->assertSame( 'rest_upload_invalid_image', $response->get_data()['code'] );
	}

	/**
	 * Verifies that image_output_format and image_save_progressive are in the schema.
	 *
	 * @covers ::get_item_schema
	 */
	public function test_image_output_format_in_schema() {
		$controller = new Gutenberg_REST_Attachments_Controller( 'attachment' );
		$schema     = $controller->get_item_schema();

		$this->assertArrayHasKey( 'image_output_format', $schema['properties'] );
		$this->assertSame( array( 'string', 'null' ), $schema['properties']['image_output_format']['type'] );
		$this->assertContains( 'edit', $schema['properties']['image_output_format']['context'] );
		$this->assertTrue( $schema['properties']['image_output_format']['readonly'] );

		$this->assertArrayHasKey( 'image_save_progressive', $schema['properties'] );
		$this->assertSame( 'boolean', $schema['properties']['image_save_progressive']['type'] );
		$this->assertContains( 'edit', $schema['properties']['image_save_progressive']['context'] );
		$this->assertTrue( $schema['properties']['image_save_progressive']['readonly'] );
	}

	/**
	 * Verifies that image_output_format is null by default (no conversion needed).
	 *
	 * @covers ::create_item
	 * @covers ::prepare_item_for_response
	 */
	public function test_image_output_format_in_create_response() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 201, $response->get_status() );
		$this->assertArrayHasKey( 'image_output_format', $data );
		// No custom filter, so output format should be null (no conversion needed).
		$this->assertNull( $data['image_output_format'] );
	}

	/**
	 * Verifies that the image_output_format and image_save_progressive fields are
	 * omitted entirely for non-image attachments, matching the core backport.
	 *
	 * @covers ::prepare_item_for_response
	 */
	public function test_image_output_format_skipped_for_non_image() {
		wp_set_current_user( self::$admin_id );

		$attachment_id = self::factory()->attachment->create_object(
			DIR_TESTDATA . '/uploads/dashicons.woff',
			0,
			array(
				'post_mime_type' => 'application/font-woff',
				'post_type'      => 'attachment',
			)
		);

		$request = new WP_REST_Request( 'GET', '/wp/v2/media/' . $attachment_id );
		$request->set_param( 'context', 'edit' );

		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 200, $response->get_status() );
		$this->assertArrayNotHasKey( 'image_output_format', $data );
		$this->assertArrayNotHasKey( 'image_save_progressive', $data );
	}

	/**
	 * Verifies that image_output_format reflects a custom filter converting JPEG to WebP.
	 *
	 * @covers ::create_item
	 * @covers ::prepare_item_for_response
	 */
	public function test_image_output_format_with_custom_filter() {
		wp_set_current_user( self::$admin_id );

		// Add a filter to convert JPEG to WebP.
		$filter = function ( $formats ) {
			$formats['image/jpeg'] = 'image/webp';
			return $formats;
		};
		add_filter( 'image_editor_output_format', $filter );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		remove_filter( 'image_editor_output_format', $filter );

		$this->assertSame( 201, $response->get_status() );
		$this->assertArrayHasKey( 'image_output_format', $data );
		$this->assertSame( 'image/webp', $data['image_output_format'] );

		// The main file on disk should be the converted WebP so
		// wp_get_attachment_url() returns the WebP. This is what the
		// client-side editor flow relies on when it lets the server
		// handle main-file conversion (convert_format default = true).
		$attached_file = get_attached_file( $data['id'], true );
		$this->assertStringEndsWith( '.webp', (string) $attached_file );
	}

	/**
	 * Verifies that the main file is NOT converted when the client explicitly
	 * opts out with convert_format=false, and that image_output_format is still
	 * recomputed accurately in the response so the client can transcode sub-sizes.
	 *
	 * @covers ::create_item
	 * @covers ::prepare_item_for_response
	 */
	public function test_image_output_format_recomputed_when_convert_format_false() {
		wp_set_current_user( self::$admin_id );

		$filter = function ( $formats ) {
			$formats['image/jpeg'] = 'image/webp';
			return $formats;
		};
		add_filter( 'image_editor_output_format', $filter );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola.jpg' );
		$request->set_param( 'generate_sub_sizes', false );
		$request->set_param( 'convert_format', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		remove_filter( 'image_editor_output_format', $filter );

		$this->assertSame( 201, $response->get_status() );
		$this->assertSame( 'image/webp', $data['image_output_format'] );

		// With convert_format=false the server should leave the JPEG untouched.
		$attached_file = get_attached_file( $data['id'], true );
		$this->assertStringEndsWith( '.jpg', (string) $attached_file );
	}

	/**
	 * Verifies that image_save_progressive is returned in the response.
	 *
	 * @covers ::create_item
	 * @covers ::prepare_item_for_response
	 */
	public function test_image_save_progressive_in_response() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 201, $response->get_status() );
		$this->assertArrayHasKey( 'image_save_progressive', $data );
		// Default is false.
		$this->assertFalse( $data['image_save_progressive'] );
	}

	/**
	 * The URL requested by the most recent mocked HTTP download.
	 */
	protected ?string $last_download_url = null;

	/**
	 * Short-circuits download_url()'s HTTP request, writing a local fixture into
	 * the streamed temp file so media_handle_sideload() has a real image to process.
	 *
	 * Mirrors the approach core's media_sideload_image() tests use: returning a
	 * non-false value from `pre_http_request` skips the network, so the mock must
	 * copy the fixture into the `filename` the request would have streamed to.
	 *
	 * @param false|mixed[]|WP_Error     $response A preempted response, or false to continue.
	 * @param array{ filename?: string } $args     HTTP request arguments.
	 * @param string                     $url      The request URL.
	 * @return array<string, mixed> A faked 200 response.
	 */
	public function mock_image_download( $response, array $args, string $url ): array {
		$this->last_download_url = $url;

		if ( ! empty( $args['filename'] ) ) {
			copy( DIR_TESTDATA . '/images/canola.jpg', $args['filename'] );
		}

		return array(
			'response' => array(
				'code'    => 200,
				'message' => 'OK',
			),
			'headers'  => array(),
			'cookies'  => array(),
			'body'     => '',
		);
	}

	/**
	 * Verifies that supplying a `url` to the create endpoint sideloads the remote
	 * image on the server and generates sub-sizes by default, matching the
	 * behavior of a regular upload.
	 *
	 * This is the cross-origin-isolation fallback path: the server fetches the
	 * remote image so the browser does not have to, and since the server owns
	 * the upload it also produces the derivative sizes.
	 *
	 * @covers ::create_item
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_generates_subsizes_by_default(): void {
		wp_set_current_user( self::$admin_id );

		add_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10, 3 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/photo.jpg' );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10 );

		$data = $response->get_data();

		$this->assertSame( 201, $response->get_status() );
		$this->assertSame( 'image', $data['media_type'] );
		$this->assertSame( 'https://example.com/photo.jpg', $this->last_download_url );

		// The 640x480 fixture is large enough for medium and thumbnail sub-sizes.
		$metadata = wp_get_attachment_metadata( $data['id'], true );
		$this->assertNotEmpty( $metadata['sizes'] ?? array(), 'Sideloaded external image should have sub-sizes by default.' );
	}

	/**
	 * Verifies that the URL sideload path still honors an explicit
	 * generate_sub_sizes=false opt-out, keeping only the original file so a
	 * client-side processing pipeline can generate the derivatives itself.
	 *
	 * @covers ::create_item
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_sideloads_without_subsizes(): void {
		wp_set_current_user( self::$admin_id );

		add_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10, 3 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/photo.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10 );

		$data = $response->get_data();

		$this->assertSame( 201, $response->get_status() );
		$this->assertSame( 'image', $data['media_type'] );
		$this->assertSame( 'https://example.com/photo.jpg', $this->last_download_url );

		// No sub-sizes should have been generated; only the original is stored.
		$metadata = wp_get_attachment_metadata( $data['id'], true );
		$this->assertEmpty( $metadata['sizes'] ?? array(), 'Sideloaded external image should have no sub-sizes.' );
	}

	/**
	 * Verifies that the REST-specific rest_after_insert_attachment action fires on
	 * the URL sideload path, for parity with the uploaded-file path.
	 *
	 * @covers ::create_item
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_fires_rest_after_insert_attachment(): void {
		wp_set_current_user( self::$admin_id );

		$fired = array();
		$spy   = static function ( WP_Post $attachment, $request, $creating ) use ( &$fired ) {
			$fired = array(
				'id'       => $attachment->ID,
				'creating' => $creating,
			);
		};

		add_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10, 3 );
		add_action( 'rest_after_insert_attachment', $spy, 10, 3 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/hooked.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$response = rest_get_server()->dispatch( $request );

		remove_action( 'rest_after_insert_attachment', $spy, 10 );
		remove_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10 );

		$data = $response->get_data();

		$this->assertSame( 201, $response->get_status() );
		$this->assertSame( $data['id'], $fired['id'] ?? null, 'rest_after_insert_attachment should fire with the new attachment.' );
		$this->assertTrue( $fired['creating'] ?? null, 'rest_after_insert_attachment should report creating=true.' );
	}

	/**
	 * Verifies that a sideloaded external image is attached to the post passed in
	 * the `post` parameter.
	 *
	 * @covers ::create_item
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_attaches_to_post(): void {
		wp_set_current_user( self::$admin_id );

		$parent_post = self::factory()->post->create();

		add_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10, 3 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/attached.jpg' );
		$request->set_param( 'generate_sub_sizes', false );
		$request->set_param( 'post', $parent_post );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10 );

		$data = $response->get_data();

		$this->assertSame( 201, $response->get_status() );
		$this->assertSame( $parent_post, get_post( $data['id'] )->post_parent );
	}

	/**
	 * Verifies that a failed download propagates the WP_Error from download_url()
	 * rather than creating an attachment.
	 *
	 * @covers ::create_item
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_returns_error_on_download_failure(): void {
		wp_set_current_user( self::$admin_id );

		$fail_download = static function () {
			return new WP_Error( 'http_request_failed', 'Could not resolve host.' );
		};
		add_filter( 'pre_http_request', $fail_download );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/missing.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', $fail_download );

		$this->assertSame( 'http_request_failed', $response->get_data()['code'] );
		$this->assertSame( 500, $response->get_status() );
	}

	/**
	 * Verifies that the URL sideload path enforces the multisite maximum file
	 * size, for parity with the multipart and raw-body upload paths.
	 *
	 * @group multisite
	 * @group ms-required
	 *
	 * @covers ::upload_from_url
	 * @covers WP_REST_Attachments_Controller::check_upload_size
	 */
	public function test_create_item_from_url_exceeds_multisite_max_filesize(): void {
		wp_set_current_user( self::$admin_id );
		update_site_option( 'fileupload_maxk', 1 );
		update_site_option( 'upload_space_check_disabled', false );

		// Ensure ample space is available so the file-size limit is what rejects it.
		add_filter( 'pre_get_space_used', '__return_zero' );
		add_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10, 3 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/too-big.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10 );

		$this->assertErrorResponse( 'rest_upload_file_too_big', $response, 400 );
	}

	/**
	 * Verifies that the URL sideload path enforces the multisite site upload
	 * space quota, for parity with the multipart and raw-body upload paths.
	 *
	 * @group multisite
	 * @group ms-required
	 *
	 * @covers ::upload_from_url
	 * @covers WP_REST_Attachments_Controller::check_upload_size
	 */
	public function test_create_item_from_url_exceeds_multisite_site_upload_space(): void {
		wp_set_current_user( self::$admin_id );
		add_filter( 'get_space_allowed', '__return_zero' );
		update_site_option( 'upload_space_check_disabled', false );

		add_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10, 3 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/no-space.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10 );

		$this->assertErrorResponse( 'rest_upload_limited_space', $response, 400 );
	}

	/**
	 * Verifies that a URL with no usable path bails with a 400 before any
	 * download is attempted, rather than handing an empty filename to the
	 * sideload handler.
	 *
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_rejects_url_without_filename(): void {
		wp_set_current_user( self::$admin_id );

		// Fail loudly if the guard does not bail and a download is attempted.
		$downloaded = false;
		$track      = static function () use ( &$downloaded ) {
			$downloaded = true;
			return new WP_Error( 'http_request_failed', 'Should not be reached.' );
		};
		add_filter( 'pre_http_request', $track );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/?img=123' );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', $track );

		$this->assertSame( 'rest_invalid_url', $response->get_data()['code'] );
		$this->assertSame( 400, $response->get_status() );
		$this->assertFalse( $downloaded, 'No download should be attempted for a URL without a filename.' );
	}

	/**
	 * Verifies that a URL pointing to a file without an allowed image extension,
	 * such as a PHP script, is rejected before any download is attempted.
	 *
	 * @dataProvider data_create_item_from_url_rejects_non_image_extension
	 * @covers ::upload_from_url
	 *
	 * @param string $url URL with a disallowed file extension.
	 */
	public function test_create_item_from_url_rejects_non_image_extension( string $url ): void {
		wp_set_current_user( self::$admin_id );

		// Fail loudly if the guard does not bail and a download is attempted.
		$downloaded = false;
		$track      = static function () use ( &$downloaded ) {
			$downloaded = true;
			return new WP_Error( 'http_request_failed', 'Should not be reached.' );
		};
		add_filter( 'pre_http_request', $track );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', $url );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', $track );

		$this->assertSame( 'rest_invalid_url', $response->get_data()['code'] );
		$this->assertSame( 400, $response->get_status() );
		$this->assertFalse( $downloaded, 'No download should be attempted for a non-image URL.' );
	}

	/**
	 * Data provider for test_create_item_from_url_rejects_non_image_extension().
	 *
	 * @return array<string, array{string}>
	 */
	public function data_create_item_from_url_rejects_non_image_extension(): array {
		return array(
			'PHP script'       => array( 'https://example.com/evil.php' ),
			'HTML document'    => array( 'https://example.com/page.html' ),
			'video file'       => array( 'https://example.com/clip.mp4' ),
			'no extension'     => array( 'https://example.com/image' ),
			'double extension' => array( 'https://example.com/photo.jpg.php' ),
		);
	}

	/**
	 * Verifies that a user without the `upload_files` capability cannot sideload
	 * an external image and that the request bails before any download happens.
	 *
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_requires_upload_capability(): void {
		$subscriber_id = self::factory()->user->create( array( 'role' => 'subscriber' ) );
		wp_set_current_user( $subscriber_id );

		// Fail loudly if the guard does not bail and a download is attempted.
		$downloaded = false;
		$track      = static function () use ( &$downloaded ) {
			$downloaded = true;
			return new WP_Error( 'http_request_failed', 'Should not be reached.' );
		};
		add_filter( 'pre_http_request', $track );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/denied.jpg' );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', $track );

		$this->assertErrorResponse( 'rest_cannot_create', $response, 403 );
		$this->assertFalse( $downloaded, 'No download should be attempted without upload_files.' );
	}

	/**
	 * Verifies that schema validation still applies to the `url` argument even
	 * though it registers a custom `validate_callback`, which replaces the
	 * default rest_validate_request_arg() unless re-applied.
	 *
	 * @covers ::get_endpoint_args_for_item_schema
	 */
	public function test_create_item_from_url_rejects_non_string_url(): void {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', array( 'https://example.com/image.jpg' ) );

		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 'rest_invalid_param', $response->get_data()['code'] );
		$this->assertSame( 400, $response->get_status() );
	}

	/**
	 * Verifies that the `url` argument is registered on the creatable media route
	 * so requests can supply an external image URL to sideload.
	 *
	 * @covers ::get_endpoint_args_for_item_schema
	 */
	public function test_url_registered_as_creatable_arg(): void {
		$routes = rest_get_server()->get_routes();
		$this->assertArrayHasKey( '/wp/v2/media', $routes );

		$creatable = null;
		foreach ( $routes['/wp/v2/media'] as $route ) {
			if ( ! empty( $route['methods'][ WP_REST_Server::CREATABLE ] ) ) {
				$creatable = $route;
				break;
			}
		}

		$this->assertNotNull( $creatable, 'The media route should register a CREATABLE handler.' );
		$this->assertArrayHasKey( 'url', $creatable['args'] );
		$this->assertSame( 'string', $creatable['args']['url']['type'] );
		$this->assertSame( 'uri', $creatable['args']['url']['format'] );
	}

	/**
	 * Builds a single IPTC APP13 record.
	 *
	 * @param int    $record IPTC dataset number within record 2.
	 * @param string $value  Value to store.
	 * @return string The binary record.
	 */
	private function iptc_record( int $record, string $value ): string {
		$length = strlen( $value );
		return chr( 0x1c ) . chr( 2 ) . chr( $record ) . chr( $length >> 8 ) . chr( $length & 0xff ) . $value;
	}

	/**
	 * Short-circuits download_url() with a fixture carrying IPTC headline and
	 * caption records, so the sideload path has metadata to read.
	 *
	 * @param false|mixed[]|WP_Error     $response A preempted response, or false to continue.
	 * @param array{ filename?: string } $args     HTTP request arguments.
	 * @param string                     $url      The request URL.
	 * @return array<string, mixed> A faked 200 response.
	 */
	public function mock_iptc_image_download( $response, array $args, string $url ): array {
		$this->last_download_url = $url;

		if ( ! empty( $args['filename'] ) ) {
			$iptc = $this->iptc_record( 5, 'FIXTURE IPTC HEADLINE' ) . $this->iptc_record( 120, 'FIXTURE IPTC CAPTION' );
			file_put_contents( $args['filename'], iptcembed( $iptc, DIR_TESTDATA . '/images/canola.jpg' ) );
		}

		return array(
			'response' => array(
				'code'    => 200,
				'message' => 'OK',
			),
			'headers'  => array(),
			'cookies'  => array(),
			'body'     => '',
		);
	}

	/**
	 * Verifies that title, caption and description supplied with a `url` request
	 * are written to the attachment, as they are for an uploaded file.
	 *
	 * @covers ::create_item
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_applies_request_fields(): void {
		wp_set_current_user( self::$admin_id );

		add_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10, 3 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/photo.jpg' );
		$request->set_param( 'title', 'Requested title' );
		$request->set_param( 'caption', 'Requested caption' );
		$request->set_param( 'description', 'Requested description' );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10 );

		$this->assertSame( 201, $response->get_status() );

		$attachment = get_post( $response->get_data()['id'] );
		$this->assertSame( 'Requested title', $attachment->post_title );
		$this->assertSame( 'Requested caption', $attachment->post_excerpt );
		$this->assertSame( 'Requested description', $attachment->post_content );
	}

	/**
	 * Verifies that a sideloaded attachment honors the requested post status,
	 * which prepare_item_for_database() applies on the uploaded-file path.
	 *
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_applies_request_status(): void {
		wp_set_current_user( self::$admin_id );

		add_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10, 3 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/photo.jpg' );
		$request->set_param( 'status', 'private' );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10 );

		$this->assertSame( 201, $response->get_status() );
		$this->assertSame( 'private', get_post( $response->get_data()['id'] )->post_status );
	}

	/**
	 * Verifies that `rest_insert_attachment` fires once for a sideloaded attachment.
	 *
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_fires_rest_insert_attachment(): void {
		wp_set_current_user( self::$admin_id );

		$fired = array();
		$track = static function ( $attachment, $request, $creating ) use ( &$fired ) {
			$fired[] = array(
				'id'       => $attachment->ID,
				'creating' => $creating,
			);
		};
		add_action( 'rest_insert_attachment', $track, 10, 3 );
		add_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10, 3 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/hooked.jpg' );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10 );
		remove_action( 'rest_insert_attachment', $track, 10 );

		$this->assertSame( 201, $response->get_status() );
		$this->assertCount( 1, $fired, 'rest_insert_attachment should fire once for a sideloaded attachment.' );
		$this->assertSame( $response->get_data()['id'], $fired[0]['id'] );
		$this->assertTrue( $fired[0]['creating'] );
	}

	/**
	 * Verifies that an IPTC caption lands in the caption field rather than the
	 * description, as it does for an uploaded file.
	 *
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_puts_iptc_caption_in_the_caption(): void {
		wp_set_current_user( self::$admin_id );

		add_filter( 'pre_http_request', array( $this, 'mock_iptc_image_download' ), 10, 3 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/iptc.jpg' );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', array( $this, 'mock_iptc_image_download' ), 10 );

		$this->assertSame( 201, $response->get_status() );

		$attachment = get_post( $response->get_data()['id'] );
		$this->assertSame( 'FIXTURE IPTC HEADLINE', $attachment->post_title );
		$this->assertSame( 'FIXTURE IPTC CAPTION', $attachment->post_excerpt, 'The IPTC caption belongs in the caption field.' );
		$this->assertSame( '', $attachment->post_content, 'The IPTC caption should not be written to the description.' );
	}

	/**
	 * Verifies that a request title still wins over the IPTC headline, matching
	 * the precedence the uploaded-file path applies.
	 *
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_request_title_wins_over_iptc(): void {
		wp_set_current_user( self::$admin_id );

		add_filter( 'pre_http_request', array( $this, 'mock_iptc_image_download' ), 10, 3 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/iptc.jpg' );
		$request->set_param( 'title', 'Requested title' );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', array( $this, 'mock_iptc_image_download' ), 10 );

		$this->assertSame( 201, $response->get_status() );
		$this->assertSame( 'Requested title', get_post( $response->get_data()['id'] )->post_title );
	}

	/**
	 * Verifies that an image with neither a request title nor IPTC metadata
	 * falls back to the filename.
	 *
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_falls_back_to_the_filename(): void {
		wp_set_current_user( self::$admin_id );

		add_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10, 3 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/photo.jpg' );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10 );

		$this->assertSame( 201, $response->get_status() );
		$this->assertSame( 'photo', get_post( $response->get_data()['id'] )->post_title );
	}

	/**
	 * Verifies that a failed sideload reports the error code and status the
	 * uploaded-file path reports.
	 *
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_reports_sideload_failure(): void {
		wp_set_current_user( self::$admin_id );

		$fail = static function ( $file ) {
			$file['error'] = 'Simulated sideload failure.';
			return $file;
		};

		add_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10, 3 );
		add_filter( 'wp_handle_sideload_prefilter', $fail );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/photo.jpg' );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'wp_handle_sideload_prefilter', $fail );
		remove_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10 );

		$this->assertSame( 500, $response->get_status() );
		$this->assertSame( 'rest_upload_sideload_error', $response->get_data()['code'] );
	}

	/**
	 * Verifies that a request `alt_text` is stored, and takes precedence over an
	 * alt read from the file's own metadata.
	 *
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_applies_alt_text(): void {
		wp_set_current_user( self::$admin_id );

		add_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10, 3 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/photo.jpg' );
		$request->set_param( 'alt_text', 'Requested alt text' );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10 );

		$this->assertSame( 201, $response->get_status() );
		$this->assertSame(
			'Requested alt text',
			get_post_meta( $response->get_data()['id'], '_wp_attachment_image_alt', true )
		);
	}

	/**
	 * Verifies that registered post meta supplied with the request is written.
	 *
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_applies_registered_meta(): void {
		wp_set_current_user( self::$admin_id );

		register_post_meta(
			'attachment',
			'probe_sideload_meta',
			array(
				'show_in_rest' => true,
				'single'       => true,
				'type'         => 'string',
			)
		);

		add_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10, 3 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/photo.jpg' );
		$request->set_param( 'meta', array( 'probe_sideload_meta' => 'probe value' ) );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10 );
		unregister_post_meta( 'attachment', 'probe_sideload_meta' );

		$this->assertSame( 201, $response->get_status() );
		$this->assertSame( 'probe value', get_post_meta( $response->get_data()['id'], 'probe_sideload_meta', true ) );
	}

	/**
	 * Verifies that terms supplied with the request are assigned to the
	 * sideloaded attachment.
	 *
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_applies_terms(): void {
		wp_set_current_user( self::$admin_id );

		register_taxonomy( 'probe_media_type', 'attachment', array( 'show_in_rest' => true ) );
		$term_id = self::factory()->term->create( array( 'taxonomy' => 'probe_media_type' ) );

		add_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10, 3 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/photo.jpg' );
		$request->set_param( 'probe_media_type', array( $term_id ) );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10 );

		$this->assertSame( 201, $response->get_status() );
		$assigned = wp_get_object_terms( $response->get_data()['id'], 'probe_media_type', array( 'fields' => 'ids' ) );

		unregister_taxonomy( 'probe_media_type' );

		$this->assertSame( array( $term_id ), $assigned );
	}

	/**
	 * Verifies that a field registered with register_rest_field() has its
	 * update callback run for a sideloaded attachment.
	 *
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_updates_additional_fields(): void {
		wp_set_current_user( self::$admin_id );

		$received = null;
		register_rest_field(
			'attachment',
			'probe_extra_field',
			array(
				'get_callback'    => static function () {
					return '';
				},
				'update_callback' => static function ( $value ) use ( &$received ) {
					$received = $value;
				},
				'schema'          => array( 'type' => 'string' ),
			)
		);

		add_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10, 3 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/photo.jpg' );
		$request->set_param( 'probe_extra_field', 'probe field value' );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10 );

		$this->assertSame( 201, $response->get_status() );
		$this->assertSame( 'probe field value', $received, 'The registered field update callback should run.' );
	}

	/**
	 * Verifies that downloaded content which does not match an allowed type is
	 * reported as a client error rather than a server error.
	 *
	 * @covers ::upload_from_url
	 */
	public function test_create_item_from_url_rejects_disallowed_content_type(): void {
		wp_set_current_user( self::$admin_id );

		// A URL that looks like an image but serves an HTML page.
		$mock_html_download = static function ( $response, $args ) {
			if ( ! empty( $args['filename'] ) ) {
				file_put_contents( $args['filename'], '<!DOCTYPE html><html><body>Not an image</body></html>' );
			}

			return array(
				'response' => array(
					'code'    => 200,
					'message' => 'OK',
				),
				'headers'  => array(),
				'cookies'  => array(),
				'body'     => '',
			);
		};
		add_filter( 'pre_http_request', $mock_html_download, 10, 2 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/not-an-image.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', $mock_html_download, 10 );

		$this->assertErrorResponse( 'rest_upload_invalid_file_type', $response, 400 );
	}

	/**
	 * Verifies that a request cannot supply both an uploaded file and a `url`.
	 *
	 * @covers ::create_item
	 */
	public function test_create_item_rejects_a_file_and_url_together(): void {
		wp_set_current_user( self::$admin_id );

		// Fail loudly if the request is not rejected and a download is attempted.
		$downloaded = false;
		$track      = static function () use ( &$downloaded ) {
			$downloaded = true;
			return new WP_Error( 'http_request_failed', 'Should not be reached.' );
		};
		add_filter( 'pre_http_request', $track );

		$test_file = DIR_TESTDATA . '/images/canola.jpg';
		$request   = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/photo.jpg' );
		$request->set_file_params(
			array(
				'file' => array(
					'file'     => file_get_contents( $test_file ),
					'name'     => 'canola.jpg',
					'size'     => filesize( $test_file ),
					'tmp_name' => $test_file,
				),
			)
		);

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', $track );

		$this->assertErrorResponse( 'rest_invalid_param', $response, 400 );
		$this->assertFalse( $downloaded, 'No download should be attempted when a file is also supplied.' );
	}

	/**
	 * Verifies that a request cannot supply both a raw body upload and a `url`.
	 *
	 * @covers ::create_item
	 */
	public function test_create_item_rejects_a_body_upload_and_url_together(): void {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola.jpg' );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$request->set_param( 'url', 'https://example.com/photo.jpg' );

		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_invalid_param', $response, 400 );
	}

	/**
	 * Verifies that an error returned from the rest_pre_insert_attachment
	 * filter is honored and no attachment is created.
	 *
	 * @covers ::insert_attachment
	 */
	public function test_create_item_from_url_honors_a_pre_insert_error(): void {
		wp_set_current_user( self::$admin_id );

		$deny = static function () {
			return new WP_Error( 'rest_pre_insert_denied', 'Denied.', array( 'status' => 400 ) );
		};

		add_filter( 'rest_pre_insert_attachment', $deny );
		add_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10, 3 );

		$before = wp_count_posts( 'attachment' )->inherit;

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/denied-by-filter.jpg' );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10 );
		remove_filter( 'rest_pre_insert_attachment', $deny );

		$this->assertErrorResponse( 'rest_pre_insert_denied', $response, 400 );
		wp_cache_delete( _count_posts_cache_key( 'attachment' ), 'counts' );
		$this->assertSame( $before, wp_count_posts( 'attachment' )->inherit, 'No attachment should be created.' );
	}

	/**
	 * Verifies that a sideload attached to a page is not backdated to the
	 * page's month, matching an uploaded file.
	 *
	 * @covers ::insert_attachment
	 */
	public function test_create_item_from_url_does_not_backdate_to_a_page(): void {
		wp_set_current_user( self::$admin_id );

		$page = self::factory()->post->create(
			array(
				'post_type' => 'page',
				'post_date' => '2010-01-15 12:00:00',
			)
		);

		add_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10, 3 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_param( 'url', 'https://example.com/page-image.jpg' );
		$request->set_param( 'generate_sub_sizes', false );
		$request->set_param( 'post', $page );

		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'pre_http_request', array( $this, 'mock_image_download' ), 10 );

		$this->assertSame( 201, $response->get_status() );
		$this->assertStringNotContainsString( '/2010/01/', get_attached_file( $response->get_data()['id'] ) );
	}

	/**
	 * Verifies that image_quality is present in the schema.
	 *
	 * @covers ::get_item_schema
	 */
	public function test_image_quality_in_schema() {
		$controller = new Gutenberg_REST_Attachments_Controller( 'attachment' );
		$schema     = $controller->get_item_schema();

		$this->assertArrayHasKey( 'image_quality', $schema['properties'] );
		$this->assertSame( 'object', $schema['properties']['image_quality']['type'] );
		$this->assertContains( 'edit', $schema['properties']['image_quality']['context'] );
		$this->assertTrue( $schema['properties']['image_quality']['readonly'] );

		$default = $schema['properties']['image_quality']['properties']['default'];
		$this->assertSame( 'integer', $default['type'] );
		$this->assertSame( 1, $default['minimum'] );
		$this->assertSame( 100, $default['maximum'] );

		$sizes = $schema['properties']['image_quality']['properties']['sizes'];
		$this->assertSame( 'object', $sizes['type'] );
		// Sizes are enumerated from the registered sub-sizes, each bounded 1-100.
		$this->assertArrayHasKey( 'thumbnail', $sizes['properties'] );
		$this->assertSame( 'integer', $sizes['properties']['thumbnail']['type'] );
		$this->assertSame( 1, $sizes['properties']['thumbnail']['minimum'] );
		$this->assertSame( 100, $sizes['properties']['thumbnail']['maximum'] );
	}

	/**
	 * Verifies that image_quality reports the default quality and no per-size
	 * overrides when no filter alters the value.
	 *
	 * @covers ::create_item
	 * @covers ::prepare_item_for_response
	 */
	public function test_image_quality_default_in_create_response() {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 201, $response->get_status() );
		$this->assertArrayHasKey( 'image_quality', $data );
		// JPEG default quality is 82; no filter, so no per-size overrides.
		$this->assertSame( 82, $data['image_quality']['default'] );
		$this->assertSame( array(), $data['image_quality']['sizes'] );
	}

	/**
	 * Verifies that image_quality reflects a size-aware wp_editor_set_quality
	 * filter: the full-size value is filtered and sub-sizes that diverge are
	 * reported individually.
	 *
	 * @covers ::create_item
	 * @covers ::prepare_item_for_response
	 */
	public function test_image_quality_with_size_aware_filter() {
		wp_set_current_user( self::$admin_id );

		// Lower the quality for small images (e.g. thumbnails) only.
		$filter = static function ( $quality, $mime_type, $size ) {
			if ( is_array( $size ) && ! empty( $size['width'] ) && $size['width'] <= 300 ) {
				return 60;
			}
			return $quality;
		};
		add_filter( 'wp_editor_set_quality', $filter, 10, 3 );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		remove_filter( 'wp_editor_set_quality', $filter, 10 );

		$this->assertSame( 201, $response->get_status() );
		$this->assertArrayHasKey( 'image_quality', $data );
		// The full-size image (> 300px wide) keeps the default quality.
		$this->assertSame( 82, $data['image_quality']['default'] );
		// The thumbnail size (150x150) is <= 300px and diverges to 60.
		$this->assertArrayHasKey( 'thumbnail', $data['image_quality']['sizes'] );
		$this->assertSame( 60, $data['image_quality']['sizes']['thumbnail'] );
	}

	/**
	 * Verifies that the reported quality includes the legacy jpeg_quality filter
	 * for JPEG output, matching WP_Image_Editor::set_quality().
	 *
	 * @covers ::create_item
	 * @covers ::prepare_item_for_response
	 */
	public function test_image_quality_honors_jpeg_quality_filter() {
		wp_set_current_user( self::$admin_id );

		$filter = static function () {
			return 70;
		};
		add_filter( 'jpeg_quality', $filter );

		$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', 'attachment; filename=canola.jpg' );
		$request->set_param( 'generate_sub_sizes', false );

		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) );
		$response = rest_get_server()->dispatch( $request );
		$data     = $response->get_data();

		remove_filter( 'jpeg_quality', $filter );

		$this->assertSame( 201, $response->get_status() );
		$this->assertArrayHasKey( 'image_quality', $data );
		// JPEG output, so the jpeg_quality filter overrides the 82 default.
		$this->assertSame( 70, $data['image_quality']['default'] );
	}

	/**
	 * Sideloads a thumbnail and returns the sub-size entry finalize expects.
	 *
	 * @param int    $attachment_id Attachment to sideload for.
	 * @param string $filename      File name to sideload as.
	 * @return array Sub-size entry from the sideload response.
	 */
	private function sideload_thumbnail( $attachment_id, $filename ) {
		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/sideload" );
		$request->set_header( 'Content-Type', 'image/jpeg' );
		$request->set_header( 'Content-Disposition', "attachment; filename={$filename}" );
		$request->set_param( 'image_size', 'thumbnail' );
		$request->set_body( file_get_contents( DIR_TESTDATA . '/images/test-image.jpg' ) );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 200, $response->get_status(), 'Sideloading the thumbnail should succeed.' );

		return $response->get_data();
	}

	/**
	 * The cleanup pass runs a query per distinct consumed name, so the number of
	 * entries a single request may carry is bounded by the schema rather than by
	 * the size of the request body.
	 *
	 * @covers ::finalize_item
	 */
	public function test_finalize_rejects_more_sub_sizes_than_the_schema_allows() {
		wp_set_current_user( self::$admin_id );

		$attachment_id = $this->create_attachment_for_sideload();

		$sub_sizes = array_fill(
			0,
			101,
			array(
				'image_size' => 'thumbnail',
				'width'      => 150,
				'height'     => 150,
				'file'       => 'canola-150x150.jpg',
				'filesize'   => 1234,
			)
		);

		$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/finalize" );
		$request->set_param( 'sub_sizes', $sub_sizes );
		$response = rest_get_server()->dispatch( $request );

		$this->assertSame( 400, $response->get_status(), 'Too many entries should be rejected.' );
		$this->assertSame( 'rest_invalid_param', $response->get_data()['code'] );
	}

	/**
	 * A name repeated across entries is one consumed record, not one delete per
	 * entry, and repeating it must not turn a valid request into an error.
	 *
	 * @covers ::finalize_item
	 */
	public function test_finalize_consumes_a_repeated_file_name_once() {
		wp_set_current_user( self::$admin_id );

		$queries = 0;
		$count   = function ( $query ) use ( &$queries ) {
			if ( str_contains( $query, Gutenberg_REST_Attachments_Controller::META_KEY_SIDELOAD_FILE_NAME ) ) {
				++$queries;
			}
			return $query;
		};

		// The same produced name, echoed back a couple of times and then many times.
		$measure = function ( $repeats, $filename ) use ( $count, &$queries ) {
			$attachment_id = $this->create_attachment_for_sideload();
			$thumbnail     = $this->sideload_thumbnail( $attachment_id, $filename );

			$queries = 0;
			add_filter( 'query', $count );

			$request = new WP_REST_Request( 'POST', "/wp/v2/media/$attachment_id/finalize" );
			$request->set_param( 'sub_sizes', array_fill( 0, $repeats, $thumbnail ) );
			$response = rest_get_server()->dispatch( $request );

			remove_filter( 'query', $count );

			$this->assertSame( 200, $response->get_status(), 'Repeating a produced name should not fail the request.' );
			$this->assertSame(
				array(),
				get_post_meta( $attachment_id, Gutenberg_REST_Attachments_Controller::META_KEY_SIDELOAD_FILE_NAME ),
				'The repeated name should be consumed, leaving no record behind.'
			);

			return $queries;
		};

		$this->assertSame(
			$measure( 2, 'repeat-few-150x150.jpg' ),
			$measure( 20, 'repeat-many-150x150.jpg' ),
			'Cleanup should query once per distinct name, not once per entry.'
		);
	}

	/**
	 * The route schema types these values as strings, so a non-string cannot
	 * arrive through it. The provenance check is the boundary that decides what
	 * reaches the metadata, though, and a subclass may widen the schema, so a
	 * value it cannot check must be rejected rather than passed over.
	 *
	 * @covers ::validate_sub_size_provenance
	 */
	public function test_validate_sub_size_provenance_rejects_a_non_string_file_name() {
		wp_set_current_user( self::$admin_id );

		$attachment_id = $this->create_attachment_for_sideload();

		$controller = new Gutenberg_REST_Attachments_Controller( 'attachment' );
		$method     = new ReflectionMethod( $controller, 'validate_sub_size_provenance' );
		if ( PHP_VERSION_ID < 80100 ) {
			$method->setAccessible( true );
		}

		$result = $method->invoke(
			$controller,
			$attachment_id,
			array(
				array(
					'image_size' => 'thumbnail',
					'file'       => array( 'canola-150x150.jpg' ),
				),
			)
		);

		$this->assertWPError( $result, 'A non-string file name must not be waved through.' );
		$this->assertSame( 'rest_invalid_sub_size_file', $result->get_error_code() );
	}
}
