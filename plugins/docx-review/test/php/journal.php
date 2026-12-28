<?php
/**
 * PHP tests that undoing an import never undoes the work of a person. Run like
 * run.php.
 *
 * @package docx-review
 */

require __DIR__ . '/lib.php';

global $wpdb;
act_as( 'admin' );
kses_remove_filters();
$private = wp_upload_dir()['basedir'] . '/docx-review-private';
$words   = static function ( $text ) {
	return "<!-- wp:paragraph -->\n<p>$text</p>\n<!-- /wp:paragraph -->";
};
$body    = static function ( $post_id, $text = 'KILLME' ) {
	return array(
		'post'      => $post_id,
		'title'     => 'From Word',
		'content'   => "<!-- wp:paragraph -->\n<p>$text " . mark( 1, 'add', 'text', 1 ) . "</p>\n<!-- /wp:paragraph -->",
		'notes'     => array( note( 1, 'Ann', array( 'payload' => text_payload( 'add', 1, 'text' ) ) ) ),
		'footnotes' => array( array( 'id' => 'new', 'content' => 'New' ) ),
		'file'      => array( 'name' => 'a.docx', 'data' => base64_encode( docx() ) ),
	);
};
/** Runs an import in a process of its own, with `$code` before it. */
$elsewhere = static function ( $code, $request ) {
	$input = tempnam( sys_get_temp_dir(), 'docx' );
	file_put_contents( $input, wp_json_encode( $request ) );
	$script = '$_SERVER["HTTP_HOST"] = "localhost"; require getcwd() . "/wp-load.php"; wp_set_current_user( 1 ); kses_remove_filters(); ' . $code . ' $r = new WP_REST_Request( "POST", "/docx-review/v1/import" ); $r->set_header( "content-type", "application/json" ); $r->set_body( file_get_contents( ' . var_export( $input, true ) . ' ) ); echo rest_do_request( $r )->get_status();';
	$output = (string) shell_exec( escapeshellarg( PHP_BINARY ) . ' -r ' . escapeshellarg( $script ) . ' 2>/dev/null' );
	unlink( $input );
	wp_cache_flush();
	return $output;
};
$kill_before = 'add_filter( "wp_insert_post_data", function ( $d ) { if ( false !== strpos( $d["post_content"], "KILLME" ) ) { posix_kill( getmypid(), 9 ); } return $d; }, 5 );';
$kill_after  = 'add_action( "save_post", function ( $id, $post ) { if ( false !== strpos( $post->post_content, "KILLME" ) ) { posix_kill( getmypid(), 9 ); } }, 99, 2 );';
/** A save by a colleague, in another process. */
$colleague = static function ( $post_id, $params ) {
	$script = '$_SERVER["HTTP_HOST"] = "localhost"; require getcwd() . "/wp-load.php"; wp_set_current_user( 1 ); kses_remove_filters(); $r = new WP_REST_Request( "POST", "/wp/v2/posts/' . $post_id . '" ); foreach ( json_decode( ' . var_export( wp_json_encode( $params ), true ) . ', true ) as $k => $v ) { $r->set_param( $k, $v ); } echo rest_do_request( $r )->get_status();';
	$status = shell_exec( escapeshellarg( PHP_BINARY ) . ' -r ' . escapeshellarg( $script ) . ' 2>/dev/null' );
	wp_cache_flush();
	return $status;
};
$draft = static function ( $fields = array() ) use ( $words ) {
	global $docx_review_posts;
	$id = wp_insert_post( wp_slash( $fields + array( 'post_title' => 'Old title', 'post_content' => $words( 'old' ), 'post_status' => 'draft' ) ) );
	$wpdb = $GLOBALS['wpdb'];
	// Last saved a while ago, like the posts of real life.
	$wpdb->update( $wpdb->posts, array( 'post_modified' => '2026-01-02 03:04:05', 'post_modified_gmt' => '2026-01-02 03:04:05' ), array( 'ID' => $id ) );
	clean_post_cache( $id );
	$docx_review_posts[] = $id;
	return $id;
};
/** All that a person can see, straight from the database. */
$now = static function ( $post_id ) {
	global $wpdb;
	wp_cache_flush();
	return array(
		'post'      => $wpdb->get_row( $wpdb->prepare( "SELECT post_content, post_title, post_status, post_name, post_date, post_modified FROM $wpdb->posts WHERE ID = %d", $post_id ), ARRAY_A ),
		'footnotes' => get_post_meta( $post_id, 'footnotes', false ),
		'notes'     => $wpdb->get_results( $wpdb->prepare( "SELECT comment_ID, comment_approved, comment_content FROM $wpdb->comments WHERE comment_post_ID = %d ORDER BY comment_ID", $post_id ), ARRAY_A ),
		'revisions' => array_map( 'intval', $wpdb->get_col( $wpdb->prepare( "SELECT ID FROM $wpdb->posts WHERE post_parent = %d AND post_type = 'revision' ORDER BY ID", $post_id ) ) ),
	);
};
$open = static function () {
	global $wpdb;
	return (int) $wpdb->get_var( "SELECT COUNT(*) FROM $wpdb->options WHERE option_name LIKE 'docx\\_review\\_import\\_%'" );
};
$during = static function ( $hook, $callback, $request, $priority = 10, $count = 5 ) {
	add_filter( $hook, $callback, $priority, $count );
	try {
		$answer = send( 'POST', '/docx-review/v1/import', $request );
	} catch ( Throwable $error ) {
		$answer = array( 0, array( 'message' => $error->getMessage() ) );
	}
	remove_filter( $hook, $callback, $priority );
	wp_cache_flush();
	return $answer;
};
Docx_Review_Journal::sweep();

