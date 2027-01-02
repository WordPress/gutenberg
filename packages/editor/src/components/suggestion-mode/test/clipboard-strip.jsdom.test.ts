import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
	RichTextData,
	create,
	registerFormatType,
	unregisterFormatType,
	store as richTextStore,
} from '@wordpress/rich-text';
import { select } from '@wordpress/data';
import {
	stripSuggestionDataFromBlock,
	stripSuggestionDataFromBlocks,
} from '../clipboard-strip';
import {
	registerSuggestionFormat,
	unregisterSuggestionFormats,
} from '../../inline-suggestions/format';

const getFormatType = ( name: string ) =>
	( select( richTextStore as any ) as any ).getFormatType( name );

const marker = ( id: number | string, type: string, text: string ) =>
	`<mark class="wp-suggestion-${ type }" data-suggestion-id="${ id }" data-suggestion-type="${ type }" data-author="1">${ text }</mark>`;

// The shape of the inline note format, registered by `collab-sidebar`.
const NOTE_FORMAT_NAME = 'core/note';

beforeAll( () => {
	registerSuggestionFormat();
	if ( ! getFormatType( NOTE_FORMAT_NAME ) ) {
		registerFormatType( NOTE_FORMAT_NAME, {
			title: 'Note',
			tagName: 'mark',
			className: 'wp-note',
			attributes: { id: 'data-id' },
			edit: () => null,
		} as any );
	}
} );

afterAll( () => {
	unregisterSuggestionFormats();
	for ( const name of [ NOTE_FORMAT_NAME ] ) {
		if ( getFormatType( name ) ) {
			unregisterFormatType( name );
		}
	}
} );

