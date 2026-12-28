<?php
/**
 * Removes what this plugin stored: the original Word files, its private meta
 * and its options. Posts, notes, suggestions and images stay.
 *
 * @package docx-review
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

require_once __DIR__ . '/includes/class-docx-review-authors.php';
require_once __DIR__ . '/includes/class-docx-review-storage.php';
require_once __DIR__ . '/includes/class-docx-review-journal.php';

/**
 * Cleans up the current site.
 */
function docx_review_uninstall_site() {
	global $wpdb;

	Docx_Review_Storage::delete_all();
	foreach ( array( Docx_Review_Storage::META_SOURCE, Docx_Review_Storage::META_REPORT, Docx_Review_Journal::META_TOKEN ) as $docx_review_key ) {
		delete_metadata( 'post', 0, $docx_review_key, '', true );
	}
	foreach ( array( Docx_Review_Authors::META_ID, Docx_Review_Authors::META_WORD, Docx_Review_Authors::META_NO_DATE, Docx_Review_Journal::META_TOKEN ) as $docx_review_key ) {
		delete_metadata( 'comment', 0, $docx_review_key, '', true );
	}
	foreach ( $wpdb->get_col( $wpdb->prepare( "SELECT option_name FROM $wpdb->options WHERE option_name LIKE %s", $wpdb->esc_like( Docx_Review_Journal::OPTION ) . '%' ) ) as $docx_review_option ) {
		delete_option( $docx_review_option );
	}
	wp_unschedule_hook( Docx_Review_Journal::HOOK );
}

if ( is_multisite() ) {
	foreach ( get_sites(
		array(
			'fields' => 'ids',
			'number' => 0,
		)
	) as $docx_review_site ) {
		switch_to_blog( $docx_review_site );
		docx_review_uninstall_site();
		restore_current_blog();
	}
} else {
	docx_review_uninstall_site();
}
