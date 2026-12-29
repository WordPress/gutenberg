import { describe, expect, it } from 'vitest';
import type { InternalImageEditorState, Size } from '../types';
import { ABSOLUTE_MIN_ZOOM, DEFAULT_STATE, MAX_ZOOM } from '../constants';
import {
	areImageEditorStatesEqual,
	clearDisallowedEdits,
	imageEditorReducer,
	enforceContainment,
	isStateDirty,
} from '../state';
import { computeInscribedRect } from '../crop-rect';
import { getMaxZoom, getMinZoom } from '../containment';
import { getOutputSize } from '../../get-output-size';
import {
	createCamera,
	screenToWorld,
	getVisibleBounds,
	getImageFit,
} from '../camera';

const IMAGE: Size = { width: 1600, height: 900 };
const PORTRAIT_IMAGE: Size = { width: 900, height: 1600 };
const CONTAINER: Size = { width: 800, height: 600 };

function makeState(
	overrides: Partial< InternalImageEditorState > = {}
): InternalImageEditorState {
	const merged = {
		...DEFAULT_STATE,
		image: {
			src: 'test.jpg',
			naturalWidth: IMAGE.width,
			naturalHeight: IMAGE.height,
		},
		...overrides,
	};
	// Default base fields to the live values so tests setting `zoom`,
	// `crop`, or `rotation` represent a user who explicitly committed
	// to that pose. Tests that want to exercise base/live divergence
	// can set the base fields explicitly in overrides.
	if ( overrides.baseZoom === undefined ) {
		merged.baseZoom = merged.zoom;
	}
	if ( overrides.basePan === undefined ) {
		merged.basePan = { x: merged.pan.x, y: merged.pan.y };
	}
	if ( overrides.baseRotation === undefined ) {
		merged.baseRotation = merged.rotation;
	}
	return merged;
}

/**
 * Get the world-space region visible through the crop rect.
 *
 * Projects the four crop-rect corners from screen space back to
 * normalized world space [0,1], returning the axis-aligned bounding
 * box. This tells us exactly what part of the image the user sees
 * inside the crop area.
 *
 * @param state         The editor state to inspect.
 * @param imageSize     The natural image dimensions.
 * @param containerSize The container dimensions.
 * @return The world-space AABB of the visible region.
 */
function getCropWorldRegion(
	state: InternalImageEditorState,
	imageSize: Size,
	containerSize: Size
): { minX: number; minY: number; maxX: number; maxY: number } {
	const camera = createCamera( state, containerSize, imageSize );

	// Build base camera (zero pan, zoom=1) for stencil positioning.
	const baseCamera = createCamera(
		{ ...state, pan: { x: 0, y: 0 }, zoom: 1 },
		containerSize,
		imageSize
	);
	const vb = getVisibleBounds( baseCamera );
	const cr = state.cropRect;

	// Stencil corners in screen space.
	const corners: { x: number; y: number }[] = [
		{ x: vb.left + cr.x * vb.width, y: vb.top + cr.y * vb.height },
		{
			x: vb.left + ( cr.x + cr.width ) * vb.width,
			y: vb.top + cr.y * vb.height,
		},
		{
			x: vb.left + ( cr.x + cr.width ) * vb.width,
			y: vb.top + ( cr.y + cr.height ) * vb.height,
		},
		{
			x: vb.left + cr.x * vb.width,
			y: vb.top + ( cr.y + cr.height ) * vb.height,
		},
	];

	// Map to world space via inverse camera.
	const worldPoints = corners.map( ( c ) => screenToWorld( camera, c ) );
	return {
		minX: Math.min( ...worldPoints.map( ( p ) => p.x ) ),
		minY: Math.min( ...worldPoints.map( ( p ) => p.y ) ),
		maxX: Math.max( ...worldPoints.map( ( p ) => p.x ) ),
		maxY: Math.max( ...worldPoints.map( ( p ) => p.y ) ),
	};
}

describe( 'enforceContainment', () => {
	it( 'is nearly a no-op at default state', () => {
		const state = makeState();
		const result = enforceContainment( state );
		// Floating-point epsilon may introduce tiny drift (~1e-9),
		// so we check closeness rather than reference equality.
		expect( result.pan.x ).toBeCloseTo( 0, 5 );
		expect( result.pan.y ).toBeCloseTo( 0, 5 );
		expect( result.zoom ).toBeCloseTo( 1, 5 );
		expect( result.cropRect ).toEqual( state.cropRect );
	} );

	it( 'keeps zoom at the absolute minimum for a degenerate crop rect', () => {
		// A degenerate crop has coverage minimum 0; the floor must come
		// from ABSOLUTE_MIN_ZOOM. Use a sub-floor (but >EPSILON) zoom so
		// sanitization doesn't bump it to 1 before restrictPanZoom runs.
		const state = makeState( {
			cropRect: { x: 0.5, y: 0.5, width: 0, height: 0 },
			zoom: ABSOLUTE_MIN_ZOOM / 2,
		} );
		const result = enforceContainment( state );

		expect( result.zoom ).toBe( ABSOLUTE_MIN_ZOOM );
	} );

	it( 'bumps zoom before shrinking crop for small rotation', () => {
		const state = makeState( {
			rotation: 15,
			zoom: 1,
		} );
		const result = enforceContainment( state );
		// Zoom should be bumped to cover the rotated image.
		expect( result.zoom ).toBeGreaterThan( 1 );
		// Crop rect should remain full size (zoom was bumped instead of shrinking crop).
		expect( result.cropRect.width ).toBeCloseTo( 1, 2 );
		expect( result.cropRect.height ).toBeCloseTo( 1, 2 );
	} );

	it( 'returns same reference when nothing changes', () => {
		const state = makeState( { zoom: 2 } );
		const enforced = enforceContainment( state );
		const enforced2 = enforceContainment( enforced );
		expect( enforced2 ).toBe( enforced );
	} );
} );

describe( 'isStateDirty', () => {
	it( 'ignores floating-point noise from containment math', () => {
		const initial = makeState();
		const current = makeState( {
			pan: { x: initial.pan.x, y: initial.pan.y + 2e-8 },
		} );

		expect( isStateDirty( current, initial ) ).toBe( false );
	} );

	it( 'detects visible editor state changes', () => {
		const initial = makeState();
		const current = makeState( {
			pan: { x: initial.pan.x, y: initial.pan.y + 0.01 },
		} );

		expect( isStateDirty( current, initial ) ).toBe( true );
	} );
} );

