import apiFetch from '@wordpress/api-fetch';
import { select } from '@wordpress/data';
import {
	transformAttachment,
	type Attachment,
	type RestAttachment,
} from '@wordpress/media-utils';
import { store as editorStore } from '../../store';

const noop = () => {};

interface MediaSideloadFromUrlArgs {
	url: string;
	onSuccess?: ( attachment: Attachment ) => void;
	onError?: ( message: unknown ) => void;
}

interface CurrentPost {
	id?: number | string;
	wp_id?: number;
}

/**
 * Sideloads an external image into the media library from its URL.
 *
 * The server downloads the remote file, which avoids a cross-origin browser
 * fetch that fails when the editor is cross-origin isolated. Since the server
 * owns the upload it also generates sub-sizes, as with a regular upload.
 *
 * @param $0           Parameters object.
 * @param $0.url       URL of the external image to sideload.
 * @param $0.onSuccess Function called with the new attachment on success.
 * @param $0.onError   Function called with an error message on failure.
 */
export default function mediaSideloadFromUrl( {
	url,
	onSuccess,
	onError = noop,
}: MediaSideloadFromUrlArgs ) {
	const currentPost = select( editorStore ).getCurrentPost() as
		CurrentPost | undefined;
	// Templates and template parts store their numerical ID in `wp_id`.
	const currentPostId =
		typeof currentPost?.id === 'number'
			? currentPost.id
			: currentPost?.wp_id;
	const postData = currentPostId ? { post: currentPostId } : {};

	apiFetch< RestAttachment >( {
		path: '/wp/v2/media',
		method: 'POST',
		data: {
			url,
			...postData,
		},
	} )
		.then( ( attachment ) => {
			onSuccess?.( transformAttachment( attachment ) );
		} )
		.catch( ( error: { message?: string } ) => {
			onError( error?.message || error );
		} );
}
