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
 * Returns the dates of the thread's notes and replies by other users that
 * postdate `lastSeen`.
 *
 * @param thread        Note thread.
 * @param lastSeen      `date_gmt` the user last saw the post's notes, if ever.
 * @param currentUserId Current user id. Without it nothing counts.
 * @return Unseen `date_gmt` values.
 */
function getUnseenDates(
	thread: NoteActivity,
	lastSeen?: string,
	currentUserId?: number
): string[] {
	if ( ! currentUserId ) {
		return [];
	}
	return [ thread, ...( thread.reply ?? [] ) ]
		.filter( ( note ) => note.author !== currentUserId )
		.map( ( note ) => note.date_gmt )
		.filter(
			( date ): date is string =>
				!! date && ( ! lastSeen || date > lastSeen )
		);
}

/**
 * Returns the ids of the threads with activity by other users since `lastSeen`.
 *
 * @param threads       Note threads.
 * @param lastSeen      `date_gmt` the user last saw the post's notes, if ever.
 * @param currentUserId Current user id. Without it nothing counts.
 * @return Ids of the threads with unseen activity.
 */
export function getUnseenNoteIds(
	threads: NoteActivity[],
	lastSeen?: string,
	currentUserId?: number
): number[] {
	return threads
		.filter(
			( thread ) =>
				getUnseenDates( thread, lastSeen, currentUserId ).length > 0
		)
		.map( ( thread ) => thread.id );
}

/**
 * Returns the newest `date_gmt` that "last seen" can advance to without
 * passing unseen activity in a thread that is still unread.
 *
 * @param threads       Note threads.
 * @param unreadIds     Ids of the threads still unread. None by default.
 * @param lastSeen      `date_gmt` the user last saw the post's notes, if ever.
 * @param currentUserId Current user id.
 * @return `date_gmt` to store, if there is one.
 */
export function getNotesSeenUpTo(
	threads: NoteActivity[],
	unreadIds: ReadonlySet< number | string > = new Set(),
	lastSeen?: string,
	currentUserId?: number
): string | undefined {
	const [ oldestUnseen ] = threads
		.filter( ( thread ) => unreadIds.has( thread.id ) )
		.flatMap( ( thread ) =>
			getUnseenDates( thread, lastSeen, currentUserId )
		)
		.sort();
	return threads
		.flatMap( ( thread ) => [ thread, ...( thread.reply ?? [] ) ] )
		.map( ( note ) => note.date_gmt )
		.filter( ( date ) => date && ( ! oldestUnseen || date < oldestUnseen ) )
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
