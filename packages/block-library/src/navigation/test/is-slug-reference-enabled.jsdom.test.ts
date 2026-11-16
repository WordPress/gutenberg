import { afterEach, describe, expect, it } from 'vitest';
import isSlugReferenceEnabled from '../is-slug-reference-enabled';

type TestWindow = Window & { __experimentalNavigationMenuSlugs?: boolean };

describe( 'isSlugReferenceEnabled', () => {
	afterEach( () => {
		delete ( window as TestWindow ).__experimentalNavigationMenuSlugs;
	} );

	it( 'is off when the experiment has set no global', () => {
		expect( isSlugReferenceEnabled() ).toBe( false );
	} );

	it( 'is on when the experiment has set the global', () => {
		( window as TestWindow ).__experimentalNavigationMenuSlugs = true;

		expect( isSlugReferenceEnabled() ).toBe( true );
	} );

	it( 'reports a boolean rather than the value of the global', () => {
		( window as TestWindow ).__experimentalNavigationMenuSlugs = undefined;

		expect( isSlugReferenceEnabled() ).toBe( false );
	} );
} );
