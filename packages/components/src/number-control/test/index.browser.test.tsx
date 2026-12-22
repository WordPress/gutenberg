import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { useState } from '@wordpress/element';
import NumberControl from '..';
import type { NumberControlProps } from '../types';

function StatefulNumberControl(
	props: Omit< NumberControlProps, 'value' | 'onChange' >
) {
	const [ value, setValue ] = useState< string | undefined >( '5' );

	return <NumberControl value={ value } onChange={ setValue } { ...props } />;
}

const defaultPointerEventInit = {
	bubbles: true,
	cancelable: true,
	composed: true,
};

// This is used instead of `fireEvent` in testing drag gestures to potentially reproduce extra
// calls to `onDragEnd` that otherwise won’t happen due to fireEvent flushing re-renders.
function emitPointerEvent(
	type: 'down' | 'up' | 'move',
	target: Element | Window,
	init: PointerEventInit
) {
	const event = new PointerEvent( `pointer${ type }`, {
		...defaultPointerEventInit,
		...init,
	} );
	target.dispatchEvent( event );
}

async function dragInput(
	input: Element,
	pointerType: 'touch' | 'mouse',
	yList: number[] = [ 100, 80, 40 ],
	moveCallbacks?: Record< string, () => Promise< void > >
) {
	const pointer = {
		pointerId: 1,
		pointerType,
		isPrimary: true,
		button: 0,
		buttons: 1,
		clientX: 50,
	};
	let [ y, ...yMoves ] = yList;
	emitPointerEvent( 'down', input, { ...pointer, clientY: y } );
	for ( y of yMoves ) {
		emitPointerEvent( 'move', window, { ...pointer, clientY: y } );
		await moveCallbacks?.[ y ]?.();
	}
	emitPointerEvent( 'up', window, { ...pointer, clientY: y, buttons: 0 } );
}

describe( 'NumberControl drag to change value', () => {
	it( 'does not change the value when dragged with touch input', async () => {
		const screen = await render( <StatefulNumberControl /> );
		const input = screen.getByRole( 'spinbutton' );

		await dragInput( input.element(), 'touch' );

		await expect.element( input ).toHaveValue( 5 );
	} );

	it( 'changes the value when dragged with mouse input', async () => {
		const screen = await render( <StatefulNumberControl /> );
		const input = screen.getByRole( 'spinbutton' );

		await dragInput( input.element(), 'mouse' );

		await expect.element( input ).toHaveValue( 55 );
	} );

	it( 'does not change the value when dragged with mouse while disabled', async () => {
		const screen = await render( <StatefulNumberControl disabled /> );
		const input = screen.getByRole( 'spinbutton' );

		await dragInput( input.element(), 'mouse' );

		await expect.element( input ).toHaveValue( 5 );
	} );

	it( 'does not change the value when dragged with mouse within a disabled parent', async () => {
		const screen = await render(
			<fieldset disabled>
				<StatefulNumberControl />
			</fieldset>
		);
		const input = screen.getByRole( 'spinbutton' );

		await dragInput( input.element(), 'mouse' );

		await expect.element( input ).toHaveValue( 5 );
	} );

	it( 'interrupts a drag when a parent becomes disabled', async () => {
		const dragEnd = vi.fn();
		function Disabler( { disabled }: { disabled?: boolean } ) {
			return (
				<fieldset disabled={ disabled }>
					<StatefulNumberControl onDragEnd={ dragEnd } />
				</fieldset>
			);
		}
		const screen = await render( <Disabler /> );
		const renderDisabled = async () =>
			await screen.rerender( <Disabler disabled /> );
		const input = screen.getByRole( 'spinbutton' );

		// There must be at lease two movements after the one at which the
		// parent is disabled to potentially reproduce extra calls to onDragEnd.
		await dragInput( input.element(), 'mouse', [ 100, 80, 40, 34 ], {
			'80': renderDisabled,
		} );

		await expect.element( input ).toHaveValue( 15 );
		expect( dragEnd ).toHaveBeenCalledOnce();
	} );

	it( 'normalizes drag multiplication for fractional values with spinFactor without floating-point inaccuracies', async () => {
		function DragFractionalControl() {
			const [ value, setValue ] = useState< string | number | undefined >(
				'0.3'
			);

			return (
				<NumberControl
					value={ value }
					step="any"
					spinFactor={ 0.1 }
					dragThreshold={ 0 }
					onChange={ setValue }
				/>
			);
		}

		const screen = await render( <DragFractionalControl /> );
		const input = screen.getByRole( 'spinbutton' );

		// Drag 6px upwards (delta of -6 for north direction modifier -1 => +0.6).
		await dragInput( input.element(), 'mouse', [ 6, 0 ] );

		await expect.element( input ).toHaveValue( 0.9 );
	} );
} );
