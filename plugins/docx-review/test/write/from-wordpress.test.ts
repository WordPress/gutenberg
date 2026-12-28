import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// The core has no build step, so its tests run in Node alone.
import { describe, it } from 'node:test';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { fromWordPress } from '../../src/core/from-wordpress.ts';
import { outlineOf } from '../../src/core/outline.ts';
import { readDocx } from '../../src/core/read.ts';
import { resolve } from '../../src/core/resolve.ts';
import { toWordPress } from '../../src/core/to-wordpress.ts';
import type {
	NoteSpec,
	WordPressExportInput,
	WordPressImport,
} from '../../src/core/types.ts';
import { openPackage } from '../../src/core/zip.ts';
import {
	buildDocx,
	BY,
	mark,
	paragraph,
	revision,
	run,
} from '../read/build.ts';
import { newProblems, validatePackage } from '../../src/core/write-validate.ts';

const DATE = '2026-02-03T04:05:06Z';

function suggestion( id: number, extra: Partial< NoteSpec > = {} ): NoteSpec {
	return {
		id,
		kind: 'suggestion',
		author: 'Bea',
		date: DATE,
		text: '',
		word: { wordIds: [], author: extra.author ?? 'Bea' },
		...extra,
	};
}

function comment( id: number, text: string, extra: Partial< NoteSpec > = {} ) {
	return suggestion( id, { kind: 'comment', text, ...extra } );
}

/**
 * Exports, and checks the package on the way.
 * @param input
 */
function save( input: WordPressExportInput ) {
	const { bytes, losses } = fromWordPress( input );
	const problems = input.source
		? newProblems( input.source, bytes )
		: validatePackage( bytes );
	assert.deepEqual( problems, [] );
	const files = openPackage( bytes );
	return {
		bytes,
		lost: losses.filter( ( { severity } ) => severity === 'lost' ),
		doc: readDocx( bytes ),
		files,
		xml: files.text( 'word/document.xml' )!,
	};
}

function edit(
	source: Uint8Array,
	change: ( content: string ) => string,
	notes: NoteSpec[] = [],
	extra: Partial< WordPressExportInput > = {}
) {
	const imported = toWordPress( readDocx( source ) );
	const content = change( imported.content );
	assert.notEqual( content, imported.content, 'the edit does something' );
	return save( {
		content,
		notes: [ ...imported.notes, ...notes ],
		footnotes: imported.footnotes,
		media: imported.media,
		source,
		...extra,
	} );
}

const texts = ( bytes: Uint8Array, how: 'accept' | 'reject' ) =>
	outlineOf( readDocx( bytes ), how ).nodes.map( ( node ) =>
		node.type === 'paragraph'
			? node.text
			: node.rows.map( ( row ) => row.map( ( { text } ) => text ) )
	);

const decide = ( imported: WordPressImport, how: 'accept' | 'reject' ) =>
	resolve(
		imported,
		Object.fromEntries(
			imported.notes
				.filter( ( { kind } ) => kind === 'suggestion' )
				.map( ( { id } ) => [ id, how ] )
		)
	);

const block = ( text: string, attributes = '' ) =>
	`<!-- wp:paragraph${ attributes && ` ${ attributes }` } -->\n<p>${ text }</p>\n<!-- /wp:paragraph -->`;
const one = paragraph( run( 'One two three.' ) );
const two = paragraph( run( 'Second.', '<w:b/>' ), '<w:jc w:val="center"/>' );
const plain = buildDocx( { body: one + two } );

