import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import Router from '../router';
import RootSinglePage from '../../root/single-page';

const ROUTES = [
	{
		path: '/settings/general',
		content_module: new URL(
			'./fixtures/settings-general.tsx',
			import.meta.url
		).href,
	},
];

describe( 'Router', () => {
	afterEach( () => {
		vi.unstubAllGlobals();
	} );

	it( 'loads the route when the site data request fails', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(
				async () =>
					new Response(
						JSON.stringify( {
							code: 'test_failure',
							message: 'Test failure.',
						} ),
						{
							status: 503,
							headers: { 'Content-Type': 'application/json' },
						}
					)
			)
		);
		window.history.replaceState( null, '', '?p=/settings/general' );

		await render(
			<Router routes={ ROUTES } rootComponent={ RootSinglePage } />
		);

		expect(
			await screen.findByRole( 'region', { name: 'General' } )
		).toBeVisible();
	} );
} );
