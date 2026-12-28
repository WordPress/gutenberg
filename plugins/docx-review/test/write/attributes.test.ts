import { strict as assert } from 'node:assert';
// The core has no build step, so its tests run in Node alone.
import { describe, it } from 'node:test';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { fromWordPress } from '../../src/core/from-wordpress.ts';
import { readDocx } from '../../src/core/read.ts';
import { toWordPress } from '../../src/core/to-wordpress.ts';
import { newProblems } from '../../src/core/write-validate.ts';
import { openPackage } from '../../src/core/zip.ts';
import { buildDocx, mark, paragraph, revision, run } from '../read/build.ts';

const REL =
	'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const item = ( text: string, level = 0, num = 1 ) =>
	paragraph(
		run( text ),
		`<w:numPr><w:ilvl w:val="${ level }"/><w:numId w:val="${ num }"/></w:numPr>`
	);
const level = ( at: number, format: string, text = `%${ at + 1 }.` ) =>
	`<w:lvl w:ilvl="${ at }"><w:start w:val="1"/><w:numFmt w:val="${ format }"/><w:lvlText w:val="${ text }"/></w:lvl>`;
const numbering = `<w:abstractNum w:abstractNumId="0">${ level(
	0,
	'decimal'
) }${ level( 1, 'decimal' ) }</w:abstractNum><w:abstractNum w:abstractNumId="1">${ level(
	0,
	'bullet',
	'•'
) }</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num><w:numIdMacAtCleanup w:val="1"/>`;
const styles = [ 2, 3 ]
	.map(
		( at ) =>
			`<w:style w:type="paragraph" w:styleId="Heading${ at }"><w:name w:val="heading ${ at }"/></w:style>`
	)
	.join( '' );
