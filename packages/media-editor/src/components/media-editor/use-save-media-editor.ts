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
	 * When another attachment has replaced the edited one (the edit root, via
	 * "Restore original" in `copy` mode), the save targets the replacement:
	 * - with no fresh crop, the block is repointed at it and any changed
	 *   details are saved there (no `/edit`);
	 * - with a fresh crop, `/edit` runs against its id and url.
	 * In `replace` mode restoring is a request of its own, see
	 * `restoreOriginal`, so there is never a replacement.
	 */
	replacementSource?: {
		id: number;
		url?: string;
		media: Media;
	};
}

interface UseSaveMediaEditorReturn {
	/** True while a save or a restore is in flight. */
	isSaving: boolean;
	save: () => Promise< void >;
	/**
	 * Puts back the original that an in-place edit replaced, through `/edit`'s
	 * `restore` mode. Available when the attachment carries the
	 * `wp:action-restore-original` link.
	 */
	restoreOriginal: () => Promise< void >;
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
	media?: Media | null
): Record< string, unknown > {
	const metadataEdits: Record< string, unknown > = {};
	for ( const key of METADATA_EDIT_KEYS ) {
		if ( pendingEdits && key in pendingEdits ) {
			metadataEdits[ key ] = pendingEdits[ key ];
		}
	}
	// The `/edit` endpoint creates a new attachment for the crop and doesn't
	// inherit `post_parent` from the source (unlike title/caption/etc.), so
	// carry the existing value across when the user hasn't explicitly edited
	// it. Use a defined-check so an explicit `0` (unattached) is preserved.
	if ( ! ( 'post' in metadataEdits ) && media?.post !== undefined ) {
		metadataEdits.post = media.post;
	}
	return metadataEdits;
}

/**
 * The message of a failed request, for a notice. A REST error is a plain
 * object, not an `Error`.
 *
 * @param error The rejection.
 * @return The message to show.
 */
function getErrorMessage( error: unknown ): string {
	return error instanceof Error
		? error.message
		: ( ( error as { message?: string } )?.message ??
				__( 'An unknown error occurred.' ) );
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
					targetMedia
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
			const message = getErrorMessage( error );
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

	const restoreOriginal = useCallback( async () => {
		removeAllNotices( 'snackbar', MEDIA_EDITOR_NOTICES_CONTEXT );
		setIsSaving( true );
		try {
			const restored = ( await apiFetch( {
				path: `/wp/v2/media/${ id }/edit`,
				method: 'POST',
				// `/edit` requires a `src`.
				data: { src: media?.source_url, mode: 'restore' },
			} ) ) as Media;
			// Restoring discards pending edits, but only once it has worked,
			// so a failed request leaves them in place.
			clearEntityRecordEdits( 'postType', 'attachment', id );
			// The canvas reloads from the restored record's URL.
			receiveEntityRecords(
				'postType',
				'attachment',
				restored,
				undefined,
				true
			);
		} catch ( error ) {
			createErrorNotice(
				sprintf(
					/* translators: %s: Error message. */
					__( 'Could not restore the original image. %s' ),
					getErrorMessage( error )
				),
				{ type: 'snackbar', context: MEDIA_EDITOR_NOTICES_CONTEXT }
			);
		} finally {
			setIsSaving( false );
		}
	}, [
		clearEntityRecordEdits,
		createErrorNotice,
		id,
		media?.source_url,
		receiveEntityRecords,
		removeAllNotices,
	] );

	return { isSaving, save, restoreOriginal };
}
