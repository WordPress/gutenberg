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
	const { items, csmFailureCount, warnings } = useSelect( ( select ) => {
		const { getItems } = select( uploadStore );
		const { getFailureCount, getWarnings } = unlock(
			select( uploadStore )
		);
		return {
			items: getItems(),
			csmFailureCount: getFailureCount(),
			warnings: getWarnings(),
		};
	}, [] );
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

	// Remove the notices on unmount. Nothing would update them after that, so
	// an in-progress notice would be left showing the spinner, and a warning
	// would outlive the editor it belongs to. Uploads keep running, and a
	// remount picks them up again.
	useEffect( () => {
		return () => {
			if ( completionTimeoutRef.current ) {
				clearTimeout( completionTimeoutRef.current );
			}
			removeNotice( NOTICE_ID );
			removeNotice( WARNING_NOTICE_ID );
		};
	}, [ removeNotice ] );

	// An image that uploaded without all of its image sizes counts as
	// uploaded, so nothing above reports it. One snackbar covers every warning
	// added since it was last dismissed, so a gallery on a full site does not
	// stack one per image. Starting at the current length keeps a remount from
	// bringing back warnings that were already shown.
	const handledWarningsRef = useRef( warnings.length );
	useEffect( () => {
		const added = warnings.slice( handledWarningsRef.current ) as Array< {
			id: string;
			code: string;
			message: string;
		} >;
		if ( added.length === 0 ) {
			return;
		}

		// Count uploads, not warnings, in case one upload ever has several.
		const count = new Set( added.map( ( { id } ) => id ) ).size;

		let message = added[ 0 ].message;
		if ( count > 1 ) {
			const isOutOfStorage = added.every(
				( { code } ) => code === ErrorCode.STORAGE_LIMIT_REACHED
			);
			const isAboveUploadLimit = added.every(
				( { code } ) => code === ErrorCode.SIZE_ABOVE_LIMIT
			);
			if ( isOutOfStorage ) {
				message = sprintf(
					/* translators: %d: number of images */
					_n(
						'%d image was uploaded, but some of the image sizes could not be saved because this site is out of storage space.',
						'%d images were uploaded, but some of the image sizes could not be saved because this site is out of storage space.',
						count
					),
					count
				);
			} else if ( isAboveUploadLimit ) {
				message = sprintf(
					/* translators: %d: number of images */
					_n(
						'%d image was uploaded, but some of the image sizes could not be saved because they are larger than this site’s upload limit.',
						'%d images were uploaded, but some of the image sizes could not be saved because they are larger than this site’s upload limit.',
						count
					),
					count
				);
			} else {
				message = sprintf(
					/* translators: %d: number of images */
					_n(
						'%d image was uploaded, but some of the image sizes could not be saved.',
						'%d images were uploaded, but some of the image sizes could not be saved.',
						count
					),
					count
				);
			}
		}

		createNotice( 'warning', message, {
			id: WARNING_NOTICE_ID,
			type: 'snackbar',
			explicitDismiss: true,
			// Later warnings start a new snackbar and a new count.
			onDismiss: () => {
				handledWarningsRef.current = warnings.length;
			},
		} );
	}, [ warnings, createNotice ] );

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
						// @ts-expect-error `@wordpress/notices` types `icon` as `string`, but Snackbar accepts a React element.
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

		const content =
			total === 1
				? sprintf(
						/* translators: %s: filename. */
						__( 'Uploading — %s' ),
						filename
					)
				: sprintf(
						/* translators: 1: current upload number, 2: total uploads, 3: filename. */
						__( 'Uploading %1$d of %2$d — %3$s' ),
						current,
						total,
						filename
					);

		createNotice( 'info', content, {
			id: NOTICE_ID,
			type: 'snackbar',
			isDismissible: false,
			explicitDismiss: true,
			speak: false,
			// @ts-expect-error `@wordpress/notices` types `icon` as `string`, but Snackbar accepts a React element.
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
		createNotice,
		removeNotice,
	] );

	return null;
}
