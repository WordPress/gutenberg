import { useContext, useEffect, useRef } from '@wordpress/element';
import { useRegistry } from '@wordpress/data';
import { cloneBlock } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { store as blockEditorStore } from '../../store';
import { SelectionContext } from './selection-context';
import type { BlockSelection } from '../../store/types';
import type {
	BlockSelectionState,
	ClientIdMapping,
	OnBlockUpdate,
	RecordedEditSelection,
	UseBlockSyncProps,
} from './types';

const noop = () => {};

// Orders the values recorded in the edit history, so that a controller can
// tell an undo, which gives it back an earlier value, from a redo.
let nextRecordedEditOrder = 0;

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
 * Clones a block and its inner blocks, building a bidirectional mapping
 * between external (original) and internal (cloned) client IDs.
 *
 * This allows the block editor to use unique internal IDs while preserving
 * stable external IDs for features like real-time collaboration.
 *
 * @param block   The block to clone.
 * @param mapping The mapping object with externalToInternal and internalToExternal Maps.
 * @return The cloned block with a new clientId.
 */
function cloneBlockWithMapping(
	block: Block,
	mapping: ClientIdMapping
): Block {
	const clonedBlock = cloneBlock( block );

	// Build bidirectional mapping
	mapping.externalToInternal.set( block.clientId, clonedBlock.clientId );
	mapping.internalToExternal.set( clonedBlock.clientId, block.clientId );

	// Recursively map inner blocks
	if ( block.innerBlocks?.length ) {
		clonedBlock.innerBlocks = block.innerBlocks.map( ( innerBlock ) => {
			const clonedInner = cloneBlockWithMapping( innerBlock, mapping );
			// The clonedBlock already has cloned inner blocks from cloneBlock(),
			// but we need to use our mapped versions to maintain the mapping.
			return clonedInner;
		} );
	}

	return clonedBlock;
}

/**
 * Restores external (original) client IDs on blocks before passing them
 * to onChange/onInput callbacks.
 *
 * @param blocks  The blocks with internal client IDs.
 * @param mapping The mapping object with internalToExternal Map.
 * @return Blocks with external client IDs restored.
 */
function restoreExternalIds(
	blocks: Block[],
	mapping: ClientIdMapping
): Block[] {
	return blocks.map( ( block ) => {
		const externalId = mapping.internalToExternal.get( block.clientId );
		return {
			...block,
			// Use external ID if available, otherwise keep internal ID (for new blocks)
			clientId: externalId ?? block.clientId,
			innerBlocks: restoreExternalIds( block.innerBlocks, mapping ),
		};
	} );
}

/**
 * Restores external client IDs in selection state.
 *
 * @param selectionState The selection state with internal client IDs.
 * @param mapping        The mapping object with internalToExternal Map.
 * @return Selection state with external client IDs.
 */
function restoreSelectionIds(
	selectionState: BlockSelectionState,
	mapping: ClientIdMapping
): BlockSelectionState {
	const { selectionStart, selectionEnd, initialPosition } = selectionState;

	const restoreClientId = ( sel?: BlockSelection ) => {
		if ( ! sel?.clientId ) {
			return sel;
		}
		const externalId = mapping.internalToExternal.get( sel.clientId );
		return {
			...sel,
			clientId: externalId ?? sel.clientId,
		};
	};

	return {
		selectionStart: restoreClientId( selectionStart ),
		selectionEnd: restoreClientId( selectionEnd ),
		initialPosition,
	};
}

/**
 * Returns whether two blocks are equal in every field other than their client
 * ID, attributes and inner blocks. Only attributes are updated in place, so a
 * change to any other field, such as the `innerContent` that the Custom HTML
 * block edits, needs the blocks to be cloned again.
 *
 * @param block The block from the controlled value.
 * @param clone Its clone in the block-editor store.
 * @return Whether the blocks have equal fields.
 */
