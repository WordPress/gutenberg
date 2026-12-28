<?php
/**
 * Shared parts of the PHP tests.
 *
 * @package docx-review
 */

if ( 'cli' !== PHP_SAPI ) {
	exit( 1 );
}
$_SERVER['HTTP_HOST'] = 'localhost';
require getcwd() . '/wp-load.php';

$docx_review_failed = 0;
$docx_review_passed = 0;
$docx_review_posts  = array();

function check( $label, $expected, $actual ) {
	global $docx_review_failed, $docx_review_passed;
	if ( $expected === $actual ) {
		++$docx_review_passed;
		return;
	}
	++$docx_review_failed;
	echo "FAIL $label\n  expected: " . var_export( $expected, true ) . "\n  actual:   " . var_export( $actual, true ) . "\n";
}
function act_as( $login ) {
	wp_set_current_user( $login ? get_user_by( 'login', $login )->ID : 0 );
}
function docx( $parts = array() ) {
	$path = tempnam( sys_get_temp_dir(), 'docx' );
	$zip  = new ZipArchive();
	$zip->open( $path, ZipArchive::OVERWRITE );
	$zip->addFromString( '[Content_Types].xml', '<Types/>' );
	foreach ( $parts as $name => $content ) {
		$zip->addFromString( $name, $content );
	}
	$zip->close();
	$bytes = file_get_contents( $path );
	unlink( $path );
	return $bytes;
}
function send( $method, $route, $params = array() ) {
	global $docx_review_posts;
	$request = new WP_REST_Request( $method, $route );
	$request->set_header( 'content-type', 'application/json' );
	if ( 'POST' === $method ) {
		$request->set_body( wp_json_encode( $params ) );
	} else {
		$request->set_query_params( $params );
	}
	$response = rest_do_request( $request );
	// As it reaches a browser.
	$data = json_decode( wp_json_encode( rest_get_server()->response_to_data( $response, false ) ), true );
	if ( 201 === $response->get_status() && isset( $data['post'] ) ) {
		$docx_review_posts[] = $data['post'];
	}
	return array( $response->get_status(), $data );
}
function note( $id, $author, $extra = array() ) {
	return $extra + array(
		'id'     => $id,
		'kind'   => 'suggestion',
		'author' => $author,
		'date'   => '2021-03-04T05:06:07Z',
		'text'   => '',
		'word'   => array( 'wordIds' => array( (string) ( 100 + $id ) ), 'author' => $author, 'initials' => 'X', 'date' => '2021-03-04T05:06:07Z' ),
	);
}
function text_payload( $type, $id, $text ) {
	return array(
		'schemaVersion' => 2,
		'blockName'     => 'core/paragraph',
		'operations'    => array( array( 'type' => 'inline-suggestion', 'attribute' => 'content', 'suggestionType' => $type, 'text' => $text ) ),
	);
}
function mark( $id, $type, $text, $author ) {
	return "<mark class=\"wp-suggestion-$type\" data-suggestion-id=\"$id\" data-suggestion-type=\"$type\" data-author=\"$author\">$text</mark>";
}
register_shutdown_function(
	static function () {
		global $docx_review_posts, $docx_review_failed, $docx_review_passed;
		foreach ( array_unique( $docx_review_posts ) as $id ) {
			foreach ( get_children( array( 'post_parent' => $id, 'post_type' => 'attachment' ) ) as $media ) {
				wp_delete_attachment( $media->ID, true );
			}
			wp_delete_post( $id, true );
		}
		$error = error_get_last();
		if ( $error && in_array( $error['type'], array( E_ERROR, E_PARSE, E_COMPILE_ERROR ), true ) ) {
			++$docx_review_failed;
			echo "FAIL the tests did not finish: {$error['message']}\n";
		}
		echo "$docx_review_passed passed, $docx_review_failed failed\n";
	}
);
