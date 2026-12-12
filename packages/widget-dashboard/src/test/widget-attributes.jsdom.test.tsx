import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from '@wordpress/element';
import type {
	ResolveWidgetModule,
	WidgetRenderProps,
	WidgetType,
} from '@wordpress/widget-primitives';
import { useInlineFit } from '../components/widget-attributes/use-inline-fit';
import { WidgetDashboard } from '../widget-dashboard';
import type { DashboardWidget } from '../types';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

globalThis.wpVitest.mockResizeObserver();

vi.mock(
	import( '../components/widget-attributes/use-inline-fit' ),
	async ( importOriginal ) => ( {
		...( await importOriginal() ),
		useInlineFit: vi.fn(),
	} )
);

const mockedUseInlineFit = vi.mocked( useInlineFit );

function TestWidget( {
	attributes,
}: WidgetRenderProps< { metric?: string; format?: string } > ) {
	return (
		<>
			<p data-testid="metric">{ attributes?.metric ?? '' }</p>
			<p data-testid="format">{ attributes?.format ?? '' }</p>
		</>
	);
}

const widgetTypes: WidgetType[] = [
	{
		apiVersion: 1,
		name: 'test/snapshot',
		title: 'Snapshot',
		renderModule: 'snapshot-module',
		attributes: [
			{
				id: 'metric',
				label: 'Metric',
				type: 'text',
				elements: [
					{ value: 'views', label: 'Views' },
					{ value: 'orders', label: 'Orders' },
				],
				relevance: 'high',
			},
			{
				id: 'period',
				label: 'Period',
				type: 'text',
				elements: [
					{ value: 'day', label: 'Day' },
					{ value: 'week', label: 'Week' },
				],
				relevance: 'high',
			},
			{ id: 'label', label: 'Label', type: 'text' },
		],
	},
	{
		apiVersion: 1,
		name: 'test/report',
		title: 'Report',
		renderModule: 'snapshot-module',
		attributes: [
			{
				id: 'format',
				label: 'Format',
				type: 'text',
				elements: [
					{ value: 'full', label: 'Full' },
					{ value: 'compact', label: 'Compact' },
				],
				relevance: 'medium',
			},
			{
				id: 'metric',
				label: 'Metric',
				type: 'text',
				elements: [
					{ value: 'views', label: 'Views' },
					{ value: 'orders', label: 'Orders' },
				],
				relevance: 'high',
			},
			{ id: 'label', label: 'Label', type: 'text' },
		],
	},
	{
		apiVersion: 1,
		name: 'test/promoted',
		title: 'Promoted',
		renderModule: 'snapshot-module',
		attributes: [
			{ id: 'metric', label: 'Metric', type: 'text', relevance: 'high' },
			{
				id: 'format',
				label: 'Format',
				type: 'text',
				relevance: 'medium',
			},
		],
	},
];

const resolveWidgetModule: ResolveWidgetModule = async () => ( {
	default: TestWidget as ComponentType< WidgetRenderProps< unknown > >,
} );

const initialLayout: DashboardWidget[] = [
	{
		uuid: 'w1',
		type: 'test/snapshot',
		attributes: { metric: 'views', period: 'day', label: 'Traffic' },
		placement: { width: 1, height: 1 },
	},
];

function Harness( {
	type = 'test/snapshot',
}: {
	type?: DashboardWidget[ 'type' ];
} ) {
	const [ layout, setLayout ] = useState< DashboardWidget[] >( [
		{ ...initialLayout[ 0 ], type },
	] );

	return (
		<WidgetDashboard
			layout={ layout }
			onLayoutChange={ setLayout }
			widgetTypes={ widgetTypes }
			resolveWidgetModule={ resolveWidgetModule }
		/>
	);
}

