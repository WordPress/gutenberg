/*
 * `date_gmt` is a fixed-width `Y-m-d\TH:i:s` string, so timestamps compare
 * and sort as strings. Parsing them as `Date` would read them as local time.
 */

/**
 * A note or reply, with only the fields the unseen-activity checks read.
 */
export interface NoteActivity {
	id: number;
	author?: number;
	date_gmt?: string;
	reply?: NoteActivity[];
}

/**
 * Returns the threads' notes and replies as one list.
 *
 * @param threads Note threads.
 * @return Every note and reply.
 */
function getAllNotes( threads: NoteActivity[] ): NoteActivity[] {
	return threads.flatMap( ( thread ) => [
		thread,
		...( thread.reply ?? [] ),
	] );
}

/**
 * Returns the ids of the notes and replies by other users since `lastSeen`.
 *
 * @param threads       Note threads.
 * @param lastSeen      `date_gmt` the user last saw the post's notes, if ever.
 * @param currentUserId Current user id. Without it nothing counts.
 * @return Ids of the unseen notes and replies.
 */
export function getUnseenNoteIds(
	threads: NoteActivity[],
	lastSeen?: string,
	currentUserId?: number
): number[] {
	if ( ! currentUserId ) {
		return [];
	}
	return getAllNotes( threads )
		.filter(
			( note ) =>
				note.author !== currentUserId &&
				!! note.date_gmt &&
				( ! lastSeen || note.date_gmt > lastSeen )
		)
		.map( ( note ) => note.id );
}

/**
 * Returns the newest `date_gmt` that "last seen" can advance to without
 * passing a note that is still unread.
 *
 * @param threads   Note threads.
 * @param unreadIds Ids of the notes and replies still unread. None by default.
 * @param lastSeen  `date_gmt` the user last saw the post's notes, if ever.
 * @return `date_gmt` to store, if there is one.
 */
export function getNotesSeenUpTo(
	threads: NoteActivity[],
	unreadIds: ReadonlySet< number | string > = new Set(),
	lastSeen?: string
): string | undefined {
	const dates = getAllNotes( threads )
		.filter( ( note ) => !! note.date_gmt )
		.map( ( note ) => ( {
			date: note.date_gmt as string,
			isUnread: unreadIds.has( note.id ),
		} ) );
	const [ oldestUnread ] = dates
		.filter(
			( { date, isUnread } ) =>
				isUnread && ( ! lastSeen || date > lastSeen )
		)
		.map( ( { date } ) => date )
		.sort();
	return dates
		.map( ( { date } ) => date )
		.filter( ( date ) => ! oldestUnread || date < oldestUnread )
		.sort()
		.pop();
}

/**
 * Records a post's "notes last seen" timestamp, keeping only the `limit` most
 * recently seen posts.
 *
 * @param lastSeen  Existing `{ [ postId ]: date_gmt }` map.
 * @param postId    Post the timestamp belongs to.
 * @param timestamp Newest `date_gmt` the user has been shown.
 * @param limit     How many posts to keep.
 * @return New map.
 */
export function setNotesLastSeen(
	lastSeen: Record< string, string > | undefined,
	postId: number,
	timestamp: string,
	limit: number
): Record< string, string > {
	const updated: Record< string, string > = {
		...lastSeen,
		[ postId ]: timestamp,
	};
	return Object.fromEntries(
		Object.entries( updated )
			.sort( ( [ , a ], [ , b ] ) => b.localeCompare( a ) )
			.slice( 0, limit )
	);
}
