import { describe, expect, it } from 'vitest';
import { normalizeSourceNewlines } from '../normalize-source-newlines';

describe( 'normalizeSourceNewlines', () => {
	it( 'drops the newlines that follow a line break', () => {
		expect( normalizeSourceNewlines( 'a<br />\r\n\t b<br>\n\nc' ) ).toBe(
			'a<br />b<br>c'
		);
	} );

	it( 'turns any other newline into a single space', () => {
		expect( normalizeSourceNewlines( 'a \n  b\nc' ) ).toBe( 'a b c' );
	} );

	it( 'keeps newlines inside attribute values', () => {
		const link = '<a href="https://example.com/a>\nb" title=\'c\nd\'>';

		expect( normalizeSourceNewlines( `${ link }e\nf</a>` ) ).toBe(
			`${ link }e f</a>`
		);
	} );

	it( 'treats a newline after a closing tag as a space', () => {
		expect(
			normalizeSourceNewlines( '<em>a</em>\nb<br><bdi>c</bdi>' )
		).toBe( '<em>a</em> b<br><bdi>c</bdi>' );
	} );

	it( 'returns the same content when it has no source newlines', () => {
		const content = { toString: () => 'a<br>b' };

		expect( normalizeSourceNewlines( content ) ).toBe( content );
	} );

	it.each( [ undefined, null ] )( 'returns %s as it is', ( content ) => {
		expect( normalizeSourceNewlines( content ) ).toBe( content );
	} );
} );
