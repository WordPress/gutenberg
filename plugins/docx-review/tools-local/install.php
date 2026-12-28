<?php
/**
 * Installs the local test site. Called by start.sh from the WordPress folder;
 * does nothing that is already done.
 *
 * @package docx-review
 */

if ( 'cli' !== PHP_SAPI ) {
	exit( 1 );
}

$_SERVER['HTTP_HOST'] = 'localhost';
define( 'WP_INSTALLING', true );
require getcwd() . '/wp-load.php';
require_once ABSPATH . 'wp-admin/includes/upgrade.php';
require_once ABSPATH . 'wp-admin/includes/plugin.php';

if ( ! is_blog_installed() ) {
	wp_install( 'Docx Review test site', 'admin', 'admin@example.org', false, '', 'password' );
	echo "Installed WordPress.\n";
}
foreach ( array( 'editor', 'author' ) as $docx_review_role ) {
	if ( ! username_exists( $docx_review_role ) ) {
		wp_insert_user(
			array(
				'user_login'   => $docx_review_role,
				'user_pass'    => 'password',
				'user_email'   => $docx_review_role . '@example.org',
				'display_name' => 'Test ' . $docx_review_role,
				'role'         => $docx_review_role,
			)
		);
	}
}
// No welcome guide over the editor.
foreach ( get_users( array( 'fields' => 'ID' ) ) as $docx_review_user ) {
	update_user_meta(
		$docx_review_user,
		$GLOBALS['wpdb']->get_blog_prefix() . 'persisted_preferences',
		array(
			'core/edit-post' => array( 'welcomeGuide' => false ),
			'_modified'      => gmdate( 'c' ),
		)
	);
}
update_option( 'permalink_structure', '/%postname%/' );
flush_rewrite_rules( false );

$docx_review_wanted = array( 'gutenberg/gutenberg.php' );
if ( file_exists( WP_PLUGIN_DIR . '/docx-review/docx-review.php' ) ) {
	$docx_review_wanted[] = 'docx-review/docx-review.php';
}
$docx_review_active = (array) get_option( 'active_plugins', array() );
$docx_review_new    = array_values( array_unique( array_merge( $docx_review_active, $docx_review_wanted ) ) );
sort( $docx_review_new ); // As activate_plugin() does.
if ( $docx_review_new !== $docx_review_active ) {
	update_option( 'active_plugins', $docx_review_new );
	echo "Activated plugins.\n";
}
