<?php
/**
 * Tests for wp-build server-side route matching (`gutenberg_match_route`).
 *
 * @package gutenberg
 *
 * @covers ::gutenberg_match_route
 */
class Tests_Wp_Build_Route_Matching extends WP_UnitTestCase {

	/**
	 * Sample routes covering static, dynamic, and splat patterns.
	 *
	 * @var array<int, array<string, mixed>>
	 */
	private $routes = array(
		array( 'path' => '/' ),
		array( 'path' => '/styles' ),
		array( 'path' => '/types/$type' ),
		array( 'path' => '/types/$type/new' ),
		array( 'path' => '/types/$type/list/$slug' ),
		array( 'path' => '/types/$type/edit/$' ),
		array( 'path' => '/settings/$section/$page' ),
		array( 'path' => '/settings/$section/$' ),
		array( 'path' => '/settings/payments/$' ),
		array( 'path' => '/settings/payments/cheque' ),
	);

	public function set_up() {
		parent::set_up();
		if ( ! function_exists( 'gutenberg_match_route' ) ) {
			$this->markTestSkipped( 'Built pages.php is not available.' );
		}
	}

	/**
	 * Matches valid paths to the expected route and decoded params.
	 *
	 * @dataProvider data_valid_route_matches
	 *
	 * @param string                $path            Input path.
	 * @param string                $expected_route  Expected matched route pattern.
	 * @param array<string, string> $expected_params Expected decoded params.
	 */
	public function test_matches_valid_routes( $path, $expected_route, $expected_params ) {
		$match = gutenberg_match_route( $this->routes, $path );

		$this->assertIsArray( $match );
		$this->assertSame( $expected_route, $match['route']['path'] );
		$this->assertSame( $expected_params, $match['params'] );
	}

	/**
	 * Data provider for test_matches_valid_routes().
	 *
	 * @return array[]
	 */
	public function data_valid_route_matches() {
		return array(
			'root path'                   => array( '/', '/', array() ),
			'empty path defaults to root' => array( '', '/', array() ),
			'query-only defaults to root' => array( '?tab=1', '/', array() ),
			'static route'                => array( '/styles', '/styles', array() ),
			'trailing slash normalized'   => array( '/styles/', '/styles', array() ),
			'single param'                => array( '/types/post', '/types/$type', array( 'type' => 'post' ) ),
			'static beats param'          => array( '/types/page/new', '/types/$type/new', array( 'type' => 'page' ) ),
			'multiple params with query'  => array(
				'/types/page/list/all?page=2&order=asc',
				'/types/$type/list/$slug',
				array(
					'type' => 'page',
					'slug' => 'all',
				),
			),
			'hash fragment stripped'      => array( '/styles#colors', '/styles', array() ),
			'splat single segment'        => array(
				'/types/page/edit/12',
				'/types/$type/edit/$',
				array(
					'type' => 'page',
					'*'    => '12',
				),
			),
			'splat url-encoded template'  => array(
				'/types/wp_template/edit/twentytwentyfive%2F%2Fhome',
				'/types/$type/edit/$',
				array(
					'type' => 'wp_template',
					'*'    => 'twentytwentyfive//home',
				),
			),
			'splat multi-segment'         => array(
				'/settings/general/sub/deep',
				'/settings/$section/$',
				array(
					'section' => 'general',
					'*'       => 'sub/deep',
				),
			),
			'param beats splat'           => array(
				'/settings/general/tax',
				'/settings/$section/$page',
				array(
					'section' => 'general',
					'page'    => 'tax',
				),
			),
			'static beats param on splat' => array(
				'/settings/payments/woopayments/woopay',
				'/settings/payments/$',
				array(
					'*' => 'woopayments/woopay',
				),
			),
			'exact static beats splat'    => array(
				'/settings/payments/cheque',
				'/settings/payments/cheque',
				array(),
			),
			'url-decoded param'           => array(
				'/types/my%20type/list/my%20view',
				'/types/$type/list/$slug',
				array(
					'type' => 'my type',
					'slug' => 'my view',
				),
			),
		);
	}

	/**
	 * Specificity ranking is independent of route registration order.
	 */
	public function test_specificity_is_independent_of_registration_order() {
		$reversed = array_reverse( $this->routes );

		$match = gutenberg_match_route( $reversed, '/settings/payments/cheque' );
		$this->assertSame( '/settings/payments/cheque', $match['route']['path'] );

		$match = gutenberg_match_route( $reversed, '/settings/payments/woopayments/woopay' );
		$this->assertSame( '/settings/payments/$', $match['route']['path'] );

		$match = gutenberg_match_route( $reversed, '/settings/general/tax' );
		$this->assertSame( '/settings/$section/$page', $match['route']['path'] );
	}

	/**
	 * Malformed or unmatched paths return null.
	 *
	 * @dataProvider data_unmatched_or_malformed_paths
	 *
	 * @param string $path Input path.
	 */
	public function test_rejects_malformed_and_unmatched_paths( $path ) {
		$this->assertNull( gutenberg_match_route( $this->routes, $path ) );
	}

	/**
	 * Data provider for test_rejects_malformed_and_unmatched_paths().
	 *
	 * @return array[]
	 */
	public function data_unmatched_or_malformed_paths() {
		return array(
			'unmatched route'           => array( '/does-not-exist' ),
			'splat requires a segment'  => array( '/types/page/edit' ),
			'double slash'              => array( '//styles' ),
			'inner double slash'        => array( '/types//page' ),
			'double trailing slash'     => array( '/styles//' ),
			'dot segment'               => array( '/types/./list/all' ),
			'dot-dot traversal'         => array( '/types/../styles' ),
			'encoded dot-dot traversal' => array( '/types/%2e%2e/styles' ),
			'relative path'             => array( 'styles' ),
			'control char newline'      => array( "/styles\n" ),
			'control char null byte'    => array( "/styles\0" ),
			'encoded control char'      => array( '/types/page%00' ),
		);
	}
}
