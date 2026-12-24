import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
	type Mock,
} from 'vitest';
// Vitest aliases the worker entry point to the repository's worker-code stub.
import * as vipsWorker from '@wordpress/vips/worker';
import { ImageFile } from '../../image-file';
import type { ImageSizeCrop } from '../types';
// Import after mock is set up.
import {
	vipsConvertImageFormat,
	vipsCompressImage,
	vipsEncodeCanvasAsJpeg,
	vipsHasTransparency,
	vipsResizeImage,
	vipsRotateImage,
	vipsEditImage,
	vipsCancelOperations,
} from '../utils';

const mockConvertImageFormat = vi.mocked( vipsWorker.vipsConvertImageFormat );
const mockCompressImage = vi.mocked( vipsWorker.vipsCompressImage );
const mockEncodePixelsAsJpeg = vi.mocked( vipsWorker.vipsEncodePixelsAsJpeg );
const mockHasTransparency = vi.mocked( vipsWorker.vipsHasTransparency );
const mockResizeImage = vi.mocked( vipsWorker.vipsResizeImage );
const mockRotateImage = vi.mocked( vipsWorker.vipsRotateImage );
const mockEditImage = vi.mocked( vipsWorker.vipsEditImage );
const mockCancelOperations = vi.mocked( vipsWorker.vipsCancelOperations );

const jpegFile = new File( [ 'test-content' ], 'test.jpg', {
	type: 'image/jpeg',
	lastModified: 1234567890,
} );

const pngFile = new File( [ 'test-content' ], 'image.png', {
	type: 'image/png',
	lastModified: 1234567890,
} );

