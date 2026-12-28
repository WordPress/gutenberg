/**
 * A note or reply, with only the fields the unseen-activity checks read.
 */
export interface NoteActivity {
	id: number;
	author?: number;
	seen?: boolean;
	reply?: NoteActivity[];
}

/**
 * Returns the ids of the notes and replies by other users that the current
 * user has not seen.
 *
 * A note without a `seen` field counts as seen, so nothing is flagged on a
 * site that does not track seen notes.
 *
 * @param threads       Note threads.
 * @param currentUserId Current user id. Without it nothing counts.
 * @return Ids of the unseen notes and replies.
 */
export function getUnseenNoteIds(
	threads: NoteActivity[],
	currentUserId?: number
): number[] {
	if ( ! currentUserId ) {
		return [];
	}
	return threads
		.flatMap( ( thread ) => [ thread, ...( thread.reply ?? [] ) ] )
		.filter(
			( note ) => note.author !== currentUserId && note.seen === false
		)
		.map( ( note ) => note.id );
}
