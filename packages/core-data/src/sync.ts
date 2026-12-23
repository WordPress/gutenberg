import fastDeepEqual from 'fast-deep-equal/es6/index.js';
import { dispatch, resolveSelect, select } from '@wordpress/data';
import warning from '@wordpress/warning';
import {
	ConnectionErrorCode,
	createSyncManager,
	Delta,
	CRDT_DOC_META_PERSISTENCE_KEY,
	CRDT_RECORD_MAP_KEY,
	LOCAL_EDITOR_ORIGIN,
	LOCAL_UNDO_IGNORED_ORIGIN,
	retrySyncConnection,
	type CollectionHandlers,
	type ConnectionStatus,
	type ObjectID,
	type RecordHandlers,
	type SyncConfig,
	type SyncManager,
	type Y,
} from '@wordpress/sync';
import {
	registerEntitySyncManager,
	getEntitySyncManager,
	type EntitySyncBeforeSaveContext,
	type EntitySyncCollectionHandlers,
	type EntitySyncEditOptions,
	type EntitySyncManager,
	type EntitySyncRecord,
	type EntitySyncRecordHandlers,
	type EntitySyncRecordId,
} from './entity-sync';
import {
	getCollaboratorInfo,
	subscribeToSelectionChanges,
} from './awareness/provider';
import type { BaseAwareness } from './awareness/base-awareness';
import type { PostEditorAwareness } from './awareness/post-editor-awareness';
import { DEFAULT_ENTITY_KEY } from './entities';
import { unlock } from './lock-unlock';
import { STORE_NAME } from './name';
import type { AnyFunction } from './types';
import {
	getRawValue,
	POST_META_KEY_FOR_CRDT_DOC_PERSISTENCE,
} from './utils/crdt';
import { restoreSelection, getSelectionHistory } from './utils/crdt-selection';
import isNumericID from './utils/is-numeric-id';
import { saveCRDTDoc } from './utils/save-crdt-doc';

export {
	ConnectionErrorCode,
	Delta,
	CRDT_DOC_META_PERSISTENCE_KEY,
	CRDT_RECORD_MAP_KEY,
	LOCAL_EDITOR_ORIGIN,
	LOCAL_UNDO_IGNORED_ORIGIN,
};

/**
 * Key under which an autosave records the CRDT snapshot describing its
 * content. Used both as the REST autosave request parameter and as the key in
 * the local (sessionStorage) autosave backup.
 *
 * This string must match CRDT_SNAPSHOT_PARAM in
 * Gutenberg_REST_Autosaves_Controller on the PHP side.
 */
export const CRDT_AUTOSAVE_SNAPSHOT_KEY = 'crdt_snapshot';

// PHP selects the engine before core-data loads. Older hosts omit the slug.
const engine = globalThis.window?.__experimentalEnableRealTimeCollaboration
	? ( globalThis.window.__experimentalCollaborationEngine ?? 'yjs' )
	: undefined;
let syncManager: SyncManager;

export function getSyncManager(): SyncManager | undefined {
	if ( syncManager ) {
		return syncManager;
	}

	if ( engine !== 'yjs' ) {
		return undefined;
	}

	syncManager = createSyncManager();

	return syncManager;
}

/**
 * Return whether a sync manager has already been created. Use this when you
 * only want to interact with an existing sync manager (e.g. to tear it down),
 * without `getSyncManager()` bootstrapping one if none exists.
 */
export function hasSyncManager(): boolean {
	return Boolean( syncManager );
}

/**
 * Encode a synced entity's current CRDT state as a snapshot. Returns undefined
 * when the entity is not being synced.
 *
 * @param {string}        kind     Entity kind.
 * @param {string}        name     Entity name.
 * @param {string|number} recordId Record ID.
 * @return {string|undefined} Base64-encoded snapshot.
 */
export function getEntitySnapshot(
	kind: string,
	name: string,
	recordId: string | number
): string | undefined {
	if ( ! hasSyncManager() ) {
		return undefined;
	}

	return getSyncManager()?.getEntitySnapshot(
		`${ kind }/${ name }`,
		`${ recordId }`
	);
}

/**
 * Determine whether a synced entity's CRDT document contains everything the
 * given snapshot describes. Returns false when the entity is not being synced
 * or the snapshot cannot be decoded, so callers fail open.
 *
 * @param {string}        kind            Entity kind.
 * @param {string}        name            Entity name.
 * @param {string|number} recordId        Record ID.
 * @param {string}        encodedSnapshot Base64-encoded snapshot.
 * @return {boolean} Whether the document contains the snapshotted state.
 */
