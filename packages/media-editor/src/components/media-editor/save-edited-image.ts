import apiFetch from '@wordpress/api-fetch';
import { store as coreStore } from '@wordpress/core-data';
import type { createRegistry } from '@wordpress/data';
import type { ImageEditModifier } from '@wordpress/upload-media';
import type { Media } from '../media-editor-provider';
import {
	editImageClientSide,
	getEditedAttachmentData,
} from './edit-image-client-side';

type WPDataRegistry = ReturnType< typeof createRegistry >;

type PendingEdits = Record< string, unknown > | undefined;

// Details-tab edits are bundled into the `/edit` request. Core's endpoint
// only accepts this allowlist.
const METADATA_EDIT_KEYS = [
	'title',
	'caption',
	'description',
	'alt_text',
	'post',
] as const;

/**
 * Picks the pending Details-tab edits the `/edit` endpoint accepts.
 *
 * The endpoint doesn't carry `post_parent` across to the new attachment,
 * so the source's `post` is sent when it hasn't been edited. An explicit
 * `0` (unattached) is kept.
 *
 * @param pendingEdits Unsaved attachment edits from core-data.
 * @param media        Source attachment record.
 * @return Fields for the `/edit` request.
 */
export function getMetadataEdits(
	pendingEdits: PendingEdits,
	media?: Media | null
): Record< string, unknown > {
	const metadataEdits: Record< string, unknown > = {};
	for ( const key of METADATA_EDIT_KEYS ) {
		if ( pendingEdits && key in pendingEdits ) {
			metadataEdits[ key ] = pendingEdits[ key ];
		}
	}
	if ( ! ( 'post' in metadataEdits ) && media?.post !== undefined ) {
		metadataEdits.post = media.post;
	}
	return metadataEdits;
}

interface SaveEditedImageArgs {
	registry: WPDataRegistry;
	id: number;
	url?: string;
	media?: Media | null;
	modifiers: ImageEditModifier[];
}

/**
 * Applies edits to an attachment's image and saves the result as a new
 * attachment.
 *
 * The edits run in the browser when client-side media processing is
 * available, which keeps what the server-side image editors drop (an
 * UltraHDR gain map, for one). Otherwise they go to the REST `/edit`
 * endpoint. Either way the new attachment record ends up in the core-data
 * store, and pending Details-tab edits of the source are carried across.
 *
 * @param $0
 * @param $0.registry  Data registry.
 * @param $0.id        ID of the attachment being edited.
 * @param $0.url       URL of the attachment's file.
 * @param $0.media     Attachment record being edited.
 * @param $0.modifiers Edits to apply, in order.
 * @return The new attachment record.
 */
export async function saveEditedImage( {
	registry,
	id,
	url,
	media,
	modifiers,
}: SaveEditedImageArgs ): Promise< Media | undefined > {
	const pendingEdits = registry
		.select( coreStore )
		.getEntityRecordNonTransientEdits(
			'postType',
			'attachment',
			id
		) as PendingEdits;

	const editedId = media
		? await editImageClientSide( {
				registry,
				media,
				modifiers,
				additionalData: getEditedAttachmentData( pendingEdits, media ),
			} )
		: null;

	if ( editedId ) {
		// The upload transport has already cleared any stale record for this
		// ID, so this fetches the finalized attachment, with its sub-sizes.
		return ( await registry
			.resolveSelect( coreStore )
			.getEntityRecord( 'postType', 'attachment', editedId ) ) as
			Media | undefined;
	}

	const saved = ( await apiFetch( {
		path: `/wp/v2/media/${ id }/edit`,
		method: 'POST',
		data: {
			src: url,
			modifiers,
			...getMetadataEdits( pendingEdits, media ),
		},
	} ) ) as Media | undefined;

	if ( saved ) {
		registry
			.dispatch( coreStore )
			.receiveEntityRecords(
				'postType',
				'attachment',
				saved,
				undefined,
				true
			);
	}

	return saved;
}
