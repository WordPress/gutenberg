import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import ReadOnlyMenuOutline, { getMenuOutline } from '../read-only-menu-outline';

const navigationLinks = `<li class="wp-block-navigation-item wp-block-navigation-link"><a class="wp-block-navigation-item__content" href="/"><span class="wp-block-navigation-item__label">Home</span><span class="wp-block-navigation-item__description">The front page</span></a></li>
<li class="wp-block-navigation-item has-child wp-block-navigation-submenu"><a class="wp-block-navigation-item__content" href="/about"><span class="wp-block-navigation-item__label">About</span></a><button aria-label="About submenu" class="wp-block-navigation__submenu-icon wp-block-navigation-submenu__toggle" aria-expanded="false"><svg></svg></button><ul class="wp-block-navigation__submenu-container"><li class="wp-block-navigation-item wp-block-navigation-link"><a class="wp-block-navigation-item__content" href="/team"><span class="wp-block-navigation-item__label">Team</span></a></li></ul></li>`;

const pageList = `<ul class="wp-block-page-list"><li class="wp-block-pages-list__item has-child"><a class="wp-block-pages-list__item__link" href="/services">Services</a><ul class="wp-block-navigation__submenu-container"><li class="wp-block-pages-list__item"><a class="wp-block-pages-list__item__link" href="/design">Design</a></li></ul></li></ul>`;

describe( 'getMenuOutline', () => {
	it( 'returns the items of the menu, with submenu items nested', () => {
		expect( getMenuOutline( navigationLinks ) ).toEqual( [
			{ label: 'Home', url: '/', children: [] },
			{
				label: 'About',
				url: '/about',
				children: [ { label: 'Team', url: '/team', children: [] } ],
			},
		] );
	} );

	it( 'returns the pages of a Page List', () => {
		expect( getMenuOutline( pageList ) ).toEqual( [
			{
				label: 'Services',
				url: '/services',
				children: [ { label: 'Design', url: '/design', children: [] } ],
			},
		] );
	} );

	it( 'uses the text of a submenu that opens on click', () => {
		const html = `<li class="wp-block-navigation-item has-child wp-block-navigation-submenu"><button class="wp-block-navigation-item__content wp-block-navigation-submenu__toggle" aria-expanded="false"><span class="wp-block-navigation-item__label">More</span></button><ul class="wp-block-navigation__submenu-container"><li class="wp-block-navigation-item"><a class="wp-block-navigation-item__content" href="/contact"><span class="wp-block-navigation-item__label">Contact</span></a></li></ul></li>`;

		expect( getMenuOutline( html ) ).toEqual( [
			{
				label: 'More',
				children: [
					{ label: 'Contact', url: '/contact', children: [] },
				],
			},
		] );
	} );

	it( 'includes blocks that are not list items', () => {
		const html = `<p class="wp-block-site-title"><a href="/">My Site</a></p><form role="search" class="wp-block-search"><label for="s">Search</label><input id="s" type="search" /><button type="submit">Search</button></form>`;

		expect( getMenuOutline( html ) ).toEqual( [
			{ label: 'My Site', url: '/', children: [] },
			{ label: 'Search', children: [] },
		] );
	} );

	it( 'leaves out blocks without text', () => {
		const html = `<div class="wp-block-spacer"></div><div class="wp-block-site-logo"><a href="/"><img src="logo.png" alt="" /></a></div>`;

		expect( getMenuOutline( html ) ).toEqual( [] );
	} );

	it( 'returns no items for an empty menu', () => {
		expect( getMenuOutline( '' ) ).toEqual( [] );
	} );
} );

describe( 'ReadOnlyMenuOutline', () => {
	it( 'lists the menu items, with submenu items nested', () => {
		render(
			<ReadOnlyMenuOutline content={ navigationLinks } menuTitle="Main" />
		);

		const list = screen.getByRole( 'list', {
			name: 'Structure for Navigation Menu: Main',
		} );
		// The submenu is a list nested inside the menu's list.
		const submenu = within( list ).getByRole( 'list' );
		expect( within( list ).getByText( 'About' ) ).toBeVisible();
		expect( within( submenu ).getByText( 'Team' ) ).toBeVisible();
		expect(
			within( submenu ).queryByText( 'Home' )
		).not.toBeInTheDocument();
		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
	} );

	it( 'shows where each menu item links to', () => {
		render(
			<ReadOnlyMenuOutline content={ navigationLinks } menuTitle="Main" />
		);

		expect( screen.getByText( '/about' ) ).toBeVisible();
		expect( screen.getByText( '/team' ) ).toBeVisible();
	} );

	it( 'renders nothing for an empty menu', () => {
		const { container } = render( <ReadOnlyMenuOutline content="" /> );

		expect( container ).toBeEmptyDOMElement();
	} );
} );
