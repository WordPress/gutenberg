import type * as Y from 'yjs';
import type { Awareness } from 'y-protocols/awareness';
import type { ConnectionError } from './errors';

/* globalThis */
declare global {
	interface Window {
		__experimentalEnableRealTimeCollaboration?: boolean;
	}
}

export type CRDTDoc = Y.Doc;
export type AwarenessID = string;
export type EntityID = string;
export type ObjectID = string;
export type ObjectType = string;

// An origin is a value passed by the transactor to identify the source of a
// change. It can be any value, and is not used internally by Yjs. Origins are
// preserved locally, while a remote change will have the provider instance as
// its origin.
export type Origin = any;

// Object data represents any entity record. There are not any expectations that
// can hold on its shape, beyond a record with string keys and unknown values.
export type ObjectData = Record< string, unknown >;

/**
 * Event map for provider events.
 * Add new event types here as needed.
 */
export interface ProviderEventMap {
	status: ConnectionStatus;
}

/**
 * Generic event listener type for providers.
 * Providers should call registered callbacks when events occur like connection status changes.
 * Providers are responsible for cleaning up listeners in their destroy() method.
 */
export type ProviderOn = < K extends keyof ProviderEventMap >(
	event: K,
	callback: ( data: ProviderEventMap[ K ] ) => void
) => void;

export interface ProviderCreatorResult {
	destroy: () => void;
	on: ProviderOn;

	/**
	 * Set to true when the provider calls `flushLocalUpdates` before it applies
	 * each remote update to the document. The sync manager then keeps local
	 * updates off the typing hot path while no remote peer is present. Without
	 * it, the sync manager applies every local update at once.
	 */
	supportsDeferredUpdates?: boolean;

	/**
	 * Set to true when the provider can coordinate a document rotation with
	 * the `documentRotation` hooks it received. Rotation is enabled for an
	 * entity only when every provider of the entity sets it. Otherwise the
	 * hooks throw, and the document is never held, rebuilt or replaced.
	 */
	supportsDocumentRotation?: boolean;
}

/**
 * Current connection status of a sync provider.
 */
export interface ConnectionStatusConnected {
	status: 'connected';
}

export interface ConnectionStatusConnecting {
	status: 'connecting';
}

export interface ConnectionStatusDisconnected {
	status: 'disconnected';

	/** Optional error information. */
	error?: ConnectionError;

	/** Whether the error condition is retryable via user action. */
	canManuallyRetry?: boolean;

	/** Number of consecutive poll failures since the last successful connection. */
	consecutiveFailures?: number;

	/** Whether the background retry schedule has been exhausted without a successful connection. */
	backgroundRetriesFailed?: boolean;

	/** Milliseconds until the next automatic retry attempt (triggered by the provider). */
	willAutoRetryInMs?: number;
}

export type ConnectionStatus =
	| ConnectionStatusConnected
	| ConnectionStatusConnecting
	| ConnectionStatusDisconnected;

export type OnStatusChangeCallback = (
	status: ConnectionStatus | null
) => void;

/**
 * Options passed to a provider creator function when initializing a sync provider.
 */
/**
 * Lets a provider move an entity to a rebuilt CRDT document. All peers must
 * move together, and the provider is responsible for coordinating them.
 */
export interface DocumentRotation {
	/**
	 * Keep new local edits out of the document until it is replaced or
	 * released. Only the provider's `flushLocalUpdates` applies them in the
	 * meantime. An undo or redo waits with them, in order, so it shows only
	 * when the hold ends.
	 */
	hold: () => void;
	/** Apply the held edits to the current document and stop holding. */
	release: () => void;
	/** Encode a copy of the current content that has no history. */
	rebuild: () => Uint8Array;
	/**
	 * Destroy the document and its providers, load a document from `update`,
	 * apply the held edits to it, and create new providers.
	 *
	 * `missed` has the updates that the current document did not get while
	 * holding, which the rebuilt document has. The held edits were made
	 * without them, so they are merged with them before they apply to the
	 * rebuilt document, which would otherwise undo those updates.
	 */
	replace: ( update: Uint8Array, missed?: Uint8Array ) => Promise< void >;
}

export interface ProviderCreatorOptions {
	objectType: ObjectType;
	objectId: ObjectID | null;
	ydoc: Y.Doc;
	awareness?: Awareness;

	/**
	 * Applies the local updates that the sync manager holds back while no
	 * remote peer is present. A provider that calls this before it applies each
	 * remote update to `ydoc` can set `supportsDeferredUpdates` on its result.
	 * Otherwise a remote update that arrives first can be overwritten.
	 * Older sync managers do not provide this callback.
	 */
	flushLocalUpdates?: () => void;

