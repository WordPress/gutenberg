import { useDispatch, useRegistry } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { useCallback, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { getImageEdit, mapImageEdit } from '@wordpress/image-editor';
import type { ImageEditModifier } from '@wordpress/upload-media';
import type { Media } from '../media-editor-provider';
import type { MediaEditorSession } from '../../state';
import { saveEditedImage } from './save-edited-image';

// Scope media editor snackbars so they don't leak into the host editor/page.
export const MEDIA_EDITOR_NOTICES_CONTEXT = 'media-editor';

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
	/**
	 * When another attachment has replaced the edited one (today, the original
	 * via "Restore original image"), the save targets the replacement:
	 * - with no fresh crop, the block is repointed at the replacement and any
	 *   changed details are saved there (no `/edit`);
	 * - with a fresh crop, `/edit` runs against the replacement's id and url.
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

/**
 * Maps the session's image edit to modifiers for the REST `/edit` endpoint.
 *
 * Crop percentages refer to the image as it is when the crop is applied,
 * so after a rotation they refer to the rotated bounding box.
 *
 * @param session Media editor session.
 * @return Modifiers, in the order they apply.
 */
function getCropModifiers( session: MediaEditorSession ): ImageEditModifier[] {
	if ( ! session.hasOutputEdits ) {
		return [];
	}
	const edit = getImageEdit( session.imageEditor.state );
	if ( ! edit ) {
		return [];
	}

	// Core applies modifiers in the order they arrive.
	return mapImageEdit< ImageEditModifier >( edit, {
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

export function useSaveMediaEditor( {
	session,
	id,
	isImage,
	media,
	onSaved,
	replacementSource,
}: UseSaveMediaEditorArgs ): UseSaveMediaEditorReturn {
	const registry = useRegistry();
	const { clearEntityRecordEdits, saveEditedEntityRecord } =
		useDispatch( coreStore );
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
				saved = await saveEditedImage( {
					registry,
					id: targetId,
					url: targetUrl,
					media: targetMedia,
					modifiers,
				} );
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

			if ( next && next.id !== targetId ) {
				clearEntityRecordEdits( 'postType', 'attachment', targetId );
			}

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
		registry,
		removeAllNotices,
		replacementSource,
		saveEditedEntityRecord,
		session,
	] );

	return { isSaving, save };
}
