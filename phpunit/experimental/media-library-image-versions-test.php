<?php
/**
 * Tests for grouping edited copies of an image in the Media Library.
 *
 * @package gutenberg
 */

require_once dirname( __DIR__, 2 ) . '/lib/experimental/media-library/image-versions.php';

/**
 * @group media
 */
class Gutenberg_Media_Library_Image_Versions_Test extends WP_UnitTestCase {

	/**
	 * @var int
	 */
	protected static $admin_id;

	/**
	 * @var int
	 */
	protected static $author_id;

	/**
	 * The uploaded image.
	 *
	 * @var int
	 */
	private $original_id;

	/**
	 * The images edited from it, oldest first.
	 *
	 * @var int[]
	 */
	private $edit_ids;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ): void {
		self::$admin_id  = $factory->user->create_and_get( array( 'role' => 'administrator' ) )->ID;
		self::$author_id = $factory->user->create_and_get( array( 'role' => 'author' ) )->ID;
	}

	public function set_up(): void {
		parent::set_up();
		wp_set_current_user( self::$admin_id );

		$this->original_id = $this->make_image( 'photo.jpg' );
		$this->edit_ids    = array(
			$this->make_image( 'photo-edited.jpg', $this->original_id ),
			$this->make_image( 'photo-edited-1.jpg', $this->original_id ),
		);
	}

	private function make_image( string $file, int $root_id = 0 ): int {
		$id = self::factory()->attachment->create_object(
			array(
				'file'           => $file,
				'post_title'     => $file,
				'post_mime_type' => 'image/jpeg',
				'post_author'    => self::$admin_id,
			)
		);
		$this->assertIsInt( $id );

		$metadata = array(
			'width'  => 100,
			'height' => 50,
			'file'   => $file,
		);

		if ( $root_id ) {
			$metadata['parent_image'] = array( 'attachment_id' => $root_id );
			update_post_meta( $id, GUTENBERG_EDIT_ROOT_ATTACHMENT_ID_META_KEY, $root_id );
		}

		wp_update_attachment_metadata( $id, $metadata );

		return $id;
	}

	/**
	 * Runs a Media Library query and returns the attachments it lists.
	 *
	 * @param array<string, mixed> $query_vars Query variables.
	 * @return int[] Attachment IDs, in ascending order.
	 */
	private function query_library( array $query_vars = array() ): array {
		$query = new WP_Query(
			gutenberg_group_image_versions_in_query_vars(
				array_merge(
					array(
						'post_type'      => 'attachment',
						'post_status'    => 'inherit,private',
						'posts_per_page' => 20,
						'orderby'        => 'ID',
						'order'          => 'ASC',
					),
					$query_vars
				)
			)
		);

		return wp_parse_id_list( wp_list_pluck( (array) $query->posts, 'ID' ) );
	}

	private function set_current( int $id ): WP_REST_Response {
		return rest_do_request( new WP_REST_Request( 'POST', "/wp/v2/media/$id/current-version" ) );
	}

	public function test_library_lists_only_the_newest_edit(): void {
		$other_id = $this->make_image( 'other.jpg' );

		$this->assertSame( array( $this->edit_ids[1], $other_id ), $this->query_library() );
	}

	public function test_library_keeps_existing_exclusions(): void {
		$other_id = $this->make_image( 'other.jpg' );

		$this->assertSame( array( $this->edit_ids[1] ), $this->query_library( array( 'post__not_in' => array( $other_id ) ) ) );
	}

	public function test_request_for_specific_images_is_not_grouped(): void {
		$this->assertSame(
			array( $this->original_id, $this->edit_ids[0] ),
			$this->query_library( array( 'post__in' => array( $this->original_id, $this->edit_ids[0] ) ) )
		);
	}

	public function test_media_modal_requests_are_not_grouped(): void {
		$query_vars = array(
			'post_type'   => 'attachment',
			'post_status' => 'inherit',
		);

		$this->assertSame( $query_vars, apply_filters( 'ajax_query_attachments_args', $query_vars ) );
	}

	public function test_filters_that_only_match_an_older_version_still_find_it(): void {
		wp_update_post(
			array(
				'ID'          => $this->original_id,
				'post_author' => self::$author_id,
			)
		);

		$this->assertSame( array( $this->original_id ), $this->query_library( array( 'author' => self::$author_id ) ) );
	}

	public function test_file_name_search_still_works_for_the_library_query(): void {
		// Only the file name matches.
		wp_update_post(
			array(
				'ID'         => $this->original_id,
				'post_title' => 'Untitled',
				'post_name'  => 'untitled',
			)
		);
		update_post_meta( $this->original_id, '_wp_attached_file', 'unique-name.jpg' );

		// Added last, because any query removes it.
		add_filter( 'wp_allow_query_attachment_by_filename', '__return_true' );

		$this->assertSame( array( $this->original_id ), $this->query_library( array( 's' => 'unique-name' ) ) );
	}

	public function test_chosen_version_is_listed(): void {
		$response = $this->set_current( $this->original_id );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame(
			array( true, false, false ),
			wp_list_pluck( (array) $response->get_data(), 'isCurrent' ),
			'The response should describe the new state.'
		);
		$this->assertSame( array( $this->original_id ), $this->query_library() );
	}

	public function test_a_new_edit_becomes_current_after_an_earlier_choice(): void {
		$this->set_current( $this->original_id );

		$new_id = $this->make_image( 'photo-edited-2.jpg', $this->original_id );
		apply_filters( 'wp_edited_image_metadata', array(), $new_id, $this->original_id );

		$this->assertSame( array( $new_id ), $this->query_library() );
	}

	public function test_an_image_without_versions_cannot_be_set_as_current(): void {
		$this->assertSame( 400, $this->set_current( $this->make_image( 'other.jpg' ) )->get_status() );
	}

	public function test_setting_the_current_version_requires_editing_the_original(): void {
		wp_update_post(
			array(
				'ID'          => $this->edit_ids[0],
				'post_author' => self::$author_id,
			)
		);
		wp_set_current_user( self::$author_id );

		$this->assertSame( 403, $this->set_current( $this->edit_ids[0] )->get_status() );
		$this->assertSame( array( $this->edit_ids[1] ), $this->query_library() );
	}

	public function test_setting_the_current_version_requires_an_attachment(): void {
		$this->assertSame( 404, $this->set_current( self::factory()->post->create_and_get()->ID )->get_status() );
	}

	public function test_versions_are_labeled_in_order(): void {
		$versions = gutenberg_get_image_versions( $this->edit_ids[0] );

		$this->assertSame( array( 'Original', 'Edit 1', 'Edit 2' ), wp_list_pluck( $versions, 'label' ) );
		$this->assertSame( array( false, false, true ), wp_list_pluck( $versions, 'isCurrent' ) );
	}

	public function test_an_unedited_image_has_no_versions(): void {
		$this->assertSame( array(), gutenberg_get_image_versions( $this->make_image( 'other.jpg' ) ) );
	}

	public function test_deleting_the_current_version_shows_the_one_before_it(): void {
		wp_delete_attachment( $this->edit_ids[1], true );

		$this->assertSame( array( $this->edit_ids[0] ), $this->query_library() );
	}

	public function test_deleting_the_original_keeps_the_edits_grouped(): void {
		$third_id = $this->make_image( 'photo-edited-2.jpg', $this->original_id );
		$this->set_current( $this->edit_ids[1] );

		wp_delete_attachment( $this->original_id, true );

		$this->assertSame( array( $this->edit_ids[1] ), $this->query_library(), 'The chosen version should still be current.' );
		$this->assertSame(
			array( 'Edit 1', 'Edit 2', 'Edit 3' ),
			wp_list_pluck( gutenberg_get_image_versions( $third_id ), 'label' ),
			'An edit should not be called the original.'
		);
	}

	public function test_trashed_versions_are_left_out(): void {
		wp_update_post(
			array(
				'ID'          => $this->edit_ids[1],
				'post_status' => 'trash',
			)
		);

		$this->assertSame( array( $this->edit_ids[0] ), $this->query_library() );
		$this->assertCount( 2, gutenberg_get_image_versions( $this->original_id ) );
	}

	public function test_titles_with_entities_cannot_break_out_of_the_printed_data(): void {
		$title = 'Photo &amp;quot;,&amp;quot;editLink&amp;quot;:&amp;quot;javascript:alert(1)';
		wp_update_post(
			array(
				'ID'         => $this->original_id,
				'post_title' => $title,
			)
		);

		$html = get_echo( 'gutenberg_print_image_versions_mount', array( 'list', $this->original_id ) );
		$tags = new WP_HTML_Tag_Processor( $html );
		$tags->next_tag();
		$printed = json_decode( (string) $tags->get_attribute( 'data-versions' ), true );

		$this->assertSame( gutenberg_get_image_versions( $this->original_id ), $printed );
	}
}
