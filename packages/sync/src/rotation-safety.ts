/**
 * Safety checks for document rotation.
 *
 * Moving an undo history to a rebuilt document relies on Yjs internals (see
 * `undo-history-migration.ts`). A rotation must never lose or duplicate
 * content, and must never leave an entity between two documents, so each
 * step that could go wrong is checked, and the rotation falls back to a
 * simpler step when a check fails:
 *
 * - The rebuilt document must have the content of the document it was built
 *   from, and decode without pending structs. Otherwise the rotation aborts
 *   and every tab keeps its document.
 * - The undo history moves only if the installed Yjs passes a self-test of
 *   the internals the move relies on.
 * - After the move, the new document must still have the rebuilt content, and
 *   no pending structs. Otherwise the new document is built again from the
 *   rebuilt update, without undo history.
 */
import * as Y from 'yjs';
import {
	CRDT_RECORD_MAP_KEY,
	CRDT_STATE_MAP_GENERATION_ID_KEY as GENERATION_ID_KEY,
	CRDT_STATE_MAP_GENERATION_KEY as GENERATION_KEY,
	CRDT_STATE_MAP_KEY,
} from './config';
import { rebuildCrdtDoc } from './rebuild-doc';
import { migrateUndoStacks } from './undo-history-migration';

/**
 * Versions of Yjs that the undo history move was tested with. A test fails
 * when the installed version is not one of them.
 */
export const TESTED_YJS_VERSIONS = [ '13.6.29' ];

/**
 * A comparable copy of a value: maps with sorted keys, and texts as deltas,
 * which keep formatting that `toJSON()` drops.
 *
 * @param value    A value read from a document.
 * @param withText Whether to include what texts say, or only that they are texts.
 */
function snapshotOf( value: unknown, withText = true ): unknown {
	if ( value instanceof Y.Map ) {
		return Object.fromEntries(
			Array.from( value.keys() )
				.sort()
				.map( ( key ) => [
					key,
					snapshotOf( value.get( key ), withText ),
				] )
		);
	}
	if ( value instanceof Y.Array ) {
		return value.toArray().map( ( item ) => snapshotOf( item, withText ) );
	}
	if ( value instanceof Y.Text ) {
		return withText ? { delta: value.toDelta() } : { text: true };
	}
	if ( value instanceof Uint8Array ) {
		return { bytes: Array.from( value ) };
	}
	return value;
}

/**
 * The content of a document as a string, without its generation and its ID,
 * to compare two generations of one document.
 *
 * @param doc The document.
 */
export function contentOf( doc: Y.Doc ): string {
	const state = snapshotOf( doc.getMap( CRDT_STATE_MAP_KEY ) ) as Record<
		string,
		unknown
	>;
	delete state[ GENERATION_KEY ];
	delete state[ GENERATION_ID_KEY ];
	return JSON.stringify( [
		snapshotOf( doc.getMap( CRDT_RECORD_MAP_KEY ) ),
		state,
	] );
}

/**
 * The shape of a document's record: its content without what its texts say.
 * Two documents with the same shape differ only in their texts, so each
 * position in one is the same place in the other.
 *
 * @param doc The document.
 */
export function shapeOf( doc: Y.Doc ): string {
	return JSON.stringify(
		snapshotOf( doc.getMap( CRDT_RECORD_MAP_KEY ), false )
	);
}

/**
 * Whether a document has structs or deletions that wait for missing updates,
 * which means it did not get everything it needs.
 *
 * @param doc The document.
 */
export function hasPendingStructs( doc: Y.Doc ): boolean {
	return null !== doc.store.pendingStructs || null !== doc.store.pendingDs;
}

/**
 * Rebuild a document, and check the result before anyone uses it.
 *
 * @param doc The document to rebuild.
 * @return The rebuilt document, encoded as a V2 update.
 */
export function rebuildCheckedCrdtDoc( doc: Y.Doc ): Uint8Array {
	const update = rebuildCrdtDoc( doc );
	const rebuilt = new Y.Doc();
	try {
		Y.applyUpdateV2( rebuilt, update );
		if ( hasPendingStructs( rebuilt ) ) {
			throw new Error( 'The rebuilt document is incomplete' );
		}
		if ( contentOf( rebuilt ) !== contentOf( doc ) ) {
			throw new Error( 'The rebuilt document has other content' );
		}
	} finally {
		rebuilt.destroy();
	}
	return update;
}

/**
 * Whether the internals that the undo history move relies on have the shape
 * it expects.
 */
