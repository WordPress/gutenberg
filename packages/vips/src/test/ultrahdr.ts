import { beforeEach, describe, expect, it, vi } from 'vitest';
import type VipsFactory from 'wasm-vips';
import {
	cancelOperations,
	getUltraHdrInfo,
	resizeImage,
	rotateImage,
} from '../';

const {
	MockImage,
	MockVipsImage,
	mockGetDouble,
	mockNewFromBuffer,
	mockSetImage,
	mockThumbnailBuffer,
	mockUhdrLoadBuffer,
	mockWriteToBuffer,
} = vi.hoisted( () => {
	const thumbnailImageMock = vi.fn();
	const thumbnailBufferMock = vi.fn();
	const newFromBufferMock = vi.fn();
	const uhdrLoadBufferMock = vi.fn();
	const writeToBufferMock = vi.fn( () => ( {
		buffer: new ArrayBuffer( 0 ),
	} ) );
	const getDoubleMock = vi.fn();
	const setImageMock = vi.fn();
	const cropMock = vi.fn();

	class ImageMock {
		width = 100;
		height = 100;
		pageHeight = 100;
		gainmap: ImageMock | undefined;
		thumbnailImage = thumbnailImageMock.mockImplementation( () => this );
		writeToBuffer = writeToBufferMock;
		getDouble = getDoubleMock;
		crop = cropMock.mockImplementation( () => this );
		copy = vi.fn( () => this );
		setImage = setImageMock;
		remove = vi.fn();
		getFields = vi.fn( (): string[] => [] );
		flipHor = vi.fn( () => this );
		flipVer = vi.fn( () => this );
		rot90 = vi.fn( () => this );
		rot180 = vi.fn( () => this );
		rot270 = vi.fn( () => this );
		// These sources are never indexed: libvips reports GType 0 for a field the
		// image does not carry.
		getTypeof = vi.fn( () => 0 );
	}

	class VipsImageMock {
		static thumbnailBuffer = thumbnailBufferMock.mockImplementation(
			() => new ImageMock()
		);
		static newFromBuffer = newFromBufferMock.mockImplementation(
			() => new ImageMock()
		);
		static uhdrloadBuffer = uhdrLoadBufferMock;
	}

	return {
		MockImage: ImageMock,
		MockVipsImage: VipsImageMock,
		mockGetDouble: getDoubleMock,
		mockNewFromBuffer: newFromBufferMock,
		mockSetImage: setImageMock,
		mockThumbnailBuffer: thumbnailBufferMock,
		mockUhdrLoadBuffer: uhdrLoadBufferMock,
		mockWriteToBuffer: writeToBufferMock,
	};
} );

vi.mock( import( 'wasm-vips' ), () => ( {
	default: vi.fn( () => ( {
		Image: MockVipsImage,
		// getVips() calls Cache.max(0) to disable libvips's operation cache.
		Cache: { max: vi.fn() },
	} ) ) as unknown as typeof VipsFactory,
} ) );

// Fields libvips attaches to an UltraHDR image, plus an unrelated one.
const GAINMAP_FIELDS = [
	'gainmap',
	'gainmap-data',
	'gainmap-gamma',
	'gainmap-use-base-cg',
];
const ULTRAHDR_FIELDS = [ 'icc-profile-data', ...GAINMAP_FIELDS ];

// The error libultrahdr reports for the ISO 21496-1 gain map in iPhone HDR
// photos. See https://github.com/WordPress/gutenberg/issues/89145.
const uhdrError = new Error(
	'unable to call VipsForeignSaveJpegTarget\nuhdr: The ICC marker in gainmap jpeg is missing. (UHDR_CODEC_UNSUPPORTED_FEATURE, 6)'
);

