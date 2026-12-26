import { useSelect, useDispatch } from '@wordpress/data';
import { useEffect, useMemo, useRef } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { speak } from '@wordpress/a11y';
import { store as uploadStore, ErrorCode } from '@wordpress/upload-media';
import { store as noticesStore } from '@wordpress/notices';
import { Icon as WCIcon, Spinner as WCSpinner } from '@wordpress/components';
import { check } from '@wordpress/icons';
import {
	useTracker,
	getFailureCount as getTrackedFailureCount,
} from './tracker';
import { unlock } from '../../lock-unlock';

const NOTICE_ID = 'upload-progress';
const WARNING_NOTICE_ID = 'upload-warning';
const VIDEO_WARNING_NOTICE_ID = 'upload-video-warning';

// How long the completion checkmark is shown before the snackbar dismisses.
const COMPLETION_DISPLAY_MS = 3000;

// Longest filename shown before it is middle-truncated. Long names (e.g. the
// UUID-style names some sources produce) would otherwise stretch the snackbar.
const MAX_FILENAME_LENGTH = 40;

/**
 * Middle-truncates a filename that exceeds `MAX_FILENAME_LENGTH`, keeping the
 * start and the end (so the file extension stays visible).
 *
 * @param {string} filename The filename to truncate.
 * @return {string} The original or middle-truncated filename.
 */
function truncateFilename( filename: string ) {
	if ( filename.length <= MAX_FILENAME_LENGTH ) {
		return filename;
	}
	const ellipsis = '…';
	const visible = MAX_FILENAME_LENGTH - ellipsis.length;
	const front = Math.ceil( visible / 2 );
	const back = Math.floor( visible / 2 );
	return (
		filename.slice( 0, front ) +
		ellipsis +
		filename.slice( filename.length - back )
	);
}

// Exported so the Storybook story can render the exact icon markup the notice
// uses, keeping the visual review faithful to what ships.
export const UPLOAD_SPINNER = (
	<span
		className="editor-upload-progress-snackbar__spinner"
		aria-hidden="true"
	>
		<WCSpinner />
	</span>
);

export const UPLOAD_DONE = (
	<span className="editor-upload-progress-snackbar__check" aria-hidden="true">
		<WCIcon icon={ check } />
	</span>
);

interface UploadWarning {
	id: string;
	code: string;
	message: string;
}

function isVideoWarning( { code }: UploadWarning ) {
	return code === ErrorCode.VIDEO_TRANSCODING_ERROR;
}

/**
 * Returns the message for several images that uploaded without all of their
 * image sizes.
 *
 * @param count    Number of images.
 * @param warnings Warnings about the images.
 * @return The message.
 */
function getImageWarningMessage( count: number, warnings: UploadWarning[] ) {
	const isOutOfStorage = warnings.every(
		( { code } ) => code === ErrorCode.STORAGE_LIMIT_REACHED
	);
	return isOutOfStorage
		? sprintf(
				/* translators: %d: number of images */
				_n(
					'%d image was uploaded, but some of the image sizes could not be saved because this site is out of storage space.',
					'%d images were uploaded, but some of the image sizes could not be saved because this site is out of storage space.',
					count
				),
				count
			)
		: sprintf(
				/* translators: %d: number of images */
				_n(
					'%d image was uploaded, but some of the image sizes could not be saved.',
					'%d images were uploaded, but some of the image sizes could not be saved.',
					count
				),
				count
			);
}

/**
 * Returns the message for several videos that were too long to convert.
 *
 * @param count Number of videos.
 * @return The message.
 */
function getVideoWarningMessage( count: number ) {
	return sprintf(
		/* translators: %d: number of videos */
		_n(
			'%d video was uploaded, but it is too long to convert. It may not play in every browser.',
			'%d videos were uploaded, but they are too long to convert. They may not play in every browser.',
			count
		),
		count
	);
}

/**
 * Shows one warning snackbar for all warnings added since it was last
 * dismissed, so a gallery on a full site does not stack one per image.
 *
 * @param noticeId   ID of the notice.
 * @param warnings   Warnings to show. The list only ever grows.
 * @param getMessage Returns the message for more than one upload.
 */
