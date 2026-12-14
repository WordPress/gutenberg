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

const value = { settings: {}, styles: {} };

const baseValue = {
	settings: {
		color: {
			palette: {
				theme: [ { slug: 'base', color: '#ffffff', name: 'Base' } ],
			},
		},
	},
	styles: {},
};

const warm: StyleVariation = {
	title: 'Warm',
	settings: {
		color: {
			palette: {
				theme: [ { slug: 'base', color: '#fbf7f0', name: 'Base' } ],
			},
		},
	},
};

/**
 * Creates a registry whose core data store offers the given theme variations.
 *
 * @param themeVariations The active theme's variations.
 * @return The registry.
 */
function registryWithThemeVariations( themeVariations: StyleVariation[] ) {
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
	return registry;
}

describe( 'ColorVariations', () => {
	it( 'shows each title under its preview only when asked to', () => {
		const { rerender } = render(
			<RegistryProvider value={ registryWithThemeVariations( [ warm ] ) }>
				<ColorVariations
					value={ value }
					baseValue={ baseValue }
					onChange={ vi.fn() }
				/>
			</RegistryProvider>
		);

		expect( screen.queryByText( 'Warm' ) ).not.toBeInTheDocument();

		rerender(
			<RegistryProvider value={ registryWithThemeVariations( [ warm ] ) }>
				<ColorVariations
					value={ value }
					baseValue={ baseValue }
					onChange={ vi.fn() }
					showTitles
				/>
			</RegistryProvider>
		);

		expect( screen.getByText( 'Default' ) ).toBeVisible();
		expect( screen.getByText( 'Warm' ) ).toBeVisible();
	} );
} );
