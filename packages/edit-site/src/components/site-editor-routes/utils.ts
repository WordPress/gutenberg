import type { LoadedSiteData, SiteData } from './types';

/**
 * Check if the current theme data has been loaded from the REST API.
 *
 * @param siteData - The site data provided by the site editor route area resolvers.
 * @return True if the theme data is available, false otherwise.
 */
export function isThemeDataLoaded(
	siteData: SiteData
): siteData is LoadedSiteData {
	return (
		siteData.currentTheme !== undefined && siteData.currentTheme !== null
	);
}

/**
 * Check if the classic theme supports the stylebook.
 *
 * @param siteData - The site data provided by the site editor route area resolvers.
 * @return True if the stylebook is supported, false otherwise.
 */
export function isClassicThemeWithStyleBookSupport( siteData: SiteData ) {
	const isBlockTheme = siteData.currentTheme?.is_block_theme;
	const supportsEditorStyles =
		siteData.currentTheme?.theme_supports[ 'editor-styles' ];
	// This is a temp solution until the has_theme_json value is available for the current theme.
	const hasThemeJson = siteData.editorSettings?.supportsLayout;
	return ! isBlockTheme && ( supportsEditorStyles || hasThemeJson );
}
