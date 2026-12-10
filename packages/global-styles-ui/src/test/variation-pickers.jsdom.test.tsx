import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
	createReduxStore,
	createRegistry,
	RegistryProvider,
} from '@wordpress/data';
import type { StyleVariation } from '@wordpress/global-styles-engine';
import { ColorVariations } from '../color-variations';
import { TypographyVariations } from '../typography-variations';

globalThis.wpVitest.mockMatchMedia();
globalThis.wpVitest.mockResizeObserver();

const palette = ( base: string, contrast: string ) => [
	{ slug: 'base', color: base, name: 'Base' },
	{ slug: 'contrast', color: contrast, name: 'Contrast' },
];

const baseValue = {
	settings: {
		color: { palette: { theme: palette( '#ffffff', '#111111' ) } },
		typography: {
			fontFamilies: {
				theme: [
					{
						slug: 'manrope',
						name: 'Manrope',
						fontFamily: 'Manrope, sans-serif',
					},
					{
						slug: 'fira-code',
						name: 'Fira Code',
						fontFamily: '"Fira Code", monospace',
					},
				],
			},
		},
	},
	styles: {},
};

// Styles the site already has, which choosing colors or fonts must keep.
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

const code: StyleVariation = {
	title: 'Fira Code and Manrope',
	styles: {
		typography: { fontFamily: 'var:preset|font-family|manrope' },
		elements: {
			heading: {
				typography: { fontFamily: 'var:preset|font-family|fira-code' },
			},
		},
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

describe( 'ColorVariations', () => {
	it( 'shows the given variations after the default, without reading the theme’s from core data', () => {
		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				variations={ [ warm, night ] }
			/>
		);

		expect(
			screen
				.getAllByRole( 'button' )
				.map( ( button ) => button.getAttribute( 'aria-label' ) )
		).toEqual( [ 'Default', 'Warm', 'Night' ] );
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

	it( 'still lists the active theme’s variations when none are given', () => {
		const themeVariations = [ warm ];
		const registry = createRegistry();
		registry.register(
			createReduxStore( 'core', {
				reducer: ( state = null ) => state,
				selectors: {
					__experimentalGetCurrentThemeGlobalStylesVariations: () =>
						themeVariations,
				},
			} )
		);

		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
			/>,
			registry
		);

		expect(
			screen
				.getAllByRole( 'button' )
				.map( ( button ) => button.getAttribute( 'aria-label' ) )
		).toEqual( [ 'Default', 'Warm' ] );
	} );

	it( 'shows each title under its preview only when asked to', () => {
		const { rerender } = renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				variations={ [ warm ] }
			/>
		);

		expect( screen.queryByText( 'Warm' ) ).not.toBeInTheDocument();

		rerender(
			<RegistryProvider value={ createRegistry() }>
				<ColorVariations
					value={ value }
					baseValue={ baseValue }
					onChange={ vi.fn() }
					variations={ [ warm ] }
					showTitles
				/>
			</RegistryProvider>
		);

		expect( screen.getByText( 'Warm' ) ).toBeVisible();
		expect( screen.getByText( 'Default' ) ).toBeVisible();
	} );

	it( 'marks every card as disabled and takes it out of the Tab order when disabled', () => {
		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				variations={ [ warm, night ] }
				disabled
			/>
		);

		const cards = screen.getAllByRole( 'button' );

		expect( cards ).toHaveLength( 3 );
		for ( const card of cards ) {
			expect( card ).toHaveAttribute( 'aria-disabled', 'true' );
			expect( card ).toHaveAttribute( 'tabindex', '-1' );
		}
	} );

	it( 'ignores clicks and Enter when disabled', () => {
		const onChange = vi.fn();

		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ onChange }
				variations={ [ warm, night ] }
				disabled
			/>
		);

		const nightCard = screen.getByRole( 'button', { name: 'Night' } );
		fireEvent.click( nightCard );
		fireEvent.keyDown( nightCard, { key: 'Enter', keyCode: 13 } );

		expect( onChange ).not.toHaveBeenCalled();
	} );

	it( 'still shows which card is selected when disabled', () => {
		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				variations={ [ warm, night ] }
				disabled
			/>
		);

		expect(
			screen.getByRole( 'button', { name: 'Default' } )
		).toHaveAttribute( 'aria-current', 'true' );
	} );
} );

describe( 'TypographyVariations', () => {
	it( 'shows the given variations and applies the chosen one’s fonts', () => {
		const onChange = vi.fn();

		renderInRegistry(
			<TypographyVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ onChange }
				variations={ [ code ] }
				showTitles
			/>
		);

		expect( screen.getByText( 'Fira Code and Manrope' ) ).toBeVisible();

		fireEvent.click(
			screen.getByRole( 'button', { name: 'Fira Code and Manrope' } )
		);

		const [ chosen ] = onChange.mock.lastCall ?? [];

		expect( chosen.styles.typography.fontFamily ).toBe(
			'var:preset|font-family|manrope'
		);
		expect( chosen.styles.elements.heading.typography.fontFamily ).toBe(
			'var:preset|font-family|fira-code'
		);
		expect( chosen.styles.spacing.blockGap ).toBe( '2rem' );
	} );

	it( 'marks every card as disabled and ignores clicks when disabled', () => {
		const onChange = vi.fn();

		renderInRegistry(
			<TypographyVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ onChange }
				variations={ [ code ] }
				disabled
			/>
		);

		for ( const card of screen.getAllByRole( 'button' ) ) {
			expect( card ).toHaveAttribute( 'aria-disabled', 'true' );
		}

		fireEvent.click(
			screen.getByRole( 'button', { name: 'Fira Code and Manrope' } )
		);

		expect( onChange ).not.toHaveBeenCalled();
	} );
} );
