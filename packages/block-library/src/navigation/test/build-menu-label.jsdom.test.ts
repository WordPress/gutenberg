import { describe, expect, it } from 'vitest';
import buildMenuLabel from '../build-menu-label';

describe( 'buildMenuLabel', () => {
	it( 'returns a placeholder with the position when the menu has no title', () => {
		expect( buildMenuLabel( '', 3, 'publish' ) ).toBe( '(no title 3)' );
		expect( buildMenuLabel( undefined, 1, 'draft' ) ).toBe(
			'(no title 1)'
		);
	} );

	it( 'returns the decoded title of a published menu', () => {
		expect( buildMenuLabel( 'Main &amp; footer', 1, 'publish' ) ).toBe(
			'Main & footer'
		);
	} );

	it( 'appends the status of an unpublished menu', () => {
		expect( buildMenuLabel( 'Main &amp; footer', 1, 'draft' ) ).toBe(
			'Main & footer (draft)'
		);
	} );
} );
