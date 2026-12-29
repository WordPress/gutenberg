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

vi.mock( '../../../utils/content-bounds', async ( importOriginal ) => ( {
	...( await importOriginal< object >() ),
	loadPixels: vi.fn(),
} ) );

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

function renderCropToContent( image = IMAGE ) {
	const { result } = renderHook(
		() => ( { session: useMediaEditor(), ...useCropToContent() } ),
		{ wrapper: MediaEditorStateProvider }
	);
	act( () => result.current.session.setSourceImage( image ) );
	return { result };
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
		vi.mocked( loadPixels ).mockResolvedValue( LOGO );
	} );

	it( 'offers nothing when the image has no background to remove', async () => {
		vi.mocked( loadPixels ).mockResolvedValue(
			makePixels( 400, 200, RED, [
				{ x: 399, y: 199, width: 1, height: 1, c: WHITE },
			] )
		);
		const { result } = renderCropToContent();

		await waitFor( () =>
			expect( loadPixels ).toHaveBeenCalledWith( 'logo.png' )
		);
		expect( result.current.hasContentToCrop ).toBe( false );
		expect( result.current.canCropToContent ).toBe( false );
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
		expect( result.current.hasContentToCrop ).toBe( true );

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

	it( 'fits a locked ratio around the content and keeps the ratio', async () => {
		const { result } = await renderReady();
		act( () => result.current.session.setAspectRatioValue( '1' ) );
		await waitFor( () =>
			expect( result.current.canCropToContent ).toBe( true )
		);

		act( () => result.current.cropToContent() );

		const { state } = result.current.session.imageEditor;
		expect( result.current.session.cropOptions.aspectRatioValue ).toBe(
			'1'
		);
		// A 100x100 square around the 100x60 content, centred on it.
		expectSize( state, 100, 100 );
		expectCropCloseTo( getImageEdit( state )?.crop, {
			x: 0.1,
			y: 0,
			width: 0.25,
			height: 0.5,
		} );
		expectCentred( state );
		await waitFor( () =>
			expect( result.current.canCropToContent ).toBe( false )
		);
	} );

	it( 'reads a locked ratio as the turned image shows it', async () => {
		const { result } = await renderReady();
		act( () => {
			result.current.session.imageEditor.snapRotate90( 1 );
			result.current.session.setAspectRatioValue( '2' );
		} );
		await waitFor( () =>
			expect( result.current.canCropToContent ).toBe( true )
		);

		act( () => result.current.cropToContent() );

		// The turned content shows 60x100; a 2:1 box around it is 200x100.
		expectSize( result.current.session.imageEditor.state, 200, 100 );
	} );

	it( 'trims a background nested inside the first crop', async () => {
		const image = {
			src: 'card.png',
			naturalWidth: 400,
			naturalHeight: 300,
		};
		vi.mocked( loadPixels ).mockResolvedValue(
			makePixels( 400, 300, TRANSPARENT, [
				{ x: 50, y: 40, width: 300, height: 200, c: WHITE },
				{ x: 120, y: 90, width: 100, height: 60, c: RED },
			] )
		);
		const { result } = await renderReady( image );

		act( () => result.current.cropToContent() );
		expectSize( result.current.session.imageEditor.state, 300, 200 );

		// Inside the card, its white is the background.
		await waitFor( () =>
			expect( result.current.canCropToContent ).toBe( true )
		);
		act( () => result.current.cropToContent() );
		expectSize( result.current.session.imageEditor.state, 100, 60 );
		await waitFor( () =>
			expect( result.current.canCropToContent ).toBe( false )
		);
	} );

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
