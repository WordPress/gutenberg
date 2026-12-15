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

/**
 * Renders a disabled picker, with the active theme offering one variation.
 *
 * @param onChange Called with the chosen styles.
 */
function setUpDisabledPicker( onChange = vi.fn() ) {
	const { registry } = registryWithThemeVariations( [ warm ] );

	renderInRegistry(
		<ColorVariations
			value={ value }
			baseValue={ baseValue }
			onChange={ onChange }
			disabled
		/>,
		registry
	);
}

describe( 'ColorVariations disabled', () => {
	it( 'marks every card as disabled and takes it out of the Tab order when disabled', () => {
		setUpDisabledPicker();

		const cards = screen.getAllByRole( 'button' );

		expect( cards ).toHaveLength( 2 );
		for ( const card of cards ) {
			expect( card ).toHaveAttribute( 'aria-disabled', 'true' );
			expect( card ).toHaveAttribute( 'tabindex', '-1' );
		}
	} );

	it( 'ignores clicks and Enter when disabled', () => {
		const onChange = vi.fn();
		setUpDisabledPicker( onChange );

		const card = screen.getByRole( 'button', { name: 'Warm' } );
		fireEvent.click( card );
		fireEvent.keyDown( card, { key: 'Enter', keyCode: 13 } );

		expect( onChange ).not.toHaveBeenCalled();
	} );

	it( 'still shows which card is selected when disabled', () => {
		setUpDisabledPicker();

		expect(
			screen.getByRole( 'button', { name: 'Default' } )
		).toHaveAttribute( 'aria-current', 'true' );
	} );
} );
