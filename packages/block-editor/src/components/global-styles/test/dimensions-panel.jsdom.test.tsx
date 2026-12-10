import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from '@wordpress/element';
import DimensionsPanel from '../dimensions-panel';
import type { DimensionsPanelProps, PanelStyle } from '../types';
import {
	getStyleForState,
	setStyleForState,
} from '../../../hooks/block-style-state';

globalThis.wpVitest.mockMatchMedia();

// `AspectRatioTool` reads its option list from the block-editor data
// store via `useSettings`. Mock that hook so the tests can render the
// full set of inherited and selectable ratios without spinning up a
// store registry. Per-call resolution lets the same mock answer all
// of the paths the tool requests on a single render.
vi.mock( import( '../../use-settings' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		...actual,
		useSettings: vi.fn( ( ...paths ) =>
			paths.map( ( path ) => {
				switch ( path ) {
					case 'dimensions.aspectRatios.default':
						return [
							{ name: 'Square', slug: 'square', ratio: '1' },
							{
								name: 'Standard',
								slug: 'standard',
								ratio: '4/3',
							},
							{ name: 'Wide', slug: 'wide', ratio: '16/9' },
						];
					case 'dimensions.aspectRatios.theme':
						return [];
					case 'dimensions.defaultAspectRatios':
						return true;
					case 'dimensions.dimensionSizes':
						return undefined;
					case 'spacing.units':
						return [ '%', 'px', 'em', 'rem', 'vh', 'vw' ];
					// `useSpacingSizes` reads these for SpacingSizesControl.
					// The spacing slider tests rely on them being populated;
					// other tests don't render SpacingSizesControl, so the
					// slider hook doesn't reach this path for them.
					case 'spacing.spacingSizes.custom':
						return [];
					case 'spacing.spacingSizes.theme':
						return [];
					case 'spacing.spacingSizes.default':
						return [
							{ name: 'Small', slug: '20', size: '12px' },
							{ name: 'Medium', slug: '40', size: '24px' },
							{ name: 'Large', slug: '60', size: '48px' },
						];
					case 'spacing.defaultSpacingSizes':
						return true;
					default:
						return undefined;
				}
			} )
		),
	};
} );

/**
 * Tests for inherited values in `DimensionsPanel`.
 *
 * The control's `value` prop reads from local `value` only; inherited values
 * are surfaced through placeholders or at-rest selected options when local
 * paths are empty.
 */

const baseSettings = {
	layout: {
		contentSize: '600px',
		wideSize: '1100px',
	},
	spacing: {
		blockGap: true,
		padding: true,
		margin: true,
		units: [ 'px', 'em', 'rem' ],
	},
};

const settingsWithAxialGap = {
	...baseSettings,
	spacing: {
		...baseSettings.spacing,
		blockGap: [ 'horizontal', 'vertical' ],
	},
};

const settingsWithDimensions = {
	...baseSettings,
	dimensions: {
		minHeight: true,
		height: true,
		minWidth: true,
		width: true,
		aspectRatio: true,
		aspectRatios: {
			default: [
				{ name: 'Square', slug: 'square', ratio: '1' },
				{ name: 'Standard', slug: 'standard', ratio: '4/3' },
				{ name: 'Wide', slug: 'wide', ratio: '16/9' },
			],
		},
		defaultAspectRatios: true,
	},
};

const settingsWithSpacingPresets = {
	...baseSettings,
	spacing: {
		...baseSettings.spacing,
		spacingSizes: {
			default: [
				{ name: 'Small', slug: '20', size: '12px' },
				{ name: 'Medium', slug: '40', size: '24px' },
				{ name: 'Large', slug: '60', size: '48px' },
			],
		},
		defaultSpacingSizes: true,
	},
};

// Render helper that fills in the boilerplate props every test repeats.
function renderPanel(
	props: Omit< DimensionsPanelProps, 'onChange' > &
		Partial< Pick< DimensionsPanelProps, 'onChange' > >
) {
	return render(
		<DimensionsPanel
			onChange={ () => {} }
			panelId="test-panel"
			{ ...props }
		/>
	);
}

// Asserts the placeholder treatment for a control. A control can inherit a
// value while showing no placeholder when the inherited sides differ
// (BoxControl cannot render a per-side placeholder).
function expectPlaceholderState(
	el: HTMLElement,
	placeholder?: string | null
) {
	if ( placeholder ) {
		expect( el ).toHaveAttribute( 'placeholder', placeholder );
	} else {
		expect( el ).not.toHaveAttribute( 'placeholder' );
	}
}

