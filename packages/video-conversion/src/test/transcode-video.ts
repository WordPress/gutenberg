import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	transcodeVideo,
	cancelOperations,
	getVideoCodec,
	UNSUPPORTED_ERROR_PREFIX,
} from '../index';

type MockTrack = {
	codec: string | null;
	width: number;
	height: number;
	duration: number;
};

// A track that needs a re-encode: HEVC is not a web-safe codec.
const HEVC_TRACK: MockTrack = {
	codec: 'hevc',
	width: 1280,
	height: 720,
	duration: 10,
};

// Configurable primary-track metadata returned by the fake Input.
let mockTrack: MockTrack | null = HEVC_TRACK;

// First timestamp of the fake Input, negative for audio encoder priming.
let mockFirstTimestamp = 0;

// Records the options passed to Conversion.init so tests can assert on the
// resolved video options (codec, bitrate, dimensions, hardwareAcceleration)
// and the audio options.
let mockConversionVideoOptions: Record< string, unknown > | undefined;
let mockConversionAudioOptions: Record< string, unknown > | undefined;
let mockConversionTrim: { start?: number } | undefined;

// Tracks the fake Conversion reports as discarded after init.
let mockDiscardedTracks: { track: { isAudioTrack: () => boolean } }[] = [];

// Audio tracks the fake Conversion keeps, and whether it keeps the video.
let mockKeptAudioTracks: { isAudioTrack: () => boolean }[] = [];
let mockKeepsVideo = true;

const mockExecute = vi.fn().mockResolvedValue( undefined );

// The last conversion, which carries the progress callback.
let mockConversion: { onProgress?: ( fraction: number ) => void } | undefined;
const mockCancel = vi.fn().mockResolvedValue( undefined );
const mockCanEncodeVideo = vi.fn().mockResolvedValue( true );

vi.mock(
	import( 'mediabunny' ),
	() =>
		( {
			// Defined inline because a vi.mock factory may only reference
			// `mock`-prefixed out-of-scope variables. Reads the shared mockTrack.
			Input: class {
				track = mockTrack && {
					isAudioTrack: () => false,
					getCodec: async () => mockTrack?.codec,
					getDisplayWidth: async () => mockTrack?.width,
					getDisplayHeight: async () => mockTrack?.height,
					getDurationFromMetadata: async () => mockTrack?.duration,
					computePacketStats: async () => ( {
						averagePacketRate: 30,
					} ),
				};
				async getPrimaryVideoTrack() {
					return this.track;
				}
				async getFirstTimestamp() {
					return mockFirstTimestamp;
				}
			},
			Output: class {
				target: { buffer: ArrayBuffer | null };
				constructor( opts: {
					target: { buffer: ArrayBuffer | null };
				} ) {
					this.target = opts.target;
					// Populate the buffer so execute() yields a non-empty result.
					this.target.buffer = new Uint8Array( [ 1, 2, 3 ] ).buffer;
				}
			},
			Conversion: {
				init: async ( options: {
					input: { track: { isAudioTrack: () => boolean } };
					trim: { start?: number };
					video: Record< string, unknown >;
					audio: Record< string, unknown >;
				} ) => {
					mockConversionVideoOptions = options.video;
					mockConversionAudioOptions = options.audio;
					mockConversionTrim = options.trim;
					mockConversion = {
						execute: mockExecute,
						cancel: mockCancel,
						isValid: true,
						discardedTracks: mockDiscardedTracks,
						utilizedTracks: [
							...( mockKeepsVideo
								? [ options.input.track ]
								: [] ),
							...mockKeptAudioTracks,
						],
					} as typeof mockConversion;
					return mockConversion;
				},
			},
			BlobSource: class {},
			BufferTarget: class {
				buffer: ArrayBuffer | null = null;
			},
			Mp4OutputFormat: class {},
			WebMOutputFormat: class {},
			VideoSampleSource: class {},
			VideoSample: class {},
			QUALITY_HIGH: 'quality-high',
			ALL_FORMATS: [],
			canEncodeVideo: ( ...args: unknown[] ) =>
				mockCanEncodeVideo( ...args ),
		} ) as unknown as typeof import( 'mediabunny' )
);

beforeEach( () => {
	mockTrack = HEVC_TRACK;
	mockFirstTimestamp = 0;
	mockConversionVideoOptions = undefined;
	mockConversionAudioOptions = undefined;
	mockConversionTrim = undefined;
	mockDiscardedTracks = [];
	mockKeptAudioTracks = [];
	mockKeepsVideo = true;
	mockExecute.mockClear();
	mockCancel.mockClear();
	mockCanEncodeVideo.mockReset();
	mockCanEncodeVideo.mockResolvedValue( true );
	( globalThis as Record< string, unknown > ).VideoEncoder = class {};
} );

afterEach( () => {
	delete ( globalThis as Record< string, unknown > ).VideoEncoder;
} );

const VIDEO_BUFFER = new Uint8Array( [ 0, 0, 0, 1 ] ).buffer;

