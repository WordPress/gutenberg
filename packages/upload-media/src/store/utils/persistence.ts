/**
 * Durable persistence for the upload queue.
 *
 * Mirrors a serializable subset of in-flight queue items into IndexedDB so an
 * interrupted upload can be detected and resumed after a reload or crash. All
 * functions degrade to no-ops when IndexedDB is unavailable (private mode,
 * older environments) so the in-memory pipeline keeps working.
 */
import { v4 as uuidv4 } from 'uuid';
import type {
	FinishedUpload,
	PersistedQueueItem,
	QueueItem,
	QueueItemId,
} from '../types';

type StoredRecord = PersistedQueueItem | FinishedUpload;

const DB_NAME = 'wp-upload-media';
const DB_VERSION = 1;
const STORE_NAME = 'queue';

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days.

const SESSION_ID = uuidv4();
const SESSION_LOCK_PREFIX = 'wp-upload-media-session-';

/**
 * Whether interrupted uploads can be stored and told apart from running ones.
 *
 * @return True when IndexedDB and the Web Locks API are available.
 */
export function isPersistenceAvailable(): boolean {
	try {
		return Boolean( window.indexedDB && window.navigator.locks );
	} catch {
		return false;
	}
}

let sessionLock: Promise< void > | undefined;

/**
 * Holds a lock for as long as the page lives, which tells other tabs that the
 * uploads of this session are still running.
 *
 * @return Promise that resolves once the lock is held.
 */
function holdSessionLock(): Promise< void > {
	sessionLock ??= new Promise( ( resolve, reject ) => {
		navigator.locks
			.request( SESSION_LOCK_PREFIX + SESSION_ID, () => {
				resolve();
				return new Promise( () => {} );
			} )
			.catch( reject );
	} );
	return sessionLock;
}

function openDb(): Promise< IDBDatabase > {
	return new Promise( ( resolve, reject ) => {
		const request = window.indexedDB.open( DB_NAME, DB_VERSION );
		request.onupgradeneeded = () => {
			const db = request.result;
			if ( ! db.objectStoreNames.contains( STORE_NAME ) ) {
				db.createObjectStore( STORE_NAME, { keyPath: 'id' } );
			}
		};
		request.onsuccess = () => resolve( request.result );
		request.onerror = () => reject( request.error );
	} );
}

async function withStore< T >(
	mode: IDBTransactionMode,
	run: ( store: IDBObjectStore ) => IDBRequest< T >
): Promise< T > {
	const db = await openDb();
	return new Promise< T >( ( resolve, reject ) => {
		const tx = db.transaction( STORE_NAME, mode );
		const request = run( tx.objectStore( STORE_NAME ) );
		tx.oncomplete = () => {
			db.close();
			resolve( request.result );
		};
		// Also fires after a failed request.
		tx.onabort = () => {
			db.close();
			reject( tx.error );
		};
	} );
}

/**
 * Writes (or replaces) the stored record of an in-flight upload.
 *
 * Does nothing for sub-sizes, which the parent regenerates on resume, and for
 * items without a scope to offer them in.
 *
 * @param item In-memory queue item.
 * @return Whether the record was stored.
 */
export async function persistItem(
	item: QueueItem | undefined
): Promise< boolean > {
	if ( ! isPersistenceAvailable() || ! item?.scope || item.parentId ) {
		return false;
	}
	const record: PersistedQueueItem = {
		id: item.id,
		batchId: item.batchId,
		scope: item.scope,
		file: item.file,
		sourceFile: item.sourceFile,
		originalHeicFile: item.originalHeicFile,
		animatedGifFile: item.animatedGifFile,
		isUltraHdr: item.isUltraHdr,
		poster: item.poster,
		operations: item.operations,
		attachment: item.attachment,
		subSizes: item.subSizes,
		additionalData: item.additionalData,
		retryCount: item.retryCount,
		sourceUrl: item.sourceUrl,
		sourceAttachmentId: item.sourceAttachmentId,
		sessionId: SESSION_ID,
		persistedAt: Date.now(),
	};
	return putRecord( record );
}