describe( 'imageEditorReducer — SETTLE_CROP', () => {
	/**
	 * Assert that the world-space region visible through the crop is
	 * the same before and after SETTLE_CROP, within a tolerance.
	 *
	 * @param before    State before settle.
	 * @param after     State after settle.
	 * @param tolerance Allowed difference per axis (default 0.02).
	 */
	function expectSameVisibleRegion(
		before: InternalImageEditorState,
		after: InternalImageEditorState,
		tolerance = 0.02
	) {
		const regionBefore = getCropWorldRegion( before, IMAGE, CONTAINER );
		const regionAfter = getCropWorldRegion( after, IMAGE, CONTAINER );

		expect( regionAfter.minX ).toBeCloseTo(
			regionBefore.minX,
			-Math.log10( tolerance )
		);
		expect( regionAfter.minY ).toBeCloseTo(
			regionBefore.minY,
			-Math.log10( tolerance )
		);
		expect( regionAfter.maxX ).toBeCloseTo(
			regionBefore.maxX,
			-Math.log10( tolerance )
		);
		expect( regionAfter.maxY ).toBeCloseTo(
			regionBefore.maxY,
			-Math.log10( tolerance )
		);
	}

	it( 'preserves image selection for a centered small crop', () => {
		const state = makeState( {
			cropRect: { x: 0.25, y: 0.25, width: 0.5, height: 0.5 },
			zoom: 1,
			pan: { x: 0, y: 0 },
		} );
		const settled = imageEditorReducer( state, { type: 'SETTLE_CROP' } );

		// Crop rect should expand to fill the visual area.
		expect( settled.cropRect.width ).toBeGreaterThan( 0.9 );
		// Zoom should increase to compensate for the larger crop.
		expect( settled.zoom ).toBeGreaterThan( state.zoom );
		// The same image region should be visible.
		expectSameVisibleRegion( state, settled );
	} );

	it( 'preserves image selection for an off-center crop', () => {
		const state = makeState( {
			cropRect: { x: 0.1, y: 0.1, width: 0.4, height: 0.3 },
			zoom: 1.5,
			pan: { x: 0.05, y: -0.02 },
		} );
		const settled = imageEditorReducer( state, { type: 'SETTLE_CROP' } );

		expect( settled.zoom ).toBeGreaterThan( 0 );
		expectSameVisibleRegion( state, settled );
	} );

	it( 'preserves image selection for a wide crop (landscape)', () => {
		// Wide crop: fills width, short in height.
		const state = makeState( {
			cropRect: { x: 0.0, y: 0.3, width: 1.0, height: 0.4 },
			zoom: 1,
			pan: { x: 0, y: 0 },
		} );
		const settled = imageEditorReducer( state, { type: 'SETTLE_CROP' } );

		// Aspect ratio of crop should be preserved.
		const ratioBefore = state.cropRect.width / state.cropRect.height;
		const ratioAfter = settled.cropRect.width / settled.cropRect.height;
		expect( ratioAfter ).toBeCloseTo( ratioBefore, 2 );

		expectSameVisibleRegion( state, settled );
	} );

	it( 'preserves image selection for a tall crop (portrait)', () => {
		const state = makeState( {
			cropRect: { x: 0.3, y: 0.0, width: 0.4, height: 1.0 },
			zoom: 1,
			pan: { x: 0, y: 0 },
		} );
		const settled = imageEditorReducer( state, { type: 'SETTLE_CROP' } );

		const ratioBefore = state.cropRect.width / state.cropRect.height;
		const ratioAfter = settled.cropRect.width / settled.cropRect.height;
		expect( ratioAfter ).toBeCloseTo( ratioBefore, 2 );

		expectSameVisibleRegion( state, settled );
	} );

	it( 'preserves image selection after zoom + off-center crop', () => {
		const state = makeState( {
			cropRect: { x: 0.05, y: 0.2, width: 0.6, height: 0.5 },
			zoom: 2,
			pan: { x: 0.1, y: -0.05 },
		} );
		const settled = imageEditorReducer( state, { type: 'SETTLE_CROP' } );

		expect( settled.zoom ).toBeGreaterThan( 0 );
		expectSameVisibleRegion( state, settled );
	} );

	it( 'preserves image selection with rotation', () => {
		// After rotation, the user resizes the crop. Settle should still
		// preserve what they see.
		const state = makeState( {
			cropRect: { x: 0.2, y: 0.2, width: 0.6, height: 0.6 },
			zoom: 1.3,
			rotation: 20,
			pan: { x: 0, y: 0 },
		} );
		const settled = imageEditorReducer( state, { type: 'SETTLE_CROP' } );

		expect( settled.zoom ).toBeGreaterThan( 0 );
		expectSameVisibleRegion( state, settled );
	} );

	it( 'caps zoom at MAX_ZOOM for tight crops and keeps the visible region', () => {
		// A 5% crop at zoom=1 would otherwise settle to zoom=20 (1/0.05),
		// pushing state past the user-facing zoom cap and breaking wheel
		// and slider interactions that clamp to MAX_ZOOM. With the cap,
		// the post-settle crop is smaller than the viewport but the
		// content the user framed is preserved.
		const state = makeState( {
			cropRect: { x: 0.4, y: 0.4, width: 0.05, height: 0.05 },
			zoom: 1,
			pan: { x: 0, y: 0 },
		} );
		const settled = imageEditorReducer( state, { type: 'SETTLE_CROP' } );

		expect( settled.zoom ).toBeCloseTo( MAX_ZOOM, 5 );
		// The scale was capped at MAX_ZOOM/zoom (=10), not at the uncapped
		// fit scale of 20 — so the new crop is 5% × 10 = 50% of the viewport,
		// not 100%.
		expect( settled.cropRect.width ).toBeCloseTo( 0.5, 5 );
		expect( settled.cropRect.height ).toBeCloseTo( 0.5, 5 );
		expectSameVisibleRegion( state, settled );
	} );

	it( 'allows a fine-rotated tall portrait crop to settle below 1x zoom', () => {
		const state = makeState( {
			image: {
				src: 'portrait.jpg',
				naturalWidth: PORTRAIT_IMAGE.width,
				naturalHeight: PORTRAIT_IMAGE.height,
			},
			cropRect: { x: 0.46, y: -0.02, width: 0.08, height: 1.04 },
			rotation: 19,
			zoom: 1,
			pan: { x: 0, y: 0 },
		} );
		const settled = imageEditorReducer( state, { type: 'SETTLE_CROP' } );

		expect( settled.cropRect.height ).toBeCloseTo( 1, 5 );
		expect( settled.zoom ).toBeLessThan( 1 );
		expect( settled.zoom ).toBeGreaterThan( 0.95 );

		const regionBefore = getCropWorldRegion(
			state,
			PORTRAIT_IMAGE,
			CONTAINER
		);
		const regionAfter = getCropWorldRegion(
			settled,
			PORTRAIT_IMAGE,
			CONTAINER
		);
		expect( regionAfter.minX ).toBeCloseTo( regionBefore.minX, 1 );
		expect( regionAfter.minY ).toBeCloseTo( regionBefore.minY, 1 );
		expect( regionAfter.maxX ).toBeCloseTo( regionBefore.maxX, 1 );
		expect( regionAfter.maxY ).toBeCloseTo( regionBefore.maxY, 1 );
	} );

	it( 'is a no-op when crop is already full-sized and centered', () => {
		const state = makeState( {
			cropRect: { x: 0, y: 0, width: 1, height: 1 },
			zoom: 1,
			pan: { x: 0, y: 0 },
		} );
		const settled = imageEditorReducer( state, { type: 'SETTLE_CROP' } );

		// Crop should remain the same.
		expect( settled.cropRect.x ).toBeCloseTo( 0, 5 );
		expect( settled.cropRect.y ).toBeCloseTo( 0, 5 );
		expect( settled.cropRect.width ).toBeCloseTo( 1, 5 );
		expect( settled.cropRect.height ).toBeCloseTo( 1, 5 );
		expect( settled.zoom ).toBeCloseTo( 1, 5 );
	} );

	it( 'preserves image selection across 50 random crop/zoom/pan combos', () => {
		for ( let i = 0; i < 50; i++ ) {
			// Generate deterministic-ish crop rects in the preservation
			// regime. Capped zoom behavior is covered by a dedicated test.
			const cropW = 0.4 + ( ( i * 7 ) % 6 ) / 10;
			const cropH = 0.4 + ( ( i * 11 ) % 6 ) / 10;
			const cropX = Math.min( ( ( i * 3 ) % 10 ) / 10, 1 - cropW );
			const cropY = Math.min( ( ( i * 5 ) % 10 ) / 10, 1 - cropH );
			const zoom = 1 + ( ( i * 13 ) % 12 ) / 10;
			const panX = ( ( ( i * 17 ) % 20 ) - 10 ) / 100;
			const panY = ( ( ( i * 19 ) % 20 ) - 10 ) / 100;

			const state = enforceContainment(
				makeState( {
					cropRect: {
						x: cropX,
						y: cropY,
						width: cropW,
						height: cropH,
					},
					zoom,
					pan: { x: panX, y: panY },
				} )
			);

			const settled = imageEditorReducer( state, {
				type: 'SETTLE_CROP',
			} );

			const expectedUncappedZoom =
				state.zoom /
				Math.max( state.cropRect.width, state.cropRect.height );
			expect( expectedUncappedZoom ).toBeLessThanOrEqual( MAX_ZOOM );

			const regionBefore = getCropWorldRegion( state, IMAGE, CONTAINER );
			const regionAfter = getCropWorldRegion( settled, IMAGE, CONTAINER );

			const dx = Math.abs( regionAfter.minX - regionBefore.minX );
			const dy = Math.abs( regionAfter.minY - regionBefore.minY );
			const dw = Math.abs(
				regionAfter.maxX -
					regionAfter.minX -
					( regionBefore.maxX - regionBefore.minX )
			);
			const dh = Math.abs(
				regionAfter.maxY -
					regionAfter.minY -
					( regionBefore.maxY - regionBefore.minY )
			);

			// Allow 3% tolerance — enforceContainment may nudge
			// things slightly when the crop is near image edges.
			const tol = 0.03;
			expect( dx ).toBeLessThanOrEqual( tol );
			expect( dy ).toBeLessThanOrEqual( tol );
			expect( dw ).toBeLessThanOrEqual( tol );
			expect( dh ).toBeLessThanOrEqual( tol );
		}
	} );

	it( 'diagonal corner drag: small crop settles accurately', () => {
		// Simulate dragging SE corner diagonally inward to make a small crop.
		// Start with full crop, drag to 30% x 30%.
		const afterDrag = enforceContainment(
			makeState( {
				cropRect: { x: 0.0, y: 0.0, width: 0.3, height: 0.3 },
				zoom: 1,
				pan: { x: 0, y: 0 },
			} )
		);

		const settled = imageEditorReducer( afterDrag, {
			type: 'SETTLE_CROP',
		} );

		// The settled crop should fill the visual area.
		expect(
			Math.max( settled.cropRect.width, settled.cropRect.height )
		).toBeCloseTo( 1, 1 );

		// The visible image region should be preserved.
		const regionBefore = getCropWorldRegion( afterDrag, IMAGE, CONTAINER );
		const regionAfter = getCropWorldRegion( settled, IMAGE, CONTAINER );

		// Width/height of the visible region should match.
		const wBefore = regionBefore.maxX - regionBefore.minX;
		const hBefore = regionBefore.maxY - regionBefore.minY;
		const wAfter = regionAfter.maxX - regionAfter.minX;
		const hAfter = regionAfter.maxY - regionAfter.minY;
		expect( wAfter ).toBeCloseTo( wBefore, 1 );
		expect( hAfter ).toBeCloseTo( hBefore, 1 );

		// Position should match.
		expect( regionAfter.minX ).toBeCloseTo( regionBefore.minX, 1 );
		expect( regionAfter.minY ).toBeCloseTo( regionBefore.minY, 1 );
	} );

	it( 'diagonal corner drag from NW: off-center small crop settles accurately', () => {
		// Dragging NW corner inward — crop ends up at bottom-right.
		const afterDrag = enforceContainment(
			makeState( {
				cropRect: { x: 0.5, y: 0.5, width: 0.4, height: 0.4 },
				zoom: 1,
				pan: { x: 0, y: 0 },
			} )
		);

		const settled = imageEditorReducer( afterDrag, {
			type: 'SETTLE_CROP',
		} );

		const regionBefore = getCropWorldRegion( afterDrag, IMAGE, CONTAINER );
		const regionAfter = getCropWorldRegion( settled, IMAGE, CONTAINER );

		const wBefore = regionBefore.maxX - regionBefore.minX;
		const hBefore = regionBefore.maxY - regionBefore.minY;
		const wAfter = regionAfter.maxX - regionAfter.minX;
		const hAfter = regionAfter.maxY - regionAfter.minY;
		expect( wAfter ).toBeCloseTo( wBefore, 1 );
		expect( hAfter ).toBeCloseTo( hBefore, 1 );
		expect( regionAfter.minX ).toBeCloseTo( regionBefore.minX, 1 );
		expect( regionAfter.minY ).toBeCloseTo( regionBefore.minY, 1 );
	} );

	it( 'diagonal drag to very small crop does not over-zoom', () => {
		// Extreme case: 10% crop. Zoom should be ~10x (or capped at MAX_ZOOM).
		const afterDrag = enforceContainment(
			makeState( {
				cropRect: { x: 0.45, y: 0.45, width: 0.1, height: 0.1 },
				zoom: 1,
				pan: { x: 0, y: 0 },
			} )
		);

		const settled = imageEditorReducer( afterDrag, {
			type: 'SETTLE_CROP',
		} );

		// Zoom should be proportional to 1/0.1 = 10.
		// But MAX_ZOOM may cap it.
		expect( settled.zoom ).toBeLessThanOrEqual( 10 );
		expect( settled.zoom ).toBeGreaterThan( 5 );

		const regionBefore = getCropWorldRegion( afterDrag, IMAGE, CONTAINER );
		const regionAfter = getCropWorldRegion( settled, IMAGE, CONTAINER );
		const wBefore = regionBefore.maxX - regionBefore.minX;
		const wAfter = regionAfter.maxX - regionAfter.minX;
		expect( wAfter ).toBeCloseTo( wBefore, 1 );
	} );

	it( 'caps settle zoom for crops smaller than the maximum zoom can preserve', () => {
		const afterDrag = enforceContainment(
			makeState( {
				cropRect: { x: 0.475, y: 0.475, width: 0.05, height: 0.05 },
				zoom: 1,
				pan: { x: 0, y: 0 },
			} )
		);

		const settled = imageEditorReducer( afterDrag, {
			type: 'SETTLE_CROP',
		} );

		expect( settled.zoom ).toBe( MAX_ZOOM );

		const regionAfter = getCropWorldRegion( settled, IMAGE, CONTAINER );
		expect( regionAfter.minX ).toBeGreaterThanOrEqual( -0.001 );
		expect( regionAfter.minY ).toBeGreaterThanOrEqual( -0.001 );
		expect( regionAfter.maxX ).toBeLessThanOrEqual( 1.001 );
		expect( regionAfter.maxY ).toBeLessThanOrEqual( 1.001 );
	} );
} );

