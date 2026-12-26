import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock, MockInstance } from 'vitest';
import { createBlobURL, revokeBlobURL } from '@wordpress/blob';
import {
	generateThumbnails,
	getTranscodeImageOperation,
	finalizeItem,
	prepareItem,
	transcodeGifItem,
	transcodeHeicSequenceItem,
	detectUltraHdr,
	removeItem,
	uploadItem,
} from '../private-actions';
import type { ThunkArgs } from '../private-actions';
import { OperationType, Type } from '../types';
import { ErrorCode } from '../../upload-error';
import {
	vipsHasTransparency,
	vipsGetUltraHdrInfo,
	vipsRotateImage,
	terminateVipsWorker,
} from '../utils';
import {
	convertGifToVideo,
	convertHeicSequenceToVideo,
	terminateVideoConversionWorker,
} from '../utils/video-conversion';
import {
	canvasConvertToJpeg,
	convertHeicSequenceToStillJpeg,
	HeicUnsupportedError,
} from '../../canvas-utils';

// Mock @wordpress/blob
vi.mock( import( '@wordpress/blob' ), () => ( {
	createBlobURL: vi.fn( () => 'blob:mock-url' ),
	revokeBlobURL: vi.fn(),
} ) );

// Mock vips utilities. The isAnimatedGif() that prepareItem needs, and the
// file helpers, come from `src/utils`, which is not mocked.
vi.mock( import( '../utils' ), () => ( {
	vipsHasTransparency: vi.fn(),
	vipsGetUltraHdrInfo: vi.fn(),
	vipsRotateImage: vi.fn(),
	terminateVipsWorker: vi.fn(),
	maybeRecycleVipsWorker: vi.fn(),
} ) );

// Mock the canvas decoders, which need browser codecs. The sequence demuxer
// itself (heic-parser) is left real and exercised against a genuine fixture.
// HeicUnsupportedError is kept real: prepareItem tells the two failures apart
// with instanceof, so a stubbed class would make the test pass vacuously.
vi.mock( import( '../../canvas-utils' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		canvasConvertToJpeg: vi.fn(),
		convertHeicSequenceToStillJpeg: vi.fn(),
		HeicUnsupportedError: actual.HeicUnsupportedError,
	};
} );

// Mock the video-conversion wrapper so the dynamic worker import is never
// executed. isUnsupportedConversionError is kept real so transcodeGifItem's
// graceful-skip vs. hard-failure branching is genuinely exercised.
vi.mock( import( '../utils/video-conversion' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		convertGifToVideo: vi.fn(),
		convertHeicSequenceToVideo: vi.fn(),
		cancelGifToVideoOperations: vi.fn(),
		terminateVideoConversionWorker: vi.fn(),
		isUnsupportedConversionError: actual.isUnsupportedConversionError,
		isSizeLimitConversionError: actual.isSizeLimitConversionError,
		isConversionTimeoutError: actual.isConversionTimeoutError,
	};
} );

