import { __ } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { useDispatch, useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as noticesStore } from '@wordpress/notices';
import { decodeEntities } from '@wordpress/html-entities';

interface ReactionSummaryEntry {
	count: number;
	// The current user's reaction comment ID; 0 when they have not reacted
	// with this emoji.
	current_user_reaction: number;
}

/**
 * The reaction summary keyed by emoji hex key.
 */
export type ReactionSummary = Record< string, ReactionSummaryEntry >;

/**
 * The parts of a cached note thread that reactions read and write.
 */
interface ReactionThread {
	id: number;
	reaction_summary?: ReactionSummary | null;
	replies?: Array< {
		id: number;
		reaction_summary?: ReactionSummary | null;
	} >;
}

/**
 * Writes a note's reaction summary into its cached thread.
 *
 * A thread carries its replies, so a reply's summary is updated inside the
 * thread's `replies`.
 *
 * @param thread  The cached thread record.
 * @param noteId  The ID of the thread's root note or of one of its replies.
 * @param summary The note's reaction summary, as the reactions route returns it.
 * @return The thread with the summary in place.
 */
export function applyReactionSummary< T extends ReactionThread >(
	thread: T,
	noteId: number,
	summary: ReactionSummary
): T {
	if ( thread.id === noteId ) {
		return { ...thread, reaction_summary: summary };
	}

	return {
		...thread,
		replies: thread.replies?.map( ( reply ) =>
			reply.id === noteId
				? { ...reply, reaction_summary: summary }
				: reply
		),
	};
}

/*
 * A second click before the first toggle lands reads the same summary and
 * would repeat the request.
 */
const pendingToggles = new Set< string >();

/**
 * A callback to toggle one of the current user's reactions on a note.
 *
 * @param noteId    The note ID.
 * @param threadId  The ID of the thread the note belongs to: its own ID for a
 *                  root note, its parent's for a reply.
 * @param reactions The note's current reaction summary.
 * @return The toggle callback.
 */
export function useToggleNoteReaction(
	noteId: number,
	threadId: number,
	reactions: ReactionSummary | null | undefined
): ( hexKey: string ) => Promise< void > {
	const { getEntityRecord } = useSelect( coreStore );
	const { createNotice } = useDispatch( noticesStore );
	const { receiveEntityRecords } = useDispatch( coreStore );

	return async function toggleReaction( hexKey: string ) {
		const toggleKey = `${ noteId }:${ hexKey }`;
		if ( pendingToggles.has( toggleKey ) ) {
			return;
		}
		pendingToggles.add( toggleKey );

		try {
			// Both methods are idempotent and return the note's new summary.
			const response = await apiFetch< { reactions: ReactionSummary } >( {
				path: `/wp/v2/notes/${ noteId }/reactions/${ hexKey }`,
				method: reactions?.[ hexKey ]?.current_user_reaction
					? 'DELETE'
					: 'PUT',
			} );

			const thread = getEntityRecord(
				'commentType',
				'note',
				threadId
			) as ReactionThread | undefined;
			if ( thread ) {
				receiveEntityRecords( 'commentType', 'note', [
					applyReactionSummary( thread, noteId, response.reactions ),
				] );
			}
		} catch ( error ) {
			const { message, code } = ( error ?? {} ) as {
				message?: string;
				code?: string;
			};
			createNotice(
				'error',
				message && code !== 'unknown_error'
					? decodeEntities( message )
					: __( 'An error occurred while performing an update.' ),
				{ type: 'snackbar', isDismissible: true }
			);
		} finally {
			pendingToggles.delete( toggleKey );
		}
	};
}
