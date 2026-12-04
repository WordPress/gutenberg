type AdminThemeColors = {
	primary: string;
	background: string;
};

const DEFAULT_THEME_COLORS: AdminThemeColors = {
	primary: '#3858e9',
	background: '#121514',
};

/*
 * Exported from this module only, not from the package, so tooling in this
 * repository can read the list of bundled schemes without duplicating it.
 *
 * The Blue and Sunrise background seeds are tuned so that the sidebar color
 * they derive (`--wpds-color-background-surface-neutral-weak`) stays close to
 * Core's `$base-color` for those schemes. Ectoplasm's background is tuned the
 * same way to Core's original `#523f6d`. Its primary keeps the hue of Core's
 * original `#a3b745` lime, but is at least as dark as the previous `#646c3e`:
 * legacy consumers draw `--wp-admin-theme-color`, which takes the primary
 * unchanged, under white text and as text on light surfaces. The brand fill on
 * the sidebar still comes out close to the original lime.
 *
 * The Modern, Fresh and Midnight backgrounds are dark enough for the brand
 * fill to keep a white label at the required contrast, on the fill and on its
 * active state. Fresh and Midnight also need a slightly darker primary.
 */
export const ADMIN_THEME_COLORS = new Map< string, AdminThemeColors >( [
	[ 'modern', DEFAULT_THEME_COLORS ],
	[ 'fresh', { primary: '#006daa', background: '#121618' } ],
	[ 'midnight', { primary: '#bf332b', background: '#111416' } ],
	[ 'coffee', { primary: '#916745', background: '#5b534d' } ],
	[ 'ocean', { primary: '#567958', background: '#5f787f' } ],
	[ 'blue', { primary: '#437aa8', background: '#24567e' } ],
	[ 'ectoplasm', { primary: '#606e00', background: '#544769' } ],
	[ 'sunrise', { primary: '#ad631e', background: '#933330' } ],
	[ 'light', { primary: '#007cba', background: '#eaeeed' } ],
] );

/**
 * Background color that seeds a `ThemeProvider` (`color.background`) for the
 * light content area of an admin app, and for UI that belongs to it, such as
 * portaled popovers and modals. It matches the `ThemeProvider` default
 * background seed.
 */
export const ADMIN_CONTENT_BACKGROUND = '#fcfcfc';

/**
 * Reads the active WordPress admin color scheme from the `admin-color-*` body
 * class and returns its primary and background colors. Intended to seed a
 * `ThemeProvider` (`color` prop) so the design system matches the user's chosen
 * admin color scheme.
 *
 * @return The primary and background colors for the active admin color scheme.
 */
export function getAdminThemeColors(): AdminThemeColors {
	const scheme =
		document.body.className.match( /admin-color-([\w-]+)/ )?.[ 1 ] ??
		'modern';

	return ADMIN_THEME_COLORS.get( scheme ) ?? DEFAULT_THEME_COLORS;
}