describe( 'imageEditorReducer — SET_ZOOM_AT_POINT', () => {
	it( 'focal-point zoom preserves the focal point position', () => {
		const state = makeState( { zoom: 1, pan: { x: 0, y: 0 } } );
		const { elementSize, visualSize } = getImageFit( CONTAINER, IMAGE, 0 );

		// Simulate focal point at top-left quarter of the container.
		const focalScreenX = CONTAINER.width * 0.25;
		const focalScreenY = CONTAINER.height * 0.25;

		// Compute what world point is under the focal point before zoom.
		const cameraBefore = createCamera( state, CONTAINER, elementSize );
		const worldBefore = screenToWorld( cameraBefore, {
			x: focalScreenX,
			y: focalScreenY,
		} );

		// Apply focal-point zoom using the same formula as the interaction controller.
		const newZoom = 2;
		const visSize = visualSize;
		const fx = focalScreenX - CONTAINER.width / 2;
		const fy = focalScreenY - CONTAINER.height / 2;
		const zoomRatio = 1 - newZoom / state.zoom;
		const focalNormX = fx / visSize.width;
		const focalNormY = fy / visSize.height;
		const newCropX = state.pan.x + ( focalNormX - state.pan.x ) * zoomRatio;
		const newCropY = state.pan.y + ( focalNormY - state.pan.y ) * zoomRatio;

		const zoomed = imageEditorReducer( state, {
			type: 'SET_ZOOM_AT_POINT',
			payload: { zoom: newZoom, pan: { x: newCropX, y: newCropY } },
		} );

		// Compute what world point is under the focal point after zoom.
		const cameraAfter = createCamera( zoomed, CONTAINER, elementSize );
		const worldAfter = screenToWorld( cameraAfter, {
			x: focalScreenX,
			y: focalScreenY,
		} );

		// The same world point should be under the cursor.
		expect( worldAfter.x ).toBeCloseTo( worldBefore.x, 1 );
		expect( worldAfter.y ).toBeCloseTo( worldBefore.y, 1 );
	} );
} );

