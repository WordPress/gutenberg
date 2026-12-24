import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { store as uploadStore } from '@wordpress/upload-media';
import type { ReactNode } from 'react';
import { useResumeUploadFromMarker } from '../hooks';
import { unlock } from '../../lock-unlock';

const PREVIEW_URL = 'blob:http://localhost/preview';
const IMAGE = { id: 1, url: 'https://example.org/image.jpg' };

describe( 'useResumeUploadFromMarker', () => {
	let registry: ReturnType< typeof createRegistry >;
	let uploads: any;
	const mediaUpload = vi.fn();

	beforeEach( () => {
		mediaUpload.mockReset();
		registry = createRegistry();
		registry.register( blockEditorStore );
		registry.register( uploadStore );
		uploads = unlock( registry.dispatch( uploadStore ) );
		uploads.updateSettings( { mediaUpload } );
		const file = new File( [ '' ], 'image.jpg', { type: 'image/jpeg' } );
		uploads.setInterruptedItems( [
			{
				id: 'marker',
				file,
				sourceFile: file,
				attachment: { url: PREVIEW_URL },
				additionalData: {},
				operations: [ 'UPLOAD' ],
			},
		] );
	} );

	function renderBlock( uploadId: string | undefined = 'marker' ) {
		const onChange = vi.fn();
		const onError = vi.fn();
		const { result, rerender } = renderHook(
			( props: { uploadId?: string } ) =>
				useResumeUploadFromMarker( { ...props, onChange, onError } ),
			{
				initialProps: { uploadId } as { uploadId?: string },
				wrapper: ( { children }: { children: ReactNode } ) => (
					<RegistryProvider value={ registry }>
						{ children }
					</RegistryProvider>
				),
			}
		);
		return { result, rerender, onChange, onError };
	}

	async function resume() {
		await act( () => uploads.resumeInterruptedUploads() );
	}

	async function finishUpload() {
		await act( async () =>
			mediaUpload.mock.calls[ 0 ][ 0 ].onSuccess( [ IMAGE ] )
		);
	}

	it( 'passes the uploaded image to the block', async () => {
		const { onChange } = renderBlock();
		await resume();
		await finishUpload();

		expect( onChange ).toHaveBeenLastCalledWith(
			expect.objectContaining( IMAGE )
		);
	} );

	it( 'passes the uploaded image to every block with the same ID', async () => {
		const original = renderBlock();
		const duplicate = renderBlock();
		await resume();
		await finishUpload();

		expect( original.onChange ).toHaveBeenLastCalledWith(
			expect.objectContaining( IMAGE )
		);
		expect( duplicate.onChange ).toHaveBeenLastCalledWith(
			expect.objectContaining( IMAGE )
		);
	} );

	it( 'leaves a block alone that has another image by now', async () => {
		const { onChange, rerender } = renderBlock();
		rerender( { uploadId: undefined } );
		await resume();
		await finishUpload();

		expect( onChange ).not.toHaveBeenCalled();
	} );

	it( 'leaves a block alone in a preview', async () => {
		registry
			.dispatch( blockEditorStore )
			.updateSettings( { isPreviewMode: true } );
		const { onChange } = renderBlock();
		await resume();
		await finishUpload();

		expect( onChange ).not.toHaveBeenCalled();
	} );

	it( 'keeps the preview while the resumed upload waits for its turn', async () => {
		uploads.updateSettings( { maxConcurrentUploads: 0 } );
		const { result } = renderBlock();
		expect( result.current ).toBe( PREVIEW_URL );

		await resume();

		expect( result.current ).toBe( PREVIEW_URL );
	} );

	it( 'passes on why the upload failed', async () => {
		uploads.updateSettings( { retry: undefined } );
		const { onError } = renderBlock();
		await resume();
		await act( async () =>
			mediaUpload.mock.calls[ 0 ][ 0 ].onError( 'The file is too large.' )
		);

		expect( onError ).toHaveBeenCalledWith( 'The file is too large.' );
	} );

	it( 'resets the block when the upload is discarded', async () => {
		const { onChange, result } = renderBlock();
		await act( () => uploads.discardInterruptedUploads() );

		expect( onChange ).toHaveBeenCalledWith( undefined );
		expect( result.current ).toBeUndefined();
	} );
} );
