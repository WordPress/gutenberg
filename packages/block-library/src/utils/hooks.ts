import { v4 as uuidv4 } from 'uuid';
import { useSelect, useRegistry } from '@wordpress/data';
import type { SelectFunction } from '@wordpress/data';
import { useEffect, useRef, useState } from '@wordpress/element';
import { getBlobByURL, isBlobURL, revokeBlobURL } from '@wordpress/blob';
import { store as blockEditorStore } from '@wordpress/block-editor';
import type { MediaUploadFunction } from '@wordpress/block-editor';
import { store as coreStore, useEntityRecords } from '@wordpress/core-data';
import { useEvent, useViewportMatch } from '@wordpress/compose';
import { store as uploadStore } from '@wordpress/upload-media';
import { unlock } from '../lock-unlock';
import type { UploadMediaFromBlobURLArgs } from './types';

/**
 * Returns whether the current user can edit the given entity.
 *
 * @param kind     Entity kind.
 * @param name     Entity name.
 * @param recordId Record's id.
 */
export function useCanEditEntity(
	kind: string,
	name: string,
	recordId: string | number
) {
	return useSelect(
		( select ) =>
			select( coreStore ).canUser( 'update', {
				kind,
				name,
				id: recordId,
			} ),
		[ kind, name, recordId ]
	);
}

/**
 * Returns whether the current user can edit the post referenced by a block's
 * `postId`/`postType` context, reporting `false` only when the reference
 * could be positively checked.
 *
 * The `postId` and `postType` context values can come from different
 * providers (e.g. a block providing only `postId`, with `postType` coming
 * from the editor root), so the pair may not designate an existing post. The
 * REST permission check then reports every action as disallowed even when the
 * user can edit the actual post, so a plain `canUser( 'update' )` gate would
 * produce false negatives. Only a post that is confirmed readable under
 * `postType` yet not updatable is reported as non-editable; any state that
 * can't be determined (still resolving, or no readable post behind the pair)
 * is `undefined`.
 *
 * Both `canUser` calls resolve from a single OPTIONS request.
 *
 * @param select   Registry `select` function.
 * @param postType Post type from block context.
 * @param postId   Post ID from block context.
 * @return Whether the post can be edited, or `undefined` when it can't be
 *         determined.
 */
export function canUserEditPostContext(
	select: SelectFunction,
	postType: string | undefined,
	postId: number | string | undefined
): boolean | undefined {
	if ( ! postType || ! postId ) {
		return undefined;
	}
	const resource = { kind: 'postType', name: postType, id: postId };
	const canRead = select( coreStore ).canUser( 'read', resource );
	if ( canRead !== true ) {
		return undefined;
	}
	return select( coreStore ).canUser( 'update', resource );
}

/**
 * Hook version of `canUserEditPostContext`.
 *
 * @param postType Post type from block context.
 * @param postId   Post ID from block context.
 * @return Whether the post can be edited, or `undefined` when it can't be
 *         determined.
 */
export function useCanEditPostContext(
	postType: string | undefined,
	postId: number | string | undefined
): boolean | undefined {
	return useSelect(
		( select ) => canUserEditPostContext( select, postType, postId ),
		[ postType, postId ]
	);
}

/**
 * Returns the comments query of a post: `totalItems` is its comment count once
 * known, and stays null when the request fails.
 *
 * @param postId Post ID. Nothing is fetched without one.
 */
export function usePostCommentsCount(
	postId: number | undefined
): ReturnType< typeof useEntityRecords< { id: number } > > {
	// The view context lets users who can't moderate comments read the count.
	return useEntityRecords< { id: number } >(
		'root',
		'comment',
		{ post: postId, per_page: 1, _fields: 'id', context: 'view' },
		{ enabled: !! postId }
	);
}

/**
 * Holds the temporary URL of a media file while it uploads.
 *
 * @param blob Value of the block's `blob` attribute.
 * @return The temporary URL, and a function to set it.
 */
export function useTemporaryURL( blob: string | undefined ) {
	const [ temporaryURL, setTemporaryURL ] = useState< string | undefined >(
		blob
	);
	const [ previousBlob, setPreviousBlob ] = useState( blob );

	// Block previews don't upload the file themselves, so they only know that
	// the upload ended from the attribute.
	if ( blob !== previousBlob ) {
		setPreviousBlob( blob );
		if ( ! blob ) {
			setTemporaryURL( undefined );
		}
	}

	return [ temporaryURL, setTemporaryURL ] as const;
}

