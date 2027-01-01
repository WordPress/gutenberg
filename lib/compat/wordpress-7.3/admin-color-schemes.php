<?php
/**
 * Admin color scheme compatibility for WordPress 7.3.
 *
 * @package gutenberg
 */

/**
 * Applies the WordPress 7.3 admin menu and admin bar colors to the bundled
 * admin color schemes.
 *
 * The site editor sidebar takes its color from each scheme's design tokens,
 * which https://github.com/WordPress/gutenberg/pull/87673 made much darker in
 * Modern, Fresh and Midnight. Core's admin menu and admin bar keep the old
 * colors until https://github.com/WordPress/wordpress-develop/pull/16348
 * lands, so the admin bar no longer matches the sidebar, and the rest of the
 * admin looks different from the site editor.
 *
 * `admin-color-schemes.css` holds the admin menu and admin bar rules from
 * wordpress-develop#16348. It loads after Core's stylesheets and keeps their
 * specificity, so it wins over them.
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
		defined( 'GUTENBERG_VERSION' ) && is_string( GUTENBERG_VERSION ) ? GUTENBERG_VERSION : false
	);
}
add_action( 'admin_enqueue_scripts', 'gutenberg_admin_color_scheme_chrome_colors' );
// The extensible site editor renders its own page without `admin_enqueue_scripts`.
// It enqueues the admin bar at the default priority.
add_action( 'site-editor-v2_init', 'gutenberg_admin_color_scheme_chrome_colors', 20 );

/**
 * Applies the same change to the admin bar on the front end of the site.
 *
 * Core draws the front-end admin bar with the Fresh colors for every user, and
 * wordpress-develop#16348 makes them darker too. Without this, the admin bar
 * would turn lighter on the front end than in the admin.
 *
 * Skipped when Core draws the front-end admin bar with the user's own scheme,
 * as proposed in https://github.com/WordPress/wordpress-develop/pull/13806 and
 * https://github.com/WordPress/wordpress-develop/pull/14011. Otherwise this
 * stylesheet would load after Core's and replace that scheme with Fresh.
 */
function gutenberg_admin_bar_front_end_colors(): void {
	if ( ! is_admin_bar_showing() ) {
		return;
	}

	if ( gutenberg_core_applies_admin_bar_scheme_on_front_end() ) {
		return;
	}

	wp_enqueue_style(
		'gutenberg-admin-bar-7-3',
		gutenberg_url( 'lib/compat/wordpress-7.3/admin-bar.css' ),
		array( 'admin-bar' ),
		defined( 'GUTENBERG_VERSION' ) && is_string( GUTENBERG_VERSION ) ? GUTENBERG_VERSION : false
	);
}
add_action( 'wp_enqueue_scripts', 'gutenberg_admin_bar_front_end_colors' );

/**
 * Checks whether Core draws the front-end admin bar with the user's scheme.
 *
 * Both Core proposals build a front-end stylesheet for each scheme at
 * `wp-admin/css/colors/{scheme}/admin-bar.css`, and use it only when the file
 * exists. Fresh has none, so Core keeps drawing it with `admin-bar.css`.
 */
function gutenberg_core_applies_admin_bar_scheme_on_front_end(): bool {
	// The style handle from wordpress-develop#13806.
	if ( wp_style_is( 'admin-bar-color-scheme' ) ) {
		return true;
	}

	$scheme = get_user_option( 'admin_color' );
	if ( ! is_string( $scheme ) || '' === $scheme ) {
		// Core's default scheme.
		$scheme = 'modern';
	}

	if ( sanitize_key( $scheme ) !== $scheme ) {
		return false;
	}

	$dir = ABSPATH . 'wp-admin/css/colors/' . $scheme . '/';
	return file_exists( $dir . 'admin-bar.css' ) || file_exists( $dir . 'admin-bar.min.css' );
}

/**
 * Updates the Profile screen swatches of the bundled schemes to the colors from
 * wordpress-develop#16348.
 *
 * @global array $_wp_admin_css_colors Registered admin color schemes.
 */
function gutenberg_admin_color_scheme_swatches(): void {
	global $_wp_admin_css_colors;

	$swatches = array(
		'modern'    => array( '#070a09', '#3858e9', '#7b90ff' ),
		'fresh'     => array( '#070b0d', '#1a1e21', '#006daa', '#72aee6' ),
		'midnight'  => array( '#06080a', '#69a8bb', '#bf332b' ),
		'ectoplasm' => array( '#3f3054', '#523f6d', '#606e00', '#d46f15' ),
		'blue'      => array( '#163650', '#215177', '#437aa8', '#e1a948' ),
		'coffee'    => array( '#352d28', '#574b42', '#916745', '#9ea476' ),
		'light'     => array( '#e1e5e4', '#6a6a6a', '#c64606', '#007cba' ),
		'ocean'     => array( '#293d42', '#375158', '#567958', '#aa9d88' ),
		'sunrise'   => array( '#6e2522', '#892e2b', '#ad631e', '#ccaf0b' ),
	);

	if ( ! is_array( $_wp_admin_css_colors ) ) {
		return;
	}

	foreach ( $swatches as $scheme => $colors ) {
		// `wp_admin_css_color()` registers each scheme as a `stdClass` object.
		$registered = $_wp_admin_css_colors[ $scheme ] ?? null;
		if ( $registered instanceof stdClass ) {
			$registered->colors = $colors;
		}
	}
}
// After `register_admin_color_schemes()` (priority 1).
add_action( 'admin_init', 'gutenberg_admin_color_scheme_swatches', 2 );
