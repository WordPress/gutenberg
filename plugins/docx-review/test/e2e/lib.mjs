/**
 * Shared parts of the browser tests: a signed-in Chromium on the local site
 * of tools-local/start.sh, and the editor in it.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename } from 'node:path';

const require = createRequire( import.meta.url );
const { chromium } = require(
	process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright'
);
export const BASE = process.env.WP_BASE_URL || 'http://localhost:8899';

/**
 * A signed-in browser. With `BUILD_DIR`, the folder `tools-local/build.mjs`
 * wrote to, it runs those scripts and not the ones of the site.
 * @param {Object} options
 * @param {Object} options.user  Name to sign in with.
 * @param {Object} options.scale Pixels of a screenshot for one of the page.
 */
export async function start( { user = 'admin', scale = 1 } = {} ) {
	const browser = await chromium.launch();
	const context = await browser.newContext( {
		viewport: { width: 1440, height: 900 },
		deviceScaleFactor: scale,
	} );
	if ( process.env.BUILD_DIR ) {
		await context.route(
			/docx-review\/build\/(editor|canvas)\.(js|css)\?/,
			( route ) =>
				route.fulfill( {
					path: `${ process.env.BUILD_DIR }/${ basename(
						new URL( route.request().url() ).pathname
					) }`,
				} )
		);
	}
	const page = await context.newPage();
	await page.goto( `${ BASE }/wp-login.php` );
	await page.fill( '#user_login', user );
	await page.fill( '#user_pass', 'password' );
	await Promise.all( [
		page.waitForURL( /wp-admin/ ),
		page.click( '#wp-submit' ),
	] );
	await page.close();
	return { browser, context };
}

/**
 * Opens a page that records errors and failed requests of this site.
 * @param {import('playwright').BrowserContext} context
 */
export async function newPage( context ) {
	const page = await context.newPage();
	page.problems = [];
	page.on( 'pageerror', ( error ) =>
		page.problems.push( `error: ${ error.message }` )
	);
	page.on(
		'console',
		( message ) =>
			message.type() === 'error' &&
			page.problems.push( `console: ${ message.text() }` )
	);
	page.on( 'response', ( response ) => {
		if ( response.status() >= 400 && response.url().startsWith( BASE ) ) {
			page.problems.push( `${ response.status() } ${ response.url() }` );
		}
	} );
	page.on( 'dialog', ( dialog ) => dialog.accept().catch( () => {} ) );
	return page;
}

export async function openEditor( page, postId ) {
	await page.goto(
		postId
			? `${ BASE }/wp-admin/post.php?post=${ postId }&action=edit`
			: `${ BASE }/wp-admin/post-new.php`
	);
	await ready( page );
}

export async function ready( page ) {
	await page.waitForFunction(
		() =>
			window.wp?.data?.select( 'core/editor' )?.__unstableIsEditorReady(),
		null,
		{ timeout: 60000 }
	);
	await page.waitForTimeout( 500 );
}

export const closeResults = async ( page ) => {
	const button = page.getByRole( 'button', { name: 'Review the post' } );
	if ( await button.isVisible() ) {
		await button.click();
	}
};

export const openNotes = ( page ) =>
	page.evaluate( () =>
		window.wp.data
			.dispatch( 'core/interface' )
			.enableComplementaryArea(
				'core',
				'edit-post/collab-history-sidebar'
			)
	);

export const contentOf = ( page ) =>
	page.evaluate( () =>
		window.wp.data.select( 'core/editor' ).getEditedPostContent()
	);

export const invalidBlocks = ( page ) =>
	page.evaluate( () => {
		const { getBlocks } = window.wp.data.select( 'core/block-editor' );
		const bad = [];
		const walk = ( blocks ) =>
			blocks.forEach( ( block ) => {
				if (
					! block.isValid ||
					[ 'core/missing', 'core/freeform' ].includes( block.name )
				) {
					bad.push( `${ block.name }: ${ block.originalContent }` );
				}
				walk( block.innerBlocks );
			} );
		walk( getBlocks() );
		return bad;
	} );

