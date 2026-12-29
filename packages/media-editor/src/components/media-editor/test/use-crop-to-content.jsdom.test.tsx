import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import {
	getImageEdit,
	getOutputSize,
	type NormalizedRect,
} from '@wordpress/image-editor';
import { useCropToContent } from '../use-crop-to-content';
import { MediaEditorStateProvider, useMediaEditor } from '../../../state';
import { loadContentBounds } from '../../../utils/content-bounds';

vi.mock( '../../../utils/content-bounds', () => ( {
	loadContentBounds: vi.fn(),
} ) );

const IMAGE = { src: 'logo.png', naturalWidth: 400, naturalHeight: 200 };
const BOUNDS = { x: 40, y: 20, width: 100, height: 60 };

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

function renderCropToContent() {
	const { result } = renderHook(
		() => ( { session: useMediaEditor(), ...useCropToContent() } ),
		{ wrapper: MediaEditorStateProvider }
	);
	act( () => result.current.session.setSourceImage( IMAGE ) );
	return { result };
}

describe( 'useCropToContent', () => {
	beforeEach( () => {
		vi.mocked( loadContentBounds ).mockResolvedValue( BOUNDS );
	} );

	it( 'is unavailable when the image has no background to remove', async () => {
		vi.mocked( loadContentBounds ).mockResolvedValue( null );
		const { result } = renderCropToContent();

		await waitFor( () =>
			expect( loadContentBounds ).toHaveBeenCalledWith( 'logo.png' )
		);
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
			const { result } = renderCropToContent();
			await waitFor( () =>
				expect( result.current.canCropToContent ).toBe( true )
			);

			act( () => {
				const { imageEditor } = result.current.session;
				for ( let i = 0; i < turns; i++ ) {
					imageEditor.snapRotate90( 1 );
				}
				imageEditor.setFlip( { horizontal, vertical } );
			} );
			act( () => result.current.cropToContent() );

			const edit = getImageEdit(
				result.current.session.imageEditor.state
			);
			expectCropCloseTo(
				edit?.crop,
				expectedCrop( edit?.rotation, edit?.flip )
			);
			// At rest the crop is centred, as the canvas expects.
			const { cropRect } = result.current.session.imageEditor.state;
			expect( cropRect.x + cropRect.width / 2 ).toBeCloseTo( 0.5, 6 );
			expect( cropRect.y + cropRect.height / 2 ).toBeCloseTo( 0.5, 6 );
			// Tight: the saved image is the content's size, to the pixel.
			const size = getOutputSize(
				result.current.session.imageEditor.state
			);
			const isTurned = turns % 2 === 1;
			expect( size ).toEqual( {
				width: isTurned ? BOUNDS.height : BOUNDS.width,
				height: isTurned ? BOUNDS.width : BOUNDS.height,
			} );
		}
	);

	it( 'unlocks the ratio and undoes in one step', async () => {
		const { result } = renderCropToContent();
		await waitFor( () =>
			expect( result.current.canCropToContent ).toBe( true )
		);

		act( () => result.current.session.setAspectRatioValue( '1' ) );
		act( () => result.current.session.imageEditor.setZoom( 2 ) );
		const before = result.current.session.imageEditor.state;

		act( () => result.current.cropToContent() );
		expect( result.current.session.cropOptions.aspectRatioValue ).toBe(
			'0'
		);
		expectCropCloseTo(
			getImageEdit( result.current.session.imageEditor.state )?.crop,
			expectedCrop()
		);
		expect(
			getOutputSize( result.current.session.imageEditor.state )
		).toEqual( { width: BOUNDS.width, height: BOUNDS.height } );

		act( () => result.current.session.undo() );
		expect( result.current.session.imageEditor.state ).toEqual( before );
		expect( result.current.session.cropOptions.aspectRatioValue ).toBe(
			'1'
		);
	} );

	it( 'crops tiny content past the zoom limit, centred', async () => {
		const tiny = { x: 300, y: 170, width: 6, height: 4 };
		vi.mocked( loadContentBounds ).mockResolvedValue( tiny );
		const { result } = renderCropToContent();
		await waitFor( () =>
			expect( result.current.canCropToContent ).toBe( true )
		);

		act( () => result.current.cropToContent() );

		const { state, maxZoom } = result.current.session.imageEditor;
		expect( state.zoom ).toBeCloseTo( maxZoom, 6 );
		expect( state.cropRect.x + state.cropRect.width / 2 ).toBeCloseTo(
			0.5,
			6
		);
		expect( state.cropRect.y + state.cropRect.height / 2 ).toBeCloseTo(
			0.5,
			6
		);
		expect( getOutputSize( state ) ).toEqual( { width: 6, height: 4 } );
	} );

	it( 'is unavailable at a fine rotation', async () => {
		const { result } = renderCropToContent();
		await waitFor( () =>
			expect( result.current.canCropToContent ).toBe( true )
		);

		act( () => result.current.session.imageEditor.setRotation( 10 ) );
		expect( result.current.canCropToContent ).toBe( false );
	} );
} );
