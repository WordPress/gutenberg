import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { fromWordPress } from '../../src/core/from-wordpress.ts';
import { readDocx } from '../../src/core/read.ts';
import { toWordPress } from '../../src/core/to-wordpress.ts';

const BY = 'w:author="Ann" w:date="2026-01-02T03:04:05Z"';
const run = ( text: string, properties = '' ) =>
	`<w:r>${ properties }<w:t>${ text }</w:t></w:r>`;
const p = ( content: string, properties = '' ) =>
	`<w:p>${ properties }${ content }</w:p>`;
const mark = ( tag: string, id: number, more = '' ) =>
	`<w:pPr><w:rPr><w:${ tag } w:id="${ id }" ${ BY }/>${ more }</w:rPr></w:pPr>`;
const ins = ( id: number, content: string ) =>
	`<w:ins w:id="${ id }" ${ BY }>${ content }</w:ins>`;
const del = ( id: number, text: string ) =>
	`<w:del w:id="${ id }" ${ BY }><w:r><w:delText>${ text }</w:delText></w:r></w:del>`;
const NEW =
	'<!-- wp:paragraph -->\n<p>New words here.</p>\n<!-- /wp:paragraph -->';

function file( body: string, parts: Record< string, string > = {} ) {
	const all: Record< string, Uint8Array > = unzipSync(
		fromWordPress( { content: NEW, notes: [], footnotes: [] } ).bytes
	);
	const document = strFromU8( all[ 'word/document.xml' ] );
	all[ 'word/document.xml' ] = strToU8(
		document.replace(
			/<w:body>[^]*<\/w:body>/,
			() => `<w:body>${ body }</w:body>`
		)
	);
	for ( const [ name, text ] of Object.entries( parts ) ) {
		all[ name ] = strToU8( text );
	}
	return zipSync( all );
}

/**
 * Exports a post after an edit.
 * @param body
 * @param edit
 */
function edited( body: string, edit: ( content: string ) => string ) {
	const source = file( body );
	const post = toWordPress( readDocx( source ) );
	const content = edit( post.content );
	assert.notEqual( content, post.content );
	const { bytes, losses } = fromWordPress( { ...post, content, source } );
	return {
		xml: strFromU8( unzipSync( bytes )[ 'word/document.xml' ] ),
		codes: losses.map( ( { code } ) => code ),
	};
}

/**
 * Puts a new paragraph before the block with a text.
 * @param text
 */
const before = ( text: string ) => ( content: string ) => {
	const at = content.lastIndexOf( '<!-- wp:', content.indexOf( text ) );
	return `${ content.slice( 0, at ) }${ NEW }\n\n${ content.slice( at ) }`;
};

const joinFirstTwo = ( content: string ) =>
	content.replace(
		/<\/p>\n<!-- \/wp:paragraph -->\s*<!-- wp:paragraph[^>]*-->\n<p>/,
		''
	);

