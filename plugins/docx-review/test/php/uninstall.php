<?php
/**
 * PHP test of uninstall.php. It removes this plugin's data of the whole site,
 * so run it alone, with no other test running. Run like run.php.
 *
 * @package docx-review
 */

require __DIR__ . '/lib.php';

global $wpdb;
act_as( 'admin' );
$made    = send( 'POST', '/docx-review/v1/import', array( 'title' => 'Uninstall', 'content' => '<!-- wp:paragraph --><p>x <mark class="wp-note" data-id="1">y</mark></p><!-- /wp:paragraph -->', 'notes' => array( note( 1, 'Ann', array( 'kind' => 'comment', 'text' => 'a' ) ) ), 'file' => array( 'name' => 'a.docx', 'data' => base64_encode( docx() ) ) ) )[1];
$post_id = $made['post'];
$content = get_post( $post_id )->post_content;
$private = wp_upload_dir()['basedir'] . '/docx-review-private';
add_post_meta( $post_id, 'someone_elses', 'kept' );
update_option( 'someone_elses_docx_review_import_x', 'kept', false );
file_put_contents( $private . '/not-ours.txt', 'kept' );
update_option( 'docx_review_import_' . str_repeat( 'a', 32 ), '{}', false );

define( 'WP_UNINSTALL_PLUGIN', 'docx-review/docx-review.php' );
require dirname( __DIR__, 2 ) . '/uninstall.php';
wp_cache_flush();

check( '8: no post meta is left', '0', $wpdb->get_var( "SELECT COUNT(*) FROM $wpdb->postmeta WHERE meta_key LIKE '\\_docx\\_review\\_%'" ) );
check( '8: no note meta is left', '0', $wpdb->get_var( "SELECT COUNT(*) FROM $wpdb->commentmeta WHERE meta_key LIKE '\\_docx\\_review\\_%'" ) );
check( '8: no option is left', '0', $wpdb->get_var( "SELECT COUNT(*) FROM $wpdb->options WHERE option_name LIKE 'docx\\_review\\_%'" ) );
check( '8: no original is left', array(), glob( $private . '/*.docx' ) );
check( '8: a file of someone else stays', 'kept', file_get_contents( $private . '/not-ours.txt' ) );
check( '8: other meta stays', 'kept', get_post_meta( $post_id, 'someone_elses', true ) );
check( '8: other options stay', 'kept', get_option( 'someone_elses_docx_review_import_x' ) );
check( '8: the post stays', $content, get_post( $post_id )->post_content );
check( '8: the note stays', 'Ann', get_comment( $made['notes'][1] )->comment_author );
unlink( $private . '/not-ours.txt' );
delete_option( 'someone_elses_docx_review_import_x' );
Docx_Review_Storage::delete_all();
check( '8: then the folder goes', false, is_dir( $private ) );