export function entityContainsSnapshot(
	kind: string,
	name: string,
	recordId: string | number,
	encodedSnapshot: string
): boolean {
	if ( ! hasSyncManager() ) {
		return false;
	}

	return (
		getSyncManager()?.entityContainsSnapshot(
			`${ kind }/${ name }`,
			`${ recordId }`,
			encodedSnapshot
		) ?? false
	);
}

// Post meta is applied to the CRDT one subkey at a time, so compare the save
// response at the same granularity to avoid carrying stale sibling values.
function getServerMutatedMetaFields(
	updatedMeta: EntitySyncRecord | undefined,
	persistedMeta: EntitySyncRecord | undefined,
	syncedMeta: EntitySyncRecord | undefined
): EntitySyncRecord {
	const baseline = { ...persistedMeta, ...syncedMeta };

	return Object.fromEntries(
		Object.entries( updatedMeta ?? {} ).filter( ( [ key, value ] ) => {
			if ( key === POST_META_KEY_FOR_CRDT_DOC_PERSISTENCE ) {
				// The persisted CRDT snapshot may change on save and is
				// intentionally excluded from CRDT meta synchronization, so it
				// is not a server mutation.
				return false;
			}

			return ! fastDeepEqual( value, baseline[ key ] );
		} )
	);
}

/**
 * The fields of a save response that differ from what the client sent (or
 * held before the save): the changes the server made on its own, which the
 * shared document must learn about.
 *
 * @param updatedRecord   The save response.
 * @param persistedRecord The record before the save.
 * @param syncedChanges   The edits that were sent.
 * @return The server-mutated fields.
 */
export function getServerMutatedFields(
	updatedRecord: EntitySyncRecord,
	persistedRecord: EntitySyncRecord,
	syncedChanges: EntitySyncRecord
): EntitySyncRecord {
	return Object.fromEntries(
		Object.entries( updatedRecord ).flatMap( ( [ key, value ] ) => {
			if ( key === 'meta' ) {
				const serverMutatedMeta = getServerMutatedMetaFields(
					value as EntitySyncRecord | undefined,
					persistedRecord.meta as EntitySyncRecord | undefined,
					syncedChanges.meta as EntitySyncRecord | undefined
				);

				return Object.keys( serverMutatedMeta ).length
					? [ [ key, serverMutatedMeta ] ]
					: [];
			}

			const baseline =
				key in syncedChanges
					? syncedChanges[ key ]
					: persistedRecord[ key ];

			// The save response nests raw attributes as `{ raw, rendered }`
			// while the baseline holds raw strings; compare raw values so the
			// shape difference does not read as a server mutation.
			const wasServerMutated = ! fastDeepEqual(
				getRawValue( value ) ?? value,
				getRawValue( baseline ) ?? baseline
			);

			return wasServerMutated ? [ [ key, value ] ] : [];
		} )
	);
}

/**
 * How the adapter reaches the core-data store: the registry-bound
 * `select`/`dispatch`/`resolveSelect`. Defaults to the default registry.
 */
export interface CoreDataAccess {
	select: AnyFunction;
	dispatch: AnyFunction;
	resolveSelect: AnyFunction;
}

const defaultDataAccess: CoreDataAccess = { select, dispatch, resolveSelect };

// The `@wordpress/sync` manager templates ids into room names, so a record
// id passes through as core-data holds it (a number for posts).
function toObjectId( recordId: EntitySyncRecordId ): ObjectID {
	return recordId as ObjectID;
}

/**
 * The entity sync manager that adapts core-data's entity sync interface
 * (`entity-sync.ts`) to the `@wordpress/sync` manager, so the real-time
 * collaboration experiment keeps working exactly as before through the
 * interface. Registered at load time when Yjs is selected.
 *
 * @param data How to reach the core-data store; defaults to the default
 *             registry.
 * @return The manager to register.
 */
