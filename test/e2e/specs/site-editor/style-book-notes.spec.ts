import { test, expect } from '@wordpress/e2e-test-utils-playwright';
import type { Admin, RequestUtils } from '@wordpress/e2e-test-utils-playwright';
import type { Locator, Page } from '@playwright/test';

/**
 * Resolves the current theme's user global styles post - the record Style Book
 * notes are stored against - the same way the editor does, by following the
 * active theme's `wp:user-global-styles` link.
 *
 * @param {Object} requestUtils Playwright request utils.
 * @return {Promise<number|undefined>} The post id.
 */
async function getGlobalStylesId(
	requestUtils: RequestUtils
): Promise< number | undefined > {
	const themes = await requestUtils.rest( {
		path: '/wp/v2/themes',
		params: { status: 'active' },
	} );
	const href =
		themes?.[ 0 ]?._links?.[ 'wp:user-global-styles' ]?.[ 0 ]?.href;

	return href ? parseInt( href.split( '/' ).pop(), 10 ) : undefined;
}

/**
 * Deletes every Style Book note on the active theme.
 *
 * `requestUtils.deleteAllComments` queries without a post, and notes on a
 * non-public post type are not what that sweep is built for, so this targets
 * the global styles post directly.
 *
 * @param {Object} requestUtils Playwright request utils.
 */
async function deleteStyleBookNotes( requestUtils: RequestUtils ) {
	const globalStylesId = await getGlobalStylesId( requestUtils );
	if ( ! globalStylesId ) {
		return;
	}

	const notes = await requestUtils.rest( {
		path: '/wp/v2/comments',
		params: {
			post: globalStylesId,
			type: 'note',
			status: 'all',
			per_page: 100,
		},
	} );

	await Promise.all(
		notes.map( ( note: { id: number } ) =>
			requestUtils.rest( {
				method: 'DELETE',
				path: `/wp/v2/comments/${ note.id }`,
				params: { force: true },
			} )
		)
	);
}

/**
 * Creates a Style Book note on the active theme.
 *
 * @param {Object} requestUtils Playwright request utils.
 * @param {string} anchor       Style Book example name.
 * @param {string} content      Note text.
 */
async function createNote(
	requestUtils: RequestUtils,
	anchor: string,
	content: string
) {
	await requestUtils.rest( {
		method: 'POST',
		path: '/wp/v2/comments',
		data: {
			post: await getGlobalStylesId( requestUtils ),
			type: 'note',
			status: 'hold',
			content,
			meta: { _wp_note_style_book_anchor: anchor },
		},
	} );
}

