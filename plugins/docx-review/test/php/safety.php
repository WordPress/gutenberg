<?php
/**
 * PHP tests of what happens when something goes wrong, and of what the plugin
 * leaves on the server. Run like run.php.
 *
 * @package docx-review
 */

require __DIR__ . '/lib.php';

$file    = array( 'name' => 'a.docx', 'data' => base64_encode( docx() ) );
$body    = array(
	'title'     => 'Safety',
	'content'   => "<!-- wp:paragraph -->\n<p>New " . mark( 1, 'add', 'text', 1 ) . "</p>\n<!-- /wp:paragraph -->",
	'notes'     => array( note( 1, 'Ann', array( 'payload' => text_payload( 'add', 1, 'text' ) ) ) ),
	'footnotes' => array( array( 'id' => 'new', 'content' => 'New footnote' ) ),
	'file'      => $file,
);
$private = wp_upload_dir()['basedir'] . '/docx-review-private';
$user    = wp_insert_user( array( 'user_login' => 'contributor' . wp_rand(), 'user_pass' => wp_generate_password(), 'role' => 'contributor' ) );

/** Everything an import could touch. */
$state = static function ( $post_id ) use ( $private ) {
	global $wpdb;
	return array(
		'post'      => $wpdb->get_row( $wpdb->prepare( "SELECT post_content, post_title, post_status, post_name, post_date, post_modified FROM $wpdb->posts WHERE ID = %d", $post_id ), ARRAY_A ),
		'meta'      => $wpdb->get_results( $wpdb->prepare( "SELECT meta_key, meta_value FROM $wpdb->postmeta WHERE post_id = %d AND meta_key <> '_edit_lock' ORDER BY meta_key, meta_value", $post_id ), ARRAY_A ),
		'notes'     => $wpdb->get_results( $wpdb->prepare( "SELECT comment_ID, comment_content, comment_approved FROM $wpdb->comments WHERE comment_post_ID = %d ORDER BY comment_ID", $post_id ), ARRAY_A ),
		'notemeta'  => $wpdb->get_results( $wpdb->prepare( "SELECT comment_id, meta_key, meta_value FROM $wpdb->commentmeta WHERE comment_id IN ( SELECT comment_ID FROM $wpdb->comments WHERE comment_post_ID = %d ) ORDER BY comment_id, meta_key, meta_value", $post_id ), ARRAY_A ),
		'posts'     => (int) $wpdb->get_var( "SELECT COUNT(*) FROM $wpdb->posts" ),
		'files'     => count( glob( $private . '/*.docx' ) ),
		'unclosed'  => (int) $wpdb->get_var( "SELECT COUNT(*) FROM $wpdb->options WHERE option_name LIKE 'docx\\_review\\_import\\_%'" ),
	);
};
/** A post with content, a footnote and an open suggestion from an earlier import. */
$existing = static function () use ( $body ) {
	$made = send( 'POST', '/docx-review/v1/import', $body )[1];
	return $made['post'];
};
$again = static function ( $post_id ) use ( $body ) {
	return array( 'post' => $post_id, 'title' => 'Other', 'content' => str_replace( 'New', 'Other', $body['content'] ), 'footnotes' => array( array( 'id' => 'other', 'content' => 'Other' ) ) ) + $body;
};
$run = static function ( $hook, $callback, $request, $priority = 10, $count = 5 ) {
	add_filter( $hook, $callback, $priority, $count );
	try {
		$status = send( 'POST', '/docx-review/v1/import', $request )[0];
	} catch ( Throwable $error ) {
		$status = $error->getMessage();
	}
	remove_filter( $hook, $callback, $priority );
	return $status;
};

