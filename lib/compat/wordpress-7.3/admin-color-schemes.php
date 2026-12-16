<?php
/**
 * Admin color scheme compatibility for WordPress 7.3.
 *
 * @package gutenberg
 */

/**
 * Applies the WordPress 7.3 admin menu and admin bar colors to the Modern,
 * Fresh, Midnight and Ectoplasm admin color schemes.
 *
 * https://github.com/WordPress/gutenberg/pull/87673 made the site editor
 * sidebar much darker in these schemes. Core's admin menu and admin bar keep
 * the old colors until https://github.com/WordPress/wordpress-develop/pull/16348
 * lands, so the admin bar no longer matches the sidebar, and every admin
 * screen looks lighter than the site editor.
 *
 * Each file in `admin-color-schemes/` holds the admin menu and admin bar rules
 * that wordpress-develop#16348 changes for that scheme, with their new values.
 * They are added after the scheme's stylesheet, so they win over it. The other
 * schemes change by a few shades at most, so they are left out.
 *
 * Inline styles get no RTL version, so the flyout arrow uses
 * `border-inline-end-color` where Core's stylesheets have `border-right-color`
 * and `border-left-color`.
 *
 * Remove once the plugin requires WordPress 7.3.
 */
function gutenberg_admin_color_scheme_chrome_colors(): void {
	global $_wp_admin_css_colors;

	// Resolve the scheme the way `wp_style_loader_src()` does for `colors`.
	$scheme = get_user_option( 'admin_color' );
	if ( empty( $scheme ) || ! isset( $_wp_admin_css_colors[ $scheme ] ) ) {
		$scheme = 'modern';
	}

	if ( ! in_array( $scheme, array( 'modern', 'fresh', 'midnight', 'ectoplasm' ), true ) ) {
		return;
	}

	$css = file_get_contents( __DIR__ . "/admin-color-schemes/{$scheme}.css" );
	if ( $css ) {
		wp_add_inline_style( 'colors', $css );
	}
}
// After `register_admin_color_schemes()` (priority 1), and before the
// extensible site editor renders its page (priority 10).
add_action( 'admin_init', 'gutenberg_admin_color_scheme_chrome_colors', 5 );
