import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
	createBlock,
	registerBlockType,
	store as blocksStore,
	unregisterBlockType,
} from '@wordpress/blocks';
import {
	SlotFillProvider,
	__experimentalToolsPanel as ToolsPanel,
} from '@wordpress/components';
import { createRegistry, RegistryProvider, useSelect } from '@wordpress/data';
import BlockControls from '../../block-controls';
import {
	BlockEditContextProvider,
	mayDisplayControlsKey,
} from '../../block-edit/context';
import ChildLayoutControl from '../../child-layout-control';
import { store as blockEditorStore } from '../../../store';
import { getUpdatedChildLayoutStyle } from '../../../hooks/layout-child-utils';
import { GridItemMovers } from '../grid-item-movers';
import type { ChildLayout } from '../../child-layout-control/types';
import type { ChildLayoutBlockStyle } from '../../../hooks/types';
import type { GridItemLayout } from '../types';

globalThis.wpVitest.mockMatchMedia();
globalThis.wpVitest.mockResizeObserver();

const PARENT_LAYOUT = {
	type: 'grid',
	isManualPlacement: true,
	columnCount: 6,
	rowCount: 6,
};

/**
 * Renders the toolbar and inspector position controls for one item of a manual
 * grid.
 *
 * @param layouts           Layout of each grid item, keyed by its name.
 * @param selected          Name of the item to render the controls for.
 * @param options           Options.
 * @param options.viewport  Selected viewport state.
 * @param options.itemProps Extra attributes for the selected item.
 * @return Function returning the names of the grid items in block order.
 */
function setup(
	layouts: Record< string, GridItemLayout >,
	selected: string,
	{
		viewport = 'default',
		itemProps = {},
	}: { viewport?: string; itemProps?: object } = {}
) {
	const registry = createRegistry();
	registry.register( blocksStore );
	registry.register( blockEditorStore );
	const names = new Map< string, string >();
	const items = Object.entries( layouts ).map( ( [ name, layout ] ) => {
		const block = createBlock( 'test/grid-item', {
			style: { layout },
			...( name === selected ? itemProps : {} ),
		} );
		names.set( block.clientId, name );
		return block;
	} );
	const grid = createBlock( 'test/grid-item', {}, items );
	registry.dispatch( blockEditorStore ).resetBlocks( [ grid ] );
	const { clientId } = items[ Object.keys( layouts ).indexOf( selected ) ];
	const selectedState = { viewport, pseudo: 'default' };

	function Controls() {
		const style = useSelect(
			( select ) =>
				select( blockEditorStore ).getBlockAttributes( clientId )
					?.style as ChildLayoutBlockStyle,
			[]
		);
		const onChange = ( layout: ChildLayout ) =>
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( clientId, {
					style: getUpdatedChildLayoutStyle(
						style,
						layout,
						selectedState
					),
				} );
		return (
			<>
				<GridItemMovers
					style={ style }
					selectedState={ selectedState }
					parentLayout={ PARENT_LAYOUT }
					gridClientId={ grid.clientId }
					blockClientId={ clientId }
					onChange={ onChange }
				/>
				<ToolsPanel
					label="Dimensions"
					resetAll={ () => {} }
					panelId={ clientId }
				>
					<ChildLayoutControl
						value={ style.layout }
						onChange={ onChange }
						parentLayout={ PARENT_LAYOUT }
						isShownByDefault
						isViewportState={ viewport !== 'default' }
						panelId={ clientId }
					/>
				</ToolsPanel>
			</>
		);
	}

	render(
		<RegistryProvider value={ registry }>
			<SlotFillProvider>
				<BlockEditContextProvider
					value={ {
						name: 'test/grid-item',
						isSelected: true,
						[ mayDisplayControlsKey ]: true,
					} }
				>
					<Controls />
				</BlockEditContextProvider>
				<BlockControls.Slot group="parent" />
			</SlotFillProvider>
		</RegistryProvider>
	);

	return () =>
		registry
			.select( blockEditorStore )
			.getBlockOrder( grid.clientId )
			.map( ( id ) => names.get( id ) );
}

const getButton = ( name: string ) => screen.getByRole( 'button', { name } );

