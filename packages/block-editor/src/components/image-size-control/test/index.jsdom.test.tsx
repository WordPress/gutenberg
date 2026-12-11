import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ByRoleOptions } from '@testing-library/react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ImageSizeControl from '../index';

globalThis.wpVitest.mockMatchMedia();

globalThis.wpVitest.mockResizeObserver();

describe( 'ImageSizeControl', () => {
	const mockOnChange = vi.fn();
	const mockOnChangeImage = vi.fn();

	afterEach( () => {
		// Cleanup on exiting.
		vi.clearAllMocks();
	} );

	it( 'returns custom dimensions when they exist', async () => {
		render(
			<ImageSizeControl
				imageHeight="100"
				imageWidth="200"
				height="300"
				width="400"
				slug=""
				onChange={ mockOnChange }
			/>
		);

		expect(
			await screen.findByRole( 'spinbutton', { name: 'Height' } )
		).toHaveValue( 300 );
		expect(
			screen.getByRole( 'spinbutton', { name: 'Width' } )
		).toHaveValue( 400 );
	} );

	it( 'returns default dimensions when custom dimensions are undefined', async () => {
		render(
			<ImageSizeControl
				imageHeight="100"
				imageWidth="200"
				onChange={ mockOnChange }
			/>
		);

		expect(
			await screen.findByRole( 'spinbutton', { name: 'Height' } )
		).toHaveValue( 100 );
		expect(
			screen.getByRole( 'spinbutton', { name: 'Width' } )
		).toHaveValue( 200 );
	} );

	it( 'returns no value when custom and default dimensions are undefined', async () => {
		render( <ImageSizeControl onChange={ mockOnChange } /> );

		expect(
			await screen.findByRole( 'spinbutton', { name: 'Height' } )
		).toHaveValue( null );
		expect(
			screen.getByRole( 'spinbutton', { name: 'Width' } )
		).toHaveValue( null );
	} );

	it( 'returns default dimensions when initially undefined defaults are defined on rerender', async () => {
		// Simulates an initial render with custom and default dimensions undefined.
		// This occurs when an image is uploaded for the first time, for example.
		const { rerender } = render(
			<ImageSizeControl onChange={ mockOnChange } />
		);

		const heightInput = await screen.findByRole( 'spinbutton', {
			name: 'Height',
		} );
		const widthInput = screen.getByRole( 'spinbutton', { name: 'Width' } );

		// The dimensions are initially set to an empty string.
		expect( heightInput ).toHaveValue( null );
		expect( widthInput ).toHaveValue( null );

		// When new default dimensions are passed on a rerender (for example after they
		// are calculated following an image upload), update values to the new defaults.
		rerender(
			<ImageSizeControl
				imageHeight="300"
				imageWidth="400"
				onChange={ mockOnChange }
			/>
		);

		// The dimensions should update to the defaults.
		await waitFor( () => expect( heightInput ).toHaveValue( 300 ) );
		expect( widthInput ).toHaveValue( 400 );
	} );

	describe( 'updating dimension inputs', () => {
		it( 'updates height and calls onChange', async () => {
			const user = userEvent.setup();
			render( <ImageSizeControl onChange={ mockOnChange } /> );

			const heightInput = screen.getByRole( 'spinbutton', {
				name: 'Height',
			} );
			const widthInput = screen.getByRole( 'spinbutton', {
				name: 'Width',
			} );

			expect( heightInput ).toHaveValue( null );
			expect( widthInput ).toHaveValue( null );

			const newHeight = '500';

			await user.clear( heightInput );
			await user.type( heightInput, newHeight );

			expect( mockOnChange ).toHaveBeenCalledTimes( newHeight.length );
			expect( mockOnChange ).toHaveBeenLastCalledWith( { height: 500 } );

			expect( heightInput ).toHaveValue( 500 );
			expect( widthInput ).toHaveValue( null );
		} );

		it( 'updates width and calls onChange', async () => {
			const user = userEvent.setup();

			render( <ImageSizeControl onChange={ mockOnChange } /> );

			const heightInput = screen.getByRole( 'spinbutton', {
				name: 'Height',
			} );
			const widthInput = screen.getByRole( 'spinbutton', {
				name: 'Width',
			} );

			expect( heightInput ).toHaveValue( null );
			expect( widthInput ).toHaveValue( null );

			const newWidth = '500';
			await user.clear( widthInput );
			await user.type( widthInput, newWidth );

			expect( mockOnChange ).toHaveBeenCalledTimes( newWidth.length );
			expect( mockOnChange ).toHaveBeenLastCalledWith( { width: 500 } );

			expect( heightInput ).toHaveValue( null );
			expect( widthInput ).toHaveValue( 500 );
		} );

		it( 'updates height and calls onChange for empty value', async () => {
			const user = userEvent.setup();

			render(
				<ImageSizeControl
					imageHeight="100"
					imageWidth="100"
					onChange={ mockOnChange }
				/>
			);

			const heightInput = screen.getByRole( 'spinbutton', {
				name: 'Height',
			} );
			const widthInput = screen.getByRole( 'spinbutton', {
				name: 'Width',
			} );

			expect( heightInput ).toHaveValue( 100 );
			expect( widthInput ).toHaveValue( 100 );

			await user.clear( heightInput );

			// onChange is called and sets the dimension to undefined rather than
			// the empty string.
			expect( mockOnChange ).toHaveBeenCalledTimes( 1 );
			expect( mockOnChange ).toHaveBeenLastCalledWith( {
				height: undefined,
			} );

			// Height is updated to empty value and does not reset to default.
			expect( heightInput ).toHaveValue( null );
			expect( widthInput ).toHaveValue( 100 );
		} );

		it( 'updates width and calls onChange for empty value', async () => {
			const user = userEvent.setup();

			render(
				<ImageSizeControl
					imageHeight="100"
					imageWidth="100"
					onChange={ mockOnChange }
				/>
			);

			const heightInput = screen.getByRole( 'spinbutton', {
				name: 'Height',
			} );
			const widthInput = screen.getByRole( 'spinbutton', {
				name: 'Width',
			} );

			expect( heightInput ).toHaveValue( 100 );
			expect( widthInput ).toHaveValue( 100 );

			await user.clear( widthInput );

			// onChange is called and sets the dimension to undefined rather than
			// the empty string.
			expect( mockOnChange ).toHaveBeenCalledTimes( 1 );
			expect( mockOnChange ).toHaveBeenLastCalledWith( {
				width: undefined,
			} );

			// Width is updated to empty value and does not reset to default.
			expect( heightInput ).toHaveValue( 100 );
			expect( widthInput ).toHaveValue( null );
		} );
	} );

	describe( 'image size percentage presets', () => {
		it( 'updates height and width on selection', async () => {
			const user = userEvent.setup();

			render(
				<ImageSizeControl
					imageHeight="100"
					imageWidth="201"
					onChange={ mockOnChange }
				/>
			);

			const button = screen.getByRole( 'radio', {
				name: '50%',
				checked: false,
			} );

			await user.click( button );

			expect( button ).toBeChecked();

			// Both attributes are set to the rounded scaled value.
			expect( mockOnChange ).toHaveBeenLastCalledWith( {
				height: 50,
				width: 101,
			} );

			expect(
				screen.getByRole( 'spinbutton', { name: 'Height' } )
			).toHaveValue( 50 );

			expect(
				screen.getByRole( 'spinbutton', { name: 'Width' } )
			).toHaveValue( 101 );
		} );
	} );

	describe( 'image size slug presets', () => {
		const IMAGE_SIZE_OPTIONS = [
			{ value: 'thumbnail', label: 'Thumbnail' },
			{ value: 'medium', label: 'Medium' },
			{ value: 'large', label: 'Large' },
		];

		it( 'displays the selected slug', async () => {
			render(
				<ImageSizeControl
					imageSizeOptions={ IMAGE_SIZE_OPTIONS }
					slug="medium"
					onChange={ mockOnChange }
					onChangeImage={ mockOnChangeImage }
				/>
			);

			expect(
				await screen.findByRole( 'combobox', { name: 'Resolution' } )
			).toHaveTextContent( /^Medium$/ );
		} );

		it( 'displays a slug missing from the options as unavailable', async () => {
			const user = userEvent.setup();

			render(
				<ImageSizeControl
					imageSizeOptions={ IMAGE_SIZE_OPTIONS }
					slug="full"
					onChange={ mockOnChange }
					onChangeImage={ mockOnChangeImage }
				/>
			);

			const select = await screen.findByRole( 'combobox', {
				name: 'Resolution',
			} );
			expect( select ).toHaveTextContent( 'full (unavailable)' );

			await user.click( select );

			expect(
				await screen.findByRole( 'option', {
					name: 'full (unavailable)',
				} )
			).toHaveAttribute( 'aria-disabled', 'true' );
		} );

		it( 'passes the selected image-size slug and an event envelope after pointer selection', async () => {
			const user = userEvent.setup();

			render(
				<ImageSizeControl
					imageSizeOptions={ IMAGE_SIZE_OPTIONS }
					slug="medium"
					onChange={ mockOnChange }
					onChangeImage={ mockOnChangeImage }
				/>
			);

			await user.click(
				screen.getByRole( 'combobox', { name: 'Resolution' } )
			);
			await user.click(
				await screen.findByRole( 'option', {
					name: 'Thumbnail',
					exact: true,
				} as ByRoleOptions )
			);

			expect( mockOnChangeImage ).toHaveBeenCalledTimes( 1 );
			expect( mockOnChangeImage ).toHaveBeenLastCalledWith( 'thumbnail', {
				event: expect.objectContaining( { type: 'click', detail: 1 } ),
			} );
		} );

		it( 'passes the selected image-size slug and an event envelope after keyboard selection', async () => {
			const user = userEvent.setup();

			render(
				<ImageSizeControl
					imageSizeOptions={ IMAGE_SIZE_OPTIONS }
					slug="medium"
					isResizable={ false }
					onChange={ mockOnChange }
					onChangeImage={ mockOnChangeImage }
				/>
			);

			await user.tab();
			await user.keyboard( '{Enter}' );
			const selectedOption = await screen.findByRole( 'option', {
				name: 'Medium',
				exact: true,
			} as ByRoleOptions );
			await waitFor( () => expect( selectedOption ).toHaveFocus() );
			await user.keyboard( '{ArrowDown}{Enter}' );

			expect( mockOnChangeImage ).toHaveBeenCalledTimes( 1 );
			expect( mockOnChangeImage ).toHaveBeenLastCalledWith( 'large', {
				event: expect.objectContaining( { type: 'click', detail: 0 } ),
			} );
		} );
	} );
} );
