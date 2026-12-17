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
 * Adds a place for the button that opens the site editor's menu at the start
 * of the admin bar, where wp-admin's own menu toggle sits on small screens.
 * The site editor draws the working button there once it has loaded.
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
			// The `menu` icon of `@wordpress/icons`, which the rail's buttons are drawn with.
			'title' => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" focusable="false"><path d="M5 12H19M5 18.25H19M5 5.75H19" /></svg><span class="screen-reader-text">' . esc_html__( 'Menu', 'gutenberg' ) . '</span>',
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

/*
 * The menu button holds the icon the rail's buttons are drawn with, at their
 * size, in the middle of it.
 */
#wpadminbar #wp-admin-bar-site-editor-rail-toggle > .ab-item {
	display: flex;
	align-items: center;
	justify-content: center;
	cursor: pointer;
}

#wpadminbar #wp-admin-bar-site-editor-rail-toggle > .ab-item svg {
	flex-shrink: 0;
	width: var(--wpds-dimension-size-sm);
	height: var(--wpds-dimension-size-sm);
}

@media screen and (max-width: 782px) {
	#wpadminbar li#wp-admin-bar-site-editor-rail-toggle {
		display: block;
	}

	/* As wide as the rail below it, so its icon is over the rail's. */
	#wpadminbar #wp-admin-bar-site-editor-rail-toggle > .ab-item {
		width: 48px;
	}
}

/*
 * The admin bar keeps wp-admin's own colors, those of the admin color scheme,
 * so it is the same dark bar here as on every other screen. Its type is the
 * design system's, as the rest of the site editor's is.
 *
 * Each rule names the page's body, and the toolbar inside the bar, to come
 * ahead of the admin bar's stylesheet and the admin color scheme's.
 */

/* Icons are drawn with a font of their own. */
body.site-editor-v2 #wpadminbar #wp-toolbar *:not(.ab-icon, .wp-admin-bar-arrow, .dashicons, .noticon) {
	font-family: var(--wpds-typography-font-family-body);
	font-size: var(--wpds-typography-font-size-md);
}

/* The focus ring is drawn in the item's own color, which the bar keeps legible. */
body.site-editor-v2 #wpadminbar #wp-toolbar a:focus,
body.site-editor-v2 #wpadminbar #wp-toolbar .ab-item[tabindex="0"]:focus {
	outline: var(--wpds-border-width-focus) solid currentColor;
	outline-offset: calc(-1 * var(--wpds-dimension-padding-xs));
	border-radius: var(--wpds-border-radius-sm);
}

/*
 * On a screen with room for the rail, the admin bar's actions match the
 * rail's: buttons of the same size, as far apart, and as far from the edge
 * at the start and the end. The bar is only a little taller than they are,
 * so it takes less of the window than the rail does.
 */
@media screen and (min-width: 783px) {
	html {
		--wp-admin--admin-bar--height: calc(var(--wpds-dimension-size-md) + 2 * var(--wpds-dimension-padding-xs));
	}

	body.site-editor-v2 #wpadminbar {
		height: var(--wp-admin--admin-bar--height);
	}

	body.site-editor-v2 #wpadminbar #wp-toolbar .ab-top-menu > li {
		margin-block: var(--wpds-dimension-padding-xs);
		margin-inline: 0 var(--wpds-dimension-gap-xs);
		border-radius: var(--wpds-border-radius-sm);
	}

	body.site-editor-v2 #wpadminbar #wp-toolbar .ab-top-menu > li > .ab-item {
		height: var(--wpds-dimension-size-md);
		padding-inline: var(--wpds-dimension-padding-sm);
		border-radius: var(--wpds-border-radius-sm);
	}

	/* The actions at the end stop as far from the edge as the rail's do. */
	body.site-editor-v2 #wpadminbar #wp-toolbar .ab-top-secondary {
		margin-inline-end: calc(var(--wpds-dimension-padding-sm) - var(--wpds-dimension-gap-xs));
	}

	/* The menu button is square, over the rail's buttons. */
	body.site-editor-v2 #wpadminbar #wp-toolbar #wp-admin-bar-site-editor-rail-toggle {
		margin-inline: var(--wpds-dimension-padding-sm);
	}

	body.site-editor-v2 #wpadminbar #wp-toolbar #wp-admin-bar-site-editor-rail-toggle > .ab-item {
		box-sizing: border-box;
		width: var(--wpds-dimension-size-md);
		padding: 0;
	}

	/* Its focus ring goes around it, as the ring of the rail's buttons does. */
	body.site-editor-v2 #wpadminbar #wp-toolbar #wp-admin-bar-site-editor-rail-toggle > .ab-item:focus {
		outline-offset: var(--wpds-border-width-focus);
	}

	/*
	 * The rail's first button is as far below the menu button as the rail's
	 * buttons are from its edges: the bar's space under the menu button and
	 * the rail's above its first one add up to that. What the rail keeps is
	 * the room its button's focus ring takes.
	 */
	#boot-site-rail {
		padding-block-start: var(--wpds-dimension-padding-xs);
	}

	/* A menu opens a little below its button, with room to reach it. */
	body.site-editor-v2 #wpadminbar #wp-toolbar .ab-top-menu > .menupop > .ab-sub-wrapper {
		margin-top: var(--wpds-dimension-gap-xs);
	}

	body.site-editor-v2 #wpadminbar #wp-toolbar .ab-top-menu > .menupop > .ab-sub-wrapper::before {
		content: "";
		position: absolute;
		bottom: 100%;
		left: 0;
		right: 0;
		height: var(--wpds-dimension-gap-xs);
	}
}

/* Distraction-free mode hides the rail, so it hides the menu button above it. */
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
	// A plugin can add a link to another site, which is its own URL.
	if ( preg_match( '#^https?://#i', $slug ) ) {
		return $slug;
	}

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
 * Returns the icon a wp-admin menu entry was registered with, when it is one
 * the site editor can draw: the name of a Dashicon, an SVG as a data URL, or
 * the URL of an image. Others are drawn by a stylesheet for wp-admin's menu.
 *
 * @param string $icon The icon as registered.
 * @return string The icon, or an empty string.
 */
function gutenberg_site_editor_v2_admin_menu_icon( $icon ) {
	$icon = (string) $icon;
	if ( str_starts_with( $icon, 'dashicons-' ) ) {
		return sanitize_html_class( $icon );
	}
	if ( preg_match( '#^data:image/svg\+xml;base64,[A-Za-z0-9+/=]+$#', $icon ) ) {
		return $icon;
	}
	return preg_match( '#^https?://#i', $icon ) ? esc_url_raw( set_url_scheme( $icon ) ) : '';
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