function hasExpectedInternals(): boolean {
	const doc = new Y.Doc();
	try {
		const map = doc.getMap( 'map' );
		map.set( 'text', new Y.Text( 'ab' ) );
		const text = map.get( 'text' ) as any;
		const item = ( map as any )._map?.get( 'text' );
		const undoManager = new Y.UndoManager( map );
		const result =
			( map as any )._map instanceof Map &&
			item instanceof Y.Item &&
			text._item === item &&
			'_start' in text &&
			[ 'left', 'right', 'parent', 'parentSub', 'content' ].every(
				( key ) => key in item
			) &&
			[ 'deleted', 'countable', 'keep', 'redone' ].every(
				( key ) => key in item || key in Y.Item.prototype
			) &&
			'function' === typeof item.integrate &&
			'function' === typeof item.delete &&
			'function' === typeof item.content.copy &&
			'function' === typeof item.content.getContent &&
			'function' === typeof Y.createDeleteSet &&
			Y.createDeleteSet().clients instanceof Map &&
			'function' === typeof Y.mergeDeleteSets &&
			'function' === typeof Y.iterateDeletedStructs &&
			'function' === typeof Y.ContentFormat &&
			'function' === typeof Y.getState &&
			Array.isArray( undoManager.undoStack ) &&
			Array.isArray( undoManager.redoStack ) &&
			'pendingStructs' in doc.store &&
			'pendingDs' in doc.store;
		undoManager.destroy();
		return result;
	} finally {
		doc.destroy();
	}
}

/**
 * Move a small undo history with text, block and attribute changes, the kinds
 * of change that Gutenberg makes, to a
 * rebuilt document, and check that each undo and redo gives the same content
 * in both documents.
 */
function movesUndoHistory(): boolean {
	const origin = 'rotation-self-test';
	const oldDoc = new Y.Doc();
	const newDoc = new Y.Doc();
	const options = {
		captureTimeout: 0,
		trackedOrigins: new Set( [ origin ] ),
	};
	const oldRecord = oldDoc.getMap( CRDT_RECORD_MAP_KEY );
	const oldUndo = new Y.UndoManager( oldRecord, options );
	let newUndo: Y.UndoManager | null = null;

	try {
		const block = ( content: string ) =>
			new Y.Map< unknown >( [
				[ 'content', new Y.Text( content ) ],
				[ 'align', 'left' ],
			] );
		const blocks = new Y.Array< Y.Map< unknown > >();
		oldRecord.set( 'blocks', blocks );
		blocks.push( [
			block( 'First' ),
			block( 'Second' ),
			block( 'Third' ),
		] );
		oldUndo.clear();

		const edit = ( change: () => void ) =>
			oldDoc.transact( change, origin );
		const textOf = ( index: number ) =>
			blocks.get( index ).get( 'content' ) as Y.Text;
		edit( () => textOf( 0 ).insert( 5, ' line' ) );
		edit( () => textOf( 1 ).delete( 0, 3 ) );
		edit( () => blocks.get( 0 ).set( 'align', 'right' ) );
		edit( () => blocks.delete( 1 ) );
		edit( () => blocks.insert( 0, [ block( 'Inserted' ) ] ) );
		oldUndo.undo();

		Y.applyUpdateV2( newDoc, rebuildCrdtDoc( oldDoc ) );
		const stacks = migrateUndoStacks(
			oldRecord,
			oldUndo,
			newDoc.getMap( CRDT_RECORD_MAP_KEY ),
			Number.POSITIVE_INFINITY
		);
		newUndo = new Y.UndoManager(
			newDoc.getMap( CRDT_RECORD_MAP_KEY ),
			options
		);
		newUndo.undoStack = stacks.undoStack as any[];
		newUndo.redoStack = stacks.redoStack as any[];

		const same = () =>
			! hasPendingStructs( newDoc ) &&
			contentOf( oldDoc ) === contentOf( newDoc );
		if (
			! same() ||
			newUndo.undoStack.length !== oldUndo.undoStack.length
		) {
			return false;
		}
		while ( oldUndo.canUndo() ) {
			if ( ! newUndo.undo() || ( oldUndo.undo(), ! same() ) ) {
				return false;
			}
		}
		while ( oldUndo.canRedo() ) {
			if ( ! newUndo.redo() || ( oldUndo.redo(), ! same() ) ) {
				return false;
			}
		}
		return ! newUndo.canUndo() === ! oldUndo.canUndo();
	} finally {
		oldUndo.destroy();
		newUndo?.destroy();
		oldDoc.destroy();
		newDoc.destroy();
	}
}

let canMove: boolean | undefined;

/**
 * Whether undo histories can move to rebuilt documents with the installed
 * Yjs. Checked once.
 */
export function canMoveUndoHistory(): boolean {
	if ( undefined === canMove ) {
		try {
			canMove = hasExpectedInternals() && movesUndoHistory();
		} catch {
			canMove = false;
		}
	}
	return canMove;
}
