import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from 'vitest-browser-react';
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

	async function renderBlock( uploadId: string | undefined = 'marker' ) {
		const onChange = vi.fn();
		const onError = vi.fn();
		const { act, result, rerender } = await renderHook(
			( props?: { uploadId?: string } ) =>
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
		return {
			onChange,
			onError,
			rerender,
			result,
			resume: () => act( () => uploads.resumeInterruptedUploads() ),
			discard: () => act( () => uploads.discardInterruptedUploads() ),
			finish: () =>
				act( () =>
					mediaUpload.mock.calls[ 0 ][ 0 ].onSuccess( [ IMAGE ] )
				),
			fail: ( message: string ) =>
				act( () =>
					mediaUpload.mock.calls[ 0 ][ 0 ].onError( message )
				),
		};
	}

	it( 'passes the uploaded image to the block', async () => {
		const { onChange, resume, finish } = await renderBlock();
		await resume();
		await finish();

		expect( onChange ).toHaveBeenLastCalledWith(
			expect.objectContaining( IMAGE )
		);
	} );

	it( 'passes the uploaded image to every block with the same ID', async () => {
		const original = await renderBlock();
		const duplicate = await renderBlock();
		await original.resume();
		await original.finish();

		expect( original.onChange ).toHaveBeenLastCalledWith(
			expect.objectContaining( IMAGE )
		);
		expect( duplicate.onChange ).toHaveBeenLastCalledWith(
			expect.objectContaining( IMAGE )
		);
	} );

	it( 'leaves a block alone that has another image by now', async () => {
		const { onChange, rerender, resume, finish } = await renderBlock();
		await rerender( { uploadId: undefined } );
		await resume();
		await finish();

		expect( onChange ).not.toHaveBeenCalled();
	} );

	it( 'leaves a block alone in a preview', async () => {
		registry
			.dispatch( blockEditorStore )
			.updateSettings( { isPreviewMode: true } );
		const { onChange, resume, finish } = await renderBlock();
		await resume();
		await finish();

		expect( onChange ).not.toHaveBeenCalled();
	} );

	it( 'keeps the preview while the resumed upload waits for its turn', async () => {
		uploads.updateSettings( { maxConcurrentUploads: 0 } );
		const { result, resume } = await renderBlock();
		expect( result.current ).toBe( PREVIEW_URL );

		await resume();

		expect( result.current ).toBe( PREVIEW_URL );
	} );

	it( 'can recover the resumed upload a second time', async () => {
		const { getItem } = unlock( registry.select( uploadStore ) );
		const { resume } = await renderBlock();
		await resume();

		expect( getItem( 'marker' ).isReconnectable ).toBe( true );
	} );

	it( 'passes an image that finished uploading in a previous session to the block', async () => {
		uploads.setFinishedUploads( [ { id: 'finished', attachment: IMAGE } ] );
		const { onChange } = await renderBlock( 'finished' );

		expect( onChange ).toHaveBeenCalledWith( IMAGE );
	} );

	it( 'passes on why the upload failed', async () => {
		uploads.updateSettings( { retry: undefined } );
		const { onError, resume, fail } = await renderBlock();
		await resume();
		await fail( 'The file is too large.' );

		expect( onError ).toHaveBeenCalledWith( 'The file is too large.' );
	} );

	it( 'resets the block when the upload is discarded', async () => {
		const { onChange, result, discard } = await renderBlock();
		await discard();

		expect( onChange ).toHaveBeenCalledWith( undefined );
		expect( result.current ).toBeUndefined();
	} );
} );
