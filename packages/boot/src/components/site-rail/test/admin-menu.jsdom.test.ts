import { afterEach, describe, expect, it } from 'vitest';
import { readAdminMenu, splitEntries } from '../admin-menu';
import type { AdminMenuEntry } from '../admin-menu';

function printMenu( content: string ) {
	const element = document.createElement( 'script' );
	element.type = 'application/json';
	element.id = 'wp-admin-menu-data';
	element.textContent = content;
	document.body.append( element );
}

const item = ( label: string ): AdminMenuEntry => ( {
	type: 'item',
	label,
	url: `/wp-admin/${ label.toLowerCase() }.php`,
	icon: '',
	children: [],
} );
const separator: AdminMenuEntry = { type: 'separator' };

afterEach( () => {
	document.getElementById( 'wp-admin-menu-data' )?.remove();
} );

describe( 'readAdminMenu', () => {
	it( 'returns nothing when the page prints no menu', () => {
		expect( readAdminMenu() ).toEqual( [] );
	} );

	it.each( [
		[ 'is not JSON', '<not json>' ],
		[ 'is not a list', '{"type":"item"}' ],
		[ 'is empty', '' ],
	] )( 'returns nothing when the menu %s', ( _, content ) => {
		printMenu( content );
		expect( readAdminMenu() ).toEqual( [] );
	} );

	it( 'reads items, their icon and their screens, and separators', () => {
		printMenu(
			JSON.stringify( [
				{
					type: 'item',
					label: 'Posts',
					icon: 'dashicons-admin-post',
					url: '/wp-admin/edit.php',
					children: [
						{ label: 'All Posts', url: '/wp-admin/edit.php' },
					],
				},
				{ type: 'separator' },
			] )
		);
		expect( readAdminMenu() ).toEqual( [
			{
				type: 'item',
				label: 'Posts',
				icon: 'dashicons-admin-post',
				url: '/wp-admin/edit.php',
				children: [ { label: 'All Posts', url: '/wp-admin/edit.php' } ],
			},
			{ type: 'separator' },
		] );
	} );

	it( 'leaves out what is not the expected shape', () => {
		printMenu(
			JSON.stringify( [
				null,
				'Posts',
				{ type: 'item', label: '', url: '/wp-admin/a.php' },
				{ type: 'item', label: 'No link' },
				{ type: 'other', label: 'Other', url: '/wp-admin/b.php' },
				{
					type: 'item',
					label: 'Media',
					url: '/wp-admin/upload.php',
					icon: { src: 'x' },
					children: [ null, { label: 'Library' }, 'Add' ],
				},
			] )
		);
		expect( readAdminMenu() ).toEqual( [
			{
				type: 'item',
				label: 'Media',
				url: '/wp-admin/upload.php',
				icon: '',
				children: [],
			},
		] );
	} );
} );

describe( 'splitEntries', () => {
	it( 'handles an empty menu', () => {
		expect( splitEntries( [] ) ).toEqual( { visible: [], rest: [] } );
	} );

	it( 'shows every section when there are four or fewer', () => {
		const entries = [ item( 'A' ), separator, item( 'B' ), item( 'C' ) ];
		const { visible, rest } = splitEntries( entries );
		expect( visible.map( ( { label } ) => label ) ).toEqual( [
			'A',
			'B',
			'C',
		] );
		expect( rest ).toEqual( [] );
	} );

	it( 'shows the first four sections and leaves the rest for More', () => {
		const entries = [
			item( 'A' ),
			separator,
			item( 'B' ),
			item( 'C' ),
			item( 'D' ),
			item( 'E' ),
			separator,
			item( 'F' ),
		];
		const { visible, rest } = splitEntries( entries );
		expect( visible.map( ( { label } ) => label ) ).toEqual( [
			'A',
			'B',
			'C',
			'D',
		] );
		expect( rest ).toEqual( [ item( 'E' ), separator, item( 'F' ) ] );
	} );

	it( 'never starts the rest with a separator', () => {
		const entries = [
			item( 'A' ),
			item( 'B' ),
			item( 'C' ),
			item( 'D' ),
			separator,
			separator,
			item( 'E' ),
		];
		expect( splitEntries( entries ).rest ).toEqual( [ item( 'E' ) ] );
	} );
} );
