import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import {
	getImageEdit,
	getOutputSize,
	type NormalizedRect,
} from '@wordpress/image-editor';
import { useCropToContent } from '../use-crop-to-content';
import { MediaEditorStateProvider, useMediaEditor } from '../../../state';
import { loadPixels, type PixelData } from '../../../utils/content-bounds';

vi.mock(
	import( '../../../utils/content-bounds' ),
	async ( importOriginal ) => ( {
		...( await importOriginal() ),
		loadPixels: vi.fn(),
	} )
);

type Rgba = [ number, number, number, number ];
type Box = { x: number; y: number; width: number; height: number; c: Rgba };

const TRANSPARENT: Rgba = [ 0, 0, 0, 0 ];
const WHITE: Rgba = [ 255, 255, 255, 255 ];
const RED: Rgba = [ 200, 0, 0, 255 ];

function makePixels(
	width: number,
	height: number,
	background: Rgba,
	boxes: Box[]
): PixelData {
	const data = new Uint8ClampedArray( width * height * 4 );
	for ( let y = 0; y < height; y++ ) {
		for ( let x = 0; x < width; x++ ) {
			// Later boxes paint over earlier ones.
			const box = [ ...boxes ]
				.reverse()
				.find(
					( b ) =>
						x >= b.x &&
						x < b.x + b.width &&
						y >= b.y &&
						y < b.y + b.height
				);
			data.set( box ? box.c : background, ( y * width + x ) * 4 );
		}
	}
	return { data, width, height };
}

const IMAGE = { src: 'logo.png', naturalWidth: 400, naturalHeight: 200 };
const BOUNDS = { x: 40, y: 20, width: 100, height: 60 };
const LOGO = makePixels( 400, 200, TRANSPARENT, [ { ...BOUNDS, c: RED } ] );

/**
 * The content's box after the edit's flip and rotation, as fractions of
 * the rotated image: what `getImageEdit` should report as the crop.
 *
 * @param rotation        Clockwise degrees, applied after the flip.
 * @param flip            Axes flipped in the source.
 * @param flip.horizontal
 * @param flip.vertical
 */
function expectedCrop(
	rotation = 0,
	flip = { horizontal: false, vertical: false }
): NormalizedRect {
	let x = BOUNDS.x / IMAGE.naturalWidth;
	let y = BOUNDS.y / IMAGE.naturalHeight;
	let w = BOUNDS.width / IMAGE.naturalWidth;
	let h = BOUNDS.height / IMAGE.naturalHeight;
	if ( flip.horizontal ) {
		x = 1 - x - w;
	}
	if ( flip.vertical ) {
		y = 1 - y - h;
	}
	for ( let turn = 0; turn < rotation / 90; turn++ ) {
		// One quarter turn clockwise: (u, v) -> (1 - v, u).
		[ x, y, w, h ] = [ 1 - y - h, x, h, w ];
	}
	return { x, y, width: w, height: h };
}

function expectCropCloseTo(
	crop: NormalizedRect | undefined,
	expected: NormalizedRect
) {
	expect( crop?.x ).toBeCloseTo( expected.x, 6 );
	expect( crop?.y ).toBeCloseTo( expected.y, 6 );
	expect( crop?.width ).toBeCloseTo( expected.width, 6 );
	expect( crop?.height ).toBeCloseTo( expected.height, 6 );
}

function expectSize(
	state: Parameters< typeof getOutputSize >[ 0 ],
	width: number,
	height: number
) {
	const size = getOutputSize( state );
	expect( size?.width ).toBeCloseTo( width, 6 );
	expect( size?.height ).toBeCloseTo( height, 6 );
}

function expectCentred( state: { cropRect: NormalizedRect } ) {
	const { cropRect } = state;
	expect( cropRect.x + cropRect.width / 2 ).toBeCloseTo( 0.5, 6 );
	expect( cropRect.y + cropRect.height / 2 ).toBeCloseTo( 0.5, 6 );
}

// The hook keeps the last image's content, so each render loads a new
// URL and scans the pixels the test mocks.
let renders = 0;

