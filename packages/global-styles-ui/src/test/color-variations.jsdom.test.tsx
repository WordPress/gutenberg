import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
	createReduxStore,
	createRegistry,
	RegistryProvider,
} from '@wordpress/data';
import type { StyleVariation } from '@wordpress/global-styles-engine';
import { ColorVariations } from '../color-variations';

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

/**
 * Renders inside a registry of its own, which has no core data store unless one is registered.
 *
 * @param ui       The element to render.
 * @param registry The registry.
 * @return The render result.
 */
function renderInRegistry(
	ui: React.ReactElement,
	registry = createRegistry()
) {
	return render(
		<RegistryProvider value={ registry }>{ ui }</RegistryProvider>
	);
}

/**
 * Creates a registry whose core data store offers the given theme variations.
 *
 * @param themeVariations The active theme's variations.
 * @return The registry, and the selector that returns the variations.
 */
function registryWithThemeVariations( themeVariations: StyleVariation[] ) {
	const getThemeVariations = vi.fn( () => themeVariations );
	const registry = createRegistry();
	registry.register(
		createReduxStore( 'core', {
			reducer: ( state = null ) => state,
			selectors: {
				__experimentalGetCurrentThemeGlobalStylesVariations:
					getThemeVariations,
			},
		} )
	);
	return { registry, getThemeVariations };
}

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

const cardLabels = () =>
	screen
		.getAllByRole( 'button' )
		.map( ( button ) => button.getAttribute( 'aria-label' ) );

describe( 'ColorVariations variations', () => {
	it( 'shows exactly the given variations, without a default or the theme’s', () => {
		const { registry, getThemeVariations } = registryWithThemeVariations( [
			bold,
		] );

		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				variations={ [ warm, night ] }
			/>,
			registry
		);

		expect( cardLabels() ).toEqual( [ 'Warm', 'Night' ] );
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

		const [ chosen ] = onChange.mock.lastCall ?? [];

		expect( chosen.settings.color.palette.theme ).toEqual(
			palette( '#141414', '#f5f5f5' )
		);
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

		expect( chosen.settings.color.palette.theme ).toEqual(
			palette( '#000000', '#ffffff' )
		);
		expect( chosen.settings.typography ).toBeUndefined();
		expect( chosen.styles.typography ).toBeUndefined();
		expect( chosen.styles.spacing.blockGap ).toBe( '2rem' );
	} );

	it( 'marks the given variation whose colors the site already has', () => {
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
			/>
		);

		expect(
			screen.getByRole( 'button', { name: 'Night' } )
		).toHaveAttribute( 'aria-current', 'true' );
		expect(
			screen.getByRole( 'button', { name: 'Warm' } )
		).toHaveAttribute( 'aria-current', 'false' );
	} );

	it( 'lists the default and the active theme’s color variations when none are given', () => {
		const { registry } = registryWithThemeVariations( [ warm, bold ] );

		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
			/>,
			registry
		);

		expect( cardLabels() ).toEqual( [ 'Default', 'Warm' ] );
	} );
} );
