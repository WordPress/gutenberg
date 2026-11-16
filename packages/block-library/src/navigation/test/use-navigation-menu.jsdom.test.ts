import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRegistry, useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import useNavigationMenu from '../use-navigation-menu';
import { getNavigationMenusBySlugArgs } from '../constants';

vi.mock( import( '@wordpress/api-fetch' ) );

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

function resolveRecords(
	registry: ReturnType< typeof createRegistry >,
	menus: unknown[]
) {
	const dispatch = registry.dispatch( coreStore );
	dispatch.startResolution( 'getEntityRecords', [
		'postType',
		'wp_navigation',
		{
			per_page: 100,
			status: [ 'publish', 'draft' ],
			order: 'desc',
			orderby: 'date',
		},
	] );
	dispatch.finishResolution( 'getEntityRecords', [
		'postType',
		'wp_navigation',
		{
			per_page: 100,
			status: [ 'publish', 'draft' ],
			order: 'desc',
			orderby: 'date',
		},
	] );
	dispatch.receiveEntityRecords( 'postType', 'wp_navigation', menus, {
		per_page: 100,
		status: [ 'publish', 'draft' ],
		order: 'desc',
		orderby: 'date',
	} );
}

function startRecordsBySlugResolution(
	registry: ReturnType< typeof createRegistry >,
	slug: string
) {
	registry
		.dispatch( coreStore )
		.startResolution(
			'getEntityRecords',
			getNavigationMenusBySlugArgs( slug )
		);
}