function renderCropToContent( image = IMAGE ) {
	const { result } = renderHook(
		() => ( { session: useMediaEditor(), ...useCropToContent() } ),
		{ wrapper: MediaEditorStateProvider }
	);
	const src = `${ ++renders }-${ image.src }`;
	act( () => result.current.session.setSourceImage( { ...image, src } ) );
	return { result, src };
}

/**
 * Wait for the last pixels the mock gave to be scanned.
 */
async function finishScan() {
	await vi.mocked( loadPixels ).mock.results.at( -1 )?.value;
}

async function renderReady( image = IMAGE ) {
	const view = renderCropToContent( image );
	await waitFor( () =>
		expect( view.result.current.canCropToContent ).toBe( true )
	);
	return view;
}

describe( 'useCropToContent', () => {
	beforeEach( () => {
		vi.mocked( loadPixels ).mockReset().mockResolvedValue( LOGO );
	} );

	it.each( [
		[
			'has no transparent border',
			makePixels( 400, 200, RED, [
				{ x: 399, y: 199, width: 1, height: 1, c: TRANSPARENT },
			] ),
		],
		[
			'has a solid colour background',
			makePixels( 400, 200, WHITE, [ { ...BOUNDS, c: RED } ] ),
		],
		[ 'cannot be read', null ],
	] )( 'offers nothing when the image %s', async ( _, pixels ) => {
		vi.mocked( loadPixels ).mockResolvedValue( pixels );
		const { result, src } = renderCropToContent();

		await waitFor( () => expect( loadPixels ).toHaveBeenCalledWith( src ) );
		await act( () => finishScan() );
		expect( result.current.canCropToContent ).toBe( false );
	} );

	it( 'reads the pixels once per image', async () => {
		const { src } = await renderReady();

		// The Crop panel opens again on the same image.
		const { result } = renderHook(
			() => ( { session: useMediaEditor(), ...useCropToContent() } ),
			{ wrapper: MediaEditorStateProvider }
		);
		act( () => result.current.session.setSourceImage( { ...IMAGE, src } ) );
		await waitFor( () =>
			expect( result.current.canCropToContent ).toBe( true )
		);
		expect( loadPixels ).toHaveBeenCalledTimes( 1 );
	} );

	it.each( [
		[ 'no rotation', 0, false, false ],
		[ 'a quarter turn', 1, false, false ],
		[ 'a half turn', 2, false, false ],
		[ 'three quarter turns', 3, false, false ],
		[ 'a horizontal flip', 0, true, false ],
		[ 'a vertical flip', 0, false, true ],
		[ 'a quarter turn and a horizontal flip', 1, true, false ],
		[ 'three quarter turns and both flips', 3, true, true ],
	] )(
		'crops exactly to the content with %s',
		async ( _, turns, horizontal, vertical ) => {
			const { result } = await renderReady();

			act( () => {
				const { imageEditor } = result.current.session;
				for ( let i = 0; i < turns; i++ ) {
					imageEditor.snapRotate90( 1 );
				}
				imageEditor.setFlip( { horizontal, vertical } );
			} );
			await waitFor( () =>
				expect( result.current.canCropToContent ).toBe( true )
			);
			act( () => result.current.cropToContent() );

			const { state } = result.current.session.imageEditor;
			const edit = getImageEdit( state );
			expectCropCloseTo(
				edit?.crop,
				expectedCrop( edit?.rotation, edit?.flip )
			);
			// At rest the crop is centred, as the canvas expects.
			expectCentred( state );
			// Tight: the saved image is the content's size, to the pixel.
			const isTurned = turns % 2 === 1;
			expectSize(
				state,
				isTurned ? BOUNDS.height : BOUNDS.width,
				isTurned ? BOUNDS.width : BOUNDS.height
			);
		}
	);

	it( 'is disabled once the crop fits the content, until it changes', async () => {
		const { result } = await renderReady();

		act( () => result.current.cropToContent() );
		await waitFor( () =>
			expect( result.current.canCropToContent ).toBe( false )
		);

		act( () => result.current.session.undo() );
		await waitFor( () =>
			expect( result.current.canCropToContent ).toBe( true )
		);
	} );

	it( 'is one undo step', async () => {
		const { result } = await renderReady();
		// Zoom a little, keeping the content inside the crop.
		act( () => result.current.session.imageEditor.setZoom( 1.1 ) );
		await waitFor( () =>
			expect( result.current.canCropToContent ).toBe( true )
		);
		const before = result.current.session.imageEditor.state;

		act( () => result.current.cropToContent() );
		act( () => result.current.session.undo() );

		expect( result.current.session.imageEditor.state ).toEqual( before );
	} );

	it( 'is disabled while the aspect ratio is locked', async () => {
		const { result } = await renderReady();

		// A 2:1 lock keeps the whole image, and all of the content, in
		// the crop.
		act( () => result.current.session.setAspectRatioValue( '2' ) );
		expect( result.current.canCropToContent ).toBe( false );

		act( () => result.current.session.setAspectRatioValue( '0' ) );
		expect( result.current.canCropToContent ).toBe( true );
	} );

	it( 'never brings back content the crop cuts out', async () => {
		const { result } = await renderReady();

		// Zoomed in, the crop shows x 133–267: it cuts into the content.
		act( () => result.current.session.imageEditor.setZoom( 3 ) );
		expect( result.current.canCropToContent ).toBe( false );
		const before = result.current.session.imageEditor.state;
		act( () => result.current.cropToContent() );
		expect( result.current.session.imageEditor.state ).toBe( before );

		// Zooming back out shows all of it again.
		act( () => result.current.session.imageEditor.setZoom( 1 ) );
		expect( result.current.canCropToContent ).toBe( true );
	} );

	it( 'trims a crop that still holds all of the content', async () => {
		const { result } = await renderReady();

		// Zoomed in a little, the crop shows x 36–364 and y 18–182.
		act( () => result.current.session.imageEditor.setZoom( 1.1 ) );
		expect( result.current.canCropToContent ).toBe( true );
		act( () => result.current.cropToContent() );

		expectSize(
			result.current.session.imageEditor.state,
			BOUNDS.width,
			BOUNDS.height
		);
	} );

	it.each( [
		[ 'is disabled', 1, false ],
		[ 'is offered', 3, true ],
	] )(
		'%s for a %ipx border on a large image',
		async ( _, border, expected ) => {
			const size = 2400;
			const data = new Uint8ClampedArray( size * size * 4 );
			for ( let y = border; y < size - border; y++ ) {
				for ( let x = border; x < size - border; x++ ) {
					data[ ( y * size + x ) * 4 + 3 ] = 255;
				}
			}
			vi.mocked( loadPixels ).mockResolvedValue( {
				data,
				width: size,
				height: size,
			} );
			const { result, src } = renderCropToContent( {
				src: 'large.png',
				naturalWidth: size,
				naturalHeight: size,
			} );

			await waitFor( () =>
				expect( loadPixels ).toHaveBeenCalledWith( src )
			);
			await act( () => finishScan() );
			// A crop this close to the whole image saves no crop at all.
			await waitFor( () =>
				expect( result.current.canCropToContent ).toBe( expected )
			);
		}
	);

	it( 'crops tiny content past the zoom limit, centred', async () => {
		vi.mocked( loadPixels ).mockResolvedValue(
			makePixels( 400, 200, TRANSPARENT, [
				{ x: 300, y: 170, width: 6, height: 4, c: RED },
			] )
		);
		const { result } = await renderReady();

		act( () => result.current.cropToContent() );

		const { state, maxZoom } = result.current.session.imageEditor;
		expect( state.zoom ).toBeCloseTo( maxZoom, 6 );
		expectCentred( state );
		expectSize( state, 6, 4 );
	} );

	it( 'is unavailable at a fine rotation', async () => {
		const { result } = await renderReady();

		act( () => result.current.session.imageEditor.setRotation( 10 ) );
		expect( result.current.canCropToContent ).toBe( false );
	} );
} );
