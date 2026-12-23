const path = require( 'path' );
const fs = require( 'fs/promises' );
const os = require( 'os' );
const { randomUUID } = require( 'crypto' );
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.use( {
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

		const errors = [];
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

test.describe( 'Classic alignment', () => {
	function logo( className = '', alt = 'WordPress logo' ) {
		return `<img class="${ className }" src="/wp-includes/images/w-logo-blue.png" alt="${ alt }" width="80" height="80" />`;
	}

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyfour' );
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'should preserve the spacing of text-only Classic blocks', async ( {
		editor,
	} ) => {
		await editor.insertBlock( {
			name: 'core/freeform',
			attributes: { content: '<p>Classic text</p>' },
		} );
		const block = editor.canvas.getByRole( 'document', {
			name: 'Block: Classic',
		} );
		const paragraph = block.getByText( 'Classic text' );
		await expect( paragraph ).toBeVisible();
		expect( ( await block.boundingBox() ).height ).toBeCloseTo(
			( await paragraph.boundingBox() ).height
		);
	} );

	test( 'should let the following paragraph wrap around a floated Classic image', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/freeform',
			attributes: { content: logo( 'alignright' ) },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Following paragraph' },
		} );

		async function checkWrapping( scope ) {
			const image = scope.getByRole( 'img', { name: 'WordPress logo' } );
			const paragraph = scope.getByText( 'Following paragraph' );
			await expect( image ).toHaveCSS( 'float', 'right' );
			const { y, height } = await image.boundingBox();
			expect( ( await paragraph.boundingBox() ).y ).toBeLessThan(
				y + height
			);
		}

		await checkWrapping( editor.canvas );
		await editor.canvas
			.getByRole( 'img', { name: 'WordPress logo' } )
			.click();
		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Classic' } )
		).toBeVisible();
		await editor.clickBlockToolbarButton( 'Edit' );
		await page
			.getByRole( 'button', { name: 'Cancel', exact: true } )
			.click();
		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );
		await checkWrapping( page );
	} );

	test( 'should align images in a nested Classic block without affecting Custom HTML', async ( {
		editor,
		page,
	} ) => {
		await editor.setContent( `<!-- wp:group -->
<div class="wp-block-group"><!-- wp:freeform -->
<p>${ logo( 'alignright', 'Classic image' ) }</p>
<!-- /wp:freeform -->

<!-- wp:html -->
<p>${ logo( 'alignright', 'Custom HTML image' ) }</p>
<!-- /wp:html --></div>
<!-- /wp:group -->` );
		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );
		await expect(
			page.getByRole( 'img', { name: 'Classic image' } )
		).toHaveCSS( 'float', 'right' );
		await expect(
			page.getByRole( 'img', { name: 'Custom HTML image' } )
		).toHaveCSS( 'float', 'none' );
	} );

	for ( const { alignment, float, position } of [
		{ alignment: 'left', float: 'left', position: 0 },
		{ alignment: 'center', float: 'none', position: 0.5 },
		{ alignment: 'right', float: 'right', position: 1 },
	] ) {
		test( `should preserve ${ alignment } image alignment in the editor and on the published page`, async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( {
				name: 'core/freeform',
				attributes: { content: `${ logo() } Sample text` },
			} );
			await editor.clickBlockToolbarButton( 'Edit' );
			const frame = page.frameLocator(
				'iframe[title*="Rich Text Area"]'
			);
			await frame.getByRole( 'img', { name: 'WordPress logo' } ).click();
			await page
				.locator( `.mce-i-dashicon.dashicons-align-${ alignment }` )
				.click();
			await page.getByRole( 'button', { name: 'Save' } ).click();

			async function checkAlignment( scope ) {
				const image = scope.getByRole( 'img', {
					name: 'WordPress logo',
				} );
				await expect( image ).toHaveCSS( 'float', float );
				const relativePosition = await image.evaluate( ( element ) => {
					const rect = element.getBoundingClientRect();
					const parent =
						element.parentElement.getBoundingClientRect();
					return (
						( rect.left - parent.left ) /
						( parent.width - rect.width )
					);
				} );
				expect( relativePosition ).toBeCloseTo( position );
			}

			await expect(
				editor.canvas.getByRole( 'document', {
					name: 'Block: Classic',
				} )
			).toBeVisible();
			await checkAlignment( editor.canvas );
			const postId = await editor.publishPost();
			await page.goto( `/?p=${ postId }` );
			await checkAlignment( page );
		} );
	}
} );

class MediaUtils {
	constructor( { page } ) {
		this.page = page;

		this.TEST_IMAGE_FILE_PATH = './assets/10x10_e2e_test_image_z9T8jK.png';
	}

	async upload( inputElement ) {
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
