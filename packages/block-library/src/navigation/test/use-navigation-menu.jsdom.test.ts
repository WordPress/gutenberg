import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { createRegistry, useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import useNavigationMenu from '../use-navigation-menu';
import { getNavigationMenusBySlugArgs } from '../constants';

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

function startRecordsBySlugResolution(
	registry: Registry,
	slug: string,
	canEditMenus = true
) {
	registry
		.dispatch( coreStore )
		.startResolution(
			'getEntityRecords',
			getNavigationMenusBySlugArgs( slug, canEditMenus )
		);
}

function resolveRecordsBySlug(
	registry: Registry,
	slug: string,
	menus: unknown[],
	canEditMenus = true
) {
	const dispatch = registry.dispatch( coreStore );
	const args = getNavigationMenusBySlugArgs( slug, canEditMenus );
	dispatch.startResolution( 'getEntityRecords', args );
	dispatch.finishResolution( 'getEntityRecords', args );
	dispatch.receiveEntityRecords(
		'postType',
		'wp_navigation',
		menus,
		args[ 2 ]
	);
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

	it( 'marks a menu as read-only for a user who can create menus but not update it', () => {
		resolveRecords(
			registry,
			[ ...publishedMenus, draftMenu ],
			EDIT_QUERY
		);
		const dispatch = registry.dispatch( coreStore );
		const args = [ 'postType', 'wp_navigation', publishedMenu.id ];
		dispatch.startResolution( 'getEditedEntityRecord', args );
		dispatch.finishResolution( 'getEditedEntityRecord', args );
		resolvePermissions( publishedMenu.id, { create: true } );

		expect(
			getNavigationMenu( publishedMenu.id ).isNavigationMenuReadOnly
		).toBe( true );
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

	describe( 'slug references', () => {
		const headerMenu = {
			id: 10,
			title: { rendered: 'Header', raw: 'Header' },
			content: { rendered: '', raw: '' },
			slug: 'header',
			status: 'publish',
		};
		const footerMenu = {
			id: 11,
			title: { rendered: 'Footer', raw: 'Footer' },
			content: { rendered: '', raw: '' },
			slug: 'footer',
			status: 'publish',
		};
		const encodedMenu = {
			id: 12,
			title: { rendered: '\u4f60\u597d', raw: '\u4f60\u597d' },
			content: { rendered: '', raw: '' },
			slug: '%e4%bd%a0%e5%a5%bd',
			status: 'publish',
		};
		const slugMenus = [ headerMenu, footerMenu ];

		function getMenuBySlug( slug: string, ref?: number ) {
			return renderHook( () => useNavigationMenu( ref, slug ) ).result
				.current;
		}

		// Most cases are the same for any user, so they run as one who can
		// create menus.
		function resolveEditableMenus( menus: unknown[] = slugMenus ) {
			resolveRecords( registry, menus, EDIT_QUERY );
			resolvePermission( registry, 'create', true );
		}

		it( 'resolves the menu matching the slug', () => {
			resolveEditableMenus();

			const result = getMenuBySlug( 'footer' );

			expect( result.resolvedMenuId ).toBe( footerMenu.id );
			expect( result.navigationMenu ).toEqual(
				expect.objectContaining( { id: footerMenu.id } )
			);
			expect( result.isNavigationMenuMissing ).toBe( false );
		} );

		it( 'resolves a slug renamed but not yet saved to its menu', () => {
			// Renaming a slug from the block edits the menu record and the
			// block together, and both are saved later.
			resolveEditableMenus();
			registry
				.dispatch( coreStore )
				.editEntityRecord( 'postType', 'wp_navigation', headerMenu.id, {
					slug: 'main',
				} );

			expect( getMenuBySlug( 'main' ).resolvedMenuId ).toBe(
				headerMenu.id
			);
			expect( getMenuBySlug( 'header' ).resolvedMenuId ).toBeUndefined();
		} );

		it( 'prefers the slug over the ref when both are given', () => {
			resolveEditableMenus();

			expect(
				getMenuBySlug( 'header', footerMenu.id ).resolvedMenuId
			).toBe( headerMenu.id );
		} );

		it( 'resolves a slug that is not yet normalized', () => {
			resolveEditableMenus();

			expect( getMenuBySlug( 'Header' ).resolvedMenuId ).toBe(
				headerMenu.id
			);
		} );

		it( 'does not report a slug as missing before the menus resolve', () => {
			resolvePermission( registry, 'create', true );

			const result = getMenuBySlug( 'header' );

			expect( result.resolvedMenuId ).toBeUndefined();
			expect( result.isNavigationMenuMissing ).toBe( false );
			expect( result.isNavigationMenuResolved ).toBe( false );
		} );

		it( 'resolves a slug the loaded menus do not match by asking the server', () => {
			// `cleanForSlug()` cannot produce the percent encoded slug the
			// server stored, so the loaded menus cannot match it.
			resolveEditableMenus();
			resolveRecordsBySlug( registry, '\u4f60\u597d', [ encodedMenu ] );

			const result = getMenuBySlug( '\u4f60\u597d' );

			expect( result.resolvedMenuId ).toBe( encodedMenu.id );
			expect( result.isNavigationMenuMissing ).toBe( false );
		} );

		it( 'does not report a slug as missing while the server is asked for it', () => {
			resolveEditableMenus();
			startRecordsBySlugResolution( registry, 'sidebar' );

			const result = getMenuBySlug( 'sidebar' );

			expect( result.resolvedMenuId ).toBeUndefined();
			expect( result.isNavigationMenuMissing ).toBe( false );
			expect( result.isNavigationMenuResolved ).toBe( false );
		} );

		it( 'reports a slug as missing once the server matched nothing', () => {
			resolveEditableMenus();
			resolveRecordsBySlug( registry, 'sidebar', [] );

			const result = getMenuBySlug( 'sidebar' );

			expect( result.resolvedMenuId ).toBeUndefined();
			expect( result.isNavigationMenuMissing ).toBe( true );
			expect( result.isNavigationMenuResolved ).toBe( true );
		} );

		it( 'does not fall back to the ref when the slug matches no menu', () => {
			// A slug is a portability contract, so resolving the post ID
			// beside it would render a different menu than the front of the
			// website does.
			resolveEditableMenus();
			resolveRecordsBySlug( registry, 'sidebar', [] );

			const result = getMenuBySlug( 'sidebar', footerMenu.id );

			expect( result.resolvedMenuId ).toBeUndefined();
			expect( result.isNavigationMenuMissing ).toBe( true );
		} );

		it( 'keeps a menu the server resolved while the loaded menus refetch', () => {
			resolveEditableMenus();
			resolveRecordsBySlug( registry, '\u4f60\u597d', [ encodedMenu ] );

			const { result, rerender } = renderHook( () =>
				useNavigationMenu( undefined, '\u4f60\u597d' )
			);
			expect( result.current.resolvedMenuId ).toBe( encodedMenu.id );

			// Saving any menu invalidates every menu query, the query for the
			// slug included, and refetches the loaded menus.
			const dispatch = registry.dispatch( coreStore );
			dispatch.invalidateResolutionForStoreSelector( 'getEntityRecords' );
			dispatch.startResolution( 'getEntityRecords', [
				'postType',
				'wp_navigation',
				EDIT_QUERY,
			] );
			rerender();

			expect( result.current.resolvedMenuId ).toBe( encodedMenu.id );
		} );

		describe( 'when the loaded menus match a draft', () => {
			const draftHeaderMenu = {
				...headerMenu,
				id: 20,
				status: 'draft',
			};

			// Published menus that do not hold the slug.
			function getOtherMenus( count: number ) {
				return Array.from( { length: count }, ( _, index ) => ( {
					...footerMenu,
					id: 100 + index,
					slug: `other-${ index }`,
				} ) );
			}

			it( 'resolves the draft without asking the server when every menu was loaded', () => {
				resolveEditableMenus( [ draftHeaderMenu, footerMenu ] );

				expect( getMenuBySlug( 'header' ).resolvedMenuId ).toBe(
					draftHeaderMenu.id
				);
				expect(
					registry
						.select( coreStore )
						.hasStartedResolution(
							'getEntityRecords',
							getNavigationMenusBySlugArgs( 'header' )
						)
				).toBe( false );
			} );

			it( 'prefers a published menu the server matched when the loaded menus were capped', () => {
				// The published menu is older than the 100 loaded menus.
				resolveEditableMenus( [
					draftHeaderMenu,
					...getOtherMenus( 99 ),
				] );
				resolveRecordsBySlug( registry, 'header', [
					draftHeaderMenu,
					headerMenu,
				] );

				expect( getMenuBySlug( 'header' ).resolvedMenuId ).toBe(
					headerMenu.id
				);
			} );

			it( 'keeps the draft when the server matched no published menu', () => {
				resolveEditableMenus( [
					draftHeaderMenu,
					...getOtherMenus( 99 ),
				] );
				resolveRecordsBySlug( registry, 'header', [ draftHeaderMenu ] );

				expect( getMenuBySlug( 'header' ).resolvedMenuId ).toBe(
					draftHeaderMenu.id
				);
			} );
		} );

		describe( 'for a user who cannot create menus', () => {
			it( 'resolves the slug among the published menus in view context', () => {
				resolveRecords( registry, slugMenus );
				resolvePermission( registry, 'create', false );

				expect( getMenuBySlug( 'footer' ).resolvedMenuId ).toBe(
					footerMenu.id
				);
				expect( hasRequestedMenus( EDIT_QUERY ) ).toBe( false );
			} );

			it( 'asks the server for published menus only', () => {
				// Asking for drafts is a 400 for a user who cannot edit
				// menus, which would report a menu the front of the website
				// renders as missing.
				resolveRecords( registry, slugMenus );
				resolvePermission( registry, 'create', false );
				resolveRecordsBySlug(
					registry,
					'\u4f60\u597d',
					[ encodedMenu ],
					false
				);

				expect( getMenuBySlug( '\u4f60\u597d' ).resolvedMenuId ).toBe(
					encodedMenu.id
				);
				expect(
					registry
						.select( coreStore )
						.hasStartedResolution(
							'getEntityRecords',
							getNavigationMenusBySlugArgs( '\u4f60\u597d', true )
						)
				).toBe( false );
			} );

			it( 'marks the menu a slug resolves to as read-only', () => {
				resolveRecords( registry, slugMenus );
				resolveRecord( registry, footerMenu.id );
				resolvePermissions( footerMenu.id );

				const result = getMenuBySlug( 'footer' );

				expect( result.navigationMenu ).toEqual(
					expect.objectContaining( {
						id: footerMenu.id,
						title: 'Footer',
					} )
				);
				expect( result.isNavigationMenuReadOnly ).toBe( true );
			} );
		} );
	} );
} );