export function createDefaultEntitySyncManager(
	data: CoreDataAccess = defaultDataAccess
): EntitySyncManager {
	const getSyncConfig = (
		kind: string,
		name: string
	): SyncConfig | undefined =>
		data.select( STORE_NAME ).getEntityConfig( kind, name )?.syncConfig;

	return {
		services: {
			getAwareness( objectType, objectId ) {
				const awareness = getSyncManager()?.getAwareness<
					PostEditorAwareness | BaseAwareness
				>( objectType, objectId );
				// Start tracking selections only when the editor requests awareness.
				awareness?.setUp();
				return awareness;
			},
			retry: retrySyncConnection,
		},
		shouldSync( kind, name ) {
			const config = getSyncConfig( kind, name );
			// Yjs must be able to persist the shared document with the post.
			return Boolean(
				config && ( kind !== 'postType' || config.supportsPersistence )
			);
		},

		isLoaded( kind, name, recordId ) {
			// A keyless record is never loaded, and nothing is loaded before
			// a sync manager exists, so do not create one just to answer.
			if ( undefined === recordId || ! hasSyncManager() ) {
				return false;
			}

			return Boolean(
				getSyncManager()?.isLoaded(
					`${ kind }/${ name }`,
					toObjectId( recordId )
				)
			);
		},

		load( kind, name, recordId, record, handlers ) {
			const syncConfig = getSyncConfig( kind, name );
			const manager = getSyncManager();

			if ( ! syncConfig || ! manager ) {
				return;
			}

			return manager.load(
				syncConfig,
				`${ kind }/${ name }`,
				toObjectId( recordId ),
				record,
				createRecordHandlers(
					data,
					syncConfig,
					kind,
					name,
					recordId,
					handlers
				)
			);
		},

		loadCollection( kind, name, handlers ) {
			const syncConfig = getSyncConfig( kind, name );
			const manager = getSyncManager();

			if ( ! syncConfig || ! manager ) {
				return;
			}

			return manager.loadCollection(
				syncConfig,
				`${ kind }/${ name }`,
				createCollectionHandlers( data, kind, name, handlers )
			);
		},

		update( kind, name, recordId, edits, options ) {
			if ( undefined === recordId || ! getSyncConfig( kind, name ) ) {
				return;
			}

			getSyncManager()?.update(
				`${ kind }/${ name }`,
				toObjectId( recordId ),
				edits,
				getEditOrigin( options ),
				{ isNewUndoLevel: isNewUndoLevel( options ) }
			);
		},

		beforeSave( kind, name, recordId, edits, context ) {
			if ( undefined === recordId || ! getSyncConfig( kind, name ) ) {
				return;
			}

			return beforeSave( kind, name, recordId, edits, context );
		},

		afterSave( kind, name, recordId, context ) {
			if ( ! getSyncConfig( kind, name ) ) {
				return;
			}

			const { savedRecord, persistedRecord, edits } = context;
			const syncChanges = persistedRecord
				? getServerMutatedFields( savedRecord, persistedRecord, edits )
				: savedRecord;

			// Use an untracked origin so that the save response does not
			// create undo levels.
			getSyncManager()?.update(
				`${ kind }/${ name }`,
				undefined === recordId ? null : toObjectId( recordId ),
				syncChanges,
				LOCAL_UNDO_IGNORED_ORIGIN,
				{ isSave: true }
			);
		},

		unload( kind, name, recordId ) {
			if ( ! getSyncConfig( kind, name ) ) {
				return;
			}

			getSyncManager()?.unload(
				`${ kind }/${ name }`,
				toObjectId( recordId )
			);
		},

		unloadAll() {
			if ( hasSyncManager() ) {
				getSyncManager()?.unloadAll();
			}
		},

		// A getter, so the value is read when core-data asks. There is no
		// history before a sync manager exists, and asking must not create
		// one.
		get undoHistory() {
			if ( ! hasSyncManager() ) {
				return undefined;
			}

			const undoManager = getSyncManager()?.undoManager;
			if ( ! undoManager ) {
				return undefined;
			}

			return {
				undo: ( kind, name, recordId ) =>
					undoManager.undo(
						`${ kind }/${ name }`,
						toObjectId( recordId )
					),
				redo: ( kind, name, recordId ) =>
					undoManager.redo(
						`${ kind }/${ name }`,
						toObjectId( recordId )
					),
				stopCapturing: () => undoManager.stopCapturing(),
				clearRedo: () => undoManager.clearRedo(),
			};
		},
	};
}

function getEditOrigin( options: EntitySyncEditOptions ): string {
	// Use an untracked origin for undoIgnore changes so the Yjs UndoManager
	// does not capture them as undo levels, while still syncing them to the
	// CRDT document and other peers.
	return options.undoIgnore ? LOCAL_UNDO_IGNORED_ORIGIN : LOCAL_EDITOR_ORIGIN;
}