describe( 'imageEditorReducer — minCropSize', () => {
	// A full crop of the 1600 by 900 image: 400 pixels tall is reached at
	// zoom 900 / 400 = 2.25, before 400 pixels wide at zoom 4.
	const MIN = { width: 400, height: 400 };

	it( 'getMaxZoom is the zoom at which the crop captures the minimum', () => {
		expect( getMaxZoom( makeState(), MIN ) ).toBeCloseTo( 2.25, 6 );
		expect(
			getMaxZoom(
				makeState( {
					cropRect: { x: 0.25, y: 0, width: 0.5, height: 1 },
				} ),
				MIN
			)
		).toBeCloseTo( 2, 6 );
	} );

	it( 'getMaxZoom is MAX_ZOOM without a minimum or an image', () => {
		expect( getMaxZoom( makeState() ) ).toBe( MAX_ZOOM );
		expect( getMaxZoom( makeState( { image: null } ), MIN ) ).toBe(
			MAX_ZOOM
		);
	} );

	it( 'getMaxZoom reads a minimum larger than the image as the image', () => {
		expect(
			getMaxZoom( makeState(), { width: 5000, height: 5000 } )
		).toBeCloseTo( 1, 6 );
	} );

	it( 'getMaxZoom never drops below the coverage minimum', () => {
		const state = makeState( {
			cropRect: { x: 0.45, y: 0.45, width: 0.1, height: 0.1 },
		} );
		expect( getMaxZoom( state, { width: 1600, height: 900 } ) ).toBe(
			getMinZoom( state )
		);
	} );

	it( 'SET_ZOOM stops where the crop would capture fewer pixels', () => {
		const next = imageEditorReducer(
			makeState(),
			{ type: 'SET_ZOOM', payload: 5 },
			{ minCropSize: MIN }
		);
		expect( next.zoom ).toBeCloseTo( 2.25, 6 );
		expect( getOutputSize( next )!.height ).toBeCloseTo( 400, 6 );
	} );

	it( 'SET_ZOOM_AT_POINT stops at the same zoom', () => {
		const next = imageEditorReducer(
			makeState(),
			{
				type: 'SET_ZOOM_AT_POINT',
				payload: { zoom: 5, pan: { x: 0.2, y: 0.1 } },
			},
			{ minCropSize: MIN }
		);
		expect( next.zoom ).toBeCloseTo( 2.25, 6 );
		expect( getOutputSize( next )!.height ).toBeCloseTo( 400, 6 );
	} );

	it( 'a minimum larger than the image allows no zoom in', () => {
		const next = imageEditorReducer(
			makeState(),
			{ type: 'SET_ZOOM', payload: 3 },
			{ minCropSize: { width: 5000, height: 5000 } }
		);
		expect( next.zoom ).toBeCloseTo( 1, 6 );
	} );

	it( 'zooms as before without a minimum', () => {
		const next = imageEditorReducer( makeState(), {
			type: 'SET_ZOOM',
			payload: 5,
		} );
		expect( next.zoom ).toBe( 5 );
	} );
} );

