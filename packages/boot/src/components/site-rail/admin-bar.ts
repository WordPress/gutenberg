import { MENU_TRIGGER_ID } from './constants';

/**
 * Returns the admin bar's background, which is the admin color scheme's. The
 * admin bar is server-rendered above the application and drawn by wp-admin's
 * stylesheets, so the color is read from the page.
 *
 * @return The color, or `undefined` when the page has no admin bar.
 */
export function getAdminBarBackground() {
	const adminBar = document.getElementById( 'wpadminbar' );
	if ( ! adminBar ) {
		return undefined;
	}
	return window.getComputedStyle( adminBar ).backgroundColor || undefined;
}

/**
 * The page prints a place for the site editor's menu button in the admin
 * bar, at its start. The admin bar is server-rendered, so the place is found
 * in the document rather than rendered here.
 *
 * @return The admin bar item, or `null` when the page has no admin bar.
 */
export function getAdminBarItem() {
	return document.getElementById( 'wp-admin-bar-site-editor-rail-toggle' );
}

/**
 * Returns the admin bar's WordPress logo, which opens a menu of links about
 * WordPress.
 *
 * @return The admin bar item, or `null` when the admin bar has none.
 */
export function getWordPressLogoItem() {
	return document.getElementById( 'wp-admin-bar-wp-logo' );
}

/**
 * Returns the button that opens the site editor's menu, wherever it is.
 *
 * @return The button, if it is in the document.
 */
export function getMenuTrigger() {
	return document.getElementById( MENU_TRIGGER_ID );
}
