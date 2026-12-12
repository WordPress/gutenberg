import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createRegistry } from '@wordpress/data';
import {
	createBlock,
	registerBlockType,
	unregisterBlockType,
	store as blocksStore,
	getBlockType,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { store } from '..';
import { unlock } from '../../lock-unlock';

describe( 'block selection with multiSelectClientIds', () => {
	let registry: ReturnType< typeof createRegistry >;
	let blocks: Block[];
	beforeAll( () => {
		registerBlockType( 'core/test-selection', {
			apiVersion: 3,
			title: 'Selection fixture',
			category: 'text',
			attributes: { content: { type: 'string' } },
			save: () => null,
		} );
	} );
	afterAll( () => unregisterBlockType( 'core/test-selection' ) );
	beforeEach( () => {
		registry = createRegistry();
		registry.register( blocksStore );
		registry
			.dispatch( blocksStore )
			.addBlockTypes( getBlockType( 'core/test-selection' )! );
		registry.register( store );
		blocks = Array.from( { length: 5 }, () =>
			createBlock( 'core/test-selection' )
		);
		registry.dispatch( store ).resetBlocks( blocks );
	} );

	it( 'selects the specified blocks without including intervening siblings', () => {
		const ids = [
			blocks[ 4 ].clientId,
			blocks[ 0 ].clientId,
			blocks[ 2 ].clientId,
		];
		unlock( registry.dispatch( store ) ).multiSelectClientIds( ids );
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			[ ids[ 1 ], ids[ 2 ], ids[ 0 ] ]
		);
		expect(
			registry
				.select( store )
				.isBlockMultiSelected( blocks[ 1 ].clientId )
		).toBe( false );
		expect(
			registry.select( store ).getSelectedBlockClientId()
		).toBeNull();
	} );

	it( 'selects blocks under different parents', () => {
		const sixthCell = createBlock( 'core/test-selection' );
		const extraCell = createBlock( 'core/test-selection' );
		const section = createBlock( 'core/test-selection', {}, [
			createBlock( 'core/test-selection', {}, blocks.slice( 0, 3 ) ),
			createBlock( 'core/test-selection', {}, [
				...blocks.slice( 3 ),
				sixthCell,
			] ),
		] );
		const secondSection = createBlock( 'core/test-selection', {}, [
			createBlock( 'core/test-selection', {}, [ extraCell ] ),
		] );
		registry.dispatch( store ).resetBlocks( [ section, secondSection ] );
		const rectangle = [
			blocks[ 1 ].clientId,
			blocks[ 2 ].clientId,
			blocks[ 4 ].clientId,
			sixthCell.clientId,
		];
		unlock( registry.dispatch( store ) ).multiSelectClientIds(
			rectangle,
			null,
			{
				selectionStartClientId: blocks[ 2 ].clientId,
				selectionEndClientId: blocks[ 4 ].clientId,
			}
		);
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			rectangle
		);
		expect(
			registry.select( store ).getMultiSelectedBlocksStartClientId()
		).toBe( blocks[ 2 ].clientId );
		expect(
			registry.select( store ).getMultiSelectedBlocksEndClientId()
		).toBe( blocks[ 4 ].clientId );
		const ids = [ ...rectangle, extraCell.clientId ];
		unlock( registry.dispatch( store ) ).multiSelectClientIds( ids );
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			ids
		);
		expect(
			registry
				.select( store )
				.hasSelectedInnerBlock( section.clientId, true )
		).toBe( true );
		registry
			.dispatch( store )
			.setHasControlledInnerBlocks(
				section.innerBlocks[ 0 ].clientId,
				true
			);
		// Controlled contents are loaded separately after the parent is registered.
		registry
			.dispatch( store )
			.replaceInnerBlocks(
				section.innerBlocks[ 0 ].clientId,
				blocks.slice( 0, 3 ),
				false
			);
		registry.dispatch( store ).clearSelectedBlock();
		unlock( registry.dispatch( store ) ).multiSelectClientIds( ids );
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			ids
		);
	} );

	it( 'ignores duplicate and missing client IDs and supports zero or one selected block', () => {
		const id = blocks[ 0 ].clientId;
		unlock( registry.dispatch( store ) ).multiSelectClientIds( [
			id,
			'missing',
			id,
		] );
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			[ id ]
		);
		expect( registry.select( store ).hasMultiSelection() ).toBe( false );
		unlock( registry.dispatch( store ) ).multiSelectClientIds( [] );
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			[]
		);
	} );

	it( 'selects a controlled parent instead of its selected descendants', () => {
		const parent = createBlock( 'core/test-selection' );
		const actions = registry.dispatch( store );
		actions.resetBlocks( [ parent ] );
		actions.setHasControlledInnerBlocks( parent.clientId, true );
		actions.replaceInnerBlocks( parent.clientId, blocks, false );
		const ids = blocks.slice( 0, 2 ).map( ( block ) => block.clientId );
		unlock( actions ).multiSelectClientIds( ids );
		unlock( actions ).multiSelectClientIds( [ ...ids, parent.clientId ] );
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			[ parent.clientId ]
		);
	} );

	it( 'keeps selected blocks outside a parent when its inner blocks become controlled', () => {
		const parent = createBlock(
			'core/test-selection',
			{},
			blocks.slice( 0, 2 )
		);
		const actions = registry.dispatch( store );
		actions.resetBlocks( [ parent, ...blocks.slice( 2 ) ] );
		const ids = [
			blocks[ 0 ].clientId,
			blocks[ 1 ].clientId,
			blocks[ 4 ].clientId,
		];
		unlock( actions ).multiSelectClientIds( ids );
		actions.setHasControlledInnerBlocks( parent.clientId, true );
		expect( registry.select( store ).getBlock( ids[ 0 ] ) ).toBeNull();
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			[ ids[ 2 ] ]
		);
	} );

	it.each( [ 'missing', 'inside a selected parent' ] )(
		'uses the first selected block in document order when selectionStart is %s',
		( reason ) => {
			const parent = createBlock( 'core/test-selection' );
			const actions = registry.dispatch( store );
			actions.resetBlocks( [ parent, ...blocks.slice( 2 ) ] );
			actions.setHasControlledInnerBlocks( parent.clientId, true );
			actions.replaceInnerBlocks(
				parent.clientId,
				blocks.slice( 0, 2 ),
				false
			);
			const ids = blocks.map( ( block ) => block.clientId );
			const start = reason === 'missing' ? 'missing' : ids[ 0 ];
			unlock( actions ).multiSelectClientIds(
				[ parent.clientId, ids[ 0 ], ids[ 1 ], ids[ 4 ] ],
				0,
				{
					selectionStartClientId: start,
					selectionEndClientId: ids[ 4 ],
				}
			);
			expect(
				registry.select( store ).getSelectedBlockClientIds()
			).toEqual( [ parent.clientId, ids[ 4 ] ] );
			expect( registry.select( store ).getBlockSelectionStart() ).toBe(
				parent.clientId
			);
		}
	);

	it( 'keeps selected blocks across entities when the requested selection start is missing', () => {
		const parent = createBlock( 'core/test-selection' );
		const actions = registry.dispatch( store );
		actions.resetBlocks( [ parent, ...blocks.slice( 2 ) ] );
		actions.setHasControlledInnerBlocks( parent.clientId, true );
		actions.replaceInnerBlocks(
			parent.clientId,
			blocks.slice( 0, 2 ),
			false
		);
		const ids = blocks.map( ( block ) => block.clientId );
		unlock( actions ).multiSelectClientIds(
			[ 'missing', ids[ 0 ], ids[ 1 ], ids[ 4 ] ],
			0,
			{
				selectionStartClientId: 'missing',
				selectionEndClientId: ids[ 4 ],
			}
		);
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			[ ids[ 0 ], ids[ 1 ], ids[ 4 ] ]
		);
		expect( registry.select( store ).getBlockSelectionStart() ).toBe(
			ids[ 0 ]
		);
		expect( registry.select( store ).getBlockSelectionEnd() ).toBe(
			ids[ 4 ]
		);
		actions.resetBlocks( [] );
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			[]
		);
		expect(
			unlock( registry.select( store ) ).hasPerBlockMultiSelection()
		).toBe( false );
	} );

	it( 'selects blocks from two controlled entities without dropping either from the selection', () => {
		const first = createBlock( 'core/test-selection' );
		const second = createBlock( 'core/test-selection' );
		const actions = registry.dispatch( store );
		actions.resetBlocks( [ first, second ] );
		actions.setHasControlledInnerBlocks( first.clientId, true );
		actions.setHasControlledInnerBlocks( second.clientId, true );
		actions.replaceInnerBlocks(
			first.clientId,
			blocks.slice( 0, 2 ),
			false
		);
		actions.replaceInnerBlocks( second.clientId, blocks.slice( 2 ), false );
		const firstId = blocks[ 0 ].clientId;
		const secondId = blocks[ 4 ].clientId;
		unlock( actions ).multiSelectClientIds( [ secondId, firstId ] );
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			[ firstId, secondId ]
		);
	} );

	it( 'keeps selected parents without separately selecting their descendants', () => {
		const parent = createBlock(
			'core/test-selection',
			{},
			blocks.slice( 0, 2 )
		);
		registry.dispatch( store ).resetBlocks( [ parent, blocks[ 2 ] ] );
		unlock( registry.dispatch( store ) ).multiSelectClientIds( [
			blocks[ 0 ].clientId,
			parent.clientId,
			blocks[ 2 ].clientId,
		] );
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			[ parent.clientId, blocks[ 2 ].clientId ]
		);
	} );

	it( 'preserves selection start and end independently of document order', () => {
		const ids = [
			blocks[ 0 ].clientId,
			blocks[ 2 ].clientId,
			blocks[ 4 ].clientId,
		];
		unlock( registry.dispatch( store ) ).multiSelectClientIds( ids, null, {
			selectionStartClientId: ids[ 2 ],
			selectionEndClientId: ids[ 1 ],
		} );
		expect(
			registry.select( store ).getMultiSelectedBlocksStartClientId()
		).toBe( ids[ 2 ] );
		expect(
			registry.select( store ).getMultiSelectedBlocksEndClientId()
		).toBe( ids[ 1 ] );
		expect(
			registry.select( store ).getFirstMultiSelectedBlockClientId()
		).toBe( ids[ 0 ] );
	} );

	it( 'updates selected client IDs after block removal, replacement, reset, and reordering', () => {
		const ids = blocks.map( ( block ) => block.clientId );
		unlock( registry.dispatch( store ) ).multiSelectClientIds( [
			ids[ 0 ],
			ids[ 2 ],
			ids[ 4 ],
		] );
		registry
			.dispatch( store )
			.moveBlocksToPosition( [ ids[ 4 ] ], '', '', 0 );
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			[ ids[ 4 ], ids[ 0 ], ids[ 2 ] ]
		);
		const replacement = createBlock( 'core/test-selection' );
		registry.dispatch( store ).replaceBlocks( ids[ 2 ], replacement );
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			[ ids[ 4 ], ids[ 0 ], replacement.clientId ]
		);
		registry.dispatch( store ).removeBlocks( [ ids[ 0 ] ], false );
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			[ ids[ 4 ], replacement.clientId ]
		);
		registry.dispatch( store ).resetBlocks( [ replacement ] );
		expect( registry.select( store ).getSelectedBlockClientId() ).toBe(
			replacement.clientId
		);
	} );

	it( 'reports multiple selected blocks when selection start and end match', () => {
		const ids = [ blocks[ 0 ].clientId, blocks[ 2 ].clientId ];
		unlock( registry.dispatch( store ) ).multiSelectClientIds( ids, null, {
			selectionStartClientId: ids[ 0 ],
			selectionEndClientId: ids[ 0 ],
		} );
		expect( registry.select( store ).hasSelectedBlock() ).toBe( false );
		expect(
			registry.select( store ).getSelectedBlockClientId()
		).toBeNull();
		expect( registry.select( store ).isBlockSelected( ids[ 0 ] ) ).toBe(
			false
		);
		expect( registry.select( store ).hasMultiSelection() ).toBe( true );
		registry.dispatch( store ).selectBlock( ids[ 0 ] );
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			[ ids[ 0 ] ]
		);
		expect( registry.select( store ).hasSelectedBlock() ).toBe( true );
		expect( registry.select( store ).isBlockSelected( ids[ 0 ] ) ).toBe(
			true
		);
	} );

	it.each( [ 'clear', 'single', 'range', 'text', 'restore' ] )(
		'clears selectionClientIds for a %s selection request',
		( request ) => {
			const ids = blocks.map( ( block ) => block.clientId );
			const actions = registry.dispatch( store );
			unlock( actions ).multiSelectClientIds( [ ids[ 0 ], ids[ 2 ] ] );
			switch ( request ) {
				case 'clear':
					actions.clearSelectedBlock();
					break;
				case 'single':
					actions.selectBlock( ids[ 0 ] );
					break;
				case 'range':
					actions.multiSelect( ids[ 0 ], ids[ 2 ] );
					break;
				case 'text':
					actions.selectionChange( ids[ 0 ], 'content', 0, 1 );
					break;
				case 'restore':
					actions.resetSelection(
						{ clientId: ids[ 0 ] },
						{ clientId: ids[ 0 ] }
					);
					break;
			}
			expect(
				unlock( registry.select( store ) ).hasPerBlockMultiSelection()
			).toBe( false );
			let expected = [ ids[ 0 ] ];
			if ( request === 'clear' ) {
				expected = [];
			} else if ( request === 'range' ) {
				expected = ids.slice( 0, 3 );
			}
			expect(
				registry.select( store ).getSelectedBlockClientIds()
			).toEqual( expected );
		}
	);

	it.each( [ false, true ] )(
		'respects insertion selection flags (%s)',
		( updateSelection ) => {
			const ids = [ blocks[ 0 ].clientId, blocks[ 2 ].clientId ];
			unlock( registry.dispatch( store ) ).multiSelectClientIds( ids );
			const inserted = createBlock( 'core/test-selection' );
			registry
				.dispatch( store )
				.insertBlocks( [ inserted ], 1, '', updateSelection );
			expect(
				registry.select( store ).getSelectedBlockClientIds()
			).toEqual( updateSelection ? [ inserted.clientId ] : ids );
		}
	);

	it.each( [ false, true ] )(
		'respects inner-block replacement selection flags (%s)',
		( updateSelection ) => {
			const parent = createBlock( 'core/test-selection', {}, blocks );
			registry.dispatch( store ).resetBlocks( [ parent ] );
			const ids = [ blocks[ 0 ].clientId, blocks[ 2 ].clientId ];
			unlock( registry.dispatch( store ) ).multiSelectClientIds( ids );
			const inserted = createBlock( 'core/test-selection' );
			registry
				.dispatch( store )
				.replaceInnerBlocks(
					parent.clientId,
					[ inserted, ...blocks ],
					updateSelection
				);
			expect(
				registry.select( store ).getSelectedBlockClientIds()
			).toEqual( updateSelection ? [ inserted.clientId ] : ids );
		}
	);

	it( 'distinguishes per-block multi-selection from a range of the same adjacent blocks', () => {
		const ids = blocks.slice( 0, 3 ).map( ( block ) => block.clientId );
		unlock( registry.dispatch( store ) ).multiSelectClientIds( ids );
		expect(
			unlock( registry.select( store ) ).hasPerBlockMultiSelection()
		).toBe( true );
		registry.dispatch( store ).multiSelect( ids[ 0 ], ids[ 2 ] );
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			ids
		);
		expect(
			unlock( registry.select( store ) ).hasPerBlockMultiSelection()
		).toBe( false );
	} );
} );
