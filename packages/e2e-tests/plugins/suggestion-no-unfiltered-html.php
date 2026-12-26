<?php
/**
 * Plugin Name: Gutenberg Test Suggestion No Unfiltered HTML
 * Plugin URI: https://github.com/WordPress/gutenberg
 * Author: Gutenberg Team
 *
 * Takes `unfiltered_html` away from every user, so an e2e test signed in as
 * an administrator has its suggestions filtered for storage the way an
 * author's are, or anyone's on a multisite network.
 *
 * @package gutenberg-test-suggestion-no-unfiltered-html
 */

add_filter(
	'map_meta_cap',
	static function ( $caps, $cap ) {
		if ( 'unfiltered_html' === $cap ) {
			$caps[] = 'do_not_allow';
		}
		return $caps;
	},
	10,
	2
);
