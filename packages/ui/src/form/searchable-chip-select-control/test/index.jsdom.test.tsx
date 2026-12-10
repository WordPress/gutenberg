import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from '@wordpress/element';
import { SearchableChipSelectControl } from '../index';

describe( 'SearchableChipSelectControl', () => {
	const mockItems = [
		{ value: 'apple', label: 'Apple' },
		{ value: 'banana', label: 'Banana' },
		{ value: 'cherry', label: 'Cherry' },
	];

	it( 'forwards ref to the search input', () => {
		const ref = createRef< HTMLInputElement >();

		render(
			<SearchableChipSelectControl
				ref={ ref }
				label="Select options"
				items={ mockItems }
			/>
		);

		const input = screen.getByRole( 'combobox', {
			name: 'Select options',
		} );

		expect( ref.current ).toBe( input );
		act( () => {
			ref.current?.focus();
		} );
		expect( input ).toHaveFocus();
	} );

	it( 'renders accessible label and description', () => {
		render(
			<SearchableChipSelectControl
				label="Fruits"
				description="Choose your favorite fruits"
				items={ mockItems }
			/>
		);

		expect(
			screen.getByRole( 'combobox', {
				name: 'Fruits',
				description: 'Choose your favorite fruits',
			} )
		).toBeVisible();
	} );

	it( 'includes the field description and the selection hint when items are selected', () => {
		render(
			<SearchableChipSelectControl
				label="Fruits"
				description="Choose your favorite fruits"
				items={ mockItems }
				defaultValue={ [ mockItems[ 0 ], mockItems[ 1 ] ] }
			/>
		);

		const combobox = screen.getByRole( 'combobox', { name: 'Fruits' } );

		expect( combobox ).toHaveAccessibleDescription(
			expect.stringContaining( 'Choose your favorite fruits' )
		);
		expect( combobox ).toHaveAccessibleDescription(
			expect.stringContaining(
				'2 items selected. From the start of the input, press Left Arrow to move to the selected items.'
			)
		);
		expect(
			screen.getByRole( 'toolbar', { name: 'Selected items' } )
		).toBeVisible();
	} );

	it( 'uses a custom positioner', async () => {
		const user = userEvent.setup();

		render(
			<SearchableChipSelectControl
				label="Fruits"
				items={ mockItems }
				positioner={
					<SearchableChipSelectControl.Positioner data-testid="custom-positioner" />
				}
			/>
		);

		await user.click( screen.getByRole( 'combobox', { name: 'Fruits' } ) );

		const option = await screen.findByRole( 'option', {
			name: 'Apple',
		} );
		expect( screen.getByTestId( 'custom-positioner' ) ).toContainElement(
			option
		);
	} );
} );
