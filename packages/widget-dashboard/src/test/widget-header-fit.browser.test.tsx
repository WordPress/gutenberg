import '@testing-library/jest-dom/vitest';
import { screen, waitFor } from '@testing-library/react';
import type { ComponentType } from 'react';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { describe, expect, it } from 'vitest';
import type {
	ResolveWidgetModule,
	WidgetRenderProps,
	WidgetType,
} from '@wordpress/widget-primitives';
import { WidgetDashboard } from '../widget-dashboard';
import type { DashboardWidget } from '../types';

const TITLE = 'Weekly Traffic Snapshot';

// No help note, so the infotip renders only while the title is clipped.
const widgetType: WidgetType = {
	apiVersion: 1,
	name: 'test/snapshot',
	title: TITLE,
	renderModule: 'snapshot-module',
	attributes: [
		{
			id: 'metric',
			label: 'Metric',
			type: 'text',
			elements: [
				{ value: 'views', label: 'Views' },
				{ value: 'visitors', label: 'Visitors' },
				{ value: 'orders', label: 'Orders' },
			],
			relevance: 'high',
			Edit: 'toggleGroup',
		},
	],
};

// The same type with a medium-relevance attribute: its dropdown trigger
// stays in the toolbar beside the inline controls.
const widgetTypeWithDropdown: WidgetType = {
	...widgetType,
	attributes: [
		...( widgetType.attributes ?? [] ),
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
	],
};

const layout: DashboardWidget[] = [
	{
		uuid: 'w1',
		type: widgetType.name,
		attributes: { metric: 'views' },
		placement: { width: 1, height: 1 },
	},
];

function TestWidget() {
	return <p data-testid="body">Body</p>;
}

const resolveWidgetModule: ResolveWidgetModule = async () => ( {
	default: TestWidget as ComponentType< WidgetRenderProps< unknown > >,
} );

function Tile( {
	width,
	type = widgetType,
}: {
	width: number;
	type?: WidgetType;
} ) {
	return (
		<div style={ { width } }>
			<WidgetDashboard
				layout={ layout }
				onLayoutChange={ () => {} }
				widgetTypes={ [ type ] }
				resolveWidgetModule={ resolveWidgetModule }
				gridSettings={ { model: 'grid', columns: 1, rowHeight: 200 } }
			>
				<WidgetDashboard.Widgets />
			</WidgetDashboard>
			<button type="button">After</button>
		</div>
	);
}

function nextFrame() {
	return new Promise( ( resolve ) =>
		requestAnimationFrame( () => requestAnimationFrame( resolve ) )
	);
}

function isInline() {
	return screen.queryByRole( 'radiogroup' ) !== null;
}

function infotip() {
	return screen.queryByRole( 'button', { name: 'More information' } );
}

function titleClip() {
	const heading = screen.getByRole( 'heading', { name: TITLE } );
	const range = document.createRange();
	range.selectNodeContents( heading );
	return (
		range.getBoundingClientRect().width -
		heading.getBoundingClientRect().width
	);
}

// The popup always names itself with the title; this is the visible copy,
// not the visually hidden one.
function visibleTitle( dialog: HTMLElement ) {
	return Array.from( dialog.querySelectorAll< HTMLElement >( '*' ) ).find(
		( element ) =>
			element.textContent === TITLE &&
			element.getBoundingClientRect().width > 1
	);
}