describe( 'stripSuggestionDataFromBlock', () => {
	it( 'unwraps inline suggestion markers, keeping the text of every kind', () => {
		const block = {
			name: 'core/paragraph',
			attributes: {
				content: `keep ${ marker( 7, 'del', 'doomed' ) } and ${ marker(
					8,
					'add',
					'COPIED'
				) } and ${ marker( 9, 'format', 'styled' ) }`,
			},
			innerBlocks: [],
		};

		const result = stripSuggestionDataFromBlock( block );

		expect( result.attributes.content ).toBe(
			'keep doomed and COPIED and styled'
		);
		expect( result.attributes.content ).not.toContain( 'wp-suggestion' );
	} );

	it( 'unwraps inline note markers along with their metadata link', () => {
		const block = {
			name: 'core/paragraph',
			attributes: {
				content:
					'A <mark class="wp-note" data-id="192">noted</mark> phrase',
				metadata: { noteId: [ 192 ] },
			},
			innerBlocks: [],
		};

		const result = stripSuggestionDataFromBlock( block );

		expect( result.attributes.content ).toBe( 'A noted phrase' );
		expect( result.attributes.metadata ).toBeUndefined();
	} );

	it( 'drops metadata.noteId and metadata.suggestion but keeps other metadata', () => {
		const block = {
			name: 'core/paragraph',
			attributes: {
				content: 'plain',
				metadata: {
					noteId: [ 192 ],
					suggestion: { type: 'pending-insert' },
					name: 'Intro',
				},
			},
			innerBlocks: [],
		};

		const result = stripSuggestionDataFromBlock( block );

		expect( result.attributes.metadata ).toEqual( { name: 'Intro' } );
	} );

	it( 'removes the metadata object entirely when only suggestion keys were in it', () => {
		const block = {
			name: 'core/paragraph',
			attributes: {
				content: 'plain',
				metadata: { noteId: [ 192 ] },
			},
			innerBlocks: [],
		};

		expect(
			stripSuggestionDataFromBlock( block ).attributes
		).not.toHaveProperty( 'metadata' );
	} );

	it( 'strips inner blocks recursively', () => {
		const block = {
			name: 'core/group',
			attributes: {},
			innerBlocks: [
				{
					name: 'core/paragraph',
					attributes: {
						content: marker( 3, 'add', 'nested' ),
						metadata: { noteId: [ 3 ] },
					},
					innerBlocks: [],
				},
			],
		};

		const result = stripSuggestionDataFromBlock( block );

		expect( result.innerBlocks[ 0 ].attributes.content ).toBe( 'nested' );
		expect( result.innerBlocks[ 0 ].attributes ).not.toHaveProperty(
			'metadata'
		);
	} );

	it( 'unwraps markers in rich text nested inside an attribute', () => {
		// A table keeps each cell's rich text inside its `body` attribute.
		const untouchedRow = { cells: [ { content: 'plain', tag: 'td' } ] };
		const block = {
			name: 'core/table',
			attributes: {
				body: [
					{
						cells: [
							{
								content: `a ${ marker( 4, 'add', 'cell' ) }`,
								tag: 'td',
							},
							{
								content: new RichTextData(
									create( {
										html: 'A <mark class="wp-note" data-id="5">noted</mark> cell',
									} ) as any
								),
								tag: 'td',
							},
						],
					},
					untouchedRow,
				],
			},
			innerBlocks: [],
		};

		const { body } = stripSuggestionDataFromBlock( block ).attributes;

		expect( body[ 0 ].cells[ 0 ] ).toEqual( {
			content: 'a cell',
			tag: 'td',
		} );
		expect( body[ 0 ].cells[ 1 ].content ).toBeInstanceOf( RichTextData );
		expect( body[ 0 ].cells[ 1 ].content.toHTMLString() ).toBe(
			'A noted cell'
		);
		expect( body[ 1 ] ).toBe( untouchedRow );
	} );

	it( 'keeps the reference when nested values hold no suggestion state', () => {
		const block = {
			name: 'core/table',
			attributes: {
				body: [ { cells: [ { content: 'plain', tag: 'td' } ] } ],
				style: { color: { text: '#000' } },
			},
			innerBlocks: [],
		};

		expect( stripSuggestionDataFromBlock( block ) ).toBe( block );
	} );

	it( 'returns the same reference when there is no suggestion state', () => {
		const block = {
			name: 'core/paragraph',
			attributes: { content: 'nothing to strip' },
			innerBlocks: [],
		};

		expect( stripSuggestionDataFromBlock( block ) ).toBe( block );
	} );

	it( 'leaves plain values that only mention a marker class alone', () => {
		const block = {
			name: 'core/button',
			attributes: {
				url: 'https://example.test/wp-note?a=1&b=2',
				title: 'wp-suggestion-add & <b>more</b>',
			},
			innerBlocks: [],
		};
		expect( stripSuggestionDataFromBlock( block ) ).toBe( block );
	} );

	it( 'cuts only the marker tags out of a string', () => {
		const block = {
			name: 'core/html',
			attributes: {
				content: `<p title="a > b">A&nbsp;<mark class="mine">x${ marker(
					7,
					'add',
					'y'
				) }</mark> <mark data-id="3" class='wp-note'>z</mark></p>`,
			},
			innerBlocks: [],
		};
		expect( stripSuggestionDataFromBlock( block ).attributes.content ).toBe(
			'<p title="a > b">A&nbsp;<mark class="mine">xy</mark> z</p>'
		);
	} );

	it( 'unwraps markers in the raw HTML a block serializes from', () => {
		const html = `<p>Hello ${ marker( 7, 'add', 'world' ) }</p>`;
		const block = {
			name: 'core/paragraph',
			isValid: false,
			attributes: {},
			originalContent: html,
			innerContent: [ '<div>', null, `${ html }</div>` ],
			innerBlocks: [],
		};
		const stripped = stripSuggestionDataFromBlock( block );
		expect( stripped.originalContent ).toBe( '<p>Hello world</p>' );
		expect( stripped.innerContent ).toEqual( [
			'<div>',
			null,
			'<p>Hello world</p></div>',
		] );
	} );

	it( 'does not mutate the source block', () => {
		const attributes = {
			content: marker( 1, 'del', 'gone' ),
			metadata: { noteId: [ 1 ] },
		};
		const block = { name: 'core/paragraph', attributes, innerBlocks: [] };

		stripSuggestionDataFromBlock( block );

		expect( block.attributes ).toBe( attributes );
		expect( attributes.content ).toContain( 'wp-suggestion' );
		expect( attributes.metadata.noteId ).toEqual( [ 1 ] );
	} );
} );

describe( 'stripSuggestionDataFromBlocks', () => {
	it( 'returns the same array reference when nothing changed', () => {
		const blocks = [
			{
				name: 'core/paragraph',
				attributes: { content: 'clean' },
				innerBlocks: [],
			},
		];

		expect( stripSuggestionDataFromBlocks( blocks ) ).toBe( blocks );
	} );

	it( 'passes non-array input through', () => {
		expect( stripSuggestionDataFromBlocks( undefined ) ).toBeUndefined();
	} );
} );