describe( 'imageEditorReducer — allowRotation and allowFlip', () => {
	const off = { allowRotation: false, allowFlip: false };

	it.each( [
		{ type: 'SET_ROTATION', payload: 30 },
		{ type: 'SNAP_ROTATE_90', payload: { direction: 1 } },
		{ type: 'SET_FLIP', payload: { horizontal: true, vertical: false } },
	] as const )( 'ignores $type when not allowed', ( action ) => {
		const state = makeState();
		expect( imageEditorReducer( state, action, off ) ).toBe( state );
		expect( imageEditorReducer( state, action ) ).not.toBe( state );
	} );

	it( 'clearDisallowedEdits clears what is not allowed and keeps the rest', () => {
		const state = makeState( {
			rotation: 90,
			flip: { horizontal: true, vertical: false },
			cropRect: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 },
		} );
		const cleared = clearDisallowedEdits( state, off );
		expect( cleared.rotation ).toBe( 0 );
		expect( cleared.baseRotation ).toBe( 0 );
		expect( cleared.flip ).toEqual( {
			horizontal: false,
			vertical: false,
		} );
		expect( cleared.cropRect ).toEqual( state.cropRect );
		expect( getOutputSize( cleared ) ).toEqual( {
			width: 800,
			height: 450,
		} );

		// Clearing a flip from a fine-rotated state commits the contained
		// pose as the base, so the next fine rotation does not jump.
		const tilted = makeState( {
			rotation: 30,
			flip: { horizontal: true, vertical: false },
			pan: { x: 0, y: -0.05 },
			cropRect: { x: 0.1, y: 0.1, width: 0.8, height: 0.8 },
		} );
		const unflipped = clearDisallowedEdits( tilted, { allowFlip: false } );
		expect( unflipped.basePan ).toEqual( unflipped.pan );
		expect( unflipped.baseZoom ).toBe( unflipped.zoom );
		const reapplied = imageEditorReducer( unflipped, {
			type: 'SET_ROTATION',
			payload: 30,
		} );
		expect( reapplied.pan.x ).toBeCloseTo( unflipped.pan.x, 6 );
		expect( reapplied.pan.y ).toBeCloseTo( unflipped.pan.y, 6 );

		const onlyFlip = clearDisallowedEdits( state, { allowFlip: false } );
		expect( onlyFlip.rotation ).toBe( 90 );
		expect( onlyFlip.flip ).toEqual( {
			horizontal: false,
			vertical: false,
		} );

		const clean = makeState();
		expect( clearDisallowedEdits( clean, off ) ).toBe( clean );
	} );
} );

