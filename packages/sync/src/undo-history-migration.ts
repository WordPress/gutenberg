/**
 * Moves an undo history from a document to its rebuilt copy.
 *
 * A rebuilt document has the same content as the document it was built from,
 * but none of its items: no tombstones and none of the old client IDs. A Yjs
 * undo stack item refers to items by ID, the ones the change inserted and the
 * ones it deleted, so every stack item has to be rewritten to the IDs of the
 * rebuilt document. Live items are found by their position, which is the same
 * in both documents. Deleted items that a stack item needs to restore are
 * inserted into the rebuilt document and deleted again, so that the rebuilt
 * document holds a tombstone for each of them at the same place.
 *
 * This is the one module of the package that relies on Yjs internals. Every
 * one of them is listed here, so an update of Yjs knows what to check:
 *
 * - `AbstractType#_map`, `#_start` and `#_item`, to walk the items of a type,
 *   deleted ones included.
 * - `Item#left`, `#right`, `#parent`, `#content`, `#deleted`, `#countable`,
 *   `#redone` and `#keep`, and `AbstractContent#copy()` and `#getContent()`.
 * - `new Item( ... ).integrate( transaction, 0 )` and `Item#delete()`, to add a
 *   tombstone at a given place. Yjs deletes a map item that is integrated to
 *   the left of the current value by itself.
 * - Setting `Item#keep` on a tombstone and its parents, as Yjs's `keepItem()`
 *   does, so it is not garbage collected while a stack item refers to it.
 * - Setting `Item#redone`, as Yjs's `redoItem()` does.
 * - `DeleteSet#clients`, a map of client IDs to sorted `{ clock, len }` ranges.
 * - `UndoManager#undoStack` and `#redoStack`, which accept plain
 *   `{ insertions, deletions, meta }` objects because `StackItem` is not
 *   exported.
 * - Structs that Yjs splits inside a transaction stay split until the
 *   transaction ends, so the whole migration runs in one transaction on the
 *   old document.
 * - Yjs merges adjacent deleted items of one client at the end of a
 *   transaction when each one's left origin is the one before it. Tombstones
 *   between two live items are added from right to left to avoid that.
 * - `mergeDeleteSets()` changes the ranges of the sets it merges.
 * - `ContentFormat`, to refuse levels that change text formatting, which this
 *   module does not move.
 * - How `redoItem()` decides that a later map value blocks the restoring of
 *   an earlier one, which is checked here against the old document.
 */
import * as Y from 'yjs';

type DeleteSet = ReturnType< typeof Y.createDeleteSet >;
type Struct = Y.Item | Y.GC;

/**
 * One level of a Yjs undo or redo stack.
 */
export interface UndoStackItem {
	deletions: DeleteSet;
	insertions: DeleteSet;
	meta: Map< any, any >;
}

/**
 * The stacks of a Yjs undo manager.
 */
export interface UndoStacks {
	undoStack: UndoStackItem[];
	redoStack: UndoStackItem[];
}

/**
 * Thrown when the content of the two documents differs, so the history cannot
 * be moved.
 */
export class UndoHistoryMismatchError extends Error {}

/**
 * The origin of the transaction that adds tombstones to the rebuilt document.
 * No undo manager tracks it.
 */
const UNDO_HISTORY_MIGRATION_ORIGIN = 'gutenberg:undo-history-migration';

/**
 * Translates IDs of the old document to IDs of the rebuilt one.
 */
class IdMap {
	private segments = new Map<
		number,
		Array< { clock: number; len: number; target: Y.ID } >
	>();

	add( id: Y.ID, len: number, target: Y.ID ): void {
		let list = this.segments.get( id.client );
		if ( ! list ) {
			list = [];
			this.segments.set( id.client, list );
		}
		list.push( { clock: id.clock, len, target } );
	}

	sort(): void {
		this.segments.forEach( ( list ) =>
			list.sort( ( a, b ) => a.clock - b.clock )
		);
	}

