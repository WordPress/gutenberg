/**
 * What an export tells: every loss, pictures, and a file that cannot be made.
 * `node test/e2e/export.mjs file.docx`, with a file whose import leaves changes
 * undecided that the post does not show, such as a change of the page setup.
 */
import { readFileSync } from 'node:fs';
import { fromWordPress } from '../../src/core/from-wordpress.ts';
import { readDocx } from '../../src/core/read.ts';
import { toWordPress } from '../../src/core/to-wordpress.ts';
import { openPackage, writePackage } from '../../src/core/zip.ts';
import * as t from './lib.mjs';

const bytes = readFileSync( process.argv[ 2 ] );
const { browser, context } = await t.start();
let failed = 0;
const check = ( name, isGood ) => {
	console.log( `${ isGood ? 'ok  ' : 'FAIL' } ${ name }` );
	failed += isGood ? 0 : 1;
};
const page = await t.newPage( context );
const posts = [];
const media = [];
const request = ( options ) =>
	page.evaluate( ( data ) => window.wp.apiFetch( data ), options );
const attempt = async ( work ) => {
	try {
		await work();
	} catch ( error ) {
		check( error.message, false );
	}
};
const flat = ( text ) => text.replace( /\s+/g, ' ' );

await t.openEditor( page );

// Every message of the converter is on screen, although the file is the same.
await attempt( async () => {
	const imported = toWordPress( readDocx( new Uint8Array( bytes ) ) );
	const { losses } = fromWordPress( {
		content: imported.content,
		notes: imported.notes,
		footnotes: imported.footnotes,
		source: new Uint8Array( bytes ),
	} );
	check(
		'the test file has undecided changes the post does not show',
		losses.some( ( { code } ) => code === 'undecided-change' )
	);
	const { post } = await request( {
		path: '/docx-review/v1/import',
		method: 'POST',
		data: {
			title: 'Export test',
			content: imported.content,
			notes: imported.notes,
			footnotes: imported.footnotes,
			media: [],
			losses: [],
			stats: imported.stats,
			file: { name: 'export.docx', data: bytes.toString( 'base64' ) },
		},
	} );
	posts.push( post );
	await t.openEditor( page, post );
	await t.exportFile( page );
	const shown = flat( page.exportResults );
	for ( const { message } of losses ) {
		check( `shown: ${ message }`, shown.includes( flat( message ) ) );
	}
	check( 'under "Check in Word"', shown.includes( 'Check in Word' ) );

	// The same messages, of a kind the dialog has never heard of.
	await page.route( /docx-review\/build\/editor\.js/, async ( route ) => {
		const script = process.env.BUILD_DIR
			? readFileSync( `${ process.env.BUILD_DIR }/editor.js`, 'utf8' )
			: await ( await route.fetch() ).text();
		const changed = script.replace(
			'severity:"preserved",code:"undecided-change"',
			'severity:"lost",code:"made-up-tomorrow"'
		);
		check( 'the script has a new kind of message', changed !== script );
		await route.fulfill( {
			contentType: 'text/javascript',
			body: changed,
		} );
	} );
	await t.openEditor( page, post );
	await t.exportFile( page );
	const unknown = flat( page.exportResults );
	check(
		'an unknown kind of message is shown, under "Also check"',
		unknown.includes( 'Also check' ) &&
			losses.every( ( { message } ) =>
				unknown.includes( flat( message ) )
			)
	);
	await page.unroute( /docx-review\/build\/editor\.js/ );
	await t.openEditor( page, post );

	// A damaged original: a clear message, and the post stays as it is.
	const before = await t.contentOf( page );
	const damaged = openPackage( new Uint8Array( bytes ) );
	damaged.set(
		'word/document.xml',
		new TextEncoder().encode( '<w:document><' )
	);
	const data64 = Buffer.from( writePackage( damaged ) ).toString( 'base64' );
	await page.route( /export-data/, async ( route ) => {
		const response = await route.fetch();
		const data = await response.json();
		data.file.data = data64;
		await route.fulfill( { response, json: data } );
	} );
	await page.getByRole( 'button', { name: 'Options', exact: true } ).click();
	await page.getByRole( 'menuitem', { name: 'Panels' } ).click();
	let downloads = 0;
	page.on( 'download', () => downloads++ );
	await page
		.getByRole( 'menuitem', { name: 'Export as Word document' } )
		.click();
	const notice = page
		.getByText( 'The original Word file of this post is damaged' )
		.last();
	await notice.waitFor( { timeout: 20000 } );
	check(
		`a file that cannot be made: ${ flat( await notice.innerText() ) }`,
		/Your post is not changed/.test( await notice.innerText() )
	);
	check( 'nothing is downloaded then', downloads === 0 );
	check(
		'and the post is the same',
		before === ( await t.contentOf( page ) )
	);
	await page.unroute( /export-data/ );
} );

// A picture of the media library goes into the file, another one is linked.
await attempt( async () => {
	const picture = Buffer.from(
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
		'base64'
	);
	const upload = await page.evaluate( ( data ) => {
		const body = new window.FormData();
		const all = Uint8Array.from( window.atob( data ), ( c ) =>
			c.charCodeAt( 0 )
		);
		body.append(
			'file',
			new window.File( [ all ], 'docx-export-test.png' )
		);
		return window.wp.apiFetch( {
			path: '/wp/v2/media',
			method: 'POST',
			body,
		} );
	}, picture.toString( 'base64' ) );
	media.push( upload.id );
	const image = ( url ) =>
		`<!-- wp:image -->\n<figure class="wp-block-image"><img src="${ url }" alt=""/></figure>\n<!-- /wp:image -->`;
	const other = 'https://pictures.example.com/other.png';
	const { id } = await request( {
		path: '/wp/v2/posts',
		method: 'POST',
		data: {
			title: 'Export pictures',
			content: `${ image( upload.source_url ) }\n\n${ image( other ) }`,
		},
	} );
	posts.push( id );
	await t.openEditor( page, id );
	const file = await t.exportFile( page );
	const doc = readDocx( file );
	check(
		'the picture of the media library is in the file',
		Object.values( doc.media ).some( ( item ) =>
			picture.equals( Buffer.from( item.bytes ) )
		)
	);
	check(
		'the other one is linked',
		openPackage( file )
			.text( 'word/_rels/document.xml.rels' )
			.includes( `Target="${ other }" TargetMode="External"` )
	);
	check(
		'which the results say',
		/links to its address/.test( page.exportResults )
	);
} );

for ( const id of posts ) {
	await t.deletePost( page, id );
}
for ( const id of media ) {
	await request( {
		path: `/wp/v2/media/${ id }?force=true`,
		method: 'DELETE',
	} );
}
await browser.close();
process.exitCode = failed ? 1 : 0;
