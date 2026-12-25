const path = require( 'path' );
const fs = require( 'fs/promises' );
const os = require( 'os' );
const { randomUUID } = require( 'crypto' );
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	skipIfClientSideMediaInactive,
} = require( './client-side-media-utils' );

const ASSETS_DIR = path.join( __dirname, '..', '..', '..', 'assets' );
const IMAGE_FILE = '10x10_e2e_test_image_z9T8jK.png';
const AUDIO_FILE = 'playlist-e2e-test.wav';

const MEDIA_URLS = [
	'/wp/v2/media',
	`rest_route=${ encodeURIComponent( '/wp/v2/media' ) }`,
];

const isMediaURL = ( url ) =>
	MEDIA_URLS.some( ( u ) => url.href.includes( u ) );

/**
 * Creates a temporary copy of a test file with a unique name.
 *
 * @param {string} fileName File name in the assets directory.
 * @return {Promise<string>} Path to the temporary file.
 */
async function createTempFile( fileName ) {
	const tmpDirectory = await fs.mkdtemp(
		path.join( os.tmpdir(), 'gutenberg-test-media-' )
	);
	const tmpFileName = path.join(
		tmpDirectory,
		randomUUID() + path.extname( fileName )
	);
	await fs.copyFile( path.join( ASSETS_DIR, fileName ), tmpFileName );
	return tmpFileName;
}