	private find( client: number, clock: number ) {
		const list = this.segments.get( client );
		if ( ! list ) {
			return undefined;
		}
		let low = 0;
		let high = list.length - 1;
		while ( low <= high ) {
			const middle = Math.floor( ( low + high ) / 2 );
			const segment = list[ middle ];
			if ( clock < segment.clock ) {
				high = middle - 1;
			} else if ( clock >= segment.clock + segment.len ) {
				low = middle + 1;
			} else {
				return segment;
			}
		}
		return undefined;
	}

	get( id: Y.ID ): Y.ID | null {
		const segment = this.find( id.client, id.clock );
		if ( ! segment ) {
			return null;
		}
		return Y.createID(
			segment.target.client,
			segment.target.clock + id.clock - segment.clock
		);
	}

	/**
	 * Adds the translation of a range of the old document to a delete set,
	 * leaving out the parts that have no counterpart.
	 *
	 * @param client Client of the range.
	 * @param clock  Start of the range.
	 * @param len    Length of the range.
	 * @param target The delete set to add to.
	 */
	translate(
		client: number,
		clock: number,
		len: number,
		target: DeleteSet
	): void {
		const list = this.segments.get( client ) ?? [];
		const end = clock + len;
		for ( const segment of list ) {
			const from = Math.max( clock, segment.clock );
			const to = Math.min( end, segment.clock + segment.len );
			if ( from < to ) {
				addRange(
					target,
					segment.target.client,
					segment.target.clock + from - segment.clock,
					to - from
				);
			}
		}
	}
}

function addRange(
	deleteSet: DeleteSet,
	client: number,
	clock: number,
	len: number
): void {
	let ranges = deleteSet.clients.get( client );
	if ( ! ranges ) {
		ranges = [];
		deleteSet.clients.set( client, ranges );
	}
	ranges.push( { clock, len } );
}

function forEachRange(
	deleteSet: DeleteSet,
	callback: ( client: number, clock: number, len: number ) => void
): void {
	deleteSet.clients.forEach( ( ranges, client ) =>
		ranges.forEach( ( { clock, len } ) => callback( client, clock, len ) )
	);
}

/**
 * Calls back for each part of a range that is not in a delete set.
 *
 * @param deleteSet The delete set.
 * @param client    Client of the range.
 * @param clock     Start of the range.
 * @param len       Length of the range.
 * @param callback  Called with the start and length of each part.
 */
function forEachRangeOutside(
	deleteSet: DeleteSet,
	client: number,
	clock: number,
	len: number,
	callback: ( clock: number, len: number ) => void
): void {
	const ranges = [ ...( deleteSet.clients.get( client ) ?? [] ) ].sort(
		( a, b ) => a.clock - b.clock
	);
	const end = clock + len;
	let start = clock;
	for ( const range of ranges ) {
		if ( range.clock >= end ) {
			break;
		}
		if ( range.clock > start ) {
			callback( start, range.clock - start );
		}
		start = Math.max( start, range.clock + range.len );
	}
	if ( start < end ) {
		callback( start, end - start );
	}
}

/**
 * Calls back for each struct of a range, splitting the structs at its ends.
 *
 * @param transaction A transaction on the document of the structs.
 * @param client      Client of the range.
 * @param clock       Start of the range.
 * @param len         Length of the range.
 * @param callback    Called with each struct.
 */
function forEachStruct(
	transaction: Y.Transaction,
	client: number,
	clock: number,
	len: number,
	callback: ( struct: Struct ) => void
): void {
	const range = Y.createDeleteSet();
	addRange( range, client, clock, len );
	Y.iterateDeletedStructs( transaction, range, callback );
}

function isSameContent(
	oldItem: Y.Item,
	offset: number,
	newItem: Y.Item
): boolean {
	if ( oldItem.content.constructor !== newItem.content.constructor ) {
		return false;
	}
	if ( oldItem.content instanceof Y.ContentType ) {
		return (
			oldItem.content.type.constructor ===
			( newItem.content as Y.ContentType ).type.constructor
		);
	}
	const oldContent = oldItem.content
		.getContent()
		.slice( offset, offset + newItem.length );
	return (
		JSON.stringify( oldContent ) ===
		JSON.stringify( newItem.content.getContent() )
	);
}

