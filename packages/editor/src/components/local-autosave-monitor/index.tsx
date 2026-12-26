import { useCallback, useEffect, useMemo, useRef } from '@wordpress/element';
import { ifCondition, usePrevious } from '@wordpress/compose';
import { useSelect, useDispatch, useRegistry } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { dateI18n, getSettings as getDateSettings } from '@wordpress/date';
import { store as noticesStore } from '@wordpress/notices';
import AutosaveMonitor from '../autosave-monitor';
import {
	localAutosaveGet,
	localAutosaveClear,
	hasSessionStorageSupport,
} from '../../store/local-autosave';
import { store as editorStore } from '../../store';
import { BROWSER_BACKUP_NOTICE_ID } from '../../store/constants';
import { unlock } from '../../lock-unlock';
import useEntityContainsSnapshot from '../provider/use-entity-contains-snapshot';

const requestIdleCallback = window.requestIdleCallback
	? window.requestIdleCallback
	: window.requestAnimationFrame;

/**
 * Custom hook which manages the creation of a notice prompting the user to
 * restore a local autosave, if one exists.
 *
 * Under real-time collaboration, the backup records a Yjs snapshot of the
 * shared document it captured. The notice decision is deferred until the
 * shared document is checked against that snapshot (see
 * `useEntityContainsSnapshot`): a positive result proves the shared
 * document already accounts for everything the backup captured (even when
 * the post content has since moved on, e.g. after a revision restore), so
 * the backup is redundant and is cleared without a notice.
 */
function useAutosaveNotice() {
	const registry = useRegistry();
	const { postId, postType, isEditedPostNew } = useSelect(
		( select ) => ( {
			postId: select( editorStore ).getCurrentPostId(),
			postType: select( editorStore ).getCurrentPostType(),
			isEditedPostNew: select( editorStore ).isEditedPostNew(),
		} ),
		[]
	);

	// Read the backup once per post, so that its snapshot (if any) can drive
	// the snapshot status decision below.
	const localAutosave = useMemo(
		() => localAutosaveGet( postId!, isEditedPostNew ),
		[ postId, isEditedPostNew ]
	);

	const snapshotStatus = useEntityContainsSnapshot( {
		postType: postType!,
		postId: postId!,
		snapshot: localAutosave?.crdtSnapshot,
	} );

	useEffect( () => {
		if ( ! localAutosave ) {
			return;
		}

		// Keep waiting for the snapshot status to resolve.
		if ( 'pending' === snapshotStatus ) {
			return;
		}

		if ( 'present' === snapshotStatus ) {
			// The shared document provably holds everything the backup
			// captured, so the backup is redundant even when its content
			// differs from the current post (e.g. after a revision restore).
			localAutosaveClear( postId!, isEditedPostNew );
			return;
		}

		const { title, content, excerpt, time } = localAutosave;
		const edits = { title, content, excerpt };

		const { getEditedPostAttribute, getEditorSettings } =
			registry.select( editorStore );

		// Only display a notice if there is a difference between what has been
		// saved and that which is stored in sessionStorage.
		const hasDifference = Object.entries( edits ).some(
			( [ key, value ] ) => value !== getEditedPostAttribute( key )
		);

		if ( ! hasDifference ) {
			// If there is no difference, it can be safely ejected from storage.
			localAutosaveClear( postId!, isEditedPostNew );
			return;
		}

		const hasRemoteAutosave = !! getEditorSettings().autosave;
		if ( hasRemoteAutosave ) {
			return;
		}

		const { createWarningNotice } = registry.dispatch( noticesStore );
		const { viewBrowserBackup } = unlock(
			registry.dispatch( editorStore )
		);

		createWarningNotice(
			// Backups written before the time was recorded don't have one.
			time
				? sprintf(
						/* translators: %s: Date and time the backup was made. */
						__(
							'The backup of this post in your browser from %s is different from the version below.'
						),
						dateI18n( getDateSettings().formats.datetime, time )
					)
				: __(
						'The backup of this post in your browser is different from the version below.'
					),
			{
				id: BROWSER_BACKUP_NOTICE_ID,
				actions: [
					{
						label: __( 'View the backup' ),
						onClick: () =>
							viewBrowserBackup( {
								...edits,
								time,
							} ),
					},
				],
			}
		);
	}, [ registry, postId, isEditedPostNew, localAutosave, snapshotStatus ] );
}

/**
 * Custom hook which ejects a local autosave after a successful save occurs.
 */
function useAutosavePurge() {
	const { postId, isEditedPostNew, isDirty, isAutosaving, didError } =
		useSelect(
			( select ) => ( {
				postId: select( editorStore ).getCurrentPostId(),
				isEditedPostNew: select( editorStore ).isEditedPostNew(),
				isDirty: select( editorStore ).isEditedPostDirty(),
				isAutosaving: select( editorStore ).isAutosavingPost(),
				didError: select( editorStore ).didPostSaveRequestFail(),
			} ),
			[]
		);

	const lastIsDirtyRef = useRef( isDirty );
	const lastIsAutosavingRef = useRef( isAutosaving );

	useEffect( () => {
		if (
			! didError &&
			( ( lastIsAutosavingRef.current && ! isAutosaving ) ||
				( lastIsDirtyRef.current && ! isDirty ) )
		) {
			localAutosaveClear( postId!, isEditedPostNew );
		}

		lastIsDirtyRef.current = isDirty;
		lastIsAutosavingRef.current = isAutosaving;
	}, [ isDirty, isAutosaving, didError ] );

	// Once the isEditedPostNew changes from true to false, let's clear the auto-draft autosave.
	const wasEditedPostNew = usePrevious( isEditedPostNew );
	const prevPostId = usePrevious( postId );
	useEffect( () => {
		if ( prevPostId === postId && wasEditedPostNew && ! isEditedPostNew ) {
			localAutosaveClear( postId!, true );
		}
	}, [ isEditedPostNew, postId ] );
}

function LocalAutosaveMonitor() {
	const { autosave } = useDispatch( editorStore );
	const deferredAutosave = useCallback( () => {
		requestIdleCallback( () => autosave( { local: true } ) );
	}, [] );
	useAutosaveNotice();
	useAutosavePurge();

	const localAutosaveInterval = useSelect(
		( select ) =>
			select( editorStore ).getEditorSettings().localAutosaveInterval,
		[]
	);

	return (
		<AutosaveMonitor
			interval={ localAutosaveInterval }
			autosave={ deferredAutosave }
		/>
	);
}

/**
 * Monitors local autosaves of a post in the editor.
 * It uses several hooks and functions to manage autosave behavior:
 * - `useAutosaveNotice` hook: Manages the creation of a notice prompting the user to restore a local autosave, if one exists.
 * - `useAutosavePurge` hook: Ejects a local autosave after a successful save occurs.
 * - `hasSessionStorageSupport` function: Checks if the current environment supports browser sessionStorage.
 * - `LocalAutosaveMonitor` component: Uses the `AutosaveMonitor` component to perform autosaves at a specified interval.
 *
 * The module also checks for sessionStorage support and conditionally exports the `LocalAutosaveMonitor` component based on that.
 *
 * @module LocalAutosaveMonitor
 */
export default ifCondition( hasSessionStorageSupport )( LocalAutosaveMonitor );