// ---- Finding 3: a failed import leaves the post as it was.
act_as( 'admin' );
$post_id = $existing();
$before  = $state( $post_id );
$throw   = static function ( $value ) {
	if ( is_string( $value ) && false !== strpos( $value, 'Other' ) ) {
		throw new RuntimeException( 'stop' );
	}
	return $value;
};
check( '3: a hook throws before the content is written', 'stop', $run( 'content_save_pre', $throw, $again( $post_id ) ) );
check( '3: and the post is as it was', $before, $state( $post_id ) );
$throw_after = static function ( $saved ) use ( $post_id ) {
	if ( $saved === $post_id ) {
		throw new RuntimeException( 'stop' );
	}
};
check( '3: a hook throws after the content is written', 'stop', $run( 'save_post', $throw_after, $again( $post_id ), 99 ) );
check( '3: and the post is as it was, notes included', $before, $state( $post_id ) );
check( '3: an error of WordPress', 400, $run( 'wp_insert_post_empty_content', '__return_true', $again( $post_id ) ) >= 400 ? 400 : 0 );
check( '3: and the post is as it was, once more', $before, $state( $post_id ) );
$late = static function ( $check, $id, $key ) {
	if ( '_docx_review_report' === $key ) {
		throw new RuntimeException( 'stop' );
	}
	return $check;
};
$run( 'update_post_metadata', $late, $again( $post_id ) );
$after = $state( $post_id );
check( '3: a failure after the import is complete keeps content and notes', true, false !== strpos( Docx_Review_Exporter::editor_content( $post_id ), 'data-suggestion-id' ) && count( $after['notes'] ) === count( $before['notes'] ) + 1 );
check( '3: and its original', 1, count( array_filter( $after['meta'], static function ( $meta ) { return '_docx_review_source' === $meta['meta_key']; } ) ) );

// In a process of its own, which ends early.
$die = static function ( $code, $request ) {
	$input = tempnam( sys_get_temp_dir(), 'docx' );
	file_put_contents( $input, wp_json_encode( $request ) );
	$script = 'require getcwd() . "/wp-load.php"; wp_set_current_user( 1 ); ini_set( "display_errors", "0" ); ini_set( "error_log", "/dev/null" ); add_filter( "wp_fatal_error_handler_enabled", "__return_false" );' . $code
		. '$r = new WP_REST_Request( "POST", "/docx-review/v1/import" ); $r->set_header( "content-type", "application/json" ); $r->set_body( file_get_contents( ' . var_export( $input, true ) . ' ) ); rest_do_request( $r ); echo "finished";';
	$output = (string) shell_exec( 'HTTP_HOST=localhost ' . escapeshellarg( PHP_BINARY ) . ' -r ' . escapeshellarg( '$_SERVER["HTTP_HOST"] = "localhost";' . $script ) . ' 2>/dev/null' );
	unlink( $input );
	wp_cache_flush();
	return false === strpos( $output, 'finished' );
};
$post_id = $existing();
$before  = $state( $post_id );
check( '3: the memory limit ends PHP', true, $die( 'add_action( "save_post", function ( $id ) { ini_set( "memory_limit", (string) ( memory_get_usage( true ) + 8388608 ) ); $x = array(); while ( true ) { $x[] = str_repeat( "x", 100000 ); } } );', $again( $post_id ) ) );
check( '3: and the post is as it was', $before, $state( $post_id ) );
check( '3: the time limit ends PHP', true, $die( 'add_action( "save_post", function ( $id ) { set_time_limit( 1 ); while ( true ) { hash( "sha256", "x" ); } } );', $again( $post_id ) ) );
check( '3: and the post is as it was', $before, $state( $post_id ) );

$kill = 'add_filter( "wp_insert_post_data", function ( $data ) { if ( false !== strpos( $data["post_content"], "Other" ) ) { posix_kill( getmypid(), 9 ); } return $data; } );';
check( '3: PHP is killed', true, $die( $kill, $again( $post_id ) ) );
$old = static function () {
	global $wpdb;
	foreach ( $wpdb->get_results( "SELECT option_name, option_value FROM $wpdb->options WHERE option_name LIKE 'docx\\_review\\_import\\_%'" ) as $option ) {
		$data            = json_decode( $option->option_value, true );
		$data['started'] = time() - DAY_IN_SECONDS;
		$wpdb->update( $wpdb->options, array( 'option_value' => wp_json_encode( $data ) ), array( 'option_name' => $option->option_name ) );
	}
	wp_cache_flush();
	do_action( 'docx_review_sweep' );
};
check( '3: opening a post looks for such imports', array( 10, 10 ), array( has_action( 'load-post.php', array( 'Docx_Review_Journal', 'sweep' ) ), has_action( 'load-site-editor.php', array( 'Docx_Review_Journal', 'sweep' ) ) ) );
Docx_Review_Journal::sweep();
check( '3: opening the post puts it back at once', $before, $state( $post_id ) );

$die( $kill, $again( $post_id ) );
send( 'POST', '/docx-review/v1/import', $body );
check( '3: so does the next import', $before['post'], $state( $post_id )['post'] );
check( '3: with nothing left to undo', 0, $state( $post_id )['unclosed'] );

