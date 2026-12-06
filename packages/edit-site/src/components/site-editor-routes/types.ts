import type { Theme } from '@wordpress/core-data';

/**
 * The site data provided by the site editor route area resolvers.
 */
export interface SiteData {
	currentTheme?: Theme< 'edit' > | null;
	editorSettings?: Record< string, unknown >;
}
