import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
	CropPreviewProvider,
	useCropPreviewRect,
	useSetCropPreviewRect,
} from '../use-crop-preview';

let mockEditorState = { cropRect: { x: 0, y: 0, width: 1, height: 1 } };

vi.mock(
	import( '../../state' ),
	() =>
		( {
			useMediaEditor: () => ( {
				imageEditor: { state: mockEditorState },
			} ),
		} ) as unknown as typeof import( '../../state' )
);

const DRAFT = { x: 0.2, y: 0.2, width: 0.3, height: 0.3 };

function Subject() {
	const previewCropRect = useCropPreviewRect();
	const setPreviewCropRect = useSetCropPreviewRect();
	return (
		<>
			<button type="button" onClick={ () => setPreviewCropRect( DRAFT ) }>
				Set
			</button>
			<button type="button" onClick={ () => setPreviewCropRect( null ) }>
				Clear
			</button>
			<div data-testid="preview">
				{ previewCropRect ? JSON.stringify( previewCropRect ) : 'none' }
			</div>
		</>
	);
}

// A fresh element each time: re-rendering the identical element lets React
// skip the subtree, and the provider would never see the new state.
const subject = () => (
	<CropPreviewProvider>
		<Subject />
	</CropPreviewProvider>
);

const click = ( name: string ) =>
	fireEvent.click( screen.getByRole( 'button', { name } ) );
const preview = () => screen.getByTestId( 'preview' );

describe( 'the crop preview', () => {
	beforeEach( () => {
		mockEditorState = { cropRect: { x: 0, y: 0, width: 1, height: 1 } };
	} );

	it( 'is nothing until a control sets one', () => {
		render( subject() );

		expect( preview() ).toHaveTextContent( 'none' );

		click( 'Set' );

		expect( preview() ).toHaveTextContent( JSON.stringify( DRAFT ) );
	} );

	it( 'goes away when the control clears it', () => {
		render( subject() );

		click( 'Set' );
		click( 'Clear' );

		expect( preview() ).toHaveTextContent( 'none' );
	} );

	it( 'is dropped when the editor state changes under it', () => {
		const { rerender } = render( subject() );

		click( 'Set' );
		expect( preview() ).not.toHaveTextContent( 'none' );

		// A drag, an undo or a quarter turn: the state the preview was
		// worked out against is gone, so showing it would be a lie.
		mockEditorState = {
			cropRect: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 },
		};
		rerender( subject() );

		expect( preview() ).toHaveTextContent( 'none' );
	} );

	it( 'does nothing outside a provider', () => {
		render( <Subject /> );

		click( 'Set' );

		expect( preview() ).toHaveTextContent( 'none' );
	} );
} );
