import { beforeEach, describe, expect, it, vi } from 'vitest';
import apiFetch from '@wordpress/api-fetch';
import getUniqueNavigationMenuSlug from '../get-unique-navigation-menu-slug';

vi.mock( import( '@wordpress/api-fetch' ) );

function respondWithTakenSlugs( slugs: string[] ) {
	vi.mocked( apiFetch ).mockResolvedValue(
		slugs.map( ( slug ) => ( { slug } ) )
	);
}

describe( 'getUniqueNavigationMenuSlug', () => {
	beforeEach( () => {
		vi.mocked( apiFetch ).mockReset();
	} );

	it( 'uses the slug of the title when no menu holds it', async () => {
		respondWithTakenSlugs( [] );

		await expect(
			getUniqueNavigationMenuSlug( 'Header menu' )
		).resolves.toBe( 'header-menu' );
	} );

	it( 'suffixes the slug when a menu, published or draft, holds it', async () => {
		respondWithTakenSlugs( [ 'header-menu', 'header-menu-2' ] );

		await expect(
			getUniqueNavigationMenuSlug( 'Header menu' )
		).resolves.toBe( 'header-menu-3' );

		const { path } = vi.mocked( apiFetch ).mock.calls[ 0 ][ 0 ];
		expect( path ).toContain( 'status%5B0%5D=publish' );
		expect( path ).toContain( 'status%5B1%5D=draft' );
	} );

	it( 'compares against slugs WordPress stored percent encoded', async () => {
		respondWithTakenSlugs( [ '%e4%bd%a0%e5%a5%bd' ] );

		await expect( getUniqueNavigationMenuSlug( '你好' ) ).resolves.toBe(
			'你好-2'
		);
	} );

	it( 'falls back to a generic slug for a title with none', async () => {
		respondWithTakenSlugs( [] );

		await expect( getUniqueNavigationMenuSlug( '' ) ).resolves.toBe(
			'navigation'
		);
	} );

	it( 'gives up when every candidate is taken', async () => {
		respondWithTakenSlugs( [
			'menu',
			...Array.from( { length: 9 }, ( _, i ) => `menu-${ i + 2 }` ),
		] );

		await expect(
			getUniqueNavigationMenuSlug( 'Menu' )
		).resolves.toBeUndefined();
	} );

	it( 'gives up when the menus cannot be queried', async () => {
		vi.mocked( apiFetch ).mockRejectedValue( new Error( 'Offline' ) );

		await expect(
			getUniqueNavigationMenuSlug( 'Menu' )
		).resolves.toBeUndefined();
	} );
} );
