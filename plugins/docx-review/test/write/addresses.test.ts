import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { unzipSync, strFromU8, strToU8, zipSync } from 'fflate';
import { externalContent, hostOf } from '../../src/core/external.ts';
import { fromWordPress } from '../../src/core/from-wordpress.ts';
import { readDocx } from '../../src/core/read.ts';
import { toWordPress } from '../../src/core/to-wordpress.ts';
import { linkAddress } from '../../src/core/write-links.ts';
import { openPackage } from '../../src/core/zip.ts';

const paragraph = ( html: string ) =>
	`<!-- wp:paragraph -->\n<p>${ html }</p>\n<!-- /wp:paragraph -->`;
const REL =
	'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const plain = ( html: string, options = {} ) =>
	fromWordPress( {
		content: paragraph( html ),
		notes: [],
		footnotes: [],
		...options,
	} );
const relsOf = ( bytes: Uint8Array ) =>
	strFromU8( unzipSync( bytes )[ 'word/_rels/document.xml.rels' ] );
const bodyOf = ( bytes: Uint8Array ) =>
	strFromU8( unzipSync( bytes )[ 'word/document.xml' ] );

/**
 * A file with more relationships, parts and body.
 * @param root0
 * @param root0.rels
 * @param root0.body
 * @param root0.parts
 */
function file( {
	rels = '',
	body = '',
	parts = {},
}: {
	rels?: string;
	body?: string;
	parts?: Record< string, string | Uint8Array >;
} ) {
	const all: Record< string, Uint8Array > = unzipSync(
		plain( 'Text' ).bytes
	);
	const edit = ( name: string, from: RegExp, to: string ) => {
		const now = strFromU8( all[ name ] );
		assert.match( now, from );
		all[ name ] = strToU8( now.replace( from, () => to ) );
	};
	edit(
		'word/_rels/document.xml.rels',
		/<\/Relationships>/,
		`${ rels }</Relationships>`
	);
	if ( body ) {
		edit( 'word/document.xml', /<w:body>/, `<w:body>${ body }` );
	}
	for ( const [ name, text ] of Object.entries( parts ) ) {
		all[ name ] = typeof text === 'string' ? strToU8( text ) : text;
	}
	return zipSync( all );
}
const rel = ( id: string, type: string, target: string, mode = 'External' ) =>
	`<Relationship Id="${ id }" Type="${ REL }/${ type }" Target="${ target }" TargetMode="${ mode }"/>`;
const link = ( id: string, text: string ) =>
	`<w:p><w:hyperlink r:id="${ id }" xmlns:r="${ REL }"><w:r><w:t>${ text }</w:t></w:r></w:hyperlink></w:p>`;

const FORBIDDEN = [
	'javascript:alert(1)',
	'  java\tscript:alert(1)',
	'file:///c:/x.exe',
	'file://server/x',
	'\\\\server\\share\\x',
	'/\\server\\share',
	'ms-word:ofe|u|https://x.example/y',
	'search-ms:query=x',
	'data:text/html,x',
	'vbscript:x',
	'sms:123',
];

