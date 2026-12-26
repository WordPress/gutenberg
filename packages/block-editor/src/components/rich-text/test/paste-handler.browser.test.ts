import { describe, expect, it, vi } from 'vitest';
import { createRegistry } from '@wordpress/data';
import { create, toHTMLString } from '@wordpress/rich-text';
import { createPasteListener } from '../event-listeners/paste-handler';
import type { RichTextEventListenerProps } from '../types';

function paste( text: string, html: string, pastePlainText = false ) {
	const field = document.createElement( 'pre' );
	const onChange = vi.fn();
	const value = { ...create(), start: 0, end: 0 };
	const current: RichTextEventListenerProps = {
		tagName: 'pre',
		preserveWhiteSpace: true,
		pastePlainText,
		value,
		registry: createRegistry(),
		getValue: () => value,
		selectionChange: vi.fn(),
		keyboardShortcuts: new Set(),
		inputEvents: new Set(),
		formatTypes: [],
		onChange,
	};
	field.addEventListener(
		'paste',
		createPasteListener( { current }, field )
	);

	const clipboardData = new DataTransfer();
	clipboardData.setData( 'text/plain', text );
	clipboardData.setData( 'text/html', html );
	field.dispatchEvent( new ClipboardEvent( 'paste', { clipboardData } ) );

	expect( console ).toHaveLogged();
	expect( onChange ).toHaveBeenCalledOnce();
	return toHTMLString( {
		value: onChange.mock.calls[ 0 ][ 0 ],
		preserveWhiteSpace: true,
	} );
}

describe( 'pasting into a preformatted rich text field', () => {
	it( 'keeps emphasis, indentation, and blank lines', () => {
		const text = 'First\n  second\n\nlast';
		const html = '<pre><em>First</em>\n  second\n\n<b>last</b></pre>';
		expect( paste( text, html ) ).toBe(
			'<em>First</em>\n  second\n\n<strong>last</strong>'
		);
	} );

	it( 'keeps the plain text layout when pasting paragraphs', () => {
		expect(
			paste( 'One\n\nTwo', '<p><b>One</b></p><p><i>Two</i></p>' )
		).toBe( '<strong>One</strong>\n\n<em>Two</em>' );
	} );

	it( 'ignores formatting when the clipboard texts disagree', () => {
		expect( paste( 'One', '<em>Two</em>' ) ).toBe( 'One' );
	} );

	it( 'retains emphasis across repeated spaces', () => {
		expect( paste( 'A   verse', '<i>A verse</i>' ) ).toBe(
			'<em>A   verse</em>'
		);
	} );

	it( 'keeps literal plain text when HTML is missing', () => {
		expect( paste( '**One**\n\n  Two', '' ) ).toBe( '**One**\n\n  Two' );
	} );

	it( 'respects plain text paste', () => {
		expect( paste( 'One', '<em>One</em>', true ) ).toBe( 'One' );
	} );
} );
