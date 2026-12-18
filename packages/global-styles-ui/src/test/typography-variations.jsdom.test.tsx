import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import type { StyleVariation } from '@wordpress/global-styles-engine';
import { TypographyVariations } from '../typography-variations';
import {
	registryWithThemeVariations,
	renderInRegistry,
} from './fixtures/registry';

globalThis.wpVitest.mockMatchMedia();
globalThis.wpVitest.mockResizeObserver();

const fontFamilies = ( slug: string, fontFamily: string ) => [
	{ slug, fontFamily, name: slug },
];

const baseValue = {
	settings: {
		typography: {
			fontFamilies: {
				theme: fontFamilies( 'sans', 'Arial, sans-serif' ),
			},
		},
	},
	styles: {},
};

// Styles the site already has. Choosing typography must replace its font
// size and keep the rest.
const value = {
	settings: {},
	styles: {
		color: { background: '#fbf7f0' },
		spacing: { blockGap: '2rem' },
		typography: { fontSize: '16px' },
	},
};

const serif: StyleVariation = {
	title: 'Serif',
	settings: {
		typography: {
			fontFamilies: { theme: fontFamilies( 'serif', 'Georgia, serif' ) },
		},
	},
	styles: {
		typography: { fontFamily: 'var(--wp--preset--font-family--serif)' },
	},
};

// Holds colors as well as typography.
const bold: StyleVariation = {
	title: 'Bold',
	settings: {
		typography: {
			fontFamilies: { theme: fontFamilies( 'mono', 'monospace' ) },
		},
	},
	styles: {
		color: { background: '#000000' },
		typography: { fontWeight: '700' },
	},
};

// Holds only colors.
const night: StyleVariation = {
	title: 'Night',
	styles: { color: { background: '#141414' } },
};

const cardLabels = () =>
	screen
		.getAllByRole( 'button' )
		.map( ( button ) => button.getAttribute( 'aria-label' ) );

describe( 'TypographyVariations', () => {
	it( 'lists the default and the active theme’s typography variations', () => {
		const { registry } = registryWithThemeVariations( [
			serif,
			bold,
			night,
		] );

		renderInRegistry(
			<TypographyVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
			/>,
			registry
		);

		expect( cardLabels() ).toEqual( [ 'Default', 'Serif' ] );
	} );

	it( 'applies only the chosen variation’s typography and keeps the rest of the styles', () => {
		const { registry } = registryWithThemeVariations( [ serif ] );
		const onChange = vi.fn();

		renderInRegistry(
			<TypographyVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ onChange }
			/>,
			registry
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'Serif' } ) );

		const [ chosen ] = onChange.mock.lastCall ?? [];

		expect( chosen.settings.typography ).toEqual(
			serif.settings?.typography
		);
		expect( chosen.styles.typography ).toEqual( serif.styles?.typography );
		expect( chosen.styles.color ).toEqual( { background: '#fbf7f0' } );
		expect( chosen.styles.spacing.blockGap ).toBe( '2rem' );
	} );
} );
