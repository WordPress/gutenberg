import type { Page } from '@playwright/test';
import {
	test,
	expect,
	type Editor,
} from '@wordpress/e2e-test-utils-playwright';

/*
 * Long enough that the excerpt the server generates from it is longer than the
 * highest length the block offers.
 */
const WORDS = Array.from(
	{ length: 150 },
	( _, index ) => `word${ index }`
).join( ' ' );
const CONTENT = `<!-- wp:paragraph --><p>${ WORDS }</p><!-- /wp:paragraph -->`;

/**
 * Reads the words the Excerpt block is displaying.
 *
 * The block shows the untrimmed excerpt while it is selected, so it has to be
 * deselected before the length it renders can be read.
 *
 * @param editor Editor utils.
 *
 * @return The displayed words.
 */
async function getDisplayedWords( editor: Editor ): Promise< string[] > {
	const text = await editor.canvas.getByLabel( 'Excerpt text' ).innerText();
	return text.replace( /…\s*$/, '' ).split( /\s+/ ).filter( Boolean );
}

/**
 * Sets the block's "Max number of words" and deselects the block afterwards.
 *
 * @param editor Editor utils.
 * @param page   Playwright page.
 * @param length Length to set.
 */
async function setExcerptLength( editor: Editor, page: Page, length: number ) {
	await editor.canvas
		.getByRole( 'document', { name: 'Block: Excerpt' } )
		.click();
	await page
		.getByRole( 'spinbutton', { name: 'Max number of words' } )
		.fill( String( length ) );
	await editor.canvas
		.getByRole( 'document', { name: 'Block: Paragraph' } )
		.first()
		.click();
}

/**
 * Resolves once no post request has been recorded for `quietMs`.
 *
 * @param requests        Live array of recorded request URLs.
 * @param options
 * @param options.quietMs Required idle window, in milliseconds.
 * @param options.maxMs   Overall cap, in milliseconds.
 */
async function waitForRequestsToSettle(
	requests: string[],
	{ quietMs = 1000, maxMs = 10000 }: { quietMs?: number; maxMs?: number } = {}
) {
	const deadline = Date.now() + maxMs;
	let lastCount = requests.length;
	let quietSince = Date.now();

	while ( Date.now() < deadline ) {
		await new Promise( ( resolve ) => setTimeout( resolve, 100 ) );

		if ( requests.length !== lastCount ) {
			lastCount = requests.length;
			quietSince = Date.now();
		} else if ( Date.now() - quietSince >= quietMs ) {
			return;
		}
	}
}

test.describe( 'Post Excerpt', () => {
	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllPosts();
	} );

	test( 'renders the requested length again after another length was used', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		const post = await requestUtils.rest( {
			method: 'POST',
			path: '/wp/v2/posts',
			data: {
				title: 'Generated excerpt',
				content: CONTENT,
				status: 'publish',
			},
		} );

		await admin.editPost( post.id );
		await editor.insertBlock( { name: 'core/post-excerpt' } );
		await editor.openDocumentSettingsSidebar();

		const postRequests: string[] = [];
		page.on( 'request', ( request ) => {
			if (
				request.method() === 'GET' &&
				/\/wp\/v2\/posts\/\d+/.test( request.url() )
			) {
				postRequests.push( request.url() );
			}
		} );

		/*
		 * The excerpt the editor preloads is generated at the default length,
		 * so 100 words can only be displayed from the excerpt the block
		 * requests at the highest length it offers. Returning to 100 after 30
		 * checks that a lower length does not shorten the excerpt displayed
		 * afterwards.
		 */
		for ( const length of [ 100, 30, 100 ] ) {
			await setExcerptLength( editor, page, length );

			/*
			 * The block trims what it has already loaded while it waits for the
			 * server, so the excerpt is only conclusive once the request for
			 * the generated excerpt has come back.
			 */
			await waitForRequestsToSettle( postRequests );

			await expect
				.poll( () => getDisplayedWords( editor ) )
				.toHaveLength( length );
		}
	} );

	test( 'does not request the post again when it has a stored excerpt', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		const post = await requestUtils.rest( {
			method: 'POST',
			path: '/wp/v2/posts',
			data: {
				title: 'Stored excerpt',
				content: CONTENT,
				excerpt: WORDS,
				status: 'publish',
			},
		} );

		await admin.editPost( post.id );
		await editor.insertBlock( { name: 'core/post-excerpt' } );
		await editor.openDocumentSettingsSidebar();

		const postRequests: string[] = [];
		page.on( 'request', ( request ) => {
			if (
				request.method() === 'GET' &&
				/\/wp\/v2\/posts\/\d+/.test( request.url() )
			) {
				postRequests.push( request.url() );
			}
		} );

		for ( const length of [ 100, 30, 60 ] ) {
			await setExcerptLength( editor, page, length );

			await expect
				.poll( () => getDisplayedWords( editor ) )
				.toHaveLength( length );
		}

		await waitForRequestsToSettle( postRequests );

		/*
		 * `excerpt_length` cannot change the response for a post that has a
		 * stored excerpt, so the block reuses the record already loaded.
		 */
		expect( postRequests ).toEqual( [] );
	} );

	test( 'keeps spaces while typing', async ( { admin, editor, page } ) => {
		await admin.createNewPost();
		await editor.insertBlock( { name: 'core/post-excerpt' } );
		const excerpt = editor.canvas.getByRole( 'textbox', {
			name: 'Excerpt text',
			exact: true,
		} );
		await excerpt.click();
		await page.keyboard.press( 'ControlOrMeta+a' );
		await page.keyboard.type( 'My new excerpt' );
		await expect( excerpt ).toHaveText( 'My new excerpt' );
	} );

	test( 'can clear a stored excerpt', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		const post = await requestUtils.rest( {
			method: 'POST',
			path: '/wp/v2/posts',
			data: { excerpt: 'Stored excerpt', status: 'draft' },
		} );
		await admin.editPost( post.id );
		await editor.insertBlock( { name: 'core/post-excerpt' } );
		const excerpt = editor.canvas.getByRole( 'textbox', {
			name: 'Excerpt text',
			exact: true,
		} );
		await expect( excerpt ).toHaveText( 'Stored excerpt' );
		await excerpt.click();
		await page.keyboard.press( 'ControlOrMeta+a' );
		await page.keyboard.press( 'Backspace' );
		await page.keyboard.type( 'New' );
		await page.keyboard.press( 'ControlOrMeta+a' );
		await page.keyboard.press( 'Backspace' );
		await expect( excerpt ).toBeEmpty();
	} );

	test( 'shows a stored excerpt with its spaces', async ( {
		admin,
		editor,
		requestUtils,
	} ) => {
		const post = await requestUtils.rest( {
			method: 'POST',
			path: '/wp/v2/posts',
			data: {
				excerpt: '  Hello world  ',
				content: '<!-- wp:post-excerpt /-->',
				status: 'draft',
			},
		} );
		await admin.editPost( post.id );
		await expect(
			editor.canvas.getByRole( 'textbox', {
				name: 'Excerpt text',
				exact: true,
			} )
		).toHaveJSProperty( 'textContent', '  Hello world  ' );
	} );
} );