// ---- A: an import that was killed, and work on the post after it.
$footnotes = wp_json_encode( array( array( 'id' => 'old', 'content' => 'Old' ) ) );
$post_id   = $draft();
update_post_meta( $post_id, 'footnotes', $footnotes );
$before = $now( $post_id );
$elsewhere( $kill_before, $body( $post_id ) );
check( 'A: PHP was killed', 1, $open() );
check( 'A: a person publishes the post with another title', '200', $colleague( $post_id, array( 'status' => 'publish', 'title' => 'FINAL', 'content' => $words( 'old' ) ) ) );
$person = wp_insert_comment( array( 'comment_post_ID' => $post_id, 'comment_type' => 'note', 'comment_content' => 'mine', 'comment_approved' => '0', 'user_id' => 1 ) );
$saved  = $now( $post_id );
Docx_Review_Journal::sweep();
$after = $now( $post_id );
check( 'A: it stays published, with title, address and dates', $saved['post'], $after['post'] );
check( 'A: the note of the import is gone, that of the person is not', array( (string) $person ), array_column( $after['notes'], 'comment_ID' ) );
check( 'A: the footnotes the import wrote are taken back', array( $footnotes ), $after['footnotes'] );
check( 'A: no revision of the person is gone', array(), array_diff( $saved['revisions'], $after['revisions'] ) );
check( 'A: nothing is open', 0, $open() );

$post_id = $draft();
$elsewhere( $kill_before, $body( $post_id ) );
$colleague( $post_id, array( 'title' => 'Renamed' ) );
update_post_meta( $post_id, 'footnotes', wp_slash( '[{"id":"mine","content":"Mine"}]' ) );
$saved = $now( $post_id );
Docx_Review_Journal::sweep();
$after = $now( $post_id );
check( 'A: a new title stays', $saved['post'], $after['post'] );
check( 'A: so do footnotes someone wrote since', array( '[{"id":"mine","content":"Mine"}]' ), $after['footnotes'] );

$post_id = $draft( array( 'post_status' => 'auto-draft', 'post_title' => 'Auto Draft', 'post_content' => '' ) );
$elsewhere( $kill_before, $body( $post_id ) );
$colleague( $post_id, array( 'status' => 'publish', 'title' => 'Mine', 'content' => '' ) );
Docx_Review_Journal::sweep();
check( 'A: a post published without text stays published', array( 'publish', 'Mine' ), array( get_post( $post_id )->post_status, get_post( $post_id )->post_title ) );

$post_id = $draft();
$elsewhere( $kill_before, $body( $post_id ) );
wp_trash_post( $post_id );
Docx_Review_Journal::sweep();
check( 'A: a post in the trash stays there', 'trash', get_post( $post_id )->post_status );

