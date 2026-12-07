import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { getImageEdit, getOutputSize } from '@wordpress/image-editor';
import type { ReactNode } from 'react';
import { useAdvancedCropControls } from '../use-advanced-crop-controls';
import { MediaEditorStateProvider, useMediaEditor } from '../../../state';
import {
	CropPreviewProvider,
	useCropPreview,
} from '../../../hooks/use-crop-preview';

const IMAGE = { src: 'test.jpg', naturalWidth: 1000, naturalHeight: 500 };
// 100, 50, 400 x 200 in pixels.
const CROP = { x: 0.1, y: 0.1, width: 0.4, height: 0.4 };

function wrapper( { children }: { children: ReactNode } ) {
	return (
		<MediaEditorStateProvider>
			<CropPreviewProvider>{ children }</CropPreviewProvider>
		</MediaEditorStateProvider>
	);
}

// The real session and the real image editor, with an image loaded the way
// the canvas loads one.
function setup( { freeformCrop = true, loadImage = true } = {} ) {
	const view = renderHook(
		() => ( {
			session: useMediaEditor(),
			preview: useCropPreview(),
			controls: useAdvancedCropControls( { freeformCrop } ),
		} ),
		{ wrapper }
	);
	if ( loadImage ) {
		act( () => view.result.current.session.setSourceImage( IMAGE ) );
	}
	const ready = () => {
		const { controls } = view.result.current;
		if ( ! controls.isReady ) {
			throw new Error( 'expected controls to be ready' );
		}
		return controls;
	};
	const session = () => view.result.current.session;
	return { ...view, ready, session };
}

