import {
	beforeAll,
	beforeEach,
	afterEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import { screen, waitFor } from '@testing-library/react';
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

// The sidebar alone: the route's page is left out, so it can't cover the
// sidebar and take the clicks.
function NavigationRoot() {
	return (
		<SlotFillProvider>
			<Navigation />
		</SlotFillProvider>
	);
}

async function renderNavigation() {
	window.history.replaceState( null, '', '?p=/settings' );
	await render(
		<Router routes={ ROUTES } rootComponent={ NavigationRoot } />
	);
}

describe( 'sidebar navigation focus', () => {
	beforeAll( () => {
		const { registerMenuItem } = dispatch( bootStore );
		registerMenuItem( 'home', {
			id: 'home',
			label: 'Home',
			to: '/settings',
		} );
		registerMenuItem( 'design', {
			id: 'design',
			label: 'Design',
			to: '/design',
			parent_type: 'drilldown',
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

	// Activates a button the way the user does: a click, or Enter on a
	// focused button.
	async function activate(
		button: HTMLElement,
		input: 'mouse' | 'keyboard'
	) {
		if ( input === 'mouse' ) {
			await userEvent.click( button );
		} else {
			button.focus();
			await userEvent.keyboard( '{Enter}' );
		}
	}

	// The focus ring is an outline that only `:focus-visible` draws.
	function hasFocusRing( element: HTMLElement ) {
		return getComputedStyle( element ).outlineStyle !== 'none';
	}

	it( 'does not move focus on the initial load', async () => {
		await renderNavigation();
		const design = await screen.findByRole( 'button', { name: 'Design' } );

		expect( design.ownerDocument.body ).toHaveFocus();
	} );

	it.each( [
		{ input: 'keyboard' as const, ring: true },
		{ input: 'mouse' as const, ring: false },
	] )(
		'focuses the submenu title after $input activation',
		async ( { input, ring } ) => {
			await renderNavigation();

			const design = await screen.findByRole( 'button', {
				name: 'Design',
			} );
			await activate( design, input );

			const title = await screen.findByRole( 'heading', {
				name: 'Design',
				level: 1,
			} );
			await waitFor( () => expect( title ).toHaveFocus() );
			expect( hasFocusRing( title ) ).toBe( ring );

			// The title is not a tab stop, so Tab reaches the first item.
			await userEvent.tab();
			expect(
				screen.getByRole( 'link', { name: 'Styles' } )
			).toHaveFocus();
		}
	);

	it.each( [
		{ input: 'keyboard' as const, ring: true },
		{ input: 'mouse' as const, ring: false },
	] )(
		'returns focus to the submenu item after $input activation of Back',
		async ( { input, ring } ) => {
			await renderNavigation();

			await activate(
				await screen.findByRole( 'button', { name: 'Design' } ),
				input
			);
			const back = await screen.findByRole( 'button', { name: 'Back' } );
			await activate( back, input );

			await waitFor( () => expect( back.isConnected ).toBe( false ) );
			const design = screen.getByRole( 'button', { name: 'Design' } );
			expect( design ).toHaveFocus();
			expect( design.matches( ':focus-visible' ) ).toBe( ring );
		}
	);
} );
