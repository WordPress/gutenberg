import type { Page } from '@playwright/test';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

// Whether the run targets the extensible site editor (v2), which lives at
// `admin.php?page=site-editor-v2` and routes via the `p` query param.
const isSiteEditorV2 = !! process.env.GUTENBERG_E2E_SITE_EDITOR_V2;

/**
 * Opens the home preview for editing the way a mouse user would: the classic
 * site editor makes the whole canvas a button, the extensible one is double
 * clicked.
 *
 * @param page The site editor.
 */
async function openPreviewForEditing( page: Page ) {
	if ( ! isSiteEditorV2 ) {
		await page.getByRole( 'button', { name: 'Edit', exact: true } ).click();
		return;
	}

	const preview = page
		.locator( 'iframe[title="Site Preview"]' )
		.contentFrame();
	const previewUrl = page.url();

	// The preview only listens for double clicks once its page has loaded, so
	// retry until it has. The page's `body` is double clicked directly, as any
	// point on screen could be a link, which a double click follows instead.
	await expect( async () => {
		await preview.locator( 'body' ).dispatchEvent( 'dblclick' );
		await expect( page ).not.toHaveURL( previewUrl, { timeout: 1000 } );
	} ).toPass();
}

test.describe( 'Home preview', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.updateSiteSettings( {
			show_on_front: 'posts',
			page_on_front: 0,
		} );
		await requestUtils.deleteAllPages();
		await requestUtils.deleteAllPosts();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'opens the template that shows the front page for editing', async ( {
		admin,
		page,
	} ) => {
		await admin.visitSiteEditor();
		await openPreviewForEditing( page );

		await expect( page ).toHaveURL(
			isSiteEditorV2
				? /[?&]p=%2Ftypes%2Fwp_template%2Fedit%2F/
				: /[?&]canvas=edit(&|$)/
		);
	} );

	test( 'opens a static front page for editing', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		const frontPage = await requestUtils.createPage( {
			title: 'Front page',
			status: 'publish',
		} );
		await requestUtils.updateSiteSettings( {
			show_on_front: 'page',
			page_on_front: frontPage.id,
		} );

		await admin.visitSiteEditor();
		await openPreviewForEditing( page );

		await expect( page ).toHaveURL(
			isSiteEditorV2
				? new RegExp(
						`[?&]p=%2Ftypes%2Fpage%2Fedit%2F${ frontPage.id }(&|$)`
					)
				: /[?&]canvas=edit(&|$)/
		);
	} );

	test( 'opens the page browsed to in the preview for editing', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		test.skip(
			! isSiteEditorV2,
			'Only the extensible site editor lets the home preview be browsed.'
		);

		const post = await requestUtils.createPost( {
			title: 'Browsed post',
			status: 'publish',
		} );

		await admin.visitSiteEditor();
		const siteEditorUrl = page.url();

		const previewFrame = page.locator( 'iframe[title="Site Preview"]' );
		const preview = previewFrame.contentFrame();
		const getPreviewUrl = async () =>
			(
				await ( await previewFrame.elementHandle() )?.contentFrame()
			)?.url();

		// Double clicking a link follows it rather than editing the page it
		// was on.
		await preview.getByRole( 'link', { name: 'Browsed post' } ).dblclick();

		// The post opens in the preview, which keeps hiding the admin bar.
		await expect
			.poll( getPreviewUrl )
			.toMatch(
				new RegExp( `(${ post.id }|browsed-post).*wp_site_preview=1` )
			);
		await expect( preview.locator( '#wpadminbar' ) ).toHaveCount( 0 );
		expect( page.url() ).toBe( siteEditorUrl );

		// The preview only listens for double clicks once the post has loaded,
		// so retry until it has.
		const postUrl = new RegExp(
			`[?&]p=%2Ftypes%2Fpost%2Fedit%2F${ post.id }(&|$)`
		);
		await expect( async () => {
			await preview
				.getByRole( 'heading', { name: 'Browsed post' } )
				.dblclick();
			await expect( page ).toHaveURL( postUrl, { timeout: 1000 } );
		} ).toPass();
	} );

	test( 'offers keyboard users a button to open the preview for editing', async ( {
		admin,
		page,
	} ) => {
		test.skip(
			! isSiteEditorV2,
			'The classic site editor makes the whole canvas the button.'
		);

		await admin.visitSiteEditor();

		const editButton = page.getByRole( 'button', {
			name: 'Edit Template',
			exact: true,
		} );

		// Out of sight until it has focus, like a skip link: clipped to a
		// single pixel until then.
		const getWidth = async () => ( await editButton.boundingBox() )?.width;
		await expect.poll( getWidth ).toBeLessThanOrEqual( 1 );
		await editButton.focus();
		await expect.poll( getWidth ).toBeGreaterThan( 1 );

		await page.keyboard.press( 'Enter' );

		await expect( page ).toHaveURL(
			/[?&]p=%2Ftypes%2Fwp_template%2Fedit%2F/
		);
	} );

	// The classic site editor has no equivalent of a route that names a post
	// type but no post.
	test( 'does not open the home page from a route that names only a post type', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		test.skip(
			! isSiteEditorV2,
			'Only the extensible site editor routes a canvas by post type alone.'
		);

		// With no menus, the navigation route names the post type but no post.
		await requestUtils.deleteAllMenus();
		await admin.visitSiteEditor( { postType: 'wp_navigation' } );

		await expect(
			page.getByRole( 'button', { name: 'Add New', exact: true } )
		).toBeVisible();

		// Wait for the canvas to finish loading before asserting that nothing
		// is there to click. Had the home page been resolved, its overlay
		// would only appear once the editor had loaded, so asserting earlier
		// would pass even if it were.
		await expect( page.locator( '.components-spinner' ) ).toHaveCount( 0 );

		await expect(
			page.getByRole( 'button', { name: 'Edit', exact: true } )
		).toHaveCount( 0 );
	} );
} );
