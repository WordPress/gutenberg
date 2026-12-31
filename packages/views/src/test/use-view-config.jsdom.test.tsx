import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import {
	createReduxStore,
	createRegistry,
	RegistryProvider,
} from '@wordpress/data';
import { useViewConfig } from '../use-view-config';
import { unlock } from '../lock-unlock';

const CONFIG = {
	default_view: { type: 'table' },
	default_layouts: { table: {} },
	view_list: [],
	form: { fields: [] },
};

/**
 * Creates a registry with a stand-in for the core data store, which has
 * `getViewConfig` as a public or as a private selector.
 *
 * @param visibility Whether the selector is public or private.
 */
function createTestRegistry( visibility: 'public' | 'private' ) {
	const getViewConfig = vi.fn( () => CONFIG );
	const store = createReduxStore( 'core', {
		reducer: ( state = {} ) => state,
		selectors: visibility === 'public' ? { getViewConfig } : {},
	} );
	if ( visibility === 'private' ) {
		unlock( store ).registerPrivateSelectors( { getViewConfig } );
	}
	const registry = createRegistry();
	registry.register( store );
	return { registry, getViewConfig };
}

describe( 'useViewConfig', () => {
	// WordPress 7.1 and 7.2 only have the private selector.
	it.each( [ 'public', 'private' ] as const )(
		'reads the config through the %s selector',
		( visibility ) => {
			const { registry, getViewConfig } =
				createTestRegistry( visibility );

			const { result } = renderHook(
				() =>
					useViewConfig( {
						kind: 'postType',
						name: 'page',
						fields: [ 'form', 'default_view' ],
					} ),
				{
					wrapper: ( { children } ) => (
						<RegistryProvider value={ registry }>
							{ children }
						</RegistryProvider>
					),
				}
			);

			expect( result.current ).toBe( CONFIG );
			expect( getViewConfig ).toHaveBeenCalledWith(
				expect.anything(),
				'postType',
				'page',
				{ fields: 'default_view,form' }
			);
		}
	);
} );
