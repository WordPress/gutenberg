import { describe, expect, it, vi } from 'vitest';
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

		it( 'should strip a comment that contains angle brackets', () => {
			const actual = filterMessage( 'One<!-- <draft> -->two' );
			expect( actual ).toBe( 'One two' );
		} );

		it( 'should strip custom element tags with any valid name', () => {
			const actual = filterMessage(
				'<wp-notice.v2>Saved</wp-notice.v2>'
			);
			expect( actual ).toBe( ' Saved ' );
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

		it( 'should keep a name that a no-break space joins to an HTML element name', () => {
			const actual = filterMessage( 'Added report <b\u00A0draft>.pdf' );
			expect( actual ).toBe( 'Added report <b\u00A0draft>.pdf' );
		} );

		it( 'should keep text that starts with an exclamation mark but is not a comment', () => {
			const actual = filterMessage( 'Added <!draft>.txt' );
			expect( actual ).toBe( 'Added <!draft>.txt' );
		} );
	} );

	describe( 'when a message contains a registered custom element name', () => {
		it( 'should strip the tags without creating the element', () => {
			const constructor = vi.fn();
			customElements.define(
				'filter-message-widget',
				class extends HTMLElement {
					constructor() {
						super();
						constructor();
					}
				}
			);

			const actual = filterMessage(
				'<filter-message-widget>ok</filter-message-widget>'
			);

			expect( actual ).toBe( ' ok ' );
			expect( constructor ).not.toHaveBeenCalled();
		} );
	} );
} );
