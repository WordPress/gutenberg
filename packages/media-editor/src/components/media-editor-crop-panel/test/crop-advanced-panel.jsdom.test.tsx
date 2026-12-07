import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from '@wordpress/element';
import { getImageEdit, getOutputSize } from '@wordpress/image-editor';
import CropAdvancedPanel from '../crop-advanced-panel';
import MediaEditorFineRotation from '../../media-editor-fine-rotation';
import { MediaEditorStateProvider, useMediaEditor } from '../../../state';
import {
	CropPreviewProvider,
	useCropPreview,
} from '../../../hooks/use-crop-preview';

globalThis.wpVitest.mockMatchMedia();

const IMAGE = { src: 'test.jpg', naturalWidth: 1000, naturalHeight: 500 };

// The panel runs on the real session and the real image editor. This loads
// an image the way the canvas does, offers the session actions a test needs
// as buttons, and prints what the editor holds.
function Session() {
	const session = useMediaEditor();
	const preview = useCropPreview();
	const { setSourceImage } = session;
	const { state } = session.imageEditor;
	useEffect( () => setSourceImage( IMAGE ), [ setSourceImage ] );
	return (
		<>
			<button onClick={ session.undo }>Undo</button>
			<button
				onClick={ () =>
					// 100, 50, 400 x 200 in pixels.
					session.applyImageEdit( {
						crop: { x: 0.1, y: 0.1, width: 0.4, height: 0.4 },
					} )
				}
			>
				Crop
			</button>
			<button
				onClick={ () =>
					// The same size, somewhere else.
					session.applyImageEdit( {
						crop: { x: 0.3, y: 0.1, width: 0.4, height: 0.4 },
					} )
				}
			>
				Move
			</button>
			<button onClick={ () => session.setAspectRatioValue( '1' ) }>
				Square
			</button>
			<output data-testid="editor">
				{ JSON.stringify( {
					size: getOutputSize( state ),
					crop: getImageEdit( state )?.crop ?? null,
					rotation: state.rotation,
					hasUndo: session.hasUndo,
					preview,
				} ) }
			</output>
		</>
	);
}

function setup( { disabled = false, onKeyDown = () => {} } = {} ) {
	render(
		<MediaEditorStateProvider>
			<CropPreviewProvider>
				<Session />
				{ /* Stands in for the editor frame, which listens for Escape. */ }
				{ /* eslint-disable-next-line jsx-a11y/no-static-element-interactions */ }
				<div onKeyDown={ onKeyDown }>
					<CropAdvancedPanel freeformCrop disabled={ disabled } />
				</div>
				<MediaEditorFineRotation />
			</CropPreviewProvider>
		</MediaEditorStateProvider>
	);
	fireEvent.click( screen.getByRole( 'button', { name: 'Advanced' } ) );
}

const editor = () =>
	JSON.parse( screen.getByTestId( 'editor' ).textContent ?? '' );
const click = ( name: string ) =>
	fireEvent.click( screen.getByRole( 'button', { name } ) );

// Type into a field the way a person does: a key goes down, the value
// changes, the key comes up.
function type( input: HTMLElement, value: string ) {
	fireEvent.keyDown( input, { key: value.slice( -1 ) } );
	fireEvent.change( input, { target: { value } } );
	fireEvent.keyUp( input, { key: value.slice( -1 ) } );
}

afterEach( () => {
	vi.useRealTimers();
} );

