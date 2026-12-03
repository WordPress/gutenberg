import * as Y from 'yjs';
import { LOCAL_EDITOR_ORIGIN } from './config';
import type { RecordHandlers } from './types';
import type { UndoStacks } from './undo-history-migration';

type UndoMetaHandlers = Pick<
	RecordHandlers,
	'addUndoMeta' | 'onUndoLevelOpened' | 'restoreUndoMeta'
>;

interface StackItemEvent {
	stackItem: { meta: Map< any, any > };
	origin: any;
	type: 'undo' | 'redo';
	changedParentTypes: Map< Y.AbstractType< any >, Y.YEvent< any >[] >;
}

/**
 * The undo history of an entity, to move it to another document.
 *
 * The consumer holds one level for each level this history reported through
 * `onUndoLevelOpened`. Levels that are no longer on the stacks, because they
 * were left behind when the history moved, are stale: undoing or redoing one
 * applies nothing, so the consumer moves past it, and the remaining levels
 * stay paired with the consumer's in order.
 */
export interface EntityUndoHistory extends UndoStacks {
	/** Stale levels below the undo stack. */
	staleUndoLevels: number;
	/** Stale levels on top of the redo stack. */
	staleRedoLevels: number;
}

/**
 * The undo history of one synced entity.
 */
export interface EntityUndoManager {
	/** Drops the redo levels. */
	clearRedo: () => void;

	/** The stacks and stale level counts, to move them to another document. */
	getHistory: () => EntityUndoHistory;

	/** Whether there are levels to redo. */
	hasRedo: () => boolean;

	/** Whether there are levels to undo. */
	hasUndo: () => boolean;

	/** Redoes the most recently undone level. Returns whether a level was redone. */
	redo: () => boolean;

	/** Closes the current level, so the next change opens a new one. */
	stopCapturing: () => void;

	/** Undoes the most recent level. Returns whether a level was undone. */
	undo: () => boolean;
}

/**
 * Creates the undo history of one synced entity, backed by a Yjs undo manager.
 * It gives this peer its own undo/redo stack for the entity's CRDT document,
 * without undoing changes made by other peers.
 *
 * Yjs tracks changes on its own: every local transaction on the map either
 * opens a new undo level or merges into the current one. Each new level is
 * reported through `onUndoLevelOpened`.
 *
 * Yjs destroys its undo manager with the document, so there is nothing to
 * clean up when the entity is unloaded.
 *
 * @param ydoc                       The entity's CRDT document.
 * @param ymap                       The Yjs map to track.
 * @param handlers                   Handlers for the document.
 * @param handlers.addUndoMeta       Handler to add metadata to undo items.
 * @param handlers.onUndoLevelOpened Handler for new undo levels.
 * @param handlers.restoreUndoMeta   Handler to restore metadata from undo items.
 * @param history                    A history to start from, moved from the
 *                                   entity's previous document.
 */
export function createEntityUndoManager(
	ydoc: Y.Doc,
	ymap: Y.Map< any >,
	handlers: UndoMetaHandlers,
	history?: EntityUndoHistory
): EntityUndoManager {
	// Set while undo() or redo() move the stack, whose resulting stack events
	// must not be mistaken for new levels.
	let isApplyingHistory = false;

	const yUndoManager = new Y.UndoManager( ymap, {
		// Throttle undo/redo captures after 500ms of inactivity.
		// 500 was selected from subjective local UX testing, shorter timeouts
		// may cause mid-word undo stack items.
		captureTimeout: 500,
		// Ensure that we only scope the undo/redo to the current editor.
		trackedOrigins: new Set( [ LOCAL_EDITOR_ORIGIN ] ),
	} );

	// `StackItem` is not exported, but the undo manager only reads these
	// fields of its stack items.
	yUndoManager.undoStack = ( history?.undoStack ?? [] ) as any[];
	yUndoManager.redoStack = ( history?.redoStack ?? [] ) as any[];
	let staleUndoLevels = history?.staleUndoLevels ?? 0;
	let staleRedoLevels = history?.staleRedoLevels ?? 0;

	yUndoManager.on( 'stack-item-added', ( event: StackItemEvent ) => {
		handlers.addUndoMeta( ydoc, event.stackItem.meta );

		// A local edit opened a new undo level. Undo and redo add stack items
		// too, but the consumer already holds those levels.
		if ( 'undo' === event.type && ! isApplyingHistory ) {
			handlers.onUndoLevelOpened?.();
		}
	} );

	yUndoManager.on( 'stack-item-popped', ( event: StackItemEvent ) => {
		handlers.restoreUndoMeta( ydoc, event.stackItem.meta );
	} );

	const applyHistory = ( type: 'undo' | 'redo' ): boolean => {
		isApplyingHistory = true;

		try {
			const stackItem =
				'undo' === type ? yUndoManager.undo() : yUndoManager.redo();

			return null !== stackItem;
		} finally {
			isApplyingHistory = false;
		}
	};

	return {
		clearRedo: () => {
			staleRedoLevels = 0;
			yUndoManager.clear( false, true );
		},
		getHistory: () => ( {
			undoStack: yUndoManager.undoStack,
			redoStack: yUndoManager.redoStack,
			staleUndoLevels,
			staleRedoLevels,
		} ),
		hasRedo: () => yUndoManager.canRedo(),
		hasUndo: () => yUndoManager.canUndo(),
		redo: () => {
			// The stale levels were undone last, so they are redone first.
			if ( staleRedoLevels > 0 ) {
				staleRedoLevels--;
				staleUndoLevels++;
				return false;
			}
			return applyHistory( 'redo' );
		},
		stopCapturing: () => yUndoManager.stopCapturing(),
		undo: () => {
			if ( ! yUndoManager.canUndo() && staleUndoLevels > 0 ) {
				staleUndoLevels--;
				staleRedoLevels++;
				return false;
			}
			return applyHistory( 'undo' );
		},
	};
}
