import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { __experimentalToolsPanel as ToolsPanel } from '@wordpress/components';
import type { useDispatch } from '@wordpress/data';
import { BlockEditContextProvider } from '../../block-edit/context';
import ChildLayoutControl from '../';
import type { ChildLayoutControlProps } from '../types';

globalThis.wpVitest.mockMatchMedia();

globalThis.wpVitest.mockResizeObserver();

vi.mock( import( '../../use-settings' ), () => ( {
	useSettings: () => [ undefined ],
} ) );

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	// The hook's type carries more than the mock function.
	useSelect: vi.fn(
		( mapSelect: ( ( select: unknown ) => unknown ) | object ) => {
			if ( typeof mapSelect === 'function' ) {
				return mapSelect( () => ( {
					getBlockRootClientId: () => 'root-client-id',
				} ) );
			}

			return {
				getBlockAttributes: () => ( {} ),
				getBlockOrder: () => [],
			};
		}
	),
	// Only the actions the control dispatches.
	useDispatch: ( () => ( {
		__unstableMarkNextChangeAsNotPersistent: vi.fn(),
		moveBlocksToPosition: vi.fn(),
	} ) ) as typeof useDispatch,
} ) );

describe( 'ChildLayoutControl', () => {
	const baseProps = {
		onChange: vi.fn(),
		parentLayout: {
			type: 'grid',
		},
		isShownByDefault: true,
		panelId: 'client-id',
	};

	const originalGridInteractivity =
		window.__experimentalEnableGridInteractivity;

	afterEach( () => {
		window.__experimentalEnableGridInteractivity =
			originalGridInteractivity;
		vi.clearAllMocks();
	} );

	function renderControl(
		props: Partial< ChildLayoutControlProps >,
		blockName = 'core/paragraph'
	) {
		return render(
			<ToolsPanel
				label="Dimensions"
				resetAll={ vi.fn() }
				panelId="client-id"
			>
				<BlockEditContextProvider value={ { name: blockName } }>
					<ChildLayoutControl { ...baseProps } { ...props } />
				</BlockEditContextProvider>
			</ToolsPanel>
		);
	}

	it( 'shows default grid span values for unset span controls by default', () => {
		renderControl( { value: {} } );

		expect(
			screen.getByRole( 'spinbutton', { name: 'Column span' } )
		).toHaveValue( 1 );
		expect(
			screen.getByRole( 'spinbutton', { name: 'Row span' } )
		).toHaveValue( 1 );
	} );

	it( 'shows empty grid span values when defaults are hidden', () => {
		renderControl( { value: {}, showGridSpanDefaults: false } );

		expect(
			screen.getByRole( 'spinbutton', { name: 'Column span' } )
		).toHaveValue( null );
		expect(
			screen.getByRole( 'spinbutton', { name: 'Row span' } )
		).toHaveValue( null );
	} );

	it( 'shows explicitly set grid span values when defaults are hidden', () => {
		renderControl( {
			value: {
				columnSpan: 1,
				rowSpan: 2,
			},
			showGridSpanDefaults: false,
		} );

		expect(
			screen.getByRole( 'spinbutton', { name: 'Column span' } )
		).toHaveValue( 1 );
		expect(
			screen.getByRole( 'spinbutton', { name: 'Row span' } )
		).toHaveValue( 2 );
	} );

	it( 'shows column and row start controls for auto-placement grids', () => {
		window.__experimentalEnableGridInteractivity = false;

		renderControl( {
			parentLayout: {
				type: 'grid',
				isManualPlacement: false,
			},
			value: {
				columnStart: 2,
				rowStart: 3,
			},
		} );

		expect(
			screen.getByRole( 'spinbutton', { name: 'Column start' } )
		).toHaveValue( 2 );
		expect(
			screen.getByRole( 'spinbutton', { name: 'Row start' } )
		).toHaveValue( 3 );
	} );

	it( 'sets a numeric span when entering 1 into an empty span control', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();

		renderControl( {
			value: {},
			onChange,
			showGridSpanDefaults: false,
		} );

		await user.type(
			screen.getByRole( 'spinbutton', { name: 'Column span' } ),
			'1'
		);

		expect( onChange ).toHaveBeenCalledWith( {
			columnSpan: 1,
		} );
	} );

	it( 'offers Grow, Max and Fixed but hides Fit for a Spacer in a Row', async () => {
		renderControl(
			{
				parentLayout: { type: 'flex' },
				value: { selfStretch: 'fixed', flexSize: '100px' },
			},
			'core/spacer'
		);

		expect(
			await screen.findByRole( 'radio', { name: 'Max' } )
		).toBeChecked();
		expect( screen.getByRole( 'radio', { name: 'Grow' } ) ).toBeEnabled();
		expect( screen.getByRole( 'radio', { name: 'Fixed' } ) ).toBeEnabled();
		expect(
			screen.queryByRole( 'radio', { name: 'Fit' } )
		).not.toBeInTheDocument();
	} );

	it( 'keeps Fixed selected when reopening a Spacer with an empty width', async () => {
		const onChange = vi.fn();
		renderControl(
			{
				parentLayout: { type: 'flex' },
				value: { selfStretch: 'fixedNoShrink', flexSize: null },
				onChange,
			},
			'core/spacer'
		);

		expect(
			await screen.findByRole( 'radio', { name: 'Fixed' } )
		).toBeChecked();
		expect( onChange ).not.toHaveBeenCalled();
	} );

	it( 'leaves a Spacer saved with Fit unchanged until a width is chosen', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		renderControl(
			{
				parentLayout: { type: 'flex', orientation: 'horizontal' },
				value: { selfStretch: 'fit', flexSize: null },
				onChange,
			},
			'core/spacer'
		);

		expect( onChange ).not.toHaveBeenCalled();
		expect( screen.queryByText( 'Fit contents.' ) ).not.toBeInTheDocument();
		expect(
			screen.queryByRole( 'radio', { checked: true } )
		).not.toBeInTheDocument();

		await user.click( screen.getByRole( 'radio', { name: 'Grow' } ) );
		expect( onChange ).toHaveBeenCalledWith( {
			selfStretch: 'fill',
			flexSize: null,
		} );
	} );

	it( 'keeps Fit available for a Paragraph in a Row', async () => {
		renderControl( { parentLayout: { type: 'flex' } } );

		expect(
			await screen.findByRole( 'radio', { name: 'Fit' } )
		).toBeChecked();
	} );

	it( 'keeps Fit available for the height of a Spacer in a Stack', async () => {
		renderControl(
			{ parentLayout: { type: 'flex', orientation: 'vertical' } },
			'core/spacer'
		);

		expect(
			await screen.findByRole( 'radio', { name: 'Fit' } )
		).toBeChecked();
	} );

	it( 'shows legacy fixed flex sizing as max', async () => {
		renderControl( {
			parentLayout: {
				type: 'flex',
				orientation: 'horizontal',
			},
			value: {
				selfStretch: 'fixed',
				flexSize: '320px',
			},
		} );

		expect(
			await screen.findByRole( 'radio', { name: 'Max' } )
		).toBeChecked();
	} );

	it( 'sets fixedNoShrink when selecting fixed flex sizing', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();

		renderControl( {
			parentLayout: {
				type: 'flex',
				orientation: 'horizontal',
			},
			value: {},
			onChange,
		} );

		await user.click( screen.getByRole( 'radio', { name: 'Fixed' } ) );

		expect( onChange ).toHaveBeenCalledWith( {
			selfStretch: 'fixedNoShrink',
			flexSize: undefined,
		} );
	} );

	it( 'sets legacy fixed when selecting max sizing', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();

		renderControl( {
			parentLayout: {
				type: 'flex',
				orientation: 'horizontal',
			},
			value: {
				selfStretch: 'fixedNoShrink',
				flexSize: '320px',
			},
			onChange,
		} );

		await user.click( screen.getByRole( 'radio', { name: 'Max' } ) );

		expect( onChange ).toHaveBeenCalledWith( {
			selfStretch: 'fixed',
			flexSize: '320px',
		} );
	} );
} );
