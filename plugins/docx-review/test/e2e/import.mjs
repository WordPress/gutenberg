/**
 * Imports one file through the menu and the dialog, as a person does.
 * `node test/e2e/import.mjs file.docx [screenshot prefix]`
 */
import { readFileSync } from 'node:fs';
import * as t from './lib.mjs';

const [ file, shots ] = process.argv.slice( 2 );
const { browser, context } = await t.start( { scale: 2 } );
const page = await t.newPage( context );
try {
	await t.openEditor( page );
	await page.getByRole( 'button', { name: 'Options', exact: true } ).click();
	await page.getByRole( 'menuitem', { name: 'Panels' } ).click();
	await page
		.getByRole( 'menuitem', { name: 'Import Word document' } )
		.click();
	await page.waitForSelector( '.docx-review-import' );
	if ( shots ) {
		await page.screenshot( { path: `${ shots }-dialog.png` } );
	}
	await page.setInputFiles( '.docx-review-import input[type=file]', file );
	await Promise.race( [
		page.waitForURL( /action=edit/, { timeout: 90000 } ),
		page
			.waitForSelector( '.docx-review-import .components-notice', {
				timeout: 90000,
			} )
			.then( async ( notice ) => {
				throw new Error( await notice.innerText() );
			} ),
	] );
	await t.ready( page );
	await page.waitForSelector( '.docx-review-results' );
	console.log( await page.locator( '.docx-review-results' ).innerText() );
	if ( shots ) {
		await page.screenshot( { path: `${ shots }-results.png` } );
	}
	await t.closeResults( page );
	await page.waitForTimeout( 3000 );
	if ( shots ) {
		await page.screenshot( { path: `${ shots }-editor.png` } );
	}
	console.log( 'invalid blocks', await t.invalidBlocks( page ) );
	console.log(
		await page.locator( '.interface-complementary-area' ).innerText()
	);
	const menu = async ( name ) => {
		await page
			.getByRole( 'button', { name: 'Options', exact: true } )
			.click();
		await page.getByRole( 'menuitem', { name: 'Panels' } ).click();
		await page.getByRole( 'menuitem', { name } ).click();
	};
	const downloads = page.waitForEvent( 'download', { timeout: 60000 } );
	await menu( 'Export as Word document' );
	const download = await downloads;
	const exported = readFileSync( await download.path() );
	console.log(
		'exported',
		download.suggestedFilename(),
		exported.equals( readFileSync( file ) )
			? 'identical to the original'
			: `${ exported.length } bytes, not identical`
	);
	// An export with something to say opens its results, over the menu.
	const told = page.locator( '.docx-review-export-results' );
	if (
		await told.waitFor( { timeout: 3000 } ).then(
			() => true,
			() => false
		)
	) {
		await told.getByRole( 'button', { name: 'Close' } ).last().click();
	}
	// Remove the original: the post stays, and an export is a new document.
	await menu( 'Word import results' );
	const results = page.locator( '.docx-review-results' );
	await results
		.getByRole( 'button', { name: 'Remove original file' } )
		.click();
	if ( shots ) {
		await page.screenshot( { path: `${ shots }-remove.png` } );
	}
	await page
		.getByRole( 'dialog' )
		.filter( { hasText: 'This cannot be undone' } )
		.getByRole( 'button', { name: 'Remove original file' } )
		.click();
	// By text: while the question is open, the dialog behind it has no roles.
	await results
		.getByText( 'Remove original file' )
		.waitFor( { state: 'detached' } );
	console.log( await results.innerText() );
	if ( shots ) {
		await page.screenshot( { path: `${ shots }-removed.png` } );
	}
	await t.closeResults( page );
	const rebuilt = Buffer.from( await t.exportFile( page ) );
	console.log( `without the original: ${ rebuilt.length } bytes` );
} catch ( error ) {
	console.error( error );
	console.log( page.url() );
	if ( shots ) {
		await page.screenshot( { path: `${ shots }-failed.png` } );
	}
	process.exitCode = 1;
} finally {
	console.log( 'problems', page.problems );
	await browser.close();
}