function useWarningNotice(
	noticeId: string,
	warnings: UploadWarning[],
	getMessage: ( count: number, warnings: UploadWarning[] ) => string
) {
	const { createNotice, removeNotice } = useDispatch( noticesStore );

	// Starting at the current length keeps a remount from bringing back
	// warnings that were already shown.
	const handledRef = useRef( warnings.length );
	useEffect( () => {
		const added = warnings.slice( handledRef.current );
		if ( added.length === 0 ) {
			return;
		}

		// Count uploads, not warnings, in case one upload ever has several.
		const count = new Set( added.map( ( { id } ) => id ) ).size;

		createNotice(
			'warning',
			count > 1 ? getMessage( count, added ) : added[ 0 ].message,
			{
				id: noticeId,
				type: 'snackbar',
				explicitDismiss: true,
				// Later warnings start a new snackbar and a new count.
				onDismiss: () => {
					handledRef.current = warnings.length;
				},
			}
		);
	}, [ noticeId, warnings, getMessage, createNotice ] );

	// A warning should not outlive the editor it belongs to.
	useEffect( () => {
		return () => {
			removeNotice( noticeId );
		};
	}, [ noticeId, removeNotice ] );
}

/**
 * Manages a snackbar notice that shows media upload progress while uploads are
 * in progress. It creates/updates a notice via the notices store so that it
 * positions and stacks with every other snackbar in the editor.
 *
 * Reads from two sources to cover both upload paths:
 *  - `@wordpress/upload-media` store (client-side media processing path).
 *  - An editor-local tracker populated by the traditional `mediaUpload`
 *    wrapper (non-CSM path — e.g. Safari, or when a filter disables CSM).
 *
 * Only counts original user-uploaded files (items without a `parentId`),
 * ignoring generated subsizes/thumbnails.
 *
 * @return {null} This component renders nothing — it only manages a notice.
 */
