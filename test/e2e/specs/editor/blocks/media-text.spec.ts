import path from 'path';
import fs from 'fs/promises';
import os from 'os';
import { randomUUID } from 'crypto';
import type { Locator } from '@playwright/test';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const TEST_IMAGE_FILE_PATH = './assets/10x10_e2e_test_image_z9T8jK.png';

async function uploadFile( locator: Locator ) {
	const tmpDirectory = await fs.mkdtemp(
		path.join( os.tmpdir(), 'gutenberg-test-image-' )
	);
	const tmpFileName = path.join( tmpDirectory, randomUUID() + '.png' );
	await fs.copyFile( TEST_IMAGE_FILE_PATH, tmpFileName );
	await locator.setInputFiles( tmpFileName );
}

for ( const clientSideMediaProcessing of [ true, false ] ) {
	test.describe( `Media & Text - failed uploads (client-side media processing ${
		clientSideMediaProcessing ? 'on' : 'off'
	})`, () => {
		test.beforeAll( async ( { requestUtils } ) => {
			if ( ! clientSideMediaProcessing ) {
				await requestUtils.activatePlugin(
					'gutenberg-test-plugin-disable-client-side-media-processing'
				);
			}
		} );

		test.beforeEach( async ( { admin } ) => {
			await admin.createNewPost();
		} );

		test.afterEach( async ( { requestUtils } ) => {
			await requestUtils.deleteAllMedia();
		} );

		test.afterAll( async ( { requestUtils } ) => {
			if ( ! clientSideMediaProcessing ) {
				await requestUtils.deactivatePlugin(
					'gutenberg-test-plugin-disable-client-side-media-processing'
				);
			}
		} );

		test( 'keeps the media when a replacement upload fails, and Reset still removes it', async ( {
			editor,
			page,
			requestUtils,
		} ) => {
			const media =
				await requestUtils.uploadMedia( TEST_IMAGE_FILE_PATH );
			await editor.insertBlock( {
				name: 'core/media-text',
				attributes: {
					mediaId: media.id,
					mediaUrl: media.source_url,
					mediaType: 'image',
					mediaAlt: 'Original media',
				},
			} );
			await editor.selectBlocks(
				editor.canvas.getByRole( 'document', {
					name: 'Block: Media & Text',
				} )
			);

			// Make the replacement upload fail on the server.
			await page.route( '**/wp/v2/media**', async ( route ) => {
				if ( route.request().method() !== 'POST' ) {
					return route.continue();
				}
				await route.fulfill( {
					status: 500,
					contentType: 'application/json',
					body: JSON.stringify( {
						code: 'simulated_failure',
						message: 'Simulated upload failure.',
					} ),
				} );
			} );

			await editor.clickBlockToolbarButton( 'Replace' );
			await uploadFile(
				page.getByRole( 'menu' ).getByTestId( 'form-file-upload-input' )
			);
			await expect(
				page.getByText( 'Simulated upload failure.' ).first()
			).toBeVisible();

			// The failed upload leaves the current media.
			await expect.poll( editor.getBlocks ).toMatchObject( [
				{
					name: 'core/media-text',
					attributes: {
						mediaId: media.id,
						mediaUrl: media.source_url,
						mediaType: 'image',
						mediaAlt: 'Original media',
					},
				},
			] );

			// Reset still removes the media.
			await editor.clickBlockToolbarButton( 'Replace' );
			await page.getByRole( 'menuitem', { name: 'Reset' } ).click();
			await expect.poll( editor.getBlocks ).toMatchObject( [
				{
					name: 'core/media-text',
					attributes: {
						mediaId: undefined,
						mediaUrl: undefined,
					},
				},
			] );
		} );
	} );
}
