import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import DropZone from '..';

const file = new File( [ 'hello' ], 'hello.png', { type: 'image/png' } );
const html = '<img src="hello.png" alt="">';

/**
 * Creates the data of a drag that carries a file and its HTML, like a file
 * dragged into Chrome on Windows. Browsers only list the files on drop.
 *
 * @param event The drag event that carries the data.
 */
function createMixedDataTransfer( event: 'dragenter' | 'drop' ) {
	return {
		types: [ 'Files', 'text/html' ],
		files: event === 'drop' ? [ file ] : [],
		items: [],
		getData: ( format: string ) => ( format === 'text/html' ? html : '' ),
	};
}

function renderDropZone( props: Parameters< typeof DropZone >[ 0 ] ) {
	render(
		<div>
			<DropZone data-testid="drop-zone" { ...props } />
		</div>
	);
}

describe( 'DropZone', () => {
	describe( 'with a drag that carries files and HTML', () => {
		it( 'accepts the files when only onFilesDrop is set', () => {
			const onFilesDrop = vi.fn();
			renderDropZone( { onFilesDrop } );
			const dropZone = screen.getByTestId( 'drop-zone' );

			fireEvent.dragEnter( document.body, {
				dataTransfer: createMixedDataTransfer( 'dragenter' ),
			} );

			expect( dropZone ).toHaveClass( 'is-active' );

			fireEvent.drop( dropZone, {
				dataTransfer: createMixedDataTransfer( 'drop' ),
			} );

			expect( onFilesDrop ).toHaveBeenCalledExactlyOnceWith( [ file ] );
		} );

		it( 'passes the HTML to onHTMLDrop when onHTMLDrop is also set', () => {
			const onFilesDrop = vi.fn();
			const onHTMLDrop = vi.fn();
			renderDropZone( { onFilesDrop, onHTMLDrop } );
			const dropZone = screen.getByTestId( 'drop-zone' );

			fireEvent.dragEnter( document.body, {
				dataTransfer: createMixedDataTransfer( 'dragenter' ),
			} );

			expect( dropZone ).toHaveClass( 'is-active' );

			fireEvent.drop( dropZone, {
				dataTransfer: createMixedDataTransfer( 'drop' ),
			} );

			expect( onHTMLDrop ).toHaveBeenCalledExactlyOnceWith( html );
			expect( onFilesDrop ).not.toHaveBeenCalled();
		} );

		it( 'stays inactive when neither onFilesDrop nor onHTMLDrop is set', () => {
			renderDropZone( { onDrop: vi.fn() } );
			const dropZone = screen.getByTestId( 'drop-zone' );

			fireEvent.dragEnter( document.body, {
				dataTransfer: createMixedDataTransfer( 'dragenter' ),
			} );

			expect( dropZone ).not.toHaveClass( 'is-active' );
		} );
	} );

	it( 'stays inactive for an HTML drag when onHTMLDrop is not set', () => {
		renderDropZone( { onFilesDrop: vi.fn(), onDrop: vi.fn() } );
		const dropZone = screen.getByTestId( 'drop-zone' );

		fireEvent.dragEnter( document.body, {
			dataTransfer: {
				types: [ 'text/html' ],
				files: [],
				items: [],
				getData: () => html,
			},
		} );

		expect( dropZone ).not.toHaveClass( 'is-active' );
	} );
} );