// One that runs in another process is left alone, and finishes.
$input = tempnam( sys_get_temp_dir(), 'docx' );
file_put_contents( $input, wp_json_encode( $again( $post_id ) ) );
$slow = proc_open(
	array( PHP_BINARY, '-r', '$_SERVER["HTTP_HOST"] = "localhost"; require getcwd() . "/wp-load.php"; wp_set_current_user( 1 ); $wait = function ( $value ) { static $done; if ( ! $done ) { $done = true; echo "waiting\n"; fgets( STDIN ); } return $value; }; add_filter( "content_save_pre", $wait ); $r = new WP_REST_Request( "POST", "/docx-review/v1/import" ); $r->set_header( "content-type", "application/json" ); $r->set_body( file_get_contents( ' . var_export( $input, true ) . ' ) ); echo rest_do_request( $r )->get_status();' ),
	array( array( 'pipe', 'r' ), array( 'pipe', 'w' ), array( 'file', '/dev/null', 'w' ) ),
	$pipes
);
fgets( $pipes[1] );
wp_cache_flush();
Docx_Review_Journal::sweep();
check( '3: an import that still runs is left alone', 1, $state( $post_id )['unclosed'] );
fwrite( $pipes[0], "go\n" );
check( '3: and finishes', '200', substr( stream_get_contents( $pipes[1] ), -3 ) );
proc_close( $slow );
unlink( $input );
wp_cache_flush();

// Without locks in the database, only the time tells.
$post_id = $existing();
$before  = $state( $post_id );
$die( $kill, $again( $post_id ) );
$wpdb->query( "UPDATE $wpdb->options SET option_value = REPLACE( option_value, '\"locked\":true', '\"locked\":false' ) WHERE option_name LIKE 'docx\\_review\\_import\\_%'" );
wp_cache_flush();
Docx_Review_Journal::sweep();
check( '3: without a lock it may still run', 1, $state( $post_id )['unclosed'] );
$old();
check( '3: until an hour later', $before, $state( $post_id ) );

$die( $kill, $again( $post_id ) );
wp_update_post( array( 'ID' => $post_id, 'post_content' => 'Written by a person since' ) );
$old();
check( '3: but not over newer work', 'Written by a person since', get_post( $post_id )->post_content );
check( '3: and only the notes of the import go', array_column( $before['notes'], 'comment_ID' ), array_column( $state( $post_id )['notes'], 'comment_ID' ) );
$die( $kill, array( 'post' => 0 ) + $again( 0 ) );
$count = $state( 0 );
$old();
check( '3: a new post that was not finished is removed', $count['posts'] - 1, $state( 0 )['posts'] );

