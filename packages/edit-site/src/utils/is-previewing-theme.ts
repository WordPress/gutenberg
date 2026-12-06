import { getQueryArg } from '@wordpress/url';

export function isPreviewingTheme() {
	return !! getQueryArg( window.location.href, 'wp_theme_preview' );
}

/**
 * @return Currently previewing theme.
 */
export function currentlyPreviewingTheme(): ReturnType<
	typeof getQueryArg
> | null {
	if ( isPreviewingTheme() ) {
		return getQueryArg( window.location.href, 'wp_theme_preview' );
	}
	return null;
}
