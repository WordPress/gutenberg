import apiFetch from '@wordpress/api-fetch';
import { useDispatch, useRegistry } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { useCallback, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { getImageEdit, mapImageEdit } from '@wordpress/image-editor';
import type { Media } from '../media-editor-provider';
import type { MediaEditorSession } from '../../state';

/**
 * A single modifier in the Core REST `/edit` payload. Order is
 * significant — the server applies modifiers sequentially (see
 * `WP_REST_Attachments_Controller::edit_media_item`).
 *
 * Shape/units:
 *   - `flip`:   booleans per axis.
 *   - `rotate`: `angle` in degrees, clockwise-positive (matches the
 *     image editor's own convention; Core negates it internally for
 *     `WP_Image_Editor::rotate`, which is counterclockwise-positive).
 *   - `crop`:   percentages (0–100) of the image's dimensions **at the
 *     moment the crop is applied**. Because modifiers are applied in
 *     order, after a preceding `rotate` the server's
 *     `WP_Image_Editor::get_size()` reports the full post-rotate AABB,
 *     so the percentages are of that AABB. Origin is top-left.
 */
type Modifier =
	| {
			type: 'flip';
			args: { flip: { horizontal: boolean; vertical: boolean } };
	  }
	| { type: 'rotate'; args: { angle: number } }
	| {
			type: 'crop';
			args: { left: number; top: number; width: number; height: number };
	  };

// Details-tab edits are bundled into transformed `/edit` requests. Core's
// endpoint only accepts this whitelist.
const METADATA_EDIT_KEYS = [
	'title',
	'caption',
	'description',
	'alt_text',
	'post',
] as const;

// Scope media editor snackbars so they don't leak into the host editor/page.
export const MEDIA_EDITOR_NOTICES_CONTEXT = 'media-editor';

type PendingMetadataEdits = Record< string, unknown > | undefined;

/**
 * Where a save puts the edited image. `copy` creates a new attachment (core's
 * `/edit`); `replace` keeps this attachment and swaps its file, as the classic
 * Edit Media screen does.
 */
export type MediaEditorSaveMode = 'copy' | 'replace';

export interface MediaEditorSaveResult {
	id: number;
	url?: string;
	media: Media;
	previous?: {
		id: number;
		url?: string;
	};
}

interface UseSaveMediaEditorArgs {
	session: MediaEditorSession;
	id: number;
	isImage: boolean;
	media?: Media | null;
	onSaved?: ( result: MediaEditorSaveResult ) => void;
	/** @default 'copy' */
	saveMode?: MediaEditorSaveMode;
	/**
	 * When another image has replaced the edited one via "Restore original",
	 * the save targets the replacement. In `copy` mode that is the edit root,
	 * another attachment:
	 * - with no fresh crop, the block is repointed at it and any changed
	 *   details are saved there (no `/edit`);
	 * - with a fresh crop, `/edit` runs against its id and url.
	 * In `replace` mode it is this attachment's backed-up original file:
	 * - with no fresh crop, its bytes are sent back as the attachment's file;
	 * - with a fresh crop, `/edit` crops from it.
	 */
	replacementSource?: {
		id: number;
		url?: string;
		media: Media;
	};
}

interface UseSaveMediaEditorReturn {
	isSaving: boolean;
	save: () => Promise< void >;
}

function getCropModifiers( session: MediaEditorSession ): Modifier[] {
	if ( ! session.hasOutputEdits ) {
		return [];
	}
	const edit = getImageEdit( session.imageEditor.state );
	if ( ! edit ) {
		return [];
	}

	// Core applies modifiers in the order they arrive.
	return mapImageEdit< Modifier >( edit, {
		flip: ( flip ) => ( { type: 'flip', args: { flip } } ),
		rotation: ( angle ) => ( { type: 'rotate', args: { angle } } ),
		crop: ( { x, y, width, height } ) => ( {
			type: 'crop',
			args: {
				left: x * 100,
				top: y * 100,
				width: width * 100,
				height: height * 100,
			},
		} ),
	} );
}

function getMetadataEdits(
	pendingEdits: PendingMetadataEdits,
	media: Media | null | undefined,
	saveMode: MediaEditorSaveMode
): Record< string, unknown > {
	const metadataEdits: Record< string, unknown > = {};
	for ( const key of METADATA_EDIT_KEYS ) {
		if ( pendingEdits && key in pendingEdits ) {
			metadataEdits[ key ] = pendingEdits[ key ];
		}
	}
	// In copy mode `/edit` creates a new attachment for the crop and doesn't
	// inherit `post_parent` from the source (unlike title/caption/etc.), so
	// carry the existing value across when the user hasn't explicitly edited
	// it. Use a defined-check so an explicit `0` (unattached) is preserved.
	// In replace mode the attachment keeps its own.
	if (
		saveMode === 'copy' &&
		! ( 'post' in metadataEdits ) &&
		media?.post !== undefined
	) {
		metadataEdits.post = media.post;
	}
	return metadataEdits;
}

/**
 * Sends a file's bytes back as the attachment's own file, the in-place
 * equivalent of "Restore original": the same raw-body request as creating an
 * attachment, on the item route.
 *
 * @param id  The attachment to replace the file of.
 * @param url URL of the file to send back, the backed-up original.
 * @return The updated attachment, in the edit context.
 */
async function replaceAttachmentFile(
	id: number,
	url: string
): Promise< Media > {
	const response = await window.fetch( url, { cache: 'no-store' } );
	if ( ! response.ok ) {
		throw new Error( __( 'The original image could not be loaded.' ) );
	}
	const blob = await response.blob();
	const filename = new URL( url, window.location.href ).pathname
		.split( '/' )
		.pop();
	return ( await apiFetch( {
		path: `/wp/v2/media/${ id }`,
		method: 'PUT',
		body: blob,
		headers: {
			'Content-Type': blob.type,
			'Content-Disposition': `attachment; filename=${ filename }`,
		},
	} ) ) as Media;
}

export function useSaveMediaEditor( {
	session,
	id,
	isImage,
	media,
	onSaved,
	saveMode = 'copy',
	replacementSource,
}: UseSaveMediaEditorArgs ): UseSaveMediaEditorReturn {
	const registry = useRegistry();
	const {
		clearEntityRecordEdits,
		receiveEntityRecords,
		saveEditedEntityRecord,
	} = useDispatch( coreStore );
	const { createErrorNotice, removeAllNotices } = useDispatch( noticesStore );
	const [ isSaving, setIsSaving ] = useState( false );

	const save = useCallback( async () => {
		removeAllNotices( 'snackbar', MEDIA_EDITOR_NOTICES_CONTEXT );
		setIsSaving( true );
		try {
			let saved: Media | null | undefined;
			const modifiers = getCropModifiers( session );

			// A replacement retargets the save; without one the current
			// attachment is both source and target as before.
			const targetId = replacementSource?.id ?? id;
			const targetUrl = replacementSource?.url ?? media?.source_url;
			const targetMedia = replacementSource?.media ?? media;

			// Both a fresh crop and a bare replacement swap the block's image,
			// so both offer an Undo back to the current attachment.
			const previous =
				( modifiers.length > 0 || replacementSource ) && media
					? {
							id,
							url: media.source_url,
						}
					: undefined;

			if ( modifiers.length > 0 ) {
				const pendingEdits = registry
					.select( coreStore )
					.getEntityRecordNonTransientEdits(
						'postType',
						'attachment',
						targetId
					) as PendingMetadataEdits;
				const metadataEdits = getMetadataEdits(
					pendingEdits,
					targetMedia,
					saveMode
				);

				saved = ( await apiFetch( {
					path: `/wp/v2/media/${ targetId }/edit`,
					method: 'POST',
					data: {
						src: targetUrl,
						modifiers,
						// Core's default; left out so copy requests are
						// unchanged.
						...( saveMode === 'replace'
							? { mode: 'replace' }
							: {} ),
						...metadataEdits,
					},
				} ) ) as Media;

				if ( saved ) {
					receiveEntityRecords(
						'postType',
						'attachment',
						saved,
						undefined,
						true
					);
					// The request carried the pending details, whichever
					// attachment it saved them to.
					clearEntityRecordEdits(
						'postType',
						'attachment',
						targetId
					);
				}
			} else if ( replacementSource && saveMode === 'replace' ) {
				// Restoring the backed-up original with no crop: send its
				// bytes back as this attachment's file, then save any changed
				// details separately, since a raw body carries no fields.
				saved = await replaceAttachmentFile(
					targetId,
					replacementSource.url ?? ''
				);
				receiveEntityRecords(
					'postType',
					'attachment',
					saved,
					undefined,
					true
				);
				if (
					registry
						.select( coreStore )
						.hasEditsForEntityRecord(
							'postType',
							'attachment',
							targetId
						)
				) {
					saved = ( await saveEditedEntityRecord(
						'postType',
						'attachment',
						targetId,
						{ throwOnError: true }
					) ) as Media | undefined;
				}
			} else if (
				replacementSource &&
				! registry
					.select( coreStore )
					.hasEditsForEntityRecord(
						'postType',
						'attachment',
						targetId
					)
			) {
				// A bare replacement only repoints the block. The replacement
				// already exists and has no changes to persist.
				saved = replacementSource.media;
			} else {
				saved = ( await saveEditedEntityRecord(
					'postType',
					'attachment',
					targetId,
					{ throwOnError: true }
				) ) as Media | undefined;
			}

			const next = ( saved ?? targetMedia ) as Media | null;

			if ( next && next.id ) {
				if ( next.id === id ) {
					session.reset();
				}
				onSaved?.( {
					id: next.id,
					url: next.source_url,
					media: next,
					previous,
				} );
			}
		} catch ( error ) {
			const message =
				error instanceof Error
					? error.message
					: ( ( error as { message?: string } )?.message ??
						__( 'An unknown error occurred.' ) );
			createErrorNotice(
				isImage
					? sprintf(
							/* translators: %s: Error message. */
							__( 'Could not save image. %s' ),
							message
						)
					: sprintf(
							/* translators: %s: Error message. */
							__( 'Could not save media. %s' ),
							message
						),
				{
					type: 'snackbar',
					context: MEDIA_EDITOR_NOTICES_CONTEXT,
				}
			);
		} finally {
			setIsSaving( false );
		}
	}, [
		clearEntityRecordEdits,
		createErrorNotice,
		id,
		isImage,
		media,
		onSaved,
		receiveEntityRecords,
		registry,
		removeAllNotices,
		replacementSource,
		saveEditedEntityRecord,
		saveMode,
		session,
	] );

	return { isSaving, save };
}