describe( 'private actions', () => {
	describe( 'getTranscodeImageOperation', () => {
		beforeEach( () => {
			vi.clearAllMocks();
		} );

		it( 'should return transcode operation for valid format conversion', async () => {
			const file = new File( [ 'test' ], 'test.jpg', {
				type: 'image/jpeg',
			} );

			const result = await getTranscodeImageOperation(
				file,
				'image/webp',
				false
			);

			expect( result ).toEqual( [
				OperationType.TranscodeImage,
				{
					outputFormat: 'webp',
					outputQuality: 0.82,
					interlaced: false,
				},
			] );
		} );

		it( 'should use the provided quality instead of the default', async () => {
			const file = new File( [ 'test' ], 'test.jpg', {
				type: 'image/jpeg',
			} );

			const result = await getTranscodeImageOperation(
				file,
				'image/webp',
				false,
				0.6
			);

			expect( result ).toEqual( [
				OperationType.TranscodeImage,
				{
					outputFormat: 'webp',
					outputQuality: 0.6,
					interlaced: false,
				},
			] );
		} );

		it( 'should return null for invalid output format', async () => {
			const file = new File( [ 'test' ], 'test.jpg', {
				type: 'image/jpeg',
			} );

			const result = await getTranscodeImageOperation(
				file,
				'image/unknown',
				false
			);

			expect( result ).toBeNull();
		} );

		it( 'should return null when PNG has transparency for PNG to JPEG conversion', async () => {
			vi.mocked( vipsHasTransparency ).mockResolvedValue( true );

			const file = new File( [ 'test' ], 'test.png', {
				type: 'image/png',
			} );

			const result = await getTranscodeImageOperation(
				file,
				'image/jpeg',
				false
			);

			expect( result ).toBeNull();
			expect( createBlobURL ).toHaveBeenCalledWith( file );
			expect( revokeBlobURL ).toHaveBeenCalledWith( 'blob:mock-url' );
		} );

		it( 'should return transcode operation when PNG has no transparency for PNG to JPEG conversion', async () => {
			vi.mocked( vipsHasTransparency ).mockResolvedValue( false );

			const file = new File( [ 'test' ], 'test.png', {
				type: 'image/png',
			} );

			const result = await getTranscodeImageOperation(
				file,
				'image/jpeg',
				false
			);

			expect( result ).toEqual( [
				OperationType.TranscodeImage,
				{
					outputFormat: 'jpeg',
					outputQuality: 0.82,
					interlaced: false,
				},
			] );
			expect( createBlobURL ).toHaveBeenCalledWith( file );
			expect( revokeBlobURL ).toHaveBeenCalledWith( 'blob:mock-url' );
		} );

		it( 'should return null when transparency check fails', async () => {
			vi.mocked( vipsHasTransparency ).mockRejectedValue(
				new Error( 'WASM load failed' )
			);

			const file = new File( [ 'test' ], 'test.png', {
				type: 'image/png',
			} );

			const result = await getTranscodeImageOperation(
				file,
				'image/jpeg',
				false
			);

			expect( result ).toBeNull();
			expect( revokeBlobURL ).toHaveBeenCalledWith( 'blob:mock-url' );
		} );

		it( 'should skip transparency check for non-PNG to JPEG conversions', async () => {
			const file = new File( [ 'test' ], 'test.png', {
				type: 'image/png',
			} );

			const result = await getTranscodeImageOperation(
				file,
				'image/webp',
				false
			);

			expect( result ).toEqual( [
				OperationType.TranscodeImage,
				{
					outputFormat: 'webp',
					outputQuality: 0.82,
					interlaced: false,
				},
			] );
			expect( vipsHasTransparency ).not.toHaveBeenCalled();
		} );

		it( 'should respect interlaced setting for JPEG output', async () => {
			const file = new File( [ 'test' ], 'test.png', {
				type: 'image/png',
			} );
			vi.mocked( vipsHasTransparency ).mockResolvedValue( false );

			const result = await getTranscodeImageOperation(
				file,
				'image/jpeg',
				true
			);

			expect( result ).toEqual( [
				OperationType.TranscodeImage,
				{
					outputFormat: 'jpeg',
					outputQuality: 0.82,
					interlaced: true,
				},
			] );
		} );

		it( 'should respect interlaced setting for PNG output', async () => {
			const file = new File( [ 'test' ], 'test.jpg', {
				type: 'image/jpeg',
			} );

			const result = await getTranscodeImageOperation(
				file,
				'image/png',
				true
			);

			expect( result ).toEqual( [
				OperationType.TranscodeImage,
				{
					outputFormat: 'png',
					outputQuality: 0.82,
					interlaced: true,
				},
			] );
		} );

		it( 'should respect interlaced setting for GIF output', async () => {
			const file = new File( [ 'test' ], 'test.jpg', {
				type: 'image/jpeg',
			} );

			const result = await getTranscodeImageOperation(
				file,
				'image/gif',
				true
			);

			expect( result ).toEqual( [
				OperationType.TranscodeImage,
				{
					outputFormat: 'gif',
					outputQuality: 0.82,
					interlaced: true,
				},
			] );
		} );

		it( 'should return transcode operation for AVIF output', async () => {
			const file = new File( [ 'test' ], 'test.jpg', {
				type: 'image/jpeg',
			} );

			const result = await getTranscodeImageOperation(
				file,
				'image/avif',
				false
			);

			expect( result ).toEqual( [
				OperationType.TranscodeImage,
				{
					outputFormat: 'avif',
					outputQuality: 0.82,
					interlaced: false,
				},
			] );
		} );

		it( 'should return null for malformed MIME type', async () => {
			const file = new File( [ 'test' ], 'test.jpg', {
				type: 'image/jpeg',
			} );

			const result = await getTranscodeImageOperation(
				file,
				'image/',
				false
			);

			expect( result ).toBeNull();
		} );
	} );

	describe( 'finalizeItem', () => {
		const mockSubSizes = [
			{
				image_size: 'thumbnail',
				width: 150,
				height: 150,
				file: 'image-150x150.jpg',
				mime_type: 'image/jpeg',
				filesize: 5000,
			},
			{
				image_size: 'medium',
				width: 300,
				height: 200,
				file: 'image-300x200.jpg',
				mime_type: 'image/jpeg',
				filesize: 15000,
			},
		];

		it( 'should call mediaFinalize with the attachment ID and sub-sizes', async () => {
			const mediaFinalize = vi.fn().mockResolvedValue( undefined );
			const finishOperation = vi.fn();
			const select = {
				getItem: () => ( {
					attachment: { id: 42 },
					subSizes: mockSubSizes,
				} ),
				getSettings: () => ( { mediaFinalize } ),
			};
			const dispatch = { finishOperation };

			const thunk = finalizeItem( 'test-id' );
			await thunk( { select, dispatch } as unknown as ThunkArgs );

			expect( mediaFinalize ).toHaveBeenCalledWith( 42, mockSubSizes );
			expect( finishOperation ).toHaveBeenCalledWith( 'test-id', {} );
		} );

		it( 'should pass empty array when no sub-sizes accumulated', async () => {
			const mediaFinalize = vi.fn().mockResolvedValue( undefined );
			const finishOperation = vi.fn();
			const select = {
				getItem: () => ( {
					attachment: { id: 42 },
				} ),
				getSettings: () => ( { mediaFinalize } ),
			};
			const dispatch = { finishOperation };

			const thunk = finalizeItem( 'test-id' );
			await thunk( { select, dispatch } as unknown as ThunkArgs );

			expect( mediaFinalize ).toHaveBeenCalledWith( 42, [] );
			expect( finishOperation ).toHaveBeenCalledWith( 'test-id', {} );
		} );

		it.each( [
			[
				'the storage limit',
				{ code: ErrorCode.STORAGE_LIMIT_REACHED },
				ErrorCode.STORAGE_LIMIT_REACHED,
				'"photo.jpg" was uploaded, but some of the image sizes could not be saved because this site is out of storage space.',
			],
			[
				'another failure',
				new Error( 'Network request failed' ),
				ErrorCode.GENERAL,
				'"photo.jpg" was uploaded, but some of the image sizes could not be saved.',
			],
		] )(
			'should warn when %s left a sub-size out',
			async ( _cause, subSizeError, code, message ) => {
				const mediaFinalize = vi.fn().mockResolvedValue( undefined );
				const finishOperation = vi.fn();
				const select = {
					getItem: () => ( {
						attachment: { id: 42 },
						sourceFile: { name: 'photo.jpg' },
						subSizeError,
					} ),
					getSettings: () => ( { mediaFinalize } ),
				};
				const dispatch = Object.assign( vi.fn(), { finishOperation } );

				const thunk = finalizeItem( 'test-id' );
				await thunk( { select, dispatch } as unknown as ThunkArgs );

				expect( dispatch ).toHaveBeenCalledWith( {
					type: Type.AddWarning,
					warning: { id: 'test-id', code, message },
				} );
				expect( finishOperation ).toHaveBeenCalledWith( 'test-id', {} );
			}
		);

		it( 'should name the HEIC file the user picked in the warning', async () => {
			const select = {
				getItem: () => ( {
					attachment: { id: 42 },
					sourceFile: { name: 'photo.jpg' },
					originalHeicFile: { name: 'photo.heic' },
					subSizeError: new Error( 'Network request failed' ),
				} ),
				getSettings: () => ( {
					mediaFinalize: vi.fn().mockResolvedValue( undefined ),
				} ),
			};
			const dispatch = Object.assign( vi.fn(), {
				finishOperation: vi.fn(),
			} );

			const thunk = finalizeItem( 'test-id' );
			await thunk( { select, dispatch } as unknown as ThunkArgs );

			expect( dispatch ).toHaveBeenCalledWith( {
				type: Type.AddWarning,
				warning: {
					id: 'test-id',
					code: ErrorCode.GENERAL,
					message:
						'"photo.heic" was uploaded, but some of the image sizes could not be saved.',
				},
			} );
		} );

		it( 'should not warn when every sub-size was saved', async () => {
			const mediaFinalize = vi.fn().mockResolvedValue( undefined );
			const select = {
				getItem: () => ( {
					attachment: { id: 42 },
					subSizes: mockSubSizes,
				} ),
				getSettings: () => ( { mediaFinalize } ),
			};
			const dispatch = Object.assign( vi.fn(), {
				finishOperation: vi.fn(),
			} );

			const thunk = finalizeItem( 'test-id' );
			await thunk( { select, dispatch } as unknown as ThunkArgs );

			expect( dispatch ).not.toHaveBeenCalled();
		} );

		it( 'should not call mediaFinalize when no callback is provided', async () => {
			const finishOperation = vi.fn();
			const select = {
				getItem: () => ( {
					attachment: { id: 42 },
				} ),
				getSettings: () => ( {} ),
			};
			const dispatch = { finishOperation };

			const thunk = finalizeItem( 'test-id' );
			await thunk( { select, dispatch } as unknown as ThunkArgs );

			expect( finishOperation ).toHaveBeenCalledWith( 'test-id', {} );
		} );

		it( 'should not call mediaFinalize when there is no attachment ID', async () => {
			const mediaFinalize = vi.fn();
			const finishOperation = vi.fn();
			const select = {
				getItem: () => ( {
					attachment: {},
				} ),
				getSettings: () => ( { mediaFinalize } ),
			};
			const dispatch = { finishOperation };

			const thunk = finalizeItem( 'test-id' );
			await thunk( { select, dispatch } as unknown as ThunkArgs );

			expect( mediaFinalize ).not.toHaveBeenCalled();
			expect( finishOperation ).toHaveBeenCalledWith( 'test-id', {} );
		} );

		it( 'should forward the finalized attachment to finishOperation', async () => {
			// Regression: after PR #78038, CSM uploads the original file rather
			// than a pre-scaled copy, so the upload response carries the URL of
			// the un-scaled original. The scaled-sideload step later updates
			// _wp_attached_file server-side, and finalize returns the
			// up-to-date attachment. The queue's stored attachment must be
			// merged with that response so onChange propagates the scaled URL
			// to the block — otherwise wp_calculate_image_srcset() cannot
			// match the src to a known size and no srcset is rendered.
			const updatedAttachment = {
				id: 42,
				url: 'https://example.com/wp-content/uploads/image-scaled.jpg',
			};
			const mediaFinalize = vi
				.fn()
				.mockResolvedValue( updatedAttachment );
			const finishOperation = vi.fn();
			const select = {
				getItem: () => ( {
					attachment: {
						id: 42,
						url: 'https://example.com/wp-content/uploads/image.jpg',
					},
					subSizes: mockSubSizes,
				} ),
				getSettings: () => ( { mediaFinalize } ),
			};
			const dispatch = { finishOperation };

			const thunk = finalizeItem( 'test-id' );
			await thunk( { select, dispatch } as unknown as ThunkArgs );

			expect( mediaFinalize ).toHaveBeenCalledWith( 42, mockSubSizes );
			expect( finishOperation ).toHaveBeenCalledWith( 'test-id', {
				attachment: updatedAttachment,
			} );
		} );

		it( 'should cancel the item when mediaFinalize fails', async () => {
			// Finalize is the server's commit point. When it fails the
			// attachment metadata was never written, so the item must be
			// cancelled (surfacing the error) rather than finished — which
			// would falsely report "upload complete".
			// apiFetch rejects a failed REST request with a plain object, not
			// an Error instance, so reject with one here to mirror that.
			const restError = { code: 'rest_error', message: 'Server error' };
			const mediaFinalize = vi.fn().mockRejectedValue( restError );
			const finishOperation = vi.fn();
			const cancelItem = vi.fn();
			const file = new File( [ 'foo' ], 'foo.jpg', {
				type: 'image/jpeg',
			} );
			const select = {
				getItem: () => ( {
					file,
					attachment: { id: 42 },
					subSizes: mockSubSizes,
				} ),
				getSettings: () => ( { mediaFinalize } ),
			};
			const dispatch = { finishOperation, cancelItem };

			const thunk = finalizeItem( 'test-id' );
			await thunk( { select, dispatch } as unknown as ThunkArgs );

			expect( mediaFinalize ).toHaveBeenCalledWith( 42, mockSubSizes );
			expect( console ).toHaveWarnedWith(
				'Media finalization failed:',
				restError
			);
			expect( finishOperation ).not.toHaveBeenCalled();
			expect( cancelItem ).toHaveBeenCalledWith(
				'test-id',
				expect.objectContaining( {
					code: ErrorCode.MEDIA_FINALIZE_ERROR,
					file,
				} )
			);
		} );

		it( 'should return early when item is not found', async () => {
			const finishOperation = vi.fn();
			const select = {
				getItem: () => undefined,
			};
			const dispatch = { finishOperation };

			const thunk = finalizeItem( 'test-id' );
			await thunk( { select, dispatch } as unknown as ThunkArgs );

			expect( finishOperation ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'prepareItem GIF to video', () => {
		// Animated GIF bytes: "GIF89a" magic followed by two Graphic
		// Control Extension headers (0x00 0x21 0xF9) so isAnimatedGif()
		// reports more than one frame.
		const animatedGifBytes = new Uint8Array( [
			0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x00, 0x21, 0xf9, 0x00, 0x21,
			0xf9,
		] );

		function createGifFile() {
			return new File( [ animatedGifBytes ], 'animated.gif', {
				type: 'image/gif',
			} );
		}

		function flattenOperations( operations: unknown[] ) {
			return operations.map( ( op ) =>
				Array.isArray( op ) ? op[ 0 ] : op
			);
		}

		async function runPrepareItem() {
			const file = createGifFile();
			const item = {
				id: 'gif-id',
				file,
				additionalData: {},
			};

			let dispatchedOperations: unknown[] | undefined;
			const dispatch = ( action: {
				type?: string;
				operations?: unknown[];
			} ) => {
				if ( action?.type === 'ADD_OPERATIONS' ) {
					dispatchedOperations = action.operations;
				}
			};
			dispatch.cancelItem = vi.fn();
			dispatch.finishOperation = vi.fn();

			const select = {
				getItem: () => item,
				getSettings: () => ( {} ),
			};

			const thunk = prepareItem( 'gif-id' );
			await thunk( { select, dispatch } as unknown as ThunkArgs );

			return { operations: dispatchedOperations!, dispatch, item };
		}

		// jsdom has no WebCodecs, so the tests add and remove its constructors.
		const globals = global as Record< string, unknown >;

		beforeEach( () => {
			globals.ImageDecoder = function () {};
			globals.VideoEncoder = function () {};
			// Default to opaque so the conversion branch is taken; individual
			// tests override this to exercise the transparency skip.
			vi.mocked( vipsHasTransparency ).mockResolvedValue( false );
		} );

		afterEach( () => {
			delete globals.ImageDecoder;
			delete globals.VideoEncoder;
		} );

		it( 'schedules a normal image upload and stashes animatedGifFile', async () => {
			// In the companion-file flow the GIF uploads as an ordinary
			// image attachment (so the editor block stays core/image),
			// and generateThumbnails sideloads the transcoded video.
			// prepareItem itself never enqueues TranscodeGif as the
			// first op — that happens inside the sideload's own
			// operations list.
			const { operations, dispatch, item } = await runPrepareItem();

			expect( flattenOperations( operations ) ).toEqual( [
				OperationType.Upload,
				OperationType.ThumbnailGeneration,
				OperationType.Finalize,
			] );
			expect( flattenOperations( operations ) ).not.toContain(
				OperationType.TranscodeGif
			);
			expect( dispatch.finishOperation ).toHaveBeenCalledWith( 'gif-id', {
				animatedGifFile: item.file,
			} );
		} );

		it( 'does not stash animatedGifFile when WebCodecs is unavailable', async () => {
			delete globals.ImageDecoder;

			const { operations, dispatch } = await runPrepareItem();

			expect( flattenOperations( operations || [] ) ).not.toContain(
				OperationType.TranscodeGif
			);
			expect( dispatch.finishOperation ).not.toHaveBeenCalledWith(
				'gif-id',
				expect.objectContaining( {
					animatedGifFile: expect.anything(),
				} )
			);
		} );

		it( 'does not stash animatedGifFile for a transparent GIF', async () => {
			// A <video> cannot reproduce GIF transparency, so a transparent
			// GIF must stay a GIF.
			vi.mocked( vipsHasTransparency ).mockResolvedValue( true );

			const { dispatch } = await runPrepareItem();

			expect( vipsHasTransparency ).toHaveBeenCalled();
			expect( dispatch.finishOperation ).not.toHaveBeenCalledWith(
				'gif-id',
				expect.objectContaining( {
					animatedGifFile: expect.anything(),
				} )
			);
		} );

		it( 'keeps the GIF when the transparency check throws', async () => {
			vi.mocked( vipsHasTransparency ).mockRejectedValue(
				new Error( 'vips unavailable' )
			);

			const { dispatch } = await runPrepareItem();

			// Errs on the side of caution: no lossy conversion is attempted.
			expect( dispatch.finishOperation ).not.toHaveBeenCalledWith(
				'gif-id',
				expect.objectContaining( {
					animatedGifFile: expect.anything(),
				} )
			);
		} );

		it( 'does not enqueue TranscodeGif for a static (single-frame) GIF', async () => {
			// A static GIF has the "GIF89a" header but only one
			// Graphic Control Extension block (0x00,0x21,0xf9), so
			// isAnimatedGif() returns false.
			const staticGifBytes = new Uint8Array( [
				0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x00, 0x21, 0xf9,
			] );
			const file = new File( [ staticGifBytes ], 'static.gif', {
				type: 'image/gif',
			} );
			const item = {
				id: 'gif-static-id',
				file,
				additionalData: {},
			};

			let dispatchedOperations;
			const dispatch = ( action: {
				type?: string;
				operations?: unknown[];
			} ) => {
				if ( action?.type === 'ADD_OPERATIONS' ) {
					dispatchedOperations = action.operations;
				}
			};
			dispatch.cancelItem = vi.fn();
			dispatch.finishOperation = vi.fn();

			const select = {
				getItem: () => item,
				getSettings: () => ( {} ),
			};

			const thunk = prepareItem( 'gif-static-id' );
			await thunk( { select, dispatch } as unknown as ThunkArgs );

			// Static GIF falls through to the normal image pipeline (no TranscodeGif).
			expect(
				flattenOperations( dispatchedOperations || [] )
			).not.toContain( OperationType.TranscodeGif );
		} );

		it( 'does not enqueue TranscodeGif when gifConvert is false', async () => {
			// An animated GIF (two Graphic Control Extension blocks) with
			// gifConvert:false in settings should skip the transcode path.
			const animatedBytes = new Uint8Array( [
				0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x00, 0x21, 0xf9, 0x00,
				0x21, 0xf9,
			] );
			const file = new File( [ animatedBytes ], 'animated.gif', {
				type: 'image/gif',
			} );
			const item = {
				id: 'gif-optout-id',
				file,
				additionalData: {},
			};

			let dispatchedOperations;
			const dispatch = ( action: {
				type?: string;
				operations?: unknown[];
			} ) => {
				if ( action?.type === 'ADD_OPERATIONS' ) {
					dispatchedOperations = action.operations;
				}
			};
			dispatch.cancelItem = vi.fn();
			dispatch.finishOperation = vi.fn();

			const select = {
				getItem: () => item,
				// gifConvert:false opts out of the animated-GIF conversion path.
				getSettings: () => ( { gifConvert: false } ),
			};

			const thunk = prepareItem( 'gif-optout-id' );
			await thunk( { select, dispatch } as unknown as ThunkArgs );

			// gifConvert:false bypasses the detection branch entirely.
			expect(
				flattenOperations( dispatchedOperations || [] )
			).not.toContain( OperationType.TranscodeGif );
		} );
	} );

	describe( 'prepareItem HEIC sequence', () => {
		/*
		 * A real 120-frame HEIF image sequence. Note the `.heic` name and
		 * `image/heic` type: exported Live Photos routinely look like stills
		 * until the container is sniffed, which is exactly what prepareItem
		 * has to cope with.
		 */
		const sequenceBytes = readFileSync(
			join( import.meta.dirname, '../../test/fixtures/msf1.heic' )
		);

		function createSequenceFile() {
			return new File( [ sequenceBytes ], 'live-photo.heic', {
				type: 'image/heic',
			} );
		}

		const stillJpeg = new File( [ 'still' ], 'live-photo.jpg', {
			type: 'image/jpeg',
		} );

		function flattenOperations( operations?: unknown[] ) {
			return ( operations || [] ).map( ( op ) =>
				Array.isArray( op ) ? op[ 0 ] : op
			);
		}

		async function runPrepareItem( file: File ) {
			const item = { id: 'seq-id', file, additionalData: {} };

			let dispatchedOperations: unknown[] | undefined;
			const dispatch = Object.assign(
				( action: { type?: string; operations?: unknown[] } ) => {
					if ( action?.type === 'ADD_OPERATIONS' ) {
						dispatchedOperations = action.operations;
					}
				},
				{ cancelItem: vi.fn(), finishOperation: vi.fn() }
			);

			const select = {
				getItem: () => item,
				getSettings: () => ( {} ),
			};

			const thunk = prepareItem( 'seq-id' );
			await thunk( { select, dispatch } as unknown as ThunkArgs );

			return { operations: dispatchedOperations, dispatch, item };
		}

		const globals = global as unknown as Record< string, unknown >;

		beforeEach( () => {
			vi.mocked( convertHeicSequenceToStillJpeg ).mockReset();
			vi.mocked( convertHeicSequenceToStillJpeg ).mockResolvedValue(
				stillJpeg
			);
			globals.VideoDecoder = Object.assign( function () {}, {
				isConfigSupported: vi.fn( async () => ( { supported: true } ) ),
			} );
			globals.VideoEncoder = function () {};
		} );

		afterEach( () => {
			delete globals.VideoDecoder;
			delete globals.VideoEncoder;
		} );

		it( 'uploads the still frame as the attachment, through the image pipeline', async () => {
			const { operations, dispatch } =
				await runPrepareItem( createSequenceFile() );

			expect( convertHeicSequenceToStillJpeg ).toHaveBeenCalled();
			expect( flattenOperations( operations ) ).toEqual( [
				OperationType.Upload,
				OperationType.ThumbnailGeneration,
				OperationType.Finalize,
			] );
			expect( dispatch.finishOperation ).toHaveBeenCalledWith(
				'seq-id',
				expect.objectContaining( {
					file: stillJpeg,
					sourceFile: stillJpeg,
				} )
			);
			expect( dispatch.cancelItem ).not.toHaveBeenCalled();
		} );

		it( 'keeps the original sequence for the companion video and the source original', async () => {
			const file = createSequenceFile();
			const { dispatch } = await runPrepareItem( file );

			expect( dispatch.finishOperation ).toHaveBeenCalledWith(
				'seq-id',
				expect.objectContaining( {
					heicSequenceFile: file,
					originalHeicFile: file,
				} )
			);
		} );

		it( 'decodes the still from the sequence it demuxed', async () => {
			await runPrepareItem( createSequenceFile() );

			const [ sequence ] = vi.mocked( convertHeicSequenceToStillJpeg )
				.mock.calls[ 0 ];
			expect( sequence.samples ).toHaveLength( 120 );
			expect( sequence.codedWidth ).toBe( 256 );
		} );

		it( 'uploads the original untouched when WebCodecs is unavailable', async () => {
			delete globals.VideoDecoder;

			const { operations, dispatch } =
				await runPrepareItem( createSequenceFile() );

			// The server collapses the sequence to a still; nothing is
			// cancelled and no client-side decode is attempted.
			expect( convertHeicSequenceToStillJpeg ).not.toHaveBeenCalled();
			expect( flattenOperations( operations ) ).toEqual( [
				OperationType.Upload,
			] );
			expect( dispatch.cancelItem ).not.toHaveBeenCalled();
			expect( dispatch.finishOperation ).toHaveBeenCalledWith(
				'seq-id',
				expect.objectContaining( {
					additionalData: expect.objectContaining( {
						generate_sub_sizes: true,
					} ),
				} )
			);
		} );

		it( 'uploads the original untouched when the platform lacks the HEVC codec', async () => {
			(
				globals.VideoDecoder as { isConfigSupported: unknown }
			 ).isConfigSupported = vi.fn( async () => ( {
				supported: false,
			} ) );

			const { operations, dispatch } =
				await runPrepareItem( createSequenceFile() );

			expect( convertHeicSequenceToStillJpeg ).not.toHaveBeenCalled();
			expect( flattenOperations( operations ) ).toEqual( [
				OperationType.Upload,
			] );
			expect( dispatch.cancelItem ).not.toHaveBeenCalled();
		} );

		it( 'uploads the original untouched when the still decode fails', async () => {
			vi.mocked( convertHeicSequenceToStillJpeg ).mockRejectedValue(
				new Error( 'decoder exploded' )
			);

			const { operations, dispatch } =
				await runPrepareItem( createSequenceFile() );

			// A hard decode failure must not fail the upload: the user still
			// gets the photo the server can make of it.
			expect( dispatch.cancelItem ).not.toHaveBeenCalled();
			expect( flattenOperations( operations ) ).toEqual( [
				OperationType.Upload,
			] );
		} );

		it( 'leaves a still HEIC on the ordinary still path', async () => {
			const still = new File( [ 'not-a-sequence' ], 'photo.heic', {
				type: 'image/heic',
			} );

			await runPrepareItem( still );

			expect( convertHeicSequenceToStillJpeg ).not.toHaveBeenCalled();
			expect( canvasConvertToJpeg ).toHaveBeenCalled();
		} );
	} );

	describe( 'prepareItem HEIC conversion failures', () => {
		async function runPrepareItem() {
			const file = new File( [ 'data' ], 'IMG_1982.heic', {
				type: 'image/heic',
			} );
			const item = { id: 'heic-id', file, additionalData: {} };

			const dispatch = Object.assign( () => {}, {
				cancelItem: vi.fn(),
				finishOperation: vi.fn(),
			} );

			const select = {
				getItem: () => item,
				getSettings: () => ( {} ),
			};

			await prepareItem( 'heic-id' )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			return dispatch;
		}

		it( 'reports a browser with no HEIC decoder as a decode error', async () => {
			vi.mocked( canvasConvertToJpeg ).mockRejectedValue(
				new HeicUnsupportedError( 'No decoder here' )
			);

			const dispatch = await runPrepareItem();

			expect( dispatch.cancelItem ).toHaveBeenCalledWith(
				'heic-id',
				expect.objectContaining( {
					code: ErrorCode.HEIC_DECODE_ERROR,
				} )
			);
		} );

		it( 'reports a failed decode as a processing error, not a missing decoder', async () => {
			// A damaged file, an out-of-memory canvas and a null 2d context
			// all land here. None of them says the browser cannot read HEIC,
			// so none should send the user off to install another one.
			const cause = new Error( 'Corrupt image data' );
			vi.mocked( canvasConvertToJpeg ).mockRejectedValue( cause );

			const dispatch = await runPrepareItem();

			expect( dispatch.cancelItem ).toHaveBeenCalledWith(
				'heic-id',
				expect.objectContaining( {
					code: ErrorCode.IMAGE_TRANSCODING_ERROR,
					cause,
				} )
			);
		} );
	} );

	describe( 'transcodeGifItem', () => {
		const gifFile = new File( [ 'gif' ], 'animation.gif', {
			type: 'image/gif',
		} );

		function buildArgs() {
			const dispatch = Object.assign( vi.fn(), {
				finishOperation: vi.fn(),
				cancelItem: vi.fn(),
				addSideloadItem: vi.fn(),
			} );
			const select = {
				getItem: vi.fn( () => ( {
					id: 'gif-1',
					file: gifFile,
					parentId: 'parent-1',
					additionalData: { post: 42 },
				} ) ),
			};
			return { select, dispatch };
		}

		let consoleDebug: MockInstance< typeof console.debug >;

		beforeEach( () => {
			vi.mocked( convertGifToVideo ).mockReset();
			vi.mocked( createBlobURL ).mockClear();
			consoleDebug = vi
				.spyOn( console, 'debug' )
				.mockImplementation( () => {} );
		} );

		afterEach( () => {
			consoleDebug.mockRestore();
		} );

		it( 'hands the transcoded video to the next Upload via finishOperation', async () => {
			const videoFile = new File( [ 'mp4' ], 'animation.mp4', {
				type: 'video/mp4',
			} );
			vi.mocked( convertGifToVideo ).mockResolvedValue( videoFile );
			const { select, dispatch } = buildArgs();

			await transcodeGifItem( 'gif-1', { outputFormat: 'mp4' } )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			expect( convertGifToVideo ).toHaveBeenCalledWith(
				'gif-1',
				gifFile,
				'video/mp4',
				{ timeout: undefined, maxTotalPixels: undefined }
			);
			// Sideload context: no CacheBlobUrl, no attachment URL update -
			// the parent GIF attachment already owns the block's URL.
			expect( createBlobURL ).not.toHaveBeenCalled();
			expect( dispatch ).not.toHaveBeenCalledWith(
				expect.objectContaining( { type: Type.CacheBlobUrl } )
			);
			expect( dispatch.finishOperation ).toHaveBeenCalledWith( 'gif-1', {
				file: videoFile,
			} );
			expect( dispatch.cancelItem ).not.toHaveBeenCalled();
		} );

		it( 'sideloads the first-frame poster as a sibling once the video succeeds', async () => {
			vi.mocked( convertGifToVideo ).mockResolvedValue(
				new File( [ 'mp4' ], 'animation.mp4', { type: 'video/mp4' } )
			);
			const { select, dispatch } = buildArgs();

			await transcodeGifItem( 'gif-1', { outputFormat: 'mp4' } )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			expect( dispatch.addSideloadItem ).toHaveBeenCalledTimes( 1 );
			const poster = dispatch.addSideloadItem.mock.calls[ 0 ][ 0 ];
			/*
			 * Built from the original GIF (captured before finishOperation
			 * swaps in the video) and parented to the GIF attachment.
			 */
			expect( poster.file ).toBe( gifFile );
			expect( poster.parentId ).toBe( 'parent-1' );
			expect( poster.additionalData ).toEqual(
				expect.objectContaining( {
					post: 42,
					image_size: 'animated_video_poster',
					convert_format: false,
				} )
			);
			expect( poster.operations[ 0 ][ 0 ] ).toBe(
				OperationType.TranscodeImage
			);
			expect( poster.operations[ 0 ][ 1 ] ).toEqual(
				expect.objectContaining( { outputFormat: 'jpeg' } )
			);
			expect( poster.operations[ 1 ] ).toBe( OperationType.Upload );
		} );

		it( 'defaults to mp4 when no output format is given', async () => {
			vi.mocked( convertGifToVideo ).mockResolvedValue(
				new File( [ 'mp4' ], 'animation.mp4', { type: 'video/mp4' } )
			);
			const { select, dispatch } = buildArgs();

			await transcodeGifItem( 'gif-1' )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			expect( convertGifToVideo ).toHaveBeenCalledWith(
				'gif-1',
				gifFile,
				'video/mp4',
				{ timeout: undefined, maxTotalPixels: undefined }
			);
		} );

		it( 'passes timeout and maxTotalPixels operation args through', async () => {
			vi.mocked( convertGifToVideo ).mockResolvedValue(
				new File( [ 'webm' ], 'animation.webm', {
					type: 'video/webm',
				} )
			);
			const { select, dispatch } = buildArgs();

			await transcodeGifItem( 'gif-1', {
				outputFormat: 'webm',
				timeout: 5000,
				maxTotalPixels: 1_000_000,
			} )( { select, dispatch } as unknown as ThunkArgs );

			expect( convertGifToVideo ).toHaveBeenCalledWith(
				'gif-1',
				gifFile,
				'video/webm',
				{ timeout: 5000, maxTotalPixels: 1_000_000 }
			);
		} );

		it( 'silently cancels the sideload on an Unsupported error', async () => {
			// The parent GIF attachment is already uploaded; falling back
			// to "upload the original GIF" here would write a meaningless
			// animated_video meta entry pointing at the GIF itself. Just
			// cancel the sideload — silently — and let the GIF stand alone.
			vi.mocked( convertGifToVideo ).mockRejectedValue(
				new Error( 'Unsupported: WebCodecs unavailable' )
			);
			const { select, dispatch } = buildArgs();

			await transcodeGifItem( 'gif-1' )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			expect( dispatch.finishOperation ).not.toHaveBeenCalled();
			expect( dispatch.cancelItem ).toHaveBeenCalledTimes( 1 );
			const [ cancelledId, , silent ] =
				dispatch.cancelItem.mock.calls[ 0 ];
			expect( cancelledId ).toBe( 'gif-1' );
			expect( silent ).toBe( true );
			expect( console ).not.toHaveErrored();
			// No video means no poster: the sideload is never queued.
			expect( dispatch.addSideloadItem ).not.toHaveBeenCalled();
		} );

		it( 'logs a SCRIPT_DEBUG diagnostic and silently cancels when the GIF exceeds the conversion size limit', async () => {
			// An over-budget GIF is a graceful skip like any Unsupported
			// outcome, but the skip is logged (under SCRIPT_DEBUG, true in
			// this test env) so developers testing large GIFs understand
			// why no companion video was produced.
			vi.mocked( convertGifToVideo ).mockRejectedValue(
				new Error(
					'Unsupported: exceeds maximum conversion size (GIF is 5000x5000 x 100 frames = 2500000000 pixels; limit is 300000000)'
				)
			);
			const { select, dispatch } = buildArgs();

			await transcodeGifItem( 'gif-1' )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			expect( dispatch.finishOperation ).not.toHaveBeenCalled();
			expect( dispatch.cancelItem ).toHaveBeenCalledTimes( 1 );
			const [ cancelledId, , silent ] =
				dispatch.cancelItem.mock.calls[ 0 ];
			expect( cancelledId ).toBe( 'gif-1' );
			expect( silent ).toBe( true );
			expect( consoleDebug ).toHaveBeenCalledWith(
				expect.stringContaining( 'exceeds maximum conversion size' )
			);
			expect( console ).not.toHaveErrored();
			expect( dispatch.addSideloadItem ).not.toHaveBeenCalled();
		} );

		it( 'logs a SCRIPT_DEBUG diagnostic and silently cancels when the conversion times out', async () => {
			// The conversion was abandoned after the timeout; the GIF
			// attachment stands alone. No user-facing error, but the
			// timeout is logged (under SCRIPT_DEBUG) for debuggability.
			vi.mocked( convertGifToVideo ).mockRejectedValue(
				new Error( 'Video conversion timed out after 30000ms' )
			);
			const { select, dispatch } = buildArgs();

			await transcodeGifItem( 'gif-1' )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			expect( dispatch.finishOperation ).not.toHaveBeenCalled();
			expect( dispatch.cancelItem ).toHaveBeenCalledTimes( 1 );
			const [ cancelledId, error, silent ] =
				dispatch.cancelItem.mock.calls[ 0 ];
			expect( cancelledId ).toBe( 'gif-1' );
			expect( error.message ).toMatch( /timed out/i );
			expect( silent ).toBe( true );
			expect( consoleDebug ).toHaveBeenCalledWith(
				expect.stringContaining( 'timed out' )
			);
			expect( console ).not.toHaveErrored();
			expect( dispatch.addSideloadItem ).not.toHaveBeenCalled();
		} );

		it( 'silently cancels the sideload on a hard transcoding failure', async () => {
			// A real engine failure is also not user-actionable on what the
			// user thinks of as an image upload: log the cause, cancel
			// the sideload silently, leave the GIF attachment untouched.
			const cause = new Error( 'Encoder produced empty output' );
			vi.mocked( convertGifToVideo ).mockRejectedValue( cause );
			const { select, dispatch } = buildArgs();

			await transcodeGifItem( 'gif-1' )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			expect( dispatch.finishOperation ).not.toHaveBeenCalled();
			expect( dispatch.cancelItem ).toHaveBeenCalledTimes( 1 );
			const [ cancelledId, error, silent ] =
				dispatch.cancelItem.mock.calls[ 0 ];
			expect( cancelledId ).toBe( 'gif-1' );
			expect( error.code ).toBe( 'GIF_TRANSCODING_ERROR' );
			expect( error.cause ).toBe( cause );
			expect( silent ).toBe( true );
			expect( console ).toHaveErroredWith(
				'[video-conversion] GIF to video conversion failed:',
				cause
			);
			// No video means no poster: the sideload is never queued.
			expect( dispatch.addSideloadItem ).not.toHaveBeenCalled();
		} );

		it( 'does nothing when the item is not in the queue', async () => {
			const { dispatch } = buildArgs();
			const select = { getItem: vi.fn( () => undefined ) };

			await transcodeGifItem( 'missing' )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			expect( convertGifToVideo ).not.toHaveBeenCalled();
			expect( dispatch.finishOperation ).not.toHaveBeenCalled();
			expect( dispatch.cancelItem ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'generateThumbnails (animated GIF video sideload)', () => {
		function runGenerate( {
			item,
			settings,
		}: {
			item: { id: string };
			settings: object;
		} ) {
			const dispatchFn = vi.fn() as Mock & {
				finishOperation: Mock;
				addSideloadItem: Mock;
			};
			dispatchFn.finishOperation = vi.fn();
			dispatchFn.addSideloadItem = vi.fn();
			const select = {
				getItem: () => item,
				getSettings: () => settings,
			};
			const thunk = generateThumbnails( item.id );
			return thunk( {
				select,
				dispatch: dispatchFn,
			} as unknown as ThunkArgs ).then( () => dispatchFn );
		}

		function makeGif( name = 'animated.gif' ) {
			return new File(
				[ new Uint8Array( [ 0x47, 0x49, 0x46, 0x38 ] ) ],
				name,
				{ type: 'image/gif' }
			);
		}

		it( 'sideloads the converted video as an animated_video companion', async () => {
			const gif = makeGif();
			const item = {
				id: 'g',
				sourceFile: gif,
				file: gif,
				animatedGifFile: gif,
				attachment: { id: 42 },
			};

			const dispatchFn = await runGenerate( {
				item,
				settings: { videoOutputFormat: 'video/mp4' },
			} );

			/*
			 * Only the video is sideloaded here; the poster is queued later by
			 * the TranscodeGif operation once the conversion succeeds.
			 */
			expect( dispatchFn.addSideloadItem ).toHaveBeenCalledTimes( 1 );
			const sideload = dispatchFn.addSideloadItem.mock.calls[ 0 ][ 0 ];
			expect( sideload.file ).toBe( gif );
			expect( sideload.parentId ).toBe( 'g' );
			expect( sideload.additionalData ).toEqual(
				expect.objectContaining( {
					post: 42,
					image_size: 'animated_video',
					convert_format: false,
				} )
			);
			expect( sideload.operations ).toEqual( [
				[ OperationType.TranscodeGif, { outputFormat: 'mp4' } ],
				OperationType.Upload,
			] );
		} );

		it( 'uses webm when videoOutputFormat is video/webm', async () => {
			const gif = makeGif();
			const item = {
				id: 'g2',
				sourceFile: gif,
				file: gif,
				animatedGifFile: gif,
				attachment: { id: 7 },
			};

			const dispatchFn = await runGenerate( {
				item,
				settings: { videoOutputFormat: 'video/webm' },
			} );

			const sideload = dispatchFn.addSideloadItem.mock.calls[ 0 ][ 0 ];
			expect( sideload.operations[ 0 ] ).toEqual( [
				OperationType.TranscodeGif,
				{ outputFormat: 'webm' },
			] );
		} );

		it( 'does not sideload a video for non-GIF uploads', async () => {
			const jpeg = new File( [ 'x' ], 'photo.jpg', {
				type: 'image/jpeg',
			} );
			const item = {
				id: 'g3',
				sourceFile: jpeg,
				file: jpeg,
				attachment: { id: 9 },
			};

			const dispatchFn = await runGenerate( { item, settings: {} } );

			expect( dispatchFn.addSideloadItem ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'generateThumbnails (HEIC sequence video sideload)', () => {
		function runGenerate( {
			item,
			settings,
		}: {
			item: { id: string };
			settings: object;
		} ) {
			const dispatchFn = vi.fn() as Mock & {
				finishOperation: Mock;
				addSideloadItem: Mock;
			};
			dispatchFn.finishOperation = vi.fn();
			dispatchFn.addSideloadItem = vi.fn();
			const select = {
				getItem: () => item,
				getSettings: () => settings,
			};
			const thunk = generateThumbnails( item.id );
			return thunk( {
				select,
				dispatch: dispatchFn,
			} as unknown as ThunkArgs ).then( () => dispatchFn );
		}

		type Sideload = {
			file: File;
			parentId: string;
			operations: unknown[];
			additionalData: Record< string, unknown >;
		};

		const sequence = new File( [ 'seq' ], 'live-photo.heic', {
			type: 'image/heic',
		} );
		const still = new File( [ 'still' ], 'live-photo.jpg', {
			type: 'image/jpeg',
		} );

		function makeItem( id: string, extra = {} ) {
			return {
				id,
				sourceFile: still,
				file: still,
				heicSequenceFile: sequence,
				attachment: { id: 42 },
				...extra,
			};
		}

		it( 'sideloads the converted video as an animated_video companion', async () => {
			const dispatchFn = await runGenerate( {
				item: makeItem( 's1' ),
				settings: { videoOutputFormat: 'video/mp4' },
			} );

			const sideloads = dispatchFn.addSideloadItem.mock.calls.map(
				( call ) => call[ 0 ] as Sideload
			);
			const video = sideloads.find(
				( s: Sideload ) =>
					s.additionalData.image_size === 'animated_video'
			);

			expect( video?.file ).toBe( sequence );
			expect( video?.parentId ).toBe( 's1' );
			expect( video?.additionalData ).toEqual(
				expect.objectContaining( {
					post: 42,
					image_size: 'animated_video',
					convert_format: false,
				} )
			);
			expect( video?.operations ).toEqual( [
				[
					OperationType.TranscodeHeicSequence,
					{ outputFormat: 'mp4' },
				],
				OperationType.Upload,
			] );
		} );

		it( 'needs no poster companion: the uploaded still is the first frame', async () => {
			const dispatchFn = await runGenerate( {
				item: makeItem( 's2' ),
				settings: {},
			} );

			const sizes = dispatchFn.addSideloadItem.mock.calls.map(
				( call ) => ( call[ 0 ] as Sideload ).additionalData.image_size
			);
			expect( sizes ).not.toContain( 'animated_video_poster' );
		} );

		it( 'uses webm when videoOutputFormat is video/webm', async () => {
			const dispatchFn = await runGenerate( {
				item: makeItem( 's3' ),
				settings: { videoOutputFormat: 'video/webm' },
			} );

			const video = dispatchFn.addSideloadItem.mock.calls
				.map( ( call ) => call[ 0 ] as Sideload )
				.find(
					( s: Sideload ) =>
						s.additionalData.image_size === 'animated_video'
				);
			expect( video?.operations[ 0 ] ).toEqual( [
				OperationType.TranscodeHeicSequence,
				{ outputFormat: 'webm' },
			] );
		} );
	} );

	describe( 'transcodeHeicSequenceItem', () => {
		const sequenceFile = new File( [ 'seq' ], 'live-photo.heic', {
			type: 'image/heic',
		} );

		function buildArgs() {
			const dispatch = Object.assign( vi.fn(), {
				finishOperation: vi.fn(),
				cancelItem: vi.fn(),
				addSideloadItem: vi.fn(),
			} );
			const select = {
				getItem: vi.fn( () => ( {
					id: 'seq-1',
					file: sequenceFile,
					parentId: 'parent-1',
					additionalData: { post: 42 },
				} ) ),
			};
			return { dispatch, select };
		}

		beforeEach( () => {
			vi.clearAllMocks();
		} );

		it( 'hands the converted video to the next upload operation', async () => {
			const video = new File( [ 'mp4' ], 'live-photo.mp4', {
				type: 'video/mp4',
			} );
			vi.mocked( convertHeicSequenceToVideo ).mockResolvedValue( video );

			const { dispatch, select } = buildArgs();
			await transcodeHeicSequenceItem( 'seq-1', {
				outputFormat: 'mp4',
			} )( { select, dispatch } as unknown as ThunkArgs );

			expect( convertHeicSequenceToVideo ).toHaveBeenCalledWith(
				'seq-1',
				sequenceFile,
				'video/mp4',
				expect.any( Object )
			);
			expect( dispatch.finishOperation ).toHaveBeenCalledWith( 'seq-1', {
				file: video,
			} );
			expect( dispatch.cancelItem ).not.toHaveBeenCalled();
		} );

		it( 'silently drops the companion when conversion is unsupported', async () => {
			vi.mocked( convertHeicSequenceToVideo ).mockRejectedValue(
				new Error( 'Unsupported: HEVC decoder not supported' )
			);

			const { dispatch, select } = buildArgs();
			await transcodeHeicSequenceItem( 'seq-1' )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			// Silent: the still attachment stands alone, and the user sees no
			// error on what they uploaded as a photo.
			expect( dispatch.cancelItem ).toHaveBeenCalledWith(
				'seq-1',
				expect.any( Error ),
				true
			);
			expect( dispatch.finishOperation ).not.toHaveBeenCalled();
		} );

		it( 'silently drops the companion when the sequence is over budget', async () => {
			vi.mocked( convertHeicSequenceToVideo ).mockRejectedValue(
				new Error(
					'Unsupported: exceeds maximum conversion size (sequence is 4000x3000 x 120 frames = 1440000000 pixels; limit is 300000000)'
				)
			);

			const { dispatch, select } = buildArgs();
			await transcodeHeicSequenceItem( 'seq-1' )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			expect( dispatch.cancelItem ).toHaveBeenCalledWith(
				'seq-1',
				expect.any( Error ),
				true
			);
		} );

		it( 'silently drops the companion when conversion times out', async () => {
			vi.mocked( convertHeicSequenceToVideo ).mockRejectedValue(
				new Error( 'Video conversion timed out after 30000ms' )
			);

			const { dispatch, select } = buildArgs();
			await transcodeHeicSequenceItem( 'seq-1' )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			expect( dispatch.cancelItem ).toHaveBeenCalledWith(
				'seq-1',
				expect.any( Error ),
				true
			);
		} );

		it( 'silently drops the companion on a hard engine failure', async () => {
			// eslint-disable-next-line no-console
			console.error = vi.fn();
			vi.mocked( convertHeicSequenceToVideo ).mockRejectedValue(
				new Error( 'encoder exploded' )
			);

			const { dispatch, select } = buildArgs();
			await transcodeHeicSequenceItem( 'seq-1' )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			expect( dispatch.cancelItem ).toHaveBeenCalledWith(
				'seq-1',
				expect.objectContaining( {
					code: ErrorCode.MEDIA_TRANSCODING_ERROR,
				} ),
				true
			);
		} );
	} );

	describe( 'detectUltraHdr', () => {
		const makeItem = () => ( {
			file: new File( [ 'fake' ], 'photo.jpg', {
				type: 'image/jpeg',
			} ),
			attachment: { meta: {} },
		} );

		beforeEach( () => {
			vi.clearAllMocks();
		} );

		it( 'probes the file and finishes the operation when UltraHDR', async () => {
			vi.mocked( vipsGetUltraHdrInfo ).mockResolvedValue( {
				width: 1024,
				height: 768,
				hdrCapacity: 3,
			} );
			const finishOperation = vi.fn();
			const item = makeItem();
			const select = { getItem: () => item };
			const dispatch = { finishOperation };

			const thunk = detectUltraHdr( 'test-id' );
			await thunk( { select, dispatch } as unknown as ThunkArgs );

			// The thunk only probes and tracks the item (tracking is verified
			// via the generateThumbnails routing tests); the upload itself is
			// untouched, so it finishes with no attachment updates.
			expect( vipsGetUltraHdrInfo ).toHaveBeenCalledTimes( 1 );
			expect( finishOperation ).toHaveBeenCalledWith( 'test-id', {} );
		} );

		it( 'finishes cleanly when buffer is not UltraHDR', async () => {
			vi.mocked( vipsGetUltraHdrInfo ).mockResolvedValue( null );
			const finishOperation = vi.fn();
			const select = { getItem: () => makeItem() };
			const dispatch = { finishOperation };

			const thunk = detectUltraHdr( 'test-id' );
			await thunk( { select, dispatch } as unknown as ThunkArgs );

			expect( finishOperation ).toHaveBeenCalledWith( 'test-id', {} );
		} );

		it( 'falls through gracefully when probe throws', async () => {
			vi.mocked( vipsGetUltraHdrInfo ).mockRejectedValue(
				new Error( 'wasm module unavailable' )
			);
			const finishOperation = vi.fn();
			const select = { getItem: () => makeItem() };
			const dispatch = { finishOperation };

			const thunk = detectUltraHdr( 'test-id' );
			await thunk( { select, dispatch } as unknown as ThunkArgs );

			// Probe failure must not cancel the upload — pass-through finish.
			expect( finishOperation ).toHaveBeenCalledWith( 'test-id', {} );
		} );

		it( 'returns early when item is not found', async () => {
			const finishOperation = vi.fn();
			const select = { getItem: () => undefined };
			const dispatch = { finishOperation };

			const thunk = detectUltraHdr( 'missing' );
			await thunk( { select, dispatch } as unknown as ThunkArgs );

			expect( vipsGetUltraHdrInfo ).not.toHaveBeenCalled();
			expect( finishOperation ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'generateThumbnails UltraHDR gain-map routing', () => {
		const ULTRAHDR_INFO = { width: 1024, height: 768, hdrCapacity: 3 };

		// Two sizes with distinct dimensions/crop so they form two separate
		// groups: a hard-cropped square thumbnail and a proportional medium
		// downscale. Together they exercise both resize paths.
		const ALL_IMAGE_SIZES = {
			thumbnail: { width: 150, height: 150, crop: true },
			medium: { width: 300, height: 0, crop: false },
		};

		const makeThumbnailItem = ( attachmentOverrides = {} ) => ( {
			id: 'uhdr-parent',
			file: new File( [ 'fake' ], 'photo.jpg', { type: 'image/jpeg' } ),
			sourceFile: new File( [ 'fake' ], 'photo.jpg', {
				type: 'image/jpeg',
			} ),
			attachment: {
				id: 42,
				filename: 'photo.jpg',
				missing_image_sizes: [ 'thumbnail', 'medium' ],
				exif_orientation: 1,
				...attachmentOverrides,
			},
		} );

		const makeHarness = (
			item: ReturnType< typeof makeThumbnailItem >,
			settings = {}
		) => {
			const addSideloadItem = vi.fn();
			const finishOperation = vi.fn();
			const dispatch = {
				addSideloadItem,
				finishOperation,
				addItem: vi.fn(),
			};
			const select = {
				getItem: () => item,
				getSettings: () => ( {
					allImageSizes: ALL_IMAGE_SIZES,
					...settings,
				} ),
			};
			return { select, dispatch, addSideloadItem };
		};

		// Normalizes an operations list to the bare operation types, whether
		// an entry is a plain type or a [ type, args ] tuple.
		const operationTypes = ( sideloadArgs: { operations: unknown[] } ) =>
			sideloadArgs.operations.map( ( op ) =>
				Array.isArray( op ) ? op[ 0 ] : op
			);

		// Marks an item as UltraHDR by running the real detectUltraHdr thunk,
		// which is what populates the module-level tracking set that
		// generateThumbnails reads.
		const markUltraHdr = async (
			item: ReturnType< typeof makeThumbnailItem >
		) => {
			vi.mocked( vipsGetUltraHdrInfo ).mockResolvedValue( ULTRAHDR_INFO );
			await detectUltraHdr( item.id )( {
				select: { getItem: () => item },
				dispatch: { finishOperation: vi.fn() },
			} as unknown as ThunkArgs );
		};

		// removeItem owns teardown of the tracking set, so use it to reset
		// state between tests (and to exercise the cleanup path itself).
		const clearTracking = async ( id: string ) => {
			await removeItem( id )( {
				select: { getItem: () => ( {} ), getAllItems: () => [] },
				dispatch: vi.fn(),
			} as unknown as ThunkArgs );
		};

		beforeEach( () => {
			vi.clearAllMocks();
		} );

		afterEach( async () => {
			await clearTracking( 'uhdr-parent' );
		} );

		it( 'routes every sub-size through resize without transcoding, preserving the gain map', async () => {
			const item = makeThumbnailItem( {
				image_output_format: 'image/webp',
			} );
			await markUltraHdr( item );

			const { select, dispatch, addSideloadItem } = makeHarness( item );
			await generateThumbnails( item.id )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			// Both the cropped thumbnail and the proportional medium size
			// were dispatched as sideloads.
			const sizes = addSideloadItem.mock.calls.map(
				( [ args ] ) => args.additionalData.image_size
			);
			expect( sizes ).toEqual(
				expect.arrayContaining( [ 'thumbnail', 'medium' ] )
			);

			// Crucially, none of the sub-size operations transcode the image,
			// which would strip the ISO 21496-1 gain map. Each one resizes
			// (gain-map-aware) and uploads.
			for ( const [ args ] of addSideloadItem.mock.calls ) {
				const types = operationTypes( args );
				expect( types ).toContain( OperationType.ResizeCrop );
				expect( types ).toContain( OperationType.Upload );
				expect( types ).not.toContain( OperationType.TranscodeImage );
			}
		} );

		it( 'keeps the over-threshold -scaled full-size copy as UltraHDR (no transcode)', async () => {
			const originalCreateImageBitmap = global.createImageBitmap;
			global.createImageBitmap = vi.fn( async () => ( {
				width: 5000,
				height: 4000,
				close: vi.fn(),
			} ) );

			try {
				const item = makeThumbnailItem( {
					image_output_format: 'image/webp',
				} );
				await markUltraHdr( item );

				const { select, dispatch, addSideloadItem } = makeHarness(
					item,
					{ bigImageSizeThreshold: 2560 }
				);
				await generateThumbnails( item.id )( {
					select,
					dispatch,
				} as unknown as ThunkArgs );

				const scaledCall = addSideloadItem.mock.calls.find(
					( [ args ] ) => args.additionalData.image_size === 'scaled'
				);
				expect( scaledCall ).toBeDefined();

				const types = operationTypes( scaledCall![ 0 ] );
				expect( types ).toContain( OperationType.ResizeCrop );
				expect( types ).not.toContain( OperationType.TranscodeImage );
			} finally {
				global.createImageBitmap = originalCreateImageBitmap;
			}
		} );

		it( 'transcodes sub-sizes for non-UltraHDR sources', async () => {
			// This item is never marked UltraHDR, so the gain-map guard does
			// not apply and the configured format conversion runs as usual.
			const item = makeThumbnailItem( {
				image_output_format: 'image/webp',
			} );

			const { select, dispatch, addSideloadItem } = makeHarness( item );
			await generateThumbnails( item.id )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			const anyTranscode = addSideloadItem.mock.calls.some(
				( [ args ] ) =>
					operationTypes( args ).includes(
						OperationType.TranscodeImage
					)
			);
			expect( anyTranscode ).toBe( true );
		} );

		it( 'clears UltraHDR tracking on removeItem so later processing transcodes normally', async () => {
			const item = makeThumbnailItem( {
				image_output_format: 'image/webp',
			} );
			await markUltraHdr( item );
			// Both success and cancellation route through removeItem.
			await clearTracking( item.id );

			const { select, dispatch, addSideloadItem } = makeHarness( item );
			await generateThumbnails( item.id )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			// With tracking cleared the source is treated as a normal JPEG,
			// re-enabling transcoding — proving the set was emptied.
			const anyTranscode = addSideloadItem.mock.calls.some(
				( [ args ] ) =>
					operationTypes( args ).includes(
						OperationType.TranscodeImage
					)
			);
			expect( anyTranscode ).toBe( true );
		} );
	} );

	describe( 'generateThumbnails EXIF orientation', () => {
		// `image_size: 'original'` is only sideloaded when the source is
		// actually rotated, so its presence is a reliable proxy for
		// "rotation happened".
		const makeItem = ( attachmentOverrides = {}, itemOverrides = {} ) => ( {
			id: 'orient-parent',
			file: new File( [ 'fake' ], 'photo.jpg', { type: 'image/jpeg' } ),
			sourceFile: new File( [ 'fake' ], 'photo.jpg', {
				type: 'image/jpeg',
			} ),
			attachment: {
				id: 7,
				filename: 'photo.jpg',
				missing_image_sizes: [],
				exif_orientation: 1,
				...attachmentOverrides,
			},
			...itemOverrides,
		} );

		const makeHarness = (
			item: ReturnType< typeof makeItem >,
			settings: Record< string, any > = {}
		) => {
			const addSideloadItem = vi.fn();
			const dispatch = {
				addSideloadItem,
				finishOperation: vi.fn(),
				addItem: vi.fn(),
			};
			const select = {
				getItem: () => item,
				getSettings: () => ( {
					allImageSizes: {
						thumbnail: { width: 150, height: 150, crop: true },
					},
					...settings,
				} ),
			};
			return { select, dispatch, addSideloadItem };
		};

		const sideloadedSize = ( addSideloadItem: Mock, size: string ) =>
			addSideloadItem.mock.calls.find(
				( [ args ] ) => args.additionalData.image_size === size
			);

		beforeEach( () => {
			vi.clearAllMocks();
			vi.mocked( vipsRotateImage ).mockResolvedValue(
				new File( [ 'rotated' ], 'photo-rotated.jpg', {
					type: 'image/jpeg',
				} )
			);
		} );

		it( 'rotates the original using the server-reported EXIF orientation', async () => {
			const item = makeItem( { exif_orientation: 6 } );
			const { select, dispatch, addSideloadItem } = makeHarness( item );

			await generateThumbnails( item.id )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			expect( vipsRotateImage ).toHaveBeenCalledWith(
				item.id,
				item.sourceFile,
				6,
				undefined
			);
			expect(
				sideloadedSize( addSideloadItem, 'original' )
			).toBeDefined();
		} );

		it( 'does not rotate when the server reports an upright orientation', async () => {
			const item = makeItem( { exif_orientation: 1 } );
			const { select, dispatch, addSideloadItem } = makeHarness( item );

			await generateThumbnails( item.id )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			expect( vipsRotateImage ).not.toHaveBeenCalled();
			expect(
				sideloadedSize( addSideloadItem, 'original' )
			).toBeUndefined();
		} );

		it( 'skips the rotated-original sideload for already-scaled images', async () => {
			// Images over the big-image threshold were already rotated by
			// vips while scaling, so no separate rotated original is stored,
			// matching WordPress core.
			const originalCreateImageBitmap = global.createImageBitmap;
			global.createImageBitmap = vi.fn( async () => ( {
				width: 4000,
				height: 3000,
				close: vi.fn(),
			} ) );

			try {
				const item = makeItem( {
					exif_orientation: 6,
					missing_image_sizes: [ 'thumbnail' ],
				} );
				const { select, dispatch, addSideloadItem } = makeHarness(
					item,
					{ bigImageSizeThreshold: 2560 }
				);

				await generateThumbnails( item.id )( {
					select,
					dispatch,
				} as unknown as ThunkArgs );

				expect( vipsRotateImage ).not.toHaveBeenCalled();
				expect(
					sideloadedSize( addSideloadItem, 'original' )
				).toBeUndefined();
				expect(
					sideloadedSize( addSideloadItem, 'scaled' )
				).toBeDefined();
			} finally {
				global.createImageBitmap = originalCreateImageBitmap;
			}
		} );

		it( 'rotates and sideloads the original for oversized images when missing_image_sizes is empty', async () => {
			// When no intermediate sizes are missing, the scaled sideload
			// block does not run, so the rotated original must still be
			// sideloaded rather than leaving the image unrotated.
			const originalCreateImageBitmap = global.createImageBitmap;
			global.createImageBitmap = vi.fn( async () => ( {
				width: 4000,
				height: 3000,
				close: vi.fn(),
			} ) );

			try {
				const item = makeItem( {
					exif_orientation: 6,
					missing_image_sizes: [],
				} );
				const { select, dispatch, addSideloadItem } = makeHarness(
					item,
					{ bigImageSizeThreshold: 2560 }
				);

				await generateThumbnails( item.id )( {
					select,
					dispatch,
				} as unknown as ThunkArgs );

				expect( vipsRotateImage ).toHaveBeenCalledWith(
					item.id,
					item.sourceFile,
					6,
					undefined
				);
				expect(
					sideloadedSize( addSideloadItem, 'original' )
				).toBeDefined();
				expect(
					sideloadedSize( addSideloadItem, 'scaled' )
				).toBeUndefined();
			} finally {
				global.createImageBitmap = originalCreateImageBitmap;
			}
		} );

		it( 'rotates AVIF sub-sizes from the client-parsed EXIF orientation', async () => {
			// A real AVIF whose 90° CW rotation lives in an EXIF tag only (no
			// native irot transform), so the server reports orientation 1 and
			// the client parse is the source of truth.
			const buffer = readFileSync(
				join(
					import.meta.dirname,
					'../../test/fixtures/exif-rotated-90cw.avif'
				)
			);
			const rotatedFile = new File( [ 'rotated' ], 'photo-rotated.avif', {
				type: 'image/avif',
			} );
			vi.mocked( vipsRotateImage ).mockResolvedValue( rotatedFile );

			const item = makeItem(
				{
					exif_orientation: 1,
					filename: 'photo.avif',
					missing_image_sizes: [ 'thumbnail' ],
				},
				{
					file: new File( [ buffer ], 'photo.avif', {
						type: 'image/avif',
					} ),
					sourceFile: new File( [ buffer ], 'photo.avif', {
						type: 'image/avif',
					} ),
				}
			);
			const { select, dispatch, addSideloadItem } = makeHarness( item );

			await generateThumbnails( item.id )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			expect( vipsRotateImage ).toHaveBeenCalledWith(
				item.id,
				item.sourceFile,
				6,
				undefined
			);
			expect(
				sideloadedSize( addSideloadItem, 'original' )
			).toBeDefined();

			// The thumbnail must be generated from the rotated source, not
			// the original file, because libvips will not auto-rotate the
			// EXIF-only orientation while resizing.
			const thumbnailCall = sideloadedSize(
				addSideloadItem,
				'thumbnail'
			);
			expect( thumbnailCall ).toBeDefined();
			expect( thumbnailCall![ 0 ].file.name ).toBe( 'photo.avif' );
			expect( await thumbnailCall![ 0 ].file.text() ).toBe( 'rotated' );
		} );

		it( 'continues thumbnail generation when rotation fails', async () => {
			vi.mocked( vipsRotateImage ).mockRejectedValue(
				new Error( 'decode failed' )
			);

			const item = makeItem( {
				exif_orientation: 6,
				missing_image_sizes: [ 'thumbnail' ],
			} );
			const { select, dispatch, addSideloadItem } = makeHarness( item );

			await generateThumbnails( item.id )( {
				select,
				dispatch,
			} as unknown as ThunkArgs );

			expect( console ).toHaveWarnedWith(
				'Failed to rotate image, continuing with thumbnails'
			);
			expect(
				sideloadedSize( addSideloadItem, 'original' )
			).toBeUndefined();
			expect(
				sideloadedSize( addSideloadItem, 'thumbnail' )
			).toBeDefined();
		} );
	} );

	describe( 'uploadItem', () => {
		it( 'flags the transport call so consumers skip their own lifecycle handling', async () => {
			// The queue already counts its items for progress UI; the
			// `mediaUpload` callback it delegates the server upload to must
			// not count the same file again (see gutenberg#80369).
			const mediaUpload = vi.fn();
			const file = new File( [ 'content' ], 'photo.jpg', {
				type: 'image/jpeg',
			} );
			const item = { id: 'item-1', file, additionalData: {} };

			const dispatch = vi.fn() as Mock & {
				finishOperation: Mock;
				cancelItem: Mock;
			};
			dispatch.finishOperation = vi.fn();
			dispatch.cancelItem = vi.fn();

			await uploadItem( 'item-1' )( {
				select: {
					getItem: () => item,
					getSettings: () => ( { mediaUpload } ),
				},
				dispatch,
			} as unknown as ThunkArgs );

			expect( mediaUpload ).toHaveBeenCalledWith(
				expect.objectContaining( {
					filesList: [ file ],
					isTransportOnly: true,
				} )
			);
		} );

		it.each( [
			[ 'warns', 'keeps the HEIC file', 'live-photo.heic', true ],
			[ 'does not warn', 'converts it', 'live-photo.jpg', false ],
		] )(
			'%s when the server %s',
			async ( _outcome, _cause, uploadedName, isWarned ) => {
				const attachment = {
					id: 1,
					url: `https://example.com/${ uploadedName }`,
				};
				const file = new File( [ 'content' ], 'live-photo.heic', {
					type: 'image/heic',
				} );
				const mediaUpload = vi.fn( ( { onSuccess } ) =>
					onSuccess( [ attachment ] )
				);
				const dispatch = Object.assign( vi.fn(), {
					finishOperation: vi.fn(),
					cancelItem: vi.fn(),
				} );

				await uploadItem( 'item-1' )( {
					select: {
						getItem: () => ( {
							id: 'item-1',
							file,
							sourceFile: file,
						} ),
						getSettings: () => ( { mediaUpload } ),
					},
					dispatch,
				} as unknown as ThunkArgs );

				expect( dispatch.mock.calls ).toEqual(
					isWarned
						? [
								[
									{
										type: Type.AddWarning,
										warning: {
											id: 'item-1',
											code: ErrorCode.HEIC_DECODE_ERROR,
											message:
												'"live-photo.heic" was uploaded, but may not display in most browsers.',
										},
									},
								],
							]
						: []
				);
				expect( dispatch.finishOperation ).toHaveBeenCalledWith(
					'item-1',
					{ attachment }
				);
			}
		);
	} );

	describe( 'removeItem worker teardown', () => {
		beforeEach( () => {
			vi.clearAllMocks();
		} );

		const runRemove = async ( remaining: unknown[] ) =>
			removeItem( 'item-1' )( {
				select: {
					getItem: () => ( {} ),
					getAllItems: () => remaining,
				},
				dispatch: vi.fn(),
			} as unknown as ThunkArgs );

		it( 'terminates both background workers once the queue empties', async () => {
			await runRemove( [] );

			expect( terminateVipsWorker ).toHaveBeenCalledTimes( 1 );
			expect( terminateVideoConversionWorker ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'leaves the workers running while items remain in the queue', async () => {
			await runRemove( [ { id: 'item-2' } ] );

			expect( terminateVipsWorker ).not.toHaveBeenCalled();
			expect( terminateVideoConversionWorker ).not.toHaveBeenCalled();
		} );
	} );
} );
