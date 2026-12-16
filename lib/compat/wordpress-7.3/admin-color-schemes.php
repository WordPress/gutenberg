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
 * `admin-color-schemes.css` holds the admin menu and admin bar rules from
 * wordpress-develop#16348 for these schemes. It loads after Core's stylesheets
 * and keeps their specificity, so it wins over them. The other schemes change
 * by a few shades at most, so they are left out.
 *
 * The stylesheet has no RTL version, so the flyout arrow uses
 * `border-inline-end-color` where Core's stylesheets have `border-right-color`
 * and `border-left-color`.
 *
 * Remove once the plugin requires WordPress 7.3.
 */
function gutenberg_admin_color_scheme_chrome_colors(): void {
	// The editor's REST asset request also fires `admin_enqueue_scripts`, and
	// injects the styles it collects into the page.
	if ( wp_is_serving_rest_request() ) {
		return;
	}

	$deps = array( 'colors' );
	if ( wp_style_is( 'admin-bar' ) ) {
		$deps[] = 'admin-bar';
	}

	wp_enqueue_style(
		'gutenberg-admin-color-schemes-7-3',
		gutenberg_url( 'lib/compat/wordpress-7.3/admin-color-schemes.css' ),
		$deps,
		defined( 'GUTENBERG_VERSION' ) ? GUTENBERG_VERSION : false
	);
}
add_action( 'admin_enqueue_scripts', 'gutenberg_admin_color_scheme_chrome_colors' );
// The extensible site editor renders its own page without `admin_enqueue_scripts`.
// It enqueues the admin bar at the default priority.
add_action( 'site-editor-v2_init', 'gutenberg_admin_color_scheme_chrome_colors', 20 );

/**
 * Updates the Profile screen swatches of the same schemes to the colors from
 * wordpress-develop#16348.
 */
function gutenberg_admin_color_scheme_swatches(): void {
	global $_wp_admin_css_colors;

	$swatches = array(
		'modern'    => array( '#070a09', '#3858e9', '#7b90ff' ),
		'fresh'     => array( '#070b0d', '#1a1e21', '#006daa', '#72aee6' ),
		'midnight'  => array( '#06080a', '#69a8bb', '#bf332b' ),
		'ectoplasm' => array( '#3f3054', '#523f6d', '#606e00', '#d46f15' ),
	);

	foreach ( $swatches as $scheme => $colors ) {
		if ( isset( $_wp_admin_css_colors[ $scheme ] ) ) {
			$_wp_admin_css_colors[ $scheme ]->colors = $colors;
		}
	}
}
// After `register_admin_color_schemes()` (priority 1).
add_action( 'admin_init', 'gutenberg_admin_color_scheme_swatches', 2 );
