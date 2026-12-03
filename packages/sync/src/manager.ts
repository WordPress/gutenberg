import * as Y from 'yjs';
import type { Awareness } from 'y-protocols/awareness';
import {
	CRDT_RECORD_MAP_KEY,
	CRDT_STATE_MAP_GENERATION_ID_KEY as GENERATION_ID_KEY,
	CRDT_STATE_MAP_GENERATION_KEY as GENERATION_KEY,
	CRDT_STATE_MAP_KEY,
	CRDT_STATE_MAP_SAVED_AT_KEY as SAVED_AT_KEY,
	DEFAULT_ROTATION_UNDO_LIMIT,
	LOCAL_SYNC_MANAGER_ORIGIN,
} from './config';
import { logPerformanceTiming, passThru } from './performance';
import {
	createDeferredUpdateQueue,
	type DeferredUpdate,
} from './deferred-updates';
import {
	canMoveUndoHistory,
	contentOf,
	hasPendingStructs,
	rebuildCheckedCrdtDoc,
	shapeOf,
} from './rotation-safety';
import { getProviderCreators } from './providers';
import type {
	CollectionHandlers,
	CRDTDoc,
	DocumentRotation,
	EntityID,
	ObjectID,
	ObjectData,
	ObjectType,
	ProviderCreator,
	ProviderCreatorResult,
	RecordHandlers,
	SyncConfig,
	SyncManager,
	SyncManagerUpdateOptions,
	SyncUndoManager,
} from './types';
import {
	createEntityUndoManager,
	type EntityUndoHistory,
	type EntityUndoManager,
} from './undo-manager';
import {
	migrateUndoStacks,
	UndoHistoryMismatchError,
} from './undo-history-migration';
import { docContainsSnapshot, encodeDocSnapshot } from './crdt-snapshot';
import {
	createYjsDoc,
	deserializeCrdtDoc,
	markEntityAsSaved,
	serializeCrdtDoc,
} from './utils';

interface CollectionState {
	awareness?: Awareness;
	handlers: CollectionHandlers;
	syncConfig: SyncConfig;
	unload: () => void;
	ydoc: CRDTDoc;
}

interface EntityState {
	awareness?: Awareness;
	/**
	 * Whether local updates can wait in the queue. This is safe only when every
	 * provider applies the queue before it applies a remote update.
	 */
	canDeferUpdates: boolean;
	handlers: RecordHandlers;
	/**
	 * Local edits, and undo and redo steps, kept out of the document in the
	 * order they were made, or null when not holding.
	 */
	heldUpdates: HeldUpdate[] | null;
	/** Whether every provider of the entity supports document rotation. */
	rotationEnabled: boolean;
	objectId: ObjectID;
	objectType: ObjectType;
	syncConfig: SyncConfig;
	undoManager: EntityUndoManager;
	unload: ( isReplacing?: boolean ) => void;
	ydoc: CRDTDoc;
}

/**
 * An undo or redo made while holding. It waits with the held edits, so that
 * the document does not change before the hold ends.
 */
interface HistoryStep {
	historyStep: 'undo' | 'redo';
}

type HeldUpdate = DeferredUpdate | HistoryStep;

function isHistoryStep( update: HeldUpdate ): update is HistoryStep {
	return 'historyStep' in update;
}

/**
 * A rebuilt document that replaces the document of a loaded entity.
 */
interface Replacement {
	/** The new document, already filled. */
	ydoc: CRDTDoc;
	/** The undo history, moved to the new document. */
	history: EntityUndoHistory;
	/** Local edits, and undo and redo steps, to apply to it. */
	heldUpdates: HeldUpdate[];
	/** The awareness states of the replaced document, by client ID. */
	awarenessStates?: Map< number, Record< string, unknown > >;
}

/**
 * Give a new awareness the states of the awareness it replaces. Each tab
 * keeps its client ID in the new document, so collaborators keep their
 * identity, their order and their place in the list, and nobody appears to
 * leave and join again. Remote states start at clock 0, so that the first
 * update from the tab's new awareness replaces them.
 *
 * @param awareness The new awareness.
 * @param states    The states of the replaced one.
 */
function carryAwarenessStates(
	awareness: Awareness,
	states: Map< number, Record< string, unknown > >
): void {
	const now = Date.now();
	states.forEach( ( state, clientId ) => {
		if ( clientId === awareness.clientID ) {
			awareness.setLocalState( state );
		} else {
			awareness.states.set( clientId, state );
			awareness.meta.set( clientId, { clock: 0, lastUpdated: now } );
		}
	} );
}

/**
 * Options for the sync manager.
 */
interface SyncManagerOptions {
	/**
	 * How many of its most recent undo levels an entity keeps when its
	 * document is replaced by a rebuilt one. The redo levels are all kept.
	 */
	rotationUndoLimit?: number;
}

/**
 * The generation and generation ID of a document. Two documents with
 * different identities must never merge.
 *
 * @param doc The document.
 */
function documentIdentity( doc: CRDTDoc ): string {
	const state = doc.getMap( CRDT_STATE_MAP_KEY );
	return `${ state.get( GENERATION_KEY ) ?? 0 }:${
		state.get( GENERATION_ID_KEY ) ?? 0
	}`;
}

/**
 * Get the entity ID for the given object type and object ID.
 *
 * @param {ObjectType}    objectType Object type.
 * @param {ObjectID|null} objectId   Object ID.
 */
function getEntityId(
	objectType: ObjectType,
	objectId: ObjectID | null
): EntityID {
	return `${ objectType }_${ objectId }`;
}

/**
 * Bring held edits up to date with changes that their document missed.
 *
 * A held edit has the values that the editor showed, which lack the missed
 * changes. Applied as it is, it would undo them. Each edit is applied to a
 * copy of the document as the editor saw it, which makes the change that the
 * editor made, and that change is merged with the missed changes. The edit
 * then has the merged values.
 *
 * @param syncConfig The sync config of the entity.
 * @param state      The state of the document as the editor saw it, when
 *                   the edits were held.
 * @param held       The held edits, in order.
 * @param catchUp    Makes the missed changes on a copy of the document.
 * @return The held edits, with the merged values.
 */