const drawing = `<w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="952500" cy="476250"/><wp:docPr id="1" name="P" descr="A cat"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="P" descr="A cat"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId5"/></pic:blipFill><pic:spPr/></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;

const build = ( body: string, parts = {} ) =>
	zipSync( {
		...unzipSync(
			buildDocx( {
				body,
				parts: { numbering, styles, ...parts },
				relationships: `<Relationship Id="rId5" Type="${ REL }/image" Target="media/a.png"/><Relationship Id="rId6" Type="${ REL }/hyperlink" Target="https://a.test/" TargetMode="External"/><Relationship Id="rId7" Type="${ REL }/numbering" Target="numbering.xml"/><Relationship Id="rId8" Type="${ REL }/styles" Target="styles.xml"/>`,
			} )
		),
		'word/media/a.png': strToU8( 'picture' ),
	} );

function edit( source: Uint8Array, change: ( content: string ) => string ) {
	const imported = toWordPress( readDocx( source ) );
	const content = change( imported.content );
	assert.notEqual( content, imported.content, 'the edit does something' );
	const { bytes, losses } = fromWordPress( { ...imported, content, source } );
	assert.deepEqual( newProblems( source, bytes ), [] );
	const files = openPackage( bytes );
	return {
		bytes,
		lost: losses.filter( ( { severity } ) => severity === 'lost' ),
		xml: files.text( 'word/document.xml' )!,
		numbering: files.text( 'word/numbering.xml' )!,
		again: toWordPress( readDocx( bytes ) ).content,
	};
}

/**
 * Its ordered lists, each with its number and first item.
 * @param content
 */
const startsOf = ( content: string ) =>
	[
		...content.matchAll(
			/<ol(?: start="(\d+)")?[^>]*><!-- wp:list-item [^>]*-->\s*<li>([^<]*)/g
		),
	].map( ( [ , start = '1', text ] ) => `${ start } ${ text }` );

const setList =
	( first: string, attributes: Record< string, unknown > ) =>
	( content: string ) =>
		content.replace(
			new RegExp(
				`<!-- wp:list (\\{[^>]*\\}) -->(?=\\s*<ol[^>]*><!-- wp:list-item [^>]*-->\\s*<li>${ first })`
			),
			( _, json ) =>
				`<!-- wp:list ${ JSON.stringify( {
					...JSON.parse( json ),
					...attributes,
				} ) } -->`
		);

describe( 'the start number of a list', () => {
	const middle = paragraph( run( 'Between.' ) );
	const source = build(
		item( 'one' ) +
			item( 'two' ) +
			middle +
			item( 'three' ) +
			item( 'inner', 1 ) +
			item( 'four' ) +
			middle +
			item( 'five' )
	);
	const before = [ '1 one', '3 three', '1 inner', '5 five' ];

	it( 'is written, and the lists that share the numbering keep theirs', () => {
		assert.deepEqual(
			startsOf( toWordPress( readDocx( source ) ).content ),
			before
		);
		for ( const [ at, text ] of [
			'one',
			'three',
			'inner',
			'five',
		].entries() ) {
			for ( const start of [ 1, 8 ] ) {
				if ( before[ at ] === `${ start } ${ text }` ) {
					continue;
				}
				const { again, lost } = edit(
					source,
					setList( text, { start } )
				);
				assert.deepEqual( lost, [] );
				assert.deepEqual(
					startsOf( again ),
					before.with( at, `${ start } ${ text }` )
				);
			}
		}
	} );

	it( 'takes a numbering of its own for the same definition', () => {
		const { xml, numbering: part } = edit(
			source,
			setList( 'three', { start: 8 } )
		);
		assert.match(
			part,
			/<w:num w:numId="3"><w:abstractNumId w:val="0"\/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="8"\/><\/w:lvlOverride><\/w:num>/
		);
		assert.ok(
			part.indexOf( 'w:numId="3"' ) < part.indexOf( 'w:numIdMac' )
		);
		assert.deepEqual(
			[ ...xml.matchAll( /<w:numId w:val="(\d+)"/g ) ].map(
				( [ , id ] ) => id
			),
			[ '1', '1', '3', '3', '3', '4' ]
		);
	} );

	it( 'is written for a list numbered by its style', () => {
		const styled = build(
			paragraph( run( 'one' ), '<w:pStyle w:val="L"/>' ) +
				paragraph( run( 'two' ), '<w:pStyle w:val="L"/>' ),
			{
				styles: '<w:style w:type="paragraph" w:styleId="L"><w:name w:val="L"/><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr></w:style>',
			}
		);
		const { again, lost } = edit( styled, setList( 'one', { start: 4 } ) );
		assert.deepEqual( lost, [] );
		assert.deepEqual( startsOf( again ), [ '4 one' ] );
	} );

	it( 'leaves the tracked changes in its items', () => {
		const tracked = build(
			paragraph(
				run( 'one' ) + revision( 'ins', run( ' more' ) ),
				'<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>'
			) +
				paragraph(
					revision( 'ins', run( 'new' ) ),
					'<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' +
						mark( 'ins' )
				) +
				item( 'two' )
		);
		const { again, lost, xml } = edit(
			tracked,
			setList( 'one', { start: 4 } )
		);
		assert.deepEqual( lost, [] );
		assert.match( startsOf( again )[ 0 ], /^4 one/ );
		assert.equal( xml.match( /<w:ins /g )!.length, 3 );
	} );

	it( 'is told of when Word has no such number', () => {
		const { lost } = edit( source, setList( 'three', { start: -2 } ) );
		assert.deepEqual(
			lost.map( ( { code } ) => code ),
			[ 'list-start' ]
		);
		assert.match( lost[ 0 ].message, /“three”/ );
	} );

	it( 'is told of when an edit has Word count on differently', () => {
		const { lost, again } = edit( source, ( content ) =>
			content.replace(
				/(?=<!-- wp:list-item [^>]*-->\s*<li>two)/,
				'<!-- wp:list-item -->\n<li>extra</li>\n<!-- /wp:list-item -->\n\n'
			)
		);
		assert.deepEqual( startsOf( again )[ 1 ], '4 three' );
		assert.deepEqual(
			lost.map( ( { code } ) => code ),
			[ 'list-number' ]
		);
		assert.match( lost[ 0 ].message, /“three” is 4 there and 3 here/ );
	} );
} );

describe( 'an attribute somebody changed', () => {
	const source = build(
		paragraph( run( 'Head' ), '<w:pStyle w:val="Heading2"/>' ) +
			paragraph( run( 'Middle' ), '<w:jc w:val="center"/>' ) +
			item( 'one' ) +
			item( 'two' ) +
			item( 'dot', 0, 2 ) +
			paragraph(
				`<w:hyperlink r:id="rId6">${ run( 'link' ) }</w:hyperlink>`
			) +
			`<w:tbl><w:tblGrid><w:gridCol w:w="900"/></w:tblGrid><w:tr><w:tc>${ paragraph(
				run( 'cell' )
			) }</w:tc></w:tr></w:tbl>` +
			paragraph( drawing ) +
			paragraph( run( 'End.' ) )
	);
	const replaced =
		( ...pairs: Array< [ string | RegExp, string ] > ) =>
		( content: string ) =>
			pairs.reduce( ( text, [ from, to ] ) => {
				const next = text.replace( from, to );
				assert.notEqual( next, text, String( from ) );
				return next;
			}, content );

	const written: Record< string, [ ( content: string ) => string, RegExp ] > =
		{
			'numbers to bullets': [
				replaced(
					[ '<!-- wp:list {"ordered":true} -->', '<!-- wp:list -->' ],
					[ '<ol', '<ul' ],
					[ '</ol>', '</ul>' ]
				),
				/<ul[^>]*><!-- wp:list-item [^>]*-->\s*<li>one/,
			],
			'bullets to numbers': [
				replaced(
					[
						/<!-- wp:list -->\s*<ul/,
						'<!-- wp:list {"ordered":true} --><ol',
					],
					[ '</ul>', '</ol>' ]
				),
				/<ol[^>]*><!-- wp:list-item [^>]*-->\s*<li>dot/,
			],
			'heading level': [
				replaced(
					[ 'wp:heading {', 'wp:heading {"level":3,' ],
					[ '<h2', '<h3' ],
					[ '</h2', '</h3' ]
				),
				/<h3[^>]*>Head/,
			],
			'alignment of a paragraph': [
				replaced(
					[ '"textAlign":"center"', '"textAlign":"right"' ],
					[ 'has-text-align-center', 'has-text-align-right' ]
				),
				/has-text-align-right">Middle/,
			],
			'alignment of a heading': [
				replaced( [
					'wp:heading {',
					'wp:heading {"style":{"typography":{"textAlign":"center"}},',
				] ),
				/<h2[^>]*has-text-align-center[^>]*>Head/,
			],
			'alignment of an image': [
				replaced( [ 'wp:image {', 'wp:image {"align":"right",' ] ),
				/wp:image \{[^>]*"align":"right"/,
			],
			'table caption': [
				replaced( [
					'</table>',
					'</table><figcaption class="wp-element-caption">Under it</figcaption>',
				] ),
				/<p><em>Under it<\/em><\/p>/,
			],
			'image size': [
				replaced(
					[ '"width":"100px"', '"width":"40px"' ],
					[ '"height":"50px"', '"height":"20px"' ],
					[ /width:100px;height:50px/, 'width:40px;height:20px' ]
				),
				/"width":"40px","height":"20px"/,
			],
			'image description': [
				replaced( [ 'alt="A cat"', 'alt="A dog"' ] ),
				/alt="A dog"/,
			],
			'link target': [
				replaced( [
					'https://a.test/',
					'https://b.test/?x=1&amp;y=2',
				] ),
				/href="https:\/\/b\.test\/\?x=1&amp;y=2">link/,
			],
		};
	for ( const [ name, [ change, expected ] ] of Object.entries( written ) ) {
		it( `is written: ${ name }`, () => {
			const { again, lost } = edit( source, change );
			assert.deepEqual( lost, [] );
			assert.match( again, expected );
		} );
	}

	it( 'is written: link of an image', () => {
		const { xml, lost } = edit(
			source,
			replaced( [ /(<img[^>]*>)/, '<a href="https://b.test/">$1</a>' ] )
		);
		assert.deepEqual( lost, [] );
		assert.match( xml, /<w:hyperlink [^>]*><w:r><w:drawing/ );
	} );

	it( 'is written: style of numbers', () => {
		for ( const [ type, format ] of [
			[ 'upper-alpha', 'upperLetter' ],
			[ 'lower-alpha', 'lowerLetter' ],
			[ 'upper-roman', 'upperRoman' ],
			[ 'lower-roman', 'lowerRoman' ],
		] ) {
			const {
				numbering: part,
				xml,
				lost,
			} = edit( source, setList( 'one', { type } ) );
			assert.deepEqual( lost, [] );
			assert.match(
				part,
				new RegExp(
					`<w:num w:numId="3">.*<w:lvl w:ilvl="0">.*<w:numFmt w:val="${ format }"/>.*</w:num>`
				)
			);
			assert.equal( xml.match( /<w:numId w:val="3"/g )!.length, 2 );
		}
	} );

	it( 'is written for a new list too', () => {
		const {
			again,
			numbering: part,
			lost,
		} = edit(
			source,
			( content ) =>
				`${ content }\n\n<!-- wp:list {"ordered":true,"start":9,"type":"upper-roman"} -->\n<ol start="9" class="wp-block-list"><!-- wp:list-item -->\n<li>nine</li>\n<!-- /wp:list-item --></ol>\n<!-- /wp:list -->`
		);
		assert.deepEqual( lost, [] );
		assert.deepEqual( startsOf( again ), [ '1 one', '9 nine' ] );
		assert.match( part, /"9"\/><w:lvl .*"upperRoman"/ );
	} );

	const told: Record< string, [ ( content: string ) => string, RegExp ] > = {
		'reversed list': [
			setList( 'one', { reversed: true } ),
			/counting down in a list/,
		],
		'wide image': [
			replaced( [ 'wp:image {', 'wp:image {"align":"wide",' ] ),
			/alignment/,
		],
		'image without a size': [
			replaced( [ '"width":"100px","height":"50px",', '' ] ),
			/image size/,
		],
		'link in a new tab': [
			replaced( [
				'href="https://a.test/"',
				'href="https://a.test/" target="_blank" rel="noreferrer noopener"',
			] ),
			/new tab/,
		],
		'color of a block': [
			replaced( [ 'wp:heading {', 'wp:heading {"textColor":"red",' ] ),
			/color/,
		],
		'proposed color': [
			replaced( [
				'"metadata":{"docx"',
				'"metadata":{"suggestion":{"type":"pending-attributes","after":{"textColor":"red"}},"docx"',
			] ),
			/color/,
		],
		'proposed start number': [
			setList( 'one', {
				metadata: {
					suggestion: {
						type: 'pending-attributes',
						after: { start: 5 },
					},
				},
			} ),
			/number a list starts with/,
		],
	};
	for ( const [ name, [ change, expected ] ] of Object.entries( told ) ) {
		it( `is told of: ${ name }`, () => {
			const { lost } = edit( source, change );
			assert.deepEqual(
				lost.map( ( { code } ) => code ),
				[ 'block-settings' ]
			);
			assert.match( lost[ 0 ].message, expected );
		} );
	}
} );