describe( 'useAdvancedCropControls', () => {
	it( 'is not ready before an image loads', () => {
		const { result } = setup( { loadImage: false } );

		expect( result.current.controls.isReady ).toBe( false );
	} );

	it( 'reads the crop in pixels, with how far each field can go', () => {
		const { ready, session } = setup();
		act( () => session().applyImageEdit( { crop: CROP } ) );

		const { rect, ranges } = ready();
		expect( rect.left ).toBeCloseTo( 100 );
		expect( rect.top ).toBeCloseTo( 50 );
		expect( rect.width ).toBeCloseTo( 400 );
		expect( rect.height ).toBeCloseTo( 200 );
		expect( ranges.left.minValue ).toBe( 0 );
		expect( ranges.left.maxValue ).toBeCloseTo( 600 );
		expect( ranges.top.maxValue ).toBeCloseTo( 300 );
		expect( ranges.width.minValue ).toBe( 1 );
		expect( ranges.width.maxValue ).toBeCloseTo( 900 );
		expect( ranges.height.maxValue ).toBeCloseTo( 450 );
	} );

	it( 'lets a crop within a pixel of an edge run the full way from it', () => {
		const { ready, session } = setup();
		act( () =>
			session().applyImageEdit( { crop: { ...CROP, x: 0.0004 } } )
		);

		expect( ready().ranges.width.maxValue ).toBe( 1000 );
	} );

	it( 'keeps positions inside the image under a fine rotation', () => {
		const { ready, session } = setup();
		act( () => session().imageEditor.setRotation( 10 ) );

		const { rect, ranges } = ready();
		expect( ranges.left.minValue ).toBe( 0 );
		expect( ranges.top.minValue ).toBe( 0 );
		expect( rect.left ).toBeGreaterThanOrEqual( 0 );
		expect( rect.top ).toBeGreaterThanOrEqual( 0 );
	} );

	it( 'flags width and height as not editable when freeform is off', () => {
		const { ready } = setup( { freeformCrop: false } );

		expect( ready().ranges.width.isEditable ).toBe( false );
		expect( ready().ranges.height.isEditable ).toBe( false );
	} );

	it( 'applies a width edit as one undo step', () => {
		const { ready, session } = setup();

		act( () => ready().onEdit( 'width', 600 ) );

		expect( getOutputSize( session().imageEditor.state ) ).toEqual( {
			width: 600,
			height: 500,
		} );

		act( () => session().undo() );

		expect( getOutputSize( session().imageEditor.state ) ).toEqual( {
			width: 1000,
			height: 500,
		} );
		expect( session().hasUndo ).toBe( false );
	} );

	it( 'holds a typed value to what the image has room for', () => {
		const { ready, session } = setup();
		act( () => session().applyImageEdit( { crop: CROP } ) );

		act( () => ready().onEdit( 'width', 9999 ) );

		expect( ready().rect.left ).toBeCloseTo( 100 );
		expect( ready().rect.width ).toBeCloseTo( 900 );
	} );

	it( 'moves the other side with the one typed under a locked ratio', () => {
		const { ready, session } = setup();
		act( () => session().setAspectRatioValue( '2' ) );

		const { ranges } = ready();
		expect( ranges.width.maxValue ).toBe( 1000 );
		expect( ranges.height.maxValue ).toBe( 500 );

		act( () => ready().onEdit( 'height', 300 ) );

		expect( getOutputSize( session().imageEditor.state ) ).toEqual( {
			width: 600,
			height: 300,
		} );
	} );

	it( 'previews an edit on the canvas without changing the crop', () => {
		const { result, ready, session } = setup();
		const before = session().imageEditor.state;

		act( () => ready().onPreview( 'width', 600 ) );

		const { preview } = result.current;
		expect( preview?.x ).toBeCloseTo( 0 );
		expect( preview?.y ).toBeCloseTo( 0 );
		expect( preview?.width ).toBeCloseTo( 0.6 );
		expect( preview?.height ).toBeCloseTo( 1 );
		expect( session().imageEditor.state ).toBe( before );

		act( () => ready().onPreview( 'width', null ) );

		expect( result.current.preview ).toBeNull();
	} );

	// Turned 30 degrees, the corners of the rotated image's bounding box
	// are empty, so a crop typed against a corner has to be moved inside.
	// The preview has to show where it ends up, not where it was typed.
	it( 'previews the crop that applying the value produces under a fine rotation', () => {
		const { result, ready, session } = setup();
		act( () => session().imageEditor.setRotation( 30 ) );
		const typed = ready().rect.left;
		expect( typed ).toBeGreaterThan( 1 );

		act( () => ready().onPreview( 'left', 0 ) );
		const preview = result.current.preview;
		act( () => ready().onEdit( 'left', 0 ) );

		const applied = getImageEdit( session().imageEditor.state )?.crop;
		// The editor moved it: it did not land on the 0 that was typed.
		expect( applied?.x ).toBeGreaterThan( 0.01 );
		expect( preview?.x ).toBeCloseTo( applied?.x ?? NaN, 6 );
		expect( preview?.y ).toBeCloseTo( applied?.y ?? NaN, 6 );
		expect( preview?.width ).toBeCloseTo( applied?.width ?? NaN, 6 );
		expect( preview?.height ).toBeCloseTo( applied?.height ?? NaN, 6 );
	} );

	// A crop within a thousandth of the whole image is saved as no crop.
	// The fields read the crop the way a save does, so they cannot show a
	// size the saved image will not have.
	it( 'shows the size a save would produce', () => {
		const { ready, session } = setup();

		act( () => ready().onEdit( 'width', 999.5 ) );

		expect( ready().rect.width ).toBe(
			getOutputSize( session().imageEditor.state )?.width
		);
	} );

	it( 'applies fine rotation, held just inside its range', () => {
		const { ready, session } = setup();

		act( () => ready().fineRotation.onEdit( 12.5 ) );
		expect( session().imageEditor.state.rotation ).toBe( 12.5 );

		act( () => ready().fineRotation.onEdit( 60 ) );
		expect( session().imageEditor.state.rotation ).toBe( 44.99 );
		expect( ready().fineRotation.offset ).toBe( 45 );
	} );

	it( 'groups everything between session start and end into one undo step', () => {
		const { ready, session } = setup();

		act( () => ready().onSessionStart() );
		act( () => ready().fineRotation.onEdit( 5 ) );
		act( () => ready().fineRotation.onEdit( 10 ) );
		act( () => ready().onSessionEnd() );
		act( () => session().undo() );

		expect( session().imageEditor.state.rotation ).toBe( 0 );
	} );
} );