test( 'only addresses Word may open are links', () => {
	for ( const href of FORBIDDEN ) {
		for ( const postUrl of [ undefined, 'https://site.example/post/' ] ) {
			assert.equal( linkAddress( href, postUrl ), undefined, href );
			const { bytes, losses } = plain( `a <a href="${ href }">text</a>`, {
				postUrl,
			} );
			assert.ok( ! bodyOf( bytes ).includes( 'hyperlink' ), href );
			assert.ok( ! relsOf( bytes ).includes( 'External' ), href );
			assert.match( bodyOf( bytes ), /text/ );
			assert.deepEqual(
				losses.map( ( { code, count } ) => [ code, count ] ),
				[ [ 'link-address', 1 ] ],
				href
			);
		}
	}
	for ( const href of [
		'http://x.example/',
		'HTTPS://x.example/a?b=1&amp;c=2',
		'ftp://x.example/a',
		'mailto:a@x.example',
		'tel:+123',
		'#place',
	] ) {
		const { bytes, losses } = plain( `<a href="${ href }">text</a>` );
		assert.ok( ! losses.some( ( { code } ) => code === 'link-address' ) );
		assert.ok(
			`${ relsOf( bytes ) }${ bodyOf( bytes ) }`.includes(
				href.replace( /^#/, 'anchor="' )
			),
			href
		);
	}
} );

test( 'links within the site get a full address', () => {
	const postUrl = 'https://site.example/blog/post/';
	for ( const [ href, full ] of [
		[ '/about?a=1', 'https://site.example/about?a=1' ],
		[ '../other/', 'https://site.example/blog/other/' ],
		[ '//cdn.example/x', 'https://cdn.example/x' ],
	] ) {
		const { bytes, losses } = plain( `<a href="${ href }">x</a>`, {
			postUrl,
		} );
		assert.ok( relsOf( bytes ).includes( `"${ full }"` ), href );
		assert.deepEqual( losses, [] );
		assert.equal(
			plain( `<a href="${ href }">x</a>` ).losses[ 0 ].code,
			'link-address'
		);
	}
	assert.equal( linkAddress( '/x', 'file:///c:/' ), undefined );
} );

test( 'links in pictures, tables and footnotes are checked too', () => {
	const bad = '<a href="file://server/x">';
	const { bytes, losses } = fromWordPress( {
		content: [
			`<!-- wp:image -->\n<figure class="wp-block-image">${ bad }<img src="https://s.example/a.png" alt=""/></a></figure>\n<!-- /wp:image -->`,
			`<!-- wp:table -->\n<figure class="wp-block-table"><table><tbody><tr><td>${ bad }cell</a></td></tr></tbody></table></figure>\n<!-- /wp:table -->`,
			paragraph(
				'x<sup data-fn="n" class="fn"><a href="#n" id="n-link">1</a></sup>'
			),
		].join( '\n\n' ),
		notes: [],
		footnotes: [ { id: 'n', content: `${ bad }note</a>` } ],
	} );
	const all = unzipSync( bytes );
	for ( const [ name, part ] of Object.entries( all ) ) {
		assert.ok( ! strFromU8( part ).includes( 'file://server' ), name );
	}
	assert.equal(
		losses.find( ( { code } ) => code === 'link-address' )?.count,
		3
	);
	assert.ok( ! losses.some( ( { code } ) => code === 'export-differs' ) );
} );

test( 'links of the file stay as they are', () => {
	const source = file( {
		rels:
			rel( 'rL1', 'hyperlink', 'ms-word:ofe|u|https://x.example/y' ) +
			rel( 'rL2', 'hyperlink', 'other.docx' ),
		body: link( 'rL1', 'unsafe' ) + link( 'rL2', 'relative' ),
	} );
	const { content, notes, footnotes } = toWordPress( readDocx( source ) );
	assert.match( content, /href="other.docx"/ );
	const input = { content, notes, footnotes, source };
	assert.equal( fromWordPress( input ).bytes, source );
	const { bytes, losses } = fromWordPress( {
		...input,
		content: content
			.replace( 'unsafe', 'unsafe more' )
			.replace( 'relative', 'relative more' )
			.replace( 'Text', '<a href="javascript:x">Text</a>' ),
	} );
	assert.equal( bodyOf( bytes ).match( /<w:hyperlink/g )?.length, 2 );
	assert.match( relsOf( bytes ), /ms-word:ofe/ );
	assert.match( relsOf( bytes ), /"other\.docx"/ );
	assert.deepEqual(
		losses.map( ( { code } ) => code ),
		[ 'link-address' ]
	);
} );

test( 'the computer an address is on', () => {
	for ( const [ address, host ] of [
		[ 'http://good.example@evil.example/', 'evil.example' ],
		[ 'https://b\u00fccher.example/x', 'xn--bcher-kva.example' ],
		[ '\\\\evil.example\\share\\x.dotm', 'evil.example' ],
		[ '//evil.example/x', 'evil.example' ],
		[ 'file://evil.example/x', 'evil.example' ],
		[ 'file:///\\\\evil.example\\x', 'evil.example' ],
		[ 'file:///%5C%5Cevil.example%5Cx', 'evil.example' ],
		[ '\\\\evil.example@SSL\\DavWWWRoot\\x', 'evil.example' ],
		[ '\\\\evil.example@SSL@8080\\x', 'evil.example' ],
		[ '\\\\?\\UNC\\evil.example\\x', 'evil.example' ],
		[ 'mhtml:https://evil.example/x!y', 'evil.example' ],
		[ 'http://%zz/', 'an unknown address' ],
		[ 'ms-thing:x', 'an unknown address' ],
		[ 'file:///C:\\Templates\\x.dot', undefined ],
		[ 'file://C:/x.dot', undefined ],
		[ 'C:\\x.dot', undefined ],
		[ '\\\\?\\C:\\x', undefined ],
		[ 'media/x.png', undefined ],
	] ) {
		assert.equal( hostOf( address! ), host, address );
	}
} );

const field = ( ...code: string[] ) =>
	`<w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r>${ code
		.map(
			( part ) =>
				`<w:r><w:instrText xml:space="preserve">${ part }</w:instrText></w:r>`
		)
		.join(
			''
		) }<w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>shown</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>`;

test( 'names what Word loads from elsewhere, and leaves it in the file', () => {
	const source = file( {
		rels:
			rel( 'rP1', 'image', 'https://track.example/1.gif', 'EXTERNAL' ) +
			rel( 'rP2', 'image', 'https://track.example/2.gif' ) +
			rel( 'rO1', 'oleObject', '\\\\ole.example\\x' ) +
			rel( 'rS1', 'subDocument', 'https://sub.example/x' ) +
			rel( 'rH1', 'hyperlink', 'https://link.example/' ),
		body:
			field( ' INCLUDEPIC', 'TURE "https://field.example/a.png" \\d ' ) +
			field(
				' LINK Excel.Sheet.8 "\\\\\\\\smb.example\\\\s\\\\x.xls" A1 '
			) +
			field( ' HYPERLINK "https://link.example/" ' ) +
			`<w:p><w:fldSimple w:instr="INCLUDETEXT https://text.example/a"><w:r><w:t>s</w:t></w:r></w:fldSimple></w:p>`,
		parts: {
			'word/settings.xml': `<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"/>`,
			'word/_rels/settings.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${ rel(
				'rT',
				'attachedTemplate',
				'https://evil.example/t.dotm'
			) }</Relationships>`,
			'word/_rels/broken.xml.rels': '<Relationships',
			'word/vbaProject.bin': 'x',
		},
	} );
	const loss = externalContent( openPackage( source ) );
	assert.equal(
		loss?.message,
		'Word can load these from outside this file when you open it: a document template (evil.example), 3 linked pictures (track.example, field.example), 2 linked objects (ole.example, smb.example), 2 linked documents (sub.example, text.example). They stay in the Word file.'
	);
	assert.equal( loss?.count, 8 );
	const { content, notes, footnotes } = toWordPress( readDocx( source ) );
	const input = { content, notes, footnotes, source };
	const untouched = fromWordPress( input );
	assert.equal( untouched.bytes, source );
	const edited = fromWordPress( {
		...input,
		content: content.replace( 'Text', 'Text more' ),
	} );
	assert.notEqual( edited.bytes, source );
	for ( const { losses } of [ untouched, edited ] ) {
		const found = losses.find(
			( { code } ) => code === 'external-content'
		);
		assert.deepEqual( found, loss );
		const macros = losses.find( ( { code } ) => code === 'macros' );
		assert.equal( macros?.severity, 'preserved' );
	}
} );

test( 'embedded pages and documents are searched', () => {
	const page =
		'<body background="//back.example/b"><a href="https://link.example/">x</a><img src=3D"http://img.exa=\nmple/x.png"><p style="background:url(&quot;http://css.example/c&quot;)"><iframe src=\'https://frame.example/\'></iframe>';
	const inner = file( {
		rels: rel( 'rP', 'image', 'https://inner.example/x' ),
	} );
	const source = file( {
		rels:
			rel( 'rA', 'aFChunk', 'page.mht', 'Internal' ) +
			rel( 'rB', 'aFChunk', 'inner.docx', 'Internal' ),
		body: `<w:altChunk r:id="rB" xmlns:r="${ REL }"/>`,
		parts: { 'word/page.mht': page, 'word/inner.docx': inner },
	} );
	const { content, notes, footnotes } = toWordPress( readDocx( source ) );
	const { bytes, losses } = fromWordPress( {
		content,
		notes,
		footnotes,
		source,
	} );
	assert.equal( bytes, source );
	const { message } = losses.find(
		( { code } ) => code === 'external-content'
	)!;
	assert.match(
		message,
		/4 linked pictures \(back\.example, img\.example, css\.example, inner\.example\), a frame \(frame\.example\)/
	);
	assert.ok( ! message.includes( 'link.example' ) );
} );

test( 'a hostile file cannot flood the notice', () => {
	const many = Array.from( { length: 40 }, ( _, i ) =>
		rel(
			`rX${ i }`,
			'image',
			`https://${ 'a'.repeat( 60 ) }.${ i }.x.example/`
		)
	).join( '' );
	const loss = externalContent( openPackage( file( { rels: many } ) ) )!;
	assert.match( loss.message, /and 35 more\)/ );
	assert.ok( loss.message.length < 500 );
	assert.equal( externalContent( openPackage( file( {} ) ) ), undefined );
} );

