import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { useState } from '@wordpress/element';
import type {
	GlobalStylesConfig,
	StyleVariation,
} from '@wordpress/global-styles-engine';
import { ColorVariations } from '../color-variations';
import {
	registryWithThemeVariations,
	renderInRegistry,
} from './fixtures/registry';

globalThis.wpVitest.mockMatchMedia();
globalThis.wpVitest.mockResizeObserver();

const palette = ( base: string, contrast: string ) => [
	{ slug: 'base', color: base, name: 'Base' },
	{ slug: 'contrast', color: contrast, name: 'Contrast' },
];

const baseValue = {
	settings: {
		color: { palette: { theme: palette( '#ffffff', '#111111' ) } },
	},
	styles: {},
};

// Styles the site already has, which choosing colors must keep.
const value = {
	settings: {},
	styles: { spacing: { blockGap: '2rem' } },
};

const warm: StyleVariation = {
	title: 'Warm',
	settings: {
		color: { palette: { theme: palette( '#fbf7f0', '#111111' ) } },
	},
};

const night: StyleVariation = {
	title: 'Night',
	settings: {
		color: { palette: { theme: palette( '#141414', '#f5f5f5' ) } },
	},
};

// Holds typography as well as colors.
const bold: StyleVariation = {
	title: 'Bold',
	settings: {
		color: { palette: { theme: palette( '#000000', '#ffffff' ) } },
		typography: {
			fontFamilies: {
				theme: [
					{
						slug: 'serif',
						name: 'Serif',
						fontFamily: 'Georgia, serif',
					},
				],
			},
		},
	},
	styles: { typography: { fontSize: '20px' } },
};

// Holds typography and no colors.
const large: StyleVariation = {
	title: 'Large',
	styles: { typography: { fontSize: '24px' } },
};

// A color variation the theme offers. No test passes it through the
// `variations` prop, so if it shows up, the picker fell back to the theme's.
const sunset: StyleVariation = {
	title: 'Sunset',
	settings: {
		color: { palette: { theme: palette( '#ff7043', '#3e2723' ) } },
	},
};

const cardLabels = () =>
	screen
		.getAllByRole( 'button' )
		.map( ( button ) => button.getAttribute( 'aria-label' ) );