// Killed when the content was already there.
$post_id = $draft();
$elsewhere( $kill_after, $body( $post_id ) );
$written = $now( $post_id );
check( 'A: killed after the content was written', array( true, 1 ), array( false !== strpos( $written['post']['post_content'], 'KILLME' ), $open() ) );
Docx_Review_Journal::sweep();
$after = $now( $post_id );
check( 'A: then all of the import stays', $written, $after );
check( 'A: with its original', true, is_string( Docx_Review_Storage::read( $post_id ) ) );
$post_id = $draft();
$elsewhere( $kill_after, $body( $post_id ) );
$colleague( $post_id, array( 'status' => 'publish' ) );
$written = $now( $post_id );
Docx_Review_Journal::sweep();
check( 'A: also when someone published it since', $written, $now( $post_id ) );

// A new post.
$new_id = static function () {
	global $wpdb, $docx_review_posts;
	$id                  = (int) $wpdb->get_var( "SELECT p.ID FROM $wpdb->posts p JOIN $wpdb->postmeta m ON m.post_id = p.ID WHERE m.meta_key = '_docx_review_import' AND p.post_type = 'post' ORDER BY p.ID DESC LIMIT 1" );
	$docx_review_posts[] = $id;
	return $id;
};
$elsewhere( $kill_before, $body( 0 ) );
$post_id = $new_id();
Docx_Review_Journal::sweep();
check( 'A: an unfinished new post is removed', array( true, null ), array( $post_id > 0, get_post( $post_id ) ) );
$elsewhere( $kill_before, $body( 0 ) );
$post_id = $new_id();
$colleague( $post_id, array( 'title' => 'I will write here', 'content' => '' ) );
Docx_Review_Journal::sweep();
check( 'A: but not when someone saved it, even without text', 'I will write here', get_the_title( $post_id ) );
$elsewhere( $kill_before, $body( 0 ) );
$post_id = $new_id();
_wp_put_post_revision( array( 'ID' => $post_id, 'post_content' => $words( 'autosave of someone' ), 'post_title' => 'x', 'post_excerpt' => '' ), true );
Docx_Review_Journal::sweep();
check( 'A: nor when it has an autosave', true, (bool) get_post( $post_id ) && 1 === count( $now( $post_id )['revisions'] ) || false !== strpos( implode( '', wp_list_pluck( wp_get_post_revisions( $post_id, array( 'check_enabled' => false ) ), 'post_content' ) ), 'autosave of someone' ) );

// An image of the import that someone already uses.
$photo = imagecreatetruecolor( 60, 40 );
ob_start();
imagepng( $photo );
$png     = ob_get_clean();
$post_id = $draft();
$elsewhere( $kill_before, array( 'media' => array( array( 'part' => 'word/media/usedpicture.png' ), array( 'part' => 'word/media/unusedpicture.png' ) ), 'file' => array( 'name' => 'a.docx', 'data' => base64_encode( docx( array( 'word/media/usedpicture.png' => $png, 'word/media/unusedpicture.png' => $png ) ) ) ) ) + $body( $post_id ) );
$images = array();
foreach ( get_children( array( 'post_parent' => $post_id, 'post_type' => 'attachment' ) ) as $image ) {
	$images[ false !== strpos( get_attached_file( $image->ID ), 'unused' ) ? 'unused' : 'used' ] = $image->ID;
}
$other = $draft( array( 'post_content' => '<!-- wp:image --><figure class="wp-block-image"><img src="' . wp_get_attachment_url( $images['used'] ) . '" alt=""/></figure><!-- /wp:image -->' ) );
Docx_Review_Journal::sweep();
check( 'A: an image someone put into a post stays, the other goes', array( true, false ), array( (bool) get_post( $images['used'] ), (bool) get_post( $images['unused'] ) ) );
wp_delete_attachment( $images['used'], true );

