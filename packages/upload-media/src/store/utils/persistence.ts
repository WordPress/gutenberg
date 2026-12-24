/**
 * Durable persistence for the upload queue.
 *
 * Mirrors a serializable subset of in-flight queue items into IndexedDB so an
 * interrupted upload can be detected and resumed after a reload or crash. All
 * functions degrade to no-ops when IndexedDB is unavailable (private mode,
 * older environments) so the in-memory pipeline keeps working.
 */
import type { PersistedQueueItem, QueueItem, QueueItemId } from '../types';

const DB_NAME = 'wp-upload-media';
const DB_VERSION = 1;
const STORE_NAME = 'queue';

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days.

/**
 * Whether durable storage is usable in this environment.
 *
 * @return True when IndexedDB can be accessed.
 */
export function isPersistenceAvailable(): boolean {
	try {
		return typeof window !== 'undefined' && Boolean( window.indexedDB );
	} catch {
		return false;
	}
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
 * Does nothing for sub-sizes, which the parent regenerates on resume.
 *
 * @param item In-memory queue item.
 * @return Whether the record was stored.
 */
export async function persistItem(
	item: QueueItem | undefined
): Promise< boolean > {
	if ( ! isPersistenceAvailable() || ! item || item.parentId ) {
		return false;
	}
	const record: PersistedQueueItem = {
		id: item.id,
		batchId: item.batchId,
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
		persistedAt: Date.now(),
	};
	try {
		await withStore( 'readwrite', ( store ) => store.put( record ) );
		return true;
	} catch {
		// The disk is full, for example. The upload itself goes on.
		return false;
	}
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
export async function getAllItems(): Promise< PersistedQueueItem[] > {
	if ( ! isPersistenceAvailable() ) {
		return [];
	}
	try {
		return await withStore< PersistedQueueItem[] >( 'readonly', ( store ) =>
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
): Promise< PersistedQueueItem[] > {
	const records = await getAllItems();
	const isStale = ( { persistedAt }: PersistedQueueItem ) =>
		now - persistedAt > MAX_AGE_MS;

	await Promise.all(
		records.filter( isStale ).map( ( { id } ) => deleteItem( id ) )
	);

	return records.filter( ( record ) => ! isStale( record ) );
}