describe( 'manual grid item stacking', () => {
	beforeAll( () => {
		registerBlockType( 'test/grid-item', {
			apiVersion: 3,
			title: 'Grid item',
			category: 'design',
			attributes: {
				style: { type: 'object' },
				lock: { type: 'object' },
			},
		} );
	} );

	afterAll( () => unregisterBlockType( 'test/grid-item' ) );

	// A, B and D share cells. C is apart from them.
	const overlapping = {
		A: { columnStart: 1, rowStart: 1, columnSpan: 3, rowSpan: 3 },
		B: { columnStart: 2, rowStart: 2, columnSpan: 2, rowSpan: 2 },
		C: { columnStart: 6, rowStart: 1 },
		D: { columnStart: 3, rowStart: 3 },
	};

	it( 'moves an item past the next overlapping item with each click', () => {
		const getOrder = setup( overlapping, 'B' );

		fireEvent.click( getButton( 'Bring forward' ) );
		expect( getOrder() ).toEqual( [ 'A', 'C', 'D', 'B' ] );
		expect( getButton( 'Bring forward' ) ).toHaveAttribute(
			'aria-disabled',
			'true'
		);

		fireEvent.click( getButton( 'Send backward' ) );
		expect( getOrder() ).toEqual( [ 'A', 'C', 'B', 'D' ] );

		fireEvent.click( getButton( 'Send backward' ) );
		expect( getOrder() ).toEqual( [ 'B', 'A', 'C', 'D' ] );
		expect( getButton( 'Send backward' ) ).toHaveAttribute(
			'aria-disabled',
			'true'
		);
	} );

	it.each( [
		{ name: 'overlaps no other item', selected: 'C', itemProps: {} },
		{
			name: 'is locked against moving',
			selected: 'B',
			itemProps: { lock: { move: true } },
		},
	] )(
		'disables both buttons when the item $name',
		( { selected, itemProps } ) => {
			setup( overlapping, selected, { itemProps } );

			for ( const name of [ 'Bring forward', 'Send backward' ] ) {
				expect( getButton( name ) ).toHaveAttribute(
					'aria-disabled',
					'true'
				);
			}
		}
	);

	it( 'hides both buttons in a viewport state', () => {
		setup( overlapping, 'B', { viewport: '@mobile' } );

		expect(
			screen.queryByRole( 'button', { name: 'Bring forward' } )
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'Send backward' } )
		).not.toBeInTheDocument();
	} );

	it( 'keeps the stacking order when a moved item still overlaps', () => {
		const getOrder = setup( overlapping, 'A' );
		fireEvent.click( getButton( 'Bring forward' ) );
		expect( getOrder() ).toEqual( [ 'B', 'A', 'C', 'D' ] );

		fireEvent.click( getButton( 'Move right' ) );
		expect( getOrder() ).toEqual( [ 'B', 'A', 'C', 'D' ] );
	} );

	it( 'keeps the stacking order when the inspector moves an item that still overlaps', () => {
		const getOrder = setup( overlapping, 'A' );
		fireEvent.click( getButton( 'Bring forward' ) );

		for ( const name of [ 'Column start', 'Row start' ] ) {
			fireEvent.change( screen.getByRole( 'spinbutton', { name } ), {
				target: { value: '2' },
			} );
			expect( getOrder() ).toEqual( [ 'B', 'A', 'C', 'D' ] );
		}
	} );

	it( 'restores the reading order when the inspector moves an item away from others', () => {
		const getOrder = setup( overlapping, 'D' );

		fireEvent.change(
			screen.getByRole( 'spinbutton', { name: 'Row start' } ),
			{ target: { value: '1' } }
		);
		expect( getOrder() ).toEqual( [ 'A', 'B', 'C', 'D' ] );

		fireEvent.change(
			screen.getByRole( 'spinbutton', { name: 'Column start' } ),
			{ target: { value: '5' } }
		);
		expect( getOrder() ).toEqual( [ 'A', 'D', 'B', 'C' ] );
	} );

	it( 'keeps the block order when the inspector moves an item in a viewport state', () => {
		const getOrder = setup( overlapping, 'D', { viewport: '@mobile' } );

		fireEvent.change(
			screen.getByRole( 'spinbutton', { name: 'Row start' } ),
			{ target: { value: '1' } }
		);
		expect( getOrder() ).toEqual( [ 'A', 'B', 'C', 'D' ] );
	} );
} );
