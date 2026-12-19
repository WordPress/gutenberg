import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { createElement, createRoot, flushSync } from '@wordpress/element';
import SingleNavigationMenu from '../single-navigation-menu';
import type { NavigationMenuRecord } from '../types';

// The screen's own parts, which need the site editor around them.
vi.mock( import( '../../sidebar-navigation-screen-navigation-menus' ), () => ( {
	SidebarNavigationScreenWrapper: ( {
		footer,
		children,
	}: {
		footer?: ReactNode;
		children?: ReactNode;
	} ) =>
		createElement(
			'div',
			null,
			children,
			footer ? createElement( 'footer', null, footer ) : null
		),
} ) );
vi.mock( import( '../more-menu' ), () => ( { default: vi.fn() } ) );
vi.mock( import( '../navigation-menu-editor' ), () => ( {
	default: vi.fn(),
} ) );
vi.mock( import( '@wordpress/block-library' ), () => ( { privateApis: {} } ) );
vi.mock( import( '../../../lock-unlock' ), () => ( {
	unlock: vi.fn().mockReturnValue( {
		AutoAddPagesControl: () =>
			createElement( 'span', null, 'Auto add new pages' ),
	} ),
} ) );

const roots: ReturnType< typeof createRoot >[] = [];

function renderScreen( navigationMenu: Record< string, unknown > ) {
	const container = document.createElement( 'div' );
	document.body.append( container );
	const root = createRoot( container );
	roots.push( root );
	flushSync( () =>
		root.render(
			createElement( SingleNavigationMenu, {
				navigationMenu:
					navigationMenu as unknown as NavigationMenuRecord,
				backPath: '/navigation',
				handleDelete: vi.fn(),
				handleDuplicate: vi.fn(),
				handleSave: vi.fn(),
			} )
		)
	);
}

describe( 'SingleNavigationMenu', () => {
	beforeEach( () => {
		// Renders are flushed directly, without act().
		(
			globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
		 ).IS_REACT_ACT_ENVIRONMENT = false;
	} );

	afterEach( () => {
		roots.splice( 0 ).forEach( ( root ) => root.unmount() );
		document.body.replaceChildren();
	} );

	it( 'shows the setting in the footer when the menu has it', () => {
		renderScreen( {
			id: 1,
			title: { rendered: 'Menu' },
			meta: { wp_navigation_auto_add_pages: false },
		} );

		expect( document.querySelector( 'footer' ) ).not.toBeNull();
	} );

	it( 'leaves out the footer when the server has no such setting', () => {
		// As in a WordPress release without the server side of the setting.
		renderScreen( { id: 1, title: { rendered: 'Menu' } } );
		renderScreen( {
			id: 2,
			title: { rendered: 'Menu' },
			meta: { footnotes: '' },
		} );

		expect( document.querySelector( 'footer' ) ).toBeNull();
	} );
} );