async function putRecord( record: StoredRecord ): Promise< boolean > {
	try {
		await holdSessionLock();
		await withStore( 'readwrite', ( store ) => store.put( record ) );
		return true;
	} catch {
		// The disk is full, for example. The upload itself goes on.
		return false;
	}
}

/**
 * Replaces the stored record of an upload with its attachment, for a block
 * whose saved version still waits for the upload.
 *
 * @param item Finished queue item.
 */
export async function persistFinishedItem( item: QueueItem ): Promise< void > {
	const isStored =
		isPersistenceAvailable() &&
		( await putRecord( {
			id: item.id,
			scope: item.scope,
			attachment: item.attachment,
			isFinished: true,
			sessionId: SESSION_ID,
			persistedAt: Date.now(),
		} ) );
	if ( ! isStored ) {
		await deleteItem( item.id );
	}
}

/**
 * Reads the finished uploads of a scope.
 *
 * @param scope Scope to look in.
 * @return The records of the finished uploads.
 */
export async function getFinishedItems(
	scope: string
): Promise< FinishedUpload[] > {
	return ( await getAllItems() ).filter(
		( record ): record is FinishedUpload =>
			!! record.isFinished && record.scope === scope
	);
}

/**
 * Removes a persisted queue item by id.
 *
 * @param id Item id.
 */
export async function deleteItem( id: QueueItemId ): Promise< void > {
	if ( ! isPersistenceAvailable() ) {
		return;
	}
	try {
		await withStore( 'readwrite', ( store ) => store.delete( id ) );
	} catch {
		// Ignore - best-effort cleanup.
	}
}

/**
 * Reads all persisted queue items.
 *
 * @return The stored records, or an empty array when storage is unavailable.
 */
export async function getAllItems(): Promise< StoredRecord[] > {
	if ( ! isPersistenceAvailable() ) {
		return [];
	}
	try {
		return await withStore< StoredRecord[] >( 'readonly', ( store ) =>
			store.getAll()
		);
	} catch {
		return [];
	}
}

/**
 * Deletes the records that are too old to be worth resuming.
 *
 * @param now Current time in ms.
 * @return The remaining records.
 */
export async function pruneStale(
	now = Date.now()
): Promise< StoredRecord[] > {
	const records = await getAllItems();
	const isStale = ( { persistedAt }: StoredRecord ) =>
		now - persistedAt > MAX_AGE_MS;

	await Promise.all(
		records.filter( isStale ).map( ( { id } ) => deleteItem( id ) )
	);

	return records.filter( ( record ) => ! isStale( record ) );
}

/**
 * Takes over the interrupted uploads of a scope, so that no other tab offers
 * them as well.
 *
 * @param scope    Scope to look in.
 * @param queueIds IDs of the items this page is uploading.
 * @return The records of the interrupted uploads.
 */
export async function claimInterrupted(
	scope: string,
	queueIds: QueueItemId[]
): Promise< PersistedQueueItem[] > {
	if ( ! isPersistenceAvailable() ) {
		return [];
	}
	try {
		await holdSessionLock();
		return await navigator.locks.request(
			'wp-upload-media-claim',
			async () => {
				const { held = [] } = await navigator.locks.query();
				const heldNames = held.map( ( { name } ) => name );
				const interrupted = ( await pruneStale() ).filter(
					( record ): record is PersistedQueueItem =>
						! record.isFinished &&
						record.scope === scope &&
						( record.sessionId === SESSION_ID
							? ! queueIds.includes( record.id )
							: ! heldNames.includes(
									SESSION_LOCK_PREFIX + record.sessionId
								) )
				);
				await Promise.all(
					interrupted.map( ( record ) =>
						withStore( 'readwrite', ( store ) =>
							store.put( { ...record, sessionId: SESSION_ID } )
						)
					)
				);
				return interrupted;
			}
		);
	} catch {
		return [];
	}
}
