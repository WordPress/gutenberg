import { beforeAll, describe, expect, it } from 'vitest';
import { registerCoreBlocks } from '@wordpress/block-library';
import {
	createBlock,
	pasteHandler,
	registerBlockType,
	serialize,
} from '@wordpress/blocks';
import segmentHTMLToShortcodeBlock from '../../packages/blocks/src/api/raw-handling/shortcode-converter';

describe( 'segmentHTMLToShortcodeBlock', () => {
	beforeAll( () => {
		registerCoreBlocks();
		registerBlockType( 'test/gallery', {
			apiVersion: 3,
			title: 'Test Gallery',
			category: 'text',
			attributes: {
				ids: {
					type: 'array',
					default: [],
				},
			},
			transforms: {
				from: [
					{
						type: 'shortcode',
						tag: [ 'my-gallery', 'my-bunch-of-images' ],
						attributes: {
							ids: {
								type: 'array',
								shortcode: ( { named: { ids } } ) =>
									ids
										.split( ',' )
										.map( ( id ) => parseInt( id, 10 ) ),
							},
						},
					},
				],
			},
			save: () => null,
		} );
		registerBlockType( 'test/broccoli', {
			apiVersion: 3,
			title: 'Test Broccoli',
			category: 'text',
			attributes: {
				id: {
					type: 'number',
				},
			},
			transforms: {
				from: [
					{
						type: 'shortcode',
						tag: [ 'my-broccoli' ],
						attributes: {
							id: {
								type: 'number',
								shortcode: ( { named: { id } } ) =>
									parseInt( id, 10 ),
							},
						},
						isMatch( { named: { id } } ) {
							return id < 1000;
						},
					},
				],
			},
			save: () => null,
		} );
		registerBlockType( 'test/fallback-broccoli', {
			apiVersion: 3,
			title: 'Test Fallback Broccoli',
			category: 'text',
			attributes: {
				id: {
					type: 'number',
				},
			},
			transforms: {
				from: [
					{
						type: 'shortcode',
						tag: [ 'my-broccoli' ],
						attributes: {
							id: {
								type: 'number',
								shortcode: ( { named: { id } } ) =>
									parseInt( id, 10 ),
							},
						},
						isMatch( { named: { id } } ) {
							return id > 1000;
						},
					},
				],
			},
			save: () => null,
		} );
	} );

	it.each( [
		[ 'audio', 'mp3' ],
		[ 'video', 'mp4' ],
	] )(
		'preserves boolean playback settings when converting a %s shortcode',
		( tag, extension ) => {
			const url = `https://example.com/media.${ extension }`;
			const cases = [
				[ undefined, undefined ],
				[ '', false ],
				[ '0', false ],
				[ 'false', false ],
				[ 'FaLsE', false ],
				[ '1', true ],
				[ 'true', true ],
				[ 'on', true ],
				// Core wp_validate_boolean() treats other nonempty strings as true.
				[ 'off', true ],
			];

			for ( const [ value, expected ] of cases ) {
				const settings =
					value === undefined
						? ''
						: ` loop="${ value }" autoplay="${ value }"`;
				const [ result ] = pasteHandler( {
					HTML: `<p>[${ tag } src="${ url }"${ settings }]</p>`,
					mode: 'BLOCKS',
				} );
				expect( console ).toHaveLogged();

				expect( result.name ).toBe( `core/${ tag }` );
				expect( result.attributes.src ).toBe( url );
				expect( result.attributes.loop ).toBe( expected );
				expect( result.attributes.autoplay ).toBe( expected );

				const doc = new DOMParser().parseFromString(
					serialize( result ),
					'text/html'
				);
				const media = doc.querySelector( tag );
				expect( media.hasAttribute( 'loop' ) ).toBe( !! expected );
				expect( media.hasAttribute( 'autoplay' ) ).toBe( !! expected );
			}
		}
	);

	it( 'should convert a standalone shortcode between two paragraphs', () => {
		const original = `<p>Foo</p>

[foo bar="apple"]

<p>Bar</p>`;
		const transformed = segmentHTMLToShortcodeBlock( original, 0 );
		expect( transformed ).toHaveLength( 3 );
		expect( transformed[ 0 ] ).toBe( `<p>Foo</p>` );
		const expectedBlock = createBlock( 'core/shortcode', {
			text: '[foo bar="apple"]',
		} );
		// clientId will always be random.
		expectedBlock.clientId = transformed[ 1 ].clientId;
		expectedBlock.originalContent = '[foo bar="apple"]';
		expect( transformed[ 1 ] ).toEqual( expectedBlock );
		expect( transformed[ 2 ] ).toBe( `<p>Bar</p>` );
	} );

	it( 'should convert a shortcode to a block type with a passing `isMatch`', () => {
		const original = `<p>[my-broccoli id="42"]</p>`;

		const transformed = segmentHTMLToShortcodeBlock( original, 0 );
		const expectedBlock = createBlock( 'test/broccoli', { id: 42 } );
		expectedBlock.clientId = transformed[ 1 ].clientId;
		expectedBlock.originalContent = '[my-broccoli id="42"]';
		expect( transformed[ 1 ] ).toEqual( expectedBlock );
	} );

	it( 'should not convert a shortcode to a block type with a failing `isMatch`', () => {
		const original = `<p>[my-broccoli id="1000"]</p>`;
		const transformed = segmentHTMLToShortcodeBlock( original, 0 );
		const expectedBlock = createBlock( 'core/shortcode', {
			text: '[my-broccoli id="1000"]',
		} );
		expectedBlock.clientId = transformed[ 1 ].clientId;
		expectedBlock.originalContent = '[my-broccoli id="1000"]';
		expect( transformed[ 1 ] ).toEqual( expectedBlock );
	} );

	it( 'should not blindly exclude a transform in subsequent shortcodes after a failed `isMatch`', () => {
		const original = `<p>[my-broccoli id="1001"]</p>
		<p>[my-broccoli id="42"]</p>
		<p>[my-broccoli id="1000"]</p>`;

		const transformed = segmentHTMLToShortcodeBlock( original );
		const firstExpectedBlock = createBlock( 'test/fallback-broccoli', {
			id: 1001,
		} );
		firstExpectedBlock.clientId = transformed[ 1 ].clientId;
		firstExpectedBlock.originalContent = '[my-broccoli id="1001"]';
		const secondExpectedBlock = createBlock( 'test/broccoli', { id: 42 } );
		secondExpectedBlock.clientId = transformed[ 3 ].clientId;
		secondExpectedBlock.originalContent = '[my-broccoli id="42"]';
		const thirdExpectedBlock = createBlock( 'core/shortcode', {
			text: '[my-broccoli id="1000"]',
		} );
		thirdExpectedBlock.clientId = transformed[ 5 ].clientId;
		thirdExpectedBlock.originalContent = '[my-broccoli id="1000"]';
		expect( transformed[ 1 ] ).toEqual( firstExpectedBlock );
		expect( transformed[ 3 ] ).toEqual( secondExpectedBlock );
		expect( transformed[ 5 ] ).toEqual( thirdExpectedBlock );
	} );

	it( 'should convert two instances of the same shortcode', () => {
		const original = `<p>[foo one]</p>
<p>[foo two]</p>`;

		const transformed = segmentHTMLToShortcodeBlock( original, 0 );
		expect( transformed[ 0 ] ).toEqual( '' );
		const firstExpectedBlock = createBlock( 'core/shortcode', {
			text: '[foo one]',
		} );
		// clientId will always be random.
		firstExpectedBlock.clientId = transformed[ 1 ].clientId;
		firstExpectedBlock.originalContent = '[foo one]';
		expect( transformed[ 1 ] ).toEqual( firstExpectedBlock );
		expect( transformed[ 2 ] ).toEqual( `
` );
		const secondExpectedBlock = createBlock( 'core/shortcode', {
			text: '[foo two]',
		} );
		// clientId will always be random.
		secondExpectedBlock.clientId = transformed[ 3 ].clientId;
		secondExpectedBlock.originalContent = '[foo two]';
		expect( transformed[ 3 ] ).toEqual( secondExpectedBlock );
		expect( transformed[ 4 ] ).toEqual( '' );
		expect( transformed ).toHaveLength( 5 );
	} );

	it( 'should convert four instances of the same shortcode', () => {
		const original = `<p>[foo one]</p>
<p>[foo two]</p>
<p>[foo three]</p>
<p>[foo four]</p>`;

		const transformed = segmentHTMLToShortcodeBlock( original, 0 );
		expect( transformed[ 0 ] ).toEqual( '' );
		const firstExpectedBlock = createBlock( 'core/shortcode', {
			text: '[foo one]',
		} );
		// clientId will always be random.
		firstExpectedBlock.clientId = transformed[ 1 ].clientId;
		firstExpectedBlock.originalContent = '[foo one]';
		expect( transformed[ 1 ] ).toEqual( firstExpectedBlock );
		expect( transformed[ 2 ] ).toEqual( `
` );
		const secondExpectedBlock = createBlock( 'core/shortcode', {
			text: '[foo two]',
		} );
		// clientId will always be random.
		secondExpectedBlock.clientId = transformed[ 3 ].clientId;
		secondExpectedBlock.originalContent = '[foo two]';
		expect( transformed[ 3 ] ).toEqual( secondExpectedBlock );
		expect( transformed[ 4 ] ).toEqual( `
` );
		const thirdExpectedBlock = createBlock( 'core/shortcode', {
			text: '[foo three]',
		} );
		// clientId will always be random.
		thirdExpectedBlock.clientId = transformed[ 5 ].clientId;
		thirdExpectedBlock.originalContent = '[foo three]';
		expect( transformed[ 5 ] ).toEqual( thirdExpectedBlock );
		expect( transformed[ 6 ] ).toEqual( `
` );
		const fourthExpectedBlock = createBlock( 'core/shortcode', {
			text: '[foo four]',
		} );
		// clientId will always be random.
		fourthExpectedBlock.clientId = transformed[ 7 ].clientId;
		fourthExpectedBlock.originalContent = '[foo four]';
		expect( transformed[ 7 ] ).toEqual( fourthExpectedBlock );
		expect( transformed[ 8 ] ).toEqual( '' );
		expect( transformed ).toHaveLength( 9 );
	} );

	it( 'should not take classes from the shortcode content as custom classes', () => {
		const transformed = segmentHTMLToShortcodeBlock(
			'<p>[caption id="attachment_5" width="300"]<img class="size-medium wp-image-5" src="a.jpg" alt="A" /> A caption[/caption]</p>'
		);
		const block = transformed.find(
			( piece ) => typeof piece !== 'string'
		);
		expect( block.name ).toBe( 'core/image' );
		expect( block.attributes.className ).toBeUndefined();
	} );

	it( 'should not convert inline shortcodes', () => {
		const originalInASentence = `<p>Here is a nice [foo shortcode].</p>`;
		expect( segmentHTMLToShortcodeBlock( originalInASentence, 0 ) ).toEqual(
			[ originalInASentence ]
		);

		const originalMultipleShortcodes = `<p>[foo bar] [baz quux]</p>`;
		expect(
			segmentHTMLToShortcodeBlock( originalMultipleShortcodes, 0 )
		).toEqual( [ originalMultipleShortcodes ] );
	} );

	it( 'should not convert a shortcode at the start of text if its block is not aligned', () => {
		const original = `<p>[foo align="alignright"] text</p>`;
		expect( segmentHTMLToShortcodeBlock( original, 0 ) ).toEqual( [
			original,
		] );
	} );

	it( 'should convert a shortcode between br tags', () => {
		const original = `<p>Some text<br />\n[foo bar="apple"]<br />\nSome other text</p>`;
		const transformed = segmentHTMLToShortcodeBlock( original, 0 );
		expect( transformed ).toHaveLength( 3 );
		const expectedBlock = createBlock( 'core/shortcode', {
			text: '[foo bar="apple"]',
		} );
		expectedBlock.clientId = transformed[ 1 ].clientId;
		expectedBlock.originalContent = '[foo bar="apple"]';
		expect( transformed[ 1 ] ).toEqual( expectedBlock );
	} );

	it( 'should not convert inline shortcodes near br tags', () => {
		const original = `<p>Hello<br />[foo bar] world</p>`;
		expect( segmentHTMLToShortcodeBlock( original, 0 ) ).toEqual( [
			original,
		] );
	} );

	it( 'should convert regardless of shortcode alias', () => {
		const original = `<p>[my-gallery ids="1,2,3"]</p>
<p>[my-bunch-of-images ids="4,5,6"]</p>`;
		const transformed = segmentHTMLToShortcodeBlock( original, 0 );
		expect( transformed[ 0 ] ).toBe( '' );
		expect( transformed[ 1 ] ).toHaveProperty( 'name', 'test/gallery' );
		expect( transformed[ 2 ] ).toBe( '\n' );
		expect( transformed[ 3 ] ).toHaveProperty( 'name', 'test/gallery' );
		expect( transformed[ 4 ] ).toBe( '' );
	} );

	it( 'should convert regardless of shortcode order', () => {
		const original = `<p>[my-gallery ids="4,5,6"]</p>
<p>[my-broccoli id="42"]</p>`;

		const transformed = segmentHTMLToShortcodeBlock( original, 0 );

		expect( transformed[ 0 ] ).toBe( '' );

		let firstExpectedBlock = createBlock( 'test/gallery', {
			ids: [ 4, 5, 6 ],
		} );
		// clientId will always be random.
		firstExpectedBlock.clientId = transformed[ 1 ].clientId;
		firstExpectedBlock.originalContent = '[my-gallery ids="4,5,6"]';
		expect( transformed[ 1 ] ).toEqual( firstExpectedBlock );

		expect( transformed[ 2 ] ).toBe( '\n' );

		let secondExpectedBlock = createBlock( 'test/broccoli', { id: 42 } );
		// clientId will always be random.
		secondExpectedBlock.clientId = transformed[ 3 ].clientId;
		secondExpectedBlock.originalContent = '[my-broccoli id="42"]';
		expect( transformed[ 3 ] ).toEqual( secondExpectedBlock );

		expect( transformed[ 4 ] ).toBe( '' );
		expect( transformed ).toHaveLength( 5 );

		// Flip the order of the shortcodes.
		const reversed = `<p>[my-broccoli id="42"]</p>
<p>[my-gallery ids="4,5,6"]</p>`;

		const reverseTransformed = segmentHTMLToShortcodeBlock( reversed, 0 );

		expect( reverseTransformed[ 0 ] ).toBe( '' );

		firstExpectedBlock = createBlock( 'test/broccoli', { id: 42 } );
		// clientId will always be random.
		firstExpectedBlock.clientId = reverseTransformed[ 1 ].clientId;
		firstExpectedBlock.originalContent = '[my-broccoli id="42"]';
		expect( reverseTransformed[ 1 ] ).toEqual( firstExpectedBlock );

		expect( reverseTransformed[ 2 ] ).toBe( '\n' );

		secondExpectedBlock = createBlock( 'test/gallery', {
			ids: [ 4, 5, 6 ],
		} );
		// clientId will always be random.
		secondExpectedBlock.clientId = reverseTransformed[ 3 ].clientId;
		secondExpectedBlock.originalContent = '[my-gallery ids="4,5,6"]';
		expect( reverseTransformed[ 3 ] ).toEqual( secondExpectedBlock );

		expect( reverseTransformed[ 4 ] ).toBe( '' );
		expect( reverseTransformed ).toHaveLength( 5 );
	} );

	it( 'should convert a shortcode after an inline shortcode of another type', () => {
		const original = `<p>Look at [my-gallery ids="1,2"] here.</p>
<p>[my-broccoli id="42"]</p>`;

		const transformed = segmentHTMLToShortcodeBlock( original, 0 );

		expect( transformed[ 0 ] ).toBe(
			`<p>Look at [my-gallery ids="1,2"] here.</p>\n`
		);
		const expectedBlock = createBlock( 'test/broccoli', { id: 42 } );
		// clientId will always be random.
		expectedBlock.clientId = transformed[ 1 ].clientId;
		expectedBlock.originalContent = '[my-broccoli id="42"]';
		expect( transformed[ 1 ] ).toEqual( expectedBlock );
		expect( transformed[ 2 ] ).toBe( '' );
		expect( transformed ).toHaveLength( 3 );
	} );

	it( 'should convert a shortcode after an escaped shortcode of another type', () => {
		const original = `<p>[[my-gallery ids="1,2"]]</p>
<p>[my-broccoli id="42"]</p>`;

		const transformed = segmentHTMLToShortcodeBlock( original, 0 );

		expect( transformed[ 0 ] ).toBe( `<p>[[my-gallery ids="1,2"]]</p>\n` );
		const expectedBlock = createBlock( 'test/broccoli', { id: 42 } );
		// clientId will always be random.
		expectedBlock.clientId = transformed[ 1 ].clientId;
		expectedBlock.originalContent = '[my-broccoli id="42"]';
		expect( transformed[ 1 ] ).toEqual( expectedBlock );
		expect( transformed[ 2 ] ).toBe( '' );
		expect( transformed ).toHaveLength( 3 );
	} );

	it.each( [
		[
			'an inline shortcode of another type',
			'<p>Look at [my-gallery ids="1,2"] here.</p>',
		],
		[
			'a shortcode of another type at the start of text',
			'<p>[my-gallery ids="1,2"] is my gallery.</p>',
		],
	] )( 'should convert a shortcode before %s', ( _type, text ) => {
		const transformed = segmentHTMLToShortcodeBlock(
			`<p>[my-broccoli id="42"]</p>\n${ text }`
		);

		expect( transformed[ 0 ] ).toBe( '' );
		const expectedBlock = createBlock( 'test/broccoli', { id: 42 } );
		// clientId will always be random.
		expectedBlock.clientId = transformed[ 1 ].clientId;
		expectedBlock.originalContent = '[my-broccoli id="42"]';
		expect( transformed[ 1 ] ).toEqual( expectedBlock );
		expect( transformed[ 2 ] ).toBe( `\n${ text }` );
		expect( transformed ).toHaveLength( 3 );
	} );

	it( 'should convert a shortcode before an inline shortcode with another tag of the same block', () => {
		const transformed = segmentHTMLToShortcodeBlock(
			`<p>[my-bunch-of-images ids="3,4"]</p>
<p>Look at [my-gallery ids="1,2"] here.</p>`
		);

		expect( transformed[ 0 ] ).toBe( '' );
		const expectedBlock = createBlock( 'test/gallery', { ids: [ 3, 4 ] } );
		// clientId will always be random.
		expectedBlock.clientId = transformed[ 1 ].clientId;
		expectedBlock.originalContent = '[my-bunch-of-images ids="3,4"]';
		expect( transformed[ 1 ] ).toEqual( expectedBlock );
		expect( transformed[ 2 ] ).toBe(
			`\n<p>Look at [my-gallery ids="1,2"] here.</p>`
		);
		expect( transformed ).toHaveLength( 3 );
	} );
} );
