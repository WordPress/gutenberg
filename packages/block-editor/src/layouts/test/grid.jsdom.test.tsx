import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { __experimentalToolsPanel as ToolsPanel } from '@wordpress/components';
import grid from '../grid';

globalThis.wpVitest.mockMatchMedia();

const GridLayoutInspectorControls = grid.inspectorControls;
const PANEL_ID = 'test-panel';

function renderInspectorControls( props = {} ) {
	return render(
		<ToolsPanel label="Layout" resetAll={ vi.fn() } panelId={ PANEL_ID }>
			<GridLayoutInspectorControls
				clientId={ PANEL_ID }
				layout={ {} }
				onChange={ vi.fn() }
				{ ...props }
			/>
		</ToolsPanel>
	);
}

describe( 'getLayoutStyle', () => {
	it( 'should return only `grid-template-columns` and `container-type` properties if no non-default params are provided', () => {
		const expected = `.my-container { grid-template-columns: repeat(auto-fill, minmax(min(12rem, 100%), 1fr)); container-type: inline-size; }`;

		const result = grid.getLayoutStyle( {
			selector: '.my-container',
			layout: {},
			style: {},
			blockName: 'test-block',
			hasBlockGapSupport: false,
			layoutDefinitions: undefined,
		} );

		expect( result ).toBe( expected );
	} );
	it( 'should return only `grid-template-columns` if columnCount property is provided', () => {
		const expected = `.my-container { grid-template-columns: repeat(3, minmax(0, 1fr)); }`;

		const result = grid.getLayoutStyle( {
			selector: '.my-container',
			layout: { columnCount: 3 },
			style: {},
			blockName: 'test-block',
			hasBlockGapSupport: false,
			layoutDefinitions: undefined,
		} );

		expect( result ).toBe( expected );
	} );
	it( 'should return `grid-template-columns` with max() function if both minimumColumnWidth and columnCount are provided', () => {
		const expected = `.my-container { grid-template-columns: repeat(auto-fill, minmax(max(min( 12rem, 100%), ( 100% - (1.2rem*2) ) / 3), 1fr)); container-type: inline-size; }`;

		const result = grid.getLayoutStyle( {
			selector: '.my-container',
			layout: { minimumColumnWidth: '12rem', columnCount: 3 },
			style: {},
			blockName: 'test-block',
			hasBlockGapSupport: false,
			layoutDefinitions: undefined,
		} );

		expect( result ).toBe( expected );
	} );
	it( 'should use `auto-fit` instead of `auto-fill` when autoFit is enabled', () => {
		const expected = `.my-container { grid-template-columns: repeat(auto-fit, minmax(min(12rem, 100%), 1fr)); container-type: inline-size; }`;

		const result = grid.getLayoutStyle( {
			selector: '.my-container',
			layout: { autoFit: true },
			style: {},
			blockName: 'test-block',
			hasBlockGapSupport: false,
			layoutDefinitions: undefined,
		} );

		expect( result ).toBe( expected );
	} );
	it( 'should use `auto-fit` with max() function when autoFit is enabled and both minimumColumnWidth and columnCount are provided', () => {
		const expected = `.my-container { grid-template-columns: repeat(auto-fit, minmax(max(min( 12rem, 100%), ( 100% - (1.2rem*2) ) / 3), 1fr)); container-type: inline-size; }`;

		const result = grid.getLayoutStyle( {
			selector: '.my-container',
			layout: {
				minimumColumnWidth: '12rem',
				columnCount: 3,
				autoFit: true,
			},
			style: {},
			blockName: 'test-block',
			hasBlockGapSupport: false,
			layoutDefinitions: undefined,
		} );

		expect( result ).toBe( expected );
	} );
	it( 'should use the horizontal block gap to calculate responsive Grid column widths', () => {
		const expected = `.my-container { grid-template-columns: repeat(auto-fill, minmax(max(min( 12rem, 100%), ( 100% - (3rem*2) ) / 3), 1fr)); container-type: inline-size; }.my-container { gap: 2rem 3rem; }`;

		const result = grid.getLayoutStyle( {
			selector: '.my-container',
			layout: { minimumColumnWidth: '12rem', columnCount: 3 },
			style: {
				spacing: { blockGap: { top: '2rem', left: '3rem' } },
			},
			blockName: 'test-block',
			hasBlockGapSupport: true,
			layoutDefinitions: undefined,
		} );

		expect( result ).toBe( expected );
	} );
	it( 'should use the fallback gap when an axial value has no horizontal gap', () => {
		const expected = `.my-container { grid-template-columns: repeat(auto-fill, minmax(max(min( 12rem, 100%), ( 100% - (1.2rem*2) ) / 3), 1fr)); container-type: inline-size; }.my-container { gap: 2rem 1.2rem; }`;

		const result = grid.getLayoutStyle( {
			selector: '.my-container',
			layout: { minimumColumnWidth: '12rem', columnCount: 3 },
			style: { spacing: { blockGap: { top: '2rem' } } },
			blockName: 'test-block',
			hasBlockGapSupport: true,
			layoutDefinitions: undefined,
		} );

		expect( result ).toBe( expected );
	} );
	it( 'should preserve a zero horizontal gap in responsive Grid column widths', () => {
		const expected = `.my-container { grid-template-columns: repeat(auto-fill, minmax(max(min( 12rem, 100%), ( 100% - (0px*2) ) / 3), 1fr)); container-type: inline-size; }.my-container { gap: 2rem 0; }`;

		const result = grid.getLayoutStyle( {
			selector: '.my-container',
			layout: { minimumColumnWidth: '12rem', columnCount: 3 },
			style: {
				spacing: { blockGap: { top: '2rem', left: '0' } },
			},
			blockName: 'test-block',
			hasBlockGapSupport: true,
			layoutDefinitions: undefined,
		} );

		expect( result ).toBe( expected );
	} );
} );

