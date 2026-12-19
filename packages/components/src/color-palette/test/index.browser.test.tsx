import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { useState } from '@wordpress/element';
import { logged } from '@wordpress/deprecated';
import ColorPalette from '..';
import '../../popover/style.scss';

const EXAMPLE_COLORS = [
	{ name: 'red', color: '#f00' },
	{ name: 'green', color: '#0f0' },
	{ name: 'blue', color: '#00f' },
];
const DUPLICATE_COLOR_PALETTE = [
	{ name: 'Dark Background', slug: 'dark-background', color: '#000' },
	{ name: 'Dark Text', slug: 'dark-text', color: '#000' },
];
const INITIAL_COLOR = EXAMPLE_COLORS[ 0 ].color;

const DEPRECATION_MESSAGE =
	'`asButtons` prop in wp.components.ColorPalette is deprecated since version 7.2. Please use `presentation` instead. Note: `asButtons={ true }` maps to `presentation="toggle-buttons"`. Explicit `presentation` takes precedence.';

beforeEach( () => {
	logged[ DEPRECATION_MESSAGE ] = true;
} );

const ControlledColorPalette = ( {
	onChange,
}: {
	onChange?: ( newColor?: string ) => void;
} ) => {
	const [ color, setColor ] = useState< string | undefined >( undefined );

	return (
		<ColorPalette
			value={ color }
			colors={ EXAMPLE_COLORS }
			onChange={ ( newColor ) => {
				setColor( newColor );
				onChange?.( newColor );
			} }
		/>
	);
};