	/** Available for entity records, not for collections. */
	documentRotation?: DocumentRotation;

	/**
	 * The Yjs module used by the editor. Providers must use this instance
	 * instead of bundling their own copy of Yjs. Two Yjs instances operating
	 * on the same document cause silent data corruption:
	 *
	 * https://github.com/yjs/yjs/issues/438
	 */
	Y: typeof Y;
}

export type ProviderCreator = (
	options: ProviderCreatorOptions
) => Promise< ProviderCreatorResult >;

export interface CollectionHandlers {
	onStatusChange: OnStatusChangeCallback;
	refetchRecords: () => Promise< void >;
}

export interface SyncManagerUpdateOptions {
	// Whether this update represents a user-facing entity save.
	isSave?: boolean;
	isNewUndoLevel?: boolean;
}

export interface RecordHandlers {
	addUndoMeta: ( ydoc: Y.Doc, meta: Map< string, any > ) => void;
	editRecord: (
		data: Partial< ObjectData >,
		options?: { undoIgnore?: boolean }
	) => void;
	getEditedRecord: () => Promise< ObjectData >;
	onStatusChange: OnStatusChangeCallback;
	persistCRDTDoc: () => void;
	refetchRecord: () => Promise< void >;
	restoreUndoMeta: ( ydoc: Y.Doc, meta: Map< string, any > ) => void;
	// Called when a local change to the record opened a new undo level.
	onUndoLevelOpened?: () => void;
}

export interface SyncConfig {
	applyChangesToCRDTDoc: (
		ydoc: Y.Doc,
		changes: Partial< ObjectData >
	) => void;
	createAwareness?: (
		ydoc: Y.Doc,
		objectId?: ObjectID
	) => Awareness | undefined;
	getChangesFromCRDTDoc: (
		ydoc: Y.Doc,
		editedRecord: ObjectData
	) => ObjectData;
	getPersistedCRDTDoc?: ( record: ObjectData ) => string | null;
	shouldSync?: (
		objectType: ObjectType,
		objectId: ObjectID | null
	) => boolean;
	supportsPersistence?: boolean;
}

export interface SyncManager {
	createPersistedCRDTDoc: (
		objectType: ObjectType,
		objectId: ObjectID
	) => Promise< string | null >;
	getAwareness: < State extends Awareness >(
		objectType: ObjectType,
		objectId: ObjectID | null
	) => State | undefined;
	getEntitySnapshot: (
		objectType: ObjectType,
		objectId: ObjectID
	) => string | undefined;
	/**
	 * Call `callback` each time the entity's document is replaced by a
	 * rebuilt one. Its awareness is replaced too. Returns an unsubscribe
	 * function.
	 */
	onEntityReplaced?: (
		objectType: ObjectType,
		objectId: ObjectID,
		callback: () => void
	) => () => void;
	entityContainsSnapshot: (
		objectType: ObjectType,
		objectId: ObjectID,
		encodedSnapshot: string
	) => boolean;
	// Whether the entity was loaded for syncing and has not been unloaded.
	isLoaded: ( objectType: ObjectType, objectId: ObjectID ) => boolean;
	load: (
		syncConfig: SyncConfig,
		objectType: ObjectType,
		objectId: ObjectID,
		record: ObjectData,
		handlers: RecordHandlers
	) => Promise< void >;
	loadCollection: (
		syncConfig: SyncConfig,
		objectType: ObjectType,
		handlers: CollectionHandlers
	) => Promise< void >;
	// The undo history of the loaded entities. See `SyncUndoManager`.
	undoManager: SyncUndoManager;
	unload: ( objectType: ObjectType, objectId: ObjectID ) => void;
	unloadAll: () => void;
	update: (
		objectType: ObjectType,
		objectId: ObjectID | null,
		changes: Partial< ObjectData >,
		origin: string,
		options?: SyncManagerUpdateOptions
	) => void;
}

/**
 * The undo history of the entities a sync manager has loaded, one Yjs undo
 * manager per entity. Yjs tracks their changes, one level per stack item, and
 * reports each new level through the record's `onUndoLevelOpened` handler. It
 * is not an undo manager for the editor: the consumer keeps its own, in which
 * each level names its entity, and delegates the level to that entity here
 * when it is the one to undo or redo.
 */
export interface SyncUndoManager {
	clearRedo: () => void;
	hasRedo: () => boolean;
	hasUndo: () => boolean;
	redo: ( objectType: ObjectType, objectId: ObjectID ) => boolean;
	stopCapturing: () => void;
	undo: ( objectType: ObjectType, objectId: ObjectID ) => boolean;
}