// ---- B: someone saves the post while an import runs.
$post_id = $draft();
$once    = true;
$answer  = $during(
	'content_save_pre',
	static function ( $content ) use ( &$once, $colleague, $post_id, $words ) {
		if ( $once && false !== strpos( $content, 'KILLME' ) ) {
			$once = false;
			$colleague( $post_id, array( 'content' => $words( 'typed by a colleague' ), 'status' => 'publish' ) );
			throw new RuntimeException( 'stop' );
		}
		return $content;
	},
	$body( $post_id )
);
$after = $now( $post_id );
check( 'B: a failed import keeps what a colleague saved', array( $words( 'typed by a colleague' ), 'publish' ), array( $after['post']['post_content'], $after['post']['post_status'] ) );
check( 'B: and says so', array( 409, 'docx_review_post_changed' ), array( $answer[0], isset( $answer[1]['code'] ) ? $answer[1]['code'] : $answer[1] ) );
check( 'B: nothing of the import is left', array( array(), array(), 0 ), array( $after['notes'], $after['footnotes'], $open() ) );

$post_id = $draft();
$once    = true;
$answer  = $during(
	'content_save_pre',
	static function ( $content ) use ( &$once, $colleague, $post_id, $words ) {
		if ( $once && false !== strpos( $content, 'KILLME' ) ) {
			$once = false;
			$colleague( $post_id, array( 'content' => $words( 'typed by a colleague' ) ) );
		}
		return $content;
	},
	$body( $post_id )
);
check( 'B: an import that would succeed does not write over it either', array( 409, $words( 'typed by a colleague' ) ), array( $answer[0], $now( $post_id )['post']['post_content'] ) );

$post_id = $draft();
$answer  = $during(
	'save_post',
	static function ( $id, $post ) use ( $colleague, $post_id, $words ) {
		if ( $id === $post_id && false !== strpos( $post->post_content, 'KILLME' ) ) {
			$colleague( $post_id, array( 'content' => $words( 'after the import' ) ) );
			throw new RuntimeException( 'stop' );
		}
	},
	$body( $post_id ),
	99,
	2
);
check( 'B: a save right after the content of the import stays', array( 409, $words( 'after the import' ) ), array( $answer[0], $now( $post_id )['post']['post_content'] ) );

$post_id = $draft();
$answer  = $during(
	'save_post',
	static function ( $id, $post ) use ( $colleague, $post_id ) {
		if ( $id === $post_id && false !== strpos( $post->post_content, 'KILLME' ) ) {
			$colleague( $post_id, array( 'title' => 'Renamed' ) );
			throw new RuntimeException( 'stop' );
		}
	},
	$body( $post_id ),
	99,
	2
);
$after = $now( $post_id );
check( 'B: also one that only has a new title', array( 'Renamed', true, 1 ), array( $after['post']['post_title'], false !== strpos( $after['post']['post_content'], 'KILLME' ), count( $after['notes'] ) ) );

// Old revisions, and a decision on a note, while an import fails.
add_filter( 'wp_revisions_to_keep', $keep = static function () { return 2; } );
$post_id = $draft();
foreach ( array( 'one', 'two', 'three' ) as $text ) {
	wp_update_post( array( 'ID' => $post_id, 'post_content' => $words( $text ) ) );
}
$before = $now( $post_id );
$fail   = static function ( $id, $post ) use ( $post_id ) {
	if ( $id === $post_id && false !== strpos( $post->post_content, 'KILLME' ) ) {
		throw new RuntimeException( 'stop' );
	}
};
$during( 'save_post', $fail, $body( $post_id ), 99, 2 );
$during( 'wp_after_insert_post', $fail, $body( $post_id ), 99, 2 );
check( 'B: old revisions stay when an import fails', $before, $now( $post_id ) );
remove_filter( 'wp_revisions_to_keep', $keep );

