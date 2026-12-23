import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from '@wordpress/element';
import { InputControl } from '@wordpress/ui';
import { useBoundedIntegerInput } from '../hooks';

function TestInput( {
	initialValue,
	min,
	max,
	onChangeSpy,
}: {
	initialValue: number | null | undefined;
	min: number;
	max: number;
	onChangeSpy?: ( value: number ) => void;
} ) {
	const [ value, setValue ] = useState< number | null | undefined >(
		initialValue
	);
	const inputProps = useBoundedIntegerInput( {
		value,
		min,
		max,
		onChange: ( nextValue ) => {
			setValue( nextValue );
			onChangeSpy?.( nextValue );
		},
	} );

	return (
		<>
			<InputControl
				type="number"
				label="Count"
				min={ min }
				max={ max }
				required
				{ ...inputProps }
			/>
			<button type="button" onClick={ () => setValue( 55 ) }>
				Reset
			</button>
			<div data-testid="stored-value">{ String( value ) }</div>
		</>
	);
}

describe( 'useBoundedIntegerInput', () => {
	it( 'allows typing multi-digit numbers when intermediate digits are below min', async () => {
		const user = userEvent.setup();
		const onChangeSpy = vi.fn();

		render(
			<TestInput
				initialValue={ 55 }
				min={ 10 }
				max={ 100 }
				onChangeSpy={ onChangeSpy }
			/>
		);

		const input = screen.getByRole( 'spinbutton', { name: 'Count' } );
		await user.clear( input );
		expect( input ).toHaveValue( null );
		expect( screen.getByTestId( 'stored-value' ) ).toHaveTextContent(
			'55'
		);

		await user.type( input, '1' );
		expect( input ).toHaveValue( 1 );
		expect( onChangeSpy ).not.toHaveBeenCalled();

		await user.type( input, '5' );
		expect( input ).toHaveValue( 15 );
		expect( onChangeSpy ).toHaveBeenCalledWith( 15 );
		expect( screen.getByTestId( 'stored-value' ) ).toHaveTextContent(
			'15'
		);
	} );

	it( 'restores the last valid value when cleared and blurred', async () => {
		const user = userEvent.setup();
		const onChangeSpy = vi.fn();

		render(
			<TestInput
				initialValue={ 45 }
				min={ 1 }
				max={ 100 }
				onChangeSpy={ onChangeSpy }
			/>
		);

		const input = screen.getByRole( 'spinbutton', { name: 'Count' } );
		await user.clear( input );
		await user.tab();

		expect( input ).toHaveValue( 45 );
		expect( screen.getByTestId( 'stored-value' ) ).toHaveTextContent(
			'45'
		);
		expect( onChangeSpy ).not.toHaveBeenCalled();
	} );

	it( 'clamps out-of-range and decimal values on blur', async () => {
		const user = userEvent.setup();
		const onChangeSpy = vi.fn();

		render(
			<TestInput
				initialValue={ 55 }
				min={ 10 }
				max={ 100 }
				onChangeSpy={ onChangeSpy }
			/>
		);

		const input = screen.getByRole( 'spinbutton', { name: 'Count' } );

		await user.clear( input );
		await user.type( input, '5' );
		await user.tab();
		expect( input ).toHaveValue( 10 );
		expect( screen.getByTestId( 'stored-value' ) ).toHaveTextContent(
			'10'
		);

		await user.clear( input );
		await user.type( input, '999' );
		await user.tab();
		expect( input ).toHaveValue( 100 );
		expect( screen.getByTestId( 'stored-value' ) ).toHaveTextContent(
			'100'
		);

		await user.clear( input );
		await user.type( input, '12.7' );
		await user.tab();
		expect( input ).toHaveValue( 13 );
		expect( screen.getByTestId( 'stored-value' ) ).toHaveTextContent(
			'13'
		);
	} );

	it( 'commits explicit 0 when min is 0 without coercing empty string to 0', async () => {
		const user = userEvent.setup();
		const onChangeSpy = vi.fn();

		render(
			<TestInput
				initialValue={ 10 }
				min={ 0 }
				max={ 100 }
				onChangeSpy={ onChangeSpy }
			/>
		);

		const input = screen.getByRole( 'spinbutton', { name: 'Count' } );

		await user.clear( input );
		expect( onChangeSpy ).not.toHaveBeenCalled();
		expect( screen.getByTestId( 'stored-value' ) ).toHaveTextContent(
			'10'
		);

		await user.type( input, '0' );
		expect( onChangeSpy ).toHaveBeenCalledWith( 0 );
		expect( screen.getByTestId( 'stored-value' ) ).toHaveTextContent( '0' );
	} );

	it( 'syncs when external value changes (e.g. Reset)', async () => {
		const user = userEvent.setup();

		render( <TestInput initialValue={ 25 } min={ 10 } max={ 100 } /> );

		const input = screen.getByRole( 'spinbutton', { name: 'Count' } );
		await user.clear( input );
		await user.type( input, '1' );
		await user.click( screen.getByRole( 'button', { name: 'Reset' } ) );

		expect( input ).toHaveValue( 55 );
		expect( screen.getByTestId( 'stored-value' ) ).toHaveTextContent(
			'55'
		);
	} );

	it( 'handles Number.NaN without infinite re-renders and commits min on blur after clearing', async () => {
		const user = userEvent.setup();
		const onChangeSpy = vi.fn();

		render(
			<TestInput
				initialValue={ Number.NaN }
				min={ 10 }
				max={ 100 }
				onChangeSpy={ onChangeSpy }
			/>
		);

		const input = screen.getByRole( 'spinbutton', { name: 'Count' } );
		expect( input ).toHaveValue( null );

		await user.type( input, '1' );
		await user.clear( input );
		await user.tab();

		expect( onChangeSpy ).toHaveBeenCalledWith( 10 );
		expect( input ).toHaveValue( 10 );
		expect( screen.getByTestId( 'stored-value' ) ).toHaveTextContent(
			'10'
		);
	} );

	it( 'preserves leading zeros while typing, commits the integer, and normalizes on blur', async () => {
		const user = userEvent.setup();
		const onChangeSpy = vi.fn();

		render(
			<TestInput
				initialValue={ 55 }
				min={ 10 }
				max={ 100 }
				onChangeSpy={ onChangeSpy }
			/>
		);

		const input = screen.getByRole< HTMLInputElement >( 'spinbutton', {
			name: 'Count',
		} );
		await user.clear( input );
		await user.type( input, '015' );

		expect( input.value ).toBe( '015' );
		expect( onChangeSpy ).toHaveBeenCalledWith( 15 );
		expect( screen.getByTestId( 'stored-value' ) ).toHaveTextContent(
			'15'
		);

		await user.tab();
		expect( input.value ).toBe( '15' );
		expect( screen.getByTestId( 'stored-value' ) ).toHaveTextContent(
			'15'
		);
	} );
} );