describe( 'UltraHDR helpers', () => {
	beforeEach( () => {
		mockNewFromBuffer.mockImplementation( () => new MockImage() );
		mockThumbnailBuffer.mockImplementation( () => new MockImage() );
		mockWriteToBuffer.mockImplementation( () => ( {
			buffer: new ArrayBuffer( 0 ),
		} ) );
	} );

	describe( 'getUltraHdrInfo', () => {
		it( 'returns dims + log2 capacity for valid UltraHDR', async () => {
			const image = new MockImage();
			image.width = 1024;
			image.pageHeight = 768;
			// Mark as having a gain map so the helper recognizes it.
			image.gainmap = new MockImage();
			mockGetDouble.mockReturnValueOnce( 8 ); // linear capacity 8 → 3 stops
			mockUhdrLoadBuffer.mockReturnValueOnce( image );

			const buffer = new ArrayBuffer( 16 );
			const result = await getUltraHdrInfo( buffer );

			expect( mockUhdrLoadBuffer ).toHaveBeenCalledWith( buffer );
			expect( mockGetDouble ).toHaveBeenCalledWith(
				'gainmap-hdr-capacity-max'
			);
			expect( result ).toEqual( {
				width: 1024,
				height: 768,
				hdrCapacity: 3,
			} );
		} );

		it( 'returns null when image has no gain map', async () => {
			const image = new MockImage();
			// gainmap stays undefined.
			mockUhdrLoadBuffer.mockReturnValueOnce( image );

			const result = await getUltraHdrInfo( new ArrayBuffer( 16 ) );

			expect( result ).toBeNull();
			expect( mockGetDouble ).not.toHaveBeenCalled();
		} );

		it( 'returns null when uhdrloadBuffer throws', async () => {
			mockUhdrLoadBuffer.mockImplementationOnce( () => {
				throw new Error( 'not an UltraHDR jpeg' );
			} );

			const result = await getUltraHdrInfo( new ArrayBuffer( 16 ) );

			expect( result ).toBeNull();
		} );

		it( 'falls back to zero capacity when metadata missing', async () => {
			const image = new MockImage();
			image.width = 256;
			image.pageHeight = 256;
			image.gainmap = new MockImage();
			mockGetDouble.mockImplementationOnce( () => {
				throw new Error( 'no such field' );
			} );
			mockUhdrLoadBuffer.mockReturnValueOnce( image );

			const result = await getUltraHdrInfo( new ArrayBuffer( 16 ) );

			expect( result ).toEqual( {
				width: 256,
				height: 256,
				hdrCapacity: 0,
			} );
		} );
	} );

	describe( 'resizeImage uses libvips auto-detection for UltraHDR', () => {
		it( 'uses newFromBuffer/thumbnailBuffer/writeToBuffer regardless of UltraHDR status', async () => {
			// libvips auto-detects UltraHDR via uhdrload's higher priority,
			// and writeToBuffer auto-delegates to uhdrsave when a gain map
			// is attached. No separate uhdr code path is needed here.
			await resizeImage( 'itemId', new ArrayBuffer( 16 ), 'image/jpeg', {
				width: 200,
				height: 200,
			} );

			expect( mockUhdrLoadBuffer ).not.toHaveBeenCalled();
			expect( mockNewFromBuffer ).toHaveBeenCalled();
			expect( mockThumbnailBuffer ).toHaveBeenCalled();
			expect( mockWriteToBuffer ).toHaveBeenCalled();
		} );

		it( 'passes keep:icc|gainmap to writeToBuffer to preserve gain maps', async () => {
			await resizeImage( 'itemId', new ArrayBuffer( 16 ), 'image/jpeg', {
				width: 200,
				height: 200,
			} );

			expect( mockWriteToBuffer ).toHaveBeenCalledWith(
				'.jpeg',
				expect.objectContaining( { keep: 'icc|gainmap' } )
			);
		} );

		it( 'crops the gain map alongside the main image on positional crop', async () => {
			// Build a thumbnail with a gain map at half resolution.
			const thumb = new MockImage();
			thumb.width = 200;
			thumb.height = 200;
			thumb.pageHeight = 200;
			const thumbGainmap = new MockImage();
			thumbGainmap.width = 100;
			thumbGainmap.height = 100;
			thumb.gainmap = thumbGainmap;
			mockThumbnailBuffer.mockImplementationOnce( () => thumb );

			await resizeImage( 'itemId', new ArrayBuffer( 16 ), 'image/jpeg', {
				width: 100,
				height: 100,
				crop: [ 'center', 'top' ],
			} );

			// Main image is cropped at full resolution.
			expect( thumb.crop ).toHaveBeenCalledWith( 50, 0, 100, 100 );
			// Gain map is cropped at its (halved) scale.
			expect( thumbGainmap.crop ).toHaveBeenCalledWith( 25, 0, 50, 50 );
			// Result is set as the gain map on a copy of the cropped image.
			expect( mockSetImage ).toHaveBeenCalledWith(
				'gainmap',
				expect.anything()
			);
		} );

		it( 'preserves the gain map on a simple downscale without manually cropping it', async () => {
			// A proportional downscale (no crop) relies on libvips's
			// `thumbnail` to resize the attached gain map in lockstep, so the
			// resize step must not crop it manually, and `writeToBuffer` must
			// keep the gain map metadata.
			const thumb = new MockImage();
			thumb.width = 300;
			thumb.height = 225;
			thumb.pageHeight = 225;
			thumb.gainmap = new MockImage();
			mockThumbnailBuffer.mockImplementationOnce( () => thumb );

			await resizeImage( 'itemId', new ArrayBuffer( 16 ), 'image/jpeg', {
				width: 300,
				height: 0,
			} );

			// No positional crop, so neither the image nor its gain map is
			// cropped, and no gain map is re-attached manually.
			expect( thumb.crop ).not.toHaveBeenCalled();
			expect( mockSetImage ).not.toHaveBeenCalled();
			// The gain map still survives via the keep flag on save.
			expect( mockWriteToBuffer ).toHaveBeenCalledWith(
				'.jpeg',
				expect.objectContaining( { keep: 'icc|gainmap' } )
			);
		} );

		it( 'preserves the gain map on a boolean (centre) crop without manually cropping it', async () => {
			// A boolean crop is handled entirely by `thumbnail` (with its
			// crop option), which updates the gain map automatically, so the
			// resize step must not crop the gain map itself.
			const thumb = new MockImage();
			thumb.width = 150;
			thumb.height = 150;
			thumb.pageHeight = 150;
			thumb.gainmap = new MockImage();
			mockThumbnailBuffer.mockImplementationOnce( () => thumb );

			await resizeImage( 'itemId', new ArrayBuffer( 16 ), 'image/jpeg', {
				width: 150,
				height: 150,
				crop: true,
			} );

			expect( mockThumbnailBuffer ).toHaveBeenCalled();
			expect( thumb.crop ).not.toHaveBeenCalled();
			expect( mockSetImage ).not.toHaveBeenCalled();
			expect( mockWriteToBuffer ).toHaveBeenCalledWith(
				'.jpeg',
				expect.objectContaining( { keep: 'icc|gainmap' } )
			);
		} );

		it( 'skips gain-map crop when no gain map is present', async () => {
			const thumb = new MockImage();
			thumb.width = 200;
			thumb.height = 200;
			thumb.pageHeight = 200;
			// gainmap stays undefined.
			mockThumbnailBuffer.mockImplementationOnce( () => thumb );

			await resizeImage( 'itemId', new ArrayBuffer( 16 ), 'image/jpeg', {
				width: 100,
				height: 100,
				crop: [ 'center', 'top' ],
			} );

			expect( thumb.crop ).toHaveBeenCalledWith( 50, 0, 100, 100 );
			expect( mockSetImage ).not.toHaveBeenCalled();
		} );

		it( 'saves the sub-size without the gain map when the UltraHDR encoder rejects it', async () => {
			const source = new MockImage();
			source.gainmap = new MockImage();
			mockNewFromBuffer.mockImplementation( () => source );

			const thumb = new MockImage();
			thumb.gainmap = new MockImage();
			const retryThumb = new MockImage();
			retryThumb.width = 300;
			retryThumb.gainmap = new MockImage();
			retryThumb.getFields.mockReturnValue( ULTRAHDR_FIELDS );
			mockThumbnailBuffer
				.mockImplementationOnce( () => thumb )
				.mockImplementationOnce( () => retryThumb );

			mockWriteToBuffer.mockImplementationOnce( () => {
				throw uhdrError;
			} );

			const result = await resizeImage(
				'itemId',
				new ArrayBuffer( 16 ),
				'image/jpeg',
				{ width: 300, height: 0 }
			);

			// The first pipeline has already been read, so the sub-size is
			// generated again rather than saved a second time.
			expect( mockThumbnailBuffer ).toHaveBeenCalledTimes( 2 );
			expect( mockWriteToBuffer ).toHaveBeenCalledTimes( 2 );
			for ( const field of GAINMAP_FIELDS ) {
				expect( retryThumb.remove ).toHaveBeenCalledWith( field );
			}
			// The colour profile is kept.
			expect( retryThumb.remove ).not.toHaveBeenCalledWith(
				'icc-profile-data'
			);
			expect( thumb.remove ).not.toHaveBeenCalled();
			expect( result.width ).toBe( 300 );
			expect( console ).toHaveWarnedWith(
				expect.stringContaining( 'without its HDR gain map' ),
				uhdrError
			);
		} );

		it( 'keeps the operation in progress while saving without the gain map', async () => {
			const source = new MockImage();
			source.gainmap = new MockImage();
			mockNewFromBuffer.mockImplementation( () => source );

			// The retry checks whether the operation was cancelled while it
			// runs, so it must still be in progress then.
			let wasInProgress: Promise< boolean > | undefined;
			mockWriteToBuffer
				.mockImplementationOnce( () => {
					throw uhdrError;
				} )
				.mockImplementationOnce( () => {
					wasInProgress = cancelOperations( 'itemId' );
					return { buffer: new ArrayBuffer( 0 ) };
				} );
			await resizeImage( 'itemId', new ArrayBuffer( 16 ), 'image/jpeg', {
				width: 300,
				height: 0,
			} );

			expect( await wasInProgress ).toBe( true );
			expect( console ).toHaveWarnedWith(
				expect.stringContaining( 'without its HDR gain map' ),
				uhdrError
			);
		} );

		it( 'does not remove the gain map when the sub-size saves', async () => {
			const source = new MockImage();
			source.gainmap = new MockImage();
			mockNewFromBuffer.mockImplementation( () => source );

			const thumb = new MockImage();
			thumb.gainmap = new MockImage();
			thumb.getFields.mockReturnValue( ULTRAHDR_FIELDS );
			mockThumbnailBuffer.mockImplementationOnce( () => thumb );

			await resizeImage( 'itemId', new ArrayBuffer( 16 ), 'image/jpeg', {
				width: 300,
				height: 0,
			} );

			expect( mockWriteToBuffer ).toHaveBeenCalledTimes( 1 );
			expect( thumb.remove ).not.toHaveBeenCalled();
		} );

		it( 'rethrows the error when an image without a gain map fails to save', async () => {
			mockWriteToBuffer.mockImplementationOnce( () => {
				throw new Error( 'encode failed' );
			} );

			await expect(
				resizeImage( 'itemId', new ArrayBuffer( 16 ), 'image/jpeg', {
					width: 300,
					height: 0,
				} )
			).rejects.toThrow( 'encode failed' );
			expect( mockWriteToBuffer ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'rethrows the error when saving without the gain map also fails', async () => {
			const source = new MockImage();
			source.gainmap = new MockImage();
			mockNewFromBuffer.mockImplementation( () => source );

			mockWriteToBuffer
				.mockImplementationOnce( () => {
					throw uhdrError;
				} )
				.mockImplementationOnce( () => {
					throw new Error( 'still failing' );
				} );

			await expect(
				resizeImage( 'itemId', new ArrayBuffer( 16 ), 'image/jpeg', {
					width: 300,
					height: 0,
				} )
			).rejects.toThrow( 'still failing' );
			// Only one retry, without the gain map.
			expect( mockWriteToBuffer ).toHaveBeenCalledTimes( 2 );
			expect( console ).toHaveWarnedWith(
				expect.stringContaining( 'without its HDR gain map' ),
				uhdrError
			);
		} );

		it( 'does not retry without the gain map when the operation was cancelled', async () => {
			const source = new MockImage();
			source.gainmap = new MockImage();
			mockNewFromBuffer.mockImplementation( () => source );

			mockWriteToBuffer.mockImplementationOnce( () => {
				cancelOperations( 'itemId' );
				throw uhdrError;
			} );

			await expect(
				resizeImage( 'itemId', new ArrayBuffer( 16 ), 'image/jpeg', {
					width: 300,
					height: 0,
				} )
			).rejects.toBe( uhdrError );
			expect( mockWriteToBuffer ).toHaveBeenCalledTimes( 1 );
		} );
	} );

	describe( 'rotateImage', () => {
		it.each( [
			[ 2, [ 'flipHor' ] ],
			[ 3, [ 'rot180' ] ],
			[ 4, [ 'flipVer' ] ],
			[ 5, [ 'flipHor', 'rot270' ] ],
			[ 6, [ 'rot90' ] ],
			[ 7, [ 'flipHor', 'rot90' ] ],
			[ 8, [ 'rot270' ] ],
		] as const )(
			'rotates the attached gain map alongside the base image for EXIF orientation %d',
			async ( orientation, expectedOps ) => {
				const image = new MockImage();
				const gainmap = new MockImage();
				const gainmapOps: string[] = [];

				for ( const op of [
					'flipHor',
					'flipVer',
					'rot90',
					'rot180',
					'rot270',
				] as const ) {
					gainmap[ op ].mockImplementation( () => {
						gainmapOps.push( op );
						return gainmap;
					} );
				}

				image.gainmap = gainmap;
				mockNewFromBuffer.mockReturnValueOnce( image );

				await rotateImage(
					'itemId',
					new ArrayBuffer( 16 ),
					'image/jpeg',
					orientation
				);

				expect( gainmapOps ).toEqual( expectedOps );
				expect( image.copy ).toHaveBeenCalled();
				expect( mockSetImage ).toHaveBeenCalledWith(
					'gainmap',
					gainmap
				);
			}
		);

		it( 'does not transform or re-attach the gain map for EXIF orientation 1', async () => {
			const image = new MockImage();
			const gainmap = new MockImage();
			image.gainmap = gainmap;
			mockNewFromBuffer.mockReturnValueOnce( image );

			await rotateImage(
				'itemId',
				new ArrayBuffer( 16 ),
				'image/jpeg',
				1
			);

			expect( gainmap.rot90 ).not.toHaveBeenCalled();
			expect( gainmap.flipHor ).not.toHaveBeenCalled();
			expect( mockSetImage ).not.toHaveBeenCalled();
		} );

		it( 'skips gain-map rotation when no gain map is present', async () => {
			const image = new MockImage();
			mockNewFromBuffer.mockReturnValueOnce( image );

			await rotateImage(
				'itemId',
				new ArrayBuffer( 16 ),
				'image/jpeg',
				6
			);

			expect( image.rot90 ).toHaveBeenCalled();
			expect( mockSetImage ).not.toHaveBeenCalled();
		} );

		it( 'saves the rotated image without the gain map when the UltraHDR encoder rejects it', async () => {
			const image = new MockImage();
			image.gainmap = new MockImage();
			image.getFields.mockReturnValue( ULTRAHDR_FIELDS );
			mockNewFromBuffer.mockReturnValueOnce( image );

			mockWriteToBuffer.mockImplementationOnce( () => {
				throw uhdrError;
			} );

			await rotateImage(
				'itemId',
				new ArrayBuffer( 16 ),
				'image/jpeg',
				6
			);

			expect( mockWriteToBuffer ).toHaveBeenCalledTimes( 2 );
			for ( const field of GAINMAP_FIELDS ) {
				expect( image.remove ).toHaveBeenCalledWith( field );
			}
			expect( image.remove ).not.toHaveBeenCalledWith(
				'icc-profile-data'
			);
			expect( console ).toHaveWarnedWith(
				expect.stringContaining( 'without its HDR gain map' ),
				uhdrError
			);
		} );

		it( 'rethrows the error when a rotated image without a gain map fails to save', async () => {
			mockNewFromBuffer.mockReturnValueOnce( new MockImage() );
			mockWriteToBuffer.mockImplementationOnce( () => {
				throw new Error( 'encode failed' );
			} );

			await expect(
				rotateImage( 'itemId', new ArrayBuffer( 16 ), 'image/jpeg', 6 )
			).rejects.toThrow( 'encode failed' );
			expect( mockWriteToBuffer ).toHaveBeenCalledTimes( 1 );
		} );
	} );
} );