describe( 'edits next to things the post does not show', () => {
	it( 'adds a paragraph between tracked ones and leaves these as they are', () => {
		const hidden = '<w:rFonts w:ascii="Odd"/>';
		const first = ins( 2, run( 'First.', `<w:rPr>${ hidden }</w:rPr>` ) );
		const second = ins( 4, run( 'Second.', `<w:rPr>${ hidden }</w:rPr>` ) );
		const { xml, codes } = edited(
			p( run( 'Start.' ) ) +
				p( first, mark( 'ins', 1 ) ) +
				p( second, mark( 'ins', 3 ) ) +
				p( run( 'End.' ) ),
			before( 'Second.' )
		);
		assert.ok( xml.includes( first ) );
		assert.ok( xml.includes( second ) );
		assert.match( xml, /<w:p>(?:<w:pPr\/>)?<w:r><w:t>New words here/ );
		assert.deepEqual( codes, [] );
	} );

	it( 'gives a new paragraph no tracked formatting of its neighbour', () => {
		const change = `<w:rPrChange w:id="9" ${ BY }><w:rPr/></w:rPrChange>`;
		const { xml } = edited(
			p(
				run( 'Start.' ),
				`<w:pPr><w:rPr><w:b/>${ change }</w:rPr></w:pPr>`
			) + p( run( 'End.' ) ),
			before( 'End.' )
		);
		assert.equal( xml.split( '<w:rPrChange' ).length, 2 );
	} );

	it( 'keeps a changed word in the link of a table of contents', () => {
		const { xml } = edited(
			p(
				`<w:hyperlink w:anchor="_Toc1">${ run(
					'Chapter one'
				) }</w:hyperlink>`
			) +
				p(
					`<w:bookmarkStart w:id="1" w:name="_Toc1"/>${ run(
						'Body'
					) }<w:bookmarkEnd w:id="1"/>`
				),
			( content ) => content.replace( 'Chapter', 'Section' )
		);
		const [ , link ] = /<w:hyperlink[^>]*>(.*?)<\/w:hyperlink>/.exec(
			xml
		)!;
		assert.equal( link.replace( /<[^>]*>/g, '' ), 'Section one' );
	} );

	it( 'adds no second link to the text of a link field', () => {
		const char = ( type: string ) =>
			`<w:r><w:fldChar w:fldCharType="${ type }"/></w:r>`;
		const { xml } = edited(
			p(
				`${ char(
					'begin'
				) }<w:r><w:instrText>HYPERLINK "https://example.org/"</w:instrText></w:r>${ char(
					'separate'
				) }${ run( 'our old site' ) }${ char( 'end' ) }`
			),
			( content ) => content.replace( 'old', 'new' )
		);
		assert.ok( ! xml.includes( '<w:hyperlink' ) );
		assert.equal( xml.split( '<w:fldChar' ).length, 4 );
	} );

	it( 'brings the field of a paragraph along that is joined', () => {
		const field = `<w:fldSimple w:instr=" DATE ">${ run(
			'today'
		) }</w:fldSimple>`;
		const { xml } = edited(
			p( run( 'It is ' ) ) + p( run( 'about ' ) + field + run( ' now' ) ),
			joinFirstTwo
		);
		assert.ok( xml.includes( 'DATE' ) );
	} );

	it( 'keeps the formatting of other cells in a table with changes', () => {
		const font = '<w:rPr><w:rFonts w:ascii="Odd"/></w:rPr>';
		const other = `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>${ p(
			run( 'Kept ', font ) +
				ins( 5, run( 'added', font ) ) +
				del( 6, 'gone' )
		) }</w:tc>`;
		const { xml, codes } = edited(
			`<w:tbl><w:tblPr/><w:tblGrid><w:gridCol/><w:gridCol/></w:tblGrid><w:tr>${ other }<w:tc>${ p(
				run( 'Old word', font )
			) }</w:tc></w:tr></w:tbl>${ p( run( 'End.' ) ) }`,
			( content ) => content.replace( 'Old word', 'New word' )
		);
		assert.ok( xml.includes( other ) );
		assert.deepEqual( codes, [] );
	} );

	it( 'says that an edit in a label is not written', () => {
		const { codes } = edited(
			p(
				run( 'Sum: ' ) +
					'<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><m:r><m:t>abc</m:t></m:r></m:oMath>'
			),
			( content ) => content.replace( 'abc', 'xyz' )
		);
		assert.ok( codes.includes( 'label-edit' ) );
	} );

	it( 'names changes in text boxes, which nobody could decide', () => {
		const box = `<w:r><w:pict><v:shape xmlns:v="urn:schemas-microsoft-com:vml"><v:textbox><w:txbxContent>${ p(
			run( 'Box ' ) + ins( 7, run( 'more' ) )
		) }</w:txbxContent></v:textbox></v:shape></w:pict></w:r>`;
		const { xml, codes } = edited( p( run( 'Text' ) + box ), ( content ) =>
			content.replace( 'Text', 'Words' )
		);
		assert.ok( xml.includes( box ) );
		assert.ok( codes.includes( 'undecided-change' ) );
	} );
} );