describe( 'ColorPalette', () => {
	it( 'should use matching values only for display in command button presentation', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		await render(
			<ColorPalette
				aria-label="Colors"
				colors={ DUPLICATE_COLOR_PALETTE }
				value="#000"
				selectedSlug="dark-background"
				onChange={ onChange }
				presentation="command-buttons"
				disableCustomColors
				clearable={ false }
			/>
		);

		const darkBackground = screen.getByRole( 'button', {
			name: 'Dark Background',
		} );
		expect( screen.getByRole( 'group', { name: 'Colors' } ) ).toBeVisible();
		expect( screen.queryByRole( 'listbox' ) ).not.toBeInTheDocument();
		expect( darkBackground ).not.toHaveAttribute( 'aria-pressed' );

		await user.click( darkBackground );
		expect( onChange ).toHaveBeenCalledWith( '#000', 0, 'dark-background' );
	} );

	it( 'should warn for asButtons and prefer an explicit presentation', async () => {
		delete logged[ DEPRECATION_MESSAGE ];
		await render(
			<ColorPalette
				aria-label="Colors"
				colors={ EXAMPLE_COLORS }
				onChange={ vi.fn() }
				asButtons={ false }
				presentation="command-buttons"
				disableCustomColors
				clearable={ false }
			/>
		);

		expect(
			screen.getByRole( 'button', { name: 'red' } )
		).not.toHaveAttribute( 'aria-pressed' );
		expect( console ).toHaveWarnedWith( DEPRECATION_MESSAGE );
	} );

	it( 'should preserve asButtons as a toggle-button alias', async () => {
		await render(
			<ColorPalette
				aria-label="Colors"
				colors={ DUPLICATE_COLOR_PALETTE }
				value="#000"
				selectedSlug="dark-background"
				onChange={ vi.fn() }
				asButtons
				disableCustomColors
				clearable={ false }
			/>
		);

		expect(
			screen.getByRole( 'button', {
				name: 'Dark Background',
				pressed: true,
			} )
		).toBeVisible();
		expect(
			screen.getByRole( 'button', {
				name: 'Dark Text',
				pressed: false,
			} )
		).toBeVisible();
	} );

	it( 'should render three color button options', async () => {
		const onChange = vi.fn();

		await render(
			<ColorPalette
				colors={ EXAMPLE_COLORS }
				value={ INITIAL_COLOR }
				onChange={ onChange }
			/>
		);

		expect( screen.getAllByRole( 'option' ) ).toHaveLength( 3 );
	} );

	it( 'should call onClick on an active button with undefined', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();

		await render(
			<ColorPalette
				colors={ EXAMPLE_COLORS }
				value={ INITIAL_COLOR }
				onChange={ onChange }
			/>
		);

		await user.click( screen.getByRole( 'option', { selected: true } ) );

		expect( onChange ).toHaveBeenCalledTimes( 1 );
		expect( onChange ).toHaveBeenCalledWith( undefined );
	} );

	it( 'should call onClick on an inactive button', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();

		await render(
			<ColorPalette
				colors={ EXAMPLE_COLORS }
				value={ INITIAL_COLOR }
				onChange={ onChange }
			/>
		);

		// Click the first unpressed button
		// (i.e. a button representing a color that is not the current color)
		await user.click(
			screen.getAllByRole( 'option', {
				selected: false,
			} )[ 0 ]
		);

		// Expect the green color to have been selected
		expect( onChange ).toHaveBeenCalledTimes( 1 );
		expect( onChange ).toHaveBeenCalledWith(
			EXAMPLE_COLORS[ 1 ].color,
			1,
			undefined
		);
	} );

	it( 'should call onClick with undefined, when the clearButton onClick is triggered', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();

		await render(
			<ColorPalette
				colors={ EXAMPLE_COLORS }
				value={ INITIAL_COLOR }
				onChange={ onChange }
			/>
		);

		await user.click( screen.getByRole( 'button', { name: 'Clear' } ) );

		expect( onChange ).toHaveBeenCalledTimes( 1 );
		expect( onChange ).toHaveBeenCalledWith( undefined );
	} );

	it( 'should render custom color picker', async () => {
		const onChange = vi.fn();

		await render(
			<ColorPalette
				colors={ EXAMPLE_COLORS }
				value={ INITIAL_COLOR }
				onChange={ onChange }
			/>
		);

		expect(
			screen.getByRole( 'button', { name: /^Custom color picker\./ } )
		).toBeInTheDocument();
	} );

	it( 'should allow disabling custom color picker', async () => {
		const onChange = vi.fn();

		await render(
			<ColorPalette
				colors={ EXAMPLE_COLORS }
				disableCustomColors
				value={ INITIAL_COLOR }
				onChange={ onChange }
			/>
		);

		expect(
			screen.queryByRole( 'button', { name: /^Custom color picker\./ } )
		).not.toBeInTheDocument();
	} );

	it( 'should render nothing when custom colors are disabled, there are no colors, and it is not clearable', async () => {
		const onChange = vi.fn();
		const { container } = await render(
			<ColorPalette
				colors={ [] }
				disableCustomColors
				clearable={ false }
				onChange={ onChange }
			/>
		);

		expect( container ).toBeEmptyDOMElement();
	} );

	it( 'keeps the color format selector above the ColorPalette popup and returns focus after dismissal', async () => {
		const user = userEvent.setup();
		delete (
			window as Window & { __wpUiCompatOverlaySlotEnabled?: boolean }
		 ).__wpUiCompatOverlaySlotEnabled;
		await render( <ControlledColorPalette /> );
		const pickerTrigger = screen.getByRole( 'button', {
			name: /^Custom color picker/,
		} );
		await user.click( pickerTrigger );
		const formatTrigger = screen.getByRole( 'combobox', {
			name: 'Color format',
		} );
		await user.click( formatTrigger );
		const hslOption = screen.getByRole( 'option', { name: 'HSL' } );
		await waitFor( () => {
			const { x, y, width, height } = hslOption.getBoundingClientRect();
			expect(
				hslOption.contains(
					document.elementFromPoint( x + width / 2, y + height / 2 )
				)
			).toBe( true );
		} );
		await user.click( hslOption );
		expect(
			screen.getByRole( 'spinbutton', { name: 'Hue (HSL H value)' } )
		).toBeVisible();
		expect( pickerTrigger ).toHaveAttribute( 'aria-expanded', 'true' );
		await waitFor( () => expect( formatTrigger ).toHaveFocus() );
		await user.click( formatTrigger );
		await user.keyboard( '{Escape}' );
		await waitFor( () => expect( formatTrigger ).toHaveFocus() );
		expect(
			screen.queryByRole( 'option', { name: 'HSL' } )
		).not.toBeInTheDocument();
		expect( pickerTrigger ).toHaveAttribute( 'aria-expanded', 'true' );
	} );

	it( 'should render dropdown and its content', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();

		await render(
			<ColorPalette
				colors={ EXAMPLE_COLORS }
				value={ INITIAL_COLOR }
				onChange={ onChange }
			/>
		);

		// Check that custom color popover is not visible by default.
		expect(
			screen.queryByLabelText( 'Hex color' )
		).not.toBeInTheDocument();

		// Click the dropdown button while the dropdown is not expanded.
		await user.click(
			screen.getByRole( 'button', {
				name: /^Custom color picker/,
				expanded: false,
			} )
		);

		// Confirm the dropdown is now expanded, and the button is still visible.
		const dropdownButton = screen.getByRole( 'button', {
			name: /^Custom color picker/,
			expanded: true,
		} );
		expect( dropdownButton ).toBeVisible();

		// Check that the popover with custom color input has appeared.
		const dropdownColorInput = screen.getByLabelText( 'Hex color' );

		await waitFor( () =>
			expect( dropdownColorInput ).toBePositionedPopover()
		);
	} );

	it( 'should show the clear button by default', async () => {
		const onChange = vi.fn();

		await render(
			<ColorPalette
				colors={ EXAMPLE_COLORS }
				value={ INITIAL_COLOR }
				onChange={ onChange }
			/>
		);

		expect(
			screen.getByRole( 'button', { name: 'Clear' } )
		).toBeInTheDocument();
	} );

	it( 'should show the clear button even when `colors` is an empty array', async () => {
		const onChange = vi.fn();

		await render( <ColorPalette colors={ [] } onChange={ onChange } /> );

		expect(
			screen.getByRole( 'button', { name: 'Clear' } )
		).toBeInTheDocument();
	} );

	it( 'should still show the clear button when colors is empty and custom colors are disabled', async () => {
		const onChange = vi.fn();

		await render(
			<ColorPalette
				colors={ [] }
				disableCustomColors
				onChange={ onChange }
			/>
		);

		expect(
			screen.getByRole( 'button', { name: 'Clear' } )
		).toBeInTheDocument();
	} );

	it( 'should display the selected color name and value', async () => {
		const user = userEvent.setup();

		await render( <ControlledColorPalette /> );

		const { name: colorName, color: colorCode } = EXAMPLE_COLORS[ 0 ];

		expect( screen.getByText( 'No color selected' ) ).toBeVisible();

		// Click the first unpressed button
		await user.click(
			screen.getAllByRole( 'option', {
				selected: false,
			} )[ 0 ]
		);

		// Confirm the correct color name, color value, and button label are used
		expect(
			screen.getByText( colorName, {
				selector: '.components-color-palette__custom-color-name',
			} )
		).toBeVisible();
		expect(
			screen.getByText( colorCode, {
				selector: '.components-color-palette__custom-color-value',
			} )
		).toBeVisible();
		expect(
			screen.getByRole( 'button', {
				name: `Custom color picker. The currently selected color is called "${ colorName }" and has a value of "${ colorCode }".`,
				expanded: false,
			} )
		).toBeInTheDocument();

		// Clear the color, confirm that the relative values are cleared/updated.
		await user.click( screen.getByRole( 'button', { name: 'Clear' } ) );
		expect( screen.getByText( 'No color selected' ) ).toBeVisible();
		expect(
			screen.queryByText( colorName, {
				selector: '.components-color-palette__custom-color-name',
			} )
		).not.toBeInTheDocument();
		expect( screen.queryByText( colorCode ) ).not.toBeInTheDocument();
		expect(
			screen.getByRole( 'button', {
				name: /^Custom color picker$/,
			} )
		).toBeInTheDocument();
	} );

	describe( 'multiple origins', () => {
		const red = { slug: 'red', name: 'Red', color: '#f00' };
		const blue = { slug: 'blue', name: 'Blue', color: '#00f' };
		const theme = { slug: 'theme', name: 'Theme', colors: [ red ] };
		const custom = { slug: 'custom', name: 'Custom', colors: [ blue ] };

		it.each( [
			[ 'moved', 'Red', [ custom, theme ], 1 ],
			[ 'shifted by a removal', 'Blue', [ custom ], 0 ],
		] as const )(
			'keeps focus on a swatch whose origin is %s',
			async ( _case, swatch, nextOrigins, nextIndex ) => {
				const user = userEvent.setup();
				const onChange = vi.fn();
				const view = await render(
					<ColorPalette
						colors={ [ theme, custom ] }
						onChange={ onChange }
						disableCustomColors
					/>
				);
				await user.click(
					screen.getByRole( 'option', { name: swatch } )
				);
				onChange.mockClear();

				await view.rerender(
					<ColorPalette
						colors={ [ ...nextOrigins ] }
						onChange={ onChange }
						disableCustomColors
					/>
				);

				expect(
					screen.getByRole( 'option', { name: swatch } )
				).toHaveFocus();
				await user.keyboard( '{Enter}' );
				expect( onChange ).toHaveBeenCalledExactlyOnceWith(
					expect.any( String ),
					nextIndex,
					swatch.toLowerCase()
				);
			}
		);

		it( 'keeps focus on an origin that stays in place when other origins share its slug', async () => {
			const user = userEvent.setup();
			const green = { slug: 'green', name: 'Green', color: '#0f0' };
			const first = { ...theme, slug: 'shared' };
			const second = { ...custom, slug: 'shared' };
			const third = { slug: 'extra', name: 'Extra', colors: [ green ] };
			const view = await render(
				<ColorPalette
					colors={ [ first, second, third ] }
					onChange={ vi.fn() }
					disableCustomColors
				/>
			);
			await user.click( screen.getByRole( 'option', { name: 'Blue' } ) );

			await view.rerender(
				<ColorPalette
					colors={ [ third, second, first ] }
					onChange={ vi.fn() }
					disableCustomColors
				/>
			);

			expect(
				within(
					screen.getByRole( 'group', { name: 'Custom' } )
				).getByRole( 'option', { name: 'Blue' } )
			).toHaveFocus();
			expect(
				screen.getByRole( 'option', { name: 'Red' } )
			).toBeVisible();
		} );
	} );

	describe( 'duplicate colors in palette', () => {
		it( 'should render all swatches even when two entries share the same color value', async () => {
			await render(
				<ColorPalette
					colors={ DUPLICATE_COLOR_PALETTE }
					value={ undefined }
					onChange={ vi.fn() }
				/>
			);

			expect( screen.getAllByRole( 'option' ) ).toHaveLength( 2 );
		} );

		it( 'should select by slug when selectedSlug is provided, marking only the matching entry', async () => {
			await render(
				<ColorPalette
					colors={ DUPLICATE_COLOR_PALETTE }
					value="#000"
					selectedSlug="dark-text"
					onChange={ vi.fn() }
				/>
			);

			const options = screen.getAllByRole( 'option' );
			// "dark-background" is index 0, "dark-text" is index 1.
			// With selectedSlug="dark-text", only the second swatch should be selected.
			expect( options[ 0 ] ).toHaveAttribute( 'aria-selected', 'false' );
			expect( options[ 1 ] ).toHaveAttribute( 'aria-selected', 'true' );
		} );

		it( 'should fall back to color-value selection and mark all matching duplicates when no selectedSlug is provided', async () => {
			await render(
				<ColorPalette
					colors={ DUPLICATE_COLOR_PALETTE }
					value="#000"
					onChange={ vi.fn() }
				/>
			);

			const options = screen.getAllByRole( 'option' );
			// Both entries share the same color value, so both appear selected
			// when no slug-specific selection is provided.
			expect( options[ 0 ] ).toHaveAttribute( 'aria-selected', 'true' );
			expect( options[ 1 ] ).toHaveAttribute( 'aria-selected', 'true' );
		} );

		it( 'should treat an empty-string selectedSlug as no slug and fall back to color-value selection', async () => {
			await render(
				<ColorPalette
					colors={ DUPLICATE_COLOR_PALETTE }
					value="#000"
					selectedSlug=""
					onChange={ vi.fn() }
				/>
			);

			const options = screen.getAllByRole( 'option' );
			expect( options[ 0 ] ).toHaveAttribute( 'aria-selected', 'true' );
			expect( options[ 1 ] ).toHaveAttribute( 'aria-selected', 'true' );
		} );

		it( 'should display the slug-matched entry name in the custom color button label', async () => {
			await render(
				<ColorPalette
					colors={ DUPLICATE_COLOR_PALETTE }
					value="#000"
					selectedSlug="dark-text"
					onChange={ vi.fn() }
				/>
			);

			expect(
				screen.getByRole( 'button', {
					name: 'Custom color picker. The currently selected color is called "Dark Text" and has a value of "#000".',
				} )
			).toBeInTheDocument();
		} );

		it( 'should pass slug as third argument to onChange when a swatch is clicked', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();

			await render(
				<ColorPalette
					colors={ DUPLICATE_COLOR_PALETTE }
					value={ undefined }
					onChange={ onChange }
				/>
			);

			const options = screen.getAllByRole( 'option' );
			await user.click( options[ 1 ] );
			// Second entry: color=#000, index=1, slug='dark-text'
			expect( onChange ).toHaveBeenCalledWith( '#000', 1, 'dark-text' );
		} );

		it( 'should clear the selection when the selected swatch is clicked', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();

			await render(
				<ColorPalette
					colors={ DUPLICATE_COLOR_PALETTE }
					value="#000"
					selectedSlug="dark-background"
					onChange={ onChange }
				/>
			);

			// Click the selected swatch — should call onChange with undefined.
			await user.click(
				screen.getByRole( 'option', { selected: true } )
			);
			expect( onChange ).toHaveBeenCalledWith( undefined );
		} );

		it( 'should not crash when value is a non-string such as false', async () => {
			const user = userEvent.setup();
			await render(
				<ColorPalette
					colors={ EXAMPLE_COLORS }
					value={ false as unknown as string }
					onChange={ vi.fn() }
				/>
			);

			const toggle = screen.getByRole( 'button', {
				name: 'Custom color picker',
			} );
			expect( toggle ).toBeVisible();
			expect( screen.getByText( 'No color selected' ) ).toBeVisible();

			await user.click( toggle );
			expect(
				screen.getByRole( 'button', { name: 'Custom color picker' } )
			).toHaveAttribute( 'aria-expanded', 'true' );
		} );

		it( 'should handle mixed palettes with some entries having slugs and others not', async () => {
			const MIXED_PALETTE = [
				{ name: 'Brand White', slug: 'brand-white', color: '#fff' },
				{ name: 'Plain White', color: '#fff' },
				{ name: 'Brand Black', slug: 'brand-black', color: '#000' },
			];

			await render(
				<ColorPalette
					colors={ MIXED_PALETTE }
					value="#fff"
					selectedSlug="brand-white"
					onChange={ vi.fn() }
				/>
			);

			const options = screen.getAllByRole( 'option' );
			// Only the entry with slug="brand-white" should be selected.
			// The unslugged "Plain White" entry should NOT be selected, even though
			// its color matches the value prop.
			expect( options[ 0 ] ).toHaveAttribute( 'aria-selected', 'true' );
			expect( options[ 1 ] ).toHaveAttribute( 'aria-selected', 'false' );
			expect( options[ 2 ] ).toHaveAttribute( 'aria-selected', 'false' );
		} );
	} );
} );
