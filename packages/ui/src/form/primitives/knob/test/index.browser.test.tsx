import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { Locator } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import '@wordpress/theme/design-tokens.css';
import { ThemeProvider } from '../../../../utils/theme-provider';
import { Knob } from '../index';
import type { KnobProps } from '../types';

function renderKnob( props: KnobProps = {} ) {
	return render(
		<ThemeProvider isRoot>
			<Knob data-testid="knob" { ...props } />
		</ThemeProvider>
	);
}

// A position on the dial, given in the 40-unit square it is drawn in.
function at( dial: Locator, x: number, y: number ) {
	const { width, height } = dial.element().getBoundingClientRect();
	return { x: ( x * width ) / 40, y: ( y * height ) / 40 };
}

// The direction the dot points to, in whole degrees clockwise from the top.
function getDotAngle( dial: Locator ) {
	const face = dial.element().getBoundingClientRect();
	const dot = dial
		.element()
		.querySelectorAll( 'circle' )[ 1 ]
		.getBoundingClientRect();
	const x = dot.left + dot.width / 2 - ( face.left + face.width / 2 );
	const y = dot.top + dot.height / 2 - ( face.top + face.height / 2 );
	const degrees = Math.round( ( Math.atan2( x, -y ) * 180 ) / Math.PI );
	return ( degrees + 360 ) % 360;
}

describe( 'Knob', () => {
	it( 'is hidden from assistive technology and skipped by Tab', async () => {
		await render(
			<ThemeProvider isRoot>
				<input aria-label="Angle" />
				<Knob data-testid="knob" />
				<button type="button">Next</button>
			</ThemeProvider>
		);
		await expect
			.element( page.getByTestId( 'knob' ) )
			.toHaveAttribute( 'aria-hidden', 'true' );
		await userEvent.click( page.getByRole( 'textbox', { name: 'Angle' } ) );
		await userEvent.tab();
		await expect
			.element( page.getByRole( 'button', { name: 'Next' } ) )
			.toHaveFocus();
	} );

	it( 'sets the angle at the pointer on press', async () => {
		const onValueChange = vi.fn();
		await renderKnob( { defaultValue: 0, onValueChange } );
		const dial = page.getByTestId( 'knob' );
		await dial.click( { position: at( dial, 37, 20 ) } );
		expect( onValueChange ).toHaveBeenLastCalledWith( 90 );
		expect( getDotAngle( dial ) ).toBe( 90 );
		await dial.click( { position: at( dial, 20, 37 ) } );
		expect( onValueChange ).toHaveBeenLastCalledWith( 180 );
		expect( getDotAngle( dial ) ).toBe( 180 );
	} );

	it( 'follows a drag across the top', async () => {
		const onValueChange = vi.fn();
		await renderKnob( { defaultValue: 180, onValueChange } );
		const dial = page.getByTestId( 'knob' );
		await dial.dropTo( dial, {
			sourcePosition: at( dial, 10, 10 ),
			targetPosition: at( dial, 30, 10 ),
		} );
		expect( onValueChange ).toHaveBeenLastCalledWith( 45 );
		expect( getDotAngle( dial ) ).toBe( 45 );
	} );

	it( 'shows a controlled value within one turn, and keeps it until the caller updates it', async () => {
		const onValueChange = vi.fn();
		await renderKnob( { value: 450, onValueChange } );
		const dial = page.getByTestId( 'knob' );
		expect( getDotAngle( dial ) ).toBe( 90 );
		expect( onValueChange ).not.toHaveBeenCalled();
		await dial.click( { position: at( dial, 20, 37 ) } );
		expect( onValueChange ).toHaveBeenCalledExactlyOnceWith( 180 );
		expect( getDotAngle( dial ) ).toBe( 90 );
	} );

	it( 'shows an unset value as a hollow dot pointing up, and sets it on press', async () => {
		const onValueChange = vi.fn();
		await renderKnob( { onValueChange } );
		const dial = page.getByTestId( 'knob' );
		const dot = dial.element().querySelectorAll( 'circle' )[ 1 ];
		expect( getDotAngle( dial ) ).toBe( 0 );
		expect( getComputedStyle( dot ).fill ).toBe( 'none' );
		await dial.click( { position: at( dial, 20, 3 ) } );
		expect( onValueChange ).toHaveBeenCalledExactlyOnceWith( 0 );
		expect( getComputedStyle( dot ).fill ).not.toBe( 'none' );
	} );

	it( 'moves focus out of a paired field when pressed', async () => {
		await render(
			<ThemeProvider isRoot>
				<input aria-label="Angle" />
				<Knob data-testid="knob" />
			</ThemeProvider>
		);
		const input = page.getByRole( 'textbox', { name: 'Angle' } );
		await userEvent.click( input );
		await page.getByTestId( 'knob' ).click();
		await expect.element( input ).not.toHaveFocus();
	} );

	it( 'ignores the pointer when disabled', async () => {
		const onValueChange = vi.fn();
		await renderKnob( { disabled: true, defaultValue: 0, onValueChange } );
		const dial = page.getByTestId( 'knob' );
		await dial.click( { position: at( dial, 37, 20 ) } );
		expect( onValueChange ).not.toHaveBeenCalled();
		expect( getDotAngle( dial ) ).toBe( 0 );
	} );
} );
