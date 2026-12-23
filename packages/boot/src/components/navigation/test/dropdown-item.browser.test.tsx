import {
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import { screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { SlotFillProvider } from '@wordpress/components';
import { dispatch } from '@wordpress/data';
import Router from '../../app/router';
import Navigation from '..';
import { store as bootStore } from '../../../store';

const ROUTES = [
	{
		path: '/settings',
		content_module: new URL(
			'../../app/test/fixtures/settings.tsx',
			import.meta.url
		).href,
	},
];

// The sidebar alone, so the page can't cover it and take the clicks.
function NavigationRoot() {
	return (
		<SlotFillProvider>
			<Navigation />
		</SlotFillProvider>
	);
}

describe( 'DropdownItem', () => {
	beforeAll( () => {
		const { registerMenuItem } = dispatch( bootStore );
		registerMenuItem( 'design', {
			id: 'design',
			label: 'Design',
			to: '/design',
			parent_type: 'dropdown',
		} );
		registerMenuItem( 'styles', {
			id: 'styles',
			label: 'Styles',
			to: '/styles',
			parent: 'design',
		} );
	} );

	beforeEach( () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(
				async () =>
					new Response( JSON.stringify( { name: 'Test site' } ), {
						headers: { 'Content-Type': 'application/json' },
					} )
			)
		);
	} );

	afterEach( () => {
		vi.unstubAllGlobals();
	} );

	it( 'exposes whether it is expanded', async () => {
		window.history.replaceState( null, '', '?p=/settings' );
		await render(
			<Router routes={ ROUTES } rootComponent={ NavigationRoot } />
		);

		const button = await screen.findByRole( 'button', { name: 'Design' } );
		expect( button ).toHaveAttribute( 'aria-expanded', 'false' );

		await userEvent.click( button );
		expect( button ).toHaveAttribute( 'aria-expanded', 'true' );
		expect(
			await screen.findByRole( 'link', { name: 'Styles' } )
		).toBeVisible();

		await userEvent.click( button );
		expect( button ).toHaveAttribute( 'aria-expanded', 'false' );
	} );
} );