describe( 'WidgetHeader fit', () => {
	it( 'collapses the inline controls before the title clips, in both directions', async () => {
		const view = await render( <Tile width={ 600 } /> );
		await screen.findByTestId( 'body' );
		await waitFor( () => expect( isInline() ).toBe( true ) );

		const widths = [];
		for ( let width = 600; width >= 240; width -= 4 ) {
			widths.push( width );
		}
		const clippedInline = [];
		let collapsedAt;
		for ( const width of [ ...widths, ...widths.slice().reverse() ] ) {
			await view.rerender( <Tile width={ width } /> );
			await nextFrame();
			if ( isInline() && titleClip() > 0.05 ) {
				clippedInline.push( width );
			}
			collapsedAt ??= isInline() ? undefined : width;
		}
		expect( clippedInline ).toEqual( [] );
		expect( collapsedAt ).toBeDefined();
		expect( isInline() ).toBe( true );
	} );

	it( 'counts the dropdown trigger of medium-relevance attributes beside the inline controls', async () => {
		const view = await render(
			<Tile width={ 600 } type={ widgetTypeWithDropdown } />
		);
		await screen.findByTestId( 'body' );
		await waitFor( () => expect( isInline() ).toBe( true ) );
		expect(
			screen.getByRole( 'button', { name: 'Widget controls' } )
		).toBeVisible();

		const clippedInline = [];
		let collapsedAt;
		for ( let width = 600; width >= 240; width -= 4 ) {
			await view.rerender(
				<Tile width={ width } type={ widgetTypeWithDropdown } />
			);
			await nextFrame();
			if ( isInline() && titleClip() > 0.05 ) {
				clippedInline.push( width );
			}
			collapsedAt ??= isInline() ? undefined : width;
		}
		expect( clippedInline ).toEqual( [] );
		expect( collapsedAt ).toBeDefined();
	} );

	it( 'keeps a focused infotip mounted, with the title in its popup, once the controls collapse', async () => {
		const user = userEvent.setup();
		const view = await render( <Tile width={ 600 } /> );
		await screen.findByTestId( 'body' );
		await waitFor( () => expect( isInline() ).toBe( true ) );

		const radio = screen.getByRole( 'radio', { name: 'Views' } );
		radio.focus();
		expect( radio ).toHaveFocus();

		// Focus holds the inline presentation, so the title clips instead.
		for ( let width = 600; width >= 240 && ! infotip(); width -= 10 ) {
			await view.rerender( <Tile width={ width } /> );
			await nextFrame();
		}
		const trigger = infotip() as HTMLElement;
		expect( trigger ).toBeInTheDocument();
		expect( isInline() ).toBe( true );

		// Leaving the inline form lets the controls collapse, which gives the
		// title its room back; the focused infotip must survive that.
		await user.tab( { shift: true } );
		expect( trigger ).toHaveFocus();
		await waitFor( () => expect( isInline() ).toBe( false ) );
		await nextFrame();
		expect( titleClip() ).toBeLessThanOrEqual( 0.05 );
		expect( trigger ).toHaveFocus();

		// Its popup shows the title, though it no longer clips, and keeps
		// the infotip mounted while focus is inside it.
		await user.keyboard( '{Enter}' );
		const dialog = await screen.findByRole( 'dialog' );
		await nextFrame();
		expect( visibleTitle( dialog ) ).toBeDefined();
		expect( trigger ).toBeInTheDocument();
		await user.keyboard( '{Escape}' );
		await waitFor( () => expect( trigger ).toHaveFocus() );

		// Once focus moves on, the infotip leaves with the clip it explained.
		await user.tab();
		expect(
			screen.getByRole( 'button', { name: 'Widget controls' } )
		).toHaveFocus();
		await waitFor( () => expect( infotip() ).not.toBeInTheDocument() );
	} );

	it( 'keeps a focused infotip mounted when the tile widens until the title fits', async () => {
		const user = userEvent.setup();
		const view = await render( <Tile width={ 600 } /> );
		await screen.findByTestId( 'body' );

		// Narrow without focus until the title clips with the controls
		// collapsed.
		for ( let width = 600; width >= 100 && ! infotip(); width -= 10 ) {
			await view.rerender( <Tile width={ width } /> );
			await nextFrame();
		}
		const trigger = infotip() as HTMLElement;
		expect( trigger ).toBeInTheDocument();
		expect( isInline() ).toBe( false );

		trigger.focus();
		expect( trigger ).toHaveFocus();

		await view.rerender( <Tile width={ 600 } /> );
		await nextFrame();
		await nextFrame();
		expect( titleClip() ).toBeLessThanOrEqual( 0.05 );
		expect( trigger ).toBeInTheDocument();
		expect( trigger ).toHaveFocus();

		await user.keyboard( '{Enter}' );
		const dialog = await screen.findByRole( 'dialog' );
		expect( visibleTitle( dialog ) ).toBeDefined();
		await user.keyboard( '{Escape}' );
		await waitFor( () => expect( trigger ).toHaveFocus() );

		// Focus moves on: the infotip leaves.
		await user.tab();
		await waitFor( () => expect( infotip() ).not.toBeInTheDocument() );
	} );
} );
