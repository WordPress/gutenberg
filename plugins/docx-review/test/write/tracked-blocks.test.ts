import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { fromWordPress } from '../../src/core/from-wordpress.ts';
import { readDocx } from '../../src/core/read.ts';
import { resolve } from '../../src/core/resolve.ts';
import { toWordPress } from '../../src/core/to-wordpress.ts';

const BY = 'w:author="Ann" w:date="2026-01-02T03:04:05Z"';
const NEW =
	'<!-- wp:paragraph -->\n<p>New words here.</p>\n<!-- /wp:paragraph -->';
const PNG = Uint8Array.from(
	atob(
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
	),
	( char ) => char.charCodeAt( 0 )
);

const run = ( text: string, properties = '', tag = 'w:t' ) =>
	`<w:r>${
		properties && `<w:rPr>${ properties }</w:rPr>`
	}<${ tag } xml:space="preserve">${ text }</${ tag }></w:r>`;
const change = ( tag: string, id: number, content: string ) =>
	`<w:${ tag } w:id="${ id }" ${ BY }>${ content }</w:${ tag }>`;
const p = ( content: string, mark = '', properties = '' ) =>
	`<w:p><w:pPr>${ properties }${
		mark && `<w:rPr>${ mark }</w:rPr>`
	}</w:pPr>${ content }</w:p>`;
const mark = ( tag: string, id: number ) =>
	`<w:${ tag } w:id="${ id }" ${ BY }/>`;

