import { test, expect } from '@wordpress/e2e-test-utils-playwright';

test.describe( 'Site editor code mode focus', () => {
	let testPageId: number;

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
		const testPage = await requestUtils.createPage( {
			title: 'Code editor focus',
			status: 'draft',
		} );
		testPageId = testPage.id;
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllPages();
		await requestUtils.resetPreferences();
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'focuses the title after switching to code mode, not on reload', async ( {
		admin,
		editor,
		page,
		pageUtils,
	} ) => {
		await admin.visitSiteEditor( {
			postId: testPageId,
			postType: 'page',
			canvas: 'edit',
		} );
		// Type into the page content, so focus is in a Paragraph in the canvas.
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( 'Code editor focus' );
		await pageUtils.pressKeys( 'secondary+M' );

		const title = page.getByPlaceholder( 'Add title' );
		await expect( title ).toBeFocused();

		// The persisted code mode should not move focus when the page loads.
		await page.reload();
		await expect( title ).toBeVisible();
		await expect( title ).not.toBeFocused();
	} );
} );