describe( 'CropAdvancedPanel', () => {
	it( 'shows the crop in pixels', () => {
		setup();
		click( 'Crop' );

		expect(
			screen.getByLabelText( 'X (horizontal crop position)' )
		).toHaveValue( 100 );
		expect(
			screen.getByLabelText( 'Y (vertical crop position)' )
		).toHaveValue( 50 );
		expect( screen.getByLabelText( 'Width' ) ).toHaveValue( 400 );
		expect( screen.getByLabelText( 'Height' ) ).toHaveValue( 200 );
	} );

	it( 'previews a typed width and leaves the crop alone until the field is left', () => {
		setup();
		const width = screen.getByLabelText( 'Width' );
		fireEvent.focus( width );
		type( width, '600' );

		expect( editor().preview ).toEqual( {
			x: 0,
			y: 0,
			width: 0.6,
			height: 1,
		} );
		expect( editor().size ).toEqual( { width: 1000, height: 500 } );
		expect( editor().hasUndo ).toBe( false );

		fireEvent.blur( width );

		expect( editor().preview ).toBeNull();
		expect( editor().size ).toEqual( { width: 600, height: 500 } );
	} );

	// Leaving the field by clicking somewhere else, well after the last key
	// press, is the case that used to leave two entries behind.
	it( 'takes back a typed crop with one Undo', () => {
		vi.useFakeTimers();
		setup();
		const width = screen.getByLabelText( 'Width' );
		fireEvent.focus( width );
		type( width, '600' );
		act( () => vi.advanceTimersByTime( 1000 ) );
		fireEvent.blur( width );
		expect( editor().size ).toEqual( { width: 600, height: 500 } );

		click( 'Undo' );

		expect( editor().size ).toEqual( { width: 1000, height: 500 } );
		expect( editor().hasUndo ).toBe( false );
	} );

	it( 'keeps a draft the image has no room for as typed, then holds it to what fits', () => {
		setup();
		click( 'Crop' );
		const width = screen.getByLabelText( 'Width' );
		fireEvent.focus( width );
		type( width, '9999' );

		expect( width ).toHaveValue( 9999 );
		expect( editor().size ).toEqual( { width: 400, height: 200 } );

		fireEvent.blur( width );

		expect( editor().size ).toEqual( { width: 900, height: 200 } );
		expect( width ).toHaveValue( 900 );
	} );

	it( 'moves the crop from a typed position', () => {
		setup();
		click( 'Crop' );
		const top = screen.getByLabelText( 'Y (vertical crop position)' );
		fireEvent.focus( top );
		type( top, '60' );

		expect( editor().preview.y ).toBeCloseTo( 0.12 );
		expect( editor().crop.y ).toBeCloseTo( 0.1 );

		fireEvent.blur( top );

		expect( editor().crop.y ).toBeCloseTo( 0.12 );
		expect( editor().size ).toEqual( { width: 400, height: 200 } );
	} );

	it( 'moves the width with a typed height under a locked ratio', () => {
		setup();
		click( 'Square' );
		const height = screen.getByLabelText( 'Height' );
		fireEvent.focus( height );
		type( height, '300' );
		fireEvent.blur( height );

		expect( editor().size ).toEqual( { width: 300, height: 300 } );
	} );

	it( 'turns the image as fine rotation is typed', () => {
		setup();
		const rotation = screen.getByLabelText( 'Fine rotation angle' );
		fireEvent.focus( rotation );
		type( rotation, '30' );

		expect( editor().rotation ).toBe( 30 );
	} );

	it( 'takes back everything typed into fine rotation in one visit with one Undo', () => {
		vi.useFakeTimers();
		setup();
		const rotation = screen.getByLabelText( 'Fine rotation angle' );
		fireEvent.focus( rotation );
		type( rotation, '5' );
		// A pause to think, then a click inside the field: neither ends
		// the visit.
		act( () => vi.advanceTimersByTime( 1000 ) );
		fireEvent.pointerDown( rotation );
		fireEvent.pointerUp( rotation );
		type( rotation, '10' );
		fireEvent.blur( rotation );
		expect( editor().rotation ).toBe( 10 );

		click( 'Undo' );

		expect( editor().rotation ).toBe( 0 );
	} );

	it( 'cancels a draft on Escape without the key press reaching the editor', () => {
		const onKeyDown = vi.fn();
		setup( { onKeyDown } );
		const width = screen.getByLabelText( 'Width' );
		fireEvent.focus( width );
		type( width, '600' );
		onKeyDown.mockClear();

		fireEvent.keyDown( width, { key: 'Escape' } );

		expect( onKeyDown ).not.toHaveBeenCalled();
		expect( editor().preview ).toBeNull();
		expect( editor().size ).toEqual( { width: 1000, height: 500 } );
	} );

	it( 'leaves nothing behind when Escape cancels a draft the image has no room for', async () => {
		setup();
		click( 'Crop' );
		const width = screen.getByLabelText( 'Width' );
		await act( async () => width.focus() );
		await act( async () => type( width, '9999' ) );

		await act(
			async () => void fireEvent.keyDown( width, { key: 'Escape' } )
		);

		expect( editor().preview ).toBeNull();
		expect( editor().size ).toEqual( { width: 400, height: 200 } );
		expect( width ).toHaveValue( 400 );
	} );

	it( 'does not turn the image when Escape cancels a fine rotation past its range', async () => {
		setup();
		const rotation = screen.getByLabelText( 'Fine rotation angle' );
		await act( async () => rotation.focus() );
		await act( async () => type( rotation, '60' ) );

		await act(
			async () => void fireEvent.keyDown( rotation, { key: 'Escape' } )
		);

		expect( editor().rotation ).toBe( 0 );
		expect( rotation ).toHaveValue( 0 );
	} );

	// An undo, say, pressed while a width is half typed.
	it( 'drops a draft when the crop changes under it, even if this field came out the same', () => {
		setup();
		click( 'Crop' );
		const width = screen.getByLabelText( 'Width' );
		fireEvent.focus( width );
		type( width, '300' );

		click( 'Move' );

		expect( width ).toHaveValue( 400 );
		expect( editor().preview ).toBeNull();

		fireEvent.blur( width );

		expect( editor().size ).toEqual( { width: 400, height: 200 } );
	} );

	it( 'applies a fine rotation typed again after an Undo took it back', () => {
		setup();
		const rotation = screen.getByLabelText( 'Fine rotation angle' );
		fireEvent.focus( rotation );
		fireEvent.change( rotation, { target: { value: '10' } } );
		click( 'Undo' );
		expect( editor().rotation ).toBe( 0 );

		// The same value again, arriving in one go as a paste does.
		fireEvent.change( rotation, { target: { value: '' } } );
		fireEvent.change( rotation, { target: { value: '10' } } );

		expect( editor().rotation ).toBe( 10 );
	} );

	it( 'does not put back a fine rotation that an Undo took back when the field is left', () => {
		setup();
		const rotation = screen.getByLabelText( 'Fine rotation angle' );
		fireEvent.focus( rotation );
		fireEvent.change( rotation, { target: { value: '10' } } );
		click( 'Undo' );

		fireEvent.blur( rotation );

		expect( editor().rotation ).toBe( 0 );
	} );

	// Pressing on the ruler starts its drag before the field loses focus.
	it( 'keeps a ruler drag to one Undo when it starts from the fine rotation field', () => {
		setup();
		const field = screen.getByLabelText( 'Fine rotation angle' );
		const ruler = screen.getByTestId( 'rotation-ruler' );
		const slider = screen.getByRole( 'slider' );
		// jsdom has no pointer capture, which the ruler takes on a press.
		ruler.setPointerCapture = vi.fn();
		ruler.releasePointerCapture = vi.fn();
		ruler.hasPointerCapture = vi.fn( () => true );
		fireEvent.focus( field );
		fireEvent.pointerDown( ruler );
		fireEvent.blur( field );
		for ( const value of [ '5', '6', '7' ] ) {
			fireEvent.change( slider, { target: { value } } );
		}
		fireEvent.pointerUp( ruler );
		expect( editor().rotation ).toBe( 7 );

		click( 'Undo' );

		expect( editor().rotation ).toBe( 0 );
	} );

	it( 'names the position fields by the label on screen', () => {
		setup();

		expect(
			screen.getByRole( 'spinbutton', { name: /^X\b/ } )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'spinbutton', { name: /^Y\b/ } )
		).toBeInTheDocument();
	} );

	it( 'disables every field while the edit is saving', () => {
		setup( { disabled: true } );

		expect( screen.getByLabelText( 'Fine rotation angle' ) ).toBeDisabled();
		expect(
			screen.getByLabelText( 'X (horizontal crop position)' )
		).toBeDisabled();
		expect(
			screen.getByLabelText( 'Y (vertical crop position)' )
		).toBeDisabled();
		expect( screen.getByLabelText( 'Width' ) ).toBeDisabled();
		expect( screen.getByLabelText( 'Height' ) ).toBeDisabled();
	} );
} );