function isNewUndoLevel( options: EntitySyncEditOptions ): boolean {
	// Transient changes (`isCached`) merge into the current undo level;
	// completed ones start a new level. `undoIgnore` never touches undo.
	return options.undoIgnore ? false : ! options.isCached;
}

async function beforeSave(
	kind: string,
	name: string,
	recordId: EntitySyncRecordId,
	edits: EntitySyncRecord,
	{ persistedRecord, isAutosave }: EntitySyncBeforeSaveContext
): Promise< EntitySyncRecord | void > {
	const manager = getSyncManager();

	if ( ! manager ) {
		return;
	}

	const objectType = `${ kind }/${ name }`;
	const objectId = toObjectId( recordId );

	// `saveEntityRecord` can be called directly, bypassing
	// `editEntityRecord`, so make sure its changes enter the CRDT first. An
	// autosave snapshots the document below, and a regular save creates the
	// persisted document from it, so both must see these changes.
	if ( persistedRecord ) {
		manager.update(
			objectType,
			objectId,
			edits,
			LOCAL_UNDO_IGNORED_ORIGIN
		);
	}

	const syncEdits: EntitySyncRecord = {};

	if ( isAutosave ) {
		// Capture the CRDT snapshot in the same tick as the payload so it
		// describes exactly the content being autosaved.
		const snapshot = manager.getEntitySnapshot( objectType, objectId );

		if ( snapshot ) {
			syncEdits[ CRDT_AUTOSAVE_SNAPSHOT_KEY ] = snapshot;
		}
	}

	// Send the persisted CRDT document in `meta` with every request that
	// writes the parent post, so the post content and the document are
	// committed together. We don't want a post save to fail but a CRDT update
	// to succeed or vice versa. CRDT repair uses /wp-sync/v1/save to avoid
	// post-save side effects.
	//
	// A regular save always writes the parent post. An autosave only does so
	// when it promotes an auto-draft to a draft. Later autosaves only create
	// revisions. Without the document in that first autosave, a post that is
	// never saved manually would have parent content but no persisted
	// document. A peer loading such a post builds a new document from the
	// parent content, and that document can replace the live one on sync.
	const writesParentPost =
		! isAutosave || 'auto-draft' === persistedRecord?.status;

	if ( 'postType' === kind && persistedRecord && writesParentPost ) {
		const serializedDoc = await manager.createPersistedCRDTDoc(
			objectType,
			objectId
		);

		if ( serializedDoc ) {
			syncEdits.meta = {
				...( edits.meta as EntitySyncRecord | undefined ),
				[ POST_META_KEY_FOR_CRDT_DOC_PERSISTENCE ]: serializedDoc,
			};
		}
	}

	if ( 0 === Object.keys( syncEdits ).length ) {
		return;
	}

	return syncEdits;
}

function createRecordHandlers(
	data: CoreDataAccess,
	syncConfig: SyncConfig | undefined,
	kind: string,
	name: string,
	recordId: EntitySyncRecordId,
	handlers: EntitySyncRecordHandlers
): RecordHandlers {
	return {
		editRecord: handlers.editRecord,
		getEditedRecord: handlers.getEditedRecord,
		refetchRecord: handlers.refetchRecord,
		onUndoLevelOpened: handlers.onUndoLevelOpened,

		// Handle sync connection status changes.
		onStatusChange: ( status: ConnectionStatus | null ) => {
			unlock( data.dispatch( STORE_NAME ) ).setSyncConnectionStatus(
				kind,
				name,
				recordId,
				status
			);
		},

		// Persist the CRDT document.
		//
		// TODO: Currently, persisted CRDT documents are stored in post meta.
		// This effectively means that only post entities support CRDT
		// persistence. As we add support for syncing additional entity,
		// we'll need to revisit where persisted CRDT documents are stored.
		persistCRDTDoc: () => {
			if ( ! syncConfig?.supportsPersistence ) {
				return;
			}

			return data
				.resolveSelect( STORE_NAME )
				.getEditedEntityRecord( kind, name, recordId )
				.then( async ( editedRecord: EntitySyncRecord ) => {
					// Don't persist the CRDT document if the record is still an
					// auto-draft or if the entity does not support meta.
					const { meta, status } = editedRecord;
					if ( 'auto-draft' === status || ! meta ) {
						return;
					}

					const entityConfig = data
						.select( STORE_NAME )
						.getEntityConfig( kind, name );
					const entityIdKey = entityConfig?.key || DEFAULT_ENTITY_KEY;
					const entityId = editedRecord[
						entityIdKey
					] as EntitySyncRecordId;

					await saveCRDTDoc(
						`${ kind }/${ name }`,
						toObjectId( entityId )
					);
				} );
		},

		addUndoMeta: ( ydoc: Y.Doc, meta: Map< string, any > ) => {
			const selectionHistory = getSelectionHistory( ydoc );

			if ( selectionHistory ) {
				meta.set( 'selectionHistory', selectionHistory );
			}
		},

		restoreUndoMeta: ( ydoc: Y.Doc, meta: Map< string, any > ) => {
			const selectionHistory = meta.get( 'selectionHistory' );

			if ( selectionHistory ) {
				// Because Yjs initiates an undo, we need to wait until the
				// content is restored before we can update the selection.
				// Use setTimeout() to wait until content is finished
				// updating, and then set the correct selection.
				setTimeout( () => {
					restoreSelection( selectionHistory, ydoc );
				}, 0 );
			}
		},
	};
}

