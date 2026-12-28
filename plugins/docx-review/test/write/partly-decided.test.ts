import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { fromWordPress } from '../../src/core/from-wordpress.ts';
import { readDocx } from '../../src/core/read.ts';
import { resolve } from '../../src/core/resolve.ts';
import { toWordPress } from '../../src/core/to-wordpress.ts';

/** What somebody decided about each suggestion, by its number in the post. */
type Decisions = Record< number, 'accept' | 'reject' >;

const by = ( author: string ) =>
	`w:author="${ author }" w:date="2026-01-02T03:04:05Z"`;
const run = ( text: string, properties = '' ) =>
	`<w:r><w:rPr>${ properties }</w:rPr><w:t xml:space="preserve">${ text }</w:t></w:r>`;
const change = ( tag: string, id: number, content: string, author = 'Ann' ) =>
	`<w:${ tag } w:id="${ id }" ${ by( author ) }>${ content }</w:${ tag }>`;
const p = ( content: string, mark = '' ) =>
	`<w:p><w:pPr><w:rPr>${ mark }</w:rPr></w:pPr>${ content }</w:p>`;
const row = ( cells: string[], id?: number, author?: string ) =>
	`<w:tr>${
		id ? `<w:trPr>${ change( 'ins', id, '', author ) }</w:trPr>` : ''
	}${ cells
		.map(
			( cell ) =>
				`<w:tc><w:tcPr/>${ p(
					id ? change( 'ins', id, cell, author ) : cell
				) }</w:tc>`
		)
		.join( '' ) }</w:tr>`;
const table = ( ...rows: string[] ) =>
	`<w:tbl><w:tblPr/><w:tblGrid><w:gridCol/><w:gridCol/></w:tblGrid>${ rows.join(
		''
	) }</w:tbl>`;

function file( body: string, chunk = '' ) {
	const all: Record< string, Uint8Array > = unzipSync(
		fromWordPress( {
			content: '<!-- wp:paragraph -->\n<p>x</p>\n<!-- /wp:paragraph -->',
			notes: [],
			footnotes: [],
		} ).bytes
	);
	const edit = ( name: string, change_: ( xml: string ) => string ) => {
		all[ name ] = strToU8( change_( strFromU8( all[ name ] ) ) );
	};
	edit( 'word/document.xml', ( xml ) =>
		xml.replace(
			/<w:body>[^]*<\/w:body>/,
			() => `<w:body>${ body }</w:body>`
		)
	);
	if ( chunk ) {
		edit( 'word/_rels/document.xml.rels', ( xml ) =>
			xml.replace(
				'</Relationships>',
				'<Relationship Id="rId91" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/aFChunk" Target="part.html"/></Relationships>'
			)
		);
		edit( '[Content_Types].xml', ( xml ) =>
			xml.replace(
				/(<Types[^>]*>)/,
				'$1<Default Extension="html" ContentType="text/html"/>'
			)
		);
		all[ 'word/part.html' ] = strToU8( chunk );
	}
	return zipSync( all );
}

function exported(
	source: Uint8Array,
	decide: ( id: number ) => Decisions[ number ] | undefined,
	edit: ( content: string ) => string = ( content ) => content
) {
	const post = toWordPress( readDocx( source ) );
	const decisions: Decisions = {};
	for ( const { id, kind } of post.notes ) {
		const decision = kind === 'suggestion' ? decide( id ) : undefined;
		if ( decision ) {
			decisions[ id ] = decision;
		}
	}
	const { content } = resolve( post, decisions );
	const { bytes, losses } = fromWordPress( {
		...post,
		content: edit( content ),
		source,
	} );
	return {
		post,
		xml: strFromU8( unzipSync( bytes )[ 'word/document.xml' ] ),
		losses,
		codes: losses
			.filter( ( { severity } ) => severity !== 'preserved' )
			.map( ( { code } ) => code ),
	};
}

/**
 * The size of every run with a text.
 * @param xml
 * @param text
 */
const sizesOf = ( xml: string, text: string ) =>
	[ ...xml.matchAll( /<w:r>((?:(?!<\/w:r>).)*)<\/w:r>/g ) ]
		.filter( ( [ , inner ] ) => inner.includes( text ) )
		.map( ( [ , inner ] ) => /<w:sz w:val="(\d+)"/.exec( inner )?.[ 1 ] );

/**
 * Decides one suggestion at a time.
 * @param source
 * @param check
 */
function eachDecision(
	source: Uint8Array,
	check: ( result: ReturnType< typeof exported >, name: string ) => void
) {
	const { post } = exported( source, () => undefined );
	assert.ok( post.notes.length > 1 );
	for ( const { id } of post.notes ) {
		for ( const decision of [ 'accept', 'reject' ] as const ) {
			check(
				exported( source, ( own ) =>
					own === id ? decision : undefined
				),
				`${ decision } ${ id }`
			);
		}
	}
}

