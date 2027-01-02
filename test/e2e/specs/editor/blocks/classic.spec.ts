import path from 'path';
import fs from 'fs/promises';
import os from 'os';
import { randomUUID } from 'crypto';
import type { Locator, Page } from '@playwright/test';
import { test as base, expect } from '@wordpress/e2e-test-utils-playwright';

const test = base.extend< { mediaUtils: MediaUtils } >( {
	mediaUtils: async ( { page }, use ) => {
		await use( new MediaUtils( { page } ) );
	},
} );

test.describe( 'Classic', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
	} );

	test( 'should be inserted', async ( { editor, page } ) => {
		await editor.insertBlock( { name: 'core/freeform' } );
		await editor.canvas
			.getByRole( 'button', { name: 'Edit contents' } )
			.click();
		const tinymceFrame = page.frameLocator(
			'iframe[title*="Rich Text Area"]'
		);
		await tinymceFrame.locator( '.mce-content-body' ).click();
		await page.keyboard.type( 'test' );
		await page.getByRole( 'button', { name: 'Save' } ).click();

		await expect.poll( editor.getEditedPostContent ).toBe( 'test' );
	} );

	test( 'should insert media, convert to blocks, and undo in one step', async ( {
		editor,
		mediaUtils,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/freeform' } );
		await editor.canvas
			.getByRole( 'button', { name: 'Edit contents' } )
			.click();
		const tinymceFrame = page.frameLocator(
			'iframe[title*="Rich Text Area"]'
		);
		await tinymceFrame.locator( '.mce-content-body' ).click();
		await page.keyboard.type( 'test' );

		await page.getByRole( 'button', { name: /Add Media/i } ).click();

		const modalGalleryTab = page.getByRole( 'tab', {
			name: 'Create gallery',
		} );

		await expect( modalGalleryTab ).toBeVisible();
		await modalGalleryTab.click();

		const fileName = await mediaUtils.upload(
			page.locator( '.media-modal .moxie-shim input[type=file]' )
		);

		// Wait for upload (increased timeout for client-side media processing).
		await expect(
			page
				.getByRole( 'tabpanel', { name: 'Media Library' } )
				.getByRole( 'checkbox', { name: fileName } )
		).toBeChecked( { timeout: 30_000 } );

		const createGallery = page.getByRole( 'button', {
			name: 'Create a new gallery',
		} );
		await expect( createGallery ).toBeEnabled();
		await createGallery.click();
		await page.getByRole( 'button', { name: 'Insert gallery' } ).click();

		await page.getByRole( 'button', { name: 'Save' } ).click();
		await expect
			.poll( editor.getEditedPostContent )
			.toMatch( /\[gallery ids=\"\d+\"\]/ );

		await editor.clickBlockToolbarButton( 'Convert to blocks' );
		const galleryBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Gallery',
		} );
		await expect( galleryBlock ).toBeVisible();

		// Check that you can undo back to a Classic block gallery in one step.
		await pageUtils.pressKeys( 'primary+z' );
		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Classic' } )
		).toBeVisible();
		await expect
			.poll( editor.getEditedPostContent )
			.toMatch( /\[gallery ids=\"\d+\"\]/ );

		await editor.clickBlockToolbarButton( 'Convert to blocks' );
		await expect
			.poll( editor.getEditedPostContent )
			.toMatch( /<!-- wp:gallery/ );
	} );

	test( 'Should not fail after save/reload', async ( { editor, page } ) => {
		// Based on docs routing disables caching.
		// See: https://playwright.dev/docs/api/class-page#page-route
		await page.route( '**', async ( route ) => {
			await route.continue();
		} );

		await editor.insertBlock( { name: 'core/freeform' } );
		await editor.canvas
			.getByRole( 'button', { name: 'Edit contents' } )
			.click();
		const tinymceFrame = page.frameLocator(
			'iframe[title*="Rich Text Area"]'
		);
		await tinymceFrame.locator( '.mce-content-body' ).click();
		await page.keyboard.type( 'test' );
		await page.getByRole( 'button', { name: 'Save' } ).click();

		await editor.saveDraft();
		await page.reload();
		await page.unroute( '**' );

		const errors: Error[] = [];
		page.on( 'pageerror', ( exception ) => {
			errors.push( exception );
		} );

		const classicBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Classic',
		} );

		await expect( classicBlock ).toBeVisible();
		await classicBlock.click();

		expect( errors ).toHaveLength( 0 );
		await expect.poll( editor.getEditedPostContent ).toBe( 'test' );
	} );
} );

test.describe( 'Classic with disabled blocks', () => {
	test.beforeEach( async ( { admin, requestUtils } ) => {
		await requestUtils.setPreferences( 'core', {
			hiddenBlockTypes: [ 'core/embed' ],
		} );
		await admin.createNewPost();
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.resetPreferences();
	} );

	// See https://github.com/WordPress/gutenberg/issues/66620
	test( 'should convert a URL on its own line to a paragraph', async ( {
		editor,
	} ) => {
		await editor.insertBlock( {
			name: 'core/freeform',
			attributes: {
				content: '<p>https://www.youtube.com/watch?v=FcTLMTyD2DU</p>',
			},
		} );
		await editor.clickBlockToolbarButton( 'Convert to blocks' );

		await expect(
			editor.canvas.getByRole( 'document', {
				name: 'Block: Paragraph',
			} )
		).toHaveText( 'https://www.youtube.com/watch?v=FcTLMTyD2DU' );
	} );
} );

class MediaUtils {
	page: Page;
	TEST_IMAGE_FILE_PATH: string;

	constructor( { page }: { page: Page } ) {
		this.page = page;

		this.TEST_IMAGE_FILE_PATH = './assets/10x10_e2e_test_image_z9T8jK.png';
	}

	async upload( inputElement: Locator ) {
		const tmpDirectory = await fs.mkdtemp(
			path.join( os.tmpdir(), 'gutenberg-test-image-' )
		);
		const fileName = randomUUID();
		const tmpFileName = path.join( tmpDirectory, fileName + '.png' );
		await fs.copyFile( this.TEST_IMAGE_FILE_PATH, tmpFileName );

		await inputElement.setInputFiles( tmpFileName );

		return fileName;
	}
}
