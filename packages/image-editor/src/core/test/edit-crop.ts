import { describe, expect, it } from 'vitest';
import { DEFAULT_STATE } from '../constants';
import { getCropRectForEditCrop } from '../edit-crop';
import { imageEditorReducer, withBaseValues } from '../state';
import { getImageEdit } from '../../get-image-edit';
import type { ImageEditorAction, InternalImageEditorState } from '../types';

function stateAfter( ...actions: ImageEditorAction[] ) {
	return actions.reduce(
		// Not passed directly: `reduce` would hand the reducer the index
		// as its third argument, which is its options.
		( state, action ) => imageEditorReducer( state, action ),
		withBaseValues( {
			...DEFAULT_STATE,
			image: { src: 'test.jpg', naturalWidth: 1440, naturalHeight: 960 },
		} )
	);
}

const CROP: ImageEditorAction = {
	type: 'SET_CROP_RECT',
	payload: { x: 0.3, y: 0.25, width: 0.4, height: 0.35 },
};

describe( 'getCropRectForEditCrop', () => {
	// `getImageEdit` reads the crop out of the state as fractions of the
	// rotated image. Putting that crop back must land on the crop area the
	// state holds, whatever the pose.
	it.each< [ string, InternalImageEditorState ] >( [
		[ 'an untouched image', stateAfter( CROP ) ],
		[
			'a quarter turn',
			stateAfter(
				{ type: 'SNAP_ROTATE_90', payload: { direction: 1 } },
				CROP
			),
		],
		[
			'a fine rotation',
			stateAfter( { type: 'SET_ROTATION', payload: 10 }, CROP ),
		],
		[
			'a fine rotation and one flip',
			stateAfter(
				{
					type: 'SET_FLIP',
					payload: { horizontal: true, vertical: false },
				},
				{ type: 'SET_ROTATION', payload: 100 },
				CROP
			),
		],
		[
			'a zoomed and panned image',
			stateAfter(
				{ type: 'SET_ZOOM', payload: 2.5 },
				{ type: 'SET_PAN', payload: { x: 0.2, y: -0.1 } },
				CROP
			),
		],
		[ 'a settled crop', stateAfter( CROP, { type: 'SETTLE_CROP' } ) ],
	] )(
		'puts the crop `getImageEdit` reads back where it was: %s',
		( _, state ) => {
			const { crop } = getImageEdit( state ) ?? {};
			if ( ! crop ) {
				throw new Error( 'expected the state to hold a crop' );
			}

			const rect = getCropRectForEditCrop( state, crop );

			expect( rect?.x ).toBeCloseTo( state.cropRect.x, 6 );
			expect( rect?.y ).toBeCloseTo( state.cropRect.y, 6 );
			expect( rect?.width ).toBeCloseTo( state.cropRect.width, 6 );
			expect( rect?.height ).toBeCloseTo( state.cropRect.height, 6 );
		}
	);

	it( 'has nothing to place a crop on before an image loads', () => {
		expect(
			getCropRectForEditCrop( DEFAULT_STATE, {
				x: 0,
				y: 0,
				width: 1,
				height: 1,
			} )
		).toBeNull();
	} );
} );