function areBlockFieldsEqual( block: Block, clone: Block ): boolean {
	for ( const key of new Set( [
		...Object.keys( block ),
		...Object.keys( clone ),
	] ) as Set< keyof Block > ) {
		if (
			key !== 'clientId' &&
			key !== 'attributes' &&
			key !== 'innerBlocks' &&
			block[ key ] !== clone[ key ]
		) {
			return false;
		}
	}
	return true;
}

/**
 * Returns whether a block no longer has an attribute that its clone has.
 * Removing an attribute can change more than the attribute: a Navigation block
 * without a `ref` no longer controls its inner blocks, so they have to come
 * from the controlled value, and an update in place leaves the inner blocks of
 * a controller alone. A removed attribute needs the blocks to be cloned again.
 *
 * @param block The block from the controlled value.
 * @param clone Its clone in the block-editor store.
 * @return Whether an attribute was removed.
 */
function hasRemovedAttribute( block: Block, clone: Block ): boolean {
	return Object.keys( clone.attributes ).some(
		( key ) =>
			block.attributes[ key ] === undefined &&
			clone.attributes[ key ] !== undefined
	);
}

/**
 * useBlockSync is a side effect which handles bidirectional sync between the
 * block-editor store and a controlling data source which provides blocks. This
 * is most commonly used by the BlockEditorProvider to synchronize the contents
 * of the block-editor store with the root entity, like a post.
 *
 * Another example would be the template part block, which provides blocks from
 * a separate entity data source than a root entity. This hook syncs edits to
 * the template part in the block editor back to the entity and vice-versa.
 *
 * Here are some of its basic functions:
 * - Initializes the block-editor store for the given clientID to the blocks
 *   given via props.
 * - Adds incoming changes (like undo) to the block-editor store.
 * - Adds outgoing changes (like editing content) to the controlling entity,
 *   determining if a change should be considered persistent or not.
 * - Handles edge cases and race conditions which occur in those operations.
 * - Ignores changes which happen to other entities (like nested inner block
 *   controllers.
 * - Passes selection state from the block-editor store to the controlling entity.
 *
 * @param props          Props for the block sync hook
 * @param props.clientId The client ID of the inner block controller.
 *                       If none is passed, then it is assumed to be a
 *                       root controller rather than an inner block
 *                       controller.
 * @param props.value    The control value for the blocks. This value
 *                       is used to initialize the block-editor store
 *                       and for resetting the blocks to incoming
 *                       changes like undo.
 * @param props.onChange Function to call when a persistent
 *                       change has been made in the block-editor blocks
 *                       for the given clientId. For example, after
 *                       this function is called, an entity is marked
 *                       dirty because it has changes to save.
 * @param props.onInput  Function to call when a non-persistent
 *                       change has been made in the block-editor blocks
 *                       for the given clientId. When this is called,
 *                       controlling sources do not become dirty.
 */