// `getByLabelText` for the DimensionControl archetype matches both the inner
// UnitControl input and the sibling RangeControl slider, so filter to the
// text input element by class.
const getDimensionInput = ( label: RegExp ) =>
	screen
		.getAllByLabelText( label )
		.find( ( el ) =>
			el.classList.contains( 'components-input-control__input' )
		);

const getPaddingAllSides = () =>
	within( screen.getByRole( 'group', { name: /Padding/ } ) ).getByRole(
		'textbox',
		{ name: 'All sides' }
	);

const getPaddingSliders = () =>
	// Sliders are range inputs.
	( screen.getAllByRole( 'slider' ) as HTMLInputElement[] ).filter( ( s ) =>
		/padding/i.test( s.getAttribute( 'aria-label' ) || '' )
	);

function getSelectedUnits() {
	return screen
		.getAllByRole( 'combobox', { name: /select unit/i } )
		.map( ( select ) => ( select as HTMLSelectElement ).value );
}

describe( 'DimensionsPanel — viewport grid placement', () => {
	it.each( [
		{
			name: 'grid placement',
			placement: { columnStart: 4, rowStart: 5 },
			resetSpans: false,
		},
		{
			name: 'automatic placement',
			placement: { columnStart: null, rowStart: null },
			resetSpans: false,
		},
		{
			name: 'grid spans',
			placement: { columnStart: 4, rowStart: 5 },
			resetSpans: true,
		},
	] )(
		'resets viewport $name to the inherited values',
		async ( { placement, resetSpans } ) => {
			const user = userEvent.setup();
			const onChange = vi.fn();
			const baseLayout = {
				columnStart: 2,
				rowStart: 3,
				columnSpan: 2,
				rowSpan: 3,
			};
			const selectedState = { viewport: '@mobile', pseudo: 'default' };
			function Wrapper() {
				const [ style, setStyle ] = useState< PanelStyle >( {
					layout: baseLayout,
					'@mobile': {
						layout: { ...placement, columnSpan: 1, rowSpan: 1 },
					},
				} );
				return (
					<DimensionsPanel
						panelId="test-panel"
						settings={ {
							layout: {},
							parentLayout: {
								type: 'grid',
								allowSizingOnChildren: true,
							},
						} }
						value={
							getStyleForState(
								style,
								selectedState
							) as PanelStyle
						}
						inheritedChildLayout={ baseLayout }
						styleState={ selectedState }
						onChange={ ( value ) => {
							const nextStyle = setStyleForState(
								style,
								selectedState,
								value
							) as PanelStyle;
							setStyle( nextStyle );
							onChange( nextStyle );
						} }
					/>
				);
			}
			render( <Wrapper /> );
			await user.click(
				screen.getByRole( 'button', { name: 'Dimensions options' } )
			);
			await user.click(
				screen.getByRole(
					resetSpans ? 'menuitem' : 'menuitemcheckbox',
					{
						name: resetSpans
							? 'Grid span, reset to default'
							: 'Grid placement, hide and reset',
					}
				)
			);
			expect( onChange ).toHaveBeenLastCalledWith( {
				layout: baseLayout,
				'@mobile': {
					layout: resetSpans
						? placement
						: { columnSpan: 1, rowSpan: 1 },
				},
			} );
			if ( ! resetSpans ) {
				await user.click(
					screen.getByRole( 'menuitemcheckbox', {
						name: 'Grid placement, show',
					} )
				);
			}
			expect(
				screen.getByRole( 'spinbutton', {
					name: resetSpans ? 'Column span' : 'Column start',
				} )
			).toHaveValue( 2 );
			expect(
				screen.getByRole( 'spinbutton', {
					name: resetSpans ? 'Row span' : 'Row start',
				} )
			).toHaveValue( 3 );
		}
	);

	it.each( [
		[ 'Column start', 'columnStart', 2 ],
		[ 'Row start', 'rowStart', 3 ],
	] as const )(
		'clears the inherited %s in the selected viewport',
		async ( label, key, start ) => {
			const user = userEvent.setup();
			const onChange = vi.fn();
			renderPanel( {
				settings: {
					layout: {},
					parentLayout: { type: 'grid', allowSizingOnChildren: true },
				},
				value: {},
				inheritedChildLayout: { columnStart: 2, rowStart: 3 },
				styleState: { viewport: '@mobile', pseudo: 'default' },
				onChange,
			} );

			const input = screen.getByRole( 'spinbutton', { name: label } );
			expect( input ).toHaveValue( start );
			await user.clear( input );
			expect( onChange ).toHaveBeenLastCalledWith( {
				layout: { [ key ]: null },
			} );
		}
	);
} );