test.describe( 'Style Book notes', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
		// Notes outlive a theme switch, so an earlier run can have left some.
		await deleteStyleBookNotes( requestUtils );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await deleteStyleBookNotes( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await deleteStyleBookNotes( requestUtils );
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	/**
	 * Opens the site editor with the Style Book showing, on the Text tab where
	 * the Headings example lives.
	 *
	 * Opens a template in edit mode directly, rather than clicking into the
	 * canvas, so the same steps work in the extensible site editor.
	 *
	 * @param {Object} context
	 * @param {Object} context.admin   Admin utils.
	 * @param {Object} context.page    Playwright page.
	 * @param {string} [context.theme] Active theme slug.
	 */
	async function openStyleBook( {
		admin,
		page,
		theme = 'emptytheme',
	}: {
		admin: Admin;
		page: Page;
		theme?: string;
	} ) {
		await admin.visitSiteEditor( {
			postId: `${ theme }//index`,
			postType: 'wp_template',
			canvas: 'edit',
		} );
		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Styles' } )
			.click();
		await page.getByRole( 'button', { name: 'Style Book' } ).click();
		await expect(
			page.locator( 'role=region[name="Style Book"i]' )
		).toBeVisible();
		await page.getByRole( 'tab', { name: 'Text' } ).click();
	}

	// Scoped to the Text panel: the panel of the tab just left can stay in the
	// DOM, and every panel holds an iframe with this name.
	const styleBookFrame = ( page: Page ) =>
		page
			.getByRole( 'tabpanel', { name: 'Text' } )
			.frameLocator( '[name="style-book-canvas"]' );

	// The threads listed under an example.
	const getThreads = ( sidebar: Locator, example: string ) =>
		sidebar
			.getByRole( 'list', { name: example, exact: true } )
			.getByRole( 'listitem' );

	test( 'adds a note to an example and lists it under that example', async ( {
		admin,
		page,
	} ) => {
		await openStyleBook( { admin, page } );

		await styleBookFrame( page )
			.getByRole( 'button', { name: 'Add note on Headings' } )
			.click();

		const sidebar = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await expect( sidebar ).toBeVisible();

		// Focus follows the request from the canvas into the form.
		const input = sidebar.getByRole( 'textbox', {
			name: 'New note on Headings',
		} );
		await expect( input ).toBeFocused();

		await input.fill( 'These headings need more contrast.' );
		await sidebar.getByRole( 'button', { name: 'Add note' } ).click();

		await expect(
			sidebar.getByRole( 'heading', { name: 'Headings' } )
		).toBeVisible();
		await expect(
			sidebar.getByText( 'These headings need more contrast.' )
		).toBeVisible();

		// The example now advertises its note rather than offering to add one.
		await expect(
			styleBookFrame( page ).getByRole( 'button', {
				name: '1 note on Headings',
			} )
		).toBeVisible();
	} );

	test( 'adds a second note to an example that already has one', async ( {
		admin,
		page,
	} ) => {
		await openStyleBook( { admin, page } );

		await styleBookFrame( page )
			.getByRole( 'button', { name: 'Add note on Headings' } )
			.click();

		const sidebar = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await sidebar
			.getByRole( 'textbox', { name: 'New note on Headings' } )
			.fill( 'First note.' );
		await sidebar.getByRole( 'button', { name: 'Add note' } ).click();
		await expect( sidebar.getByText( 'First note.' ) ).toBeVisible();

		/*
		 * The canvas button now points at the notes the example has, so a
		 * second one is started from that example's group in the sidebar.
		 */
		await sidebar
			.getByRole( 'button', { name: 'Add note on Headings' } )
			.click();

		const secondInput = sidebar.getByRole( 'textbox', {
			name: 'New note on Headings',
		} );
		await expect( secondInput ).toBeFocused();
		await secondInput.fill( 'Second note.' );
		await sidebar
			.getByRole( 'group', { name: 'New note on Headings' } )
			.getByRole( 'button', { name: 'Add note' } )
			.click();

		await expect( sidebar.getByText( 'First note.' ) ).toBeVisible();
		await expect( sidebar.getByText( 'Second note.' ) ).toBeVisible();
		await expect(
			styleBookFrame( page ).getByRole( 'button', {
				name: '2 notes on Headings',
			} )
		).toBeVisible();
	} );

	test( 'closing the notes sidebar leaves the Style Book standing', async ( {
		admin,
		page,
	} ) => {
		await openStyleBook( { admin, page } );

		await styleBookFrame( page )
			.getByRole( 'button', { name: 'Add note on Headings' } )
			.click();
		const sidebar = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await expect( sidebar ).toBeVisible();

		await sidebar
			.getByRole( 'button', { name: 'Close Style Book notes' } )
			.click();

		// The notes were about the Style Book, so closing them is a return to
		// Styles rather than a departure from it.
		await expect(
			page.locator( 'role=region[name="Style Book"i]' )
		).toBeVisible();
		await expect(
			page.getByRole( 'button', { name: 'Style Book', pressed: true } )
		).toBeVisible();
	} );

	test( 'keeps a selected Style Book note away from the page notes', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		// A page supports notes, so its own notes sidebar shares the note
		// selection with the Style Book.
		const { id: pageId } = await requestUtils.createPage( {
			title: 'Page without notes',
			status: 'publish',
		} );
		await admin.visitSiteEditor( {
			postId: pageId,
			postType: 'page',
			canvas: 'edit',
		} );
		// Styles is only on offer while the page shows its template.
		await expect(
			editor.canvas.getByRole( 'textbox', { name: 'Add title' } )
		).toBeVisible();
		await page.evaluate( () => {
			window.wp.data
				.dispatch( 'core/editor' )
				.setRenderingMode( 'template-locked' );
		} );
		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Styles' } )
			.click();
		await page.getByRole( 'button', { name: 'Style Book' } ).click();
		await page.getByRole( 'tab', { name: 'Text' } ).click();

		await styleBookFrame( page )
			.getByRole( 'button', { name: 'Add note on Headings' } )
			.click();
		const sidebar = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await sidebar
			.getByRole( 'textbox', { name: 'New note on Headings' } )
			.fill( 'Selected after saving.' );
		await sidebar.getByRole( 'button', { name: 'Add note' } ).click();
		// Saving selects the new note, which expands its thread.
		await expect(
			getThreads( sidebar, 'Headings' ).getByRole( 'button', {
				expanded: true,
			} )
		).toBeVisible();

		await sidebar
			.getByRole( 'button', { name: 'Close Style Book notes' } )
			.click();

		// The page's floating notes sidebar must not take the place of Styles
		// on the way back.
		await expect(
			page.locator( 'role=region[name="Style Book"i]' )
		).toBeVisible();
		await expect(
			page.getByRole( 'button', { name: 'Style Book', pressed: true } )
		).toBeVisible();

		/*
		 * A Style Book note left selected would open the page's floating notes
		 * sidebar, empty, the moment nothing else is open. Watch the store for
		 * a while rather than checking once, since that happens after a render.
		 */
		const openedFloatingNotes = page.evaluate(
			() =>
				new Promise( ( resolve ) => {
					const { select, subscribe } = window.wp.data;
					const unsubscribe = subscribe( () => {
						if (
							select(
								'core/interface'
							).getActiveComplementaryArea( 'core' ) ===
							'edit-post/collab-sidebar'
						) {
							unsubscribe();
							resolve( true );
						}
					} );
					setTimeout( () => {
						unsubscribe();
						resolve( false );
					}, 2000 );
				} )
		);
		await page.getByRole( 'button', { name: 'Close Styles' } ).click();
		expect( await openedFloatingNotes ).toBe( false );

		await requestUtils.deleteAllPages();
	} );

	test( 'moves the highlight along with the selection after a delete', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		const globalStylesId = await getGlobalStylesId( requestUtils );
		for ( const anchor of [ 'core/heading', 'core/paragraph' ] ) {
			await requestUtils.rest( {
				method: 'POST',
				path: '/wp/v2/comments',
				data: {
					post: globalStylesId,
					type: 'note',
					status: 'hold',
					content: `Note on ${ anchor }.`,
					meta: { _wp_note_style_book_anchor: anchor },
				},
			} );
		}

		await openStyleBook( { admin, page } );
		await styleBookFrame( page )
			.getByRole( 'button', { name: '1 note on Headings' } )
			.click();
		const sidebar = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		const headingsThread = getThreads( sidebar, 'Headings' );
		await headingsThread.click();
		await headingsThread.getByRole( 'button', { name: 'Actions' } ).click();
		await page.getByRole( 'menuitem', { name: 'Delete' } ).click();
		await page
			.getByRole( 'dialog' )
			.getByRole( 'button', { name: 'Delete' } )
			.click();

		// The selection moves to the next thread, so the canvas follows it.
		await expect(
			getThreads( sidebar, 'Paragraph' ).getByRole( 'button', {
				expanded: true,
			} )
		).toBeVisible();
		await expect(
			styleBookFrame( page ).locator( '#example-core\\/paragraph' )
		).toHaveClass( /is-note-anchor-highlighted/ );
	} );

	test( 'stores the note on global styles with the example as its anchor', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await openStyleBook( { admin, page } );

		await styleBookFrame( page )
			.getByRole( 'button', { name: 'Add note on Headings' } )
			.click();

		const sidebar = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await sidebar
			.getByRole( 'textbox', { name: 'New note on Headings' } )
			.fill( 'Anchored note.' );
		await sidebar.getByRole( 'button', { name: 'Add note' } ).click();
		await expect( sidebar.getByText( 'Anchored note.' ) ).toBeVisible();

		const globalStylesId = await getGlobalStylesId( requestUtils );
		expect( globalStylesId ).toBeDefined();
		const notes = await requestUtils.rest( {
			path: '/wp/v2/comments',
			params: {
				post: globalStylesId as number,
				type: 'note',
				status: 'all',
			},
		} );

		expect( notes ).toHaveLength( 1 );
		expect( notes[ 0 ].post ).toBe( globalStylesId );
		expect( notes[ 0 ].meta._wp_note_style_book_anchor ).toBe(
			'core/heading'
		);
	} );

	test( 'persists notes across a reload and scrolls to the anchored example', async ( {
		admin,
		page,
	} ) => {
		await openStyleBook( { admin, page } );

		await styleBookFrame( page )
			.getByRole( 'button', { name: 'Add note on Headings' } )
			.click();
		let sidebar = page.getByRole( 'region', { name: 'Editor settings' } );
		await sidebar
			.getByRole( 'textbox', { name: 'New note on Headings' } )
			.fill( 'Still here after a reload.' );
		await sidebar.getByRole( 'button', { name: 'Add note' } ).click();
		await expect(
			sidebar.getByText( 'Still here after a reload.' )
		).toBeVisible();

		await openStyleBook( { admin, page } );

		await styleBookFrame( page )
			.getByRole( 'button', { name: '1 note on Headings' } )
			.click();

		sidebar = page.getByRole( 'region', { name: 'Editor settings' } );
		await expect(
			sidebar.getByText( 'Still here after a reload.' )
		).toBeVisible();

		await getThreads( sidebar, 'Headings' ).click();

		const example = styleBookFrame( page ).locator(
			'#example-core\\/heading'
		);
		await expect( example ).toHaveClass( /is-note-anchor-highlighted/ );
		await expect( example ).toBeInViewport();
	} );

	test( 'keeps to the tab in use when an example is on more than one tab', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		// The Image example is on both the Overview and the Media tab.
		await requestUtils.rest( {
			method: 'POST',
			path: '/wp/v2/comments',
			data: {
				post: await getGlobalStylesId( requestUtils ),
				type: 'note',
				status: 'hold',
				content: 'Needs a caption.',
				meta: { _wp_note_style_book_anchor: 'core/image' },
			},
		} );
		await openStyleBook( { admin, page } );

		const mediaTab = page.getByRole( 'tab', { name: 'Media' } );
		await mediaTab.click();
		await page
			.getByRole( 'tabpanel', { name: 'Media' } )
			.frameLocator( '[name="style-book-canvas"]' )
			.getByRole( 'button', { name: '1 note on Image' } )
			.click();
		const thread = getThreads(
			page.getByRole( 'region', { name: 'Editor settings' } ),
			'Image'
		);
		await expect( thread ).toBeVisible();
		await expect( mediaTab ).toHaveAttribute( 'aria-selected', 'true' );

		// From a tab without the example, selecting the note leads back to it.
		await page.getByRole( 'tab', { name: 'Text' } ).click();
		await styleBookFrame( page )
			.getByRole( 'button', { name: 'Add note on Headings' } )
			.click();
		await thread.click();
		await expect( mediaTab ).toHaveAttribute( 'aria-selected', 'true' );
	} );

	test( 'returns to the example when its note is selected after changing tabs', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await createNote( requestUtils, 'core/image', 'Needs a caption.' );
		await openStyleBook( { admin, page } );

		const mediaTab = page.getByRole( 'tab', { name: 'Media' } );
		const textTab = page.getByRole( 'tab', { name: 'Text' } );
		await mediaTab.click();
		await page
			.getByRole( 'tabpanel', { name: 'Media' } )
			.frameLocator( '[name="style-book-canvas"]' )
			.getByRole( 'button', { name: '1 note on Image' } )
			.click();
		const thread = getThreads(
			page.getByRole( 'region', { name: 'Editor settings' } ),
			'Image'
		);
		await expect( thread ).toBeVisible();

		// Changing tabs by hand sticks, until the note is selected.
		await textTab.click();
		await expect( textTab ).toHaveAttribute( 'aria-selected', 'true' );
		await thread.click();
		await expect( mediaTab ).toHaveAttribute( 'aria-selected', 'true' );
	} );

	test( 'follows a saved note to its example', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await createNote( requestUtils, 'core/image', 'Needs a caption.' );
		await createNote( requestUtils, 'core/heading', 'Too large.' );
		await openStyleBook( { admin, page } );

		await page.getByRole( 'tab', { name: 'Media' } ).click();
		await page
			.getByRole( 'tabpanel', { name: 'Media' } )
			.frameLocator( '[name="style-book-canvas"]' )
			.getByRole( 'button', { name: '1 note on Image' } )
			.click();
		const sidebar = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await sidebar
			.getByRole( 'button', { name: 'Add note on Headings' } )
			.click();
		await sidebar
			.getByRole( 'textbox', { name: 'New note on Headings' } )
			.fill( 'Too bold.' );
		await sidebar
			.getByRole( 'button', { name: 'Add note', exact: true } )
			.click();

		await expect(
			page.getByRole( 'tab', { name: 'Text' } )
		).toHaveAttribute( 'aria-selected', 'true' );
		await expect(
			styleBookFrame( page ).locator( '#example-core\\/heading' )
		).toHaveClass( /is-note-anchor-highlighted/ );
	} );

	test( 'keeps a new draft when an earlier note finishes saving', async ( {
		admin,
		page,
	} ) => {
		await openStyleBook( { admin, page } );

		// Hold the first save until the second form has text in it.
		let releaseSave = () => {};
		const held = new Promise< void >( ( resolve ) => {
			releaseSave = resolve;
		} );
		await page.route(
			( url ) =>
				decodeURIComponent( url.href ).includes( '/wp/v2/comments' ),
			async ( route ) => {
				if ( route.request().method() === 'POST' ) {
					await held;
				}
				await route.continue();
			}
		);

		await styleBookFrame( page )
			.getByRole( 'button', { name: 'Add note on Headings' } )
			.click();
		const sidebar = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await sidebar
			.getByRole( 'textbox', { name: 'New note on Headings' } )
			.fill( 'Slow to save.' );
		await sidebar
			.getByRole( 'button', { name: 'Add note', exact: true } )
			.click();

		await styleBookFrame( page )
			.getByRole( 'button', { name: 'Add note on Paragraph' } )
			.click();
		const draft = sidebar.getByRole( 'textbox', {
			name: 'New note on Paragraph',
		} );
		await draft.fill( 'Still writing this.' );
		releaseSave();

		await expect( getThreads( sidebar, 'Headings' ) ).toBeVisible();
		await expect(
			page.getByTestId( 'snackbar' ).filter( { hasText: 'Note added.' } )
		).toBeVisible();
		await expect( draft ).toHaveText( 'Still writing this.' );
		await expect( draft ).toBeFocused();
	} );

	test( 'replies to, resolves and reopens a note', async ( {
		admin,
		page,
	} ) => {
		await openStyleBook( { admin, page } );

		await styleBookFrame( page )
			.getByRole( 'button', { name: 'Add note on Headings' } )
			.click();
		const sidebar = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await sidebar
			.getByRole( 'textbox', { name: 'New note on Headings' } )
			.fill( 'Root note.' );
		await sidebar.getByRole( 'button', { name: 'Add note' } ).click();
		await expect( sidebar.getByText( 'Root note.' ) ).toBeVisible();

		const thread = getThreads( sidebar, 'Headings' );
		await thread.click();

		await sidebar
			.getByRole( 'textbox', { name: 'Reply or @ mention' } )
			.fill( 'Agreed.' );
		await sidebar
			.getByRole( 'button', { name: 'Reply', exact: true } )
			.click();
		await expect( sidebar.getByText( 'Agreed.' ) ).toBeVisible();

		await thread.click();
		await sidebar.getByRole( 'button', { name: 'Resolve' } ).click();

		// Resolved threads collect under the divider within their example.
		await expect(
			thread.getByText( 'Resolved', { exact: true } )
		).toBeAttached();

		// A resolved note no longer needs attention, so the example offers to
		// take a new one instead of counting it.
		await expect(
			styleBookFrame( page ).getByRole( 'button', {
				name: 'Add note on Headings',
			} )
		).toBeVisible();

		await thread.click();
		await sidebar
			.getByRole( 'textbox', { name: 'Reply or @ mention' } )
			.fill( 'Reopening.' );
		await sidebar.getByRole( 'button', { name: 'Reopen & Reply' } ).click();
		await expect( sidebar.getByText( 'Reopening.' ) ).toBeVisible();
	} );

	test( 'keeps notes per theme', async ( { admin, page, requestUtils } ) => {
		await openStyleBook( { admin, page } );

		await styleBookFrame( page )
			.getByRole( 'button', { name: 'Add note on Headings' } )
			.click();
		const sidebar = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await sidebar
			.getByRole( 'textbox', { name: 'New note on Headings' } )
			.fill( 'Empty theme note.' );
		await sidebar.getByRole( 'button', { name: 'Add note' } ).click();
		await expect( sidebar.getByText( 'Empty theme note.' ) ).toBeVisible();

		// Notes live on the per-theme global styles record, so another theme
		// starts clean.
		await requestUtils.activateTheme( 'twentytwentyfour' );
		await deleteStyleBookNotes( requestUtils );
		await openStyleBook( { admin, page, theme: 'twentytwentyfour' } );
		await expect(
			styleBookFrame( page ).getByRole( 'button', {
				name: 'Add note on Headings',
			} )
		).toBeVisible();

		await requestUtils.activateTheme( 'emptytheme' );
		await openStyleBook( { admin, page } );
		await expect(
			styleBookFrame( page ).getByRole( 'button', {
				name: '1 note on Headings',
			} )
		).toBeVisible();
	} );

	test( 'reaches the notes buttons with the arrow keys', async ( {
		admin,
		page,
	} ) => {
		await openStyleBook( { admin, page } );

		const frame = styleBookFrame( page );
		const headings = frame.getByRole( 'button', {
			name: 'Open Headings styles in Styles panel',
		} );
		const paragraph = frame.getByRole( 'button', {
			name: 'Open Paragraph styles in Styles panel',
		} );
		const addNote = frame.getByRole( 'button', {
			name: 'Add note on Headings',
		} );
		// The buttons only appear once the notes have loaded.
		await expect( addNote ).toBeVisible();
		await headings.focus();

		// Up and Down move between examples, skipping the notes buttons.
		await page.keyboard.press( 'ArrowDown' );
		await expect( paragraph ).toBeFocused();
		await page.keyboard.press( 'ArrowUp' );
		await expect( headings ).toBeFocused();

		// Right and Left move between an example and its notes button.
		await page.keyboard.press( 'ArrowRight' );
		await expect( addNote ).toBeFocused();
		await page.keyboard.press( 'ArrowLeft' );
		await expect( headings ).toBeFocused();

		// The button works from the keyboard.
		await page.keyboard.press( 'ArrowRight' );
		await page.keyboard.press( 'Enter' );
		await expect(
			page
				.getByRole( 'region', { name: 'Editor settings' } )
				.getByRole( 'textbox', { name: 'New note on Headings' } )
		).toBeFocused();
	} );

	test( 'shows a notes button only while its example is in use', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await requestUtils.rest( {
			method: 'POST',
			path: '/wp/v2/comments',
			data: {
				post: await getGlobalStylesId( requestUtils ),
				type: 'note',
				status: 'hold',
				content: 'Too tight.',
				meta: { _wp_note_style_book_anchor: 'core/paragraph' },
			},
		} );
		await openStyleBook( { admin, page } );

		const frame = styleBookFrame( page );
		const headings = frame.getByRole( 'button', {
			name: 'Open Headings styles in Styles panel',
		} );
		const addNote = frame.getByRole( 'button', {
			name: 'Add note on Headings',
		} );
		// A button that counts notes is always visible.
		await expect(
			frame.getByRole( 'button', { name: '1 note on Paragraph' } )
		).toHaveCSS( 'opacity', '1' );
		await expect( addNote ).toHaveCSS( 'opacity', '0' );

		await headings.hover();
		await expect( addNote ).toHaveCSS( 'opacity', '1' );
		await page.getByRole( 'tab', { name: 'Text' } ).hover();
		await expect( addNote ).toHaveCSS( 'opacity', '0' );

		await headings.focus();
		await expect( addNote ).toHaveCSS( 'opacity', '1' );
	} );
} );
