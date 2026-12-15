import type { Block } from '@wordpress/blocks';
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
 * register their ID mappings, say when they take blocks from outside, say
 * when they replace the clones the selection was on, and say where the
 * selection was when they sent out an edit. It runs once all of them have
 * synced, so it always decides on a settled canvas, and it makes at most one
 * selection change each time.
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
	 * has just taken its blocks from outside, with those blocks.
	 */
	request: ( owner: SelectionOwner, value?: readonly Block[] ) => void;
	/**
	 * Notes an edit a controller sent out: the value it replaced and the
	 * selection before the edit, and the value it sent and the selection
	 * after it, in the IDs of the store. When an undo or a redo brings back
	 * one of those values, the selection goes back to where it was then, in
	 * the controller it was in.
	 */
	noteEdit: (
		editor: SelectionOwner,
		before: EditSide,
		after: EditSide
	) => void;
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
 * One side of an edit a controller sent out: the blocks value, in external
 * IDs, and the selection in the store at that moment.
 */
export interface EditSide extends BlockSelectionState {
	value?: readonly Block[] | null;
}

/**
 * Where the selection was at one moment around an edit: the controller that
 * held it, and the selection in that controller's external IDs.
 */
interface OwnedSelection {
	owner: SelectionOwner;
	selection: BlockSelectionState;
}

/**
 * Where the selection was when controllers' blocks had a given value. The
 * edit that sent the value out and the edit that replaced it can be made in
 * different controllers, or in different copies of the same blocks, so each
 * side keeps the controller it was recorded in.
 */
interface RecordedSelection {
	/**
	 * When the value was first recorded, relative to the other recorded
	 * values: an undo goes back to an earlier value, a redo to a later one.
	 */
	order: number;
	/**
	 * The selection right after the edit that sent the value out: where a
	 * redo to the value puts it.
	 */
	after?: OwnedSelection;
	/**
	 * The selection right before the latest edit that replaced the value:
	 * where an undo back to the value puts it.
	 */
	before?: OwnedSelection;
}

/**
 * Takes focus from the editable field that has it, looking into the editor
 * canvas when it is an iframe. A field with focus reports its own caret as
 * the selection whenever its text changes, as an undo changes the text of
 * every copy, so it would take back a selection moved to another controller
 * before that controller's field could take focus.
 *
 * @return Whether a field had focus and gave it up.
 */
function blurFocusedField(): boolean {
	let element: Element | null | undefined =
		globalThis.document?.activeElement;
	while ( element?.tagName === 'IFRAME' ) {
		element = ( element as HTMLIFrameElement ).contentDocument
			?.activeElement;
	}
	if ( ( element as HTMLElement | null )?.isContentEditable ) {
		( element as HTMLElement ).blur();
		return true;
	}
	return false;
}

/**
 * Where the block a restored selection moves focus to places the caret. A
 * recorded caret offset is applied by the field itself when it takes focus,
 * so the block only has to give it focus, whatever edge position the edit
 * left in the store, such as -1 after Backspace.
 *
 * @param selection The restored selection.
 * @return The initial position to pass to `resetSelection`.
 */