describe( 'ColorVariations with given variations', () => {
	it( 'shows exactly the given variations, without a default or the theme’s', () => {
		const { registry, getThemeVariations } = registryWithThemeVariations( [
			sunset,
		] );

		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				title="Palette"
				variations={ [ warm, night ] }
				showCurrent={ false }
			/>,
			registry
		);

		expect( screen.getByText( 'Palette' ) ).toBeVisible();
		expect( cardLabels() ).toEqual( [ 'Warm', 'Night' ] );
		expect( getThemeVariations ).not.toHaveBeenCalled();
	} );

	it( 'shows nothing, and not the theme’s variations, when given none', () => {
		const { registry, getThemeVariations } = registryWithThemeVariations( [
			sunset,
		] );

		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				title="Palette"
				variations={ [] }
			/>,
			registry
		);

		expect( screen.queryAllByRole( 'button' ) ).toEqual( [] );
		expect( screen.queryByText( 'Palette' ) ).not.toBeInTheDocument();
		expect( getThemeVariations ).not.toHaveBeenCalled();
	} );

	it( 'applies the chosen variation’s colors and keeps the rest of the styles', () => {
		const onChange = vi.fn();

		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ onChange }
				variations={ [ warm, night ] }
			/>
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'Night' } ) );

		expect( onChange.mock.lastCall?.[ 0 ] ).toStrictEqual( {
			title: 'Night',
			description: undefined,
			settings: { color: night.settings?.color },
			styles: { spacing: { blockGap: '2rem' } },
		} );
	} );

	it( 'replaces all of the site’s colors with the chosen variation’s', () => {
		const onChange = vi.fn();
		const siteWithColors = {
			settings: { color: night.settings?.color },
			styles: {
				...value.styles,
				color: { background: '#141414' },
				elements: { link: { color: { text: '#ff0000' } } },
			},
		};

		renderInRegistry(
			<ColorVariations
				value={ siteWithColors }
				baseValue={ baseValue }
				onChange={ onChange }
				variations={ [ warm, night ] }
			/>
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'Warm' } ) );

		const [ chosen ] = onChange.mock.lastCall ?? [];

		expect( chosen.settings.color ).toEqual( warm.settings?.color );
		expect( chosen.styles.color ).toBeUndefined();
		expect( chosen.styles.elements?.link?.color ).toBeUndefined();
		expect( chosen.styles.spacing.blockGap ).toBe( '2rem' );
	} );

	it( 'offers a given variation that holds other styles, and applies only its colors', () => {
		const onChange = vi.fn();

		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ onChange }
				variations={ [ bold ] }
			/>
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'Bold' } ) );

		const [ chosen ] = onChange.mock.lastCall ?? [];

		expect( chosen.settings.color ).toEqual( bold.settings?.color );
		expect( chosen.settings.typography ).toBeUndefined();
		expect( chosen.styles.typography ).toBeUndefined();
		expect( chosen.styles.spacing.blockGap ).toBe( '2rem' );
	} );

	it( 'leaves out a given variation that holds no colors', () => {
		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				variations={ [ warm, large, night ] }
			/>
		);

		expect( cardLabels() ).toEqual( [ 'Warm', 'Night' ] );
	} );

	it( 'leaves out a given variation that holds only a title', () => {
		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				variations={ [ warm, { title: 'Default' } ] }
			/>
		);

		expect( cardLabels() ).toEqual( [ 'Warm' ] );
	} );

	it( 'shows nothing when none of the given variations hold colors', () => {
		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				title="Palette"
				variations={ [ large, { title: 'Default' } ] }
			/>
		);

		expect( screen.queryAllByRole( 'button' ) ).toEqual( [] );
		expect( screen.queryByText( 'Palette' ) ).not.toBeInTheDocument();
	} );

	it( 'shows the new variations when they change', () => {
		const { rerender } = renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				variations={ [ warm ] }
				showCurrent={ false }
			/>
		);

		rerender(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				variations={ [ night ] }
				showCurrent={ false }
			/>
		);

		expect( cardLabels() ).toEqual( [ 'Night' ] );
	} );

	it( 'keeps the site’s latest styles when they change', () => {
		const onChange = vi.fn();
		// The same list on both renders, so only the value changes.
		const variations = [ warm, night ];
		const { rerender } = renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ onChange }
				variations={ variations }
			/>
		);

		rerender(
			<ColorVariations
				value={ {
					...value,
					styles: { spacing: { blockGap: '3rem' } },
				} }
				baseValue={ baseValue }
				onChange={ onChange }
				variations={ variations }
			/>
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'Warm' } ) );

		const [ chosen ] = onChange.mock.lastCall ?? [];

		expect( chosen.styles.spacing.blockGap ).toBe( '3rem' );
	} );

	it( 'labels each given variation with only its own description', () => {
		// The site saved an earlier pick, description included.
		const siteAfterAPick = {
			...value,
			title: 'Warm',
			description: 'Soft and light',
		};

		renderInRegistry(
			<ColorVariations
				value={ siteAfterAPick }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				variations={ [
					{ ...warm, description: 'Soft and light' },
					night,
				] }
				showCurrent={ false }
			/>
		);

		expect( cardLabels() ).toEqual( [ 'Warm (Soft and light)', 'Night' ] );
	} );

	it( 'leaves the values and variations it is given unchanged', () => {
		const siteWithColors = {
			settings: { color: night.settings?.color },
			styles: { ...value.styles, color: { background: '#141414' } },
		};
		// New objects, which no other test can have changed.
		const variations: StyleVariation[] = [
			{
				title: 'Ocean',
				settings: {
					color: {
						palette: { theme: palette( '#003366', '#ffffff' ) },
					},
				},
			},
			{
				title: 'Serif',
				description: 'Dark, with a serif font',
				settings: {
					color: {
						palette: { theme: palette( '#000000', '#ffffff' ) },
					},
				},
				styles: { typography: { fontSize: '20px' } },
			},
		];
		const before = structuredClone( {
			siteWithColors,
			baseValue,
			variations,
		} );

		renderInRegistry(
			<ColorVariations
				value={ siteWithColors }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				variations={ variations }
			/>
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'Ocean' } ) );

		expect( { siteWithColors, baseValue, variations } ).toStrictEqual(
			before
		);
	} );

	it( 'shows the variation that matches the site’s colors as selected', () => {
		const siteWithNightColors = {
			settings: { color: night.settings?.color },
			styles: value.styles,
		};

		renderInRegistry(
			<ColorVariations
				value={ siteWithNightColors }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				variations={ [ warm, night ] }
				showCurrent={ false }
			/>
		);

		expect(
			screen.getByRole( 'button', { name: 'Night' } )
		).toHaveAttribute( 'aria-current', 'true' );
		expect(
			screen.getByRole( 'button', { name: 'Warm' } )
		).toHaveAttribute( 'aria-current', 'false' );
	} );

	it( 'shows no variation as selected when the site has other colors too', () => {
		const siteWithMoreColors = {
			settings: { color: night.settings?.color },
			styles: { ...value.styles, color: { background: '#ff0000' } },
		};

		renderInRegistry(
			<ColorVariations
				value={ siteWithMoreColors }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				variations={ [ warm, night ] }
			/>
		);

		expect(
			screen.getByRole( 'button', { name: 'Night' } )
		).toHaveAttribute( 'aria-current', 'false' );
		expect(
			screen.getByRole( 'button', { name: 'Warm' } )
		).toHaveAttribute( 'aria-current', 'false' );
	} );
} );

