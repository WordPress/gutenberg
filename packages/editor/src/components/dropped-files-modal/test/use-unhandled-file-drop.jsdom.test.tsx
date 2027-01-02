import { describe, expect, it, vi } from 'vitest';
import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import useUnhandledFileDrop from '../use-unhandled-file-drop';

const file = new File( [ 'a' ], 'a.png', { type: 'image/png' } );

function Test( {
	onFilesDrop,
	isDisabled = false,
}: {
	onFilesDrop: ( files: File[] ) => void;
	isDisabled?: boolean;
} ) {
	return (
		<>
			<div ref={ useUnhandledFileDrop( onFilesDrop, isDisabled ) }>
				<p>Sidebar</p>
				<p onDrop={ ( event ) => event.preventDefault() }>Handled</p>
				<input type="file" aria-label="Input" />
			</div>
			<p>Outside</p>
		</>
	);
}

function drop( element: Element, types = [ 'Files' ] ) {
	const event = createEvent.drop( element, {
		dataTransfer: { types, files: [ file ], items: [] },
	} );
	fireEvent( element, event );
	return event;
}

describe( 'useUnhandledFileDrop', () => {
	it( 'passes on files that nothing else handles', () => {
		const onFilesDrop = vi.fn();
		render( <Test onFilesDrop={ onFilesDrop } /> );

		const event = drop( screen.getByText( 'Sidebar' ) );

		expect( onFilesDrop ).toHaveBeenCalledWith( [ file ] );
		expect( event.defaultPrevented ).toBe( true );
	} );

	it( 'ignores drops that are handled, or outside of the element', () => {
		const onFilesDrop = vi.fn();
		render( <Test onFilesDrop={ onFilesDrop } /> );

		drop( screen.getByText( 'Handled' ) );
		drop( screen.getByText( 'Outside' ) );
		const event = drop( screen.getByLabelText( 'Input' ) );

		expect( onFilesDrop ).not.toHaveBeenCalled();
		expect( event.defaultPrevented ).toBe( false );
	} );

	it( 'ignores anything but files', () => {
		const onFilesDrop = vi.fn();
		render( <Test onFilesDrop={ onFilesDrop } /> );

		drop( screen.getByText( 'Sidebar' ), [ 'text/plain' ] );
		// An image that is dragged from a web page.
		drop( screen.getByText( 'Sidebar' ), [ 'text/html', 'Files' ] );

		expect( onFilesDrop ).not.toHaveBeenCalled();
	} );

	it( 'does nothing when disabled', () => {
		const onFilesDrop = vi.fn();
		render( <Test onFilesDrop={ onFilesDrop } isDisabled /> );

		drop( screen.getByText( 'Sidebar' ) );

		expect( onFilesDrop ).not.toHaveBeenCalled();
	} );
} );
