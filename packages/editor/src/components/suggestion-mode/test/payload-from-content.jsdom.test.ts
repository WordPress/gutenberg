import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
	RichTextData,
	registerFormatType,
	unregisterFormatType,
} from '@wordpress/rich-text';
import { payloadFromContent } from '../payload-from-content';
import {
	registerSuggestionFormat,
	rejectInlineFormat,
	unregisterSuggestionFormats,
} from '../../inline-suggestions';

vi.hoisted( () => {
	globalThis.wpVitest.mockMatchMedia();
} );

const IMAGE = 'test/payload-inline-image';

const formatMark = ( inner: string ) =>
	`<mark data-suggestion-id="9" data-suggestion-type="format" data-author="2" class="wp-suggestion-format">${ inner }</mark>`;

function rejectFromContent( html: string ): string {
	const content = RichTextData.fromHTMLString( html );
	const payload = payloadFromContent(
		{
			getBlockAttributes: () => ( { content } ),
			getBlockName: () => 'test/block',
			getClientIdsWithDescendants: () => [ 'a' ],
		},
		9,
		'a'
	);
	const [ operation ] = payload!.operations;
	expect( operation.suggestionType ).toBe( 'format' );
	return rejectInlineFormat(
		content,
		9,
		operation.beforeHTML
	).toHTMLString();
}

describe( 'payloadFromContent, rejecting a formatting change', () => {
	beforeAll( () => {
		registerSuggestionFormat();
		registerFormatType( IMAGE, {
			title: 'Inline image',
			tagName: 'img',
			className: null,
			object: true,
			attributes: { src: 'src' },
			edit: () => null,
		} as any );
	} );

	afterAll( () => {
		unregisterSuggestionFormats();
		unregisterFormatType( IMAGE );
	} );

	it.each( [
		[
			'plain text',
			`a ${ formatMark( '<a href="https://e.example">x &lt; y</a>' ) } b`,
			'a x &lt; y b',
		],
		[
			'an inline image, which stays',
			`a ${ formatMark(
				'<a href="https://e.example">x<img src="i.png">y</a>'
			) } b`,
			'a x<img src="i.png">y b',
		],
		[
			'a line break',
			`a ${ formatMark( '<a href="https://e.example">x<br>y</a>' ) } b`,
			'a x<br>y b',
		],
		[
			'repeated spaces',
			`a${ formatMark( '<a href="https://e.example"> x  y </a>' ) }b`,
			'a x  y b',
		],
		[
			'a run split by other text',
			`${ formatMark( '<a href="https://e.example">x</a>' ) } mid ${ formatMark(
				'<a href="https://e.example">y</a>'
			) }`,
			'x mid y',
		],
	] )( 'drops a link around %s', ( name, html, expected ) => {
		expect( rejectFromContent( html ) ).toBe( expected );
	} );
} );
