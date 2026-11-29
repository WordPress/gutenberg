import { removeQueryArgs } from '@wordpress/url';

/**
 * With classic meta boxes, restoring a revision loads the editor again, so
 * the notice confirming it has to survive the page it was created on.
 */
const STORAGE_KEY = 'wp-editor-restored-revision';

interface RestoredRevision {
	/** The post type of the restored post. */
	postType: string;
	/** The ID of the restored post. */
	postId: string | number;
	/** The date of the restored revision. */
	date?: string;
}

/**
 * Stores the notice for the next editor load.
 *
 * @param notice          The restored revision.
 * @param notice.postType
 * @param notice.postId
 * @param notice.date
 */
export function setRestoredRevisionNotice( {
	postType,
	postId,
	date,
}: RestoredRevision ): void {
	try {
		window.sessionStorage.setItem(
			STORAGE_KEY,
			JSON.stringify( { postType, postId: String( postId ), date } )
		);
	} catch {
		// Session storage can be unavailable or full. The notice is not
		// essential, and the restored post is shown either way.
	}
}

/**
 * Returns the stored notice for a post, if there is one, and removes it.
 *
 * @param post          The post being loaded.
 * @param post.postType
 * @param post.postId
 * @return The restored revision, or null when there is nothing to show for
 *         this post.
 */
export function takeRestoredRevisionNotice( {
	postType,
	postId,
}: Pick< RestoredRevision, 'postType' | 'postId' > ): {
	date: string | null;
} | null {
	let notice;
	try {
		const stored = window.sessionStorage.getItem( STORAGE_KEY );
		window.sessionStorage.removeItem( STORAGE_KEY );
		notice = stored ? JSON.parse( stored ) : null;
	} catch {
		return null;
	}

	if (
		notice?.postType !== postType ||
		notice?.postId !== String( postId )
	) {
		return null;
	}

	return { date: typeof notice.date === 'string' ? notice.date : null };
}

/**
 * Loads the editor again, outside revisions mode.
 */
export function reloadEditor(): void {
	const url = removeQueryArgs( window.location.href, 'revision' );
	if ( url === window.location.href ) {
		window.location.reload();
	} else {
		window.location.href = url;
	}
}
