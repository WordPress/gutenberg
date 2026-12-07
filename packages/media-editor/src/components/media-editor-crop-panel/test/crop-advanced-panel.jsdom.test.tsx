import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import CropAdvancedPanel from '../crop-advanced-panel';

const mockSetCropRect = vi.fn();
const mockSetRotation = vi.fn();
const mockSettleCrop = vi.fn();
const mockBeginGesture = vi.fn();
const mockEndGesture = vi.fn();
const mockSetPreviewCropRect = vi.fn();
const mockNormalizedRect = { x: 0, y: 0, width: 1, height: 1 };
const mockDefaultEditorState = {
	image: {
		src: 'test.jpg',
		naturalWidth: 1000,
		naturalHeight: 500,
	},
	rotation: 0,
	flip: {
		horizontal: false,
		vertical: false,
	},
	pan: { x: 0, y: 0 },
	zoom: 1,
	cropRect: { x: 0.1, y: 0.1, width: 0.4, height: 0.4 },
};
const mockDefaultCropGeometry = {
	isReady: true as const,
	rect: {
		left: 100,
		top: 50,
		width: 400,
		height: 200,
		right: 500,
		bottom: 250,
	},
	imageBounds: {
		minLeft: 0,
		minTop: 0,
		maxRight: 1000,
		maxBottom: 500,
		minWidth: 50,
		minHeight: 25,
		maxWidth: 1000,
		maxHeight: 500,
	},
	sourceRegion: {
		x: 500,
		y: 250,
		width: 400,
		height: 200,
		rotation: 0,
		flip: { horizontal: false, vertical: false },
		zoom: 1,
	},
};
type MockCropGeometry = typeof mockDefaultCropGeometry;
type MockEditorState = typeof mockDefaultEditorState;
type MockCropGeometryOverrides = Partial<
	Omit< MockCropGeometry, 'rect' | 'imageBounds' >
> & {
	rect?: Partial< MockCropGeometry[ 'rect' ] >;
	imageBounds?: Partial< MockCropGeometry[ 'imageBounds' ] >;
};
type MockEditorStateOverrides = Partial<
	Omit< MockEditorState, 'image' | 'flip' >
> & {
	image?: Partial< MockEditorState[ 'image' ] >;
	flip?: Partial< MockEditorState[ 'flip' ] >;
};
let mockCropGeometry = mockDefaultCropGeometry;
let mockEditorState = mockDefaultEditorState;
const mockApplyCropEdit = vi.fn( ( rect, field, value ) => {
	const next = { ...rect, [ field ]: value };
	return {
		...next,
		right: next.left + next.width,
		bottom: next.top + next.height,
	};
} );
const mockCropPixelRectToNormalizedRect = vi.fn( () => mockNormalizedRect );
const mockGetCropPixelRect = vi.fn( ( _state, imageSize ) => ( {
	left: 0,
	top: 0,
	width: imageSize.width,
	height: imageSize.height,
	right: imageSize.width,
	bottom: imageSize.height,
} ) );

function setMockCropGeometry( overrides: MockCropGeometryOverrides = {} ) {
	mockCropGeometry = {
		...mockDefaultCropGeometry,
		...overrides,
		rect: {
			...mockDefaultCropGeometry.rect,
			...overrides.rect,
		},
		imageBounds: {
			...mockDefaultCropGeometry.imageBounds,
			...overrides.imageBounds,
		},
	};
}

function setMockEditorState( overrides: MockEditorStateOverrides = {} ) {
	mockEditorState = {
		...mockDefaultEditorState,
		...overrides,
		image: {
			...mockDefaultEditorState.image,
			...overrides.image,
		},
		flip: {
			...mockDefaultEditorState.flip,
			...overrides.flip,
		},
	};
}

vi.mock(
	import( '../../../state' ),
	() =>
		( {
			useMediaEditor: () => ( {
				imageEditor: {
					state: mockEditorState,
					setCropRect: mockSetCropRect,
					setRotation: mockSetRotation,
					settleCrop: mockSettleCrop,
				},
				beginGesture: mockBeginGesture,
				endGesture: mockEndGesture,
			} ),
		} ) as unknown as typeof import( '../../../state' )
);