describe( 'imageEditorReducer — SNAP_ROTATE_90', () => {
	function makePannedLockedState() {
		const locked = imageEditorReducer(
			makeState( {
				image: {
					src: 'four-by-three.jpg',
					naturalWidth: 1600,
					naturalHeight: 1200,
				},
			} ),
			{ type: 'SET_ASPECT_RATIO', payload: 16 / 9 }
		);
		return imageEditorReducer( locked, {
			type: 'SET_PAN',
			payload: { x: 0, y: 0.1 },
		} );
	}

	it( 'swaps crop width and height around the same center', () => {
		const state = makeState( {
			cropRect: { x: 0.1, y: 0.2, width: 0.6, height: 0.4 },
		} );
		const centerBefore = {
			x: state.cropRect.x + state.cropRect.width / 2,
			y: state.cropRect.y + state.cropRect.height / 2,
		};

		const rotated = imageEditorReducer( state, {
			type: 'SNAP_ROTATE_90',
			payload: { direction: 1 },
		} );

		const centerAfter = {
			x: rotated.cropRect.x + rotated.cropRect.width / 2,
			y: rotated.cropRect.y + rotated.cropRect.height / 2,
		};

		// Center should be preserved.
		expect( centerAfter.x ).toBeCloseTo( centerBefore.x, 2 );
		expect( centerAfter.y ).toBeCloseTo( centerBefore.y, 2 );

		// Rotation should advance by 90.
		expect( rotated.rotation ).toBe( 90 );
	} );

	it( 'rotates pan 90° CW so framed content stays framed', () => {
		const state = makeState( {
			zoom: 2,
			pan: { x: 0.1, y: 0.2 },
		} );

		const rotated = imageEditorReducer( state, {
			type: 'SNAP_ROTATE_90',
			payload: { direction: 1 },
		} );

		// CW rotation: (px, py) → (-py, px)
		expect( rotated.pan.x ).toBeCloseTo( -0.2, 5 );
		expect( rotated.pan.y ).toBeCloseTo( 0.1, 5 );
	} );

	it( 'rotates pan 90° CCW in the other direction', () => {
		const state = makeState( {
			zoom: 2,
			pan: { x: 0.1, y: 0.2 },
		} );

		const rotated = imageEditorReducer( state, {
			type: 'SNAP_ROTATE_90',
			payload: { direction: -1 },
		} );

		// CCW rotation: (px, py) → (py, -px)
		expect( rotated.pan.x ).toBeCloseTo( 0.2, 5 );
		expect( rotated.pan.y ).toBeCloseTo( -0.1, 5 );
	} );

	it( 'four CW 90° rotations return pan to the original position', () => {
		const state = makeState( {
			zoom: 2,
			pan: { x: 0.15, y: -0.08 },
		} );
		let result = state;
		for ( let i = 0; i < 4; i++ ) {
			result = imageEditorReducer( result, {
				type: 'SNAP_ROTATE_90',
				payload: { direction: 1 },
			} );
		}
		expect( result.pan.x ).toBeCloseTo( state.pan.x, 5 );
		expect( result.pan.y ).toBeCloseTo( state.pan.y, 5 );
	} );

	it( 'restores a panned locked crop after four turns clamp its intermediate pan', () => {
		let state = makePannedLockedState();
		const originalPan = state.pan;
		for ( let i = 0; i < 4; i++ ) {
			state = imageEditorReducer( state, {
				type: 'SNAP_ROTATE_90',
				payload: { direction: 1 },
			} );
		}
		expect( originalPan.y ).toBeCloseTo( 0.1, 6 );
		expect( state.pan.x ).toBeCloseTo( originalPan.x, 6 );
		expect( state.pan.y ).toBeCloseTo( originalPan.y, 6 );
	} );

	it( 'keeps the remembered pan when an attempted pan hits the boundary', () => {
		let state = makePannedLockedState();
		state = imageEditorReducer( state, {
			type: 'SNAP_ROTATE_90',
			payload: { direction: 1 },
		} );
		const clamped = state;
		state = imageEditorReducer( state, {
			type: 'SET_PAN',
			payload: { x: -0.1, y: 0 },
		} );
		expect( state ).toBe( clamped );
		for ( let i = 0; i < 3; i++ ) {
			state = imageEditorReducer( state, {
				type: 'SNAP_ROTATE_90',
				payload: { direction: 1 },
			} );
		}
		expect( state.pan.y ).toBeCloseTo( 0.1, 6 );
	} );

	it( 'compares the same edit as equal when an unchanged zoom resets the hidden pan', () => {
		let state = makePannedLockedState();
		state = imageEditorReducer( state, {
			type: 'SNAP_ROTATE_90',
			payload: { direction: 1 },
		} );
		const next = imageEditorReducer( state, {
			type: 'SET_ZOOM',
			payload: state.zoom,
		} );

		expect( next.basePan.x ).not.toBeCloseTo( state.basePan.x, 6 );
		expect( areImageEditorStatesEqual( state, next ) ).toBe( true );
	} );

	it( 'restores a panned position after fine rotation and four turns', () => {
		let state = makePannedLockedState();
		state = imageEditorReducer( state, {
			type: 'SET_ROTATION',
			payload: 20,
		} );
		const originalPan = state.pan;
		for ( let i = 0; i < 4; i++ ) {
			state = imageEditorReducer( state, {
				type: 'SNAP_ROTATE_90',
				payload: { direction: 1 },
			} );
		}
		expect( state.rotation ).toBe( 20 );
		expect( state.pan.x ).toBeCloseTo( originalPan.x, 6 );
		expect( state.pan.y ).toBeCloseTo( originalPan.y, 6 );
	} );

	it( 'single-axis flip: direction=+1 means visual CW, so rotation field decreases', () => {
		// `direction` is the visual rotation the caller wants. With a
		// single-axis flip, on-screen rotation is reversed relative to
		// the rotation field, so internally the field decreases by 90°
		// to achieve a visual CW rotation. Pan still rotates by +90° in
		// the visual direction to keep framing.
		const state = makeState( {
			zoom: 2,
			pan: { x: 0.1, y: 0.2 },
			rotation: 0,
			flip: { horizontal: true, vertical: false },
		} );

		const rotated = imageEditorReducer( state, {
			type: 'SNAP_ROTATE_90',
			payload: { direction: 1 },
		} );

		// Field moved 0 → 270 (i.e. -90 normalized).
		expect( rotated.rotation ).toBe( 270 );
		// Pan rotates by +90° CW: (px, py) → (-py, px).
		expect( rotated.pan.x ).toBeCloseTo( -0.2, 5 );
		expect( rotated.pan.y ).toBeCloseTo( 0.1, 5 );
	} );

	it( 'both-axis flip: rotation field advances normally (two flips cancel)', () => {
		const state = makeState( {
			zoom: 2,
			pan: { x: 0.1, y: 0.2 },
			flip: { horizontal: true, vertical: true },
		} );

		const rotated = imageEditorReducer( state, {
			type: 'SNAP_ROTATE_90',
			payload: { direction: 1 },
		} );

		expect( rotated.rotation ).toBe( 90 );
		expect( rotated.pan.x ).toBeCloseTo( -0.2, 5 );
		expect( rotated.pan.y ).toBeCloseTo( 0.1, 5 );
	} );

	it( 'restores the image region after a locked crop is resized and settled', () => {
		let state = imageEditorReducer( makeState(), {
			type: 'SET_ASPECT_RATIO',
			payload: 16 / 9,
		} );
		state = imageEditorReducer( state, {
			type: 'SET_CROP_RECT',
			payload: { x: 0.25, y: 0.25, width: 0.5, height: 0.5 },
		} );
		state = imageEditorReducer( state, { type: 'SETTLE_CROP' } );
		const cropBefore = state.cropRect;
		const outputBefore = getOutputSize( state )!;
		const zoomBefore = state.zoom;
		for ( let i = 0; i < 2; i++ ) {
			state = imageEditorReducer( state, {
				type: 'SNAP_ROTATE_90',
				payload: { direction: 1 },
			} );
		}
		const outputAfter = getOutputSize( state )!;
		expect( state.cropRect.width ).toBeCloseTo( cropBefore.width, 6 );
		expect( state.cropRect.height ).toBeCloseTo( cropBefore.height, 6 );
		expect( state.zoom ).toBeCloseTo( zoomBefore, 6 );
		expect( outputAfter.width ).toBeCloseTo( outputBefore.width, 6 );
		expect( outputAfter.height ).toBeCloseTo( outputBefore.height, 6 );
	} );

	it( 'does not expand a maximum-size crop that was moved off centre', () => {
		let state = imageEditorReducer(
			makeState( {
				image: {
					src: 'portrait.jpg',
					naturalWidth: PORTRAIT_IMAGE.width,
					naturalHeight: PORTRAIT_IMAGE.height,
				},
			} ),
			{ type: 'SET_ASPECT_RATIO', payload: 16 / 9 }
		);
		state = imageEditorReducer( state, {
			type: 'SET_CROP_RECT',
			payload: { ...state.cropRect, y: 0.2 },
		} );
		const turned = imageEditorReducer( state, {
			type: 'SNAP_ROTATE_90',
			payload: { direction: 1 },
		} );

		expect( state.cropRect.width ).toBeCloseTo( 1, 6 );
		expect( state.cropRect.y ).toBeCloseTo( 0.2, 6 );
		expect( turned.cropRect.width ).toBeCloseTo( 900 / 1600, 6 );
		expect( turned.cropRect.width ).toBeLessThan( 1 );
	} );
} );

