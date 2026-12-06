import { DEFAULT_THEME_SETTINGS } from '@wordpress/theme';

/**
 * Seeds the root provider, the content surfaces, and the snackbars that float
 * over them with the default background color instead of the admin color
 * scheme's. Nested providers inherit the admin scheme's primary color.
 */
export const CONTENT_COLOR = {
	background: DEFAULT_THEME_SETTINGS.color.background,
};
