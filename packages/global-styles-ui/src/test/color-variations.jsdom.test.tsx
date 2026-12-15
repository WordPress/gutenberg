import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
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

describe( 'ColorVariations showTitles', () => {
	it( 'shows each title under its preview only when asked to', () => {
		const { registry } = registryWithThemeVariations( [ warm ] );

		const { unmount } = renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
			/>,
			registry
		);

		expect( screen.queryByText( 'Warm' ) ).not.toBeInTheDocument();

		unmount();
		renderInRegistry(
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ vi.fn() }
				showTitles
			/>,
			registry
		);

		expect( screen.getByText( 'Default' ) ).toBeVisible();
		expect( screen.getByText( 'Warm' ) ).toBeVisible();
	} );
} );
