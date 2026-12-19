<?php
/**
 * Unit tests covering Gutenberg_REST_Block_Renderer_Controller_7_3 functionality.
 *
 * @package gutenberg
 *
 * @coversDefaultClass Gutenberg_REST_Block_Renderer_Controller_7_3
 */
class Tests_REST_Block_Renderer_Controller_7_3 extends WP_Test_REST_TestCase {

	/**
	 * The test block, which renders its block context as JSON.
	 */
	const BLOCK_NAME = 'test/block-context';

	/**
	 * Editor user ID.
	 *
	 * @var int
	 */
	protected static $editor_id;

	/**
	 * Contributor user ID.
	 *
	 * @var int
	 */
	protected static $contributor_id;

	/**
	 * Published post ID.
	 *
	 * @var int
	 */
	protected static $public_post_id;

	/**
	 * Private post ID, by the editor.
	 *
	 * @var int
	 */
	protected static $private_post_id;

	/**
	 * Approved comment ID.
	 *
	 * @var int
	 */
	protected static $approved_comment_id;

	/**
	 * Unapproved comment ID.
	 *
	 * @var int
	 */
	protected static $unapproved_comment_id;

	/**
	 * Creates the shared users, posts and comments.
	 *
	 * @param WP_UnitTest_Factory $factory Factory instance.
	 */
	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		self::$editor_id      = $factory->user->create( array( 'role' => 'editor' ) );
		self::$contributor_id = $factory->user->create( array( 'role' => 'contributor' ) );

		self::$public_post_id  = $factory->post->create( array( 'post_status' => 'publish' ) );
		self::$private_post_id = $factory->post->create(
			array(
				'post_status' => 'private',
				'post_author' => self::$editor_id,
			)
		);

