import { beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { speak } from '@wordpress/a11y';
import { Suspense, startTransition, useState } from '@wordpress/element';
import '../../button/style.scss';
import '../style.scss';
import '../../dropdown/style.scss';
import '../../popover/style.scss';
import CustomGradientPicker from '../';
import DeprecatedCustomGradientPicker from '../deprecated';
import CustomGradientBar from '../gradient-bar';
import { KEYBOARD_CONTROL_POINT_VARIATION } from '../gradient-bar/constants';

vi.mock( import( '@wordpress/a11y' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	speak: vi.fn(),
} ) );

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
	beforeEach( () => {
		vi.mocked( speak ).mockClear();
	} );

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
			await render(
				<ControlledCustomGradientPicker initialValue="linear-gradient(90deg,#ff0000 40%,#0000ff 50%)" />
			);

			// Focus the point directly, not with Tab. A pointer left over the bar
			// by an earlier test adds an insert-point button before the points.
			screen
				.getByRole( 'button', {
					name: /position 40% with color code #ff0000/,
				} )
				.focus();

			// The first press ties the points and the second passes the other
			// one. The third shows that the arrow keys still move the same point.
			await user.keyboard( '[ArrowRight][ArrowRight][ArrowRight]' );

			expect(
				screen.getByRole( 'button', {
					name: /position 70% with color code rgb\(255,0,0\)/,
				} )
			).toHaveFocus();
		} );

		it( 'keeps moving the same point after it ties an identical one', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();
			await render(
				<ControlledCustomGradientPicker
					initialValue="linear-gradient(90deg,#ff0000 40%,#0000ff 40%,#008000 50%,#ff0000 50%)"
					onChange={ onChange }
				/>
			);
			screen
				.getAllByRole( 'button', {
					name: /Gradient control point/,
				} )[ 3 ]
				.focus();

			// The first press ties the moved point with the first one. The order
			// of points at one position sets the hard edge, so the second press
			// must move the same point.
			await user.keyboard( '[ArrowLeft][ArrowLeft]' );

			expect( onChange ).toHaveBeenLastCalledWith(
				'linear-gradient(90deg,rgb(255,0,0) 30%,rgb(255,0,0) 40%,rgb(0,0,255) 40%,rgb(0,128,0) 50%)'
			);
		} );
	} );

	describe( 'control point keyboard removal', () => {
		const THREE_POINTS =
			'linear-gradient(90deg,rgb(255,0,0) 0%,rgb(0,255,0) 50%,rgb(0,0,255) 100%)';

		it.each( [ 'Delete', 'Backspace' ] )(
			'removes the focused control point with %s and focuses the next one',
			async ( key ) => {
				const user = userEvent.setup();
				const onChange = vi.fn();
				const onKeyDown = vi.fn();
				await render(
					// eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Stands in for an ancestor with its own key handling.
					<div onKeyDown={ onKeyDown }>
						<ControlledCustomGradientPicker
							initialValue={ THREE_POINTS }
							onChange={ onChange }
						/>
					</div>
				);

				screen.getByRole( 'button', { name: /position 50%/ } ).focus();
				await user.keyboard( `{${ key }}` );

				expect( onChange ).toHaveBeenCalledExactlyOnceWith(
					'linear-gradient(90deg,rgb(255,0,0) 0%,rgb(0,0,255) 100%)'
				);
				expect(
					screen.getByRole( 'button', { name: /position 100%/ } )
				).toHaveFocus();
				expect( onKeyDown ).not.toHaveBeenCalled();
				expect( speak ).toHaveBeenCalledExactlyOnceWith(
					'Control point removed.',
					'assertive'
				);
			}
		);

		it( 'focuses the new last control point after removing the last one', async () => {
			const user = userEvent.setup();
			await render(
				<ControlledCustomGradientPicker initialValue={ THREE_POINTS } />
			);

			screen.getByRole( 'button', { name: /position 100%/ } ).focus();
			await user.keyboard( '{Delete}' );

			expect(
				screen.queryByRole( 'button', { name: /position 100%/ } )
			).not.toBeInTheDocument();
			expect(
				screen.getByRole( 'button', { name: /position 50%/ } )
			).toHaveFocus();
		} );

		it( 'closes the color picker of the removed control point', async () => {
			const user = userEvent.setup();
			await render(
				<ControlledCustomGradientPicker initialValue={ THREE_POINTS } />
			);

			const point = screen.getByRole( 'button', {
				name: /position 50%/,
			} );
			await user.click( point );
			expect(
				screen.getByRole( 'slider', { name: 'Color' } )
			).toBeVisible();
			point.focus();
			await user.keyboard( '{Delete}' );

			await waitFor( () => {
				expect(
					screen.queryByRole( 'slider', { name: 'Color' } )
				).not.toBeInTheDocument();
			} );
			expect(
				screen.getByRole( 'button', { name: /position 100%/ } )
			).toHaveFocus();
		} );

		it( 'closes the open color picker of another control point', async () => {
			const user = userEvent.setup();
			await render(
				<ControlledCustomGradientPicker initialValue={ THREE_POINTS } />
			);

			const point = screen.getByRole( 'button', {
				name: /position 50%/,
			} );
			await user.click( point );
			point.focus();
			await user.tab( { shift: true } );
			expect(
				screen.getByRole( 'button', { name: /position 0%/ } )
			).toHaveFocus();
			expect(
				screen.getByRole( 'slider', { name: 'Color' } )
			).toBeVisible();
			await user.keyboard( '{Delete}' );

			await waitFor( () => {
				expect(
					screen.queryByRole( 'slider', { name: 'Color' } )
				).not.toBeInTheDocument();
			} );
			expect(
				screen.getByRole( 'button', { name: /position 50%/ } )
			).toHaveFocus();
		} );

		it( 'removes only one control point while the key is held', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();
			await render(
				<ControlledCustomGradientPicker
					initialValue="linear-gradient(90deg,rgb(255,0,0) 0%,rgb(0,255,0) 25%,rgb(0,0,0) 50%,rgb(255,255,255) 75%,rgb(0,0,255) 100%)"
					onChange={ onChange }
				/>
			);

			screen.getByRole( 'button', { name: /position 25%/ } ).focus();
			await user.keyboard( '{Delete>5/}' );

			expect( onChange ).toHaveBeenCalledExactlyOnceWith(
				'linear-gradient(90deg,rgb(255,0,0) 0%,rgb(0,0,0) 50%,rgb(255,255,255) 75%,rgb(0,0,255) 100%)'
			);
		} );

		it( 'does not restore a control point removed during a drag', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();
			const { container } = await render(
				<ControlledCustomGradientPicker
					initialValue={ THREE_POINTS }
					onChange={ onChange }
				/>
			);

			// eslint-disable-next-line testing-library/no-node-access
			const bar = container.querySelector(
				'.components-custom-gradient-picker__gradient-bar'
			) as HTMLElement;
			const { width, height } = bar.getBoundingClientRect();
			const point = screen.getByRole( 'button', {
				name: /position 50%/,
			} );
			point.focus();
			// `userEvent` cannot press the mouse button without releasing it.
			fireEvent.mouseDown( point );
			await user.hover( bar, {
				position: { x: width * 0.7, y: height / 2 },
			} );
			expect( onChange ).toHaveBeenCalled();

			onChange.mockClear();
			await user.keyboard( '{Delete}' );
			await user.hover( bar, {
				position: { x: width * 0.3, y: height / 2 },
			} );

			expect( onChange ).toHaveBeenCalledExactlyOnceWith(
				'linear-gradient(90deg,rgb(255,0,0) 0%,rgb(0,0,255) 100%)'
			);
		} );

		it( 'describes the removal keys only while a control point can be removed', async () => {
			const user = userEvent.setup();
			await render(
				<ControlledCustomGradientPicker initialValue={ THREE_POINTS } />
			);

			const point = screen.getByRole( 'button', { name: /position 0%/ } );
			expect( point ).toHaveAccessibleDescription(
				/Press Delete or Backspace to remove the control point/
			);

			point.focus();
			await user.keyboard( '{Delete}' );

			expect(
				screen.getByRole( 'button', { name: /position 50%/ } )
			).not.toHaveAccessibleDescription( /Delete or Backspace/ );
		} );

		it( 'keeps the last two control points', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();
			await render(
				<ControlledCustomGradientPicker onChange={ onChange } />
			);

			screen.getByRole( 'button', { name: /position 0%/ } ).focus();
			await user.keyboard( '{Delete}{Backspace}' );

			expect( onChange ).not.toHaveBeenCalled();
			expect( speak ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'control point removal', () => {
		it.each( [
			[ 'next', 'a middle', 50, 100 ],
			[ 'previous', 'the last', 100, 50 ],
		] )(
			'moves focus to the %s point after removing %s one',
			async ( _target, _removed, position, focusedPosition ) => {
				const user = userEvent.setup();
				await render(
					<ControlledCustomGradientPicker initialValue="linear-gradient(90deg,#ff0000 0%,#00ff00 50%,#0000ff 100%)" />
				);

				screen
					.getByRole( 'button', {
						name: new RegExp(
							`position ${ position }% with color code`
						),
					} )
					.focus();
				await user.keyboard( '[Enter]' );
				(
					await screen.findByRole( 'button', {
						name: 'Remove Control Point',
					} )
				).focus();
				await user.keyboard( '[Enter]' );

				expect(
					screen.getByRole( 'button', {
						name: new RegExp(
							`position ${ focusedPosition }% with color code`
						),
					} )
				).toHaveFocus();
				expect( speak ).toHaveBeenCalledExactlyOnceWith(
					'Control point removed.',
					'assertive'
				);
			}
		);
	} );

	describe( 'GradientTypePicker selection', () => {
		it.each( [
			[ 'an empty gradient', null ],
			[
				'a linear gradient',
				'linear-gradient(125deg,#ff0000 0%,#0000ff 100%)',
			],
		] )(
			'does not emit a change when Linear is reselected for %s',
			async ( _, value ) => {
				const user = userEvent.setup();
				const onChange = vi.fn();

				await render(
					<CustomGradientPicker
						value={ value }
						onChange={ onChange }
					/>
				);

				await user.click(
					screen.getByRole( 'combobox', { name: 'Type' } )
				);
				await user.click(
					screen.getByRole( 'option', {
						name: 'Linear',
						selected: true,
					} )
				);

				expect( onChange ).not.toHaveBeenCalled();
			}
		);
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
	// The background does not affect the control points.
	const BAR_PROPS = {
		background: 'linear-gradient(90deg, black, white)',
		hasGradient: true,
	};

	it.each( [ 'top', 'bottom' ] )(
		'adds a control point from the %s of the gradient bar',
		async ( edge ) => {
			const onChange = vi.fn();
			const { container } = await render(
				<CustomGradientBar
					{ ...BAR_PROPS }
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
				{ ...BAR_PROPS }
				value={ POINTS }
				onChange={ onChange }
			/>
		);

		const [ firstPoint ] = screen.getAllByRole( 'button', {
			name: /Gradient control point/,
		} );

		// The description still offers positioning, which the duotone bar's
		// shorter one drops.
		expect( firstPoint ).toHaveAccessibleDescription(
			/change the gradient position/
		);

		firstPoint.focus();
		await user.keyboard( '[ArrowRight]' );

		expect( onChange ).toHaveBeenCalledWith( [
			{ position: KEYBOARD_CONTROL_POINT_VARIATION, color: 'rgb(0,0,0)' },
			POINTS[ 1 ],
		] );
	} );

	it( 'moves a control point when dragged from above its handle', async () => {
		const onChange = vi.fn();

		const { container } = await render(
			<CustomGradientBar
				{ ...BAR_PROPS }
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
				{ ...BAR_PROPS }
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
				{ ...BAR_PROPS }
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

	it( 'does not remove a control point when the inserter is disabled', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();

		await render(
			<CustomGradientBar
				{ ...BAR_PROPS }
				disableInserter
				value={ [
					POINTS[ 0 ],
					{ position: 50, color: 'rgb(0,255,0)' },
					POINTS[ 1 ],
				] }
				onChange={ onChange }
			/>
		);

		screen.getByRole( 'button', { name: /position 50%/ } ).focus();
		await user.keyboard( '{Delete}{Backspace}' );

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
