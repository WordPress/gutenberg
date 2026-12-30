import apiFetch from '@wordpress/api-fetch';
import { __, _n, sprintf } from '@wordpress/i18n';
import type { ImageVersion } from './types';

/**
 * Returns the text that says how many edits an image has.
 *
 * @param versions Every version of the image.
 */
export function getEditCountLabel( versions: ImageVersion[] ): string {
	const count = versions.filter( ( { isOriginal } ) => ! isOriginal ).length;

	return sprintf(
		/* translators: %d: Number of edits made to an image. */
		_n( '%d edit', '%d edits', count ),
		count
	);
}

/**
 * Makes an attachment the current version of its image.
 *
 * @param id Attachment ID.
 * @return Every version of the image, updated.
 */
export async function saveCurrentVersion(
	id: number
): Promise< ImageVersion[] > {
	return apiFetch< ImageVersion[] >( {
		path: `/wp/v2/media/${ id }/current-version`,
		method: 'POST',
	} );
}

/**
 * Returns a message to show for a failed request.
 *
 * @param error What the request rejected with, which may not be an `Error`.
 */
export function getErrorMessage( error: unknown ): string {
	const message = ( error as { message?: unknown } | null )?.message;

	return typeof message === 'string' && message
		? message
		: __( 'The current version could not be changed. Please try again.' );
}
