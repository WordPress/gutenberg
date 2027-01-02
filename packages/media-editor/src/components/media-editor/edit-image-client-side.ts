import type { createRegistry } from '@wordpress/data';
import {
	ErrorCode,
	isClientSideMediaSupported,
	store as uploadStore,
	UploadError,
	type ImageEditModifier,
} from '@wordpress/upload-media';
import type { Media } from '../media-editor-provider';

type WPDataRegistry = ReturnType< typeof createRegistry >;

/**
 * Attachment fields the REST `/edit` endpoint copies from the source
 * attachment onto the edited one. The upload endpoint copies nothing, so
 * the client-side path has to carry them across itself.
 */
const COPIED_FIELDS = [
	'title',
	'caption',
	'description',
	'alt_text',
] as const;

/**
 * Edits the browser can apply. A save with any other edit goes to the
 * `/edit` endpoint as a whole.
 */
const CLIENT_SIDE_MODIFIERS: ImageEditModifier[ 'type' ][] = [
	'flip',
	'rotate',
];

type PendingEdits = Record< string, unknown > | undefined;

/**
 * Error codes `addEditedImage` reports before anything reaches the server:
 * a failed edit, or a file the queue's validation rejects. The `/edit`
 * endpoint can still try those.
 */
const PRE_UPLOAD_ERROR_CODES: string[] = [
	ErrorCode.IMAGE_EDIT_ERROR,
	ErrorCode.EMPTY_FILE,
	ErrorCode.MIME_TYPE_NOT_SUPPORTED,
	ErrorCode.MIME_TYPE_NOT_ALLOWED_FOR_USER,
];

/**
 * Reads the raw value of an attachment field that the REST API may return
 * either as a string or as a `{ raw, rendered }` object.
 *
 * @param value Field value.
 * @return The raw string, or undefined when there is none.
 */
function getRawValue( value: unknown ): string | undefined {
	if ( typeof value === 'string' ) {
		return value;
	}
	if ( value && typeof value === 'object' ) {
		const { raw, rendered } = value as { raw?: string; rendered?: string };
		return raw ?? rendered;
	}
	return undefined;
}

/**
 * Whether the upload queue can process an image edit in the browser.
 *
 * Requires both browser support for client-side media processing and a
 * queue wired to a server transport that can sideload sub-sizes and
 * finalize the attachment, which the block editor provider sets up when
 * client-side media processing is enabled. Elsewhere (for example the
 * standalone media editor page) the edit stays on the server. Also checks
 * for `addEditedImage`, since `@wordpress/upload-media` is a separate
 * script and may be an older version without it.
 *
 * @param registry Data registry.
 * @return Whether edits can be processed client-side.
 */
export function canEditImageClientSide( registry: WPDataRegistry ): boolean {
	if ( ! isClientSideMediaSupported() ) {
		return false;
	}
	if (
		typeof registry.dispatch( uploadStore )?.addEditedImage !== 'function'
	) {
		return false;
	}
	const settings = registry.select( uploadStore ).getSettings();
	return (
		typeof settings?.mediaSideload === 'function' &&
		typeof settings?.mediaFinalize === 'function'
	);
}

/**
 * Resolves the URL of the attachment's original (full-size) file.
 *
 * `source_url` points at the `-scaled` copy when the upload exceeded the
 * big image size threshold; `media_details.original_image` then names the
 * unscaled file alongside it. Edits are applied to that original, as the
 * REST `/edit` endpoint does.
 *
 * @param media Attachment record.
 * @return The original file URL, or undefined when the record has none.
 */
