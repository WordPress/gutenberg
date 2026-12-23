import fastDeepEqual from 'fast-deep-equal/es6/index.js';
import { pipe } from '@wordpress/compose';
import { combineReducers, select } from '@wordpress/data';
import deprecated from '@wordpress/deprecated';
import { isShallowEqual } from '@wordpress/is-shallow-equal';
import {
	store as blocksStore,
	privateApis as blocksPrivateApis,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { PREFERENCES_DEFAULTS, SETTINGS_DEFAULTS } from './defaults';
import { insertAt, moveTo } from './array';
import { sectionRootClientIdKey, isIsolatedEditorKey } from './private-keys';
import { unlock } from '../lock-unlock';
import { normalizeAttributeTypes } from '../utils/attribute-types';
import type {
	Action,
	BlockAttributes,
	HistoryMode,
	Reducer,
	RemoveBlocksAction,
	BlockEditingMode,
	BlockListSettings,
	BlockSelection,
	BlocksState,
	BlockTreeNode,
	BlockWithoutAttributes,
	InitialPosition,
	Settings,
	State,
	TraversedBlock,
	TreeBlock,
	UpdateBlockAttributesAction,
} from './types';

const { isContentBlock } = unlock( blocksPrivateApis );

const identity = < T >( x: T ) => x;

/**
 * Given an array of blocks, returns an object where each key is a nesting
 * context, the value of which is an array of block client IDs existing within
 * that nesting context.
 *
 * @param blocks       Blocks to map.
 * @param rootClientId Assumed root client ID.
 *
 * @return Block order map object.
 */
function mapBlockOrder( blocks: Block[], rootClientId = '' ) {
	const result = new Map< string, string[] >();
	const current: string[] = [];
	result.set( rootClientId, current );
	blocks.forEach( ( block ) => {
		const { clientId, innerBlocks } = block;
		current.push( clientId );
		mapBlockOrder( innerBlocks, clientId ).forEach(
			( order, subClientId ) => {
				result.set( subClientId, order );
			}
		);
	} );
	return result;
}

/**
 * Given an array of blocks, returns an object where each key contains
 * the clientId of the block and the value is the parent of the block.
 *
 * @param blocks       Blocks to map.
 * @param rootClientId Assumed root client ID.
 *
 * @return Block order map object.
 */
function mapBlockParents( blocks: Block[], rootClientId = '' ) {
	const result: Array< [ string, string ] > = [];
	const stack: Array< [ string, Block[] ] > = [ [ rootClientId, blocks ] ];
	while ( stack.length ) {
		const [ parent, currentBlocks ] = stack.shift()!;
		currentBlocks.forEach( ( { innerBlocks, ...block } ) => {
			result.push( [ block.clientId, parent ] );
			if ( innerBlocks?.length ) {
				stack.push( [ block.clientId, innerBlocks ] );
			}
		} );
	}
	return result;
}

/**
 * Helper method to iterate through all blocks, recursing into inner blocks,
 * applying a transformation function to each one.
 * Returns a flattened object with the transformed blocks.
 *
 * @param blocks    Blocks to flatten.
 * @param transform Transforming function to be applied to each block.
 *
 * @return Flattened object.
 */
function flattenBlocks< T >(
	blocks: Block[],
	transform = identity as ( block: Omit< Block, 'innerBlocks' > ) => T
) {
	const result: Array< [ string, T ] > = [];

	const stack = [ ...blocks ];
	while ( stack.length ) {
		const { innerBlocks, ...block } = stack.shift()!;
		stack.push( ...innerBlocks );
		result.push( [ block.clientId, transform( block ) ] );
	}

	return result;
}

function getFlattenedClientIds( blocks: Block[] ) {
	const result: Record< string, boolean > = {};
	const stack = [ ...blocks ];
	while ( stack.length ) {
		const { innerBlocks, ...block } = stack.shift()!;
		stack.push( ...innerBlocks );
		result[ block.clientId ] = true;
	}

	return result;
}

/**
 * Given an array of blocks, returns an object containing all blocks, without
 * attributes, recursing into inner blocks. Keys correspond to the block client
 * ID, the value of which is the attributes object.
 *
 * @param blocks Blocks to flatten.
 *
 * @return Flattened block attributes object.
 */
function getFlattenedBlocksWithoutAttributes( blocks: Block[] ) {
	return flattenBlocks( blocks, ( block ): BlockWithoutAttributes => {
		const { attributes, ...restBlock } = block;
		return restBlock;
	} );
}

/**
 * Given an array of blocks, returns an object containing all block attributes,
 * recursing into inner blocks. Keys correspond to the block client ID, the
 * value of which is the attributes object.
 *
 * @param blocks Blocks to flatten.
 *
 * @return Flattened block attributes object.
 */
function getFlattenedBlockAttributes( blocks: Block[] ) {
	return flattenBlocks( blocks, ( block ) => block.attributes );
}

/**
 * Returns true if the two object arguments have the same keys, or false
 * otherwise.
 *
 * @param a First object.
 * @param b Second object.
 *
 * @return Whether the two objects have the same keys.
 */
export function hasSameKeys( a: object, b: object ) {
	return fastDeepEqual( Object.keys( a ), Object.keys( b ) );
}

/**
 * Returns true if, given the currently dispatching action and the previously
 * dispatched action, the two actions are updating the same block attribute, or
 * false otherwise.
 *
 * @param action     Currently dispatching action.
 * @param lastAction Previously dispatched action.
 *
 * @return Whether actions are updating the same block attribute.
 */
export function isUpdatingSameBlockAttribute(
	action: Action,
	lastAction: Action | undefined
) {
	return (
		action.type === 'UPDATE_BLOCK_ATTRIBUTES' &&
		lastAction !== undefined &&
		lastAction.type === 'UPDATE_BLOCK_ATTRIBUTES' &&
		fastDeepEqual( action.clientIds, lastAction.clientIds ) &&
		hasSameKeys( action.attributes, lastAction.attributes )
	);
}

/**
 * Returns the attributes an `UPDATE_BLOCK_ATTRIBUTES` action sets, keyed by
 * client ID. Blocks that aren't in state, or get no attributes, are left out.
 *
 * @param attributes Block attributes state.
 * @param action     The `UPDATE_BLOCK_ATTRIBUTES` action.
 *
 * @return Attributes to set, keyed by client ID.
 */
function getAttributeUpdates(
	attributes: BlocksState[ 'attributes' ],
	action: UpdateBlockAttributesAction
) {
	const updates = new Map< string, BlockAttributes >();
	for ( const clientId of action.clientIds ) {
		if ( ! attributes.has( clientId ) ) {
			continue;
		}

		const blockAttributes = action.options?.uniqueByBlock
			? ( action.attributes[ clientId ] as BlockAttributes | undefined )
			: action.attributes;
		if ( ! blockAttributes ) {
			continue;
		}

		updates.set( clientId, blockAttributes );
	}
	return updates;
}

/**
 * Returns true if the blocks that the last action updated are unchanged
 * between the two states, or false otherwise. Only attribute updates are
 * considered.
 *
 * @param state      Previous state.
 * @param nextState  Next state.
 * @param lastAction Previously dispatched action.
 *
 * @return Whether the blocks the last action updated are unchanged.
 */
function areLastUpdatedBlocksUnchanged(
	state: BlocksState | undefined,
	nextState: BlocksState,
	lastAction: Action | undefined
) {
	return (
		lastAction?.type === 'UPDATE_BLOCK_ATTRIBUTES' &&
		lastAction.clientIds.every(
			( clientId ) =>
				nextState.byClientId.get( clientId ) ===
					state?.byClientId.get( clientId ) &&
				nextState.attributes.get( clientId ) ===
					state?.attributes.get( clientId )
		)
	);
}

function updateBlockTreeForBlocks( state: BlocksState, blocks: Block[] ) {
	const treeToUpdate = state.tree;
	const stack = [ ...blocks ];
	while ( stack.length ) {
		const block = stack.shift()!;
		stack.push( ...block.innerBlocks );
		// A block already has the shape of a tree node, so it becomes the
		// node. Tree nodes are never mutated, only replaced.
		treeToUpdate.set( block.clientId, block as TreeBlock );
	}
}

function updateParentInnerBlocksInTree(
	state: BlocksState,
	updatedClientIds: Iterable< string >,
	updateChildrenOfUpdatedClientIds = false
) {
	const treeToUpdate = state.tree;
	const uncontrolledParents = new Set< string >( [] );
	const controlledParents = new Set< string >();
	for ( const clientId of updatedClientIds ) {
		let current = updateChildrenOfUpdatedClientIds
			? clientId
			: state.parents.get( clientId )!;
		do {
			if ( state.controlledInnerBlocks.has( current ) ) {
				// Should stop on controlled blocks.
				// If we reach a controlled parent, break out of the loop.
				controlledParents.add( current );
				break;
			} else {
				// Else continue traversing up through parents.
				uncontrolledParents.add( current );
				current = state.parents.get( current )!;
			}
		} while ( current !== undefined );
	}

	// To make sure the order of assignments doesn't matter,
	// we first create empty objects and mutates the inner blocks later.
	for ( const clientId of uncontrolledParents ) {
		treeToUpdate.set( clientId, {
			...treeToUpdate.get( clientId ),
		} as BlockTreeNode );
	}
	for ( const clientId of uncontrolledParents ) {
		treeToUpdate.get( clientId )!.innerBlocks = (
			state.order.get( clientId ) || []
		).map(
			( subClientId ) => treeToUpdate.get( subClientId ) as TreeBlock
		);
	}

	// Controlled parent blocks, need a dedicated key for their inner blocks
	// to be used when doing getBlocks( controlledBlockClientId ).
	for ( const clientId of controlledParents ) {
		treeToUpdate.set( 'controlled||' + clientId, {
			innerBlocks: ( state.order.get( clientId ) || [] ).map(
				( subClientId ) => treeToUpdate.get( subClientId ) as TreeBlock
			),
		} );
	}
}

/**
 * Higher-order reducer intended to compute full block objects key for each block in the post.
 * This is a denormalization to optimize the performance of the getBlock selectors and avoid
 * recomputing the block objects and avoid heavy memoization.
 *
 * @param reducer Original reducer function.
 *
 * @return Enhanced reducer function.
 */
const withBlockTree =
	( reducer: Reducer< BlocksState > ) =>
	( state: BlocksState = {} as BlocksState, action: Action ) => {
		const newState = reducer( state, action );

		if ( newState === state ) {
			return state;
		}

		newState.tree = state.tree ? state.tree : new Map();
		switch ( action.type ) {
			case 'RECEIVE_BLOCKS':
			case 'INSERT_BLOCKS': {
				newState.tree = new Map( newState.tree );
				updateBlockTreeForBlocks( newState, action.blocks );
				updateParentInnerBlocksInTree(
					newState,
					action.rootClientId ? [ action.rootClientId ] : [ '' ],
					true
				);
				break;
			}
			case 'UPDATE_BLOCK':
				newState.tree = new Map( newState.tree );
				newState.tree.set( action.clientId, {
					...newState.tree.get( action.clientId ),
					...newState.byClientId.get( action.clientId ),
					attributes: newState.attributes.get( action.clientId ),
				} as TreeBlock );
				updateParentInnerBlocksInTree(
					newState,
					[ action.clientId ],
					false
				);
				break;
			case 'UPDATE_BLOCK_ATTRIBUTES': {
				const updates = getAttributeUpdates(
					newState.attributes,
					action
				);
				newState.tree = new Map( newState.tree );
				for ( const clientId of updates.keys() ) {
					newState.tree.set( clientId, {
						...newState.tree.get( clientId ),
						attributes: newState.attributes.get( clientId ),
					} as TreeBlock );
				}
				updateParentInnerBlocksInTree(
					newState,
					updates.keys(),
					false
				);
				break;
			}
			case 'REPLACE_BLOCKS_AUGMENTED_WITH_CHILDREN': {
				const inserterClientIds = getFlattenedClientIds(
					action.blocks
				);
				newState.tree = new Map( newState.tree );
				action.replacedClientIds.forEach( ( clientId ) => {
					newState.tree.delete( clientId );
					// Controlled inner blocks are only removed
					// if the block doesn't move to another position
					// otherwise their content will be lost.
					if ( ! inserterClientIds[ clientId ] ) {
						newState.tree.delete( 'controlled||' + clientId );
					}
				} );

				updateBlockTreeForBlocks( newState, action.blocks );
				updateParentInnerBlocksInTree(
					newState,
					action.blocks.map( ( b ) => b.clientId ),
					false
				);

				// If there are no replaced blocks, it means we're removing blocks so we need to update their parent.
				const parentsOfRemovedBlocks = [];
				for ( const clientId of action.clientIds ) {
					const parentId = state.parents.get( clientId );
					if (
						parentId !== undefined &&
						( parentId === '' ||
							newState.byClientId.get( parentId ) )
					) {
						parentsOfRemovedBlocks.push( parentId );
					}
				}
				updateParentInnerBlocksInTree(
					newState,
					parentsOfRemovedBlocks,
					true
				);
				break;
			}
			case 'REMOVE_BLOCKS_AUGMENTED_WITH_CHILDREN':
				const parentsOfRemovedBlocks = [];
				for ( const clientId of action.clientIds ) {
					const parentId = state.parents.get( clientId );
					if (
						parentId !== undefined &&
						( parentId === '' ||
							newState.byClientId.get( parentId ) )
					) {
						parentsOfRemovedBlocks.push( parentId );
					}
				}
				newState.tree = new Map( newState.tree );
				action.removedClientIds.forEach( ( clientId ) => {
					newState.tree.delete( clientId );
					newState.tree.delete( 'controlled||' + clientId );
				} );
				updateParentInnerBlocksInTree(
					newState,
					parentsOfRemovedBlocks,
					true
				);
				break;
			case 'MOVE_BLOCKS_TO_POSITION': {
				const updatedBlockUids = [];
				if ( action.fromRootClientId ) {
					updatedBlockUids.push( action.fromRootClientId );
				} else {
					updatedBlockUids.push( '' );
				}
				if ( action.toRootClientId ) {
					updatedBlockUids.push( action.toRootClientId );
				}
				newState.tree = new Map( newState.tree );
				updateParentInnerBlocksInTree(
					newState,
					updatedBlockUids,
					true
				);
				break;
			}
			case 'MOVE_BLOCKS_UP':
			case 'MOVE_BLOCKS_DOWN': {
				const updatedBlockUids = [
					action.rootClientId ? action.rootClientId : '',
				];
				newState.tree = new Map( newState.tree );
				updateParentInnerBlocksInTree(
					newState,
					updatedBlockUids,
					true
				);
				break;
			}
		}

		return newState;
	};

/**
 * Higher-order reducer intended to augment the blocks reducer, assigning an
 * `isPersistentChange` property value corresponding to whether a change in
 * state can be considered as persistent. All changes are considered persistent
 * except when updating the same block attribute as in the previous action.
 *
 * @param reducer Original reducer function.
 *
 * @return Enhanced reducer function.
 */
function withPersistentBlockChange( reducer: Reducer< BlocksState > ) {
	let lastAction: Action | undefined;
	let nextHistoryMode: HistoryMode | undefined;

	return ( state: BlocksState | undefined, action: Action ) => {
		const nextState = reducer( state, action );

		const pendingHistoryMode = nextHistoryMode;
		nextHistoryMode =
			action.type === 'MARK_NEXT_CHANGE_AS_NOT_PERSISTENT'
				? ( action.history ?? 'merge' )
				: undefined;

		const isExplicitPersistentChange =
			action.type === 'MARK_LAST_CHANGE_AS_PERSISTENT' ||
			pendingHistoryMode;

		// Defer to previous state value (or default) unless changing or
		// explicitly marking as persistent.
		if ( state === nextState && ! isExplicitPersistentChange ) {
			if ( state.isPersistentChange !== undefined ) {
				return state;
			}
			return { ...nextState, isPersistentChange: true };
		}

		const isPersistentChange = isExplicitPersistentChange
			? ! pendingHistoryMode
			: ! isUpdatingSameBlockAttribute( action, lastAction );

		// In comparing against the previous action, consider only those which
		// would have qualified as one which would have been ignored or not
		// have resulted in a changed state.
		//
		// A change that history ignores and that leaves the blocks of the
		// previous action untouched is invisible to the undo stack, so it
		// must not split a typing run into separate undo levels either.
		// Another copy of the same entity updating its own clones while the
		// entity is typed into elsewhere is such a change. One that does
		// change those blocks, like an undo resetting them or updating them
		// in place, still starts a new level.
		if (
			pendingHistoryMode !== 'ignore' ||
			! areLastUpdatedBlocksUnchanged( state, nextState, lastAction )
		) {
			lastAction = action;
		}

		if ( pendingHistoryMode === 'ignore' ) {
			return {
				...nextState,
				isPersistentChange,
				lastBlockChangeHistoryMode: 'ignore',
			};
		}

		const { lastBlockChangeHistoryMode, ...blockChange } = nextState;

		return { ...blockChange, isPersistentChange };
	};
}

/**
 * Higher-order reducer intended to augment the blocks reducer, assigning an
 * `isIgnoredChange` property value corresponding to whether a change in state
 * can be considered as ignored. A change is considered ignored when the result
 * of an action not incurred by direct user interaction.
 *
 * @param reducer Original reducer function.
 *
 * @return Enhanced reducer function.
 */
function withIgnoredBlockChange( reducer: Reducer< BlocksState > ) {
	/**
	 * Set of action types for which a blocks state change should be ignored.
	 */
	const IGNORED_ACTION_TYPES = new Set( [ 'RECEIVE_BLOCKS' ] );

	return ( state: BlocksState | undefined, action: Action ) => {
		const nextState = reducer( state, action );

		if ( nextState !== state ) {
			nextState.isIgnoredChange = IGNORED_ACTION_TYPES.has( action.type );
		}

		return nextState;
	};
}

/**
 * Higher-order reducer targeting the combined blocks reducer, augmenting
 * block client IDs in remove action to include cascade of inner blocks.
 *
 * @param reducer Original reducer function.
 *
 * @return Enhanced reducer function.
 */
const withInnerBlocksRemoveCascade =
	( reducer: Reducer< BlocksState > ) =>
	( state: BlocksState | undefined, action: Action ) => {
		// Gets all children which need to be removed.
		const getAllChildren = ( clientIds: string[] ) => {
			let result = clientIds;
			for ( let i = 0; i < result.length; i++ ) {
				if (
					! state!.order.get( result[ i ] ) ||
					( ( action as RemoveBlocksAction )
						.keepControlledInnerBlocks &&
						( action as RemoveBlocksAction )
							.keepControlledInnerBlocks![ result[ i ] ] )
				) {
					continue;
				}

				if ( result === clientIds ) {
					result = [ ...result ];
				}

				result.push( ...state!.order.get( result[ i ] )! );
			}
			return result;
		};

		if ( state ) {
			switch ( action.type ) {
				case 'REMOVE_BLOCKS':
					action = {
						...action,
						type: 'REMOVE_BLOCKS_AUGMENTED_WITH_CHILDREN',
						removedClientIds: getAllChildren( action.clientIds ),
					};
					break;
				case 'REPLACE_BLOCKS':
					action = {
						...action,
						type: 'REPLACE_BLOCKS_AUGMENTED_WITH_CHILDREN',
						replacedClientIds: getAllChildren( action.clientIds ),
					};
					break;
			}
		}

		return reducer( state, action );
	};

/**
 * Returns `oldMap` when `newMap` holds the same values for the same keys.
 *
 * @param oldMap Previous map.
 * @param newMap New map.
 *
 * @return The map to keep.
 */
function keepMapIfSame< K, V >( oldMap: Map< K, V >, newMap: Map< K, V > ) {
	if ( oldMap.size !== newMap.size ) {
		return newMap;
	}
	for ( const [ key, value ] of newMap ) {
		if ( oldMap.get( key ) !== value ) {
			return newMap;
		}
	}
	return oldMap;
}

/**
 * After a reset, keeps the previous entries of blocks that the reset handed
 * back unchanged. Undo and redo hand back the previous tree nodes themselves,
 * so a block is unchanged when its node is the same object.
 *
 * @param state    Previous blocks state.
 * @param newState Blocks state rebuilt from the reset blocks.
 *
 * @return The blocks state to keep.
 */
function keepUnchangedBlocks( state: BlocksState, newState: BlocksState ) {
	for ( const [ clientId, node ] of newState.tree ) {
		if (
			node === state.tree.get( clientId ) &&
			state.byClientId.has( clientId )
		) {
			newState.byClientId.set(
				clientId,
				state.byClientId.get( clientId )!
			);
		}
	}
	for ( const [ clientId, order ] of newState.order ) {
		const oldOrder = state.order.get( clientId );
		if ( oldOrder && isShallowEqual( oldOrder, order ) ) {
			newState.order.set( clientId, oldOrder );
		}
	}
	newState.byClientId = keepMapIfSame(
		state.byClientId,
		newState.byClientId
	);
	newState.attributes = keepMapIfSame(
		state.attributes,
		newState.attributes
	);
	newState.order = keepMapIfSame( state.order, newState.order );
	newState.parents = keepMapIfSame( state.parents, newState.parents );
	return newState;
}

/**
 * Higher-order reducer which targets the combined blocks reducer and handles
 * the `RESET_BLOCKS` action. When dispatched, this action will replace all
 * blocks that exist in the post, leaving blocks that exist only in state (e.g.
 * reusable blocks and blocks controlled by inner blocks controllers) alone.
 *
 * @param reducer Original reducer function.
 *
 * @return Enhanced reducer function.
 */
const withBlockReset =
	( reducer: Reducer< BlocksState > ) =>
	( state: BlocksState | undefined, action: Action ) => {
		if ( action.type === 'RESET_BLOCKS' ) {
			/**
			 * Preserve controlled inner block flags across RESET_BLOCKS.
			 * If there are old and new blocks that:
			 * - have the same `clientId`
			 * - have the `controlledInnerBlocks` flag
			 * then we preserve the `controlledInnerBlocks` flag and the controlled sub-trees.
			 * The controller owns the inner blocks, so any inner blocks the action
			 * gives such a block are replaced.
			 * Nested controllers (e.g., `post-content`, patterns) don't lose their
			 * controlled status and don't unnecessarily re-clone blocks.
			 */
			const newState = reducer( undefined, {
				type: 'INSERT_BLOCKS',
				rootClientId: '',
				blocks: action.blocks,
			} );

			const preservedControlledInnerBlocks =
				state?.controlledInnerBlocks ?? new Set();

			// Preserve controlled inner blocks data from the old state.
			// The maps above are rebuilt solely from action.blocks, but
			// controlled inner blocks live under cloned IDs that aren't
			// present in action.blocks. Re-inject them so the state
			// remains consistent with the preserved flags.
			if ( state?.order ) {
				for ( const clientId of preservedControlledInnerBlocks ) {
					// Only preserve if the parent block still exists.
					if ( ! newState.byClientId.has( clientId ) ) {
						continue;
					}
					newState.controlledInnerBlocks.add( clientId );
					// The controller owns its inner blocks, even when it has
					// none, so they replace any the action gives it.
					const oldOrder = state.order.get( clientId ) ?? [];
					newState.order.set( clientId, oldOrder );
					const preserveBlock = (
						blockId: string,
						parentId: string
					) => {
						const blockData = state!.byClientId.get( blockId );
						if ( ! blockData ) {
							return;
						}
						newState.byClientId.set( blockId, blockData );
						newState.attributes.set(
							blockId,
							state!.attributes.get( blockId )!
						);
						newState.parents.set( blockId, parentId );
						const childOrder = state!.order.get( blockId ) || [];
						newState.order.set( blockId, childOrder );
						childOrder.forEach( ( childId ) =>
							preserveBlock( childId, blockId )
						);
					};
					oldOrder.forEach( ( id ) => preserveBlock( id, clientId ) );
				}
			}

			// Fix tree entries for controlled blocks. updateBlockTreeForBlocks
			// built tree entries using action.blocks' inner block structure
			// (entity-level IDs), but we need them to reference the preserved
			// cloned inner blocks instead. The entries are the blocks from the
			// action, so they are replaced, and their ancestors after them.
			// Controlled inner blocks live only under the `controlled||` key,
			// so the controller's own entry has none, as it does outside a
			// reset.
			const fixedClientIds: string[] = [];
			for ( const clientId of newState.controlledInnerBlocks ) {
				const controlledOrder = newState.order.get( clientId )!;
				const innerBlocks = controlledOrder.map(
					( id ) => state!.tree.get( id ) as TreeBlock
				);
				const existingEntry = newState.tree.get( clientId );
				if ( existingEntry ) {
					newState.tree.set( clientId, {
						...existingEntry,
						innerBlocks: [],
					} );
					fixedClientIds.push( clientId );
				}
				newState.tree.set( 'controlled||' + clientId, { innerBlocks } );
				const preserveTreeEntry = ( blockId: string ) => {
					const treeEntry = state!.tree.get( blockId );
					if ( ! treeEntry ) {
						return;
					}
					newState.tree.set( blockId, treeEntry );
					const childOrder = newState.order.get( blockId ) || [];
					childOrder.forEach( preserveTreeEntry );
				};
				controlledOrder.forEach( preserveTreeEntry );
			}
			updateParentInnerBlocksInTree( newState, fixedClientIds, false );

			// Preserve block editing modes for blocks that are not removed.
			const preservedBlockEditingModes =
				state?.blockEditingModes ?? new Map();
			for ( const [ clientId, mode ] of preservedBlockEditingModes ) {
				if ( ! newState.tree.has( clientId ) ) {
					continue;
				}
				newState.blockEditingModes.set( clientId, mode );
			}

			return state ? keepUnchangedBlocks( state, newState ) : newState;
		}

		return reducer( state, action );
	};

/**
 * Higher-order reducer which targets the combined blocks reducer and handles
 * the `REPLACE_INNER_BLOCKS` action. When dispatched, this action the state
 * should become equivalent to the execution of a `REMOVE_BLOCKS` action
 * containing all the child's of the root block followed by the execution of
 * `INSERT_BLOCKS` with the new blocks.
 *
 * @param reducer Original reducer function.
 *
 * @return Enhanced reducer function.
 */
const withReplaceInnerBlocks =
	( reducer: Reducer< BlocksState > ) =>
	( state: BlocksState, action: Action ) => {
		if ( action.type !== 'REPLACE_INNER_BLOCKS' ) {
			return reducer( state, action );
		}

		// Finds every nested inner block controller. We must check the action blocks
		// and not just the block parent state because some inner block controllers
		// should be deleted if specified, whereas others should not be deleted. If
		// a controlled should not be deleted, then we need to avoid deleting its
		// inner blocks from the block state because its inner blocks will not be
		// attached to the block in the action.
		const nestedControllers: Record< string, boolean > = {};
		if ( state.controlledInnerBlocks.size ) {
			const stack = [ ...action.blocks ];
			while ( stack.length ) {
				const { innerBlocks, ...block } = stack.shift()!;
				stack.push( ...innerBlocks );
				if ( state.controlledInnerBlocks.has( block.clientId ) ) {
					nestedControllers[ block.clientId ] = true;
				}
			}
		}

		// The `keepControlledInnerBlocks` prop will keep the inner blocks of the
		// marked block in the block state so that they can be reattached to the
		// marked block when we re-insert everything a few lines below.
		let stateAfterBlocksRemoval = state;
		if ( state.order.get( action.rootClientId ) ) {
			stateAfterBlocksRemoval = reducer( stateAfterBlocksRemoval, {
				type: 'REMOVE_BLOCKS',
				keepControlledInnerBlocks: nestedControllers,
				clientIds: state.order.get( action.rootClientId )!,
			} );
		}
		let stateAfterInsert = stateAfterBlocksRemoval;
		if ( action.blocks.length ) {
			stateAfterInsert = reducer( stateAfterInsert, {
				...action,
				type: 'INSERT_BLOCKS',
				index: 0,
			} );

			// We need to re-attach the controlled inner blocks to the blocks tree and
			// preserve their block order. Otherwise, an inner block controller's blocks
			// will be deleted entirely from its entity.
			const stateAfterInsertOrder = new Map( stateAfterInsert.order );
			Object.keys( nestedControllers ).forEach( ( key ) => {
				if ( state.order.get( key ) ) {
					stateAfterInsertOrder.set( key, state.order.get( key )! );
				}
			} );
			stateAfterInsert.order = stateAfterInsertOrder;
			stateAfterInsert.tree = new Map( stateAfterInsert.tree );
			Object.keys( nestedControllers ).forEach( ( _key ) => {
				const key = `controlled||${ _key }`;
				if ( state.tree.has( key ) ) {
					stateAfterInsert.tree.set( key, state.tree.get( key )! );
				}
			} );
		}
		return stateAfterInsert;
	};

/**
 * Higher-order reducer which removes blocks from state when switching parent block controlled state.
 *
 * @param reducer Original reducer function.
 *
 * @return Enhanced reducer function.
 */
const withResetControlledBlocks =
	( reducer: Reducer< BlocksState > ) =>
	( state: BlocksState, action: Action ) => {
		if ( action.type === 'SET_HAS_CONTROLLED_INNER_BLOCKS' ) {
			// When switching a block from controlled to uncontrolled or inverse,
			// we need to remove its content first — but only if there are inner
			// blocks to remove. Skipping the no-op dispatch is important because
			// REPLACE_INNER_BLOCKS creates new state references even when empty,
			// which propagates tree changes up to the root and triggers false-
			// positive change detection in parent subscriptions.
			const innerBlockOrder = state.order.get( action.clientId );
			if ( innerBlockOrder?.length ) {
				const tempState = reducer( state, {
					type: 'REPLACE_INNER_BLOCKS',
					rootClientId: action.clientId,
					blocks: [],
				} );
				return reducer( tempState, action );
			}
			return reducer( state, action );
		}

		return reducer( state, action );
	};

/**
 * Converts the attributes an `UPDATE_BLOCK_ATTRIBUTES` action sets to the
 * types the blocks' schemas store, as `createBlock` does. Returns the action
 * itself when nothing needs converting, which is the case when typing.
 *
 * @param byClientId Blocks by client ID, to look up block names.
 * @param action     The `UPDATE_BLOCK_ATTRIBUTES` action.
 * @return The action, with converted attributes.
 */
function normalizeAttributeUpdates(
	byClientId: BlocksState[ 'byClientId' ],
	action: UpdateBlockAttributesAction
): UpdateBlockAttributesAction {
	const getName = ( clientId: string ) => byClientId.get( clientId )?.name;

	if ( action.options?.uniqueByBlock ) {
		const attributesByClientId = action.attributes as Record<
			string,
			BlockAttributes | undefined
		>;
		let attributes: Record< string, BlockAttributes > | undefined;
		for ( const [ clientId, blockAttributes ] of Object.entries(
			attributesByClientId
		) ) {
			if ( ! blockAttributes ) {
				continue;
			}
			const normalized = normalizeAttributeTypes(
				getName( clientId ),
				blockAttributes
			);
			if ( normalized !== blockAttributes ) {
				attributes ??= {
					...( attributesByClientId as Record<
						string,
						BlockAttributes
					> ),
				};
				attributes[ clientId ] = normalized;
			}
		}
		return attributes
			? { ...action, attributes, options: { uniqueByBlock: true } }
			: action;
	}

	// The same attributes go to every block, so they're converted once per
	// block type. Blocks of different types may need them converted
	// differently, and then each block gets its own.
	const sharedAttributes = action.attributes as BlockAttributes;
	const byName = new Map< string | undefined, BlockAttributes >();
	for ( const clientId of action.clientIds ) {
		const name = getName( clientId );
		if ( ! byName.has( name ) ) {
			byName.set(
				name,
				normalizeAttributeTypes( name, sharedAttributes )
			);
		}
	}
	const results = new Set( byName.values() );
	if ( results.size <= 1 ) {
		const [ attributes = sharedAttributes ] = results;
		return attributes === sharedAttributes
			? action
			: { ...action, attributes, options: { uniqueByBlock: false } };
	}
	return {
		...action,
		attributes: Object.fromEntries(
			action.clientIds.map( ( clientId ) => [
				clientId,
				byName.get( getName( clientId ) )!,
			] )
		),
		options: { uniqueByBlock: true },
	};
}

/**
 * Higher-order reducer that converts the attribute values an update writes to
 * the types the block's schema stores: a string to rich text data for a
 * `rich-text` attribute, and rich text data to a string for a `string`
 * attribute. Blocks made with `createBlock` already have these types, so an
 * attribute keeps one type however it is written.
 *
 * @param reducer Original reducer function.
 * @return Enhanced reducer function.
 */
const withNormalizedAttributeUpdates =
	( reducer: Reducer< BlocksState > ) =>
	( state: BlocksState | undefined, action: Action ) => {
		if ( ! state?.byClientId ) {
			return reducer( state, action );
		}

		if ( action.type === 'UPDATE_BLOCK_ATTRIBUTES' ) {
			return reducer(
				state,
				normalizeAttributeUpdates( state.byClientId, action )
			);
		}

		if ( action.type === 'UPDATE_BLOCK' && action.updates?.attributes ) {
			const attributes = normalizeAttributeTypes(
				action.updates.name ??
					state.byClientId.get( action.clientId )?.name,
				action.updates.attributes
			);
			if ( attributes !== action.updates.attributes ) {
				return reducer( state, {
					...action,
					updates: { ...action.updates, attributes },
				} );
			}
		}

		return reducer( state, action );
	};

/**
 * Reducer returning the blocks state.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export const blocks = pipe(
	combineReducers,
	withBlockTree, // Needs to be before withInnerBlocksRemoveCascade.
	withInnerBlocksRemoveCascade,
	withReplaceInnerBlocks, // Needs to be after withInnerBlocksRemoveCascade.
	withBlockReset,
	withPersistentBlockChange,
	withIgnoredBlockChange,
	withResetControlledBlocks,
	withNormalizedAttributeUpdates // Needs to be last, so every reducer sees the converted values.
)( {
	// The state is using a Map instead of a plain object for performance reasons.
	// You can run the "./test/performance.js" unit test to check the impact
	// code changes can have on this reducer.
	byClientId(
		state: BlocksState[ 'byClientId' ] = new Map(),
		action: Action
	) {
		switch ( action.type ) {
			case 'RECEIVE_BLOCKS':
			case 'INSERT_BLOCKS': {
				const newState = new Map( state );
				getFlattenedBlocksWithoutAttributes( action.blocks ).forEach(
					( [ key, value ] ) => {
						newState.set( key, value );
					}
				);
				return newState;
			}
			case 'UPDATE_BLOCK': {
				// Ignore updates if block isn't known.
				if ( ! state.has( action.clientId ) ) {
					return state;
				}

				// Do nothing if only attributes or innerBlocks change.
				// Untyped callers may still pass `innerBlocks` at runtime.
				const { attributes, innerBlocks, ...changes } =
					action.updates as Partial< Block >;
				if ( Object.values( changes ).length === 0 ) {
					return state;
				}

				const newState = new Map( state );
				newState.set( action.clientId, {
					...state.get( action.clientId )!,
					...changes,
				} );
				return newState;
			}

			case 'REPLACE_BLOCKS_AUGMENTED_WITH_CHILDREN': {
				if ( ! action.blocks ) {
					return state;
				}

				const newState = new Map( state );
				action.replacedClientIds.forEach( ( clientId ) => {
					newState.delete( clientId );
				} );

				getFlattenedBlocksWithoutAttributes( action.blocks ).forEach(
					( [ key, value ] ) => {
						newState.set( key, value );
					}
				);
				return newState;
			}

			case 'REMOVE_BLOCKS_AUGMENTED_WITH_CHILDREN': {
				const newState = new Map( state );
				action.removedClientIds.forEach( ( clientId ) => {
					newState.delete( clientId );
				} );
				return newState;
			}
		}

		return state;
	},

	// The state is using a Map instead of a plain object for performance reasons.
	// You can run the "./test/performance.js" unit test to check the impact
	// code changes can have on this reducer.
	attributes(
		state: BlocksState[ 'attributes' ] = new Map(),
		action: Action
	) {
		switch ( action.type ) {
			case 'RECEIVE_BLOCKS':
			case 'INSERT_BLOCKS': {
				const newState = new Map( state );
				getFlattenedBlockAttributes( action.blocks ).forEach(
					( [ key, value ] ) => {
						newState.set( key, value );
					}
				);
				return newState;
			}

			case 'UPDATE_BLOCK': {
				// Ignore updates if block isn't known or there are no attribute changes.
				if (
					! state.get( action.clientId ) ||
					! action.updates.attributes
				) {
					return state;
				}

				const newState = new Map( state );
				newState.set( action.clientId, {
					...state.get( action.clientId ),
					...action.updates.attributes,
				} );
				return newState;
			}

			case 'UPDATE_BLOCK_ATTRIBUTES': {
				const updates = getAttributeUpdates( state, action );
				if ( ! updates.size ) {
					return state;
				}

				let hasChange = false;
				const newState = new Map( state );
				for ( const [ clientId, blockAttributes ] of updates ) {
					const updatedAttributeEntries =
						Object.entries( blockAttributes );
					if ( updatedAttributeEntries.length === 0 ) {
						continue;
					}
					let hasUpdatedAttributes = false;
					const existingAttributes = state.get( clientId );
					const newAttributes: BlockAttributes = {};
					updatedAttributeEntries.forEach( ( [ key, value ] ) => {
						if ( existingAttributes![ key ] !== value ) {
							hasUpdatedAttributes = true;
							newAttributes[ key ] = value;
						}
					} );
					hasChange = hasChange || hasUpdatedAttributes;
					if ( hasUpdatedAttributes ) {
						newState.set( clientId, {
							...existingAttributes,
							...newAttributes,
						} );
					}
				}

				return hasChange ? newState : state;
			}

			case 'REPLACE_BLOCKS_AUGMENTED_WITH_CHILDREN': {
				if ( ! action.blocks ) {
					return state;
				}

				const newState = new Map( state );
				action.replacedClientIds.forEach( ( clientId ) => {
					newState.delete( clientId );
				} );
				getFlattenedBlockAttributes( action.blocks ).forEach(
					( [ key, value ] ) => {
						newState.set( key, value );
					}
				);
				return newState;
			}

			case 'REMOVE_BLOCKS_AUGMENTED_WITH_CHILDREN': {
				const newState = new Map( state );
				action.removedClientIds.forEach( ( clientId ) => {
					newState.delete( clientId );
				} );
				return newState;
			}
		}

		return state;
	},

	// The state is using a Map instead of a plain object for performance reasons.
	// You can run the "./test/performance.js" unit test to check the impact
	// code changes can have on this reducer.
	order( state: BlocksState[ 'order' ] = new Map(), action: Action ) {
		switch ( action.type ) {
			case 'RECEIVE_BLOCKS': {
				const blockOrder = mapBlockOrder( action.blocks );
				const newState = new Map( state );
				blockOrder.forEach( ( order, clientId ) => {
					if ( clientId !== '' ) {
						newState.set( clientId, order );
					}
				} );
				newState.set(
					'',
					( state.get( '' ) ?? [] ).concat( blockOrder.get( '' )! )
				);
				return newState;
			}
			case 'INSERT_BLOCKS': {
				const rootClientId = action.rootClientId ?? '';
				const subState = state.get( rootClientId ) || [];
				const mappedBlocks = mapBlockOrder(
					action.blocks,
					rootClientId
				);
				const { index = subState.length } = action;
				const newState = new Map( state );
				mappedBlocks.forEach( ( order, clientId ) => {
					newState.set( clientId, order );
				} );
				newState.set(
					rootClientId,
					insertAt(
						subState,
						mappedBlocks.get( rootClientId )!,
						index
					)
				);
				return newState;
			}

			case 'MOVE_BLOCKS_TO_POSITION': {
				const { clientIds } = action;
				const fromRootClientId = action.fromRootClientId ?? '';
				const toRootClientId = action.toRootClientId ?? '';
				const { index = state.get( toRootClientId )!.length } = action;

				// Moving inside the same parent block.
				if ( fromRootClientId === toRootClientId ) {
					const subState = state.get( toRootClientId )!;
					const fromIndex = subState.indexOf( clientIds[ 0 ] );
					if ( fromIndex === -1 ) {
						return state;
					}
					const newState = new Map( state );
					newState.set(
						toRootClientId,
						moveTo(
							state.get( toRootClientId )!,
							fromIndex,
							index,
							clientIds.length
						)
					);
					return newState;
				}

				// Moving from a parent block to another.
				const newState = new Map( state );
				newState.set(
					fromRootClientId,
					state
						.get( fromRootClientId )
						?.filter( ( id ) => ! clientIds.includes( id ) ) ?? []
				);
				newState.set(
					toRootClientId,
					insertAt( state.get( toRootClientId )!, clientIds, index )
				);
				return newState;
			}

			case 'MOVE_BLOCKS_UP': {
				const { clientIds } = action;
				const rootClientId = action.rootClientId ?? '';
				const firstClientId = clientIds[ 0 ];
				const subState = state.get( rootClientId )!;

				if ( ! subState.length || firstClientId === subState[ 0 ] ) {
					return state;
				}

				const firstIndex = subState.indexOf( firstClientId );
				const newState = new Map( state );
				newState.set(
					rootClientId,
					moveTo(
						subState,
						firstIndex,
						firstIndex - 1,
						clientIds.length
					)
				);
				return newState;
			}

			case 'MOVE_BLOCKS_DOWN': {
				const { clientIds } = action;
				const rootClientId = action.rootClientId ?? '';
				const firstClientId = clientIds[ 0 ];
				const lastClientId = clientIds[ clientIds.length - 1 ];
				const subState = state.get( rootClientId )!;

				if (
					! subState.length ||
					lastClientId === subState[ subState.length - 1 ]
				) {
					return state;
				}

				const firstIndex = subState.indexOf( firstClientId );
				const newState = new Map( state );
				newState.set(
					rootClientId,
					moveTo(
						subState,
						firstIndex,
						firstIndex + 1,
						clientIds.length
					)
				);
				return newState;
			}

			case 'REPLACE_BLOCKS_AUGMENTED_WITH_CHILDREN': {
				const { clientIds } = action;
				if ( ! action.blocks ) {
					return state;
				}

				const mappedBlocks = mapBlockOrder( action.blocks );
				const newState = new Map( state );
				action.replacedClientIds.forEach( ( clientId ) => {
					newState.delete( clientId );
				} );
				mappedBlocks.forEach( ( order, clientId ) => {
					if ( clientId !== '' ) {
						newState.set( clientId, order );
					}
				} );
				newState.forEach( ( order, clientId ) => {
					const newSubOrder = Object.values( order ).reduce<
						string[]
					>( ( result, subClientId ) => {
						if ( subClientId === clientIds[ 0 ] ) {
							return [ ...result, ...mappedBlocks.get( '' )! ];
						}

						if ( clientIds.indexOf( subClientId ) === -1 ) {
							result.push( subClientId );
						}

						return result;
					}, [] );
					newState.set( clientId, newSubOrder );
				} );
				return newState;
			}

			case 'REMOVE_BLOCKS_AUGMENTED_WITH_CHILDREN': {
				const newState = new Map( state );
				// Remove inner block ordering for removed blocks.
				action.removedClientIds.forEach( ( clientId ) => {
					newState.delete( clientId );
				} );
				newState.forEach( ( order, clientId ) => {
					const newSubOrder =
						order?.filter(
							( id ) => ! action.removedClientIds.includes( id )
						) ?? [];
					if ( newSubOrder.length !== order.length ) {
						newState.set( clientId, newSubOrder );
					}
				} );
				return newState;
			}
		}

		return state;
	},

	// While technically redundant data as the inverse of `order`, it serves as
	// an optimization for the selectors which derive the ancestry of a block.
	parents( state: BlocksState[ 'parents' ] = new Map(), action: Action ) {
		switch ( action.type ) {
			case 'RECEIVE_BLOCKS': {
				const newState = new Map( state );
				mapBlockParents( action.blocks ).forEach(
					( [ key, value ] ) => {
						newState.set( key, value );
					}
				);
				return newState;
			}
			case 'INSERT_BLOCKS': {
				const newState = new Map( state );
				mapBlockParents(
					action.blocks,
					action.rootClientId || ''
				).forEach( ( [ key, value ] ) => {
					newState.set( key, value );
				} );
				return newState;
			}
			case 'MOVE_BLOCKS_TO_POSITION': {
				const newState = new Map( state );
				action.clientIds.forEach( ( id ) => {
					newState.set( id, action.toRootClientId || '' );
				} );
				return newState;
			}

			case 'REPLACE_BLOCKS_AUGMENTED_WITH_CHILDREN': {
				const newState = new Map( state );
				action.replacedClientIds.forEach( ( clientId ) => {
					newState.delete( clientId );
				} );
				mapBlockParents(
					action.blocks,
					state.get( action.clientIds[ 0 ] )
				).forEach( ( [ key, value ] ) => {
					newState.set( key, value );
				} );
				return newState;
			}
			case 'REMOVE_BLOCKS_AUGMENTED_WITH_CHILDREN': {
				const newState = new Map( state );
				action.removedClientIds.forEach( ( clientId ) => {
					newState.delete( clientId );
				} );
				return newState;
			}
		}

		return state;
	},

	controlledInnerBlocks(
		state: BlocksState[ 'controlledInnerBlocks' ] = new Set(),
		{
			type,
			clientId,
			hasControlledInnerBlocks,
		}: Action & { clientId?: string; hasControlledInnerBlocks?: boolean }
	) {
		if ( type === 'SET_HAS_CONTROLLED_INNER_BLOCKS' ) {
			if ( hasControlledInnerBlocks ) {
				if ( state.has( clientId ) ) {
					return state;
				}
				return new Set( state ).add( clientId );
			}
			if ( ! state.has( clientId ) ) {
				return state;
			}
			const newState = new Set( state );
			newState.delete( clientId );
			return newState;
		}
		return state;
	},

	blockEditingModes(
		state: BlocksState[ 'blockEditingModes' ] = new Map(),
		action: Action
	) {
		switch ( action.type ) {
			case 'SET_BLOCK_EDITING_MODE':
				if ( state.get( action.clientId ) === action.mode ) {
					return state;
				}
				return new Map( state ).set( action.clientId, action.mode );
			case 'UNSET_BLOCK_EDITING_MODE': {
				if ( ! state.has( action.clientId ) ) {
					return state;
				}
				const newState = new Map( state );
				newState.delete( action.clientId );
				return newState;
			}
		}
		return state;
	},
} ) as Reducer< BlocksState >;

/**
 * Reducer returning visibility status of block interface.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function isBlockInterfaceHidden(
	state: State[ 'isBlockInterfaceHidden' ] = false,
	action: Action
) {
	switch ( action.type ) {
		case 'HIDE_BLOCK_INTERFACE':
			return true;

		case 'SHOW_BLOCK_INTERFACE':
			return false;
	}

	return state;
}

/**
 * Reducer returning typing state.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function isTyping( state: State[ 'isTyping' ] = false, action: Action ) {
	switch ( action.type ) {
		case 'START_TYPING':
			return true;

		case 'STOP_TYPING':
			return false;
	}

	return state;
}

/**
 * Reducer returning dragging state. It is possible for a user to be dragging
 * data from outside of the editor, so this state is separate from `draggedBlocks`.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function isDragging(
	state: State[ 'isDragging' ] = false,
	action: Action
) {
	switch ( action.type ) {
		case 'START_DRAGGING':
			return true;

		case 'STOP_DRAGGING':
			return false;
	}

	return state;
}

/**
 * Reducer returning dragged block client id.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function draggedBlocks(
	state: State[ 'draggedBlocks' ] = [],
	action: Action
) {
	switch ( action.type ) {
		case 'START_DRAGGING_BLOCKS':
			return action.clientIds;

		case 'STOP_DRAGGING_BLOCKS':
			return [];
	}

	return state;
}

/**
 * Reducer tracking the visible blocks.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Block visibility.
 */
export function blockVisibility(
	state: State[ 'blockVisibility' ] = {},
	action: Action
) {
	if ( action.type === 'SET_BLOCK_VISIBILITY' ) {
		return {
			...state,
			...action.updates,
		};
	}

	return state;
}

/**
 * Internal helper reducer for selectionStart and selectionEnd. Can hold a block
 * selection, represented by an object with property clientId.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
function selectionHelper( state: BlockSelection = {}, action: Action ) {
	switch ( action.type ) {
		case 'CLEAR_SELECTED_BLOCK': {
			if ( state.clientId ) {
				return {};
			}

			return state;
		}
		case 'SELECT_BLOCK':
			if ( action.clientId === state.clientId ) {
				return state;
			}

			return { clientId: action.clientId };
		case 'REPLACE_INNER_BLOCKS':
		case 'INSERT_BLOCKS': {
			if ( ! action.updateSelection || ! action.blocks.length ) {
				return state;
			}

			return { clientId: action.blocks[ 0 ].clientId };
		}
		case 'REMOVE_BLOCKS':
			if (
				! action.clientIds ||
				! action.clientIds.length ||
				action.clientIds.indexOf( state.clientId! ) === -1
			) {
				return state;
			}

			return {};
		case 'REPLACE_BLOCKS': {
			if ( action.clientIds.indexOf( state.clientId! ) === -1 ) {
				return state;
			}

			const blockToSelect =
				action.blocks[ action.indexToSelect! ] ||
				action.blocks[ action.blocks.length - 1 ];

			if ( ! blockToSelect ) {
				return {};
			}

			if ( blockToSelect.clientId === state.clientId ) {
				return state;
			}

			return { clientId: blockToSelect.clientId };
		}
	}

	return state;
}

/**
 * Reducer returning the selection state.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function selection(
	// The first action fills both fields through `selectionHelper`.
	state = {} as State[ 'selection' ],
	action: Action
) {
	switch ( action.type ) {
		case 'MULTI_SELECT_CLIENT_IDS': {
			const lastSelectedClientId =
				action.clientIds[ action.clientIds.length - 1 ];
			if (
				! state.selectionRangeClientIds &&
				state.selectionStart?.clientId === lastSelectedClientId &&
				state.selectionEnd?.clientId === lastSelectedClientId &&
				fastDeepEqual(
					state.perBlockSelectionClientIds,
					action.clientIds
				)
			) {
				return state;
			}
			const selectedBlock = { clientId: lastSelectedClientId };
			return {
				selectionStart: selectedBlock,
				selectionEnd: selectedBlock,
				perBlockSelectionClientIds: action.clientIds,
			};
		}
		case 'SELECTION_CHANGE':
			if ( action.clientId ) {
				return {
					selectionStart: {
						clientId: action.clientId,
						attributeKey: action.attributeKey,
						offset: action.startOffset,
					},
					selectionEnd: {
						clientId: action.clientId,
						attributeKey: action.attributeKey,
						offset: action.endOffset,
					},
				};
			}

			return {
				selectionStart: action.start || state.selectionStart,
				selectionEnd: action.end || state.selectionEnd,
			};
		case 'RESET_SELECTION':
			const { selectionStart, selectionEnd } = action;
			return {
				selectionStart,
				selectionEnd,
			};
		case 'MULTI_SELECT': {
			const { rangeClientIds } = action;
			if ( rangeClientIds && state.perBlockSelectionClientIds ) {
				// Blocks covered by either range are no longer individually selected.
				const rangeIds = new Set( [
					...( state.selectionRangeClientIds ?? [] ),
					...rangeClientIds,
				] );
				const perBlockSelectionClientIds =
					state.perBlockSelectionClientIds.filter(
						( id ) => ! rangeIds.has( id )
					);
				return {
					selectionStart: { clientId: action.start },
					selectionEnd: { clientId: action.end },
					perBlockSelectionClientIds: [
						...perBlockSelectionClientIds,
						...rangeClientIds,
					],
					selectionRangeClientIds: rangeClientIds,
				};
			}
			const nextSelection = {
				selectionStart: { clientId: action.start },
				selectionEnd: { clientId: action.end },
			};

			// A text selection between the same blocks is not the same
			// selection: it carries attribute keys and offsets, making it
			// partial rather than a block multi-selection.
			if ( fastDeepEqual( state, nextSelection ) ) {
				return state;
			}

			return nextSelection;
		}
		case 'RESET_BLOCKS':
			if ( state.perBlockSelectionClientIds ) {
				// Keep the selected client IDs for withOrderedBlockSelection to check against
				// the updated blocks, including blocks nested inside action.blocks.
				return state;
			}
			const startClientId = state?.selectionStart?.clientId;
			const endClientId = state?.selectionEnd?.clientId;

			// Do nothing if there's no selected block.
			if ( ! startClientId && ! endClientId ) {
				return state;
			}

			const resetClientIds = getFlattenedClientIds( action.blocks );

			// If the start of the selection won't exist after reset, remove selection.
			if ( ! startClientId || ! resetClientIds[ startClientId ] ) {
				return {
					selectionStart: {},
					selectionEnd: {},
				};
			}

			// If the end of the selection won't exist after reset, collapse selection.
			if ( ! endClientId || ! resetClientIds[ endClientId ] ) {
				return {
					...state,
					selectionEnd: state.selectionStart,
				};
			}
			break;
		case 'REMOVE_BLOCKS':
			if ( state.perBlockSelectionClientIds ) {
				// withOrderedBlockSelection removes client IDs for deleted blocks, including
				// blocks deleted along with their parent.
				return state;
			}
			break;
		case 'REPLACE_BLOCKS': {
			const selectedClientIds = state.perBlockSelectionClientIds;
			if ( ! selectedClientIds ) {
				break;
			}
			// Replacements take the place of the most recently selected block
			// they replace, without counting as a new selection.
			const replacementIndex = selectedClientIds.findLastIndex( ( id ) =>
				action.clientIds.includes( id )
			);
			if ( replacementIndex === -1 ) {
				return state;
			}
			const replacementIds = action.blocks.map(
				( block ) => block.clientId
			);
			const rangeIds = state.selectionRangeClientIds;
			if (
				! rangeIds &&
				replacementIndex === selectedClientIds.length - 1
			) {
				// The last ID in selection order sets the start and end. Keep the
				// requested replacement there without changing document order.
				const index = action.indexToSelect ?? -1;
				const requestedId = replacementIds[ index ];
				if ( requestedId ) {
					replacementIds.splice( index, 1 );
					replacementIds.push( requestedId );
				}
			}
			// Blocks replacing part of the range stay part of it, so shrinking
			// the range can deselect them just like the blocks they replaced.
			return {
				...state,
				...( rangeIds?.some( ( id ) =>
					action.clientIds.includes( id )
				) && {
					selectionStart: selectionHelper(
						state.selectionStart,
						action
					),
					selectionEnd: selectionHelper( state.selectionEnd, action ),
					selectionRangeClientIds: [
						...rangeIds.filter(
							( id ) => ! action.clientIds.includes( id )
						),
						...replacementIds,
					],
				} ),
				perBlockSelectionClientIds: selectedClientIds.flatMap(
					( id, index ) => {
						if ( index === replacementIndex ) {
							return replacementIds;
						}
						return action.clientIds.includes( id ) ? [] : [ id ];
					}
				),
			};
		}
		case 'SELECT_BLOCK':
			if ( state.perBlockSelectionClientIds ) {
				// Selecting one block clears the per-block multi-selection even when
				// selectionStart and selectionEnd already refer to that block.
				return {
					selectionStart: selectionHelper(
						state.selectionStart,
						action
					),
					selectionEnd: selectionHelper( state.selectionEnd, action ),
				};
			}
			break;
	}

	const selectionStart = selectionHelper( state.selectionStart, action );
	const selectionEnd = selectionHelper( state.selectionEnd, action );

	if (
		selectionStart === state.selectionStart &&
		selectionEnd === state.selectionEnd
	) {
		return state;
	}

	return {
		selectionStart,
		selectionEnd,
	};
}

/**
 * Reducer returning whether the user is multi-selecting.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function isMultiSelecting(
	state: State[ 'isMultiSelecting' ] = false,
	action: Action
) {
	switch ( action.type ) {
		case 'START_MULTI_SELECT':
			return true;

		case 'STOP_MULTI_SELECT':
			return false;
	}

	return state;
}

/**
 * Reducer returning whether selection is enabled.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function isSelectionEnabled(
	state: State[ 'isSelectionEnabled' ] = true,
	action: Action
) {
	switch ( action.type ) {
		case 'TOGGLE_SELECTION':
			return action.isSelectionEnabled;
	}

	return state;
}

/**
 * Reducer returning the client IDs for the viewport modal,
 * or null if the modal is not open.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Client IDs for the viewport modal.
 */
export function viewportModalClientIds(
	state: State[ 'viewportModalClientIds' ] = null,
	action: Action
) {
	switch ( action.type ) {
		case 'SHOW_VIEWPORT_MODAL':
			return action.clientIds;
		case 'HIDE_VIEWPORT_MODAL':
			return null;
	}
	return state;
}

/**
 * Reducer returning the data needed to display a prompt when certain blocks
 * are removed, or `false` if no such prompt is requested.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Data for removal prompt display, if any.
 */
function removalPromptData(
	state: State[ 'removalPromptData' ] = false,
	action: Action
) {
	switch ( action.type ) {
		case 'DISPLAY_BLOCK_REMOVAL_PROMPT':
			const { clientIds, selectPrevious, message } = action;
			return {
				clientIds,
				selectPrevious,
				message,
			};
		case 'CLEAR_BLOCK_REMOVAL_PROMPT':
			return false;
	}

	return state;
}

/**
 * Reducer returning any rules that a block editor may provide in order to
 * prevent a user from accidentally removing certain blocks. These rules are
 * then used to display a confirmation prompt to the user. For instance, in the
 * Site Editor, the Query Loop block is important enough to warrant such
 * confirmation.
 *
 * The data is a record whose keys are block types (e.g. 'core/query') and
 * whose values are the explanation to be shown to users (e.g. 'Query Loop
 * displays a list of posts or pages.').
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
function blockRemovalRules(
	state: State[ 'blockRemovalRules' ] = false,
	action: Action
) {
	switch ( action.type ) {
		case 'SET_BLOCK_REMOVAL_RULES':
			return action.rules;
	}

	return state;
}

/**
 * Reducer returning the initial block selection.
 *
 * Currently this in only used to restore the selection after block deletion and
 * pasting new content.This reducer should eventually be removed in favour of setting
 * selection directly.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Initial position: 0, -1 or null.
 */
export function initialPosition(
	state: State[ 'initialPosition' ] = null,
	action: Action
) {
	if (
		action.type === 'REPLACE_BLOCKS' &&
		action.initialPosition !== undefined
	) {
		return action.initialPosition;
	} else if (
		[
			'MULTI_SELECT',
			'MULTI_SELECT_CLIENT_IDS',
			'SELECT_BLOCK',
			'RESET_SELECTION',
			'INSERT_BLOCKS',
			'REPLACE_INNER_BLOCKS',
		].includes( action.type )
	) {
		return ( action as { initialPosition?: InitialPosition } )
			.initialPosition;
	}

	return state;
}

export function blocksMode(
	state: State[ 'blocksMode' ] = {},
	action: Action
) {
	if ( action.type === 'TOGGLE_BLOCK_MODE' ) {
		const { clientId } = action;
		return {
			...state,
			[ clientId ]:
				state[ clientId ] && state[ clientId ] === 'html'
					? 'visual'
					: 'html',
		};
	}

	return state;
}

/**
 * Reducer returning the block insertion point visibility, either null if there
 * is not an explicit insertion point assigned, or an object of its `index` and
 * `rootClientId`.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function insertionCue(
	state: State[ 'insertionCue' ] = null,
	action: Action
) {
	switch ( action.type ) {
		case 'SHOW_INSERTION_POINT': {
			const {
				rootClientId,
				index,
				__unstableWithInserter,
				operation,
				nearestSide,
			} = action;
			const nextState = {
				rootClientId,
				index,
				__unstableWithInserter,
				operation,
				nearestSide,
			};

			// Bail out updates if the states are the same.
			return fastDeepEqual( state, nextState ) ? state : nextState;
		}

		case 'HIDE_INSERTION_POINT':
			return null;
	}

	return state;
}

/**
 * Reducer returning whether the post blocks match the defined template or not.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function template(
	state: State[ 'template' ] = { isValid: true },
	action: Action
) {
	switch ( action.type ) {
		case 'SET_TEMPLATE_VALIDITY':
			return {
				...state,
				isValid: action.isValid,
			};
	}

	return state;
}

/**
 * Reducer returning the editor setting.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function settings(
	state: State[ 'settings' ] = SETTINGS_DEFAULTS,
	action: Action
) {
	switch ( action.type ) {
		case 'UPDATE_SETTINGS': {
			const updatedSettings: Settings = action.reset
				? {
						...SETTINGS_DEFAULTS,
						...action.settings,
					}
				: {
						...state,
						...action.settings,
					};

			Object.defineProperty( updatedSettings, '__unstableIsPreviewMode', {
				get() {
					deprecated( '__unstableIsPreviewMode', {
						since: '6.8',
						alternative: 'isPreviewMode',
					} );

					return this.isPreviewMode;
				},
			} );

			return updatedSettings;
		}
	}

	return state;
}

/**
 * Reducer returning the user preferences.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function preferences(
	state: State[ 'preferences' ] = PREFERENCES_DEFAULTS,
	action: Action
) {
	switch ( action.type ) {
		case 'INSERT_BLOCKS':
		case 'REPLACE_BLOCKS': {
			const nextInsertUsage = action.blocks.reduce(
				( prevUsage, block ) => {
					const { attributes, name: blockName } = block;
					let id = blockName;
					// If a block variation match is found change the name to be the same with the
					// one that is used for block variations in the Inserter (`getItemFromVariation`).
					const { getActiveBlockVariation, getBlockVariations } =
						select( blocksStore );
					// Fall back to the default variation, which replaces the block in the Inserter.
					const match =
						getActiveBlockVariation( blockName, attributes ) ??
						getBlockVariations( blockName, 'inserter' )?.find(
							( { isDefault } ) => isDefault
						);
					if ( match?.name ) {
						id += '/' + match.name;
					}
					if ( blockName === 'core/block' ) {
						id += '/' + attributes.ref;
					}

					return {
						...prevUsage,
						[ id ]: {
							time: action.time,
							count: prevUsage[ id ]
								? prevUsage[ id ].count + 1
								: 1,
						},
					};
				},
				state.insertUsage
			);

			return {
				...state,
				insertUsage: nextInsertUsage,
			};
		}
	}

	return state;
}

/**
 * Reducer returning an object where each key is a block client ID, its value
 * representing the settings for its nested blocks.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export const blockListSettings = (
	state: State[ 'blockListSettings' ] = new Map(),
	action: Action
) => {
	switch ( action.type ) {
		case 'REPLACE_BLOCKS': {
			// Collect all clientIds from replacement blocks. If a clientId
			// is reused, preserve its settings — the block instance (and
			// its InnerBlocks config) survived the replace. Settings for
			// clientIds that are truly removed get cleaned up so stale
			// config from old block types doesn't linger.
			const replacementIds = new Set< string >();
			const stack = [ ...action.blocks ];
			while ( stack.length ) {
				const block = stack.shift()!;
				replacementIds.add( block.clientId );
				stack.push( ...block.innerBlocks );
			}
			const newState = new Map( state );
			for ( const clientId of action.clientIds ) {
				if ( ! replacementIds.has( clientId ) ) {
					newState.delete( clientId );
				}
			}
			return newState;
		}
		case 'REMOVE_BLOCKS': {
			const newState = new Map( state );
			for ( const clientId of action.clientIds ) {
				newState.delete( clientId );
			}
			return newState;
		}
		case 'UPDATE_BLOCK_LIST_SETTINGS': {
			const updates: Array< [ string, BlockListSettings | undefined ] > =
				typeof action.clientId === 'string'
					? [ [ action.clientId, action.settings ] ]
					: Object.entries( action.clientId );

			const relevantUpdates = updates.filter(
				( [ clientId, nextSettings ] ) =>
					! nextSettings
						? state.has( clientId )
						: ! fastDeepEqual( state.get( clientId ), nextSettings )
			);

			if ( ! relevantUpdates.length ) {
				return state;
			}

			const newState = new Map( state );
			for ( const [ clientId, nextSettings ] of relevantUpdates ) {
				if ( ! nextSettings ) {
					newState.delete( clientId );
				} else {
					newState.set( clientId, nextSettings );
				}
			}

			return newState;
		}
	}
	return state;
};

/**
 * Reducer return an updated state representing the most recent block attribute
 * update. The state is structured as an object where the keys represent the
 * client IDs of blocks, the values a subset of attributes from the most recent
 * block update. The state is always reset to null if the last action is
 * anything other than an attributes update.
 *
 * @param state  Current state.
 * @param action Action object.
 *
 * @return Updated state.
 */
export function lastBlockAttributesChange(
	state: State[ 'lastBlockAttributesChange' ] = null,
	action: Action
) {
	switch ( action.type ) {
		case 'UPDATE_BLOCK':
			if ( ! action.updates.attributes ) {
				break;
			}

			return { [ action.clientId ]: action.updates.attributes };

		case 'UPDATE_BLOCK_ATTRIBUTES':
			return action.clientIds.reduce(
				( accumulator, id ) => ( {
					...accumulator,
					[ id ]: !! action.options?.uniqueByBlock
						? action.attributes[ id ]
						: action.attributes,
				} ),
				{}
			);
	}

	return state;
}

/**
 * Reducer returning current highlighted block.
 *
 * @param state  Current highlighted block.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function highlightedBlock(
	state: State[ 'highlightedBlock' ],
	action: Action
) {
	switch ( action.type ) {
		case 'TOGGLE_BLOCK_HIGHLIGHT':
			const { clientId, isHighlighted } = action;

			if ( isHighlighted ) {
				return clientId;
			} else if ( state === clientId ) {
				return null;
			}

			return state;
		case 'SELECT_BLOCK':
			if ( action.clientId !== state ) {
				return null;
			}
	}

	return state;
}

/**
 * Reducer returning current expanded block in the list view.
 *
 * @param state  Current expanded block.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function expandedBlock(
	state: State[ 'expandedBlock' ] = null,
	action: Action
) {
	switch ( action.type ) {
		case 'SET_BLOCK_EXPANDED_IN_LIST_VIEW':
			return action.clientId;
		case 'SELECT_BLOCK':
			if ( action.clientId !== state ) {
				return null;
			}
	}

	return state;
}

/**
 * Reducer returning the block insertion event list state.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function lastBlockInserted(
	state: State[ 'lastBlockInserted' ] = {},
	action: Action
) {
	switch ( action.type ) {
		case 'INSERT_BLOCKS':
		case 'REPLACE_BLOCKS':
			if ( ! action.blocks.length ) {
				return state;
			}

			const clientIds = action.blocks.map( ( block ) => {
				return block.clientId;
			} );

			const source = action.meta?.source;

			return { clientIds, source };
		case 'RESET_BLOCKS':
			return {};
	}
	return state;
}

/**
 * Reducer returning the contentOnly block that is being edited.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function editedContentOnlySection(
	state: State[ 'editedContentOnlySection' ],
	action: Action
) {
	if ( action.type === 'EDIT_CONTENT_ONLY_SECTION' ) {
		return action.clientId;
	}

	// Early return if there's no section being edited.
	if ( ! state ) {
		return state;
	}

	switch ( action.type ) {
		case 'REMOVE_BLOCKS':
		case 'REPLACE_BLOCKS':
			// Clear if the edited section is directly among the removed/replaced blocks.
			// Note: this doesn't catch the case where a parent of the edited section
			// is removed, since action.clientIds only contains the top-level IDs.
			// That edge case is handled by the StopEditingContentOnlySectionOnOutsideSelect
			// component in block-list/index.js.
			if ( action.clientIds.includes( state ) ) {
				return undefined;
			}
			break;
		case 'RESET_BLOCKS':
			// When all blocks are reset (e.g. navigating to a different post),
			// check whether the edited section still exists in the new block tree.
			if ( ! getFlattenedClientIds( action.blocks )[ state ] ) {
				return undefined;
			}
			break;
	}

	return state;
}

/**
 * Reducer returning a map of style IDs to style overrides.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function styleOverrides(
	state: State[ 'styleOverrides' ] = new Map(),
	action: Action
) {
	switch ( action.type ) {
		case 'SET_STYLE_OVERRIDE':
			return new Map( state ).set( action.id, action.style );
		case 'DELETE_STYLE_OVERRIDE': {
			const newState = new Map( state );
			newState.delete( action.id );
			return newState;
		}
	}
	return state;
}

/**
 * Reducer returning a map of the registered inserter media categories.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function registeredInserterMediaCategories(
	state: State[ 'registeredInserterMediaCategories' ] = [],
	action: Action
) {
	switch ( action.type ) {
		case 'REGISTER_INSERTER_MEDIA_CATEGORY':
			return [ ...state, action.category ];
	}

	return state;
}

/**
 * Reducer setting last focused element
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function lastFocus(
	state: State[ 'lastFocus' ] = false,
	action: Action
) {
	switch ( action.type ) {
		case 'LAST_FOCUS':
			return action.lastFocus;
	}

	return state;
}

/**
 * Reducer setting zoom out state.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function zoomLevel( state: State[ 'zoomLevel' ] = 100, action: Action ) {
	switch ( action.type ) {
		case 'SET_ZOOM_LEVEL':
			return action.zoom;
		case 'RESET_ZOOM_LEVEL':
			return 100;
	}

	return state;
}

/**
 * Reducer setting the insertion point
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function insertionPoint(
	state: State[ 'insertionPoint' ] = null,
	action: Action
) {
	switch ( action.type ) {
		case 'SET_INSERTION_POINT':
			return action.value;
		case 'SELECT_BLOCK':
			return null;
	}

	return state;
}

/**
 * Reducer returning the opened List View panels state.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
function openedListViewPanels(
	state: State[ 'openedListViewPanels' ] = { allOpen: false, panels: {} },
	action: Action
) {
	switch ( action.type ) {
		case 'SET_OPEN_LIST_VIEW_PANEL':
			// Open only the specified panel, close all others
			return {
				allOpen: false,
				panels: action.clientId ? { [ action.clientId ]: true } : {},
			};
		case 'SET_ALL_LIST_VIEW_PANELS_OPEN':
			// Set flag to open all panels
			return { allOpen: true, panels: {} };
		case 'TOGGLE_LIST_VIEW_PANEL':
			// If we're in "all open" mode, exit it when user manually toggles
			return {
				allOpen: false,
				panels: {
					...state.panels,
					[ action.clientId ]: action.isOpen,
				},
			};
		case 'REPLACE_BLOCKS':
		case 'REMOVE_BLOCKS': {
			// Clean up stale entries when blocks are removed or replaced
			if ( ! action.clientIds || action.clientIds.length === 0 ) {
				return state;
			}
			const newPanels = { ...state.panels };
			let hasChanges = false;
			action.clientIds.forEach( ( clientId ) => {
				if ( clientId in newPanels ) {
					delete newPanels[ clientId ];
					hasChanges = true;
				}
			} );
			return hasChanges ? { ...state, panels: newPanels } : state;
		}
	}
	return state;
}

/**
 * Reducer returning the List View expand revision.
 *
 * This is a counter used to force ListView components to remount. When incremented,
 * the ListView key changes, causing the component to remount with a fresh
 * isExpanded=true state.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
function listViewExpandRevision(
	state: State[ 'listViewExpandRevision' ] = 0,
	action: Action
) {
	switch ( action.type ) {
		case 'INCREMENT_LIST_VIEW_EXPAND_REVISION':
			return state + 1;
	}
	return state;
}

/**
 * Reducer tracking whether the list view content panel popover is open.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function listViewContentPanelOpen(
	state: State[ 'listViewContentPanelOpen' ] = false,
	action: Action
) {
	switch ( action.type ) {
		case 'OPEN_LIST_VIEW_CONTENT_PANEL':
			return true;

		case 'CLOSE_LIST_VIEW_CONTENT_PANEL':
			return false;

		// Close when selection is cleared
		case 'CLEAR_SELECTED_BLOCK':
			return false;
	}

	return state;
}

/**
 * Reducer tracking the requested inspector tab state.
 * Stores a request to open a specific inspector tab with optional configuration.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function requestedInspectorTab(
	state: State[ 'requestedInspectorTab' ] = null,
	action: Action
) {
	switch ( action.type ) {
		case 'REQUEST_INSPECTOR_TAB':
			return {
				tabName: action.tabName,
				options: action.options,
			};
		case 'CLEAR_REQUESTED_INSPECTOR_TAB':
			return null;
	}

	return state;
}

/**
 * Reducer tracking the selected style state for block style controls.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function selectedBlockStyleState(
	state: State[ 'selectedBlockStyleState' ] = undefined,
	action: Action
) {
	switch ( action.type ) {
		case 'SET_SELECTED_BLOCK_STYLE_STATE': {
			if ( ! action.clientId || ! action.value ) {
				return undefined;
			}
			const showStateOnCanvas =
				state?.clientId === action.clientId
					? ( state.showStateOnCanvas ?? true )
					: true;
			const previousValue =
				state?.clientId === action.clientId ? state.value : {};

			return {
				clientId: action.clientId,
				showStateOnCanvas,
				value: {
					pseudo: 'default',
					...previousValue,
					...action.value,
				},
			};
		}

		case 'SET_SELECTED_BLOCK_STYLE_STATE_CANVAS_PREVIEW': {
			if ( ! action.clientId || typeof action.value !== 'boolean' ) {
				return state;
			}

			const previousValue =
				state?.clientId === action.clientId ? state.value : {};

			return {
				clientId: action.clientId,
				showStateOnCanvas: action.value,
				value: {
					pseudo: 'default',
					...previousValue,
				},
			};
		}

		case 'SELECT_BLOCK':
		case 'SELECTION_CHANGE': {
			const startClientId = action.clientId ?? action.start?.clientId;
			const endClientId = action.clientId ?? action.end?.clientId;

			if (
				state?.clientId &&
				( startClientId !== endClientId ||
					state.clientId !== startClientId )
			) {
				return undefined;
			}

			break;
		}

		case 'RESET_SELECTION': {
			if (
				state?.clientId &&
				state.clientId !== action.selectionStart?.clientId
			) {
				return undefined;
			}

			break;
		}

		case 'CLEAR_SELECTED_BLOCK':
		case 'MULTI_SELECT':
		case 'MULTI_SELECT_CLIENT_IDS':
			return undefined;

		case 'REMOVE_BLOCKS':
		case 'REPLACE_BLOCKS': {
			if (
				state?.clientId &&
				action.clientIds?.includes( state.clientId )
			) {
				return undefined;
			}

			break;
		}

		case 'RESET_BLOCKS': {
			if (
				state?.clientId &&
				! getFlattenedClientIds( action.blocks )[ state.clientId ]
			) {
				return undefined;
			}

			break;
		}
	}

	return state;
}

/**
 * Reducer holding the globally selected viewport style state. When set to a
 * value other than 'default', block style edits in the inspector are applied to
 * that viewport. Driven by the editor's device preview (Responsive editing).
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function styleStateViewport(
	state: State[ 'styleStateViewport' ] = 'default',
	action: Action
) {
	if ( action.type === 'SET_STYLE_STATE_VIEWPORT' ) {
		return action.viewport ?? 'default';
	}

	return state;
}

/**
 * Reducer for whether Responsive editing is enabled. When enabled, the device
 * preview also drives which viewport block style edits are applied to.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function isResponsiveEditing(
	state: State[ 'isResponsiveEditing' ] = false,
	action: Action
) {
	if ( action.type === 'SET_RESPONSIVE_EDITING' ) {
		return action.enabled;
	}

	return state;
}

const combinedReducers = combineReducers( {
	blocks,
	isDragging,
	isTyping,
	isBlockInterfaceHidden,
	draggedBlocks,
	selection,
	isMultiSelecting,
	isSelectionEnabled,
	initialPosition,
	blocksMode,
	blockListSettings,
	insertionPoint,
	insertionCue,
	template,
	settings,
	preferences,
	lastBlockAttributesChange,
	lastFocus,
	expandedBlock,
	highlightedBlock,
	lastBlockInserted,
	editedContentOnlySection,
	blockVisibility,
	viewportModalClientIds,
	styleOverrides,
	removalPromptData,
	blockRemovalRules,
	registeredInserterMediaCategories,
	zoomLevel,
	openedListViewPanels,
	listViewExpandRevision,
	listViewContentPanelOpen,
	requestedInspectorTab,
	selectedBlockStyleState,
	styleStateViewport,
	isResponsiveEditing,
} );

/**
 * Retrieves a block's tree structure, handling both controlled and uncontrolled inner blocks.
 *
 * @param state    The current state object.
 * @param clientId The client ID of the block to retrieve.
 *
 * @return The block tree object, or undefined if not found. For controlled blocks,
 *                           returns a merged tree with controlled inner blocks.
 */
function getBlockTreeBlock(
	state: State,
	clientId: string
): TraversedBlock | undefined {
	if ( clientId === '' ) {
		const rootBlock = state.blocks.tree.get( clientId );

		if ( ! rootBlock ) {
			return;
		}

		// Patch the root block to have a clientId property.
		// TODO - consider updating the blocks reducer so that the root block has this property.
		return {
			clientId: '',
			...rootBlock,
		};
	}

	if ( ! state.blocks.controlledInnerBlocks.has( clientId ) ) {
		return state.blocks.tree.get( clientId ) as TreeBlock | undefined;
	}

	const regularTree = state.blocks.tree.get( clientId ) as
		TreeBlock | undefined;
	if ( ! regularTree ) {
		return undefined;
	}

	const controlledTree = state.blocks.tree.get( `controlled||${ clientId }` );

	return {
		...regularTree,
		innerBlocks: controlledTree?.innerBlocks,
	};
}

/**
 * Recursively traverses through a block tree of a given block and executes a callback for each block.
 *
 * @param state    The store state.
 * @param clientId The clientId of the block to start traversing from.
 * @param callback Function to execute for each block encountered during traversal.
 *                 The callback receives the current block as its argument.
 */
function traverseBlockTree(
	state: State,
	clientId: string,
	callback: ( block: TraversedBlock ) => void
) {
	const tree = getBlockTreeBlock( state, clientId );
	if ( ! tree ) {
		return;
	}

	callback( tree );

	if ( ! tree?.innerBlocks?.length ) {
		return;
	}

	for ( const innerBlock of tree?.innerBlocks ) {
		traverseBlockTree( state, innerBlock.clientId, callback );
	}
}

/**
 * Checks if a block has a parent in a list of client IDs, and if so returns the client ID of the parent.
 *
 * @param state     The current state object.
 * @param clientId  The client ID of the block to search the parents of.
 * @param clientIds The client IDs of the blocks to check.
 *
 * @return The client ID of the parent block if found, undefined otherwise.
 */
function findParentInClientIdsList(
	state: State,
	clientId: string,
	clientIds: string[]
): string | void {
	if ( ! clientIds.length ) {
		return;
	}

	let parent = state.blocks.parents.get( clientId );
	while ( parent !== undefined ) {
		if ( clientIds.includes( parent ) ) {
			return parent;
		}
		parent = state.blocks.parents.get( parent );
	}
}

/**
 * Checks if a block has any bindings in its metadata attributes.
 *
 * @param block The block object to check for bindings.
 * @return    True if the block has bindings, false otherwise.
 */
function hasBindings( block: TraversedBlock ) {
	return (
		block?.attributes?.metadata?.bindings &&
		Object.keys( block?.attributes?.metadata?.bindings ).length
	);
}

/**
 * Computes and returns derived block editing modes for a given block tree.
 *
 * This function calculates the editing modes for each block in the tree, taking into account
 * various factors such as zoom level, sections, and synced patterns.
 *
 * @param state        The current state object.
 * @param treeClientId The client ID of the root block for the tree. Defaults to an empty string.
 * @return A Map containing the derived block editing modes, keyed by block client ID.
 */
function getDerivedBlockEditingModesForTree( state: State, treeClientId = '' ) {
	const isZoomedOut =
		( state?.zoomLevel as number ) < 100 ||
		state?.zoomLevel === 'auto-scaled';
	const derivedBlockEditingModes = new Map();

	// When there are sections, the majority of blocks are disabled,
	// so the default block editing mode is set to disabled.
	const sectionRootClientId = state.settings?.[
		sectionRootClientIdKey
	] as string;
	const sectionClientIds = state.blocks.order.get( sectionRootClientId );
	const hasDisabledBlocks = Array.from( state.blocks.blockEditingModes ).some(
		( [ , mode ] ) => mode === 'disabled'
	);
	const templatePartClientIds: string[] = [];
	const syncedPatternClientIds: string[] = [];

	state.blocks.controlledInnerBlocks.forEach( ( clientId ) => {
		const block = state.blocks.byClientId?.get( clientId );

		if ( block?.name === 'core/template-part' ) {
			templatePartClientIds.push( clientId );
		}

		if ( block?.name === 'core/block' ) {
			syncedPatternClientIds.push( clientId );
		}
	} );
	const contentOnlyTemplateLockedClientIds = Array.from(
		state.blockListSettings
	).flatMap( ( [ clientId, listSettings ] ) =>
		listSettings?.templateLock === 'contentOnly' ? [ clientId ] : []
	);

	// When in an isolated editing context (e.g., editing a template part or pattern directly),
	// don't apply contentOnly mode to nested unsynced patterns or template parts.
	const isIsolatedEditor = state.settings?.[ isIsolatedEditorKey ];

	const disableContentOnlyForUnsyncedPatterns =
		state.settings?.disableContentOnlyForUnsyncedPatterns;

	// Use array.from for better back compat. Older versions of the iterator returned
	// from `keys()` didn't have the `filter` method.
	const unsyncedPatternClientIds =
		isIsolatedEditor || disableContentOnlyForUnsyncedPatterns
			? []
			: Array.from( state.blocks.attributes.keys() ).filter(
					( clientId ) =>
						state.blocks.attributes.get( clientId )?.metadata
							?.patternName
				);
	const disableContentOnlyForTemplateParts =
		state.settings?.disableContentOnlyForTemplateParts;

	const contentOnlyParents = [
		...contentOnlyTemplateLockedClientIds,
		...unsyncedPatternClientIds,
		...( isIsolatedEditor || disableContentOnlyForTemplateParts
			? []
			: templatePartClientIds ),
	];

	traverseBlockTree( state, treeClientId, ( block ) => {
		const { clientId, name: blockName } = block;

		const hasEditedContentOnlySection = !! state.editedContentOnlySection;
		let isWithinEditedContentOnlySection = false;
		if ( hasEditedContentOnlySection ) {
			isWithinEditedContentOnlySection =
				clientId === state.editedContentOnlySection ||
				!! findParentInClientIdsList( state, clientId, [
					state.editedContentOnlySection!,
				] );

			// When a contentOnly section is being edited, all blocks outside
			// the section are disabled. This should never be overridable by any
			// other block editing modes, it helps to constrain keyboard navigation
			// to within the edited section.
			if ( ! isWithinEditedContentOnlySection ) {
				derivedBlockEditingModes.set( clientId, 'disabled' );
				return;
			}
		}

		// If the block already has an explicit block editing mode set,
		// don't override it.
		if ( state.blocks.blockEditingModes.has( clientId ) ) {
			return;
		}

		// Disabled explicit block editing modes are inherited by children.
		// It's an expensive calculation, so only do it if there are disabled blocks.
		if ( hasDisabledBlocks ) {
			// Look through parents to find one with an explicit block editing mode.
			let ancestorBlockEditingMode;
			let parent = state.blocks.parents.get( clientId );
			while ( parent !== undefined ) {
				if ( state.blocks.blockEditingModes.has( parent ) ) {
					// Checking the explicit block editing mode will be slower,
					// as the block editing mode is more likely to be set on a
					// distant ancestor.
					ancestorBlockEditingMode =
						state.blocks.blockEditingModes.get( parent );
				}
				if ( ancestorBlockEditingMode ) {
					break;
				}
				parent = state.blocks.parents.get( parent );
			}

			// If the ancestor block editing mode is disabled, it's inherited by the child.
			if ( ancestorBlockEditingMode === 'disabled' ) {
				derivedBlockEditingModes.set( clientId, 'disabled' );
				return;
			}
		}

		if ( isZoomedOut ) {
			// If the root block is the section root set its editing mode to contentOnly.
			if ( clientId === sectionRootClientId ) {
				derivedBlockEditingModes.set( clientId, 'contentOnly' );
				return;
			}

			// There are no sections, so everything else is disabled.
			if ( ! sectionClientIds?.length ) {
				derivedBlockEditingModes.set( clientId, 'disabled' );
				return;
			}

			if ( sectionClientIds.includes( clientId ) ) {
				derivedBlockEditingModes.set( clientId, 'contentOnly' );
				return;
			}

			// If zoomed out, all blocks that aren't sections or the section root are
			// disabled.
			derivedBlockEditingModes.set( clientId, 'disabled' );
			return;
		}

		if ( syncedPatternClientIds.length ) {
			// Synced pattern blocks (core/block).
			if ( syncedPatternClientIds.includes( clientId ) ) {
				// This is a synced pattern nested in another synced pattern,
				// disable the core/block itself.
				if (
					findParentInClientIdsList(
						state,
						clientId,
						syncedPatternClientIds
					)
				) {
					derivedBlockEditingModes.set( clientId, 'disabled' );
					return;
				}

				// Else do nothing, use the default block editing mode.
				return;
			}

			// Inner blocks of synced patterns.
			const parentSyncedPatternClientId = findParentInClientIdsList(
				state,
				clientId,
				syncedPatternClientIds
			);
			if ( parentSyncedPatternClientId ) {
				// This is an inner block of a synced pattern that's nested in another synced pattern,
				// disable its contents.
				if (
					findParentInClientIdsList(
						state,
						parentSyncedPatternClientId,
						syncedPatternClientIds
					)
				) {
					derivedBlockEditingModes.set( clientId, 'disabled' );
					return;
				}

				if ( hasBindings( block ) ) {
					derivedBlockEditingModes.set( clientId, 'contentOnly' );
					return;
				}

				// Synced pattern content without a binding isn't editable
				// from the instance, the user has to edit the pattern source,
				// so return 'disabled'.
				derivedBlockEditingModes.set( clientId, 'disabled' );
				return;
			}
		}

		// Set the edited section and all blocks within it to 'default', so that all changes can be made.
		if ( hasEditedContentOnlySection && isWithinEditedContentOnlySection ) {
			derivedBlockEditingModes.set( clientId, 'default' );
			// When there's an editedContentOnlySection, it overrides any modes that are usually
			// set for `contentOnlyParents`, return early to prevent continuing to code below.
			return;
		}

		// Handle `templateLock=contentOnly` blocks and unsynced patterns.
		if ( contentOnlyParents.length ) {
			const hasContentOnlyParent = !! findParentInClientIdsList(
				state,
				clientId,
				contentOnlyParents
			);
			if ( hasContentOnlyParent ) {
				if ( isContentBlock( blockName ) ) {
					derivedBlockEditingModes.set( clientId, 'contentOnly' );
				} else {
					derivedBlockEditingModes.set( clientId, 'disabled' );
				}
			}
		}
	} );

	return derivedBlockEditingModes;
}

/**
 * Updates the derived block editing modes based on added and removed blocks.
 *
 * This function handles the updating of block editing modes when blocks are added,
 * removed, or moved within the editor.
 *
 * It only returns a value when modifications are made to the block editing modes.
 *
 * @param options                    The options for updating derived block editing modes.
 * @param options.prevState          The previous state object.
 * @param options.nextState          The next state object.
 * @param [options.addedBlocks]      An array of blocks that were added.
 * @param [options.removedClientIds] An array of client IDs of blocks that were removed.
 * @return The updated derived block editing modes, or undefined if no changes were made.
 */
function getDerivedBlockEditingModesUpdates( {
	prevState,
	nextState,
	addedBlocks,
	removedClientIds,
}: {
	prevState: State;
	nextState: State;
	addedBlocks?: Array< TraversedBlock | BlockWithoutAttributes | undefined >;
	removedClientIds?: string[];
} ) {
	const prevDerivedBlockEditingModes = prevState.derivedBlockEditingModes;
	let nextDerivedBlockEditingModes:
		Map< string, BlockEditingMode > | undefined;

	// Perform removals before additions to handle cases like the `MOVE_BLOCKS_TO_POSITION` action.
	// That action removes a set of clientIds, but adds the same blocks back in a different location.
	// If removals were performed after additions, those moved clientIds would be removed incorrectly.
	removedClientIds?.forEach( ( clientId ) => {
		// The actions only receive parent block IDs for removal.
		// Recurse through the block tree to ensure all blocks are removed.
		// Specifically use the previous state, before the blocks were removed.
		traverseBlockTree( prevState, clientId, ( block ) => {
			if ( prevDerivedBlockEditingModes.has( block.clientId ) ) {
				if ( ! nextDerivedBlockEditingModes ) {
					nextDerivedBlockEditingModes = new Map(
						prevDerivedBlockEditingModes
					);
				}
				nextDerivedBlockEditingModes.delete( block.clientId );
			}
		} );
	} );

	addedBlocks?.forEach( ( addedBlock ) => {
		const updates = getDerivedBlockEditingModesForTree(
			nextState,
			// A stale client ID leaves `undefined` here, which throws as before.
			addedBlock!.clientId
		);

		if ( updates.size ) {
			if ( ! nextDerivedBlockEditingModes ) {
				nextDerivedBlockEditingModes = new Map( [
					...( prevDerivedBlockEditingModes?.size
						? prevDerivedBlockEditingModes
						: [] ),
					...updates,
				] );
			} else {
				nextDerivedBlockEditingModes = new Map( [
					...( nextDerivedBlockEditingModes?.size
						? nextDerivedBlockEditingModes
						: [] ),
					...updates,
				] );
			}
		}
	} );

	return nextDerivedBlockEditingModes;
}

/**
 * Higher-order reducer that adds derived block editing modes to the state.
 *
 * This function wraps a reducer and enhances it to handle actions that affect
 * block editing modes. It updates the derivedBlockEditingModes in the state
 * based on various actions such as adding, removing, or moving blocks, or changing
 * the editor mode.
 *
 * @param reducer The original reducer function to be wrapped.
 * @return A new reducer function that includes derived block editing modes handling.
 */
export function withDerivedBlockEditingModes( reducer: Reducer< State > ) {
	return ( state: State, action: Action ) => {
		const nextState = reducer( state, action );

		// An exception is needed here to still recompute the block editing modes when
		// the editor mode changes since the editor mode isn't stored within the
		// block editor state and changing it won't trigger an altered new state.
		if ( action.type !== 'SET_EDITOR_MODE' && nextState === state ) {
			return state;
		}

		switch ( action.type ) {
			case 'REMOVE_BLOCKS': {
				const nextDerivedBlockEditingModes =
					getDerivedBlockEditingModesUpdates( {
						prevState: state,
						nextState,
						removedClientIds: action.clientIds,
					} );

				if ( nextDerivedBlockEditingModes ) {
					return {
						...nextState,
						derivedBlockEditingModes:
							nextDerivedBlockEditingModes ??
							state.derivedBlockEditingModes,
					};
				}
				break;
			}
			case 'RECEIVE_BLOCKS':
			case 'INSERT_BLOCKS': {
				const nextDerivedBlockEditingModes =
					getDerivedBlockEditingModesUpdates( {
						prevState: state,
						nextState,
						addedBlocks: action.blocks,
					} );

				if ( nextDerivedBlockEditingModes ) {
					return {
						...nextState,
						derivedBlockEditingModes:
							nextDerivedBlockEditingModes ??
							state.derivedBlockEditingModes,
					};
				}
				break;
			}
			case 'UPDATE_BLOCK_ATTRIBUTES': {
				// Handle unsynced patterns which indicate their contentOnly-ness via
				// the `attributes.metadata.patternName` property.
				// Check when this is added or removed and update blockEditingModes.
				const disableContentOnlyForUnsyncedPatterns =
					nextState.settings?.disableContentOnlyForUnsyncedPatterns;

				if ( disableContentOnlyForUnsyncedPatterns ) {
					break;
				}

				const addedBlocks: Array< TreeBlock | undefined > = [];
				const removedClientIds: string[] = [];

				const updates = getAttributeUpdates(
					state.blocks.attributes,
					action
				);
				for ( const [ clientId, attributes ] of updates ) {
					if (
						// patternName is switching from falsy to truthy, indicating
						// this block is becoming an unsynced pattern.
						attributes.metadata?.patternName &&
						! state.blocks.attributes.get( clientId )?.metadata
							?.patternName
					) {
						addedBlocks.push(
							nextState.blocks.tree.get( clientId ) as
								TreeBlock | undefined
						);
					} else if (
						// patternName is switching from truthy to falsy, this block is becoming
						// a regular block but was an unsynced pattern.
						// Check that `metadata` is part of the included attributes, as
						// `updateBlockAttributes` merges attributes, if it isn't present
						// the previous `metadata` would be retained. It can be present
						// but undefined, which removes it.
						Object.hasOwn( attributes, 'metadata' ) &&
						! attributes.metadata?.patternName &&
						state.blocks.attributes.get( clientId )?.metadata
							?.patternName
					) {
						// Include it in 'removedClientIds'.
						removedClientIds.push( clientId );
					}
				}

				if ( ! addedBlocks?.length && ! removedClientIds?.length ) {
					break;
				}

				const nextDerivedBlockEditingModes =
					getDerivedBlockEditingModesUpdates( {
						prevState: state,
						nextState,
						addedBlocks,
						removedClientIds,
					} );

				if ( nextDerivedBlockEditingModes ) {
					return {
						...nextState,
						derivedBlockEditingModes:
							nextDerivedBlockEditingModes ??
							state.derivedBlockEditingModes,
					};
				}

				break;
			}
			case 'UPDATE_BLOCK_LIST_SETTINGS': {
				// Handle the addition and removal of contentOnly template locked blocks.
				const addedBlocks: Array< TreeBlock | undefined > = [];
				const removedClientIds: string[] = [];

				const updates =
					typeof action.clientId === 'string'
						? { [ action.clientId ]: action.settings }
						: action.clientId;

				for ( const clientId in updates ) {
					const isNewContentOnlyBlock =
						state.blockListSettings.get( clientId )
							?.templateLock !== 'contentOnly' &&
						nextState.blockListSettings.get( clientId )
							?.templateLock === 'contentOnly';

					const wasContentOnlyBlock =
						state.blockListSettings.get( clientId )
							?.templateLock === 'contentOnly' &&
						nextState.blockListSettings.get( clientId )
							?.templateLock !== 'contentOnly';

					if ( isNewContentOnlyBlock ) {
						addedBlocks.push(
							nextState.blocks.tree.get( clientId ) as
								TreeBlock | undefined
						);
					} else if ( wasContentOnlyBlock ) {
						removedClientIds.push( clientId );
					}
				}

				if ( ! addedBlocks.length && ! removedClientIds.length ) {
					break;
				}

				const nextDerivedBlockEditingModes =
					getDerivedBlockEditingModesUpdates( {
						prevState: state,
						nextState,
						addedBlocks,
						removedClientIds,
					} );

				if ( nextDerivedBlockEditingModes ) {
					return {
						...nextState,
						derivedBlockEditingModes:
							nextDerivedBlockEditingModes ??
							state.derivedBlockEditingModes,
					};
				}
				break;
			}
			case 'SET_BLOCK_EDITING_MODE':
			case 'UNSET_BLOCK_EDITING_MODE':
			case 'SET_HAS_CONTROLLED_INNER_BLOCKS': {
				const updatedBlock = getBlockTreeBlock(
					nextState,
					action.clientId
				);

				// The block might have been removed in which case it'll be
				// handled by the `REMOVE_BLOCKS` action.
				if ( ! updatedBlock ) {
					break;
				}

				const nextDerivedBlockEditingModes =
					getDerivedBlockEditingModesUpdates( {
						prevState: state,
						nextState,
						removedClientIds: [ action.clientId ],
						addedBlocks: [ updatedBlock ],
					} );

				if ( nextDerivedBlockEditingModes ) {
					return {
						...nextState,
						derivedBlockEditingModes:
							nextDerivedBlockEditingModes ??
							state.derivedBlockEditingModes,
					};
				}
				break;
			}
			case 'REPLACE_BLOCKS': {
				const nextDerivedBlockEditingModes =
					getDerivedBlockEditingModesUpdates( {
						prevState: state,
						nextState,
						addedBlocks: action.blocks,
						removedClientIds: action.clientIds,
					} );

				if ( nextDerivedBlockEditingModes ) {
					return {
						...nextState,
						derivedBlockEditingModes:
							nextDerivedBlockEditingModes ??
							state.derivedBlockEditingModes,
					};
				}
				break;
			}
			case 'REPLACE_INNER_BLOCKS': {
				// Get the clientIds of the blocks that are being replaced
				// from the old state, before they were removed.
				const removedClientIds = state.blocks.order.get(
					action.rootClientId
				);
				const nextDerivedBlockEditingModes =
					getDerivedBlockEditingModesUpdates( {
						prevState: state,
						nextState,
						addedBlocks: action.blocks,
						removedClientIds,
					} );
				if ( nextDerivedBlockEditingModes ) {
					return {
						...nextState,
						derivedBlockEditingModes:
							nextDerivedBlockEditingModes ??
							state.derivedBlockEditingModes,
					};
				}
				break;
			}
			case 'MOVE_BLOCKS_TO_POSITION': {
				const addedBlocks = action.clientIds.map( ( clientId ) => {
					return nextState.blocks.byClientId.get( clientId );
				} );
				const nextDerivedBlockEditingModes =
					getDerivedBlockEditingModesUpdates( {
						prevState: state,
						nextState,
						addedBlocks,
						removedClientIds: action.clientIds,
					} );

				if ( nextDerivedBlockEditingModes ) {
					return {
						...nextState,
						derivedBlockEditingModes:
							nextDerivedBlockEditingModes ??
							state.derivedBlockEditingModes,
					};
				}
				break;
			}
			case 'UPDATE_SETTINGS': {
				// Recompute the entire tree if the section root,
				// the effective disableContentOnlyForUnsyncedPatterns value,
				// the isIsolatedEditor value, or the
				// disableContentOnlyForTemplateParts value changes.
				// These are all values that affect the computation.
				if (
					state?.settings?.[ sectionRootClientIdKey ] !==
						nextState?.settings?.[ sectionRootClientIdKey ] ||
					!! state?.settings
						?.disableContentOnlyForUnsyncedPatterns !==
						!! nextState?.settings
							?.disableContentOnlyForUnsyncedPatterns ||
					!! state?.settings?.[ isIsolatedEditorKey ] !==
						!! nextState?.settings?.[ isIsolatedEditorKey ] ||
					!! state?.settings?.disableContentOnlyForTemplateParts !==
						!! nextState?.settings
							?.disableContentOnlyForTemplateParts
				) {
					return {
						...nextState,
						derivedBlockEditingModes:
							getDerivedBlockEditingModesForTree( nextState ),
					};
				}
				break;
			}
			case 'RESET_BLOCKS':
			case 'EDIT_CONTENT_ONLY_SECTION':
			case 'SET_EDITOR_MODE':
			case 'RESET_ZOOM_LEVEL':
			case 'SET_ZOOM_LEVEL': {
				// Recompute the entire tree if the editor mode or zoom level changes,
				// or if all the blocks are reset.
				return {
					...nextState,
					derivedBlockEditingModes:
						getDerivedBlockEditingModesForTree( nextState ),
				};
			}
		}

		// If there's no change, the derivedBlockEditingModes from the previous
		// state need to be preserved.
		nextState.derivedBlockEditingModes =
			state?.derivedBlockEditingModes ?? new Map();

		return nextState;
	};
}

function withAutomaticChangeReset( reducer: Reducer< State > ) {
	return ( state: State | undefined, action: Action ) => {
		const nextState = reducer( state, action );

		if ( ! state ) {
			return nextState;
		}

		// Take over the last value without creating a new reference.
		nextState.automaticChangeStatus = state.automaticChangeStatus;

		if ( action.type === 'MARK_AUTOMATIC_CHANGE' ) {
			return {
				...nextState,
				automaticChangeStatus: 'pending',
			};
		}

		if (
			action.type === 'MARK_AUTOMATIC_CHANGE_FINAL' &&
			state.automaticChangeStatus === 'pending'
		) {
			return {
				...nextState,
				automaticChangeStatus: 'final',
			};
		}

		// If there's a change that doesn't affect blocks or selection, maintain
		// the current status.
		if (
			nextState.blocks === state.blocks &&
			nextState.selection === state.selection
		) {
			return nextState;
		}

		// As long as the state is not final, ignore any selection changes.
		if (
			nextState.automaticChangeStatus !== 'final' &&
			nextState.selection !== state.selection
		) {
			return nextState;
		}

		// Reset the status if blocks change or selection changes (when status is final).
		return {
			...nextState,
			automaticChangeStatus: undefined,
		};
	};
}

/**
 * Reconciles per-block selections after block or selection changes. Removes
 * missing blocks and descendants of selected blocks and derives the selected
 * IDs in document order.
 *
 * @param reducer Original state reducer.
 * @return Reducer that also updates the selected client IDs and selection start/end.
 */
function withOrderedBlockSelection(
	reducer: Reducer< State >
): Reducer< State > {
	return ( state, action ) => {
		const nextState = reducer( state, action );
		const current = nextState.selection;
		const perBlockClientIds = current.perBlockSelectionClientIds;

		if (
			! perBlockClientIds ||
			( state?.blocks.order === nextState.blocks.order &&
				state.selection === current )
		) {
			return nextState;
		}

		const uniqueIds = new Set( perBlockClientIds );
		const orderedIds: string[] = [];
		const collectSelectedClientIds = ( rootClientId: string ) => {
			for ( const id of nextState.blocks.order.get( rootClientId ) ??
				[] ) {
				if ( uniqueIds.has( id ) ) {
					orderedIds.push( id );
				} else {
					collectSelectedClientIds( id );
				}
			}
		};
		collectSelectedClientIds( '' );

		// Filter the per-block IDs against the IDs found in the block tree.
		// Keep selection order so the last selected block sets the start and end.
		const orderedIdSet = new Set( orderedIds );
		const selectedIds = [ ...uniqueIds ].filter( ( id ) =>
			orderedIdSet.has( id )
		);
		const clientId = selectedIds[ selectedIds.length - 1 ];
		const selectedBlock = clientId ? { clientId } : {};

		const {
			selectionRangeClientIds: rangeIds,
			selectionStart,
			selectionEnd,
		} = current;
		let startId = selectionStart.clientId;
		let endId = selectionEnd.clientId;
		let selectedRange: string[] | undefined;
		let isRangeOnly = false;

		if ( rangeIds && state ) {
			const startRemains = !! startId && orderedIdSet.has( startId );
			const endRemains = !! endId && orderedIdSet.has( endId );

			if ( ! startRemains || ! endRemains ) {
				// Use the old range direction to move a removed start or end
				// inward to a block still selected by the range.
				const previousStart =
					state.selection.selectionStart.clientId ?? '';
				const previousEnd = state.selection.selectionEnd.clientId ?? '';
				const previousRoot = state.blocks.parents.get( previousStart );
				const previousSiblings =
					previousRoot !== undefined
						? ( state.blocks.order.get( previousRoot ) ?? [] )
						: [];
				const isBackward =
					previousSiblings.indexOf( previousStart ) >
					previousSiblings.indexOf( previousEnd );

				const remainingId =
					( startRemains && startId ) || ( endRemains && endId );
				const root = remainingId
					? nextState.blocks.parents.get( remainingId )
					: previousRoot;
				const rangeIdSet = new Set( rangeIds );
				const remainingRange =
					root !== undefined
						? ( nextState.blocks.order
								.get( root )
								?.filter(
									( id ) =>
										rangeIdSet.has( id ) &&
										orderedIdSet.has( id )
								) ?? [] )
						: [];

				if ( isBackward ) {
					remainingRange.reverse();
				}

				startId = startRemains ? startId : remainingRange[ 0 ];
				endId = endRemains
					? endId
					: remainingRange[ remainingRange.length - 1 ];
			}
		}

		if (
			rangeIds &&
			startId &&
			endId &&
			orderedIdSet.has( startId ) &&
			orderedIdSet.has( endId )
		) {
			const rootClientId = nextState.blocks.parents.get( startId );
			const siblings =
				( rootClientId !== undefined &&
					nextState.blocks.order.get( rootClientId ) ) ||
				[];
			const startIndex = siblings.indexOf( startId );
			const endIndex = siblings.indexOf( endId );

			if ( startIndex !== -1 && endIndex !== -1 ) {
				// Keep the range adjustable after a block is removed from it.
				selectedRange = rangeIds.filter( ( id ) =>
					orderedIdSet.has( id )
				);

				// An ordinary range includes every sibling between the start and end.
				// Only switch if it would keep exactly the same blocks selected.
				const from = Math.min( startIndex, endIndex );
				const to = Math.max( startIndex, endIndex );
				isRangeOnly =
					orderedIds.length === selectedRange.length &&
					orderedIds.length === to - from + 1 &&
					siblings
						.slice( from, to + 1 )
						.every( ( id ) => orderedIdSet.has( id ) );
			}
		}

		const hasPerBlockSelection = orderedIds.length > 1 && ! isRangeOnly;
		const nextSelection = {
			selectionStart: selectedRange
				? { clientId: startId }
				: selectedBlock,
			selectionEnd: selectedRange ? { clientId: endId } : selectedBlock,
			...( hasPerBlockSelection && {
				perBlockSelectionClientIds: selectedIds,
				orderedSelectionClientIds: orderedIds,
				...( selectedRange && {
					selectionRangeClientIds: selectedRange,
				} ),
			} ),
		};

		const reconciledSelection =
			state && fastDeepEqual( state.selection, nextSelection )
				? state.selection
				: nextSelection;
		return reconciledSelection === current
			? nextState
			: { ...nextState, selection: reconciledSelection };
	};
}

export default pipe(
	withDerivedBlockEditingModes,
	withOrderedBlockSelection,
	withAutomaticChangeReset
)( combinedReducers ) as Reducer< State >;
