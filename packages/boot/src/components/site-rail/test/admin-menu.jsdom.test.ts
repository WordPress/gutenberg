import { afterEach, describe, expect, it } from 'vitest';
import { isAdminUrl, readAdminMenu, readWordPressLinks } from '../admin-menu';

function printMenu( content: string ) {
	const element = document.createElement( 'script' );
	element.type = 'application/json';
	element.id = 'wp-admin-menu-data';
	element.textContent = content;
	document.body.append( element );
}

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

	it( 'reads the sections with their screens, without the separators', () => {
		printMenu(
			JSON.stringify( [
				{
					type: 'item',
					label: 'Posts',
					url: '/wp-admin/edit.php',
					icon: 'dashicons-admin-post',
					children: [
						{ label: 'All Posts', url: '/wp-admin/edit.php' },
						{ label: 'Add Post', url: '/wp-admin/post-new.php' },
					],
				},
				{ type: 'separator' },
			] )
		);
		expect( readAdminMenu() ).toEqual( [
			{
				label: 'Posts',
				url: '/wp-admin/edit.php',
				icon: 'dashicons-admin-post',
				children: [
					{ label: 'All Posts', url: '/wp-admin/edit.php' },
					{ label: 'Add Post', url: '/wp-admin/post-new.php' },
				],
			},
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
					icon: 5,
					children: [ null, { label: 'Library' }, 'Add' ],
				},
			] )
		);
		expect( readAdminMenu() ).toEqual( [
			{ label: 'Media', url: '/wp-admin/upload.php', children: [] },
		] );
	} );
} );

describe( 'isAdminUrl', () => {
	const { href } = window.location;

	afterEach( () => {
		window.history.replaceState( null, '', href );
	} );

	it( 'tells the screens of wp-admin from everywhere else', () => {
		window.history.replaceState(
			null,
			'',
			'/blog/wp-admin/admin.php?page=site-editor-v2&p=/wp-admin/'
		);
		const { origin } = window.location;
		expect( isAdminUrl( 'edit.php' ) ).toBe( true );
		expect( isAdminUrl( `${ origin }/blog/wp-admin/about.php` ) ).toBe(
			true
		);
		expect( isAdminUrl( `${ origin }/blog/` ) ).toBe( false );
		expect( isAdminUrl( 'https://wordpress.org/wp-admin/' ) ).toBe( false );
	} );
} );

describe( 'readWordPressLinks', () => {
	function printAdminBar( html: string ) {
		const element = document.createElement( 'div' );
		element.id = 'wpadminbar';
		element.innerHTML = html;
		document.body.append( element );
	}

	afterEach( () => {
		document.getElementById( 'wpadminbar' )?.remove();
	} );

	it( 'returns nothing when the page has no admin bar', () => {
		expect( readWordPressLinks() ).toEqual( [] );
	} );

	it( 'reads the links under the logo, one list per group', () => {
		printAdminBar( `
			<ul id="wp-admin-bar-wp-logo-default">
				<li><a href="https://example.org/wp-admin/about.php"> About WordPress </a></li>
			</ul>
			<ul id="wp-admin-bar-wp-logo-external">
				<li><a href="https://wordpress.org/">WordPress.org</a></li>
				<li><a href="https://wordpress.org/documentation/">Documentation</a></li>
			</ul>
		` );
		expect( readWordPressLinks() ).toEqual( [
			[
				{
					label: 'About WordPress',
					url: 'https://example.org/wp-admin/about.php',
				},
			],
			[
				{ label: 'WordPress.org', url: 'https://wordpress.org/' },
				{
					label: 'Documentation',
					url: 'https://wordpress.org/documentation/',
				},
			],
		] );
	} );

	it( 'leaves out links without a name, and groups without links', () => {
		printAdminBar( `
			<ul id="wp-admin-bar-wp-logo-default">
				<li><a href="https://example.org/wp-admin/about.php"></a></li>
				<li><span>Not a link</span></li>
			</ul>
			<ul id="wp-admin-bar-wp-logo-external">
				<li><a href="https://wordpress.org/support/">Support</a></li>
			</ul>
		` );
		expect( readWordPressLinks() ).toEqual( [
			[ { label: 'Support', url: 'https://wordpress.org/support/' } ],
		] );
	} );
} );
