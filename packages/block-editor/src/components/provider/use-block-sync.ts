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
	UseBlockSyncProps,
} from './types';

const noop = () => {};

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
	const { getSelection, onChangeSelection } = useContext( SelectionContext );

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
		areInnerBlocksControlled,
	} = registry.select( blockEditorStore );

	const pendingChangesRef = useRef< {
		incoming: Block[] | null;
		outgoing: Block[][];
	} >( { incoming: null, outgoing: [] } );
	const subscribedRef = useRef( false );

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
	//
	// A selection recorded in an inner block controller names that
	// controller, so when several controllers show the same blocks, only
	// the copy the selection was in restores it, even when the caret has
	// since moved to another copy. A selection that names no controller,
	// or one that is no longer in the editor, goes to any copy that shows
	// its block and doesn't have to take the caret from another copy.
	const restoreSelection = () => {
		const selection = getSelection();
		if (
			! selection?.selectionStart?.clientId ||
			selection === appliedSelectionRef.current
		) {
			return;
		}

		const { controller } = selection;
		const isNamedHere = !! clientId && controller === clientId;
		if ( controller && ! isNamedHere && getBlockName( controller ) ) {
			return;
		}
		if ( ! isNamedHere && isSelectionHeldByAnotherController() ) {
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
			// Focus has to follow a selection moved into this controller
			// from another one: the field that has focus gives it up, and
			// a position makes the block the selection moves to take it.
			// When no field has focus, as after the Undo button in the
			// header was pressed, focus stays where it is.
			const isFocusMovedHere =
				isNamedHere && ! isSelectionHeldHere() && blurFocusedField();
			// Flag prevents the subscription from re-reporting this
			// selection change back to the entity (which would cause
			// an infinite update loop).
			isRestoringSelectionRef.current = true;
			try {
				// The check above found the selection start.
				resetSelection(
					convert( selection.selectionStart )!,
					// The store accepts an unset selection end.
					convert( selection.selectionEnd ) as BlockSelection,
					isFocusMovedHere
						? getFocusPosition( selection )
						: selection.initialPosition
				);
			} finally {
				isRestoringSelectionRef.current = false;
			}
		}
	};

	// Whether the block-editor's current selection is in this controller,
	// including in a controller nested in it.
	const isSelectionHeldHere = () => {
		const currentStartClientId = getSelectionStart()?.clientId;
		return (
			!! currentStartClientId &&
			( idMappingRef.current.internalToExternal.has(
				currentStartClientId
			) ||
				( !! clientId &&
					getBlockParents( currentStartClientId ).includes(
						clientId
					) ) )
		);
	};

	// The selection as the controlling entity records it: in external IDs,
	// naming this controller when the selection is in it.
	const toEntitySelection = (
		selectionInfo: BlockSelectionState
	): BlockSelectionState => {
		if ( ! clientId ) {
			return selectionInfo;
		}
		const startClientId = selectionInfo.selectionStart?.clientId;
		const entitySelection = restoreSelectionIds(
			selectionInfo,
			idMappingRef.current
		);
		return startClientId &&
			idMappingRef.current.internalToExternal.has( startClientId )
			? { ...entitySelection, controller: clientId }
			: entitySelection;
	};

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
		if ( ! currentStartClientId ) {
			return false;
		}

		// One of our own clones, so the selection is already where it
		// belongs and there is no need to walk the tree for it.
		if (
			idMappingRef.current.internalToExternal.has( currentStartClientId )
		) {
			return false;
		}

		// A selection anywhere inside this controller is in this copy, even
		// one inside a controller nested in it, such as a synced pattern
		// inside Post Content. Outside it, another copy is a controller of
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

			// Restore selection from context if it targets our scope.
			// Only done when blocks were reset from an external source
			// (undo/redo, entity navigation) — NOT for outgoing changes,
			// because dispatching resetSelection between keystrokes
			// breaks the isUpdatingSameBlockAttribute chain and creates
			// per-character undo levels. An edit made in another block
			// rendering this same entity arrives here as an external change
			// too, and restoreSelection leaves the caret in that block.
			// See https://github.com/WordPress/gutenberg/issues/79096.
			restoreSelection();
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
			const newSelectionStart = getSelectionStart();
			const newSelectionEnd = getSelectionEnd();
			const selectionChanged =
				newSelectionStart !== prevSelectionStart ||
				newSelectionEnd !== prevSelectionEnd;

			const oldSelectionStart = prevSelectionStart;
			const oldSelectionEnd = prevSelectionEnd;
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
						const selectionForParent =
							toEntitySelection( selectionInfo );

						pendingChangesRef.current.outgoing.push(
							blocksForParent
						);

						const updateParent = isPersistent
							? onChangeRef.current
							: onInputRef.current;
						const updateOptions: Parameters< OnBlockUpdate >[ 1 ] =
							{
								selection: selectionForParent,
							};
						// Where the selection was before this change, so that
						// an undo of it can put the selection back there. Only
						// a selection in this block list, as one elsewhere was
						// recorded by the block list that had it.
						const isOldSelectionOurs = clientId
							? !! oldSelectionStart?.clientId &&
								idMappingRef.current.internalToExternal.has(
									oldSelectionStart.clientId
								)
							: !! oldSelectionStart?.clientId &&
								! getBlockParents(
									oldSelectionStart.clientId
								).some( ( parentId ) =>
									areInnerBlocksControlled( parentId )
								);
						if ( isOldSelectionOurs ) {
							updateOptions.selectionBefore = toEntitySelection( {
								selectionStart: oldSelectionStart,
								selectionEnd: oldSelectionEnd,
							} );
						}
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
								toEntitySelection( selectionInfo )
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
