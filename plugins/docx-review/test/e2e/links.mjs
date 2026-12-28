/**
 * Links in an exported file, and the warning about files that load something.
 * `node test/e2e/links.mjs file.docx`, with any file that has settings.
 */
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openPackage, writePackage } from '../../src/core/zip.ts';
import * as t from './lib.mjs';

const { browser, context } = await t.start();
let failed = 0;
const check = ( name, isGood ) => {
	console.log( `${ isGood ? 'ok  ' : 'FAIL' } ${ name }` );
	failed += isGood ? 0 : 1;
};
const page = await t.newPage( context );
const posts = [];
const file = path.join(
	tmpdir(),
	`docx-review-template-${ process.pid }.docx`
);
const request = ( options ) =>
	page.evaluate( ( data ) => window.wp.apiFetch( data ), options );

// Addresses of the links in the exported file.
const linksOf = ( bytes ) =>
	[
		...openPackage( new Uint8Array( bytes ) )
			.relationships( 'word/document.xml' )
			.values(),
	]
		.filter( ( { kind } ) => kind === 'hyperlink' )
		.map( ( { target } ) => target );

try {
	await t.openEditor( page );
	const content =
		'<!-- wp:paragraph --><p><a href="/about">site</a>, <a href="more">near</a>, <a href="javascript:alert(1)">unsafe</a></p><!-- /wp:paragraph -->';
	for ( const status of [ 'draft', 'publish' ] ) {
		const { id } = await request( {
			path: '/wp/v2/posts',
			method: 'POST',
			data: { title: 'Links test', content, status },
		} );
		posts.push( id );
		await t.openEditor( page, id );
		const bytes = await t.exportFile( page );
		const address = await page.evaluate( () =>
			window.wp.data.select( 'core/editor' ).getPermalink()
		);
		const links = linksOf( bytes );
		check(
			`${ status }: links are full addresses: ${ links.join( ' ' ) }`,
			links.join( ' ' ) ===
				[ '/about', 'more' ]
					.map( ( link ) => new URL( link, address ).href )
					.join( ' ' )
		);
		check(
			`${ status }: none has ?p= or a key`,
			! /[?]p=|nonce|preview/.test( links.join( ' ' ) )
		);
		const [ , missing = '' ] =
			/Not carried over([^]*?)(?:Check in Word|Also check|$)/.exec(
				page.exportResults
			) ?? [];
		check(
			`${ status }: the unsafe one is told as not carried over`,
			missing.includes( 'javascript:alert(1)' )
		);
	}

	// A file with a template on another server.
	const pkg = openPackage(
		new Uint8Array( readFileSync( process.argv[ 2 ] ) )
	);
	pkg.set(
		'word/_rels/settings.xml.rels',
		new TextEncoder().encode(
			'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/attachedTemplate" Target="https://template.example/a.dotm" TargetMode="External"/></Relationships>'
		)
	);
	writeFileSync( file, writePackage( pkg ) );
	await t.openEditor( page );
	await page.getByRole( 'button', { name: 'Options', exact: true } ).click();
	await page.getByRole( 'menuitem', { name: 'Panels' } ).click();
	await page
		.getByRole( 'menuitem', { name: 'Import Word document' } )
		.click();
	await page.setInputFiles( '.docx-review-import input[type=file]', file );
	await page.waitForURL( /action=edit/, { timeout: 90000 } );
	await t.ready( page );
	posts.push(
		await page.evaluate( () =>
			window.wp.data.select( 'core/editor' ).getCurrentPostId()
		)
	);
	const results = page.locator( '.docx-review-results' );
	await results.waitFor();
	const text = await results.innerText();
	const heading = text.indexOf( 'Check before you open the Word file' );
	check(
		'import: the warning names the server, above everything else',
		heading > -1 &&
			text.includes( 'template.example' ) &&
			! /Lost or changed|Not shown, but kept|When you review/.test(
				text.slice( 0, heading )
			)
	);
	if ( process.argv[ 3 ] ) {
		await page.screenshot( { path: process.argv[ 3 ] } );
	}
	await t.closeResults( page );
	await t.exportFile( page );
	check(
		'export: so does "Check in Word"',
		/Check in Word[^]*template\.example/.test( page.exportResults )
	);
} catch ( error ) {
	check( error.stack, false );
} finally {
	for ( const post of posts ) {
		await t.deletePost( page, post );
	}
	await browser.close();
	rmSync( file, { force: true } );
}
process.exit( failed ? 1 : 0 );
