import { test, expect } from '@wordpress/e2e-test-utils-playwright';

test.describe( 'Site Logo', () => {
	let mediaId: number;

	test.beforeEach( async ( { admin, requestUtils } ) => {
		const media = await requestUtils.uploadMedia(
			'./assets/10x10_e2e_test_image_z9T8jK.png'
		);
		await requestUtils.rest( {
			path: '/wp/v2/settings',
			method: 'POST',
			data: { site_logo: media.id },
		} );
		mediaId = media.id;
		await admin.createNewPost();
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.rest( {
			path: '/wp/v2/settings',
			method: 'POST',
			data: { site_logo: 0 },
		} );
		await requestUtils.deleteMedia( mediaId );
	} );

	test( 'removes the logo when the Logo item is reset from the Media panel menu', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/site-logo' } );
		const logoBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Site Logo',
		} );
		await expect( logoBlock.locator( 'img' ) ).toBeVisible();

		await editor.openDocumentSettingsSidebar();
		await page.getByRole( 'button', { name: 'Media options' } ).click();
		await page
			.getByRole( 'menuitem', { name: 'Logo, reset to default' } )
			.click();

		await expect( logoBlock.locator( 'img' ) ).toBeHidden();
		await expect(
			logoBlock.getByRole( 'button', { name: 'Choose logo' } )
		).toBeVisible();
	} );
} );
