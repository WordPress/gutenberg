import { describe, expect, it } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useInternalImageEditor } from '../use-image-editor';
import { useCropGeometry } from '../use-crop-geometry';
import type { InternalImageEditorState } from '../../../core/types';

const IMAGE = {
	src: 'test.jpg',
	naturalWidth: 1000,
	naturalHeight: 500,
};

function renderCropGeometry(
	initialState?: Partial< InternalImageEditorState >
) {
	return renderHook( () => {
		const controller = useInternalImageEditor( { initialState } );
		return { controller, geometry: useCropGeometry( controller ) };
	} );
}

describe( 'useCropGeometry', () => {
	it( 'is not ready before an image loads', () => {
		const { result } = renderCropGeometry();

		expect( result.current.geometry.isReady ).toBe( false );
		expect( result.current.geometry.rect ).toBeNull();
		expect( result.current.geometry.imageBounds ).toBeNull();
		expect( result.current.geometry.sourceRegion ).toBeNull();
	} );

	// The canvas is never rendered here: the bounds come back as fractions
	// of the view, so the canvas size cancels out and the hook works in a
	// sidebar panel that sits nowhere near the canvas.
	it( 'reports the crop in source pixels with no canvas mounted', () => {
		const { result } = renderCropGeometry( {
			image: IMAGE,
			cropRect: { x: 0.2, y: 0.2, width: 0.4, height: 0.4 },
		} );

		const { geometry } = result.current;
		expect( geometry.isReady ).toBe( true );
		expect( geometry.rect?.left ).toBeCloseTo( 200 );
		expect( geometry.rect?.top ).toBeCloseTo( 100 );
		expect( geometry.rect?.width ).toBeCloseTo( 400 );
		expect( geometry.rect?.height ).toBeCloseTo( 200 );
		expect( geometry.imageBounds?.maxRight ).toBeCloseTo( 1000 );
		expect( geometry.imageBounds?.minWidth ).toBeCloseTo( 50 );
		expect( geometry.sourceRegion?.width ).toBeCloseTo( 400 );
	} );

	it( 'follows the crop as it changes', () => {
		const { result } = renderCropGeometry( {
			image: IMAGE,
			cropRect: { x: 0.2, y: 0.2, width: 0.4, height: 0.4 },
		} );

		act( () => {
			result.current.controller.setCropRect( {
				x: 0.1,
				y: 0.1,
				width: 0.5,
				height: 0.5,
			} );
		} );

		expect( result.current.geometry.rect?.left ).toBeCloseTo( 100 );
		expect( result.current.geometry.rect?.width ).toBeCloseTo( 500 );
	} );
} );
