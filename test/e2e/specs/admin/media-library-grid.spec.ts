import { test, expect } from '@wordpress/e2e-test-utils-playwright';

test.describe( 'Media Library grid with the media editor', () => {
	let mediaId: number;

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.setGutenbergExperiments( [
			'gutenberg-media-editor',
		] );
		await requestUtils.deleteAllMedia();
		const media = await requestUtils.uploadMedia(
			'./assets/1024x768_e2e_test_image.png'
		);
		mediaId = media.id;
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
		await requestUtils.setGutenbergExperiments( [] );
	} );

	test( 'opens an item in the media editor modal over the grid', async ( {
		page,
		admin,
	} ) => {
		await admin.visitAdminPage( 'upload.php', 'mode=grid' );

		const item = page.locator(
			`#wp-media-grid li.attachment[data-id="${ mediaId }"]`
		);
		await item.click();

		const dialog = page.getByRole( 'dialog', { name: 'Edit media' } );
		await expect( dialog ).toBeVisible();
		// Opened from the grid, the modal starts on Details.
		await expect(
			dialog.getByRole( 'tab', { name: 'Details' } )
		).toHaveAttribute( 'aria-selected', 'true' );
		// The dimensions are rendered by the field's script module, so this
		// checks the attachment field modules loaded on the page.
		await expect( dialog.getByText( '1024 × 768' ) ).toBeVisible();
		await expect( page ).toHaveURL( new RegExp( `item=${ mediaId }` ) );

		// The grid is still there underneath.
		await expect( item ).toBeAttached();

		await page.keyboard.press( 'Escape' );
		await expect( dialog ).toBeHidden();
		await expect( page ).not.toHaveURL( /item=/ );
		await expect( item ).toBeFocused();
	} );

	test( 'opens the Crop panel for an edit deep link', async ( {
		page,
		admin,
	} ) => {
		await admin.visitAdminPage(
			'upload.php',
			`item=${ mediaId }&mode=edit`
		);

		const dialog = page.getByRole( 'dialog', { name: 'Edit media' } );
		await expect( dialog ).toBeVisible();
		await expect(
			dialog.getByRole( 'tab', { name: 'Crop' } )
		).toHaveAttribute( 'aria-selected', 'true' );
	} );
} );
