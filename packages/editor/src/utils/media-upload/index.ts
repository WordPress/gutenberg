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
import { createUploadQueue } from './upload-queue';

const noop = () => {};

/**
 * Maximum number of `mediaUpload()` calls sending files to the server at once.
 *
 * Blocks such as Gallery and Playlist upload each file through a call of its
 * own, so without a limit across calls, adding ten images sends ten
 * `POST /wp/v2/media` requests at once. Each of them has the server generate
 * every image sub-size, which can exhaust a small pool of PHP workers and fail
 * with 502 errors (see gutenberg#87191).
 *
 * Two keeps that load low on small hosts, while one large file does not hold
 * up every upload queued behind it, as it would with a limit of one.
 */
const MAX_CONCURRENT_UPLOADS = 2;

/**
 * Longest a `mediaUpload()` call can hold its upload slot, in milliseconds.
 *
 * A call frees its slot once every one of its files has uploaded or failed.
 * Nothing here gives up on a request, though, so without this, two calls whose
 * requests never come back would keep every later call waiting for good. After
 * this long a call stops counting towards the limit: its upload carries on,
 * and the next call starts.
 *
 * This makes the limit a soft one for calls that take longer, such as a large
 * video on a slow connection. Three minutes is a compromise rather than a
 * bound: it leaves room for the usual gateway timeouts of one to two minutes
 * to fail a request to an overloaded server first, while the uploads waiting
 * behind a stuck one still start without a reload.
 */
const MAX_UPLOAD_SLOT_HOLD_TIME = 3 * 60 * 1000;

const enqueueUpload = createUploadQueue(
	MAX_CONCURRENT_UPLOADS,
	MAX_UPLOAD_SLOT_HOLD_TIME
);

/**
 * Upload a media file when the file upload button is activated.
 * Wrapper around uploadMedia() that injects the current post ID.
 *
 * At most two calls upload at once; later calls wait for a free slot. The
 * limit applies to calls, not files: a call with several files still uploads
 * them in parallel. A call still uploading after three minutes no longer
 * counts towards the limit, so that an upload that never finishes cannot hold
 * up the calls waiting behind it. Calls with `isTransportOnly` set skip the
 * limit, because they come from the `@wordpress/upload-media` queue, which has
 * its own.
 *
 * @param $0                   Parameters object passed to the function.
 * @param $0.additionalData    Additional data to include in the request.
 * @param $0.allowedTypes      Array with the types of media that can be uploaded, if unset all types are allowed.
 * @param $0.filesList         List of files.
 * @param $0.maxUploadFileSize Maximum upload size in bytes allowed for the site.
 * @param $0.onError           Function called when an error happens.
 * @param $0.onFileChange      Function called each time a file or a temporary representation of the file is available.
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
	//
	// A call still waiting for an upload slot is locked and tracked too: its
	// blocks already show the files, typically under temporary blob URLs that
	// must not be saved, and to the user the upload has started.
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

	// Whether the upload starts during this `mediaUpload()` call, rather than
	// later, once a slot is free.
	let isStartingInCall = true;

	/**
	 * Sends the files to the server.
	 *
	 * @param releaseSlot Frees this call's upload slot. A no-op for transport
	 *                    calls, which never take one.
	 */
	const startUpload = ( releaseSlot: () => void = noop ) => {
		// The slot is held until every file in the call has either finished
		// uploading or failed. Releasing it on the first error would let the
		// next call start while the rest of a mixed batch is still uploading.
		let settledCompletedCount = 0;
		const releaseSlotIfSettled = () => {
			if ( settledCompletedCount + failedCount >= filesList.length ) {
				releaseSlot();
			}
		};

		try {
			uploadMedia( {
				allowedTypes,
				filesList,
				onFileChange: ( files ) => {
					// Files are initially received by `onFileChange` as a blob.
					// After that the function is called again with the file as an entity.
					// For core-data, we only care about receiving/invalidating entities.
					const entityFiles = files.filter( ( _file ) => _file?.id );
					hasPendingFiles = entityFiles.length !== files.length;
					lastEntityFiles = entityFiles;

					// Settled before any callback runs, so a callback that
					// throws cannot keep the slot held. The queue starts the
					// next call only after this callback has returned, unless
					// the callback calls `mediaUpload()` itself.
					settledCompletedCount = Math.max(
						settledCompletedCount,
						entityFiles.length
					);
					releaseSlotIfSettled();

					try {
						onFileChange?.( files );
					} catch ( error ) {
						// `uploadMedia()` reports a failed file by calling
						// `onFileChange` without it and then `onError`. A
						// callback that throws on the first keeps the second
						// from running, so this call would never see the file
						// as settled. Free the slot now, so that later calls
						// still start.
						releaseSlot();
						throw error;
					}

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
					if (
						! isTransportOnly &&
						entityFiles.length === files.length
					) {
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
					// Each error is for one file, whether it was rejected
					// before uploading (type or size) or failed on the server.
					failedCount++;
					releaseSlotIfSettled();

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
		} catch ( error ) {
			if ( isTransportOnly ) {
				throw error;
			}

			// Every file the call has not yet settled counts as failed, and its
			// slot and save lock are freed, so that later calls still start.
			const unsettledCount =
				filesList.length - settledCompletedCount - failedCount;
			failedCount = filesList.length;
			releaseSlot();
			clearSaveLock();
			if ( unsettledCount > 0 ) {
				trackFailure( unsettledCount );
			}

			// An upload that starts during the `mediaUpload()` call throws to
			// its caller. One that started later, once a slot was free, has no
			// caller left to throw to, so it reports the error instead.
			if ( isStartingInCall ) {
				throw error;
			}
			const message = ( error as { message?: unknown } | null )?.message;
			onError(
				typeof message === 'string' && message
					? message
					: __( 'Upload failed, try again.' )
			);
			return;
		}

		// Covers a call with no files, which never reports a settled file.
		releaseSlotIfSettled();
	};

	if ( isTransportOnly ) {
		startUpload();
	} else {
		try {
			enqueueUpload( startUpload );
		} finally {
			isStartingInCall = false;
		}
	}
}
