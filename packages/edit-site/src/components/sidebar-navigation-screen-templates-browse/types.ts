import type { WpTemplate } from '@wordpress/core-data';

/**
 * The templates endpoint returns `original_source`, which the `WpTemplate`
 * entity type does not declare.
 */
export type TemplateWithSource = WpTemplate & { original_source?: string };
