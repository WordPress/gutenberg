import type { EntityConfig } from '../types';

/**
 * Post types whose records are keyed `{theme}//{slug}`.
 */
const TEMPLATE_POST_TYPES = [ 'wp_template', 'wp_template_part' ];

/**
 * Returns the REST path of a record, or of the collection without an ID.
 *
 * Template keys (`theme//slug`) are sent as `theme/slug`, since some servers
 * redirect double slashes and drop the request body. The server restores them
 * in `WP_REST_Templates_Controller::_sanitize_template_id()`.
 *
 * @param entityConfig Entity config.
 * @param recordId     Record ID.
 * @return The REST path.
 */
export default function getEntityRecordPath(
	entityConfig: Pick< EntityConfig, 'kind' | 'name' | 'baseURL' >,
	recordId?: string | number | null
): string {
	const { kind, name, baseURL } = entityConfig;
	if ( ! recordId ) {
		return baseURL;
	}
	const key =
		kind === 'postType' &&
		TEMPLATE_POST_TYPES.includes( name ) &&
		typeof recordId === 'string'
			? recordId.replace( '//', '/' )
			: recordId;
	return `${ baseURL }/${ key }`;
}
