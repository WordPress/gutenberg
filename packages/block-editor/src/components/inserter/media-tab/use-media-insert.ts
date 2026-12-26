import { useCallback, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { cloneBlock } from '@wordpress/blocks';
import { useSelect, useDispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import { isBlobURL } from '@wordpress/blob';
import { getFilename } from '@wordpress/url';
import type { Block } from '@wordpress/blocks';
import { store as blockEditorStore } from '../../../store';
import type { MediaUploadFunction } from '../../provider/types';

const BLOCK_MEDIA_CONFIG: Record<
	string,
	{
		urlAttribute: 'url' | 'src';
		allowedTypes: string[];
		fallbackFileName: string;
		getSuccessMessage: () => string;
	}
> = {
	'core/audio': {
		urlAttribute: 'src',
		allowedTypes: [ 'audio' ],
		fallbackFileName: 'audio.mp3',
		getSuccessMessage: () => __( 'Audio uploaded and inserted.' ),
	},
	'core/video': {
		urlAttribute: 'src',
		allowedTypes: [ 'video' ],
		fallbackFileName: 'video.mp4',
		getSuccessMessage: () => __( 'Video uploaded and inserted.' ),
	},
	'core/image': {
		urlAttribute: 'url',
		allowedTypes: [ 'image' ],
		fallbackFileName: 'image.jpg',
		getSuccessMessage: () => __( 'Image uploaded and inserted.' ),
	},
};

/**
 * Inserts a media block from the inserter, uploading external media into the
 * library first where possible.
 *
 * Library items insert straight away. External items (no `id`) are fetched
 * and uploaded, then inserted once the upload resolves; if the upload can't
 * happen (no permission, or the host blocks the fetch) the caller is handed a
 * `pendingExternalBlock` to confirm inserting as an external image.
 *
 * `insert` takes the item's id alongside the block: it marks which item is
 * uploading and doubles as the guard against a second insert starting while
 * one is in flight, so callers always pass one.
 *
 * @param onInsert Called with the block to insert.
 * @return The insert callback and its state.
 */
export function useMediaInsert( onInsert: ( block: Block ) => void ): {
	insert: ( block: Block, itemId: string ) => void;
	insertingId: string | undefined;
	pendingExternalBlock: Block | undefined;
	confirmExternalInsert: () => void;
	cancelExternalInsert: () => void;
} {
	// The id of the item whose upload is in flight, so a grid can show a
	// spinner on that item alone and further inserts are ignored meanwhile.
	const [ insertingId, setInsertingId ] = useState< string >();
	const [ pendingExternalBlock, setPendingExternalBlock ] =
		useState< Block >();
	const { createErrorNotice, createSuccessNotice } =
		useDispatch( noticesStore );
	const { getSettings, getBlock } = useSelect( blockEditorStore );
	const { updateBlockAttributes } = useDispatch( blockEditorStore );

	const insert = useCallback(
		( previewBlock: Block, itemId: string ) => {
			// Prevent multiple uploads when we're in the process of inserting.
			if ( insertingId !== undefined ) {
				return;
			}

			const settings = getSettings();
			const clonedBlock = cloneBlock( previewBlock );
			// Block attributes are untyped, so declare the media ones read here.
			const { id, url, src, caption } = clonedBlock.attributes as {
				id?: number;
				url?: string;
				src?: string;
				caption?: string;
			};
			const mediaConfig = BLOCK_MEDIA_CONFIG[ clonedBlock.name ];
			const mediaUrl =
				mediaConfig &&
				( mediaConfig.urlAttribute === 'src' ? src : url );

			// User has no permission to upload media.
			if ( ! id && ! settings.mediaUpload ) {
				setPendingExternalBlock( previewBlock );
				return;
			}

			// Media item already exists in library, so just insert it.
			if ( !! id ) {
				onInsert( clonedBlock );
				return;
			}

			if ( ! mediaConfig || ! mediaUrl ) {
				setPendingExternalBlock( previewBlock );
				return;
			}

			setInsertingId( itemId );
			// Media item does not exist in library, so try to upload it.
			// Fist fetch the media data. This may fail if the host
			// doesn't allow CORS with the domain.
			// If this happens, we insert the block using the external
			// URL and let the user know about the possible implications.
			window
				.fetch( mediaUrl )
				.then( ( response ) => response.blob() )
				.then( ( blob ) => {
					const fileName =
						getFilename( mediaUrl ) || mediaConfig.fallbackFileName;
					const file = new File( [ blob ], fileName, {
						type: blob.type,
					} );

					// The upload runs when the setting is there, checked above.
					( settings.mediaUpload as MediaUploadFunction )( {
						filesList: [ file ],
						additionalData: { caption },
						onFileChange( [ uploadedMedia ] ) {
							// Uploaded attachments have a URL; empty lists can arrive before `onError`.
							if (
								typeof uploadedMedia?.url !== 'string' ||
								! uploadedMedia.url ||
								isBlobURL( uploadedMedia.url )
							) {
								return;
							}

							const updatedAttributes = {
								...clonedBlock.attributes,
								id: uploadedMedia.id,
								[ mediaConfig.urlAttribute ]: uploadedMedia.url,
							};

							if ( ! getBlock( clonedBlock.clientId ) ) {
								// Ensure the block is only inserted once.
								onInsert( {
									...clonedBlock,
									attributes: updatedAttributes,
								} );

								createSuccessNotice(
									mediaConfig.getSuccessMessage(),
									{ type: 'snackbar', id: 'inserter-notice' }
								);
							} else {
								// For subsequent calls, update the existing block.
								updateBlockAttributes(
									clonedBlock.clientId,
									updatedAttributes
								);
							}

							setInsertingId( undefined );
						},
						allowedTypes: mediaConfig.allowedTypes,
						onError( message ) {
							createErrorNotice( message, {
								type: 'snackbar',
								id: 'inserter-notice',
							} );
							setInsertingId( undefined );
						},
					} );
				} )
				.catch( () => {
					setPendingExternalBlock( previewBlock );
					setInsertingId( undefined );
				} );
		},
		[
			insertingId,
			getSettings,
			onInsert,
			createSuccessNotice,
			updateBlockAttributes,
			createErrorNotice,
			getBlock,
		]
	);

	const confirmExternalInsert = useCallback( () => {
		// Confirmed only while a block is pending.
		onInsert( cloneBlock( pendingExternalBlock! ) );
		createSuccessNotice( __( 'Image inserted.' ), {
			type: 'snackbar',
			id: 'inserter-notice',
		} );
		setPendingExternalBlock( undefined );
	}, [ onInsert, pendingExternalBlock, createSuccessNotice ] );

	const cancelExternalInsert = useCallback(
		() => setPendingExternalBlock( undefined ),
		[]
	);

	return {
		insert,
		insertingId,
		pendingExternalBlock,
		confirmExternalInsert,
		cancelExternalInsert,
	};
}
