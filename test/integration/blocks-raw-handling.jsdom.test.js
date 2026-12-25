import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
	createBlock,
	getBlockTypes,
	getBlockContent,
	pasteHandler,
	rawHandler,
	registerBlockType,
	serialize,
	unregisterBlockType,
} from '@wordpress/blocks';
import {
	registerCoreBlocks,
	__experimentalRegisterExperimentalCoreBlocks,
} from '@wordpress/block-library';
import '../../packages/editor/src/hooks';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

const currentDirectory = path.dirname( fileURLToPath( import.meta.url ) );

function readFile( filePath ) {
	return fs.existsSync( filePath )
		? fs.readFileSync( filePath, 'utf8' ).trim()
		: '';
}

beforeAll( () => {
	registerCoreBlocks();
	if ( globalThis.IS_GUTENBERG_PLUGIN ) {
		window.__experimentalEnableBlockExperiments = true;
		__experimentalRegisterExperimentalCoreBlocks();
	}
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
					tag: 'gallery',
					isMatch( { named: { ids } } ) {
						return ids.indexOf( 42 ) > -1;
					},
					attributes: {
						ids: {
							type: 'array',
							shortcode: ( { named: { ids } } ) =>
								ids
									.split( ',' )
									.map( ( id ) => parseInt( id, 10 ) ),
						},
					},
					priority: 9,
				},
			],
		},
		save: () => null,
	} );

	registerBlockType( 'test/non-inline-block', {
		apiVersion: 3,
		title: 'Test Non Inline Block',
		category: 'text',
		supports: {
			pasteTextInline: false,
		},
		transforms: {
			from: [
				{
					type: 'raw',
					isMatch: ( node ) => {
						return 'words to live by' === node.textContent.trim();
					},
					transform: () => {
						return createBlock( 'core/embed', {
							url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
						} );
					},
				},
			],
		},
		save: () => null,
	} );

	registerBlockType( 'test/transform-to-multiple-blocks', {
		apiVersion: 3,
		title: 'Test Transform to Multiple Blocks',
		category: 'text',
		transforms: {
			from: [
				{
					type: 'raw',
					isMatch: ( node ) => {
						return node.textContent
							.split( ' ' )
							.every( ( chunk ) => /^P\S+?/.test( chunk ) );
					},
					transform: ( node ) => {
						return node.textContent.split( ' ' ).map( ( chunk ) =>
							createBlock( 'core/paragraph', {
								content: chunk.substring( 1 ),
							} )
						);
					},
				},
			],
		},
		save: () => null,
	} );
} );

afterAll( () => {
	getBlockTypes().forEach( ( { name } ) => unregisterBlockType( name ) );
} );

