import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { createRegistry, useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import useNavigationMenu from '../use-navigation-menu';

vi.mock( import( '@wordpress/api-fetch' ) );

const BASE_ENTITY = {
	kind: 'postType',
	name: 'wp_navigation',
};

function createRegistryWithStores() {
	// Create a registry and register used stores.
	const registry = createRegistry();
	registry.register( coreStore );

	const navigationConfig = {
		kind: 'postType',
		name: 'wp_navigation',
		baseURL: '/wp/v2/navigation',
		rawAttributes: [ 'title', 'excerpt', 'content' ],
	};
	// Register post type entity.
	registry.dispatch( coreStore ).addEntities( [ navigationConfig ] );
	return registry;
}

vi.mock( import( '@wordpress/data' ), ( async (
	importOriginal: () => Promise< Record< string, unknown > >
) => ( {
	...( await importOriginal() ),
	// This allows us to tweak the returned value on each test.
	useSelect: vi.fn(),
} ) ) as never );

type Registry = ReturnType< typeof createRegistry >;

const VIEW_QUERY = {
	per_page: 100,
	status: 'publish',
	context: 'view',
	order: 'desc',
	orderby: 'date',
};

const EDIT_QUERY = {
	per_page: 100,
	status: [ 'publish', 'draft' ],
	order: 'desc',
	orderby: 'date',
};

function resolveRecords(
	registry: Registry,
	menus: unknown[],
	query: Record< string, unknown > = VIEW_QUERY
) {
	const dispatch = registry.dispatch( coreStore );
	const args = [ 'postType', 'wp_navigation', query ];
	dispatch.startResolution( 'getEntityRecords', args );
	dispatch.finishResolution( 'getEntityRecords', args );
	dispatch.receiveEntityRecords( 'postType', 'wp_navigation', menus, query );
}

function resolveRecord(
	registry: Registry,
	ref: number,
	query = { context: 'view' }
) {
	const dispatch = registry.dispatch( coreStore );
	const args = [ 'postType', 'wp_navigation', ref, query ];
	dispatch.startResolution( 'getEntityRecord', args );
	dispatch.finishResolution( 'getEntityRecord', args );
}

function resolvePermission(
	registry: Registry,
	action: 'create' | 'update',
	allowed: boolean,
	ref?: number
) {
	const dispatch = registry.dispatch( coreStore );
	const resource = ref ? { ...BASE_ENTITY, id: ref } : BASE_ENTITY;
	const key = [ action, 'postType', 'wp_navigation', ref ]
		.filter( Boolean )
		.join( '/' );
	dispatch.receiveUserPermission( key, allowed );
	// `canUser` is keyed by the resource.
	dispatch.startResolution( 'canUser', [ resource ] );
	dispatch.finishResolution( 'canUser', [ resource ] );
}

// A failed permission check, such as for a deleted menu, resolves without a
// value.
function resolvePermissionWithoutValue( registry: Registry, ref: number ) {
	const dispatch = registry.dispatch( coreStore );
	dispatch.startResolution( 'canUser', [ { ...BASE_ENTITY, id: ref } ] );
	dispatch.finishResolution( 'canUser', [ { ...BASE_ENTITY, id: ref } ] );
}

describe( 'useNavigationMenus', () => {
	const publishedMenu = {
		id: 1,
		title: { rendered: 'Menu 1', raw: 'Menu 1' },
		content: { rendered: '<a href="/">Home</a>', raw: 'raw menu' },
		status: 'publish',
	};
	const anotherPublishedMenu = {
		id: 2,
		title: { rendered: 'Menu 2', raw: 'Menu 2' },
		content: { rendered: '<a href="/about">About</a>', raw: 'raw menu 2' },
		status: 'publish',
	};
	const draftMenu = {
		id: 3,
		title: { rendered: 'Draft Menu', raw: 'Draft Menu' },
		content: { rendered: '', raw: 'draft menu' },
		status: 'draft',
	};
	const publishedMenus = [ publishedMenu, anotherPublishedMenu ];

	let registry: Registry;
	beforeEach( () => {
		registry = createRegistryWithStores();
		vi.mocked( useSelect ).mockImplementation( ( (
			fn: ( select: typeof registry.select ) => unknown
		) => fn( registry.select ) ) as never );
	} );

	function resolvePermissions(
		ref: number,
		{ create = false, update = false } = {}
	) {
		resolvePermission( registry, 'create', create );
		resolvePermission( registry, 'update', update, ref );
	}

	function getNavigationMenu( ref?: number ) {
		return renderHook( () => useNavigationMenu( ref ) ).result.current;
	}

	function hasRequestedMenus( query: Record< string, unknown > ) {
		return registry
			.select( coreStore )
			.hasStartedResolution( 'getEntityRecords', [
				'postType',
				'wp_navigation',
				query,
			] );
	}

	it( 'returns unresolved state before data and permissions resolve', () => {
		expect( getNavigationMenu() ).toEqual(
			expect.objectContaining( {
				navigationMenus: [],
				navigationMenu: undefined,
				isNavigationMenuMissing: false,
				hasResolvedNavigationMenus: false,
			} )
		);
		expect( hasRequestedMenus( VIEW_QUERY ) ).toBe( false );
		expect( hasRequestedMenus( EDIT_QUERY ) ).toBe( false );
	} );

	it( 'lists published menus in view context when no ref is selected', () => {
		resolveRecords( registry, publishedMenus );
		resolvePermission( registry, 'create', false );

		expect( getNavigationMenu() ).toEqual(
			expect.objectContaining( {
				navigationMenus: publishedMenus,
				canSwitchNavigationMenu: true,
				canUserCreateNavigationMenus: false,
				hasResolvedNavigationMenus: true,
			} )
		);
		expect( hasRequestedMenus( EDIT_QUERY ) ).toBe( false );
	} );

	it( 'lists editable menus when no ref is selected and the user can create menus', () => {
		resolveRecords(
			registry,
			[ ...publishedMenus, draftMenu ],
			EDIT_QUERY
		);
		resolvePermission( registry, 'create', true );

		expect( getNavigationMenu() ).toEqual(
			expect.objectContaining( {
				navigationMenus: [ ...publishedMenus, draftMenu ],
				canSwitchNavigationMenu: true,
				canUserCreateNavigationMenus: true,
				hasResolvedNavigationMenus: true,
			} )
		);
		expect( hasRequestedMenus( VIEW_QUERY ) ).toBe( false );
	} );

	it( 'normalizes a published menu for a user without update permission', () => {
		resolveRecords( registry, publishedMenus );
		resolveRecord( registry, publishedMenu.id );
		resolvePermissions( publishedMenu.id );

		expect( getNavigationMenu( publishedMenu.id ) ).toEqual(
			expect.objectContaining( {
				navigationMenu: expect.objectContaining( {
					id: publishedMenu.id,
					title: 'Menu 1',
					content: '<a href="/">Home</a>',
					status: 'publish',
				} ),
				navigationMenus: publishedMenus,
				isNavigationMenuMissing: false,
				isNavigationMenuResolved: true,
			} )
		);
	} );

	it( 'decodes the rendered title of a menu without update permission', () => {
		const menuWithEntities = {
			...publishedMenu,
			title: { rendered: 'Bob&#8217;s Fish &amp; Chips' },
		};
		resolveRecords( registry, [ menuWithEntities ] );
		resolveRecord( registry, menuWithEntities.id );
		resolvePermissions( menuWithEntities.id );

		expect(
			getNavigationMenu( menuWithEntities.id ).navigationMenu?.title
		).toBe( 'Bob\u2019s Fish & Chips' );
	} );

	it( 'does not expose a draft menu without update permission', () => {
		resolveRecords( registry, publishedMenus );
		resolveRecord( registry, draftMenu.id );
		resolvePermissions( draftMenu.id );

		expect( getNavigationMenu( draftMenu.id ) ).toEqual(
			expect.objectContaining( {
				navigationMenu: null,
				navigationMenus: publishedMenus,
				isNavigationMenuMissing: true,
			} )
		);
	} );

	it( 'preserves editable draft menus for an authorized user', () => {
		resolveRecords(
			registry,
			[ ...publishedMenus, draftMenu ],
			EDIT_QUERY
		);
		resolvePermissions( draftMenu.id, { create: true, update: true } );

		expect( getNavigationMenu( draftMenu.id ) ).toEqual(
			expect.objectContaining( {
				navigationMenu: expect.objectContaining( {
					id: draftMenu.id,
					title: 'Draft Menu',
					content: 'draft menu',
					status: 'draft',
				} ),
				navigationMenus: [ ...publishedMenus, draftMenu ],
				canUserCreateNavigationMenus: true,
			} )
		);
		expect( hasRequestedMenus( VIEW_QUERY ) ).toBe( false );
	} );
	it( 'marks a published menu as read-only for a user without update permission', () => {
		resolveRecords( registry, publishedMenus );
		resolveRecord( registry, publishedMenu.id );
		resolvePermissions( publishedMenu.id );

		expect(
			getNavigationMenu( publishedMenu.id ).isNavigationMenuReadOnly
		).toBe( true );
	} );

	it( 'returns the same normalized menu while the store is unchanged', () => {
		resolveRecords( registry, publishedMenus );
		resolveRecord( registry, publishedMenu.id );
		resolvePermissions( publishedMenu.id );

		const { result, rerender } = renderHook( () =>
			useNavigationMenu( publishedMenu.id )
		);
		const firstNavigationMenu = result.current.navigationMenu;
		rerender();

		expect( result.current.navigationMenu ).toBe( firstNavigationMenu );
	} );

	it( 'uses editable menus for a user who can create menus before the menu permissions resolve', () => {
		resolveRecords(
			registry,
			[ ...publishedMenus, draftMenu ],
			EDIT_QUERY
		);
		resolvePermission( registry, 'create', true );

		expect( getNavigationMenu( publishedMenu.id ) ).toEqual(
			expect.objectContaining( {
				navigationMenus: [ ...publishedMenus, draftMenu ],
				hasResolvedNavigationMenus: true,
				isNavigationMenuReadOnly: false,
			} )
		);
		expect( hasRequestedMenus( VIEW_QUERY ) ).toBe( false );
	} );

	it( 'keeps a user who can create menus on editable menus when the menu was deleted', () => {
		const deletedMenuId = 99;
		const dispatch = registry.dispatch( coreStore );
		const args = [ 'postType', 'wp_navigation', deletedMenuId ];
		dispatch.startResolution( 'getEditedEntityRecord', args );
		dispatch.finishResolution( 'getEditedEntityRecord', args );
		resolveRecords(
			registry,
			[ ...publishedMenus, draftMenu ],
			EDIT_QUERY
		);
		resolvePermission( registry, 'create', true );
		resolvePermissionWithoutValue( registry, deletedMenuId );

		expect( getNavigationMenu( deletedMenuId ) ).toEqual(
			expect.objectContaining( {
				navigationMenu: null,
				navigationMenus: [ ...publishedMenus, draftMenu ],
				isNavigationMenuMissing: true,
				isNavigationMenuReadOnly: false,
				canUserCreateNavigationMenus: true,
			} )
		);
		expect( hasRequestedMenus( VIEW_QUERY ) ).toBe( false );
	} );
	it( 'does not check the menu permission until the editable menus resolve for a user who can create menus', () => {
		resolvePermission( registry, 'create', true );

		getNavigationMenu( publishedMenu.id );

		expect(
			registry
				.select( coreStore )
				.hasStartedResolution( 'canUser', [
					'update',
					{ ...BASE_ENTITY, id: publishedMenu.id },
				] )
		).toBe( false );
	} );

	describe( 'selected menu by permission', () => {
		const editableMenus = [ ...publishedMenus, draftMenu ];

		function hasRequestedEditableMenu( ref: number ) {
			const args = [ 'postType', 'wp_navigation', ref ];
			const { hasStartedResolution } = registry.select( coreStore );
			return (
				hasStartedResolution( 'getEntityRecord', args ) ||
				hasStartedResolution( 'getEditedEntityRecord', args )
			);
		}

		// Resolvers start on the next tick.
		function waitForResolvers() {
			return new Promise( ( resolve ) => setTimeout( resolve ) );
		}

		function hasRequestedViewableMenu( ref: number ) {
			return registry
				.select( coreStore )
				.hasStartedResolution( 'getEntityRecord', [
					'postType',
					'wp_navigation',
					ref,
					{ context: 'view' },
				] );
		}

		it( 'loads the editable menu for a user who can create and update menus', async () => {
			// The editable menus resolve each record in edit context.
			resolveRecords( registry, editableMenus, EDIT_QUERY );
			const args = [ 'postType', 'wp_navigation', publishedMenu.id ];
			const dispatch = registry.dispatch( coreStore );
			dispatch.startResolution( 'getEditedEntityRecord', args );
			dispatch.finishResolution( 'getEditedEntityRecord', args );
			resolvePermissions( publishedMenu.id, {
				create: true,
				update: true,
			} );

			expect( getNavigationMenu( publishedMenu.id ) ).toEqual(
				expect.objectContaining( {
					navigationMenu: expect.objectContaining( {
						id: publishedMenu.id,
						title: 'Menu 1',
						content: 'raw menu',
					} ),
					navigationMenus: editableMenus,
					isNavigationMenuResolved: true,
					isNavigationMenuMissing: false,
					isNavigationMenuReadOnly: false,
					canUserCreateNavigationMenus: true,
				} )
			);
			await waitForResolvers();
			expect( hasRequestedMenus( VIEW_QUERY ) ).toBe( false );
			expect( hasRequestedViewableMenu( publishedMenu.id ) ).toBe(
				false
			);
		} );

		it( 'shows a read-only menu to a user who can create menus but not update it', () => {
			resolveRecords( registry, editableMenus, EDIT_QUERY );
			resolvePermissions( publishedMenu.id, { create: true } );
			// The REST API refuses edit context to this user, so the menu is
			// only available in view context.
			resolveRecord( registry, publishedMenu.id );
			registry
				.dispatch( coreStore )
				.receiveEntityRecords(
					'postType',
					'wp_navigation',
					publishedMenu,
					{ context: 'view' }
				);

			expect( getNavigationMenu( publishedMenu.id ) ).toEqual(
				expect.objectContaining( {
					navigationMenu: expect.objectContaining( {
						id: publishedMenu.id,
						title: 'Menu 1',
						content: '<a href="/">Home</a>',
					} ),
					// The user can still switch to or create another menu.
					navigationMenus: editableMenus,
					canSwitchNavigationMenu: true,
					canUserCreateNavigationMenus: true,
					isNavigationMenuResolved: true,
					isNavigationMenuMissing: false,
					isNavigationMenuReadOnly: true,
				} )
			);
			expect( hasRequestedMenus( VIEW_QUERY ) ).toBe( false );
		} );

		it( 'does not load the selected menu in edit context for a user who can create menus but not update it', async () => {
			resolveRecords( registry, editableMenus, EDIT_QUERY );
			resolvePermissions( anotherPublishedMenu.id, { create: true } );

			getNavigationMenu( anotherPublishedMenu.id );
			await waitForResolvers();

			expect( hasRequestedEditableMenu( anotherPublishedMenu.id ) ).toBe(
				false
			);
			expect( hasRequestedViewableMenu( anotherPublishedMenu.id ) ).toBe(
				true
			);
		} );

		it( 'waits for the update check before loading the selected menu for a user who can create menus', async () => {
			resolveRecords( registry, editableMenus, EDIT_QUERY );
			resolvePermission( registry, 'create', true );

			expect( getNavigationMenu( publishedMenu.id ) ).toEqual(
				expect.objectContaining( {
					navigationMenu: undefined,
					isNavigationMenuResolved: false,
					isNavigationMenuMissing: false,
				} )
			);
			await waitForResolvers();
			expect( hasRequestedEditableMenu( publishedMenu.id ) ).toBe(
				false
			);
			expect( hasRequestedViewableMenu( publishedMenu.id ) ).toBe(
				false
			);
		} );

		it( 'shows a read-only menu to a user who can neither create nor update menus', async () => {
			resolveRecords( registry, publishedMenus );
			resolveRecord( registry, publishedMenu.id );
			resolvePermissions( publishedMenu.id );

			expect( getNavigationMenu( publishedMenu.id ) ).toEqual(
				expect.objectContaining( {
					navigationMenus: publishedMenus,
					canUserCreateNavigationMenus: false,
					isNavigationMenuMissing: false,
					isNavigationMenuReadOnly: true,
				} )
			);
			await waitForResolvers();
			expect( hasRequestedMenus( EDIT_QUERY ) ).toBe( false );
			expect( hasRequestedEditableMenu( publishedMenu.id ) ).toBe(
				false
			);
		} );
	} );

	it( 'treats a deleted menu as missing for a user who cannot create menus', () => {
		const deletedMenuId = 99;
		resolveRecords( registry, publishedMenus );
		resolveRecord( registry, deletedMenuId );
		resolvePermission( registry, 'create', false );
		resolvePermissionWithoutValue( registry, deletedMenuId );

		expect( getNavigationMenu( deletedMenuId ) ).toEqual(
			expect.objectContaining( {
				navigationMenu: null,
				navigationMenus: publishedMenus,
				isNavigationMenuMissing: true,
				isNavigationMenuReadOnly: false,
			} )
		);
	} );
} );
