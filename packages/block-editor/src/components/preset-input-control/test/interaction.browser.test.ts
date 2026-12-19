import { beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { screen } from '@testing-library/react';
import { createElement } from '@wordpress/element';
import PresetInputControl from '../index';

const defaultProps = {
	ariaLabel: 'Spacing control',
	onChange: vi.fn(),
	presetType: 'spacing',
};

beforeEach( () => {
	vi.clearAllMocks();
} );

describe( 'PresetInputControl browser interactions', () => {
	it( 'clears value with undefined when input is fully erased via backspace', async () => {
		const user = userEvent.setup();
		await render(
			createElement( PresetInputControl, {
				...defaultProps,
				presets: [
					{ name: 'None', slug: '0', size: '0' },
					{ name: 'Small', slug: 'small', size: '10px' },
				],
				value: '60px',
				disableCustomValues: false,
			} )
		);

		const input = screen.getByRole( 'spinbutton' );

		await user.click( input );
		await user.keyboard( '{End}{Backspace}{Backspace}' );

		expect( defaultProps.onChange ).toHaveBeenLastCalledWith( undefined );
		expect( defaultProps.onChange ).not.toHaveBeenCalledWith( '' );
	} );

	it( 'can interact with select dropdown options', async () => {
		const user = userEvent.setup();
		const onMouseOver = vi.fn();
		const onMouseOut = vi.fn();
		const manyPresets = Array.from( { length: 12 }, ( _, index ) => ( {
			name: `Preset ${ index + 1 }`,
			slug: `preset-${ index + 1 }`,
			size: `${ ( index + 1 ) * 5 }px`,
		} ) );

		await render(
			createElement( PresetInputControl, {
				...defaultProps,
				presets: manyPresets,
				onMouseOver,
				onMouseOut,
			} )
		);

		await user.tab();
		expect( onMouseOver ).toHaveBeenCalled();

		const trigger = screen.getByRole( 'combobox' );
		await user.click( trigger );

		await expect
			.element( page.getByRole( 'combobox', { expanded: true } ) )
			.toBeVisible();

		await user.click( screen.getByRole( 'option', { name: 'Preset 2' } ) );
		expect( defaultProps.onChange ).toHaveBeenLastCalledWith(
			'var:preset|spacing|preset-2'
		);
		await expect.element( trigger ).toHaveFocus();
		await user.tab();
		expect( onMouseOut ).toHaveBeenCalled();
	} );

	describe( 'with a "Default" entry before "None"', () => {
		// Mirrors the list `useSpacingSizes()` and `useBorderRadiusSizes()`
		// build when there are more sizes than `RANGE_CONTROL_MAX_SIZE`:
		// "Default" is prepended, so "None" moves from index 0 to index 1.
		const presetsWithDefault = [
			{ name: 'Default', slug: 'default', size: undefined },
			{ name: 'None', slug: '0', size: '0' },
			...Array.from( { length: 8 }, ( _, index ) => ( {
				name: `Preset ${ index + 1 }`,
				slug: `preset-${ index + 1 }`,
				size: `${ ( index + 1 ) * 5 }px`,
			} ) ),
		];

		it( 'stores "None" as 0, not as a reference to a preset that does not exist', async () => {
			const user = userEvent.setup();
			await render(
				createElement( PresetInputControl, {
					...defaultProps,
					presets: presetsWithDefault,
				} )
			);

			await user.click( screen.getByRole( 'combobox' ) );
			await user.click( screen.getByRole( 'option', { name: 'None' } ) );

			expect( defaultProps.onChange ).toHaveBeenLastCalledWith( '0' );
		} );

		it( 'clears the value when "Default" is selected', async () => {
			const user = userEvent.setup();
			await render(
				createElement( PresetInputControl, {
					...defaultProps,
					presets: presetsWithDefault,
					value: 'var:preset|spacing|preset-1',
				} )
			);

			await user.click( screen.getByRole( 'combobox' ) );
			await user.click(
				screen.getByRole( 'option', { name: 'Default' } )
			);

			expect( defaultProps.onChange ).toHaveBeenLastCalledWith(
				undefined
			);
		} );
	} );
} );
