<?php
/**
 * Site Editor Page - Integration file for admin menu registration.
 *
 * @package gutenberg
 */

/**
 * Register site editor admin page in WordPress admin menu.
 */
function gutenberg_register_site_editor_admin_page() {
	add_submenu_page(
		'nothing',
		__( 'Site Editor', 'gutenberg' ),
		__( 'Site Editor', 'gutenberg' ),
		'manage_options',
		'site-editor-v2',
		'gutenberg_site_editor_v2_render_page'
	);
}
add_action( 'admin_menu', 'gutenberg_register_site_editor_admin_page' );

/**
 * Register default menu items for the site editor page.
 */
function gutenberg_site_editor_register_default_menu_items() {
	gutenberg_register_site_editor_v2_menu_item( 'home', __( 'Home', 'gutenberg' ), '/', '' );
	gutenberg_register_site_editor_v2_menu_item( 'identity', _x( 'Identity', 'site identity', 'gutenberg' ), '/identity', '' );
	gutenberg_register_site_editor_v2_menu_item( 'styles', __( 'Styles', 'gutenberg' ), '/styles', '' );

	// The screen edits `wp_navigation` posts, which only block themes render.
	// Classic themes manage their menus through Appearance > Menus instead.
	if ( wp_is_block_theme() ) {
		gutenberg_register_site_editor_v2_menu_item( 'navigation', __( 'Navigation', 'gutenberg' ), '/navigation', '' );
	}

	gutenberg_register_site_editor_v2_menu_item( 'pages', __( 'Pages', 'gutenberg' ), '/types/page', '' );

	// Block themes and classic themes shipping a `theme.json` file opt in
	// automatically, other classic themes have to call
	// `add_theme_support( 'block-templates' )`.
	if ( current_theme_supports( 'block-templates' ) ) {
		gutenberg_register_site_editor_v2_menu_item( 'templates', __( 'Templates', 'gutenberg' ), '/templates', '' );
	}

	// `block-template-parts` lets a classic theme opt into template parts alone,
	// as the Template Part block itself allows.
	if ( current_theme_supports( 'block-templates' ) || current_theme_supports( 'block-template-parts' ) ) {
		gutenberg_register_site_editor_v2_menu_item( 'templateParts', __( 'Template Parts', 'gutenberg' ), '/template-parts', '' );
	}

	gutenberg_register_site_editor_v2_menu_item( 'patterns', __( 'Patterns', 'gutenberg' ), '/patterns', '' );
}
add_action( 'site-editor-v2_init', 'gutenberg_site_editor_register_default_menu_items', 5 );

/**
 * Adds the button that shows and hides the site editor's rail at the start of
 * the admin bar, where wp-admin's own menu toggle sits on small screens.
 *
 * It has an id of its own so that wp-admin's script for that toggle leaves it
 * to the site editor.
 *
 * @param WP_Admin_Bar $wp_admin_bar The admin bar.
 */
function gutenberg_site_editor_v2_admin_bar_rail_toggle( $wp_admin_bar ) {
	$wp_admin_bar->add_node(
		array(
			'id'    => 'site-editor-rail-toggle',
			'title' => '<span class="ab-icon" aria-hidden="true"></span><span class="screen-reader-text">' . esc_html__( 'Menu', 'gutenberg' ) . '</span>',
			'href'  => '#',
		)
	);
}

/**
 * Renders the admin bar on the site editor page.
 */
function gutenberg_site_editor_enable_admin_bar() {
	if ( ! is_admin_bar_showing() ) {
		return;
	}

	remove_action( 'admin_bar_menu', 'wp_admin_bar_sidebar_toggle', 0 );
	add_action( 'admin_bar_menu', 'gutenberg_site_editor_v2_admin_bar_rail_toggle', 0 );
	add_action( 'admin_footer-site-editor-v2', 'wp_admin_bar_render' );

	$admin_color = get_user_option( 'admin_color' );
	if ( empty( $admin_color ) ) {
		$admin_color = 'modern';
	}
	$admin_color_class = 'admin-color-' . sanitize_html_class( $admin_color );

	add_action(
		'admin_footer-site-editor-v2',
		static function () use ( $admin_color_class ) {
			echo '<script>'
				. 'document.body.classList.add(' . wp_json_encode( $admin_color_class ) . ');'
				. '</script>';
		}
	);

	wp_enqueue_script( 'admin-bar' );
	wp_enqueue_style( 'admin-bar' );
	wp_enqueue_style( 'colors' );

	$css = <<<CSS
#wpadminbar {
	display: block;
}

