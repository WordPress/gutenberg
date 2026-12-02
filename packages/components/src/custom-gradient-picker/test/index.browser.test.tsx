import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { screen, waitFor } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { Suspense, startTransition, useState } from '@wordpress/element';
import '../../button/style.scss';
import '../style.scss';
import '../../dropdown/style.scss';
import '../../popover/style.scss';
import CustomGradientPicker from '../';
import DeprecatedCustomGradientPicker from '../deprecated';
import CustomGradientBar from '../gradient-bar';
import { KEYBOARD_CONTROL_POINT_VARIATION } from '../gradient-bar/constants';

function ControlledCustomGradientPicker( {
	initialValue = 'linear-gradient(90deg,rgb(0,0,0) 0%,rgb(255,255,255) 100%)',
	onChange,
}: {
	initialValue?: string;
	onChange?: ( value: string ) => void;
} ) {
	const [ value, setValue ] = useState( initialValue );
	return (
		<CustomGradientPicker
			value={ value }
			onChange={ ( nextValue ) => {
				setValue( nextValue );
				onChange?.( nextValue );
			} }
		/>
	);
}

describe( 'CustomGradientPicker', () => {
	describe( 'new gradient stop color picker', () => {
		it( 'preserves visual saturation when setting a new stop color through black', async () => {
			const { container } = await render(
				<ControlledCustomGradientPicker />
			);

			// eslint-disable-next-line testing-library/no-node-access
			const bar = container.querySelector(
				'.components-custom-gradient-picker__gradient-bar'
			) as HTMLElement;
			const barBounds = bar.getBoundingClientRect();
			expect( barBounds.width ).toBeGreaterThan( 0 );
			// Hover mid-bar so the insert-point control appears (away from 0%/100%).
			await userEvent.hover( bar, {
				position: { x: barBounds.width / 2, y: barBounds.height / 2 },
			} );

			// eslint-disable-next-line testing-library/no-node-access
			const insertButton = container.querySelector(
				'.components-custom-gradient-picker__insert-point-dropdown'
			) as HTMLElement;
			expect( insertButton ).toBeTruthy();
			await userEvent.click( insertButton );

			const colorSlider = screen.getByRole( 'slider', { name: 'Color' } );
			const sliderBounds = colorSlider.getBoundingClientRect();
			expect( sliderBounds.width ).toBeGreaterThan( 0 );
			expect( sliderBounds.height ).toBeGreaterThan( 0 );

			// Choose a saturated mid-brightness color — creates the new stop and
			// exercises parent gradient updates while picking.
			await userEvent.click( colorSlider, {
				position: {
					x: sliderBounds.width * 0.8,
					y: sliderBounds.height * 0.2,
				},
			} );

			// ColorPicker content is portaled; pointer has no accessible role.
			// eslint-disable-next-line testing-library/no-node-access
			const pointer = document.querySelector(
				'.react-colorful__saturation-pointer'
			) as HTMLElement;
			expect( pointer ).toBeTruthy();
			const surface = pointer.offsetParent as HTMLElement;
			const leftBefore =
				( pointer.offsetLeft / surface.clientWidth ) * 100;
			expect( leftBefore ).toBeGreaterThan( 50 );

			// Keyboard to black — must not reset saturation via HSVA↔HSLA echo
			// while the gradient parent keeps updating (#80110 / #80205).
			colorSlider.focus();
			for ( let i = 0; i < 20; i++ ) {
				await userEvent.keyboard( '{ArrowDown}' );
			}

			expect(
				( pointer.offsetTop / surface.clientHeight ) * 100
			).toBeCloseTo( 100 );
			expect(
				( pointer.offsetLeft / surface.clientWidth ) * 100
			).toBeCloseTo( leftBefore );

			// Close the portaled popover so later tests are not affected by
			// asynchronous Popover position updates.
			await userEvent.click( insertButton );
			await waitFor( () => {
				expect(
					screen.queryByRole( 'slider', { name: 'Color' } )
				).not.toBeInTheDocument();
			} );
		} );
	} );

	describe( 'control point keyboard movement', () => {
		it( 'keeps focus on a control point moved past another one', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();
			await render(
				<ControlledCustomGradientPicker
					initialValue="linear-gradient(90deg,#ff0000 40%,#0000ff 50%)"
					onChange={ onChange }
				/>
			);

			await user.tab();
			expect(
				screen.getByRole( 'button', {
					name: /position 40% with color code #ff0000/,
				} )
			).toHaveFocus();

			// The first press ties the points; the second passes the other one.
			await user.keyboard( '[ArrowRight][ArrowRight][ArrowRight]' );

			expect( onChange ).toHaveBeenLastCalledWith(
				'linear-gradient(90deg,rgb(0,0,255) 50%,rgb(255,0,0) 70%)'
			);
			expect(
				screen.getByRole( 'button', {
					name: /position 70% with color code rgb\(255,0,0\)/,
				} )
			).toHaveFocus();
		} );

		it( 'keeps focus on a moved control point that ties an identical one', async () => {
			const user = userEvent.setup();
			await render(
				<ControlledCustomGradientPicker initialValue="linear-gradient(90deg,#ff0000 40%,#0000ff 50%,#ff0000 50%)" />
			);
			const points = screen.getAllByRole( 'button', {
				name: /Gradient control point/,
			} );
			points[ 2 ].focus();

			await user.keyboard( '[ArrowLeft]' );

			// The stable sort keeps the moved point after the identical one.
			expect(
				screen.getAllByRole( 'button', {
					name: /Gradient control point/,
				} )[ 1 ]
			).toHaveFocus();
			await user.tab();
			expect(
				screen.getByRole( 'button', {
					name: /position 50% with color code rgb\(0,0,255\)/,
				} )
			).toHaveFocus();
		} );
	} );

	describe( 'GradientTypePicker selection', () => {
		it( 'keeps an empty gradient unchanged when Linear is reselected', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();

			await render(
				<CustomGradientPicker value={ null } onChange={ onChange } />
			);

			await user.click(
				screen.getByRole( 'combobox', { name: 'Type' } )
			);
			await user.click(
				screen.getByRole( 'option', { name: 'Linear' } )
			);

			expect( onChange ).not.toHaveBeenCalled();
		} );

		it( 'does not emit a change when the current gradient type is reselected', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();

			await render(
				<CustomGradientPicker
					value="linear-gradient(125deg,#ff0000 0%,#0000ff 100%)"
					onChange={ onChange }
				/>
			);

			await user.click(
				screen.getByRole( 'combobox', { name: 'Type' } )
			);
			await user.click(
				screen.getByRole( 'option', { name: 'Linear', selected: true } )
			);

			expect( onChange ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'GradientTypePicker angle persistence', () => {
		it( 'restores the committed linear angle after an update is suspended', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();
			const suspend = vi.fn();
			const pending = new Promise< never >( () => {} );

			function PendingUpdate(): never {
				suspend();
				throw pending;
			}

			const picker = ( value: string, isPending = false ) => (
				<Suspense fallback="Loading">
					<CustomGradientPicker
						value={ value }
						onChange={ onChange }
					/>
					{ isPending && <PendingUpdate /> }
				</Suspense>
			);
			const { rerender } = await render(
				picker( 'linear-gradient(45deg,red 0%,blue 100%)' )
			);

			let update: ReturnType< typeof rerender > | undefined;
			startTransition( () => {
				update = rerender(
					picker( 'linear-gradient(120deg,red 0%,blue 100%)', true )
				);
			} );
			await update;
			expect( suspend ).toHaveBeenCalled();
			expect( screen.queryByText( 'Loading' ) ).not.toBeInTheDocument();

			await rerender( picker( 'radial-gradient(red 0%,blue 100%)' ) );
			await user.click(
				screen.getByRole( 'combobox', { name: 'Type' } )
			);
			await user.click(
				screen.getByRole( 'option', { name: 'Linear' } )
			);

			expect( onChange ).toHaveBeenCalledWith(
				expect.stringContaining( '45deg' )
			);
		} );

		it( 'should restore the previous linear angle when switching from radial back to linear', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();

			await render(
				<ControlledCustomGradientPicker
					initialValue="linear-gradient(125deg,rgb(0,0,0) 0%,rgb(255,255,255) 100%)"
					onChange={ onChange }
				/>
			);

			const typeSelect = screen.getByRole( 'combobox', {
				name: /type/i,
			} );
			await user.click( typeSelect );
			await user.click(
				screen.getByRole( 'option', { name: 'Radial' } )
			);
			await user.click( typeSelect );
			await user.click(
				screen.getByRole( 'option', { name: 'Linear' } )
			);

			// Verify the angle from before the radial switch is restored, not the default
			const lastCall =
				onChange.mock.calls[ onChange.mock.calls.length - 1 ][ 0 ];
			expect( lastCall ).toContain( '125deg' );
		} );

		it( 'should use HORIZONTAL_GRADIENT_ORIENTATION when no prior linear angle exists', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();

			// Start with a radial gradient so there is no previous linear angle in the ref
			await render(
				<CustomGradientPicker
					value="radial-gradient(rgb(0,0,0) 0%, rgb(255,255,255) 100%)"
					onChange={ onChange }
				/>
			);

			const typeSelect = screen.getByRole( 'combobox', {
				name: /type/i,
			} );
			await user.click( typeSelect );
			await user.click(
				screen.getByRole( 'option', { name: 'Linear' } )
			);

			const lastCall =
				onChange.mock.calls[ onChange.mock.calls.length - 1 ][ 0 ];
			expect( lastCall ).toContain( '90deg' );
		} );

		it( 'should not restore angle when switching to radial', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();

			await render(
				<CustomGradientPicker
					value="linear-gradient(45deg, rgb(0,0,0) 0%, rgb(255,255,255) 100%)"
					onChange={ onChange }
				/>
			);

			const typeSelect = screen.getByRole( 'combobox', {
				name: /type/i,
			} );
			await user.click( typeSelect );
			await user.click(
				screen.getByRole( 'option', { name: 'Radial' } )
			);

			// Radial gradients have no orientation, so deg should not appear in the output
			const lastCall =
				onChange.mock.calls[ onChange.mock.calls.length - 1 ][ 0 ];
			expect( lastCall ).not.toContain( 'deg' );
		} );
	} );

	describe( 'with a color interpolation method', () => {
		// The gradient from the issue. It has more color stops than the default
		// gradient the picker falls back to, so the assertions below can only
		// pass when this is the gradient being edited.
		const INTERPOLATED_GRADIENT =
			'linear-gradient(in oklch 160deg,#009ED4 0%,#003366 45%,#452955 65%,#F08119 95%,#FFCE00 100%)';

		it( 'shows the color stops and angle of a gradient that has an interpolation method', async () => {
			await render(
				<CustomGradientPicker
					value={ INTERPOLATED_GRADIENT }
					onChange={ vi.fn() }
				/>
			);

			expect(
				screen
					.getAllByRole( 'button', {
						name: /Gradient control point/,
					} )
					.map( ( point ) => point.getAttribute( 'aria-label' ) )
			).toEqual( [
				'Gradient control point at position 0% with color code #009ED4.',
				'Gradient control point at position 45% with color code #003366.',
				'Gradient control point at position 65% with color code #452955.',
				'Gradient control point at position 95% with color code #F08119.',
				'Gradient control point at position 100% with color code #FFCE00.',
			] );
			expect(
				screen.getByRole( 'spinbutton', { name: 'Angle' } )
			).toHaveValue( 160 );
		} );

		it( 'keeps the interpolation method when the angle changes', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();

			await render(
				<CustomGradientPicker
					value={ INTERPOLATED_GRADIENT }
					onChange={ onChange }
				/>
			);

			screen.getByRole( 'spinbutton', { name: 'Angle' } ).focus();
			await user.keyboard( '[ArrowUp]' );

			const lastCall =
				onChange.mock.calls[ onChange.mock.calls.length - 1 ][ 0 ];
			expect( lastCall ).toBe(
				'linear-gradient(in oklch 161deg,#009ED4 0%,#003366 45%,#452955 65%,#F08119 95%,#FFCE00 100%)'
			);
		} );

		it( 'keeps the interpolation method when switching to a radial gradient', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();

			await render(
				<CustomGradientPicker
					value={ INTERPOLATED_GRADIENT }
					onChange={ onChange }
				/>
			);

			await user.click(
				screen.getByRole( 'combobox', { name: /type/i } )
			);
			await user.click(
				screen.getByRole( 'option', { name: 'Radial' } )
			);

			const lastCall =
				onChange.mock.calls[ onChange.mock.calls.length - 1 ][ 0 ];
			expect( lastCall ).toBe(
				'radial-gradient(in oklch,#009ED4 0%,#003366 45%,#452955 65%,#F08119 95%,#FFCE00 100%)'
			);
		} );

		it( 'keeps the interpolation method when a color stop moves', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();

			await render(
				<CustomGradientPicker
					value={ INTERPOLATED_GRADIENT }
					onChange={ onChange }
				/>
			);

			const [ firstPoint ] = screen.getAllByRole( 'button', {
				name: /Gradient control point/,
			} );
			firstPoint.focus();
			await user.keyboard( '[ArrowRight]' );

			// Moving a color stop rewrites every color as `rgb()`.
			const lastCall =
				onChange.mock.calls[ onChange.mock.calls.length - 1 ][ 0 ];
			expect( lastCall ).toBe(
				`linear-gradient(in oklch 160deg,rgb(0,158,212) ${ KEYBOARD_CONTROL_POINT_VARIATION }%,rgb(0,51,102) 45%,rgb(69,41,85) 65%,rgb(240,129,25) 95%,rgb(255,206,0) 100%)`
			);
		} );
	} );
} );