function file( body: string ) {
	const all: Record< string, Uint8Array > = unzipSync(
		fromWordPress( { content: NEW, notes: [], footnotes: [] } ).bytes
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
	edit( 'word/_rels/document.xml.rels', ( xml ) =>
		xml.replace(
			'</Relationships>',
			'<Relationship Id="rId90" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/p.png"/></Relationships>'
		)
	);
	edit( '[Content_Types].xml', ( xml ) =>
		/Extension="png"/.test( xml )
			? xml
			: xml.replace(
					/(<Types[^>]*>)/,
					'$1<Default Extension="png" ContentType="image/png"/>'
				)
	);
	all[ 'word/media/p.png' ] = PNG;
	return zipSync( all );
}

/**
 * Exports a post after an edit, without and with the last comparison.
 * @param body
 * @param edit
 */
function edited( body: string, edit: ( content: string ) => string ) {
	const source = file( body );
	const post = toWordPress( readDocx( source ) );
	const content = edit( post.content );
	assert.notEqual( content, post.content );
	const input = { ...post, content, source };
	const { bytes, losses } = fromWordPress( input );
	return {
		xml: strFromU8( unzipSync( bytes )[ 'word/document.xml' ] ),
		codes: losses.map( ( { code } ) => code ),
		content,
	};
}

/**
 * The places between two blocks of a post.
 * @param content
 */
const placesIn = ( content: string ) =>
	[ ...content.matchAll( /<!-- \/wp:[\w-]+ -->(?=\s*<!-- wp:)/g ) ].map(
		( { index, 0: text } ) => index + text.length
	);
const addAt = ( place: number ) => ( content: string ) => {
	const at = placesIn( content )[ place ];
	return `${ content.slice( 0, at ) }\n\n${ NEW }${ content.slice( at ) }`;
};
const count = ( xml: string, pattern: RegExp ) =>
	( xml.match( pattern ) ?? [] ).length;

/**
 * Adds a paragraph at every place and compares how often things occur.
 * @param body
 * @param patterns
 * @param isInside Whether a place is in a field that has to go.
 */
function everywhere(
	body: string,
	patterns: RegExp[],
	isInside: ( place: number ) => boolean = () => false
) {
	const total = placesIn(
		toWordPress( readDocx( file( body ) ) ).content
	).length;
	assert.ok( total > 1 );
	for ( let place = 0; place < total; place++ ) {
		const { xml, codes } = edited( body, addAt( place ) );
		assert.match( xml, /New words here/ );
		if ( isInside( place ) ) {
			assert.deepEqual( codes, [ 'field-text' ] );
			codes.pop();
		}
		assert.deepEqual(
			[ codes, ...patterns.map( ( item ) => count( xml, item ) ) ],
			[ [], ...patterns.map( ( item ) => count( body, item ) ) ],
			`place ${ place }`
		);
	}
}

const picture = ( id: number ) =>
	`<w:r><w:drawing><wp:anchor xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${ id }" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="952500" cy="476250"/><wp:wrapSquare wrapText="bothSides"/><wp:docPr id="${ id }" name="P${ id }"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${ id }" name="P"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId90"/></pic:blipFill><pic:spPr/></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;

const CHANGES = [
	/<w:ins /g,
	/<w:del /g,
	/<w:moveFrom /g,
	/<w:moveTo /g,
	/<w:rPrChange /g,
	/<w:pPrChange /g,
];

describe( 'a new paragraph inside a block of tracked ones', () => {
	for ( const kind of [ 'ins', 'del' ] ) {
		it( `keeps a table of contents under ${ kind }`, () => {
			const text = kind === 'del' ? 'w:delText' : 'w:t';
			const code = kind === 'del' ? 'w:delInstrText' : 'w:instrText';
			const part = ( type: string ) =>
				`<w:r><w:fldChar w:fldCharType="${ type }"/></w:r>`;
			const line = ( n: number, start = '', end = '' ) =>
				p(
					( start && change( kind, n * 10, start ) ) +
						`<w:hyperlink w:anchor="_Toc${ n }" w:history="1">${ change(
							kind,
							n * 10 + 1,
							run(
								`Chapter ${ n }`,
								'<w:rStyle w:val="Hyperlink"/>',
								text
							) +
								'<w:r><w:tab/></w:r>' +
								part( 'begin' ) +
								run( ` PAGEREF _Toc${ n } \\h `, '', code ) +
								part( 'separate' ) +
								run( String( n ), '', text ) +
								part( 'end' )
						) }</w:hyperlink>` +
						( end && change( kind, n * 10 + 2, end ) ),
					mark( kind, n * 10 + 3 ),
					'<w:pStyle w:val="TOC1"/>'
				);
			everywhere(
				p( run( 'Before.' ) ) +
					line(
						1,
						part( 'begin' ) +
							run( ' TOC \\o "1-3" \\h ', '', code ) +
							part( 'separate' )
					) +
					line( 2 ) +
					line( 3, '', part( 'end' ) ) +
					p( run( 'After.' ) ),
				[
					/<w:hyperlink /g,
					/PAGEREF/g,
					/"TOC1"/g,
					/w:val="Hyperlink"/g,
					new RegExp( `<w:rPr><w:${ kind } `, 'g' ),
				],
				// The new text would come and go with the whole table.
				( place ) => place === 1 || place === 2
			);
		} );
	}

	it( 'keeps pictures floating', () => {
		everywhere(
			p( run( 'Before.' ) ) +
				p( picture( 1 ) + run( 'Text one' ), mark( 'del', 1 ) ) +
				p(
					change(
						'del',
						2,
						picture( 2 ) + run( 'Text one', '', 'w:delText' )
					),
					mark( 'ins', 3 )
				) +
				p( change( 'ins', 4, picture( 3 ) + run( 'Text two' ) ) ) +
				p( run( 'After.' ) ),
			[ /<wp:anchor /g, /Text one/g, /Text two/g ]
		);
	} );

	it( 'keeps marks of moved paragraphs as moves', () => {
		const range = ( tag: string, id: number, name: string ) =>
			`<w:${ tag }RangeStart w:id="${ id }" w:name="${ name }" ${ BY }/>`;
		const moved = ( tag: string, id: number ) =>
			range( tag, id, 'm1' ) +
			p(
				change( tag, id + 1, run( 'Moved one.', '', 'w:t' ) ),
				mark( tag, id + 2 )
			) +
			p(
				change( tag, id + 3, run( 'Moved two.' ) ),
				mark( tag, id + 4 )
			) +
			`<w:${ tag }RangeEnd w:id="${ id }"/>`;
		everywhere(
			p( run( 'Before.' ) ) +
				moved( 'moveFrom', 10 ) +
				p( run( 'Between.' ) ) +
				moved( 'moveTo', 20 ) +
				p( run( 'After.' ) ),
			[ ...CHANGES, /<w:move\w+Range(?:Start|End) /g ]
		);
	} );
} );

describe( 'a whole word that is replaced', () => {
	const replaced = ( properties: string ) => {
		const result = edited(
			p( run( 'One ' ) + run( 'word', properties ) + run( ' more.' ) ),
			( content ) => content.replace( 'word', 'zebra' )
		);
		assert.deepEqual( result.codes, [] );
		return /<w:r>(?:(?!<\/w:r>).)*zebra/.exec( result.xml )![ 0 ];
	};

	for ( const [ name, properties ] of [
		[ 'character style', '<w:rStyle w:val="Strong"/>' ],
		[ 'direction', '<w:rtl/>' ],
		[
			'hidden format change',
			`<w:color w:val="FF0000"/><w:rPrChange w:id="7" ${ BY }><w:rPr/></w:rPrChange>`,
		],
	] ) {
		it( `keeps its ${ name }`, () => {
			assert.ok( replaced( properties ).includes( properties ) );
		} );
	}

	it( 'keeps a tracked deletion around the end of a field', () => {
		const part = ( type: string ) =>
			`<w:r><w:fldChar w:fldCharType="${ type }"/></w:r>`;
		const { xml, codes } = edited(
			p(
				run( 'See ' ) +
					part( 'begin' ) +
					run( ' REF x ', '', 'w:instrText' ) +
					part( 'separate' ) +
					run( 'word' ) +
					change( 'del', 5, part( 'end' ) ) +
					run( ' more.' )
			),
			( content ) => content.replace( 'word', 'zebra' )
		);
		assert.ok( codes.length || /<w:del [^>]*><w:r><w:fldChar/.test( xml ) );
		assert.ok( codes.length || count( xml, /<w:fldChar /g ) === 3 );
	} );
} );

describe( 'small things next to an edit', () => {
	it( 'keeps a move whose text is replaced', () => {
		const { xml, codes } = edited(
			p( run( 'Before.' ) ) +
				p( change( 'moveFrom', 1, run( 'word' ) ) + run( ' one' ) ) +
				p( change( 'moveTo', 2, run( 'word' ) ) + run( ' two' ) ),
			( content ) => content.replace( /word(?=<\/mark> two)/, 'zebra' )
		);
		assert.deepEqual( codes, [] );
		assert.match( xml, /<w:moveTo [^>]*>(?:(?!<\/w:moveTo>).)*zebra/ );
	} );

	it( 'keeps the marks of the cells of a tracked row', () => {
		const cell = ( id: number, text: string ) =>
			`<w:tc><w:tcPr/>${ p(
				change( 'ins', id, run( text ) ),
				mark( 'ins', id + 1 )
			) }</w:tc>`;
		const { xml } = edited(
			`<w:tbl><w:tblPr/><w:tblGrid><w:gridCol/><w:gridCol/></w:tblGrid><w:tr><w:trPr>${ mark(
				'ins',
				1
			) }</w:trPr>${ cell( 2, 'one' ) }${ cell(
				4,
				'two'
			) }</w:tr></w:tbl>${ p( run( 'End.' ) ) }`,
			( content ) => content.replace( 'two', 'zebra' )
		);
		assert.equal( count( xml, /<w:rPr><w:ins /g ), 2 );
	} );

	it( 'puts a comment on an emptied line on the next one', () => {
		const comments =
			'<!-- wp:paragraph -->\n<p>Near</p>\n<!-- /wp:paragraph -->';
		const { bytes } = fromWordPress( {
			content: `${ comments.replace(
				'Near',
				'<mark data-id="1" class="wp-note">Gone</mark>'
			) }\n\n${ comments }\n\n${ comments.replace( 'Near', 'Last' ) }`,
			notes: [
				{
					id: 1,
					kind: 'comment',
					author: 'Ann',
					text: 'Hello',
					word: { wordIds: [], author: 'Ann' },
				},
			],
			footnotes: [],
		} );
		const post = toWordPress( readDocx( bytes ) );
		const at = post.content.indexOf( '<!-- wp:', 1 );
		const next = fromWordPress( {
			...post,
			content: post.content.slice( at ),
			source: bytes,
		} );
		const xml = strFromU8( unzipSync( next.bytes )[ 'word/document.xml' ] );
		assert.match( xml, /Near(?:(?!<\/w:p>).)*<w:commentReference/ );
	} );

	it( 'keeps the target of a link when one end of it moves', () => {
		const { xml } = edited(
			p(
				`<w:bookmarkStart w:id="1" w:name="here"/>${ run( 'First.' ) }`
			) +
				p( `${ run( 'Second.' ) }<w:bookmarkEnd w:id="1"/>` ) +
				p(
					`<w:hyperlink w:anchor="here">${ run(
						'Link'
					) }</w:hyperlink>`
				),
			( content ) => content.slice( content.indexOf( '<!-- wp:', 1 ) )
		);
		assert.match( xml, /<w:bookmarkStart [^>]*w:name="here"/ );
		assert.match( xml, /<w:bookmarkEnd / );
	} );
} );

const HEADER = '<w:tblHeader/>';

describe( 'a table with rows that were decided and others that were not', () => {
	const looks = '<w:b w:val="0"/><w:sz w:val="16"/>';
	const row = ( text: string, tag = '', id = 0, more = '' ) => {
		const cell = ( at: number ) => {
			const content = run(
				`${ text }${ at }`,
				looks,
				tag === 'del' ? 'w:delText' : 'w:t'
			);
			return `<w:tc><w:tcPr/>${ p(
				tag ? change( tag, id + at * 2, content ) : content,
				( tag && mark( tag, id + at * 2 + 1 ) ) + looks
			) }</w:tc>`;
		};
		return `<w:tr>${
			tag && `<w:trPr>${ more }${ mark( tag, id ) }</w:trPr>`
		}${ cell( 1 ) }${ cell( 2 ) }</w:tr>`;
	};
	const table = ( ...rows: string[] ) =>
		`<w:tbl><w:tblPr/><w:tblGrid><w:gridCol/><w:gridCol/></w:tblGrid>${ rows.join(
			''
		) }</w:tbl>${ p( run( 'End.' ) ) }`;

	for ( const rows of [
		[ row( 'a' ), row( 'old', 'del', 10 ), row( 'new', 'ins', 20 ) ],
		[ row( 'a' ), row( 'new', 'ins', 20 ), row( 'old', 'del', 10 ) ],
		[ row( 'old', 'del', 10 ), row( 'new', 'ins', 20 ), row( 'a' ) ],
		[
			row( 'old', 'del', 10, HEADER ),
			row( 'new', 'ins', 20 ),
			row( 'a' ),
		],
		[
			row( 'old', 'del', 10, HEADER ),
			row( 'new', 'ins', 20, HEADER ),
			row( 'a' ),
		],
		[
			row( 'old', 'del', 10 ),
			row( 'new', 'ins', 20, HEADER ),
			row( 'a' ),
		],
		[
			row( 'new', 'ins', 20, HEADER ),
			row( 'old', 'del', 10, HEADER ),
			row( 'a' ),
		],
		[
			row( 'new', 'ins', 20 ),
			row( 'old', 'del', 10, HEADER ),
			row( 'a' ),
		],
	] ) {
		for ( const [ kind, decision ] of [
			[ 'delete', 'accept' ],
			[ 'delete', 'reject' ],
			[ 'insert', 'accept' ],
			[ 'insert', 'reject' ],
		] as const ) {
			it( `keeps looks: ${ kind } ${ decision }, ${ rows
				.map( ( text ) => />(\w+)1</.exec( text )![ 1 ] )
				.join() }`, () => {
				const source = file( table( ...rows ) );
				const post = toWordPress( readDocx( source ) );
				const own = post.notes.filter( ( { word } ) =>
					word.kind?.includes( kind )
				);
				assert.ok( own.length );
				const after = resolve(
					post,
					Object.fromEntries(
						own.map( ( { id } ) => [ id, decision ] )
					)
				);
				const { bytes } = fromWordPress( {
					...after,
					media: post.media,
					source,
					notes: post.notes.map( ( note ) =>
						own.includes( note )
							? {
									...note,
									decision:
										decision === 'accept'
											? ( 'accepted' as const )
											: ( 'rejected' as const ),
								}
							: note
					),
				} );
				const xml = strFromU8(
					unzipSync( bytes )[ 'word/document.xml' ]
				);
				const cells = count( xml, /<w:tc>/g );
				assert.equal( count( xml, /<w:sz /g ), cells * 2 );
				assert.equal( count( xml, /<w:b w:val="0"\/>/g ), cells * 2 );
			} );
		}
	}
} );

describe( 'what an edit next to it leaves alone', () => {
	const field = ( code: string, result: string ) =>
		[
			'<w:r><w:fldChar w:fldCharType="begin"/></w:r>',
			run( code, '', 'w:instrText' ),
			'<w:r><w:fldChar w:fldCharType="separate"/></w:r>',
			run( result ),
			'<w:r><w:fldChar w:fldCharType="end"/></w:r>',
		].join( '' );
	const page = p( `${ run( 'Page ' ) }${ field( ' PAGE ', '7' ) }` );

	it( 'takes a field away when its text was changed', () => {
		const { xml, codes } = edited( page, ( post ) =>
			post.replace( 'Page 7', 'Page 9' )
		);
		assert.ok( ! /fldChar|instrText/.test( xml ), xml );
		assert.match( xml, />9<\/w:t>/ );
		assert.ok( codes.includes( 'field-text' ) );
	} );

	for ( const text of [ 'The Page 7', 'Page 7 of ten' ] ) {
		it( `keeps a field when the post says "${ text }"`, () => {
			const { xml, codes } = edited( page, ( post ) =>
				post.replace( 'Page 7', text )
			);
			assert.equal( xml.match( /<w:fldChar /g )?.length, 3 );
			assert.deepEqual( codes, [] );
		} );
	}

	const BOX =
		'<w:r><w:pict><v:shape xmlns:v="urn:schemas-microsoft-com:vml" style="width:90pt;height:30pt"><v:textbox><w:txbxContent><w:p><w:r><w:t>In the box</w:t></w:r></w:p></w:txbxContent></v:textbox></v:shape></w:pict></w:r>';

	for ( const [ name, edit ] of [
		[
			'typed',
			( post: string ) =>
				post.replace( '</small></p>', '</small>After</p>' ),
		],
		[
			'joined',
			( post: string ) =>
				post.replace( /(<\/small>)<\/p>.*?<p>(?=After)/s, '$1' ),
		],
	] as Array< [ string, ( post: string ) => string ] > ) {
		it( `puts text that is ${ name } after a text box there`, () => {
			const { xml } = edited(
				p( run( 'Before ' ) + BOX ) + p( run( 'After' ) ),
				edit
			);
			const [ first ] = xml.match( /<w:p[ >].*?Before.*$/s )!;
			assert.ok(
				first.indexOf( '</w:pict>' ) < first.indexOf( '>After<' ),
				first
			);
		} );
	}

	it( 'keeps a deletion undecided when its paragraph is joined', () => {
		const { xml } = edited(
			p( run( 'One ' ) ) +
				p(
					change( 'del', 1, run( 'two', '', 'w:delText' ) ),
					mark( 'del', 2 )
				) +
				p( run( 'three' ) ),
			( post ) => post.replace( /(One)&nbsp;<\/p>.*?<p>(?=two)/s, '$1 ' )
		);
		assert.match( xml, /<w:del [^>]*Ann[^>]*>.*?<w:delText[^>]*>two</s );
	} );

	it( 'leaves the other rows alone when a row is deleted', () => {
		const cell = ( text: string, properties = '' ) =>
			`<w:tc><w:tcPr><w:tcW w:w="99" w:type="dxa"/>${ properties }</w:tcPr>${ p(
				run( text )
			) }${ p( run( `${ text } more` ) ) }</w:tc>`;
		const rows = [
			`<w:tr>${ cell( 'a1' ) }${ cell( 'a2' ) }</w:tr>`,
			`<w:tr>${ cell( 'b1' ) }${ cell(
				'b2',
				mark( 'cellIns', 5 )
			) }</w:tr>`,
			`<w:tr>${ cell( 'c1' ) }${ cell( 'c2' ) }</w:tr>`,
		];
		const { xml } = edited(
			`<w:tbl><w:tblPr/><w:tblGrid><w:gridCol/><w:gridCol/></w:tblGrid>${ rows.join(
				''
			) }</w:tbl>${ p( '' ) }`,
			( post ) => post.replace( /<tr>(?:(?!<tr>).)*c1.*?<\/tr>/s, '' )
		);
		assert.ok( xml.includes( rows[ 0 ] ), xml );
		assert.ok( ! xml.includes( 'c1' ) );
		assert.equal( xml.match( /<w:br\/>/g ), null );
	} );

	it( 'keeps the marked end of a paragraph before a table', () => {
		const { xml } = edited(
			`${ p( run( 'Before' ), mark( 'del', 1 ) ) }<w:tbl><w:tblPr/><w:tblGrid><w:gridCol/></w:tblGrid><w:tr><w:tc><w:tcPr/>${ p(
				run( 'cell' )
			) }</w:tc></w:tr></w:tbl>${ p( run( 'End' ) ) }`,
			( post ) => post.replace( '\n\n<!-- wp:table', `\n\n${ NEW }$&` )
		);
		assert.match( xml, /<w:rPr><w:del w:id="\d+" w:author="Ann"/ );
	} );

	it( 'keeps the formatting of a comment that got more words', () => {
		const all = unzipSync(
			fromWordPress( {
				content:
					'<!-- wp:paragraph {"metadata":{"noteId":[1]}} -->\n<p><mark data-id="1" class="wp-note">Text</mark></p>\n<!-- /wp:paragraph -->',
				notes: [
					{ id: 1, kind: 'comment', author: 'Ann', text: 'Say it' },
				],
				footnotes: [],
			} as unknown as Parameters< typeof fromWordPress >[ 0 ] ).bytes
		);
		all[ 'word/comments.xml' ] = strToU8(
			strFromU8( all[ 'word/comments.xml' ] ).replace(
				/<w:p[ >][^]*<\/w:p>/,
				p(
					`${ run( 'Say ' ) }${ run( 'it', '<w:strike/>' ) }`,
					'',
					'<w:pStyle w:val="Odd"/>'
				)
			)
		);
		const source = zipSync( all );
		const post = toWordPress( readDocx( source ) );
		const { bytes, losses } = fromWordPress( {
			...post,
			source,
			notes: post.notes.map( ( note ) => ( {
				...note,
				text: `${ note.text } twice`,
			} ) ),
		} );
		const xml = strFromU8( unzipSync( bytes )[ 'word/comments.xml' ] );
		assert.match( xml, /<w:pStyle w:val="Odd"\/>/ );
		assert.match( xml, /<w:strike\/><\/w:rPr><w:t[^>]*>it/ );
		assert.match( xml, /twice/ );
		assert.deepEqual( losses, [] );
	} );
} );
