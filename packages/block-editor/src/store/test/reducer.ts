import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import deepFreeze from 'deep-freeze';
import {
	registerBlockType,
	unregisterBlockType,
	createBlock,
	privateApis,
} from '@wordpress/blocks';
import type {
	Block,
	BlockConfiguration,
	BlockVariation,
} from '@wordpress/blocks';
import { combineReducers } from '@wordpress/data';
import {
	hasSameKeys,
	isUpdatingSameBlockAttribute,
	blocks,
	isBlockInterfaceHidden,
	isTyping,
	isDragging,
	draggedBlocks,
	selection,
	initialPosition,
	isMultiSelecting,
	preferences,
	blocksMode,
	insertionCue,
	insertionPoint,
	template,
	blockListSettings,
	settings,
	lastBlockAttributesChange,
	lastBlockInserted,
	expandedBlock,
	zoomLevel,
	editedContentOnlySection,
	withDerivedBlockEditingModes,
	viewportModalClientIds,
	selectedBlockStyleState,
	styleStateViewport,
} from '../reducer';
import { getBlockOrder, getBlocks } from '../selectors';
import { unlock } from '../../lock-unlock';
import { sectionRootClientIdKey, isIsolatedEditorKey } from '.././private-keys';
import type {
	Action,
	BlocksState,
	SelectedBlockStyleState,
	State,
} from '../types';

const { isContentBlock } = unlock( privateApis );

const { mockIsContentBlock } = vi.hoisted( () => ( {
	mockIsContentBlock: vi.fn(),
} ) );

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => {
	const actualData = await importOriginal();

	return {
		...actualData,
		select: vi.fn( ( ...args: Parameters< typeof actualData.select > ) =>
			actualData.select( ...args )
		) as typeof actualData.select,
	};
} );

vi.mock( import( '../../lock-unlock' ), async ( importOriginal ) => {
	const actualLockUnlock = await importOriginal();

	return {
		...actualLockUnlock,
		unlock: ( value ) => {
			const unlocked = actualLockUnlock.unlock( value );
			if (
				unlocked &&
				typeof unlocked === 'object' &&
				'isContentBlock' in unlocked
			) {
				return {
					...unlocked,
					isContentBlock: mockIsContentBlock,
				};
			}
			return unlocked;
		},
	};
} );

const noop = () => undefined;

/*
 * Fixtures set only the fields the reducer under test reads, so this marks
 * the deliberately partial blocks, actions and states.
 */
function partial< T >( fixture: Partial< T > ) {
	return fixture as T;
}