/**
 * Moves the most recent undo levels and all redo levels of a Yjs undo manager
 * to a document that was rebuilt from the content of the undo manager's
 * document. The rebuilt document gets a tombstone for each deleted item that a
 * kept level can restore, in a transaction that no undo manager tracks.
 *
 * Call it before anything else changes either document.
 *
 * @param oldType The type that the undo manager tracks.
 * @param stacks  The stacks of the undo manager.
 * @param newType The same type in the rebuilt document.
 * @param limit   How many undo levels to keep, the most recent ones.
 * @return The stacks for an undo manager of the rebuilt document.
 */
export function migrateUndoStacks(
	oldType: Y.AbstractType< any >,
	stacks: UndoStacks,
	newType: Y.AbstractType< any >,
	limit: number
): UndoStacks {
	const oldDoc = oldType.doc!;
	const newDoc = newType.doc!;
	const kept: UndoStacks = {
		undoStack:
			limit > 0 ? stacks.undoStack.slice( -limit ) : ( [] as any[] ),
		redoStack: stacks.redoStack.slice(),
	};
	const keptItems = [ ...kept.undoStack, ...kept.redoStack ];
	const idMap = new IdMap();
	const typePairs = new Map< Y.AbstractType< any >, Y.AbstractType< any > >();
	const tombstones: Array< [ Y.Item, Y.Item ] > = [];
	let result: UndoStacks | undefined;

	oldDoc.transact( ( oldTransaction ) => {
		// Formatting attributes of a `Y.Text` are not moved. Gutenberg stores
		// rich text as HTML, so its documents have none.
		keptItems.forEach( ( stackItem ) =>
			[ stackItem.insertions, stackItem.deletions ].forEach( ( set ) =>
				Y.iterateDeletedStructs( oldTransaction, set, ( struct ) => {
					if (
						struct instanceof Y.Item &&
						struct.content instanceof Y.ContentFormat
					) {
						throw new UndoHistoryMismatchError(
							'Cannot move the undo history of text formatting'
						);
					}
				} )
			)
		);

		// The deleted items to add as tombstones: every item a kept level
		// deleted, the items those were redone as, and their deleted parents.
		// When Yjs restores an item into a parent that was restored, it finds
		// its place through the siblings that were restored, so those are
		// needed too. Splitting the structs at the ends of each range makes
		// each struct either needed or not.
		const neededRanges = Y.createDeleteSet();
		const visited = new Set< string >();
		const visitedParents = new Set< Y.AbstractType< any > >();
		const markNeeded = ( struct: Struct ) => {
			const key = `${ struct.id.client }:${ struct.id.clock }`;
			if (
				! ( struct instanceof Y.Item ) ||
				! struct.deleted ||
				visited.has( key )
			) {
				return;
			}
			visited.add( key );
			addRange(
				neededRanges,
				struct.id.client,
				struct.id.clock,
				struct.length
			);
			if ( struct.redone ) {
				forEachStruct(
					oldTransaction,
					struct.redone.client,
					struct.redone.clock,
					struct.length,
					markNeeded
				);
			}
			const parent = struct.parent as Y.AbstractType< any >;
			if ( parent._item?.deleted ) {
				markNeeded( parent._item );
				if (
					null === struct.parentSub &&
					! visitedParents.has( parent )
				) {
					visitedParents.add( parent );
					for (
						let sibling = parent._start;
						sibling;
						sibling = sibling.right
					) {
						if ( sibling.redone ) {
							markNeeded( sibling );
						}
					}
				}
			}
		};
		// Yjs never restores an item that the same level inserted, so those
		// need no tombstone.
		keptItems.forEach( ( stackItem ) =>
			forEachRange( stackItem.deletions, ( client, clock, len ) =>
				forEachRangeOutside(
					stackItem.insertions,
					client,
					clock,
					len,
					( from, length ) =>
						forEachStruct(
							oldTransaction,
							client,
							from,
							length,
							markNeeded
						)
				)
			)
		);
		// `mergeDeleteSets()` changes the ranges of the sets it merges, so
		// merge copies.
		const insertedRanges = Y.createDeleteSet();
		keptItems.forEach( ( stackItem ) =>
			forEachRange( stackItem.insertions, ( client, clock, len ) =>
				addRange( insertedRanges, client, clock, len )
			)
		);
		const inserted = Y.mergeDeleteSets( [ insertedRanges ] );
		const needed = Y.mergeDeleteSets( [ neededRanges ] );
		Y.iterateDeletedStructs( oldTransaction, needed, () => {} );
		const isNeeded = ( item: Y.Item ) => Y.isDeleted( needed, item.id );

		newDoc.transact( ( newTransaction ) => {
			const addTombstone = (
				oldItem: Y.Item,
				parent: Y.AbstractType< any >,
				left: Y.Item | null,
				right: Y.Item | null,
				parentSub: string | null
			): Y.Item => {
				// Garbage collected content is copied as such: restoring it
				// restores nothing, as in the old document, but it still
				// blocks the restoring of an earlier map value.
				const client = newDoc.clientID;
				const item = new Y.Item(
					Y.createID( client, Y.getState( newDoc.store, client ) ),
					left,
					left && left.lastId,
					right,
					right && right.id,
					parent,
					parentSub,
					oldItem.content.copy()
				);
				item.integrate( newTransaction, 0 );
				idMap.add( oldItem.id, oldItem.length, item.id );
				tombstones.push( [ oldItem, item ] );
				if ( oldItem.content instanceof Y.ContentType ) {
					pairTypes(
						oldItem.content.type,
						( item.content as Y.ContentType ).type
					);
				}
				return item;
			};

			// Yjs keeps the items that undo restored, and the parents of
			// the items it deleted, from garbage collection, also after they
			// are deleted later. A redone item that is still live refers to
			// one of them.
			const keepLike = ( oldItem: Y.Item, newItem: Y.Item ) => {
				if ( oldItem.keep ) {
					newItem.keep = true;
				}
			};

			const pairLiveItems = ( oldItem: Y.Item, newItem: Y.Item ) => {
				if ( ! isSameContent( oldItem, 0, newItem ) ) {
					throw new UndoHistoryMismatchError();
				}
				idMap.add( oldItem.id, oldItem.length, newItem.id );
				keepLike( oldItem, newItem );
				if ( oldItem.content instanceof Y.ContentType ) {
					pairTypes(
						oldItem.content.type,
						( newItem.content as Y.ContentType ).type
					);
				}
			};

			const pairMaps = (
				oldParent: Y.AbstractType< any >,
				newParent: Y.AbstractType< any >
			) => {
				// Tombstones of a type that is added as a tombstone are live
				// until the end, so count the live keys first.
				let liveKeys = 0;
				newParent._map.forEach( ( item ) => {
					if ( ! item.deleted ) {
						liveKeys++;
					}
				} );
				oldParent._map.forEach( ( last, key ) => {
					const live = last.deleted ? null : last;
					const current = newParent._map.get( key );
					const newLive =
						current && ! current.deleted ? current : null;
					if ( Boolean( live ) !== Boolean( newLive ) ) {
						throw new UndoHistoryMismatchError();
					}
					if ( live && newLive ) {
						liveKeys--;
						pairLiveItems( live, newLive );
					}
					// Yjs restores an earlier value only if every later value
					// is one that this peer changed or restored. A later value
					// that is neither has no tombstone in the new document, so
					// leave out the earlier values that it blocks, unless they
					// were restored already, which Yjs checks first. A value
					// that this peer inserted only gets out of the way while
					// its own level is undone, which is when the earlier value
					// is normally restored, so it is taken not to block.
					const chain: Y.Item[] = [];
					let isBlocked = false;
					for (
						let item = live ? last.left : last;
						item;
						item = item.left
					) {
						if ( ! isNeeded( item ) ) {
							isBlocked ||=
								! item.redone &&
								! Y.isDeleted( inserted, item.id );
						} else if ( ! isBlocked || item.redone ) {
							chain.unshift( item );
						}
					}
					// Add the tombstones from left to right, to the left of
					// the current value, which is where Yjs looks for them.
					let left: Y.Item | null = null;
					for ( const item of chain ) {
						left = addTombstone(
							item,
							newParent,
							left,
							newLive,
							key
						);
					}
				} );
				if ( 0 !== liveKeys ) {
					throw new UndoHistoryMismatchError();
				}
			};

			const pairLists = (
				oldParent: Y.AbstractType< any >,
				newParent: Y.AbstractType< any >
			) => {
				// The new item to the left of the next one to place.
				let previous: Y.Item | null = null;
				// Needed tombstones between two live items. They are added
				// from right to left, all with the same left origin, so
				// that Yjs does not merge them into one item: Yjs can split
				// an item while it restores it, and then restores only part
				// of it.
				const run: Y.Item[] = [];
				const addRun = () => {
					let right = previous ? previous.right : newParent._start;
					let rightmost: Y.Item | null = null;
					while ( run.length ) {
						right = addTombstone(
							run.pop()!,
							newParent,
							previous,
							right,
							null
						);
						rightmost ??= right;
					}
					previous = rightmost ?? previous;
				};
				const nextLive = (): Y.Item | null => {
					let next: Y.Item | null = previous
						? previous.right
						: newParent._start;
					while ( next && ( next.deleted || ! next.countable ) ) {
						previous = next;
						next = next.right;
					}
					return next;
				};

				for (
					let oldItem = oldParent._start;
					oldItem;
					oldItem = oldItem.right
				) {
					if ( oldItem.deleted ) {
						if ( isNeeded( oldItem ) ) {
							run.push( oldItem );
						}
						continue;
					}
					if ( ! oldItem.countable ) {
						continue;
					}
					addRun();
					// Live content is in the same order in both documents,
					// but the items can be cut differently.
					let offset = 0;
					while ( offset < oldItem.length ) {
						const newItem = nextLive();
						if ( ! newItem ) {
							throw new UndoHistoryMismatchError();
						}
						const length = Math.min(
							oldItem.length - offset,
							newItem.length
						);
						if ( length < newItem.length ) {
							Y.getItemCleanStart(
								newTransaction,
								Y.createID(
									newItem.id.client,
									newItem.id.clock + length
								)
							);
						}
						if ( ! isSameContent( oldItem, offset, newItem ) ) {
							throw new UndoHistoryMismatchError();
						}
						idMap.add(
							Y.createID(
								oldItem.id.client,
								oldItem.id.clock + offset
							),
							length,
							newItem.id
						);
						keepLike( oldItem, newItem );
						if ( oldItem.content instanceof Y.ContentType ) {
							pairTypes(
								oldItem.content.type,
								( newItem.content as Y.ContentType ).type
							);
						}
						previous = newItem;
						offset += length;
					}
				}
				addRun();
				if ( nextLive() ) {
					throw new UndoHistoryMismatchError();
				}
			};

			const pairTypes = (
				oldParent: Y.AbstractType< any >,
				newParent: Y.AbstractType< any >
			) => {
				if ( oldParent.constructor !== newParent.constructor ) {
					throw new UndoHistoryMismatchError();
				}
				typePairs.set( oldParent, newParent );
				pairMaps( oldParent, newParent );
				pairLists( oldParent, newParent );
			};

			pairTypes( oldType, newType );
			idMap.sort();

			for ( const [ oldItem, item ] of tombstones ) {
				if ( ! item.deleted ) {
					item.delete( newTransaction );
				}
				// Keep the tombstone and its parents from garbage collection,
				// as the undo manager does for the items it deletes.
				for (
					let ancestor: Y.Item | null = item;
					ancestor && ! ancestor.keep;
					ancestor = ( ancestor.parent as Y.AbstractType< any > )
						._item
				) {
					ancestor.keep = true;
				}
				if ( oldItem.redone ) {
					const first = idMap.get( oldItem.redone );
					const last = idMap.get(
						Y.createID(
							oldItem.redone.client,
							oldItem.redone.clock + oldItem.length - 1
						)
					);
					// Yjs assumes that redone content is contiguous.
					if (
						first &&
						last &&
						first.client === last.client &&
						first.clock + oldItem.length - 1 === last.clock
					) {
						item.redone = first;
					}
				}
			}
		}, UNDO_HISTORY_MIGRATION_ORIGIN );

		// An undo deletes what the level inserted, after following the items
		// that were redone. It also leaves alone what the level both inserted
		// and deleted, so those IDs are kept as they are.
		const translateInsertions = (
			client: number,
			clock: number,
			len: number,
			target: DeleteSet
		) => {
			idMap.translate( client, clock, len, target );
			forEachStruct( oldTransaction, client, clock, len, ( struct ) => {
				if ( struct instanceof Y.Item && struct.redone ) {
					translateInsertions(
						struct.redone.client,
						struct.redone.clock,
						struct.length,
						target
					);
				}
			} );
		};

		const unresolvable = new Y.RelativePosition(
			null,
			null,
			Y.createID( newDoc.clientID, Number.MAX_SAFE_INTEGER ),
			0
		);
		const translatePosition = (
			position: Y.RelativePosition
		): Y.RelativePosition => {
			if ( position.item ) {
				const item = idMap.get( position.item );
				if ( item ) {
					return new Y.RelativePosition(
						null,
						null,
						item,
						position.assoc
					);
				}
			} else if ( position.type ) {
				const type = idMap.get( position.type );
				if ( type ) {
					return new Y.RelativePosition(
						type,
						null,
						null,
						position.assoc
					);
				}
			} else if ( null !== position.tname ) {
				return position;
			}
			const absolute = Y.createAbsolutePositionFromRelativePosition(
				position,
				oldDoc
			);
			const type = absolute && typePairs.get( absolute.type );
			if ( ! absolute || ! type ) {
				return unresolvable;
			}
			return Y.createRelativePositionFromTypeIndex(
				type,
				absolute.index,
				absolute.assoc
			);
		};
		const translateMeta = ( value: unknown ): unknown => {
			if ( value instanceof Y.RelativePosition ) {
				return translatePosition( value );
			}
			if ( Array.isArray( value ) ) {
				return value.map( translateMeta );
			}
			if ( value instanceof Map ) {
				return new Map(
					Array.from( value, ( [ key, entry ] ) => [
						key,
						translateMeta( entry ),
					] )
				);
			}
			if (
				value &&
				'object' === typeof value &&
				Object.getPrototypeOf( value ) === Object.prototype
			) {
				return Object.fromEntries(
					Object.entries( value ).map( ( [ key, entry ] ) => [
						key,
						translateMeta( entry ),
					] )
				);
			}
			return value;
		};

		const translateStackItem = (
			stackItem: UndoStackItem
		): UndoStackItem => {
			const insertions = Y.createDeleteSet();
			const deletions = Y.createDeleteSet();
			forEachRange( stackItem.insertions, ( client, clock, len ) =>
				translateInsertions( client, clock, len, insertions )
			);
			forEachRange( stackItem.deletions, ( client, clock, len ) =>
				idMap.translate( client, clock, len, deletions )
			);
			return {
				insertions: Y.mergeDeleteSets( [ insertions ] ),
				deletions: Y.mergeDeleteSets( [ deletions ] ),
				meta: translateMeta( stackItem.meta ) as Map< any, any >,
			};
		};

		result = {
			undoStack: kept.undoStack.map( translateStackItem ),
			redoStack: kept.redoStack.map( translateStackItem ),
		};
	}, UNDO_HISTORY_MIGRATION_ORIGIN );

	return result!;
}
