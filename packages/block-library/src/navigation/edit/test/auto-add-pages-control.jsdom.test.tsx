import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import apiFetch from '@wordpress/api-fetch';
import { store as coreStore } from '@wordpress/core-data';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import AutoAddPagesControl from '../auto-add-pages-control';

// The store's resolvers would otherwise fetch what the tests provide.
vi.mock( import( '@wordpress/api-fetch' ) );

function renderControl( meta: Record< string, unknown > | undefined ) {
	const registry = createRegistry();
	registry.register( coreStore );
	const { addEntities, receiveEntityRecords, receiveUserPermission } =
		registry.dispatch( coreStore );
	addEntities( [
		{
			kind: 'postType',
			name: 'wp_navigation',
			baseURL: '/wp/v2/navigation',
			baseURLParams: { context: 'edit' },
		},
	] );
	receiveEntityRecords( 'postType', 'wp_navigation', {
		id: 1,
		...( meta ? { meta } : {} ),
	} );
	receiveUserPermission( 'update/postType/wp_navigation/1', true );
	render(
		<RegistryProvider value={ registry }>
			<AutoAddPagesControl menuId={ 1 } />
		</RegistryProvider>
	);
}

describe( 'AutoAddPagesControl', () => {
	beforeEach( () => {
		vi.mocked( apiFetch ).mockImplementation(
			() => new Promise( () => {} )
		);
	} );

	it( 'shows the setting saved with the menu', () => {
		renderControl( { wp_navigation_auto_add_pages: true } );

		expect(
			screen.getByRole( 'switch', { name: 'Auto add new pages' } )
		).toBeChecked();
	} );

	it( 'renders nothing when the server has no such setting', () => {
		// As in a WordPress release without the server side of the setting,
		// where the REST API drops the meta on save.
		renderControl( undefined );

		expect(
			screen.queryByRole( 'switch', { name: 'Auto add new pages' } )
		).not.toBeInTheDocument();
	} );
} );