describe( 'a file of which only a part was decided', () => {
	it( 'keeps the look of a tracked row when another is decided', () => {
		const plain = '<w:b w:val="0"/>';
		const source = file(
			`${ table(
				row(
					[
						run( 'kiwi', `${ plain }<w:sz w:val="31"/>` ),
						run( 'lime', '<w:sz w:val="33"/>' ),
					],
					1
				),
				row( [ run( 'melon' ), run( 'nut' ) ], 2, 'Bob' )
			) }${ p( run( 'End' ) ) }`
		);
		eachDecision( source, ( { xml, codes }, name ) => {
			if ( xml.includes( 'kiwi' ) ) {
				assert.deepEqual( sizesOf( xml, 'kiwi' ), [ '31' ], name );
				assert.deepEqual( sizesOf( xml, 'lime' ), [ '33' ], name );
				assert.ok( xml.includes( plain ), name );
			}
			assert.ok( ! codes.includes( 'not-kept' ), name );
		} );
	} );

	it( 'keeps the font of text that is deleted and inserted anew', () => {
		// The end of the first paragraph is deleted: they are joined.
		const body = `${ p(
			`${ run( 'apple ', '<w:sz w:val="31"/>' ) }${ run(
				'berry ',
				'<w:sz w:val="33"/>'
			) }`,
			change( 'del', 1, '' )
		) }${ p(
			`${ run( 'cherry ', '<w:sz w:val="35"/>' ) }${ run(
				'date',
				'<w:sz w:val="37"/>'
			) }`
		) }${ p( run( 'End' ) ) }`;
		for ( const word of [ 'apple', 'cherry' ] ) {
			const { xml, codes } = exported(
				file( body ),
				() => undefined,
				( content ) => content.replace( word, 'zebra' )
			);
			assert.match( xml, /zebra/ );
			for ( const [ text, size ] of [
				[ 'berry', '33' ],
				[ 'date', '37' ],
			] ) {
				assert.deepEqual(
					[ ...new Set( sizesOf( xml, text ) ) ],
					[ size ]
				);
			}
			assert.ok( ! codes.includes( 'not-kept' ) );
			assert.ok( ! codes.includes( 'text-format' ) );
		}
	} );

	it( 'only says that changes are gone when they are', () => {
		const source = file(
			`${ p(
				`${ run( 'apple ' ) }${ change(
					'ins',
					1,
					run( 'berry ' ),
					'Bob'
				) }`,
				change( 'del', 2, '' )
			) }${ p(
				`${ run( 'cherry ' ) }${ change(
					'ins',
					3,
					run( 'date ' ),
					'Cyd'
				) }`
			) }${ p( run( 'End' ) ) }`
		);
		eachDecision( source, ( { xml, losses }, name ) => {
			for ( const { code, message } of losses ) {
				if ( code !== 'nested-change' ) {
					continue;
				}
				for ( const [ author ] of message.matchAll( /Ann|Bob|Cyd/g ) ) {
					assert.ok(
						! xml.includes( `w:author="${ author }"` ),
						`${ name } ${ author }`
					);
				}
			}
		} );
	} );

	it( 'takes no decision on a move for a loss', () => {
		const range = ( tag: string, id: number, content: string ) =>
			`<w:${ tag }RangeStart w:id="${ id }" ${ by(
				'Ann'
			) } w:name="m"/>${ content }<w:${ tag }RangeEnd w:id="${ id }"/>`;
		const moved = ( tag: string, id: number ) =>
			[ 'one', 'two' ]
				.map( ( text, i ) =>
					p(
						change( tag, id + i * 2, run( text ) ),
						change( tag, id + i * 2 + 1, '' )
					)
				)
				.join( '' );
		const source = file(
			`${ p( run( 'Start' ) ) }${ range(
				'moveFrom',
				1,
				moved( 'moveFrom', 10 )
			) }${ p( run( 'Middle' ) ) }${ range(
				'moveTo',
				2,
				moved( 'moveTo', 20 )
			) }${ p( run( 'End' ) ) }`
		);
		const ids = exported( source, () => undefined ).post.notes.map(
			( { id } ) => id
		);
		for ( let mask = 1; mask < 3 ** ids.length; mask++ ) {
			const { codes } = exported(
				source,
				( id ) =>
					( [ undefined, 'accept', 'reject' ] as const )[
						Math.floor( mask / 3 ** ids.indexOf( id ) ) % 3
					]
			);
			assert.ok( ! codes.includes( 'not-kept' ), `${ mask }` );
		}
	} );

	it( 'says once that an embedded file is text now', () => {
		const source = file(
			`${ p(
				change( 'ins', 1, run( 'New' ) )
			) }<w:altChunk r:id="rId91"/>${ p( run( 'End' ) ) }`,
			'<html><body><p>Words of it</p></body></html>'
		);
		const { xml, codes } = exported(
			source,
			() => undefined,
			( content ) => content.replace( 'Words of it', 'Other words' )
		);
		assert.match( xml, /Other/ );
		assert.deepEqual( codes, [ 'embedded-file' ] );
		assert.ok(
			! exported( source, () => 'accept' ).codes.includes( 'not-kept' )
		);
	} );
} );
