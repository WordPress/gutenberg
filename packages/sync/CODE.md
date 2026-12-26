# Real-time collaboration

The `sync` package provides the syncing layer for real-time collaboration. Each entity with sync enabled is represented by a CRDT ([Yjs](https://docs.yjs.dev/)) document. Local edits to an entity are applied to its CRDT document, which is synced with other peers via a provider. Those peers extract changes from the CRDT document and apply them to their local state.

Relevant docs and discussions:

-   https://make.wordpress.org/core/2023/07/13/real-time-collaboration-architecture/
-   https://github.com/WordPress/gutenberg/issues/52593
-   https://github.com/WordPress/gutenberg/discussions/65012

## Key concepts

-   **CRDT document**: A [Yjs `Y.Doc`](https://docs.yjs.dev/api/y.doc) that holds synced entity data. CRDTs (Conflict-free Replicated Data Types) allow concurrent edits from multiple peers to be merged automatically without conflicts.
-   **Sync manager**: Orchestrates the lifecycle of synced entities: creating CRDT documents, connecting providers, attaching observers, and coordinating updates.
-   **Provider**: A transport layer that syncs CRDT document updates between peers. The Real-Time Collaboration experiment uses HTTP polling by default; plugins can replace it via the `sync.providers` filter.
-   **Awareness**: Ephemeral presence state (e.g., cursor positions, user identity) shared between peers. Unlike CRDT document state, awareness is not persisted.
-   **Sync config**: An entity-level configuration object that defines how local changes are written to the CRDT document and how remote changes are extracted from it. See the `SyncConfig` type in `src/types.ts`.
-   **Origin**: A value attached to each Yjs transaction to identify the source of a change (e.g., local editor, sync manager, undo manager, or remote peer). Origins are used to decide which changes should trigger store updates and which should be tracked by the undo manager.

## CRDT document structure

Each synced entity gets its own `Y.Doc` with two root-level `Y.Map` entries:

| Key        | Constant              | Purpose                                                                                                                                                                                                                                       |
| ---------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `document` | `CRDT_RECORD_MAP_KEY` | Holds the entity record data (the synced properties).                                                                                                                                                                                         |
| `state`    | `CRDT_STATE_MAP_KEY`  | Records the last user-facing entity save (`savedAt`/`savedBy`). Peers refetch records on `savedAt`. Collaborator save notifications use both fields.                                                                                          |

These constants are defined in `src/config.ts`.

## Sync manager

The sync manager (`src/manager.ts`) orchestrates the lifecycle of synced entities. Its public API:

-   **`load(syncConfig, objectType, objectId, record, handlers)`**: Initialize an entity for syncing. Creates a `Y.Doc`, connects providers, attaches deep observers, restores any persisted CRDT document, and registers the entity with the undo manager.
-   **`loadCollection(syncConfig, objectType, handlers)`**: Initialize a collection (e.g., an entity type's list view) for syncing. Used to detect when a peer saves a record so the collection can be refetched.
-   **`update(objectType, objectId, changes, origin, options)`**: Apply local changes to the entity's CRDT document. The sync config's `applyChangesToCRDTDoc` is called inside a Yjs transaction.
-   **`unload(objectType, objectId)`**: Disconnect providers, remove observers, and destroy the `Y.Doc`.
-   **`getAwareness(objectType, objectId)`**: Return the awareness instance for the entity, if one exists.
-   **`createPersistedCRDTDoc(objectType, objectId)`**: Serialize the entity's CRDT document for persistence (see "Persistence" below).
-   **`undoManager`**: The undo history of the loaded entities, created with the sync manager (see "Undo / redo" below).
-   **`isLoaded(objectType, objectId)`**: Whether an entity was loaded for syncing and not unloaded since. `core-data` uses it to leave the undo history of such records to this manager.

### Data flow

1.  **Local changes**: When the entity record is edited or changed locally, the consumer must call `syncManager.update()` with the changed record. The sync config's `applyChangesToCRDTDoc` updates the CRDT document. The provider observes these updates and sends them to peers.
2.  **Remote changes**: When the provider receives remote updates, it applies them to the local `Y.Doc`. An observer detects non-local changes and calls `syncConfig.getChangesFromCRDTDoc` to extract the changed properties, which are then written to the local store via `handlers.editRecord`.

### Sync config

The sync config (`SyncConfig` in `src/types.ts`) is an entity-level object that controls what gets synced and how:

-   **`applyChangesToCRDTDoc(ydoc, changes)`**: Write local changes into the CRDT document.
-   **`getChangesFromCRDTDoc(ydoc, editedRecord)`**: Compare the CRDT document against the current entity record and return the properties that differ.
-   **`createAwareness(ydoc, objectId)`** _(optional)_: Create an `Awareness` instance for collaborative presence.
-   **`getPersistedCRDTDoc(record)`** _(optional)_: Extract a serialized CRDT document from the entity record for restoration on load (see "Persistence" below).

The sync config "owns" the sync behavior of the entity; it has sole knowledge of the entity schema and edit flows. The sync config is defined and controlled by the `core-data` package.

## Providers

A provider is a transport layer that syncs Yjs document updates between peers. This package uses a pluggable provider system defined in `src/providers/`.

### Default HTTP polling provider

When the **Real-Time Collaboration** experiment is enabled, the default provider (`src/providers/http-polling/`) uses HTTP polling to exchange updates with a central sync server. Plugins can replace the polling provider through the `sync.providers` filter. A shared polling manager batches updates for all rooms (entities) into a single request per poll cycle. See [the HTTP polling README](./src/providers/http-polling/README.md) for full details including the REST API format, sync protocol, and compaction.

-   Poll interval: 4 seconds when editing alone, 1 second when collaborators are detected, with slower polling on 3g/2g connections when the Network Information API is available and an RTT-based fallback for browsers that do not expose that API.
-   The `sync.pollingManager.pollingInterval` and `sync.pollingManager.pollingIntervalWithCollaborators` filters can make active-tab polling faster, but slower values are clamped to the defaults.
-   On errors, the interval backs off according to the retry schedule before continuing at 30-second automatic retries.
-   Awareness state is sent and received alongside document updates in the same poll request.

### Custom providers

Plugins can replace or augment the default provider using the `sync.providers` WordPress filter hook. The filter receives an array of `ProviderCreator` functions and should return the same. Each `ProviderCreator` is an async function that receives `{ objectType, objectId, ydoc, awareness? }` and returns `{ destroy, on }`. The `on` method is used by the sync manager to listen for provider status events (e.g., connection state changes).

Provider creators also receive `Y`, the editor's Yjs module, and `flushLocalUpdates()`. A provider can return `supportsDeferredUpdates: true` if it calls `flushLocalUpdates()` before every incoming document update, including initial sync, reconnection, and compaction. Call it before starting the remote transaction or invoking a protocol reader that can apply updates. If flushing throws, do not apply the incoming update. The flush applies queued edits across all documents in order, preserving undo order.

The sync manager defers local edits while no remote peer is present only if every provider for that document returns `supportsDeferredUpdates: true`. If any provider omits the flag or returns `false`, local edits are applied synchronously. Existing providers therefore keep working without adopting the callback. Providers that also support older sync managers should call `flushLocalUpdates?.()`, because those managers do not supply it.

```js
import { addFilter } from '@wordpress/hooks';
import { Y } from '@wordpress/sync';

addFilter( 'sync.providers', 'my-plugin/websocket-provider', ( providers ) => {
	// Replace the default HTTP polling provider with a WebSocket provider.
	return [
		async ( { objectType, objectId, ydoc, awareness } ) => {
			const ws = new WebSocketProvider(
				ydoc,
				objectType,
				objectId,
				awareness
			);

			return {
				destroy: () => ws.disconnect(),
				on: ( event, callback ) =>
					ws.addEventListener( event, callback ),
			};
		},
	];
} );
```

## Persistence

CRDT documents can be persisted so that a user returning to an entity can restore its CRDT state (including the full edit history needed for proper merging). See `src/utils.ts` for serialization helpers.

-   **Initialization problem**: Persisting CRDT documents establishes a shared starting point for all peers. This is critical to prevent data loss and ensure proper merging of concurrent edits.
-   **Serialization**: The sync manager's `createPersistedCRDTDoc` method returns a serialized `Y.Doc`. The consumer is responsible for storing this string.
-   **Restoration**: On `load`, if the entity's sync config provides `getPersistedCRDTDoc`, the sync manager calls it to retrieve the serialized CRDT document.
-   **Invalidation**: After restoring, the sync manager compares the CRDT document against the current entity record (via `getChangesFromCRDTDoc`). If they differ (e.g., the server mutated the entity on save, or an out-of-band update occurred), the differences are applied to the CRDT document and a save is triggered to re-persist it.

Persistence is opt-in per entity type via `syncConfig.getPersistedCRDTDoc`.

## Awareness

Awareness provides ephemeral presence information (cursor positions, user identity, etc.) that can be used to enhance the collaborative experience. Awareness state is shared between peers but not persisted.

-   An entity's sync config can optionally create an `Awareness` instance via `createAwareness(ydoc, objectId)`.
-   The awareness instance is passed to providers, which transport awareness state alongside document updates.
-   Consumers can call `syncManager.getAwareness(objectType, objectId)` to access the awareness instance for a given entity.

## Undo / redo

The `SyncUndoManager` (`syncManager.undoManager`) is the undo history of the loaded entities. Each loaded entity keeps its own undo manager (`src/undo-manager.ts`), backed by a Yjs `UndoManager`, next to its document in the sync manager's entity state. It is not the editor's undo manager and does not order levels across entities: `core-data` keeps its own undo manager for every entity and delegates to this one only for the levels that belong here, naming the entity each time.

-   **Automatic tracking**: Unlike the default undo manager, which explicitly records each edit, the `SyncUndoManager` relies on Yjs to track changes to observed `Y.Map` instances. Only changes with the local editor origin are tracked. `core-data` does not record edits to loaded entities itself (it asks `isLoaded`).
-   **Reporting levels**: Each time Yjs opens a new undo level for a record, the record's `onUndoLevelOpened` handler runs. `core-data` records a placeholder for the level in its own undo manager, naming the entity that opened it, next to the records of entities that are not synced, so both are undone in the order they were made. When that placeholder is undone or redone, `core-data` calls `undo(objectType, objectId)` or `redo(objectType, objectId)` here for that entity. An entity that was unloaded has no undo manager left, so its levels move nothing and never move another entity.
-   **Capture grouping**: Changes within 500ms of each other are grouped into a single undo step, preventing mid-word undo breaks. `stopCapturing()` closes the current level of every entity; `core-data` calls it when it records an edit itself, so a later synced change cannot merge into a level that is no longer on top. `clearRedo()` drops the redo levels of every entity when another edit ends the redo history. When one entity opens a level, the others are closed and lose their redo levels the same way.
-   **Deferred changes**: Local changes to a document are deferred when editing alone (see `update`). Reading or moving the history flushes them first, so their levels keep their place in the order.