/**
 * Handles uploading a media file from a blob URL on mount.
 *
 * @param args Upload media arguments.
 */
export function useUploadMediaFromBlobURL(
	args: UploadMediaFromBlobURLArgs = {}
): void {
	const hasUploadStartedRef = useRef( false );
	const { getSettings } = useSelect( blockEditorStore );
	// The upload ends renders later, so call the latest callbacks.
	const onChange = useEvent( args.onChange );
	const onError = useEvent( args.onError );

	const startUpload = useEvent( () => {
		// Uploading is a special effect that can't be canceled via the cleanup method.
		// The extra check avoids duplicate uploads in development mode (React.StrictMode).
		if ( hasUploadStartedRef.current ) {
			return;
		}
		if ( ! args.url || ! isBlobURL( args.url ) ) {
			return;
		}

		const file = getBlobByURL( args.url );
		if ( ! file ) {
			return;
		}

		const { url, allowedTypes } = args;
		const { mediaUpload, isPreviewMode } = getSettings() as {
			mediaUpload?: MediaUploadFunction;
			isPreviewMode?: boolean;
		};

		// The block uploads the file, not its previews, such as the ones the
		// Post Template block shows for each post.
		if ( ! mediaUpload || isPreviewMode ) {
			return;
		}

		hasUploadStartedRef.current = true;

		const uploadId = args.onUploadStart ? uuidv4() : undefined;
		if ( uploadId ) {
			args.onUploadStart?.( uploadId );
		}

		mediaUpload( {
			filesList: [ file ],
			allowedTypes,
			uploadId,
			onFileChange: ( [ media ] ) => {
				if ( isBlobURL( media?.url as string | undefined ) ) {
					return;
				}

				revokeBlobURL( url );
				onChange( media );
				hasUploadStartedRef.current = false;
			},
			onError: ( message ) => {
				revokeBlobURL( url );
				onError( message );
				hasUploadStartedRef.current = false;
			},
		} );
	} );

	useEffect( () => {
		startUpload();
	}, [ startUpload ] );
}

export function useDefaultAvatar() {
	const avatarURL = useSelect( ( select ) => {
		const { getSettings } = select( blockEditorStore );
		const { __experimentalDiscussionSettings } = getSettings() as {
			__experimentalDiscussionSettings?: { avatarURL?: string };
		};
		return __experimentalDiscussionSettings?.avatarURL ?? '';
	}, [] );
	return avatarURL;
}

export function useToolsPanelDropdownMenuProps() {
	const isMobile = useViewportMatch( 'medium', '<' );
	return ! isMobile
		? {
				popoverProps: {
					placement: 'left-start' as const,
					// For non-mobile, inner sidebar width (248px) - button width (24px) - border (1px) + padding (16px) + spacing (20px)
					offset: 259,
				},
			}
		: {};
}

/**
 * Stores the ID of a block's upload in the block's attributes, so that the
 * block can be reconnected to the upload after a reload.
 *
 * @param clientId      Client ID of the block.
 * @param setAttributes Callback for updating block attributes.
 * @return Functions to store the ID and to get the upload's status.
 */
