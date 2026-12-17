import { describe, expect, it } from 'vitest';
import { getEditLabel } from '../get-edit-label';

describe( 'getEditLabel', () => {
	it( 'names a header and a footer', () => {
		expect( getEditLabel( 'header' ) ).toBe( 'Edit header' );
		expect( getEditLabel( 'footer' ) ).toBe( 'Edit footer' );
	} );

	it( 'falls back to the template part for any other area', () => {
		expect( getEditLabel( 'uncategorized' ) ).toBe( 'Edit template part' );
		expect( getEditLabel( 'navigation-overlay' ) ).toBe(
			'Edit template part'
		);
		expect( getEditLabel() ).toBe( 'Edit template part' );
	} );
} );