describe( 'WidgetAttributes fit', () => {
	beforeEach( () => {
		mockedUseInlineFit.mockReturnValue( {
			measureRef: () => {},
			collapsed: false,
		} );
	} );

	it( 'keeps the inline controls while the header fits', async () => {
		const user = userEvent.setup();
		render( <Harness /> );
		await screen.findByTestId( 'metric' );

		// While everything fits, the settings trigger opens the settings
		// surface directly.
		await user.click(
			screen.getByRole( 'button', { name: 'Widget settings' } )
		);

		expect(
			await screen.findByRole( 'dialog', { name: 'Snapshot settings' } )
		).toBeInTheDocument();
		expect(
			screen.queryByRole( 'dialog', { name: 'Widget controls' } )
		).not.toBeInTheDocument();
	} );

	it( 'collapses the fields into a dropdown when space runs out', async () => {
		mockedUseInlineFit.mockReturnValue( {
			measureRef: () => {},
			collapsed: true,
		} );
		const user = userEvent.setup();
		render( <Harness /> );
		await screen.findByTestId( 'metric' );

		// The settings trigger is not part of the collapse.
		expect(
			screen.getByRole( 'button', { name: 'Widget settings' } )
		).toBeInTheDocument();

		await user.click(
			screen.getByRole( 'button', { name: 'Widget controls' } )
		);

		const dialog = await screen.findByRole( 'dialog', {
			name: 'Widget controls',
		} );

		// The high-relevance fields render as a labeled form…
		expect(
			within( dialog ).getByRole( 'combobox', { name: 'Metric' } )
		).toBeInTheDocument();
		expect(
			within( dialog ).getByRole( 'combobox', { name: 'Period' } )
		).toBeInTheDocument();
		// …the low-relevance one stays on the settings surface, with no
		// entry point inside the dropdown.
		expect(
			within( dialog ).queryByLabelText( 'Label' )
		).not.toBeInTheDocument();
		expect(
			within( dialog ).queryByRole( 'button', { name: 'More settings' } )
		).not.toBeInTheDocument();
	} );

	it( 'stages edits made from the dropdown form', async () => {
		mockedUseInlineFit.mockReturnValue( {
			measureRef: () => {},
			collapsed: true,
		} );
		const user = userEvent.setup();
		render( <Harness /> );
		await screen.findByTestId( 'metric' );

		await user.click(
			screen.getByRole( 'button', { name: 'Widget controls' } )
		);
		const dialog = await screen.findByRole( 'dialog', {
			name: 'Widget controls',
		} );

		await user.selectOptions(
			within( dialog ).getByRole( 'combobox', { name: 'Metric' } ),
			'orders'
		);

		expect( screen.getByTestId( 'metric' ) ).toHaveTextContent( 'orders' );
	} );

	it( 'dismisses the dropdown with Escape and restores focus', async () => {
		mockedUseInlineFit.mockReturnValue( {
			measureRef: () => {},
			collapsed: true,
		} );
		const user = userEvent.setup();
		render( <Harness /> );
		await screen.findByTestId( 'metric' );

		await user.click(
			screen.getByRole( 'button', { name: 'Widget controls' } )
		);
		await screen.findByRole( 'dialog', { name: 'Widget controls' } );

		await user.keyboard( '{Escape}' );

		await waitFor( () =>
			expect(
				screen.queryByRole( 'dialog', { name: 'Widget controls' } )
			).not.toBeInTheDocument()
		);
		// Focus returns to the invoker, per the dialog pattern.
		expect(
			screen.getByRole( 'button', { name: 'Widget controls' } )
		).toHaveFocus();
	} );

	it( 'locks the fit while the dropdown is open', async () => {
		mockedUseInlineFit.mockReturnValue( {
			measureRef: () => {},
			collapsed: true,
		} );
		const user = userEvent.setup();
		render( <Harness /> );
		await screen.findByTestId( 'metric' );

		expect( mockedUseInlineFit ).toHaveBeenLastCalledWith(
			expect.objectContaining( { locked: false } )
		);

		await user.click(
			screen.getByRole( 'button', { name: 'Widget controls' } )
		);
		await screen.findByRole( 'dialog', { name: 'Widget controls' } );

		expect( mockedUseInlineFit ).toHaveBeenLastCalledWith(
			expect.objectContaining( { locked: true } )
		);

		await user.keyboard( '{Escape}' );
		await waitFor( () =>
			expect(
				screen.queryByRole( 'dialog', { name: 'Widget controls' } )
			).not.toBeInTheDocument()
		);

		// Escape restores focus to the trigger, which keeps the hold.
		expect( mockedUseInlineFit ).toHaveBeenLastCalledWith(
			expect.objectContaining( { locked: true } )
		);

		// The hold releases once focus moves on.
		await user.tab();
		await waitFor( () =>
			expect( mockedUseInlineFit ).toHaveBeenLastCalledWith(
				expect.objectContaining( { locked: false } )
			)
		);
	} );

	it( 'locks the fit while the inline form has focus', async () => {
		const user = userEvent.setup();
		render( <Harness /> );
		await screen.findByTestId( 'metric' );

		await user.click( screen.getAllByRole( 'combobox' )[ 0 ] );

		expect( mockedUseInlineFit ).toHaveBeenLastCalledWith(
			expect.objectContaining( { locked: true } )
		);

		// Focus leaves the inline form.
		await user.click( screen.getByTestId( 'metric' ) );

		await waitFor( () =>
			expect( mockedUseInlineFit ).toHaveBeenLastCalledWith(
				expect.objectContaining( { locked: false } )
			)
		);
	} );

	it( 'keeps the settings surface reachable while collapsed', async () => {
		mockedUseInlineFit.mockReturnValue( {
			measureRef: () => {},
			collapsed: true,
		} );
		const user = userEvent.setup();
		render( <Harness /> );
		await screen.findByTestId( 'metric' );

		await user.click(
			screen.getByRole( 'button', { name: 'Widget settings' } )
		);

		expect(
			await screen.findByRole( 'dialog', { name: 'Snapshot settings' } )
		).toBeInTheDocument();
	} );
} );

