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

const PAGE = new URL( '../../app/test/fixtures/settings.tsx', import.meta.url )
	.href;
const ROUTES = [
	{ path: '/settings', content_module: PAGE },
	{ path: '/styles', content_module: PAGE },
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

async function renderNavigation( path = '/settings' ) {
	window.history.replaceState( null, '', `?p=${ path }` );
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

	// Presses Enter on a button, the way a keyboard user activates it.
	async function pressEnterOn( button: HTMLElement ) {
		button.focus();
		await userEvent.keyboard( '{Enter}' );
	}

	// The focus ring is an outline that only `:focus-visible` draws.
	function hasFocusRing( element: HTMLElement ) {
		return getComputedStyle( element ).outlineStyle !== 'none';
	}

	it( 'does not move focus when the page opens in a submenu', async () => {
		await renderNavigation( '/styles' );
		const title = await screen.findByRole( 'heading', {
			name: 'Design',
			level: 1,
		} );

		expect( title.ownerDocument.body ).toHaveFocus();
	} );

	it( 'moves focus into and back out of a submenu', async () => {
		await renderNavigation();

		// Going in focuses the submenu's title, with a focus ring.
		await pressEnterOn(
			await screen.findByRole( 'button', { name: 'Design' } )
		);
		const title = await screen.findByRole( 'heading', {
			name: 'Design',
			level: 1,
		} );
		await waitFor( () => expect( title ).toHaveFocus() );
		expect( hasFocusRing( title ) ).toBe( true );

		// The title is not a tab stop, so Tab reaches the first item.
		await userEvent.tab();
		expect( screen.getByRole( 'link', { name: 'Styles' } ) ).toHaveFocus();

		// Going back focuses the item that opened the submenu.
		const back = screen.getByRole( 'button', { name: 'Back' } );
		await pressEnterOn( back );
		await waitFor( () => expect( back.isConnected ).toBe( false ) );
		const design = screen.getByRole( 'button', { name: 'Design' } );
		expect( design ).toHaveFocus();
		expect( design.matches( ':focus-visible' ) ).toBe( true );
	} );
} );