describe( 'fromWordPress', () => {
	it( 'gives back the same file when nothing changed', () => {
		const { content, notes, footnotes } = toWordPress( readDocx( plain ) );
		const { bytes } = fromWordPress( {
			content,
			notes,
			footnotes,
			source: plain,
		} );
		assert.deepEqual( bytes, plain );
	} );

	it( 'leaves other paragraphs alone in an edited file', () => {
		const { xml, bytes } = edit( plain, ( content ) =>
			content.replace( 'One two', 'One and two' )
		);
		assert.ok( xml.includes( two ) );
		assert.equal( texts( bytes, 'accept' )[ 0 ], 'One and two three.' );
	} );

	it( 'writes new suggestions as tracked changes', () => {
		const { bytes, xml, doc } = edit(
			plain,
			( content ) =>
				content
					.replace(
						'two',
						'<mark class="wp-suggestion-del" data-suggestion-id="901">two</mark><mark class="wp-suggestion-add" data-suggestion-id="902">2</mark>'
					)
					.replace(
						'Second',
						'<mark class="wp-suggestion-format" data-suggestion-id="903"><em>Second</em></mark>'
					),
			[ suggestion( 901 ), suggestion( 902 ), suggestion( 903 ) ]
		);
		assert.deepEqual( texts( bytes, 'accept' ), [
			'One 2 three.',
			'Second.',
		] );
		assert.deepEqual( texts( bytes, 'reject' ), [
			'One two three.',
			'Second.',
		] );
		assert.match( xml, /<w:delText[^>]*>two</ );
		assert.match( xml, /<w:rPrChange [^>]*w:author="Bea"/ );
		for ( const { author, date } of Object.values( doc.changes ) ) {
			assert.deepEqual( [ author, date ], [ 'Bea', DATE ] );
		}
	} );

	it( 'writes proposed new and removed blocks', () => {
		const insert =
			'{"metadata":{"suggestion":{"type":"pending-insert","commentId":901}}}';
		const { bytes } = edit(
			plain,
			( content ) =>
				content
					.replace(
						/(<!-- \/wp:paragraph -->)/,
						`$1\n\n${ block( 'New here.', insert ) }`
					)
					.replace(
						/"metadata":\{(?=[^>]*>\s*<p[^>]*><strong>Second)/,
						'"metadata":{"suggestion":{"type":"pending-remove","commentId":902},'
					),
			[ suggestion( 901 ), suggestion( 902 ) ]
		);
		assert.deepEqual( texts( bytes, 'accept' ), [
			'One two three.',
			'New here.',
		] );
		assert.deepEqual( texts( bytes, 'reject' ), [
			'One two three.',
			'Second.',
		] );
	} );

	it( 'writes comments, replies and resolved threads', () => {
		const { doc, files } = edit(
			plain,
			( content ) =>
				content.replace(
					'two',
					'<mark data-id="901" class="wp-note">two</mark>'
				),
			[
				comment( 901, 'Is this right?', { resolved: true } ),
				comment( 902, 'Yes.', { parent: 901, author: 'Cy' } ),
			]
		);
		const [ first, reply ] = doc.comments;
		assert.deepEqual(
			[ first.author, first.date, first.resolved ],
			[ 'Bea', DATE, true ]
		);
		assert.equal( reply.author, 'Cy' );
		assert.equal( reply.parentId, first.id );
		for ( const name of [
			'comments',
			'commentsExtended',
			'commentsIds',
			'people',
		] ) {
			assert.ok( files.has( `word/${ name }.xml` ), name );
		}
	} );

	it( 'adds, edits and removes footnotes', () => {
		const anchor = ( id: string ) =>
			`<sup data-fn="${ id }" class="fn"><a href="#${ id }" id="${ id }-link">1</a></sup>`;
		const added = edit(
			plain,
			( content ) => content.replace( 'two', `two${ anchor( 'abc' ) }` ),
			[],
			{ footnotes: [ { id: 'abc', content: 'A <em>new</em> note.' } ] }
		);
		assert.equal( added.doc.footnotes.length, 1 );
		const outline = outlineOf( added.doc, 'accept' );
		assert.match( JSON.stringify( outline ), /A new note\./ );

		const imported = toWordPress( added.doc );
		const edited = save( {
			...imported,
			footnotes: imported.footnotes.map( ( note ) => ( {
				...note,
				content: note.content.replace( 'new', 'changed' ),
			} ) ),
			source: added.bytes,
		} );
		assert.match( edited.files.text( 'word/footnotes.xml' )!, /changed/ );
		assert.equal( edited.xml, added.xml );

		const removed = save( {
			...imported,
			content: imported.content.replace( /<sup.*?<\/sup>/, '' ),
			footnotes: [],
			source: added.bytes,
		} );
		assert.equal( removed.doc.footnotes.length, 0 );
	} );

	it( 'drops the text of a footnote that was rejected', () => {
		const source = buildDocx( {
			body: paragraph(
				run( 'Text' ) +
					revision(
						'ins',
						'<w:r><w:footnoteReference w:id="1"/></w:r>'
					)
			),
			parts: {
				footnotes: `<w:footnote w:id="1">${ paragraph(
					run( 'Proposed.' )
				) }</w:footnote>`,
			},
			relationships:
				'<Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes" Target="footnotes.xml"/>',
		} );
		const { content, notes, footnotes } = decide(
			toWordPress( readDocx( source ) ),
			'reject'
		);
		const { files } = save( { content, notes, footnotes, source } );
		assert.doesNotMatch( files.text( 'word/footnotes.xml' )!, /Proposed/ );
	} );

	it( 'keeps small letters a style shows as capitals', () => {
		const caps = run( 'Small Letters', '<w:caps/>' );
		const source = buildDocx( {
			body: paragraph( caps + run( ' and more' ) ) + paragraph( caps ),
		} );
		const { content } = toWordPress( readDocx( source ) );
		assert.match( content, /SMALL LETTERS/ );
		const { xml } = edit( source, ( post ) =>
			post.replace( 'and more', 'and much more' )
		);
		assert.equal( xml.split( caps ).length, 3 );
		assert.doesNotMatch( xml, /SMALL/ );
	} );

	it( 'does not write letters in the symbol font next to them', () => {
		const source = buildDocx( {
			body: paragraph(
				run( 'a', '<w:rFonts w:ascii="Symbol" w:hAnsi="Symbol"/>' )
			),
		} );
		const { bytes } = edit( source, ( content ) =>
			content.replace( 'α', 'α alpha' )
		);
		assert.deepEqual( texts( bytes, 'accept' ), [ 'α alpha' ] );
	} );

	it( 'writes text with a line break in the XML once', () => {
		const source = buildDocx( {
			body: '<w:p><w:r><w:t xml:space="preserve">\nSome words here</w:t></w:r></w:p>',
		} );
		const { xml } = edit( source, ( content ) =>
			content.replace( 'words', 'more words' )
		);
		assert.equal( xml.split( 'here' ).length, 2 );
	} );

	it( 'turns only its own no-break spaces back into spaces', () => {
		const kept = run( '\u00a0real\u00a0' );
		const source = buildDocx( {
			body:
				paragraph( run( ' edge ' ) ) +
				paragraph( kept ) +
				paragraph( run( 'x' ) ),
		} );
		const { xml } = edit( source, ( content ) =>
			content
				.replace(
					/(?:&nbsp;|\s)*edge(?:&nbsp;|\s)*/,
					'&nbsp;edges&nbsp;'
				)
				.replace( 'real', 'really' )
				.replace( '>x<', '>&nbsp;a&nbsp;b x&nbsp;<' )
		);
		const lines = [ ...xml.matchAll( /<w:p[ >].*?<\/w:p>/g ) ].map(
			( [ line ] ) => line.replace( /<[^>]+>/g, '' )
		);
		assert.deepEqual( lines, [
			' edges ',
			'\u00a0really\u00a0',
			' a\u00a0b x ',
		] );
		assert.match( xml, /xml:space="preserve"> / );
	} );

	it( 'edits tables that touch in the file each in its own place', () => {
		const table = ( ...rows: string[] ) =>
			`<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="100"/></w:tblGrid>${ rows
				.map(
					( text ) =>
						`<w:tr><w:tc><w:tcPr><w:tcW w:w="100" w:type="dxa"/></w:tcPr>${ paragraph(
							run( text )
						) }</w:tc></w:tr>`
				)
				.join( '' ) }</w:tbl>`;
		const source = buildDocx( {
			body: `${ table( 'top' ) }<w:bookmarkStart w:id="5" w:name="b"/><w:bookmarkEnd w:id="5"/>${ table(
				'low',
				'end'
			) }${ paragraph( '' ) }`,
		} );
		const { xml, bytes } = edit( source, ( content ) =>
			content.replace( 'low', 'lower' )
		);
		assert.ok( xml.includes( table( 'top' ) ) );
		assert.equal( xml.split( '<w:tbl>' ).length, 3 );
		assert.deepEqual( texts( bytes, 'accept' )[ 0 ], [
			[ 'top' ],
			[ 'lower' ],
			[ 'end' ],
		] );
		const without = edit( source, ( content ) =>
			content.replace( /<tr>(?:(?!<\/tr>).)*top.*?<\/tr>/s, '' )
		);
		assert.equal( without.xml.split( '<w:tbl>' ).length, 2 );
		assert.match( without.xml, /w:name="b"/ );
	} );

	it( 'matches Turkish capitals with the letters in the file', () => {
		const caps = ( lang: string ) =>
			run( 'istanbul ırmak', `<w:caps/><w:lang w:val="${ lang }"/>` );
		const source = buildDocx( {
			body: paragraph(
				caps( 'tr-TR' ) + caps( 'en-US' ) + run( ' end' )
			),
		} );
		const { xml } = edit( source, ( content ) =>
			content.replace( ' end', ' the end' )
		);
		assert.ok( xml.includes( caps( 'tr-TR' ) + caps( 'en-US' ) ) );
	} );

	it( 'moves a block without changing it', () => {
		const third = paragraph( run( 'Third.' ), '<w:keepNext/>' );
		const source = buildDocx( { body: one + two + third } );
		const { xml, bytes } = edit( source, ( content ) => {
			const [ a, b, c ] = content.split( /\n\n(?=<!-- wp:)/ );
			return [ c, a, b ].join( '\n\n' );
		} );
		assert.deepEqual( texts( bytes, 'accept' ), [
			'Third.',
			'One two three.',
			'Second.',
		] );
		for ( const xmlOf of [ one, two, third ] ) {
			assert.ok( xml.includes( xmlOf ) );
		}
	} );

	it( 'joins the halves of an accepted merge like Word', () => {
		const source = buildDocx( {
			body:
				paragraph(
					run( 'Start ' ),
					`<w:jc w:val="left"/>${ mark( 'del' ) }`
				) + paragraph( run( 'end.' ), '<w:jc w:val="right"/>' ),
		} );
		const { content, notes, footnotes } = decide(
			toWordPress( readDocx( source ) ),
			'accept'
		);
		const { xml, bytes } = save( { content, notes, footnotes, source } );
		assert.deepEqual( texts( bytes, 'accept' ), [ 'Start end.' ] );
		assert.match( xml, /w:val="right"/ );
		assert.doesNotMatch( xml, /w:val="left"/ );
	} );

	it( 'keeps undecided changes to the letter', () => {
		const ins = revision( 'ins', run( 'new ' ) );
		const del = revision(
			'del',
			'<w:r><w:delText xml:space="preserve">old </w:delText></w:r>'
		);
		const source = buildDocx( {
			body:
				paragraph( ins + run( 'text' ) ) +
				paragraph( del + run( 'end' ) ),
		} );
		const imported = toWordPress( readDocx( source ) );
		const [ first ] = imported.notes;
		const { content, notes, footnotes } = resolve( imported, {
			[ first.id ]: 'accept',
		} );
		const { xml } = save( { content, notes, footnotes, source } );
		assert.doesNotMatch( xml, /<w:ins / );
		assert.ok( xml.includes( del ) );
	} );

	it( 'writes a paragraph that is joined with the next one once', () => {
		// The first paragraph's mark is inserted and deleted again.
		const source = buildDocx( {
			body:
				paragraph( run( 'Before.' ), mark( 'ins' ) ) +
				paragraph(
					revision( 'ins', run( 'Added one. ' ) ),
					mark( 'ins' ).replace(
						'</w:rPr>',
						`<w:del w:id="88" ${ BY }/></w:rPr>`
					)
				) +
				paragraph( revision( 'ins', run( 'Added two.' ) ) ),
		} );
		const imported = toWordPress( readDocx( source ) );
		const ids = imported.notes.map( ( { id } ) => id );
		// Every way to decide some of the changes and leave the others.
		for ( let i = 0; i < 3 ** ids.length; i++ ) {
			const how = ids.flatMap( ( id, at ) => {
				const choice = Math.floor( i / 3 ** at ) % 3;
				return choice
					? [ [ id, choice === 1 ? 'accept' : 'reject' ] ]
					: [];
			} );
			const { content, notes, footnotes } = resolve(
				imported,
				Object.fromEntries( how )
			);
			const { lost, xml } = save( { content, notes, footnotes, source } );
			assert.deepEqual( lost, [], JSON.stringify( how ) );
			assert.ok( xml.split( 'Added one' ).length <= 2 );
		}
	} );

	it( 'edits cells, rows and columns of a table', () => {
		const cell = ( text: string ) =>
			`<w:tc><w:tcPr><w:tcW w:w="100" w:type="dxa"/></w:tcPr>${ paragraph(
				run( text )
			) }</w:tc>`;
		const row = ( ...cells: string[] ) =>
			`<w:tr>${ cells.map( cell ).join( '' ) }</w:tr>`;
		const source = buildDocx( {
			body: `<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="100"/><w:gridCol w:w="100"/></w:tblGrid>${ row(
				'a',
				'b'
			) }${ row( 'c', 'd' ) }</w:tbl>${ paragraph( '' ) }`,
		} );
		const changed = edit( source, ( content ) =>
			content.replace( '>d<', '>dd<' )
		);
		assert.ok( changed.xml.includes( row( 'a', 'b' ) ) );
		const longer = edit( source, ( content ) =>
			content.replace(
				'</tr></tbody>',
				'</tr><tr><td>e</td><td>f</td></tr></tbody>'
			)
		);
		assert.deepEqual( texts( longer.bytes, 'accept' )[ 0 ], [
			[ 'a', 'b' ],
			[ 'c', 'd' ],
			[ 'e', 'f' ],
		] );
		assert.ok( longer.xml.includes( row( 'a', 'b' ) + row( 'c', 'd' ) ) );
		const proposed = edit(
			source,
			( content ) =>
				content.replace(
					'</tr></tbody>',
					`</tr><tr>${ [ 'e', 'f' ]
						.map(
							( text ) =>
								`<td><mark class="wp-suggestion-add" data-suggestion-id="901" data-suggestion-scope="row">${ text }</mark></td>`
						)
						.join( '' ) }</tr></tbody>`
				),
			[ suggestion( 901 ) ]
		);
		assert.equal( texts( proposed.bytes, 'accept' )[ 0 ].length, 3 );
		assert.equal( texts( proposed.bytes, 'reject' )[ 0 ].length, 2 );
	} );

	it( 'adds headings, lists, links and pictures', () => {
		const png = new Uint8Array( [
			0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10,
		] );
		const { doc, files, lost } = edit(
			plain,
			( content ) =>
				`${ content }\n\n<!-- wp:heading {"level":3} -->\n<h3 class="wp-block-heading">Head</h3>\n<!-- /wp:heading -->\n\n<!-- wp:list {"ordered":true} -->\n<ol class="wp-block-list"><!-- wp:list-item -->\n<li>First<!-- wp:list -->\n<ul class="wp-block-list"><!-- wp:list-item -->\n<li>Inner</li>\n<!-- /wp:list-item --></ul>\n<!-- /wp:list --></li>\n<!-- /wp:list-item --></ol>\n<!-- /wp:list -->\n\n${ block(
					'A <a href="https://example.org/?a=1&amp;b=2">link</a>'
				) }\n\n<!-- wp:image {"id":5} -->\n<figure class="wp-block-image"><img src="https://example.org/p.png" alt="Dot" class="wp-image-5"/></figure>\n<!-- /wp:image -->`,
			[],
			{
				media: {
					'https://example.org/p.png': {
						part: 'p.png',
						bytes: png,
						contentType: 'image/png',
					},
				},
			}
		);
		const kinds = outlineOf( doc, 'accept' ).nodes.map( ( node ) =>
			node.type === 'paragraph' ? [ node.kind, node.level ] : []
		);
		assert.deepEqual( kinds.slice( 2, 5 ), [
			[ 'h3', undefined ],
			[ 'li', 0 ],
			[ 'li', 1 ],
		] );
		assert.deepEqual(
			doc.blocks.flatMap( ( item ) =>
				item.type === 'paragraph' && item.format.list
					? [ item.format.list.ordered ]
					: []
			),
			[ true, false ]
		);
		assert.match(
			files.text( 'word/_rels/document.xml.rels' )!,
			/https:\/\/example\.org\/\?a=1&amp;b=2/
		);
		assert.deepEqual( lost, [] );
		assert.ok( Object.keys( doc.media ).length, 'the picture is there' );
	} );

	describe( 'with a picture', () => {
		const png = ( size: number ) =>
			new Uint8Array( [
				0x89,
				0x50,
				0x4e,
				0x47,
				13,
				10,
				26,
				10,
				0,
				0,
				0,
				13,
				73,
				72,
				68,
				82,
				0,
				0,
				0,
				size,
				0,
				0,
				0,
				size,
				8,
				0,
				0,
				0,
				0,
			] );
		const drawing = `<w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="952500" cy="476250"/><wp:docPr id="1" name="P" descr="A cat"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="P" descr="A cat"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId8"/><a:srcRect l="1000"/></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="952500" cy="476250"/></a:xfrm></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
		const source = zipSync( {
			...unzipSync(
				buildDocx( {
					body: paragraph( drawing ) + one,
					relationships:
						'<Relationship Id="rId8" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>',
				} )
			),
			'word/media/image1.png': png( 5 ),
		} );
		const upload = 'https://example.org/wp-content/uploads/image1-3.png';
		const uploaded = ( content: string ) =>
			content.replace( /docx-media:[^"]+/, upload );

		it( 'keeps one that was only uploaded', () => {
			assert.match(
				toWordPress( readDocx( source ) ).content,
				/wp:image/
			);
			const { bytes, lost } = edit( source, uploaded );
			assert.deepEqual( bytes, source );
			assert.deepEqual( lost, [] );
		} );

		it( 'tells apart several, some without an address', () => {
			// The first two show the same picture.
			const parts = [ 1, 1, 2, 3 ];
			const several = zipSync( {
				...unzipSync(
					buildDocx( {
						body: parts
							.map( ( part ) =>
								paragraph(
									drawing.replace( 'rId8', `rId${ part }` )
								)
							)
							.join( '' ),
						relationships: [ 1, 2, 3 ]
							.map(
								( part ) =>
									`<Relationship Id="rId${ part }" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${ part }.png"/>`
							)
							.join( '' ),
					} )
				),
				'word/media/image1.png': png( 1 ),
				'word/media/image2.png': png( 2 ),
				'word/media/image3.png': png( 3 ),
			} );
			const addressOf = ( part: number ) =>
				`https://example.org/files/upload-${ part }.png`;
			const media = Object.fromEntries(
				[ 1, 2, 3 ].map( ( part ) => [
					addressOf( part ),
					{
						part: `image${ part }.png`,
						bytes: png( part ),
						contentType: 'image/png',
					},
				] )
			);
			// Every choice of pictures whose upload failed.
			for ( let failed = 0; failed < 16; failed++ ) {
				let place = 0;
				const { bytes, lost } = edit(
					several,
					( content ) =>
						content.replace( /docx-media:[^"]+/g, () => {
							const at = place++;
							return Math.floor( failed / 2 ** at ) % 2
								? ''
								: addressOf( parts[ at ] );
						} ),
					[],
					{ media }
				);
				assert.equal( place, 4 );
				assert.deepEqual( bytes, several );
				assert.deepEqual( lost, [] );
			}
		} );

		it( 'notices another one with the same description', () => {
			const address =
				'https://example.org/wp-content/uploads/image1-9.png';
			const replaced = ( content: string ) =>
				uploaded( content ).replace( upload, address );
			const { bytes, xml, files } = edit( source, replaced, [], {
				media: {
					[ address ]: {
						part: 'image1-9.png',
						bytes: png( 7 ),
						contentType: 'image/png',
					},
				},
			} );
			assert.doesNotMatch( xml, /rId8/ );
			const [ image ] = Object.values( readDocx( bytes ).media ).filter(
				( item ) => item.bytes[ 19 ] === 7
			);
			assert.ok( image );
			assert.ok( files.has( 'word/media/image1.png' ) );
		} );

		it( 'says when a new picture is only linked', () => {
			const { lost, xml } = edit( source, ( content ) =>
				content.replace(
					/docx-media:[^"]+/,
					'https://example.org/dog.png'
				)
			);
			assert.deepEqual(
				lost.map( ( { code } ) => code ),
				[ 'image-linked' ]
			);
			assert.doesNotMatch( xml, /rId8/ );
		} );

		it( 'changes size and description in the drawing of the file', () => {
			const { xml } = edit( source, ( content ) =>
				uploaded( content )
					.replace( 'alt="A cat"', 'alt="Two &quot;cats&quot;"' )
					.replace( /100px/g, '200px' )
					.replace( /50px/g, '100px' )
			);
			assert.match( xml, /<wp:extent cx="1905000" cy="952500"\/>/ );
			assert.match( xml, /<a:ext cx="1905000" cy="952500"\/>/ );
			assert.equal(
				xml.split( 'descr="Two &quot;cats&quot;"' ).length,
				3
			);
			assert.match( xml, /<a:srcRect l="1000"\/>/ );
		} );

		it( 'writes its caption below it', () => {
			const { bytes, xml, lost } = edit( source, ( content ) =>
				uploaded( content ).replace(
					'</figure>',
					'<figcaption class="wp-element-caption">The <em>cat</em></figcaption></figure>'
				)
			);
			assert.deepEqual( lost, [] );
			assert.ok( xml.includes( drawing ) );
			assert.match( xml, /<w:pStyle w:val="Caption"\/>/ );
			assert.equal( texts( bytes, 'accept' )[ 1 ], 'The cat' );
		} );
	} );

	it( 'exports the text beside the blocks of a table, quote or details', () => {
		const { bytes, lost } = edit(
			plain,
			( content ) =>
				`${ content }\n\n<!-- wp:table -->\n<figure class="wp-block-table"><table><tbody><tr><td>x</td></tr></tbody></table><figcaption class="wp-element-caption">Table text</figcaption></figure>\n<!-- /wp:table -->\n\n<!-- wp:quote -->\n<blockquote class="wp-block-quote">${ block(
					'Words'
				) }<cite>Ann</cite></blockquote>\n<!-- /wp:quote -->\n\n<!-- wp:details -->\n<details class="wp-block-details"><summary>More</summary>${ block(
					'Hidden'
				) }</details>\n<!-- /wp:details -->`
		);
		assert.deepEqual( texts( bytes, 'accept' ).slice( 2 ), [
			[ [ 'x' ] ],
			'Table text',
			'Words',
			'Ann',
			'More',
			'Hidden',
		] );
		assert.deepEqual(
			lost.map( ( { code } ) => code ),
			[ 'block:core/details' ]
		);
	} );

	it( 'writes a proposed move as a move', () => {
		const third = paragraph( run( 'Third.' ) );
		const source = buildDocx( { body: one + two + third } );
		const { bytes, doc } = edit(
			source,
			( content ) => {
				const [ a, b, c ] = content.split( /\n\n(?=<!-- wp:)/ );
				return [
					c.replace(
						'"metadata":{',
						'"metadata":{"suggestion":{"type":"pending-move","commentId":901},'
					),
					a,
					b,
				].join( '\n\n' );
			},
			[ suggestion( 901 ) ]
		);
		assert.deepEqual( texts( bytes, 'accept' ), [
			'Third.',
			'One two three.',
			'Second.',
		] );
		assert.deepEqual( texts( bytes, 'reject' ), [
			'One two three.',
			'Second.',
			'Third.',
		] );
		const changes = Object.values( doc.changes );
		assert.deepEqual( changes.map( ( { kind } ) => kind ).sort(), [
			'move-from',
			'move-to',
		] );
		assert.ok( changes.every( ( { author } ) => author === 'Bea' ) );
	} );

	it( 'proposes another alignment and heading level', () => {
		const heading = paragraph(
			run( 'Title' ),
			'<w:outlineLvl w:val="1"/>'
		);
		const source = buildDocx( { body: one + heading } );
		const { content } = toWordPress( readDocx( source ) );
		const propose = ( after: string ) => ( html: string ) =>
			html.replace(
				'"metadata":{',
				`"metadata":{"suggestion":{"type":"pending-attributes","commentId":901,"after":${ after }},`
			);
		const centred = edit(
			source,
			propose( '{"style":{"typography":{"textAlign":"center"}}}' ),
			[ suggestion( 901 ) ]
		);
		assert.match(
			centred.xml,
			/<w:jc w:val="center"\/><w:pPrChange w:id="\d+" w:author="Bea" w:date="2026-02-03T04:05:06Z"><w:pPr>/
		);
		const [ imported ] = toWordPress( centred.doc ).notes;
		assert.equal( imported.word.kind, 'paragraph-format' );
		assert.ok( content );

		const made = save( {
			content:
				'<!-- wp:heading {"level":2} -->\n<h2 class="wp-block-heading">Title</h2>\n<!-- /wp:heading -->',
			notes: [],
			footnotes: [],
		} );
		const deeper = edit( made.bytes, propose( '{"level":4}' ), [
			suggestion( 901 ),
		] );
		const kinds = ( how: 'accept' | 'reject' ) =>
			outlineOf( deeper.doc, how ).nodes.map( ( node ) =>
				node.type === 'paragraph' ? node.kind : ''
			);
		assert.equal( kinds( 'accept' )[ 0 ], 'h4' );
		assert.equal( kinds( 'reject' )[ 0 ], 'h2' );
	} );

	it( 'replaces a paragraph with a list item as proposed', () => {
		const { bytes, doc } = edit(
			plain,
			( content ) =>
				content
					.replace(
						'"metadata":{',
						'"metadata":{"suggestion":{"type":"pending-remove","commentId":901,"groupId":"g"},'
					)
					.replace(
						'<!-- /wp:paragraph -->',
						'<!-- /wp:paragraph -->\n\n<!-- wp:list {"metadata":{"suggestion":{"type":"pending-insert","commentId":901,"groupId":"g"}}} -->\n<ul class="wp-block-list"><!-- wp:list-item -->\n<li>One two three.</li>\n<!-- /wp:list-item --></ul>\n<!-- /wp:list -->'
					),
			[ suggestion( 901 ) ]
		);
		assert.deepEqual( texts( bytes, 'accept' ), [
			'One two three.',
			'Second.',
		] );
		assert.deepEqual( texts( bytes, 'reject' ), [
			'One two three.',
			'Second.',
		] );
		const kind = ( how: 'accept' | 'reject' ) =>
			outlineOf( doc, how ).nodes.map( ( node ) =>
				node.type === 'paragraph' ? node.kind : ''
			)[ 0 ];
		assert.deepEqual(
			[ kind( 'accept' ), kind( 'reject' ) ],
			[ 'li', 'p' ]
		);
	} );

	it( 'keeps an edited move a move, or says that it is none', () => {
		const range = ( side: string, content: string ) =>
			`<w:move${ side }RangeStart w:id="5${ side.length }" w:name="m" ${ BY }/>${ content }<w:move${ side }RangeEnd w:id="5${ side.length }"/>`;
		const words = run( 'Moved words here.' );
		const source = buildDocx( {
			body:
				paragraph(
					run( 'Start. ' ) +
						range( 'From', revision( 'moveFrom', words ) )
				) +
				one +
				paragraph(
					run( 'End. ' ) + range( 'To', revision( 'moveTo', words ) )
				),
		} );
		const { bytes, doc, lost } = edit( source, ( content ) => {
			const at = content.lastIndexOf( 'words' );
			return `${ content.slice( 0, at ) }other ${ content.slice( at ) }`;
		} );
		const moves = Object.values( doc.changes ).filter( ( { kind } ) =>
			kind.startsWith( 'move' )
		);
		assert.equal( moves.length, 2 );
		assert.deepEqual( lost, [] );
		assert.equal(
			texts( bytes, 'accept' ).at( -1 ),
			'End. Moved other words here.'
		);

		const side = ( tag: string ) =>
			`<w:pPr><w:rPr><w:${ tag } w:id="59" ${ BY }/></w:rPr></w:pPr>`;
		const whole = buildDocx( {
			body:
				range(
					'From',
					`<w:p>${ side( 'moveFrom' ) }${ revision(
						'moveFrom',
						words
					) }</w:p>`
				) +
				one +
				range(
					'To',
					`<w:p>${ side( 'moveTo' ) }${ revision(
						'moveTo',
						words
					) }</w:p>`
				) +
				two,
		} );
		const split = edit( whole, ( content ) => {
			const at = content.lastIndexOf( 'words' );
			return `${ content.slice( 0, at ) }other ${ content.slice( at ) }`;
		} );
		const kept = Object.values( split.doc.changes ).filter( ( { kind } ) =>
			kind.startsWith( 'move' )
		);
		assert.notEqual(
			kept.length === 2,
			split.lost.some( ( { code } ) => code === 'move-split' )
		);
	} );

	it( 'decides a cell with its text, and never its formatting', () => {
		const cell = ( text: string, properties = '' ) =>
			`<w:tc><w:tcPr><w:tcW w:w="100" w:type="dxa"/>${ properties }</w:tcPr>${ text }</w:tc>`;
		const cellIns = `<w:cellIns w:id="61" ${ BY }/>`;
		const change = `<w:tcPrChange w:id="62" ${ BY }><w:tcPr><w:tcW w:w="90" w:type="dxa"/></w:tcPr></w:tcPrChange>`;
		const source = buildDocx( {
			body: `<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="100"/><w:gridCol w:w="100"/></w:tblGrid><w:tr>${ cell(
				paragraph( run( 'a' ) ),
				change
			) }${ cell(
				paragraph( revision( 'ins', run( 'b' ) ) ),
				cellIns
			) }</w:tr><w:tr>${ cell( paragraph( run( 'c' ) ) ) }${ cell(
				paragraph( '' ),
				cellIns.replace( '61', '63' )
			) }</w:tr></w:tbl>${ paragraph( '' ) }`,
		} );
		const imported = toWordPress( readDocx( source ) );
		const { content, notes, footnotes } = decide( imported, 'accept' );
		const { xml } = save( { content, notes, footnotes, source } );
		assert.doesNotMatch( xml, /cellIns/ );
		assert.ok(
			imported.notes.every( ( { word } ) => word.kind !== 'table-format' )
		);
		assert.match( xml, /tcPrChange/ );
	} );

	it( 'leaves formatting undecided that only a decision brings to light', () => {
		const made = unzipSync(
			save( {
				content:
					'<!-- wp:heading {"level":1} -->\n<h1 class="wp-block-heading">Title</h1>\n<!-- /wp:heading -->',
				notes: [],
				footnotes: [],
			} ).bytes
		);
		const name = 'word/document.xml';
		const xml = strFromU8( made[ name ] );
		const tracked = xml
			.replace(
				'</w:pPr>',
				`<w:pPrChange w:id="70" ${ BY }><w:pPr/></w:pPrChange></w:pPr>`
			)
			.replace(
				/<w:r>(?:<w:rPr>.*?<\/w:rPr>)?<w:t/,
				`<w:r><w:rPr><w:rPrChange w:id="71" ${ BY }><w:rPr><w:b/></w:rPr></w:rPrChange></w:rPr><w:t`
			);
		const source = zipSync( { ...made, [ name ]: strToU8( tracked ) } );
		const imported = toWordPress( readDocx( source ) );
		assert.deepEqual(
			[ ...new Set( imported.notes.map( ( { word } ) => word.kind ) ) ],
			[ 'paragraph-format' ]
		);
		const { content, notes, footnotes } = decide( imported, 'reject' );
		const { bytes, losses } = fromWordPress( {
			content,
			notes,
			footnotes,
			source,
		} );
		const written = strFromU8( unzipSync( bytes )[ name ] );
		assert.doesNotMatch( written, /pPrChange/ );
		assert.match( written, /rPrChange/ );
		assert.deepEqual(
			losses.map( ( { code, count } ) => [ code, count ] ),
			[ [ 'undecided-change', 1 ] ]
		);
	} );

	it( 'finds decisions on empty rows and cells without the notes', () => {
		const cell = ( text: string, properties = '' ) =>
			`<w:tc><w:tcPr>${ properties }</w:tcPr>${ paragraph(
				text && run( text )
			) }</w:tc>`;
		const row = ( cells: string, properties = '' ) =>
			`<w:tr><w:trPr>${ properties }</w:trPr>${ cells }</w:tr>`;
		const empty = cell( '' ) + cell( '' );
		const tables = {
			inserted: row( empty, `<w:ins w:id="81" ${ BY }/>` ),
			deleted: row( empty, `<w:del w:id="81" ${ BY }/>` ),
			insertedByEmpty:
				row( empty, `<w:ins w:id="81" ${ BY }/>` ) + row( empty ),
			deletedByEmpty:
				row( empty ) + row( empty, `<w:del w:id="81" ${ BY }/>` ),
			insertedCell: row(
				cell( 'c' ) + cell( '', `<w:cellIns w:id="81" ${ BY }/>` )
			),
			deletedCell: row(
				cell( 'c' ) + cell( '', `<w:cellDel w:id="81" ${ BY }/>` )
			),
		};
		const shape = ( content: string ) =>
			content
				.split( '<tr>' )
				.slice( 1 )
				.map( ( text ) => text.split( '<td' ).length - 1 );
		for ( const [ name, rows ] of Object.entries( tables ) ) {
			const source = buildDocx( {
				body: `<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="9"/><w:gridCol w:w="9"/></w:tblGrid>${ row(
					cell( 'a' ) + cell( 'b' )
				) }${ rows }${ row(
					cell( 'x' ) + cell( 'y' )
				) }</w:tbl>${ paragraph( '' ) }`,
			} );
			for ( const how of [ 'accept', 'reject' ] as const ) {
				const { content } = decide(
					toWordPress( readDocx( source ) ),
					how
				);
				const { bytes, lost } = save( {
					content,
					notes: [],
					footnotes: [],
					source,
				} );
				const written = toWordPress( readDocx( bytes ) );
				assert.deepEqual(
					shape( written.content ),
					shape( content ),
					`${ name } ${ how }`
				);
				assert.deepEqual( written.notes, [] );
				assert.deepEqual( lost, [] );
			}
		}
	} );

	it( 'keeps paragraphs apart that run on in each other', () => {
		const hidden = '<w:pPr><w:rPr><w:vanish/></w:rPr></w:pPr>';
		const pair = `<w:p>${ hidden }${ run( 'First part ' ) }</w:p><w:bookmarkStart w:id="90" w:name="b"/><w:p>${ hidden }<w:r><w:rPr><w:vanish/></w:rPr><w:t>secret</w:t></w:r></w:p>${ paragraph(
			run( 'second part.' )
		) }<w:bookmarkEnd w:id="90"/>`;
		const source = buildDocx( {
			body: `${ one }${ pair }<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="9"/></w:tblGrid><w:tr><w:tc><w:tcPr/>${ pair.replace(
				/<w:bookmark[^>]*>/g,
				''
			) }</w:tc></w:tr></w:tbl>${ two }`,
		} );
		assert.deepEqual(
			save( { ...toWordPress( readDocx( source ) ), source } ).bytes,
			source
		);
		const { bytes, xml, lost } = edit( source, ( content ) =>
			content
				.replaceAll( 'First part', 'First new part' )
				.replaceAll( 'second part', 'second, typed part' )
		);
		assert.deepEqual( lost, [] );
		assert.equal( xml.split( hidden ).length, 5 );
		assert.equal( xml.split( '>secret<' ).length, 3 );
		assert.doesNotMatch( xml, /<w:vanish\/><\/w:rPr><w:t[^>]*>[^<]*typed/ );
		assert.match(
			xml,
			/<\/w:p><w:bookmarkStart w:id="90" w:name="b"\/><w:p>/
		);
		const line = 'First new part second, typed part.';
		assert.deepEqual( texts( bytes, 'accept' ).slice( 1, 3 ), [
			line,
			[ [ line ] ],
		] );
		const without = edit( source, ( content ) =>
			content
				.split( '\n\n' )
				.filter( ( _block, i ) => i !== 1 )
				.join( '\n\n' )
		);
		assert.equal( without.xml.split( '>secret<' ).length, 2 );
	} );

	it( 'writes nothing for a list item that only makes room', () => {
		const list = ( item: string, attrs = '' ) =>
			`<!-- wp:list ${ attrs }-->\n<ol class="wp-block-list">${ item }</ol>\n<!-- /wp:list -->`;
		const deep = list(
			`<!-- wp:list-item {"metadata":{"docx":{"spacer":true}}} -->\n<li>${ list(
				'<!-- wp:list-item -->\n<li>Deep</li>\n<!-- /wp:list-item -->'
			) }</li>\n<!-- /wp:list-item -->`,
			'{"ordered":true,"type":"none"} '
		);
		const { bytes } = save( { content: deep, notes: [], footnotes: [] } );
		const { nodes } = outlineOf( readDocx( bytes ), 'accept' );
		assert.deepEqual(
			nodes.map( ( node ) =>
				node.type === 'paragraph' ? node.text : ''
			),
			[ 'Deep' ]
		);
		assert.match(
			strFromU8( unzipSync( bytes )[ 'word/document.xml' ] ),
			/<w:ilvl w:val="1"\/>/
		);
	} );

	describe( 'with a change in both versions of a paragraph', () => {
		const made = unzipSync(
			save( {
				content:
					'<!-- wp:heading {"level":1} -->\n<h1 class="wp-block-heading">Title</h1>\n<!-- /wp:heading -->',
				notes: [],
				footnotes: [],
			} ).bytes
		);
		const name = 'word/document.xml';
		const cal = 'w:author="Cal" w:date="2024-01-01T00:00:00Z"';
		const source = zipSync( {
			...made,
			[ name ]: strToU8(
				strFromU8( made[ name ] )
					.replace(
						'</w:pPr>',
						`<w:pPrChange w:id="70" ${ BY }><w:pPr/></w:pPrChange></w:pPr>`
					)
					.replace(
						/<\/w:r><\/w:p>/,
						`</w:r><w:ins w:id="71" ${ cal }><w:r><w:t> more</w:t></w:r></w:ins></w:p>`
					)
			),
		} );
		const imported = toWordPress( readDocx( source ) );
		const inner = imported.notes.filter(
			( { word } ) => word.author === 'Cal'
		);
		const outer = imported.notes.filter(
			( { word } ) => word.kind === 'paragraph-format'
		);
		const accepted = resolve(
			imported,
			Object.fromEntries( outer.map( ( { id } ) => [ id, 'accept' ] ) )
		);

		it( 'follows the one that is left', () => {
			assert.equal( inner.length, 2 );
			const [ surviving ] = inner.filter( ( { id } ) =>
				accepted.content.includes( `data-suggestion-id="${ id }"` )
			);
			const now = resolve( accepted, { [ surviving.id ]: 'reject' } );
			const { xml, lost } = save( {
				...now,
				notes: imported.notes.map( ( note ) => ( {
					...note,
					decision: note === surviving ? 'rejected' : 'accepted',
				} ) ),
				source,
			} );
			assert.doesNotMatch( xml, / more</ );
			assert.deepEqual( lost, [] );
		} );

		it( 'leaves the change open while one of them is', () => {
			const { xml, lost } = save( { ...accepted, source } );
			assert.match( xml, /<w:ins [^>]*w:author="Cal"/ );
			assert.doesNotMatch( xml, /pPrChange/ );
			assert.deepEqual( lost, [] );
		} );
	} );

	it( 'keeps a change of someone else in a paragraph that goes', () => {
		const cal = 'w:author="Cal" w:date="2024-01-01T00:00:00Z"';
		const source = buildDocx( {
			body:
				one +
				`<w:p><w:pPr>${ mark( 'ins' ) }</w:pPr>${ revision(
					'ins',
					run( 'Added' )
				) }<w:ins w:id="72" ${ cal }><w:r><w:t> by Cal</w:t></w:r></w:ins></w:p>` +
				two,
		} );
		const imported = toWordPress( readDocx( source ) );
		const mine = imported.notes.filter(
			( { word } ) => word.author !== 'Cal'
		);
		assert.ok( mine.length < imported.notes.length );
		const now = resolve(
			imported,
			Object.fromEntries( mine.map( ( { id } ) => [ id, 'reject' ] ) )
		);
		const { bytes, lost } = save( { ...now, source } );
		assert.deepEqual( texts( bytes, 'accept' ), [
			'One two three.',
			'by CalSecond.',
		] );
		assert.deepEqual( lost, [] );
	} );

	it( 'says why a damaged file cannot be written', () => {
		const files = unzipSync( plain );
		const source = zipSync( {
			...files,
			'word/_rels/document.xml.rels': strToU8( '<Relationships><broken' ),
		} );
		const imported = toWordPress( readDocx( source ) );
		assert.throws(
			() =>
				fromWordPress( {
					...imported,
					content: imported.content.replace(
						'two',
						'<a href="https://example.org">two</a>'
					),
					source,
				} ),
			{ name: 'ExportError', code: 'export-failed' }
		);
	} );

	it( 'makes a new document when there is no source', () => {
		const { doc, bytes } = save( {
			title: 'New & fresh',
			content: `${ block(
				'Hello <strong>there</strong> <mark class="wp-suggestion-add" data-suggestion-id="1">you</mark>'
			) }\n\n<!-- wp:table -->\n<figure class="wp-block-table"><table class="has-fixed-layout"><tbody><tr><td>x</td><td>y</td></tr></tbody></table></figure>\n<!-- /wp:table -->`,
			notes: [ suggestion( 1 ) ],
			footnotes: [],
		} );
		assert.equal( Object.keys( doc.changes ).length, 1 );
		assert.deepEqual( texts( bytes, 'accept' ).slice( 0, 2 ), [
			'Hello there you',
			[ [ 'x', 'y' ] ],
		] );
	} );

	describe( 'with an embedded file', () => {
		const outer = buildDocx( {
			body: `${ one }<w:altChunk r:id="rId7"/>${ two }`,
			relationships:
				'<Relationship Id="rId7" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/aFChunk" Target="inner.docx"/>',
		} );
		const source = zipSync( {
			...unzipSync( outer ),
			// LibreOffice opens no file that does not say what it is.
			'[Content_Types].xml': strToU8(
				'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="docx" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
			),
			'word/inner.docx': buildDocx( {
				body:
					paragraph( run( 'Inner words.' ) ) +
					paragraph(
						run( 'Kept' ) + revision( 'ins', run( ' maybe' ) )
					),
			} ),
		} );

		it( 'leaves it closed when only other text changed', () => {
			const { xml, files } = edit( source, ( content ) =>
				content.replace( 'One two', 'One, two' )
			);
			assert.match( xml, /<w:altChunk r:id="rId7"\/>/ );
			assert.doesNotMatch( xml, /Inner words/ );
			assert.ok( files.has( 'word/inner.docx' ) );
		} );

		it( 'puts edited text in its place, once', () => {
			const { xml, files, bytes } = edit( source, ( content ) =>
				content.replace( 'Inner words', 'Inner better words' )
			);
			assert.doesNotMatch( xml, /altChunk/ );
			assert.ok( ! files.has( 'word/inner.docx' ) );
			assert.doesNotMatch(
				files.text( 'word/_rels/document.xml.rels' )!,
				/rId7/
			);
			assert.deepEqual( texts( bytes, 'accept' ), [
				'One two three.',
				'Inner better words.',
				'Kept maybe',
				'Second.',
			] );
			assert.equal( texts( bytes, 'reject' )[ 2 ], 'Kept' );
		} );

		const office = spawnSync( 'soffice', [ '--version' ] );
		it(
			'shows the text once in LibreOffice',
			{ skip: office.status !== 0 && 'LibreOffice is not installed' },
			() => {
				const { bytes } = edit( source, ( content ) =>
					content.replace( 'Inner words', 'Inner better words' )
				);
				const folder = mkdtempSync( join( tmpdir(), 'docx-review-' ) );
				try {
					writeFileSync( join( folder, 'out.docx' ), bytes );
					spawnSync(
						'soffice',
						[
							`-env:UserInstallation=file://${ folder }/profile`,
							'--headless',
							'--convert-to',
							'txt:Text (encoded):UTF8',
							'--outdir',
							folder,
							join( folder, 'out.docx' ),
						],
						{ timeout: 60000 }
					);
					const text = readFileSync(
						join( folder, 'out.txt' ),
						'utf8'
					);
					assert.equal(
						text.split( 'Inner better words' ).length,
						2
					);
					assert.equal( text.split( 'Kept' ).length, 2 );
				} finally {
					rmSync( folder, { recursive: true, force: true } );
				}
			}
		);

		it( 'puts decided text in its place, once', () => {
			const { content, notes, footnotes } = decide(
				toWordPress( readDocx( source ) ),
				'reject'
			);
			const { bytes, xml } = save( {
				content,
				notes,
				footnotes,
				source,
			} );
			assert.doesNotMatch( xml, /altChunk/ );
			assert.deepEqual( texts( bytes, 'accept' ), [
				'One two three.',
				'Inner words.',
				'Kept',
				'Second.',
			] );
		} );
	} );

	it( 'never writes the label of something it cannot show', () => {
		const source = buildDocx( {
			body: `${ paragraph(
				`${ run(
					'Before '
				) }<w:r><w:pict><v:shape xmlns:v="urn:schemas-microsoft-com:vml"><v:textbox><w:txbxContent>${ paragraph(
					run( 'Boxed words' )
				) }</w:txbxContent></v:textbox></v:shape></w:pict></w:r>${ run(
					' after'
				) }`
			) }`,
		} );
		const { content } = toWordPress( readDocx( source ) );
		assert.match( content, /docx-placeholder/ );
		const { xml } = edit( source, ( post ) =>
			post.replace( 'Before', 'Just before' )
		);
		assert.equal( xml.split( 'Boxed words' ).length, 2 );
		assert.doesNotMatch( xml, /placeholder|\[Text box/i );
		assert.match( xml, /<v:textbox>/ );
	} );

	it( 'says which changes stay undecided unseen', () => {
		const source = buildDocx( {
			body: paragraph(
				revision( 'ins', run( 'a' ) ),
				`<w:jc w:val="left"/><w:pPrChange w:id="77" ${ BY }><w:pPr/></w:pPrChange>`
			),
		} );
		const imported = toWordPress( readDocx( source ) );
		const shown = imported.notes.some(
			( { word } ) => word.kind === 'paragraph-format'
		);
		const { losses } = fromWordPress( { ...imported, source } );
		assert.equal(
			losses.some( ( { code } ) => code === 'undecided-change' ),
			! shown
		);
	} );
} );

