<?php
/**
 * Tests for editing attachments in place over the REST API: the commit
 * primitive, the update and delete methods of `/edit`, and the restore link.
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
	private function stage_edit_file( $id ) {
		$new_path = gutenberg_media_editor_get_edit_file_path( $id );
		copy( get_attached_file( $id ), $new_path );
		return $new_path;
	}

	private function get_item_links( $id, $context = 'edit' ) {
		$request = new WP_REST_Request( 'GET', '/wp/v2/media/' . $id );
		$request->set_param( 'context', $context );
		return rest_do_request( $request )->get_links();
	}

	private function restore_request( $id ) {
		return rest_do_request( new WP_REST_Request( 'DELETE', '/wp/v2/media/' . $id . '/edit' ) );
	}

	/**
	 * Sends a 50% crop to `/edit`. `POST` creates a copy; `PUT` and `PATCH`
	 * edit the attachment in place.
	 */
	private function edit_request( $id, $method, $params = array() ) {
		$request = new WP_REST_Request( $method, '/wp/v2/media/' . $id . '/edit' );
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
		$path = gutenberg_media_editor_get_edit_file_path( $id );

		$this->assertSame( dirname( get_attached_file( $id ) ), dirname( $path ) );
		// The upload may have been given a numeric suffix if an earlier test left a file of the same name.
		$name = preg_quote( pathinfo( get_attached_file( $id ), PATHINFO_FILENAME ), '/' );
		$this->assertMatchesRegularExpression( '/^' . $name . '-e[0-9]+\.jpg$/', wp_basename( $path ) );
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

	public function test_commit_drops_the_sizes_the_new_image_is_too_small_for() {
		$id       = $this->make_attachment();
		$old_meta = wp_get_attachment_metadata( $id );
		$this->assertArrayHasKey( 'medium', $old_meta['sizes'] );

		// A full-size file smaller than the medium size.
		$new_path = gutenberg_media_editor_get_edit_file_path( $id );
		$editor   = wp_get_image_editor( get_attached_file( $id ) );
		$editor->resize( 200, 200 );
		$editor->save( $new_path );

		$meta = gutenberg_media_editor_commit_image_file( $id, $new_path );

		$this->assertNotWPError( $meta );
		$this->assertArrayHasKey( 'thumbnail', $meta['sizes'] );
		$this->assertArrayNotHasKey( 'medium', $meta['sizes'] );
		$backup_sizes = get_post_meta( $id, '_wp_attachment_backup_sizes', true );
		$this->assertSame( $old_meta['sizes']['medium'], $backup_sizes['medium-orig'] );

		// Restoring brings the size back.
		$this->restore_request( $id );
		$this->assertSame( $old_meta['sizes']['medium'], wp_get_attachment_metadata( $id )['sizes']['medium'] );
	}

	public function test_second_commit_keeps_the_original_backup_and_adds_the_superseded_edit() {
		$id       = $this->make_attachment();
		$original = wp_basename( get_attached_file( $id ) );
		gutenberg_media_editor_commit_image_file( $id, $this->stage_edit_file( $id ) );
		$first_edit = wp_basename( get_attached_file( $id ) );

		gutenberg_media_editor_commit_image_file( $id, $this->stage_edit_file( $id ) );

		$backup_sizes = get_post_meta( $id, '_wp_attachment_backup_sizes', true );
		$this->assertSame( $original, $backup_sizes['full-orig']['file'] );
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

	public function test_restore_link_is_left_out_when_fields_do_not_include_links() {
		$id  = $this->make_attachment();
		$rel = GUTENBERG_MEDIA_EDITOR_RESTORE_LINK_REL;
		gutenberg_media_editor_commit_image_file( $id, $this->stage_edit_file( $id ) );

		$request = new WP_REST_Request( 'GET', '/wp/v2/media/' . $id );
		$request->set_param( 'context', 'edit' );
		$request->set_param( '_fields', 'id' );
		$this->assertArrayNotHasKey( $rel, rest_do_request( $request )->get_links() );

		$request->set_param( '_fields', 'id,_links' );
		$this->assertArrayHasKey( $rel, rest_do_request( $request )->get_links() );
	}

	public function test_delete_edit_brings_back_the_original_file_and_metadata() {
		$id       = $this->make_attachment();
		$old_path = get_attached_file( $id );
		$old_meta = wp_get_attachment_metadata( $id );
		$this->edit_request( $id, 'PATCH' );
		$edited = wp_basename( get_attached_file( $id ) );

		$response = $this->restore_request( $id );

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

	public function test_delete_edit_without_a_backup_is_a_400() {
		$id       = $this->make_attachment();
		$response = $this->restore_request( $id );

		$this->assertSame( 400, $response->get_status() );
		$this->assertSame( 'rest_no_image_backup', $response->as_error()->get_error_code() );
	}

	public function test_delete_edit_is_forbidden_without_the_capability() {
		$id = $this->make_attachment();
		$this->edit_request( $id, 'PATCH' );
		$edited = get_attached_file( $id );
		wp_set_current_user( self::$subscriber_id );

		$response = $this->restore_request( $id );

		$this->assertSame( 403, $response->get_status() );
		$this->assertSame( $edited, get_attached_file( $id ) );
	}

	public function test_edit_route_accepts_post_put_patch_and_delete() {
		$handlers = rest_get_server()->get_routes( 'wp/v2' )['/wp/v2/media/(?P<id>[\d]+)/edit'];

		$methods = array();
		foreach ( $handlers as $handler ) {
			$methods = array_merge( $methods, array_keys( $handler['methods'] ) );
			if ( ! isset( $handler['methods']['DELETE'] ) ) {
				// Updating takes the arguments creating a copy does.
				$this->assertArrayHasKey( 'modifiers', $handler['args'] );
				$this->assertTrue( $handler['args']['src']['required'] );
			}
		}
		sort( $methods );
		$this->assertSame( array( 'DELETE', 'PATCH', 'POST', 'PUT' ), $methods );
	}

	public function test_patch_edit_rejects_a_non_image_attachment() {
		$id       = $this->make_attachment( '/images/test-alpha.pdf' );
		$response = $this->edit_request( $id, 'PATCH' );

		$this->assertSame( 400, $response->get_status() );
		$this->assertSame( 'rest_cannot_edit_file_type', $response->as_error()->get_error_code() );
	}

	public function test_patch_edit_is_forbidden_without_the_capability() {
		$id = $this->make_attachment();
		wp_set_current_user( self::$subscriber_id );
		$response = $this->edit_request( $id, 'PATCH' );

		$this->assertSame( 403, $response->get_status() );
		$this->assertEmpty( get_post_meta( $id, '_wp_attachment_backup_sizes', true ) );
	}

	public function test_patch_edit_crops_the_attachment_itself() {
		$id       = $this->make_attachment();
		$old_meta = wp_get_attachment_metadata( $id );
		update_post_meta( $id, '_wp_attachment_edit_root_id', 0 );

		$response = $this->edit_request( $id, 'PATCH', array( 'alt_text' => 'Cropped' ) );

		$this->assertSame( 200, $response->get_status() );
		$data = $response->get_data();
		$this->assertSame( $id, $data['id'] );
		$this->assertSame( (int) round( $old_meta['width'] / 2 ), $data['media_details']['width'] );
		$this->assertSame( (int) round( $old_meta['height'] / 2 ), $data['media_details']['height'] );
		$this->assertSame( 'Cropped', $data['alt_text'] );
		$this->assertSame( 0, $data['edit_root'] );
		$this->assertFileExists( get_attached_file( $id ) );
	}

	public function test_put_edit_saves_the_title_and_parent_on_the_attachment() {
		$id      = $this->make_attachment();
		$post_id = self::factory()->post->create();

		$response = $this->edit_request(
			$id,
			'PUT',
			array(
				'title' => 'Cropped title',
				'post'  => $post_id,
			)
		);

		$this->assertSame( 200, $response->get_status() );
		$data = $response->get_data();
		$this->assertSame( 'Cropped title', $data['title']['raw'] );
		$this->assertSame( $post_id, $data['post'] );
		$this->assertSame( $post_id, get_post( $id )->post_parent );
	}

	public function test_patch_edit_leaves_the_image_alone_when_the_fields_cannot_be_saved() {
		$id       = $this->make_attachment();
		$old_file = get_attached_file( $id );
		$old_meta = wp_get_attachment_metadata( $id );

		// An attachment is not a valid parent.
		$response = $this->edit_request( $id, 'PATCH', array( 'post' => $this->make_attachment() ) );

		$this->assertSame( 400, $response->get_status() );
		$this->assertSame( 'rest_invalid_param', $response->as_error()->get_error_code() );
		$this->assertSame( $old_file, get_attached_file( $id ) );
		$this->assertSame( $old_meta, wp_get_attachment_metadata( $id ) );
		$this->assertEmpty( get_post_meta( $id, '_wp_attachment_backup_sizes', true ) );
	}

	public function test_patch_edit_keeps_the_image_type_when_an_output_format_is_mapped() {
		if ( ! wp_image_editor_supports( array( 'mime_type' => 'image/webp' ) ) ) {
			$this->markTestSkipped( 'The image editor cannot write WebP, so the mapping would not apply.' );
		}

		// Uploaded before the mapping is added, so its own sub-sizes are JPEGs.
		$id = $this->make_attachment();

		add_filter(
			'image_editor_output_format',
			static function ( $formats ) {
				$formats['image/jpeg'] = 'image/webp';
				return $formats;
			}
		);

		$response = $this->edit_request( $id, 'PATCH' );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 'image/jpeg', $response->get_data()['mime_type'] );
		$this->assertStringEndsWith( '.jpg', get_attached_file( $id ) );
		$this->assertFileExists( get_attached_file( $id ) );
		foreach ( wp_get_attachment_metadata( $id )['sizes'] as $size ) {
			$this->assertStringEndsWith( '.jpg', $size['file'] );
		}
		$this->assertFalse( has_filter( 'image_editor_output_format', '__return_empty_array' ) );
	}

	public function test_patch_edit_puts_the_attachment_back_when_the_metadata_cannot_be_stored() {
		$id       = $this->make_attachment();
		$old_file = get_attached_file( $id );
		$old_meta = wp_get_attachment_metadata( $id );

		// Make the backup list fail to save, after the metadata has been stored.
		add_filter(
			'update_post_metadata',
			static function ( $check, $object_id, $meta_key ) {
				return '_wp_attachment_backup_sizes' === $meta_key ? false : $check;
			},
			10,
			3
		);

		$response = $this->edit_request( $id, 'PATCH' );

		$this->assertSame( 500, $response->get_status() );
		$this->assertSame( 'rest_cannot_update_attachment', $response->as_error()->get_error_code() );
		$this->assertSame( $old_file, get_attached_file( $id ) );
		$this->assertSame( $old_meta, wp_get_attachment_metadata( $id ) );
		$this->assertFileExists( $old_file );
	}

	public function test_patch_edit_follows_the_path_the_image_editor_saved_to() {
		$id = $this->make_attachment();
		// A recorded type that disagrees with the `.jpg` file makes the image
		// editor save under the type's own extension.
		wp_update_post(
			array(
				'ID'             => $id,
				'post_mime_type' => 'image/png',
			)
		);

		$response = $this->edit_request( $id, 'PATCH' );

		$this->assertSame( 200, $response->get_status() );
		$this->assertStringEndsWith( '.png', get_attached_file( $id ) );
		$this->assertFileExists( get_attached_file( $id ) );
	}

	public function test_patch_edit_rejects_an_unknown_src() {
		$id       = $this->make_attachment();
		$response = $this->edit_request( $id, 'PATCH', array( 'src' => 'https://example.com/elsewhere.jpg' ) );

		$this->assertSame( 404, $response->get_status() );
		$this->assertSame( 'rest_unknown_attachment', $response->as_error()->get_error_code() );
	}

	public function test_post_edit_still_creates_a_copy() {
		$id       = $this->make_attachment();
		$response = $this->edit_request( $id, 'POST' );

		$this->assertSame( 201, $response->get_status() );
		$data = $response->get_data();
		$this->assertNotSame( $id, $data['id'] );
		$this->created_ids[] = $data['id'];
	}
}
