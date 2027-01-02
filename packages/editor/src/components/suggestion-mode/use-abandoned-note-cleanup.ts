import { useCallback } from '@wordpress/element';
import { useDispatch, useSelect } from '@wordpress/data';
import {
	privateApis as blockEditorPrivateApis,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { unlock } from '../../lock-unlock';
import { removeNoteIdFromMetadata } from '../collab-sidebar/utils/metadata';
import { useSuggestionsProvider } from './provider';
import { useSuggestionSession } from './suggestion-session';

const { cleanEmptyObject } = unlock( blockEditorPrivateApis );

// How often, and how far apart, a trash request is made before giving up.
const TRASH_MAX_ATTEMPTS = 3;
const TRASH_RETRY_MS = 5000;

/**
 * Trash the notes created for a suggestion gesture that was abandoned before
 * its marker was written, and drop their ids from the block's note linkage.
 *
 * Every keyboard opens its note before it writes the marker, so a gesture
 * abandoned in that window (the caret moved, the intent changed, the second
 * request of a type-over failed) leaves a pending note with nothing to
 * accept or reject. The garbage collector never trashes an anchor it has not
 * observed, so the note would stay in the sidebar for good unless the gesture
 * that opened it cleans up.
 *
 * A note somebody has replied to is kept (see `deleteSuggestion`). A failed
 * trash is retried in the background, as nothing else would collect the note.
 *
 * @return Cleanup function taking the block's client id and the note ids.
 */
export default function useAbandonedNoteCleanup() {
	const { getBlockAttributes } = useSelect( blockEditorStore );
	const {
		updateBlockAttributes,
		__unstableMarkNextChangeAsNotPersistent: markNextChangeAsNotPersistent,
	} = useDispatch( blockEditorStore );
	const { deleteSuggestion } = useSuggestionsProvider();
	const { requestInterceptorBypass } = useSuggestionSession();

	return useCallback(
		async ( clientId: string, ids: any[] ) => {
			const noteIds = ids.filter( Boolean );
			if ( noteIds.length === 0 ) {
				return;
			}
			let metadata = getBlockAttributes( clientId )?.metadata;
			for ( const id of noteIds ) {
				metadata = removeNoteIdFromMetadata( metadata, id );
			}
			// Not a capture either, so it must not outrank a newer structural
			// suggestion in undo order.
			requestInterceptorBypass( clientId, { isCapture: false } );
			/*
			 * The linkage is bookkeeping, not a user edit, and must never take
			 * an undo level of its own: on a retraction path that level would
			 * pop first, restoring a `noteId` that points at a note this call
			 * is about to trash, instead of undoing the user's edit.
			 */
			markNextChangeAsNotPersistent?.( { history: 'ignore' } );
			updateBlockAttributes( clientId, {
				metadata: cleanEmptyObject( metadata ),
			} );
			const trash = async ( commentId: any, attempt = 1 ) => {
				try {
					await deleteSuggestion( { commentId } );
				} catch {
					// `deleteSuggestion` surfaces its own notice.
					if ( attempt < TRASH_MAX_ATTEMPTS ) {
						setTimeout(
							() => trash( commentId, attempt + 1 ),
							TRASH_RETRY_MS
						);
					}
				}
			};
			for ( const id of noteIds ) {
				await trash( id );
			}
		},
		[
			getBlockAttributes,
			updateBlockAttributes,
			markNextChangeAsNotPersistent,
			requestInterceptorBypass,
			deleteSuggestion,
		]
	);
}