describe( 'transcodeVideo', () => {
	it( 'returns an encoded ArrayBuffer for an MP4 target', async () => {
		const result = await transcodeVideo(
			'item-1',
			VIDEO_BUFFER,
			'video/mp4'
		);
		expect( result ).toBeInstanceOf( ArrayBuffer );
		expect( mockExecute ).toHaveBeenCalledTimes( 1 );
		expect( mockConversionVideoOptions ).toMatchObject( {
			codec: 'avc',
			hardwareAcceleration: 'prefer-hardware',
		} );
	} );

	it( 'uses the vp9 codec for a WebM target', async () => {
		await transcodeVideo( 'item-webm', VIDEO_BUFFER, 'video/webm' );
		expect( mockConversionVideoOptions?.codec ).toBe( 'vp9' );
	} );

	it( 'requests the audio codec browsers play in each container', async () => {
		// Left to mediabunny, any codec the container can hold would be
		// copied through (e.g. Vorbis into MP4), which browsers cannot play.
		await transcodeVideo( 'item-mp4-audio', VIDEO_BUFFER, 'video/mp4' );
		expect( mockConversionAudioOptions?.codec ).toBe( 'aac' );

		await transcodeVideo( 'item-webm-audio', VIDEO_BUFFER, 'video/webm' );
		expect( mockConversionAudioOptions?.codec ).toBe( 'opus' );
	} );

	it( 'throws an Unsupported error instead of producing a silent video', async () => {
		// An audio track mediabunny cannot decode (AC-3, DTS) is dropped
		// while the conversion stays valid; the original must be kept.
		mockDiscardedTracks = [ { track: { isAudioTrack: () => true } } ];
		await expect(
			transcodeVideo( 'item-mute', VIDEO_BUFFER, 'video/mp4' )
		).rejects.toThrow( new RegExp( `^${ UNSUPPORTED_ERROR_PREFIX }` ) );
		expect( mockExecute ).not.toHaveBeenCalled();
		expect( mockCancel ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'proceeds when only a non-audio track is discarded', async () => {
		mockDiscardedTracks = [ { track: { isAudioTrack: () => false } } ];
		await transcodeVideo( 'item-subs', VIDEO_BUFFER, 'video/mp4' );
		expect( mockExecute ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'caps the longest edge when maxDimensions is exceeded', async () => {
		mockTrack = { ...HEVC_TRACK, width: 3840, height: 2160 };
		await transcodeVideo( 'item-big', VIDEO_BUFFER, 'video/mp4', 1920 );
		expect( mockConversionVideoOptions ).toMatchObject( {
			width: 1920,
			height: 1080,
		} );
	} );

	it( 'rounds odd dimensions up, which encoders require', async () => {
		mockTrack = { ...HEVC_TRACK, width: 853, height: 481 };
		await transcodeVideo( 'item-odd', VIDEO_BUFFER, 'video/mp4' );
		expect( mockConversionVideoOptions ).toMatchObject( {
			width: 854,
			height: 482,
		} );
	} );

	it( 'copies a stream that already uses the target codec', async () => {
		// Copying needs no encoder, and any option but the codec would make
		// mediabunny re-encode the stream.
		delete ( globalThis as Record< string, unknown > ).VideoEncoder;
		mockTrack = { ...HEVC_TRACK, codec: 'avc' };
		await transcodeVideo( 'item-copy', VIDEO_BUFFER, 'video/mp4', 1920 );
		expect( mockConversionVideoOptions ).toEqual( { codec: 'avc' } );
		expect( mockExecute ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'keeps audio priming but not footage the author trimmed', async () => {
		mockFirstTimestamp = -0.05;
		await transcodeVideo( 'item-priming', VIDEO_BUFFER, 'video/mp4' );
		expect( mockConversionTrim ).toEqual( { start: -0.05 } );

		mockFirstTimestamp = -2;
		await transcodeVideo( 'item-trimmed', VIDEO_BUFFER, 'video/mp4' );
		expect( mockConversionTrim ).toEqual( {} );
	} );

	it( 'reports whole percentages at a limited rate', async () => {
		const now = vi.spyOn( performance, 'now' );
		const onProgress = vi.fn();
		mockExecute.mockImplementationOnce( async () => {
			for ( const [ time, fraction ] of [
				[ 0, 0 ],
				[ 10, 0.012 ],
				[ 20, 0.2 ],
				[ 300, 0.257 ],
				[ 600, 0.2571 ],
				[ 900, 0.9 ],
			] ) {
				now.mockReturnValue( time );
				mockConversion?.onProgress?.( fraction );
			}
		} );

		await transcodeVideo(
			'item-progress',
			VIDEO_BUFFER,
			'video/mp4',
			undefined,
			onProgress
		);
		now.mockRestore();

		expect( onProgress.mock.calls ).toEqual( [ [ 1 ], [ 25 ], [ 90 ] ] );
	} );

	it( 'does not re-encode a video over the budget', async () => {
		mockTrack = { ...HEVC_TRACK, duration: 30 * 60 };
		await expect(
			transcodeVideo( 'item-long', VIDEO_BUFFER, 'video/mp4' )
		).rejects.toThrow(
			// Mirrored in `@wordpress/upload-media`, which matches on it.
			/^Unsupported: video exceeds maximum conversion size/
		);
		expect( mockExecute ).not.toHaveBeenCalled();
	} );

	it( 'copies a long video, whatever its duration', async () => {
		mockTrack = { ...HEVC_TRACK, codec: 'avc', duration: 30 * 60 };
		await transcodeVideo( 'item-long-copy', VIDEO_BUFFER, 'video/mp4' );
		expect( mockExecute ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'throws an Unsupported error when the video track is lost', async () => {
		// Without an HEVC decoder only the audio would be left.
		mockKeepsVideo = false;
		mockKeptAudioTracks = [ { isAudioTrack: () => true } ];
		await expect(
			transcodeVideo( 'item-no-video', VIDEO_BUFFER, 'video/mp4' )
		).rejects.toThrow( new RegExp( `^${ UNSUPPORTED_ERROR_PREFIX }` ) );
		expect( mockExecute ).not.toHaveBeenCalled();
	} );

	it( 'proceeds when another audio track is kept', async () => {
		// iPhones add a spatial audio track next to the AAC one.
		mockDiscardedTracks = [ { track: { isAudioTrack: () => true } } ];
		mockKeptAudioTracks = [ { isAudioTrack: () => true } ];
		await transcodeVideo( 'item-spatial', VIDEO_BUFFER, 'video/mp4' );
		expect( mockExecute ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'stops a running conversion when cancelled', async () => {
		let rejectExecute: ( error: Error ) => void = () => {};
		mockExecute.mockImplementationOnce(
			() =>
				new Promise( ( _resolve, reject ) => {
					rejectExecute = reject;
				} )
		);
		mockCancel.mockImplementationOnce( async () =>
			rejectExecute( new Error( 'Conversion canceled' ) )
		);

		const result = transcodeVideo( 'item-c', VIDEO_BUFFER, 'video/mp4' );
		// Handled below; the rejection happens before that assertion runs.
		result.catch( () => {} );
		await vi.waitFor( () =>
			expect( mockExecute ).toHaveBeenCalledTimes( 1 )
		);

		expect( await cancelOperations( 'item-c' ) ).toBe( true );
		await expect( result ).rejects.toThrow( 'canceled' );
		expect( mockCancel ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'throws an Unsupported error when WebCodecs is unavailable', async () => {
		delete ( globalThis as Record< string, unknown > ).VideoEncoder;
		await expect(
			transcodeVideo( 'item-x', VIDEO_BUFFER, 'video/mp4' )
		).rejects.toThrow( new RegExp( `^${ UNSUPPORTED_ERROR_PREFIX }` ) );
		expect( mockExecute ).not.toHaveBeenCalled();
	} );

	it( 'throws an Unsupported error when the codec cannot be encoded', async () => {
		mockCanEncodeVideo.mockResolvedValue( false );
		await expect(
			transcodeVideo( 'item-y', VIDEO_BUFFER, 'video/mp4' )
		).rejects.toThrow( new RegExp( `^${ UNSUPPORTED_ERROR_PREFIX }` ) );
		expect( mockExecute ).not.toHaveBeenCalled();
	} );

	it( 'falls back to no-preference when hardware encoding is unsupported', async () => {
		// Headless browsers, VMs and CI runners have no hardware encoder, so
		// 'prefer-hardware' is rejected while the software path is available.
		mockCanEncodeVideo.mockImplementation(
			async (
				_codec: string,
				probeOptions: { hardwareAcceleration?: string } = {}
			) => probeOptions.hardwareAcceleration !== 'prefer-hardware'
		);

		await transcodeVideo( 'item-sw', VIDEO_BUFFER, 'video/mp4' );

		expect( mockConversionVideoOptions?.hardwareAcceleration ).toBe(
			'no-preference'
		);
		expect( mockExecute ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'probes encoder support at the real output dimensions', async () => {
		mockTrack = { ...HEVC_TRACK, width: 3840, height: 2160 };

		await transcodeVideo( 'item-probe', VIDEO_BUFFER, 'video/mp4', 1920 );

		// The probe must reflect the downscaled output, not the source, since
		// encoder support is parameter-specific.
		expect( mockCanEncodeVideo ).toHaveBeenCalledWith(
			'avc',
			expect.objectContaining( { width: 1920, height: 1080 } )
		);
	} );
} );

describe( 'getVideoCodec', () => {
	it( 'reads the codec from the primary track', async () => {
		expect( await getVideoCodec( VIDEO_BUFFER ) ).toBe( 'hevc' );
	} );

	it( 'throws when there is no video track', async () => {
		mockTrack = null;
		await expect( getVideoCodec( VIDEO_BUFFER ) ).rejects.toThrow(
			/no video track/i
		);
	} );
} );