describe( 'DimensionsPanel — CSS box shorthand', () => {
	describe.each( [ 'padding', 'margin' ] as const )( '%s', ( property ) => {
		it.each( [
			{
				value: '68px 32px',
				sides: {
					top: '68px',
					right: '32px',
					bottom: '68px',
					left: '32px',
				},
			},
			{
				value: '12px 24px 36px',
				sides: {
					top: '12px',
					right: '24px',
					bottom: '36px',
					left: '24px',
				},
			},
			{
				value: '12px 24px 36px 48px',
				sides: {
					top: '12px',
					right: '24px',
					bottom: '36px',
					left: '48px',
				},
			},
		] )(
			'preserves the other sides when editing $value',
			async ( { value, sides } ) => {
				const user = userEvent.setup();
				const onChange = vi.fn();
				renderPanel( {
					value: { spacing: { [ property ]: value } },
					settings: baseSettings,
					onChange,
				} );

				const control = within(
					screen.getByRole( 'group', {
						name: new RegExp( property, 'i' ),
					} )
				);
				const unlink = control.queryByRole( 'button', {
					name: 'Unlink sides',
				} );
				if ( unlink ) {
					await user.click( unlink );
				}
				expect(
					control.getByRole( 'textbox', { name: 'Top side' } )
				).toHaveValue( sides.top.replace( 'px', '' ) );
				expect(
					control.getByRole( 'textbox', { name: 'Right side' } )
				).toHaveValue( sides.right.replace( 'px', '' ) );

				const left = control.getByRole( 'textbox', {
					name: 'Left side',
				} );
				await user.clear( left );
				await user.type( left, '40{Enter}' );
				expect( onChange ).toHaveBeenLastCalledWith( {
					spacing: { [ property ]: { ...sides, left: '40px' } },
				} );
			}
		);

		it( 'does not show a multi-value inherited shorthand as a single-side placeholder', () => {
			renderPanel( {
				value: {},
				inheritedValue: { spacing: { [ property ]: '68px 32px' } },
				settings: baseSettings,
			} );
			const control = within(
				screen.getByRole( 'group', {
					name: new RegExp( property, 'i' ),
				} )
			);
			expect(
				control.getByRole( 'textbox', { name: 'All sides' } )
			).not.toHaveAttribute( 'placeholder' );
		} );
	} );

	it( 'preserves CSS functions containing spaces when another side changes', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		renderPanel( {
			value: {
				spacing: {
					padding: 'calc(100% - 1rem) var(--theme-spacing, 24px)',
				},
			},
			settings: baseSettings,
			onChange,
		} );
		const control = within(
			screen.getByRole( 'group', { name: /Padding/ } )
		);
		const unlink = control.queryByRole( 'button', {
			name: 'Unlink sides',
		} );
		if ( unlink ) {
			await user.click( unlink );
		}
		const left = control.getByRole( 'textbox', { name: 'Left side' } );
		await user.clear( left );
		await user.type( left, '40px{Enter}' );
		expect( onChange ).toHaveBeenLastCalledWith( {
			spacing: {
				padding: {
					top: 'calc(100% - 1rem)',
					right: 'var(--theme-spacing, 24px)',
					bottom: 'calc(100% - 1rem)',
					left: '40px',
				},
			},
		} );
	} );

	it( 'preserves inherited shorthand sides when a spacing slider is activated', () => {
		const onChange = vi.fn();
		renderPanel( {
			value: {},
			inheritedValue: { spacing: { padding: '12px 24px' } },
			settings: settingsWithSpacingPresets,
			onChange,
		} );
		const sliders = getPaddingSliders();
		expect( sliders ).toHaveLength( 2 );
		expect( sliders.map( ( slider ) => slider.value ) ).toEqual( [
			'1',
			'2',
		] );
		expect( onChange ).not.toHaveBeenCalled();
		fireEvent.change( sliders[ 0 ], { target: { value: '3' } } );
		expect( onChange ).toHaveBeenLastCalledWith( {
			spacing: {
				padding: {
					top: 'var:preset|spacing|60',
					right: 'var:preset|spacing|40',
					bottom: 'var:preset|spacing|60',
					left: 'var:preset|spacing|40',
				},
			},
		} );
	} );
} );

