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
			expect( actual ).toBe( 'repeated message. ' );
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

		it( 'should strip a comment that contains angle brackets', () => {
			const actual = filterMessage( 'One<!-- <draft> -->two' );
			expect( actual ).toBe( 'One two' );
		} );

		it( 'should strip a doctype', () => {
			const actual = filterMessage( '<!DOCTYPE html>Saved' );
			expect( actual ).toBe( ' Saved' );
		} );

		it( 'should strip void elements that are not self-closing', () => {
			const actual = filterMessage(
				'Line one<br>Line two<img src="x.png" alt="">'
			);
			expect( actual ).toBe( 'Line one Line two ' );
		} );

		it( 'should strip nested tags with the same name', () => {
			const actual = filterMessage( '<div><div>nested</div></div>' );
			expect( actual ).toBe( '  nested  ' );
		} );

		it( 'should strip paired tags whatever their case', () => {
			const actual = filterMessage( '<STRONG>Saved</strong>' );
			expect( actual ).toBe( ' Saved ' );
		} );

		it( 'should strip paired tags that are not HTML elements', () => {
			const actual = filterMessage(
				'<svg viewBox="0 0 1 1"><path d="M0 0"/></svg><wp-notice.v2>Saved</wp-notice.v2>'
			);
			expect( actual ).toBe( '    Saved ' );
		} );
	} );

	describe( 'when a message contains text that only looks like a tag', () => {
		it( 'should keep text in angle brackets that has no closing tag', () => {
			const actual = filterMessage( 'Added report <draft>.pdf' );
			expect( actual ).toBe( 'Added report <draft>.pdf' );
		} );

		it( 'should keep an HTML element name that has no closing tag', () => {
			const actual = filterMessage( 'Added notes <b>.txt' );
			expect( actual ).toBe( 'Added notes <b>.txt' );
		} );

		it( 'should keep HTML elements that the message names', () => {
			const actual = filterMessage(
				'Uses the <search> element if the theme opts in, otherwise a <form role="search">.'
			);
			expect( actual ).toBe(
				'Uses the <search> element if the theme opts in, otherwise a <form role="search">.'
			);
		} );

		it( 'should keep a closing tag that has no opening tag', () => {
			const actual = filterMessage( 'Removed the stray </div>' );
			expect( actual ).toBe( 'Removed the stray </div>' );
		} );

		it( 'should keep a comparison between angle brackets', () => {
			const actual = filterMessage( '1 < 2 and 3 > 2' );
			expect( actual ).toBe( '1 < 2 and 3 > 2' );
		} );

		it( 'should strip paired tags and keep other bracketed text in the same message', () => {
			const actual = filterMessage(
				'<strong>report <draft>.pdf</strong>'
			);
			expect( actual ).toBe( ' report <draft>.pdf ' );
		} );

		it( 'should keep a name that a no-break space joins to a void element name', () => {
			const actual = filterMessage( 'Added report <br draft>.pdf' );
			expect( actual ).toBe( 'Added report <br draft>.pdf' );
		} );

		it( 'should keep text that starts with an exclamation mark but is not a comment', () => {
			const actual = filterMessage( 'Added <!draft>.txt' );
			expect( actual ).toBe( 'Added <!draft>.txt' );
		} );
	} );
} );