describe( 'state', () => {
	describe( 'hasSameKeys()', () => {
		it( 'returns false if two objects do not have the same keys', () => {
			const a = { foo: 10 };
			const b = { bar: 10 };

			expect( hasSameKeys( a, b ) ).toBe( false );
		} );

		it( 'returns false if two objects have the same keys', () => {
			const a = { foo: 10 };
			const b = { foo: 20 };

			expect( hasSameKeys( a, b ) ).toBe( true );
		} );
	} );

	describe( 'isUpdatingSameBlockAttribute()', () => {
		it( 'should return false if not updating block attributes', () => {
			const action: Action = {
				type: 'SELECT_BLOCK',
				clientId: '9db792c6-a25a-495d-adbd-97d56a4c4189',
			};
			const previousAction: Action = {
				type: 'SELECT_BLOCK',
				clientId: '9db792c6-a25a-495d-adbd-97d56a4c4189',
			};

			expect(
				isUpdatingSameBlockAttribute( action, previousAction )
			).toBe( false );
		} );

		it( 'should return false if last action was not updating block attributes', () => {
			const action: Action = {
				type: 'UPDATE_BLOCK_ATTRIBUTES',
				clientIds: [ '9db792c6-a25a-495d-adbd-97d56a4c4189' ],
				attributes: {
					foo: 10,
				},
			};
			const previousAction: Action = {
				type: 'SELECT_BLOCK',
				clientId: '9db792c6-a25a-495d-adbd-97d56a4c4189',
			};

			expect(
				isUpdatingSameBlockAttribute( action, previousAction )
			).toBe( false );
		} );

		it( 'should return false if not updating the same block', () => {
			const action: Action = {
				type: 'UPDATE_BLOCK_ATTRIBUTES',
				clientIds: [ '9db792c6-a25a-495d-adbd-97d56a4c4189' ],
				attributes: {
					foo: 10,
				},
			};
			const previousAction: Action = {
				type: 'UPDATE_BLOCK_ATTRIBUTES',
				clientIds: [ 'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1' ],
				attributes: {
					foo: 20,
				},
			};

			expect(
				isUpdatingSameBlockAttribute( action, previousAction )
			).toBe( false );
		} );

		it( 'should return false if not updating the same block attributes', () => {
			const action: Action = {
				type: 'UPDATE_BLOCK_ATTRIBUTES',
				clientIds: [ '9db792c6-a25a-495d-adbd-97d56a4c4189' ],
				attributes: {
					foo: 10,
				},
			};
			const previousAction: Action = {
				type: 'UPDATE_BLOCK_ATTRIBUTES',
				clientIds: [ '9db792c6-a25a-495d-adbd-97d56a4c4189' ],
				attributes: {
					bar: 20,
				},
			};

			expect(
				isUpdatingSameBlockAttribute( action, previousAction )
			).toBe( false );
		} );

		it( 'should return false if no previous action', () => {
			const action: Action = {
				type: 'UPDATE_BLOCK_ATTRIBUTES',
				clientIds: [ '9db792c6-a25a-495d-adbd-97d56a4c4189' ],
				attributes: {
					foo: 10,
				},
			};
			const previousAction = undefined;

			expect(
				isUpdatingSameBlockAttribute( action, previousAction )
			).toBe( false );
		} );

		it( 'should return true if updating the same block attributes', () => {
			const action: Action = {
				type: 'UPDATE_BLOCK_ATTRIBUTES',
				clientIds: [ '9db792c6-a25a-495d-adbd-97d56a4c4189' ],
				attributes: {
					foo: 10,
				},
			};
			const previousAction: Action = {
				type: 'UPDATE_BLOCK_ATTRIBUTES',
				clientIds: [ '9db792c6-a25a-495d-adbd-97d56a4c4189' ],
				attributes: {
					foo: 20,
				},
			};

			expect(
				isUpdatingSameBlockAttribute( action, previousAction )
			).toBe( true );
		} );
	} );

	describe( 'blocks()', () => {
		beforeAll( () => {
			registerBlockType(
				'core/test-block',
				partial< BlockConfiguration >( {
					apiVersion: 3,
					save: noop,
					edit: noop,
					category: 'text',
					title: 'test block',
				} )
			);
		} );

		afterAll( () => {
			unregisterBlockType( 'core/test-block' );
		} );

		describe( 'replace inner blocks', () => {
			beforeAll( () => {
				registerBlockType(
					'core/test-parent-block',
					partial< BlockConfiguration >( {
						apiVersion: 3,
						save: noop,
						edit: noop,
						category: 'text',
						title: 'test parent block',
					} )
				);
				registerBlockType(
					'core/test-child-block',
					partial< BlockConfiguration >( {
						apiVersion: 3,
						save: noop,
						edit: noop,
						category: 'text',
						title: 'test child block 1',
						attributes: {
							attr: {
								type: 'boolean',
							},
							attr2: {
								type: 'string',
							},
						},
					} )
				);
			} );

			afterAll( () => {
				unregisterBlockType( 'core/test-parent-block' );
				unregisterBlockType( 'core/test-child-block' );
			} );
			it( 'can replace a child block', () => {
				const existingState = deepFreeze(
					partial< BlocksState >( {
						byClientId: new Map(
							Object.entries( {
								chicken: {
									clientId: 'chicken',
									name: 'core/test-parent-block',
									isValid: true,
								},
								'chicken-child': {
									clientId: 'chicken-child',
									name: 'core/test-child-block',
									isValid: true,
								},
							} )
						),
						attributes: new Map(
							Object.entries( {
								chicken: {},
								'chicken-child': {
									attr: true,
								},
							} )
						),
						order: new Map(
							Object.entries( {
								'': [ 'chicken' ],
								chicken: [ 'chicken-child' ],
								'chicken-child': [],
							} )
						),
						parents: new Map(
							Object.entries( {
								chicken: '',
								'chicken-child': 'chicken',
							} )
						),
						tree: new Map(
							Object.entries( {
								'': {},
								chicken: {},
								'chicken-child': {},
							} )
						) as BlocksState[ 'tree' ],
						controlledInnerBlocks: new Set(),
						blockEditingModes: new Map(),
					} )
				);

				const newChildBlock = createBlock( 'core/test-child-block', {
					attr: false,
					attr2: 'perfect',
				} );

				const { clientId: newChildBlockId } = newChildBlock;

				const action: Action = {
					type: 'REPLACE_INNER_BLOCKS',
					rootClientId: 'chicken',
					blocks: [ newChildBlock ],
				};

				const state = blocks( existingState, action );

				const { tree, ...restState } = state;
				expect( restState ).toEqual( {
					isPersistentChange: true,
					isIgnoredChange: false,
					byClientId: new Map(
						Object.entries( {
							chicken: {
								clientId: 'chicken',
								name: 'core/test-parent-block',
								isValid: true,
							},
							[ newChildBlockId ]: {
								clientId: newChildBlockId,
								name: 'core/test-child-block',
								isValid: true,
							},
						} )
					),
					attributes: new Map(
						Object.entries( {
							chicken: {},
							[ newChildBlockId ]: {
								attr: false,
								attr2: 'perfect',
							},
						} )
					),
					order: new Map(
						Object.entries( {
							'': [ 'chicken' ],
							chicken: [ newChildBlockId ],
							[ newChildBlockId ]: [],
						} )
					),
					parents: new Map(
						Object.entries( {
							[ newChildBlockId ]: 'chicken',
							chicken: '',
						} )
					),
					controlledInnerBlocks: new Set(),
					blockEditingModes: new Map(),
				} );
				expect( state.tree.get( 'chicken' ) ).not.toBe(
					existingState.tree.get( 'chicken' )
				);
			} );

			it( 'can insert a child block', () => {
				const existingState = deepFreeze(
					partial< BlocksState >( {
						byClientId: new Map(
							Object.entries( {
								chicken: {
									clientId: 'chicken',
									name: 'core/test-parent-block',
									isValid: true,
								},
							} )
						),
						attributes: new Map(
							Object.entries( {
								chicken: {},
							} )
						),
						order: new Map(
							Object.entries( {
								'': [ 'chicken' ],
								chicken: [],
							} )
						),
						parents: new Map(
							Object.entries( {
								chicken: '',
							} )
						),
						tree: new Map(
							Object.entries( {
								'': {
									innerBlocks: [],
								},
								chicken: {},
							} )
						) as BlocksState[ 'tree' ],
						controlledInnerBlocks: new Set(),
						blockEditingModes: new Map(),
					} )
				);

				const newChildBlock = createBlock( 'core/test-child-block', {
					attr: false,
					attr2: 'perfect',
				} );

				const { clientId: newChildBlockId } = newChildBlock;

				const action: Action = {
					type: 'REPLACE_INNER_BLOCKS',
					rootClientId: 'chicken',
					blocks: [ newChildBlock ],
				};

				const state = blocks( existingState, action );

				const { tree, ...restState } = state;
				expect( restState ).toEqual( {
					isPersistentChange: true,
					isIgnoredChange: false,
					byClientId: new Map(
						Object.entries( {
							chicken: {
								clientId: 'chicken',
								name: 'core/test-parent-block',
								isValid: true,
							},
							[ newChildBlockId ]: {
								clientId: newChildBlockId,
								name: 'core/test-child-block',
								isValid: true,
							},
						} )
					),
					attributes: new Map(
						Object.entries( {
							chicken: {},
							[ newChildBlockId ]: {
								attr: false,
								attr2: 'perfect',
							},
						} )
					),
					order: new Map(
						Object.entries( {
							'': [ 'chicken' ],
							chicken: [ newChildBlockId ],
							[ newChildBlockId ]: [],
						} )
					),
					parents: new Map(
						Object.entries( {
							[ newChildBlockId ]: 'chicken',
							chicken: '',
						} )
					),
					controlledInnerBlocks: new Set(),
					blockEditingModes: new Map(),
				} );
				expect( state.tree.get( 'chicken' ) ).not.toBe(
					existingState.tree.get( 'chicken' )
				);
				expect( state.tree.get( '' )!.innerBlocks![ 0 ] ).toBe(
					state.tree.get( 'chicken' )
				);
				expect( state.tree.get( 'chicken' )!.innerBlocks![ 0 ] ).toBe(
					state.tree.get( newChildBlockId )
				);
				expect( state.tree.get( newChildBlockId ) ).toEqual( {
					clientId: newChildBlockId,
					innerBlocks: [],
					isValid: true,
					name: 'core/test-child-block',
					attributes: {
						attr: false,
						attr2: 'perfect',
					},
				} );
			} );

			it( 'can replace multiple child blocks', () => {
				const existingState = deepFreeze(
					partial< BlocksState >( {
						byClientId: new Map(
							Object.entries( {
								chicken: {
									clientId: 'chicken',
									name: 'core/test-parent-block',
									isValid: true,
								},
								'chicken-child': {
									clientId: 'chicken-child',
									name: 'core/test-child-block',
									isValid: true,
								},
								'chicken-child-2': {
									clientId: 'chicken-child',
									name: 'core/test-child-block',
									isValid: true,
								},
							} )
						),
						attributes: new Map(
							Object.entries( {
								chicken: {},
								'chicken-child': {
									attr: true,
								},
								'chicken-child-2': {
									attr2: 'ok',
								},
							} )
						),
						order: new Map(
							Object.entries( {
								'': [ 'chicken' ],
								chicken: [ 'chicken-child', 'chicken-child-2' ],
								'chicken-child': [],
								'chicken-child-2': [],
							} )
						),
						parents: new Map(
							Object.entries( {
								chicken: '',
								'chicken-child': 'chicken',
								'chicken-child-2': 'chicken',
							} )
						),
						tree: new Map(),
						controlledInnerBlocks: new Set(),
						blockEditingModes: new Map(),
					} )
				);

				const newChildBlock1 = createBlock( 'core/test-child-block', {
					attr: false,
					attr2: 'perfect',
				} );

				const newChildBlock2 = createBlock( 'core/test-child-block', {
					attr: true,
					attr2: 'not-perfect',
				} );

				const newChildBlock3 = createBlock( 'core/test-child-block', {
					attr2: 'hello',
				} );

				const { clientId: newChildBlockId1 } = newChildBlock1;
				const { clientId: newChildBlockId2 } = newChildBlock2;
				const { clientId: newChildBlockId3 } = newChildBlock3;

				const action: Action = {
					type: 'REPLACE_INNER_BLOCKS',
					rootClientId: 'chicken',
					blocks: [ newChildBlock1, newChildBlock2, newChildBlock3 ],
				};

				const state = blocks( existingState, action );

				const { tree, ...restState } = state;
				expect( restState ).toEqual( {
					isPersistentChange: true,
					isIgnoredChange: false,
					byClientId: new Map(
						Object.entries( {
							chicken: {
								clientId: 'chicken',
								name: 'core/test-parent-block',
								isValid: true,
							},
							[ newChildBlockId1 ]: {
								clientId: newChildBlockId1,
								name: 'core/test-child-block',
								isValid: true,
							},
							[ newChildBlockId2 ]: {
								clientId: newChildBlockId2,
								name: 'core/test-child-block',
								isValid: true,
							},
							[ newChildBlockId3 ]: {
								clientId: newChildBlockId3,
								name: 'core/test-child-block',
								isValid: true,
							},
						} )
					),
					attributes: new Map(
						Object.entries( {
							chicken: {},
							[ newChildBlockId1 ]: {
								attr: false,
								attr2: 'perfect',
							},
							[ newChildBlockId2 ]: {
								attr: true,
								attr2: 'not-perfect',
							},
							[ newChildBlockId3 ]: {
								attr2: 'hello',
							},
						} )
					),
					order: new Map(
						Object.entries( {
							'': [ 'chicken' ],
							chicken: [
								newChildBlockId1,
								newChildBlockId2,
								newChildBlockId3,
							],
							[ newChildBlockId1 ]: [],
							[ newChildBlockId2 ]: [],
							[ newChildBlockId3 ]: [],
						} )
					),
					parents: new Map(
						Object.entries( {
							chicken: '',
							[ newChildBlockId1 ]: 'chicken',
							[ newChildBlockId2 ]: 'chicken',
							[ newChildBlockId3 ]: 'chicken',
						} )
					),
					controlledInnerBlocks: new Set(),
					blockEditingModes: new Map(),
				} );

				expect( state.tree.get( '' )!.innerBlocks![ 0 ] ).toBe(
					state.tree.get( 'chicken' )
				);
				expect( state.tree.get( 'chicken' )!.innerBlocks![ 0 ] ).toBe(
					state.tree.get( newChildBlockId1 )
				);
				expect( state.tree.get( 'chicken' )!.innerBlocks![ 1 ] ).toBe(
					state.tree.get( newChildBlockId2 )
				);
				expect( state.tree.get( 'chicken' )!.innerBlocks![ 2 ] ).toBe(
					state.tree.get( newChildBlockId3 )
				);
				expect( state.tree.get( newChildBlockId1 ) ).toEqual( {
					innerBlocks: [],
					clientId: newChildBlockId1,
					name: 'core/test-child-block',
					isValid: true,
					attributes: {
						attr: false,
						attr2: 'perfect',
					},
				} );
			} );

			it( 'can replace a child block that has other children', () => {
				const existingState = deepFreeze(
					partial< BlocksState >( {
						byClientId: new Map(
							Object.entries( {
								chicken: {
									clientId: 'chicken',
									name: 'core/test-parent-block',
									isValid: true,
								},
								'chicken-child': {
									clientId: 'chicken-child',
									name: 'core/test-child-block',
									isValid: true,
								},
								'chicken-grand-child': {
									clientId: 'chicken-child',
									name: 'core/test-block',
									isValid: true,
								},
							} )
						),
						attributes: new Map(
							Object.entries( {
								chicken: {},
								'chicken-child': {},
								'chicken-grand-child': {},
							} )
						),
						order: new Map(
							Object.entries( {
								'': [ 'chicken' ],
								chicken: [ 'chicken-child' ],
								'chicken-child': [ 'chicken-grand-child' ],
								'chicken-grand-child': [],
							} )
						),
						parents: new Map(
							Object.entries( {
								chicken: '',
								'chicken-child': 'chicken',
								'chicken-grand-child': 'chicken-child',
							} )
						),
						tree: new Map(
							Object.entries( {
								chicken: {},
							} )
						) as BlocksState[ 'tree' ],
						controlledInnerBlocks: new Set(),
						blockEditingModes: new Map(),
					} )
				);

				const newChildBlock = createBlock( 'core/test-block' );

				const { clientId: newChildBlockId } = newChildBlock;

				const action: Action = {
					type: 'REPLACE_INNER_BLOCKS',
					rootClientId: 'chicken',
					blocks: [ newChildBlock ],
				};

				const state = blocks( existingState, action );

				const { tree, ...restState } = state;
				expect( restState ).toEqual( {
					isPersistentChange: true,
					isIgnoredChange: false,
					byClientId: new Map(
						Object.entries( {
							chicken: {
								clientId: 'chicken',
								name: 'core/test-parent-block',
								isValid: true,
							},
							[ newChildBlockId ]: {
								clientId: newChildBlockId,
								name: 'core/test-block',
								isValid: true,
							},
						} )
					),
					attributes: new Map(
						Object.entries( {
							chicken: {},
							[ newChildBlockId ]: {},
						} )
					),
					order: new Map(
						Object.entries( {
							'': [ 'chicken' ],
							chicken: [ newChildBlockId ],
							[ newChildBlockId ]: [],
						} )
					),
					parents: new Map(
						Object.entries( {
							chicken: '',
							[ newChildBlockId ]: 'chicken',
						} )
					),
					controlledInnerBlocks: new Set(),
					blockEditingModes: new Map(),
				} );

				// The block object of the parent should be updated.
				expect( state.tree.get( 'chicken' ) ).not.toBe(
					existingState.tree.get( 'chicken' )
				);
			} );
		} );

		it( 'should return empty byClientId, attributes, order by default', () => {
			const state = blocks( undefined, partial< Action >( {} ) );

			expect( state ).toEqual( {
				byClientId: new Map(),
				attributes: new Map(),
				order: new Map(),
				parents: new Map(),
				isPersistentChange: true,
				isIgnoredChange: false,
				tree: new Map(),
				controlledInnerBlocks: new Set(),
				blockEditingModes: new Map(),
			} );
		} );

		it( 'should key by reset blocks clientId', () => {
			[ undefined, blocks( undefined, partial< Action >( {} ) ) ].forEach(
				( original ) => {
					const state = blocks( original, {
						type: 'RESET_BLOCKS',
						blocks: [
							partial< Block >( {
								clientId: 'bananas',
								innerBlocks: [],
							} ),
						],
					} );

					expect( state.byClientId.size ).toBe( 1 );
					expect( state.byClientId.get( 'bananas' )!.clientId ).toBe(
						'bananas'
					);
					expect( Object.fromEntries( state.order ) ).toEqual( {
						'': [ 'bananas' ],
						bananas: [],
					} );
					expect( state.tree.get( 'bananas' ) ).toEqual( {
						clientId: 'bananas',
						innerBlocks: [],
					} );
					expect( state.tree.get( '' )!.innerBlocks![ 0 ] ).toBe(
						state.tree.get( 'bananas' )
					);
				}
			);
		} );

		it( 'should key by reset blocks clientId, including inner blocks', () => {
			const original = blocks( undefined, partial< Action >( {} ) );
			const state = blocks( original, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'bananas',
						innerBlocks: [
							partial< Block >( {
								clientId: 'apples',
								innerBlocks: [],
							} ),
						],
					} ),
				],
			} );

			expect( state.byClientId.size ).toBe( 2 );
			expect( Object.fromEntries( state.order ) ).toEqual( {
				'': [ 'bananas' ],
				apples: [],
				bananas: [ 'apples' ],
			} );
		} );

		describe( 'resetting to blocks from the tree', () => {
			const createState = () =>
				blocks( undefined, {
					type: 'RESET_BLOCKS',
					blocks: [
						partial< Block >( {
							clientId: 'chicken',
							name: 'core/test-block',
							attributes: { layout: 'flex' },
							innerBlocks: [
								partial< Block >( {
									clientId: 'ribs',
									name: 'core/test-block',
									attributes: { content: 'ribs' },
									innerBlocks: [],
								} ),
								partial< Block >( {
									clientId: 'wings',
									name: 'core/test-block',
									attributes: { content: 'wings' },
									innerBlocks: [],
								} ),
							],
						} ),
						partial< Block >( {
							clientId: 'veggies',
							name: 'core/test-block',
							attributes: { content: 'veggies' },
							innerBlocks: [],
						} ),
					],
				} );

			it( 'should use the blocks as tree nodes', () => {
				const veggies = partial< Block >( {
					clientId: 'veggies',
					name: 'core/test-block',
					attributes: {},
					innerBlocks: [],
				} );
				const state = blocks( undefined, {
					type: 'RESET_BLOCKS',
					blocks: [ veggies ],
				} );

				expect( state.tree.get( 'veggies' ) ).toBe( veggies );
			} );

			it( 'should keep the state of blocks handed back unchanged', () => {
				const original = createState();
				const [ chicken, veggies ] =
					original.tree.get( '' )!.innerBlocks;
				const [ ribs, wings ] = chicken.innerBlocks;
				const spicyWings = {
					...wings,
					attributes: { content: 'spicy wings' },
				};
				const state = blocks( original, {
					type: 'RESET_BLOCKS',
					blocks: [
						{ ...chicken, innerBlocks: [ ribs, spicyWings ] },
						veggies,
					] as Block[],
				} );

				expect( state.order ).toBe( original.order );
				expect( state.parents ).toBe( original.parents );
				expect( state.byClientId.get( 'ribs' ) ).toBe(
					original.byClientId.get( 'ribs' )
				);
				expect( state.byClientId.get( 'veggies' ) ).toBe(
					original.byClientId.get( 'veggies' )
				);
				expect( state.tree.get( 'ribs' ) ).toBe( ribs );
				expect( state.tree.get( 'veggies' ) ).toBe( veggies );
				expect( state.tree.get( 'wings' ) ).toBe( spicyWings );
				expect( state.attributes.get( 'wings' ) ).toEqual( {
					content: 'spicy wings',
				} );
			} );

			it( 'should keep the whole state when the same blocks are handed back', () => {
				const original = createState();
				const state = blocks( original, {
					type: 'RESET_BLOCKS',
					blocks: original.tree.get( '' )!.innerBlocks as Block[],
				} );

				expect( state.byClientId ).toBe( original.byClientId );
				expect( state.attributes ).toBe( original.attributes );
				expect( state.order ).toBe( original.order );
				expect( state.parents ).toBe( original.parents );
			} );
		} );

		it( 'should insert block', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'INSERT_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/registered-block',
						innerBlocks: [],
					} ),
				],
			} );

			expect( state.byClientId.size ).toBe( 2 );
			expect( state.byClientId.get( 'ribs' )!.clientId ).toBe( 'ribs' );
			expect( Object.fromEntries( state.order ) ).toEqual( {
				'': [ 'chicken', 'ribs' ],
				chicken: [],
				ribs: [],
			} );

			expect( state.tree.get( '' )!.innerBlocks![ 0 ] ).toBe(
				state.tree.get( 'chicken' )
			);
			expect( state.tree.get( '' )!.innerBlocks![ 1 ] ).toBe(
				state.tree.get( 'ribs' )
			);
			expect( state.tree.get( 'chicken' ) ).toEqual( {
				clientId: 'chicken',
				name: 'core/test-block',
				attributes: {},
				innerBlocks: [],
			} );
		} );

		it( 'should append received blocks to the root order', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'RECEIVE_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [
							partial< Block >( {
								clientId: 'wings',
								name: 'core/test-block',
								attributes: {},
								innerBlocks: [],
							} ),
						],
					} ),
				],
			} );

			expect( Object.fromEntries( state.order ) ).toEqual( {
				'': [ 'chicken', 'ribs' ],
				chicken: [],
				ribs: [ 'wings' ],
				wings: [],
			} );
			expect( state.tree.get( '' )!.innerBlocks![ 0 ] ).toBe(
				state.tree.get( 'chicken' )
			);
			expect( state.tree.get( '' )!.innerBlocks![ 1 ] ).toBe(
				state.tree.get( 'ribs' )
			);
		} );

		it( 'should replace the block', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'REPLACE_BLOCKS',
				clientIds: [ 'chicken' ],
				blocks: [
					partial< Block >( {
						clientId: 'wings',
						name: 'core/registered-block',
						innerBlocks: [],
					} ),
				],
			} );

			expect( state.byClientId.size ).toBe( 1 );
			expect( state.byClientId.get( 'wings' )!.name ).toBe(
				'core/registered-block'
			);
			expect( state.byClientId.get( 'wings' )!.clientId ).toBe( 'wings' );
			expect( Object.fromEntries( state.order ) ).toEqual( {
				'': [ 'wings' ],
				wings: [],
			} );
			expect( Object.fromEntries( state.parents ) ).toEqual( {
				wings: '',
			} );
			expect( state.tree.get( '' )!.innerBlocks![ 0 ] ).toBe(
				state.tree.get( 'wings' )
			);
			expect( state.tree.get( 'wings' ) ).toEqual( {
				clientId: 'wings',
				name: 'core/registered-block',
				innerBlocks: [],
			} );
		} );

		it( 'Replacing the block with an empty list should remove it', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'REPLACE_BLOCKS',
				clientIds: [ 'chicken' ],
				blocks: [],
			} );

			expect( state.byClientId.size ).toBe( 0 );
			expect( state.tree.get( '' )!.innerBlocks ).toHaveLength( 0 );
		} );

		it( 'should replace the block and remove references to its inner blocks', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [
							partial< Block >( {
								clientId: 'child',
								name: 'core/test-block',
								attributes: {},
								innerBlocks: [],
							} ),
						],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'REPLACE_BLOCKS',
				clientIds: [ 'chicken' ],
				blocks: [
					partial< Block >( {
						clientId: 'wings',
						name: 'core/registered-block',
						innerBlocks: [],
					} ),
				],
			} );

			expect( state.byClientId.size ).toBe( 1 );
			expect( Object.fromEntries( state.order ) ).toEqual( {
				'': [ 'wings' ],
				wings: [],
			} );
			expect( Object.fromEntries( state.parents ) ).toEqual( {
				wings: '',
			} );
			expect( state.tree.get( '' )!.innerBlocks![ 0 ] ).toBe(
				state.tree.get( 'wings' )
			);
			expect( state.tree.get( 'wings' ) ).toEqual( {
				clientId: 'wings',
				name: 'core/registered-block',
				innerBlocks: [],
			} );
		} );

		it( 'should replace the nested block', () => {
			const nestedBlock = createBlock( 'core/test-block' );
			const wrapperBlock = createBlock( 'core/test-block', {}, [
				nestedBlock,
			] );
			const replacementBlock = createBlock( 'core/test-block' );
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [ wrapperBlock ],
			} );

			const state = blocks( original, {
				type: 'REPLACE_BLOCKS',
				clientIds: [ nestedBlock.clientId ],
				blocks: [ replacementBlock ],
			} );

			expect( Object.fromEntries( state.order ) ).toEqual( {
				'': [ wrapperBlock.clientId ],
				[ wrapperBlock.clientId ]: [ replacementBlock.clientId ],
				[ replacementBlock.clientId ]: [],
			} );

			expect( Object.fromEntries( state.parents ) ).toEqual( {
				[ wrapperBlock.clientId ]: '',
				[ replacementBlock.clientId ]: wrapperBlock.clientId,
			} );

			expect(
				state.tree.get( wrapperBlock.clientId )!.innerBlocks![ 0 ]
			).toBe( state.tree.get( replacementBlock.clientId ) );
			expect( state.tree.get( replacementBlock.clientId ) ).toEqual( {
				clientId: replacementBlock.clientId,
				name: 'core/test-block',
				innerBlocks: [],
				attributes: {},
				isValid: true,
			} );
		} );

		it( 'should replace the block even if the new block clientId is the same', () => {
			const originalState = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const replacedState = blocks( originalState, {
				type: 'REPLACE_BLOCKS',
				clientIds: [ 'chicken' ],
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/registered-block',
						innerBlocks: [],
					} ),
				],
			} );

			expect( replacedState.byClientId.size ).toBe( 1 );
			expect( originalState.byClientId.get( 'chicken' )!.name ).toBe(
				'core/test-block'
			);
			expect( replacedState.byClientId.get( 'chicken' )!.name ).toBe(
				'core/registered-block'
			);
			expect( replacedState.byClientId.get( 'chicken' )!.clientId ).toBe(
				'chicken'
			);
			expect( Object.fromEntries( replacedState.order ) ).toEqual( {
				'': [ 'chicken' ],
				chicken: [],
			} );
			expect( originalState.tree.get( 'chicken' ) ).not.toBe(
				replacedState.tree.get( 'chicken' )
			);

			const nestedBlock = partial< Block >( {
				clientId: 'chicken',
				name: 'core/test-block',
				attributes: {},
				innerBlocks: [],
			} );
			const wrapperBlock = createBlock( 'core/test-block', {}, [
				nestedBlock,
			] );
			const replacementNestedBlock = partial< Block >( {
				clientId: 'chicken',
				name: 'core/registered-block',
				attributes: {},
				innerBlocks: [],
			} );

			const originalNestedState = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [ wrapperBlock ],
			} );

			const replacedNestedState = blocks( originalNestedState, {
				type: 'REPLACE_BLOCKS',
				clientIds: [ nestedBlock.clientId ],
				blocks: [ replacementNestedBlock ],
			} );

			expect( Object.fromEntries( replacedNestedState.order ) ).toEqual( {
				'': [ wrapperBlock.clientId ],
				[ wrapperBlock.clientId ]: [ replacementNestedBlock.clientId ],
				[ replacementNestedBlock.clientId ]: [],
			} );

			expect(
				originalNestedState.byClientId.get( 'chicken' )!.name
			).toBe( 'core/test-block' );
			expect(
				replacedNestedState.byClientId.get( 'chicken' )!.name
			).toBe( 'core/registered-block' );
		} );

		it( 'should update the block', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					{
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						isValid: false,
						innerBlocks: [],
					},
				],
			} );
			const state = blocks( deepFreeze( original ), {
				type: 'UPDATE_BLOCK',
				clientId: 'chicken',
				updates: {
					attributes: { content: 'ribs' },
					isValid: true,
				},
			} );

			expect( state.byClientId.get( 'chicken' ) ).toEqual( {
				clientId: 'chicken',
				name: 'core/test-block',
				isValid: true,
			} );

			expect( state.attributes.get( 'chicken' ) ).toEqual( {
				content: 'ribs',
			} );
			expect( state.tree.get( '' )!.innerBlocks![ 0 ] ).toBe(
				state.tree.get( 'chicken' )
			);
			expect( state.tree.get( 'chicken' ) ).toEqual( {
				clientId: 'chicken',
				name: 'core/test-block',
				innerBlocks: [],
				attributes: {
					content: 'ribs',
				},
				isValid: true,
			} );
		} );

		it( 'should update innerBlocks on UPDATE_BLOCK', () => {
			const existingChild = partial< Block >( {
				clientId: 'ribs',
				name: 'core/test-block',
				attributes: { content: 'ribs' },
				innerBlocks: [],
			} );
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [ existingChild ],
					} ),
				],
			} );
			const nestedChild = partial< Block >( {
				clientId: 'spice',
				name: 'core/test-block',
				attributes: { content: 'spice' },
				innerBlocks: [],
			} );
			const newChild = partial< Block >( {
				clientId: 'wings',
				name: 'core/test-block',
				attributes: { content: 'wings' },
				innerBlocks: [ nestedChild ],
			} );

			const state = blocks( deepFreeze( original ), {
				type: 'UPDATE_BLOCK',
				clientId: 'chicken',
				updates: {
					innerBlocks: [ existingChild, newChild ],
				},
			} );

			expect( state.byClientId.get( 'chicken' ) ).toEqual( {
				clientId: 'chicken',
				name: 'core/test-block',
			} );
			expect( state.byClientId.get( 'ribs' ) ).toEqual( {
				clientId: 'ribs',
				name: 'core/test-block',
			} );
			expect( state.byClientId.get( 'wings' ) ).toEqual( {
				clientId: 'wings',
				name: 'core/test-block',
			} );
			expect( state.byClientId.get( 'spice' ) ).toEqual( {
				clientId: 'spice',
				name: 'core/test-block',
			} );
			expect( state.attributes.get( 'wings' ) ).toEqual( {
				content: 'wings',
			} );
			expect( state.attributes.get( 'spice' ) ).toEqual( {
				content: 'spice',
			} );
			expect( state.order.get( 'chicken' ) ).toEqual( [
				'ribs',
				'wings',
			] );
			expect( state.order.get( 'wings' ) ).toEqual( [ 'spice' ] );
			expect( state.parents.get( 'ribs' ) ).toBe( 'chicken' );
			expect( state.parents.get( 'wings' ) ).toBe( 'chicken' );
			expect( state.parents.get( 'spice' ) ).toBe( 'wings' );
			expect( state.tree.get( '' )!.innerBlocks[ 0 ] ).toBe(
				state.tree.get( 'chicken' )
			);
			expect(
				state.tree
					.get( 'chicken' )!
					.innerBlocks.map( ( block ) => block.clientId )
			).toEqual( [ 'ribs', 'wings' ] );
			expect( state.tree.get( 'wings' )!.innerBlocks ).toEqual( [
				state.tree.get( 'spice' ),
			] );
			expect( state.isPersistentChange ).toBe( true );

			// Verify undo/redo round-trip via RESET_BLOCKS with tree snapshots.
			const undoneState = blocks( state, {
				type: 'RESET_BLOCKS',
				blocks: original.tree.get( '' )!.innerBlocks as Block[],
			} );
			expect( undoneState.order.get( 'chicken' ) ).toEqual( [ 'ribs' ] );
			expect( undoneState.byClientId.has( 'wings' ) ).toBe( false );
			expect( undoneState.byClientId.has( 'spice' ) ).toBe( false );

			const redoneState = blocks( undoneState, {
				type: 'RESET_BLOCKS',
				blocks: state.tree.get( '' )!.innerBlocks as Block[],
			} );
			expect( redoneState.order.get( 'chicken' ) ).toEqual( [
				'ribs',
				'wings',
			] );
			expect( redoneState.order.get( 'wings' ) ).toEqual( [ 'spice' ] );
			expect( redoneState.parents.get( 'spice' ) ).toBe( 'wings' );
		} );

		it( 'should update attributes, properties, and innerBlocks together on UPDATE_BLOCK', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: { content: 'old' },
						isValid: false,
						innerBlocks: [
							partial< Block >( {
								clientId: 'old-child',
								name: 'core/test-block',
								attributes: {},
								innerBlocks: [
									partial< Block >( {
										clientId: 'old-grandchild',
										name: 'core/test-block',
										attributes: {},
										innerBlocks: [],
									} ),
								],
							} ),
						],
					} ),
				],
			} );
			const replacementChild = partial< Block >( {
				clientId: 'new-child',
				name: 'core/test-block',
				attributes: { content: 'fresh' },
				innerBlocks: [],
			} );

			const state = blocks( deepFreeze( original ), {
				type: 'UPDATE_BLOCK',
				clientId: 'chicken',
				updates: {
					attributes: { content: 'ribs' },
					isValid: true,
					innerBlocks: [ replacementChild ],
				},
			} );

			expect( state.byClientId.get( 'chicken' ) ).toEqual( {
				clientId: 'chicken',
				name: 'core/test-block',
				isValid: true,
			} );
			expect( state.attributes.get( 'chicken' ) ).toEqual( {
				content: 'ribs',
			} );
			expect( state.byClientId.has( 'old-child' ) ).toBe( false );
			expect( state.byClientId.has( 'old-grandchild' ) ).toBe( false );
			expect( state.attributes.has( 'old-child' ) ).toBe( false );
			expect( state.attributes.has( 'old-grandchild' ) ).toBe( false );
			expect( state.parents.has( 'old-child' ) ).toBe( false );
			expect( state.parents.has( 'old-grandchild' ) ).toBe( false );
			expect( state.tree.has( 'old-child' ) ).toBe( false );
			expect( state.tree.has( 'old-grandchild' ) ).toBe( false );
			expect( state.order.get( 'chicken' ) ).toEqual( [ 'new-child' ] );
			expect( state.parents.get( 'new-child' ) ).toBe( 'chicken' );
			expect( state.tree.get( 'chicken' ) ).toEqual( {
				clientId: 'chicken',
				name: 'core/test-block',
				isValid: true,
				attributes: { content: 'ribs' },
				innerBlocks: [ replacementChild ],
			} );
		} );

		it( 'should clear innerBlocks when updated with an empty array on UPDATE_BLOCK', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [
							partial< Block >( {
								clientId: 'ribs',
								name: 'core/test-block',
								attributes: {},
								innerBlocks: [
									partial< Block >( {
										clientId: 'spice',
										name: 'core/test-block',
										attributes: {},
										innerBlocks: [],
									} ),
								],
							} ),
						],
					} ),
				],
			} );

			const state = blocks( deepFreeze( original ), {
				type: 'UPDATE_BLOCK',
				clientId: 'chicken',
				updates: {
					innerBlocks: [],
				},
			} );

			expect( state.order.get( 'chicken' ) ).toEqual( [] );
			expect( state.byClientId.has( 'ribs' ) ).toBe( false );
			expect( state.byClientId.has( 'spice' ) ).toBe( false );
			expect( state.parents.has( 'ribs' ) ).toBe( false );
			expect( state.parents.has( 'spice' ) ).toBe( false );
			expect( state.tree.has( 'ribs' ) ).toBe( false );
			expect( state.tree.has( 'spice' ) ).toBe( false );
			expect( state.tree.get( 'chicken' )!.innerBlocks ).toEqual( [] );
			expect( state.tree.get( '' )!.innerBlocks[ 0 ] ).toBe(
				state.tree.get( 'chicken' )
			);
		} );

		it( 'should ignore UPDATE_BLOCK with innerBlocks for an unknown clientId', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );

			const state = blocks( deepFreeze( original ), {
				type: 'UPDATE_BLOCK',
				clientId: 'unknown',
				updates: {
					innerBlocks: [
						partial< Block >( {
							clientId: 'ribs',
							name: 'core/test-block',
							attributes: {},
							innerBlocks: [],
						} ),
					],
				},
			} );

			expect( state ).toBe( original );
			expect( state.byClientId.has( 'ribs' ) ).toBe( false );
		} );

		it( 'should move the block up', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_UP',
				clientIds: [ 'ribs' ],
			} );

			expect( state.order.get( '' ) ).toEqual( [ 'ribs', 'chicken' ] );
			expect( state.tree.get( '' )!.innerBlocks![ 0 ] ).toBe(
				state.tree.get( 'ribs' )
			);
			expect( state.tree.get( '' )!.innerBlocks![ 1 ] ).toBe(
				state.tree.get( 'chicken' )
			);
			expect( state.tree.get( 'chicken' ) ).toBe(
				original.tree.get( 'chicken' )
			);
		} );

		it( 'should move the block up when rootClientId is null', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_UP',
				clientIds: [ 'ribs' ],
				rootClientId: null,
			} );

			expect( state.order.get( '' ) ).toEqual( [ 'ribs', 'chicken' ] );
		} );

		it( 'should move the nested block up', () => {
			const movedBlock = createBlock( 'core/test-block' );
			const siblingBlock = createBlock( 'core/test-block' );
			const wrapperBlock = createBlock( 'core/test-block', {}, [
				siblingBlock,
				movedBlock,
			] );
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [ wrapperBlock ],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_UP',
				clientIds: [ movedBlock.clientId ],
				rootClientId: wrapperBlock.clientId,
			} );

			expect( Object.fromEntries( state.order ) ).toEqual( {
				'': [ wrapperBlock.clientId ],
				[ wrapperBlock.clientId ]: [
					movedBlock.clientId,
					siblingBlock.clientId,
				],
				[ movedBlock.clientId ]: [],
				[ siblingBlock.clientId ]: [],
			} );

			expect(
				state.tree.get( wrapperBlock.clientId )!.innerBlocks![ 0 ]
			).toBe( state.tree.get( movedBlock.clientId ) );
			expect(
				state.tree.get( wrapperBlock.clientId )!.innerBlocks![ 1 ]
			).toBe( state.tree.get( siblingBlock.clientId ) );
			expect( state.tree.get( movedBlock.clientId ) ).toBe(
				original.tree.get( movedBlock.clientId )
			);
		} );

		it( 'should move multiple blocks up', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'veggies',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_UP',
				clientIds: [ 'ribs', 'veggies' ],
			} );

			expect( state.order.get( '' ) ).toEqual( [
				'ribs',
				'veggies',
				'chicken',
			] );
		} );

		it( 'should move multiple nested blocks up', () => {
			const movedBlockA = createBlock( 'core/test-block' );
			const movedBlockB = createBlock( 'core/test-block' );
			const siblingBlock = createBlock( 'core/test-block' );
			const wrapperBlock = createBlock( 'core/test-block', {}, [
				siblingBlock,
				movedBlockA,
				movedBlockB,
			] );
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [ wrapperBlock ],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_UP',
				clientIds: [ movedBlockA.clientId, movedBlockB.clientId ],
				rootClientId: wrapperBlock.clientId,
			} );

			expect( Object.fromEntries( state.order ) ).toEqual( {
				'': [ wrapperBlock.clientId ],
				[ wrapperBlock.clientId ]: [
					movedBlockA.clientId,
					movedBlockB.clientId,
					siblingBlock.clientId,
				],
				[ movedBlockA.clientId ]: [],
				[ movedBlockB.clientId ]: [],
				[ siblingBlock.clientId ]: [],
			} );
		} );

		it( 'should not move the first block up', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_UP',
				clientIds: [ 'chicken' ],
			} );

			expect( state.order ).toBe( original.order );
		} );

		it( 'should move the block down', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_DOWN',
				clientIds: [ 'chicken' ],
			} );

			expect( state.order.get( '' ) ).toEqual( [ 'ribs', 'chicken' ] );
		} );

		it( 'should move the block down when rootClientId is null', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_DOWN',
				clientIds: [ 'chicken' ],
				rootClientId: null,
			} );

			expect( state.order.get( '' ) ).toEqual( [ 'ribs', 'chicken' ] );
		} );

		it( 'should move the nested block down', () => {
			const movedBlock = createBlock( 'core/test-block' );
			const siblingBlock = createBlock( 'core/test-block' );
			const wrapperBlock = createBlock( 'core/test-block', {}, [
				movedBlock,
				siblingBlock,
			] );
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [ wrapperBlock ],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_DOWN',
				clientIds: [ movedBlock.clientId ],
				rootClientId: wrapperBlock.clientId,
			} );

			expect( Object.fromEntries( state.order ) ).toEqual( {
				'': [ wrapperBlock.clientId ],
				[ wrapperBlock.clientId ]: [
					siblingBlock.clientId,
					movedBlock.clientId,
				],
				[ movedBlock.clientId ]: [],
				[ siblingBlock.clientId ]: [],
			} );
		} );

		it( 'should move multiple blocks down', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'veggies',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_DOWN',
				clientIds: [ 'chicken', 'ribs' ],
			} );

			expect( state.order.get( '' ) ).toEqual( [
				'veggies',
				'chicken',
				'ribs',
			] );
		} );

		it( 'should move multiple nested blocks down', () => {
			const movedBlockA = createBlock( 'core/test-block' );
			const movedBlockB = createBlock( 'core/test-block' );
			const siblingBlock = createBlock( 'core/test-block' );
			const wrapperBlock = createBlock( 'core/test-block', {}, [
				movedBlockA,
				movedBlockB,
				siblingBlock,
			] );
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [ wrapperBlock ],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_DOWN',
				clientIds: [ movedBlockA.clientId, movedBlockB.clientId ],
				rootClientId: wrapperBlock.clientId,
			} );

			expect( Object.fromEntries( state.order ) ).toEqual( {
				'': [ wrapperBlock.clientId ],
				[ wrapperBlock.clientId ]: [
					siblingBlock.clientId,
					movedBlockA.clientId,
					movedBlockB.clientId,
				],
				[ movedBlockA.clientId ]: [],
				[ movedBlockB.clientId ]: [],
				[ siblingBlock.clientId ]: [],
			} );
		} );

		it( 'should not move the last block down', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_DOWN',
				clientIds: [ 'ribs' ],
			} );

			expect( state.order ).toBe( original.order );
		} );

		it( 'should remove the block', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'REMOVE_BLOCKS',
				clientIds: [ 'chicken' ],
			} );

			expect( state.order.get( '' ) ).toEqual( [ 'ribs' ] );
			expect( Object.fromEntries( state.order ) ).not.toHaveProperty(
				'chicken'
			);
			expect( Object.fromEntries( state.parents ) ).toEqual( {
				ribs: '',
			} );
			expect( Object.fromEntries( state.byClientId ) ).toEqual( {
				ribs: {
					clientId: 'ribs',
					name: 'core/test-block',
				},
			} );
			expect( Object.fromEntries( state.attributes ) ).toEqual( {
				ribs: {},
			} );
			expect( state.tree.get( '' )!.innerBlocks ).toHaveLength( 1 );
		} );

		it( 'should remove multiple blocks', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'veggies',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'REMOVE_BLOCKS',
				clientIds: [ 'chicken', 'veggies' ],
			} );

			expect( state.order.get( '' ) ).toEqual( [ 'ribs' ] );
			expect( Object.fromEntries( state.order ) ).not.toHaveProperty(
				'chicken'
			);
			expect( Object.fromEntries( state.order ) ).not.toHaveProperty(
				'veggies'
			);
			expect( Object.fromEntries( state.parents ) ).toEqual( {
				ribs: '',
			} );
			expect( Object.fromEntries( state.byClientId ) ).toEqual( {
				ribs: {
					clientId: 'ribs',
					name: 'core/test-block',
				},
			} );
			expect( Object.fromEntries( state.attributes ) ).toEqual( {
				ribs: {},
			} );
		} );

		it( 'should cascade remove to include inner blocks', () => {
			const block = createBlock( 'core/test-block', {}, [
				createBlock( 'core/test-block', {}, [
					createBlock( 'core/test-block' ),
				] ),
			] );

			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [ block ],
			} );

			const state = blocks( original, {
				type: 'REMOVE_BLOCKS',
				clientIds: [ block.clientId ],
			} );

			expect( state.byClientId ).toEqual( new Map() );
			expect( Object.fromEntries( state.order ) ).toEqual( {
				'': [],
			} );
			expect( Object.fromEntries( state.parents ) ).toEqual( {} );
		} );

		it( 'should insert at the specified index', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'kumquat',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'loquat',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );

			const state = blocks( original, {
				type: 'INSERT_BLOCKS',
				index: 1,
				blocks: [
					partial< Block >( {
						clientId: 'persimmon',
						name: 'core/registered-block',
						innerBlocks: [],
					} ),
				],
			} );

			expect( state.byClientId.size ).toBe( 3 );
			expect( state.order.get( '' ) ).toEqual( [
				'kumquat',
				'persimmon',
				'loquat',
			] );
		} );

		it( 'should insert into the root order when rootClientId is null', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'kumquat',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );

			const state = blocks( original, {
				type: 'INSERT_BLOCKS',
				rootClientId: null,
				blocks: [
					partial< Block >( {
						clientId: 'persimmon',
						name: 'core/registered-block',
						innerBlocks: [],
					} ),
				],
			} );

			expect( state.order.get( '' ) ).toEqual( [
				'kumquat',
				'persimmon',
			] );
			expect( state.order.has( null as unknown as string ) ).toBe(
				false
			);
		} );

		it( 'should move block to lower index', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'veggies',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_TO_POSITION',
				clientIds: [ 'ribs' ],
				index: 0,
			} );

			expect( state.order.get( '' ) ).toEqual( [
				'ribs',
				'chicken',
				'veggies',
			] );
		} );

		it( 'should move block when fromRootClientId and toRootClientId are null', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'veggies',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_TO_POSITION',
				clientIds: [ 'ribs' ],
				fromRootClientId: null,
				toRootClientId: null,
				index: 0,
			} );

			expect( state.order.get( '' ) ).toEqual( [
				'ribs',
				'chicken',
				'veggies',
			] );
		} );

		it( 'should move block to higher index', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'veggies',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_TO_POSITION',
				clientIds: [ 'ribs' ],
				index: 2,
			} );

			expect( state.order.get( '' ) ).toEqual( [
				'chicken',
				'veggies',
				'ribs',
			] );
		} );

		it( 'should not move block if passed same index', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'veggies',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_TO_POSITION',
				clientIds: [ 'ribs' ],
				index: 1,
			} );

			expect( state.order.get( '' ) ).toEqual( [
				'chicken',
				'ribs',
				'veggies',
			] );
		} );

		it( 'should move multiple blocks', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'veggies',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_TO_POSITION',
				clientIds: [ 'ribs', 'veggies' ],
				index: 0,
			} );

			expect( state.order.get( '' ) ).toEqual( [
				'ribs',
				'veggies',
				'chicken',
			] );
		} );

		it( 'should move multiple blocks to different parent', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'veggies',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_TO_POSITION',
				clientIds: [ 'ribs', 'veggies' ],
				fromRootClientId: '',
				toRootClientId: 'chicken',
				index: 0,
			} );

			expect( state.order.get( '' ) ).toEqual( [ 'chicken' ] );
			expect( state.order.get( 'chicken' ) ).toEqual( [
				'ribs',
				'veggies',
			] );
		} );

		it( 'should not remove last block when fromRootClientId is incorrect', () => {
			const original = blocks( undefined, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'ribs',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [
							partial< Block >( {
								clientId: 'nested',
								name: 'core/test-block',
								attributes: {},
								innerBlocks: [],
							} ),
						],
					} ),
				],
			} );
			const state = blocks( original, {
				type: 'MOVE_BLOCKS_TO_POSITION',
				clientIds: [ 'nested' ],
				fromRootClientId: '',
				toRootClientId: '',
				index: 0,
			} );

			// The state should be unchnaged - no blocks moved or removed.
			expect( state.order.get( '' ) ).toEqual( [ 'chicken', 'ribs' ] );
		} );

		describe( 'blocks', () => {
			describe( 'byClientId', () => {
				it( 'should ignore updates to non-existent block', () => {
					const original = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [],
						} )
					);
					const state = blocks( original, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							updated: true,
						},
					} );

					expect( state.byClientId ).toBe( original.byClientId );
				} );

				it( 'should return with same reference if no changes in updates', () => {
					const original = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									clientId: 'kumquat',
									attributes: {
										updated: true,
									},
									innerBlocks: [],
								} ),
							],
						} )
					);
					const state = blocks( original, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							updated: true,
						},
					} );

					expect( state.byClientId ).toBe( state.byClientId );
				} );
			} );

			describe( 'attributes', () => {
				it( 'should return with attribute block updates', () => {
					const original = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									clientId: 'kumquat',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						} )
					);
					const state = blocks( original, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							updated: true,
						},
					} );

					expect( state.attributes.get( 'kumquat' )!.updated ).toBe(
						true
					);
				} );

				it( 'should not updated equal attributes', () => {
					const original = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									clientId: 'kumquat',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						} )
					);
					const state = blocks( original, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							updated: true,
						},
					} );
					const updatedState = blocks( state, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							updated: true,
						},
					} );

					expect( state.attributes.get( 'kumquat' ) ).toBe(
						updatedState.attributes.get( 'kumquat' )
					);
				} );

				it( 'should return with attribute block updates when attributes are unique by block', () => {
					const original = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									clientId: 'kumquat',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						} )
					);
					const state = blocks( original, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							kumquat: { updated: true },
						},
						options: { uniqueByBlock: true },
					} );

					expect( state.attributes.get( 'kumquat' )!.updated ).toBe(
						true
					);
				} );

				it( 'should accumulate attribute block updates', () => {
					const original = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									clientId: 'kumquat',
									attributes: {
										updated: true,
									},
									innerBlocks: [],
								} ),
							],
						} )
					);
					const state = blocks( original, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							moreUpdated: true,
						},
					} );

					expect( state.attributes.get( 'kumquat' ) ).toEqual( {
						updated: true,
						moreUpdated: true,
					} );
				} );

				it( 'should ignore updates to non-existent block', () => {
					const original = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [],
						} )
					);
					const state = blocks( original, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							updated: true,
						},
					} );

					expect( state.attributes ).toBe( original.attributes );
				} );

				it( 'should ignore non-existent blocks among existing ones', () => {
					const original = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									clientId: 'kumquat',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						} )
					);
					const state = blocks( original, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat', 'unknown' ],
						attributes: {
							updated: true,
						},
					} );

					expect( state.attributes.get( 'kumquat' ) ).toEqual( {
						updated: true,
					} );
				} );

				it( 'should ignore blocks without updates when attributes are unique by block', () => {
					const original = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									clientId: 'kumquat',
									attributes: {},
									innerBlocks: [],
								} ),
								partial< Block >( {
									clientId: 'loquat',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						} )
					);
					const state = blocks( original, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat', 'loquat' ],
						attributes: {
							loquat: { updated: true },
						},
						options: { uniqueByBlock: true },
					} );

					expect( state.attributes.get( 'loquat' ) ).toEqual( {
						updated: true,
					} );
				} );

				it( 'should return with same reference if no changes in updates', () => {
					const original = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									clientId: 'kumquat',
									attributes: {
										updated: true,
									},
									innerBlocks: [],
								} ),
							],
						} )
					);
					const state = blocks( original, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							updated: true,
						},
					} );

					expect( state.attributes ).toBe( state.attributes );
				} );

				it( 'should handle undefined attributes', () => {
					const original = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									clientId: 'kumquat',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						} )
					);
					const state = blocks(
						original,
						partial< Action >( {
							type: 'UPDATE_BLOCK_ATTRIBUTES',
							clientIds: [ 'kumquat' ],
						} )
					);

					expect( state.attributes.get( 'kumquat' ) ).toEqual( {} );
				} );
			} );

			describe( 'isPersistentChange', () => {
				it( 'should default a changing state to true', () => {
					const state = deepFreeze(
						blocks( undefined, partial< Action >( {} ) )
					);

					expect( state.isPersistentChange ).toBe( true );
				} );

				it( 'should consider any non-exempt block change as persistent', () => {
					const original = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [],
						} )
					);

					const state = blocks( original, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							updated: true,
						},
					} );

					expect( state.isPersistentChange ).toBe( true );
				} );

				it( 'should consider any non-exempt block change as persistent across unchanging actions', () => {
					let original = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									clientId: 'kumquat',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						} )
					);
					original = blocks( original, {
						// @ts-expect-error Deliberately unknown action type.
						type: 'NOOP',
					} );
					original = blocks( original, {
						// While RECEIVE_BLOCKS changes state, it's considered
						// as ignored, confirmed by this test.
						type: 'RECEIVE_BLOCKS',
						blocks: [],
					} );

					const state = blocks( original, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							updated: false,
						},
					} );

					expect( state.isPersistentChange ).toBe( true );
				} );

				it( 'should consider same block attribute update as exempt', () => {
					let original = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									clientId: 'kumquat',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						} )
					);
					original = blocks( original, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							updated: false,
						},
					} );

					const state = blocks( original, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							updated: true,
						},
					} );

					expect( state.isPersistentChange ).toBe( false );
				} );

				it( 'should flag an explicitly marked persistent change', () => {
					let original = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									clientId: 'kumquat',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						} )
					);
					original = blocks( original, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							updated: false,
						},
					} );
					original = blocks( original, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							updated: true,
						},
					} );

					const state = blocks( original, {
						type: 'MARK_LAST_CHANGE_AS_PERSISTENT',
					} );

					expect( state.isPersistentChange ).toBe( true );
				} );

				it( 'should flag only the next change as not persistent', () => {
					let original = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									clientId: 'kumquat',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						} )
					);
					original = blocks( original, {
						type: 'MARK_NEXT_CHANGE_AS_NOT_PERSISTENT',
					} );

					const nextState = blocks( original, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							updated: true,
						},
					} );

					expect( nextState.isPersistentChange ).toBe( false );

					// A subsequent change should revert to persistent.
					const subsequentState = blocks( nextState, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							other: true,
						},
					} );

					expect( subsequentState.isPersistentChange ).toBe( true );
				} );

				it( 'should flag ignored history for an explicitly marked not persistent change', () => {
					let original = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									clientId: 'kumquat',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						} )
					);
					original = blocks( original, {
						type: 'MARK_NEXT_CHANGE_AS_NOT_PERSISTENT',
						history: 'ignore',
					} );

					const nextState = blocks( original, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							updated: true,
						},
					} );

					expect( nextState.isPersistentChange ).toBe( false );
					expect( nextState.lastBlockChangeHistoryMode ).toBe(
						'ignore'
					);

					// A subsequent change should clear the ignored history.
					const subsequentState = blocks( nextState, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: {
							other: true,
						},
					} );

					expect( subsequentState.isPersistentChange ).toBe( true );
					expect(
						subsequentState.lastBlockChangeHistoryMode
					).toBeUndefined();
				} );

				it( 'keeps a typing run non-persistent across an ignored change to other blocks', () => {
					let state = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									clientId: 'kumquat',
									attributes: {},
									innerBlocks: [],
								} ),
								partial< Block >( {
									clientId: 'container',
									attributes: {},
									innerBlocks: [
										partial< Block >( {
											clientId: 'clone-1',
											attributes: {},
											innerBlocks: [],
										} ),
									],
								} ),
							],
						} )
					);

					state = blocks( state, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: { content: 'a' },
					} );
					expect( state.isPersistentChange ).toBe( true );

					// Another controller re-clones its own blocks between
					// two keystrokes, as a copy of the same entity does when
					// it cannot update its clones in place. That change is
					// ignored by history, so it must not split the typing
					// run either.
					state = blocks( state, {
						type: 'MARK_NEXT_CHANGE_AS_NOT_PERSISTENT',
						history: 'ignore',
					} );
					state = blocks( state, {
						type: 'REPLACE_INNER_BLOCKS',
						rootClientId: 'container',
						blocks: [
							partial< Block >( {
								clientId: 'clone-2',
								attributes: {},
								innerBlocks: [],
							} ),
						],
					} );
					expect( state.isPersistentChange ).toBe( false );
					expect( state.lastBlockChangeHistoryMode ).toBe( 'ignore' );

					state = blocks( state, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: { content: 'ab' },
					} );
					expect( state.isPersistentChange ).toBe( false );
					expect( state.lastBlockChangeHistoryMode ).toBeUndefined();
				} );

				it( 'keeps a typing run non-persistent across an ignored attribute update to another block', () => {
					let state = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									clientId: 'kumquat',
									attributes: {},
									innerBlocks: [],
								} ),
								partial< Block >( {
									clientId: 'clone',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						} )
					);

					state = blocks( state, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: { content: 'a' },
					} );
					expect( state.isPersistentChange ).toBe( true );

					// A container duplicated from the same entity mirrors the
					// keystroke onto its own clone, as a change ignored by
					// history.
					state = blocks( state, {
						type: 'MARK_NEXT_CHANGE_AS_NOT_PERSISTENT',
						history: 'ignore',
					} );
					state = blocks( state, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'clone' ],
						attributes: { clone: { content: 'a' } },
						options: { uniqueByBlock: true },
					} );
					expect( state.isPersistentChange ).toBe( false );

					state = blocks( state, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: { content: 'ab' },
					} );
					expect( state.isPersistentChange ).toBe( false );
				} );

				it( 'starts a persistent change after an ignored change replaces the edited block', () => {
					const initialBlocks = [
						partial< Block >( {
							clientId: 'kumquat',
							attributes: {},
							innerBlocks: [],
						} ),
					];
					let state = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: initialBlocks,
						} )
					);

					state = blocks( state, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: { content: 'a' },
					} );
					expect( state.isPersistentChange ).toBe( true );

					// An undo resets the blocks from the entity, bringing
					// back the attributes from before the typing, so typing
					// into the block again starts a new undo level.
					state = blocks( state, {
						type: 'MARK_NEXT_CHANGE_AS_NOT_PERSISTENT',
						history: 'ignore',
					} );
					state = blocks( state, {
						type: 'RESET_BLOCKS',
						blocks: initialBlocks,
					} );
					expect( state.isPersistentChange ).toBe( false );

					state = blocks( state, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: { content: 'a' },
					} );
					expect( state.isPersistentChange ).toBe( true );
				} );

				it( 'starts a persistent change after an ignored change updates the edited block', () => {
					let state = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									clientId: 'kumquat',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						} )
					);

					state = blocks( state, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: { content: 'a' },
					} );
					expect( state.isPersistentChange ).toBe( true );

					// An undo in a container updates its clones in place.
					// The block is the same one, but its attributes now come
					// from the entity, so typing into it again starts a new
					// undo level.
					state = blocks( state, {
						type: 'MARK_NEXT_CHANGE_AS_NOT_PERSISTENT',
						history: 'ignore',
					} );
					state = blocks( state, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: { kumquat: { content: '' } },
						options: { uniqueByBlock: true },
					} );
					expect( state.isPersistentChange ).toBe( false );

					state = blocks( state, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: { content: 'a' },
					} );
					expect( state.isPersistentChange ).toBe( true );
				} );

				it( 'keeps typing in one block a single undo level after typing in another', () => {
					let state = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									clientId: 'kumquat',
									attributes: {},
									innerBlocks: [],
								} ),
								partial< Block >( {
									clientId: 'loquat',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						} )
					);

					state = blocks( state, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'kumquat' ],
						attributes: { content: 'a' },
					} );
					state = blocks( state, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'loquat' ],
						attributes: { content: 'b' },
					} );
					expect( state.isPersistentChange ).toBe( true );

					// Typing on in the second block, which history does not
					// ignore, joins the undo level its first keystroke
					// opened.
					state = blocks( state, {
						type: 'UPDATE_BLOCK_ATTRIBUTES',
						clientIds: [ 'loquat' ],
						attributes: { content: 'bc' },
					} );
					expect( state.isPersistentChange ).toBe( false );
				} );

				it( 'should retain reference for same state, same persistence', () => {
					const original = deepFreeze(
						blocks( undefined, {
							type: 'RESET_BLOCKS',
							blocks: [],
						} )
					);

					const state = blocks( original, {
						// @ts-expect-error Deliberately unknown action type.
						type: '__INERT__',
					} );

					expect( state ).toBe( original );
				} );
			} );

			describe( 'isIgnoredChange', () => {
				it( 'should consider received blocks as ignored change', () => {
					const resetState = blocks( undefined, {
						// @ts-expect-error Deliberately unknown action type.
						type: 'random action',
					} );
					const state = blocks( resetState, {
						type: 'RECEIVE_BLOCKS',
						blocks: [
							partial< Block >( {
								clientId: 'kumquat',
								attributes: {},
								innerBlocks: [],
							} ),
						],
					} );

					expect( state.isIgnoredChange ).toBe( true );
				} );
			} );

			describe( 'controlledInnerBlocks', () => {
				it( 'should remove the content of the block if it switches from controlled to uncontrolled or opposite', () => {
					const original = blocks( undefined, {
						type: 'RESET_BLOCKS',
						blocks: [
							partial< Block >( {
								clientId: 'chicken',
								name: 'core/test-block',
								attributes: {},
								innerBlocks: [
									partial< Block >( {
										clientId: 'child',
										name: 'core/test-block',
										attributes: {},
										innerBlocks: [],
									} ),
								],
							} ),
						],
					} );

					const state = blocks( original, {
						type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
						clientId: 'chicken',
						hasControlledInnerBlocks: true,
					} );

					expect( state.controlledInnerBlocks.has( 'chicken' ) ).toBe(
						true
					);
					// The previous content of the block should be removed
					// @ts-expect-error `byClientId` is a `Map`, so this reads `undefined`.
					expect( state.byClientId.child ).toBeUndefined();
					expect( state.tree.get( 'child' ) ).toBeUndefined();
					expect( state.tree.get( 'chicken' )!.innerBlocks ).toEqual(
						[]
					);
				} );
				it( 'should preserve the controlled blocks in state and re-attach them in other pieces of state(order, tree, etc..), when we replace inner blocks', () => {
					const initialState = partial< BlocksState >( {
						byClientId: new Map(
							Object.entries( {
								'group-id': {
									clientId: 'group-id',
									name: 'core/group',
									isValid: true,
								},
								'reusable-id': {
									clientId: 'reusable-id',
									name: 'core/block',
									isValid: true,
								},
								'paragraph-id': {
									clientId: 'paragraph-id',
									name: 'core/paragraph',
									isValid: true,
								},
							} )
						),
						order: new Map(
							Object.entries( {
								'': [ 'group-id' ],
								'group-id': [ 'reusable-id' ],
								'reusable-id': [ 'paragraph-id' ],
								'paragraph-id': [],
							} )
						),
						controlledInnerBlocks: new Set( [ 'reusable-id' ] ),
						parents: new Map(
							Object.entries( {
								'group-id': '',
								'reusable-id': 'group-id',
								'paragraph-id': 'reusable-id',
							} )
						),
						tree: new Map(
							Object.entries( {
								'group-id': {
									clientId: 'group-id',
									name: 'core/group',
									isValid: true,
									innerBlocks: [
										{
											clientId: 'reusable-id',
											name: 'core/block',
											isValid: true,
											attributes: {
												ref: 687,
											},
											innerBlocks: [],
										},
									],
								},
								'reusable-id': {
									clientId: 'reusable-id',
									name: 'core/block',
									isValid: true,
									attributes: {
										ref: 687,
									},
									innerBlocks: [],
								},
								'': {
									innerBlocks: [
										{
											clientId: 'group-id',
											name: 'core/group',
											isValid: true,
											innerBlocks: [
												{
													clientId: 'reusable-id',
													name: 'core/block',
													isValid: true,
													attributes: {
														ref: 687,
													},
													innerBlocks: [],
												},
											],
										},
									],
								},
								'paragraph-id': {
									clientId: 'paragraph-id',
									name: 'core/paragraph',
									isValid: true,
									innerBlocks: [],
								},
								'controlled||reusable-id': {
									innerBlocks: [
										{
											clientId: 'paragraph-id',
											name: 'core/paragraph',
											isValid: true,
											innerBlocks: [],
										},
									],
								},
							} )
						) as BlocksState[ 'tree' ],
					} );
					// We will dispatch an action that replaces the inner
					// blocks with the same inner blocks, which contain
					// a controlled block (`reusable-id`).
					const action: Action = {
						type: 'REPLACE_INNER_BLOCKS',
						rootClientId: 'group-id',
						blocks: [
							{
								clientId: 'reusable-id',
								name: 'core/block',
								isValid: true,
								attributes: {
									ref: 687,
								},
								innerBlocks: [],
							},
						],
						updateSelection: false,
					};
					const state = blocks( initialState, action );
					expect( Object.fromEntries( state.order ) ).toEqual(
						expect.objectContaining(
							Object.fromEntries( initialState.order )
						)
					);
					expect( Object.fromEntries( state.tree ) ).toEqual(
						expect.objectContaining(
							Object.fromEntries( initialState.tree )
						)
					);
				} );

				it( 'should preserve controlledInnerBlocks flags across RESET_BLOCKS', () => {
					const original = blocks( undefined, {
						type: 'RESET_BLOCKS',
						blocks: [
							partial< Block >( {
								clientId: 'chicken',
								name: 'core/test-block',
								attributes: {},
								innerBlocks: [],
							} ),
						],
					} );
					const withControlled = blocks( original, {
						type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
						clientId: 'chicken',
						hasControlledInnerBlocks: true,
					} );
					expect(
						withControlled.controlledInnerBlocks.has( 'chicken' )
					).toBe( true );

					const state = blocks( withControlled, {
						type: 'RESET_BLOCKS',
						blocks: [
							partial< Block >( {
								clientId: 'chicken',
								name: 'core/test-block',
								attributes: {},
								innerBlocks: [],
							} ),
						],
					} );

					expect( state.controlledInnerBlocks.has( 'chicken' ) ).toBe(
						true
					);
				} );

				it( 'should preserve controlledInnerBlocks blocks across RESET_BLOCKS', () => {
					const original = blocks( undefined, {
						type: 'RESET_BLOCKS',
						blocks: [
							partial< Block >( {
								clientId: 'chicken',
								name: 'core/test-block',
								attributes: {},
								innerBlocks: [],
							} ),
						],
					} );
					const withControlled = blocks( original, {
						type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
						clientId: 'chicken',
						hasControlledInnerBlocks: true,
					} );

					const withControlledContent = blocks( withControlled, {
						type: 'REPLACE_INNER_BLOCKS',
						rootClientId: 'chicken',
						blocks: [
							partial< Block >( {
								clientId: 'content',
								innerBlocks: [
									partial< Block >( {
										clientId: 'content-inner',
										innerBlocks: [],
									} ),
								],
							} ),
						],
					} );

					expect(
						getBlocks(
							partial< State >( {
								blocks: withControlledContent,
							} ),
							'chicken'
						).map( ( b ) => ( b as Block ).clientId )
					).toEqual( [ 'content' ] );
					expect(
						getBlocks(
							partial< State >( {
								blocks: withControlledContent,
							} ),
							'content'
						).map( ( b ) => ( b as Block ).clientId )
					).toEqual( [ 'content-inner' ] );

					const state = blocks( withControlledContent, {
						type: 'RESET_BLOCKS',
						blocks: [
							partial< Block >( {
								clientId: 'chicken',
								name: 'core/test-block',
								attributes: {},
								innerBlocks: [],
							} ),
						],
					} );

					expect( state.controlledInnerBlocks.has( 'chicken' ) ).toBe(
						true
					);
					expect(
						getBlocks(
							partial< State >( { blocks: state } ),
							'chicken'
						).map( ( b ) => ( b as Block ).clientId )
					).toEqual( [ 'content' ] );
					expect(
						getBlocks(
							partial< State >( { blocks: state } ),
							'content'
						).map( ( b ) => ( b as Block ).clientId )
					).toEqual( [ 'content-inner' ] );
				} );

				it( 'should ignore inner blocks in RESET_BLOCKS for a controlled block with no inner blocks', () => {
					const original = blocks( undefined, {
						type: 'RESET_BLOCKS',
						blocks: [
							partial< Block >( {
								clientId: 'chicken',
								name: 'core/test-block',
								attributes: {},
								innerBlocks: [],
							} ),
						],
					} );
					const withControlled = blocks( original, {
						type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
						clientId: 'chicken',
						hasControlledInnerBlocks: true,
					} );

					// A block preview nested in another one can be reset with
					// inner blocks that the controller did not provide.
					const state = blocks( withControlled, {
						type: 'RESET_BLOCKS',
						blocks: [
							partial< Block >( {
								clientId: 'chicken',
								name: 'core/test-block',
								attributes: {},
								innerBlocks: [
									partial< Block >( {
										clientId: 'ribs',
										name: 'core/test-block',
										attributes: {},
										innerBlocks: [],
									} ),
								],
							} ),
						],
					} );

					const fullState = partial< State >( { blocks: state } );
					expect( state.controlledInnerBlocks.has( 'chicken' ) ).toBe(
						true
					);
					expect( getBlockOrder( fullState, 'chicken' ) ).toEqual(
						[]
					);
					expect( getBlocks( fullState, 'chicken' ) ).toEqual( [] );
					expect(
						( getBlocks( fullState )[ 0 ] as Block ).innerBlocks
					).toEqual( [] );
				} );

				it( 'should keep controlled inner blocks out of the parent tree in RESET_BLOCKS', () => {
					const outer = partial< Block >( {
						clientId: 'chicken',
						name: 'core/test-block',
						attributes: {},
						innerBlocks: [
							partial< Block >( {
								clientId: 'ribs',
								name: 'core/test-block',
								attributes: {},
								innerBlocks: [],
							} ),
						],
					} );
					const original = blocks( undefined, {
						type: 'RESET_BLOCKS',
						blocks: [ outer ],
					} );
					const withControlled = blocks( original, {
						type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
						clientId: 'ribs',
						hasControlledInnerBlocks: true,
					} );
					const withControlledContent = blocks( withControlled, {
						type: 'REPLACE_INNER_BLOCKS',
						rootClientId: 'ribs',
						blocks: [
							partial< Block >( {
								clientId: 'content',
								innerBlocks: [],
							} ),
						],
					} );

					const state = blocks( withControlledContent, {
						type: 'RESET_BLOCKS',
						blocks: [ outer ],
					} );

					const fullState = partial< State >( { blocks: state } );
					const ribs = ( getBlocks( fullState )[ 0 ] as Block )
						.innerBlocks[ 0 ];
					expect( ribs.clientId ).toBe( 'ribs' );
					expect( ribs.innerBlocks ).toEqual( [] );
					expect(
						getBlocks( fullState, 'ribs' ).map(
							( b ) => ( b as Block ).clientId
						)
					).toEqual( [ 'content' ] );
				} );

				it( 'should forget controlledInnerBlocks during full RESET_BLOCKS', () => {
					const templateBlock = partial< Block >( {
						clientId: 'template',
						name: 'core/post-content',
						attributes: {},
						innerBlocks: [],
					} );
					const contentBlock = partial< Block >( {
						clientId: 'content',
						name: 'core/paragraph',
						attributes: {},
						innerBlocks: [],
					} );

					let state = blocks( undefined, {
						type: 'RESET_BLOCKS',
						blocks: [ templateBlock ],
					} );

					state = blocks( state, {
						type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
						clientId: 'template',
						hasControlledInnerBlocks: true,
					} );

					state = blocks( state, {
						type: 'REPLACE_INNER_BLOCKS',
						rootClientId: 'template',
						blocks: [ contentBlock ],
					} );

					// Reset blocks completely, we expect that the controlled blocks are forgotten.
					state = blocks( state, {
						type: 'RESET_BLOCKS',
						blocks: [],
					} );

					// Reset back to the template.
					state = blocks( state, {
						type: 'RESET_BLOCKS',
						blocks: [ templateBlock ],
					} );

					// Expect that the `template`/`content` blocks are reconstructed.
					const fullState = partial< State >( { blocks: state } );
					expect( getBlocks( fullState, 'template' ) ).toEqual( [] );
					expect( getBlockOrder( fullState, 'template' ) ).toEqual(
						[]
					);
				} );

				it( 'should not leave stale controlled tree entries after root replacement and reset', () => {
					const templateBlock = partial< Block >( {
						clientId: 'template',
						name: 'core/post-content',
						attributes: {},
						innerBlocks: [],
					} );
					const contentBlock = partial< Block >( {
						clientId: 'content',
						name: 'core/paragraph',
						attributes: {},
						innerBlocks: [],
					} );

					// Initialize template, simulates root `useBlockSync` initialization.
					let state = blocks( undefined, {
						type: 'RESET_BLOCKS',
						blocks: [ templateBlock ],
					} );

					// Add a controlled child to the template using two actions, simulates inner `useBlockSync` initialization.
					state = blocks( state, {
						type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
						clientId: 'template',
						hasControlledInnerBlocks: true,
					} );

					state = blocks( state, {
						type: 'REPLACE_INNER_BLOCKS',
						rootClientId: 'template',
						blocks: [ contentBlock ],
					} );

					// Reset blocks completely, simulates root `useBlockSync` cleanup.
					state = blocks( state, {
						type: 'RESET_BLOCKS',
						blocks: [],
					} );

					// Unset controlled inner blocks, simulates inner `useBlockSync` cleanup.
					state = blocks( state, {
						type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
						clientId: 'template',
						hasControlledInnerBlocks: false,
					} );

					// Initialize template again, simulates `useBlockSync` after navigation.
					state = blocks( state, {
						type: 'RESET_BLOCKS',
						blocks: [ templateBlock ],
					} );

					// Set controlled inner blocks again, this time to empty.
					state = blocks( state, {
						type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
						clientId: 'template',
						hasControlledInnerBlocks: true,
					} );

					state = blocks( state, {
						type: 'REPLACE_INNER_BLOCKS',
						rootClientId: 'template',
						blocks: [],
					} );

					// At this point the template has empty content, and `useInnerBlockTemplateSync` should apply
					// its template content. It will check if `getBlocks` is empty before applying the template.
					const fullState = partial< State >( { blocks: state } );
					expect( getBlockOrder( fullState, 'template' ) ).toEqual(
						[]
					);
					expect( getBlocks( fullState, 'template' ) ).toEqual( [] );
				} );

				it( 'should not create new state references when setting controlled inner blocks on a block with no inner blocks', () => {
					const original = blocks( undefined, {
						type: 'RESET_BLOCKS',
						blocks: [
							partial< Block >( {
								clientId: 'chicken',
								name: 'core/test-block',
								attributes: {},
								innerBlocks: [],
							} ),
						],
					} );

					const state = blocks( original, {
						type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
						clientId: 'chicken',
						hasControlledInnerBlocks: true,
					} );

					expect( state.controlledInnerBlocks.has( 'chicken' ) ).toBe(
						true
					);
					// The order and byClientId Maps should be the same
					// reference because the block has no inner blocks to
					// remove, so REPLACE_INNER_BLOCKS should be skipped.
					expect( state.order ).toBe( original.order );
					expect( state.byClientId ).toBe( original.byClientId );
					expect( state.attributes ).toBe( original.attributes );
					expect( state.parents ).toBe( original.parents );
				} );
			} );
		} );
	} );

	describe( 'insertionCue', () => {
		it( 'should default to null', () => {
			const state = insertionCue( undefined, partial< Action >( {} ) );

			expect( state ).toBe( null );
		} );

		it( 'should set insertion point', () => {
			const state = insertionCue( null, {
				type: 'SHOW_INSERTION_POINT',
				rootClientId: 'clientId1',
				index: 0,
			} );

			expect( state ).toEqual( {
				rootClientId: 'clientId1',
				index: 0,
			} );
		} );

		it( 'should clear the insertion point', () => {
			const original = deepFreeze( {
				rootClientId: 'clientId1',
				index: 0,
			} );
			const state = insertionCue( original, {
				type: 'HIDE_INSERTION_POINT',
			} );

			expect( state ).toBe( null );
		} );
	} );

	describe( 'isBlockInterfaceHidden()', () => {
		it( 'should set the hide block interface flag to true', () => {
			const state = isBlockInterfaceHidden( false, {
				type: 'HIDE_BLOCK_INTERFACE',
			} );

			expect( state ).toBe( true );
		} );

		it( 'should set the hide block interface flag to false', () => {
			const state = isBlockInterfaceHidden( false, {
				type: 'SHOW_BLOCK_INTERFACE',
			} );

			expect( state ).toBe( false );
		} );
	} );

	describe( 'isTyping()', () => {
		it( 'should set the typing flag to true', () => {
			const state = isTyping( false, {
				type: 'START_TYPING',
			} );

			expect( state ).toBe( true );
		} );

		it( 'should set the typing flag to false', () => {
			const state = isTyping( false, {
				type: 'STOP_TYPING',
			} );

			expect( state ).toBe( false );
		} );
	} );

	describe( 'isDragging', () => {
		it( 'should set the dragging flag to true', () => {
			const state = isDragging( false, {
				type: 'START_DRAGGING',
			} );

			expect( state ).toBe( true );
		} );

		it( 'should set the dragging flag to false', () => {
			const state = isDragging( true, {
				type: 'STOP_DRAGGING',
			} );

			expect( state ).toBe( false );
		} );
	} );

	describe( 'draggedBlocks', () => {
		it( 'should store the dragged client ids when a user starts dragging blocks', () => {
			const clientIds = [ 'block-1', 'block-2', 'block-3' ];
			const state = draggedBlocks( [], {
				type: 'START_DRAGGING_BLOCKS',
				clientIds,
			} );

			expect( state ).toBe( clientIds );
		} );

		it( 'should set the state to an empty array when a user stops dragging blocks', () => {
			const previousState = [ 'block-1', 'block-2', 'block-3' ];
			const state = draggedBlocks( previousState, {
				type: 'STOP_DRAGGING_BLOCKS',
			} );

			expect( state ).toEqual( [] );
		} );
	} );

	describe( 'initialPosition()', () => {
		it( 'should return with block clientId as selected', () => {
			const state = initialPosition(
				undefined,
				partial< Action >( {
					type: 'SELECT_BLOCK',
					initialPosition: -1,
				} )
			);

			expect( state ).toBe( -1 );
		} );

		it( 'should allow setting null value in multi selection', () => {
			const state = initialPosition(
				undefined,
				partial< Action >( {
					type: 'MULTI_SELECT',
					initialPosition: null,
				} )
			);

			expect( state ).toBe( null );
		} );
	} );

	describe( 'isMultiSelecting()', () => {
		it( 'should start multi selection', () => {
			const state = isMultiSelecting( false, {
				type: 'START_MULTI_SELECT',
			} );

			expect( state ).toBe( true );
		} );

		it( 'should end multi selection with selection', () => {
			const state = isMultiSelecting( true, {
				type: 'STOP_MULTI_SELECT',
			} );

			expect( state ).toBe( false );
		} );
	} );

	describe( 'selection()', () => {
		it( 'should set multi selection', () => {
			const action: Action = {
				type: 'MULTI_SELECT',
				start: 'ribs',
				end: 'chicken',
			};
			const state = selection( undefined, action );

			expect( state.selectionStart ).toEqual( { clientId: 'ribs' } );
			expect( state.selectionEnd ).toEqual( { clientId: 'chicken' } );
		} );

		it( 'should reset selection', () => {
			const start = { clientId: 'a' };
			const end = { clientId: 'b' };
			const action: Action = {
				type: 'RESET_SELECTION',
				selectionStart: start,
				selectionEnd: end,
			};
			const state = selection( undefined, action );

			expect( state.selectionStart ).toEqual( start );
			expect( state.selectionEnd ).toEqual( end );
		} );

		it( 'should change selection', () => {
			const action: Action = {
				type: 'SELECTION_CHANGE',
				clientId: 'a',
				attributeKey: 'content',
				startOffset: 1,
				endOffset: 2,
			};
			const state = selection( undefined, action );

			expect( state.selectionStart ).toEqual( {
				clientId: 'a',
				attributeKey: 'content',
				offset: 1,
			} );
			expect( state.selectionEnd ).toEqual( {
				clientId: 'a',
				attributeKey: 'content',
				offset: 2,
			} );
		} );

		it( 'should return with block clientId as selected', () => {
			const action: Action = {
				type: 'SELECT_BLOCK',
				clientId: 'kumquat',
			};
			const state = selection( undefined, action );
			const expected = { clientId: 'kumquat' };

			expect( state.selectionStart ).toEqual( expected );
			expect( state.selectionEnd ).toEqual( expected );
		} );

		it( 'should not update the state if the block is already selected', () => {
			const clientId = 'ribs';
			const original = deepFreeze( {
				selectionStart: { clientId },
				selectionEnd: { clientId },
			} );
			const action: Action = {
				type: 'SELECT_BLOCK',
				clientId,
			};
			const state = selection( original, action );

			expect( state.selectionStart ).toBe( original.selectionStart );
			expect( state.selectionEnd ).toBe( original.selectionEnd );
		} );

		it( 'should unset selection', () => {
			const clientId = 'ribs';
			const original = deepFreeze( {
				selectionStart: { clientId },
				selectionEnd: { clientId },
			} );
			const action: Action = {
				type: 'CLEAR_SELECTED_BLOCK',
			};

			const state = selection( original, action );

			expect( state.selectionStart ).toEqual( {} );
			expect( state.selectionEnd ).toEqual( {} );
		} );

		it( 'should return same reference if clearing selection but no selection', () => {
			const original = deepFreeze( {
				selectionStart: {},
				selectionEnd: {},
			} );
			const action: Action = {
				type: 'CLEAR_SELECTED_BLOCK',
			};

			const state = selection( original, action );

			expect( state.selectionStart ).toBe( original.selectionStart );
			expect( state.selectionEnd ).toBe( original.selectionEnd );
		} );

		it( 'should select inserted block', () => {
			const action: Action = {
				type: 'INSERT_BLOCKS',
				blocks: [ partial< Block >( { clientId: 'ribs' } ) ],
				updateSelection: true,
			};
			const state = selection( undefined, action );
			const expected = { clientId: 'ribs' };

			expect( state.selectionStart ).toEqual( expected );
			expect( state.selectionEnd ).toEqual( expected );
		} );

		it( 'should not update the state if the block moved is already selected', () => {
			const original = deepFreeze( {
				selectionStart: { clientId: 'ribs' },
				selectionEnd: { clientId: 'ribs' },
			} );
			const action: Action = {
				type: 'MOVE_BLOCKS_UP',
				clientIds: [ 'ribs' ],
			};

			const state = selection( original, action );

			expect( state.selectionStart ).toBe( original.selectionStart );
			expect( state.selectionEnd ).toBe( original.selectionEnd );
		} );

		it( 'should replace the selected block', () => {
			const original = deepFreeze( {
				selectionStart: { clientId: 'chicken' },
				selectionEnd: { clientId: 'chicken' },
			} );
			const action: Action = {
				type: 'REPLACE_BLOCKS',
				clientIds: [ 'chicken' ],
				blocks: [ partial< Block >( { clientId: 'wings' } ) ],
			};
			const state = selection( original, action );
			const expected = {
				selectionStart: { clientId: 'wings' },
				selectionEnd: { clientId: 'wings' },
			};

			expect( state.selectionStart ).toEqual( expected.selectionStart );
			expect( state.selectionEnd ).toEqual( expected.selectionEnd );
		} );

		it( 'should not replace the selected block if we keep it at the end when replacing blocks', () => {
			const original = deepFreeze( {
				selectionStart: { clientId: 'wings' },
				selectionEnd: { clientId: 'wings' },
			} );
			const action: Action = {
				type: 'REPLACE_BLOCKS',
				clientIds: [ 'wings' ],
				blocks: [
					partial< Block >( { clientId: 'chicken' } ),
					partial< Block >( { clientId: 'wings' } ),
				],
			};
			const state = selection( original, action );

			expect( state.selectionStart ).toBe( original.selectionStart );
			expect( state.selectionEnd ).toBe( original.selectionEnd );
		} );

		it( 'should replace the selected block if we keep it not at the end when replacing blocks', () => {
			const original = deepFreeze( {
				selectionStart: { clientId: 'chicken' },
				selectionEnd: { clientId: 'chicken' },
			} );
			const action: Action = {
				type: 'REPLACE_BLOCKS',
				clientIds: [ 'chicken' ],
				blocks: [
					partial< Block >( { clientId: 'chicken' } ),
					partial< Block >( { clientId: 'wings' } ),
				],
			};
			const state = selection( original, action );
			const expected = {
				selectionStart: { clientId: 'wings' },
				selectionEnd: { clientId: 'wings' },
			};

			expect( state.selectionStart ).toEqual( expected.selectionStart );
			expect( state.selectionEnd ).toEqual( expected.selectionEnd );
		} );

		it( 'should replace the selected block when is explicitly passed (`indexToSelect`)', () => {
			const original = deepFreeze( {
				selectionStart: { clientId: 'chicken' },
				selectionEnd: { clientId: 'chicken' },
			} );
			const action: Action = {
				type: 'REPLACE_BLOCKS',
				clientIds: [ 'chicken' ],
				blocks: [
					partial< Block >( { clientId: 'rigas' } ),
					partial< Block >( { clientId: 'chicken' } ),
					partial< Block >( { clientId: 'wings' } ),
				],
				indexToSelect: 0,
			};
			const state = selection( original, action );
			expect( state ).toEqual(
				expect.objectContaining( {
					selectionStart: { clientId: 'rigas' },
					selectionEnd: { clientId: 'rigas' },
				} )
			);
		} );

		it( 'should reset if replacing with empty set', () => {
			const original = deepFreeze( {
				selectionStart: { clientId: 'chicken' },
				selectionEnd: { clientId: 'chicken' },
			} );
			const action: Action = {
				type: 'REPLACE_BLOCKS',
				clientIds: [ 'chicken' ],
				blocks: [],
			};

			const state = selection( original, action );

			expect( state.selectionStart ).toEqual( {} );
			expect( state.selectionEnd ).toEqual( {} );
		} );

		it( 'should keep the selected block', () => {
			const original = deepFreeze( {
				selectionStart: { clientId: 'chicken' },
				selectionEnd: { clientId: 'chicken' },
			} );
			const action: Action = {
				type: 'REPLACE_BLOCKS',
				clientIds: [ 'ribs' ],
				blocks: [ partial< Block >( { clientId: 'wings' } ) ],
			};
			const state = selection( original, action );

			expect( state.selectionStart ).toBe( original.selectionStart );
			expect( state.selectionEnd ).toBe( original.selectionEnd );
		} );

		it( 'should remove the selection if we are removing the selected block', () => {
			const original = deepFreeze( {
				selectionStart: { clientId: 'chicken' },
				selectionEnd: { clientId: 'chicken' },
			} );
			const action: Action = {
				type: 'REMOVE_BLOCKS',
				clientIds: [ 'chicken' ],
			};

			const state = selection( original, action );

			expect( state.selectionStart ).toEqual( {} );
			expect( state.selectionEnd ).toEqual( {} );
		} );

		it( 'should keep the selection if we are not removing the selected block', () => {
			const original = deepFreeze( {
				selectionStart: { clientId: 'chicken' },
				selectionEnd: { clientId: 'chicken' },
			} );
			const action: Action = {
				type: 'REMOVE_BLOCKS',
				clientIds: [ 'ribs' ],
			};

			const state = selection( original, action );

			expect( state.selectionStart ).toEqual( original.selectionStart );
			expect( state.selectionEnd ).toEqual( original.selectionEnd );
		} );

		it( 'should update the selection on inner blocks replace if updateSelection is true', () => {
			const original = deepFreeze( {
				selectionStart: { clientId: 'chicken' },
				selectionEnd: { clientId: 'chicken' },
			} );
			const action: Action = {
				type: 'REPLACE_INNER_BLOCKS',
				blocks: [ partial< Block >( { clientId: 'another-block' } ) ],
				rootClientId: 'parent',
				updateSelection: true,
			};
			const state = selection( original, action );
			const expected = {
				selectionStart: { clientId: 'another-block' },
				selectionEnd: { clientId: 'another-block' },
			};

			expect( state.selectionStart ).toEqual( expected.selectionStart );
			expect( state.selectionEnd ).toEqual( expected.selectionEnd );
		} );

		it( 'should keep the same selection on RESET_BLOCKS if the selected blocks continue to exist', () => {
			const original = deepFreeze( {
				selectionStart: { clientId: 'chicken' },
				selectionEnd: { clientId: 'cow' },
			} );
			const action: Action = {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'another-block',
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'chicken',
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'this-is-a-block-too',
						innerBlocks: [],
					} ),
					partial< Block >( { clientId: 'cow', innerBlocks: [] } ),
				],
			};
			const state = selection( original, action );

			expect( state.selectionStart ).toEqual( original.selectionStart );
			expect( state.selectionEnd ).toEqual( original.selectionEnd );
		} );

		it( 'should keep the same selection on RESET_BLOCKS if the selected inner blocks continue to exist', () => {
			const original = deepFreeze( {
				selectionStart: { clientId: 'chicken' },
				selectionEnd: { clientId: 'cow' },
			} );
			const action: Action = {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'group',
						innerBlocks: [
							partial< Block >( {
								clientId: 'chicken',
								innerBlocks: [],
							} ),
							partial< Block >( {
								clientId: 'cow',
								innerBlocks: [],
							} ),
						],
					} ),
				],
			};
			const state = selection( original, action );

			expect( state ).toBe( original );
		} );

		it( 'should collapse the selection on RESET_BLOCKS if the selection start exists, but the end does not', () => {
			const original = deepFreeze( {
				selectionStart: { clientId: 'chicken' },
				selectionEnd: { clientId: 'cow' },
			} );
			const action: Action = {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'another-block',
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'chicken',
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'this-is-a-block-too',
						innerBlocks: [],
					} ),
				],
			};
			const state = selection( original, action );

			expect( state.selectionStart ).toEqual( original.selectionStart );
			expect( state.selectionEnd ).toEqual( original.selectionStart );
		} );

		it( 'should clear the selection on RESET_BLOCKS if the blocks currently selected are removed', () => {
			const original = deepFreeze( {
				selectionStart: { clientId: 'chicken' },
				selectionEnd: { clientId: 'cow' },
			} );
			const action: Action = {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'another-block',
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'this-is-a-block-too',
						innerBlocks: [],
					} ),
				],
			};
			const state = selection( original, action );

			expect( state.selectionStart ).toEqual( {} );
			expect( state.selectionEnd ).toEqual( {} );
		} );
	} );

	describe( 'preferences()', () => {
		it( 'should apply all defaults', () => {
			const state = preferences( undefined, partial< Action >( {} ) );

			expect( state ).toEqual( {
				insertUsage: {},
			} );
		} );
		it( 'should record recently used blocks', () => {
			const state = preferences( deepFreeze( { insertUsage: {} } ), {
				type: 'INSERT_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'bacon',
						name: 'core/embed',
					} ),
				],
				time: 123456,
			} );

			expect( state ).toEqual( {
				insertUsage: {
					'core/embed': {
						time: 123456,
						count: 1,
					},
				},
			} );

			const twoRecentBlocks = preferences(
				deepFreeze( {
					insertUsage: {
						'core/embed': {
							time: 123456,
							count: 1,
						},
					},
				} ),
				{
					type: 'INSERT_BLOCKS',
					blocks: [
						partial< Block >( {
							clientId: 'eggs',
							name: 'core/embed',
						} ),
						partial< Block >( {
							clientId: 'bacon',
							name: 'core/block',
							attributes: { ref: 123 },
						} ),
					],
					time: 123457,
				}
			);

			expect( twoRecentBlocks ).toEqual( {
				insertUsage: {
					'core/embed': {
						time: 123457,
						count: 2,
					},
					'core/block/123': {
						time: 123457,
						count: 1,
					},
				},
			} );
		} );
		describe( 'block variations handling', () => {
			const blockWithVariations = 'core/test-block-with-variations';
			beforeAll( () => {
				const variations = [
					{
						name: 'apple',
						attributes: { fruit: 'apple' },
					},
					{ name: 'orange', attributes: { fruit: 'orange' } },
				].map( ( variation ) =>
					partial< BlockVariation >( {
						...variation,
						isActive: (
							blockAttributes: Record< string, unknown >,
							variationAttributes: Record< string, unknown >
						) =>
							blockAttributes?.fruit ===
							variationAttributes.fruit,
					} )
				);
				registerBlockType(
					blockWithVariations,
					partial< BlockConfiguration >( {
						apiVersion: 3,
						save: noop,
						edit: noop,
						title: 'Fruit with variations',
						variations,
					} )
				);
			} );
			afterAll( () => {
				unregisterBlockType( blockWithVariations );
			} );
			it( 'should return proper results with both found or not found block variation matches', () => {
				const state = preferences( deepFreeze( { insertUsage: {} } ), {
					type: 'INSERT_BLOCKS',
					blocks: [
						partial< Block >( {
							clientId: 'no match',
							name: blockWithVariations,
						} ),
						partial< Block >( {
							clientId: 'not a variation match',
							name: blockWithVariations,
							attributes: { fruit: 'not in a variation' },
						} ),
						partial< Block >( {
							clientId: 'orange',
							name: blockWithVariations,
							attributes: { fruit: 'orange' },
						} ),
						partial< Block >( {
							clientId: 'apple',
							name: blockWithVariations,
							attributes: { fruit: 'apple' },
						} ),
					],
					time: 123456,
				} );

				const orangeVariationName = `${ blockWithVariations }/orange`;
				const appleVariationName = `${ blockWithVariations }/apple`;
				expect( state ).toEqual( {
					insertUsage: expect.objectContaining( {
						[ orangeVariationName ]: {
							time: 123456,
							count: 1,
						},
						[ appleVariationName ]: {
							time: 123456,
							count: 1,
						},
						[ blockWithVariations ]: {
							time: 123456,
							count: 2,
						},
					} ),
				} );
			} );
		} );
		describe( 'default block variation handling', () => {
			const blockWithDefaultVariation =
				'core/test-block-with-default-variation';
			beforeAll( () => {
				registerBlockType(
					blockWithDefaultVariation,
					partial< BlockConfiguration >( {
						apiVersion: 3,
						save: noop,
						edit: noop,
						title: 'Block with a default variation',
						attributes: { layout: { type: 'object' } },
						variations: [
							partial< BlockVariation >( {
								name: 'default',
								attributes: { layout: { type: 'constrained' } },
								isDefault: true,
							} ),
							partial< BlockVariation >( {
								name: 'row',
								attributes: { layout: { type: 'flex' } },
								isActive: [ 'layout.type' ],
							} ),
						],
					} )
				);
			} );
			afterAll( () => {
				unregisterBlockType( blockWithDefaultVariation );
			} );
			it( 'should record inserts that match no variation under the default variation', () => {
				const state = preferences( deepFreeze( { insertUsage: {} } ), {
					type: 'INSERT_BLOCKS',
					blocks: [
						partial< Block >( {
							clientId: 'default',
							name: blockWithDefaultVariation,
							attributes: { layout: { type: 'constrained' } },
						} ),
						partial< Block >( {
							clientId: 'row',
							name: blockWithDefaultVariation,
							attributes: { layout: { type: 'flex' } },
						} ),
					],
					time: 123456,
				} );

				expect( state ).toEqual( {
					insertUsage: {
						[ `${ blockWithDefaultVariation }/default` ]: {
							time: 123456,
							count: 1,
						},
						[ `${ blockWithDefaultVariation }/row` ]: {
							time: 123456,
							count: 1,
						},
					},
				} );
			} );
		} );
	} );

	describe( 'blocksMode', () => {
		it( 'should set mode to html if not set', () => {
			const action: Action = {
				type: 'TOGGLE_BLOCK_MODE',
				clientId: 'chicken',
			};
			const value = blocksMode( deepFreeze( {} ), action );

			expect( value ).toEqual( { chicken: 'html' } );
		} );

		it( 'should toggle mode to visual if set as html', () => {
			const action: Action = {
				type: 'TOGGLE_BLOCK_MODE',
				clientId: 'chicken',
			};
			const value = blocksMode(
				deepFreeze( { chicken: 'html' } ),
				action
			);

			expect( value ).toEqual( { chicken: 'visual' } );
		} );
	} );

	describe( 'template', () => {
		it( 'should default to visible', () => {
			const state = template( undefined, partial< Action >( {} ) );

			expect( state ).toEqual( { isValid: true } );
		} );

		it( 'should reset the validity flag', () => {
			const original = deepFreeze( { isValid: false, template: [] } );
			const state = template( original, {
				type: 'SET_TEMPLATE_VALIDITY',
				isValid: true,
			} );

			expect( state ).toEqual( { isValid: true, template: [] } );
		} );
	} );

	describe( 'settings', () => {
		it( 'should warn about __unstableIsPreviewMode deprecation', () => {
			const settingsObject = settings(
				undefined,
				partial< Action >( {
					type: 'UPDATE_SETTINGS',
					reset: true,
				} )
			);

			expect( settingsObject.__unstableIsPreviewMode ).toBeDefined();
			expect( settingsObject.isPreviewMode ).toBeDefined();

			expect( console ).toHaveWarnedWith(
				'__unstableIsPreviewMode is deprecated since version 6.8. Please use isPreviewMode instead.'
			);
		} );
	} );

	describe( 'blockListSettings', () => {
		it( 'should add new settings', () => {
			const original = deepFreeze( new Map() );

			const state = blockListSettings( original, {
				type: 'UPDATE_BLOCK_LIST_SETTINGS',
				clientId: '9db792c6-a25a-495d-adbd-97d56a4c4189',
				settings: {
					allowedBlocks: [ 'core/paragraph' ],
				},
			} );

			expect( state ).toEqual(
				new Map( [
					[
						'9db792c6-a25a-495d-adbd-97d56a4c4189',
						{
							allowedBlocks: [ 'core/paragraph' ],
						},
					],
				] )
			);
		} );

		it( 'should return same reference if updated as the same', () => {
			const original = deepFreeze(
				new Map( [
					[
						'9db792c6-a25a-495d-adbd-97d56a4c4189',
						{
							allowedBlocks: [ 'core/paragraph' ],
						},
					],
				] )
			);

			const state = blockListSettings( original, {
				type: 'UPDATE_BLOCK_LIST_SETTINGS',
				clientId: '9db792c6-a25a-495d-adbd-97d56a4c4189',
				settings: {
					allowedBlocks: [ 'core/paragraph' ],
				},
			} );

			expect( state ).toBe( original );
		} );

		it( 'should return same reference if updated settings not assigned and id not exists', () => {
			const original = deepFreeze( new Map() );

			const state = blockListSettings( original, {
				type: 'UPDATE_BLOCK_LIST_SETTINGS',
				clientId: '9db792c6-a25a-495d-adbd-97d56a4c4189',
			} );

			expect( state ).toBe( original );
		} );

		it( 'should update the settings of a block', () => {
			const original = deepFreeze(
				new Map( [
					[
						'9db792c6-a25a-495d-adbd-97d56a4c4189',
						{
							allowedBlocks: [ 'core/paragraph' ],
						},
					],
					[
						'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1',
						{
							allowedBlocks: true,
						},
					],
				] )
			);

			const state = blockListSettings( original, {
				type: 'UPDATE_BLOCK_LIST_SETTINGS',
				clientId: '9db792c6-a25a-495d-adbd-97d56a4c4189',
				settings: {
					allowedBlocks: [ 'core/list' ],
				},
			} );

			expect( state ).toEqual(
				new Map( [
					[
						'9db792c6-a25a-495d-adbd-97d56a4c4189',
						{
							allowedBlocks: [ 'core/list' ],
						},
					],
					[
						'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1',
						{
							allowedBlocks: true,
						},
					],
				] )
			);
		} );

		it( 'should remove existing settings if updated settings not assigned', () => {
			const original = deepFreeze(
				new Map( [
					[
						'9db792c6-a25a-495d-adbd-97d56a4c4189',
						{
							allowedBlocks: [ 'core/paragraph' ],
						},
					],
				] )
			);

			const state = blockListSettings( original, {
				type: 'UPDATE_BLOCK_LIST_SETTINGS',
				clientId: '9db792c6-a25a-495d-adbd-97d56a4c4189',
			} );

			expect( state ).toEqual( new Map() );
		} );

		it( 'should remove the settings of a block when it is replaced', () => {
			const original = deepFreeze(
				new Map( [
					[
						'9db792c6-a25a-495d-adbd-97d56a4c4189',
						{
							allowedBlocks: [ 'core/paragraph' ],
						},
					],
					[
						'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1',
						{
							allowedBlocks: true,
						},
					],
				] )
			);

			const state = blockListSettings( original, {
				type: 'REPLACE_BLOCKS',
				clientIds: [ 'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1' ],
				blocks: [],
			} );

			expect( state ).toEqual(
				new Map( [
					[
						'9db792c6-a25a-495d-adbd-97d56a4c4189',
						{
							allowedBlocks: [ 'core/paragraph' ],
						},
					],
				] )
			);
		} );

		it( 'should preserve the settings of a block when its clientId is reused in replacement', () => {
			const original = deepFreeze(
				new Map( [
					[
						'9db792c6-a25a-495d-adbd-97d56a4c4189',
						{
							allowedBlocks: [ 'core/paragraph' ],
						},
					],
					[
						'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1',
						{
							allowedBlocks: true,
						},
					],
				] )
			);

			const state = blockListSettings( original, {
				type: 'REPLACE_BLOCKS',
				clientIds: [ 'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1' ],
				blocks: [
					partial< Block >( {
						clientId: 'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1',
						innerBlocks: [],
					} ),
				],
			} );

			expect( state ).toEqual(
				new Map( [
					[
						'9db792c6-a25a-495d-adbd-97d56a4c4189',
						{
							allowedBlocks: [ 'core/paragraph' ],
						},
					],
					[
						'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1',
						{
							allowedBlocks: true,
						},
					],
				] )
			);
		} );

		it( 'should remove the settings of a block when it is removed', () => {
			const original = deepFreeze(
				new Map( [
					[
						'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1',
						{
							allowedBlocks: true,
						},
					],
				] )
			);

			const state = blockListSettings( original, {
				type: 'REMOVE_BLOCKS',
				clientIds: [ 'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1' ],
			} );

			expect( state ).toEqual( new Map() );
		} );
	} );

	describe( 'lastBlockAttributesChange', () => {
		it( 'defaults to null', () => {
			const state = lastBlockAttributesChange(
				undefined,
				partial< Action >( {} )
			);

			expect( state ).toBe( null );
		} );

		it( 'does not return updated value when block update does not include attributes', () => {
			const original = null;

			const state = lastBlockAttributesChange( original, {
				type: 'UPDATE_BLOCK',
				clientId: 'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1',
				updates: {},
			} );

			expect( state ).toBe( original );
		} );

		it( 'returns updated value when block update includes attributes', () => {
			const original = null;

			const state = lastBlockAttributesChange( original, {
				type: 'UPDATE_BLOCK',
				clientId: 'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1',
				updates: {
					attributes: {
						food: 'banana',
					},
				},
			} );

			expect( state ).toEqual( {
				'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1': { food: 'banana' },
			} );
		} );

		it( 'returns updated value when explicit block attributes update', () => {
			const original = null;

			const state = lastBlockAttributesChange( original, {
				type: 'UPDATE_BLOCK_ATTRIBUTES',
				clientIds: [ 'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1' ],
				attributes: {
					food: 'banana',
				},
			} );

			expect( state ).toEqual( {
				'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1': { food: 'banana' },
			} );
		} );

		it( 'returns updated value when explicit block attributes update are unique by block id', () => {
			const original = null;

			const state = lastBlockAttributesChange( original, {
				type: 'UPDATE_BLOCK_ATTRIBUTES',
				clientIds: [ 'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1' ],
				attributes: {
					'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1': { food: 'banana' },
				},
				options: { uniqueByBlock: true },
			} );

			expect( state ).toEqual( {
				'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1': { food: 'banana' },
			} );
		} );
	} );

	describe( 'lastBlockInserted', () => {
		it( 'should contain client id if last block inserted is called with action INSERT_BLOCKS', () => {
			const expectedClientId = '62bfef6e-d5e9-43ba-b7f9-c77cf354141f';

			const action: Action = {
				blocks: [
					partial< Block >( {
						clientId: expectedClientId,
					} ),
				],
				meta: {
					source: 'inserter_menu',
				},
				type: 'INSERT_BLOCKS',
			};

			const state = lastBlockInserted( {}, action );

			expect( state.clientIds ).toContain( expectedClientId );
		} );

		it( 'should return inserter_menu source if last block inserted is called with action INSERT_BLOCKS', () => {
			const expectedSource = 'inserter_menu';

			const action: Action = {
				blocks: [
					partial< Block >( {
						clientId: '62bfef6e-d5e9-43ba-b7f9-c77cf354141f',
					} ),
				],
				meta: {
					source: expectedSource,
				},
				type: 'INSERT_BLOCKS',
			};

			const state = lastBlockInserted( {}, action );

			expect( state.source ).toBe( expectedSource );
		} );

		it( 'should return state if last block inserted is called with action INSERT_BLOCKS and block list is empty', () => {
			const expectedState = {
				clientIds: [ '9db792c6-a25a-495d-adbd-97d56a4c4189' ],
			};

			const action: Action = {
				blocks: [],
				meta: {
					source: 'inserter_menu',
				},
				type: 'INSERT_BLOCKS',
			};

			const state = lastBlockInserted( expectedState, action );

			expect( state ).toEqual( expectedState );
		} );

		it( 'should return client ids of blocks when called with REPLACE_BLOCKS', () => {
			const clientIdOne = '62bfef6e-d5e9-43ba-b7f9-c77cf354141f';
			const clientIdTwo = '9db792c6-a25a-495d-adbd-97d56a4c4189';

			const action: Action = partial< Action >( {
				blocks: [
					partial< Block >( {
						clientId: clientIdOne,
					} ),
					partial< Block >( {
						clientId: clientIdTwo,
					} ),
				],
				type: 'REPLACE_BLOCKS',
			} );

			const state = lastBlockInserted( {}, action );

			expect( state.clientIds ).toEqual( [ clientIdOne, clientIdTwo ] );
		} );

		it( 'should return client ids of the original blocks when inner blocks are replaced with REPLACE_INNER_BLOCKS', () => {
			const initialBlocks = deepFreeze( [
				'62bfef6e-d5e9-43ba-b7f9-c77cf354141f',
				'9db792c6-a25a-495d-adbd-97d56a4c4189',
			] );

			const action: Action = partial< Action >( {
				blocks: [
					partial< Block >( {
						clientId: 'afd1cb17-2c08-4e7a-91be-007ba7ddc3a1',
					} ),
					partial< Block >( {
						clientId: '14501cc2-90a6-4f52-aa36-ab6e896135d1',
					} ),
				],
				type: 'REPLACE_INNER_BLOCKS',
			} );

			const state = lastBlockInserted(
				{
					clientIds: initialBlocks as string[],
				},
				action
			);

			expect( state.clientIds ).toEqual( initialBlocks );
		} );

		it( 'should return empty state if last block inserted is called with action RESET_BLOCKS', () => {
			const expectedState = {};

			const action: Action = partial< Action >( {
				type: 'RESET_BLOCKS',
			} );

			const state = lastBlockInserted( expectedState, action );

			expect( state ).toEqual( expectedState );
		} );
	} );

	describe( 'blockEditingModes', () => {
		it( 'should return an empty map by default', () => {
			const state = blocks( undefined, partial< Action >( {} ) );
			expect( state.blockEditingModes ).toEqual( new Map() );
		} );

		it( 'should set the editing mode for a block', () => {
			const state = blocks( undefined, partial< Action >( {} ) );
			const newState = blocks( state, {
				type: 'SET_BLOCK_EDITING_MODE',
				clientId: '14501cc2-90a6-4f52-aa36-ab6e896135d1',
				mode: 'default',
			} );
			expect( newState.blockEditingModes ).toEqual(
				new Map( [
					[ '14501cc2-90a6-4f52-aa36-ab6e896135d1', 'default' ],
				] )
			);
		} );

		it( 'should clear the editing mode for a block', () => {
			let state = blocks( undefined, partial< Action >( {} ) );
			state = blocks( state, {
				type: 'SET_BLOCK_EDITING_MODE',
				clientId: '14501cc2-90a6-4f52-aa36-ab6e896135d1',
				mode: 'default',
			} );
			const newState = blocks( state, {
				type: 'UNSET_BLOCK_EDITING_MODE',
				clientId: '14501cc2-90a6-4f52-aa36-ab6e896135d1',
			} );
			expect( newState.blockEditingModes ).toEqual( new Map() );
		} );

		it( 'should preserve editing modes when blocks are reset', () => {
			// Add a template with two template parts.
			let state = blocks( undefined, partial< Action >( {} ) );
			state = blocks( state, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						name: 'core/template-part',
						clientId: 'template-part-1',
						attributes: {},
						innerBlocks: [],
					} ),
					partial< Block >( {
						name: 'core/template-part',
						clientId: 'template-part-2',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );

			// In each of the template parts add a controlled content (a paragraph block).
			state = blocks( state, {
				type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
				clientId: 'template-part-1',
				hasControlledInnerBlocks: true,
			} );
			state = blocks( state, {
				type: 'REPLACE_INNER_BLOCKS',
				rootClientId: 'template-part-1',
				blocks: [
					partial< Block >( {
						name: 'core/paragraph',
						clientId: 'paragraph-1',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );
			state = blocks( state, {
				type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
				clientId: 'template-part-2',
				hasControlledInnerBlocks: true,
			} );
			state = blocks( state, {
				type: 'REPLACE_INNER_BLOCKS',
				rootClientId: 'template-part-2',
				blocks: [
					partial< Block >( {
						name: 'core/paragraph',
						clientId: 'paragraph-2',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );

			// Set block editing modes, just like `DisableNonPageContentBlocks` would do:
			// - the root block to 'disabled'
			// - the template parts to 'contentOnly'
			// - the template part children to 'disabled'
			state = blocks( state, {
				type: 'SET_BLOCK_EDITING_MODE',
				clientId: '',
				mode: 'disabled',
			} );
			state = blocks( state, {
				type: 'SET_BLOCK_EDITING_MODE',
				clientId: 'template-part-1',
				mode: 'contentOnly',
			} );
			state = blocks( state, {
				type: 'SET_BLOCK_EDITING_MODE',
				clientId: 'template-part-2',
				mode: 'contentOnly',
			} );
			state = blocks( state, {
				type: 'SET_BLOCK_EDITING_MODE',
				clientId: 'paragraph-1',
				mode: 'disabled',
			} );
			state = blocks( state, {
				type: 'SET_BLOCK_EDITING_MODE',
				clientId: 'paragraph-2',
				mode: 'disabled',
			} );

			// Reset the template, keeping only one of the template parts.
			state = blocks( state, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						name: 'core/template-part',
						clientId: 'template-part-1',
						attributes: {},
						innerBlocks: [],
					} ),
				],
			} );

			// Check that the editing modes for valid blocks are preserved, and the
			// editing modes for removed blocks are cleared.
			expect( state.blockEditingModes ).toEqual(
				new Map( [
					[ '', 'disabled' ],
					[ 'template-part-1', 'contentOnly' ],
					[ 'paragraph-1', 'disabled' ],
				] )
			);
		} );
	} );

	describe( 'expandedBlock', () => {
		it( 'should return null by default', () => {
			expect( expandedBlock( undefined, partial< Action >( {} ) ) ).toBe(
				null
			);
		} );

		it( 'should set client id for expanded block', () => {
			const state = expandedBlock( null, {
				type: 'SET_BLOCK_EXPANDED_IN_LIST_VIEW',
				clientId: '14501cc2-90a6-4f52-aa36-ab6e896135d1',
			} );
			expect( state ).toBe( '14501cc2-90a6-4f52-aa36-ab6e896135d1' );
		} );

		it( 'should clear the state when a block is selected', () => {
			const state = expandedBlock(
				'14501cc2-90a6-4f52-aa36-ab6e896135d1',
				{
					type: 'SELECT_BLOCK',
					clientId: 'a-different-block',
				}
			);
			expect( state ).toBe( null );
		} );
	} );

	describe( 'editedContentOnlySection', () => {
		it( 'returns undefined by default', () => {
			expect(
				editedContentOnlySection( undefined, {
					// @ts-expect-error Deliberately unknown action type.
					type: 'UNKNOWN',
				} )
			).toBeUndefined();
		} );

		it( 'sets the clientId on EDIT_CONTENT_ONLY_SECTION', () => {
			const state = editedContentOnlySection( undefined, {
				type: 'EDIT_CONTENT_ONLY_SECTION',
				clientId: 'block-1',
			} );
			expect( state ).toBe( 'block-1' );
		} );

		it( 'clears the clientId when EDIT_CONTENT_ONLY_SECTION has no clientId', () => {
			const state = editedContentOnlySection(
				'block-1',
				partial< Action >( {
					type: 'EDIT_CONTENT_ONLY_SECTION',
				} )
			);
			expect( state ).toBeUndefined();
		} );

		it( 'clears when the edited section is directly removed via REMOVE_BLOCKS', () => {
			const state = editedContentOnlySection( 'block-1', {
				type: 'REMOVE_BLOCKS',
				clientIds: [ 'block-1' ],
			} );
			expect( state ).toBeUndefined();
		} );

		it( 'keeps state when REMOVE_BLOCKS targets other blocks', () => {
			const state = editedContentOnlySection( 'block-1', {
				type: 'REMOVE_BLOCKS',
				clientIds: [ 'block-2', 'block-3' ],
			} );
			expect( state ).toBe( 'block-1' );
		} );

		it( 'clears when the edited section is directly replaced via REPLACE_BLOCKS', () => {
			const state = editedContentOnlySection( 'block-1', {
				type: 'REPLACE_BLOCKS',
				clientIds: [ 'block-1' ],
				blocks: [
					partial< Block >( {
						clientId: 'block-new',
						innerBlocks: [],
					} ),
				],
			} );
			expect( state ).toBeUndefined();
		} );

		it( 'keeps state when REPLACE_BLOCKS targets other blocks', () => {
			const state = editedContentOnlySection( 'block-1', {
				type: 'REPLACE_BLOCKS',
				clientIds: [ 'block-2' ],
				blocks: [
					partial< Block >( {
						clientId: 'block-new',
						innerBlocks: [],
					} ),
				],
			} );
			expect( state ).toBe( 'block-1' );
		} );

		it( 'clears when RESET_BLOCKS does not include the edited section', () => {
			const state = editedContentOnlySection( 'block-1', {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'block-2',
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'block-3',
						innerBlocks: [],
					} ),
				],
			} );
			expect( state ).toBeUndefined();
		} );

		it( 'keeps state when RESET_BLOCKS includes the edited section at the top level', () => {
			const state = editedContentOnlySection( 'block-1', {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'block-1',
						innerBlocks: [],
					} ),
					partial< Block >( {
						clientId: 'block-2',
						innerBlocks: [],
					} ),
				],
			} );
			expect( state ).toBe( 'block-1' );
		} );

		it( 'keeps state when RESET_BLOCKS includes the edited section nested in innerBlocks', () => {
			const state = editedContentOnlySection( 'block-1', {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'block-parent',
						innerBlocks: [
							partial< Block >( {
								clientId: 'block-1',
								innerBlocks: [],
							} ),
						],
					} ),
				],
			} );
			expect( state ).toBe( 'block-1' );
		} );

		it( 'does not clear on unrelated actions when state is set', () => {
			const state = editedContentOnlySection( 'block-1', {
				type: 'SELECT_BLOCK',
				clientId: 'block-2',
			} );
			expect( state ).toBe( 'block-1' );
		} );

		it( 'does not run cleanup logic when state is already empty', () => {
			const state = editedContentOnlySection( undefined, {
				type: 'REMOVE_BLOCKS',
				clientIds: [ 'block-1' ],
			} );
			expect( state ).toBeUndefined();
		} );
	} );

	describe( 'insertionPoint', () => {
		it( 'should default to null', () => {
			const state = insertionPoint( undefined, partial< Action >( {} ) );

			expect( state ).toBe( null );
		} );

		it( 'should set insertion point', () => {
			const state = insertionPoint( null, {
				type: 'SET_INSERTION_POINT',
				value: {
					rootClientId: 'clientId1',
					index: 4,
				},
			} );

			expect( state ).toEqual( {
				rootClientId: 'clientId1',
				index: 4,
			} );
		} );

		it( 'should clear the insertion point on block selection', () => {
			const original = deepFreeze( {
				rootClientId: 'clientId1',
				index: 4,
			} );
			const state = insertionPoint(
				original,
				partial< Action >( {
					type: 'SELECT_BLOCK',
				} )
			);

			expect( state ).toBe( null );
		} );
	} );

	describe( 'withDerivedBlockEditingModes', () => {
		const testReducer = withDerivedBlockEditingModes(
			// @ts-expect-error The test combines only the slices the reducer reads.
			combineReducers( {
				blocks,
				settings,
				zoomLevel,
				blockListSettings,
				editedContentOnlySection,
			} )
		);

		function dispatchActions(
			actions: Action[],
			reducer: typeof testReducer,
			initialState = partial< State >( {} )
		) {
			return actions.reduce( ( _state, action ) => {
				return reducer( _state, action );
			}, initialState );
		}

		beforeEach( () => {
			isContentBlock.mockImplementation(
				( blockName: string ) => blockName === 'core/paragraph'
			);
		} );

		afterAll( () => {
			isContentBlock.mockRestore();
		} );

		describe( 'edit mode', () => {
			let initialState: State;
			beforeEach( () => {
				initialState = dispatchActions(
					[
						{
							type: 'UPDATE_SETTINGS',
							settings: {
								[ sectionRootClientIdKey ]: '',
							},
						},
						{
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									name: 'core/group',
									clientId: 'group-1',
									attributes: {},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId: 'paragraph-1',
											attributes: {},
											innerBlocks: [],
										} ),
										partial< Block >( {
											name: 'core/group',
											clientId: 'group-2',
											attributes: {},
											innerBlocks: [
												partial< Block >( {
													name: 'core/paragraph',
													clientId: 'paragraph-2',
													attributes: {},
													innerBlocks: [],
												} ),
											],
										} ),
									],
								} ),
							],
						},
					],
					testReducer
				);
			} );

			it( 'returns no block editing modes when zoomed out is not active and there are no synced patterns', () => {
				expect( initialState.derivedBlockEditingModes ).toEqual(
					new Map()
				);
			} );
		} );

		describe( 'synced patterns', () => {
			let initialState: State;
			beforeEach( () => {
				// Simulates how the editor typically inserts controlled blocks,
				// - first the pattern is inserted with no inner blocks.
				// - next the pattern is marked as a controlled block.
				// - finally, once the inner blocks of the pattern are received, they're inserted.
				// This process is repeated for the two patterns in this test.
				initialState = dispatchActions(
					[
						{
							type: 'UPDATE_SETTINGS',
							settings: {
								[ sectionRootClientIdKey ]: '',
							},
						},
						{
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									name: 'core/group',
									clientId: 'group-1',
									attributes: {},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId: 'paragraph-1',
											attributes: {},
											innerBlocks: [],
										} ),
										partial< Block >( {
											name: 'core/group',
											clientId: 'group-2',
											attributes: {},
											innerBlocks: [
												partial< Block >( {
													name: 'core/paragraph',
													clientId: 'paragraph-2',
													attributes: {},
													innerBlocks: [],
												} ),
											],
										} ),
									],
								} ),
							],
						},
						{
							type: 'INSERT_BLOCKS',
							rootClientId: '',
							blocks: [
								partial< Block >( {
									name: 'core/block',
									clientId: 'root-pattern',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						},
						{
							type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
							clientId: 'root-pattern',
							hasControlledInnerBlocks: true,
						},
						{
							type: 'REPLACE_INNER_BLOCKS',
							rootClientId: 'root-pattern',
							blocks: [
								partial< Block >( {
									name: 'core/block',
									clientId: 'nested-pattern',
									attributes: {},
									innerBlocks: [],
								} ),
								partial< Block >( {
									name: 'core/paragraph',
									clientId: 'pattern-paragraph',
									attributes: {},
									innerBlocks: [],
								} ),
								partial< Block >( {
									name: 'core/group',
									clientId: 'pattern-group',
									attributes: {},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId:
												'pattern-paragraph-with-overrides',
											attributes: {
												metadata: {
													bindings: {
														__default:
															'core/pattern-overrides',
													},
												},
											},
											innerBlocks: [],
										} ),
									],
								} ),
							],
						},
						{
							type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
							clientId: 'nested-pattern',
							hasControlledInnerBlocks: true,
						},
						{
							type: 'REPLACE_INNER_BLOCKS',
							rootClientId: 'nested-pattern',
							blocks: [
								partial< Block >( {
									name: 'core/paragraph',
									clientId: 'nested-paragraph',
									attributes: {},
									innerBlocks: [],
								} ),
								partial< Block >( {
									name: 'core/group',
									clientId: 'nested-group',
									attributes: {},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId:
												'nested-paragraph-with-overrides',
											attributes: {
												metadata: {
													bindings: {
														__default:
															'core/pattern-overrides',
													},
												},
											},
											innerBlocks: [],
										} ),
									],
								} ),
							],
						},
					],
					testReducer,
					initialState
				);
			} );

			it( 'returns the expected block editing modes for synced patterns', () => {
				// Only the parent pattern and its own children that have bindings
				// are in contentOnly mode. All other blocks are disabled.
				expect( initialState.derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'pattern-paragraph': 'disabled',
							'pattern-group': 'disabled',
							'pattern-paragraph-with-overrides': 'contentOnly',
							'nested-pattern': 'disabled',
							'nested-paragraph': 'disabled',
							'nested-group': 'disabled',
							'nested-paragraph-with-overrides': 'disabled',
						} )
					)
				);
			} );

			it( 'removes block editing modes when synced patterns are removed', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'REMOVE_BLOCKS',
							clientIds: [ 'root-pattern' ],
						},
					],
					testReducer,
					initialState
				);

				expect( derivedBlockEditingModes ).toEqual( new Map() );
			} );

			it( 'synced pattern inner blocks keep their editing modes when inside an editedContentOnlySection', () => {
				// Set up an unsynced pattern containing a synced pattern.
				// When the unsynced pattern is the editedContentOnlySection,
				// synced pattern inner blocks should retain their locked modes
				// rather than becoming fully editable ('default').
				const stateWithSyncedInUnsynced = dispatchActions(
					[
						{
							type: 'UPDATE_SETTINGS',
							settings: {
								[ sectionRootClientIdKey ]: '',
							},
						},
						{
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									name: 'core/group',
									clientId: 'unsynced-pattern-group',
									attributes: {
										metadata: {
											patternName: 'test-pattern',
										},
									},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId: 'paragraph-in-unsynced',
											attributes: {},
											innerBlocks: [],
										} ),
										partial< Block >( {
											name: 'core/block',
											clientId: 'synced-in-unsynced',
											attributes: {},
											innerBlocks: [],
										} ),
									],
								} ),
							],
						},
						{
							type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
							clientId: 'synced-in-unsynced',
							hasControlledInnerBlocks: true,
						},
						{
							type: 'REPLACE_INNER_BLOCKS',
							rootClientId: 'synced-in-unsynced',
							blocks: [
								partial< Block >( {
									name: 'core/paragraph',
									clientId: 'synced-inner-paragraph',
									attributes: {},
									innerBlocks: [],
								} ),
								partial< Block >( {
									name: 'core/group',
									clientId: 'synced-inner-group',
									attributes: {},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId:
												'synced-inner-paragraph-with-overrides',
											attributes: {
												metadata: {
													bindings: {
														__default:
															'core/pattern-overrides',
													},
												},
											},
											innerBlocks: [],
										} ),
									],
								} ),
							],
						},
					],
					testReducer
				);

				// Start editing the unsynced pattern section.
				const editingState = dispatchActions(
					[
						{
							type: 'EDIT_CONTENT_ONLY_SECTION',
							clientId: 'unsynced-pattern-group',
						},
					],
					testReducer,
					stateWithSyncedInUnsynced
				);

				expect( editingState.derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							// Root is outside the edited section.
							'': 'disabled',
							// The edited section itself is fully editable.
							'unsynced-pattern-group': 'default',
							// Non-synced child of the edited section is fully editable.
							'paragraph-in-unsynced': 'default',
							// synced-in-unsynced (core/block) has no derived mode —
							// the synced pattern logic returns early without setting one.
							// Inner blocks of the synced pattern retain their locked modes.
							'synced-inner-paragraph': 'disabled',
							'synced-inner-group': 'disabled',
							'synced-inner-paragraph-with-overrides':
								'contentOnly',
						} )
					)
				);
			} );

			it( 'nested synced patterns remain disabled when inside an editedContentOnlySection', () => {
				// Set up an unsynced pattern containing a synced pattern,
				// which itself contains another synced pattern.
				// All doubly-nested synced pattern blocks should remain disabled.
				const stateWithNestedSynced = dispatchActions(
					[
						{
							type: 'UPDATE_SETTINGS',
							settings: {
								[ sectionRootClientIdKey ]: '',
							},
						},
						{
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									name: 'core/group',
									clientId: 'unsynced-pattern-group',
									attributes: {
										metadata: {
											patternName: 'test-pattern',
										},
									},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId: 'paragraph-in-unsynced',
											attributes: {},
											innerBlocks: [],
										} ),
										partial< Block >( {
											name: 'core/block',
											clientId: 'synced-in-unsynced',
											attributes: {},
											innerBlocks: [],
										} ),
									],
								} ),
							],
						},
						{
							type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
							clientId: 'synced-in-unsynced',
							hasControlledInnerBlocks: true,
						},
						{
							type: 'REPLACE_INNER_BLOCKS',
							rootClientId: 'synced-in-unsynced',
							blocks: [
								partial< Block >( {
									name: 'core/paragraph',
									clientId:
										'synced-inner-paragraph-with-overrides',
									attributes: {
										metadata: {
											bindings: {
												__default:
													'core/pattern-overrides',
											},
										},
									},
									innerBlocks: [],
								} ),
								partial< Block >( {
									name: 'core/block',
									clientId: 'nested-synced',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						},
						{
							type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
							clientId: 'nested-synced',
							hasControlledInnerBlocks: true,
						},
						{
							type: 'REPLACE_INNER_BLOCKS',
							rootClientId: 'nested-synced',
							blocks: [
								partial< Block >( {
									name: 'core/paragraph',
									clientId: 'deeply-nested-paragraph',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						},
					],
					testReducer
				);

				// Start editing the unsynced pattern section.
				const editingState = dispatchActions(
					[
						{
							type: 'EDIT_CONTENT_ONLY_SECTION',
							clientId: 'unsynced-pattern-group',
						},
					],
					testReducer,
					stateWithNestedSynced
				);

				expect( editingState.derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							// Root is outside the edited section.
							'': 'disabled',
							// The edited section itself is fully editable.
							'unsynced-pattern-group': 'default',
							// Non-synced child of the edited section is fully editable.
							'paragraph-in-unsynced': 'default',
							// synced-in-unsynced (core/block) has no derived mode.
							// Its direct inner block with bindings retains contentOnly.
							'synced-inner-paragraph-with-overrides':
								'contentOnly',
							// The doubly-nested synced pattern and its inner blocks
							// are all disabled.
							'nested-synced': 'disabled',
							'deeply-nested-paragraph': 'disabled',
						} )
					)
				);
			} );

			it( 'disables a sibling synced pattern when an unsynced pattern is the editedContentOnlySection', () => {
				// Set up two sibling blocks at the root:
				// 1. An unsynced pattern (core/group with patternName)
				// 2. A synced pattern (core/block with controlled inner blocks)
				// When the unsynced pattern becomes the editedContentOnlySection,
				// the synced pattern and all its contents should be disabled.
				const stateWithSiblingPatterns = dispatchActions(
					[
						{
							type: 'UPDATE_SETTINGS',
							settings: {
								[ sectionRootClientIdKey ]: '',
							},
						},
						{
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									name: 'core/group',
									clientId: 'unsynced-pattern',
									attributes: {
										metadata: {
											patternName: 'test-pattern',
										},
									},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId:
												'unsynced-pattern-paragraph',
											attributes: {},
											innerBlocks: [],
										} ),
									],
								} ),
								partial< Block >( {
									name: 'core/block',
									clientId: 'sibling-synced-pattern',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						},
						{
							type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
							clientId: 'sibling-synced-pattern',
							hasControlledInnerBlocks: true,
						},
						{
							type: 'REPLACE_INNER_BLOCKS',
							rootClientId: 'sibling-synced-pattern',
							blocks: [
								partial< Block >( {
									name: 'core/paragraph',
									clientId: 'synced-pattern-paragraph',
									attributes: {},
									innerBlocks: [],
								} ),
								partial< Block >( {
									name: 'core/paragraph',
									clientId:
										'synced-pattern-paragraph-with-overrides',
									attributes: {
										metadata: {
											bindings: {
												__default:
													'core/pattern-overrides',
											},
										},
									},
									innerBlocks: [],
								} ),
							],
						},
					],
					testReducer
				);

				// Start editing the unsynced pattern section.
				const editingState = dispatchActions(
					[
						{
							type: 'EDIT_CONTENT_ONLY_SECTION',
							clientId: 'unsynced-pattern',
						},
					],
					testReducer,
					stateWithSiblingPatterns
				);

				expect( editingState.derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							// Root is outside the edited section.
							'': 'disabled',
							// The edited unsynced pattern is fully editable.
							'unsynced-pattern': 'default',
							'unsynced-pattern-paragraph': 'default',
							// The sibling synced pattern and all its inner blocks
							// are disabled because they're outside the edited section.
							'sibling-synced-pattern': 'disabled',
							'synced-pattern-paragraph': 'disabled',
							'synced-pattern-paragraph-with-overrides':
								'disabled',
						} )
					)
				);
			} );

			it( 'returns the expected block editing modes for synced patterns when switching to zoomed out mode', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'SET_ZOOM_LEVEL',
							zoom: 'auto-scaled',
						},
					],
					testReducer,
					initialState
				);

				expect( derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'': 'contentOnly', // Section root.
							'group-1': 'contentOnly', // Section.
							'paragraph-1': 'disabled',
							'group-2': 'disabled',
							'paragraph-2': 'disabled',
							'root-pattern': 'contentOnly', // Pattern and section.
							'pattern-paragraph': 'disabled',
							'pattern-group': 'disabled',
							'pattern-paragraph-with-overrides': 'disabled',
							'nested-pattern': 'disabled',
							'nested-paragraph': 'disabled',
							'nested-group': 'disabled',
							'nested-paragraph-with-overrides': 'disabled',
						} )
					)
				);
			} );
		} );

		describe( 'contentOnly template locking', () => {
			let initialState: State;
			beforeEach( () => {
				initialState = dispatchActions(
					[
						{
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									name: 'core/group',
									clientId: 'group-1',
									attributes: {},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId: 'paragraph-1',
											attributes: {},
											innerBlocks: [],
										} ),
										partial< Block >( {
											name: 'core/group',
											clientId: 'group-2',
											attributes: {},
											innerBlocks: [
												partial< Block >( {
													name: 'core/paragraph',
													clientId: 'paragraph-2',
													attributes: {},
													innerBlocks: [],
												} ),
											],
										} ),
									],
								} ),
							],
						},
						{
							type: 'UPDATE_BLOCK_LIST_SETTINGS',
							clientId: 'group-1',
							settings: {
								templateLock: 'contentOnly',
							},
						},
					],
					testReducer,
					initialState
				);
			} );

			it( 'returns the expected block editing modes for a parent block with contentOnly template locking', () => {
				// Only the parent pattern and its own children that have bindings
				// are in contentOnly mode. All other blocks are disabled.
				expect( initialState.derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'paragraph-1': 'contentOnly',
							'group-2': 'disabled',
							'paragraph-2': 'contentOnly',
						} )
					)
				);
			} );

			it( 'removes block editing modes when template locking is removed', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'UPDATE_BLOCK_LIST_SETTINGS',
							clientId: 'group-1',
							settings: {
								templateLock: false,
							},
						},
					],
					testReducer,
					initialState
				);

				expect( derivedBlockEditingModes ).toEqual( new Map() );
			} );

			it( 'allows explicitly set blockEditingModes to override the contentOnly template locking', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'SET_BLOCK_EDITING_MODE',
							clientId: 'paragraph-2',
							mode: 'disabled',
						},
					],
					testReducer,
					initialState
				);

				expect( derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'paragraph-1': 'contentOnly',
							'group-2': 'disabled',
							// Paragraph 2 already has an explicit mode, so isn't set as a derived mode.
						} )
					)
				);
			} );
			it( 'the editContentOnlySection action switches the section and all children to default mode when editing, then restores contentOnly modes when stopped', () => {
				// Initial state should match the contentOnly template locking test
				expect( initialState.derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'paragraph-1': 'contentOnly',
							'group-2': 'disabled',
							'paragraph-2': 'contentOnly',
						} )
					)
				);

				// Start editing the content-only section
				const editingState = dispatchActions(
					[
						{
							type: 'EDIT_CONTENT_ONLY_SECTION',
							clientId: 'group-1',
						},
					],
					testReducer,
					initialState
				);

				// All blocks in the section should now be in default mode
				expect( editingState.derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							// blocks outside the section are disabled.
							'': 'disabled',
							// blocks inside the section are fully editable.
							'group-1': 'default',
							'paragraph-1': 'default',
							'group-2': 'default',
							'paragraph-2': 'default',
						} )
					)
				);

				// Stop editing the content-only section
				const restoredState = dispatchActions(
					[
						partial< Action >( {
							type: 'EDIT_CONTENT_ONLY_SECTION',
						} ),
					],
					testReducer,
					editingState
				);

				// Should restore to original contentOnly modes
				expect( restoredState.derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'paragraph-1': 'contentOnly',
							'group-2': 'disabled',
							'paragraph-2': 'contentOnly',
						} )
					)
				);
			} );

			it( 'editContentOnlySection only affects the edited section, not other blocks', () => {
				// Set up a state with two separate contentOnly sections
				const stateWithTwoSections = dispatchActions(
					[
						{
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									name: 'core/group',
									clientId: 'section-1',
									attributes: {},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId: 'section-1-paragraph',
											attributes: {},
											innerBlocks: [],
										} ),
									],
								} ),
								partial< Block >( {
									name: 'core/group',
									clientId: 'section-2',
									attributes: {},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId: 'section-2-paragraph',
											attributes: {},
											innerBlocks: [],
										} ),
									],
								} ),
							],
						},
						{
							type: 'UPDATE_BLOCK_LIST_SETTINGS',
							clientId: 'section-1',
							settings: {
								templateLock: 'contentOnly',
							},
						},
						{
							type: 'UPDATE_BLOCK_LIST_SETTINGS',
							clientId: 'section-2',
							settings: {
								templateLock: 'contentOnly',
							},
						},
					],
					testReducer
				);

				// Both sections should be in contentOnly mode initially
				expect( stateWithTwoSections.derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'section-1-paragraph': 'contentOnly',
							'section-2-paragraph': 'contentOnly',
						} )
					)
				);

				// Start editing only section-1
				const editingSection1 = dispatchActions(
					[
						{
							type: 'EDIT_CONTENT_ONLY_SECTION',
							clientId: 'section-1',
						},
					],
					testReducer,
					stateWithTwoSections
				);

				expect( editingSection1.derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							// Blocks outside the section are disabled.
							'': 'disabled',
							'section-2': 'disabled',
							'section-2-paragraph': 'disabled',
							// Block inside the section are fully editable.
							'section-1': 'default',
							'section-1-paragraph': 'default',
						} )
					)
				);
			} );
		} );

		describe( 'zoom out mode', () => {
			let initialState: State;

			beforeEach( () => {
				initialState = dispatchActions(
					[
						{
							type: 'UPDATE_SETTINGS',
							settings: {
								[ sectionRootClientIdKey ]: '',
							},
						},
						{
							type: 'SET_ZOOM_LEVEL',
							zoom: 'auto-scaled',
						},
						{
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									name: 'core/group',
									clientId: 'group-1',
									attributes: {},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId: 'paragraph-1',
											attributes: {},
											innerBlocks: [],
										} ),
										partial< Block >( {
											name: 'core/group',
											clientId: 'group-2',
											attributes: {},
											innerBlocks: [
												partial< Block >( {
													name: 'core/paragraph',
													clientId: 'paragraph-2',
													attributes: {},
													innerBlocks: [],
												} ),
											],
										} ),
									],
								} ),
							],
						},
					],
					testReducer
				);
			} );

			it( 'returns the expected block editing modes', () => {
				expect( initialState.derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'': 'contentOnly', // Section root.
							'group-1': 'contentOnly', // Section block.
							'paragraph-1': 'disabled',
							'group-2': 'disabled',
							'paragraph-2': 'disabled',
						} )
					)
				);
			} );

			it( 'removes block editing modes when blocks are removed', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'REMOVE_BLOCKS',
							clientIds: [ 'group-2' ],
						},
					],
					testReducer,
					initialState
				);

				expect( derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'': 'contentOnly',
							'group-1': 'contentOnly',
							'paragraph-1': 'disabled',
						} )
					)
				);
			} );

			it( 'updates block editing modes when new blocks are inserted', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'INSERT_BLOCKS',
							rootClientId: '',
							blocks: [
								partial< Block >( {
									name: 'core/group',
									clientId: 'group-3',
									attributes: {},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId: 'paragraph-3',
											attributes: {},
											innerBlocks: [],
										} ),
										partial< Block >( {
											name: 'core/group',
											clientId: 'group-4',
											attributes: {},
											innerBlocks: [],
										} ),
									],
								} ),
							],
						},
					],
					testReducer,
					initialState
				);

				expect( derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'': 'contentOnly', // Section root.
							'group-1': 'contentOnly', // Section block.
							'paragraph-1': 'disabled',
							'group-2': 'disabled',
							'paragraph-2': 'disabled',
							'group-3': 'contentOnly', // New section block.
							'paragraph-3': 'disabled',
							'group-4': 'disabled',
						} )
					)
				);
			} );

			it( 'updates block editing modes when blocks are moved to a new position', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'MOVE_BLOCKS_TO_POSITION',
							clientIds: [ 'group-2' ],
							fromRootClientId: 'group-1',
							toRootClientId: '',
						},
					],
					testReducer,
					initialState
				);
				expect( derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'': 'contentOnly', // Section root.
							'group-1': 'contentOnly', // Section block.
							'paragraph-1': 'disabled',
							'group-2': 'contentOnly', // New section block.
							'paragraph-2': 'disabled',
						} )
					)
				);
			} );

			it( 'handles changes to the section root', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'UPDATE_SETTINGS',
							settings: {
								[ sectionRootClientIdKey ]: 'group-1',
							},
						},
					],
					testReducer,
					initialState
				);

				expect( derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'': 'disabled',
							'group-1': 'contentOnly', // New section root.
							'paragraph-1': 'contentOnly', // Section block.
							'group-2': 'contentOnly', // Section block.
							'paragraph-2': 'disabled',
						} )
					)
				);
			} );
		} );

		describe( 'unsynced patterns', () => {
			let initialState: State;
			beforeEach( () => {
				initialState = dispatchActions(
					[
						{
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									name: 'core/group',
									clientId: 'group-1',
									attributes: {
										metadata: {
											patternName: 'test-pattern',
										},
									},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId: 'paragraph-1',
											attributes: {},
											innerBlocks: [],
										} ),
										partial< Block >( {
											name: 'core/group',
											clientId: 'group-2',
											attributes: {},
											innerBlocks: [
												partial< Block >( {
													name: 'core/paragraph',
													clientId: 'paragraph-2',
													attributes: {},
													innerBlocks: [],
												} ),
											],
										} ),
									],
								} ),
							],
						},
					],
					testReducer,
					initialState
				);
			} );

			it( 'returns the expected block editing modes for an unsynced pattern', () => {
				expect( initialState.derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'paragraph-1': 'contentOnly',
							'group-2': 'disabled',
							'paragraph-2': 'contentOnly',
						} )
					)
				);
			} );

			it( 'removes block editing modes when an unsynced pattern is removed', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'REMOVE_BLOCKS',
							clientIds: [ 'group-1' ],
						},
					],
					testReducer,
					initialState
				);

				expect( derivedBlockEditingModes ).toEqual( new Map() );
			} );

			it( 'removes block editing modes when the `patternName` attribute is removed from the unsynced pattern', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'UPDATE_BLOCK_ATTRIBUTES',
							clientIds: [ 'group-1' ],
							attributes: {
								metadata: {
									patternName: undefined,
								},
							},
						},
					],
					testReducer,
					initialState
				);

				expect( derivedBlockEditingModes ).toEqual( new Map() );
			} );

			it( 'removes block editing modes when the `patternName` attribute is removed after an ID without updates', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'UPDATE_BLOCK_ATTRIBUTES',
							clientIds: [ 'unknown', 'group-1' ],
							attributes: {
								'group-1': {
									metadata: {
										patternName: undefined,
									},
								},
							},
							options: { uniqueByBlock: true },
						},
					],
					testReducer,
					initialState
				);

				expect( derivedBlockEditingModes ).toEqual( new Map() );
			} );

			// An inner block controller sets a removed attribute to undefined
			// when it updates its clones in place, as on undo.
			it( 'removes block editing modes when the `metadata` attribute is removed from the unsynced pattern', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'UPDATE_BLOCK_ATTRIBUTES',
							clientIds: [ 'group-1' ],
							attributes: {
								'group-1': { metadata: undefined },
							},
							options: { uniqueByBlock: true },
						},
					],
					testReducer,
					initialState
				);

				expect( derivedBlockEditingModes ).toEqual( new Map() );
			} );

			it( 'keeps block editing modes when an update leaves out the `metadata` attribute', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'UPDATE_BLOCK_ATTRIBUTES',
							clientIds: [ 'group-1' ],
							attributes: { className: 'updated' },
						},
					],
					testReducer,
					initialState
				);

				expect( derivedBlockEditingModes ).toBe(
					initialState.derivedBlockEditingModes
				);
			} );

			it( 'allows explicitly set blockEditingModes to override the unsynced pattern editing modes', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'SET_BLOCK_EDITING_MODE',
							clientId: 'paragraph-2',
							mode: 'disabled',
						},
					],
					testReducer,
					initialState
				);

				expect( derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'paragraph-1': 'contentOnly',
							'group-2': 'disabled',
							// Paragraph 2 already has an explicit mode, so isn't set as a derived mode.
						} )
					)
				);
			} );

			it( 'sets the correct block editing modes when a new unsynced pattern is inserted', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'INSERT_BLOCKS',
							rootClientId: '',
							index: 1,
							blocks: [
								partial< Block >( {
									name: 'core/group',
									clientId: 'group-3',
									attributes: {
										metadata: {
											patternName: 'test-pattern-2',
										},
									},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId: 'paragraph-3',
											attributes: {},
											innerBlocks: [],
										} ),
									],
								} ),
							],
						},
					],
					testReducer,
					initialState
				);

				expect( derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'paragraph-1': 'contentOnly',
							'group-2': 'disabled',
							'paragraph-2': 'contentOnly',
							'paragraph-3': 'contentOnly',
						} )
					)
				);
			} );

			it( 'updates block editing modes when innerBlocks are updated via UPDATE_BLOCK', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'UPDATE_BLOCK',
							clientId: 'group-1',
							updates: {
								innerBlocks: [
									partial< Block >( {
										name: 'core/paragraph',
										clientId: 'paragraph-3',
										attributes: {},
										innerBlocks: [],
									} ),
								],
							},
						},
					],
					testReducer,
					initialState
				);

				expect( derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'paragraph-3': 'contentOnly',
						} )
					)
				);
			} );
		} );

		describe( 'unsynced patterns with disableContentOnlyForUnsyncedPatterns enabled', () => {
			let initialState: State;
			beforeEach( () => {
				initialState = dispatchActions(
					[
						{
							type: 'UPDATE_SETTINGS',
							settings: {
								disableContentOnlyForUnsyncedPatterns: true,
							},
						},
						{
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									name: 'core/group',
									clientId: 'group-1',
									attributes: {
										metadata: {
											patternName: 'test-pattern',
										},
									},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId: 'paragraph-1',
											attributes: {},
											innerBlocks: [],
										} ),
										partial< Block >( {
											name: 'core/group',
											clientId: 'group-2',
											attributes: {},
											innerBlocks: [
												partial< Block >( {
													name: 'core/paragraph',
													clientId: 'paragraph-2',
													attributes: {},
													innerBlocks: [],
												} ),
											],
										} ),
									],
								} ),
							],
						},
					],
					testReducer
				);
			} );

			it( 'returns no derived editing modes for unsynced patterns when disableContentOnlyForUnsyncedPatterns is true', () => {
				expect( initialState.derivedBlockEditingModes ).toEqual(
					new Map()
				);
			} );

			it( 'does not add editing modes when a patternName attribute is set via UPDATE_BLOCK_ATTRIBUTES', () => {
				const stateWithoutPatternName = dispatchActions(
					[
						{
							type: 'UPDATE_SETTINGS',
							settings: {
								disableContentOnlyForUnsyncedPatterns: true,
							},
						},
						{
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									name: 'core/group',
									clientId: 'group-1',
									attributes: {},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId: 'paragraph-1',
											attributes: {},
											innerBlocks: [],
										} ),
									],
								} ),
							],
						},
					],
					testReducer
				);

				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'UPDATE_BLOCK_ATTRIBUTES',
							clientIds: [ 'group-1' ],
							attributes: {
								metadata: {
									patternName: 'test-pattern',
								},
							},
						},
					],
					testReducer,
					stateWithoutPatternName
				);

				expect( derivedBlockEditingModes ).toEqual( new Map() );
			} );
		} );

		describe( 'isIsolatedEditor setting', () => {
			let stateWithUnsyncedPatternAndTemplatePart: State;
			beforeEach( () => {
				// Set up a state with both an unsynced pattern and a template part.
				stateWithUnsyncedPatternAndTemplatePart = dispatchActions(
					[
						{
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									name: 'core/group',
									clientId: 'unsynced-pattern',
									attributes: {
										metadata: {
											patternName: 'test-pattern',
										},
									},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId: 'pattern-paragraph',
											attributes: {},
											innerBlocks: [],
										} ),
									],
								} ),
								partial< Block >( {
									name: 'core/template-part',
									clientId: 'template-part',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						},
						{
							type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
							clientId: 'template-part',
							hasControlledInnerBlocks: true,
						},
						{
							type: 'REPLACE_INNER_BLOCKS',
							rootClientId: 'template-part',
							blocks: [
								partial< Block >( {
									name: 'core/paragraph',
									clientId: 'template-part-paragraph',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						},
					],
					testReducer
				);
			} );

			it( 'applies contentOnly modes to unsynced patterns and template parts when isIsolatedEditor is false', () => {
				expect(
					stateWithUnsyncedPatternAndTemplatePart.derivedBlockEditingModes
				).toEqual(
					new Map(
						Object.entries( {
							'pattern-paragraph': 'contentOnly',
							'template-part-paragraph': 'contentOnly',
						} )
					)
				);
			} );

			it( 'clears contentOnly modes when isIsolatedEditor changes to true', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'UPDATE_SETTINGS',
							settings: {
								[ isIsolatedEditorKey ]: true,
							},
						},
					],
					testReducer,
					stateWithUnsyncedPatternAndTemplatePart
				);

				expect( derivedBlockEditingModes ).toEqual( new Map() );
			} );

			it( 'recomputes contentOnly modes when isIsolatedEditor changes from true to false', () => {
				const stateWithIsolatedEditor = dispatchActions(
					[
						{
							type: 'UPDATE_SETTINGS',
							settings: {
								[ isIsolatedEditorKey ]: true,
							},
						},
					],
					testReducer,
					stateWithUnsyncedPatternAndTemplatePart
				);

				// Verify that no derived modes exist with isIsolatedEditor enabled.
				expect(
					stateWithIsolatedEditor.derivedBlockEditingModes
				).toEqual( new Map() );

				// Now disable isIsolatedEditor and verify modes are recomputed.
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'UPDATE_SETTINGS',
							settings: {
								[ isIsolatedEditorKey ]: false,
							},
						},
					],
					testReducer,
					stateWithIsolatedEditor
				);

				expect( derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'pattern-paragraph': 'contentOnly',
							'template-part-paragraph': 'contentOnly',
						} )
					)
				);
			} );

			it( 'returns no derived editing modes for unsynced patterns when isIsolatedEditor is initially true', () => {
				const stateWithIsolatedEditorFromStart = dispatchActions(
					[
						{
							type: 'UPDATE_SETTINGS',
							settings: {
								[ isIsolatedEditorKey ]: true,
							},
						},
						{
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									name: 'core/group',
									clientId: 'group-1',
									attributes: {
										metadata: {
											patternName: 'test-pattern',
										},
									},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId: 'paragraph-1',
											attributes: {},
											innerBlocks: [],
										} ),
									],
								} ),
							],
						},
					],
					testReducer
				);

				expect(
					stateWithIsolatedEditorFromStart.derivedBlockEditingModes
				).toEqual( new Map() );
			} );
		} );

		describe( 'template parts', () => {
			let initialState: State;
			beforeEach( () => {
				// Simulates how the editor typically inserts controlled blocks,
				// - first the template part is inserted with no inner blocks.
				// - next the template part is marked as a controlled block.
				// - finally, once the inner blocks of the template part are received, they're inserted.
				initialState = dispatchActions(
					[
						{
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									name: 'core/template-part',
									clientId: 'template-part',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						},
						{
							type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
							clientId: 'template-part',
							hasControlledInnerBlocks: true,
						},
						{
							type: 'REPLACE_INNER_BLOCKS',
							rootClientId: 'template-part',
							blocks: [
								partial< Block >( {
									name: 'core/paragraph',
									clientId: 'template-part-paragraph',
									attributes: {},
									innerBlocks: [],
								} ),
								partial< Block >( {
									name: 'core/group',
									clientId: 'template-part-group',
									attributes: {},
									innerBlocks: [
										partial< Block >( {
											name: 'core/paragraph',
											clientId:
												'template-part-grouped-paragraph',
											attributes: {},
											innerBlocks: [],
										} ),
									],
								} ),
							],
						},
					],
					testReducer,
					initialState
				);
			} );

			it( 'returns the expected block editing modes for synced patterns', () => {
				expect( initialState.derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'template-part-paragraph': 'contentOnly',
							'template-part-group': 'disabled',
							'template-part-grouped-paragraph': 'contentOnly',
						} )
					)
				);
			} );

			it( 'removes the block editing modes when the template part is removed', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'REMOVE_BLOCKS',
							clientIds: [ 'template-part' ],
						},
						{
							type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
							clientId: 'template-part',
							hasControlledInnerBlocks: false,
						},
					],
					testReducer,
					initialState
				);

				expect( derivedBlockEditingModes ).toEqual( new Map() );
			} );

			it( 'ignores editing mode actions on a removed block with a stale controlled client ID', () => {
				const stateAfterRemoval = dispatchActions(
					[
						{
							type: 'REMOVE_BLOCKS',
							clientIds: [ 'template-part' ],
						},
						{
							type: 'SET_ZOOM_LEVEL',
							zoom: 50,
						},
					],
					testReducer,
					initialState
				);

				const stateAfterStaleAction = dispatchActions(
					[
						{
							type: 'SET_BLOCK_EDITING_MODE',
							clientId: 'template-part',
							mode: 'disabled',
						},
					],
					testReducer,
					stateAfterRemoval
				);

				expect( stateAfterStaleAction.derivedBlockEditingModes ).toBe(
					stateAfterRemoval.derivedBlockEditingModes
				);
			} );

			it( 'allows explicitly set blockEditingModes to override the template part editing modes', () => {
				const { derivedBlockEditingModes } = dispatchActions(
					[
						{
							type: 'SET_BLOCK_EDITING_MODE',
							clientId: 'template-part-grouped-paragraph',
							mode: 'disabled',
						},
					],
					testReducer,
					initialState
				);

				expect( derivedBlockEditingModes ).toEqual(
					new Map(
						Object.entries( {
							'template-part-paragraph': 'contentOnly',
							'template-part-group': 'disabled',
							// template-part-grouped-paragraph already has an explicit mode, so isn't set as a derived mode.
						} )
					)
				);
			} );
		} );

		describe( 'template parts with disableContentOnlyForTemplateParts enabled', () => {
			let initialState: State;
			beforeEach( () => {
				initialState = dispatchActions(
					[
						{
							type: 'UPDATE_SETTINGS',
							settings: {
								disableContentOnlyForTemplateParts: true,
							},
						},
						{
							type: 'RESET_BLOCKS',
							blocks: [
								partial< Block >( {
									name: 'core/template-part',
									clientId: 'template-part',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						},
						{
							type: 'SET_HAS_CONTROLLED_INNER_BLOCKS',
							clientId: 'template-part',
							hasControlledInnerBlocks: true,
						},
						{
							type: 'REPLACE_INNER_BLOCKS',
							rootClientId: 'template-part',
							blocks: [
								partial< Block >( {
									name: 'core/paragraph',
									clientId: 'template-part-paragraph',
									attributes: {},
									innerBlocks: [],
								} ),
							],
						},
					],
					testReducer
				);
			} );

			it( 'returns no derived editing modes for template parts when disableContentOnlyForTemplateParts is true', () => {
				expect( initialState.derivedBlockEditingModes ).toEqual(
					new Map()
				);
			} );
		} );
	} );

	describe( 'selectedBlockStyleState', () => {
		it( 'defaults to undefined', () => {
			const state = selectedBlockStyleState(
				undefined,
				partial< Action >( {} )
			);

			expect( state ).toBeUndefined();
		} );

		it( 'stores a selected viewport state for a block', () => {
			const state = selectedBlockStyleState( undefined, {
				type: 'SET_SELECTED_BLOCK_STYLE_STATE',
				clientId: 'client-1',
				value: { viewport: '@mobile' },
			} );

			expect( state ).toEqual( {
				clientId: 'client-1',
				showStateOnCanvas: true,
				value: {
					viewport: '@mobile',
					pseudo: 'default',
				},
			} );
		} );

		it( 'stores a selected pseudo state for a block', () => {
			const state = selectedBlockStyleState( undefined, {
				type: 'SET_SELECTED_BLOCK_STYLE_STATE',
				clientId: 'client-1',
				value: { pseudo: ':hover' },
			} );

			expect( state ).toEqual( {
				clientId: 'client-1',
				showStateOnCanvas: true,
				value: {
					pseudo: ':hover',
				},
			} );
		} );

		it( 'updates only the selected state type for the same block', () => {
			const state = selectedBlockStyleState(
				partial< SelectedBlockStyleState >( {
					clientId: 'client-1',
					value: { viewport: '@mobile', pseudo: 'default' },
				} ),
				{
					type: 'SET_SELECTED_BLOCK_STYLE_STATE',
					clientId: 'client-1',
					value: { pseudo: ':hover' },
				}
			);

			expect( state ).toEqual( {
				clientId: 'client-1',
				showStateOnCanvas: true,
				value: {
					viewport: '@mobile',
					pseudo: ':hover',
				},
			} );
		} );

		it( 'replaces the selected state when another block is selected', () => {
			const state = selectedBlockStyleState(
				partial< SelectedBlockStyleState >( {
					clientId: 'client-1',
					value: { viewport: '@mobile', pseudo: ':hover' },
				} ),
				{
					type: 'SET_SELECTED_BLOCK_STYLE_STATE',
					clientId: 'client-2',
					value: { pseudo: ':focus' },
				}
			);

			expect( state ).toEqual( {
				clientId: 'client-2',
				showStateOnCanvas: true,
				value: {
					pseudo: ':focus',
				},
			} );
		} );

		it( 'stores explicit defaults when both state types are default', () => {
			const state = selectedBlockStyleState(
				partial< SelectedBlockStyleState >( {
					clientId: 'client-1',
					value: { viewport: '@mobile', pseudo: ':hover' },
				} ),
				{
					type: 'SET_SELECTED_BLOCK_STYLE_STATE',
					clientId: 'client-1',
					value: { viewport: 'default', pseudo: 'default' },
				}
			);

			expect( state ).toEqual( {
				clientId: 'client-1',
				showStateOnCanvas: true,
				value: {
					viewport: 'default',
					pseudo: 'default',
				},
			} );
		} );

		it( 'clears the selected state when clientId is missing', () => {
			const state = selectedBlockStyleState(
				partial< SelectedBlockStyleState >( {
					clientId: 'client-1',
					value: { viewport: 'default', pseudo: ':hover' },
				} ),
				partial< Action >( {
					type: 'SET_SELECTED_BLOCK_STYLE_STATE',
					value: { pseudo: ':focus' },
				} )
			);

			expect( state ).toBeUndefined();
		} );

		it( 'clears the selected state when value is missing', () => {
			const state = selectedBlockStyleState(
				partial< SelectedBlockStyleState >( {
					clientId: 'client-1',
					value: { viewport: 'default', pseudo: ':hover' },
				} ),
				partial< Action >( {
					type: 'SET_SELECTED_BLOCK_STYLE_STATE',
					clientId: 'client-1',
				} )
			);

			expect( state ).toBeUndefined();
		} );

		it( 'keeps the selected state when the same block is selected', () => {
			const originalState = partial< SelectedBlockStyleState >( {
				clientId: 'client-1',
				value: { viewport: 'default', pseudo: ':hover' },
			} );
			const state = selectedBlockStyleState( originalState, {
				type: 'SELECT_BLOCK',
				clientId: 'client-1',
			} );

			expect( state ).toBe( originalState );
		} );

		it( 'clears the selected state when another block is selected', () => {
			const state = selectedBlockStyleState(
				partial< SelectedBlockStyleState >( {
					clientId: 'client-1',
					value: { viewport: 'default', pseudo: ':hover' },
				} ),
				{
					type: 'SELECT_BLOCK',
					clientId: 'client-2',
				}
			);

			expect( state ).toBeUndefined();
		} );

		it( 'keeps the selected state for selection changes in the same block', () => {
			const originalState = partial< SelectedBlockStyleState >( {
				clientId: 'client-1',
				value: { viewport: 'default', pseudo: ':hover' },
			} );
			const state = selectedBlockStyleState( originalState, {
				type: 'SELECTION_CHANGE',
				clientId: 'client-1',
			} );

			expect( state ).toBe( originalState );
		} );

		it( 'clears the selected state for selection changes in another block', () => {
			const state = selectedBlockStyleState(
				partial< SelectedBlockStyleState >( {
					clientId: 'client-1',
					value: { viewport: 'default', pseudo: ':hover' },
				} ),
				{
					type: 'SELECTION_CHANGE',
					clientId: 'client-2',
				}
			);

			expect( state ).toBeUndefined();
		} );

		it( 'keeps the selected state for selection changes within the same block', () => {
			const originalState = partial< SelectedBlockStyleState >( {
				clientId: 'client-1',
				value: { viewport: 'default', pseudo: ':hover' },
			} );
			const state = selectedBlockStyleState( originalState, {
				type: 'SELECTION_CHANGE',
				start: { clientId: 'client-1' },
				end: { clientId: 'client-1' },
			} );

			expect( state ).toBe( originalState );
		} );

		it( 'clears the selected state for selection changes across multiple blocks', () => {
			const state = selectedBlockStyleState(
				partial< SelectedBlockStyleState >( {
					clientId: 'client-1',
					value: { viewport: 'default', pseudo: ':hover' },
				} ),
				{
					type: 'SELECTION_CHANGE',
					start: { clientId: 'client-1' },
					end: { clientId: 'client-2' },
				}
			);

			expect( state ).toBeUndefined();
		} );

		it( 'keeps the selected state when selection resets to the same block', () => {
			const originalState = partial< SelectedBlockStyleState >( {
				clientId: 'client-1',
				value: { viewport: 'default', pseudo: ':hover' },
			} );
			const state = selectedBlockStyleState(
				originalState,
				partial< Action >( {
					type: 'RESET_SELECTION',
					selectionStart: { clientId: 'client-1' },
				} )
			);

			expect( state ).toBe( originalState );
		} );

		it( 'clears the selected state when selection resets to another block', () => {
			const state = selectedBlockStyleState(
				partial< SelectedBlockStyleState >( {
					clientId: 'client-1',
					value: { viewport: 'default', pseudo: ':hover' },
				} ),
				partial< Action >( {
					type: 'RESET_SELECTION',
					selectionStart: { clientId: 'client-2' },
				} )
			);

			expect( state ).toBeUndefined();
		} );

		it( 'clears the selected state when the selection is cleared', () => {
			const state = selectedBlockStyleState(
				partial< SelectedBlockStyleState >( {
					clientId: 'client-1',
					value: { viewport: 'default', pseudo: ':hover' },
				} ),
				{
					type: 'CLEAR_SELECTED_BLOCK',
				}
			);

			expect( state ).toBeUndefined();
		} );

		it( 'clears the selected state when multiple blocks are selected', () => {
			const state = selectedBlockStyleState(
				partial< SelectedBlockStyleState >( {
					clientId: 'client-1',
					value: { viewport: 'default', pseudo: ':hover' },
				} ),
				partial< Action >( {
					type: 'MULTI_SELECT',
				} )
			);

			expect( state ).toBeUndefined();
		} );

		it( 'clears the selected state when the block is removed', () => {
			const state = selectedBlockStyleState(
				partial< SelectedBlockStyleState >( {
					clientId: 'client-1',
					value: { viewport: 'default', pseudo: ':hover' },
				} ),
				{
					type: 'REMOVE_BLOCKS',
					clientIds: [ 'client-1' ],
				}
			);

			expect( state ).toBeUndefined();
		} );

		it( 'clears the selected state when the block is replaced', () => {
			const state = selectedBlockStyleState(
				partial< SelectedBlockStyleState >( {
					clientId: 'client-2',
					value: { viewport: 'default', pseudo: ':focus' },
				} ),
				partial< Action >( {
					type: 'REPLACE_BLOCKS',
					clientIds: [ 'client-2' ],
				} )
			);

			expect( state ).toBeUndefined();
		} );

		it( 'clears the selected state when the block is missing after reset', () => {
			const state = selectedBlockStyleState(
				partial< SelectedBlockStyleState >( {
					clientId: 'client-1',
					value: { viewport: 'default', pseudo: ':hover' },
				} ),
				{
					type: 'RESET_BLOCKS',
					blocks: [
						partial< Block >( {
							clientId: 'client-2',
							innerBlocks: [],
						} ),
					],
				}
			);

			expect( state ).toBeUndefined();
		} );

		it( 'keeps the selected state when the block exists after reset', () => {
			const originalState = partial< SelectedBlockStyleState >( {
				clientId: 'client-2',
				value: { viewport: 'default', pseudo: ':focus' },
			} );
			const state = selectedBlockStyleState( originalState, {
				type: 'RESET_BLOCKS',
				blocks: [
					partial< Block >( {
						clientId: 'client-2',
						innerBlocks: [],
					} ),
				],
			} );

			expect( state ).toBe( originalState );
		} );

		it( 'stores whether canvas preview is enabled for the selected state', () => {
			const state = selectedBlockStyleState(
				partial< SelectedBlockStyleState >( {
					clientId: 'client-1',
					value: { viewport: '@mobile', pseudo: ':hover' },
				} ),
				{
					type: 'SET_SELECTED_BLOCK_STYLE_STATE_CANVAS_PREVIEW',
					clientId: 'client-1',
					value: false,
				}
			);

			expect( state ).toEqual( {
				clientId: 'client-1',
				showStateOnCanvas: false,
				value: { viewport: '@mobile', pseudo: ':hover' },
			} );
		} );

		it( 'keeps canvas preview when updating the selected state for the same block', () => {
			const state = selectedBlockStyleState(
				{
					clientId: 'client-1',
					showStateOnCanvas: false,
					value: { viewport: '@mobile', pseudo: 'default' },
				},
				{
					type: 'SET_SELECTED_BLOCK_STYLE_STATE',
					clientId: 'client-1',
					value: { pseudo: ':hover' },
				}
			);

			expect( state ).toEqual( {
				clientId: 'client-1',
				showStateOnCanvas: false,
				value: { viewport: '@mobile', pseudo: ':hover' },
			} );
		} );
	} );

	describe( 'styleStateViewport', () => {
		it( 'defaults to "default"', () => {
			expect(
				styleStateViewport( undefined, partial< Action >( {} ) )
			).toBe( 'default' );
		} );

		it( 'stores the selected viewport', () => {
			expect(
				styleStateViewport( 'default', {
					type: 'SET_STYLE_STATE_VIEWPORT',
					viewport: '@tablet',
				} )
			).toBe( '@tablet' );
		} );

		it( 'falls back to "default" when no viewport is provided', () => {
			expect(
				styleStateViewport( '@tablet', {
					type: 'SET_STYLE_STATE_VIEWPORT',
				} )
			).toBe( 'default' );
		} );

		it( 'ignores unrelated actions', () => {
			expect(
				styleStateViewport( '@mobile', {
					// @ts-expect-error Deliberately unknown action type.
					type: 'SOME_OTHER_ACTION',
				} )
			).toBe( '@mobile' );
		} );
	} );

	describe( 'viewportModalClientIds', () => {
		it( 'should default to null', () => {
			const state = viewportModalClientIds(
				undefined,
				partial< Action >( {} )
			);
			expect( state ).toBeNull();
		} );

		it( 'should return clientIds on SHOW_VIEWPORT_MODAL', () => {
			const clientIds = [ 'client-1', 'client-2' ];
			const state = viewportModalClientIds( null, {
				type: 'SHOW_VIEWPORT_MODAL',
				clientIds,
			} );
			expect( state ).toEqual( clientIds );
		} );

		it( 'should return null on HIDE_VIEWPORT_MODAL', () => {
			const state = viewportModalClientIds( [ 'client-1' ], {
				type: 'HIDE_VIEWPORT_MODAL',
			} );
			expect( state ).toBeNull();
		} );

		it( 'should return current state for unknown actions', () => {
			const currentState = [ 'client-1' ];
			const state = viewportModalClientIds( currentState, {
				// @ts-expect-error Deliberately unknown action type.
				type: 'UNKNOWN_ACTION',
			} );
			expect( state ).toBe( currentState );
		} );
	} );
} );
