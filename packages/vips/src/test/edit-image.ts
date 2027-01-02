import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type VipsFactory from 'wasm-vips';
import { editImage } from '../';
import type { ImageEditModifier } from '../types';

/**
 * Records the chain of vips operations applied to a mock image.
 *
 * Each transform appends its own name (and arguments) to the shared `calls`
 * array and returns the same instance, so chained calls are captured in
 * order. The mock image reports the dimensions in `state.size`.
 */
const { MockVipsImage, mockState, mockWriteToBuffer } = vi.hoisted( () => {
	const state = {
		calls: [] as string[],
		removed: [] as string[],
		hasPalette: false,
		orientation: 1,
		size: { width: 100, height: 50 },
		gainmap: null as null | { calls: string[] },
		setImageCalls: [] as [ string, unknown ][],
	};

	// GType of `gint`. Only whether `getTypeof` returns non-zero matters here.
	const G_TYPE_INT = 24;

	const writeToBufferMock = vi.fn( () => ( {
		buffer: new ArrayBuffer( 0 ),
	} ) );

	class ImageMock {
		calls: string[];
		width: number;
		height: number;
		bands = 3;
		format = 'uchar';
		onProgress = () => {};
		kill = false;
		gainmap?: ImageMock;

		constructor( calls = state.calls, width = 100, height = 50 ) {
			this.calls = calls;
			this.width = width;
			this.height = height;
		}

		get pageHeight() {
			return this.height;
		}

		flipHor = vi.fn( () => {
			this.calls.push( 'flipHor' );
			return this;
		} );
		flipVer = vi.fn( () => {
			this.calls.push( 'flipVer' );
			return this;
		} );
		rot90 = vi.fn( () => {
			this.calls.push( 'rot90' );
			[ this.width, this.height ] = [ this.height, this.width ];
			return this;
		} );
		rot180 = vi.fn( () => {
			this.calls.push( 'rot180' );
			return this;
		} );
		rot270 = vi.fn( () => {
			this.calls.push( 'rot270' );
			[ this.width, this.height ] = [ this.height, this.width ];
			return this;
		} );
		copy = vi.fn( () => this );
		setImage = vi.fn( ( name: string, value: unknown ) => {
			state.setImageCalls.push( [ name, value ] );
		} );
		remove = vi.fn( ( field: string ) => {
			state.removed.push( field );
			return true;
		} );
		writeToBuffer = writeToBufferMock;
		getTypeof = vi.fn( ( name: string ) => {
			if ( 'palette' === name ) {
				return state.hasPalette ? G_TYPE_INT : 0;
			}
			if ( 'orientation' === name ) {
				return state.orientation !== 1 ? G_TYPE_INT : 0;
			}
			return 0;
		} );
		getInt = vi.fn( ( name: string ) => {
			if ( 'orientation' === name ) {
				return state.orientation;
			}
			throw new Error( `Unknown field ${ name }` );
		} );
	}

	class VipsImageMock {
		static newFromBuffer = vi.fn( () => {
			const image = new ImageMock(
				state.calls,
				state.size.width,
				state.size.height
			);
			if ( state.gainmap ) {
				// Gain maps are typically stored at a lower resolution.
				image.gainmap = new ImageMock(
					state.gainmap.calls,
					state.size.width / 2,
					state.size.height / 2
				);
			}
			return image;
		} );
	}

	return {
		MockVipsImage: VipsImageMock,
		mockState: state,
		mockWriteToBuffer: writeToBufferMock,
	};
} );

vi.mock( import( 'wasm-vips' ), () => ( {
	default: vi.fn( () => ( {
		Image: MockVipsImage,
		Cache: {
			max: vi.fn(),
		},
	} ) ) as unknown as typeof VipsFactory,
} ) );

const buffer = new ArrayBuffer( 8 );

const flip = (
	horizontal: boolean,
	vertical: boolean
): ImageEditModifier => ( {
	type: 'flip',
	args: { flip: { horizontal, vertical } },
} );

describe( 'editImage', () => {
	beforeEach( () => {
		mockState.calls.length = 0;
		mockState.removed.length = 0;
		mockState.setImageCalls.length = 0;
		mockState.hasPalette = false;
		mockState.orientation = 1;
		mockState.size = { width: 100, height: 50 };
		mockState.gainmap = null;
	} );

	afterEach( () => {
		vi.clearAllMocks();
	} );

	it( 'flips along both axes', async () => {
		await editImage( 'item', buffer, 'image/jpeg', [ flip( true, true ) ] );

		expect( mockState.calls ).toEqual( [ 'flipHor', 'flipVer' ] );
	} );

	it( 'skips identity modifiers', async () => {
		const result = await editImage( 'item', buffer, 'image/jpeg', [
			flip( false, false ),
		] );

		expect( mockState.calls ).toEqual( [] );
		expect( result.width ).toBe( 100 );
		expect( result.height ).toBe( 50 );
	} );

	it( 'rejects a modifier it does not support', async () => {
		// Skipping it would save the image without that edit.
		await expect(
			editImage( 'item', buffer, 'image/jpeg', [
				flip( true, false ),
				{ type: 'skew', args: {} } as unknown as ImageEditModifier,
			] )
		).rejects.toThrow( 'Unsupported image edit: skew' );
		expect( mockWriteToBuffer ).not.toHaveBeenCalled();
	} );

	it( 'applies a pending EXIF orientation before the edits and drops the tag', async () => {
		// Orientation 6: the stored pixels need a 90° CW turn to be upright,
		// which is the frame the user previewed.
		mockState.orientation = 6;

		await editImage( 'item', buffer, 'image/jpeg', [
			flip( true, false ),
		] );

		expect( mockState.calls ).toEqual( [ 'rot90', 'flipHor' ] );
		expect( mockState.removed ).toEqual( [
			'orientation',
			'jpeg-thumbnail-data',
		] );
	} );

	it( 'transforms the gain map of an UltraHDR image in step with the base image', async () => {
		mockState.gainmap = { calls: [] };

		await editImage( 'item', buffer, 'image/jpeg', [ flip( true, true ) ] );

		expect( mockState.calls ).toEqual( [ 'flipHor', 'flipVer' ] );
		expect( mockState.gainmap.calls ).toEqual( [ 'flipHor', 'flipVer' ] );
		// The transformed gain map is re-attached.
		expect( mockState.setImageCalls ).toEqual( [
			[ 'gainmap', expect.anything() ],
		] );
	} );

	it( 'keeps all metadata on the full-size result and applies the quality', async () => {
		await editImage(
			'item',
			buffer,
			'image/jpeg',
			[ flip( true, false ) ],
			{
				quality: 0.9,
			}
		);

		expect( mockWriteToBuffer ).toHaveBeenCalledWith(
			'.jpeg',
			expect.objectContaining( { keep: 'all', Q: 90 } )
		);
	} );

	it( 'keeps an indexed PNG indexed', async () => {
		mockState.hasPalette = true;

		await editImage( 'item', buffer, 'image/png', [ flip( true, false ) ] );

		expect( mockWriteToBuffer ).toHaveBeenCalledWith(
			'.png',
			expect.objectContaining( { palette: true } )
		);
	} );
} );
