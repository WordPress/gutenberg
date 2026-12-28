<?php
/**
 * PHP tests, against the local site of tools-local/start.sh:
 *
 *     cd /home/user/wp-run/wordpress && php <plugin>/test/php/run.php
 *
 * Everything they create is deleted again.
 *
 * @package docx-review
 */

require __DIR__ . '/lib.php';

// ---- Authors.
$one = static function () {
	return 7;
};
$ids = Docx_Review_Authors::assign( array( 'Ann', 'Bob', '', 'Ann' ), array(), $one );
check( 'colliding names get different IDs', 3, count( array_unique( $ids ) ) );
check( 'the first keeps its ID', 9000000000007, $ids['Ann'] );
check( 'the second is bumped', 9000000000008, $ids['Bob'] );
$later = Docx_Review_Authors::assign( array( 'Cy', 'Bob' ), $ids, $one );
check( 'a later import keeps earlier IDs', $ids['Bob'], $later['Bob'] );
check( 'and gives a new person a free one', 9000000000010, $later['Cy'] );
$real = Docx_Review_Authors::assign( array( '', 'Unknown author', '12' ) );
check( 'an empty name is a person of its own', 3, count( array_unique( $real ) ) );
check( 'IDs are exact in JavaScript', true, max( $real ) < 2 ** 53 );

// ---- Dates.
check( 'date in UTC', '2021-03-04 05:06:07', Docx_Review_Importer::parse_date( '2021-03-04T05:06:07Z' ) );
check( 'date with an offset', '2021-03-04 03:06:07', Docx_Review_Importer::parse_date( '2021-03-04T05:06:07+02:00' ) );
check( 'date without seconds', '2021-03-04 05:06:00', Docx_Review_Importer::parse_date( '2021-03-04T05:06' ) );
check( 'no date', null, Docx_Review_Importer::parse_date( '' ) );
check( 'impossible date', null, Docx_Review_Importer::parse_date( '2021-02-31T00:00:00Z' ) );
check( 'relative date', null, Docx_Review_Importer::parse_date( 'tomorrow' ) );

// ---- Remapper.
$map  = new Docx_Review_Remapper( array( 1 => 21, 2 => 22, 21 => 23 ), array( 21 => 9000000000100, 22 => 9000000000200, 23 => 9000000000300 ) );
$in   = '<!-- wp:paragraph {"metadata":{"noteId":[1,21],"suggestion":{"type":"pending-insert","commentId":2,"authorId":9000000000001,"nested":[{"type":"x","commentId":21,"authorId":9000000000002}]}}} --><p>' . mark( 1, 'add', '"noteId":1 data-suggestion-id="2"', 9000000000001 ) . '<mark class="wp-note" data-id="2">c</mark></p><!-- /wp:paragraph -->';
$want = '<!-- wp:paragraph {"metadata":{"noteId":[21,23],"suggestion":{"type":"pending-insert","commentId":22,"authorId":9000000000200,"nested":[{"type":"x","commentId":23,"authorId":9000000000300}]}}} --><p>' . mark( 21, 'add', '"noteId":1 data-suggestion-id="2"', 9000000000100 ) . '<mark class="wp-note" data-id="22">c</mark></p><!-- /wp:paragraph -->';
check( 'IDs are swapped in markers, not in text', $want, $map->content( $in ) );
$cell = '<!-- wp:table {"x":"\u003cmark class=\u0022wp-suggestion-add\u0022 data-suggestion-id=\u00221\u0022 data-suggestion-type=\u0022add\u0022 data-author=\u00229000000000001\u0022\u003ea\u003c/mark\u003e"} /-->';
check( 'IDs are swapped in HTML inside delimiter JSON', str_replace( array( '\u00221\u0022', '9000000000001' ), array( '\u002221\u0022', '9000000000100' ), $cell ), $map->content( $cell ) );
check( 'an unknown ID becomes 0', '<mark class="wp-note" data-id="0">c</mark>', $map->content( '<mark class="wp-note" data-id="9">c</mark>' ) );
$empty = '<!-- wp:group {"layout":{},"n":1.0,"t":"a\u002d\u002d\u003e\u0022\u005c","metadata":{"suggestion":{"commentId":1,"authorId":1}}} /-->';
check( 'other attributes keep their bytes', str_replace( '"commentId":1,"authorId":1', '"commentId":21,"authorId":9000000000100', $empty ), $map->content( $empty ) );