$made    = send( 'POST', '/docx-review/v1/import', array( 'content' => str_replace( '</p>', mark( 2, 'add', 'more', 1 ) . '</p>', $body( 0, 'first' )['content'] ), 'notes' => array( note( 1, 'Ann', array( 'payload' => text_payload( 'add', 1, 'text' ) ) ), note( 2, 'Bob', array( 'payload' => text_payload( 'add', 2, 'more' ) ) ) ) ) + $body( 0 ) )[1];
$post_id = $made['post'];
$status  = static function ( $id ) {
	global $wpdb;
	return $wpdb->get_var( $wpdb->prepare( "SELECT meta_value FROM $wpdb->commentmeta WHERE comment_id = %d AND meta_key = '_wp_suggestion_status'", $id ) );
};
$seen    = '';
$during(
	'wp_after_insert_post',
	static function ( $id, $post ) use ( $post_id, $made, $status, &$seen ) {
		global $wpdb;
		if ( $id === $post_id && false !== strpos( $post->post_content, 'KILLME' ) ) {
			$seen = $status( $made['notes'][1] );
			// Decided in another process.
			$wpdb->update( $wpdb->commentmeta, array( 'meta_value' => 'rejected' ), array( 'comment_id' => $made['notes'][2], 'meta_key' => '_wp_suggestion_status' ) );
			throw new RuntimeException( 'stop' );
		}
	},
	$body( $post_id ),
	99,
	2
);
check( 'B: a note the import closed is open again, one that was decided stays so', array( 'outdated', 'pending', 'rejected' ), array( $seen, $status( $made['notes'][1] ), $status( $made['notes'][2] ) ) );

// A second import into the same post.
$post_id = $draft();
$second  = null;
$answer  = $during(
	'content_save_pre',
	static function ( $content ) use ( &$second, $elsewhere, $body, $post_id ) {
		if ( null === $second && false !== strpos( $content, 'KILLME' ) ) {
			$second = $elsewhere( '', $body( $post_id, 'second' ) );
		}
		return $content;
	},
	$body( $post_id )
);
check( 'B: a second import into a post is refused while one is open', array( '409', 200 ), array( $second, $answer[0] ) );
check( 'B: and the first one is complete', array( true, 1, 0 ), array( false !== strpos( $now( $post_id )['post']['post_content'], 'KILLME' ), count( $now( $post_id )['notes'] ), $open() ) );

// ---- C: the Site Health screen asks with only the first underscore replaced.
$test = apply_filters( 'site_status_tests', array( 'direct' => array(), 'async' => array() ) )['async'];
$name = array_values( $test )[ count( $test ) - 1 ]['test'];
check( 'C: WordPress reaches the check', true, (bool) has_action( 'wp_ajax_health-check-' . preg_replace( '/_/', '-', $name, 1 ) ) );

// ---- D: a copy of the post shares the original.
$first = send( 'POST', '/docx-review/v1/import', $body( 0 ) )[1]['post'];
$copy  = $draft();
add_post_meta( $copy, '_docx_review_source', wp_slash( get_post_meta( $first, '_docx_review_source', true ) ) );
$file = $private . '/' . Docx_Review_Storage::source( $first )['file'];
send( 'DELETE', "/docx-review/v1/original/$copy" );
check( 'D: removing the original of a copy keeps that of the post', array( true, true, null ), array( file_exists( $file ), is_string( Docx_Review_Storage::read( $first ) ), Docx_Review_Storage::source( $copy ) ) );
add_post_meta( $copy, '_docx_review_source', wp_slash( get_post_meta( $first, '_docx_review_source', true ) ) );
wp_delete_post( $first, true );
check( 'D: so does deleting the post', true, file_exists( $file ) );
send( 'POST', '/docx-review/v1/import', $body( $copy, 'again' ) );
check( 'D: the last one takes the file along', false, file_exists( $file ) );

// ---- H: only the database class of WordPress is trusted with locks.
$post_id = $draft();
$elsewhere( 'class Other_DB extends wpdb {} $o = $wpdb; $wpdb = new Other_DB( DB_USER, DB_PASSWORD, DB_NAME, DB_HOST ); $wpdb->set_prefix( $o->prefix ); wp_set_current_user( 1 ); ' . $kill_before, $body( $post_id ) );
Docx_Review_Journal::sweep();
check( 'H: with another database class, only time tells', 1, $open() );
check( 'H: until then, the post takes no other import', 409, send( 'POST', '/docx-review/v1/import', $body( $post_id ) )[0] );
$wpdb->query( "UPDATE $wpdb->options SET option_value = REPLACE( option_value, '\"started\":', '\"started\":1,\"x\":' ) WHERE option_name LIKE 'docx\\_review\\_import\\_%'" );
wp_cache_flush();
Docx_Review_Journal::sweep();
check( 'H: an hour later it is undone', array( 0, array() ), array( $open(), $now( $post_id )['notes'] ) );