		self::$approved_comment_id   = $factory->comment->create(
			array(
				'comment_post_ID'  => self::$public_post_id,
				'comment_approved' => '1',
			)
		);
		self::$unapproved_comment_id = $factory->comment->create(
			array(
				'comment_post_ID'  => self::$public_post_id,
				'comment_approved' => '0',
			)
		);
	}

	/**
	 * Deletes the shared users.
	 */
	public static function wpTearDownAfterClass() {
		self::delete_user( self::$editor_id );
		self::delete_user( self::$contributor_id );
	}

	/**
	 * Registers the test block.
	 */
	public function set_up() {
		parent::set_up();

		// The block context includes the global post when there is one.
		$GLOBALS['post'] = null;

		register_block_type(
			self::BLOCK_NAME,
			array(
				'uses_context'    => array( 'postId', 'commentId', 'showLabel', 'query' ),
				'render_callback' => static function ( $attributes, $content, $block ) {
					return wp_json_encode( $block->context );
				},
			)
		);
	}

	/**
	 * Unregisters the test block.
	 */
	public function tear_down() {
		unregister_block_type( self::BLOCK_NAME );

		parent::tear_down();
	}

	/**
	 * Renders the test block and returns the response.
	 *
	 * @param array $params Query parameters of the request.
	 * @return WP_REST_Response The response.
	 */
	private function render( $params ) {
		$request = new WP_REST_Request( 'GET', '/wp/v2/block-renderer/' . self::BLOCK_NAME );
		$request->set_query_params( array_merge( array( 'context' => 'edit' ), $params ) );

		return rest_get_server()->dispatch( $request );
	}

	/**
	 * Renders the test block and returns the block context it rendered with.
	 *
	 * @param array $params Query parameters of the request.
	 * @return array The block context.
	 */
	private function render_context( $params ) {
		$response = $this->render( $params );
		$this->assertSame( 200, $response->get_status() );

		return json_decode( $response->get_data()['rendered'], true );
	}

	/**
	 * @covers ::get_item
	 */
	public function test_renders_without_block_context() {
		wp_set_current_user( self::$editor_id );

		$this->assertSame( array(), $this->render_context( array() ) );
	}

	/**
	 * @covers ::get_item
	 * @covers ::sanitize_block_context
	 */
	public function test_renders_with_the_block_context_the_block_uses() {
		wp_set_current_user( self::$editor_id );

		$context = $this->render_context(
			array(
				'block_context' => array(
					'postId'    => (string) self::$public_post_id,
					'showLabel' => '1',
					'notUsed'   => 'value',
				),
			)
		);

		$this->assertSame(
			array(
				'postId'    => self::$public_post_id,
				'showLabel' => '1',
			),
			$context
		);
	}

	/**
	 * @covers ::sanitize_block_context
	 */
	public function test_keeps_the_types_of_json_encoded_block_context() {
		wp_set_current_user( self::$editor_id );

		$context = $this->render_context(
			array(
				'block_context' => wp_json_encode(
					array(
						'showLabel' => false,
						'query'     => array(
							'perPage' => 3,
							'inherit' => true,
						),
					)
				),
			)
		);

		$this->assertSame(
			array(
				'showLabel' => false,
				'query'     => array(
					'perPage' => 3,
					'inherit' => true,
				),
			),
			$context
		);
	}

	/**
	 * @covers ::sanitize_block_context
	 */
	public function test_ignores_block_context_that_is_not_an_object() {
		wp_set_current_user( self::$editor_id );

		$this->assertSame( array(), $this->render_context( array( 'block_context' => 'not json' ) ) );
	}

	/**
	 * The editor uses negative IDs for the placeholder comments of a Comment Template.
	 *
	 * @covers ::sanitize_block_context
	 */
	public function test_ignores_ids_that_are_not_positive_numbers() {
		wp_set_current_user( self::$editor_id );

		$context = $this->render_context(
			array(
				'block_context' => wp_json_encode(
					array(
						'postId'    => 'theme//slug',
						'commentId' => -self::$approved_comment_id,
					)
				),
			)
		);

		$this->assertSame( array(), $context );
	}

	/**
	 * @covers ::get_item
	 */
	public function test_block_context_takes_precedence_over_the_post_id() {
		wp_set_current_user( self::$editor_id );

		$context = $this->render_context(
			array(
				'post_id'       => self::$private_post_id,
				'block_context' => array( 'postId' => self::$public_post_id ),
			)
		);

		$this->assertSame( self::$public_post_id, $context['postId'] );
	}

	/**
	 * @covers ::get_item_permissions_check
	 */
	public function test_rejects_a_post_the_user_cannot_read() {
		wp_set_current_user( self::$contributor_id );

		$response = $this->render( array( 'block_context' => array( 'postId' => self::$private_post_id ) ) );

		$this->assertErrorResponse( 'block_cannot_read', $response, 403 );
	}

	/**
	 * @covers ::get_item_permissions_check
	 */
	public function test_allows_a_post_the_user_can_read() {
		wp_set_current_user( self::$contributor_id );

		$context = $this->render_context( array( 'block_context' => array( 'postId' => self::$public_post_id ) ) );

		$this->assertSame( self::$public_post_id, $context['postId'] );
	}

	/**
	 * @covers ::get_item_permissions_check
	 * @covers ::can_read_comment
	 */
	public function test_rejects_a_comment_the_user_cannot_read() {
		wp_set_current_user( self::$contributor_id );

		$response = $this->render( array( 'block_context' => array( 'commentId' => self::$unapproved_comment_id ) ) );

		$this->assertErrorResponse( 'block_cannot_read', $response, 403 );
	}

	/**
	 * @covers ::get_item_permissions_check
	 * @covers ::can_read_comment
	 */
	public function test_allows_a_comment_the_user_can_read() {
		wp_set_current_user( self::$contributor_id );

		$context = $this->render_context( array( 'block_context' => array( 'commentId' => self::$approved_comment_id ) ) );

		$this->assertSame( self::$approved_comment_id, $context['commentId'] );
	}

	/**
	 * @covers ::get_item_permissions_check
	 * @covers ::can_read_comment
	 */
	public function test_allows_an_unapproved_comment_the_user_can_edit() {
		wp_set_current_user( self::$editor_id );

		$context = $this->render_context( array( 'block_context' => array( 'commentId' => self::$unapproved_comment_id ) ) );

		$this->assertSame( self::$unapproved_comment_id, $context['commentId'] );
	}
}
