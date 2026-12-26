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
import { extendSelectionKey } from '../private-keys';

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
			null
		);
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			rectangle
		);
		expect(
			registry.select( store ).getMultiSelectedBlocksStartClientId()
		).toBe( sixthCell.clientId );
		expect(
			registry.select( store ).getMultiSelectedBlocksEndClientId()
		).toBe( sixthCell.clientId );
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

	it( 'updates the active parent when the first selected block changes without moving the start and end', () => {
		const [ a, , c, , e ] = blocks;
		const firstParent = createBlock( 'core/test-selection', {}, [ a ] );
		const secondParent = createBlock( 'core/test-selection', {}, [ c, e ] );
		const actions = registry.dispatch( store );
		const selectors = registry.select( store );
		const { multiSelectClientIds } = unlock( actions );
		const blockNames = [ 'core/test-selection' ];
		actions.resetBlocks( [ firstParent, secondParent ] );

		multiSelectClientIds( [ a.clientId, e.clientId ] );
		expect(
			selectors.__experimentalGetActiveBlockIdByBlockNames( blockNames )
		).toBe( firstParent.clientId );

		multiSelectClientIds( [ c.clientId, e.clientId ] );
		expect( selectors.getBlockSelectionStart() ).toBe( e.clientId );
		expect( selectors.getBlockSelectionEnd() ).toBe( e.clientId );
		expect(
			selectors.__experimentalGetActiveBlockIdByBlockNames( blockNames )
		).toBe( secondParent.clientId );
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

	it( 'drops selected inner blocks when they become controlled and keeps other selected blocks', () => {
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
			blocks[ 3 ].clientId,
			blocks[ 4 ].clientId,
		];
		unlock( actions ).multiSelectClientIds( ids );
		actions.setHasControlledInnerBlocks( parent.clientId, true );
		expect( registry.select( store ).getBlock( ids[ 0 ] ) ).toBeNull();
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			[ ids[ 2 ], ids[ 3 ] ]
		);
		actions.replaceInnerBlocks(
			parent.clientId,
			blocks.slice( 0, 2 ),
			false
		);
		expect( registry.select( store ).getBlock( ids[ 0 ] ) ).not.toBeNull();
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			[ ids[ 2 ], ids[ 3 ] ]
		);
	} );

	it( 'uses the selected parent as the start and end when its descendants are last in the supplied list', () => {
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
		unlock( actions ).multiSelectClientIds( [
			ids[ 4 ],
			parent.clientId,
			ids[ 0 ],
			ids[ 1 ],
		] );
		const selectors = registry.select( store );
		expect( selectors.getSelectedBlockClientIds() ).toEqual( [
			parent.clientId,
			ids[ 4 ],
		] );
		expect( selectors.getBlockSelectionStart() ).toBe( parent.clientId );
		expect( selectors.getBlockSelectionEnd() ).toBe( parent.clientId );
	} );

	it( 'keeps selected blocks across entities when a supplied block is missing', () => {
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
		unlock( actions ).multiSelectClientIds( [
			ids[ 0 ],
			ids[ 1 ],
			ids[ 4 ],
			'missing',
		] );
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			[ ids[ 0 ], ids[ 1 ], ids[ 4 ] ]
		);
		expect( registry.select( store ).getBlockSelectionStart() ).toBe(
			ids[ 4 ]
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

	it( 'uses the last selected block in the supplied order as the start and end', () => {
		const ids = [
			blocks[ 0 ].clientId,
			blocks[ 2 ].clientId,
			blocks[ 4 ].clientId,
		];
		unlock( registry.dispatch( store ) ).multiSelectClientIds( [
			ids[ 0 ],
			ids[ 2 ],
			ids[ 1 ],
			'missing',
		] );
		expect(
			registry.select( store ).getMultiSelectedBlocksStartClientId()
		).toBe( ids[ 1 ] );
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
		expect( registry.select( store ).getBlockSelectionStart() ).toBe(
			ids[ 4 ]
		);
		expect( registry.select( store ).getBlockSelectionEnd() ).toBe(
			ids[ 4 ]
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

	it( 'moves the start and end to the most recently selected block that remains after removal', () => {
		const ids = blocks.map( ( block ) => block.clientId );
		const actions = registry.dispatch( store );
		unlock( actions ).multiSelectClientIds( [
			ids[ 4 ],
			ids[ 0 ],
			ids[ 2 ],
		] );
		actions.removeBlocks( [ ids[ 2 ] ], false );
		const selectors = registry.select( store );
		expect( selectors.getSelectedBlockClientIds() ).toEqual( [
			ids[ 0 ],
			ids[ 4 ],
		] );
		expect( selectors.getBlockSelectionStart() ).toBe( ids[ 0 ] );
		expect( selectors.getBlockSelectionEnd() ).toBe( ids[ 0 ] );
	} );

	it( 'keeps a replacement in the selection order of the block it replaced', () => {
		const ids = blocks.map( ( block ) => block.clientId );
		const actions = registry.dispatch( store );
		unlock( actions ).multiSelectClientIds( [
			ids[ 4 ],
			ids[ 0 ],
			ids[ 2 ],
		] );
		const replacement = createBlock( 'core/test-selection' );
		actions.replaceBlocks( ids[ 4 ], replacement );
		actions.removeBlocks( [ ids[ 2 ] ], false );
		const selectors = registry.select( store );
		expect( selectors.getSelectedBlockClientIds() ).toEqual( [
			ids[ 0 ],
			replacement.clientId,
		] );
		expect( selectors.getBlockSelectionStart() ).toBe( ids[ 0 ] );
		expect( selectors.getBlockSelectionEnd() ).toBe( ids[ 0 ] );
	} );

	it( 'uses the requested replacement as the start and end of a per-block selection', () => {
		const [ a, , c ] = blocks.map( ( block ) => block.clientId );
		const actions = registry.dispatch( store );
		const selectors = registry.select( store );
		unlock( actions ).multiSelectClientIds( [ a, c ] );
		const first = createBlock( 'core/test-selection' );
		const second = createBlock( 'core/test-selection' );

		actions.replaceBlocks( c, [ first, second ], 0 );
		expect( selectors.getSelectedBlockClientIds() ).toEqual( [
			a,
			first.clientId,
			second.clientId,
		] );
		expect( selectors.getBlockSelectionStart() ).toBe( first.clientId );
		expect( selectors.getBlockSelectionEnd() ).toBe( first.clientId );
	} );

	it( 'reports multiple selected blocks when selection start and end match', () => {
		const ids = [ blocks[ 0 ].clientId, blocks[ 2 ].clientId ];
		unlock( registry.dispatch( store ) ).multiSelectClientIds( ids );
		expect( registry.select( store ).hasSelectedBlock() ).toBe( false );
		expect(
			registry.select( store ).getSelectedBlockClientId()
		).toBeNull();
		expect( registry.select( store ).isBlockSelected( ids[ 1 ] ) ).toBe(
			false
		);
		expect( registry.select( store ).hasMultiSelection() ).toBe( true );
		expect(
			registry.select( store ).__unstableIsSelectionCollapsed()
		).toBe( false );
		registry.dispatch( store ).selectBlock( ids[ 1 ] );
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			[ ids[ 1 ] ]
		);
		expect( registry.select( store ).hasSelectedBlock() ).toBe( true );
		expect( registry.select( store ).isBlockSelected( ids[ 1 ] ) ).toBe(
			true
		);
	} );

	it.each( [ 'clear', 'single', 'range', 'text', 'restore' ] )(
		'clears the per-block multi-selection for a %s selection request',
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

	it( 'clears the hover style preview when a per-block selection leaves the previewed block unselected', () => {
		const [ a, b, c ] = blocks.map( ( block ) => block.clientId );
		const actions = registry.dispatch( store );
		const selectors = registry.select( store );
		const { multiSelectClientIds, setSelectedBlockStyleState } =
			unlock( actions );
		actions.selectBlock( b );
		setSelectedBlockStyleState( b, { pseudo: ':hover' } );
		expect( selectors.getSelectedBlockStyleState( b ).pseudo ).toBe(
			':hover'
		);

		multiSelectClientIds( [ a, c ] );
		expect( selectors.getSelectedBlockClientIds() ).toEqual( [ a, c ] );
		expect( selectors.getSelectedBlockStyleState( b ).pseudo ).toBe(
			'default'
		);
	} );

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

	it( 'keeps separately selected blocks outside the range as it grows and shrinks', () => {
		const [ a, b, c, d, e ] = blocks.map( ( block ) => block.clientId );
		const actions = registry.dispatch( store );
		const selectors = registry.select( store );
		const options = { [ extendSelectionKey ]: true, initialPosition: null };
		unlock( actions ).multiSelectClientIds( [ a, e, d ] );

		actions.multiSelect( d, b, options );
		expect( selectors.getSelectedBlockClientIds() ).toEqual( [
			a,
			b,
			c,
			d,
			e,
		] );
		expect( selectors.getBlockSelectionStart() ).toBe( d );
		expect( selectors.getBlockSelectionEnd() ).toBe( b );
		expect( selectors.getSelectedBlocksInitialCaretPosition() ).toBeNull();

		actions.multiSelect( d, c, options );
		expect( selectors.getSelectedBlockClientIds() ).toEqual( [
			a,
			c,
			d,
			e,
		] );

		actions.multiSelect( d, a, options );
		actions.multiSelect( d, c, options );
		expect( selectors.getSelectedBlockClientIds() ).toEqual( [ c, d, e ] );

		actions.multiSelect( d, e, options );
		expect( selectors.getSelectedBlockClientIds() ).toEqual( [ d, e ] );
		expect( unlock( selectors ).hasPerBlockMultiSelection() ).toBe( false );
	} );

	it( 'clears the range when selecting the same blocks individually', () => {
		const [ a, b, c, d, e ] = blocks.map( ( block ) => block.clientId );
		const actions = registry.dispatch( store );
		const selectors = registry.select( store );
		const { multiSelectClientIds } = unlock( actions );
		const options = { [ extendSelectionKey ]: true };
		multiSelectClientIds( [ a, e, d ] );
		actions.multiSelect( d, b, options );

		multiSelectClientIds( [ a, e, d, c, b ] );
		expect( selectors.getBlockSelectionStart() ).toBe( b );
		expect( selectors.getBlockSelectionEnd() ).toBe( b );
		actions.multiSelect( b, b, options );
		expect( selectors.getSelectedBlockClientIds() ).toEqual( [
			a,
			b,
			c,
			d,
			e,
		] );
	} );

	it( 'keeps the range adjustable after removing a block inside it', () => {
		const [ a, b, c, d, e ] = blocks.map( ( block ) => block.clientId );
		const actions = registry.dispatch( store );
		const selectors = registry.select( store );
		const options = { [ extendSelectionKey ]: true };
		unlock( actions ).multiSelectClientIds( [ a, e, d ] );
		actions.multiSelect( d, b, options );

		actions.removeBlocks( [ c ], false );
		expect( selectors.getBlockSelectionStart() ).toBe( d );
		expect( selectors.getBlockSelectionEnd() ).toBe( b );
		actions.multiSelect( d, d, options );
		expect( selectors.getSelectedBlockClientIds() ).toEqual( [ a, d, e ] );
	} );

	it.each( [ 'start', 'end' ] )(
		'keeps the range adjustable after removing its %s block',
		( removed ) => {
			const [ a, b, c, d, e ] = blocks.map( ( block ) => block.clientId );
			const actions = registry.dispatch( store );
			const selectors = registry.select( store );
			const options = { [ extendSelectionKey ]: true };
			unlock( actions ).multiSelectClientIds( [ a, e, d ] );
			actions.multiSelect( d, b, options );

			const removesStart = removed === 'start';
			actions.removeBlocks( [ removesStart ? d : b ], false );
			const start = removesStart ? c : d;
			expect( selectors.getBlockSelectionStart() ).toBe( start );
			expect( selectors.getBlockSelectionEnd() ).toBe(
				removesStart ? b : c
			);
			expect( selectors.getSelectedBlockClientIds() ).toEqual(
				removesStart ? [ a, b, c, e ] : [ a, c, d, e ]
			);

			actions.multiSelect( start, start, options );
			expect( selectors.getSelectedBlockClientIds() ).toEqual( [
				a,
				start,
				e,
			] );
		}
	);

	it( 'leaves a block inserted inside the range unselected after removing the blocks outside it', () => {
		const [ a, b, c, , e ] = blocks.map( ( block ) => block.clientId );
		const actions = registry.dispatch( store );
		const selectors = registry.select( store );
		const options = { [ extendSelectionKey ]: true };
		unlock( actions ).multiSelectClientIds( [ a, e, c ] );
		actions.multiSelect( c, b, options );

		const inserted = createBlock( 'core/test-selection' );
		actions.insertBlocks( [ inserted ], 2, '', false );
		actions.removeBlocks( [ a, e ], false );
		expect( selectors.getSelectedBlockClientIds() ).toEqual( [ b, c ] );
		actions.multiSelect( c, c, options );
		expect( selectors.getSelectedBlockClientIds() ).toEqual( [ c ] );
	} );

	it.each( [ 'inside the range', 'at the end of the range' ] )(
		'deselects a block replaced %s when shrinking the range past it',
		( position ) => {
			const [ a, b, c, d, e ] = blocks.map( ( block ) => block.clientId );
			const actions = registry.dispatch( store );
			const selectors = registry.select( store );
			const options = { [ extendSelectionKey ]: true };
			unlock( actions ).multiSelectClientIds( [ a, e, d ] );
			actions.multiSelect( d, b, options );

			const replacement = createBlock( 'core/test-selection' );
			const replacesEnd = position === 'at the end of the range';
			actions.replaceBlocks( replacesEnd ? b : c, replacement );
			expect( selectors.getSelectedBlockClientIds() ).toContain(
				replacement.clientId
			);
			expect( selectors.getBlockSelectionStart() ).toBe( d );
			expect( selectors.getBlockSelectionEnd() ).toBe(
				replacesEnd ? replacement.clientId : b
			);

			actions.multiSelect( d, d, options );
			expect( selectors.getSelectedBlockClientIds() ).toEqual( [
				a,
				d,
				e,
			] );
		}
	);

	it( 'replaces a per-block selection when selecting a range without the private option', () => {
		const [ a, b, c, , e ] = blocks.map( ( block ) => block.clientId );
		const actions = registry.dispatch( store );
		unlock( actions ).multiSelectClientIds( [ a, e, c ] );

		actions.multiSelect( c, b, null );
		expect( registry.select( store ).getSelectedBlockClientIds() ).toEqual(
			[ b, c ]
		);
	} );
} );
