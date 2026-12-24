import { store as coreStore } from '@wordpress/core-data';

interface NavigationMenuRecord {
	meta?: { wp_navigation_auto_add_pages?: boolean };
}

export interface AutoAddPagesRegistry {
	select: ( store: typeof coreStore ) => {
		getCachedResolvers: () => {
			getEntityRecord: Map< unknown[], unknown > | undefined;
		};
		getEntityRecord: (
			...args: unknown[]
		) => NavigationMenuRecord | undefined;
	};
	dispatch: ( store: typeof coreStore ) => {
		invalidateResolution: ( selectorName: string, args: unknown[] ) => void;
	};
}

/**
 * Publishing a page adds a link to it, on the server, to every Navigation Menu
 * with "Auto add new pages" switched on. This clears the loaded menus that have
 * the setting on, so they are fetched again.
 *
 * A menu loaded without its `meta` is left alone, as is one whose blocks were
 * edited or saved earlier in the session: the editor keeps showing those blocks.
 *
 * @param registry A `@wordpress/data` registry.
 */
export default function invalidateAutoAddPagesMenus(
	registry: AutoAddPagesRegistry
) {
	const { getCachedResolvers, getEntityRecord } =
		registry.select( coreStore );

	// These behave like a Map, with the selector's arguments as the key.
	getCachedResolvers().getEntityRecord?.forEach( ( _value, args ) => {
		if ( args[ 0 ] !== 'postType' || args[ 1 ] !== 'wp_navigation' ) {
			return;
		}

		// Read with the cached arguments, so no new request is started.
		if ( getEntityRecord( ...args )?.meta?.wp_navigation_auto_add_pages ) {
			registry
				.dispatch( coreStore )
				.invalidateResolution( 'getEntityRecord', args );
		}
	} );
}
