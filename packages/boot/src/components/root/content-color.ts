import { ADMIN_CONTENT_BACKGROUND } from '@wordpress/admin-ui';

/**
 * Seeds the root provider, the content surfaces, and the snackbars that float
 * over them with the content background color instead of the admin color
 * scheme's. Nested providers inherit the admin scheme's primary color.
 */
export const CONTENT_COLOR = { background: ADMIN_CONTENT_BACKGROUND };
