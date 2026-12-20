import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
	getBlockContent,
	getBlockTypes,
	parse,
	registerBlockType,
	switchToBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import * as code from '../../code';
import * as paragraph from '../../paragraph';
import * as preformatted from '../../preformatted';
import * as quote from '../../quote';
import * as verse from '../../verse';
import { normalizeSourceNewlines } from '../normalize-source-newlines';

// A paragraph as `wpautop` wrote it: a real newline after each `<br />`.
const PARAGRAPH = `<!-- wp:paragraph -->
<p>First line<br />
Second line<br />
Third line</p>
<!-- /wp:paragraph -->`;

const LINES = 'First line<br>Second line<br>Third line';

describe( 'normalizeSourceNewlines', () => {
	it( 'removes the newlines that follow a line break', () => {
		expect( normalizeSourceNewlines( 'a<br />\r\n\t b<br>\n\nc' ) ).toBe(
			'a<br />b<br>c'
		);
	} );

	it( 'turns any other newline into a single space', () => {
		expect( normalizeSourceNewlines( 'a \n  b\nc' ) ).toBe( 'a b c' );
	} );

	it( 'does not change newlines inside a tag', () => {
		const link = '<a href="https://example.com/a>\nb" title=\'c\nd\'>';

		expect( normalizeSourceNewlines( `${ link }e\nf</a>` ) ).toBe(
			`${ link }e f</a>`
		);
	} );

	it( 'keeps missing content missing', () => {
		expect( normalizeSourceNewlines( undefined ) ).toBeUndefined();
	} );
} );

describe( 'transforms from a paragraph with newlines in its source', () => {
	beforeAll( () => {
		[ code, paragraph, preformatted, quote, verse ].forEach(
			( { metadata, settings } ) => {
				registerBlockType(
					metadata as unknown as BlockConfiguration,
					settings as unknown as Partial< BlockConfiguration >
				);
			}
		);
	} );

	afterAll( () => {
		getBlockTypes().forEach( ( { name } ) => {
			unregisterBlockType( name );
		} );
	} );

	it.each( [ 'core/verse', 'core/preformatted', 'core/code' ] )(
		'does not save blank lines in %s',
		( target ) => {
			const [ block ] = switchToBlockType( parse( PARAGRAPH ), target )!;

			expect( String( block.attributes.content ) ).not.toContain( '\n' );
			expect( getBlockContent( block ) ).toContain( 'Second line' );
		}
	);

	it( 'does not save blank lines when a quote becomes a verse', () => {
		const blocks = parse( `<!-- wp:quote -->
<blockquote class="wp-block-quote">${ PARAGRAPH }</blockquote>
<!-- /wp:quote -->` );
		const [ block ] = switchToBlockType( blocks, 'core/verse' )!;

		expect( String( block.attributes.content ) ).toBe( LINES );
	} );

	it( 'keeps an empty paragraph as a blank line in a verse', () => {
		const blocks = parse( `<!-- wp:quote -->
<blockquote class="wp-block-quote"><!-- wp:paragraph -->
<p>One</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>Two</p>
<!-- /wp:paragraph --></blockquote>
<!-- /wp:quote -->` );
		const [ block ] = switchToBlockType( blocks, 'core/verse' )!;

		expect( String( block.attributes.content ) ).toBe( 'One<br><br>Two' );
	} );

	it( 'keeps the newlines of a preformatted block that becomes a verse', () => {
		const blocks = parse( `<!-- wp:preformatted -->
<pre class="wp-block-preformatted">First line
Second line</pre>
<!-- /wp:preformatted -->` );
		const [ block ] = switchToBlockType( blocks, 'core/verse' )!;

		expect( String( block.attributes.content ) ).toBe(
			'First line\nSecond line'
		);
	} );
} );