describe( 'tables with nothing left between them', () => {
	const dee = 'w:author="Dee" w:date="2024-02-02T00:00:00Z"';
	const table = ( name: string, columns: number, inner?: string ) =>
		`<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblPrChange w:id="8${ columns }" ${ dee }><w:tblPr/></w:tblPrChange></w:tblPr><w:tblGrid>${ '<w:gridCol w:w="900"/>'.repeat(
			columns
		) }</w:tblGrid><w:tr>${ Array.from(
			{ length: columns },
			( _, i ) =>
				`<w:tc>${
					( ! i && inner ) || paragraph( run( name + i ) )
				}</w:tc>`
		).join( '' ) }</w:tr></w:tbl>`;
	const gap = ( text: string ) =>
		`<w:p><w:pPr>${ mark( 'ins' ) }</w:pPr>${ revision(
			'ins',
			run( text )
		) }</w:p>`;
	const [ a, b, c ] = [ 'a', 'b', 'c' ].map( ( name, i ) =>
		table( name, i + 1 )
	);
	const end = paragraph( run( 'End.' ) );
	const reject = ( source: Uint8Array ) => {
		const imported = toWordPress( readDocx( source ) );
		return save( {
			...decide( imported, 'reject' ),
			source,
			media: imported.media,
		} );
	};
	const codes = ( { lost }: ReturnType< typeof save > ) =>
		lost.map( ( { code } ) => code );

	it( 'keeps two or three apart when what is between them goes', () => {
		for ( const between of [ gap( 'x' ), gap( 'x' ) + gap( 'y' ) ] ) {
			const both = reject( buildDocx( { body: a + between + b + end } ) );
			assert.ok( both.xml.includes( `${ a }<w:p/>${ b }${ end }` ) );
			assert.deepEqual( codes( both ), [ 'blank-paragraph' ] );
		}
		const three = reject(
			buildDocx( { body: a + gap( 'x' ) + b + gap( 'y' ) + c + end } )
		);
		assert.ok( three.xml.includes( `${ a }<w:p/>${ b }<w:p/>${ c }` ) );
		assert.deepEqual( codes( three ), [ 'blank-paragraph' ] );
	} );

	it( 'keeps them apart when the paragraph is deleted in the post', () => {
		const result = edit(
			buildDocx( {
				body: a + paragraph( run( 'Between' ) ) + b + end,
			} ),
			( content ) =>
				content.replace(
					/<!-- wp:paragraph [^>]*-->\s*<p>Between<\/p>\s*<!-- \/wp:paragraph -->/,
					''
				)
		);
		assert.ok( result.xml.includes( `${ a }<w:p/>${ b }${ end }` ) );
		assert.deepEqual( codes( result ), [ 'blank-paragraph' ] );
	} );

	it( 'leaves tables together that were one', () => {
		const { xml, lost } = reject(
			buildDocx( { body: gap( 'x' ) + a + a + end } )
		);
		assert.ok( xml.includes( a + a ) );
		assert.deepEqual( lost, [] );
	} );

	it( 'keeps them apart in cells, footnotes and content controls', () => {
		const inner = ( between: string ) => a + between + b + gap( 'z' );
		const written = `${ a }<w:p/>${ b }`;
		const cell = reject(
			buildDocx( { body: table( 'o', 2, inner( gap( 'x' ) ) ) + end } )
		);
		assert.ok( cell.xml.includes( written ) );
		// A cell ends with a paragraph.
		assert.match( cell.xml, /<\/w:tbl><w:p(?:\/>|><\/w:p>)<\/w:tc>/ );
		assert.deepEqual( codes( cell ), [ 'blank-paragraph' ] );

		const control = reject(
			buildDocx( {
				body: `<w:sdt><w:sdtContent>${ inner(
					gap( 'x' )
				) }</w:sdtContent></w:sdt>${ end }`,
			} )
		);
		assert.ok( control.xml.includes( written ) );

		const note = reject(
			buildDocx( {
				body: paragraph(
					`${ run(
						'Text'
					) }<w:r><w:footnoteReference w:id="2"/></w:r>`
				),
				parts: {
					footnotes: `<w:footnote w:id="2">${ inner(
						gap( 'x' )
					) }</w:footnote>`,
				},
			} )
		);
		assert.ok(
			note.files.text( 'word/footnotes.xml' )!.includes( written )
		);
	} );
} );

