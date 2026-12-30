import path from 'path';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const IMAGE = path.join(
	__dirname,
	'../../assets/1024x768_e2e_test_image_size.jpeg'
);
const TITLE = '1024x768_e2e_test_image_size';

test.describe( 'Media Library image versions', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.setGutenbergExperiments( [
			'gutenberg-media-library-versions',
		] );
	} );

	test.beforeEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();

		// Two edits, the second one made from the first.
		let image = await requestUtils.uploadMedia( IMAGE );
		for ( const width of [ 60, 40 ] ) {
			image = await requestUtils.rest( {
				method: 'POST',
				path: `/wp/v2/media/${ image.id }/edit`,
				data: {
					src: image.source_url,
					modifiers: [
						{
							type: 'crop',
							args: { left: 0, top: 0, width, height: 50 },
						},
					],
				},
			} );
		}
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
		await requestUtils.setGutenbergExperiments( [] );
	} );

	test( 'groups versions in the grid view and changes the current one', async ( {
		admin,
		page,
	} ) => {
		await admin.visitAdminPage( 'upload.php', 'mode=grid' );

		const items = page.getByRole( 'checkbox', { name: TITLE } );
		await expect( items ).toHaveCount( 1 );
		await expect( items ).toHaveAccessibleDescription( '2 edits' );

		await items.click();
		const details = page.getByRole( 'dialog' );
		await expect(
			details.getByRole( 'button', { name: /^Edit 2 Current/ } )
		).toHaveAttribute( 'aria-current', 'true' );

		const original = details.getByRole( 'button', { name: /^Original/ } );
		await original.click();
		await expect( original ).toHaveAttribute( 'aria-current', 'true' );
		await expect( original ).toBeFocused();

		await details
			.getByRole( 'button', { name: 'Set as current version' } )
			.click();
		await expect(
			details.getByRole( 'button', { name: /^Original Current/ } )
		).toBeVisible();

		await page.reload();
		await expect(
			details.getByRole( 'button', { name: /^Original Current/ } )
		).toBeVisible();
	} );

	test( 'shows the version before a deleted one', async ( {
		admin,
		page,
	} ) => {
		page.on( 'dialog', ( dialog ) => dialog.accept() );
		await admin.visitAdminPage( 'upload.php', 'mode=grid' );

		const items = page.getByRole( 'checkbox', { name: TITLE } );
		await items.click();
		await page
			.getByRole( 'button', { name: 'Delete this version permanently' } )
			.click();

		await expect( page.getByRole( 'dialog' ) ).toBeHidden();
		await expect( items ).toHaveCount( 1 );
		await expect( items ).toHaveAccessibleDescription( '1 edit' );
	} );

	test( 'groups versions in the list view and changes the current one', async ( {
		admin,
		page,
	} ) => {
		await admin.visitAdminPage( 'upload.php', 'mode=list' );

		const toggle = page.getByRole( 'button', { name: '2 edits' } );
		await expect( toggle ).toHaveCount( 1 );
		await toggle.click();
		await expect( toggle ).toHaveAttribute( 'aria-expanded', 'true' );

		await page
			.getByRole( 'button', { name: 'Set as current version: Original' } )
			.click();
		await expect( page.getByText( 'Media file updated.' ) ).toBeVisible();

		await toggle.click();
		const versions = page.getByRole( 'region', {
			name: `Versions of “${ TITLE }”`,
		} );
		await expect(
			versions.getByRole( 'link', { name: /^Original Current/ } )
		).toBeVisible();

		// The Edit Media screen, where the list view leads, offers the same.
		await versions.getByRole( 'link', { name: /^Edit 1/ } ).click();
		await expect(
			page.getByRole( 'link', { name: /^Edit 1/ } )
		).toHaveAttribute( 'aria-current', 'page' );
		await page
			.getByRole( 'button', { name: 'Set as current version: Edit 1' } )
			.click();
		await expect(
			page.getByRole( 'link', { name: /^Edit 1 Current/ } )
		).toBeVisible();
	} );

	test( 'media modals keep listing every version', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( { name: 'core/image' } );
		await editor.canvas
			.getByRole( 'button', { name: 'Media Library' } )
			.click();
		await page.getByRole( 'tab', { name: 'Media Library' } ).click();

		await expect(
			page.getByRole( 'checkbox', { name: TITLE } )
		).toHaveCount( 3 );
	} );
} );