describe( 'WidgetAttributes medium relevance', () => {
	beforeEach( () => {
		mockedUseInlineFit.mockReturnValue( {
			measureRef: () => {},
			collapsed: false,
		} );
	} );

	async function openControls() {
		const user = userEvent.setup();
		await user.click(
			screen.getByRole( 'button', { name: 'Widget controls' } )
		);

		return {
			user,
			dialog: await screen.findByRole( 'dialog', {
				name: 'Widget controls',
			} ),
		};
	}

	it( 'holds the medium-relevance fields in the dropdown while the inline controls fit', async () => {
		render( <Harness type="test/report" /> );
		await screen.findByTestId( 'metric' );

		// The high-relevance field stays inline, outside the dropdown.
		expect( screen.getByRole( 'combobox' ) ).toHaveValue( 'views' );

		const { dialog } = await openControls();

		expect(
			within( dialog ).getByRole( 'combobox', { name: 'Format' } )
		).toBeInTheDocument();
		expect(
			within( dialog ).queryByRole( 'combobox', { name: 'Metric' } )
		).not.toBeInTheDocument();
		// The low-relevance one stays on the settings surface.
		expect(
			within( dialog ).queryByLabelText( 'Label' )
		).not.toBeInTheDocument();
		expect(
			screen.getByRole( 'button', { name: 'Widget settings' } )
		).toBeInTheDocument();
	} );

	it( 'lists the collapsed fields ahead of the medium-relevance ones', async () => {
		mockedUseInlineFit.mockReturnValue( {
			measureRef: () => {},
			collapsed: true,
		} );
		render( <Harness type="test/report" /> );
		await screen.findByTestId( 'metric' );

		const { dialog } = await openControls();

		expect( within( dialog ).getAllByRole( 'combobox' ) ).toStrictEqual( [
			within( dialog ).getByRole( 'combobox', { name: 'Metric' } ),
			within( dialog ).getByRole( 'combobox', { name: 'Format' } ),
		] );
	} );

	it( 'stages edits made to a medium-relevance field', async () => {
		render( <Harness type="test/report" /> );
		await screen.findByTestId( 'metric' );

		const { user, dialog } = await openControls();
		await user.selectOptions(
			within( dialog ).getByRole( 'combobox', { name: 'Format' } ),
			'compact'
		);

		expect( screen.getByTestId( 'format' ) ).toHaveTextContent( 'compact' );
	} );

	it( 'shows no settings trigger when every attribute is high or medium relevance', async () => {
		render( <Harness type="test/promoted" /> );
		await screen.findByTestId( 'metric' );

		expect(
			screen.getByRole( 'button', { name: 'Widget controls' } )
		).toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'Widget settings' } )
		).not.toBeInTheDocument();
	} );
} );
