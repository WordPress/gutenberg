import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import apiFetch from '@wordpress/api-fetch';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as noticesStore } from '@wordpress/notices';
import { store as mediaEditorStore } from '../../../store';
import {
	useAttachmentFields,
	useAttachmentForm,
} from '../use-attachment-details';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

vi.mock( import( '@wordpress/api-fetch' ) );

const FIELDS_CONFIG = {
	kind: 'postType',
	name: 'attachment',
	fields: [
		{ id: 'title', type: 'text', label: 'Title' },
		{ id: 'alt_text', type: 'text', label: 'Alternative text' },
	],
	script_modules: [],
};

const VIEW_CONFIG = {
	form: { fields: [ 'alt_text', 'title' ] },
};

function createRegistryWithStores() {
	const registry = createRegistry();
	registry.register( coreStore );
	registry.register( noticesStore );
	registry.register( mediaEditorStore );
	return registry;
}

function renderWithRegistry< T >(
	hook: () => T,
	registry = createRegistryWithStores()
) {
	return renderHook( hook, {
		wrapper: ( { children } ) => (
			<RegistryProvider value={ registry }>{ children }</RegistryProvider>
		),
	} );
}

describe( 'useAttachmentFields', () => {
	beforeEach( () => {
		vi.mocked( apiFetch ).mockReset();
	} );

	it( 'returns the attachment fields once they load', async () => {
		vi.mocked( apiFetch ).mockResolvedValue( FIELDS_CONFIG );

		const { result } = renderWithRegistry( () =>
			useAttachmentFields( true )
		);

		expect( result.current ).toEqual( [] );
		await waitFor( () =>
			expect( result.current.map( ( { id } ) => id ) ).toEqual( [
				'title',
				'alt_text',
			] )
		);
		expect( apiFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/entity-fields?kind=postType&name=attachment',
		} );
	} );

	it( 'requests nothing while disabled', () => {
		const { result } = renderWithRegistry( () =>
			useAttachmentFields( false )
		);

		expect( result.current ).toEqual( [] );
		expect( apiFetch ).not.toHaveBeenCalled();
	} );

	it( 'shows the server message in the media editor notices when the request fails', async () => {
		vi.mocked( apiFetch ).mockRejectedValue( {
			code: 'rest_forbidden',
			message: 'Sorry, you are not allowed to do that.',
			data: { status: 403 },
		} );
		const registry = createRegistryWithStores();

		renderWithRegistry( () => useAttachmentFields( true ), registry );

		await waitFor( () =>
			expect(
				registry.select( noticesStore ).getNotices( 'media-editor' )
			).toHaveLength( 1 )
		);
		expect(
			registry.select( noticesStore ).getNotices( 'media-editor' )[ 0 ]
		).toMatchObject( {
			content: 'Sorry, you are not allowed to do that.',
			type: 'snackbar',
			status: 'error',
		} );
	} );

	it( 'falls back to copy of its own when the failure carries no message', async () => {
		vi.mocked( apiFetch ).mockRejectedValue( { status: 500 } );
		const registry = createRegistryWithStores();

		renderWithRegistry( () => useAttachmentFields( true ), registry );

		await waitFor( () =>
			expect(
				registry.select( noticesStore ).getNotices( 'media-editor' )
			).toHaveLength( 1 )
		);
		expect(
			registry.select( noticesStore ).getNotices( 'media-editor' )[ 0 ]
				.content
		).toBe( "The media fields didn't load. Reload the page to try again." );
	} );
} );

describe( 'useAttachmentForm', () => {
	beforeEach( () => {
		vi.mocked( apiFetch ).mockReset();
	} );

	it( 'returns the form of the attachment view configuration once it loads', async () => {
		vi.mocked( apiFetch ).mockResolvedValue( VIEW_CONFIG );

		const { result } = renderWithRegistry( () =>
			useAttachmentForm( true )
		);

		expect( result.current ).toBeUndefined();
		await waitFor( () =>
			expect( result.current ).toEqual( VIEW_CONFIG.form )
		);
	} );

	it( 'requests nothing while disabled', () => {
		const { result } = renderWithRegistry( () =>
			useAttachmentForm( false )
		);

		expect( result.current ).toBeUndefined();
		expect( apiFetch ).not.toHaveBeenCalled();
	} );
} );
