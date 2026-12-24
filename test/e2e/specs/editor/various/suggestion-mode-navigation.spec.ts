/**
 * E2E coverage for suggesting inside a Navigation block that holds its links
 * itself, with no menu behind it. Editing such a link normally saves the links
 * as a menu, which a suggestion must not do.
 */
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const SUMMARY = '.editor-collab-sidebar-panel__suggestion-summary';

const CONTENT = `<!-- wp:navigation -->
<!-- wp:navigation-link {"label":"Home","url":"https://example.org/","kind":"custom"} /-->
<!-- wp:navigation-link {"label":"About","url":"https://example.org/about","kind":"custom"} /-->
<!-- /wp:navigation -->`;

async function switchIntent( page: any, intentLabel: string ) {
	await page
		.getByRole( 'region', { name: 'Editor top bar' } )
		.getByRole( 'button', { name: 'Options' } )
		.click();
	const menuItem = page.getByRole( 'menuitemradio', {
		name: new RegExp( `^${ intentLabel }` ),
	} );
	await menuItem.waitFor( { state: 'visible', timeout: 10000 } );
	await menuItem.click();
	// `MenuItemsChoice` keeps its dropdown open on selection.
	await page.keyboard.press( 'Escape' );
}

// Call BEFORE the edit: attaching afterwards races the auto-save debounce.
function suggestionSavedPromise( page: any ) {
	return page.waitForResponse(
		( response: any ) =>
			/\/wp\/v2\/comments(\?|$|\/)/.test( response.url() ) &&
			[ 'POST', 'PUT' ].includes( response.request().method() ) &&
			response.ok()
	);
}

async function openNotesSidebar( page: any ) {
	const allNotesToggle = page
		.getByRole( 'region', { name: 'Editor top bar' } )
		.getByRole( 'button', { name: 'All notes', exact: true } );
	if (
		( await allNotesToggle.getAttribute( 'aria-expanded' ) ) === 'false'
	) {
		await allNotesToggle.click();
	}
	return page.getByRole( 'region', { name: 'Editor settings' } );
}

// The menu the block points to and the labels it stores.
function storedNavigation( page: any ) {
	return page.evaluate( () => {
		const [ navigation ] = window.wp.data
			.select( 'core/block-editor' )
			.getBlocks();
		return {
			ref: navigation.attributes.ref,
			labels: navigation.innerBlocks.map(
				( block: any ) => block.attributes.label
			),
		};
	} );
}

async function suggestLabel( editor: any, page: any ) {
	const label = editor.canvas
		.getByRole( 'textbox', { name: 'Navigation link text' } )
		.filter( { hasText: 'About' } );
	await label.click();
	await page.keyboard.press( 'End' );
	const saved = suggestionSavedPromise( page );
	await page.keyboard.type( ' us' );
	await saved;
	await expect( label ).toHaveText( 'About us' );
}

// A decided suggestion stays listed, without the buttons to decide it.
async function expectNothingPending( sidebar: any ) {
	await expect( sidebar.locator( SUMMARY ) ).toHaveCount( 1 );
	await expect(
		sidebar.getByRole( 'button', { name: 'Accept suggestion' } )
	).toHaveCount( 0 );
}

test.describe( 'Suggestion mode: Navigation links stored in the post', () => {
	let postId: number;
	let menuRequests: string[];

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.setGutenbergExperiments( [
			'gutenberg-suggestion-mode',
		] );
		await requestUtils.deleteAllMenus();
	} );

	test.beforeEach( async ( { admin, page, requestUtils } ) => {
		const post = await requestUtils.createPost( {
			title: 'Navigation',
			content: CONTENT,
			status: 'draft',
			date_gmt: new Date().toISOString(),
		} );
		postId = post.id;
		menuRequests = [];
		page.on( 'request', ( request ) => {
			if (
				/\/wp\/v2\/navigation(\?|$|\/)/.test(
					decodeURIComponent( request.url() )
				) &&
				request.method() !== 'GET' &&
				request.method() !== 'OPTIONS'
			) {
				menuRequests.push( request.url() );
			}
		} );
		await admin.editPost( postId );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllComments( 'note' );
		await requestUtils.deleteAllPosts();
		await requestUtils.deleteAllMenus();
		await requestUtils.setGutenbergExperiments( [] );
	} );

	for ( const decision of [ 'Accept', 'Reject' ] ) {
		test( `a link label is one suggestion and no menu is created: ${ decision }`, async ( {
			editor,
			page,
		} ) => {
			await switchIntent( page, 'Suggesting' );
			await suggestLabel( editor, page );

			const sidebar = await openNotesSidebar( page );
			await expect( sidebar.locator( SUMMARY ) ).toHaveCount( 1 );
			await expect( sidebar.locator( SUMMARY ) ).toContainText( 'us' );
			expect( await storedNavigation( page ) ).toEqual( {
				ref: undefined,
				labels: [ 'Home', 'About' ],
			} );

			await sidebar
				.getByRole( 'button', { name: `${ decision } suggestion` } )
				.click();
			await expectNothingPending( sidebar );

			await editor.saveDraft();
			expect( await storedNavigation( page ) ).toEqual( {
				ref: undefined,
				labels: [
					'Home',
					decision === 'Accept' ? 'About us' : 'About',
				],
			} );
			await expectNothingPending( sidebar );
			expect( menuRequests ).toEqual( [] );
		} );
	}

	test( 'the links stay in the post while a suggestion is pending, and after it is rejected in Editing', async ( {
		editor,
		page,
		requestUtils,
	} ) => {
		await switchIntent( page, 'Suggesting' );
		await suggestLabel( editor, page );
		await editor.saveDraft();

		const saved: any = await requestUtils.rest( {
			path: `/wp/v2/posts/${ postId }`,
			params: { context: 'edit' },
		} );
		expect( saved.content.raw ).toContain( '"label":"Home"' );
		expect( saved.content.raw ).toContain( '"label":"About"' );
		expect( saved.content.raw ).not.toContain( '"ref"' );

		// The intent is per session, so the reload is back in Editing.
		await page.reload();
		const sidebar = await openNotesSidebar( page );
		await sidebar.locator( SUMMARY ).click();
		await sidebar
			.getByRole( 'button', { name: 'Reject suggestion' } )
			.click();
		await expectNothingPending( sidebar );

		await editor.saveDraft();
		expect( await storedNavigation( page ) ).toEqual( {
			ref: undefined,
			labels: [ 'Home', 'About' ],
		} );
		expect( menuRequests ).toEqual( [] );
	} );

	test( 'accepting a suggested removal does not create a menu', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await switchIntent( page, 'Suggesting' );
		await editor.selectBlocks(
			editor.canvas
				.getByRole( 'document', { name: 'Block: Custom Link' } )
				.filter( { hasText: 'About' } )
		);
		const saved = suggestionSavedPromise( page );
		await pageUtils.pressKeys( 'access+z' );
		await saved;

		const sidebar = await openNotesSidebar( page );
		await expect( sidebar.locator( SUMMARY ) ).toHaveCount( 1 );
		await sidebar
			.getByRole( 'button', { name: 'Accept suggestion' } )
			.click();
		await expect
			.poll( () => storedNavigation( page ) )
			.toEqual( { ref: undefined, labels: [ 'Home' ] } );
		await expectNothingPending( sidebar );
		await editor.saveDraft();
		expect( menuRequests ).toEqual( [] );
	} );
} );