describe( 'vips utilities', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	describe( 'vipsConvertImageFormat', () => {
		it( 'converts image and returns new File with correct extension', async () => {
			mockConvertImageFormat.mockResolvedValue( new ArrayBuffer( 10 ) );

			const result = await vipsConvertImageFormat(
				'item-1',
				jpegFile,
				'image/webp',
				{ quality: 0.8 }
			);

			expect( result.name ).toBe( 'test.webp' );
			expect( result.type ).toBe( 'image/webp' );
			expect( mockConvertImageFormat ).toHaveBeenCalledTimes( 1 );
			expect( mockConvertImageFormat.mock.calls[ 0 ][ 0 ] ).toBe(
				'item-1'
			);
			expect( mockConvertImageFormat.mock.calls[ 0 ][ 2 ] ).toBe(
				'image/jpeg'
			);
			expect( mockConvertImageFormat.mock.calls[ 0 ][ 3 ] ).toBe(
				'image/webp'
			);
			expect( mockConvertImageFormat.mock.calls[ 0 ][ 4 ] ).toEqual( {
				quality: 0.8,
			} );
		} );

		it( 'converts PNG to AVIF with interlacing', async () => {
			mockConvertImageFormat.mockResolvedValue( new ArrayBuffer( 5 ) );

			const result = await vipsConvertImageFormat(
				'item-2',
				pngFile,
				'image/avif',
				{ quality: 0.9, interlaced: true }
			);

			expect( result.name ).toBe( 'image.avif' );
			expect( result.type ).toBe( 'image/avif' );
			expect( mockConvertImageFormat.mock.calls[ 0 ][ 4 ] ).toEqual( {
				quality: 0.9,
				interlaced: true,
			} );
		} );

		it( 'forwards metadata stripping and bit depth cap to the worker', async () => {
			mockConvertImageFormat.mockResolvedValue( new ArrayBuffer( 5 ) );

			await vipsConvertImageFormat( 'item-3', pngFile, 'image/avif', {
				quality: 0.9,
				interlaced: false,
				stripMeta: false,
				maxBitdepth: 10,
			} );

			expect( mockConvertImageFormat.mock.calls[ 0 ][ 4 ] ).toEqual( {
				quality: 0.9,
				interlaced: false,
				stripMeta: false,
				maxBitdepth: 10,
			} );
		} );
	} );

	describe( 'vipsCompressImage', () => {
		it( 'compresses image preserving filename and type', async () => {
			mockCompressImage.mockResolvedValue( new ArrayBuffer( 5 ) );

			const result = await vipsCompressImage( 'item-1', jpegFile, {
				quality: 0.8,
			} );

			expect( result.name ).toBe( 'test.jpg' );
			expect( result.type ).toBe( 'image/jpeg' );
			expect( mockCompressImage ).toHaveBeenCalledTimes( 1 );
			expect( mockCompressImage.mock.calls[ 0 ][ 0 ] ).toBe( 'item-1' );
			expect( mockCompressImage.mock.calls[ 0 ][ 2 ] ).toBe(
				'image/jpeg'
			);
			expect( mockCompressImage.mock.calls[ 0 ][ 3 ] ).toEqual( {
				quality: 0.8,
			} );
		} );

		it( 'compresses image with interlacing option', async () => {
			mockCompressImage.mockResolvedValue( new ArrayBuffer( 5 ) );

			const result = await vipsCompressImage( 'item-2', pngFile, {
				quality: 0.7,
				interlaced: true,
			} );

			expect( result.name ).toBe( 'image.png' );
			expect( mockCompressImage.mock.calls[ 0 ][ 3 ] ).toEqual( {
				quality: 0.7,
				interlaced: true,
			} );
		} );
	} );

	describe( 'vipsHasTransparency', () => {
		let mockFetch: Mock;
		let originalFetch: typeof window.fetch;

		beforeEach( () => {
			originalFetch = window.fetch;
			mockFetch = vi.fn().mockResolvedValue( {
				ok: true,
				arrayBuffer: () => Promise.resolve( new ArrayBuffer( 0 ) ),
			} as Response );
			window.fetch = mockFetch;
		} );

		afterEach( () => {
			window.fetch = originalFetch;
		} );

		it( 'returns true when image has transparency', async () => {
			mockHasTransparency.mockResolvedValue( true );

			const result = await vipsHasTransparency( 'blob:test-url' );

			expect( result ).toBe( true );
			expect( mockFetch ).toHaveBeenCalledWith( 'blob:test-url' );
			expect( mockHasTransparency ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'returns false when image has no transparency', async () => {
			mockHasTransparency.mockResolvedValue( false );

			const result = await vipsHasTransparency(
				'https://example.com/img'
			);

			expect( result ).toBe( false );
		} );

		it( 'throws when fetch fails', async () => {
			mockFetch.mockResolvedValue( {
				ok: false,
				status: 404,
			} as Response );

			await expect(
				vipsHasTransparency( 'blob:test-url' )
			).rejects.toThrow( 'Failed to fetch image: 404' );
		} );

		it( 'throws when vips check fails', async () => {
			mockHasTransparency.mockRejectedValue(
				new Error( 'WASM load failed' )
			);

			await expect(
				vipsHasTransparency( 'blob:test-url' )
			).rejects.toThrow( 'WASM load failed' );
		} );
	} );

	describe( 'vipsResizeImage', () => {
		it( 'resizes image and returns ImageFile with dimensions and suffix', async () => {
			mockResizeImage.mockResolvedValue( {
				buffer: new ArrayBuffer( 10 ),
				width: 150,
				height: 150,
				originalWidth: 300,
				originalHeight: 300,
			} );

			const resize: ImageSizeCrop = { width: 150, height: 150 };
			const result = await vipsResizeImage( 'item-1', jpegFile, resize, {
				addSuffix: true,
			} );

			expect( result ).toBeInstanceOf( ImageFile );
			// ImageFile extends File, so name/type are direct properties.
			expect( result.name ).toBe( 'test-150x150.jpg' );
			expect( result.type ).toBe( 'image/jpeg' );
			expect( result.width ).toBe( 150 );
			expect( result.height ).toBe( 150 );
			expect( result.originalWidth ).toBe( 300 );
			expect( result.originalHeight ).toBe( 300 );
		} );

		it( 'does not add suffix when dimensions unchanged', async () => {
			mockResizeImage.mockResolvedValue( {
				buffer: new ArrayBuffer( 10 ),
				width: 300,
				height: 300,
				originalWidth: 300,
				originalHeight: 300,
			} );

			const resize: ImageSizeCrop = { width: 300, height: 300 };
			const result = await vipsResizeImage( 'item-1', jpegFile, resize, {
				addSuffix: true,
			} );

			expect( result.name ).toBe( 'test.jpg' );
		} );

		it( 'does not add suffix when addSuffix is false', async () => {
			mockResizeImage.mockResolvedValue( {
				buffer: new ArrayBuffer( 10 ),
				width: 150,
				height: 150,
				originalWidth: 300,
				originalHeight: 300,
			} );

			const resize: ImageSizeCrop = { width: 150, height: 150 };
			const result = await vipsResizeImage( 'item-1', jpegFile, resize, {
				addSuffix: false,
			} );

			expect( result.name ).toBe( 'test.jpg' );
		} );

		it( 'passes smart crop parameter to worker', async () => {
			mockResizeImage.mockResolvedValue( {
				buffer: new ArrayBuffer( 10 ),
				width: 100,
				height: 100,
				originalWidth: 200,
				originalHeight: 200,
			} );

			const resize: ImageSizeCrop = {
				width: 100,
				height: 100,
				crop: true,
			};
			await vipsResizeImage( 'item-1', jpegFile, resize, {
				smartCrop: true,
				addSuffix: true,
			} );

			expect( mockResizeImage ).toHaveBeenCalledTimes( 1 );
			expect( mockResizeImage.mock.calls[ 0 ][ 0 ] ).toBe( 'item-1' );
			expect( mockResizeImage.mock.calls[ 0 ][ 2 ] ).toBe( 'image/jpeg' );
			expect( mockResizeImage.mock.calls[ 0 ][ 3 ] ).toEqual( resize );
			expect( mockResizeImage.mock.calls[ 0 ][ 4 ]!.smartCrop ).toBe(
				true
			);
		} );

		it( 'forwards metadata stripping and bit depth cap to the worker', async () => {
			mockResizeImage.mockResolvedValue( {
				buffer: new ArrayBuffer( 10 ),
				width: 100,
				height: 100,
				originalWidth: 200,
				originalHeight: 200,
			} );

			const resize: ImageSizeCrop = { width: 100, height: 100 };
			await vipsResizeImage( 'item-1', jpegFile, resize, {
				addSuffix: true,
				scaledSuffix: false,
				quality: 0.82,
				stripMeta: false,
				maxBitdepth: 8,
			} );

			expect( mockResizeImage.mock.calls[ 0 ][ 4 ]!.stripMeta ).toBe(
				false
			);
			expect( mockResizeImage.mock.calls[ 0 ][ 4 ]!.maxBitdepth ).toBe(
				8
			);
		} );
	} );

	describe( 'vipsRotateImage', () => {
		it( 'rotates image and returns ImageFile with -rotated suffix', async () => {
			mockRotateImage.mockResolvedValue( {
				buffer: new ArrayBuffer( 10 ),
				width: 200,
				height: 300,
			} );

			const result = await vipsRotateImage( 'item-1', jpegFile, 6 );

			expect( result ).toBeInstanceOf( ImageFile );
			expect( result.name ).toBe( 'test-rotated.jpg' );
			expect( result.type ).toBe( 'image/jpeg' );
			expect( ( result as ImageFile ).width ).toBe( 200 );
			expect( ( result as ImageFile ).height ).toBe( 300 );

			expect( mockRotateImage ).toHaveBeenCalledTimes( 1 );
			expect( mockRotateImage.mock.calls[ 0 ][ 0 ] ).toBe( 'item-1' );
			expect( mockRotateImage.mock.calls[ 0 ][ 2 ] ).toBe( 'image/jpeg' );
			expect( mockRotateImage.mock.calls[ 0 ][ 3 ] ).toBe( 6 );
		} );

		it( 'returns original file when orientation is 1 (no rotation needed)', async () => {
			const result = await vipsRotateImage( 'item-1', jpegFile, 1 );

			expect( result ).toBe( jpegFile );
			expect( mockRotateImage ).not.toHaveBeenCalled();
		} );

		it( 'handles different EXIF orientation values', async () => {
			mockRotateImage.mockResolvedValue( {
				buffer: new ArrayBuffer( 10 ),
				width: 300,
				height: 200,
			} );

			// Test orientation 3 (180° rotation)
			await vipsRotateImage( 'item-1', jpegFile, 3 );
			expect( mockRotateImage.mock.calls[ 0 ][ 3 ] ).toBe( 3 );

			// Test orientation 8 (90° CCW rotation)
			await vipsRotateImage( 'item-2', jpegFile, 8 );
			expect( mockRotateImage.mock.calls[ 1 ][ 3 ] ).toBe( 8 );
		} );
	} );

	describe( 'vipsEditImage', () => {
		const modifiers = [
			{
				type: 'flip' as const,
				args: { flip: { horizontal: true, vertical: false } },
			},
		];

		it( 'edits the image and names the result like the /edit endpoint does', async () => {
			mockEditImage.mockResolvedValue( {
				buffer: new ArrayBuffer( 10 ),
				width: 200,
				height: 300,
			} );

			const result = await vipsEditImage( 'item-1', jpegFile, modifiers, {
				quality: 0.9,
			} );

			expect( result ).toBeInstanceOf( ImageFile );
			expect( result.name ).toBe( 'test-edited.jpg' );
			expect( result.type ).toBe( 'image/jpeg' );
			expect( result.width ).toBe( 200 );
			expect( result.height ).toBe( 300 );

			expect( mockEditImage ).toHaveBeenCalledTimes( 1 );
			expect( mockEditImage.mock.calls[ 0 ][ 0 ] ).toBe( 'item-1' );
			expect( mockEditImage.mock.calls[ 0 ][ 2 ] ).toBe( 'image/jpeg' );
			expect( mockEditImage.mock.calls[ 0 ][ 3 ] ).toBe( modifiers );
			expect( mockEditImage.mock.calls[ 0 ][ 4 ] ).toEqual( {
				quality: 0.9,
			} );
		} );

		it( 'does not stack -edited suffixes when editing an edited image', async () => {
			mockEditImage.mockResolvedValue( {
				buffer: new ArrayBuffer( 10 ),
				width: 200,
				height: 300,
			} );
			const editedFile = new File( [ 'x' ], 'photo-edited-2.jpg', {
				type: 'image/jpeg',
			} );

			const result = await vipsEditImage(
				'item-1',
				editedFile,
				modifiers
			);

			expect( result.name ).toBe( 'photo-edited.jpg' );
		} );

		it( 'throws when the operation was already aborted', async () => {
			const controller = new AbortController();
			controller.abort();

			await expect(
				vipsEditImage( 'item-1', jpegFile, modifiers, {
					signal: controller.signal,
				} )
			).rejects.toThrow( 'Operation aborted' );
			expect( mockEditImage ).not.toHaveBeenCalled();
		} );

		it( 'does not start the edit when aborted while the file is read', async () => {
			const controller = new AbortController();
			const file = new File( [ 'x' ], 'test.jpg', {
				type: 'image/jpeg',
			} );
			file.arrayBuffer = async () => {
				controller.abort();
				return new ArrayBuffer( 1 );
			};

			await expect(
				vipsEditImage( 'item-1', file, modifiers, {
					signal: controller.signal,
				} )
			).rejects.toThrow( 'Operation aborted' );
			expect( mockEditImage ).not.toHaveBeenCalled();
		} );

		it( 'discards the result when aborted while the edit runs', async () => {
			const controller = new AbortController();
			mockEditImage.mockImplementation( async () => {
				controller.abort();
				return {
					buffer: new ArrayBuffer( 10 ),
					width: 200,
					height: 300,
				};
			} );

			await expect(
				vipsEditImage( 'item-1', jpegFile, modifiers, {
					signal: controller.signal,
				} )
			).rejects.toThrow( 'Operation aborted' );
		} );
	} );

	describe( 'vipsEncodeCanvasAsJpeg', () => {
		const heicFile = new File( [ 'heic-content' ], 'photo.heic', {
			type: 'image/heic',
		} );

		function createCanvas( width: number, height: number ) {
			const getImageData = vi.fn( () => ( {
				data: new Uint8ClampedArray( 4 ),
			} ) );
			const canvas = {
				width,
				height,
				getContext: () => ( { getImageData } ),
			} as unknown as OffscreenCanvas;
			return { canvas, getImageData };
		}

		it( 'encodes the pixels with the source file as the metadata source', async () => {
			mockEncodePixelsAsJpeg.mockResolvedValue( new ArrayBuffer( 8 ) );
			const { canvas } = createCanvas( 4000, 3000 );

			const result = await vipsEncodeCanvasAsJpeg(
				'item-1',
				canvas,
				heicFile,
				0.8
			);

			expect( result?.type ).toBe( 'image/jpeg' );
			expect( mockEncodePixelsAsJpeg ).toHaveBeenCalledTimes( 1 );
			const [ id, , width, height, options ] =
				mockEncodePixelsAsJpeg.mock.calls[ 0 ];
			expect( id ).toBe( 'item-1' );
			expect( width ).toBe( 4000 );
			expect( height ).toBe( 3000 );
			expect( options?.quality ).toBe( 0.8 );
			expect( options?.metadataSource?.byteLength ).toBe( heicFile.size );
		} );

		it( 'declines without copying pixels when the image exceeds the interlaced budget', async () => {
			// 15000 * 15000 * 4 bytes is ~0.84 GiB: over the 0.75 GiB
			// interlaced budget but under the 1.5 GiB baseline one.
			const { canvas, getImageData } = createCanvas( 15000, 15000 );

			const result = await vipsEncodeCanvasAsJpeg(
				'item-1',
				canvas,
				heicFile,
				0.8
			);

			expect( result ).toBeNull();
			expect( getImageData ).not.toHaveBeenCalled();
			expect( mockEncodePixelsAsJpeg ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'vipsCancelOperations', () => {
		beforeEach( async () => {
			// Cancellation only delegates to the worker after an image operation loads it.
			mockCompressImage.mockResolvedValue( new ArrayBuffer( 5 ) );
			await vipsCompressImage( 'item-1', jpegFile );
		} );

		it( 'calls worker cancelOperations with item ID', async () => {
			mockCancelOperations.mockResolvedValue( true );

			const result = await vipsCancelOperations( 'item-123' );

			expect( mockCancelOperations ).toHaveBeenCalledWith( 'item-123' );
			expect( result ).toBe( true );
		} );

		it( 'returns false when no operations were cancelled', async () => {
			mockCancelOperations.mockResolvedValue( false );

			const result = await vipsCancelOperations( 'item-456' );

			expect( mockCancelOperations ).toHaveBeenCalledWith( 'item-456' );
			expect( result ).toBe( false );
		} );
	} );
} );
