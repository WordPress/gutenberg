import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
	createBlock,
	registerBlockType,
	serialize,
	store as blocksStore,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { useStateWithHistory } from '@wordpress/compose';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import type { ReactNode } from 'react';
import { store as blockEditorStore } from '../../../store';
import useBlockSync from '../../provider/use-block-sync';
import { getManualGridDropRects } from '../manual-grid-drop';
import type { GridItemLayout } from '../types';
import { useManualGridDrop } from '../use-manual-grid-drop';
import { GridRect } from '../utils';

describe( 'manual grid drops', () => {
	beforeAll( () => {
		registerBlockType( 'test/manual-grid', {
			apiVersion: 3,
			title: 'Canvas',
			category: 'design',
			attributes: { layout: { type: 'object' } },
		} );
		registerBlockType< { content?: string; style?: object } >(
			'test/manual-grid-item',
			{
				apiVersion: 3,
				title: 'Grid item',
				category: 'design',
				attributes: {
					style: { type: 'object' },
					content: { type: 'string' },
				},
				save: ( { attributes } ) => <p>{ attributes.content }</p>,
			}
		);
	} );

	afterAll( () => {
		unregisterBlockType( 'test/manual-grid' );
		unregisterBlockType( 'test/manual-grid-item' );
	} );

	it( 'serializes blocks in reading order after dropping a single block', () => {
		const registry = createRegistry();
		registry.register( blocksStore );
		registry.register( blockEditorStore );

		const gridItems = [ 'A', 'B', 'C' ].map( ( content, index ) =>
			createBlock( 'test/manual-grid-item', {
				content,
				style: { layout: { columnStart: index + 1, rowStart: 1 } },
			} )
		);
		const grid = createBlock(
			'test/manual-grid',
			{
				layout: {
					type: 'grid',
					isManualPlacement: true,
					columnCount: 4,
				},
			},
			gridItems
		);
		registry.dispatch( blockEditorStore ).resetBlocks( [ grid ] );
		const { result } = renderHook(
			() => useManualGridDrop( grid.clientId, 4 ),
			{
				wrapper: ( { children }: { children: ReactNode } ) => (
					<RegistryProvider value={ registry }>
						{ children }
					</RegistryProvider>
				),
			}
		);

		const { clientId, attributes } = gridItems[ 0 ];
		act( () => {
			result.current(
				[
					{
						clientId,
						attributes,
						selectedState: undefined,
						rect: new GridRect( { columnStart: 4, rowStart: 1 } ),
					},
				],
				grid.clientId
			);
		} );

		const blocks = registry
			.select( blockEditorStore )
			.getBlocks( grid.clientId );
		const paragraphs = serialize( blocks ).match( /<p>[^<]*<\/p>/g );
		expect( paragraphs ).toEqual( [ '<p>B</p>', '<p>C</p>', '<p>A</p>' ] );
	} );

	it.each( [
		{
			name: 'a block onto another',
			dragged: [ 0 ],
			cells: [ [ 2, 1 ] ],
		},
		{
			name: 'several blocks onto another',
			dragged: [ 0, 1 ],
			cells: [
				[ 3, 1 ],
				[ 2, 1 ],
			],
		},
		{
			name: 'blocks that overlap each other',
			dragged: [ 0, 1 ],
			cells: [
				[ 4, 2 ],
				[ 4, 2 ],
			],
		},
	] )( 'keeps the stacking order after dropping $name', ( scenario ) => {
		const registry = createRegistry();
		registry.register( blocksStore );
		registry.register( blockEditorStore );
		// Reading order is the reverse of the block order.
		const gridItems = [ 3, 2, 1 ].map( ( columnStart ) =>
			createBlock( 'test/manual-grid-item', {
				style: { layout: { columnStart, rowStart: 1, columnSpan: 2 } },
			} )
		);
		const grid = createBlock( 'test/manual-grid', {}, gridItems );
		registry.dispatch( blockEditorStore ).resetBlocks( [ grid ] );
		const { result } = renderHook(
			() => useManualGridDrop( grid.clientId, 4 ),
			{
				wrapper: ( { children }: { children: ReactNode } ) => (
					<RegistryProvider value={ registry }>
						{ children }
					</RegistryProvider>
				),
			}
		);

		act( () => {
			result.current(
				scenario.dragged.map( ( itemIndex, index ) => ( {
					clientId: gridItems[ itemIndex ].clientId,
					attributes: gridItems[ itemIndex ].attributes,
					selectedState: undefined,
					rect: new GridRect( {
						columnStart: scenario.cells[ index ][ 0 ],
						rowStart: scenario.cells[ index ][ 1 ],
					} ),
				} ) ),
				grid.clientId
			);
		} );

		expect(
			registry.select( blockEditorStore ).getBlockOrder( grid.clientId )
		).toEqual( gridItems.map( ( { clientId } ) => clientId ) );
	} );

	it.each( [
		{
			name: 'keeps reading order when a selection straddles a sibling',
			withinGrid: true,
			column: 1,
			row: 2,
			siblingIndex: 1,
			expectedCells: [
				[ 1, 2 ],
				[ 3, 2 ],
			],
		},
		{
			name: 'keeps reading order when incoming blocks wrap around a sibling',
			withinGrid: false,
			column: 3,
			row: 1,
			siblingIndex: 1,
			expectedCells: [
				[ 3, 1 ],
				[ 1, 2 ],
			],
		},
		{
			name: 'keeps both blocks selected when they land next to each other in reading order',
			withinGrid: true,
			column: 1,
			row: 3,
			siblingIndex: 0,
			expectedCells: [
				[ 1, 3 ],
				[ 3, 3 ],
			],
		},
	] )( '$name', ( scenario ) => {
		const { withinGrid, column, row, siblingIndex, expectedCells } =
			scenario;
		const registry = createRegistry();
		registry.register( blocksStore );
		registry.register( blockEditorStore );

		const layouts: GridItemLayout[] = withinGrid
			? [
					{ columnStart: 1, rowStart: 1 },
					{ columnStart: 3, rowStart: 1 },
				]
			: [ {}, { columnSpan: 2 } ];
		const dragged = layouts.map( ( layout ) =>
			createBlock( 'test/manual-grid-item', { style: { layout } } )
		);
		const [ firstDraggedId, secondDraggedId ] = dragged.map(
			( { clientId } ) => clientId
		);
		const sibling = createBlock( 'test/manual-grid-item', {
			style: {
				layout: withinGrid
					? { columnStart: 2, rowStart: 2 }
					: { columnStart: 4, rowStart: 1 },
			},
		} );
		const grid = createBlock(
			'test/manual-grid',
			{
				layout: {
					type: 'grid',
					isManualPlacement: true,
					columnCount: 4,
					rowCount: 3,
				},
			},
			withinGrid ? [ ...dragged, sibling ] : [ sibling ]
		);
		const initialBlocks = withinGrid ? [ grid ] : [ ...dragged, grid ];
		const {
			getBlocks,
			getBlockAttributes,
			getBlockOrder,
			getSelectedBlockClientIds,
		} = registry.select( blockEditorStore );
		const { result } = renderHook(
			() => {
				const history = useStateWithHistory< Block[] >( initialBlocks );
				useBlockSync( {
					value: history.value as Block[],
					onChange: ( blocks ) => history.setValue( blocks, false ),
					onInput: ( blocks ) => history.setValue( blocks, true ),
				} );
				return {
					...history,
					drop: useManualGridDrop( grid.clientId, 4 ),
				};
			},
			{
				wrapper: ( { children }: { children: ReactNode } ) => (
					<RegistryProvider value={ registry }>
						{ children }
					</RegistryProvider>
				),
			}
		);

		act( () => {
			const { multiSelect, updateBlockListSettings } =
				registry.dispatch( blockEditorStore );
			updateBlockListSettings( grid.clientId, {} );
			multiSelect( secondDraggedId, firstDraggedId );
		} );
		expect( getSelectedBlockClientIds() ).toEqual( [
			firstDraggedId,
			secondDraggedId,
		] );
		const beforeDrop = getBlocks();
		const rects = getManualGridDropRects(
			layouts.map( ( layout ) => ( {
				spans: { columnSpan: layout.columnSpan ?? 1, rowSpan: 1 },
				layout,
			} ) ),
			column,
			row,
			4,
			withinGrid
		);
		act( () => {
			result.current.drop(
				dragged.map( ( { clientId, attributes }, index ) => ( {
					clientId,
					attributes,
					selectedState: undefined,
					rect: rects[ index ],
				} ) ),
				withinGrid ? grid.clientId : ''
			);
		} );

		const expectedOrder = [ firstDraggedId, secondDraggedId ];
		expectedOrder.splice( siblingIndex, 0, sibling.clientId );
		expect( getBlockOrder( grid.clientId ) ).toEqual( expectedOrder );
		expect( getSelectedBlockClientIds() ).toEqual(
			siblingIndex === 1
				? [ firstDraggedId ]
				: [ firstDraggedId, secondDraggedId ]
		);
		dragged.forEach( ( { clientId }, index ) => {
			const [ columnStart, rowStart ] = expectedCells[ index ];
			expect( getBlockAttributes( clientId )?.style ).toEqual( {
				layout: {
					columnStart,
					rowStart,
					columnSpan: layouts[ index ].columnSpan ?? 1,
					rowSpan: 1,
				},
			} );
		} );

		act( () => result.current.undo() );
		expect( getBlocks() ).toEqual( beforeDrop );
	} );
} );