describe( 'Blocks raw handling', () => {
	it( 'should filter inline content', () => {
		const filtered = pasteHandler( {
			HTML: '<h2><em>test</em></h2>',
			mode: 'INLINE',
		} );

		expect( filtered ).toBe( '<em>test</em>' );
		expect( console ).toHaveLogged();
	} );

	it( 'should preserve spaces inside whitespace-only inline elements', () => {
		const filtered = pasteHandler( {
			HTML: 'The<em> </em>quick<span> </span>brown',
			mode: 'INLINE',
		} );

		expect( filtered ).toBe( 'The quick brown' );
		expect( console ).toHaveLogged();
	} );

	it( 'should still remove empty inline elements', () => {
		const filtered = pasteHandler( {
			HTML: 'a<em></em>b',
			mode: 'INLINE',
		} );

		expect( filtered ).toBe( 'ab' );
		expect( console ).toHaveLogged();
	} );

	it( 'should ignore Google Docs UID tag', () => {
		const filtered = pasteHandler( {
			HTML: '<b id="docs-internal-guid-0"><em>test</em></b>',
			mode: 'AUTO',
		} );

		expect( filtered ).toBe( '<em>test</em>' );
		expect( console ).toHaveLogged();
	} );

	it( 'should ignore Google Docs UID tag in inline mode', () => {
		const filtered = pasteHandler( {
			HTML: '<b id="docs-internal-guid-0"><em>test</em></b>',
			mode: 'INLINE',
		} );

		expect( filtered ).toBe( '<em>test</em>' );
		expect( console ).toHaveLogged();
	} );

	it( 'should paste special whitespace', () => {
		const filtered = pasteHandler( {
			HTML: '<p>&thinsp;</p>',
			plainText: ' ',
			mode: 'AUTO',
		} );

		expect( console ).toHaveLogged();
		expect( filtered ).toBe( ' ' );
	} );

	it( 'should paste special whitespace in plain text only', () => {
		const filtered = pasteHandler( {
			HTML: '',
			plainText: ' ',
			mode: 'AUTO',
		} );

		expect( console ).toHaveLogged();
		expect( filtered ).toBe( ' ' );
	} );

	it( 'should parse Markdown', () => {
		const filtered = pasteHandler( {
			HTML: '* one<br>* two<br>* three',
			plainText: '* one\n* two\n* three',
			mode: 'AUTO',
		} )
			.map( getBlockContent )
			.join( '' );

		expect( filtered ).toMatchInlineSnapshot( `
		"<ul class="wp-block-list"><!-- wp:list-item -->
		<li>one</li>
		<!-- /wp:list-item -->

		<!-- wp:list-item -->
		<li>two</li>
		<!-- /wp:list-item -->

		<!-- wp:list-item -->
		<li>three</li>
		<!-- /wp:list-item --></ul>"
	` );
		expect( console ).toHaveLogged();
	} );

	it( 'should parse bulleted list', () => {
		const filtered = pasteHandler( {
			HTML: '• one<br>• two<br>• three',
			plainText: '• one\n• two\n• three',
			mode: 'AUTO',
		} )
			.map( getBlockContent )
			.join( '' );

		expect( filtered ).toMatchInlineSnapshot( `
		"<ul class="wp-block-list"><!-- wp:list-item -->
		<li>one</li>
		<!-- /wp:list-item -->

		<!-- wp:list-item -->
		<li>two</li>
		<!-- /wp:list-item -->

		<!-- wp:list-item -->
		<li>three</li>
		<!-- /wp:list-item --></ul>"
	` );
		expect( console ).toHaveLogged();
	} );

	it( 'should parse inline Markdown', () => {
		const filtered = pasteHandler( {
			HTML: 'Some **bold** text.',
			plainText: 'Some **bold** text.',
			mode: 'AUTO',
		} );

		expect( filtered ).toBe( 'Some <strong>bold</strong> text.' );
		expect( console ).toHaveLogged();
	} );

	it( 'should parse HTML in plainText', () => {
		const filtered = pasteHandler( {
			HTML: '&lt;p&gt;Some &lt;strong&gt;bold&lt;/strong&gt; text.&lt;/p&gt;',
			plainText: '<p>Some <strong>bold</strong> text.</p>',
			mode: 'AUTO',
		} );

		expect( filtered ).toBe( 'Some <strong>bold</strong> text.' );
		expect( console ).toHaveLogged();
	} );

	it( 'should parse Markdown with HTML', () => {
		const filtered = pasteHandler( {
			HTML: '',
			plainText: '# Some <em>heading</em>\n\nA paragraph.',
			mode: 'AUTO',
		} )
			.map( getBlockContent )
			.join( '' );

		expect( filtered ).toBe(
			'<h1 class="wp-block-heading">Some <em>heading</em></h1><p>A paragraph.</p>'
		);
		expect( console ).toHaveLogged();
	} );

	it( 'should break up forced inline content', () => {
		const filtered = pasteHandler( {
			HTML: '<p>test</p><p>test</p>',
			mode: 'INLINE',
		} );

		expect( filtered ).toBe( 'test<br>test' );
		expect( console ).toHaveLogged();
	} );

	it( 'should replace non-breaking spaces at the edges of pasted text', () => {
		const filtered = pasteHandler( {
			HTML: '<p>a&nbsp;<a href="#">b</a>&nbsp;c&nbsp;d</p>',
			mode: 'AUTO',
		} )
			.map( getBlockContent )
			.join( '' );

		expect( filtered ).toBe( '<p>a <a href="#">b</a> c&nbsp;d</p>' );
		expect( console ).toHaveLogged();
	} );

	it( 'should remove non-breaking spaces at the end of pasted lines', () => {
		const filtered = pasteHandler( {
			HTML: '<p>a&nbsp;</p><p>b&nbsp;<br>c</p>',
			mode: 'AUTO',
		} )
			.map( getBlockContent )
			.join( '' );

		expect( filtered ).toBe( '<p>a</p><p>b<br>c</p>' );
		expect( console ).toHaveLogged();
	} );

	it( 'should replace non-breaking spaces at the edges of inline pasted text', () => {
		const filtered = pasteHandler( {
			HTML: 'a&nbsp;<strong>b</strong>&nbsp;',
			mode: 'INLINE',
		} );

		expect( filtered ).toBe( 'a <strong>b</strong>' );
		expect( console ).toHaveLogged();
	} );

	it( 'should paste a lone non-breaking space', () => {
		const filtered = pasteHandler( {
			HTML: '&nbsp;',
			plainText: '\u00a0',
			mode: 'AUTO',
		} );

		expect( filtered ).toBe( '&nbsp;' );
		expect( console ).toHaveLogged();
	} );

	it( 'should remove non-breaking spaces at the end of pasted plain text lines', () => {
		const filtered = pasteHandler( {
			HTML: '',
			plainText: 'a\u00a0\nb\u00a0',
			mode: 'AUTO',
		} )
			.map( getBlockContent )
			.join( '' );

		expect( filtered ).toBe( '<p>a<br>b</p>' );
		expect( console ).toHaveLogged();
	} );

	it( 'should keep non-breaking spaces in raw handling', () => {
		const filtered = rawHandler( {
			HTML: '<p>a&nbsp;<a href="#">b</a>&nbsp;</p>',
		} )
			.map( getBlockContent )
			.join( '' );

		expect( filtered ).toBe( '<p>a&nbsp;<a href="#">b</a>&nbsp;</p>' );
	} );

	it( 'should normalize decomposed characters', () => {
		const filtered = pasteHandler( {
			HTML: 'schön',
			mode: 'INLINE',
		} );

		expect( filtered ).toBe( 'schön' );
		expect( console ).toHaveLogged();
	} );

	it( 'should not treat single non-inlineable block as inline text', () => {
		const filtered = pasteHandler( {
			HTML: '<p>words to live by</p>',
			plainText: 'words to live by\n',
			mode: 'AUTO',
		} );

		expect( filtered ).toHaveLength( 1 );
		expect( filtered[ 0 ].name ).toBe( 'core/embed' );
		expect( console ).toHaveLogged();
	} );

	it( 'should treat single heading as inline text', () => {
		const filtered = pasteHandler( {
			HTML: '<h1>FOO</h1>',
			plainText: 'FOO\n',
			mode: 'AUTO',
		} );

		expect( filtered ).toBe( 'FOO' );
		expect( console ).toHaveLogged();
	} );

	it( 'should treat single list item as inline text', () => {
		const filtered = pasteHandler( {
			HTML: '<ul><li>Some <strong>bold</strong> text.</li></ul>',
			plainText: 'Some <strong>bold</strong> text.\n',
			mode: 'AUTO',
		} );

		expect( filtered ).toBe( 'Some <strong>bold</strong> text.' );
		expect( console ).toHaveLogged();
	} );

	it( 'should treat multiple list items as a block', () => {
		const filtered = pasteHandler( {
			HTML: '<ul><li>One</li><li>Two</li><li>Three</li></ul>',
			plainText: 'One\nTwo\nThree\n',
			mode: 'AUTO',
		} )
			.map( getBlockContent )
			.join( '' );

		expect( filtered ).toMatchInlineSnapshot( `
		"<ul class="wp-block-list"><!-- wp:list-item -->
		<li>One</li>
		<!-- /wp:list-item -->

		<!-- wp:list-item -->
		<li>Two</li>
		<!-- /wp:list-item -->

		<!-- wp:list-item -->
		<li>Three</li>
		<!-- /wp:list-item --></ul>"
	` );
		expect( console ).toHaveLogged();
	} );

	it( 'should correctly handle quotes with mixed content', () => {
		const filtered = serialize(
			pasteHandler( {
				HTML: '<blockquote><h1 class="wp-block-heading">chicken</h1><p>ribs</p></blockquote>',
				mode: 'AUTO',
			} )
		);

		expect( filtered ).toMatchSnapshot();
		expect( console ).toHaveLogged();
	} );

	it( 'should paste gutenberg content from plain text', () => {
		const block = '<!-- wp:latest-posts /-->';
		expect(
			serialize(
				pasteHandler( {
					plainText: block,
					mode: 'AUTO',
				} )
			)
		).toBe( block );
		expect( console ).toHaveLogged();
	} );

	it( 'should handle transforms that return an array of blocks', () => {
		const transformed = pasteHandler( {
			HTML: '<p>P1 P2</p>',
			plainText: 'P1 P2\n',
		} )
			.map( getBlockContent )
			.join( '' );

		expect( transformed ).toBe( '<p>1</p><p>2</p>' );
		expect( console ).toHaveLogged();
	} );

	it( 'should convert pre', () => {
		const transformed = pasteHandler( {
			HTML: '<pre>1\n2</pre>',
			plainText: '1\n2',
		} )
			.map( getBlockContent )
			.join( '' );

		expect( transformed ).toBe(
			'<pre class="wp-block-preformatted">1\n2</pre>'
		);
		expect( console ).toHaveLogged();
	} );

	it( 'should convert code', () => {
		const transformed = pasteHandler( {
			HTML: '<pre><code>1\n2</code></pre>',
			plainText: '1\n2',
		} )
			.map( getBlockContent )
			.join( '' );

		expect( transformed ).toBe(
			'<pre class="wp-block-code"><code>1\n2</code></pre>'
		);
		expect( console ).toHaveLogged();
	} );

	it( 'should convert pasted audio and keep its caption', () => {
		const blocks = pasteHandler( {
			HTML: '<figure class="wp-block-audio"><audio controls src="https://example.com/audio.mp3"></audio><figcaption class="wp-element-caption">Audio <em>caption</em></figcaption></figure>',
			plainText: 'Audio caption',
		} );

		expect( blocks ).toHaveLength( 1 );
		expect( blocks[ 0 ].name ).toBe( 'core/audio' );
		expect( blocks[ 0 ].attributes.src ).toBe(
			'https://example.com/audio.mp3'
		);
		expect( blocks[ 0 ].attributes.caption.toHTMLString() ).toBe(
			'Audio <em>caption</em>'
		);
		expect( console ).toHaveLogged();
	} );

	it( 'should convert pasted audio that has no figure or caption', () => {
		const blocks = pasteHandler( {
			HTML: '<audio controls src="https://example.com/audio.mp3"></audio>',
			plainText: '',
			mode: 'BLOCKS',
		} );

		expect( blocks ).toHaveLength( 1 );
		expect( blocks[ 0 ].name ).toBe( 'core/audio' );
		expect( blocks[ 0 ].attributes.src ).toBe(
			'https://example.com/audio.mp3'
		);
		expect( console ).toHaveLogged();
	} );

	it( 'should convert a description list', () => {
		const transformed = serialize(
			pasteHandler( {
				HTML: '<dl><dt>Term A</dt><dd>Description <strong>A</strong></dd><div><dt>Term B</dt><dd>Description B</dd></div></dl>',
				plainText: 'Term A\nDescription A\nTerm B\nDescription B',
			} )
		);

		expect( transformed ).toBe( `<!-- wp:description-list -->
<dl class="wp-block-description-list"><!-- wp:description-term -->
<dt class="wp-block-description-term">Term A</dt>
<!-- /wp:description-term -->

<!-- wp:description-detail -->
<dd class="wp-block-description-detail">Description <strong>A</strong></dd>
<!-- /wp:description-detail -->

<!-- wp:description-term -->
<dt class="wp-block-description-term">Term B</dt>
<!-- /wp:description-term -->

<!-- wp:description-detail -->
<dd class="wp-block-description-detail">Description B</dd>
<!-- /wp:description-detail --></dl>
<!-- /wp:description-list -->` );
		expect( console ).toHaveLogged();
	} );

	describe( 'pasteHandler', () => {
		[
			'plain',
			'classic',
			'nested-divs',
			'apple',
			'google-docs',
			'google-docs-list-only',
			'google-docs-table',
			'google-docs-table-with-colspan',
			'google-docs-table-with-rowspan',
			'google-docs-table-with-comments',
			'google-docs-with-comments',
			'google-docs-link-spacing',
			'ms-word',
			'ms-word-list',
			'ms-word-styled',
			'ms-word-online',
			'ms-word-comments',
			'evernote',
			'iframe-embed',
			'one-image',
			'two-images',
			'markdown',
			'grok-markdown',
			'wordpress',
			'gutenberg',
			'shortcode-matching',
			'slack-quote',
			'slack-paragraphs',
			'mixed-content',
		].forEach( ( type ) => {
			it( type, () => {
				const HTML = readFile(
					path.join(
						currentDirectory,
						`fixtures/documents/${ type }-in.html`
					)
				);
				const plainText = readFile(
					path.join(
						currentDirectory,
						`fixtures/documents/${ type }-in.txt`
					)
				);
				const output = readFile(
					path.join(
						currentDirectory,
						`fixtures/documents/${ type }-out.html`
					)
				);

				if ( ! ( HTML || plainText ) || ! output ) {
					throw new Error( `Expected fixtures for type ${ type }` );
				}

				const converted = pasteHandler( { HTML, plainText } );
				const serialized =
					typeof converted === 'string'
						? converted
						: serialize( converted );

				expect( serialized ).toBe( output );

				const convertedInline = pasteHandler( {
					HTML,
					plainText,
					mode: 'INLINE',
				} );

				expect( convertedInline ).toMatchSnapshot();
				expect( console ).toHaveLogged();
			} );
		} );

		it( 'should strip some text-level elements', () => {
			const HTML = '<p>This is <u>ncorect</u></p>';
			expect( serialize( pasteHandler( { HTML } ) ) ).toMatchSnapshot();
			expect( console ).toHaveLogged();
		} );

		it( 'should remove extra blank lines', () => {
			const HTML = readFile(
				path.join(
					currentDirectory,
					'fixtures/documents/google-docs-blank-lines.html'
				)
			);
			expect( serialize( pasteHandler( { HTML } ) ) ).toMatchSnapshot();
			expect( console ).toHaveLogged();
		} );

		it( 'should strip windows data', () => {
			const HTML = readFile(
				path.join( currentDirectory, 'fixtures/documents/windows.html' )
			);
			expect( serialize( pasteHandler( { HTML } ) ) ).toMatchSnapshot();
			expect( console ).toHaveLogged();
		} );

		it( 'should strip HTML formatting space from inline text', () => {
			const HTML = readFile(
				path.join(
					currentDirectory,
					'fixtures/documents/inline-with-html-formatting-space.html'
				)
			);
			expect( pasteHandler( { HTML } ) ).toMatchSnapshot();
			expect( console ).toHaveLogged();
		} );

		it( 'should preserve anchors on headings and paragraphs', () => {
			const HTML = `<h2 id="section-one">Section one</h2>
<p id="intro">Intro text</p>`;
			const blocks = pasteHandler( { HTML, mode: 'BLOCKS' } );

			expect( blocks ).toHaveLength( 2 );
			expect( blocks[ 0 ].name ).toBe( 'core/heading' );
			expect( blocks[ 0 ].attributes.anchor ).toBe( 'section-one' );
			expect( blocks[ 1 ].name ).toBe( 'core/paragraph' );
			expect( blocks[ 1 ].attributes.anchor ).toBe( 'intro' );
			expect( console ).toHaveLogged();
		} );
	} );
} );