#site-editor-v2-app {
	position: fixed;
	top: var(--wp-admin--admin-bar--height, 0);
	left: 0;
	right: 0;
	bottom: 0;
	height: calc(100vh - var(--wp-admin--admin-bar--height, 0)) !important;
}

#wpadminbar #wp-admin-bar-site-editor-rail-toggle .ab-icon {
	margin-left: 0;
	margin-right: 0;
}

#wpadminbar #wp-admin-bar-site-editor-rail-toggle .ab-icon::before {
	content: "\\f228";
	top: 2px;
}

/* A tint of the bar's own text color, so it shows in every admin color scheme. */
#wpadminbar #wp-admin-bar-site-editor-rail-toggle > .ab-item[aria-expanded="true"] {
	background: color-mix(in srgb, currentColor 16%, transparent);
}

@media (forced-colors: active) {
	#wpadminbar #wp-admin-bar-site-editor-rail-toggle > .ab-item[aria-expanded="true"] {
		outline: 2px solid;
		outline-offset: -6px;
	}
}

@media screen and (min-width: 783px) {
	/* As wide as the rail below it, with the icon over the rail's icons. */
	#wpadminbar #wp-admin-bar-site-editor-rail-toggle > .ab-item {
		display: flex;
		justify-content: center;
		box-sizing: border-box;
		width: 48px;
		padding: 0;
	}
}

@media screen and (max-width: 782px) {
	#wpadminbar li#wp-admin-bar-site-editor-rail-toggle {
		display: block;
	}

	#wpadminbar #wp-admin-bar-site-editor-rail-toggle .ab-icon::before {
		top: 0;
	}
}

/* Distraction-free mode hides the rail, so it hides the button for it. */
body:has(.editor-editor-interface.is-distraction-free) #wpadminbar li#wp-admin-bar-site-editor-rail-toggle {
	display: none;
}

@media (min-width: 782px) {
	body:has(.editor-editor-interface.is-distraction-free) {
		--wp-admin--admin-bar--height: 0px;
	}

	body:has(.editor-editor-interface.is-distraction-free) #wpadminbar {
		display: none;
	}
}
CSS;

	wp_add_inline_style( 'admin-bar', $css );
}
add_action( 'site-editor-v2_init', 'gutenberg_site_editor_enable_admin_bar' );

/**
 * Returns the URL a wp-admin menu entry links to, as wp-admin's own menu
 * resolves it in `wp-admin/menu-header.php`.
 *
 * @param string $slug        The entry's menu slug.
 * @param string $parent_slug The slug of the top-level entry it sits under,
 *                            or an empty string for a top-level entry.
 * @return string The URL.
 */
function gutenberg_site_editor_v2_admin_menu_url( $slug, $parent_slug = '' ) {
	$file = $slug;
	$pos  = strpos( $file, '?' );
	if ( false !== $pos ) {
		$file = substr( $file, 0, $pos );
	}

	$hook           = get_plugin_page_hook( $slug, $parent_slug ? $parent_slug : 'admin.php' );
	$is_plugin_page = ! empty( $hook ) || (
		'index.php' !== $slug
		&& file_exists( WP_PLUGIN_DIR . "/$file" )
		&& ! file_exists( ABSPATH . "/wp-admin/$file" )
	);

	if ( ! $is_plugin_page ) {
		return admin_url( $slug );
	}

	// A plugin page under a core screen keeps that screen in its URL.
	if ( $parent_slug && str_contains( $parent_slug, '.php' ) && file_exists( ABSPATH . "/wp-admin/$parent_slug" ) ) {
		return add_query_arg( 'page', $slug, admin_url( $parent_slug ) );
	}

	return add_query_arg( 'page', $slug, admin_url( 'admin.php' ) );
}