export default function UploadProgressSnackbar() {
	const { items, csmFailureCount, warnings, transcodingVideo } = useSelect(
		( select ) => {
			const { getItems } = select( uploadStore );
			const { getFailureCount, getWarnings, getTranscodingVideo } =
				unlock( select( uploadStore ) );
			return {
				items: getItems(),
				csmFailureCount: getFailureCount(),
				warnings: getWarnings() as UploadWarning[],
				transcodingVideo: getTranscodingVideo(),
			};
		},
		[]
	);
	const tracker = useTracker();

	// CSM path: originals in the upload-media queue (subsizes excluded). Memoized
	// so its reference is stable across renders where `items` is unchanged, since
	// it's a dependency of the effect below.
	const csmOriginals = useMemo(
		() => items.filter( ( item ) => ! item.parentId ),
		[ items ]
	);
	const csmRemaining = csmOriginals.length;

	// Non-CSM path: files tracked by the editor's mediaUpload wrapper.
	const trackedRemaining = tracker ? tracker.total - tracker.completed : 0;

	const remaining = csmRemaining + trackedRemaining;

	// Track peak total across sources during a session. The CSM queue removes
	// items on completion, and the tracker tops out at its recorded total, so
	// `total` has to be tracked as the high-water mark. Held in a ref (updated
	// inside the effect below) because it never drives rendering - setting
	// state during render here discarded the in-progress render pass, which
	// corrupted `useSyncExternalStore`'s snapshot bookkeeping and made it drop
	// the tracker's completion notification, leaving the snackbar stuck in its
	// uploading state (see gutenberg#80343).
	const sessionTotal = csmRemaining + ( tracker ? tracker.total : 0 );
	const peakRef = useRef( 0 );

	const { createNotice, removeNotice } = useDispatch( noticesStore );

	// Track whether the user has dismissed the notice. If so, don't re-create
	// it until the current batch finishes and a new one starts.
	const dismissedRef = useRef( false );
	const wasUploadingRef = useRef( false );

	// Both failure tallies only ever grow, so the failures belonging to the
	// current batch are whatever has accrued since it started. Recorded when
	// the batch begins, read back when the queue drains.
	const failuresAtStartRef = useRef( 0 );

	// Timeout that removes the completion-state (checkmark) notice after a
	// brief display. Held so a new upload can cancel it.
	const completionTimeoutRef = useRef< ReturnType<
		typeof setTimeout
	> | null >( null );

	// Remove the notice on unmount. Nothing would update it after that, so it
	// would be left showing the spinner. Uploads keep running, and a remount
	// picks them up again.
	useEffect( () => {
		return () => {
			if ( completionTimeoutRef.current ) {
				clearTimeout( completionTimeoutRef.current );
			}
			removeNotice( NOTICE_ID );
		};
	}, [ removeNotice ] );

	useWarningNotice(
		WARNING_NOTICE_ID,
		useMemo(
			() => warnings.filter( ( warning ) => ! isVideoWarning( warning ) ),
			[ warnings ]
		),
		getImageWarningMessage
	);
	useWarningNotice(
		VIDEO_WARNING_NOTICE_ID,
		useMemo( () => warnings.filter( isVideoWarning ), [ warnings ] ),
		getVideoWarningMessage
	);

	// Announced once per video. The percentage stays silent.
	const transcodingId = transcodingVideo?.id;
	useEffect( () => {
		if ( transcodingId ) {
			speak( __( 'Converting video' ), 'polite' );
		}
	}, [ transcodingId ] );

	useEffect( () => {
		const isUploading = remaining > 0;
		const failures = csmFailureCount + getTrackedFailureCount();

		if ( isUploading && ! wasUploadingRef.current ) {
			dismissedRef.current = false;
			failuresAtStartRef.current = failures;
			speak( __( 'Media upload started' ), 'polite' );
			// A new batch started during the completion display: cancel the
			// pending dismissal so the snackbar transitions straight back
			// into the uploading state, and reset the peak so the new batch
			// counts from `1 of N` rather than resuming the previous total.
			if ( completionTimeoutRef.current ) {
				clearTimeout( completionTimeoutRef.current );
				completionTimeoutRef.current = null;
				peakRef.current = 0;
			}
		} else if ( ! isUploading && wasUploadingRef.current ) {
			// The queue drains the same way whether an item uploaded or
			// failed, so the batch is only "complete" for the files that
			// actually made it (see gutenberg#81132).
			const total = peakRef.current;
			const failed = Math.min(
				total,
				failures - failuresAtStartRef.current
			);
			const uploaded = total - failed;

			if ( uploaded === 0 ) {
				// Nothing uploaded: the per-file errors already say so, and a
				// completion snackbar next to them would contradict them. Take
				// down the progress notice rather than replacing it.
				speak( __( 'Media upload failed' ), 'polite' );
				removeNotice( NOTICE_ID );
				peakRef.current = 0;
			} else {
				const isFullSuccess = failed === 0;
				const content = isFullSuccess
					? __( 'Upload complete' )
					: sprintf(
							/* translators: 1: number of files uploaded, 2: number of files in the batch. */
							__( 'Uploaded %1$d of %2$d' ),
							uploaded,
							total
						);

				speak(
					isFullSuccess ? __( 'Media upload complete' ) : content,
					'polite'
				);

				if ( ! dismissedRef.current ) {
					createNotice( 'info', content, {
						id: NOTICE_ID,
						type: 'snackbar',
						isDismissible: false,
						explicitDismiss: false,
						speak: false,
						// No checkmark on a partial batch — some of it failed.
						icon: isFullSuccess ? UPLOAD_DONE : undefined,
						onDismiss: () => {
							dismissedRef.current = true;
						},
					} );

					completionTimeoutRef.current = setTimeout( () => {
						removeNotice( NOTICE_ID );
						completionTimeoutRef.current = null;
						peakRef.current = 0;
					}, COMPLETION_DISPLAY_MS );
				} else {
					peakRef.current = 0;
				}
			}
		}

		wasUploadingRef.current = isUploading;

		if ( ! isUploading || dismissedRef.current ) {
			return;
		}

		if ( sessionTotal > peakRef.current ) {
			peakRef.current = sessionTotal;
		}

		const total = peakRef.current;
		const current = total - remaining + 1;

		// Prefer the CSM queue's first original filename, then fall back to
		// the tracker's first pending filename.
		const filename = truncateFilename(
			csmOriginals[ 0 ]?.sourceFile?.name ||
				tracker?.pending[ 0 ] ||
				__( 'Uploading' )
		);

		let content;
		if ( transcodingVideo ) {
			// Takes over from other uploads, because it takes the longest.
			content = sprintf(
				/* translators: 1: filename, 2: progress as a percentage. */
				__( 'Converting %1$s (%2$d%%)' ),
				truncateFilename( transcodingVideo.sourceFile.name ),
				transcodingVideo.progress ?? 0
			);
		} else if ( total === 1 ) {
			content = sprintf(
				/* translators: %s: filename. */
				__( 'Uploading — %s' ),
				filename
			);
		} else {
			content = sprintf(
				/* translators: 1: current upload number, 2: total uploads, 3: filename. */
				__( 'Uploading %1$d of %2$d — %3$s' ),
				current,
				total,
				filename
			);
		}

		createNotice( 'info', content, {
			id: NOTICE_ID,
			type: 'snackbar',
			isDismissible: false,
			explicitDismiss: true,
			speak: false,
			icon: UPLOAD_SPINNER,
			onDismiss: () => {
				dismissedRef.current = true;
			},
		} );
	}, [
		remaining,
		sessionTotal,
		csmOriginals,
		csmFailureCount,
		tracker,
		transcodingVideo,
		createNotice,
		removeNotice,
	] );

	return null;
}