describe( 'rawHandler', () => {
	it( 'should convert HTML post to blocks with minimal content changes', () => {
		const HTML = readFile(
			path.join(
				currentDirectory,
				'fixtures/documents/wordpress-convert.html'
			)
		);
		expect( serialize( rawHandler( { HTML } ) ) ).toMatchSnapshot();
	} );

	it( 'should convert a caption shortcode', () => {
		const HTML = readFile(
			path.join(
				currentDirectory,
				'fixtures/documents/shortcode-caption.html'
			)
		);
		expect( serialize( rawHandler( { HTML } ) ) ).toMatchSnapshot();
	} );

	it( 'should convert a caption shortcode with link', () => {
		const HTML = readFile(
			path.join(
				currentDirectory,
				'fixtures/documents/shortcode-caption-with-link.html'
			)
		);
		expect( serialize( rawHandler( { HTML } ) ) ).toMatchSnapshot();
	} );

	it( 'should convert a caption shortcode with caption', () => {
		const HTML = readFile(
			path.join(
				currentDirectory,
				'fixtures/documents/shortcode-caption-with-caption-link.html'
			)
		);
		expect( serialize( rawHandler( { HTML } ) ) ).toMatchSnapshot();
	} );

	it( 'should convert a shortcode that is the whole content', () => {
		const HTML = '[gallery ids="1,2"]';
		expect( rawHandler( { HTML } ) ).toMatchObject( [
			{
				name: 'core/gallery',
				innerBlocks: [
					{ name: 'core/image', attributes: { id: 1 } },
					{ name: 'core/image', attributes: { id: 2 } },
				],
			},
		] );
	} );

	it( 'should keep a caption shortcode in the middle of text', () => {
		const HTML =
			'<p>Look: [caption align="alignright"]<img src="a.png" /> A cat[/caption] nice.</p>';
		expect( serialize( rawHandler( { HTML } ) ) ).toBe(
			'<!-- wp:paragraph -->\n<p>Look: [caption align="alignright"]<img src="a.png"> A cat[/caption] nice.</p>\n<!-- /wp:paragraph -->'
		);
	} );

	it( 'should move an aligned caption shortcode out of the start of a paragraph', () => {
		const HTML =
			'<p>[caption align="alignright"]<img src="a.png" /> A cat[/caption]Look: nice.</p>';
		expect( serialize( rawHandler( { HTML } ) ) ).toBe(
			'<!-- wp:image {"align":"right"} -->\n<figure class="wp-block-image alignright"><img src="a.png" alt=""/><figcaption class="wp-element-caption">A cat</figcaption></figure>\n<!-- /wp:image -->\n\n<!-- wp:paragraph -->\n<p>Look: nice.</p>\n<!-- /wp:paragraph -->'
		);
	} );

	it( 'should move an aligned caption shortcode out of the end of a paragraph', () => {
		const HTML =
			'<p>Look: nice.[caption align="alignright"]<img src="a.png" /> A cat[/caption]</p>';
		expect( serialize( rawHandler( { HTML } ) ) ).toBe(
			'<!-- wp:paragraph -->\n<p>Look: nice.</p>\n<!-- /wp:paragraph -->\n\n<!-- wp:image {"align":"right"} -->\n<figure class="wp-block-image alignright"><img src="a.png" alt=""/><figcaption class="wp-element-caption">A cat</figcaption></figure>\n<!-- /wp:image -->'
		);
	} );

	it( 'should keep an unaligned caption shortcode at the start of a paragraph', () => {
		const HTML =
			'<p>[caption align="alignnone"]<img src="a.png" /> A cat[/caption]Look: nice.</p>';
		expect( serialize( rawHandler( { HTML } ) ) ).toBe(
			'<!-- wp:paragraph -->\n<p>[caption align="alignnone"]<img src="a.png"> A cat[/caption]Look: nice.</p>\n<!-- /wp:paragraph -->'
		);
	} );

	it( 'should keep a shortcode with HTML in a list item', () => {
		const HTML =
			'<ul><li>First[note]A <a href="https://example.com">link</a>.[/note]</li><li>Second</li></ul>';
		expect( serialize( rawHandler( { HTML } ) ) ).toBe(
			'<!-- wp:list -->\n<ul class="wp-block-list"><!-- wp:list-item -->\n<li>First[note]A <a href="https://example.com">link</a>.[/note]</li>\n<!-- /wp:list-item -->\n\n<!-- wp:list-item -->\n<li>Second</li>\n<!-- /wp:list-item --></ul>\n<!-- /wp:list -->'
		);
	} );

	it( 'should convert a list with attributes', () => {
		const HTML = readFile(
			path.join(
				currentDirectory,
				'fixtures/documents/list-with-attributes.html'
			)
		);
		expect( serialize( rawHandler( { HTML } ) ) ).toMatchSnapshot();
	} );

	it( 'should convert a description list with grouped items', () => {
		const HTML = `<dl>
	<div>
		<dt>Term</dt>
		<dd>Description A</dd>
		<dd>Description B</dd>
	</div>
</dl>`;
		expect( serialize( rawHandler( { HTML } ) ) )
			.toBe( `<!-- wp:description-list -->
<dl class="wp-block-description-list"><!-- wp:description-term -->
<dt class="wp-block-description-term">Term</dt>
<!-- /wp:description-term -->

<!-- wp:description-detail -->
<dd class="wp-block-description-detail">Description A</dd>
<!-- /wp:description-detail -->

<!-- wp:description-detail -->
<dd class="wp-block-description-detail">Description B</dd>
<!-- /wp:description-detail --></dl>
<!-- /wp:description-list -->` );
	} );

	it( 'should not strip any text-level elements', () => {
		const HTML = '<p>This is <u>ncorect</u></p>';
		expect( serialize( rawHandler( { HTML } ) ) ).toMatchSnapshot();
	} );

	it( 'should preserve alignment', () => {
		const HTML = '<p style="text-align:center">center</p>';
		expect( serialize( rawHandler( { HTML } ) ) ).toMatchSnapshot();
	} );

	it( 'should preserve all paragraphs', () => {
		const HTML = `<p></p>
<p>&nbsp;&nbsp;</p>
<p class="p"></p>
<p style="border: 1px solid tomato;"></p>`;
		expect( serialize( rawHandler( { HTML } ) ) ).toMatchSnapshot();
	} );

	it( 'should convert a gallery shortcode with size attribute', () => {
		const HTML = '<p>[gallery ids="1,2,3" columns="2" size="medium"]</p>';
		const blocks = rawHandler( { HTML } );
		expect( blocks ).toHaveLength( 1 );
		expect( blocks[ 0 ].name ).toBe( 'core/gallery' );
		expect( blocks[ 0 ].attributes.columns ).toBe( 2 );
		expect( blocks[ 0 ].attributes.sizeSlug ).toBe( 'medium' );
		// Check inner image blocks also have the size
		expect( blocks[ 0 ].innerBlocks ).toHaveLength( 3 );
		blocks[ 0 ].innerBlocks.forEach( ( innerBlock ) => {
			expect( innerBlock.name ).toBe( 'core/image' );
			expect( innerBlock.attributes.sizeSlug ).toBe( 'medium' );
		} );
	} );

	it( 'should convert a gallery shortcode without size attribute', () => {
		const HTML = '<p>[gallery ids="4,5,6" columns="3"]</p>';
		const blocks = rawHandler( { HTML } );
		expect( blocks ).toHaveLength( 1 );
		expect( blocks[ 0 ].name ).toBe( 'core/gallery' );
		expect( blocks[ 0 ].attributes.columns ).toBe( 3 );
		// sizeSlug defaults to 'large' when not provided (per block.json)
		expect( blocks[ 0 ].attributes.sizeSlug ).toBe( 'large' );
		// Inner blocks should not have sizeSlug explicitly set
		expect( blocks[ 0 ].innerBlocks ).toHaveLength( 3 );
		blocks[ 0 ].innerBlocks.forEach( ( innerBlock ) => {
			expect( innerBlock.name ).toBe( 'core/image' );
			// Image blocks don't have a default sizeSlug, so when not provided it should be undefined
			expect( innerBlock.attributes.sizeSlug ).toBeUndefined();
		} );
	} );

	it( 'should preserve anchors on headings and paragraphs', () => {
		const HTML = `<h2 id="section-one">Section one</h2>
<p id="intro">Intro text</p>`;
		const blocks = rawHandler( { HTML } );

		expect( blocks ).toHaveLength( 2 );
		expect( blocks[ 0 ].name ).toBe( 'core/heading' );
		expect( blocks[ 0 ].attributes.anchor ).toBe( 'section-one' );
		expect( blocks[ 1 ].name ).toBe( 'core/paragraph' );
		expect( blocks[ 1 ].attributes.anchor ).toBe( 'intro' );
	} );

	it( 'should preserve the anchor and class of a raw transform without a transform function', () => {
		const HTML = '<hr id="divider" class="is-fancy">';
		const blocks = rawHandler( { HTML } );

		expect( blocks ).toHaveLength( 1 );
		expect( blocks[ 0 ].name ).toBe( 'core/separator' );
		expect( blocks[ 0 ].attributes.anchor ).toBe( 'divider' );
		expect( blocks[ 0 ].attributes.className ).toBe( 'is-fancy' );
	} );

	it( 'should not copy the class a block adds itself into className', () => {
		const HTML = '<ul class="wp-block-list fancy"><li>One</li></ul>';
		const blocks = rawHandler( { HTML } );

		expect( blocks ).toHaveLength( 1 );
		expect( blocks[ 0 ].name ).toBe( 'core/list' );
		expect( blocks[ 0 ].attributes.className ).toBe( 'fancy' );
	} );

	it( 'should keep the rows of every table body', () => {
		const HTML =
			'<table><thead><tr><th>Item</th></tr></thead><tbody><tr><td>One</td></tr><tr><td>Two</td></tr></tbody><tbody><tr><td>Three</td></tr></tbody></table>';
		const blocks = rawHandler( { HTML } );

		expect( blocks ).toHaveLength( 1 );
		expect( blocks[ 0 ].name ).toBe( 'core/table' );
		expect( getBlockContent( blocks[ 0 ] ) ).toContain(
			'<thead><tr><th>Item</th></tr></thead><tbody><tr><td>One</td></tr><tr><td>Two</td></tr><tr><td>Three</td></tr></tbody>'
		);
	} );
} );