/**
 * Presses "Accept all" or "Reject all" and waits for the final notice.
 * @param {import('playwright').Page} page
 * @param {'accept'|'reject'}         decision
 */
export async function decideAll( page, decision ) {
	const name = decision === 'accept' ? 'Accept all' : 'Reject all';
	await openNotes( page );
	const button = page
		.locator( '.editor-collab-sidebar-bulk-actions' )
		.getByRole( 'button', { name, exact: true } );
	await button.click( { timeout: 20000 } );
	await page
		.getByRole( 'dialog' )
		.getByRole( 'button', { name, exact: true } )
		.click();
	return page
		.waitForFunction(
			() =>
				window.wp.data
					.select( 'core/notices' )
					.getNotices()
					.find( ( { id } ) => id === 'editor-suggestions-decided' )
					?.content,
			null,
			{ timeout: 180000 }
		)
		.then( ( handle ) => handle.jsonValue() );
}

export async function save( page ) {
	await page.evaluate( () =>
		window.wp.data.dispatch( 'core/editor' ).savePost()
	);
	const error = await page.evaluate( () =>
		window.wp.data.select( 'core/editor' ).didPostSaveRequestFail()
	);
	if ( error ) {
		throw new Error( 'The post could not be saved.' );
	}
}

export const exportData = ( page, postId ) =>
	page.evaluate(
		( id ) =>
			window.wp.apiFetch( {
				path: `/docx-review/v1/export-data/${ id }`,
			} ),
		postId
	);

export const deletePost = ( page, postId ) =>
	page.evaluate(
		( id ) =>
			window.wp.apiFetch( {
				path: `/wp/v2/posts/${ id }?force=true`,
				method: 'DELETE',
			} ),
		postId
	);

/**
 * Presses "Export as Word document" and returns the downloaded bytes.
 * @param {import('playwright').Page} page
 */
export async function exportFile( page ) {
	await page.getByRole( 'button', { name: 'Options', exact: true } ).click();
	await page.getByRole( 'menuitem', { name: 'Panels' } ).click();
	const [ download ] = await Promise.all( [
		page.waitForEvent( 'download', { timeout: 60000 } ),
		page
			.getByRole( 'menuitem', { name: 'Export as Word document' } )
			.click(),
	] );
	// Opens at once after the download when there is anything to say.
	const results = page.locator( '.docx-review-export-results' );
	await results
		.or( page.getByText( 'Word document downloaded.' ).last() )
		.first()
		.waitFor( { timeout: 15000 } );
	if ( await results.isVisible() ) {
		page.exportResults = await results.innerText();
		await results.getByRole( 'button', { name: 'Close' } ).last().click();
	} else {
		page.exportResults = '';
	}
	return new Uint8Array( readFileSync( await download.path() ) );
}

/**
 * Decides one suggestion with the button on its card.
 * Returns false when the card has no button: already decided with another.
 * @param {import('playwright').Page} page
 * @param {number}                    noteId
 * @param {'accept'|'reject'}         decision
 */
export async function decideOne( page, noteId, decision ) {
	const thread = page.locator(
		`.interface-complementary-area #note-thread-${ noteId }`
	);
	const button = thread
		.getByRole( 'button', {
			name:
				decision === 'accept'
					? 'Accept suggestion'
					: 'Reject suggestion',
			exact: true,
		} )
		.first();
	if ( ! ( await button.isVisible().catch( () => false ) ) ) {
		return false;
	}
	try {
		await button.click( { timeout: 3000 } );
	} catch ( error ) {
		// Decided a moment ago, along with another one. Its button is off
		// until the note is saved.
		const since = Date.now();
		try {
			await button.waitFor( { state: 'hidden', timeout: 30000 } );
		} catch {
			throw new Error(
				`${ decision } does nothing on: ${ await thread.innerText() }`,
				{ cause: error }
			);
		}
		if ( Date.now() - since > 1000 ) {
			page.problems.push(
				`slow: button of note ${ noteId } off for ${
					Date.now() - since + 3000
				} ms`
			);
		}
		return false;
	}
	await button.waitFor( { state: 'hidden', timeout: 15000 } );
	return true;
}
