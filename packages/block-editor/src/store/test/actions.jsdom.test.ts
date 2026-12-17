import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import deepFreeze from 'deep-freeze';
import { speak } from '@wordpress/a11y';
import { createRegistry } from '@wordpress/data';
import {
	getBlockTypes,
	unregisterBlockType,
	registerBlockType,
	createBlock,
	setDefaultBlockName,
	privateApis as blocksPrivateApis,
	store as blocksStore,
} from '@wordpress/blocks';
import type { Block, BlockConfiguration } from '@wordpress/blocks';
import * as selectors from '../selectors';
import reducer from '../reducer';
import * as actions from '../actions';
import { store as blockEditorStore } from '..';
import { STORE_NAME as blockEditorStoreName } from '../../store/constants';
import { unlock } from '../../lock-unlock';
import type { BlockEditorThunkArgs, InserterMediaCategory } from '../types';

vi.mock( import( '@wordpress/a11y' ), () => ( { speak: vi.fn() } ) );

const { editableRootKey } = unlock( blocksPrivateApis );

const noop = () => undefined;

// The depth limit stops at recursive types such as block templates.
type DeepPartial<
	T,
	Depth extends unknown[] = [],
> = Depth[ 'length' ] extends 7
	? T
	: T extends ( ...args: never[] ) => unknown
		? T
		: T extends Node
			? T
			: T extends Map< infer K, infer V >
				? Map< K, DeepPartial< V, [ ...Depth, unknown ] > >
				: T extends object
					? {
							[ P in keyof T ]?: DeepPartial<
								T[ P ],
								[ ...Depth, unknown ]
							>;
						}
					: T;

/*
 * Fixtures set only the fields the action under test reads, and stub the
 * functions it never calls, so this marks the deliberately partial objects.
 */
function partial< T >( fixture: DeepPartial< T > ) {
	return fixture as T;
}

type MockDispatch = Mock & Record< string, Mock >;

/*
 * Thunk tests pass mocked selectors and dispatchers that cover only what the
 * action under test calls.
 */
function thunkArgs( args: Record< string, unknown > ) {
	return args as unknown as BlockEditorThunkArgs;
}

const {
	clearSelectedBlock,
	insertBlock,
	insertBlocks,
	mergeBlocks,
	moveBlocksToPosition,
	multiSelect,
	removeBlock,
	removeBlocks,
	replaceBlock,
	replaceBlocks,
	replaceInnerBlocks,
	resetBlocks,
	selectBlock,
	showInsertionPoint,
	startMultiSelect,
	startTyping,
	stopMultiSelect,
	stopTyping,
	startDraggingBlocks,
	stopDraggingBlocks,
	toggleBlockMode,
	toggleSelection,
	updateBlock,
	updateBlockAttributes,
	updateBlockListSettings,
	updateSettings,
	validateBlocksToTemplate,
	__unstableMarkNextChangeAsNotPersistent,
	registerInserterMediaCategory,
	setBlockEditingMode,
	unsetBlockEditingMode,
} = actions;