describe( 'imageEditorReducer — SET_FLIP', () => {
	it( 'mirrors cropRect horizontally on horizontal flip', () => {
		const state = makeState( {
			cropRect: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 },
		} );

		const flipped = imageEditorReducer( state, {
			type: 'SET_FLIP',
			payload: { horizontal: true, vertical: false },
		} );

		// x mirrors: newX = 1 - oldX - width
		expect( flipped.cropRect.x ).toBeCloseTo( 0.6, 5 );
		expect( flipped.cropRect.y ).toBe( 0.2 );
		expect( flipped.cropRect.width ).toBe( 0.3 );
		expect( flipped.cropRect.height ).toBe( 0.4 );
	} );

	it( 'mirrors cropRect vertically on vertical flip', () => {
		const state = makeState( {
			cropRect: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 },
		} );

		const flipped = imageEditorReducer( state, {
			type: 'SET_FLIP',
			payload: { horizontal: false, vertical: true },
		} );

		expect( flipped.cropRect.x ).toBe( 0.1 );
		expect( flipped.cropRect.y ).toBeCloseTo( 0.4, 5 );
		expect( flipped.cropRect.width ).toBe( 0.3 );
		expect( flipped.cropRect.height ).toBe( 0.4 );
	} );

	it( 'mirrors pan horizontally on horizontal flip', () => {
		const state = makeState( {
			zoom: 2,
			pan: { x: 0.15, y: 0.07 },
		} );

		const flipped = imageEditorReducer( state, {
			type: 'SET_FLIP',
			payload: { horizontal: true, vertical: false },
		} );

		expect( flipped.pan.x ).toBeCloseTo( -0.15, 5 );
		expect( flipped.pan.y ).toBeCloseTo( 0.07, 5 );
	} );

	it( 'is its own inverse — two flips return to the original', () => {
		const state = makeState( {
			zoom: 2,
			pan: { x: 0.1, y: -0.05 },
			cropRect: { x: 0.2, y: 0.3, width: 0.5, height: 0.4 },
		} );

		const once = imageEditorReducer( state, {
			type: 'SET_FLIP',
			payload: { horizontal: true, vertical: true },
		} );
		const twice = imageEditorReducer( once, {
			type: 'SET_FLIP',
			payload: { horizontal: false, vertical: false },
		} );

		expect( twice.pan.x ).toBeCloseTo( state.pan.x, 5 );
		expect( twice.pan.y ).toBeCloseTo( state.pan.y, 5 );
		expect( twice.cropRect.x ).toBeCloseTo( state.cropRect.x, 5 );
		expect( twice.cropRect.y ).toBeCloseTo( state.cropRect.y, 5 );
	} );

	it( 'does nothing to cropRect or pan when flip state is unchanged', () => {
		const state = makeState( {
			zoom: 2,
			pan: { x: 0.1, y: 0.2 },
			cropRect: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 },
			flip: { horizontal: true, vertical: false },
		} );

		const result = imageEditorReducer( state, {
			type: 'SET_FLIP',
			payload: { horizontal: true, vertical: false },
		} );

		expect( result.pan.x ).toBeCloseTo( 0.1, 5 );
		expect( result.pan.y ).toBeCloseTo( 0.2, 5 );
		expect( result.cropRect.x ).toBe( 0.1 );
	} );

	it( 'flip is viewport-relative — negates pan axis independent of rotation', () => {
		// With viewport-relative flip, a horizontal flip always negates pan.x
		// regardless of current rotation (same viewport axis gets mirrored).
		const state = makeState( {
			zoom: 2,
			pan: { x: 0.15, y: 0.07 },
			rotation: 90,
		} );

		const flipped = imageEditorReducer( state, {
			type: 'SET_FLIP',
			payload: { horizontal: true, vertical: false },
		} );

		expect( flipped.pan.x ).toBeCloseTo( -0.15, 5 );
		expect( flipped.pan.y ).toBeCloseTo( 0.07, 5 );
	} );
} );

describe( 'imageEditorReducer — SET_ROTATION', () => {
	it( 'rotates pan by the angle delta', () => {
		const state = makeState( {
			zoom: 2,
			pan: { x: 0.1, y: 0 },
			rotation: 0,
		} );

		// 90° rotation via SET_ROTATION: same math as SNAP_ROTATE_90
		// pan: (0.1, 0) → (0, 0.1) after 90° CCW in standard math
		// (positive rotation in our sin/cos convention)
		const rotated = imageEditorReducer( state, {
			type: 'SET_ROTATION',
			payload: 90,
		} );

		// delta = 90°; cos(90°)=0, sin(90°)=1
		// newX = px*0 - py*1 = 0
		// newY = px*1 + py*0 = 0.1
		expect( rotated.pan.x ).toBeCloseTo( 0, 5 );
		expect( rotated.pan.y ).toBeCloseTo( 0.1, 5 );
	} );

	it( 'preserves zoom (no reset)', () => {
		const state = makeState( { zoom: 3, rotation: 0 } );
		const rotated = imageEditorReducer( state, {
			type: 'SET_ROTATION',
			payload: 30,
		} );
		expect( rotated.zoom ).toBeGreaterThanOrEqual( 3 );
	} );

	it( 'small rotation ticks accumulate without drift', () => {
		// Simulate a slider going 0° → 45° in 9 ticks of 5°.
		// SET_ROTATION derives each tick from the fixed basePan (not
		// from the previous tick's potentially-clamped pan), so the
		// stepwise result matches a single 45° rotation exactly.
		const state = makeState( {
			zoom: 2,
			pan: { x: 0.1, y: 0 },
		} );

		let stepwise = state;
		for ( let i = 1; i <= 9; i++ ) {
			stepwise = imageEditorReducer( stepwise, {
				type: 'SET_ROTATION',
				payload: i * 5,
			} );
		}

		const direct = imageEditorReducer( state, {
			type: 'SET_ROTATION',
			payload: 45,
		} );

		expect( stepwise.pan.x ).toBeCloseTo( direct.pan.x, 5 );
		expect( stepwise.pan.y ).toBeCloseTo( direct.pan.y, 5 );
	} );

	it( 'rotating away and back to 0° returns to the exact base pan', () => {
		// Regression test for accumulated-clamp drift: rotating 0° →
		// through various angles → 0° should land at the original
		// pan, even when panned near an edge where containment would
		// have clamped at intermediate angles.
		const state = makeState( {
			zoom: 2,
			pan: { x: 0.1, y: -0.05 },
		} );

		let result = state;
		for ( const angle of [ 10, 25, 40, 45, 30, 15, 0 ] ) {
			result = imageEditorReducer( result, {
				type: 'SET_ROTATION',
				payload: angle,
			} );
		}

		expect( result.pan.x ).toBeCloseTo( state.pan.x, 5 );
		expect( result.pan.y ).toBeCloseTo( state.pan.y, 5 );
		expect( result.zoom ).toBeCloseTo( state.zoom, 5 );
	} );
} );