describe( 'bold in a heading', () => {
	const files = ( bold: string ) => ( {
		body:
			paragraph(
				run( 'Title', '<w:b/>' ),
				'<w:pStyle w:val="Heading1"/>'
			) + one,
		parts: {
			styles: `<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr>${ bold }</w:rPr></w:style>`,
		},
	} );
	const strong = ( content: string ) =>
		content.replace( />(?:<strong>)?Title(?:<\/strong>)?</, () =>
			content.includes( '<strong>Title' )
				? '>Title<'
				: '><strong>Title</strong><'
		);

	it( 'is no difference when the style is bold', () => {
		assert.deepEqual(
			edit( buildDocx( files( '<w:b/>' ) ), strong ).lost,
			[]
		);
	} );

	it( 'is written when the style is not bold', () => {
		const { xml, lost } = edit( buildDocx( files( '' ) ), strong );
		assert.doesNotMatch( xml, /<w:b\/>/ );
		assert.deepEqual( lost, [] );
	} );
} );

describe( 'a change in text that goes', () => {
	const cal = 'w:author="Cal" w:date="2024-01-01T00:00:00Z"';
	const nested = [
		`<w:ins w:id="70" ${ BY }>${ run(
			'Added'
		) }<w:del w:id="71" ${ cal }><w:r><w:delText> cut</w:delText></w:r></w:del></w:ins>`,
		`<w:del w:id="71" ${ cal }><w:ins w:id="70" ${ BY }><w:r><w:delText>Added</w:delText></w:r></w:ins></w:del>`,
	];
	const rejected = ( content: string, names: string[] ) => {
		const source = buildDocx( {
			body: paragraph( run( 'Text ' ) + content + run( ' end.' ) ),
		} );
		const imported = toWordPress( readDocx( source ) );
		const mine = imported.notes.filter( ( { author } ) =>
			names.includes( author )
		);
		const now = resolve(
			imported,
			Object.fromEntries( mine.map( ( { id } ) => [ id, 'reject' ] ) )
		);
		return save( {
			...now,
			notes: imported.notes.map( ( note ) => ( {
				...note,
				...( mine.includes( note ) && { decision: 'rejected' } ),
			} ) ),
			source,
		} );
	};

	it( 'is told of once, with its author', () => {
		for ( const content of nested ) {
			const { lost, xml } = rejected( content, [ 'Ann' ] );
			assert.doesNotMatch( xml, /Cal/ );
			assert.deepEqual(
				lost.map( ( { code } ) => code ),
				[ 'nested-change' ]
			);
			assert.match( lost[ 0 ].message, /changes by Cal were/ );
		}
	} );

	it( 'is not told of when it was decided too', () => {
		for ( const content of nested ) {
			assert.deepEqual( rejected( content, [ 'Ann', 'Cal' ] ).lost, [] );
		}
	} );
} );

