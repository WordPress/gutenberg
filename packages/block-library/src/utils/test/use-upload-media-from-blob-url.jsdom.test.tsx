import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { createBlobURL } from '@wordpress/blob';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import type { ReactNode } from 'react';
import { useTemporaryURL, useUploadMediaFromBlobURL } from '../hooks';

/**
 * Returns a wrapper rendering its children in an editor with the settings.
 *
 * @param settings Block editor settings.
 */
function createEditor( settings: Record< string, unknown > ) {
	const registry = createRegistry();
	registry.register( blockEditorStore );
	registry.dispatch( blockEditorStore ).updateSettings( settings );
	return ( { children }: { children: ReactNode } ) => (
		<RegistryProvider value={ registry }>{ children }</RegistryProvider>
	);
}

describe( 'useUploadMediaFromBlobURL', () => {
	const { createObjectURL, revokeObjectURL } = window.URL;
	let blobCount = 0;

	beforeEach( () => {
		// jsdom doesn't implement object URLs.
		window.URL.createObjectURL = vi.fn(
			() => `blob:http://localhost/${ ++blobCount }`
		);
		window.URL.revokeObjectURL = vi.fn();
	} );

	afterEach( () => {
		window.URL.createObjectURL = createObjectURL;
		window.URL.revokeObjectURL = revokeObjectURL;
	} );

	it( 'uploads the file in the editor', () => {
		const mediaUpload = vi.fn();
		const file = new File( [ '' ], 'image.png', { type: 'image/png' } );
		const url = createBlobURL( file );

		renderHook( () => useUploadMediaFromBlobURL( { url } ), {
			wrapper: createEditor( { mediaUpload } ),
		} );

		expect( mediaUpload ).toHaveBeenCalledTimes( 1 );
		expect( mediaUpload.mock.calls[ 0 ][ 0 ].filesList ).toEqual( [
			file,
		] );
	} );

	it( 'gives the upload the ID that the block stores', () => {
		const mediaUpload = vi.fn();
		const onUploadStart = vi.fn();
		const url = createBlobURL( new File( [ '' ], 'image.png' ) );

		renderHook( () => useUploadMediaFromBlobURL( { url, onUploadStart } ), {
			wrapper: createEditor( { mediaUpload } ),
		} );

		expect( onUploadStart ).toHaveBeenCalledWith( expect.any( String ) );
		expect( mediaUpload.mock.calls[ 0 ][ 0 ].uploadId ).toBe(
			onUploadStart.mock.calls[ 0 ][ 0 ]
		);
	} );

	it( 'gives the upload no ID when the block does not store it', () => {
		const mediaUpload = vi.fn();
		const url = createBlobURL( new File( [ '' ], 'video.mp4' ) );

		renderHook( () => useUploadMediaFromBlobURL( { url } ), {
			wrapper: createEditor( { mediaUpload } ),
		} );

		expect( mediaUpload.mock.calls[ 0 ][ 0 ].uploadId ).toBeUndefined();
	} );

	it( 'does not upload the file in a block preview', () => {
		const mediaUpload = vi.fn();
		const url = createBlobURL(
			new File( [ '' ], 'image.png', { type: 'image/png' } )
		);

		renderHook( () => useUploadMediaFromBlobURL( { url } ), {
			wrapper: createEditor( { mediaUpload, isPreviewMode: true } ),
		} );

		expect( mediaUpload ).not.toHaveBeenCalled();
	} );
} );

describe( 'useTemporaryURL', () => {
	it( 'clears the URL when the blob is removed', () => {
		const { result, rerender } = renderHook(
			( { blob }: { blob?: string } ) => useTemporaryURL( blob ),
			{ initialProps: { blob: 'blob:1' } as { blob?: string } }
		);
		expect( result.current[ 0 ] ).toBe( 'blob:1' );

		rerender( { blob: undefined } );

		expect( result.current[ 0 ] ).toBeUndefined();
	} );

	it( 'keeps a URL that is set without a blob', () => {
		const { result, rerender } = renderHook( () =>
			useTemporaryURL( undefined )
		);

		act( () => result.current[ 1 ]( 'blob:2' ) );
		rerender();

		expect( result.current[ 0 ] ).toBe( 'blob:2' );
	} );
} );
