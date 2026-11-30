import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FilterRow, FilterSelect } from '../filter-row';

const options = [
	{ value: 'directory', label: 'Pattern Directory' },
	{ value: 'theme', label: 'Theme & Plugins' },
	{ value: 'user', label: 'Site patterns' },
];

describe( 'FilterSelect', () => {
	it( 'is named by its label and shows the selected option', () => {
		render(
			<FilterRow>
				<FilterSelect
					label="Source"
					options={ options }
					value="theme"
					onChange={ () => {} }
				/>
			</FilterRow>
		);

		expect(
			screen.getByRole( 'combobox', { name: 'Source' } )
		).toHaveTextContent( 'Theme & Plugins' );
	} );

	it( 'lists every option and reports the one chosen', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		render(
			<FilterSelect
				label="Source"
				options={ options }
				value="theme"
				onChange={ onChange }
			/>
		);

		await user.click( screen.getByRole( 'combobox', { name: 'Source' } ) );

		expect( await screen.findAllByRole( 'option' ) ).toHaveLength( 3 );
		expect(
			screen.getByRole( 'option', { name: 'Theme & Plugins' } )
		).toHaveAttribute( 'aria-selected', 'true' );

		await user.click(
			screen.getByRole( 'option', { name: 'Site patterns' } )
		);

		expect( onChange ).toHaveBeenCalledTimes( 1 );
		expect( onChange ).toHaveBeenCalledWith( 'user' );
	} );
} );
