import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { fromWordPress } from '../../src/core/from-wordpress.ts';
import { readDocxWithSource } from '../../src/core/read.ts';
import { attr } from '../../src/core/xml.ts';
import type { XmlElement } from '../../src/core/xml.ts';
import {
	census,
	censusNotice,
	type CensusInput,
} from '../../src/core/write-census.ts';

const BY = 'w:author="Ann" w:date="2026-01-02T03:04:05Z"';
const OTHER = 'w:author="Cy" w:date="2026-01-03T03:04:05Z"';
const run = ( text: string, properties = '', tag = 'w:t' ) =>
	`<w:r>${
		properties && `<w:rPr>${ properties }</w:rPr>`
	}<${ tag }>${ text }</${ tag }></w:r>`;
const part = ( type: string ) =>
	`<w:r><w:fldChar w:fldCharType="${ type }"/></w:r>`;
const FIELD = `${ part( 'begin' ) }${ run(
	' PAGE ',
	'',
	'w:instrText'
) }${ part( 'separate' ) }${ run( '7' ) }${ part( 'end' ) }`;
const BODY = `<w:p><w:pPr><w:pStyle w:val="Odd"/><w:pPrChange w:id="1" ${ BY }><w:pPr/></w:pPrChange></w:pPr>${ run(
	'Styled text'
) }</w:p><w:p>${ run( 'Page ' ) }${ FIELD }</w:p><w:p>${ run(
	'See '
) }<w:hyperlink w:anchor="there">${ run(
	'link'
) }</w:hyperlink></w:p><w:p>${ run( 'Look ' ) }${ run(
	'word',
	'<w:rStyle w:val="Odder"/>'
) }${ run( ' right', '<w:rtl/>' ) }</w:p><w:p><w:pPr><w:rPr><w:moveTo w:id="2" ${ BY }/></w:rPr></w:pPr><w:moveTo w:id="3" ${ BY }>${ run(
	'Moved text'
) }</w:moveTo></w:p><w:p><w:ins w:id="4" ${ OTHER }>${ run(
	'New text'
) }</w:ins></w:p><w:tbl><w:tblPr/><w:tblGrid><w:gridCol/><w:gridCol/></w:tblGrid><w:tr><w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr><w:p>${ run(
	'Wide'
) }</w:p></w:tc></w:tr></w:tbl><w:p>${ run( 'End' ) }</w:p>`;

function indexOf( body: string ) {
	const all: Record< string, Uint8Array > = unzipSync(
		fromWordPress( {
			content: '<!-- wp:paragraph -->\n<p>x</p>\n<!-- /wp:paragraph -->',
			notes: [],
			footnotes: [],
		} ).bytes
	);
	all[ 'word/document.xml' ] = strToU8(
		strFromU8( all[ 'word/document.xml' ] ).replace(
			/<w:body>[^]*<\/w:body>/,
			() => `<w:body>${ body }</w:body>`
		)
	);
	return readDocxWithSource( zipSync( all ) ).index;
}
const compare = (
	body: string,
	original = BODY,
	own: Partial< CensusInput > = {}
) =>
	census( {
		before: indexOf( original ),
		after: indexOf( body ),
		decided: new Map(),
		isHidden: () => false,
		isShown: () => true,
		isReshaped: () => false,
		isUnedited: () => false,
		isRemoved: () => false,
		isShaped: () => false,
		isSettled: () => false,
		isTold: () => false,
		formats: new Set< string >(),
		opened: new Set< string >(),
		comments: new Set< string >(),
		hasSameLists: true,
		hasSameObjects: false,
		removed: { links: 0, images: 0, tables: 0, spans: 0, labels: 0 },
		...own,
	} );