// ---- Finding 4: limits on what a small file can unpack to.
act_as( 'author' );
$png   = base64_decode( 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' );
$bomb  = static function ( $size, $count, $is_sent = false ) use ( $png, $body ) {
	$parts = array();
	$media = array();
	for ( $i = 0; $i < $count; $i++ ) {
		$parts[ "word/media/i$i.png" ] = $png . str_repeat( "\0", $size );
		$media[]                       = array( 'part' => "word/media/i$i.png" ) + ( $is_sent ? array( 'data' => base64_encode( $parts[ "word/media/i$i.png" ] ) ) : array() );
	}
	$made = send( 'POST', '/docx-review/v1/import', array( 'media' => $media, 'file' => array( 'name' => 'b.docx', 'data' => base64_encode( docx( $is_sent ? array() : $parts ) ) ) ) + $body )[1];
	$sum  = 0;
	foreach ( get_children( array( 'post_parent' => $made['post'], 'post_type' => 'attachment' ) ) as $item ) {
		$sum += filesize( get_attached_file( $item->ID ) );
	}
	return array( $sum, array_column( $made['report']['losses'], 'count', 'code' ) );
};
list( $sum, $codes ) = $bomb( 15 * MB_IN_BYTES, 5 );
check( '4: a small file adds at most about 20 MB', true, $sum > 0 && $sum <= 21 * MB_IN_BYTES );
check( '4: and the report says what is missing', 4, isset( $codes['image-limit'] ) ? $codes['image-limit'] : 0 );
list( $sum, $codes ) = $bomb( 15 * MB_IN_BYTES, 3, true );
check( '4: the same for images sent on their own', true, $sum > 0 && $sum <= 21 * MB_IN_BYTES );
list( $sum, $codes ) = $bomb( 100, 60 );
check( '4: many normal images are all added', array( 60 * ( 100 + strlen( $png ) ), false ), array( $sum, isset( $codes['image-limit'] ) ) );

// ---- Finding 5: storing the original needs upload_files.
wp_set_current_user( $user );
$files = count( glob( $private . '/*.docx' ) );
list( $status, $made ) = send( 'POST', '/docx-review/v1/import', array( 'losses' => array( array( 'severity' => 'preserved', 'code' => 'page-header', 'message' => 'Header', 'count' => 1 ) ) ) + $body );
check( '5: a contributor can import', 201, $status );
check( '5: but not store files', $files, count( glob( $private . '/*.docx' ) ) );
check( '5: which the report says', true, in_array( 'original-not-kept', array_column( $made['report']['losses'], 'code' ), true ) );
check( '5: and nothing counts as kept', array( 'lost' ), array_values( array_unique( array_column( $made['report']['losses'], 'severity' ) ) ) );
check( '5: an export has no original', null, send( 'GET', "/docx-review/v1/export-data/{$made['post']}" )[1]['file'] );

// ---- Finding 6: only images reach the media library.
act_as( 'admin' );
$parts = array( 'word/media/image1.pdf' => "%PDF-1.4\n%secret\n", 'word/media/image2.png' => "%PDF-1.4\n%secret\n", 'word/media/a.txt' => 'secret', 'word/media/b.docx' => docx(), 'word/media/photo.dat' => $png );
$made  = send( 'POST', '/docx-review/v1/import', array( 'media' => array_map( static function ( $part ) { return array( 'part' => $part ); }, array_keys( $parts ) ), 'file' => array( 'name' => 'c.docx', 'data' => base64_encode( docx( $parts ) ) ) ) + $body )[1];
check( '6: only the image is added', array( 'image/png' ), array_values( wp_list_pluck( get_children( array( 'post_parent' => $made['post'], 'post_type' => 'attachment' ) ), 'post_mime_type' ) ) );
check( '6: the report counts the others', 4, array_sum( array_column( array_filter( $made['report']['losses'], static function ( $loss ) { return 'image' === $loss['code']; } ), 'count' ) ) );

// ---- Pictures for an export: only from the media library, in any size.
$photo = imagecreatetruecolor( 700, 500 );
$path  = wp_tempnam( 'photo' );
imagejpeg( $photo, $path );
$photo_id = media_handle_sideload( array( 'name' => 'docx-review-photo.jpg', 'tmp_name' => $path ), $made['post'] );
$ask      = static function ( $url ) use ( $made ) {
	return send( 'GET', "/docx-review/v1/picture/{$made['post']}", array( 'url' => $url ) );
};
$url      = wp_get_attachment_url( $photo_id );
$sized    = wp_get_attachment_image_src( $photo_id, 'medium' )[0];
check( 'picture: full size', base64_encode( file_get_contents( get_attached_file( $photo_id ) ) ), $ask( $url )[1]['data'] );
check( 'picture: a smaller size', array( true, 200 ), array( $sized !== $url, $ask( $sized )[0] ) );
check( 'picture: a size that was never made', 404, $ask( str_replace( '.jpg', '-9x9.jpg', $url ) )[0] );
check( 'picture: another site', 404, $ask( 'https://example.com/a.png' )[0] );
check( 'picture: a file of the server', 404, $ask( wp_upload_dir()['baseurl'] . '/../../wp-config.php' )[0] );
check( 'picture: an original', 404, $ask( wp_upload_dir()['baseurl'] . '/docx-review-private/' . Docx_Review_Storage::source( $made['post'] )['file'] )[0] );
act_as( 'author' );
check( "picture: not through another author's post", 403, $ask( $url )[0] );
act_as( 'admin' );

// ---- Names that nobody checked, and replies marked resolved.
$made = send( 'POST', '/docx-review/v1/import', array( 'content' => 'x', 'notes' => array( note( 1, 'Jane Editor', array( 'kind' => 'comment', 'text' => 'a' ) ), note( 2, 'Ann', array( 'kind' => 'comment', 'parent' => 1, 'text' => 'b', 'resolved' => true ) ), note( 3, 'Ann', array( 'kind' => 'comment', 'parent' => 1, 'text' => 'c' ) ) ) ) + $body )[1];
$seen = send( 'GET', '/wp/v2/comments/' . $made['notes'][1], array( 'context' => 'edit' ) )[1];
check( 'a note has the plain name, and says that it is imported', array( 'Jane Editor', true ), array( $seen['author_name'], $seen['docx_review_imported'] ) );
$typed = wp_insert_comment( array( 'comment_post_ID' => $made['post'], 'comment_type' => 'note', 'comment_content' => 'x', 'comment_author' => 'Jane Editor', 'user_id' => 1 ) );
check( 'a note of a user does not', false, isset( send( 'GET', "/wp/v2/comments/$typed", array( 'context' => 'edit' ) )[1]['docx_review_imported'] ) );
$named = send( 'POST', '/docx-review/v1/import', array( 'content' => 'x', 'notes' => array( note( 1, 'A & B <a@example.org>', array( 'kind' => 'comment', 'text' => 'a' ) ) ) ) + $body )[1];
check( 'a name with an address in it', 'A & B ‹a@example.org›', send( 'GET', '/wp/v2/comments/' . $named['notes'][1], array( 'context' => 'edit' ) )[1]['author_name'] );
check( 'and in an export', 'A & B <a@example.org>', send( 'GET', "/docx-review/v1/export-data/{$named['post']}" )[1]['notes'][0]['author'] );
$notes = array_column( send( 'GET', "/docx-review/v1/export-data/{$made['post']}" )[1]['notes'], null, 'id' );
check( 'and the same name in an export', 'Jane Editor', $notes[ $made['notes'][1] ]['author'] );
check( 'a resolved reply stays resolved in an export', array( false, true, false ), array_map( static function ( $id ) use ( $notes, $made ) { return ! empty( $notes[ $made['notes'][ $id ] ]['resolved'] ); }, array( 1, 2, 3 ) ) );

// ---- Finding 9: the Site Health check makes a real request.
if ( class_exists( 'Docx_Review_Site_Health' ) ) {
	$answer = static function ( $body, $code ) {
		return static function ( $pre, $args, $url ) use ( $body, $code ) {
			$path = str_replace( wp_upload_dir()['baseurl'], wp_upload_dir()['basedir'], $url );
			return array( 'headers' => array(), 'cookies' => array(), 'filename' => null, 'response' => array( 'code' => $code, 'message' => '' ), 'body' => null === $body ? file_get_contents( $path ) : $body );
		};
	};
	$health = static function ( $callback ) {
		add_filter( 'pre_http_request', $callback, 10, 3 );
		$result = Docx_Review_Site_Health::test();
		remove_filter( 'pre_http_request', $callback, 10 );
		return $result['status'];
	};
	check( '9: a server that gives out the file', 'critical', $health( $answer( null, 200 ) ) );
	check( '9: a server that refuses', 'good', $health( $answer( 'Forbidden', 403 ) ) );
	check( '9: a server that shows a page instead', 'good', $health( $answer( 'Not found', 200 ) ) );
	check( '9: no answer', 'recommended', $health( static function () { return new WP_Error( 'http', 'no' ); } ) );
	check( '9: this server, for real', 'critical', Docx_Review_Site_Health::test()['status'] );
	$outside = static function () {
		return sys_get_temp_dir() . '/docx-review-outside';
	};
	add_filter( 'docx_review_storage_dir', $outside );
	check( '9: a folder outside the web root', 'good', Docx_Review_Site_Health::test()['status'] );
	Docx_Review_Storage::delete_all();
	check( '8: an own folder is removed when only our files are in it', false, is_dir( $outside() ) );
	remove_filter( 'docx_review_storage_dir', $outside );
	check( '9: no probe is left', array(), glob( $private . '/probe-*' ) );
	check( '9: the readme has the same rule', true, false !== strpos( file_get_contents( dirname( __DIR__, 2 ) . '/readme.txt' ), Docx_Review_Site_Health::nginx_rule() ) );
} else {
	check( '9: there is a Site Health check', true, false );
}

// ---- Finding 8: removing the original of a post, and everything on uninstall.
$post_id = $existing();
$path    = $private . '/' . Docx_Review_Storage::source( $post_id )['file'];
act_as( 'author' );
check( "8: another author's original cannot be removed", 403, send( 'DELETE', "/docx-review/v1/original/$post_id" )[0] );
act_as( 'admin' );
check( '8: the original can be removed', 200, send( 'DELETE', "/docx-review/v1/original/$post_id" )[0] );
check( '8: its file is gone', false, file_exists( $path ) );
check( '8: the post is not', true, false !== strpos( Docx_Review_Exporter::editor_content( $post_id ), 'data-suggestion-id' ) );
check( '8: the report knows', false, send( 'GET', "/docx-review/v1/report/$post_id" )[1]['hasSource'] );

require_once ABSPATH . 'wp-admin/includes/user.php';
wp_delete_user( $user );