// ---- Import.
act_as( 'admin' );
$body = array(
	'title'     => 'Contract \\ "test"',
	'content'   => "<!-- wp:paragraph -->\n<p>Old " . mark( 1, 'del', 'one', 9000000000001 ) . mark( 2, 'add', 'two \\ &amp; three', 9000000000002 ) . ' <mark class="wp-note" data-id="3">end</mark>.</p>' . "\n<!-- /wp:paragraph -->",
	'notes'     => array(
		note( 4, 'Bob', array( 'kind' => 'comment', 'parent' => 3, 'text' => "Reply <b>not bold</b>\nline \\ two", 'date' => '2021-03-05T05:06:07Z' ) ),
		note( 2, 'Zoë "Z" O\'Hara', array( 'payload' => text_payload( 'add', 2, 'two \\ & three' ) ) ),
		note( 1, '', array( 'payload' => text_payload( 'del', 1, 'one' ) ) ),
		note( 3, 'Ann', array( 'kind' => 'comment', 'text' => 'Look here', 'resolved' => true ) ),
	),
	'footnotes' => array( array( 'id' => 'abc', 'content' => 'A \\ "note"' ) ),
	'losses'    => array( array( 'severity' => 'preserved', 'code' => 'page-header', 'message' => 'Header kept', 'count' => 2 ) ),
	'stats'     => array( 'paragraphs' => 1, 'authors' => array( 'Ann' ) ),
	'file'      => array( 'name' => '../../evil.php', 'data' => base64_encode( docx() ) ),
);
list( $status, $made ) = send( 'POST', '/docx-review/v1/import', $body );
check( 'import creates a post', 201, $status );
if ( 201 !== $status ) {
	var_dump( $made );
	exit( 1 );
}
$post_id = $made['post'];
check( 'nothing was reported lost on the way', array( 'page-header' ), array_column( $made['report']['losses'], 'code' ) );
check( 'title', 'Contract \\ "test"', get_post( $post_id )->post_title );
check( 'footnotes', 'A \\ "note"', json_decode( get_post_meta( $post_id, 'footnotes', true ), true )[0]['content'] );
check( 'saved content holds no proposal', false, strpos( get_post( $post_id )->post_content, 'two' ) );
$n = $made['notes'];
check( 'suggestion order is kept', true, $n[1] < $n[2] );
$add = get_comment( $n[2] );
check( 'author name', 'Zoë "Z" O\'Hara', $add->comment_author );
check( 'author is no user', '0', $add->user_id );
check( 'date', '2021-03-04 05:06:07', $add->comment_date_gmt );
check( 'status', 'pending', get_comment_meta( $n[2], '_wp_suggestion_status', true ) );
check( 'payload slashes', 'two \\ & three', json_decode( get_comment_meta( $n[2], '_wp_suggestion', true ), true )['operations'][0]['text'] );
check( 'missing author has a label', 'Unknown author', get_comment( $n[1] )->comment_author );
check( 'resolved thread', '1', get_comment( $n[3] )->comment_approved );
check( 'reply', (string) $n[3], get_comment( $n[4] )->comment_parent );
check( 'open suggestion', '0', $add->comment_approved );
$source = Docx_Review_Storage::source( $post_id );
check( 'stored name is random', 1, preg_match( '/^[0-9a-f]{40}\.docx$/', $source['file'] ) );

list( , $rest ) = send( 'GET', '/wp/v2/comments/' . $n[2], array( 'context' => 'edit' ) );
check( 'REST author ID', true, $rest['author'] > 9000000000000 );
check( 'REST author name', 'Zoë "Z" O\'Hara', $rest['author_name'] );
$loaded = Docx_Review_Exporter::editor_content( $post_id );
check( 'marker names the same person', true, false !== strpos( $loaded, 'data-suggestion-id="' . $n[2] . '" data-suggestion-type="add" data-author="' . $rest['author'] . '"' ) );

list( $status, $export ) = send( 'GET', "/docx-review/v1/export-data/$post_id" );
check( 'export', 200, $status );
$by_id = array_column( $export['notes'], null, 'id' );
check( 'export file, byte for byte', $body['file']['data'], $export['file']['data'] );
check( 'export author, empty', '', $by_id[ $n[1] ]['author'] );
check( 'export author', 'Zoë "Z" O\'Hara', $by_id[ $n[2] ]['word']['author'] );
check( 'export text', "Reply <b>not bold</b>\nline \\ two", $by_id[ $n[4] ]['text'] );
check( 'export resolved', true, $by_id[ $n[3] ]['resolved'] );
check( 'export content', $loaded, $export['content'] );

