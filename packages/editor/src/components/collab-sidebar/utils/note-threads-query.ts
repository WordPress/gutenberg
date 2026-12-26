/**
 * Query that loads every note thread on a post, replies included. Shared so
 * the suggestion store reads the same cached list the sidebar loads: a
 * queried list is only found under the exact query it was fetched with.
 *
 * @param postId Post id.
 * @return Query arguments for the `root`/`comment` entity.
 */
export function getNoteThreadsQuery( postId: number ) {
	return {
		post: postId,
		type: 'note',
		status: 'all',
		per_page: -1,
	};
}
