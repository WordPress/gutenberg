import { vi } from 'vitest';
import { render, type RenderResult } from '@testing-library/react';
import {
	createReduxStore,
	createRegistry,
	RegistryProvider,
} from '@wordpress/data';
import type { StyleVariation } from '@wordpress/global-styles-engine';

/**
 * Renders inside a registry of its own, which has no core data store unless one is registered.
 *
 * @param ui       The element to render.
 * @param registry The registry.
 * @return The render result, whose `rerender` keeps the registry.
 */
export function renderInRegistry(
	ui: React.ReactElement,
	registry = createRegistry()
): RenderResult {
	const view = render(
		<RegistryProvider value={ registry }>{ ui }</RegistryProvider>
	);
	return {
		...view,
		rerender: ( newUi: React.ReactNode ) =>
			view.rerender(
				<RegistryProvider value={ registry }>
					{ newUi }
				</RegistryProvider>
			),
	};
}

/**
 * Creates a registry whose core data store offers the given theme variations.
 *
 * @param themeVariations The active theme's variations.
 * @return The registry, and the selector that returns the variations.
 */
export function registryWithThemeVariations(
	themeVariations: StyleVariation[]
) {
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
