import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, renderHook, waitFor } from '@testing-library/react';
import {
	getImageEdit,
	getOutputSize,
	type NormalizedRect,
} from '@wordpress/image-editor';
import { useCropToContent } from '../use-crop-to-content';
import { MediaEditorStateProvider, useMediaEditor } from '../../../state';
import { useMediaEditorContext } from '../../media-editor-provider';
import { loadPixels, type PixelData } from '../../../utils/content-bounds';

vi.mock(
	import( '../../media-editor-provider' ),
	async ( importOriginal ) => ( {
		...( await importOriginal() ),
		useMediaEditorContext: vi.fn(),
	} )
);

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

function setMimeType( mimeType: string ) {
	vi.mocked( useMediaEditorContext ).mockReturnValue( {
		media: { mime_type: mimeType },
	} as ReturnType< typeof useMediaEditorContext > );
}

// Each render is a new editing session, with nothing scanned yet.
function renderCropToContent( image = IMAGE ) {
	const { result } = renderHook(
		() => ( { session: useMediaEditor(), ...useCropToContent() } ),
		{ wrapper: MediaEditorStateProvider }
	);
	const { src } = image;
	act( () => result.current.session.setSourceImage( image ) );
	return { result, src };
}

/**
 * One editing session, with the crop controls mounted or not, as when the
 * person switches between the Crop and Details panels.
 */
function renderSession() {
	const current: {
		session?: ReturnType< typeof useMediaEditor >;
		crop?: ReturnType< typeof useCropToContent >;
	} = {};
	function Session() {
		current.session = useMediaEditor();
		return null;
	}
	function CropControls() {
		current.crop = useCropToContent();
		return null;
	}
	const editor = ( showCrop: boolean ) => (
		<MediaEditorStateProvider>
			<Session />
			{ showCrop && <CropControls /> }
		</MediaEditorStateProvider>
	);
	const view = render( editor( true ) );
	act( () => current.session!.setSourceImage( IMAGE ) );
	return {
		current,
		/** Switch to another panel and back to Crop. */
		reopenCrop() {
			view.rerender( editor( false ) );
			current.crop = undefined;
			view.rerender( editor( true ) );
		},
	};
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
		setMimeType( 'image/png' );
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
		expect( result.current.hasContent ).toBe( false );
		expect( result.current.canCropToContent ).toBe( false );
	} );

	it( 'does not read a JPEG, which has no transparency', () => {
		setMimeType( 'image/jpeg' );
		const { result } = renderCropToContent();

		expect( loadPixels ).not.toHaveBeenCalled();
		expect( result.current.hasContent ).toBe( false );
	} );

	it( 'does not read an image too large to scan', () => {
		renderCropToContent( {
			src: 'huge.png',
			naturalWidth: 5000,
			naturalHeight: 4000,
		} );

		expect( loadPixels ).not.toHaveBeenCalled();
	} );

	it( 'reads the pixels once in an editing session', async () => {
		const { current, reopenCrop } = renderSession();
		await waitFor( () =>
			expect( current.crop?.canCropToContent ).toBe( true )
		);

		reopenCrop();
		await waitFor( () =>
			expect( current.crop?.canCropToContent ).toBe( true )
		);
		expect( loadPixels ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'reads the pixels again in another editing session', async () => {
		await renderReady();
		await renderReady();

		expect( loadPixels ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'reads the pixels again after a failed read', async () => {
		vi.mocked( loadPixels ).mockRejectedValueOnce( new Error( 'Offline' ) );
		const { current, reopenCrop } = renderSession();
		await waitFor( () => expect( loadPixels ).toHaveBeenCalledTimes( 1 ) );
		await act( async () => {
			await vi
				.mocked( loadPixels )
				.mock.results[ 0 ].value.catch( () => {} );
		} );
		expect( current.crop?.hasContent ).toBe( false );

		reopenCrop();
		await waitFor( () =>
			expect( current.crop?.canCropToContent ).toBe( true )
		);
		expect( loadPixels ).toHaveBeenCalledTimes( 2 );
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
		// Still shown, so focus stays on the button.
		expect( result.current.hasContent ).toBe( true );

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

		// Zoomed in a little, the crop shows x 18–382 and y 9–191.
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
