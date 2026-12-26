import {
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from '@wordpress/element';
import { useEvent } from '@wordpress/compose';
import { useRegistry, useSelect } from '@wordpress/data';
import {
	store as coreStore,
	privateApis as coreDataPrivateApis,
} from '@wordpress/core-data';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

const { entityContainsSnapshot } = unlock( coreDataPrivateApis );

/**
 * How long the snapshot status decision waits for the shared document to
 * sync before failing open and resolving to 'missing'. The decision can
 * resolve earlier when the document proves it contains the snapshot or the
 * connection fails.
 */
export const SNAPSHOT_STATUS_SYNC_WAIT_MS = 3000;

export type SnapshotStatus = 'pending' | 'present' | 'missing';

/**
 * Decides whether the shared (CRDT) document for a post contains everything
 * a previously captured snapshot describes.
 *
 * The decision is made at most once, shortly after mount:
 *
 * - 'present' when the shared document proves it holds everything the
 *   snapshot captured. The changes the snapshot describes are either part of
 *   the document or were deliberately superseded by later changes, so any
 *   artifact recorded alongside the snapshot (an autosave, a browser backup)
 *   is redundant.
 * - 'missing' when the snapshot cannot be confirmed: no snapshot was given,
 *   collaboration is not (or no longer) enabled for the post, the sync
 *   connection failed, or the document did not confirm the snapshot within
 *   `SNAPSHOT_STATUS_SYNC_WAIT_MS`. Callers should fail open and treat the
 *   snapshotted artifact as meaningful.
 * - 'pending' while the decision is still waiting for one of those signals.
 *
 * IMPORTANT: Call this hook after the mount effect that dispatches
 * `setupEditor`, so that the collaboration check can read the current post.
 *
 * @param props            Hook props.
 * @param props.postType   The post type.
 * @param props.postId     The post ID.
 * @param [props.snapshot] Base64-encoded snapshot to check.
 *
 * @return The snapshot status.
 */
export default function useEntityContainsSnapshot( {
	postType,
	postId,
	snapshot,
}: {
	postType: string;
	postId: number | string;
	snapshot?: string;
} ): SnapshotStatus {
	const registry = useRegistry();

	const [ snapshotStatus, setSnapshotStatus ] =
		useState< SnapshotStatus >( 'pending' );

	// Whether collaboration was enabled while the decision was pending. If it
	// never was, the shared document is not consulted.
	const wasCollaborativeRef = useRef( false );

	// Selected values used to re-run the decision effect below. The effect
	// reads fresh store values, because on mount these predate `setupEditor`.
	const { syncStatus, isCollaborationEnabledForPost } = useSelect(
		( select ) => {
			if ( ! snapshot ) {
				return {
					syncStatus: undefined,
					isCollaborationEnabledForPost: false,
				};
			}

			const connectionStatus = unlock(
				select( coreStore )
			).getEntitySyncConnectionStatus( 'postType', postType, postId );

			return {
				syncStatus: connectionStatus?.status,
				isCollaborationEnabledForPost: unlock(
					select( editorStore )
				).isCollaborationEnabledForCurrentPost(),
			};
		},
		[ postType, postId, snapshot ]
	);

	// Not safe to call during render: the check flushes deferred sync updates.
	const containsSnapshot = useEvent( () =>
		entityContainsSnapshot( 'postType', postType, postId, snapshot )
	);

	useLayoutEffect( () => {
		if ( 'pending' !== snapshotStatus ) {
			return;
		}

		const isCollaborationEnabled = unlock(
			registry.select( editorStore )
		).isCollaborationEnabledForCurrentPost();

		if ( isCollaborationEnabled ) {
			wasCollaborativeRef.current = true;
		}

		// Checked first, because a document that holds the snapshot settles
		// the decision even if collaboration was since disabled (e.g.
		// incompatible metaboxes were detected) or the connection failed.
		if ( snapshot && wasCollaborativeRef.current && containsSnapshot() ) {
			setSnapshotStatus( 'present' );
			return;
		}

		const connectionStatus = unlock(
			registry.select( coreStore )
		).getEntitySyncConnectionStatus( 'postType', postType, postId );

		if (
			! snapshot ||
			! isCollaborationEnabled ||
			'disconnected' === connectionStatus?.status
		) {
			setSnapshotStatus( 'missing' );
		}
	}, [
		snapshotStatus,
		syncStatus,
		isCollaborationEnabledForPost,
		registry,
		postType,
		postId,
		snapshot,
		containsSnapshot,
	] );

	useEffect( () => {
		if ( 'pending' !== snapshotStatus ) {
			return;
		}

		const timeoutId = setTimeout( () => {
			setSnapshotStatus( containsSnapshot() ? 'present' : 'missing' );
		}, SNAPSHOT_STATUS_SYNC_WAIT_MS );

		return () => clearTimeout( timeoutId );
	}, [ snapshotStatus, containsSnapshot ] );

	return snapshotStatus;
}