describe( 'imageEditorReducer — SET_ASPECT_RATIO', () => {
	it( 'stores the ratio and reshapes the crop to the largest box of that ratio', () => {
		const next = imageEditorReducer( makeState(), {
			type: 'SET_ASPECT_RATIO',
			payload: 1,
		} );

		expect( next.aspectRatio ).toBe( 1 );
		expect( next.cropRect ).toEqual( computeInscribedRect( 1, IMAGE ) );
	} );

	it( 'reshapes against the image turned a quarter turn at 90 degrees', () => {
		const next = imageEditorReducer( makeState( { rotation: 90 } ), {
			type: 'SET_ASPECT_RATIO',
			payload: 1,
		} );
		const expected = computeInscribedRect( 1, PORTRAIT_IMAGE );

		expect( next.cropRect.width ).toBeCloseTo( expected.width, 10 );
		expect( next.cropRect.height ).toBeCloseTo( expected.height, 10 );
	} );

	it( 'treats a ratio of zero as free, so it matches an unlocked crop', () => {
		const next = imageEditorReducer( makeState(), {
			type: 'SET_ASPECT_RATIO',
			payload: 0,
		} );

		expect( next.aspectRatio ).toBeUndefined();
		expect( areImageEditorStatesEqual( next, makeState() ) ).toBe( true );
	} );

	it( 'keeps the crop where it is when the ratio is unlocked', () => {
		const cropRect = { x: 0.1, y: 0.2, width: 0.5, height: 0.4 };
		const next = imageEditorReducer(
			makeState( { aspectRatio: 1, cropRect } ),
			{ type: 'SET_ASPECT_RATIO', payload: undefined }
		);

		expect( next.aspectRatio ).toBeUndefined();
		expect( next.cropRect ).toEqual( cropRect );
	} );

	it( 'stores the ratio without reshaping before an image loads', () => {
		const state = makeState( { image: null } );
		const next = imageEditorReducer( state, {
			type: 'SET_ASPECT_RATIO',
			payload: 1,
		} );

		expect( next.aspectRatio ).toBe( 1 );
		expect( next.cropRect ).toEqual( state.cropRect );
	} );

	it( 'fits a full-frame crop to the locked ratio when an image loads', () => {
		const next = imageEditorReducer(
			makeState( { image: null, aspectRatio: 1 } ),
			{
				type: 'SET_IMAGE',
				payload: {
					src: 'test.jpg',
					naturalWidth: IMAGE.width,
					naturalHeight: IMAGE.height,
				},
			}
		);

		expect( next.cropRect ).toEqual( computeInscribedRect( 1, IMAGE ) );
	} );

	it( 'leaves a crop that matches the locked ratio when an image loads', () => {
		// A square on the 16:9 image: 0.3 of the height is 0.16875 of the
		// width.
		const cropRect = { x: 0.2, y: 0.2, width: 0.16875, height: 0.3 };
		const next = imageEditorReducer(
			makeState( { image: null, aspectRatio: 1, cropRect } ),
			{
				type: 'SET_IMAGE',
				payload: {
					src: 'test.jpg',
					naturalWidth: IMAGE.width,
					naturalHeight: IMAGE.height,
				},
			}
		);

		expect( next.cropRect ).toEqual( cropRect );
	} );

	it( 'fits a crop the setter sends to the locked ratio', () => {
		const next = imageEditorReducer( makeState( { aspectRatio: 1 } ), {
			type: 'SET_CROP_RECT',
			payload: { x: 0, y: 0, width: 1, height: 1 },
		} );

		expect( next.aspectRatio ).toBe( 1 );
		expect( next.cropRect.width ).toBeCloseTo(
			computeInscribedRect( 1, IMAGE ).width,
			10
		);
		expect( next.cropRect.height ).toBeCloseTo( 1, 10 );
		expect( next.cropRect.x ).toBeCloseTo(
			computeInscribedRect( 1, IMAGE ).x,
			10
		);
	} );

	it( 'keeps the centre of a crop it fits to the locked ratio', () => {
		const next = imageEditorReducer( makeState( { aspectRatio: 1 } ), {
			type: 'SET_CROP_RECT',
			payload: { x: 0.1, y: 0.2, width: 0.3, height: 0.3 },
		} );

		// Same width and centre, with the height a square needs.
		expect( next.cropRect.width ).toBeCloseTo( 0.3, 10 );
		expect( next.cropRect.height ).toBeCloseTo( 0.3 / 0.5625, 10 );
		expect( next.cropRect.x + next.cropRect.width / 2 ).toBeCloseTo(
			0.25,
			10
		);
		expect( next.cropRect.y + next.cropRect.height / 2 ).toBeCloseTo(
			0.35,
			10
		);
	} );

	it( 'keeps a locked crop square when SET_ROTATION crosses a quarter turn', () => {
		const square = computeInscribedRect( 1, IMAGE );
		const next = imageEditorReducer(
			makeState( { aspectRatio: 1, cropRect: square } ),
			{ type: 'SET_ROTATION', payload: 90 }
		);

		// The view is now the image turned a quarter: 900 wide, 1600 tall.
		expect(
			( next.cropRect.width * PORTRAIT_IMAGE.width ) /
				( next.cropRect.height * PORTRAIT_IMAGE.height )
		).toBeCloseTo( 1, 6 );
		expect( next.cropRect.x + next.cropRect.width / 2 ).toBeCloseTo(
			0.5,
			6
		);
	} );

	it( 'leaves a locked crop alone while SET_ROTATION stays within a quarter turn', () => {
		const square = computeInscribedRect( 1, IMAGE );
		const next = imageEditorReducer(
			makeState( { aspectRatio: 1, cropRect: square } ),
			{ type: 'SET_ROTATION', payload: 30 }
		);

		expect( next.cropRect ).toEqual( square );
	} );

	it( 'fits the crop to a ratio RESET keeps', () => {
		const next = imageEditorReducer(
			makeState( {
				rotation: 30,
				cropRect: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 },
			} ),
			{ type: 'RESET', payload: { aspectRatio: 1 } }
		);

		expect( next.aspectRatio ).toBe( 1 );
		expect( next.cropRect ).toEqual( computeInscribedRect( 1, IMAGE ) );
	} );

	it( 'is unlocked again by RESET', () => {
		const next = imageEditorReducer( makeState( { aspectRatio: 1 } ), {
			type: 'RESET',
		} );

		expect( next.aspectRatio ).toBeUndefined();
	} );

	it( 'counts as a change for history but not for isStateDirty', () => {
		const state = makeState();
		const locked = { ...state, aspectRatio: 1 };

		expect( areImageEditorStatesEqual( state, locked ) ).toBe( false );
		expect( isStateDirty( locked, state ) ).toBe( false );
	} );
} );