describe( 'ColorVariations with the theme’s variations', () => {
	it( 'lists the default and the active theme’s color variations when none are given', () => {
		const { registry } = registryWithThemeVariations( [ warm, bold ] );

		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				title="Palette"
				showCurrent={ false }
			/>,
			registry
		);

		expect( screen.getByText( 'Palette' ) ).toBeVisible();
		expect( cardLabels() ).toEqual( [ 'Default', 'Warm' ] );
	} );

	it( 'shows nothing when the theme has no color variations', () => {
		const { registry } = registryWithThemeVariations( [ bold ] );

		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				title="Palette"
			/>,
			registry
		);

		expect( screen.queryAllByRole( 'button' ) ).toEqual( [] );
		expect( screen.queryByText( 'Palette' ) ).not.toBeInTheDocument();
	} );

	it( 'leaves out an empty theme variation when the site has no styles of its own', () => {
		const { registry } = registryWithThemeVariations( [
			warm,
			{ title: 'Empty' },
		] );

		renderInRegistry(
			<ColorVariations
				value={ {} }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				showCurrent={ false }
			/>,
			registry
		);

		expect( cardLabels() ).toEqual( [ 'Default', 'Warm' ] );
	} );

	it( 'shows the theme’s color variations once they load', () => {
		const { registry, receiveThemeVariations } =
			registryWithThemeVariations( null );

		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				showCurrent={ false }
			/>,
			registry
		);

		expect( screen.queryAllByRole( 'button' ) ).toEqual( [] );

		act( () => {
			receiveThemeVariations( [ warm ] );
		} );

		expect( cardLabels() ).toEqual( [ 'Default', 'Warm' ] );
	} );

	it( 'keeps the site’s latest styles when a theme variation is chosen', () => {
		const { registry } = registryWithThemeVariations( [ warm ] );
		const onChange = vi.fn();
		const { rerender } = renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ onChange }
			/>,
			registry
		);

		rerender(
			<ColorVariations
				value={ {
					...value,
					styles: { spacing: { blockGap: '3rem' } },
				} }
				baseValue={ baseValue }
				onChange={ onChange }
			/>
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'Warm' } ) );

		const [ chosen ] = onChange.mock.lastCall ?? [];

		expect( chosen.styles.spacing.blockGap ).toBe( '3rem' );
	} );

	it( 'applies a theme variation’s colors and keeps the rest of the styles', () => {
		const { registry } = registryWithThemeVariations( [ warm, bold ] );
		const onChange = vi.fn();

		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ onChange }
			/>,
			registry
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'Warm' } ) );

		const [ chosen ] = onChange.mock.lastCall ?? [];

		expect( chosen.settings.color ).toEqual( warm.settings?.color );
		expect( chosen.styles.spacing.blockGap ).toBe( '2rem' );
	} );

	it( 'passes on a chosen theme variation’s other fields, such as its version', () => {
		const { registry } = registryWithThemeVariations( [
			{ ...warm, version: 3 },
		] );
		const onChange = vi.fn();

		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ onChange }
			/>,
			registry
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'Warm' } ) );

		const [ chosen ] = onChange.mock.lastCall ?? [];

		expect( chosen.version ).toBe( 3 );
	} );

	it( 'keeps the site’s links when a theme variation is chosen', () => {
		const { registry } = registryWithThemeVariations( [ warm ] );
		const onChange = vi.fn();
		const siteWithLinks = {
			...value,
			_links: {
				'wp:theme-file': [
					{
						name: 'assets/hero.jpg',
						href: 'https://example.com/hero.jpg',
					},
				],
			},
		};

		renderInRegistry(
			<ColorVariations
				value={ siteWithLinks }
				baseValue={ baseValue }
				onChange={ onChange }
			/>,
			registry
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'Warm' } ) );

		const [ chosen ] = onChange.mock.lastCall ?? [];

		expect( chosen._links ).toEqual( siteWithLinks._links );
	} );

	it( 'shows Default as selected when the site has no styles of its own', () => {
		const { registry } = registryWithThemeVariations( [ warm ] );

		renderInRegistry(
			<ColorVariations
				value={ {} }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				showCurrent={ false }
			/>,
			registry
		);

		expect(
			screen.getByRole( 'button', { name: 'Default' } )
		).toHaveAttribute( 'aria-current', 'true' );
		expect(
			screen.getByRole( 'button', { name: 'Warm' } )
		).toHaveAttribute( 'aria-current', 'false' );
	} );

	it( 'removes the site’s colors and keeps the rest of the styles when Default is chosen', () => {
		const { registry } = registryWithThemeVariations( [ warm ] );
		const onChange = vi.fn();
		const siteWithColors = {
			settings: { color: night.settings?.color },
			styles: { ...value.styles, color: { background: '#141414' } },
		};

		renderInRegistry(
			<ColorVariations
				value={ siteWithColors }
				baseValue={ baseValue }
				onChange={ onChange }
			/>,
			registry
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'Default' } ) );

		expect( onChange.mock.lastCall?.[ 0 ] ).toStrictEqual( {
			title: 'Default',
			settings: {},
			styles: { spacing: { blockGap: '2rem' } },
		} );
	} );
} );

