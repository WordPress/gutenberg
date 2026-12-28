/**
 * Nothing from a file may make a browser contact another host by itself: no
 * address in the post but behind a link, no embed, and no shortcode.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { fromWordPress } from '../../src/core/from-wordpress.ts';
import { readDocx } from '../../src/core/read.ts';
import { resolve } from '../../src/core/resolve.ts';
import { toWordPress } from '../../src/core/to-wordpress.ts';
import type { WordPressImport } from '../../src/core/types.ts';
import { openPackage } from '../../src/core/zip.ts';
import { buildDocx, mark, paragraph, revision, run } from '../read/build.ts';
import { change, doc, item, paragraph as para, text } from './fixtures.ts';

const DECISIONS = [ 'accept', 'reject' ] as const;
const REL =
	'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/**
 * What WordPress or a browser would load: addresses in attributes, styles and
 * block attributes, then what WP_Embed::autoembed() and the shortcodes match.
 *
 * @param post
 */
function loadedBy( post: Pick< WordPressImport, 'content' | 'footnotes' > ) {
	const found: string[] = [];
	for ( const html of [
		post.content,
		...post.footnotes.map( ( { content } ) => content ),
	] ) {
		for ( const pattern of [
			/<[a-z][^>]*\s(?:src|srcset|poster|data|background|action|style)=(?:"(?:(?!docx-media:)[^"]*?)(?:\/\/|url\()[^"]*"|'[^']*(?:\/\/|url\()[^']*')/gi,
			/<(?:iframe|object|embed|script|link|video|audio|source|svg)\b/gi,
			/<p(?: [^>]*)?>\s*https?:\/\/[^\s<>"]+\s*<\/p>/gi,
			/^\s*https?:\/\/[^\s<>"]+\s*$/gim,
			/\[(?:embed|video|audio|playlist)\b/gi,
			/\[[a-z][\w-]*\s[^\]<]*\/\/[^\]]*\]/gi,
			/\[\/[a-z]/gi,
		] ) {
			found.push( ...( html.match( pattern ) ?? [] ) );
		}
		for ( const [ , json ] of html.matchAll(
			/<!-- wp:\S+ (\{.*?\}) \/?-->/g
		) ) {
			if ( /\/\/|url\(/i.test( json ) ) {
				found.push( json );
			}
		}
	}
	return found;
}

const drawing = ( id: string, alt = 'A &quot;cat&quot;' ) =>
	`<w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="952500" cy="476250"/><wp:docPr id="1" name="P" descr="${ alt }"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="P"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip ${ id }/></pic:blipFill><pic:spPr/></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
const vml = `<w:r><w:pict><v:shape xmlns:v="urn:schemas-microsoft-com:vml" alt="Old" style="width:90pt;height:60pt"><v:imagedata r:id="rP1"/></v:shape></w:pict></w:r>`;
const ADDRESS = 'https://tracker.example/pixel.png';
const relationships = `<Relationship Id="rP1" Type="${ REL }/image" Target="${ ADDRESS }" TargetMode="External"/>`;
const picture = drawing( 'r:link="rP1"' );
const cell = ( content: string ) =>
	`<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="900"/></w:tblGrid><w:tr><w:tc>${ content }</w:tc></w:tr></w:tbl>`;
const end = paragraph( run( 'End.' ) );

describe( 'a picture the file only links to', () => {
	for ( const [ name, body, parts = {} ] of [
		[ 'on its own', paragraph( picture ) ],
		[ 'embedded by an address', paragraph( drawing( 'r:embed="rP1"' ) ) ],
		[ 'in text', paragraph( run( 'A ' ) + picture + run( ' b' ) ) ],
		[ 'of an old drawing', paragraph( vml ) ],
		[ 'in a cell', cell( paragraph( picture ) ) ],
		[ 'that was added', paragraph( revision( 'ins', picture ) ) ],
		[ 'that was removed', paragraph( revision( 'del', picture ) ) ],
		[
			'in a field',
			paragraph(
				`<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> INCLUDEPICTURE "${ ADDRESS }" \\d </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>${ picture }<w:r><w:fldChar w:fldCharType="end"/></w:r>`
			),
		],
	] as Array< [ string, string, Record< string, string >? ] > ) {
		it( `is not loaded, and stays in the file: ${ name }`, () => {
			const source = buildDocx( {
				body:
					body +
					paragraph(
						revision( 'ins', run( 'New' ) ),
						mark( 'ins' )
					) +
					end,
				parts,
				relationships,
			} );
			const imported = toWordPress( readDocx( source ) );
			assert.deepEqual( loadedBy( imported ), [] );
			assert.match(
				imported.content,
				/<small class="docx-placeholder docx-linked-picture">\[(?:A "cat"|Old|Image)\]<\/small>/
			);
			// One notice, with the host in it.
			const about = imported.losses.filter( ( { code, message } ) =>
				/image|picture|external/.test( code + message )
			);
			assert.deepEqual(
				about.map( ( { code } ) => code ),
				[ 'external-content' ]
			);
			assert.match( about[ 0 ].message, /tracker\.example/ );

			const { media } = imported;
			assert.deepEqual(
				fromWordPress( { ...imported, source, media } ).bytes,
				source
			);
			// The paragraph below is decided, not the picture.
			const decided = imported.notes.filter(
				( { kind, payload } ) =>
					kind === 'suggestion' &&
					JSON.stringify( payload ).includes( 'New' )
			);
			assert.ok( decided.length );
			for ( const decision of DECISIONS ) {
				const ids = decided.map( ( { id } ) => id );
				const { bytes, losses } = fromWordPress( {
					...resolve(
						imported,
						Object.fromEntries(
							ids.map( ( id ) => [ id, decision ] )
						)
					),
					notes: imported.notes.map( ( note ) => ( {
						...note,
						...( ids.includes( note.id ) && {
							decision: `${ decision }ed` as const,
						} ),
					} ) ),
					source,
					media,
				} );
				const files = openPackage( bytes );
				assert.ok(
					files
						.text( 'word/_rels/document.xml.rels' )!
						.includes( ADDRESS )
				);
				assert.match(
					files.text( 'word/document.xml' )!,
					/r:(?:link|embed|id)="rP1"/
				);
				assert.ok(
					losses.every( ( { code } ) => code !== 'export-differs' )
				);
			}
		} );
	}

	it( 'is not loaded in a footnote', () => {
		const files = unzipSync(
			buildDocx( {
				body: paragraph(
					run( 'x' ) + '<w:r><w:footnoteReference w:id="2"/></w:r>'
				),
				parts: {
					footnotes: `<w:footnote w:id="2">${ paragraph(
						run( 'Note ' ) + picture
					) }</w:footnote>`,
				},
			} )
		);
		// Footnotes have relationships of their own.
		files[ 'word/_rels/footnotes.xml.rels' ] = strToU8(
			`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${ relationships }</Relationships>`
		);
		const source = zipSync( files );
		const imported = toWordPress( readDocx( source ) );
		assert.match(
			imported.footnotes[ 0 ].content,
			/docx-linked-picture">\[A "cat"\]/
		);
		assert.deepEqual( loadedBy( imported ), [] );
		assert.match(
			imported.losses.find( ( { code } ) => code === 'external-content' )!
				.message,
			/tracker\.example/
		);
		assert.deepEqual(
			fromWordPress( { ...imported, source } ).bytes,
			source
		);
	} );

	it( 'on a local drive is reported as missing', () => {
		const { content, losses } = toWordPress(
			doc( [
				para( [
					{
						type: 'image',
						image: { externalUrl: 'file:///C:/a.png' },
						changes: [],
						format: {},
						comments: [],
					},
				] ),
			] )
		);
		assert.match( content, /<small class="docx-placeholder">\[Image\]/ );
		assert.deepEqual(
			losses.map( ( { code } ) => code ),
			[ 'image-missing' ]
		);
	} );
} );

describe( 'text WordPress would act on', () => {
	const URL = 'https://video.example/watch?v=1';
	const plain = ( { content }: { content: string } ) =>
		content.replace( /<!--.*?-->|<[^>]+>|&nbsp;|\s+/g, '' );

	it( 'is found by the check in these tests', () => {
		for ( const content of [
			`<p>${ URL }</p>`,
			`<p class="a"> ${ URL } </p>`,
			`<p>a [video src="${ URL }"]</p>`,
			`<p>[embed]</p>`,
			`<img src="${ URL }"/>`,
			`<p style="background:url(x)">a</p>`,
			`<!-- wp:cover {"url":"${ URL }"} -->`,
		] ) {
			assert.ok( loadedBy( { content, footnotes: [] } ).length, content );
		}
	} );

	it( 'makes no embed and runs no shortcode', () => {
		for ( const value of [
			URL,
			` ${ URL } `,
			`[embed]${ URL }[/embed]`,
			`See [video src="${ URL }"] here`,
			`[[audio mp3="${ URL }"]]`,
			`[iframe src="${ URL }"]`,
		] ) {
			for ( const block of [
				para( [ value ] ),
				item( 0, [ value ] ),
				para( [ value ], { format: { heading: 2 } } ),
			] ) {
				const post = toWordPress( doc( [ block ] ) );
				assert.deepEqual( loadedBy( post ), [], value );
				assert.equal( plain( post ), value.replace( /\s+/g, '' ) );
			}
		}
	} );

	it( 'is no shortcode over several paragraphs', () => {
		const post = toWordPress(
			doc( [
				para( [ '[iframe]' ] ),
				para( [ URL ] ),
				para( [ '[/iframe]' ] ),
			] )
		);
		assert.deepEqual( loadedBy( post ), [] );
	} );

	it( 'does not come out of a decision', () => {
		const changes = [
			change( 'r1', 'insert' ),
			change( 'r2', 'delete', 'Bob' ),
		];
		for ( const parts of [
			[ text( 'See ', [ 'r1' ] ), URL, text( ' now', [ 'r2' ] ) ],
			[ 'ht', text( 'x y', [ 'r1' ] ), URL.slice( 2 ) ],
			[ 'https:/', text( ' z ', [ 'r2' ] ), URL.slice( 7 ) ],
			[ 'https:', text( '/', [ 'r1' ] ), URL.slice( 7 ) ],
			[ '[', text( 'no ', [ 'r2' ] ), `video src="${ URL }"]` ],
		] ) {
			const imported = toWordPress( doc( [ para( parts ) ], changes ) );
			const ids = imported.notes.map( ( { id } ) => id );
			for ( let mix = 0; mix < 2 ** ids.length; mix++ ) {
				const post = resolve(
					imported,
					Object.fromEntries(
						ids.map( ( id, at ) => [
							id,
							DECISIONS[ Math.floor( mix / 2 ** at ) % 2 ],
						] )
					)
				);
				assert.deepEqual( loadedBy( post ), [] );
			}
		}
	} );

	it( 'is left alone where nothing is loaded', () => {
		for ( const value of [
			`See ${ URL } for more`,
			'[Company name] and [1]',
			'and/or: 1/2',
		] ) {
			assert.doesNotMatch(
				toWordPress( doc( [ para( [ value ] ) ] ) ).content,
				/docx-literal/
			);
		}
	} );

	it( 'is written back without a trace', () => {
		const source = buildDocx( {
			body: paragraph( run( URL ) ) + paragraph( run( 'Text' ) ),
		} );
		const imported = toWordPress( readDocx( source ) );
		assert.match( imported.content, /docx-literal/ );
		const { bytes, losses } = fromWordPress( {
			...imported,
			content: imported.content.replace( 'watch', 'look' ),
			source,
		} );
		assert.deepEqual( losses, [] );
		const xml = openPackage( bytes ).text( 'word/document.xml' )!;
		assert.ok(
			xml
				.replace( /<[^>]+>/g, '' )
				.includes( URL.replace( 'watch', 'look' ) )
		);
		assert.doesNotMatch( xml, /docx-literal|hyperlink/ );
	} );
} );

const corpus = process.env.DOCX_CORPUS;
const sample = join( import.meta.dirname, '../../trial/sample.docx' );
const files = [
	...( existsSync( sample ) ? [ sample ] : [] ),
	...( corpus && existsSync( corpus )
		? readdirSync( corpus )
				.filter( ( name ) => name.endsWith( '.docx' ) )
				.map( ( name ) => join( corpus, name ) )
		: [] ),
];

it( 'no file has the post load anything, whatever is decided', () => {
	for ( const file of files ) {
		const imported = toWordPress(
			readDocx( new Uint8Array( readFileSync( file ) ) )
		);
		assert.deepEqual( loadedBy( imported ), [], file );
		for ( const decision of DECISIONS ) {
			const post = resolve(
				imported,
				Object.fromEntries(
					imported.notes.map( ( { id } ) => [ id, decision ] )
				)
			);
			assert.deepEqual( loadedBy( post ), [], file );
		}
	}
} );