/**
 * Returns a wp-admin menu label as plain text. Counts such as pending
 * updates are appended in a trailing `<span>`, so everything from the first
 * one is dropped along with the markup.
 *
 * @param string $label The label as registered.
 * @return string The label as plain text.
 */
function gutenberg_site_editor_v2_admin_menu_label( $label ) {
	$label = preg_replace( '/<span[\s>].*$/s', '', (string) $label );
	return trim( html_entity_decode( wp_strip_all_tags( $label ), ENT_QUOTES, get_bloginfo( 'charset' ) ) );
}

/**
 * Returns a wp-admin menu entry's icon in a form the rail can draw: a
 * Dashicon class, an inline SVG image, or an image URL. Anything else, such
 * as the `none` and `div` placeholders that leave the icon to CSS, is dropped.
 *
 * @param mixed $icon The icon as registered.
 * @return string The icon, or an empty string when it can't be drawn.
 */
function gutenberg_site_editor_v2_admin_menu_icon( $icon ) {
	if ( ! is_string( $icon ) ) {
		return '';
	}

	if ( str_starts_with( $icon, 'dashicons-' ) ) {
		return sanitize_html_class( $icon );
	}

	if ( preg_match( '#^data:image/svg\+xml;base64,[A-Za-z0-9+/=]+$#', $icon ) ) {
		return $icon;
	}

	if ( str_starts_with( $icon, 'http://' ) || str_starts_with( $icon, 'https://' ) ) {
		return esc_url_raw( $icon );
	}

	return '';
}

/**
 * Prints wp-admin's menu, as the current user sees it, for the site editor's
 * rail.
 *
 * WordPress has already removed the entries the user can't access from the
 * `$menu` and `$submenu` globals, so only what wp-admin itself would show is
 * printed.
 */
function gutenberg_site_editor_v2_print_admin_menu() {
	global $menu, $submenu;

	$items = array();
	foreach ( (array) $menu as $entry ) {
		if ( empty( $entry[2] ) ) {
			continue;
		}

		if ( isset( $entry[4] ) && str_contains( $entry[4], 'wp-menu-separator' ) ) {
			// Collapse repeated separators, and never start with one.
			if ( $items && 'separator' !== end( $items )['type'] ) {
				$items[] = array( 'type' => 'separator' );
			}
			continue;
		}

		$label = gutenberg_site_editor_v2_admin_menu_label( $entry[0] );
		if ( '' === $label ) {
			continue;
		}

		$children = array();
		foreach ( (array) ( $submenu[ $entry[2] ] ?? array() ) as $child ) {
			$child_label = gutenberg_site_editor_v2_admin_menu_label( $child[0] ?? '' );
			if ( '' === $child_label || empty( $child[2] ) ) {
				continue;
			}
			$children[] = array(
				'label' => $child_label,
				'url'   => esc_url_raw( gutenberg_site_editor_v2_admin_menu_url( $child[2], $entry[2] ) ),
			);
		}

		$items[] = array(
			'type'     => 'item',
			'label'    => $label,
			'icon'     => gutenberg_site_editor_v2_admin_menu_icon( $entry[6] ?? '' ),
			// wp-admin links a top-level entry to its first submenu item.
			'url'      => $children ? $children[0]['url'] : esc_url_raw( gutenberg_site_editor_v2_admin_menu_url( $entry[2] ) ),
			'children' => $children,
		);
	}

	if ( $items && 'separator' === end( $items )['type'] ) {
		array_pop( $items );
	}

	wp_print_inline_script_tag(
		wp_json_encode( $items, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_SLASHES ),
		array(
			'type' => 'application/json',
			'id'   => 'wp-admin-menu-data',
		)
	);
}

/**
 * Prints wp-admin's menu on the site editor page.
 */
function gutenberg_site_editor_v2_enable_admin_menu() {
	add_action( 'admin_footer-site-editor-v2', 'gutenberg_site_editor_v2_print_admin_menu' );
}
add_action( 'site-editor-v2_init', 'gutenberg_site_editor_v2_enable_admin_menu' );
