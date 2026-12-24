import type { Theme } from '@wordpress/core-data';

/**
 * The site data provided by the site editor route area resolvers.
 */
export interface SiteData {
	currentTheme?: Theme< 'edit' > | null;
	editorSettings?: Record< string, unknown >;
}

/**
 * The site data once the current theme has loaded.
 */
export interface LoadedSiteData extends SiteData {
	currentTheme: Theme< 'edit' >;
}

/**
 * The arguments of a route area or width resolver.
 */
export interface RouteAreaProps {
	siteData: SiteData;
	query: Record< string, string | undefined >;
}
