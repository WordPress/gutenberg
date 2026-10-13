import { v4 as uuid } from 'uuid';
import { select, dispatch } from '@wordpress/data';
import { store as coreDataStore } from '@wordpress/core-data';
import { uploadMedia } from '@wordpress/media-utils';
import { __ } from '@wordpress/i18n';
import { store as editorStore } from '../../store';
import type {
	CurrentPost,
	EditorMediaSettings,
	MediaUploadArgs,
} from '../types';
import {
	addFiles as trackStart,
	advance as trackAdvance,
	advanceFailed as trackFailure,
} from '../../components/upload-progress-snackbar/tracker';

const noop = () => {};

/**
 * Upload a media file when the file upload button is activated.
 * Wrapper around uploadMedia() that injects the current post ID.
 *
 * @param $0                   Parameters object passed to the function.
 * @param $0.additionalData    Additional data to include in the request.
 * @param $0.allowedTypes      Array with the types of media that can be uploaded, if unset all types are allowed.
 * @param $0.filesList         List of files.
 * @param $0.maxUploadFileSize Maximum upload size in bytes allowed for the site.
 * @param $0.onError           Function called when an error happens.
 * @param $0.onFileChange      Function called each time a file or a temporary representation of the file is available.
 * @param $0.onFilesChange     Function called with the current files from this upload, in input order.
 * @param $0.onSuccess         Function called after the final representation of the file is available.
 * @param $0.multiple          Whether to allow multiple files to be uploaded.
 * @param $0.isTransportOnly   Whether the caller owns the upload lifecycle UX (progress tracking and
 *                             save locking) and uses this function only as its server transport. Set
 *                             by the `@wordpress/upload-media` queue, which counts its own items for
 *                             the progress snackbar and locks saving via `useUploadSaveLock`.
 */
export default function mediaUpload( {
	additionalData = {},
	allowedTypes,
	filesList,
	maxUploadFileSize,
	onError = noop,
	onFileChange,
	onFilesChange,
	onSuccess,
	multiple = true,
	isTransportOnly = false,
}: MediaUploadArgs ) {
	// A caller that takes a single file refuses a multi-file batch outright.
	// `uploadMedia()` makes the same check, but reports the refusal as one
	// error for the whole batch, which would leave every other file in it
	// counted as still in flight by the progress tracker below - and the
	// tracker folds every later upload into that stuck session
	// (see gutenberg#82041). Refusing here keeps the batch out of it.
	if ( ! multiple && filesList.length > 1 ) {
		onError( __( 'Only one file can be used here.' ) );
		return;
	}

	const { receiveEntityRecords } = dispatch( coreDataStore );
	const { getCurrentPost, getEditorSettings } = select( editorStore );
	const {
		lockPostAutosaving,
		unlockPostAutosaving,
		lockPostSaving,
		unlockPostSaving,
	} = dispatch( editorStore );

	const wpAllowedMimeTypes = ( getEditorSettings() as EditorMediaSettings )
		.allowedMimeTypes;
	const lockKey = `image-upload-${ uuid() }`;
	maxUploadFileSize =
		maxUploadFileSize ||
		( getEditorSettings() as EditorMediaSettings ).maxUploadFileSize;
	const currentPost = getCurrentPost() as CurrentPost | undefined;
	// Templates and template parts' numerical ID is stored in `wp_id`.
	const currentPostId =
		typeof currentPost?.id === 'number'
			? currentPost.id
			: currentPost?.wp_id;
	const clearSaveLock = () => {
		unlockPostSaving( lockKey );
		unlockPostAutosaving( lockKey );
	};

	// Lock saving immediately when the upload starts. Skipped for transport
	// calls from the `@wordpress/upload-media` queue, whose items already
	// lock saving via useUploadSaveLock in the editor provider.
	if ( ! isTransportOnly ) {
		lockPostSaving( lockKey );
		lockPostAutosaving( lockKey );
	}

	const postData = currentPostId ? { post: currentPostId } : {};

	// Track this batch for the upload progress snackbar. Skipped for
	// transport calls from the `@wordpress/upload-media` queue — its items
	// are already counted by the snackbar, so registering them here would
	// double-count them (see gutenberg#80369).
	if ( ! isTransportOnly ) {
		const trackingFiles = Array.from( filesList ).map(
			( f ) => f?.name || ''
		);
		trackStart( trackingFiles );
	}
	let lastCompletedCount = 0;
	let failedCount = 0;
	let hasPendingFiles = false;
	let lastEntityFiles: Parameters< NonNullable< typeof onSuccess > >[ 0 ] =
		[];
	let hasCalledOnSuccess = false;
	const maybeCallOnSuccess = () => {
		if (
			! hasCalledOnSuccess &&
			! hasPendingFiles &&
			lastEntityFiles.length > 0 &&
			lastEntityFiles.length + failedCount >= filesList.length
		) {
			hasCalledOnSuccess = true;
			onSuccess?.( lastEntityFiles );
		}
	};

	uploadMedia( {
		allowedTypes,
		filesList,
		onFileChange: ( files ) => {
			if ( onFilesChange ) {
				onFilesChange( files );
			} else {
				onFileChange?.( files );
			}

			// Files are initially received by `onFileChange` as a blob.
			// After that the function is called again with the file as an entity.
			// For core-data, we only care about receiving/invalidating entities.
			const entityFiles = files.filter( ( _file ) => _file?.id );
			hasPendingFiles = entityFiles.length !== files.length;
			lastEntityFiles = entityFiles;
			if ( entityFiles?.length ) {
				const invalidateCache = true;
				receiveEntityRecords(
					'postType',
					'attachment',
					entityFiles,
					undefined,
					invalidateCache
				);
			}

			// Unlock saving once all files have been uploaded (all have IDs).
			if ( ! isTransportOnly && entityFiles.length === files.length ) {
				clearSaveLock();
			}

			// Advance the snackbar tracker for newly-completed files.
			if ( ! isTransportOnly ) {
				const completedCount = entityFiles.length;
				if ( completedCount > lastCompletedCount ) {
					trackAdvance( completedCount - lastCompletedCount );
					lastCompletedCount = completedCount;
				}
			}

			maybeCallOnSuccess();
		},
		additionalData: {
			...postData,
			...additionalData,
		},
		maxUploadFileSize,
		onError: ( { message } ) => {
			failedCount++;
			if ( ! isTransportOnly ) {
				clearSaveLock();
				// Failed files still count as "done" for the snackbar, but are
				// tallied so it doesn't report a batch that failed outright as
				// an upload that completed.
				trackFailure( 1 );
			}
			onError( message );
			maybeCallOnSuccess();
		},
		wpAllowedMimeTypes,
		multiple,
	} );
}