function getFocusPosition( selection: BlockSelectionState ) {
	if ( selection.selectionStart?.offset !== undefined ) {
		return 0;
	}
	return selection.initialPosition ?? 0;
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
	// The controllers that took blocks from outside since the last run, with
	// the blocks they took.
	const synced = new Map< SelectionOwner, readonly Block[] | undefined >();
	// Where the selection was when a controller's blocks had a value, keyed
	// by that value. An undo or a redo gives a controller back a value it
	// sent out or replaced, by reference, so this tells which copy was edited
	// and where its caret was, without recording anything in the entity.
	const history = new WeakMap< readonly Block[], RecordedSelection >();
	let nextOrder = 0;
	// Each controller's latest value, and the one it had before the blocks
	// it took from outside since the last run: an undo gives it back an
	// earlier value than that one, a redo a later one.
	const currentValues = new Map<
		SelectionOwner,
		readonly Block[] | undefined
	>();
	const previousValues = new Map<
		SelectionOwner,
		readonly Block[] | undefined
	>();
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

	// A selection in the IDs of the store, in the external IDs of the
	// controller holding it.
	const toExternal = (
		owner: SelectionOwner,
		selection: BlockSelectionState
	): BlockSelectionState => {
		const mapping =
			owner === ROOT_SELECTION_TARGET
				? undefined
				: controllers.get( owner );
		const map = ( part?: BlockSelection ) =>
			part?.clientId && mapping
				? {
						...part,
						clientId:
							mapping.internalToExternal.get( part.clientId ) ??
							part.clientId,
					}
				: part;
		return {
			selectionStart: map( selection.selectionStart ),
			selectionEnd: map( selection.selectionEnd ),
			initialPosition: selection.initialPosition,
		};
	};

	// A value keeps both the selection right after the edit that sent it
	// out and the one right before an edit that replaced it, since a redo to
	// it and an undo back to it put the selection in different places. Each
	// keeps the controller it was recorded in, since the two edits can be
	// made in different copies. An empty value is not recorded: an entity
	// with no blocks can share one empty array with every other such entity,
	// so a record on it could be found by a controller of another entity,
	// and a selection in a controller with no blocks has nothing to go back
	// to.
	const record = (
		editor: SelectionOwner,
		side: EditSide,
		moment: 'before' | 'after'
	) => {
		const { value, ...selection } = side;
		const start = selection.selectionStart?.clientId;
		if ( ! value?.length || ! start ) {
			return;
		}
		// A selected block that is gone was removed by this very edit, so
		// it was in the controller that made it.
		const owner = select().getBlockName( start )
			? getOwner( start )
			: editor;
		const recorded = history.get( value );
		history.set( value, {
			...( recorded ?? { order: nextOrder++ } ),
			[ moment ]: {
				owner,
				selection: toExternal( owner, selection ),
			},
		} );
	};

	// The selection to restore when an undo or a redo gives a controller back
	// a recorded value, with the controller it belongs to: where the undone
	// edit started, or where the redone edit ended. A value that leaves an
	// unrecorded one counts as an undo. That can be wrong for a redo, which
	// then puts the selection where the next edit started: an entity that
	// changes the value it is given, for example to renumber footnotes, or a
	// change from another source, such as real-time collaboration, leaves a
	// value nobody recorded.
	const getRecordedSelection = (
		recorded: RecordedSelection,
		previousValue: readonly Block[] | undefined
	) => {
		const previous = previousValue
			? history.get( previousValue )
			: undefined;
		const isRedo = !! previous && recorded.order > previous.order;
		return isRedo
			? ( recorded.after ?? recorded.before )
			: ( recorded.before ?? recorded.after );
	};

	const reconcile = () => {
		const { getBlockName, getSelectionStart, getSelectionEnd } = select();
		const lastReplaced = replaced;
		const changed = new Map( synced );
		const previous = new Map( previousValues );
		replaced = null;
		synced.clear();
		previousValues.clear();

		const pick = (
			wanted: BlockSelectionState | undefined,
			recordedBy?: SelectionOwner
		) =>
			pickSelectionTarget( {
				recorded: wanted,
				recordedBy,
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

		const apply = (
			wanted: BlockSelectionState,
			target: SelectionOwner,
			initialPosition = wanted.initialPosition
		) => {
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
						initialPosition
					);
			} finally {
				isRestoringSelection = false;
			}
		};

		// An inner controller that took back a value it had sent out or
		// replaced, as after an undo or a redo, knows where the selection
		// was then and which copy held it. That copy shows it again, even
		// when the caret has since moved to another copy or to another
		// entity. Only when that copy synced too: a copy that only mirrors
		// what another copy sent can do so a keystroke late, and must not
		// pull the caret back. The root block list is left out: its entity
		// records its own selection.
		for ( const [ owner, value ] of changed ) {
			const recorded =
				owner !== ROOT_SELECTION_TARGET && value?.length
					? history.get( value )
					: undefined;
			const recordedSelection = recorded
				? getRecordedSelection( recorded, previous.get( owner ) )
				: undefined;
			if (
				! recordedSelection ||
				! changed.has( recordedSelection.owner )
			) {
				continue;
			}
			const { selection: recordedSelectionState } = recordedSelection;
			const target = pick(
				recordedSelectionState,
				recordedSelection.owner
			);
			if ( target === null ) {
				return;
			}
			if ( target !== UNREACHABLE_SELECTION ) {
				// Focus has to follow a selection moved into another
				// controller: the field that has focus gives it up, and a
				// position makes the block the selection moves to take
				// it. Its field then puts the caret where the selection
				// says.
				const currentStart = getSelectionStart()?.clientId;
				const holder =
					currentStart && getBlockName( currentStart )
						? getOwner( currentStart )
						: undefined;
				// A block that cannot be edited cannot take focus either,
				// so the field keeps it rather than leaving focus on the
				// document body. When no field has focus, as after the Undo
				// button in the header was pressed, focus stays where it is.
				const start = recordedSelectionState.selectionStart?.clientId;
				const internalStart =
					start && target !== ROOT_SELECTION_TARGET
						? ( controllers
								.get( target )
								?.externalToInternal.get( start ) ?? start )
						: start;
				const canTakeFocus =
					! internalStart ||
					select().getBlockEditingMode( internalStart ) !==
						'disabled';
				const isFocusMovedHere =
					holder !== target && canTakeFocus && blurFocusedField();
				if ( isFocusMovedHere ) {
					apply(
						recordedSelectionState,
						target,
						getFocusPosition( recordedSelectionState )
					);
				} else {
					apply( recordedSelectionState, target );
				}
				return;
			}
		}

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
		apply( wanted, target );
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
		request( owner, value ) {
			if ( ! previousValues.has( owner ) ) {
				previousValues.set( owner, currentValues.get( owner ) );
			}
			currentValues.set( owner, value );
			synced.set( owner, value );
			isPending = true;
			if ( ! isScheduled ) {
				isScheduled = true;
				schedule( flush );
			}
		},
		noteEdit( editor, before, after ) {
			record( editor, before, 'before' );
			record( editor, after, 'after' );
			if ( after.value ) {
				currentValues.set( editor, after.value );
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
	noteEdit: () => {},
	noteReplaced: () => {},
	flush: () => {},
	getOwner: () => ROOT_SELECTION_TARGET,
	isRestoring: () => false,
};
