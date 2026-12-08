import { describe, expect, it } from 'vitest';
import { findClosestMenuItem, splitMenuPath } from '../path-matching';
import type { MenuItem } from '../../../store/types';

describe( 'splitMenuPath', () => {
	it( 'returns a path without a query string unchanged', () => {
		expect( splitMenuPath( '/styles' ) ).toEqual( {
			pathname: '/styles',
		} );
	} );

	it( 'splits the query string into query args', () => {
		expect(
			splitMenuPath( '/styles?preview=stylebook&section=%2Fcolors' )
		).toEqual( {
			pathname: '/styles',
			search: { preview: 'stylebook', section: '/colors' },
		} );
	} );
} );

describe( 'findClosestMenuItem', () => {
	const menuItems: MenuItem[] = [
		{ id: 'home', label: 'Home', to: '/' },
		{ id: 'styles', label: 'Styles', to: '/styles?preview=stylebook' },
		{ id: 'pages', label: 'Pages', to: '/types/page' },
	];

	it( 'matches an item whose path has a query string on its pathname', () => {
		expect( findClosestMenuItem( '/styles', menuItems )?.id ).toBe(
			'styles'
		);
	} );

	it( 'matches an item whose path has a query string as a parent path', () => {
		expect( findClosestMenuItem( '/styles/colors', menuItems )?.id ).toBe(
			'styles'
		);
	} );

	it( 'still matches items without a query string', () => {
		expect( findClosestMenuItem( '/types/page/edit', menuItems )?.id ).toBe(
			'pages'
		);
	} );
} );
