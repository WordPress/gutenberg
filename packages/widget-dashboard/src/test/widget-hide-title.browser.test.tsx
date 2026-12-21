import '@testing-library/jest-dom/vitest';
import { screen } from '@testing-library/react';
import type { ComponentType } from 'react';
import { render } from 'vitest-browser-react';
import { describe, expect, it } from 'vitest';
import type {
	ResolveWidgetModule,
	WidgetRenderProps,
	WidgetType,
} from '@wordpress/widget-primitives';
import { WidgetDashboard } from '../widget-dashboard';
import type { DashboardWidget } from '../types';

const TITLE = 'Posts';

const settingsAttributes: WidgetType[ 'attributes' ] = [
	{
		id: 'metric',
		label: 'Metric',
		type: 'text',
		elements: [
			{ value: 'views', label: 'Views' },
			{ value: 'visitors', label: 'Visitors' },
		],
		relevance: 'high',
		Edit: 'toggleGroup',
	},
];

function widgetTypeWith( overrides: Partial< WidgetType > ): WidgetType {
	return {
		apiVersion: 1,
		name: 'test/posts',
		title: TITLE,
		renderModule: 'posts-module',
		...overrides,
	} as WidgetType;
}

const layout: DashboardWidget[] = [
	{
		uuid: 'w1',
		type: 'test/posts',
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

function Tile( { widgetType }: { widgetType: WidgetType } ) {
	return (
		<div style={ { width: 600 } }>
			<WidgetDashboard
				layout={ layout }
				onLayoutChange={ () => {} }
				widgetTypes={ [ widgetType ] }
				resolveWidgetModule={ resolveWidgetModule }
				gridSettings={ { model: 'grid', columns: 1, rowHeight: 200 } }
			>
				<WidgetDashboard.Widgets />
			</WidgetDashboard>
		</div>
	);
}

function header() {
	return document.querySelector< HTMLElement >( '[class*="widget-header"]' );
}

describe( 'hideTitleFromVision', () => {
	it( 'shows the title in the header by default', async () => {
		await render(
			<Tile
				widgetType={ widgetTypeWith( {
					attributes: settingsAttributes,
				} ) }
			/>
		);
		await screen.findByTestId( 'body' );

		expect(
			screen.getByRole( 'heading', { name: TITLE } )
		).not.toHaveAttribute( 'data-visually-hidden' );
	} );

	it( 'hides the title from view and keeps the toolbar', async () => {
		await render(
			<Tile
				widgetType={ widgetTypeWith( {
					hideTitleFromVision: true,
					attributes: settingsAttributes,
				} ) }
			/>
		);
		await screen.findByTestId( 'body' );

		const heading = screen.getByRole( 'heading', { name: TITLE } );
		expect( heading ).toHaveAttribute( 'data-visually-hidden' );
		expect( screen.getByRole( 'region', { name: TITLE } ) ).toBeVisible();
		expect( screen.getByRole( 'radiogroup' ) ).toBeVisible();
		expect( header() ).toBeVisible();
	} );

	it( 'takes no space for the header when the toolbar is empty', async () => {
		await render(
			<Tile
				widgetType={ widgetTypeWith( { hideTitleFromVision: true } ) }
			/>
		);
		await screen.findByTestId( 'body' );

		expect(
			screen.getByRole( 'heading', { name: TITLE } )
		).toHaveAttribute( 'data-visually-hidden' );
		expect( screen.getByRole( 'region', { name: TITLE } ) ).toBeVisible();
		// The dashboard still renders the header for its (empty) toolbar;
		// the stylesheet takes it out of the layout.
		expect( header() ).not.toBeNull();
		expect( header() ).not.toBeVisible();
	} );
} );