test.describe( 'Upload save lock', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
	} );

	test.beforeEach( async ( { admin, editor } ) => {
		await admin.createNewPost();
		// Add a title so the post is saveable.
		await editor.canvas
			.getByRole( 'textbox', { name: 'Add title' } )
			.fill( 'Upload Lock Test' );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
	} );

	test( 'keeps Save draft available during an upload when the durable queue is active', async ( {
		editor,
		page,
	} ) => {
		await skipIfClientSideMediaInactive( page, test );

		const saveDraftButton = page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Save draft' } );

		await expect( saveDraftButton ).toBeEnabled();

		// Hold the upload request so the upload stays in flight.
		let resolveUpload;
		const uploadPromise = new Promise( ( resolve ) => {
			resolveUpload = resolve;
		} );
		await page.route( isMediaURL, async ( route ) => {
			if ( route.request().method() !== 'POST' ) {
				return route.fallback();
			}
			await uploadPromise;
			await route.continue();
		} );

		await editor.insertBlock( { name: 'core/image' } );
		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		const tmpFile = await createTempFile( IMAGE_FILE );
		await imageBlock
			.locator( 'data-testid=form-file-upload-input' )
			.setInputFiles( tmpFile );

		// The upload is in flight...
		await expect
			.poll( () =>
				page.evaluate(
					() =>
						window.wp.data.select( 'core/upload-media' ).getItems()
							.length
				)
			)
			.toBeGreaterThan( 0 );

		// ...and once it is stored, saving is available.
		await expect( saveDraftButton ).toBeEnabled();

		// Saving mid-upload serializes the durable uploadId marker so the
		// upload can be reconnected to the block after a reload.
		await editor.saveDraft();
		const savedContent = await page.evaluate(
			() =>
				window.wp.data.select( 'core/editor' ).getCurrentPost().content
		);
		expect( savedContent ).toContain( '"uploadId":' );

		// Clean up: let the upload complete.
		resolveUpload();
		const image = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );
		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );
	} );

	test( 'should disable Save draft button while a file uploads that could not be resumed', async ( {
		editor,
		page,
	} ) => {
		const saveDraftButton = page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Save draft' } );

		// Save draft should be enabled before upload.
		await expect( saveDraftButton ).toBeEnabled();

		// Hold the upload request so we can verify the lock state.
		let resolveUpload;
		const uploadPromise = new Promise( ( resolve ) => {
			resolveUpload = resolve;
		} );
		await page.route( isMediaURL, async ( route ) => {
			if ( route.request().method() !== 'POST' ) {
				return route.fallback();
			}
			await uploadPromise;
			await route.continue();
		} );

		// A Cover block can't be reconnected to its upload.
		await editor.insertBlock( { name: 'core/cover' } );
		const coverBlock = editor.canvas.locator(
			'role=document[name="Block: Cover"i]'
		);
		const tmpFile = await createTempFile( IMAGE_FILE );
		await coverBlock
			.locator( 'data-testid=form-file-upload-input' )
			.setInputFiles( tmpFile );

		// Wait for the lock to be set (may be async with client-side processing).
		await expect
			.poll(
				() =>
					page.evaluate( () =>
						window.wp.data
							.select( 'core/editor' )
							.isPostSavingLocked()
					),
				{ timeout: 10_000 }
			)
			.toBe( true );

		// Save draft should be disabled while upload is in progress.
		await expect( saveDraftButton ).toBeDisabled();

		// Let the upload complete.
		resolveUpload();

		// Wait for the file to finish uploading.
		const image = coverBlock.locator( 'img' );
		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );

		// Save draft should be re-enabled after upload completes.
		await expect( saveDraftButton ).toBeEnabled( { timeout: 10_000 } );
	} );

	test( 'should disable Publish button during a single image upload', async ( {
		editor,
		page,
	} ) => {
		const publishButton = page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Publish', exact: true } );

		// Publish should be enabled before upload.
		await expect( publishButton ).toBeEnabled();

		// Hold the upload request so we can verify the lock state.
		let resolveUpload;
		const uploadPromise = new Promise( ( resolve ) => {
			resolveUpload = resolve;
		} );
		await page.route( isMediaURL, async ( route ) => {
			if ( route.request().method() !== 'POST' ) {
				return route.fallback();
			}
			await uploadPromise;
			await route.continue();
		} );

		// Insert an image block and start uploading.
		await editor.insertBlock( { name: 'core/image' } );
		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		const tmpFile = await createTempFile( IMAGE_FILE );
		await imageBlock
			.locator( 'data-testid=form-file-upload-input' )
			.setInputFiles( tmpFile );

		// Publish button should be disabled while upload is in progress.
		await expect( publishButton ).toBeDisabled();

		// Let the upload complete.
		resolveUpload();

		// Wait for the image to finish uploading.
		const image = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );
		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );

		// Publish button should be re-enabled after upload completes.
		await expect( publishButton ).toBeEnabled( { timeout: 10_000 } );
	} );

	test( 'should prevent saving via keyboard shortcut during upload', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Save the post first so we can detect that Ctrl+S doesn't save during upload.
		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Save draft' } )
			.click();
		await expect(
			page
				.getByRole( 'region', { name: 'Editor top bar' } )
				.getByRole( 'button', { name: 'Saved' } )
		).toBeVisible();

		// Make the post dirty again so Save draft becomes available.
		await editor.canvas
			.getByRole( 'textbox', { name: 'Add title' } )
			.fill( 'Upload Lock Shortcut Test' );

		let resolveUpload;
		const uploadPromise = new Promise( ( resolve ) => {
			resolveUpload = resolve;
		} );
		await page.route( isMediaURL, async ( route ) => {
			if ( route.request().method() !== 'POST' ) {
				return route.fallback();
			}
			await uploadPromise;
			await route.continue();
		} );

		await editor.insertBlock( { name: 'core/cover' } );
		const coverBlock = editor.canvas.locator(
			'role=document[name="Block: Cover"i]'
		);
		const tmpFile = await createTempFile( IMAGE_FILE );
		await coverBlock
			.locator( 'data-testid=form-file-upload-input' )
			.setInputFiles( tmpFile );

		// Wait for lock to be set.
		await expect
			.poll(
				() =>
					page.evaluate( () =>
						window.wp.data
							.select( 'core/editor' )
							.isPostSavingLocked()
					),
				{ timeout: 10_000 }
			)
			.toBe( true );

		// Try to save via keyboard shortcut — it should not trigger a save.
		await pageUtils.pressKeys( 'primary+s' );

		// Verify the post is NOT currently saving.
		const isSaving = await page.evaluate( () =>
			window.wp.data.select( 'core/editor' ).isSavingPost()
		);
		expect( isSaving ).toBe( false );

		// Clean up: let the upload complete.
		resolveUpload();

		const image = coverBlock.locator( 'img' );
		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );
	} );

	test( 'should re-enable Save draft button after upload error', async ( {
		editor,
		page,
	} ) => {
		const saveDraftButton = page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Save draft' } );

		await expect( saveDraftButton ).toBeEnabled();

		// Intercept the upload request and return an error.
		await page.route( isMediaURL, async ( route ) => {
			if ( route.request().method() !== 'POST' ) {
				return route.fallback();
			}
			await route.fulfill( {
				status: 400,
				contentType: 'application/json',
				body: JSON.stringify( {
					code: 'rest_upload_error',
					message: 'Simulated upload failure',
					data: { status: 400 },
				} ),
			} );
		} );

		await editor.insertBlock( { name: 'core/audio' } );
		const audioBlock = editor.canvas.locator(
			'role=document[name="Block: Audio"i]'
		);
		const tmpFile = await createTempFile( AUDIO_FILE );
		await audioBlock
			.locator( 'data-testid=form-file-upload-input' )
			.setInputFiles( tmpFile );

		// After the error, save draft should be re-enabled.
		await expect( saveDraftButton ).toBeEnabled( { timeout: 10_000 } );

		// Lock should be cleared.
		await expect
			.poll(
				() =>
					page.evaluate( () =>
						window.wp.data
							.select( 'core/editor' )
							.isPostSavingLocked()
					),
				{ timeout: 10_000 }
			)
			.toBe( false );
	} );
} );
