import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
// The core has no build step, so its tests run in Node alone.
import { describe, it } from 'node:test';
import { fromWordPress } from '../../src/core/from-wordpress.ts';
import { outlineOf } from '../../src/core/outline.ts';
import { readDocx } from '../../src/core/read.ts';
import { toWordPress } from '../../src/core/to-wordpress.ts';
import { validatePackage } from '../../src/core/write-validate.ts';
import { buildDocx, paragraph, revision, run } from '../read/build.ts';

const LIBRARY = new URL(
	'../../../../packages/block-library/src/',
	import.meta.url
);
const names = readdirSync( LIBRARY, { withFileTypes: true } ).flatMap(
	( item: { name: string } ) => {
		try {
			const json = readFileSync(
				new URL( `${ item.name }/block.json`, LIBRARY ),
				'utf8'
			);
			return [ JSON.parse( json ).name as string ];
		} catch {
			return [];
		}
	}
);

/** Blocks with an equivalent in Word. */
const KNOWN = new Set(
	[
		'paragraph',
		'heading',
		'list',
		'list-item',
		'quote',
		'table',
		'image',
		'nextpage',
		'separator',
		// Written with the text they are in.
		'footnotes',
	].map( ( name ) => `core/${ name }` )
);

function save( content: string ) {
	const { bytes, losses } = fromWordPress( {
		content,
		notes: [],
		footnotes: [],
		media: {},
	} );
	assert.deepEqual( validatePackage( bytes ), [] );
	return {
		texts: outlineOf( readDocx( bytes ), 'accept' ).nodes.map( ( node ) =>
			node.type === 'paragraph' ? node.text : ''
		),
		codes: losses.map( ( { code } ) => code ),
		messages: losses.map( ( { message } ) => message ),
		again: toWordPress( readDocx( bytes ) ).content,
	};
}

const wrap = ( name: string, html: string ) =>
	`<!-- wp:${ name.replace( /^core\//, '' ) } -->${ html }<!-- /wp:${ name.replace(
		/^core\//,
		''
	) } -->`;
const inner = '<!-- wp:paragraph --><p>Inside.</p><!-- /wp:paragraph -->';

describe( 'a block without an equivalent in Word', () => {
	it( 'is named, whatever it is', () => {
		assert.ok( names.length > 80, 'the library is there' );
		for ( const name of [ ...names, 'acme/box', 'core/not-yet-made' ] ) {
			if ( KNOWN.has( name ) ) {
				continue;
			}
			const text = save(
				wrap( name, '<div><p>One</p><b>Two</b></div>' )
			);
			assert.deepEqual( text.texts, [ 'One', 'Two' ], name );
			assert.deepEqual( text.codes, [ `block:${ name }` ] );

			const holds = save( wrap( name, `<div>${ inner }</div>` ) );
			assert.deepEqual( holds.texts, [ 'Inside.' ], name );
			assert.deepEqual( holds.codes, [ `block:${ name }:container` ] );

			const none = save( `<!-- wp:${ name } /-->\n\n${ inner }` );
			assert.deepEqual( none.texts, [ 'Inside.' ], name );
			assert.deepEqual( none.codes, [ `block:${ name }:left-out` ] );
		}
	} );

	it( 'is named in a sentence', () => {
		const { messages } = save(
			`<!-- wp:latest-posts /-->${ inner }${ wrap( 'acme/box', 'Text' ) }`
		);
		assert.deepEqual( messages, [
			'The latest posts block has no equivalent in Word. It is not in the Word file.',
			'The acme/box block has no equivalent in Word. Only its text is exported.',
		] );
	} );

	it( 'is named when it is HTML without a block', () => {
		const { texts, codes } = save( '<ul><li>One</li><li>Two</li></ul>' );
		assert.deepEqual( texts, [ 'One', 'Two' ] );
		assert.deepEqual( codes, [ 'block:core/freeform' ] );
	} );

	it( 'keeps line breaks and spaces of code and verse', () => {
		const code = save(
			wrap(
				'core/code',
				'<pre class="wp-block-code"><code>if ( a &lt; b ) {\n    c();\n\n}</code></pre>'
			)
		);
		assert.deepEqual( code.texts, [ 'if ( a < b ) {\n    c();\n\n}' ] );
		assert.deepEqual( code.codes, [ 'block:core/code' ] );

		const verse = save(
			wrap(
				'core/verse',
				'<pre class="wp-block-verse">One  <em>two</em>\n  three</pre>'
			)
		);
		assert.deepEqual( verse.texts, [ 'One  two\n  three' ] );
		assert.match( verse.again, /<em>two<\/em>/ );
	} );

	it( 'keeps the links and parts of a button and a pullquote', () => {
		const button = save(
			wrap(
				'core/button',
				'<div class="wp-block-button"><a class="wp-block-button__link" href="https://a.test/">Go</a></div>'
			)
		);
		assert.match( button.again, /<a href="https:\/\/a\.test\/">Go<\/a>/ );
		const quote = save(
			wrap(
				'core/pullquote',
				'<figure class="wp-block-pullquote"><blockquote><p>Said.</p><cite>Ann</cite></blockquote></figure>'
			)
		);
		assert.deepEqual( quote.texts, [ 'Said.', 'Ann' ] );
	} );
} );

describe( 'a change nobody decided in text that went', () => {
	it( 'is told of', () => {
		// Somebody deletes a part of what somebody else moved or added.
		const source = buildDocx( {
			body:
				paragraph(
					run( 'Text' ) +
						revision(
							'ins',
							run( ' new' ) +
								revision(
									'del',
									'<w:r><w:delText> old</w:delText></w:r>',
									'w:author="Bob" w:date="2024-02-02T00:00:00Z"'
								)
						)
				) + paragraph( run( 'End.' ) ),
		} );
		const imported = toWordPress( readDocx( source ) );
		const { notes, content } = imported;
		const added = notes.find( ( { author } ) => author !== 'Bob' )!;
		const { losses } = fromWordPress( {
			...imported,
			content: content.replace( /Text<mark.*<\/mark>/, 'Text' ),
			notes: notes.map( ( note ) =>
				note === added ? { ...note, decision: 'rejected' } : note
			),
			source,
		} );
		assert.deepEqual(
			losses.map( ( { code } ) => code ),
			[ 'nested-change' ]
		);
		assert.match( losses[ 0 ].message, /Bob/ );
	} );
} );
