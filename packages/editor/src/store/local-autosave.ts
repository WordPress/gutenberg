import { privateApis as coreDataPrivateApis } from '@wordpress/core-data';
import { unlock } from '../lock-unlock';

const { CRDT_AUTOSAVE_SNAPSHOT_KEY } = unlock( coreDataPrivateApis );

interface LocalAutosaveBackup {
	post_title: string;
	content: string;
	excerpt: string;
	time: number;
	[ key: string ]: unknown;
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

export function localAutosaveGet(
	postId: number | string,
	isPostNew: boolean
) {
	return window.sessionStorage.getItem( postKey( postId, isPostNew ) );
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

/**
 * Returns the CRDT snapshot recorded in a parsed local autosave backup, if any.
 *
 * @param backup Parsed local autosave backup.
 *
 * @return Base64-encoded snapshot, or undefined when the
 *         backup does not record one.
 */
export function localAutosaveGetSnapshot(
	backup: LocalAutosaveBackup | null | undefined
): string | undefined {
	return backup?.[ CRDT_AUTOSAVE_SNAPSHOT_KEY ] as string | undefined;
}

export function localAutosaveClear(
	postId: number | string,
	isPostNew: boolean
) {
	window.sessionStorage.removeItem( postKey( postId, isPostNew ) );
}