describe( 'GridLayoutInspectorControls', () => {
	it( 'renders an unset column count as an empty control value', () => {
		renderInspectorControls( {
			layout: { type: 'grid', columnCount: null },
			resetLayout: { type: 'grid', columnCount: 3 },
		} );

		expect(
			screen.getByRole( 'spinbutton', { name: 'Columns' } )
		).toHaveDisplayValue( '' );
	} );

	it( 'renders the Columns input without a slider and updates columnCount in auto mode', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();

		renderInspectorControls( {
			layout: { type: 'grid' },
			onChange,
		} );

		expect(
			screen.queryByRole( 'slider', { name: 'Columns' } )
		).not.toBeInTheDocument();

		const columnsInput = screen.getByRole( 'spinbutton', {
			name: 'Columns',
		} );
		await user.type( columnsInput, '5' );

		expect( onChange ).toHaveBeenCalledWith( {
			type: 'grid',
			columnCount: 5,
		} );
	} );

	it( 'renders Columns and Rows inputs without a slider in manual placement mode', () => {
		renderInspectorControls( {
			layout: {
				type: 'grid',
				isManualPlacement: true,
				columnCount: 3,
				rowCount: 2,
			},
			layoutBlockSupport: { allowSizingOnChildren: true },
		} );

		expect(
			screen.getByRole( 'spinbutton', { name: 'Columns' } )
		).toHaveDisplayValue( '3' );
		expect(
			screen.getByRole( 'spinbutton', { name: 'Rows' } )
		).toHaveDisplayValue( '2' );
		expect(
			screen.queryByRole( 'slider', { name: 'Columns' } )
		).not.toBeInTheDocument();
	} );

	it( 'renders Columns without Rows or a slider in manual placement mode without allowSizingOnChildren', () => {
		renderInspectorControls( {
			layout: {
				type: 'grid',
				isManualPlacement: true,
				columnCount: 3,
			},
			layoutBlockSupport: { allowSizingOnChildren: false },
		} );

		expect(
			screen.getByRole( 'spinbutton', { name: 'Columns' } )
		).toHaveDisplayValue( '3' );
		expect(
			screen.queryByRole( 'spinbutton', { name: 'Rows' } )
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole( 'slider', { name: 'Columns' } )
		).not.toBeInTheDocument();
	} );

	it( 'renders the Min. column width slider before the unit input', () => {
		renderInspectorControls( {
			layout: { type: 'grid', minimumColumnWidth: '12rem' },
		} );

		const slider = screen.getByRole( 'slider', {
			name: 'Minimum column width',
		} );
		const input = screen.getByRole( 'spinbutton', {
			name: 'Minimum column width',
		} );

		expect( slider.compareDocumentPosition( input ) ).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING
		);
	} );
} );

describe( 'capturesToolbars', () => {
	let originalExperiment: boolean | undefined;
	beforeEach( () => {
		originalExperiment = window.__experimentalEnableGridInteractivity;
		window.__experimentalEnableGridInteractivity = true;
	} );
	afterEach( () => {
		window.__experimentalEnableGridInteractivity = originalExperiment;
	} );

	it( 'captures the toolbars of the blocks in a manual placement grid', () => {
		expect(
			grid.capturesToolbars( { type: 'grid', isManualPlacement: true } )
		).toBe( true );
	} );

	it( 'leaves the toolbars of the blocks in an auto placement grid alone', () => {
		expect( grid.capturesToolbars( { type: 'grid' } ) ).toBe( false );
	} );

	it( 'leaves the toolbars alone with the grid interactivity experiment off', () => {
		window.__experimentalEnableGridInteractivity = false;
		expect(
			grid.capturesToolbars( { type: 'grid', isManualPlacement: true } )
		).toBe( false );
	} );
} );
