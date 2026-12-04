<?php
/**
 * Tests for the `excerpt_length` parameter on post collection endpoints.
 *
 * @package gutenberg
 */

/**
 * @group restapi
 */
class Gutenberg_REST_Posts_Collection_Excerpt_Length_Test extends WP_Test_REST_TestCase {

	/**
	 * Post ID.
	 *
	 * @var int
	 */
	protected static $post_id;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		$words = array();
		for ( $i = 1; $i <= 60; $i++ ) {
			$words[] = 'w' . $i;
		}

		self::$post_id = $factory->post->create(
			array(
				'post_content' => implode( ' ', $words ),
				'post_excerpt' => '',
			)
		);
	}

	public function test_registers_param_for_post_types_that_support_excerpts() {
		$routes = rest_get_server()->get_routes();

		$this->assertArrayHasKey(
			'excerpt_length',
			$routes['/wp/v2/posts'][0]['args'],
			'Posts support excerpts, so their collection should accept the parameter.'
		);
		$this->assertArrayNotHasKey(
			'excerpt_length',
			$routes['/wp/v2/pages'][0]['args'],
			'Pages do not support excerpts, so their collection should not accept the parameter.'
		);
	}

	public function test_overrides_excerpt_length_in_collection() {
		// A theme filter of the kind the developer documentation recommends.
		$theme_filter = static function () {
			return 2;
		};
		add_filter( 'excerpt_length', $theme_filter, 999 );

		$request = new WP_REST_Request( 'GET', '/wp/v2/posts' );
		$request->set_param( 'include', array( self::$post_id ) );
		$request->set_param( 'excerpt_length', 10 );
		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'excerpt_length', $theme_filter, 999 );

		$this->assertSame( 200, $response->get_status(), 'The request should succeed.' );

		$data    = $response->get_data();
		$excerpt = $data[0]['excerpt']['rendered'];

		$this->assertStringContainsString( 'w10', $excerpt, 'The excerpt should be generated at the requested length.' );
		$this->assertStringNotContainsString( 'w11', $excerpt, 'The excerpt should not be longer than the requested length.' );
	}

	public function test_rejects_non_integer_excerpt_length() {
		$request = new WP_REST_Request( 'GET', '/wp/v2/posts' );
		$request->set_param( 'excerpt_length', 'long' );
		$response = rest_get_server()->dispatch( $request );

		$this->assertErrorResponse( 'rest_invalid_param', $response, 400 );
	}
}