export function useUploadId(
	clientId: string,
	setAttributes: ( attributes: { uploadId: string } ) => void
) {
	const registry = useRegistry();

	function setUploadId( uploadId: string ) {
		/*
		 * Storing the ID must not create its own undo level; otherwise
		 * undoing a finished upload would restore the ID instead of the
		 * pristine block.
		 */
		registry
			.dispatch( blockEditorStore )
			.__unstableMarkNextChangeAsNotPersistent();
		setAttributes( { uploadId } );
	}

	/*
	 * An upload started from a placeholder or a replace control bypasses
	 * useUploadMediaFromBlobURL, so no ID was stored. Take it from the queue
	 * item instead. Overwrites a stale ID (e.g. left behind by undoing a
	 * previous upload) so the block always points at its current upload.
	 */
	function setUploadIdFromPreview(
		previewURL: string,
		currentUploadId: string | undefined
	) {
		const item = unlock(
			registry.select( uploadStore )
		).getItemByPreviewUrl( previewURL );
		if ( item && item.id !== currentUploadId ) {
			setUploadId( item.id );
			unlock( registry.dispatch( uploadStore ) ).updateItem( item.id, {
				isReconnectable: true,
			} );
		}
	}

	/*
	 * The error handler of a block's media controls also receives errors for
	 * other files, for example when a replacement is rejected. Those must not
	 * disconnect the block from an upload that is running or can still be
	 * resumed. A failed upload is aborted before its error handler runs. There
	 * is no status when the upload is not in the queue, as when the server
	 * does all of the processing. The attribute is read from the store because
	 * upload callbacks can outlive a render.
	 */
	function getUploadStatus(): 'pending' | 'failed' | undefined {
		const id = registry
			.select( blockEditorStore )
			.getBlockAttributes( clientId )?.uploadId;
		if ( ! id ) {
			return;
		}
		const { getItem, getInterruptedItems } = unlock(
			registry.select( uploadStore )
		);
		const item = getItem( id );
		if ( item ) {
			return item.abortController?.signal.aborted ? 'failed' : 'pending';
		}
		if (
			getInterruptedItems().some(
				( interrupted: { id: string } ) => interrupted.id === id
			)
		) {
			return 'pending';
		}
		return undefined;
	}

	return { setUploadId, setUploadIdFromPreview, getUploadStatus };
}

/**
 * Reconnects a block to its upload that was interrupted, or that finished
 * without the post being saved, in a previous session.
 *
 * @param options          Options.
 * @param options.uploadId ID of the upload, stored in the block's attributes.
 * @param options.onChange Called with the attachment, or with undefined when
 *                         the upload is discarded.
 * @param options.onError  Called with the error message when the upload fails.
 * @return URL of the preview until the upload finishes, if there is one.
 */
export function useResumeUploadFromMarker( {
	uploadId,
	onChange,
	onError,
}: {
	uploadId?: string;
	onChange: ( attachment: Record< string, unknown > | undefined ) => void;
	onError: ( message: string ) => void;
} ): string | undefined {
	const registry = useRegistry();
	const { getSettings } = useSelect( blockEditorStore );
	const finishedIdRef = useRef< string | undefined >( undefined );

	// The user may have chosen another file since. The ID is also gone once the
	// upload finished, but later updates of its attachment still apply.
	const isCurrent = ( id: string ) =>
		id === uploadId || id === finishedIdRef.current;

	const handleChange = useEvent(
		( id: string, attachment?: Record< string, unknown > ) => {
			if ( ! isCurrent( id ) ) {
				return;
			}
			if ( attachment && ! isBlobURL( attachment.url as string ) ) {
				finishedIdRef.current = id;
			}
			onChange( attachment );
		}
	);
	const handleError = useEvent( ( id: string, error: Error | string ) => {
		if ( isCurrent( id ) ) {
			onError( typeof error === 'string' ? error : error.message );
		}
	} );

	const { isInterrupted, previewURL, finishedAttachment } = useSelect(
		( select ) => {
			if ( ! uploadId ) {
				return {};
			}
			const { getInterruptedItems, getItem, getFinishedAttachment } =
				unlock( select( uploadStore ) );
			const interrupted = getInterruptedItems().find(
				( { id }: { id: string } ) => id === uploadId
			);
			return {
				isInterrupted: !! interrupted,
				previewURL: ( interrupted ?? getItem( uploadId ) )?.attachment
					?.url as string | undefined,
				finishedAttachment: getFinishedAttachment( uploadId ),
			};
		},
		[ uploadId ]
	);

	useEffect( () => {
		const { isPreviewMode } = getSettings() as { isPreviewMode?: boolean };
		if ( ! uploadId || isPreviewMode ) {
			return;
		}
		if ( finishedAttachment ) {
			handleChange( uploadId, finishedAttachment );
			return;
		}
		if ( ! isInterrupted ) {
			return;
		}
		unlock( registry.dispatch( uploadStore ) ).registerItemCallbacks(
			uploadId,
			{
				onChange: ( [ attachment ]: Array<
					Record< string, unknown >
				> ) => handleChange( uploadId, attachment ),
				onError: ( error: Error | string ) =>
					handleError( uploadId, error ),
			}
		);
	}, [
		uploadId,
		isInterrupted,
		finishedAttachment,
		registry,
		getSettings,
		handleChange,
		handleError,
	] );

	return previewURL;
}
