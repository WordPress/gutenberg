<?php
/**
 * Tests for editing attachments in place over the REST API: the commit
 * primitive, a file sent with an attachment update, the `mode` argument of
 * `/edit`, and the restore link.
 *
 * `IMAGE_EDIT_OVERWRITE` is a constant, so only the default path, which keeps
 * every previous file, is covered here.
 *
 * @package gutenberg
 * @group media
 */
class Gutenberg_Media_Editor_Edit_In_Place_Test extends WP_UnitTestCase {
	/**
	 * @var int
	 */
	private static $admin_id;

	/**
	 * @var int
	 */
	private static $subscriber_id;

	/**
	 * @var int[]
	 */
	private $created_ids = array();

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		self::$admin_id      = $factory->user->create( array( 'role' => 'administrator' ) );
		self::$subscriber_id = $factory->user->create( array( 'role' => 'subscriber' ) );

		// The file is loaded with the media editor experiment, which the test
		// bootstrap does not turn on.
		require_once __DIR__ . '/../lib/experimental/media-editor/edit-in-place.php';
	}

	public function set_up() {
		parent::set_up();
		wp_set_current_user( self::$admin_id );

		// The base class restores the hooks after each test to a snapshot taken
		// in the first `set_up()` of the run, which may predate this class, so
		// the file's hooks are (re-)added here rather than relied on from load.
		add_filter( 'rest_prepare_attachment', 'gutenberg_media_editor_add_restore_link', 10, 3 );
		add_filter( 'rest_endpoints', 'gutenberg_media_editor_filter_rest_endpoints' );

		// A fresh server per test, so the routes register through `rest_api_init`.
		$GLOBALS['wp_rest_server'] = new Spy_REST_Server();
		do_action( 'rest_api_init', $GLOBALS['wp_rest_server'] );
	}

	public function tear_down() {
		foreach ( $this->created_ids as $id ) {
			wp_delete_attachment( $id, true );
		}
		$this->created_ids         = array();
		$GLOBALS['wp_rest_server'] = null;
		parent::tear_down();
	}

	private function make_attachment( $file = '/images/canola.jpg' ) {
		$id                  = self::factory()->attachment->create_upload_object( DIR_TESTDATA . $file );
		$this->created_ids[] = $id;
		return $id;
	}

	/**
	 * Saves a copy of the attachment's current file next to it, under the
	 * name an edit would use, and returns the path. Stands in for the image
	 * editor's output in the commit tests.
	 */
	private function stage_edit_file( $id, $source = null ) {
		$backup_sizes = get_post_meta( $id, '_wp_attachment_backup_sizes', true );
		$new_path     = gutenberg_media_editor_get_edit_file_path( $id, is_array( $backup_sizes ) ? $backup_sizes : array() );
		copy( $source ? $source : get_attached_file( $id ), $new_path );
		return $new_path;
	}

	/**
	 * Updates the attachment with a file as the raw body, the way
	 * `POST /wp/v2/media` takes an upload. Other fields go in the query string.
	 */
	private function file_request( $id, $file, $content_type, $query = array() ) {
		$request = new WP_REST_Request( 'PUT', '/wp/v2/media/' . $id );
		$request->set_query_params( $query );
		$request->set_header( 'Content-Type', $content_type );
		$request->set_header( 'Content-Disposition', 'attachment; filename=' . wp_basename( $file ) );
		$request->set_body( file_get_contents( $file ) );
		return rest_do_request( $request );
	}

	private function get_item_links( $id, $context = 'edit' ) {
		$request = new WP_REST_Request( 'GET', '/wp/v2/media/' . $id );
		$request->set_param( 'context', $context );
		return rest_do_request( $request )->get_links();
	}

	private function edit_request( $id, $params ) {
		$request = new WP_REST_Request( 'POST', '/wp/v2/media/' . $id . '/edit' );
		$request->set_body_params(
			array_merge(
				array(
					'src'       => wp_get_attachment_url( $id ),
					'modifiers' => array(
						array(
							'type' => 'crop',
							'args' => array(
								'left'   => 0,
								'top'    => 0,
								'width'  => 50,
								'height' => 50,
							),
						),
					),
				),
				$params
			)
		);
		return rest_do_request( $request );
	}

	public function test_edit_file_path_adds_a_suffix_next_to_the_current_file() {
		$id   = $this->make_attachment();
		$path = gutenberg_media_editor_get_edit_file_path( $id, array() );

		$this->assertSame( dirname( get_attached_file( $id ) ), dirname( $path ) );
		$this->assertMatchesRegularExpression( '/^canola-e[0-9]+\.jpg$/', wp_basename( $path ) );
		$this->assertFileDoesNotExist( $path );
	}

	public function test_commit_keeps_the_attachment_and_backs_up_the_current_files() {
		$id       = $this->make_attachment();
		$old_path = get_attached_file( $id );
		$old_meta = wp_get_attachment_metadata( $id );
		$new_path = $this->stage_edit_file( $id );

		$meta = gutenberg_media_editor_commit_image_file( $id, $new_path );

		$this->assertNotWPError( $meta );
		$this->assertSame( $new_path, get_attached_file( $id ) );
		$this->assertSame( _wp_relative_upload_path( $new_path ), $meta['file'] );
		$this->assertFileExists( $old_path );

		$backup_sizes = get_post_meta( $id, '_wp_attachment_backup_sizes', true );
		$this->assertSame( wp_basename( $old_path ), $backup_sizes['full-orig']['file'] );
		$this->assertSame( $old_meta['width'], $backup_sizes['full-orig']['width'] );
		$this->assertSame( $old_meta['sizes']['thumbnail'], $backup_sizes['thumbnail-orig'] );

		// Sub-sizes were regenerated from the new file.
		$this->assertNotSame( $old_meta['sizes']['thumbnail']['file'], $meta['sizes']['thumbnail']['file'] );
		$this->assertFileExists( path_join( dirname( $new_path ), $meta['sizes']['thumbnail']['file'] ) );
	}

	public function test_second_commit_keeps_the_original_backup_and_adds_the_superseded_edit() {
		$id = $this->make_attachment();
		gutenberg_media_editor_commit_image_file( $id, $this->stage_edit_file( $id ) );
		$first_edit = wp_basename( get_attached_file( $id ) );

		gutenberg_media_editor_commit_image_file( $id, $this->stage_edit_file( $id ) );

		$backup_sizes = get_post_meta( $id, '_wp_attachment_backup_sizes', true );
		$this->assertSame( 'canola.jpg', $backup_sizes['full-orig']['file'] );
		$superseded = array_filter(
			$backup_sizes,
			static function ( $entry, $key ) use ( $first_edit ) {
				return 0 === strpos( $key, 'full-' ) && $entry['file'] === $first_edit;
			},
			ARRAY_FILTER_USE_BOTH
		);
		$this->assertCount( 1, $superseded );
	}

	public function test_restore_link_marks_an_attachment_with_a_backed_up_original() {
		$id  = $this->make_attachment();
		$rel = GUTENBERG_MEDIA_EDITOR_RESTORE_LINK_REL;
		$this->assertArrayNotHasKey( $rel, $this->get_item_links( $id ) );

		gutenberg_media_editor_commit_image_file( $id, $this->stage_edit_file( $id ) );
		$links = $this->get_item_links( $id );
		$this->assertCount( 1, $links[ $rel ] );
		$this->assertStringEndsWith( '/wp/v2/media/' . $id . '/edit', $links[ $rel ][0]['href'] );

		// Not in the view context, and not for a user who cannot edit.
		$this->assertArrayNotHasKey( $rel, $this->get_item_links( $id, 'view' ) );
		wp_set_current_user( self::$subscriber_id );
		$this->assertArrayNotHasKey( $rel, $this->get_item_links( $id ) );
	}

	public function test_edit_in_restore_mode_brings_back_the_original_file_and_metadata() {
		$id       = $this->make_attachment();
		$old_path = get_attached_file( $id );
		$old_meta = wp_get_attachment_metadata( $id );
		$this->edit_request( $id, array( 'mode' => 'replace' ) );
		$edited = wp_basename( get_attached_file( $id ) );

		$response = $this->edit_request( $id, array( 'mode' => 'restore' ) );

		$this->assertSame( 200, $response->get_status() );
		$data = $response->get_data();
		$this->assertSame( $id, $data['id'] );
		$this->assertSame( $old_meta['width'], $data['media_details']['width'] );
		$this->assertSame( $old_path, get_attached_file( $id ) );
		$meta = wp_get_attachment_metadata( $id );
		$this->assertSame( $old_meta['sizes']['thumbnail']['file'], $meta['sizes']['thumbnail']['file'] );

		// The edited file is kept, listed under a suffixed key, and the
		// original file is current again so nothing is left to restore.
		$backup_sizes = get_post_meta( $id, '_wp_attachment_backup_sizes', true );
		$this->assertContains( $edited, array_column( $backup_sizes, 'file' ) );
		$this->assertArrayNotHasKey( GUTENBERG_MEDIA_EDITOR_RESTORE_LINK_REL, $response->get_links() );
	}

	public function test_edit_in_restore_mode_without_a_backup_is_a_400() {
		$id       = $this->make_attachment();
		$response = $this->edit_request( $id, array( 'mode' => 'restore' ) );

		$this->assertSame( 400, $response->get_status() );
		$this->assertSame( 'rest_no_image_backup', $response->as_error()->get_error_code() );
	}

	public function test_routes_are_registered() {
		$routes = rest_get_server()->get_routes( 'wp/v2' );

		$edit = $routes['/wp/v2/media/(?P<id>[\d]+)/edit'][0]['args'];
		$this->assertArrayHasKey( 'modifiers', $edit );
		$this->assertSame( array( 'copy', 'replace', 'restore' ), $edit['mode']['enum'] );

		// Only the update handler of the item route gains `generate_sub_sizes`.
		foreach ( $routes['/wp/v2/media/(?P<id>[\d]+)'] as $handler ) {
			if ( isset( $handler['methods']['PUT'] ) ) {
				$this->assertSame( 'boolean', $handler['args']['generate_sub_sizes']['type'] );
			} else {
				$this->assertArrayNotHasKey( 'generate_sub_sizes', $handler['args'] );
			}
		}
	}

	public function test_update_rejects_a_non_boolean_generate_sub_sizes() {
		$id       = $this->make_attachment();
		$response = $this->file_request( $id, DIR_TESTDATA . '/images/test-image.jpg', 'image/jpeg', array( 'generate_sub_sizes' => 'maybe' ) );

		$this->assertSame( 400, $response->get_status() );
		$this->assertSame( 'rest_invalid_param', $response->as_error()->get_error_code() );
		$this->assertEmpty( get_post_meta( $id, '_wp_attachment_backup_sizes', true ) );
	}

	public function test_update_with_a_file_replaces_the_file_in_place() {
		$id       = $this->make_attachment();
		$old_url  = wp_get_attachment_url( $id );
		$response = $this->file_request( $id, DIR_TESTDATA . '/images/test-image.jpg', 'image/jpeg' );

		$this->assertSame( 200, $response->get_status() );
		$data = $response->get_data();
		$this->assertSame( $id, $data['id'] );
		$this->assertNotSame( $old_url, $data['source_url'] );
		$this->assertMatchesRegularExpression( '/-e[0-9]+\.jpg$/', $data['source_url'] );

		$size = wp_getimagesize( DIR_TESTDATA . '/images/test-image.jpg' );
		$this->assertSame( $size[0], $data['media_details']['width'] );
		$this->assertSame( $size[1], $data['media_details']['height'] );
		$this->assertArrayHasKey( 'full-orig', get_post_meta( $id, '_wp_attachment_backup_sizes', true ) );
		$this->assertNotEmpty( $data['media_details']['sizes'] );
	}

	public function test_update_with_a_file_saves_the_other_fields_too() {
		$id       = $this->make_attachment();
		$response = $this->file_request( $id, DIR_TESTDATA . '/images/test-image.jpg', 'image/jpeg', array( 'alt_text' => 'Replaced' ) );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 'Replaced', $response->get_data()['alt_text'] );
	}

	public function test_update_with_a_file_can_leave_the_sub_sizes_to_the_client() {
		$id       = $this->make_attachment();
		$old_meta = wp_get_attachment_metadata( $id );
		$response = $this->file_request( $id, DIR_TESTDATA . '/images/test-image.jpg', 'image/jpeg', array( 'generate_sub_sizes' => 'false' ) );

		$this->assertSame( 200, $response->get_status() );
		$meta = wp_get_attachment_metadata( $id );
		$this->assertSame( array(), $meta['sizes'] );
		$this->assertMatchesRegularExpression( '/-e[0-9]+\.jpg$/', $meta['file'] );

		// The previous sizes are backed up for restore, not regenerated.
		$backup_sizes = get_post_meta( $id, '_wp_attachment_backup_sizes', true );
		$this->assertSame( $old_meta['sizes']['thumbnail']['file'], $backup_sizes['thumbnail-orig']['file'] );
	}

	public function test_update_without_a_file_is_untouched() {
		$id       = $this->make_attachment();
		$old_file = get_attached_file( $id );

		$request = new WP_REST_Request( 'PUT', '/wp/v2/media/' . $id );
		$request->set_body_params( array( 'alt_text' => 'Only text' ) );
		$response = rest_do_request( $request );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 'Only text', $response->get_data()['alt_text'] );
		$this->assertSame( $old_file, get_attached_file( $id ) );
		$this->assertEmpty( get_post_meta( $id, '_wp_attachment_backup_sizes', true ) );
	}

	public function test_update_with_a_file_rejects_a_different_file_type() {
		$id       = $this->make_attachment();
		$response = $this->file_request( $id, DIR_TESTDATA . '/images/test-image.png', 'image/png' );

		$this->assertSame( 400, $response->get_status() );
		$this->assertSame( 'rest_upload_invalid_type', $response->as_error()->get_error_code() );
	}

	public function test_update_with_a_file_rejects_a_non_image_attachment() {
		$id       = $this->make_attachment( '/images/test-alpha.pdf' );
		$response = $this->file_request( $id, DIR_TESTDATA . '/images/test-alpha.pdf', 'application/pdf' );

		$this->assertSame( 400, $response->get_status() );
		$this->assertSame( 'rest_cannot_edit_file_type', $response->as_error()->get_error_code() );
	}

	public function test_update_with_a_file_is_forbidden_without_the_capability() {
		$id = $this->make_attachment();
		wp_set_current_user( self::$subscriber_id );
		$response = $this->file_request( $id, DIR_TESTDATA . '/images/test-image.jpg', 'image/jpeg' );

		$this->assertSame( 403, $response->get_status() );
	}

	public function test_edit_in_replace_mode_crops_the_attachment_itself() {
		$id       = $this->make_attachment();
		$old_meta = wp_get_attachment_metadata( $id );
		update_post_meta( $id, '_wp_attachment_edit_root_id', 0 );

		$response = $this->edit_request(
			$id,
			array(
				'mode'     => 'replace',
				'alt_text' => 'Cropped',
			)
		);

		$this->assertSame( 200, $response->get_status() );
		$data = $response->get_data();
		$this->assertSame( $id, $data['id'] );
		$this->assertSame( (int) round( $old_meta['width'] / 2 ), $data['media_details']['width'] );
		$this->assertSame( (int) round( $old_meta['height'] / 2 ), $data['media_details']['height'] );
		$this->assertSame( 'Cropped', $data['alt_text'] );
		$this->assertSame( 0, $data['edit_root'] );
		$this->assertFileExists( get_attached_file( $id ) );
	}

	public function test_edit_in_replace_mode_rejects_an_unknown_src() {
		$id       = $this->make_attachment();
		$response = $this->edit_request(
			$id,
			array(
				'mode' => 'replace',
				'src'  => 'https://example.com/elsewhere.jpg',
			)
		);

		$this->assertSame( 404, $response->get_status() );
		$this->assertSame( 'rest_unknown_attachment', $response->as_error()->get_error_code() );
	}

	public function test_edit_without_a_mode_still_creates_a_copy() {
		$id       = $this->make_attachment();
		$response = $this->edit_request( $id, array() );

		$this->assertSame( 201, $response->get_status() );
		$data = $response->get_data();
		$this->assertNotSame( $id, $data['id'] );
		$this->created_ids[] = $data['id'];
	}
}