vi.mock( import( '@wordpress/image-editor' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	applyCropEdit: ( ...args: Parameters< typeof mockApplyCropEdit > ) =>
		mockApplyCropEdit( ...args ),
	cropPixelRectToNormalizedRect: (
		...args: Parameters< typeof mockCropPixelRectToNormalizedRect >
	) => mockCropPixelRectToNormalizedRect( ...args ),
	getCropPixelRect: ( ...args: Parameters< typeof mockGetCropPixelRect > ) =>
		mockGetCropPixelRect( ...args ),
	useCropGeometry: () => mockCropGeometry,
} ) );

vi.mock(
	import( '../../../hooks/use-crop-preview' ),
	() =>
		( {
			useSetCropPreviewRect: () => mockSetPreviewCropRect,
		} ) as unknown as typeof import( '../../../hooks/use-crop-preview' )
);

describe( 'CropAdvancedPanel', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		vi.useRealTimers();
		setMockCropGeometry();
		setMockEditorState();
	} );

	it( 'settles after applying a numeric crop edit', () => {
		render( <CropAdvancedPanel freeformCrop /> );

		fireEvent.click( screen.getByRole( 'button', { name: 'Advanced' } ) );
		const widthInput = screen.getByLabelText( 'Width' );
		fireEvent.focus( widthInput );
		fireEvent.change( widthInput, { target: { value: '600' } } );
		fireEvent.blur( widthInput );

		expect( mockApplyCropEdit ).toHaveBeenCalledWith(
			expect.objectContaining( {
				left: 100,
				top: 50,
				width: 400,
				height: 200,
			} ),
			'width',
			600,
			expect.objectContaining( {
				bounds: expect.objectContaining( {
					maxRight: 1000,
					maxBottom: 500,
				} ),
			} )
		);
		expect( mockSetCropRect ).toHaveBeenCalledWith( mockNormalizedRect );
		expect( mockSettleCrop ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does not apply out-of-range numeric crop drafts before completion', () => {
		render( <CropAdvancedPanel freeformCrop /> );

		fireEvent.click( screen.getByRole( 'button', { name: 'Advanced' } ) );
		const widthInput = screen.getByLabelText( 'Width' );
		fireEvent.focus( widthInput );
		fireEvent.change( widthInput, { target: { value: '1' } } );

		expect( mockSetCropRect ).not.toHaveBeenCalled();
		expect( mockSettleCrop ).not.toHaveBeenCalled();
	} );

	it( 'clamps completed crop edits to the nearest input bound', () => {
		render( <CropAdvancedPanel freeformCrop /> );

		fireEvent.click( screen.getByRole( 'button', { name: 'Advanced' } ) );
		const widthInput = screen.getByLabelText( 'Width' );
		fireEvent.focus( widthInput );
		fireEvent.change( widthInput, { target: { value: '9999' } } );
		fireEvent.blur( widthInput );

		expect( mockApplyCropEdit ).toHaveBeenCalledWith(
			expect.any( Object ),
			'width',
			900,
			expect.objectContaining( {
				bounds: expect.objectContaining( { maxWidth: 1000 } ),
			} )
		);
		expect( mockSetCropRect ).toHaveBeenCalledWith( mockNormalizedRect );
		expect( mockSettleCrop ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does not settle while the user is still typing', () => {
		render( <CropAdvancedPanel freeformCrop /> );

		fireEvent.click( screen.getByRole( 'button', { name: 'Advanced' } ) );
		const widthInput = screen.getByLabelText( 'Width' );
		fireEvent.focus( widthInput );
		fireEvent.change( widthInput, { target: { value: '600' } } );
		fireEvent.change( widthInput, { target: { value: '650' } } );

		// Draft edits update only the preview overlay until completion.
		expect( mockSetPreviewCropRect ).toHaveBeenCalled();
		expect( mockSetCropRect ).not.toHaveBeenCalled();
		expect( mockSettleCrop ).not.toHaveBeenCalled();

		fireEvent.blur( widthInput );

		expect( mockSettleCrop ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'leaves out-of-range crop drafts editable until blur', () => {
		render( <CropAdvancedPanel freeformCrop /> );

		fireEvent.click( screen.getByRole( 'button', { name: 'Advanced' } ) );
		const widthInput = screen.getByLabelText( 'Width' );
		fireEvent.focus( widthInput );
		fireEvent.change( widthInput, { target: { value: '9999' } } );

		// Draft stays exactly as typed; nothing fires until the user signals
		// completion explicitly.
		expect( widthInput ).toHaveValue( 9999 );
		expect( mockSetCropRect ).not.toHaveBeenCalled();
		expect( mockSettleCrop ).not.toHaveBeenCalled();

		fireEvent.blur( widthInput );

		expect( mockApplyCropEdit ).toHaveBeenCalledWith(
			expect.any( Object ),
			'width',
			900,
			expect.objectContaining( {
				bounds: expect.objectContaining( { maxWidth: 1000 } ),
			} )
		);
		expect( mockSettleCrop ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'previews image-bound manual position edits without moving the crop', () => {
		setMockCropGeometry( {
			rect: {
				top: -85,
				bottom: 115,
			},
			imageBounds: {
				minTop: -100,
				maxBottom: 500,
				maxHeight: 600,
			},
		} );
		render( <CropAdvancedPanel freeformCrop /> );

		fireEvent.click( screen.getByRole( 'button', { name: 'Advanced' } ) );
		const topInput = screen.getByLabelText( 'Crop vertical position' );
		fireEvent.focus( topInput );
		fireEvent.change( topInput, { target: { value: '-84' } } );

		expect( topInput ).toHaveValue( -84 );
		expect( mockSetPreviewCropRect ).toHaveBeenCalled();
		expect( mockSetCropRect ).not.toHaveBeenCalled();

		fireEvent.blur( topInput );

		expect( mockApplyCropEdit ).toHaveBeenCalledWith(
			expect.any( Object ),
			'top',
			-84,
			expect.objectContaining( {
				bounds: expect.objectContaining( { minTop: -100 } ),
			} )
		);
		expect( mockSetCropRect ).toHaveBeenCalledWith( mockNormalizedRect );
		expect( mockSettleCrop ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'wires the fine rotation field to the controls hook', () => {
		render( <CropAdvancedPanel freeformCrop /> );

		fireEvent.click( screen.getByRole( 'button', { name: 'Advanced' } ) );
		const rotationInput = screen.getByLabelText( 'Fine rotation angle' );
		fireEvent.focus( rotationInput );
		fireEvent.change( rotationInput, { target: { value: '30' } } );
		fireEvent.blur( rotationInput );

		expect( mockSetRotation ).toHaveBeenCalledWith( 30 );
	} );

	it( 'keeps one gesture open for as long as fine rotation has focus', () => {
		vi.useFakeTimers();
		render( <CropAdvancedPanel freeformCrop /> );

		fireEvent.click( screen.getByRole( 'button', { name: 'Advanced' } ) );
		const rotationInput = screen.getByLabelText( 'Fine rotation angle' );
		fireEvent.focus( rotationInput );
		fireEvent.keyDown( rotationInput, { key: '5' } );
		fireEvent.change( rotationInput, { target: { value: '5' } } );
		fireEvent.keyUp( rotationInput, { key: '5' } );
		// A pause to think, then a click inside the field: neither ends
		// the edit, so neither may close the gesture.
		vi.advanceTimersByTime( 1000 );
		fireEvent.pointerDown( rotationInput );
		fireEvent.pointerUp( rotationInput );

		expect( mockBeginGesture ).toHaveBeenCalledTimes( 1 );
		expect( mockEndGesture ).not.toHaveBeenCalled();

		fireEvent.blur( rotationInput );

		expect( mockEndGesture ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'disables every field while the edit is saving', () => {
		render( <CropAdvancedPanel freeformCrop disabled /> );

		fireEvent.click( screen.getByRole( 'button', { name: 'Advanced' } ) );

		expect( screen.getByLabelText( 'Fine rotation angle' ) ).toBeDisabled();
		expect(
			screen.getByLabelText( 'Crop horizontal position' )
		).toBeDisabled();
		expect(
			screen.getByLabelText( 'Crop vertical position' )
		).toBeDisabled();
		expect( screen.getByLabelText( 'Width' ) ).toBeDisabled();
		expect( screen.getByLabelText( 'Height' ) ).toBeDisabled();
	} );
} );
