import { vi } from 'vitest';
import { render, type RenderResult } from '@testing-library/react';
import {
	createReduxStore,
	createRegistry,
	RegistryProvider,
} from '@wordpress/data';
import type { StyleVariation } from '@wordpress/global-styles-engine';

/**
 * Renders inside the given registry, or a new one, which has no core data store
 * unless one is registered.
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
 * @param themeVariations The active theme's variations, or null while they load.
 * @return The registry, a spy on the selector that returns the variations,
 *         and a function that loads other variations.
 */
export function registryWithThemeVariations(
	themeVariations: StyleVariation[] | null
) {
	const getThemeVariations = vi.fn(
		( state: StyleVariation[] | null ) => state
	);
	const store = createReduxStore( 'core', {
		reducer: (
			state: StyleVariation[] | null = themeVariations,
			action: { type: string; variations?: StyleVariation[] }
		) =>
			action.type === 'RECEIVE_THEME_VARIATIONS'
				? ( action.variations ?? null )
				: state,
		actions: {
			receiveThemeVariations: ( variations: StyleVariation[] ) => ( {
				type: 'RECEIVE_THEME_VARIATIONS',
				variations,
			} ),
		},
		selectors: {
			__experimentalGetCurrentThemeGlobalStylesVariations:
				getThemeVariations,
		},
	} );
	const registry = createRegistry();
	registry.register( store );
	const receiveThemeVariations = ( variations: StyleVariation[] ) =>
		registry.dispatch( store ).receiveThemeVariations( variations );
	return { registry, getThemeVariations, receiveThemeVariations };
}