test( 'odd values in a post do not end up in the package', () => {
	for ( const level of [ 0, 7, '2', null, 'x', {} ] ) {
		const { bytes } = fromWordPress( {
			content: `<!-- wp:heading ${ JSON.stringify( {
				level,
			} ) } -->\n<h2 class="wp-block-heading">x</h2>\n<!-- /wp:heading -->`,
			notes: [],
			footnotes: [],
		} );
		assert.match( bodyOf( bytes ), /Heading2/ );
	}
	const src = 'https://s.example/a.png';
	const contentType = 'image/x"/><Default Extension="exe';
	const { bytes } = fromWordPress( {
		content: `<!-- wp:image -->\n<figure class="wp-block-image"><img src="${ src }" alt=""/></figure>\n<!-- /wp:image -->`,
		notes: [],
		footnotes: [],
		media: {
			[ src ]: {
				part: '../../evil.exe',
				contentType,
				bytes: new Uint8Array( [ 1, 2, 3 ] ),
			},
		},
	} );
	const all = unzipSync( bytes );
	assert.ok( all[ 'word/media/image1.png' ] );
	assert.doesNotMatch(
		strFromU8( all[ '[Content_Types].xml' ] ),
		/<Default Extension="exe/
	);
} );

test( 'pictures from another site can be kept, moved and removed', () => {
	const figure = '<img src="https://s.example/a.png" alt="cat"/>';
	const source = plain(
		`a ${ figure }${ figure.replace( 'cat', 'dog' ) } b`
	).bytes;
	const { content, notes, footnotes } = toWordPress( readDocx( source ) );
	const labels = [ '[cat]', '[dog]' ];
	assert.match( content, /<small[^>]*>\[cat\]\[dog\]<\/small>/ );
	const names = ( edit: ( html: string ) => string ) => {
		const { bytes, losses } = fromWordPress( {
			content: edit( content ),
			notes,
			footnotes,
			source,
		} );
		assert.ok( ! losses.some( ( { code } ) => code === 'export-differs' ) );
		return [
			...bodyOf( bytes ).matchAll( /<wp:docPr[^>]*descr="(\w+)"/g ),
		].map( ( [ , name ] ) => name );
	};
	assert.deepEqual(
		names( ( html ) => html ),
		[ 'cat', 'dog' ]
	);
	assert.deepEqual(
		names( ( html ) => html.replace( '<p>a', '<p>a more' ) ),
		[ 'cat', 'dog' ]
	);
	assert.deepEqual(
		names( ( html ) => html.replace( labels[ 0 ], '' ) ),
		[ 'dog' ]
	);
	assert.deepEqual(
		names( ( html ) => html.replace( labels[ 1 ], '' ) ),
		[ 'cat' ]
	);
	// A post from before pictures of other sites had a label.
	assert.deepEqual(
		names( ( html ) =>
			html.replace(
				/<small.*<\/small>/,
				`${ figure }${ figure.replace( 'cat', 'dog' ) }`
			)
		),
		[ 'cat', 'dog' ]
	);
} );
