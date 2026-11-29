<?php
/**
 * Plugin Name: Gutenberg Test Plugin, Revision Restore Hook
 * Plugin URI: https://github.com/WordPress/gutenberg
 * Author: Gutenberg Team
 *
 * @package gutenberg-test-revision-restore-hook
 */

/**
 * Registers the meta that records which revision was last restored.
 */
function gutenberg_test_revision_restore_hook_register_meta(): void {
	register_post_meta(
		'post',
		'gutenberg_test_restored_revision',
		array(
			'show_in_rest' => true,
			'single'       => true,
			'type'         => 'integer',
		)
	);
}
add_action( 'init', 'gutenberg_test_revision_restore_hook_register_meta' );

/**
 * Records the restored revision, the way a plugin restores its own data.
 *
 * @param int $post_id     Post ID.
 * @param int $revision_id Post revision ID.
 */
function gutenberg_test_revision_restore_hook_record( $post_id, $revision_id ): void {
	update_post_meta( (int) $post_id, 'gutenberg_test_restored_revision', (int) $revision_id );
}
add_action( 'wp_restore_post_revision', 'gutenberg_test_revision_restore_hook_record', 10, 2 );
