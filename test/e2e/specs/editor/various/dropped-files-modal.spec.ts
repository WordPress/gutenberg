import path from 'path';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';
import type { PageUtils } from '@wordpress/e2e-test-utils-playwright';
import type { Page } from '@playwright/test';

const IMAGE = path.join(
	__dirname,
	'../../../assets/10x10_e2e_test_image_z9T8jK.png'
);

test.describe( 'Dropping files outside of a drop zone', () => {
	test.beforeEach( async ( { admin, editor } ) => {
		await admin.createNewPost( { title: 'Dropped files' } );
		await editor.openDocumentSettingsSidebar();
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'First' },
		} );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.deleteAllMedia(),
			requestUtils.deleteAllPosts(),
		] );
	} );

	async function dropOnTopBar(
		{ page, pageUtils }: { page: Page; pageUtils: PageUtils },
		files: Parameters< PageUtils[ 'dragFiles' ] >[ 0 ]
	) {
		const topBar = page.getByRole( 'region', { name: 'Editor top bar' } );
		const { dragOver, drop } = await pageUtils.dragFiles( files );
		await dragOver( topBar );
		await drop();
	}

	test( 'inserts an image at the end of the post', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await dropOnTopBar( { page, pageUtils }, IMAGE );
		const modal = page.getByRole( 'dialog', {
			name: 'Where do you want to insert the image?',
		} );
		await modal.getByRole( 'button', { name: 'End of the post' } ).click();

		await expect( modal ).toBeHidden();
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'First' } },
			{ name: 'core/image', attributes: { id: expect.any( Number ) } },
		] );
		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Image' } )
		).toBeFocused();
	} );

	test( 'sets an image as the featured image', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await dropOnTopBar( { page, pageUtils }, IMAGE );
		await page
			.getByRole( 'dialog' )
			.getByRole( 'button', { name: 'Featured image' } )
			.click();
		await expect
			.poll( () =>
				page.evaluate( () =>
					window.wp.data
						.select( 'core/editor' )
						.getEditedPostAttribute( 'featured_media' )
				)
			)
			.toBeGreaterThan( 0 );
		await expect.poll( editor.getBlocks ).toHaveLength( 1 );
	} );

	test( 'only adds files to the media library', async ( {
		editor,
		page,
		pageUtils,
		requestUtils,
	} ) => {
		await requestUtils.deleteAllMedia();
		await dropOnTopBar( { page, pageUtils }, [ IMAGE, IMAGE ] );
		const modal = page.getByRole( 'dialog', {
			name: 'Where do you want to insert the images?',
		} );
		// A post has only one featured image.
		await expect(
			modal.getByRole( 'button', { name: 'Featured image' } )
		).toBeHidden();
		await modal.getByRole( 'button', { name: 'Media Library' } ).click();

		await expect
			.poll( () => requestUtils.rest( { path: '/wp/v2/media' } ) )
			.toHaveLength( 2 );
		await expect.poll( editor.getBlocks ).toHaveLength( 1 );
	} );

	test( 'shows an error for a file that can’t be uploaded', async ( {
		page,
		pageUtils,
	} ) => {
		await dropOnTopBar(
			{ page, pageUtils },
			{
				name: 'program.exe',
				mimeType: 'application/x-msdownload',
				buffer: Buffer.from( 'MZ' ),
			}
		);

		await expect(
			page.getByTestId( 'snackbar' ).filter( { hasText: 'program.exe' } )
		).toBeVisible();
		await expect( page.getByRole( 'dialog' ) ).toBeHidden();
	} );
} );