// The private data must not leak.
act_as( '' );
check( 'export needs a login', 401, send( 'GET', "/docx-review/v1/export-data/$post_id" )[0] );
check( 'report needs a login', 401, send( 'GET', "/docx-review/v1/report/$post_id" )[0] );
check( 'import needs a login', 401, send( 'POST', '/docx-review/v1/import', $body )[0] );
act_as( 'author' );
check( "another author's post cannot be exported", 403, send( 'GET', "/docx-review/v1/export-data/$post_id" )[0] );
check( 'or replaced', 403, send( 'POST', '/docx-review/v1/import', array( 'post' => $post_id ) + $body )[0] );
check( 'nor a page created', 403, send( 'POST', '/docx-review/v1/import', array( 'postType' => 'page' ) + $body )[0] );

// ---- A user without unfiltered_html.
$unsafe            = $body;
$unsafe['content'] = "<!-- wp:paragraph -->\n<p>Text " . mark( 1, 'add', 'x<img src=x onerror=alert(1)>', 1 ) . "</p>\n<!-- /wp:paragraph -->\n\n<!-- wp:html -->\n<script>alert(1)</script>\n<!-- /wp:html -->";
$unsafe['notes']   = array( note( 1, '<img src=x onerror=alert(1)>', array( 'payload' => text_payload( 'add', 1, 'x' ) ) ), note( 2, 'Ann', array( 'kind' => 'comment', 'text' => '<script>alert(1)</script>' ) ) );
list( $status, $made ) = send( 'POST', '/docx-review/v1/import', $unsafe );
check( 'an author can import', 201, $status );
$loaded = Docx_Review_Exporter::editor_content( $made['post'] );
check( 'no script', false, strpos( $loaded, '<script' ) );
check( 'no event handler', false, strpos( $loaded, 'onerror' ) );
check( 'a name with an address is kept', '&lt;img src=x onerror=alert(1)&gt;', get_comment( $made['notes'][1] )->comment_author );
check( 'no markup in a name', false, strpos( get_comment( $made['notes'][1] )->comment_author, '<' ) );
check( 'no markup in a note', '&lt;script&gt;alert(1)&lt;/script&gt;', get_comment( $made['notes'][2] )->comment_content );
check( 'and it is reported', true, count( $made['report']['losses'] ) > 1 );

// ---- A change over Gutenberg's limit is reported, and the text stays.
act_as( 'admin' );
$cells = array( array( 'cells' => array( array( 'content' => str_repeat( 'x', 70000 ), 'tag' => 'td' ) ) ) );
$attrs = wp_json_encode( array( 'metadata' => array( 'noteId' => array( 1 ), 'suggestion' => array( 'type' => 'pending-attributes', 'commentId' => 1, 'authorId' => 9000000000001, 'after' => array( 'body' => $cells ) ) ) ) );
$large = array(
	'content' => "<!-- wp:table $attrs -->\n<figure class=\"wp-block-table\"><table><tbody><tr><td>Old cell</td></tr></tbody></table></figure>\n<!-- /wp:table -->",
	'notes'   => array( note( 1, 'Ann', array( 'payload' => array( 'schemaVersion' => 2, 'blockName' => 'core/table', 'operations' => array( array( 'type' => 'attribute-set', 'path' => array( 'body' ), 'before' => array(), 'after' => $cells ) ) ) ) ) ),
);
list( $status, $made ) = send( 'POST', '/docx-review/v1/import', $large + $body );
check( 'a too large change does not stop the import', 201, $status );
$loaded = Docx_Review_Exporter::editor_content( $made['post'] );
check( 'its text before the change is there', true, false !== strpos( $loaded, '<td>Old cell</td>' ) );
check( 'without the change', false, strpos( $loaded, 'pending-attributes' ) );
check( 'and it is reported as lost', array( 'lost' ), array_values( array_unique( array_column( array_filter( $made['report']['losses'], static function ( $loss ) { return 'suggestion-refused' === $loss['code']; } ), 'severity' ) ) ) );

check( 'its note is no empty card', true, '' !== get_comment( $made['notes'][1] )->comment_content );

