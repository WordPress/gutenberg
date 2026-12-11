import { beforeEach, describe, expect, test, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useSelect } from '@wordpress/data';
import { getBlobByURL, isBlobURL } from '@wordpress/blob';
import { useUploadMediaFromBlobURL } from '../hooks';

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
} ) );

vi.mock( import( '@wordpress/blob' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	getBlobByURL: vi.fn(),
	isBlobURL: vi.fn(),
	revokeBlobURL: vi.fn(),
} ) );

const BLOB_URL = 'blob:https://example.com/1234';

describe( 'useUploadMediaFromBlobURL', () => {
	const mediaUpload = vi.fn();

	function renderUpload( settings: Record< string, unknown > ) {
		vi.mocked( useSelect ).mockReturnValue( {
			getSettings: () => settings,
		} );
		return renderHook( () =>
			useUploadMediaFromBlobURL( {
				url: BLOB_URL,
				allowedTypes: [ 'image' ],
				onChange: vi.fn(),
				onError: vi.fn(),
			} )
		);
	}

	beforeEach( () => {
		mediaUpload.mockClear();
		vi.mocked( isBlobURL ).mockReturnValue( true );
		vi.mocked( getBlobByURL ).mockReturnValue(
			new File( [ 'a' ], 'a.png', { type: 'image/png' } )
		);
	} );

	test( 'uploads the file of a blob URL', () => {
		renderUpload( { mediaUpload } );

		expect( mediaUpload ).toHaveBeenCalledTimes( 1 );
		expect( mediaUpload ).toHaveBeenCalledWith(
			expect.objectContaining( { allowedTypes: [ 'image' ] } )
		);
	} );

	test( 'does not upload from a preview of the block', () => {
		// A preview, such as the other posts of a Post Template, renders a
		// copy of the block that would upload the same file again.
		renderUpload( { mediaUpload, isPreviewMode: true } );

		expect( mediaUpload ).not.toHaveBeenCalled();
	} );

	test( 'does not upload when the editor cannot upload media', () => {
		const { result } = renderUpload( {} );

		expect( result.error ).toBeUndefined();
		expect( mediaUpload ).not.toHaveBeenCalled();
	} );
} );