function rebaseHeldUpdates(
	syncConfig: SyncConfig,
	state: Uint8Array,
	held: HeldUpdate[],
	catchUp: ( copy: CRDTDoc ) => void
): HeldUpdate[] {
	if ( 0 === held.length ) {
		return held;
	}
	const seen = new Y.Doc();
	const merged = new Y.Doc();
	try {
		Y.applyUpdate( seen, state );
		Y.applyUpdate( merged, state );
		catchUp( merged );
		return held.map( ( heldUpdate ) => {
			// The editor did not show a held step, so the edits after it
			// have the values from before it.
			if ( isHistoryStep( heldUpdate ) ) {
				return heldUpdate;
			}
			const before = Y.encodeStateVector( seen );
			seen.transact( () =>
				syncConfig.applyChangesToCRDTDoc( seen, heldUpdate.changes )
			);
			Y.applyUpdate( merged, Y.encodeStateAsUpdate( seen, before ) );
			const current = syncConfig.getChangesFromCRDTDoc(
				merged,
				heldUpdate.changes as ObjectData
			);
			const changes = { ...heldUpdate.changes };
			for ( const key of Object.keys( heldUpdate.changes ) ) {
				if ( key in current ) {
					changes[ key ] = current[ key ];
				}
			}
			return { ...heldUpdate, changes };
		} );
	} finally {
		seen.destroy();
		merged.destroy();
	}
}

/**
 * The sync manager orchestrates the lifecycle of syncing entity records. It
 * creates Yjs documents, connects to providers, creates awareness instances,
 * and coordinates with the `core-data` store.
 *
 * @param debug                     Whether to enable performance and debug logging.
 * @param options                   Options.
 * @param options.rotationUndoLimit How many undo levels to keep when a document is rebuilt.
 */
