import type { DataRegistry } from '@wordpress/data';
import { store as blockEditorStore } from '../../store';
import type { BlockSelection } from '../../store/types';
import {
	pickSelectionTarget,
	ROOT_SELECTION_TARGET,
	UNREACHABLE_SELECTION,
} from './pick-selection-target';
import type { SelectionOwner } from './pick-selection-target';
import type { BlockSelectionState, ClientIdMapping } from './types';

/**
 * Keeps the selection of a whole canvas where it belongs.
 *
 * A canvas has one selection, but its blocks can come from several inner
 * block controllers, and a block saved once can be shown by several of them,
 * each with clones of its own. Deciding where a selection goes is therefore a
 * question about the whole canvas, and the root provider owns the one
 * reconciler that answers it. Controllers only keep it informed: they
 * register their ID mappings, say when they take blocks from outside, and say
 * when they replace the clones the selection was on. It runs once all of
 * them have synced, so it always decides on a settled canvas, and it makes at
 * most one selection change each time.
 */
export interface SelectionReconciler {
	/**
	 * Registers an inner block controller's ID mapping, and returns the
	 * function that removes it.
	 */
	register: ( clientId: string, mapping: ClientIdMapping ) => () => void;
	/**
	 * The registered controllers' mappings, keyed by client ID.
	 */
	getControllers: () => ReadonlyMap< string, ClientIdMapping >;
	/**
	 * Asks for the selection to be reconciled with the canvas, once the
	 * controllers syncing now have all synced. Called by a controller that
	 * has just taken its blocks from outside.
	 */
	request: ( owner: SelectionOwner ) => void;
	/**
	 * Notes that a controller replaced the clones the selection was on. The
	 * selection, in external IDs, is to be put back on its new clones.
	 */
	noteReplaced: ( clientId: string, selection: BlockSelectionState ) => void;
	/**
	 * Runs a pending reconciliation now.
	 */
	flush: () => void;
	/**
	 * The controller that owns a block in the store: the nearest parent
	 * whose inner blocks are controlled, or the root block list.
	 */
	getOwner: ( clientId: string ) => SelectionOwner;
	/**
	 * Whether the reconciler is changing the selection, which is not reported
	 * back as an edit.
	 */
	isRestoring: () => boolean;
}

/**
 * Creates the reconciler of a canvas.
 *
 * @param registry     The registry of the canvas's block-editor store.
 * @param getSelection Returns the recorded selection, in external IDs.
 * @param schedule     Runs a callback once the current work is done.
 * @return The reconciler.
 */
export function createSelectionReconciler(
	registry: DataRegistry,
	getSelection: () => BlockSelectionState | undefined,
	schedule: ( callback: () => void ) => void = queueMicrotask
): SelectionReconciler {
	const controllers = new Map< string, ClientIdMapping >();
	let isPending = false;
	let isScheduled = false;
	let isRestoringSelection = false;
	// The controllers that took blocks from outside since the last run.
	const synced = new Set< SelectionOwner >();
	let replaced: {
		clientId: string;
		selection: BlockSelectionState;
	} | null = null;

	const select = () => registry.select( blockEditorStore );

	const getOwner = ( clientId: string ): SelectionOwner => {
		const { getBlockParents, areInnerBlocksControlled } = select();
		return (
			getBlockParents( clientId, true ).find( ( parentId ) =>
				areInnerBlocksControlled( parentId )
			) ?? ROOT_SELECTION_TARGET
		);
	};

	const getControllersInCanvasOrder = () => {
		const order = select().getClientIdsWithDescendants();
		return [ ...controllers ]
			.map( ( [ clientId, mapping ] ) => ( {
				clientId,
				mapping,
				index: order.indexOf( clientId ),
			} ) )
			.sort( ( a, b ) => a.index - b.index );
	};

	const reconcile = () => {
		const { getBlockName, getSelectionStart, getSelectionEnd } = select();
		const lastReplaced = replaced;
		const changed = new Set( synced );
		replaced = null;
		synced.clear();

		const pick = ( wanted: BlockSelectionState | undefined ) =>
			pickSelectionTarget( {
				recorded: wanted,
				current: {
					selectionStart: getSelectionStart(),
					selectionEnd: getSelectionEnd(),
				},
				controllers: getControllersInCanvasOrder(),
				// A selected block that is gone was in the controller that
				// replaced it.
				getHolder: ( clientId ) =>
					getBlockName( clientId )
						? getOwner( clientId )
						: lastReplaced?.clientId,
				isRootBlock: ( clientId ) => !! getBlockName( clientId ),
			} );

		// The recorded selection says where the selection should be, but
		// only blocks that just came from outside, as after an undo, are
		// brought to it. Typing in one copy of a menu does not take that
		// copy's blocks from outside, so a record that has fallen behind the
		// caret never pulls the caret back.
		let wanted = getSelection();
		let target = pick( wanted );
		if (
			target === null ||
			target === UNREACHABLE_SELECTION ||
			! changed.has( target )
		) {
			// Otherwise the selection stays where it is, put back on the new
			// clones if its controller replaced the ones it was on.
			wanted = lastReplaced?.selection;
			target = pick( wanted );
		}
		if ( ! wanted || target === null || target === UNREACHABLE_SELECTION ) {
			return;
		}

		const mapping =
			target === ROOT_SELECTION_TARGET
				? undefined
				: controllers.get( target );
		const toInternal = ( selection?: BlockSelection ) =>
			selection?.clientId && mapping
				? {
						...selection,
						clientId:
							mapping.externalToInternal.get(
								selection.clientId
							) ?? selection.clientId,
					}
				: selection;
		isRestoringSelection = true;
		try {
			registry
				.dispatch( blockEditorStore )
				.resetSelection(
					toInternal( wanted.selectionStart )!,
					toInternal( wanted.selectionEnd ) as BlockSelection,
					wanted.initialPosition
				);
		} finally {
			isRestoringSelection = false;
		}
	};

	const flush = () => {
		isScheduled = false;
		if ( ! isPending ) {
			return;
		}
		isPending = false;
		reconcile();
	};

	return {
		register( clientId, mapping ) {
			controllers.set( clientId, mapping );
			return () => {
				if ( controllers.get( clientId ) === mapping ) {
					controllers.delete( clientId );
				}
			};
		},
		getControllers: () => controllers,
		request( owner ) {
			synced.add( owner );
			isPending = true;
			if ( ! isScheduled ) {
				isScheduled = true;
				schedule( flush );
			}
		},
		noteReplaced( clientId, selection ) {
			replaced = { clientId, selection };
		},
		flush,
		getOwner,
		isRestoring: () => isRestoringSelection,
	};
}

/**
 * The reconciler of a hook used outside any block editor provider: there is
 * no recorded selection to restore.
 */
export const noopSelectionReconciler: SelectionReconciler = {
	register: () => () => {},
	getControllers: () => new Map(),
	request: () => {},
	noteReplaced: () => {},
	flush: () => {},
	getOwner: () => ROOT_SELECTION_TARGET,
	isRestoring: () => false,
};
