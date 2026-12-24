import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useDispatch, useSelect } from '@wordpress/data';
import { ErrorCode, UploadError } from '@wordpress/upload-media';
import OptimizeMediaDialog from '..';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

vi.useRealTimers();

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useDispatch: vi.fn(),
	useSelect: vi.fn(),
} ) );

vi.mock( import( '../../../lock-unlock' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	unlock: ( ( value: unknown ) => value ) as any,
} ) );

vi.mock( import( '@wordpress/blob' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	createBlobURL: () => 'blob:preview',
	revokeBlobURL: () => {},
} ) );

const compressImagePreview = vi.fn();

function mockOriginal( type: string ) {
	vi.stubGlobal(
		'fetch',
		vi.fn( async () => ( {
			ok: true,
			blob: async () => new Blob( [ 'original' ], { type } ),
		} ) )
	);
}

function renderDialog( fileName: string ) {
	const onConfirm = vi.fn();
	render(
		<OptimizeMediaDialog
			url={ `https://example.org/${ fileName }` }
			onConfirm={ onConfirm }
			onClose={ () => {} }
		/>
	);
	return { onConfirm };
}

const getConfirmButton = () =>
	screen.getByRole( 'button', { name: 'Use optimized image' } );

async function changeQuality( value: number ) {
	await userEvent.click(
		screen.getByRole( 'switch', { name: 'Adjust quality' } )
	);
	fireEvent.change( screen.getByRole( 'slider', { name: 'Quality' } ), {
		target: { value },
	} );
}

describe( 'OptimizeMediaDialog', () => {
	beforeEach( () => {
		compressImagePreview.mockReset();
		compressImagePreview.mockImplementation(
			async ( file: File ) =>
				new File( [ 'tiny' ], file.name, { type: file.type } )
		);
		( useDispatch as Mock ).mockReturnValue( { compressImagePreview } );
		( useSelect as Mock ).mockReturnValue( undefined );
	} );

	afterEach( () => {
		vi.unstubAllGlobals();
	} );

	it( 'recovers from a failed preview once a new one succeeds', async () => {
		mockOriginal( 'image/jpeg' );
		compressImagePreview.mockRejectedValueOnce( new Error( 'vips' ) );
		renderDialog( 'photo.jpg' );
		expect( await screen.findByRole( 'alert' ) ).toHaveTextContent(
			'The optimized preview could not be created.'
		);

		await changeQuality( 40 );

		await waitFor( () =>
			expect( getConfirmButton() ).not.toHaveAttribute( 'aria-disabled' )
		);
		expect( screen.queryByRole( 'alert' ) ).not.toBeInTheDocument();
	} );

	it( 'explains that the file type is not supported', async () => {
		mockOriginal( 'image/gif' );
		compressImagePreview.mockRejectedValue(
			new UploadError( {
				code: ErrorCode.MIME_TYPE_NOT_SUPPORTED,
				message: 'Internal message.',
				file: new File( [], 'animation.gif' ),
			} )
		);
		renderDialog( 'animation.gif' );

		expect( await screen.findByRole( 'alert' ) ).toHaveTextContent(
			'This image type can’t be optimized. Try a JPEG, PNG, WebP, or AVIF image.'
		);
	} );

	it( 'does not offer a quality setting for PNG images', async () => {
		mockOriginal( 'image/png' );
		renderDialog( 'drawing.png' );
		expect( await screen.findByText( /^Optimized: \d/ ) ).toBeVisible();

		expect(
			screen.queryByRole( 'switch', { name: 'Adjust quality' } )
		).not.toBeInTheDocument();
	} );

	it( 'cannot be confirmed until the preview matches the chosen quality', async () => {
		mockOriginal( 'image/jpeg' );
		const { onConfirm } = renderDialog( 'photo.jpg' );
		expect( await screen.findByText( /^Optimized: \d/ ) ).toBeVisible();

		await changeQuality( 40 );
		expect( getConfirmButton() ).toHaveAttribute( 'aria-disabled', 'true' );

		await waitFor( () =>
			expect( getConfirmButton() ).not.toHaveAttribute( 'aria-disabled' )
		);
		await userEvent.click( getConfirmButton() );
		expect( onConfirm ).toHaveBeenCalledWith( 0.4 );
	} );
} );
