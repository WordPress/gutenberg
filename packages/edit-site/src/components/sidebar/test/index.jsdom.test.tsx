import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { useContext } from '@wordpress/element';
import { SidebarContent, SidebarNavigationContext } from '../';
import type { SidebarNavigation } from '../types';

describe( 'SidebarNavigationContext', () => {
	it( 'provides safe default get and navigate methods outside SidebarNavigationProvider', () => {
		let contextValue: SidebarNavigation | undefined;

		function ContextConsumer() {
			contextValue = useContext( SidebarNavigationContext );
			return null;
		}

		renderToStaticMarkup(
			<SidebarContent routeKey="root">
				<ContextConsumer />
			</SidebarContent>
		);

		expect( contextValue ).toBeDefined();
		expect( contextValue!.get() ).toEqual( {
			direction: null,
			focusSelector: null,
		} );
		expect( () =>
			contextValue!.navigate( 'forward', '.item' )
		).not.toThrow();
		expect( contextValue!.get() ).toEqual( {
			direction: null,
			focusSelector: null,
		} );
	} );
} );