describe( 'a cell that holds a table', () => {
	const cal = 'w:author="Cal" w:date="2024-01-01T00:00:00Z"';
	const cell = ( content: string ) =>
		`<w:tbl><w:tblGrid><w:gridCol w:w="900"/></w:tblGrid><w:tr><w:tc>${ content }</w:tc></w:tr></w:tbl>`;
	const source = buildDocx( {
		body:
			cell(
				paragraph(
					run( 'Outer ' ) + revision( 'ins', run( 'open' ), cal )
				) +
					cell( one ) +
					`<w:p><w:pPr>${ mark( 'ins' ) }</w:pPr>${ revision(
						'ins',
						run( 'Last' )
					) }</w:p>`
			) + two,
	} );
	const imported = toWordPress( readDocx( source ) );

	it( 'keeps what is undecided when another change is decided', () => {
		const mine = imported.notes.filter(
			( { author } ) => author === 'Ann'
		);
		const { xml, lost } = save( {
			...resolve(
				imported,
				Object.fromEntries( mine.map( ( { id } ) => [ id, 'reject' ] ) )
			),
			source,
		} );
		assert.match( xml, /w:author="Cal"[^]*?>open</ );
		assert.doesNotMatch( xml, /Last/ );
		assert.deepEqual( lost, [] );
	} );

	it( 'keeps what is undecided when an edit is not written', () => {
		const { xml, lost } = save( {
			...imported,
			content: imported.content.replace( 'Outer', 'Inner' ),
			source,
		} );
		assert.match( xml, /w:author="Cal"[^]*?>open</ );
		assert.deepEqual(
			lost.map( ( { code } ) => code ),
			[ 'cell-edit', 'export-differs' ]
		);
	} );
} );

it( 'keeps an item whose number depends on an open change', () => {
	const item = ( content: string, properties = '' ) =>
		paragraph(
			content,
			`<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>${ properties }`
		);
	const last = item( run( 'Last' ) );
	const source = buildDocx( {
		body:
			item( revision( 'ins', run( 'New' ) ), mark( 'ins' ) ) +
			paragraph( run( 'Between' ) + revision( 'ins', run( ' more' ) ) ) +
			last,
		parts: {
			numbering:
				'<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>',
		},
	} );
	const imported = toWordPress( readDocx( source ) );
	assert.match( imported.content, /"after":\{"start":2\}/ );
	for ( const { id } of imported.notes ) {
		for ( const how of [ 'accept', 'reject' ] as const ) {
			const { xml, lost } = save( {
				...resolve( imported, { [ id ]: how } ),
				source,
			} );
			assert.ok( xml.includes( last ) );
			assert.deepEqual( lost, [] );
		}
	}
} );