describe( 'actions', () => {
	const defaultBlockSettings = partial< BlockConfiguration >( {
		apiVersion: 3,
		attributes: {
			content: {},
		},
		save: () => 'Saved',
		category: 'text',
		title: 'block title',
	} );

	describe( 'resetBlocks', () => {
		it( 'should dispatch the RESET_BLOCKS action', () => {
			const dispatch = vi.fn() as MockDispatch;
			const blocks: Block[] = [];
			resetBlocks( blocks )( thunkArgs( { dispatch } ) );
			expect( dispatch ).toHaveBeenCalledWith( {
				type: 'RESET_BLOCKS',
				blocks,
			} );
		} );
	} );

	describe( 'updateBlockAttributes', () => {
		it( 'should return the UPDATE_BLOCK_ATTRIBUTES action (string)', () => {
			const clientId = 'myclientid';
			const attributes = {};
			const result = updateBlockAttributes( clientId, attributes );
			expect( result ).toEqual( {
				type: 'UPDATE_BLOCK_ATTRIBUTES',
				clientIds: [ clientId ],
				attributes,
				options: { uniqueByBlock: false },
			} );
		} );

		it( 'should return the UPDATE_BLOCK_ATTRIBUTES action (array)', () => {
			const clientIds = [ 'myclientid' ];
			const attributes = {};
			const result = updateBlockAttributes( clientIds, attributes );
			expect( result ).toEqual( {
				type: 'UPDATE_BLOCK_ATTRIBUTES',
				clientIds,
				attributes,
				options: { uniqueByBlock: false },
			} );
		} );

		it( 'should fold boolean uniqueByBlock option into an object', () => {
			const clientId = 'myclientid';
			const attributes = {};
			const result = updateBlockAttributes( clientId, attributes, true );
			expect( result ).toEqual( {
				type: 'UPDATE_BLOCK_ATTRIBUTES',
				clientIds: [ clientId ],
				attributes,
				options: { uniqueByBlock: true },
			} );
		} );
	} );

	describe( 'updateBlock', () => {
		it( 'should return the UPDATE_BLOCK action', () => {
			const clientId = 'myclientid';
			const updates = {};
			const result = updateBlock( clientId, updates );
			expect( result ).toEqual( {
				type: 'UPDATE_BLOCK',
				clientId,
				updates,
			} );
		} );

		it( 'should warn when innerBlocks is passed', () => {
			updateBlock( 'myclientid', {
				// @ts-expect-error `innerBlocks` is not a supported update key.
				innerBlocks: [],
			} );

			expect( console ).toHaveWarnedWith(
				'Passing `innerBlocks` to `updateBlock` is not supported and will be ignored. Use `replaceInnerBlocks` instead.'
			);
		} );
	} );

	describe( 'selectBlock', () => {
		it( 'should return the SELECT_BLOCK action', () => {
			const clientId = 'myclientid';
			const result = selectBlock( clientId, -1 );
			expect( result ).toEqual( {
				type: 'SELECT_BLOCK',
				initialPosition: -1,
				clientId,
			} );
		} );
	} );

	describe( 'startMultiSelect', () => {
		it( 'should return the START_MULTI_SELECT', () => {
			expect( startMultiSelect() ).toEqual( {
				type: 'START_MULTI_SELECT',
			} );
		} );
	} );

	describe( 'stopMultiSelect', () => {
		it( 'should return the Stop_MULTI_SELECT', () => {
			expect( stopMultiSelect() ).toEqual( {
				type: 'STOP_MULTI_SELECT',
			} );
		} );
	} );
	describe( 'multiSelect', () => {
		it( 'should dispatch MULTI_SELECT action if blocks have the same root client id', () => {
			const start = 'start';
			const end = 'end';
			const select = {
				getBlockRootClientId() {
					return 'parent'; // For all client IDs.
				},
				getSelectedBlockCount() {
					return 0;
				},
				getMultiSelectedBlockClientIds() {
					return [];
				},
				getClientIdsOfDescendants() {
					return [];
				},
			};
			const dispatch = vi.fn() as MockDispatch;

			multiSelect( start, end )( thunkArgs( { select, dispatch } ) );

			expect( dispatch ).toHaveBeenCalledWith( {
				type: 'MULTI_SELECT',
				start,
				end,
				initialPosition: 0,
			} );
		} );

		it( 'should do nothing if blocks have different root client ids', () => {
			const start = 'start';
			const end = 'end';
			const select = {
				getBlockRootClientId( clientId: string ) {
					switch ( clientId ) {
						case start:
							return 'parent';
						case end:
							return 'another parent';
						default:
							return null;
					}
				},
				getSelectedBlockCount() {
					return 0;
				},
			};
			const dispatch = vi.fn() as MockDispatch;

			multiSelect( start, end )( thunkArgs( { select, dispatch } ) );

			expect( dispatch ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'clearSelectedBlock', () => {
		it( 'should return CLEAR_SELECTED_BLOCK action', () => {
			expect( clearSelectedBlock() ).toEqual( {
				type: 'CLEAR_SELECTED_BLOCK',
			} );
		} );
	} );

	describe( 'replaceBlock', () => {
		it( 'should dispatch the REPLACE_BLOCKS action if the new block can be inserted in the destination root block', () => {
			const block = partial< Block >( {
				clientId: 'ribs',
				name: 'core/test-block',
			} );

			const select = {
				getSettings: () => null,
				getSelectedBlockClientId: () => null,
				getBlockRootClientId: () => null,
				canInsertBlockType: () => true,
				getBlockCount: () => 1,
			};
			const dispatch = vi.fn() as MockDispatch;
			dispatch.ensureDefaultBlock = vi.fn();
			const registry = createRegistry();

			replaceBlock(
				'chicken',
				block
			)( thunkArgs( { select, dispatch, registry } ) );

			expect( dispatch ).toHaveBeenCalledWith( {
				type: 'REPLACE_BLOCKS',
				clientIds: [ 'chicken' ],
				blocks: [ block ],
				time: expect.any( Number ),
				initialPosition: 0,
			} );
		} );
	} );

	describe( 'replaceBlocks', () => {
		it( 'should not dispatch the REPLACE_BLOCKS action if the replacement is not possible', () => {
			const blocks = partial< Block[] >( [
				{
					clientId: 'ribs',
					name: 'core/test-ribs',
				},
				{
					clientId: 'chicken',
					name: 'core/test-chicken',
				},
			] );

			const select = {
				getSettings: () => null,
				getSelectedBlockClientId: () => null,
				getBlockRootClientId: () => null,
				canInsertBlockType: ( clientId: string ) => {
					switch ( clientId ) {
						case 'core/test-ribs':
							return true;
						case 'core/test-chicken':
						default:
							return false;
					}
				},
			};
			const dispatch = vi.fn() as MockDispatch;

			replaceBlocks(
				[ 'chicken' ],
				blocks
			)( thunkArgs( { select, dispatch } ) );

			expect( dispatch ).not.toHaveBeenCalled();
		} );

		it( 'should dispatch the REPLACE_BLOCKS action if the all the replacement blocks can be inserted in the parent block', () => {
			const blocks = partial< Block[] >( [
				{
					clientId: 'ribs',
					name: 'core/test-ribs',
				},
				{
					clientId: 'chicken',
					name: 'core/test-chicken',
				},
			] );

			const select = {
				getSettings: () => null,
				getSelectedBlockClientId: () => null,
				getBlockRootClientId: () => null,
				canInsertBlockType: () => true,
				getBlockCount: () => 1,
			};
			const dispatch = vi.fn() as MockDispatch;
			dispatch.ensureDefaultBlock = vi.fn();
			const registry = createRegistry();

			replaceBlocks(
				[ 'chicken' ],
				blocks
			)( thunkArgs( { select, dispatch, registry } ) );

			expect( dispatch ).toHaveBeenCalledWith( {
				type: 'REPLACE_BLOCKS',
				clientIds: [ 'chicken' ],
				blocks,
				time: expect.any( Number ),
				initialPosition: 0,
			} );
		} );

		it( 'should pass patternName through metadata to REPLACE_BLOCKS action', () => {
			const blocks = partial< Block[] >( [
				{
					clientId: 'ribs',
					name: 'core/test-ribs',
				},
				{
					clientId: 'chicken',
					name: 'core/test-chicken',
				},
			] );

			const meta = { patternName: 'core/chicken-ribs-pattern' };

			const select = {
				getSettings: () => null,
				getSelectedBlockClientId: () => null,
				getBlockRootClientId: () => null,
				canInsertBlockType: () => true,
				getBlockCount: () => 1,
			};
			const dispatch = vi.fn() as MockDispatch;
			dispatch.ensureDefaultBlock = vi.fn();
			const registry = createRegistry();

			replaceBlocks(
				[ 'chicken' ],
				blocks,
				null,
				null,
				meta
			)( thunkArgs( { select, dispatch, registry } ) );

			expect( dispatch ).toHaveBeenCalledWith( {
				type: 'REPLACE_BLOCKS',
				clientIds: [ 'chicken' ],
				blocks,
				time: expect.any( Number ),
				indexToSelect: null,
				initialPosition: null,
				meta: { patternName: 'core/chicken-ribs-pattern' },
			} );
		} );
	} );

	describe( 'insertBlock', () => {
		it( 'should yield the INSERT_BLOCKS action', () => {
			const block = partial< Block >( {
				clientId: 'ribs',
				name: 'core/test-block',
			} );
			const index = 5;

			const select = {
				getSettings: () => null,
				getSelectedBlockClientId: () => null,
				canInsertBlockType: () => true,
			};
			const dispatch = vi.fn() as MockDispatch;

			insertBlock(
				block,
				index,
				'testclientid',
				true
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch ).toHaveBeenCalledWith( {
				type: 'INSERT_BLOCKS',
				blocks: [ block ],
				index,
				rootClientId: 'testclientid',
				time: expect.any( Number ),
				updateSelection: true,
				initialPosition: 0,
			} );
		} );
	} );

	describe( 'insertBlocks', () => {
		afterEach( () => {
			getBlockTypes().forEach( ( block ) => {
				unregisterBlockType( block.name );
			} );
		} );

		it( 'should apply block type templates to empty blocks', () => {
			registerBlockType(
				'core/test-container',
				partial< BlockConfiguration >( {
					...defaultBlockSettings,
					template: [ [ 'core/test-item', { content: 'chicken' } ] ],
				} )
			);
			registerBlockType( 'core/test-item', defaultBlockSettings );

			const containerBlock = createBlock( 'core/test-container' );
			const select = {
				getSettings: () => null,
				getSelectedBlockClientId: () => null,
				canInsertBlockType: () => true,
			};
			const dispatch = vi.fn() as MockDispatch;

			insertBlocks(
				[ containerBlock ],
				5,
				'testrootid',
				false
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch ).toHaveBeenCalledWith(
				expect.objectContaining( {
					type: 'INSERT_BLOCKS',
					blocks: [
						expect.objectContaining( {
							name: 'core/test-container',
							innerBlocks: [
								expect.objectContaining( {
									name: 'core/test-item',
									attributes: expect.objectContaining( {
										content: 'chicken',
									} ),
									innerBlocks: [],
								} ),
							],
						} ),
					],
				} )
			);
		} );

		it( 'selects the first inner leaf block when the block type opts in', () => {
			registerBlockType(
				'core/test-container',
				partial< BlockConfiguration >( {
					...defaultBlockSettings,
					template: [ [ 'core/test-item', { foo: 42 } ] ],
					templateInsertUpdatesSelection: true,
				} )
			);
			registerBlockType( 'core/test-item', defaultBlockSettings );

			const containerBlock = createBlock( 'core/test-container' );
			const select = {
				getSettings: () => null,
				// The insertion selects the inserted block.
				getSelectedBlockClientId: () => containerBlock.clientId,
				getBlockName: () => 'core/test-container',
				canInsertBlockType: () => true,
			};
			const dispatch = vi.fn() as MockDispatch;
			dispatch.selectBlock = vi.fn();
			dispatch.selectionChange = vi.fn();

			insertBlocks(
				[ containerBlock ],
				5,
				'testrootid',
				true,
				0
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			const insertedBlocks = dispatch.mock.calls[ 0 ][ 0 ].blocks;
			expect( dispatch.selectBlock ).toHaveBeenCalledWith(
				insertedBlocks[ 0 ].innerBlocks[ 0 ].clientId,
				0
			);
		} );

		it( 'selects the start of an inserted editable root block text', () => {
			registerBlockType(
				'core/test-host',
				partial< BlockConfiguration >( {
					...defaultBlockSettings,
					attributes: { content: { source: 'rich-text' } },
					[ editableRootKey ]: true,
				} )
			);

			const block = createBlock( 'core/test-host' );
			const select = {
				getSettings: () => null,
				getSelectedBlockClientId: () => block.clientId,
				getBlockName: () => 'core/test-host',
				canInsertBlockType: () => true,
			};
			const dispatch = vi.fn() as MockDispatch;
			dispatch.selectionChange = vi.fn();

			insertBlocks(
				[ block ],
				0,
				undefined,
				true,
				0
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch.selectionChange ).toHaveBeenCalledWith(
				block.clientId,
				'content',
				0,
				0
			);

			// A block that does not opt in is left to place its own caret,
			// since the store cannot know which field it focuses.
			dispatch.selectionChange.mockClear();
			select.getBlockName = () => 'core/test-item';
			registerBlockType(
				'core/test-item',
				partial< BlockConfiguration >( {
					...defaultBlockSettings,
					attributes: { content: { source: 'rich-text' } },
				} )
			);
			insertBlocks(
				[ createBlock( 'core/test-item' ) ],
				0,
				undefined,
				true,
				0
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);
			expect( dispatch.selectionChange ).not.toHaveBeenCalled();
		} );

		it( 'should not apply block type templates to blocks with inner blocks', () => {
			registerBlockType(
				'core/test-container',
				partial< BlockConfiguration >( {
					...defaultBlockSettings,
					template: [ [ 'core/test-item', { content: 'chicken' } ] ],
				} )
			);
			registerBlockType( 'core/test-item', defaultBlockSettings );

			const containerBlock = createBlock( 'core/test-container', {}, [
				createBlock( 'core/test-item', { content: 'ribs' } ),
			] );
			const select = {
				getSettings: () => null,
				getSelectedBlockClientId: () => null,
				canInsertBlockType: () => true,
			};
			const dispatch = vi.fn() as MockDispatch;

			insertBlocks(
				[ containerBlock ],
				5,
				'testrootid',
				false
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch ).toHaveBeenCalledWith(
				expect.objectContaining( {
					blocks: [ containerBlock ],
				} )
			);
		} );

		it( 'should leave a nested occurrence of the same block type empty', () => {
			registerBlockType(
				'core/test-container',
				partial< BlockConfiguration >( {
					...defaultBlockSettings,
					template: [
						[ 'core/test-item' ],
						[ 'core/test-container' ],
					],
				} )
			);
			registerBlockType( 'core/test-item', defaultBlockSettings );

			const containerBlock = createBlock( 'core/test-container' );
			const select = {
				getSettings: () => null,
				getSelectedBlockClientId: () => null,
				canInsertBlockType: () => true,
			};
			const dispatch = vi.fn() as MockDispatch;

			insertBlocks(
				[ containerBlock ],
				5,
				'testrootid',
				false
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch ).toHaveBeenCalledWith(
				expect.objectContaining( {
					type: 'INSERT_BLOCKS',
					blocks: [
						expect.objectContaining( {
							name: 'core/test-container',
							innerBlocks: [
								expect.objectContaining( {
									name: 'core/test-item',
									innerBlocks: [],
								} ),
								expect.objectContaining( {
									name: 'core/test-container',
									innerBlocks: [],
								} ),
							],
						} ),
					],
				} )
			);
		} );

		it( 'should filter the allowed blocks in INSERT_BLOCKS action', () => {
			const ribsBlock = {
				clientId: 'ribs',
				name: 'core/test-ribs',
			};
			const chickenBlock = {
				clientId: 'chicken',
				name: 'core/test-chicken',
			};
			const chickenRibsBlock = {
				clientId: 'chicken-ribs',
				name: 'core/test-chicken-ribs',
			};
			const blocks = partial< Block[] >( [
				ribsBlock,
				chickenBlock,
				chickenRibsBlock,
			] );

			const select = {
				getSettings: () => null,
				getSelectedBlockClientId: () => null,
				canInsertBlockType: ( clientId: string ) => {
					switch ( clientId ) {
						case 'core/test-ribs':
							return true;
						case 'core/test-chicken':
							return false;
						case 'core/test-chicken-ribs':
							return true;
						default:
							return false;
					}
				},
			};
			const dispatch = vi.fn() as MockDispatch;

			insertBlocks(
				blocks,
				5,
				'testrootid',
				false
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch ).toHaveBeenCalledWith( {
				type: 'INSERT_BLOCKS',
				blocks: [ ribsBlock, chickenRibsBlock ],
				index: 5,
				rootClientId: 'testrootid',
				time: expect.any( Number ),
				updateSelection: false,
				initialPosition: null,
			} );
		} );

		it( 'does not dispatch INSERT_BLOCKS action if all the blocks are impossible to insert', () => {
			const ribsBlock = {
				clientId: 'ribs',
				name: 'core/test-ribs',
			};
			const chickenBlock = {
				clientId: 'chicken',
				name: 'core/test-chicken',
			};
			const blocks = partial< Block[] >( [ ribsBlock, chickenBlock ] );

			const select = {
				getSettings: () => null,
				getSelectedBlockClientId: () => null,
				canInsertBlockType: () => false,
			};
			const dispatch = vi.fn() as MockDispatch;

			insertBlocks(
				blocks,
				5,
				'testrootid',
				false
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch ).not.toHaveBeenCalled();
		} );

		it( 'should pass patternName through metadata to INSERT_BLOCKS action', () => {
			const ribsBlock = {
				clientId: 'ribs',
				name: 'core/test-ribs',
			};
			const chickenBlock = {
				clientId: 'chicken',
				name: 'core/test-chicken',
			};
			const chickenRibsBlock = {
				clientId: 'chicken-ribs',
				name: 'core/test-chicken-ribs',
			};
			const blocks = partial< Block[] >( [
				ribsBlock,
				chickenBlock,
				chickenRibsBlock,
			] );
			const meta = { patternName: 'core/chicken-ribs-pattern' };

			const select = {
				getSettings: () => null,
				getSelectedBlockClientId: () => null,
				canInsertBlockType: ( clientId: string ) => {
					switch ( clientId ) {
						case 'core/test-ribs':
							return true;
						case 'core/test-chicken':
							return false;
						case 'core/test-chicken-ribs':
							return true;
						default:
							return false;
					}
				},
			};
			const dispatch = vi.fn() as MockDispatch;

			insertBlocks(
				blocks,
				5,
				'testrootid',
				false,
				0,
				meta
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch ).toHaveBeenCalledWith( {
				type: 'INSERT_BLOCKS',
				blocks: [ ribsBlock, chickenRibsBlock ],
				index: 5,
				rootClientId: 'testrootid',
				time: expect.any( Number ),
				updateSelection: false,
				initialPosition: null,
				meta: { patternName: 'core/chicken-ribs-pattern' },
			} );
		} );
	} );

	describe( 'showInsertionPoint', () => {
		it( 'should return the SHOW_INSERTION_POINT action', () => {
			expect( showInsertionPoint() ).toEqual( {
				type: 'SHOW_INSERTION_POINT',
			} );
		} );
	} );

	describe( 'removeBlocks', () => {
		it( 'should dispatch REMOVE_BLOCKS action', () => {
			const clientId = 'clientId';
			const clientIds = [ clientId ];

			const select = {
				getBlockRootClientId: () => undefined,
				canRemoveBlocks: () => true,
				getBlockRemovalRules: () => false,
			};
			const dispatch = Object.assign( vi.fn(), {
				selectPreviousBlock: vi.fn(),
			} );
			const registry = createRegistry();

			removeBlocks( clientIds )(
				thunkArgs( { select, dispatch, registry } )
			);

			expect( dispatch.selectPreviousBlock ).toHaveBeenCalledWith(
				clientId,
				true
			);

			expect( dispatch ).toHaveBeenCalledWith( {
				type: 'REMOVE_BLOCKS',
				clientIds,
			} );
		} );
	} );

	describe( 'moveBlocksUp and moveBlocksDown', () => {
		beforeEach( () => {
			registerBlockType( 'core/test-block', defaultBlockSettings );
			vi.mocked( speak ).mockClear();
		} );

		afterEach( () => {
			unregisterBlockType( 'core/test-block' );
		} );

		function setup() {
			const registry = createRegistry();
			registry.register( blocksStore );
			registry.register( blockEditorStore );
			const blocks = [ 1, 2, 3 ].map( () =>
				createBlock( 'core/test-block' )
			);
			const dispatch = registry.dispatch( blockEditorStore );
			dispatch.resetBlocks( blocks );
			return {
				...dispatch,
				clientIds: blocks.map( ( { clientId } ) => clientId ),
				getBlockOrder: () =>
					registry.select( blockEditorStore ).getBlockOrder(),
			};
		}

		it( 'should announce the new position of a block moved down', () => {
			const { clientIds, getBlockOrder, moveBlocksDown } = setup();
			const [ first, second, third ] = clientIds;

			moveBlocksDown( [ first ] );

			expect( getBlockOrder() ).toEqual( [ second, first, third ] );
			expect( speak ).toHaveBeenCalledTimes( 1 );
			expect( speak ).toHaveBeenCalledWith(
				'1 block moved to position 2.'
			);
		} );

		it( 'should announce the new position of a block moved up', () => {
			const { clientIds, getBlockOrder, moveBlocksUp } = setup();
			const [ first, second, third ] = clientIds;

			moveBlocksUp( [ second ] );

			expect( getBlockOrder() ).toEqual( [ second, first, third ] );
			expect( speak ).toHaveBeenCalledTimes( 1 );
			expect( speak ).toHaveBeenCalledWith(
				'1 block moved to position 1.'
			);
		} );

		it( 'should announce the position of the first block when several blocks move', () => {
			const { clientIds, getBlockOrder, moveBlocksDown } = setup();
			const [ first, second, third ] = clientIds;

			moveBlocksDown( [ first, second ] );

			expect( getBlockOrder() ).toEqual( [ third, first, second ] );
			expect( speak ).toHaveBeenCalledTimes( 1 );
			expect( speak ).toHaveBeenCalledWith(
				'2 blocks moved to position 2.'
			);
		} );

		it( 'should not announce a move past either end of the list', () => {
			const { clientIds, getBlockOrder, moveBlocksUp, moveBlocksDown } =
				setup();

			moveBlocksUp( [ clientIds[ 0 ] ] );
			moveBlocksDown( [ clientIds[ 2 ] ] );

			expect( getBlockOrder() ).toEqual( clientIds );
			expect( speak ).not.toHaveBeenCalled();
		} );

		it( 'should not announce a move that locking prevents', () => {
			const { clientIds, getBlockOrder, ...dispatch } = setup();
			dispatch.updateSettings( { templateLock: 'all' } );

			dispatch.moveBlocksDown( [ clientIds[ 0 ] ] );

			expect( getBlockOrder() ).toEqual( clientIds );
			expect( speak ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'moveBlocksToPosition', () => {
		it( 'should not dispatch MOVE_BLOCKS_TO_POSITION action if locking is all', () => {
			const select = {
				canMoveBlocks: () => false,
			};
			const dispatch = vi.fn() as MockDispatch;

			moveBlocksToPosition(
				[ 'chicken' ],
				'ribs',
				'ribs',
				5
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch ).not.toHaveBeenCalled();
		} );

		it( 'should dispatch MOVE_BLOCKS_TO_POSITION action if there is not locking in the original root block and block can be inserted in the destination', () => {
			const select = {
				canMoveBlocks: () => true,
				canRemoveBlocks: () => true,
				canInsertBlocks: () => true,
			};
			const dispatch = vi.fn() as MockDispatch;

			moveBlocksToPosition(
				[ 'chicken' ],
				'ribs',
				'chicken-ribs',
				5
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch ).toHaveBeenCalledWith( {
				type: 'MOVE_BLOCKS_TO_POSITION',
				fromRootClientId: 'ribs',
				toRootClientId: 'chicken-ribs',
				clientIds: [ 'chicken' ],
				index: 5,
			} );
		} );

		it( 'should not dispatch MOVE_BLOCKS_TO_POSITION action if there is not locking in the original root block and block can be inserted in the destination', () => {
			const select = {
				canMoveBlocks: () => true,
				canRemoveBlocks: () => true,
				canInsertBlocks: () => false,
			};
			const dispatch = vi.fn() as MockDispatch;

			moveBlocksToPosition(
				[ 'chicken' ],
				'ribs',
				'chicken-ribs',
				5
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'moveBlockToPosition', () => {
		it( 'should dispatch MOVE_BLOCKS_TO_POSITION action with a single block', () => {
			const select = {
				canMoveBlocks: () => true,
			};
			const dispatch = vi.fn() as MockDispatch;

			moveBlocksToPosition(
				// @ts-expect-error Deliberately one client ID as a string, which is forwarded unchanged.
				'chicken',
				'ribs',
				'ribs',
				5
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch ).toHaveBeenCalledWith( {
				type: 'MOVE_BLOCKS_TO_POSITION',
				fromRootClientId: 'ribs',
				toRootClientId: 'ribs',
				clientIds: 'chicken',
				index: 5,
			} );
		} );
	} );

	describe( 'removeBlock', () => {
		it( 'should dispatch REMOVE_BLOCKS action', () => {
			const clientId = 'myclientid';

			const select = {
				getBlockRootClientId: () => null,
				getSelectedBlockClientId: () => null,
				canRemoveBlocks: () => true,
				getBlockRemovalRules: () => false,
			};
			const dispatch = Object.assign( vi.fn(), {
				selectPreviousBlock: vi.fn(),
			} );
			const registry = createRegistry();
			removeBlock( clientId )(
				thunkArgs( { select, dispatch, registry } )
			);

			expect( dispatch.selectPreviousBlock ).toHaveBeenCalledWith(
				clientId,
				true
			);

			expect( dispatch ).toHaveBeenCalledWith( {
				type: 'REMOVE_BLOCKS',
				clientIds: [ clientId ],
			} );
		} );

		it( 'should dispatch REMOVE_BLOCKS action, opting out of select previous', async () => {
			const clientId = 'myclientid';

			const select = {
				getBlockRootClientId: () => null,
				getSelectedBlockClientId: () => null,
				canRemoveBlocks: () => true,
				getBlockRemovalRules: () => false,
			};
			const dispatch = Object.assign( vi.fn(), {
				selectPreviousBlock: vi.fn(),
			} );

			const registry = createRegistry();
			removeBlocks(
				[ clientId ],
				false
			)( thunkArgs( { select, dispatch, registry } ) );

			expect( dispatch.selectPreviousBlock ).not.toHaveBeenCalled();

			expect( dispatch ).toHaveBeenCalledWith( {
				type: 'REMOVE_BLOCKS',
				clientIds: [ clientId ],
			} );
		} );
	} );

	describe( 'toggleBlockMode', () => {
		it( 'should return TOGGLE_BLOCK_MODE action', () => {
			const clientId = 'myclientid';
			expect( toggleBlockMode( clientId ) ).toEqual( {
				type: 'TOGGLE_BLOCK_MODE',
				clientId,
			} );
		} );
	} );

	describe( 'startTyping', () => {
		it( 'should return the START_TYPING action', () => {
			expect( startTyping() ).toEqual( {
				type: 'START_TYPING',
			} );
		} );
	} );

	describe( 'stopTyping', () => {
		it( 'should return the STOP_TYPING action', () => {
			expect( stopTyping() ).toEqual( {
				type: 'STOP_TYPING',
			} );
		} );
	} );

	describe( 'startDraggingBlocks', () => {
		it( 'should return the START_DRAGGING_BLOCKS action with the list of clientIds passed', () => {
			const clientIds = [ 'block-1', 'block-2', 'block-3' ];
			expect( startDraggingBlocks( clientIds ) ).toEqual( {
				type: 'START_DRAGGING_BLOCKS',
				clientIds,
			} );
		} );
	} );

	describe( 'stopDraggingBlocks', () => {
		it( 'should return the STOP_DRAGGING_BLOCKS action', () => {
			expect( stopDraggingBlocks() ).toEqual( {
				type: 'STOP_DRAGGING_BLOCKS',
			} );
		} );
	} );

	describe( 'toggleSelection', () => {
		it( 'should return the TOGGLE_SELECTION action with default value for isSelectionEnabled = true', () => {
			expect( toggleSelection() ).toEqual( {
				type: 'TOGGLE_SELECTION',
				isSelectionEnabled: true,
			} );
		} );

		it( 'should return the TOGGLE_SELECTION action with isSelectionEnabled = true as passed in the argument', () => {
			expect( toggleSelection( true ) ).toEqual( {
				type: 'TOGGLE_SELECTION',
				isSelectionEnabled: true,
			} );
		} );

		it( 'should return the TOGGLE_SELECTION action with isSelectionEnabled = false as passed in the argument', () => {
			expect( toggleSelection( false ) ).toEqual( {
				type: 'TOGGLE_SELECTION',
				isSelectionEnabled: false,
			} );
		} );
	} );

	describe( 'updateBlockListSettings', () => {
		it( 'should return the UPDATE_BLOCK_LIST_SETTINGS with undefined settings', () => {
			expect( updateBlockListSettings( 'chicken' ) ).toEqual( {
				type: 'UPDATE_BLOCK_LIST_SETTINGS',
				clientId: 'chicken',
				settings: undefined,
			} );
		} );

		it( 'should return the UPDATE_BLOCK_LIST_SETTINGS action with the passed settings', () => {
			expect(
				updateBlockListSettings( 'chicken', { chicken: 'ribs' } )
			).toEqual( {
				type: 'UPDATE_BLOCK_LIST_SETTINGS',
				clientId: 'chicken',
				settings: { chicken: 'ribs' },
			} );
		} );
	} );

	describe( 'replaceInnerBlocks', () => {
		const block = partial< Block >( {
			clientId: 'ribs',
		} );

		it( 'should return the REPLACE_INNER_BLOCKS action with default values set', () => {
			expect( replaceInnerBlocks( 'root', [ block ] ) ).toEqual( {
				type: 'REPLACE_INNER_BLOCKS',
				blocks: [ block ],
				rootClientId: 'root',
				time: expect.any( Number ),
				updateSelection: false,
				initialPosition: null,
			} );
		} );

		it( 'should return the REPLACE_INNER_BLOCKS action with updateSelection true', () => {
			expect( replaceInnerBlocks( 'root', [ block ], true ) ).toEqual( {
				type: 'REPLACE_INNER_BLOCKS',
				blocks: [ block ],
				rootClientId: 'root',
				time: expect.any( Number ),
				updateSelection: true,
				initialPosition: 0,
			} );
		} );
	} );

	describe( '__unstableMarkNextChangeAsNotPersistent', () => {
		it( 'should use merge history by default', () => {
			expect( __unstableMarkNextChangeAsNotPersistent() ).toEqual( {
				type: 'MARK_NEXT_CHANGE_AS_NOT_PERSISTENT',
				history: 'merge',
			} );
		} );

		it( 'should allow ignoring history for the next change', () => {
			expect(
				__unstableMarkNextChangeAsNotPersistent( {
					history: 'ignore',
				} )
			).toEqual( {
				type: 'MARK_NEXT_CHANGE_AS_NOT_PERSISTENT',
				history: 'ignore',
			} );
		} );
	} );

	describe( 'mergeBlocks', () => {
		afterEach( () => {
			getBlockTypes().forEach( ( block ) => {
				unregisterBlockType( block.name );
			} );
		} );

		it( 'should only focus the blockA if the blockA has no merge function and the content of blockB is modified', () => {
			registerBlockType(
				'core/test-block',
				partial< BlockConfiguration >( {
					...defaultBlockSettings,
					attributes: {
						content: {
							type: 'string',
							role: 'content',
						},
					},
				} )
			);
			const blockA = deepFreeze( {
				clientId: 'chicken',
				name: 'core/test-block',
			} );
			const blockB = deepFreeze( {
				clientId: 'ribs',
				name: 'core/test-block',
				attributes: {
					content: 'Updated content',
				},
			} );

			const select = {
				getBlock: ( clientId: string ) =>
					[ blockA, blockB ].find( ( b ) => b.clientId === clientId ),
				getBlockEditingMode: () => 'default',
				canRemoveBlock: () => true,
				isBlockSelected: () => false,
			};
			const dispatch = Object.assign( vi.fn(), {
				selectBlock: vi.fn(),
				removeBlock: vi.fn(),
			} );

			mergeBlocks(
				blockA.clientId,
				blockB.clientId
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch.selectBlock ).toHaveBeenCalledWith( 'chicken' );
		} );

		it( 'should merge the blocks if blocks of the same type', () => {
			registerBlockType(
				'core/test-block',
				partial< BlockConfiguration >( {
					apiVersion: 3,
					attributes: {
						content: {},
					},
					merge( attributes, attributesToMerge ) {
						return {
							content:
								attributes.content +
								' ' +
								attributesToMerge.content,
						};
					},
					save: noop,
					category: 'text',
					title: 'test block',
				} )
			);
			const blockA = deepFreeze( {
				clientId: 'chicken',
				name: 'core/test-block',
				attributes: { content: 'chicken' },
				innerBlocks: [],
			} );
			const blockB = deepFreeze( {
				clientId: 'ribs',
				name: 'core/test-block',
				attributes: { content: 'ribs' },
				innerBlocks: [],
			} );

			const select = {
				getBlock: ( clientId: string ) =>
					[ blockA, blockB ].find( ( b ) => b.clientId === clientId ),
				getSelectionStart: () => ( {
					clientId: blockB.clientId,
					attributeKey: 'content',
					offset: 0,
				} ),
				getBlockEditingMode: () => 'default',
				canRemoveBlock: () => true,
			};
			const dispatch = Object.assign( vi.fn(), {
				replaceBlocks: vi.fn(),
				selectionChange: vi.fn(),
			} );

			mergeBlocks(
				blockA.clientId,
				blockB.clientId
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch.selectionChange ).toHaveBeenCalledWith(
				blockA.clientId,
				'content',
				'chicken'.length + 1,
				'chicken'.length + 1
			);

			expect( dispatch.replaceBlocks ).toHaveBeenCalledWith(
				[ 'chicken', 'ribs' ],
				[
					expect.objectContaining( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: { content: 'chicken ribs' },
					} ),
				],
				0
			);
		} );

		it( 'should not merge the blocks have different types without transformation', () => {
			registerBlockType(
				'core/test-block',
				partial< BlockConfiguration >( {
					apiVersion: 3,
					attributes: {
						content: {},
					},
					merge( attributes, attributesToMerge ) {
						return {
							content:
								attributes.content +
								' ' +
								attributesToMerge.content,
						};
					},
					save: noop,
					category: 'text',
					title: 'test block',
				} )
			);
			registerBlockType( 'core/test-block-2', defaultBlockSettings );
			const blockA = deepFreeze( {
				clientId: 'chicken',
				name: 'core/test-block',
				attributes: { content: 'chicken' },
				innerBlocks: [],
			} );
			const blockB = deepFreeze( {
				clientId: 'ribs',
				name: 'core/test-block-2',
				attributes: { content: 'ribs' },
				innerBlocks: [],
			} );

			const select = {
				getBlock: ( clientId: string ) =>
					[ blockA, blockB ].find( ( b ) => b.clientId === clientId ),
				getSelectionStart: () => ( {
					clientId: blockB.clientId,
					attributeKey: 'content',
					offset: 0,
				} ),
				getBlockEditingMode: () => 'default',
				canRemoveBlock: () => true,
			};
			const dispatch = Object.assign( vi.fn(), {
				replaceBlocks: vi.fn(),
			} );

			mergeBlocks(
				blockA.clientId,
				blockB.clientId
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch.replaceBlocks ).not.toHaveBeenCalled();
		} );

		it( 'should transform and merge the blocks', () => {
			registerBlockType(
				'core/test-block',
				partial< BlockConfiguration >( {
					apiVersion: 3,
					attributes: {
						content: {
							type: 'string',
						},
					},
					merge( attributes, attributesToMerge ) {
						return {
							content:
								attributes.content +
								' ' +
								attributesToMerge.content,
						};
					},
					save: noop,
					category: 'text',
					title: 'test block',
				} )
			);
			registerBlockType(
				'core/test-block-2',
				partial< BlockConfiguration >( {
					apiVersion: 3,
					attributes: {
						content2: {
							type: 'string',
						},
					},
					transforms: {
						to: [
							{
								type: 'block',
								blocks: [ 'core/test-block' ],
								// @ts-expect-error A single block transform receives that block's attributes.
								transform: ( { content2 } ) => {
									return createBlock( 'core/test-block', {
										content: content2,
									} );
								},
							},
						],
					},
					save: noop,
					category: 'text',
					title: 'test block 2',
				} )
			);
			const blockA = deepFreeze( {
				clientId: 'chicken',
				name: 'core/test-block',
				attributes: { content: 'chicken' },
				innerBlocks: [],
			} );
			const blockB = deepFreeze( {
				clientId: 'ribs',
				name: 'core/test-block-2',
				attributes: { content2: 'ribs' },
				innerBlocks: [],
			} );

			const select = {
				getBlock: ( clientId: string ) =>
					[ blockA, blockB ].find( ( b ) => b.clientId === clientId ),
				getSelectionStart: () => ( {
					clientId: blockB.clientId,
					attributeKey: 'content2',
					offset: 0,
				} ),
				getBlockEditingMode: () => 'default',
				canRemoveBlock: () => true,
			};
			const dispatch = Object.assign( vi.fn(), {
				replaceBlocks: vi.fn(),
				selectionChange: vi.fn(),
			} );

			mergeBlocks(
				blockA.clientId,
				blockB.clientId
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch.selectionChange ).toHaveBeenCalledWith(
				blockA.clientId,
				'content',
				'chicken'.length + 1,
				'chicken'.length + 1
			);

			expect( dispatch.replaceBlocks ).toHaveBeenCalledWith(
				[ 'chicken', 'ribs' ],
				[
					expect.objectContaining( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: { content: 'chicken ribs' },
					} ),
				],
				0
			);
		} );

		it( 'should not merge the blocks if blockB editing mode is `disabled`', () => {
			registerBlockType(
				'core/test-block',
				partial< BlockConfiguration >( {
					apiVersion: 3,
					attributes: {
						content: {},
					},
					merge( attributes, attributesToMerge ) {
						return {
							content:
								attributes.content +
								' ' +
								attributesToMerge.content,
						};
					},
					save: noop,
					category: 'text',
					title: 'test block',
				} )
			);
			const blockA = deepFreeze( {
				clientId: 'chicken',
				name: 'core/test-block',
				attributes: { content: 'chicken' },
				innerBlocks: [],
			} );
			const blockB = deepFreeze( {
				clientId: 'ribs',
				name: 'core/test-block',
				attributes: { content: 'ribs' },
				innerBlocks: [],
			} );

			const modes: Record< string, string > = {
				chicken: 'default',
				ribs: 'disabled',
			};

			const select = {
				getBlock: ( clientId: string ) =>
					[ blockA, blockB ].find( ( b ) => b.clientId === clientId ),
				getSelectionStart: () => ( {
					clientId: blockB.clientId,
					attributeKey: 'content',
					offset: 0,
				} ),
				getBlockEditingMode: ( clientId: string ) => modes[ clientId ],
				canRemoveBlock: () => true,
			};
			const dispatch = Object.assign( vi.fn(), {
				replaceBlocks: vi.fn(),
				selectionChange: vi.fn(),
			} );

			mergeBlocks(
				blockA.clientId,
				blockB.clientId
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch.selectionChange ).not.toHaveBeenCalled();
			expect( dispatch.replaceBlocks ).not.toHaveBeenCalled();
		} );

		it( 'should not merge the blocks if blockA editing mode is `disabled`', () => {
			registerBlockType(
				'core/test-block',
				partial< BlockConfiguration >( {
					apiVersion: 3,
					attributes: {
						content: {},
					},
					merge( attributes, attributesToMerge ) {
						return {
							content:
								attributes.content +
								' ' +
								attributesToMerge.content,
						};
					},
					save: noop,
					category: 'text',
					title: 'test block',
				} )
			);
			const blockA = deepFreeze( {
				clientId: 'chicken',
				name: 'core/test-block',
				attributes: { content: 'chicken' },
				innerBlocks: [],
			} );
			const blockB = deepFreeze( {
				clientId: 'ribs',
				name: 'core/test-block',
				attributes: { content: 'ribs' },
				innerBlocks: [],
			} );

			const modes: Record< string, string > = {
				chicken: 'disabled',
				ribs: 'default',
			};

			const select = {
				getBlock: ( clientId: string ) =>
					[ blockA, blockB ].find( ( b ) => b.clientId === clientId ),
				getSelectionStart: () => ( {
					clientId: blockB.clientId,
					attributeKey: 'content',
					offset: 0,
				} ),
				getBlockEditingMode: ( clientId: string ) => modes[ clientId ],
				canRemoveBlock: () => true,
			};
			const dispatch = Object.assign( vi.fn(), {
				replaceBlocks: vi.fn(),
				selectionChange: vi.fn(),
			} );

			mergeBlocks(
				blockA.clientId,
				blockB.clientId
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch.selectionChange ).not.toHaveBeenCalled();
			expect( dispatch.replaceBlocks ).not.toHaveBeenCalled();
		} );

		it( 'should not merge the blocks if blockB is locked against removal', () => {
			registerBlockType(
				'core/test-block',
				partial< BlockConfiguration >( {
					apiVersion: 3,
					attributes: {
						content: {},
					},
					merge( attributes, attributesToMerge ) {
						return {
							content:
								attributes.content +
								' ' +
								attributesToMerge.content,
						};
					},
					save: noop,
					category: 'text',
					title: 'test block',
				} )
			);
			const blockA = deepFreeze( {
				clientId: 'chicken',
				name: 'core/test-block',
				attributes: { content: 'chicken' },
				innerBlocks: [],
			} );
			const blockB = deepFreeze( {
				clientId: 'ribs',
				name: 'core/test-block',
				attributes: { content: 'ribs' },
				innerBlocks: [],
			} );

			const select = {
				getBlock: ( clientId: string ) =>
					[ blockA, blockB ].find( ( b ) => b.clientId === clientId ),
				getSelectionStart: () => ( {
					clientId: blockA.clientId,
					attributeKey: 'content',
					offset: 7,
				} ),
				getBlockEditingMode: () => 'default',
				canRemoveBlock: ( clientId: string ) => clientId !== 'ribs',
			};
			const dispatch = Object.assign( vi.fn(), {
				replaceBlocks: vi.fn(),
				removeBlock: vi.fn(),
				selectionChange: vi.fn(),
			} );

			mergeBlocks(
				blockA.clientId,
				blockB.clientId
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch.replaceBlocks ).not.toHaveBeenCalled();
			expect( dispatch.removeBlock ).not.toHaveBeenCalled();
			expect( dispatch.selectionChange ).not.toHaveBeenCalled();
		} );

		it( 'should remove an empty blockA if blockB is locked against removal', () => {
			[ 'core/test-heading', 'core/test-paragraph' ].forEach( ( name ) =>
				registerBlockType(
					name,
					partial< BlockConfiguration >( {
						apiVersion: 3,
						attributes: {
							content: {
								type: 'string',
								role: 'content',
							},
						},
						merge( attributes, attributesToMerge ) {
							return {
								content:
									attributes.content +
									' ' +
									attributesToMerge.content,
							};
						},
						save: noop,
						category: 'text',
						title: name,
					} )
				)
			);
			const blockA = deepFreeze( {
				clientId: 'chicken',
				name: 'core/test-heading',
				attributes: {},
				innerBlocks: [],
			} );
			const blockB = deepFreeze( {
				clientId: 'ribs',
				name: 'core/test-paragraph',
				attributes: { content: 'ribs' },
				innerBlocks: [],
			} );

			const select = {
				getBlock: ( clientId: string ) =>
					[ blockA, blockB ].find( ( b ) => b.clientId === clientId ),
				getBlockEditingMode: () => 'default',
				canRemoveBlock: ( clientId: string ) => clientId !== 'ribs',
				isBlockSelected: ( clientId: string ) => clientId === 'chicken',
			};
			const dispatch = Object.assign( vi.fn(), {
				replaceBlocks: vi.fn(),
				removeBlock: vi.fn(),
				selectBlock: vi.fn(),
				selectionChange: vi.fn(),
			} );

			mergeBlocks(
				blockA.clientId,
				blockB.clientId
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch.removeBlock ).toHaveBeenCalledTimes( 1 );
			expect( dispatch.removeBlock ).toHaveBeenCalledWith(
				'chicken',
				false
			);
			expect( dispatch.selectBlock ).toHaveBeenCalledWith( 'ribs', 0 );
			expect( dispatch.replaceBlocks ).not.toHaveBeenCalled();
		} );

		it( 'should not copy a locked blockB into an empty default blockA that merges inner blocks', () => {
			registerBlockType(
				'core/test-paragraph',
				partial< BlockConfiguration >( {
					apiVersion: 3,
					attributes: {
						content: {
							type: 'string',
							role: 'content',
						},
					},
					merge( attributes, attributesToMerge ) {
						return {
							content:
								attributes.content +
								' ' +
								attributesToMerge.content,
						};
					},
					save: noop,
					category: 'text',
					title: 'test paragraph',
				} )
			);
			registerBlockType(
				'core/test-quote',
				partial< BlockConfiguration >( {
					apiVersion: 3,
					attributes: {},
					supports: {
						__experimentalOnMerge: true,
					},
					transforms: {
						from: [
							{
								type: 'block',
								blocks: [ 'core/test-paragraph' ],
								transform: (
									attributes: Record< string, unknown >
								) =>
									createBlock( 'core/test-quote', {}, [
										createBlock(
											'core/test-paragraph',
											attributes
										),
									] ),
							},
						],
					},
					save: noop,
					category: 'text',
					title: 'test quote',
				} )
			);
			setDefaultBlockName( 'core/test-quote' );

			const blockA = deepFreeze( {
				clientId: 'chicken',
				name: 'core/test-quote',
				attributes: {},
				innerBlocks: [],
			} );
			const blockB = deepFreeze( {
				clientId: 'ribs',
				name: 'core/test-paragraph',
				attributes: { content: 'ribs' },
				innerBlocks: [],
			} );

			const select = {
				getBlock: ( clientId: string ) =>
					[ blockA, blockB ].find( ( b ) => b.clientId === clientId ),
				getBlockEditingMode: () => 'default',
				canRemoveBlock: ( clientId: string ) => clientId !== 'ribs',
				isBlockSelected: ( clientId: string ) => clientId === 'chicken',
			};
			const dispatch = Object.assign( vi.fn(), {
				insertBlocks: vi.fn(),
				removeBlock: vi.fn(),
				selectBlock: vi.fn(),
			} );

			mergeBlocks(
				blockA.clientId,
				blockB.clientId
			)(
				thunkArgs( {
					select,
					dispatch,
					registry: { batch: ( fn: () => void ) => fn() },
				} )
			);

			expect( dispatch.insertBlocks ).not.toHaveBeenCalled();
			expect( dispatch.removeBlock ).toHaveBeenCalledTimes( 1 );
			expect( dispatch.removeBlock ).toHaveBeenCalledWith(
				'chicken',
				false
			);
		} );
	} );

	describe( 'validateBlocksToTemplate', () => {
		let store: ReturnType<
			ReturnType< typeof createRegistry >[ 'registerStore' ]
		>;
		beforeEach( () => {
			store = createRegistry().registerStore( blockEditorStoreName, {
				actions,
				selectors,
				reducer,
			} );

			registerBlockType( 'core/test-block', defaultBlockSettings );
		} );

		afterEach( () => {
			getBlockTypes().forEach( ( block ) => {
				unregisterBlockType( block.name );
			} );
		} );

		it( 'should return undefined if no template assigned', async () => {
			const result = await store.dispatch(
				// @ts-expect-error The store middleware runs thunks, which the Redux types do not model.
				validateBlocksToTemplate( [ createBlock( 'core/test-block' ) ] )
			);

			expect( result ).toEqual( undefined );
		} );

		it( 'should return undefined if invalid but unlocked', async () => {
			store.dispatch(
				updateSettings( {
					template: [ [ 'core/foo', {} ] ],
				} )
			);

			const result = await store.dispatch(
				// @ts-expect-error The store middleware runs thunks, which the Redux types do not model.
				validateBlocksToTemplate( [ createBlock( 'core/test-block' ) ] )
			);

			expect( result ).toEqual( undefined );
		} );

		it( 'should return undefined if locked and valid', async () => {
			store.dispatch(
				updateSettings( {
					template: [ [ 'core/test-block' ] ],
					templateLock: 'all',
				} )
			);

			const result = await store.dispatch(
				// @ts-expect-error The store middleware runs thunks, which the Redux types do not model.
				validateBlocksToTemplate( [ createBlock( 'core/test-block' ) ] )
			);

			expect( result ).toEqual( undefined );
		} );

		it( 'should return validity set action if invalid on default state', async () => {
			store.dispatch(
				updateSettings( {
					template: [ [ 'core/foo' ] ],
					templateLock: 'all',
				} )
			);

			const result = await store.dispatch(
				// @ts-expect-error The store middleware runs thunks, which the Redux types do not model.
				validateBlocksToTemplate( [ createBlock( 'core/test-block' ) ] )
			);

			expect( result ).toEqual( false );
		} );
	} );

	describe( 'updateSettings', () => {
		it( 'warns when setting the deprecated __unstableIsPreviewMode property and sets the stable property instead', () => {
			const store = createRegistry().registerStore(
				blockEditorStoreName,
				{
					actions,
					selectors,
					reducer,
				}
			);

			store.dispatch(
				updateSettings( {
					__unstableIsPreviewMode: true,
				} )
			);

			expect( console ).toHaveWarnedWith(
				"__unstableIsPreviewMode argument in wp.data.dispatch('core/block-editor').updateSettings is deprecated since version 6.8. Please use isPreviewMode instead."
			);

			expect( store.getState().settings.__unstableIsPreviewMode ).toBe(
				true
			);

			expect( store.getState().settings.isPreviewMode ).toBe( true );

			expect( console ).toHaveWarnedWith(
				'__unstableIsPreviewMode is deprecated since version 6.8. Please use isPreviewMode instead.'
			);
		} );
	} );

	describe( 'registerInserterMediaCategory', () => {
		describe( 'should log errors when invalid', () => {
			it( 'valid object', () => {
				// @ts-expect-error Deliberately no category.
				registerInserterMediaCategory()( thunkArgs( {} ) );
				expect( console ).toHaveErroredWith(
					'Category should be an `InserterMediaCategory` object.'
				);
			} );
			it( 'has name', () => {
				registerInserterMediaCategory(
					// @ts-expect-error Deliberately an empty category.
					{}
				)( thunkArgs( {} ) );
				expect( console ).toHaveErroredWith(
					'Category should have a `name` that should be unique among all media categories.'
				);
			} );
			it( 'has labels.name', () => {
				registerInserterMediaCategory(
					// @ts-expect-error Deliberately a category without labels.
					{ name: 'a' }
				)( thunkArgs( {} ) );
				expect( console ).toHaveErroredWith(
					'Category should have a `labels.name`.'
				);
			} );
			it( 'has proper media type', () => {
				registerInserterMediaCategory( {
					name: 'a',
					labels: { name: 'a' },
					// @ts-expect-error Deliberately an unknown media type.
					mediaType: 'b',
				} )( thunkArgs( {} ) );
				expect( console ).toHaveErroredWith(
					'Category should have `mediaType` property that is one of `image|audio|video|file`.'
				);
			} );
			it( 'has fetch function', () => {
				registerInserterMediaCategory( {
					name: 'a',
					labels: { name: 'a' },
					mediaType: 'image',
					// @ts-expect-error Deliberately not a function.
					fetch: 'c',
				} )( thunkArgs( {} ) );
				expect( console ).toHaveErroredWith(
					'Category should have a `fetch` function defined with the following signature `(InserterMediaRequest) => Promise<InserterMediaItem[]|InserterMediaResponse>`.'
				);
			} );
			it( 'has unique name', () => {
				registerInserterMediaCategory(
					partial< InserterMediaCategory >( {
						name: 'a',
						labels: { name: 'a' },
						mediaType: 'image',
						// @ts-expect-error The test never calls `fetch`.
						fetch: () => {},
					} )
				)(
					thunkArgs( {
						select: {
							getRegisteredInserterMediaCategories: () => [
								{ name: 'a' },
							],
						},
					} )
				);
				expect( console ).toHaveErroredWith(
					'A category is already registered with the same name: "a".'
				);
			} );
			it( 'has unique labels.name', () => {
				registerInserterMediaCategory(
					partial< InserterMediaCategory >( {
						name: 'a',
						labels: { name: 'a' },
						mediaType: 'image',
						// @ts-expect-error The test never calls `fetch`.
						fetch: () => {},
					} )
				)(
					thunkArgs( {
						select: {
							getRegisteredInserterMediaCategories: () => [
								{ labels: { name: 'a' } },
							],
						},
					} )
				);
				expect( console ).toHaveErroredWith(
					'A category is already registered with the same labels.name: "a".'
				);
			} );
		} );
		it( 'should register a media category', () => {
			const category = partial< InserterMediaCategory >( {
				name: 'new',
				labels: { name: 'new' },
				mediaType: 'image',
				// @ts-expect-error The test never calls `fetch`.
				fetch: () => {},
			} );
			const inserterMediaCategories = [
				{ name: 'a', labels: { name: 'a' } },
			];
			const dispatch = vi.fn() as MockDispatch;
			registerInserterMediaCategory( category )(
				thunkArgs( {
					select: {
						getRegisteredInserterMediaCategories: () =>
							inserterMediaCategories,
					},
					dispatch,
				} )
			);
			expect( dispatch ).toHaveBeenLastCalledWith( {
				type: 'REGISTER_INSERTER_MEDIA_CATEGORY',
				category: { ...category, isExternalResource: true },
			} );
		} );
	} );

	describe( 'setBlockEditingMode', () => {
		it( 'should return the SET_BLOCK_EDITING_MODE action', () => {
			expect(
				setBlockEditingMode(
					'14501cc2-90a6-4f52-aa36-ab6e896135d1',
					'default'
				)
			).toEqual( {
				type: 'SET_BLOCK_EDITING_MODE',
				clientId: '14501cc2-90a6-4f52-aa36-ab6e896135d1',
				mode: 'default',
			} );
		} );
	} );

	describe( 'unsetBlockEditingMode', () => {
		it( 'should return the UNSET_BLOCK_EDITING_MODE action', () => {
			expect(
				unsetBlockEditingMode( '14501cc2-90a6-4f52-aa36-ab6e896135d1' )
			).toEqual( {
				type: 'UNSET_BLOCK_EDITING_MODE',
				clientId: '14501cc2-90a6-4f52-aa36-ab6e896135d1',
			} );
		} );
	} );
} );