export function createSyncManager(
	debug = false,
	{ rotationUndoLimit = DEFAULT_ROTATION_UNDO_LIMIT }: SyncManagerOptions = {}
): SyncManager {
	const debugWrap = debug ? logPerformanceTiming : passThru;
	const collectionStates: Map< ObjectType, CollectionState > = new Map();
	const entityStates: Map< EntityID, EntityState > = new Map();

	// Local updates that are kept off the typing hot path (#79964).
	const deferredUpdates = createDeferredUpdateQueue(
		( { objectType, objectId, changes, origin, options } ) =>
			updateCRDTDoc( objectType, objectId, changes, origin, options )
	);

	function applyHeldUpdates(
		entityState: EntityState,
		updates: HeldUpdate[]
	): void {
		for ( const update of updates ) {
			if ( isHistoryStep( update ) ) {
				entityState.undoManager[ update.historyStep ]();
				continue;
			}
			updateCRDTDoc(
				update.objectType,
				update.objectId,
				update.changes,
				update.origin,
				update.options
			);
		}
	}

	/**
	 * Apply every queued and held local edit to the current documents. Entities
	 * that are holding keep holding. A held edit is safe to replay on a rebuilt
	 * document only if no remote change arrived after it, so providers call this
	 * before they apply a remote update. The sync manager itself applies only
	 * the queued edits, so that held edits stay out of the document until the
	 * provider decides.
	 */
	function flushLocalUpdates(): void {
		deferredUpdates.flush();
		entityStates.forEach( ( entityState ) => {
			if ( entityState.heldUpdates?.length ) {
				applyHeldUpdates(
					entityState,
					entityState.heldUpdates.splice( 0 )
				);
			}
		} );
	}

	/**
	 * Undo or redo a level of an entity. While the entity holds, the step
	 * waits with the held edits, and applies when the hold ends. It counts
	 * as applied, so that core-data's history stays in step with it.
	 *
	 * @param objectType Object type.
	 * @param objectId   Object ID.
	 * @param step       Which direction to move in.
	 * @return Whether the level moved, or will move when the hold ends.
	 */
	function moveHistory(
		objectType: ObjectType,
		objectId: ObjectID,
		step: HistoryStep[ 'historyStep' ]
	): boolean {
		deferredUpdates.flush();

		// An unloaded entity has no undo manager, so its levels move
		// nothing.
		const entityState = entityStates.get(
			getEntityId( objectType, objectId )
		);
		if ( entityState?.heldUpdates ) {
			entityState.heldUpdates.push( { historyStep: step } );
			return true;
		}

		return entityState?.undoManager[ step ]() ?? false;
	}

	const replacementListeners: Map< EntityID, Set< () => void > > = new Map();

	function onEntityReplaced(
		objectType: ObjectType,
		objectId: ObjectID,
		callback: () => void
	): () => void {
		const entityId = getEntityId( objectType, objectId );
		let listeners = replacementListeners.get( entityId );
		if ( ! listeners ) {
			listeners = new Set();
			replacementListeners.set( entityId, listeners );
		}
		listeners.add( callback );

		return () => {
			listeners.delete( callback );
			if ( 0 === listeners.size ) {
				replacementListeners.delete( entityId );
			}
		};
	}

	/**
	 * The undo history of the loaded entities. Each entity has its own undo
	 * manager, in which Yjs tracks the changes to its document, so core-data
	 * does not record them itself. It learns about each level Yjs opens
	 * through the record's `onUndoLevelOpened` handler, keeps that level in
	 * its own undo manager next to the records of entities that are not
	 * synced, and delegates it back here, for that entity, when it is the one
	 * to undo or redo.
	 */
	const undoManager: SyncUndoManager = {
		undo( objectType: ObjectType, objectId: ObjectID ): boolean {
			return moveHistory( objectType, objectId, 'undo' );
		},

		redo( objectType: ObjectType, objectId: ObjectID ): boolean {
			return moveHistory( objectType, objectId, 'redo' );
		},

		hasUndo(): boolean {
			return [ ...entityStates.values() ].some( ( entityState ) =>
				entityState.undoManager.hasUndo()
			);
		},

		hasRedo(): boolean {
			return [ ...entityStates.values() ].some( ( entityState ) =>
				entityState.undoManager.hasRedo()
			);
		},

		stopCapturing(): void {
			deferredUpdates.flush();
			entityStates.forEach( ( entityState ) =>
				entityState.undoManager.stopCapturing()
			);
		},

		clearRedo(): void {
			deferredUpdates.flush();
			entityStates.forEach( ( entityState ) =>
				entityState.undoManager.clearRedo()
			);
		},
	};

	/**
	 * Log debug messages if debugging is enabled.
	 *
	 * @param component The component or context related to the log message
	 * @param message   The debug message
	 * @param entityId  The entity ID related to the log message
	 * @param context   Additional debug context
	 */
	function log(
		component: string,
		message: string,
		entityId: string,
		context: object = {}
	): void {
		if ( ! debug ) {
			return;
		}

		// eslint-disable-next-line no-console
		console.log( `[SyncManager][${ component }]: ${ message }`, {
			...context,
			entityId,
		} );
	}

	/**
	 * Build the document that replaces an entity's document, and move the
	 * undo history to it, keeping the most recent undo levels and all redo
	 * levels. The levels left behind stay in the consumer's history as stale
	 * levels.
	 *
	 * Only `catchUp` changes the current document, and only its content, so
	 * a failure leaves the entity on it. When the history cannot move, or
	 * the new document fails a check after the move, the new document is
	 * built again without undo history. See `rotation-safety.ts`.
	 *
	 * @param objectType Object type.
	 * @param oldDoc     The current document.
	 * @param history    The undo history of the current document.
	 * @param update     The rebuilt document, as a V2 update.
	 * @param catchUp    For a stale document, gives it the new document's
	 *                   content before the history moves. Returns false when
	 *                   it cannot, and the history does not move.
	 * @return The new document, and the history for its undo manager.
	 */
	function prepareReplacement(
		objectType: ObjectType,
		oldDoc: CRDTDoc,
		history: EntityUndoHistory,
		update: Uint8Array,
		catchUp?: ( newDoc: CRDTDoc ) => boolean
	): { ydoc: CRDTDoc; history: EntityUndoHistory } {
		const fill = (): CRDTDoc => {
			const doc = createYjsDoc( { objectType } );
			// Keep this tab's client ID, which is also its awareness ID. Two
			// generations never merge, so the old document's structs with
			// this ID cannot meet the new document's.
			doc.clientID = oldDoc.clientID;
			try {
				Y.applyUpdateV2( doc, update );
				if ( hasPendingStructs( doc ) ) {
					throw new Error( 'The rebuilt document is incomplete.' );
				}
				// The server sends an older generation too, after it lost
				// its state, to a tab that did not edit.
				if (
					'number' !==
						typeof doc
							.getMap( CRDT_STATE_MAP_KEY )
							.get( GENERATION_KEY ) ||
					documentIdentity( doc ) === documentIdentity( oldDoc )
				) {
					throw new Error(
						'The replacement is not another document.'
					);
				}
			} catch ( error ) {
				doc.destroy();
				throw error;
			}
			return doc;
		};
		const withoutHistory = (): EntityUndoHistory => ( {
			undoStack: [],
			redoStack: [],
			staleUndoLevels: history.staleUndoLevels + history.undoStack.length,
			staleRedoLevels: history.staleRedoLevels + history.redoStack.length,
		} );

		const ydoc = fill();
		if ( ! canMoveUndoHistory() ) {
			return { ydoc, history: withoutHistory() };
		}

		const rebuiltContent = contentOf( ydoc );
		let moved: EntityUndoHistory | null = null;
		try {
			if ( catchUp && ! catchUp( ydoc ) ) {
				throw new UndoHistoryMismatchError(
					'The stale document cannot catch up'
				);
			}
			const stacks = migrateUndoStacks(
				oldDoc.getMap( CRDT_RECORD_MAP_KEY ),
				history,
				ydoc.getMap( CRDT_RECORD_MAP_KEY ),
				rotationUndoLimit
			);
			// The move only adds deleted items, so the content must not change.
			if (
				! hasPendingStructs( ydoc ) &&
				contentOf( ydoc ) === rebuiltContent
			) {
				moved = {
					...stacks,
					staleUndoLevels:
						history.staleUndoLevels +
						history.undoStack.length -
						stacks.undoStack.length,
					staleRedoLevels: history.staleRedoLevels,
				};
			} else {
				log(
					'prepareReplacement',
					'moved history failed a check',
					objectType
				);
			}
		} catch ( error ) {
			// A mismatch means that the current document had content that the
			// rebuilt one does not, so its history cannot be translated.
			if ( ! ( error instanceof UndoHistoryMismatchError ) ) {
				log( 'prepareReplacement', 'history not moved', objectType, {
					error,
				} );
			}
		}

		if ( moved ) {
			return { ydoc, history: moved };
		}
		ydoc.destroy();
		return { ydoc: fill(), history: withoutHistory() };
	}

	/**
	 * Load an entity for syncing and manage its lifecycle.
	 *
	 * @param {SyncConfig}     syncConfig    Sync configuration for the object type.
	 * @param {ObjectType}     objectType    Object type.
	 * @param {ObjectID}       objectId      Object ID.
	 * @param {ObjectData}     record        Entity record representing this object type.
	 * @param {RecordHandlers} handlers      Handlers for updating and fetching the record.
	 * @param {Replacement}    [replacement] A rebuilt document to load instead.
	 */
	async function loadEntity(
		syncConfig: SyncConfig,
		objectType: ObjectType,
		objectId: ObjectID,
		record: ObjectData,
		handlers: RecordHandlers,
		replacement?: Replacement
	): Promise< void > {
		const providerCreators = getProviderCreators();
		const entityId = getEntityId( objectType, objectId );

		if ( 0 === providerCreators.length ) {
			log( 'loadEntity', 'no providers, skipping', entityId );
			return; // No provider creators, so syncing is effectively disabled.
		}

		if ( entityStates.has( entityId ) ) {
			log( 'loadEntity', 'already loaded', entityId );
			return; // Already bootstrapped.
		}

		if ( false === syncConfig.shouldSync?.( objectType, objectId ) ) {
			log( 'loadEntity', 'shouldSync false, skipping', entityId );
			return; // Sync config indicates that this entity should not be synced.
		}

		log( 'loadEntity', 'loading', entityId );

		handlers = {
			addUndoMeta: debugWrap( handlers.addUndoMeta ),
			editRecord: debugWrap( handlers.editRecord ),
			getEditedRecord: debugWrap( handlers.getEditedRecord ),
			onStatusChange: debugWrap( handlers.onStatusChange ),
			persistCRDTDoc: debugWrap( handlers.persistCRDTDoc ),
			refetchRecord: debugWrap( handlers.refetchRecord ),
			restoreUndoMeta: debugWrap( handlers.restoreUndoMeta ),

			onUndoLevelOpened: handlers.onUndoLevelOpened
				? debugWrap( handlers.onUndoLevelOpened )
				: undefined,
		};

		const ydoc = replacement?.ydoc ?? createYjsDoc( { objectType } );
		const recordMap = ydoc.getMap( CRDT_RECORD_MAP_KEY );
		const stateMap = ydoc.getMap( CRDT_STATE_MAP_KEY );
		const now = Date.now();

		// Track whether observers have been attached to the maps.
		let hasObserversAttached = false;
		// Track whether unload ran (possibly while we were awaiting provider
		// creation), so the post-await code can destroy any providers that
		// were created after unload and bail out.
		let isEntityUnloaded = false;

		// Rotation is only for entities whose providers all opted in, and
		// only after they did.
		const assertRotationEnabled = (): void => {
			if ( ! entityState?.rotationEnabled || isEntityUnloaded ) {
				throw new Error(
					'Document rotation is not enabled for this entity.'
				);
			}
		};

		// Move this entity to a rebuilt document.
		const documentRotation: DocumentRotation = {
			hold: () => {
				assertRotationEnabled();
				flushLocalUpdates();
				entityState.heldUpdates ??= [];
			},
			release: () => {
				assertRotationEnabled();
				const held = entityState.heldUpdates ?? [];
				entityState.heldUpdates = null;
				applyHeldUpdates( entityState, held );
			},
			rebuild: () => {
				assertRotationEnabled();
				deferredUpdates.flush();
				return rebuildCheckedCrdtDoc( ydoc );
			},
			replace: async ( update, missed ) => {
				assertRotationEnabled();

				// A provider can call this from its own message handler, so
				// let that handler return before the provider is destroyed.
				await Promise.resolve();

				if ( isEntityUnloaded ) {
					return;
				}

				deferredUpdates.flush();

				if ( missed ) {
					// The rebuilt document has these updates. Bring the held
					// edits up to date with them, then this document, so that
					// it has the rebuilt content and its history can move.
					if ( entityState.heldUpdates ) {
						entityState.heldUpdates = rebaseHeldUpdates(
							syncConfig,
							Y.encodeStateAsUpdate( ydoc ),
							entityState.heldUpdates,
							( copy ) => Y.applyUpdate( copy, missed )
						);
					}
					// The record must not get this document's content, which
					// lacks the held edits. It gets the new document's content
					// when that loads.
					if ( hasObserversAttached ) {
						recordMap.unobserveDeep( onRecordUpdate );
					}
					try {
						Y.applyUpdate(
							ydoc,
							missed,
							LOCAL_SYNC_MANAGER_ORIGIN
						);
					} finally {
						if ( hasObserversAttached ) {
							recordMap.observeDeep( onRecordUpdate );
						}
					}
				}

				// A stale document that comes back soon after the rotation
				// gets missed updates too, with a replacement that has the
				// same content, and moves its history as above. Later, the
				// server sends the current document without them: it has
				// changes that this one cannot express. The held edits are
				// then merged with the document as the editor saw it.
				const seenState = missed ? null : Y.encodeStateAsUpdate( ydoc );
				// Give a stale document the new document's content, so that
				// its undo history, which is found by position, can move.
				// The undo manager does not track the change, and the
				// provider no longer sends this document's updates. Only
				// texts may differ: a change that adds, removes or moves an
				// item would leave the history on the wrong item, so the
				// entity moves without it. Any other difference left after
				// the catch-up fails the move itself, which compares every
				// item.
				const catchUp = ( newDoc: CRDTDoc ): boolean => {
					if ( shapeOf( ydoc ) !== shapeOf( newDoc ) ) {
						return false;
					}
					const values = syncConfig.getChangesFromCRDTDoc(
						newDoc,
						{} as ObjectData
					);
					if ( hasObserversAttached ) {
						recordMap.unobserveDeep( onRecordUpdate );
					}
					try {
						ydoc.transact(
							() =>
								syncConfig.applyChangesToCRDTDoc(
									ydoc,
									values
								),
							LOCAL_SYNC_MANAGER_ORIGIN
						);
					} finally {
						if ( hasObserversAttached ) {
							recordMap.observeDeep( onRecordUpdate );
						}
					}
					return true;
				};

				// Build the new document before the entity moves. If this
				// throws, the entity stays on its document, still holding,
				// with the missed updates applied above. The record shows
				// them after the next replace.
				const prepared = prepareReplacement(
					objectType,
					ydoc,
					entityUndoManager.getHistory(),
					update,
					seenState ? catchUp : undefined
				);
				let heldUpdates = entityState.heldUpdates ?? [];
				if ( seenState && heldUpdates.length > 0 ) {
					// Merge the held edits with the new document's values.
					const held = heldUpdates;
					heldUpdates = rebaseHeldUpdates(
						syncConfig,
						seenState,
						held,
						( copy ) => {
							const keys = new Set(
								held.flatMap( ( heldUpdate ) =>
									isHistoryStep( heldUpdate )
										? []
										: Object.keys( heldUpdate.changes )
								)
							);
							keys.delete( 'selection' );
							const values = syncConfig.getChangesFromCRDTDoc(
								prepared.ydoc,
								{} as ObjectData
							);
							const changes = Object.fromEntries(
								Object.entries( values ).filter( ( [ key ] ) =>
									keys.has( key )
								)
							);
							copy.transact( () =>
								syncConfig.applyChangesToCRDTDoc(
									copy,
									changes
								)
							);
						}
					);
				}
				const awarenessStates = awareness
					? new Map( awareness.getStates() )
					: undefined;
				// Closing the providers removes every remote state from this
				// awareness, which would tell its subscribers that everyone
				// left. Its states live on in the new awareness.
				awareness?.destroy();

				unload( true );

				try {
					await loadEntity(
						syncConfig,
						objectType,
						objectId,
						record,
						handlers,
						{ ...prepared, heldUpdates, awarenessStates }
					);
				} finally {
					ydoc.destroy();
				}

				// The new document is not persisted here. A persisted document
				// must have the content of the saved record: a peer that loads
				// the entity treats any difference as an out-of-band edit, and
				// writes the saved record over the live content. The next save
				// persists the new document with its content. Until then, a
				// peer loads the older generation, and its provider moves it
				// to this one.
				replacementListeners
					.get( entityId )
					?.forEach( ( listener ) => listener() );
			},
		};

		// Clean up providers and in-memory state when the entity is unloaded.
		const unload = ( isReplacing = false ): void => {
			log( 'loadEntity', 'unloading', entityId );
			isEntityUnloaded = true;
			providerResults?.forEach( ( result ) => result.destroy() );
			// The connection status stays while the document is replaced.
			if ( ! isReplacing ) {
				handlers.onStatusChange( null );
			}
			if ( hasObserversAttached ) {
				recordMap.unobserveDeep( onRecordUpdate );
				stateMap.unobserve( onStateMapUpdate );
			}
			if ( ! isReplacing ) {
				ydoc.destroy();
			}
			entityStates.delete( entityId );
		};

		// If the sync config supports awareness, create it.
		const awareness = syncConfig.createAwareness?.( ydoc, objectId );
		if ( awareness && replacement?.awarenessStates ) {
			carryAwarenessStates( awareness, replacement.awarenessStates );
		}

		// When the CRDT document is updated by an UndoManager or a connection (not
		// a local origin), update the local store.
		const onRecordUpdate = (
			_events: Y.YEvent< any >[],
			transaction: Y.Transaction
		): void => {
			if (
				transaction.local &&
				! ( transaction.origin instanceof Y.UndoManager )
			) {
				return;
			}

			void internal.updateEntityRecord( objectType, objectId );
		};

		const onStateMapUpdate = (
			event: Y.YMapEvent< unknown >,
			transaction: Y.Transaction
		) => {
			if ( transaction.local ) {
				return;
			}

			event.keysChanged.forEach( ( key ) => {
				switch ( key ) {
					case SAVED_AT_KEY:
						const savedAt = stateMap.get( SAVED_AT_KEY );
						if ( 'number' === typeof savedAt && savedAt > now ) {
							// Another peer saved the entity. Refetch the
							// record so this cache sees server-side save
							// mutations.
							log( 'loadEntity', 'refetching record', entityId );
							void handlers.refetchRecord().catch( () => {} );
						}
						break;
				}
			} );
		};

		// A replacement document arrives filled, with the history moved to it.
		const undoHistory = replacement?.history;

		const { addUndoMeta, onUndoLevelOpened, restoreUndoMeta } = handlers;
		const entityUndoManager = createEntityUndoManager(
			ydoc,
			recordMap,
			{
				addUndoMeta,
				restoreUndoMeta,
				onUndoLevelOpened: () => {
					// This entity now has the most recent level. Other entities
					// must not merge later changes into their older levels, and
					// their redo levels are gone from the consumer's history.
					entityStates.forEach( ( other ) => {
						if ( other.undoManager !== entityUndoManager ) {
							other.undoManager.stopCapturing();
							other.undoManager.clearRedo();
						}
					} );

					onUndoLevelOpened?.();
				},
			},
			undoHistory
		);

		// Declare with let before using it in unload closure.
		// eslint-disable-next-line prefer-const
		let providerResults: ProviderCreatorResult[];

		const entityState: EntityState = {
			awareness,
			canDeferUpdates: false,
			handlers,
			heldUpdates: null,
			rotationEnabled: false,
			objectId,
			objectType,
			syncConfig,
			undoManager: entityUndoManager,
			unload,
			ydoc,
		};

		entityStates.set( entityId, entityState );

		// Apply the held edits before any provider can send a remote update,
		// so that they apply to the content they came from.
		if ( replacement ) {
			applyHeldUpdates( entityState, replacement.heldUpdates );
			// The new document can have changes that the editor does not
			// show yet, such as updates that the old one missed. The editor
			// must show them before the next keystroke, which would
			// otherwise write its older content over them.
			void internal.updateEntityRecord( objectType, objectId );
		}

		// Create providers for the given entity and its Yjs document.
		log( 'loadEntity', 'connecting', entityId );
		providerResults = await Promise.all(
			providerCreators.map( async ( create ) => {
				const provider = await create( {
					objectType,
					objectId,
					ydoc,
					awareness,
					flushLocalUpdates,
					documentRotation,
					Y,
				} );

				// Attach listeners after provider creation.
				provider.on( 'status', handlers.onStatusChange );

				return provider;
			} )
		);

		// If unload() or unloadAll() ran while we were awaiting provider
		// creation, destroy the just-created providers and bail out before
		// attempting to use the connection
		if ( isEntityUnloaded ) {
			log( 'loadEntity', 'unloaded during connect, aborting', entityId );
			providerResults.forEach( ( result ) => result.destroy() );
			return;
		}

		entityState.canDeferUpdates = providerResults.every(
			( result ) => true === result.supportsDeferredUpdates
		);
		entityState.rotationEnabled = providerResults.every(
			( result ) => true === result.supportsDocumentRotation
		);

		// Get and apply the persisted CRDT document, if it exists.
		// Observers are attached after hydration so the applyUpdateV2 inside
		// _applyPersistedCrdtDoc does not trigger _updateEntityRecord with the
		// just-loaded state, which would dispatch a redundant editRecord whose
		// blocks already match the editor's parsed content.
		// A replacement document is already filled.
		if ( ! replacement ) {
			internal.applyPersistedCrdtDoc( objectType, objectId, record );
		}

		// Attach observers.
		recordMap.observeDeep( onRecordUpdate );
		stateMap.observe( onStateMapUpdate );

		hasObserversAttached = true;

		// Remote changes can arrive before the observers are attached.
		if ( replacement ) {
			void internal.updateEntityRecord( objectType, objectId );
		}
	}

	/**
	 * Load a collection for syncing and manage its lifecycle.
	 *
	 * @param {SyncConfig}         syncConfig Sync configuration for the object type.
	 * @param {ObjectType}         objectType Object type.
	 * @param {CollectionHandlers} handlers   Handlers for updating the collection.
	 */
	async function loadCollection(
		syncConfig: SyncConfig,
		objectType: ObjectType,
		handlers: CollectionHandlers
	): Promise< void > {
		const providerCreators: ProviderCreator[] = getProviderCreators();
		const entityId = getEntityId( objectType, null );

		if ( 0 === providerCreators.length ) {
			log( 'loadCollection', 'no providers, skipping', entityId );
			return; // No provider creators, so syncing is effectively disabled.
		}

		if ( collectionStates.has( objectType ) ) {
			log( 'loadCollection', 'already loaded', entityId );
			return; // Already loaded.
		}

		if ( false === syncConfig.shouldSync?.( objectType, null ) ) {
			log( 'loadCollection', 'shouldSync false, skipping', entityId );
			return; // Sync config indicates that this entity should not be synced.
		}

		log( 'loadCollection', 'loading', entityId );

		const ydoc = createYjsDoc( { collection: true, objectType } );
		const stateMap = ydoc.getMap( CRDT_STATE_MAP_KEY );
		const now = Date.now();

		// Track whether observers have been attached to the maps.
		let hasObserversAttached = false;
		// Track whether unload ran (possibly while we were awaiting provider
		// creation), so the post-await code can destroy any providers that
		// were created after unload and bail out.
		let isCollectionUnloaded = false;

		// Clean up providers and in-memory state when the entity is unloaded.
		const unload = (): void => {
			log( 'loadCollection', 'unloading', entityId );
			isCollectionUnloaded = true;
			providerResults?.forEach( ( result ) => result.destroy() );
			handlers.onStatusChange( null );
			if ( hasObserversAttached ) {
				stateMap.unobserve( onStateMapUpdate );
			}
			ydoc.destroy();
			collectionStates.delete( objectType );
		};

		const onStateMapUpdate = (
			event: Y.YMapEvent< unknown >,
			transaction: Y.Transaction
		) => {
			if ( transaction.local ) {
				return;
			}

			event.keysChanged.forEach( ( key ) => {
				switch ( key ) {
					case SAVED_AT_KEY:
						const newValue = stateMap.get( SAVED_AT_KEY );
						if ( 'number' === typeof newValue && newValue > now ) {
							// Another peer has performed a user-facing save that
							// may affect the collection. Refetch it so that we
							// obtain the updated records.
							void handlers.refetchRecords().catch( () => {} );
						}
						break;
				}
			} );
		};

		// If the sync config supports awareness, create it.
		const awareness = syncConfig.createAwareness?.( ydoc );

		// Declare with let before using it in unload closure.
		// eslint-disable-next-line prefer-const
		let providerResults: ProviderCreatorResult[];

		const collectionState: CollectionState = {
			awareness,
			handlers,
			syncConfig,
			unload,
			ydoc,
		};

		collectionStates.set( objectType, collectionState );

		// Create providers for the given entity and its Yjs document.
		log( 'loadCollection', 'connecting', entityId );
		providerResults = await Promise.all(
			providerCreators.map( async ( create ) => {
				const provider = await create( {
					awareness,
					objectType,
					objectId: null,
					ydoc,
					flushLocalUpdates,
					Y,
				} );

				// Attach status listener after provider creation.
				provider.on( 'status', handlers.onStatusChange );

				return provider;
			} )
		);

		// If unload() or unloadAll() ran while we were awaiting provider
		// creation, destroy the just-created providers and bail out before
		// attempting to use the connection
		if ( isCollectionUnloaded ) {
			log(
				'loadCollection',
				'unloaded during connect, aborting',
				entityId
			);
			providerResults.forEach( ( result ) => result.destroy() );
			return;
		}

		// Attach observers.
		stateMap.observe( onStateMapUpdate );
		hasObserversAttached = true;
	}

	/**
	 * Whether an entity was loaded for syncing and has not been unloaded.
	 *
	 * @param {ObjectType} objectType Object type.
	 * @param {ObjectID}   objectId   Object ID.
	 */
	function isLoaded( objectType: ObjectType, objectId: ObjectID ): boolean {
		return entityStates.has( getEntityId( objectType, objectId ) );
	}

	/**
	 * Unload an entity, stop syncing, destroy its in-memory state, and trigger an
	 * update of the collection.
	 *
	 * @param {ObjectType} objectType Object type to discard.
	 * @param {ObjectID}   objectId   Object ID to discard, or null for collections.
	 */
	function unloadEntity( objectType: ObjectType, objectId: ObjectID ): void {
		const entityId = getEntityId( objectType, objectId );
		log( 'unloadEntity', 'unloading', entityId );
		entityStates.get( entityId )?.unload();
		updateCRDTDoc( objectType, null, {}, origin, {
			isSave: true,
		} );
	}

	/**
	 * Unload all loaded entities, stopping all syncing.
	 */
	function unloadAll(): void {
		log( 'unloadAll', 'unloading all entities', 'all' );

		for ( const [ , entityState ] of [ ...entityStates ] ) {
			entityState.unload();
		}
		entityStates.clear();

		for ( const [ , collectionState ] of [ ...collectionStates ] ) {
			collectionState.unload();
		}
		collectionStates.clear();
	}

	/**
	 * Get the awareness instance for the given object type and object ID, if supported.
	 *
	 * @template {Awareness} State
	 * @param {ObjectType}    objectType Object type.
	 * @param {ObjectID|null} objectId   Object ID.
	 * @return {State | undefined} The awareness instance, or undefined if not supported.
	 */
	function getAwareness< State extends Awareness >(
		objectType: ObjectType,
		objectId: ObjectID | null
	): State | undefined {
		const entityId = getEntityId( objectType, objectId );
		const entityState = entityStates.get( entityId );

		if ( ! entityState || ! entityState.awareness ) {
			return undefined;
		}

		return entityState.awareness as State;
	}

	/**
	 * Load and inspect the persisted CRDT document. If supported and it exists,
	 * compare it against the current entity record. If there are differences,
	 * apply the changes from the entity record.
	 *
	 * @param {ObjectType} objectType Object type.
	 * @param {ObjectID}   objectId   Object ID.
	 * @param {ObjectData} record     Entity record representing this object type.
	 */
	function _applyPersistedCrdtDoc(
		objectType: ObjectType,
		objectId: ObjectID,
		record: ObjectData
	): void {
		const entityId = getEntityId( objectType, objectId );
		const entityState = entityStates.get( entityId );

		if ( ! entityState ) {
			log( 'applyPersistedCrdtDoc', 'no entity state', entityId );
			return;
		}

		const {
			handlers,
			syncConfig: {
				applyChangesToCRDTDoc,
				getChangesFromCRDTDoc,
				getPersistedCRDTDoc,
			},
			ydoc: targetDoc,
		} = entityState;

		// Get the persisted CRDT document, if it exists.
		const serialized = getPersistedCRDTDoc?.( record );
		const tempDoc = serialized ? deserializeCrdtDoc( serialized ) : null;

		if ( ! tempDoc ) {
			log( 'applyPersistedCrdtDoc', 'no persisted doc', entityId );
			// Apply the current record as changes and request that the CRDT doc be
			// persisted with the entity. The persisted CRDT doc can be created by
			// calling `syncManager.createPersistedCRDTDoc`.
			targetDoc.transact( () => {
				applyChangesToCRDTDoc( targetDoc, record );
				handlers.persistCRDTDoc();
			}, LOCAL_SYNC_MANAGER_ORIGIN );
			return;
		}

		// Two different documents must never merge: Yjs would keep the
		// content of both. A persisted document can be of another generation
		// than the one that peers already sent (from before a rotation, or
		// newer than a room that lost its state), or another rebuild with the
		// same generation. Peers then keep theirs.
		if (
			targetDoc.store.clients.size > 0 &&
			documentIdentity( targetDoc ) !== documentIdentity( tempDoc )
		) {
			log( 'applyPersistedCrdtDoc', 'other document', entityId );
			tempDoc.destroy();
			return;
		}

		// Apply the persisted document to the current document as a single update.
		// This is done even if the persisted document has been invalidated. This
		// prevents a newly joining peer (or refreshing user) from re-initializing
		// the CRDT document (the "initialization problem").
		//
		// IMPORTANT: Do not wrap this in a transaction with the local origin. It
		// effectively advances the state vector for the current client, which causes
		// Yjs to think that another client is using this client ID.
		const update = Y.encodeStateAsUpdateV2( tempDoc );
		Y.applyUpdateV2( targetDoc, update );

		// Compute the differences between the persisted doc and the current
		// record. This can happen when:
		//
		// 1. The server makes updates on save that mutate the entity. Example: On
		//    initial save, the server adds the "Uncategorized" category to the
		//    post.
		// 2. An "out-of-band" update occurs. Example: a WP-CLI command or direct
		//    database update mutates the entity.
		// 3. Unsaved changes are synced from a peer _before_ this code runs. We
		//    can't control when (or if) remote changes are synced, so this is a
		//    race condition.
		const invalidations = getChangesFromCRDTDoc( tempDoc, record );
		const invalidatedKeys = Object.keys( invalidations );

		// Destroy the temporary document to prevent leaks.
		tempDoc.destroy();

		if ( 0 === invalidatedKeys.length ) {
			log( 'applyPersistedCrdtDoc', 'valid persisted doc', entityId );
			// The persisted CRDT document is valid. There are no updates to apply.
			return;
		}

		log( 'applyPersistedCrdtDoc', 'invalidated keys', entityId, {
			invalidatedKeys,
		} );

		// Use the invalidated keys to get the updated values from the entity.
		const changes = invalidatedKeys.reduce(
			( acc, key ) =>
				Object.assign( acc, {
					[ key ]: record[ key ],
				} ),
			{}
		);

		// Apply the changes and request that the updated CRDT doc be persisted with
		// the entity. The persisted CRDT doc can be created by calling
		// `syncManager.createPersistedCRDTDoc`.
		targetDoc.transact( () => {
			applyChangesToCRDTDoc( targetDoc, changes );
			handlers.persistCRDTDoc();
		}, LOCAL_SYNC_MANAGER_ORIGIN );
	}

	/**
	 * Update CRDT document with changes from the local store.
	 *
	 * @param {ObjectType}               objectType             Object type.
	 * @param {ObjectID}                 objectId               Object ID.
	 * @param {Partial< ObjectData >}    changes                Updates to make.
	 * @param {string}                   origin                 The source of change.
	 * @param {SyncManagerUpdateOptions} options                Optional flags for the update.
	 * @param {boolean}                  options.isSave         Whether this update represents a user-facing entity save.
	 * @param {boolean}                  options.isNewUndoLevel Whether to create a new undo level for this change. Defaults to false.
	 */
	function updateCRDTDoc(
		objectType: ObjectType,
		objectId: ObjectID | null,
		changes: Partial< ObjectData >,
		origin: string,
		options: SyncManagerUpdateOptions = {}
	): void {
		const { isSave = false, isNewUndoLevel = false } = options;
		const entityId = getEntityId( objectType, objectId );
		const entityState = entityStates.get( entityId );
		const collectionState = collectionStates.get( objectType );

		if ( entityState ) {
			const { syncConfig, ydoc } = entityState;

			// If this is change should create a new undo level, tell the undo
			// manager to stop capturing and create a new undo group.
			// We can't do this in the undo manager itself, because addRecord() is
			// called after the CRDT changes have been applied, and we want to
			// ensure that the undo set is created before the changes are applied.
			if ( isNewUndoLevel ) {
				undoManager.stopCapturing();
			}

			ydoc.transact( () => {
				log( 'updateCRDTDoc', 'applying changes', entityId, {
					changedKeys: Object.keys( changes ),
				} );
				syncConfig.applyChangesToCRDTDoc( ydoc, changes );

				if ( isSave ) {
					markEntityAsSaved( ydoc );
				}
			}, origin );
		}

		if ( collectionState && isSave ) {
			collectionState.ydoc.transact( () => {
				markEntityAsSaved( collectionState.ydoc );
			}, origin );
		}
	}

	// Apply local changes to the CRDT doc, synchronously when a remote peer is
	// present so the change lands before a remote update can race it (#78756),
	// otherwise deferred off the typing hot path (#79964).
	//
	// A remote update can still arrive while a local update is deferred, for
	// example after a dropped connection. Deferring is safe only when every
	// provider calls `flushLocalUpdates` before it applies a remote update.
	function updateOrDefer(
		objectType: ObjectType,
		objectId: ObjectID | null,
		changes: Partial< ObjectData >,
		origin: string,
		options: SyncManagerUpdateOptions = {}
	): void {
		const entityState = entityStates.get(
			getEntityId( objectType, objectId )
		);

		// `getStates()` counts the local client, so > 1 means a remote peer.
		const hasRemotePeers =
			( entityState?.awareness?.getStates().size ?? 0 ) > 1;
		const canDefer = entityState?.canDeferUpdates ?? true;

		if ( entityState?.heldUpdates ) {
			entityState.heldUpdates.push( {
				objectType,
				objectId,
				changes,
				origin,
				options,
			} );
			return;
		}

		if ( hasRemotePeers || ! canDefer ) {
			// Apply any updates queued while editing alone first, so changes
			// are never applied out of order.
			deferredUpdates.flush();
			updateCRDTDoc( objectType, objectId, changes, origin, options );
			return;
		}

		deferredUpdates.defer( {
			objectType,
			objectId,
			changes,
			origin,
			options,
		} );
	}

	/**
	 * Encode the current state of an entity's CRDT document as a snapshot.
	 *
	 * The result describes what the document holds right now without including
	 * any content. It is recorded alongside an autosave so another session can
	 * later verify its own document contains everything the autosave captured.
	 *
	 * @param {ObjectType} objectType Object type.
	 * @param {ObjectID}   objectId   Object ID.
	 * @return {string|undefined} Base64-encoded snapshot, or undefined when the
	 *                            entity is not loaded.
	 */
	function getEntitySnapshot(
		objectType: ObjectType,
		objectId: ObjectID
	): string | undefined {
		const entityId = getEntityId( objectType, objectId );
		const entityState = entityStates.get( entityId );

		if ( ! entityState ) {
			log( 'getEntitySnapshot', 'no entity state', entityId );
			return undefined;
		}

		// Apply deferred updates so the snapshot reflects every change issued
		// before it, including changes made in the same tick. Held edits are
		// not in the document yet.
		deferredUpdates.flush();

		return encodeDocSnapshot( entityState.ydoc );
	}

	/**
	 * Determine whether an entity's CRDT document contains everything a
	 * snapshot describes.
	 *
	 * Returns `false` when the entity is not loaded or the snapshot cannot be
	 * decoded, so callers fail open and surface the autosave.
	 *
	 * @param {ObjectType} objectType      Object type.
	 * @param {ObjectID}   objectId        Object ID.
	 * @param {string}     encodedSnapshot Base64-encoded snapshot.
	 * @return {boolean} Whether the document contains the snapshotted state.
	 */
	function entityContainsSnapshot(
		objectType: ObjectType,
		objectId: ObjectID,
		encodedSnapshot: string
	): boolean {
		const entityId = getEntityId( objectType, objectId );
		const entityState = entityStates.get( entityId );

		if ( ! entityState ) {
			return false;
		}

		// Compare against the settled document, with no deferred updates
		// pending.
		deferredUpdates.flush();

		return docContainsSnapshot( entityState.ydoc, encodedSnapshot );
	}

	/**
	 * Update the entity record in the local store with changes from the CRDT
	 * document.
	 *
	 * @param {ObjectType} objectType Object type of record to update.
	 * @param {ObjectID}   objectId   Object ID of record to update.
	 */
	async function _updateEntityRecord(
		objectType: ObjectType,
		objectId: ObjectID
	): Promise< void > {
		const entityId = getEntityId( objectType, objectId );
		const entityState = entityStates.get( entityId );

		if ( ! entityState ) {
			log( 'updateEntityRecord', 'no entity state', entityId );
			return;
		}

		const { handlers, syncConfig, ydoc } = entityState;
		const editedRecord = await handlers.getEditedRecord();

		// A replaced document can lack later changes, and an unloaded one
		// must not change the record. The entity that replaced this one
		// updates the record itself.
		if ( entityStates.get( entityId ) !== entityState ) {
			log(
				'updateEntityRecord',
				'entity replaced or unloaded',
				entityId
			);
			return;
		}

		// Determine which synced properties have actually changed by comparing
		// them against the current edited entity record.
		const changes = syncConfig.getChangesFromCRDTDoc( ydoc, editedRecord );

		const changedKeys = Object.keys( changes );

		if ( 0 === changedKeys.length ) {
			return;
		}

		log( 'updateEntityRecord', 'changes', entityId, {
			changedKeys,
		} );
		handlers.editRecord( changes );
	}

	/**
	 * Create object meta to persist the CRDT document in the entity record.
	 *
	 * @param {ObjectType} objectType Object type.
	 * @param {ObjectID}   objectId   Object ID.
	 */
	async function createPersistedCRDTDoc(
		objectType: ObjectType,
		objectId: ObjectID
	): Promise< string | null > {
		const entityId = getEntityId( objectType, objectId );
		const entityState = entityStates.get( entityId );

		if ( ! entityState?.ydoc ) {
			return null;
		}

		// Local updates may be deferred when editing alone. Apply them so
		// they are included in the serialized document. Held edits are
		// saved with the document that they are applied to.
		deferredUpdates.flush();

		return serializeCrdtDoc( entityState.ydoc );
	}

	// Collect internal functions so that they can be wrapped before calling.
	const internal = {
		applyPersistedCrdtDoc: debugWrap( _applyPersistedCrdtDoc ),
		updateEntityRecord: debugWrap( _updateEntityRecord ),
	};

	// Wrap and return the public API.
	return {
		createPersistedCRDTDoc: debugWrap( createPersistedCRDTDoc ),
		entityContainsSnapshot: debugWrap( entityContainsSnapshot ),
		getAwareness,
		getEntitySnapshot: debugWrap( getEntitySnapshot ),
		onEntityReplaced,
		isLoaded,
		load: debugWrap( loadEntity ),
		loadCollection: debugWrap( loadCollection ),
		undoManager,
		unload: debugWrap( unloadEntity ),
		unloadAll: debugWrap( unloadAll ),
		update: debugWrap( updateOrDefer ),
	};
}
