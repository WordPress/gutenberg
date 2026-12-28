import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TextIndentControl from '../';

describe( 'TextIndentControl', () => {
	it( 'should forward UnitControl props to the input', () => {
		render(
			<TextIndentControl value="1em" onChange={ () => {} } disabled />
		);

		expect(
			screen.getByRole( 'spinbutton', { name: 'Line indent' } )
		).toBeDisabled();
	} );

	it( 'should render without a slider and update the value on change', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();

		render( <TextIndentControl value="" onChange={ onChange } /> );

		expect( screen.queryByRole( 'slider' ) ).not.toBeInTheDocument();

		const input = screen.getByRole( 'spinbutton', {
			name: 'Line indent',
		} );
		expect( input ).toHaveAttribute( 'min', '0' );
		await user.type( input, '2' );

		expect( onChange ).toHaveBeenCalledWith( '2px', expect.anything() );
	} );
} );