/**
 * Renders the picker and keeps each pick, the way a host saves it.
 *
 * @param props              Component props.
 * @param props.initialValue The site's styles before any pick.
 * @param props.onChange     Called with each pick.
 * @param props.variations   The variations to offer, or none for the theme's.
 * @param props.showCurrent  Whether to show the site's colors first.
 */
function Picker( {
	initialValue,
	onChange = () => {},
	variations,
	showCurrent,
}: {
	initialValue: GlobalStylesConfig;
	onChange?: ( config: GlobalStylesConfig ) => void;
	variations?: StyleVariation[];
	showCurrent?: boolean;
} ) {
	const [ siteStyles, setSiteStyles ] = useState( initialValue );
	return (
		<ColorVariations
			value={ siteStyles }
			baseValue={ baseValue }
			onChange={ ( config ) => {
				setSiteStyles( config );
				onChange( config );
			} }
			variations={ variations }
			showCurrent={ showCurrent }
		/>
	);
}

const isChecked = ( name: string ) =>
	screen.getByRole( 'button', { name } ).getAttribute( 'aria-current' );

describe( 'ColorVariations showCurrent', () => {
	// A site whose owner picked its colors by hand, background included.
	const customized: GlobalStylesConfig = {
		settings: {
			color: { palette: { theme: palette( '#fff8e1', '#3e2723' ) } },
		},
		styles: {
			color: { background: '#ffe0b2' },
			spacing: { blockGap: '2rem' },
		},
	};

	const siteWithNightColors: GlobalStylesConfig = {
		settings: { color: night.settings?.color },
		styles: value.styles,
	};

	it( 'puts the site’s colors first as Current when no option matches them, and picking Current brings them back', () => {
		const onChange = vi.fn();

		renderInRegistry(
			<Picker
				initialValue={ customized }
				onChange={ onChange }
				variations={ [ warm, night ] }
			/>
		);

		expect( cardLabels() ).toEqual( [ 'Current', 'Warm', 'Night' ] );
		expect( isChecked( 'Current' ) ).toBe( 'true' );

		fireEvent.click( screen.getByRole( 'button', { name: 'Night' } ) );
		fireEvent.click( screen.getByRole( 'button', { name: 'Current' } ) );

		const [ chosen ] = onChange.mock.lastCall ?? [];

		expect( chosen.settings.color.palette.theme ).toEqual(
			palette( '#fff8e1', '#3e2723' )
		);
		expect( chosen.styles.color.background ).toBe( '#ffe0b2' );
		expect( chosen.styles.spacing.blockGap ).toBe( '2rem' );
	} );

	it( 'shows an option that matches the site’s colors once, first, under its own name marked Current', () => {
		renderInRegistry(
			<Picker
				initialValue={ siteWithNightColors }
				variations={ [ warm, night ] }
			/>
		);

		expect( cardLabels() ).toEqual( [ 'Night (Current)', 'Warm' ] );
		expect( isChecked( 'Night (Current)' ) ).toBe( 'true' );
	} );

	it( 'keeps the order and the Current label after a pick, and moves only the checkmark', () => {
		const { unmount } = renderInRegistry(
			<Picker
				initialValue={ customized }
				variations={ [ warm, night ] }
			/>
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'Night' } ) );

		expect( cardLabels() ).toEqual( [ 'Current', 'Warm', 'Night' ] );
		expect( isChecked( 'Night' ) ).toBe( 'true' );
		expect( isChecked( 'Current' ) ).toBe( 'false' );

		unmount();
		renderInRegistry(
			<Picker
				initialValue={ siteWithNightColors }
				variations={ [ warm, night ] }
			/>
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'Warm' } ) );

		expect( cardLabels() ).toEqual( [ 'Night (Current)', 'Warm' ] );
		expect( isChecked( 'Warm' ) ).toBe( 'true' );
		expect( isChecked( 'Night (Current)' ) ).toBe( 'false' );
	} );

	it( 'keeps the given order and adds no Current card when off', () => {
		const { unmount } = renderInRegistry(
			<Picker
				initialValue={ siteWithNightColors }
				variations={ [ warm, night ] }
				showCurrent={ false }
			/>
		);

		expect( cardLabels() ).toEqual( [ 'Warm', 'Night' ] );
		expect( isChecked( 'Night' ) ).toBe( 'true' );

		unmount();
		renderInRegistry(
			<Picker
				initialValue={ customized }
				variations={ [ warm, night ] }
				showCurrent={ false }
			/>
		);

		expect( cardLabels() ).toEqual( [ 'Warm', 'Night' ] );
	} );

	it( 'puts the theme variation that matches the site’s colors first, marked Current', () => {
		const { registry } = registryWithThemeVariations( [ warm, sunset ] );

		renderInRegistry(
			<Picker
				initialValue={ {
					settings: { color: sunset.settings?.color },
					styles: value.styles,
				} }
			/>,
			registry
		);

		expect( cardLabels() ).toEqual( [
			'Sunset (Current)',
			'Default',
			'Warm',
		] );
		expect( isChecked( 'Sunset (Current)' ) ).toBe( 'true' );
	} );
} );