function createCollectionHandlers(
	data: CoreDataAccess,
	kind: string,
	name: string,
	handlers: EntitySyncCollectionHandlers
): CollectionHandlers {
	return {
		refetchRecords: handlers.refetchRecords,
		onStatusChange: ( status: ConnectionStatus | null ) => {
			unlock( data.dispatch( STORE_NAME ) ).setSyncConnectionStatus(
				kind,
				name,
				null,
				status
			);
		},
	};
}

export function retryEntitySyncConnection(): void {
	getEntitySyncManager()?.services?.retry?.();
}

// The editor must keep the post lock when no provider is registered, or when
// the provider skips this record.
export function canSyncPost(
	postType: string,
	postId: EntitySyncRecordId
): boolean {
	const manager = getEntitySyncManager();
	if ( ! manager && engine !== undefined ) {
		warning(
			`No sync provider is registered for the "${ engine }" collaboration engine. Standard post locking is in effect.`
		);
	}
	return Boolean(
		manager &&
		isNumericID( postId ) &&
		manager.shouldSync?.( 'postType', postType, postId ) !== false
	);
}

if ( engine === 'yjs' ) {
	registerEntitySyncManager( createDefaultEntitySyncManager() );
}

function createProviderContext( data: CoreDataAccess ) {
	return {
		getCollaboratorInfo,
		subscribeToSelectionChanges,
		// Whether the site lets a record sync, or a collection when there is no ID.
		shouldSync(
			kind: string,
			name: string,
			recordId?: EntitySyncRecordId
		): boolean {
			const syncConfig: SyncConfig | undefined = data
				.select( STORE_NAME )
				.getEntityConfig( kind, name )?.syncConfig;
			return Boolean(
				syncConfig &&
				syncConfig.shouldSync?.(
					`${ kind }/${ name }`,
					recordId === undefined ? null : String( recordId )
				) !== false
			);
		},
		// Only the built-in manager persists a Yjs document.
		recordHandlers: createRecordHandlers.bind( null, data, undefined ),
		collectionHandlers: createCollectionHandlers.bind( null, data ),
	};
}

/**
 * Register the engine selected by PHP synchronously when the plugin script
 * runs, before the editor requests its first syncable record or collection.
 * Core-data does not replay earlier loads for a late provider.
 *
 * @param name   Engine name selected by the __unstable_wp_collaboration_engine filter.
 * @param create Creates the provider from the editor's record operations.
 * @return Disconnects the provider and restores post locking. Ignored registrations return a no-op.
 */
export function registerEntitySyncProvider(
	name: string,
	create: (
		context: ReturnType< typeof createProviderContext >
	) => EntitySyncManager
): () => void {
	if ( ! name || name !== engine || getEntitySyncManager() ) {
		return () => {};
	}

	const manager = create( createProviderContext( defaultDataAccess ) );
	const unregister = registerEntitySyncManager( manager );

	return () => {
		if ( getEntitySyncManager() !== manager ) {
			return;
		}
		unregister();
		manager.unloadAll();
		unlock( dispatch( STORE_NAME ) ).setCollaborationSupported( false );
	};
}