export default function useBlockSync( {
	clientId = null,
	value: controlledBlocks,
	onChange = noop,
	onInput = noop,
}: UseBlockSyncProps ) {
	const registry = useRegistry();
	const { getSelection, onChangeSelection, editHistory } =
		useContext( SelectionContext );

	const {
		resetBlocks,
		resetSelection,
		replaceInnerBlocks,
		setHasControlledInnerBlocks,
		updateBlockAttributes,
		__unstableMarkNextChangeAsNotPersistent,
	} = registry.dispatch( blockEditorStore );
	const {
		getBlockName,
		getBlocks,
		getSelectionStart,
		getSelectionEnd,
		getBlockParents,
		getBlockEditingMode,
		areInnerBlocksControlled,
	} = registry.select( blockEditorStore );

	const pendingChangesRef = useRef< {
		incoming: Block[] | null;
		outgoing: Block[][];
	} >( { incoming: null, outgoing: [] } );
	const subscribedRef = useRef( false );
	// The value this controller's blocks have now, in external IDs: the last
	// one it took or sent out.
	const valueRef = useRef< Block[] | undefined >( controlledBlocks );

	// Mapping between external (original) and internal (cloned) client IDs.
	// This allows stable external IDs while using unique internal IDs.
	const idMappingRef = useRef< ClientIdMapping >( {
		externalToInternal: new Map(),
		internalToExternal: new Map(),
	} );

	// Tracks which context selection has already been applied, to avoid
	// duplicate restoration.
	const appliedSelectionRef = useRef< BlockSelectionState | null >( null );
	// Flag to prevent the subscription from re-reporting a selection
	// change that was just restored from context (which would loop).
	const isRestoringSelectionRef = useRef( false );

	// Restores selection from the SelectionContext using the current
	// idMapping.  Called after blocks are (re-)cloned so that the
	// mapping is guaranteed to be fresh.
	const restoreSelection = () => {
		const selection = getSelection();
		if (
			! selection?.selectionStart?.clientId ||
			selection === appliedSelectionRef.current
		) {
			return;
		}

		const startClientId = selection.selectionStart.clientId;

		// Check if this selection belongs to this controller.
		// Inner block controllers (clientId is set) own the block if
		// the external ID appears in their clone mapping.
		// The root controller (no clientId) owns it if the block
		// exists directly in the store.
		const isOurs = clientId
			? idMappingRef.current.externalToInternal.has( startClientId )
			: !! getBlockName( startClientId );

		if ( isOurs ) {
			appliedSelectionRef.current = selection;
			// Inner block controllers need to convert external→internal
			// IDs via the clone mapping; the root controller uses
			// external IDs directly (no mapping needed).
			const convert = ( sel?: BlockSelection ) => {
				if ( ! sel?.clientId || ! clientId ) {
					return sel;
				}
				return {
					...sel,
					clientId:
						idMappingRef.current.externalToInternal.get(
							sel.clientId
						) ?? sel.clientId,
				};
			};
			// Flag prevents the subscription from re-reporting this
			// selection change back to the entity (which would cause
			// an infinite update loop).
			isRestoringSelectionRef.current = true;
			// The check above found the selection start.
			resetSelection(
				convert( selection.selectionStart )!,
				// The store accepts an unset selection end.
				convert( selection.selectionEnd ) as BlockSelection,
				selection.initialPosition
			);
			isRestoringSelectionRef.current = false;
		}
	};

	// Whether a block is inside this inner block controller: one of its own
	// clones, or a block inside a controller nested in it, such as a synced
	// pattern inside Post Content.
	const isInThisController = ( blockClientId: string ) =>
		idMappingRef.current.internalToExternal.has( blockClientId ) ||
		getBlockParents( blockClientId ).includes( clientId as string );

	// Whether the block-editor's current selection sits inside a *different*
	// inner block controller of the same block type.
	//
	// Several controllers can render one entity — two Navigation blocks using
	// the same menu, two Post Content blocks showing the same post. Each keeps
	// private clones of that entity's blocks, but they all map the same
	// external IDs, so each of them recognizes the entity's selection as its
	// own. A controller that finds the selection already sitting in another
	// controller is therefore looking at a selection that belongs to a copy
	// other than itself.
	//
	// The root controller is never one of several instances, and a selection
	// held by the root block list belongs to no controller at all.
	const isSelectionHeldByAnotherController = () => {
		if ( clientId === null ) {
			return false;
		}

		const currentStartClientId = getSelectionStart()?.clientId;
		if (
			! currentStartClientId ||
			isInThisController( currentStartClientId )
		) {
			return false;
		}

		// Outside this controller, another copy is a controller of
		// the same block type, such as a second Navigation block. One of
		// another type, such as a Template Part around Post Title, renders
		// another entity, and the root block list belongs to no controller.
		// The selected block counts as well as its parents: adding a link to
		// a Navigation block can leave that Navigation block selected.
		// Two controllers of one type that render different entities, such
		// as Template Parts on different slugs, count as copies too. Telling
		// them apart would need each controller to record its entity in the
		// store. The block type is the simpler check, and where it is wrong
		// it only skips a restore, leaving the selection where it is.
		const holders = [
			...getBlockParents( currentStartClientId ),
			currentStartClientId,
		];
		const blockName = getBlockName( clientId );
		return (
			! holders.includes( clientId ) &&
			holders.some(
				( holderId ) =>
					areInnerBlocksControlled( holderId ) &&
					getBlockName( holderId ) === blockName
			)
		);
	};

	// Records where the selection was when this controller's blocks had a
	// value, if it was in this controller: right after the edit that sent
	// the value out, or right before an edit that replaced it. A value keeps
	// both, each with the controller it was recorded in, since a redo to it
	// and an undo back to it put the selection in different places, and the
	// two edits can be made in different copies. A selected block that is
	// gone was removed by the edit this controller just sent out, so it was
	// here too. An empty value is not recorded: an entity with no blocks
	// can share one empty array with every other such entity, so a record
	// on it could be found by a controller of another entity, and a
	// selection in a controller with no blocks has nothing to go back to.
	const recordEditSelection = (
		value: Block[] | undefined,
		selection: BlockSelectionState,
		moment: 'before' | 'after'
	) => {
		const startClientId = selection.selectionStart?.clientId;
		if ( ! clientId || ! value?.length || ! startClientId ) {
			return;
		}
		if (
			getBlockName( startClientId ) &&
			! idMappingRef.current.internalToExternal.has( startClientId )
		) {
			return;
		}
		const recorded = editHistory.get( value );
		editHistory.set( value, {
			...( recorded ?? { order: nextRecordedEditOrder++ } ),
			[ moment ]: {
				clientId,
				selection: restoreSelectionIds(
					selection,
					idMappingRef.current
				),
			},
		} );
	};

	// The selection to restore when an undo or a redo gives a controller
	// back a recorded value, with the controller it belongs to: where the
	// undone edit started, or where the redone edit ended. A value that
	// leaves an unrecorded one counts as an undo. That can be wrong for a
	// redo, which then puts the selection where the next edit started: an
	// entity that changes the value it is given, for example to renumber
	// footnotes, or a change from another source, such as real-time
	// collaboration, leaves a value nobody recorded.
	const getRecordedSelection = (
		recorded: RecordedEditSelection,
		previousValue: Block[] | undefined
	) => {
		const previous = previousValue
			? editHistory.get( previousValue )
			: undefined;
		const isRedo = !! previous && recorded.order > previous.order;
		return isRedo
			? ( recorded.after ?? recorded.before )
			: ( recorded.before ?? recorded.after );
	};

	// Restores a selection recorded with an edit this controller made, when
	// an undo or a redo gives it back the value of that edit. The selection
	// goes back to this copy even when the caret has since moved to another
	// copy of the same blocks or to another controller. Returns whether this
	// controller can show the recorded selection.
	const restoreEditSelection = ( selection: BlockSelectionState ) => {
		const { externalToInternal } = idMappingRef.current;
		const startClientId = selection.selectionStart?.clientId;
		if ( ! startClientId || ! externalToInternal.has( startClientId ) ) {
			return false;
		}
		const toInternal = ( sel?: BlockSelection ) =>
			sel?.clientId
				? {
						...sel,
						clientId:
							externalToInternal.get( sel.clientId ) ??
							sel.clientId,
					}
				: sel;
		const currentStartClientId = getSelectionStart()?.clientId;
		const isHeldHere =
			!! currentStartClientId &&
			isInThisController( currentStartClientId );
		// Focus has to follow a selection moved into this controller: the
		// field that has focus gives it up, and a position makes the block
		// the selection moves to take it. A block that cannot be edited
		// cannot take focus either, so the field keeps it rather than
		// leaving focus on the document body. When no field has focus, as
		// after the Undo button in the header was pressed, focus stays
		// where it is.
		const canTakeFocus =
			getBlockEditingMode(
				externalToInternal.get( startClientId ) as string
			) !== 'disabled';
		const isFocusMovedHere =
			! isHeldHere && canTakeFocus && blurFocusedField();
		appliedSelectionRef.current = getSelection() ?? null;
		isRestoringSelectionRef.current = true;
		try {
			resetSelection(
				toInternal( selection.selectionStart )!,
				// The store accepts an unset selection end.
				toInternal( selection.selectionEnd ) as BlockSelection,
				isFocusMovedHere
					? getFocusPosition( selection )
					: selection.initialPosition
			);
		} finally {
			isRestoringSelectionRef.current = false;
		}
		return true;
	};

	// Whether the controlled value has the same structure as the clones
	// already in the store: the same external IDs in the same order, all
	// the way down, with nothing but attribute values changed and no
	// attribute removed. A nested controller owns its own inner blocks, so
	// those are left to it.
	const hasSameStructure = ( blocks: Block[], clones: Block[] ): boolean =>
		blocks.length === clones.length &&
		blocks.every( ( block, index ) => {
			const clone = clones[ index ];
			return (
				idMappingRef.current.internalToExternal.get(
					clone.clientId
				) === block.clientId &&
				areBlockFieldsEqual( block, clone ) &&
				! hasRemovedAttribute( block, clone ) &&
				( areInnerBlocksControlled( clone.clientId ) ||
					hasSameStructure( block.innerBlocks, clone.innerBlocks ) )
			);
		} );

	// Collects, per clone, the attributes whose values differ from the
	// controlled value. Only called once the structures are known to match.
	const collectAttributeChanges = (
		blocks: Block[],
		clones: Block[],
		changes: Record< string, Record< string, unknown > > = {}
	) => {
		blocks.forEach( ( block, index ) => {
			const clone = clones[ index ];
			const changed: Record< string, unknown > = {};
			let hasChanged = false;
			for ( const key of new Set( [
				...Object.keys( block.attributes ),
				...Object.keys( clone.attributes ),
			] ) ) {
				if ( block.attributes[ key ] !== clone.attributes[ key ] ) {
					changed[ key ] = block.attributes[ key ];
					hasChanged = true;
				}
			}
			if ( hasChanged ) {
				changes[ clone.clientId ] = changed;
			}
			if ( ! areInnerBlocksControlled( clone.clientId ) ) {
				collectAttributeChanges(
					block.innerBlocks,
					clone.innerBlocks,
					changes
				);
			}
		} );
		return changes;
	};

	const setControlledBlocks = () => {
		if ( ! controlledBlocks ) {
			return;
		}

		// We don't need to persist this change because we only replace
		// controlled inner blocks when the change was caused by an entity,
		// and so it would already be persisted.
		if ( clientId ) {
			// A value with the same structure as the current clones differs
			// in attributes at most, as when the same entity is typed into
			// through another container. Update the clones in place: the
			// mapping, the mounted components and the selection all stay
			// valid, and nothing is torn down between two keystrokes.
			const clones = getBlocks( clientId );
			if (
				areInnerBlocksControlled( clientId ) &&
				hasSameStructure( controlledBlocks, clones )
			) {
				const changes = collectAttributeChanges(
					controlledBlocks,
					clones
				);
				const changedClientIds = Object.keys( changes );
				if ( changedClientIds.length ) {
					if ( subscribedRef.current ) {
						pendingChangesRef.current.incoming = clones;
					}
					__unstableMarkNextChangeAsNotPersistent( {
						history: 'ignore',
					} );
					updateBlockAttributes( changedClientIds, changes, {
						uniqueByBlock: true,
					} );
					// As after re-cloning, let an undo restore its recorded
					// selection even if it is the one restored last time.
					appliedSelectionRef.current = null;
				}
				return;
			}

			// Batch so that the controlled flag and block replacement
			// are applied atomically — subscribers see a consistent state.
			registry.batch( () => {
				// Clear previous mappings and build new ones during cloning.
				// This ensures the mapping stays in sync with the current blocks.
				idMappingRef.current.externalToInternal.clear();
				idMappingRef.current.internalToExternal.clear();

				const storeBlocks = controlledBlocks.map( ( block ) =>
					cloneBlockWithMapping( block, idMappingRef.current )
				);

				__unstableMarkNextChangeAsNotPersistent( {
					history: 'ignore',
				} );
				setHasControlledInnerBlocks( clientId, true );

				if ( subscribedRef.current ) {
					pendingChangesRef.current.incoming = storeBlocks;
				}
				__unstableMarkNextChangeAsNotPersistent( {
					history: 'ignore',
				} );
				replaceInnerBlocks( clientId, storeBlocks );

				// Invalidate the applied-selection ref so that
				// restoreSelection() at the end of the
				// controlledBlocks effect re-applies with the
				// freshly-built mapping (new internal IDs).
				appliedSelectionRef.current = null;
			} );
		} else {
			if ( subscribedRef.current ) {
				pendingChangesRef.current.incoming = controlledBlocks;
			}
			__unstableMarkNextChangeAsNotPersistent( {
				history: 'ignore',
			} );
			resetBlocks( controlledBlocks );
		}
	};

	// Clean up the changes made by setControlledBlocks() when the component
	// containing useBlockSync() unmounts.
	const unsetControlledBlocks = () => {
		if ( clientId ) {
			__unstableMarkNextChangeAsNotPersistent( {
				history: 'ignore',
			} );
			setHasControlledInnerBlocks( clientId, false );
			__unstableMarkNextChangeAsNotPersistent( {
				history: 'ignore',
			} );
			replaceInnerBlocks( clientId, [] );
		} else {
			__unstableMarkNextChangeAsNotPersistent( {
				history: 'ignore',
			} );
			resetBlocks( [] );
		}
	};

	// Add a subscription to the block-editor registry to detect when changes
	// have been made. This lets us inform the data source of changes. This
	// is an effect so that the subscriber can run synchronously without
	// waiting for React renders for changes.
	const onInputRef = useRef< OnBlockUpdate >( onInput );
	const onChangeRef = useRef< OnBlockUpdate >( onChange );
	useEffect( () => {
		onInputRef.current = onInput;
		onChangeRef.current = onChange;
	}, [ onInput, onChange ] );

	// Determine if blocks need to be reset when they change.
	// Also restores selection from context after blocks are set.
	useEffect( () => {
		const isOutgoing =
			// An unset value is never pending.
			pendingChangesRef.current.outgoing.includes(
				controlledBlocks as Block[]
			);
		const storeMatch = getBlocks( clientId ) === controlledBlocks;
		const previousValue = valueRef.current;
		valueRef.current = controlledBlocks;

		if ( isOutgoing ) {
			// Skip block reset if the value matches expected outbound sync
			// triggered by this component by a preceding change detection.
			// Only skip if the value matches expectation, since a reset should
			// still occur if the value is modified (not equal by reference),
			// to allow that the consumer may apply modifications to reflect
			// back on the editor.
			if (
				pendingChangesRef.current.outgoing[
					pendingChangesRef.current.outgoing.length - 1
				] === controlledBlocks
			) {
				pendingChangesRef.current.outgoing = [];
			}
		} else if ( ! storeMatch ) {
			// Reset changing value in all other cases than the sync described
			// above. Since this can be reached in an update following an out-
			// bound sync, unset the outbound value to avoid considering it in
			// subsequent renders.
			pendingChangesRef.current.outgoing = [];
			setControlledBlocks();

			// An undo or a redo gives an inner block controller back a value
			// one of the controllers sent out or replaced, by reference. The
			// controller that made that edit shows its selection again; any
			// other copy of the same blocks leaves the selection to it. A
			// copy that only mirrors another copy's keystroke a render late
			// gets a value that copy sent, so it never pulls the caret back.
			// A copy that has since left the canvas leaves the selection to
			// the copies that remain. An entity that changes the value it is
			// given, for example to renumber footnotes, gives back a value
			// nobody recorded, which falls back to the entity's selection.
			const recorded =
				clientId && controlledBlocks?.length
					? editHistory.get( controlledBlocks )
					: undefined;
			const recordedSelection = recorded
				? getRecordedSelection( recorded, previousValue )
				: undefined;
			if ( recordedSelection?.clientId === clientId ) {
				if ( restoreEditSelection( recordedSelection.selection ) ) {
					return;
				}
			} else if (
				recordedSelection &&
				areInnerBlocksControlled( recordedSelection.clientId )
			) {
				return;
			}

			// An edit made in another block rendering this same entity
			// arrives here as an external change too, but that one must not
			// move the selection: the caret is in the block being edited,
			// and restoring would drag it — and the canvas — into this copy.
			// See https://github.com/WordPress/gutenberg/issues/79096.
			if ( ! isSelectionHeldByAnotherController() ) {
				// Restore selection from context if it targets our scope.
				// Only done when blocks were reset from an external source
				// (undo/redo, entity navigation) — NOT for outgoing changes,
				// because dispatching resetSelection between keystrokes
				// breaks the isUpdatingSameBlockAttribute chain and creates
				// per-character undo levels.
				restoreSelection();
			}
		}
	}, [ controlledBlocks, clientId ] );

	useEffect( () => {
		const {
			getSelectedBlocksInitialCaretPosition,
			isLastBlockChangePersistent,
			__unstableGetLastBlockChangeHistoryMode,
			__unstableIsLastBlockChangeIgnored,
		} = registry.select( blockEditorStore );

		let blocks = getBlocks( clientId );
		let isPersistent = isLastBlockChangePersistent();
		let blockHistoryMode = __unstableGetLastBlockChangeHistoryMode();
		let previousAreBlocksDifferent = false;
		let prevSelectionStart = getSelectionStart();
		let prevSelectionEnd = getSelectionEnd();

		subscribedRef.current = true;
		const unsubscribe = registry.subscribe( () => {
			// Sometimes, when changing block lists, lingering subscriptions
			// might trigger before they are cleaned up. If the block for which
			// the subscription runs is no longer in the store, this would clear
			// its parent entity's block list. To avoid this, we bail out if
			// the subscription is triggering for a block (`clientId !== null`)
			// and its block name can't be found because it's not on the list.
			// (`getBlockName( clientId ) === null`).
			if ( clientId !== null && getBlockName( clientId ) === null ) {
				return;
			}

			const newIsPersistent = isLastBlockChangePersistent();
			const newBlockHistoryMode =
				__unstableGetLastBlockChangeHistoryMode();
			const newBlocks = getBlocks( clientId );
			const areBlocksDifferent = newBlocks !== blocks;
			blocks = newBlocks;
			if (
				areBlocksDifferent &&
				( pendingChangesRef.current.incoming ||
					__unstableIsLastBlockChangeIgnored() )
			) {
				pendingChangesRef.current.incoming = null;
				isPersistent = newIsPersistent;
				blockHistoryMode = newBlockHistoryMode;
				// A change from outside can move the selection with it,
				// as when a controller re-clones. That is not an edit.
				prevSelectionStart = getSelectionStart();
				prevSelectionEnd = getSelectionEnd();
				return;
			}

			// Since we often dispatch an action to mark the previous action as
			// persistent, we need to make sure that the blocks changed on the
			// previous action before committing the change.
			const didPersistenceChange =
				previousAreBlocksDifferent &&
				! areBlocksDifferent &&
				newIsPersistent &&
				! isPersistent;

			const blocksChanged = areBlocksDifferent || didPersistenceChange;

			// Check if selection changed.
			const oldSelectionStart = prevSelectionStart;
			const oldSelectionEnd = prevSelectionEnd;
			const newSelectionStart = getSelectionStart();
			const newSelectionEnd = getSelectionEnd();
			const selectionChanged =
				newSelectionStart !== prevSelectionStart ||
				newSelectionEnd !== prevSelectionEnd;

			if ( selectionChanged ) {
				prevSelectionStart = newSelectionStart;
				prevSelectionEnd = newSelectionEnd;
			}

			if ( blocksChanged || selectionChanged ) {
				// Batch block and selection updates so the entity
				// receives both changes atomically.
				registry.batch( () => {
					if ( blocksChanged ) {
						isPersistent = newIsPersistent;
						blockHistoryMode = newBlockHistoryMode;

						// For inner block controllers (clientId is set), restore external IDs
						// before passing blocks to the parent.
						const blocksForParent = clientId
							? restoreExternalIds( blocks, idMappingRef.current )
							: blocks;

						// Build selection state for the undo level.
						const selectionInfo = {
							selectionStart: newSelectionStart,
							selectionEnd: newSelectionEnd,
							initialPosition:
								getSelectedBlocksInitialCaretPosition(),
						};
						// Restore external IDs in selection for inner block controllers.
						const selectionForParent = clientId
							? restoreSelectionIds(
									selectionInfo,
									idMappingRef.current
								)
							: selectionInfo;

						pendingChangesRef.current.outgoing.push(
							blocksForParent
						);

						// Record where the selection was before and after
						// this edit, so that an undo or a redo of it takes
						// the selection back to this controller.
						recordEditSelection(
							valueRef.current,
							{
								selectionStart: oldSelectionStart,
								selectionEnd: oldSelectionEnd,
							},
							'before'
						);
						recordEditSelection(
							blocksForParent,
							selectionInfo,
							'after'
						);
						valueRef.current = blocksForParent;

						const updateParent = isPersistent
							? onChangeRef.current
							: onInputRef.current;
						const updateOptions: Parameters< OnBlockUpdate >[ 1 ] =
							{
								selection: selectionForParent,
							};
						if ( blockHistoryMode === 'ignore' ) {
							updateOptions.undoIgnore = true;
						}
						updateParent( blocksForParent, updateOptions );
					}

					if (
						selectionChanged &&
						! blocksChanged &&
						newSelectionStart?.clientId &&
						! isRestoringSelectionRef.current
					) {
						// Report selection via onChangeSelection.
						// Each useBlockSync only reports if the selected block
						// is within its own scope.
						// Inner block controllers own the block if the internal
						// ID appears in their clone mapping.
						// The root controller owns it if the block is not inside
						// any controlled inner block.
						const isOurs = clientId
							? idMappingRef.current.internalToExternal.has(
									newSelectionStart.clientId
								)
							: ! getBlockParents(
									newSelectionStart.clientId
								).some( ( parentId ) =>
									areInnerBlocksControlled( parentId )
								);

						if ( isOurs ) {
							const selectionInfo = {
								selectionStart: newSelectionStart,
								selectionEnd: newSelectionEnd,
								initialPosition:
									getSelectedBlocksInitialCaretPosition(),
							};
							onChangeSelection(
								clientId
									? restoreSelectionIds(
											selectionInfo,
											idMappingRef.current
										)
									: selectionInfo
							);
						}
					}
				} );
			}
			previousAreBlocksDifferent = areBlocksDifferent;
		}, blockEditorStore );

		return () => {
			subscribedRef.current = false;
			unsubscribe();
		};
	}, [ registry, clientId ] );

	useEffect( () => {
		return () => {
			unsetControlledBlocks();
		};
	}, [] );
}
