<?php
/**
 * Unit tests covering Gutenberg_REST_Autosaves_Controller_7_3 functionality.
 *
 * @package gutenberg
 *
 * @group restapi
 *
 * @coversDefaultClass Gutenberg_REST_Autosaves_Controller_7_3
 */
class Tests_REST_Autosaves_Controller_7_3 extends WP_UnitTestCase {

	public function tear_down(): void {
		remove_filter( 'pre_option_gutenberg-experiments', '__return_empty_array', 11 );
		unregister_post_type( 'autosaves_cpt' );
		$GLOBALS['wp_rest_server'] = null;
		parent::tear_down();
	}

	/**
	 * @dataProvider data_collaboration
	 *
	 * @covers ::get_items
	 *
	 * @param bool                                       $enabled  Whether collaboration is enabled.
	 * @param class-string<WP_REST_Autosaves_Controller> $expected Expected controller class.
	 */
	public function test_limits_autosaves_to_the_requested_author( bool $enabled, string $expected ): void {
		if ( ! $enabled ) {
			add_filter( 'pre_option_gutenberg-experiments', '__return_empty_array', 11 );
		}
		register_post_type(
			'autosaves_cpt',
			array(
				'show_in_rest' => true,
				'supports'     => array( 'editor', 'author', 'autosave' ),
			)
		);
		$post_type = get_post_type_object( 'autosaves_cpt' );
		$this->assertInstanceOf( WP_Post_Type::class, $post_type );
		$this->assertSame( $expected, $post_type->autosave_rest_controller_class );

		$post_id = self::factory()->post->create( array( 'post_type' => 'autosaves_cpt' ) );
		$this->assertIsInt( $post_id );

		$autosave_ids = array();
		for ( $i = 0; $i < 2; $i++ ) {
			$editor_id = self::factory()->user->create( array( 'role' => 'editor' ) );
			$this->assertIsInt( $editor_id );
			wp_set_current_user( $editor_id );
			$autosave_ids[ $editor_id ] = wp_create_post_autosave(
				array(
					'post_ID'      => $post_id,
					'post_type'    => 'autosaves_cpt',
					'post_content' => "Autosave by {$editor_id}",
				)
			);
		}

		$GLOBALS['wp_rest_server'] = null;

		$request = new WP_REST_Request( 'GET', "/wp/v2/autosaves_cpt/{$post_id}/autosaves" );
		$data    = rest_get_server()->dispatch( $request )->get_data();
		$this->assertIsArray( $data );
		$this->assertSameSets( array_values( $autosave_ids ), wp_list_pluck( $data, 'id' ) );

		$author_id = array_key_first( $autosave_ids );
		$request->set_param( 'author', $author_id );
		$data = rest_get_server()->dispatch( $request )->get_data();
		$this->assertIsArray( $data );
		$this->assertSame( array( $autosave_ids[ $author_id ] ), wp_list_pluck( $data, 'id' ) );
	}

	/**
	 * Data provider for test_limits_autosaves_to_the_requested_author().
	 *
	 * @return array<string, array{ bool, class-string<WP_REST_Autosaves_Controller> }>
	 */
	public function data_collaboration(): array {
		return array(
			'collaboration off' => array( false, Gutenberg_REST_Autosaves_Controller_7_3::class ),
			'collaboration on'  => array( true, Gutenberg_REST_Autosaves_Controller::class ),
		);
	}
}
