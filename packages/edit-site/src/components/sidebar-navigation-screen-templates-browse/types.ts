import type { WpTemplate } from '@wordpress/core-data';

/**
 * The templates endpoint returns `original_source`, which the `WpTemplate`
 * entity type does not declare.
 */
export type TemplateWithSource = WpTemplate & {
	original_source?: 'theme' | 'plugin' | 'site' | 'user';
};

/**
 * The source of the templates of each author, keyed by the author text.
 */
export type AuthorSourceMap = Record<
	string,
	NonNullable< TemplateWithSource[ 'original_source' ] >
>;