describe( 'CustomGradientBar', () => {
	const POINTS = [
		{ position: 0, color: 'rgb(0,0,0)' },
		{ position: 100, color: 'rgb(255,255,255)' },
	];

	it.each( [ 'top', 'bottom' ] )(
		'adds a control point from the %s of the gradient bar',
		async ( edge ) => {
			const onChange = vi.fn();
			const { container } = await render(
				<CustomGradientBar
					background="linear-gradient(90deg, black, white)"
					hasGradient
					value={ POINTS }
					onChange={ onChange }
				/>
			);
			// eslint-disable-next-line testing-library/no-node-access -- The gradient background has no accessible role.
			const bar = container.querySelector< HTMLElement >(
				'.components-custom-gradient-picker__gradient-bar'
			)!;
			const bounds = bar.getBoundingClientRect();
			const position = {
				x: bounds.width / 2,
				y: edge === 'top' ? 1 : bounds.height - 1,
			};

			await userEvent.hover( bar, { position } );
			// eslint-disable-next-line testing-library/no-node-access -- The inserter has no accessible name.
			const inserter = container.querySelector< HTMLElement >(
				'.components-custom-gradient-picker__insert-point-dropdown'
			)!;
			expect( inserter ).toBeVisible();
			await userEvent.click( bar, { position } );
			expect( inserter ).toHaveAttribute( 'aria-expanded', 'true' );

			await userEvent.click(
				screen.getByRole( 'slider', { name: 'Color' } )
			);
			expect( onChange ).toHaveBeenCalledWith(
				expect.arrayContaining( [
					...POINTS,
					{ position: 50, color: expect.any( String ) },
				] )
			);
			await userEvent.keyboard( '{Escape}' );
		}
	);

	// The counterpart to the duotone bar's tests: positioning is on unless a
	// consumer opts out, so arrow keys must still move a control point.
	it( 'moves a control point with the arrow keys', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();

		await render(
			<CustomGradientBar
				background="linear-gradient(90deg,rgb(0,0,0) 0%,rgb(255,255,255) 100%)"
				hasGradient
				value={ POINTS }
				onChange={ onChange }
			/>
		);

		const [ firstPoint ] = screen.getAllByRole( 'button', {
			name: /Gradient control point/,
		} );

		// The description still offers positioning and removal, which the
		// duotone bar's shorter one drops.
		expect( firstPoint ).toHaveAccessibleDescription(
			/change the gradient position.+remove the control point/
		);

		firstPoint.focus();
		await user.keyboard( '[ArrowRight]' );

		expect( onChange ).toHaveBeenCalledWith( [
			{ position: KEYBOARD_CONTROL_POINT_VARIATION, color: 'rgb(0,0,0)' },
			POINTS[ 1 ],
		] );
	} );

	it( 'does not move focus back to a moved control point after focus leaves it', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		const points = [
			{ position: 30, color: 'rgb(255,0,0)' },
			{ position: 70, color: 'rgb(0,0,255)' },
		];
		const props = {
			background: 'linear-gradient(90deg, red, blue)',
			hasGradient: true,
			onChange,
		};
		const view = await render(
			<CustomGradientBar { ...props } value={ points } />
		);
		const [ red, blue ] = screen.getAllByRole( 'button', {
			name: /Gradient control point/,
		} );
		red.focus();
		await user.keyboard( '[ArrowRight]' );
		blue.focus();

		// The parent applies the move after focus has left the moved point.
		await view.rerender(
			<CustomGradientBar
				{ ...props }
				value={ [ { ...points[ 0 ], position: 40 }, points[ 1 ] ] }
			/>
		);

		expect( blue ).toHaveFocus();
	} );

	it( 'does not move focus when the parent rejects a move and later changes another control point', async () => {
		const user = userEvent.setup();
		const points = [
			{ position: 40, color: 'rgb(255,0,0)' },
			{ position: 50, color: 'rgb(255,0,0)' },
			{ position: 70, color: 'rgb(0,0,255)' },
		];
		const props = {
			background: 'linear-gradient(90deg, red, blue)',
			hasGradient: true,
			onChange: vi.fn(),
		};
		const view = await render(
			<CustomGradientBar { ...props } value={ points } />
		);
		const [ first ] = screen.getAllByRole( 'button', {
			name: /Gradient control point/,
		} );
		first.focus();
		await user.keyboard( '[ArrowRight]' );

		// The parent ignores the move, then changes the last point's color.
		await view.rerender(
			<CustomGradientBar
				{ ...props }
				value={ [
					points[ 0 ],
					points[ 1 ],
					{ ...points[ 2 ], color: 'rgb(0,128,0)' },
				] }
			/>
		);

		expect( first ).toHaveFocus();
	} );

	it( 'keeps focus on a moved control point when the parent renders before applying the move', async () => {
		const user = userEvent.setup();
		const points = [
			{ position: 50, color: 'rgb(255,0,0)' },
			{ position: 50, color: 'rgb(0,0,255)' },
		];
		const props = {
			background: 'linear-gradient(90deg, red, blue)',
			hasGradient: true,
			onChange: vi.fn(),
		};
		const view = await render(
			<CustomGradientBar { ...props } value={ points } />
		);
		screen
			.getByRole( 'button', {
				name: /position 50% with color code rgb\(255,0,0\)/,
			} )
			.focus();
		await user.keyboard( '[ArrowRight]' );

		await view.rerender(
			<CustomGradientBar { ...props } value={ [ ...points ] } />
		);
		await view.rerender(
			<CustomGradientBar
				{ ...props }
				value={ [ points[ 1 ], { ...points[ 0 ], position: 60 } ] }
			/>
		);

		expect(
			screen.getByRole( 'button', {
				name: /position 60% with color code rgb\(255,0,0\)/,
			} )
		).toHaveFocus();
	} );

	it( 'moves a control point when dragged from above its handle', async () => {
		const onChange = vi.fn();

		const { container } = await render(
			<CustomGradientBar
				background="linear-gradient(90deg,rgb(0,0,0) 0%,rgb(255,255,255) 100%)"
				hasGradient
				value={ POINTS }
				onChange={ onChange }
			/>
		);

		// eslint-disable-next-line testing-library/no-node-access
		const markers = container.querySelector(
			'.components-custom-gradient-picker__markers-container'
		) as HTMLElement;
		expect( markers.getBoundingClientRect().width ).toBeGreaterThan( 0 );
		// eslint-disable-next-line testing-library/no-node-access -- The gradient background has no accessible role.
		const bar = markers.closest< HTMLElement >(
			'.components-custom-gradient-picker__gradient-bar'
		)!;
		const bounds = bar.getBoundingClientRect();

		const [ firstPoint ] = screen.getAllByRole( 'button', {
			name: /Gradient control point/,
		} );

		const pointBounds = firstPoint.getBoundingClientRect();
		await userEvent.dragAndDrop( bar, bar, {
			sourcePosition: {
				x: pointBounds.x - bounds.x + pointBounds.width / 2,
				y: 1,
			},
			targetPosition: { x: bounds.width / 2, y: bounds.height / 2 },
		} );

		// The midpoint of the rendered container is 50%.
		expect( onChange ).toHaveBeenCalledWith( [
			{ position: 50, color: 'rgb(0,0,0)' },
			POINTS[ 1 ],
		] );
	} );

	it( 'does not move a control point when dragged and positioning is disabled', async () => {
		const onChange = vi.fn();

		const { container } = await render(
			<CustomGradientBar
				background="linear-gradient(90deg,rgb(0,0,0) 0%,rgb(255,255,255) 100%)"
				hasGradient
				disablePositioning
				value={ POINTS }
				onChange={ onChange }
			/>
		);

		// eslint-disable-next-line testing-library/no-node-access
		const markers = container.querySelector(
			'.components-custom-gradient-picker__markers-container'
		) as HTMLElement;
		expect( markers.getBoundingClientRect().width ).toBeGreaterThan( 0 );
		// eslint-disable-next-line testing-library/no-node-access -- The gradient background has no accessible role.
		const bar = markers.closest< HTMLElement >(
			'.components-custom-gradient-picker__gradient-bar'
		)!;
		const bounds = bar.getBoundingClientRect();

		const [ firstPoint ] = screen.getAllByRole( 'button', {
			name: /Gradient control point/,
		} );

		await userEvent.dragAndDrop( firstPoint, bar, {
			targetPosition: { x: bounds.width / 2, y: bounds.height / 2 },
		} );

		expect( onChange ).not.toHaveBeenCalled();
	} );

	it( 'does not move a control point when positioning is disabled', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();

		await render(
			<CustomGradientBar
				background="linear-gradient(90deg,rgb(0,0,0) 0%,rgb(255,255,255) 100%)"
				hasGradient
				disablePositioning
				value={ POINTS }
				onChange={ onChange }
			/>
		);

		const [ firstPoint ] = screen.getAllByRole( 'button', {
			name: /Gradient control point/,
		} );
		firstPoint.focus();
		await user.keyboard( '[ArrowRight]' );

		expect( onChange ).not.toHaveBeenCalled();
	} );
} );

describe( 'CustomGradientPicker public export', () => {
	it( 'renders the gradient editor and logs a deprecation warning', async () => {
		await render( <DeprecatedCustomGradientPicker onChange={ vi.fn() } /> );

		expect(
			screen.getByRole( 'combobox', { name: 'Type' } )
		).toBeVisible();
		expect( console ).toHaveWarnedWith(
			'wp.components.CustomGradientPicker is deprecated since version 7.3. Please use wp.components.GradientPicker instead. Note: Set `clearable={ false }` to render only the custom gradient editor.'
		);
	} );
} );
