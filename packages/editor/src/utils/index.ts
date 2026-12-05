import type { ReactElement } from 'react';
import { privateApis as coreDataPrivateApis } from '@wordpress/core-data';
import deprecated from '@wordpress/deprecated';
import mediaUpload from './media-upload';
import { unlock } from '../lock-unlock';

export { mediaUpload };
export { cleanForSlug } from './url';

/**
 * Helper function to retrieve the corresponding icon by area name.
 *
 * @deprecated since 7.2. Use the icons from `@wordpress/icons` directly.
 *
 * @param      areaOrIconName The area name (e.g., 'header', 'navigation-overlay').
 *
 * @return The corresponding icon.
 */
export function getTemplatePartIcon( areaOrIconName?: string ): ReactElement {
	deprecated( 'wp.editor.getTemplatePartIcon', {
		since: '7.2',
		alternative: 'icons from `@wordpress/icons`',
	} );
	return unlock( coreDataPrivateApis ).getTemplatePartIcon( areaOrIconName );
}
