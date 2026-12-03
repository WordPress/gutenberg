import { describe, expect, it } from 'vitest';
import filterMessage from '../filter-message';

describe( 'filterMessage', () => {
	describe( 'when a clean message is passed in', () => {
		it( 'should return the message unfiltered', () => {
			const actual = filterMessage( 'clean message.' );
			expect( actual ).toBe( 'clean message.' );
		} );
	} );

	describe( 'when a message is passed in twice in a row', () => {
		it( 'should add a space to the message to make sure it is announced again', () => {
			filterMessage( 'repeated message.' );
			const actual = filterMessage( 'repeated message.' );
			expect( actual ).toBe( 'repeated message.\u00A0' );
		} );
	} );

	describe( 'when a message contains html tags', () => {
		it( 'should strip the html tags and replace them with spaces', () => {
			const actual = filterMessage( '<p>html paragraph</p>' );
			expect( actual ).toBe( ' html paragraph ' );
		} );

		it( 'should strip tags with attributes, self-closing tags, and comments', () => {
			const actual = filterMessage(
				'<a href="/x" class="link">Link</a><br/>text<!-- note -->'
			);
			expect( actual ).toBe( ' Link  text ' );
		} );
	} );

	describe( 'when a message contains text that only looks like a tag', () => {
		it( 'should keep text in angle brackets that is not an HTML element', () => {
			const actual = filterMessage( 'Added report <draft>.pdf' );
			expect( actual ).toBe( 'Added report <draft>.pdf' );
		} );

		it( 'should keep a comparison between angle brackets', () => {
			const actual = filterMessage( '1 < 2 and 3 > 2' );
			expect( actual ).toBe( '1 < 2 and 3 > 2' );
		} );

		it( 'should strip HTML tags and keep other bracketed text in the same message', () => {
			const actual = filterMessage(
				'<strong>report <draft>.pdf</strong>'
			);
			expect( actual ).toBe( ' report <draft>.pdf ' );
		} );
	} );
} );