// ---- Refusals leave nothing behind.
act_as( 'admin' );
$count = static function () {
	global $wpdb;
	return array( (int) $wpdb->get_var( "SELECT COUNT(*) FROM $wpdb->posts" ), (int) $wpdb->get_var( "SELECT COUNT(*) FROM $wpdb->comments" ), count( glob( wp_upload_dir()['basedir'] . '/docx-review-private/*.docx' ) ) );
};
$before = $count();
check( 'not a zip', 400, send( 'POST', '/docx-review/v1/import', array( 'file' => array( 'name' => 'a.docx', 'data' => base64_encode( '<?php' ) ) ) + $body )[0] );
check( 'bad base64', 400, send( 'POST', '/docx-review/v1/import', array( 'file' => array( 'name' => 'a.docx', 'data' => '***' ) ) + $body )[0] );
check( 'same ID twice', 400, send( 'POST', '/docx-review/v1/import', array( 'notes' => array( note( 1, 'A' ), note( 1, 'B' ) ) ) + $body )[0] );
check( 'reply to nothing', 400, send( 'POST', '/docx-review/v1/import', array( 'notes' => array( note( 1, 'A', array( 'parent' => 9 ) ) ) ) + $body )[0] );
$small = static function () {
	return 10;
};
add_filter( 'docx_review_max_file_size', $small );
check( 'too large', 413, send( 'POST', '/docx-review/v1/import', $body )[0] );
remove_filter( 'docx_review_max_file_size', $small );
$refuse = static function () {
	return new WP_Error( 'no', 'no' );
};
$block  = static function ( $check, $id, $key ) {
	if ( 'footnotes' === $key ) {
		throw new RuntimeException( 'stop' );
	}
	return $check;
};
add_filter( 'update_post_metadata', $block, 10, 3 );
try {
	send( 'POST', '/docx-review/v1/import', $body );
	check( 'the failure is passed on', true, false );
} catch ( RuntimeException $error ) {
	check( 'the failure is passed on', 'stop', $error->getMessage() );
}
remove_filter( 'update_post_metadata', $block, 10 );
check( 'nothing is left', $before, $count() );

// ---- Images.
$png   = base64_decode( 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' );
$image = array(
	'content' => "<!-- wp:image {\"width\":\"10px\"} -->\n<figure class=\"wp-block-image is-resized\"><img src=\"docx-media:word/media/image1.png\" alt=\"A &quot;b&quot;\" style=\"width:10px\"/></figure>\n<!-- /wp:image -->",
	'notes'   => array(),
	'media'   => array( array( 'part' => 'word/media/image1.png', 'contentType' => 'image/png', 'data' => base64_encode( $png ) ), array( 'part' => 'word/media/image2.emf', 'contentType' => 'image/x-emf', 'data' => base64_encode( 'xx' ) ), array( 'part' => 'word/media/x.php', 'contentType' => 'image/png', 'data' => base64_encode( '<?php echo 1;' ) ) ),
);
list( $status, $made ) = send( 'POST', '/docx-review/v1/import', $image + $body );
check( 'images import', 201, $status );
$content = get_post( $made['post'] )->post_content;
check( 'the image is in the media library', 1, preg_match( '~<!-- wp:image \{"id":(\d+),"width":"10px"\} -->\n<figure class="wp-block-image is-resized"><img src="http[^"]+image1[^"]*\.png" alt="A &quot;b&quot;" style="width:10px" class="wp-image-\1"/>~', $content ) );
check( 'files that are no images are reported', 2, array_sum( array_column( array_filter( $made['report']['losses'], static function ( $loss ) { return 'image' === $loss['code']; } ), 'count' ) ) );

$image['footnotes'] = array( array( 'id' => 'f', 'content' => 'See <img src="docx-media:word/media/image1.png" alt="">' ) );
unset( $image['media'][0]['data'] );
$image['file'] = array( 'name' => 'a.docx', 'data' => base64_encode( docx( array( 'word/media/image1.png' => $png ) ) ) );
$made          = send( 'POST', '/docx-review/v1/import', $image + $body )[1];
check( 'images are read from the file', 1, preg_match( '~src="http[^"]+image1[^"]*\.png"~', get_post( $made['post'] )->post_content ) );

check( 'in footnotes too', 1, preg_match( '~See <img src="http[^"]+\.png"~', json_decode( get_post_meta( $made['post'], 'footnotes', true ), true )[0]['content'] ) );

// ---- Deleting the post deletes the file.
$file = wp_upload_dir()['basedir'] . '/docx-review-private/' . $source['file'];
check( 'file exists', true, file_exists( $file ) );
wp_delete_post( $post_id, true );
check( 'file is deleted with the post', false, file_exists( $file ) );
