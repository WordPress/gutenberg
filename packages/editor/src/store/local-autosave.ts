import { privateApis as coreDataPrivateApis } from '@wordpress/core-data';
import { unlock } from '../lock-unlock';
import type { LocalAutosave, LocalAutosaveBackup } from './utils/types';

const { CRDT_AUTOSAVE_SNAPSHOT_KEY } = unlock( coreDataPrivateApis );

let hasStorageSupport: boolean | undefined;

/**
 * Function which returns true if the current environment supports browser
 * sessionStorage, or false otherwise. The result of this function is cached and
 * reused in subsequent invocations.
 */
export function hasSessionStorageSupport(): boolean {
	if ( hasStorageSupport !== undefined ) {
		return hasStorageSupport;
	}

	try {
		// Private Browsing in Safari 10 and earlier will throw an error when
		// attempting to set into sessionStorage. The test here is intentional in
		// causing a thrown error as condition bailing from local autosave.
		window.sessionStorage.setItem( '__wpEditorTestSessionStorage', '' );
		window.sessionStorage.removeItem( '__wpEditorTestSessionStorage' );
		hasStorageSupport = true;
	} catch {
		hasStorageSupport = false;
	}

	return hasStorageSupport;
}

/**
 * Function returning a sessionStorage key to set or retrieve a given post's
 * automatic session backup.
 *
 * Keys are crucially prefixed with 'wp-autosave-' so that wp-login.php's
 * `loggedout` handler can clear sessionStorage of any user-private content.
 *
 * @see https://github.com/WordPress/wordpress-develop/blob/6dad32d2aed47e6c0cf2aee8410645f6d7aba6bd/src/wp-login.php#L103
 *
 * @param postId    Post ID.
 * @param isPostNew Whether post new.
 *
 * @return sessionStorage key
 */
function postKey( postId: number | string, isPostNew: boolean ): string {
	return `wp-autosave-block-editor-post-${
		isPostNew ? 'auto-draft' : postId
	}`;
}

/**
 * Returns the browser backup of a post.
 *
 * @param postId    Post ID.
 * @param isPostNew Whether post new.
 *
 * @return The backup, or null when there is none or it can't be parsed.
 */
export function localAutosaveGet(
	postId: number | string,
	isPostNew: boolean
): LocalAutosave | null {
	const item = window.sessionStorage.getItem( postKey( postId, isPostNew ) );
	if ( ! item ) {
		return null;
	}

	let backup: LocalAutosaveBackup | null;
	try {
		backup = JSON.parse( item );
	} catch {
		return null;
	}

	if ( ! backup ) {
		return null;
	}

	return {
		title: backup.post_title,
		content: backup.content,
		excerpt: backup.excerpt,
		time: backup.time,
		crdtSnapshot: backup[ CRDT_AUTOSAVE_SNAPSHOT_KEY ] as
			string | undefined,
	};
}

export function localAutosaveSet(
	postId: number | string,
	isPostNew: boolean,
	title: string,
	content: string,
	excerpt: string,
	crdtSnapshot?: string
) {
	const backup: LocalAutosaveBackup = {
		post_title: title,
		content,
		excerpt,
		time: Date.now(),
	};

	// During real-time collaboration, record which shared document state this
	// backup captured. A later session can then verify that the shared
	// document already accounts for the backup's changes and skip the
	// "restore the backup" notice.
	if ( crdtSnapshot ) {
		backup[ CRDT_AUTOSAVE_SNAPSHOT_KEY ] = crdtSnapshot;
	}

	const key = postKey( postId, isPostNew );

	try {
		window.sessionStorage.setItem( key, JSON.stringify( backup ) );
	} catch ( error ) {
		if ( ! backup[ CRDT_AUTOSAVE_SNAPSHOT_KEY ] ) {
			throw error;
		}

		// In the unlikely event that the snapshot is too large for storage,
		// ensure we still store content without a snapshot. At worst, this results
		// in a notice that locally-saved content is available that isn't necessary.
		delete backup[ CRDT_AUTOSAVE_SNAPSHOT_KEY ];
		window.sessionStorage.setItem( key, JSON.stringify( backup ) );
	}
}

export function localAutosaveClear(
	postId: number | string,
	isPostNew: boolean
) {
	window.sessionStorage.removeItem( postKey( postId, isPostNew ) );
}
