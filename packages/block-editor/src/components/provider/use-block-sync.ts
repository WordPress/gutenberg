import { useContext, useEffect, useRef } from '@wordpress/element';
import { useRegistry } from '@wordpress/data';
import { cloneBlock } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { store as blockEditorStore } from '../../store';
import { SelectionContext } from './selection-context';
import {
	pickSelectionTarget,
	ROOT_SELECTION_TARGET,
} from './pick-selection-target';
import type { BlockSelection } from '../../store/types';
import type {
	BlockSelectionState,
	ClientIdMapping,
	OnBlockUpdate,
	UseBlockSyncProps,
} from './types';

const noop = () => {};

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
		// A block created in this controller has no clone: its ID is its
		// external ID too. Map it, so that the canvas knows which controller
		// holds it when it is selected.
		if ( externalId === undefined ) {
			mapping.externalToInternal.set( block.clientId, block.clientId );
			mapping.internalToExternal.set( block.clientId, block.clientId );
		}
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
	const { getSelection, onChangeSelection, controllers } =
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
		areInnerBlocksControlled,
		getClientIdsWithDescendants,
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
	// The internal IDs of the clones replaced by the last re-clone, which
	// the mapping still translates. See `setControlledBlocks`.
	const retiredIdsRef = useRef< Set< string > >( new Set() );

	// Tracks which context selection has already been applied, to avoid
	// duplicate restoration.
	const appliedSelectionRef = useRef< BlockSelectionState | null >( null );
	// Flag to prevent the subscription from re-reporting a selection
	// change that was just restored from context (which would loop).
	const isRestoringSelectionRef = useRef( false );

	// Registers this controller's mapping with the canvas while it is
	// mounted. The mapping object is the one cloning fills, so a re-clone
	// is visible without registering again. Declared before the effect
	// that syncs blocks, so that a controller is registered by the time it
	// first restores a selection.
	useEffect( () => {
		if ( ! clientId ) {
			return;
		}
		const mapping = idMappingRef.current;
		controllers.set( clientId, mapping );
		return () => {
			if ( controllers.get( clientId ) === mapping ) {
				controllers.delete( clientId );
			}
		};
	}, [ controllers, clientId ] );

	// The registered controllers in the order their blocks appear on the
	// canvas, so that the answer does not depend on which one mounted first.
	const getControllersInCanvasOrder = () => {
		const order = getClientIdsWithDescendants();
		return [ ...controllers ]
			.map( ( [ id, mapping ] ) => ( {
				clientId: id,
				mapping,
				index: order.indexOf( id ),
			} ) )
			.sort( ( a, b ) => a.index - b.index );
	};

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

		// Several controllers can show the same blocks, such as two
		// Navigation blocks on one menu, and every one of them can show
		// this selection. They all ask the same question of the same canvas,
		// so they get the same answer, and only the one it names acts.
		// See https://github.com/WordPress/gutenberg/issues/79096.
		const target = pickSelectionTarget( {
			recorded: selection,
			current: {
				selectionStart: getSelectionStart(),
				selectionEnd: getSelectionEnd(),
			},
			controllers: getControllersInCanvasOrder(),
			isRootBlock: ( id ) => !! getBlockName( id ),
		} );

		if ( target === ( clientId ?? ROOT_SELECTION_TARGET ) ) {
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
				const { externalToInternal, internalToExternal } =
					idMappingRef.current;
				const replaced = [ ...internalToExternal ].filter(
					( [ internalId ] ) =>
						! retiredIdsRef.current.has( internalId )
				);
				externalToInternal.clear();
				internalToExternal.clear();

				const storeBlocks = controlledBlocks.map( ( block ) =>
					cloneBlockWithMapping( block, idMappingRef.current )
				);

				// Until the next re-clone, the mapping still translates the
				// clones it replaced. The store's selection keeps the ID of
				// the clone it was on until a controller resets it, and the
				// canvas needs to know which controller that clone belonged
				// to, so that every controller picks the same target.
				retiredIdsRef.current = new Set();
				for ( const [ internalId, externalId ] of replaced ) {
					if ( ! internalToExternal.has( internalId ) ) {
						internalToExternal.set( internalId, externalId );
						retiredIdsRef.current.add( internalId );
					}
				}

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
			// because dispatching resetSelection between keystrokes breaks
			// the isUpdatingSameBlockAttribute chain and creates per-
			// character undo levels.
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