describe( 'the last comparison of a file with the original', () => {
	it( 'says nothing about the same document', () => {
		assert.deepEqual( compare( BODY ), [] );
		assert.deepEqual( censusNotice( [], [] ), [] );
	} );

	it( 'says nothing about new text', () => {
		assert.deepEqual(
			compare( `${ BODY }<w:p>${ run( 'Other words' ) }</w:p>` ),
			[]
		);
	} );

	for ( const [ name, pattern, text ] of [
		[ 'paragraph style', /<w:pStyle [^>]*>/, '' ],
		[ 'paragraph format change', /<w:pPrChange.*?<\/w:pPrChange>/, '' ],
		[ 'field', FIELD, run( '7' ) ],
		[ 'link', /<\/?w:hyperlink[^>]*>/g, '' ],
		[ 'target of a link', 'w:anchor="there"', 'w:anchor="here"' ],
		[ 'character style', '<w:rStyle w:val="Odder"/>', '' ],
		[ 'direction', '<w:rtl/>', '' ],
		[ 'move', /w:moveTo/g, 'w:ins' ],
		[ 'mark of a move', '<w:moveTo w:id="2"', '<w:ins w:id="2"' ],
		[ 'insertion', /<w:ins .*?>|<\/w:ins>/g, '' ],
		[
			'author',
			`<w:ins w:id="4" ${ OTHER }`,
			'<w:ins w:id="4" w:author="Bob"',
		],
		[ 'span', '<w:gridSpan w:val="2"/>', '' ],
	] as Array< [ string, string | RegExp, string ] > ) {
		it( `misses a lost ${ name }`, () => {
			const body = BODY.replace( pattern, text );
			assert.notEqual( body, BODY );
			const [ notice ] = censusNotice( compare( body ), [] );
			assert.equal( notice?.code, 'not-kept' );
		} );
	}

	const untouched = { isUnedited: () => true, hasSameObjects: true };
	const LINE = ( text: string, properties = '' ) =>
		`<w:p><w:pPr>${ properties }</w:pPr>${ run( text ) }</w:p>`;

	for ( const [ name, original, pattern, text ] of [
		[ 'spacing', LINE( 'One', '<w:spacing w:after="9"/>' ), /<w:sp.*?>/ ],
		[
			'look that a new paragraph has now',
			LINE( 'One', '<w:spacing w:after="9"/>' ),
			LINE( 'One', '<w:spacing w:after="9"/>' ),
			LINE( 'One' ) + LINE( 'New', '<w:spacing w:after="9"/>' ),
		],
		[
			'border of a cell',
			BODY.replace(
				'<w:gridSpan',
				'<w:tcBorders><w:top/></w:tcBorders>$&'
			),
			/<w:tcBorders>.*?<\/w:tcBorders>/,
		],
		[
			'bookmark',
			`<w:p><w:bookmarkStart w:id="7" w:name="here"/><w:bookmarkEnd w:id="7"/>${ run(
				'One'
			) }</w:p>`,
			/<w:bookmark\w+ .*?>/g,
		],
		[
			'content control',
			`<w:sdt><w:sdtPr><w:tag w:val="a"/></w:sdtPr><w:sdtContent>${ LINE(
				'One'
			) }</w:sdtContent></w:sdt>`,
			/<\/?w:sdt\w*>|<w:tag .*?>/g,
		],
		[
			'date of a change',
			`<w:p><w:del w:id="1" ${ BY }>${ run(
				'gone',
				'',
				'w:delText'
			) }</w:del>${ run( 'One' ) }</w:p>`,
			'2026-01-02',
			'2025-01-02',
		],
		[
			'deletion of inserted text',
			`<w:p><w:ins w:id="1" ${ BY }><w:del w:id="2" ${ OTHER }>${ run(
				'gone',
				'',
				'w:delText'
			) }</w:del></w:ins>${ run( 'One' ) }</w:p>`,
			/<w:del .*?<\/w:del>/,
		],
		[
			'text of a drawing',
			`<w:p>${ run(
				'One'
			) }<w:r><w:pict><v:rect id="a" style="width:9pt"/></w:pict></w:r></w:p>`,
			'width:9pt',
			'width:8pt',
		],
		[
			'page size',
			`${ LINE( 'One' ) }<w:sectPr><w:pgSz w:w="9" w:h="8"/></w:sectPr>`,
			'w:h="8"',
			'w:h="7"',
		],
	] as Array< [ string, string, string | RegExp, string? ] > ) {
		it( `misses a lost ${ name } where nobody edited`, () => {
			const body = original.replace( pattern, () => text ?? '' );
			assert.notEqual( body, original );
			assert.deepEqual( compare( original, original, untouched ), [] );
			const [ notice ] = censusNotice(
				compare( body, original, untouched ),
				[]
			);
			assert.equal( notice?.code, 'not-kept' );
		} );
	}

	it( 'does not take one tracked paragraph end for another', () => {
		const mark = ( id: number ) =>
			`<w:pPr><w:rPr><w:del w:id="${ id }" ${ BY }/></w:rPr></w:pPr>`;
		const body = ( hidden: string ) =>
			`<w:p>${ hidden }${ run( 'One' ) }</w:p><w:p>${ mark( 2 ) }${ run(
				'Two'
			) }</w:p><w:p>${ run( 'End' ) }</w:p>`;
		const isShown = ( change: XmlElement ) =>
			change.attributes.some(
				( { name, value } ) => name === 'w:id' && value === '2'
			);
		assert.deepEqual(
			compare( body( '' ), body( mark( 1 ) ), {
				isShown,
				isHidden: ( change ) => ! isShown( change ),
			} ).map( ( { kind } ) => kind ),
			[ 'change' ]
		);
	} );

	it( 'says nothing about font hints', () => {
		assert.deepEqual(
			compare(
				LINE( 'One' ),
				LINE( 'One' ).replace(
					'<w:r>',
					'<w:r><w:rPr><w:rFonts w:hint="cs"/></w:rPr>'
				),
				untouched
			),
			[]
		);
	} );

	it( 'does not repeat what is told, and says the rest', () => {
		const body = ( text: string ) => `<w:p>${ text }</w:p>`;
		const both = body(
			`<w:ins w:id="4" ${ BY }>${ run(
				'One',
				'<w:sz w:val="40"/>'
			) }</w:ins><w:ins w:id="5" ${ OTHER }>${ run( ' Two' ) }</w:ins>`
		);
		const idOf = ( change: XmlElement ) => attr( change, 'w:id' );
		const kindsOf = ( isTold: ( change: XmlElement ) => boolean ) =>
			compare( body( run( 'One Two' ) ), both, {
				isHidden: () => true,
				isShown: () => false,
				isTold,
			} ).map( ( { kind, count } ) => [ kind, count ] );
		assert.deepEqual(
			kindsOf( () => true ),
			[ [ 'text-format', 1 ] ]
		);
		assert.deepEqual(
			kindsOf( ( change ) => idOf( change ) === '4' ),
			[
				[ 'text-format', 1 ],
				[ 'change', 1 ],
			]
		);
		assert.deepEqual(
			compare( body( run( 'One Two' ) ), both, {
				isTold: () => true,
				formats: new Set( [ '<w:sz w:val="40"/>' ] ),
			} ),
			[]
		);
	} );
} );