function resolveRecordsBySlug(
	registry: ReturnType< typeof createRegistry >,
	slug: string,
	menus: unknown[]
) {
	const dispatch = registry.dispatch( coreStore );
	const args = getNavigationMenusBySlugArgs( slug );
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
	const navigationMenu1 = { id: 1, title: 'Menu 1', status: 'publish' };
	const navigationMenu2 = { id: 2, title: 'Menu 2', status: 'publish' };
	const navigationMenu3 = { id: 3, title: 'Menu 3', status: 'publish' };
	const navigationMenus = [
		navigationMenu1,
		navigationMenu2,
		navigationMenu3,
	];

	let registry: ReturnType< typeof createRegistry >;
	beforeEach( () => {
		registry = createRegistryWithStores();
		vi.mocked( useSelect ).mockImplementation( ( (
			fn: ( select: typeof registry.select ) => unknown
		) => fn( registry.select ) ) as never );
	} );

	it( 'Should return no information when no data is resolved', () => {
		expect( useNavigationMenu() ).toEqual( {
			navigationMenus: null,
			navigationMenu: undefined,
			resolvedMenuId: undefined,
			canSwitchNavigationMenu: false,
			hasResolvedNavigationMenus: false,
			isNavigationMenuMissing: true,
			isNavigationMenuResolved: false,
			isResolvingNavigationMenus: false,
		} );
	} );

	it( 'Should return information about all menus when the ref is missing', () => {
		resolveRecords( registry, navigationMenus );
		expect( useNavigationMenu() ).toEqual( {
			navigationMenus,
			navigationMenu: undefined,
			resolvedMenuId: undefined,
			canSwitchNavigationMenu: true,
			hasResolvedNavigationMenus: true,
			isNavigationMenuMissing: true,
			isNavigationMenuResolved: false,
			isResolvingNavigationMenus: false,
		} );
	} );

	it( 'Should return information about a specific menu when ref is given', () => {
		resolveRecords( registry, navigationMenus );
		expect( useNavigationMenu( 1 ) ).toEqual( {
			navigationMenu: navigationMenu1,
			resolvedMenuId: 1,
			navigationMenus,
			canSwitchNavigationMenu: true,
			hasResolvedNavigationMenus: true,
			isNavigationMenuMissing: false,
			isNavigationMenuResolved: false,
			isResolvingNavigationMenus: false,
		} );
	} );

	it( 'Should return the menu when menu status is "draft"', () => {
		const navigationMenuDraft = { id: 4, title: 'Menu 3', status: 'draft' };
		const testMenus = [ ...navigationMenus, navigationMenuDraft ];
		resolveRecords( registry, testMenus );
		expect( useNavigationMenu( 4 ) ).toEqual( {
			navigationMenu: navigationMenuDraft,
			resolvedMenuId: 4,
			navigationMenus: testMenus,
			canSwitchNavigationMenu: true,
			hasResolvedNavigationMenus: true,
			isNavigationMenuMissing: false,
			isNavigationMenuResolved: false,
			isResolvingNavigationMenus: false,
		} );
	} );

	describe( 'slug references', () => {
		const headerMenu = {
			id: 10,
			title: 'Header',
			slug: 'header',
			status: 'publish',
		};
		const footerMenu = {
			id: 11,
			title: 'Footer',
			slug: 'footer',
			status: 'publish',
		};
		const slugMenus = [ headerMenu, footerMenu ];

		it( 'Should resolve the menu matching the slug', () => {
			resolveRecords( registry, slugMenus );

			const result = useNavigationMenu( undefined, 'footer' );

			expect( result.resolvedMenuId ).toBe( 11 );
			expect( result.navigationMenu ).toEqual( footerMenu );
			expect( result.isNavigationMenuMissing ).toBe( false );
		} );

		it( 'Should prefer the slug over the ref when both are given', () => {
			resolveRecords( registry, slugMenus );

			const result = useNavigationMenu( 11, 'header' );

			expect( result.resolvedMenuId ).toBe( 10 );
			expect( result.navigationMenu ).toEqual( headerMenu );
		} );

		it( 'Should not report a slug as missing before the menus resolve', () => {
			const result = useNavigationMenu( undefined, 'header' );

			expect( result.resolvedMenuId ).toBeUndefined();
			expect( result.isNavigationMenuMissing ).toBe( false );
			expect( result.isNavigationMenuResolved ).toBe( false );
		} );

		it( 'Should resolve a slug that is not yet normalized', () => {
			resolveRecords( registry, slugMenus );

			expect(
				useNavigationMenu( undefined, 'Header' ).resolvedMenuId
			).toBe( 10 );
		} );

		it( 'Should resolve a slug the loaded menus do not match by asking the server', () => {
			// `cleanForSlug()` cannot produce the percent encoded slug the
			// server stored, and the collection is capped, so the loaded menus
			// cannot match either case.
			const encodedMenu = {
				id: 12,
				title: '\u4f60\u597d',
				slug: '%e4%bd%a0%e5%a5%bd',
				status: 'publish',
			};
			resolveRecords( registry, slugMenus );
			resolveRecordsBySlug( registry, '\u4f60\u597d', [ encodedMenu ] );

			const result = useNavigationMenu( undefined, '\u4f60\u597d' );

			expect( result.resolvedMenuId ).toBe( 12 );
			expect( result.isNavigationMenuMissing ).toBe( false );
		} );

		it( 'Should not report a slug as missing while the server is asked for it', () => {
			resolveRecords( registry, slugMenus );
			startRecordsBySlugResolution( registry, 'sidebar' );

			const result = useNavigationMenu( undefined, 'sidebar' );

			expect( result.resolvedMenuId ).toBeUndefined();
			expect( result.isNavigationMenuMissing ).toBe( false );
			expect( result.isNavigationMenuResolved ).toBe( false );
		} );

		it( 'Should report a slug as missing once the server matched nothing', () => {
			resolveRecords( registry, slugMenus );
			resolveRecordsBySlug( registry, 'sidebar', [] );

			const result = useNavigationMenu( undefined, 'sidebar' );

			expect( result.resolvedMenuId ).toBeUndefined();
			expect( result.isNavigationMenuMissing ).toBe( true );
			expect( result.isNavigationMenuResolved ).toBe( true );
		} );

		it( 'Should not fall back to the ref when the slug matches no menu', () => {
			// A slug is a portability contract, so resolving the post ID
			// beside it would render a different menu than the front of the
			// website does.
			resolveRecords( registry, slugMenus );
			resolveRecordsBySlug( registry, 'sidebar', [] );

			const result = useNavigationMenu( 11, 'sidebar' );

			expect( result.resolvedMenuId ).toBeUndefined();
			expect( result.isNavigationMenuMissing ).toBe( true );
		} );
	} );
} );