export function getOriginalImageUrl( media: Media ): string | undefined {
	const sourceUrl = media.source_url;
	if ( ! sourceUrl ) {
		return undefined;
	}
	const originalImage = media.media_details?.original_image;
	if ( typeof originalImage === 'string' && originalImage ) {
		// Swap the last path segment only; a query string may contain `/`.
		const suffixStart = sourceUrl.search( /[?#]/ );
		const path =
			suffixStart === -1 ? sourceUrl : sourceUrl.slice( 0, suffixStart );
		const suffix = suffixStart === -1 ? '' : sourceUrl.slice( suffixStart );
		return path.replace( /[^/]+$/, originalImage ) + suffix;
	}
	return sourceUrl;
}

/**
 * Builds the request data for the edited attachment.
 *
 * Pending Details-tab edits win; anything not edited is copied from the
 * source attachment, matching what the REST `/edit` endpoint does for its
 * new attachment. `post` is carried across explicitly so an unattached
 * source (`null` or `0`) stays unattached.
 *
 * @param pendingEdits Unsaved attachment edits from core-data.
 * @param media        Source attachment record.
 * @return Additional data for the upload request.
 */
export function getEditedAttachmentData(
	pendingEdits: PendingEdits,
	media: Media
): Record< string, unknown > {
	const data: Record< string, unknown > = {};
	for ( const key of COPIED_FIELDS ) {
		const value = getRawValue(
			pendingEdits && key in pendingEdits
				? pendingEdits[ key ]
				: media[ key ]
		);
		if ( value !== undefined ) {
			data[ key ] = value;
		}
	}
	const post =
		pendingEdits && 'post' in pendingEdits ? pendingEdits.post : media.post;
	// The REST API returns `null` for an unattached attachment but only
	// accepts an integer, so send the `0` it uses for "unattached".
	if ( post === null || post === 0 ) {
		data.post = 0;
	} else if ( post !== undefined ) {
		data.post = post;
	}
	// Relates the new attachment to its source, as the `/edit` endpoint's
	// `parent_image` metadata does.
	if ( media.id ) {
		data.parent_image = media.id;
	}
	return data;
}

/**
 * Downloads the attachment's original file.
 *
 * @param media Attachment record.
 * @return The file, or null when it could not be fetched.
 */
async function fetchOriginalImage( media: Media ): Promise< File | null > {
	const url = getOriginalImageUrl( media );
	if ( ! url ) {
		return null;
	}
	try {
		const response = await fetch( url );
		if ( ! response.ok ) {
			return null;
		}
		const blob = await response.blob();
		const fileName = decodeURIComponent(
			url.split( /[?#]/ )[ 0 ].split( '/' ).pop() ?? 'image'
		);
		return new File( [ blob ], fileName, {
			type: media.mime_type || blob.type,
		} );
	} catch {
		return null;
	}
}

interface EditImageClientSideArgs {
	registry: WPDataRegistry;
	media: Media;
	modifiers: ImageEditModifier[];
	additionalData: Record< string, unknown >;
}

/**
 * Applies edits to an attachment's image in the browser and uploads the
 * result as a new attachment through the upload queue.
 *
 * Resolves to `null` whenever the client-side path is unavailable or fails
 * before anything reaches the server, so the caller can fall back to the
 * REST `/edit` endpoint. Rejects when the upload itself fails.
 *
 * @param $0
 * @param $0.registry       Data registry.
 * @param $0.media          Attachment record being edited.
 * @param $0.modifiers      Edits to apply, in order.
 * @param $0.additionalData Fields for the new attachment.
 * @return The new attachment's ID, or null to fall back to the server.
 */
export async function editImageClientSide( {
	registry,
	media,
	modifiers,
	additionalData,
}: EditImageClientSideArgs ): Promise< number | null > {
	if ( ! media.id || ! canEditImageClientSide( registry ) ) {
		return null;
	}

	if (
		! modifiers.every( ( { type } ) =>
			CLIENT_SIDE_MODIFIERS.includes( type )
		)
	) {
		return null;
	}

	const file = await fetchOriginalImage( media );
	if ( ! file ) {
		return null;
	}

	return new Promise< number | null >( ( resolve, reject ) => {
		void registry.dispatch( uploadStore ).addEditedImage( {
			file,
			modifiers,
			sourceAttachmentId: media.id,
			additionalData,
			onSuccess: ( [ attachment ] ) => {
				if ( attachment?.id ) {
					resolve( attachment.id );
				} else {
					reject(
						new Error( 'Upload did not return an attachment' )
					);
				}
			},
			onError: ( error ) => {
				// Nothing was uploaded, so the server can still try.
				if (
					error instanceof UploadError &&
					PRE_UPLOAD_ERROR_CODES.includes( error.code )
				) {
					resolve( null );
					return;
				}
				// The editor's upload transport reports only the message.
				reject(
					typeof error === 'string' ? new Error( error ) : error
				);
			},
		} );
	} );
}
