/**
 * Post types whose records are keyed `{theme}//{slug}`.
 */
const TEMPLATE_POST_TYPES = [ 'wp_template', 'wp_template_part' ];

/**
 * Returns the record key to use in a REST path.
 *
 * Template keys (`theme//slug`) are sent as `theme/slug`, since some servers
 * redirect double slashes, which drops a save's body. The REST API restores
 * the double slash.
 *
 * @param kind Entity kind.
 * @param name Entity name.
 * @param key  Entity record key.
 * @return The key to use in a REST path.
 */
export default function getRecordPathKey< K >(
	kind: string,
	name: string,
	key: K
): K | string {
	if (
		kind === 'postType' &&
		TEMPLATE_POST_TYPES.includes( name ) &&
		typeof key === 'string'
	) {
		return key.replace( '//', '/' );
	}
	return key;
}
