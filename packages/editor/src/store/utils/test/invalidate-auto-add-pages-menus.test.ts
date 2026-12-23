import { describe, expect, it, vi } from 'vitest';
import invalidateAutoAddPagesMenus from '../invalidate-auto-add-pages-menus';
import type { AutoAddPagesRegistry } from '../invalidate-auto-add-pages-menus';

vi.mock(
	import( '@wordpress/core-data' ),
	() =>
		( {
			store: {},
		} ) as typeof import( '@wordpress/core-data' )
);

/**
 * Builds a registry stub with the given cached `getEntityRecord` resolutions
 * and records, and records the invalidations.
 *
 * @param resolutions Cached `getEntityRecord` resolutions.
 * @param records     Records by ID.
 */
function createRegistry(
	resolutions: Map< unknown[], unknown > | undefined,
	records: Record< number, unknown > = {}
) {
	const invalidateResolution = vi.fn();

	const registry = {
		select: () => ( {
			getCachedResolvers: () => ( { getEntityRecord: resolutions } ),
			getEntityRecord: ( _kind: string, _name: string, id: number ) =>
				records[ id ],
		} ),
		dispatch: () => ( { invalidateResolution } ),
	} as unknown as AutoAddPagesRegistry;

	return { registry, invalidateResolution };
}

describe( 'invalidateAutoAddPagesMenus', () => {
	it( 'clears only the menus that have the setting on', () => {
		const menuOn = [ 'postType', 'wp_navigation', 1 ];
		const menuOff = [ 'postType', 'wp_navigation', 2 ];
		const menuWithoutMeta = [ 'postType', 'wp_navigation', 3 ];
		const menuNotFound = [ 'postType', 'wp_navigation', 4 ];
		const page = [ 'postType', 'page', 1 ];

		const { registry, invalidateResolution } = createRegistry(
			new Map< unknown[], unknown >( [
				[ menuOn, {} ],
				[ menuOff, {} ],
				[ menuWithoutMeta, {} ],
				[ menuNotFound, {} ],
				[ page, {} ],
			] ),
			{
				1: { meta: { wp_navigation_auto_add_pages: true } },
				2: { meta: { wp_navigation_auto_add_pages: false } },
				3: {},
			}
		);

		invalidateAutoAddPagesMenus( registry );

		expect( invalidateResolution ).toHaveBeenCalledTimes( 1 );
		expect( invalidateResolution ).toHaveBeenCalledWith(
			'getEntityRecord',
			menuOn
		);
	} );

	it( 'does nothing when no records have resolved', () => {
		const { registry, invalidateResolution } = createRegistry( undefined );

		invalidateAutoAddPagesMenus( registry );

		expect( invalidateResolution ).not.toHaveBeenCalled();
	} );
} );
