import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import useFocusOutside from '../';

const FocusOutsideComponent = ( {
	onFocusOutside: callback,
	onClickOutside,
}: {
	onFocusOutside: Parameters< typeof useFocusOutside >[ 0 ];
	onClickOutside?: () => void;
} ) => (
	<div>
		{ /* Wrapper */ }
		<div { ...useFocusOutside( callback ) }>
			<input type="text" />
			<button>Button inside the wrapper</button>
			<input
				type="checkbox"
				// As form controls do for browsers that do not focus them on click.
				onClick={ ( event ) => event.currentTarget.focus() }
			/>
			<iframe title="test-iframe">
				<button>Inside the iframe</button>
			</iframe>
		</div>

		<button onClick={ onClickOutside }>Button outside the wrapper</button>
	</div>
);

describe( 'useFocusOutside', () => {
	it( 'should not call handler if focus shifts to element within component', async () => {
		const mockOnFocusOutside = vi.fn();
		const user = userEvent.setup();

		render(
			<FocusOutsideComponent onFocusOutside={ mockOnFocusOutside } />
		);

		// Tab through the interactive elements inside the wrapper,
		// causing multiple focus/blur events.
		await user.tab();
		expect( screen.getByRole( 'textbox' ) ).toHaveFocus();

		await user.tab();
		expect(
			screen.getByRole( 'button', { name: 'Button inside the wrapper' } )
		).toHaveFocus();

		expect( mockOnFocusOutside ).not.toHaveBeenCalled();
	} );

	it( 'should not call handler if focus transitions via click to button', async () => {
		const mockOnFocusOutside = vi.fn();
		const user = userEvent.setup();

		render(
			<FocusOutsideComponent onFocusOutside={ mockOnFocusOutside } />
		);

		// Click the input and the button, causing multiple focus/blur events.
		await user.click( screen.getByRole( 'textbox' ) );
		await user.click(
			screen.getByRole( 'button', { name: 'Button inside the wrapper' } )
		);

		expect( mockOnFocusOutside ).not.toHaveBeenCalled();
	} );

	it( 'should call handler if focus shifts to element outside component', async () => {
		const mockOnFocusOutside = vi.fn();
		const user = userEvent.setup();

		render(
			<FocusOutsideComponent onFocusOutside={ mockOnFocusOutside } />
		);

		// Click and focus button inside the wrapper
		await user.click(
			screen.getByRole( 'button', { name: 'Button inside the wrapper' } )
		);

		expect( mockOnFocusOutside ).not.toHaveBeenCalled();

		// Click and focus button outside the wrapper
		await user.click(
			screen.getByRole( 'button', { name: 'Button outside the wrapper' } )
		);

		expect( mockOnFocusOutside ).toHaveBeenCalled();
	} );

	it( 'should call handler before a quick click outside the component is handled', async () => {
		const calls: string[] = [];

		render(
			<FocusOutsideComponent
				onFocusOutside={ () => calls.push( 'focus-outside' ) }
				onClickOutside={ () => calls.push( 'click' ) }
			/>
		);

		screen.getByRole( 'textbox' ).focus();

		// A quick click releases before any timer can run.
		const outsideButton = screen.getByRole( 'button', {
			name: 'Button outside the wrapper',
		} );
		fireEvent.mouseDown( outsideButton );
		outsideButton.focus();
		fireEvent.mouseUp( outsideButton );
		fireEvent.click( outsideButton );

		expect( calls ).toEqual( [ 'focus-outside', 'click' ] );

		// The queued check does not call it again.
		await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
		expect( calls ).toEqual( [ 'focus-outside', 'click' ] );
	} );

	it( 'should not call handler on release if a press moves focus within the component', async () => {
		const mockOnFocusOutside = vi.fn();

		render(
			<FocusOutsideComponent onFocusOutside={ mockOnFocusOutside } />
		);

		screen.getByRole( 'textbox' ).focus();

		const insideButton = screen.getByRole( 'button', {
			name: 'Button inside the wrapper',
		} );
		// No mousedown, so the blur check is queued.
		insideButton.focus();
		fireEvent.mouseUp( insideButton );

		await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
		expect( mockOnFocusOutside ).not.toHaveBeenCalled();
	} );

	it( 'should not call handler if a click inside the component restores focus', async () => {
		const mockOnFocusOutside = vi.fn();

		render(
			<FocusOutsideComponent onFocusOutside={ mockOnFocusOutside } />
		);

		const textbox = screen.getByRole( 'textbox' );
		textbox.focus();

		// The press blurs the textbox without focusing the checkbox.
		const checkbox = screen.getByRole( 'checkbox' );
		fireEvent.mouseDown( checkbox );
		textbox.blur();
		fireEvent.mouseUp( checkbox );
		fireEvent.click( checkbox );

		await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
		expect( mockOnFocusOutside ).not.toHaveBeenCalled();
	} );

	it( 'should not call handler if focus shifts outside the component when the document does not have focus', async () => {
		// Force document.hasFocus() to return false to simulate the window/document losing focus
		// See https://developer.mozilla.org/en-US/docs/Web/API/Document/hasFocus.
		const mockedDocumentHasFocus = vi
			.spyOn( document, 'hasFocus' )
			.mockImplementation( () => false );
		const mockOnFocusOutside = vi.fn();
		const user = userEvent.setup();

		render(
			<FocusOutsideComponent onFocusOutside={ mockOnFocusOutside } />
		);

		// Click and focus button inside the wrapper, then click and focus
		// a button outside the wrapper.
		await user.click(
			screen.getByRole( 'button', { name: 'Button inside the wrapper' } )
		);
		await user.click(
			screen.getByRole( 'button', { name: 'Button outside the wrapper' } )
		);

		// The handler is not called thanks to the mocked return value of
		// `document.hasFocus()`
		expect( mockOnFocusOutside ).not.toHaveBeenCalled();

		// Restore the `document.hasFocus()` function to its original implementation.
		mockedDocumentHasFocus.mockRestore();
	} );

	it( 'should call handler when unmounting while queued', async () => {
		let resolvePromise!: ( value: unknown ) => void;
		const promise = new Promise( ( resolve ) => {
			resolvePromise = resolve;
		} );
		const mockOnFocusOutside = vi.fn().mockImplementation( resolvePromise );
		const user = userEvent.setup();

		const { unmount } = render(
			<FocusOutsideComponent onFocusOutside={ mockOnFocusOutside } />
		);

		// Click and focus button inside the wrapper.
		const button = screen.getByRole( 'button', {
			name: 'Button inside the wrapper',
		} );
		await user.click( button );

		// Click outside the wrapper to trigger a blur event and queue the callback
		const outsideButton = screen.getByRole( 'button', {
			name: 'Button outside the wrapper',
		} );
		await user.click( outsideButton );

		// Immediately unmount the component while the blur event is queued
		// The callback should still be called.
		unmount();

		// Wait for the callback to be called
		await promise;

		expect( mockOnFocusOutside ).toHaveBeenCalled();
	} );
} );