describe( 'DimensionsPanel — per-control placeholder pattern', () => {
	describe( 'layout content width', () => {
		it( 'renders an inherited contentSize as the control value when `value` is empty', () => {
			renderPanel( {
				value: {},
				inheritedValue: { layout: { contentSize: '720px' } },
				settings: baseSettings,
				includeLayoutControls: true,
			} );

			const contentInput = screen.getByLabelText( /content width/i );
			// The inherited value is rendered as the control value (so the
			// unit parses from it) and marked at-rest, with only the numeric
			// portion echoed as the placeholder; the raw unit must not leak in.
			expect( contentInput ).toHaveValue( 720 );
			expect( contentInput ).toHaveAttribute( 'placeholder', '720' );
			expect( contentInput ).not.toHaveAttribute(
				'placeholder',
				'720px'
			);
		} );

		it( 'renders a locally-set contentSize as the value with no placeholder', () => {
			renderPanel( {
				value: { layout: { contentSize: '900px' } },
				inheritedValue: { layout: { contentSize: '720px' } },
				settings: baseSettings,
				includeLayoutControls: true,
			} );

			const contentInput = screen.getByLabelText( /content width/i );
			expect( contentInput ).toHaveValue( 900 );
			expect( contentInput ).not.toHaveAttribute( 'placeholder' );
		} );

		it( 'renders an inherited wideSize as the control value independently of contentSize state', () => {
			renderPanel( {
				value: { layout: { contentSize: '900px' } },
				inheritedValue: {
					layout: { contentSize: '720px', wideSize: '1280px' },
				},
				settings: baseSettings,
				includeLayoutControls: true,
			} );

			// contentSize: locally-set, no placeholder.
			const contentInput = screen.getByLabelText( /content width/i );
			expect( contentInput ).toHaveValue( 900 );

			// wideSize: not locally set, rendered as the at-rest control value.
			const wideInput = screen.getByLabelText( /wide width/i );
			expect( wideInput ).toHaveValue( 1280 );
			expect( wideInput ).toHaveAttribute( 'placeholder', '1280' );
			expect( wideInput ).not.toHaveAttribute( 'placeholder', '1280px' );
		} );

		it( 'commits a local contentSize override on user input without copying any inherited value into other paths (strip-not-copy)', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();

			renderPanel( {
				value: {},
				inheritedValue: {
					layout: { contentSize: '720px', wideSize: '1280px' },
					spacing: { blockGap: '1.5rem' },
				},
				settings: baseSettings,
				onChange,
				includeLayoutControls: true,
			} );

			const contentInput = screen.getByLabelText( /content width/i );
			await user.type( contentInput, '800px' );

			expect( onChange ).toHaveBeenCalled();
			// The change was asserted above.
			const lastCall = onChange.mock.calls.at( -1 )![ 0 ];

			// The committed change is local-only at the touched leaf path;
			// no inherited value (wideSize, blockGap) is copied into the
			// committed `value`.
			expect( lastCall?.layout?.contentSize ).toBeDefined();
			expect( lastCall?.layout?.wideSize ).toBeUndefined();
			expect( lastCall?.spacing?.blockGap ).toBeUndefined();
		} );
	} );

	describe( 'block spacing (single-input gap path)', () => {
		it( 'renders an inherited blockGap as the control value when `value` is empty', () => {
			renderPanel( {
				value: {},
				inheritedValue: { spacing: { blockGap: '1.5rem' } },
				settings: baseSettings,
			} );

			const gapInput = screen.getByLabelText( /block spacing/i );
			// The inherited value is rendered as the control value so the
			// unit selector picks up `rem`, with only the number as the
			// placeholder.
			expect( gapInput ).toHaveValue( 1.5 );
			expect( gapInput ).toHaveAttribute( 'placeholder', '1.5' );
			// No other control inherits `rem`, so a unit selector showing it
			// can only be the one paired with this input.
			expect( getSelectedUnits() ).toContain( 'rem' );
		} );

		it( 'does not call `onChange` on mount of an at-rest blockGap', () => {
			const onChange = vi.fn();
			renderPanel( {
				value: {},
				inheritedValue: { spacing: { blockGap: '1.5rem' } },
				settings: baseSettings,
				onChange,
			} );

			expect( onChange ).not.toHaveBeenCalled();
		} );

		it( 'renders the vertical blockGap when the inherited value has an axial shape', () => {
			renderPanel( {
				value: {},
				inheritedValue: {
					spacing: { blockGap: { top: '1rem', left: '0.5rem' } },
				},
				settings: baseSettings,
			} );

			const gapInput = screen.getByLabelText( /block spacing/i );
			expect( gapInput ).toHaveValue( 1 );
			expect( gapInput ).toHaveAttribute( 'placeholder', '1' );
		} );

		it( 'renders the vertical blockGap when a local axial value is shown in a single input', () => {
			renderPanel( {
				value: {
					spacing: { blockGap: { top: '1rem', left: '0.5rem' } },
				},
				settings: baseSettings,
			} );

			const gapInput = screen.getByLabelText( /block spacing/i );
			expect( gapInput ).toHaveValue( 1 );
		} );
	} );

	describe( 'block spacing (axial gap path)', () => {
		it( 'renders separate horizontal and vertical controls when axial block gap is allowed', async () => {
			const user = userEvent.setup();
			renderPanel( {
				value: {},
				settings: settingsWithAxialGap,
			} );

			const blockSpacingControl = screen.getByRole( 'group', {
				name: 'Block spacing',
			} );
			await user.click(
				within( blockSpacingControl ).getByRole( 'button', {
					name: 'Unlink sides',
				} )
			);

			expect(
				within( blockSpacingControl ).getByRole( 'textbox', {
					name: 'Top and bottom sides',
				} )
			).toBeInTheDocument();
			expect(
				within( blockSpacingControl ).getByRole( 'textbox', {
					name: 'Left and right sides',
				} )
			).toBeInTheDocument();
		} );

		it( 'renders a single control when axial block gap is not allowed', () => {
			renderPanel( {
				value: {},
				settings: settingsWithAxialGap,
				allowAxialBlockGap: false,
			} );

			expect(
				screen.getByLabelText( /block spacing/i )
			).toBeInTheDocument();
			expect(
				screen.queryByRole( 'group', { name: 'Block spacing' } )
			).not.toBeInTheDocument();
		} );

		it( 'keeps the block spacing control visible when axial support changes', () => {
			const settings = {
				...settingsWithSpacingPresets,
				spacing: {
					...settingsWithSpacingPresets.spacing,
					blockGap: [ 'horizontal', 'vertical' ],
				},
			};
			const props = {
				value: {},
				settings,
				onChange: () => {},
				panelId: 'test-panel',
			};
			const { rerender } = render(
				<DimensionsPanel { ...props } allowAxialBlockGap />
			);

			expect(
				screen.getAllByRole( 'slider', { name: /block spacing/i } )
			).toHaveLength( 2 );

			rerender(
				<DimensionsPanel { ...props } allowAxialBlockGap={ false } />
			);

			expect(
				screen.getAllByRole( 'slider', { name: /block spacing/i } )
			).toHaveLength( 1 );
		} );
	} );

	describe( 'padding (BoxControl archetype)', () => {
		// In linked mode (the default when there are no local values), the
		// BoxControl renders a single "All sides" input; the placeholder
		// reaches the inner UnitControl via inputProps and the className
		// lands on the inner input wrapper for SCSS targeting.
		it.each( [
			{
				name: 'shorthand string',
				padding: '16px',
				placeholder: '16px',
			},
			{
				name: 'object with all sides equal',
				padding: {
					top: '20px',
					right: '20px',
					bottom: '20px',
					left: '20px',
				},
				placeholder: '20px',
			},
			{
				// Per-side mismatch: the single "All sides" input cannot
				// represent differing sides, so no placeholder is shown.
				name: 'object with sides that differ',
				padding: {
					top: '16px',
					right: '8px',
					bottom: '16px',
					left: '8px',
				},
				placeholder: null,
			},
			{
				// Only some sides defined (e.g. the top/bottom-only margin a
				// theme may set). No common single-string placeholder.
				name: 'object with only some sides defined',
				padding: {
					top: '16px',
					bottom: '16px',
				},
				placeholder: null,
			},
		] )(
			'renders an inherited padding $name as placeholder $placeholder when `value` is empty',
			( { padding, placeholder } ) => {
				renderPanel( {
					value: {},
					inheritedValue: { spacing: { padding } },
					settings: baseSettings,
				} );

				const paddingAllSides = getPaddingAllSides();
				expectPlaceholderState( paddingAllSides, placeholder );
			}
		);

		it( 'renders a locally-set padding shorthand as the value with no placeholder, even when `inheritedValue` also defines it', () => {
			renderPanel( {
				value: { spacing: { padding: '24px' } },
				inheritedValue: { spacing: { padding: '16px' } },
				settings: baseSettings,
			} );

			const paddingAllSides = getPaddingAllSides();
			expect( paddingAllSides ).toHaveValue( '24' );
			expect( paddingAllSides ).not.toHaveAttribute( 'placeholder' );
		} );
	} );

	// The DimensionControls (minHeight, minWidth, height, width) use the
	// local-then-inherited pattern: the inherited value is rendered as the
	// control's value (so the unit parses from it) and marked at-rest, rather
	// than shown as a placeholder. It is only committed to local on user
	// change.
	describe.each( [
		{
			name: 'minHeight',
			leaf: 'minHeight',
			label: /minimum height/i,
			inherited: '320px',
			expected: 320,
		},
		{
			name: 'minWidth',
			leaf: 'minWidth',
			label: /minimum width/i,
			inherited: '200px',
			expected: 200,
		},
		{
			name: 'height',
			leaf: 'height',
			label: /^height$/i,
			inherited: '480px',
			expected: 480,
		},
		{
			name: 'width',
			leaf: 'width',
			label: /^width$/i,
			inherited: '640px',
			expected: 640,
		},
	] )(
		'DimensionControl ($name)',
		( { leaf, label, inherited, expected } ) => {
			it( 'renders an inherited value as the control value when `value` is empty', () => {
				renderPanel( {
					value: {},
					inheritedValue: { dimensions: { [ leaf ]: inherited } },
					settings: settingsWithDimensions,
				} );

				const input = getDimensionInput( label );
				expect( input ).toBeDefined();
				expect( input ).toHaveValue( expected );
				// The placeholder carries only the numeric portion of the
				// inherited value; the unit selector reflects the inherited
				// unit separately, so the raw unit string must not leak in.
				expect( input ).toHaveAttribute(
					'placeholder',
					`${ expected }`
				);
				expect( input ).not.toHaveAttribute( 'placeholder', inherited );
			} );
		}
	);

	describe( 'DimensionControl (width)', () => {
		it( 'selects the inherited unit instead of the default px unit', () => {
			renderPanel( {
				value: {},
				inheritedValue: { dimensions: { width: '1em' } },
				settings: settingsWithDimensions,
			} );

			const input = getDimensionInput( /^width$/i );
			expect( input ).toHaveValue( 1 );
			expect( input ).toHaveAttribute( 'placeholder', '1' );
			// No other control inherits `em`, so a unit selector showing it
			// can only be the one paired with this input.
			expect( getSelectedUnits() ).toContain( 'em' );
		} );

		it( 'does not call `onChange` on mount of an at-rest width', () => {
			const onChange = vi.fn();
			renderPanel( {
				value: {},
				inheritedValue: { dimensions: { width: '1em' } },
				settings: settingsWithDimensions,
				onChange,
			} );

			expect( onChange ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'minHeight (DimensionControl)', () => {
		it( 'renders a locally-set minHeight as the value with no placeholder, even when `inheritedValue` also defines it', () => {
			renderPanel( {
				value: { dimensions: { minHeight: '480px' } },
				inheritedValue: { dimensions: { minHeight: '320px' } },
				settings: settingsWithDimensions,
			} );

			const minHeightInput = getDimensionInput( /minimum height/i );
			expect( minHeightInput ).toBeDefined();
			// PresetInputControl parses '480px' into the numeric input
			// + a unit selector; the visible input value is just the
			// numeric portion.
			expect( minHeightInput ).toHaveValue( 480 );
			expect( minHeightInput ).not.toHaveAttribute( 'placeholder' );
		} );

		it( 'does not call `onChange` on mount of an at-rest minHeight', () => {
			const onChange = vi.fn();
			renderPanel( {
				value: {},
				inheritedValue: { dimensions: { minHeight: '320px' } },
				settings: settingsWithDimensions,
				onChange,
			} );

			expect( onChange ).not.toHaveBeenCalled();
		} );

		it( 'commits a local minHeight override on user input without copying any inherited value into other paths', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();

			renderPanel( {
				value: {},
				inheritedValue: {
					dimensions: { minHeight: '320px', width: '640px' },
				},
				settings: settingsWithDimensions,
				onChange,
			} );

			const minHeightInput = getDimensionInput( /minimum height/i );
			expect( minHeightInput ).toBeDefined();
			// The input was asserted above.
			await user.type( minHeightInput!, '500' );

			expect( onChange ).toHaveBeenCalled();
			// The change was asserted above.
			const lastCall = onChange.mock.calls.at( -1 )![ 0 ];

			// The committed change is local-only at the touched leaf path;
			// no other inherited dimension (width) is copied into the
			// committed `value`.
			expect( lastCall?.dimensions?.minHeight ).toBeDefined();
			expect( lastCall?.dimensions?.width ).toBeUndefined();
		} );
	} );

	describe( 'aspectRatio (select control archetype)', () => {
		it( 'preselects the inherited aspectRatio option at rest', () => {
			renderPanel( {
				value: {},
				inheritedValue: { dimensions: { aspectRatio: '16/9' } },
				settings: settingsWithDimensions,
			} );

			const aspectSelect = screen.getByRole( 'combobox', {
				name: /aspect ratio/i,
			} );
			expect( aspectSelect ).toHaveTextContent( /^Wide$/ );
		} );

		it( 'renders a locally-set aspectRatio as the selected value', () => {
			renderPanel( {
				value: { dimensions: { aspectRatio: '1' } },
				inheritedValue: { dimensions: { aspectRatio: '16/9' } },
				settings: settingsWithDimensions,
			} );

			const aspectSelect = screen.getByRole( 'combobox', {
				name: /aspect ratio/i,
			} );
			expect( aspectSelect ).toHaveTextContent( /^Square$/ );
		} );

		it( 'does not call `onChange` on mount of an at-rest aspectRatio', () => {
			const onChange = vi.fn();
			renderPanel( {
				value: {},
				inheritedValue: { dimensions: { aspectRatio: '16/9' } },
				settings: settingsWithDimensions,
				onChange,
			} );

			expect( onChange ).not.toHaveBeenCalled();
		} );

		it( 'commits a local aspectRatio override on user selection of a different option without copying any inherited value into other paths', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();

			renderPanel( {
				value: {},
				inheritedValue: {
					dimensions: { aspectRatio: '16/9', minHeight: '320px' },
				},
				settings: settingsWithDimensions,
				onChange,
			} );

			const aspectSelect = screen.getByRole( 'combobox', {
				name: /aspect ratio/i,
			} );
			await user.click( aspectSelect );
			await user.click(
				await screen.findByRole( 'option', {
					name: 'Square',
					// @ts-expect-error Role queries ignore `exact`.
					exact: true,
				} )
			);

			expect( onChange ).toHaveBeenCalled();
			// The change was asserted above.
			const lastCall = onChange.mock.calls.at( -1 )![ 0 ];
			expect( lastCall?.dimensions?.aspectRatio ).toBe( '1' );
			// minHeight from inheritedValue must not be copied into the
			// committed local value (strip-not-copy).
			expect( lastCall?.dimensions?.minHeight ).toBeUndefined();
		} );
	} );

	/*
	 * Regression: spacing slider stuck on inherited value
	 * ----------------------------------------------------
	 * `SpacingSizesControl` (the preset chip slider) and the axial-gap
	 * `BoxControl` have no native `placeholder` slot — the at-rest cue
	 * is the displayed `values` themselves. Previously these reads
	 * came from `inheritedValue` only, so when the user dragged the
	 * slider, `setPaddingValues` / `setMarginValues` / `setGapValues`
	 * wrote to local state but the `values` prop never updated and the
	 * slider appeared 'stuck'. The fix merges local-then-inherited
	 * before passing to the chip slider / axial BoxControl.
	 */
	describe( 'SpacingSizesControl (preset chip slider)', () => {
		// Each `SpacingSizesControl` slider reports its current preset
		// position via the slider's `value` attribute. The numbering
		// corresponds to the index of the active preset in the merged size
		// list (the slider's `None` zero position precedes the presets).
		it.each( [
			{
				name: 'padding',
				leaf: 'padding',
				match: /padding/i,
				// Local Medium (slug 40) → index 2.
				local: 'var:preset|spacing|40',
				sliderValue: '2',
				valueText: 'Medium',
			},
			{
				name: 'margin',
				leaf: 'margin',
				match: /margin/i,
				// Local Large (slug 60) → index 3.
				local: 'var:preset|spacing|60',
				sliderValue: '3',
				valueText: 'Large',
			},
		] )(
			'($name) reflects the local value when set, ignoring the inherited fallback',
			( { leaf, match, local, sliderValue, valueText } ) => {
				renderPanel( {
					value: { spacing: { [ leaf ]: local } },
					inheritedValue: {
						spacing: {
							[ leaf ]: leaf === 'padding' ? '10px' : '8px',
						},
					},
					settings: settingsWithSpacingPresets,
				} );

				// Sliders are range inputs.
				const sliders = (
					screen.getAllByRole( 'slider' ) as HTMLInputElement[]
				 ).filter( ( s ) =>
					match.test( s.getAttribute( 'aria-label' ) || '' )
				);
				expect( sliders.length ).toBeGreaterThan( 0 );
				expect(
					sliders.every( ( s ) => s.value === sliderValue )
				).toBe( true );
				expect(
					sliders.every(
						( s ) =>
							s.getAttribute( 'aria-valuetext' ) === valueText
					)
				).toBe( true );
			}
		);

		it( '(padding) renders the inherited value at-rest when the local path is empty', () => {
			renderPanel( {
				value: {},
				inheritedValue: {
					spacing: { padding: 'var:preset|spacing|20' },
				},
				settings: settingsWithSpacingPresets,
			} );

			// At-rest, slider tracks inherited 'Small' (slug 20) → index 1.
			const paddingSliders = getPaddingSliders();
			expect( paddingSliders.length ).toBeGreaterThan( 0 );
			expect( paddingSliders.every( ( s ) => s.value === '1' ) ).toBe(
				true
			);
		} );

		it( '(padding) commits to local on slider activation and the displayed value follows the new local value', () => {
			// Controlled wrapper so we can verify the slider follows local
			// value updates after onChange writes through.
			function Wrapper() {
				const [ value, setValue ] = useState( {} );
				return (
					<DimensionsPanel
						value={ value }
						inheritedValue={ {
							spacing: { padding: 'var:preset|spacing|20' },
						} }
						settings={ settingsWithSpacingPresets }
						onChange={ setValue }
						panelId="test-panel"
					/>
				);
			}

			render( <Wrapper /> );

			// At-rest the padding slider reads the inherited Small (index 1).
			const slidersBefore = getPaddingSliders();
			expect( slidersBefore[ 0 ].value ).toBe( '1' );

			// `RangeControl` listens to native `change`/`input` events on
			// its slider; setting the value and firing change is the most
			// reliable way to drive an update through RTL in jsdom.
			fireEvent.change( slidersBefore[ 0 ], { target: { value: '2' } } );

			const slidersAfter = getPaddingSliders();
			// The activated padding slider advanced from 1 → 2.
			expect( slidersAfter[ 0 ].value ).toBe( '2' );
			expect( slidersAfter[ 0 ] ).toHaveAttribute(
				'aria-valuetext',
				'Medium'
			);
		} );

		it( 'still surfaces block-sourced inherited padding on a block panel', () => {
			renderPanel( {
				value: {},
				inheritedValue: {
					spacing: {
						padding: {
							top: 'var:preset|spacing|40',
							right: 'var:preset|spacing|40',
							bottom: 'var:preset|spacing|40',
							left: 'var:preset|spacing|40',
						},
					},
				},
				settings: settingsWithSpacingPresets,
			} );

			const paddingSliders = getPaddingSliders();
			expect( paddingSliders.length ).toBeGreaterThan( 0 );
			// Inherited Medium (slug 40) lands at preset index 2 (None=0,
			// Small=1, Medium=2). All sliders should reflect that.
			expect( paddingSliders.every( ( s ) => s.value === '2' ) ).toBe(
				true
			);
		} );
	} );

	describe( 'local zero values (override, not inherited placeholder)', () => {
		it( 'treats a local numeric zero minHeight as a local override instead of inherited placeholder', () => {
			renderPanel( {
				value: { dimensions: { minHeight: 0 } },
				inheritedValue: { dimensions: { minHeight: '200px' } },
				settings: settingsWithDimensions,
			} );

			const minHeightInput = screen
				.getAllByLabelText( /minimum height/i )
				.find(
					( input ) =>
						input.tagName === 'INPUT' &&
						( input as HTMLInputElement ).value === '0'
				);
			expect( minHeightInput ).toBeDefined();
			expect( minHeightInput ).toHaveValue( 0 );
			expect( minHeightInput ).not.toHaveAttribute( 'placeholder' );
		} );

		it( 'treats a local zero block gap as a local value instead of inherited placeholder', () => {
			renderPanel( {
				value: { spacing: { blockGap: 0 } },
				inheritedValue: { spacing: { blockGap: '2rem' } },
				settings: baseSettings,
			} );

			const gapInput = screen.getByLabelText( /block spacing/i );
			expect( gapInput ).toHaveValue( 0 );
			expect( gapInput ).not.toHaveAttribute( 'placeholder' );
		} );
	} );
} );
