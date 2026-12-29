const path = require( 'path' );
const fs = require( 'fs/promises' );
const os = require( 'os' );
const { randomUUID } = require( 'crypto' );
/** @typedef {import('@playwright/test').Page} Page */
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.use( {
	imageBlockUtils: async ( { page }, use ) => {
		await use( new ImageBlockUtils( { page } ) );
	},
} );

test.describe( 'Image', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
	} );

	test( 'can be inserted via image upload', async ( {
		editor,
		imageBlockUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/image' } );

		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		await imageBlockUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' )
		);

		const image = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );
		await expect( image ).toBeVisible();
		// Wait for upload to complete (includes client-side media processing time).
		// With client-side processing, the filename may be changed by the server.
		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );

		// Check that content has a valid image block with an ID.
		const regex = new RegExp(
			`<!-- wp:image {"id":(\\d+),"sizeSlug":"full","linkDestination":"none"} -->
<figure class="wp-block-image size-full"><img src="[^"]+" alt="" class="wp-image-\\1"/></figure>
<!-- \\/wp:image -->`
		);
		expect( await editor.getEditedPostContent() ).toMatch( regex );
	} );

	test( 'should place caret on caption when clicking to add one', async ( {
		editor,
		page,
		imageBlockUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/image' } );

		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		const image = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );

		await imageBlockUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' )
		);
		// Wait for upload to complete (includes client-side media processing time).
		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );
		await editor.clickBlockToolbarButton( 'Add caption' );
		await page.keyboard.type( '1' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.press( 'Backspace' );
		await page.keyboard.type( '2' );

		expect(
			await editor.canvas
				.locator( ':root' )
				.evaluate( () => document.activeElement.innerHTML )
		).toBe( '12' );
	} );

	test( 'should keep a caption typed while the image uploads', async ( {
		editor,
		page,
		imageBlockUtils,
	} ) => {
		// Hold the upload until the caption is typed.
		let releaseUpload;
		const uploadReleased = new Promise( ( resolve ) => {
			releaseUpload = resolve;
		} );
		await page.route( '**/wp/v2/media**', async ( route ) => {
			if ( route.request().method() === 'POST' ) {
				await uploadReleased;
			}
			await route.continue();
		} );

		await editor.insertBlock( { name: 'core/image' } );
		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		const image = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );

		await imageBlockUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' )
		);
		await expect( image ).toHaveAttribute( 'src', /^blob:/ );

		await editor.clickBlockToolbarButton( 'Add caption' );
		await page.keyboard.type( 'Typed while uploading' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/image',
				attributes: { caption: 'Typed while uploading' },
			},
		] );
		const [ uploadingImage ] = await editor.getBlocks();
		expect( uploadingImage.attributes.id ).toBeUndefined();
		releaseUpload();

		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/image',
				attributes: {
					id: expect.any( Number ),
					url: expect.stringMatching( /^https?:\/\// ),
					caption: 'Typed while uploading',
				},
			},
		] );
	} );

	test( 'should hide an empty caption when the image is deselected', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Before' },
		} );
		await editor.insertBlock( {
			name: 'core/image',
			attributes: { url: 'https://cldup.com/cXyG__fTLN.jpg' },
		} );
		const imageBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Image',
		} );
		const caption = imageBlock.getByRole( 'textbox', {
			name: 'Image caption text',
		} );

		await editor.clickBlockToolbarButton( 'Add caption' );
		await expect( caption ).toBeFocused();

		await editor.selectBlocks(
			editor.canvas.getByRole( 'document', { name: 'Block: Paragraph' } )
		);
		await expect( caption ).toBeHidden();

		await editor.selectBlocks( imageBlock );
		await expect(
			page
				.getByRole( 'toolbar', { name: 'Block tools' } )
				.getByRole( 'button', { name: 'Add caption' } )
		).toHaveAttribute( 'aria-pressed', 'false' );
		await expect( caption ).toBeHidden();
	} );

	test( 'should show the caption again when removing it is undone', async ( {
		editor,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/image',
			attributes: {
				url: 'https://cldup.com/cXyG__fTLN.jpg',
				caption: 'Caption',
			},
		} );
		const caption = editor.canvas
			.getByRole( 'document', { name: 'Block: Image' } )
			.getByRole( 'textbox', { name: 'Image caption text' } );
		await expect( caption ).toHaveText( 'Caption' );

		await editor.clickBlockToolbarButton( 'Remove caption' );
		await expect( caption ).toBeHidden();
		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/image', attributes: { caption: undefined } },
			] );

		await pageUtils.pressKeys( 'primary+z' );
		await expect( caption ).toHaveText( 'Caption' );
		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/image', attributes: { caption: 'Caption' } },
			] );
	} );

	test( 'should allow soft line breaks in caption', async ( {
		editor,
		page,
		imageBlockUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/image' } );

		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		const image = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );

		await imageBlockUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' )
		);

		await expect( image ).toBeVisible();
		// Wait for upload to complete (includes client-side media processing time).
		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );
		await editor.clickBlockToolbarButton( 'Add caption' );
		await page.keyboard.type( '12' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'Enter' );

		expect(
			await editor.canvas
				.locator( ':root' )
				.evaluate( () => document.activeElement.innerHTML )
		).toBe( '1<br data-rich-text-line-break="true">2' );
	} );

	test( 'should have keyboard navigable toolbar for caption', async ( {
		editor,
		page,
		pageUtils,
		imageBlockUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/image' } );

		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		const image = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );

		await imageBlockUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' )
		);

		await expect( image ).toBeVisible();
		// Wait for upload to complete (includes client-side media processing time).
		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );

		// Add caption and navigate to inline toolbar.
		await editor.clickBlockToolbarButton( 'Add caption' );
		await pageUtils.pressKeys( 'shift+Tab' );
		expect(
			await page.evaluate( () =>
				document.activeElement.getAttribute( 'aria-label' )
			)
		).toBe( 'Bold' );

		// Bold to italic,
		await page.keyboard.press( 'ArrowRight' );
		// Italic to link,
		await page.keyboard.press( 'ArrowRight' );
		// Link to italic,
		await page.keyboard.press( 'ArrowLeft' );
		// Italic to bold.
		await page.keyboard.press( 'ArrowLeft' );
		expect(
			await page.evaluate( () =>
				document.activeElement.getAttribute( 'aria-label' )
			)
		).toBe( 'Bold' );

		await page.keyboard.press( 'Space' );
		await page.keyboard.press( 'a' );
		await page.keyboard.press( 'ArrowRight' );

		expect(
			await editor.canvas
				.locator( ':root' )
				.evaluate( () => document.activeElement.innerHTML )
		).toBe( '<strong>a</strong>' );
	} );

	test( 'should drag and drop files into media placeholder', async ( {
		editor,
		imageBlockUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/image' } );

		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		const image = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );

		await imageBlock.drop( {
			files: [ imageBlockUtils.TEST_IMAGE_FILE_PATH ],
		} );

		// Wait for upload to complete (includes client-side media processing time).
		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );
	} );

	test( 'allows rotating an image using the media editor modal', async ( {
		editor,
		page,
		imageBlockUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/image' } );

		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		const image = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );

		await imageBlockUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' )
		);

		// Wait for upload to complete (includes client-side media processing time).
		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );
		const [
			{
				attributes: { id: initialId, url: initialUrl },
			},
		] = await editor.getBlocks();

		// Open the media editor modal from the block toolbar.
		await editor.clickBlockToolbarButton( 'Edit image' );
		const modal = page.locator( 'role=dialog[name="Edit media"i]' );
		await expect( modal ).toBeVisible();

		// Rotate and save.
		await modal
			.locator( 'role=button[name="Rotate 90° clockwise"i]' )
			.click();
		await modal.locator( 'role=button[name="Save"i]' ).click();

		// Modal closes and the block now points at a child attachment whose
		// URL matches the rendered <img>. The `/edit` endpoint creates a new
		// attachment rather than mutating the original, so id must change.
		await expect( modal ).toBeHidden();
		await expect( image ).not.toHaveAttribute( 'src', initialUrl );
		const [
			{
				attributes: { id, url },
			},
		] = await editor.getBlocks();
		expect( id ).not.toBe( initialId );
		expect( url ).not.toBe( initialUrl );
		await expect( image ).toHaveAttribute( 'src', url );

		// The swap loading state must clear once the new file has loaded.
		await expect( image ).not.toHaveClass( /is-swapping-media/ );
		await expect(
			imageBlock.locator( '.components-spinner' )
		).toBeHidden();

		// Closing the modal returns focus to the "Edit image" toolbar button.
		// The button is disabled (not hidden) while the edit loads, so it stays
		// in the DOM to receive focus rather than dropping it to the canvas.
		await expect(
			page.locator( 'role=button[name="Edit image"i]' )
		).toBeFocused();
	} );

	test( 'should undo without broken temporary state', async ( {
		editor,
		pageUtils,
		imageBlockUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/image' } );

		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		const image = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );

		await imageBlockUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' )
		);

		// Wait for upload to complete (includes client-side media processing time).
		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );
		await editor.canvas.locator( '.wp-block-image' ).focus();
		await pageUtils.pressKeys( 'primary+z' );

		// Expect an empty image block (placeholder) rather than one with a
		// broken temporary URL.
		expect( await editor.getEditedPostContent() ).toBe( `<!-- wp:image -->
<figure class="wp-block-image"><img alt=""/></figure>
<!-- /wp:image -->` );
	} );

	test( 'can be replaced by dragging-and-dropping images from the inserter', async ( {
		page,
		editor,
	} ) => {
		// Serve Openverse and its image hosts locally; CI runners can't reliably fetch them.
		const mockImages = [
			'10x10_e2e_test_image_green.png',
			'10x10_e2e_test_image_z9T8jK.png',
		];
		await page.route( 'https://api.openverse.org/v1/images/?*', ( route ) =>
			route.fulfill( {
				json: {
					results: mockImages.map( ( fileName, index ) => ( {
						id: `mock-${ index }`,
						title: fileName,
						url: `https://openverse.test/${ fileName }`,
						thumbnail: `https://openverse.test/${ fileName }`,
						license: 'cc0',
						license_version: '1.0',
					} ) ),
				},
			} )
		);
		await page.route( 'https://openverse.test/*', ( route ) =>
			route.fulfill( {
				path: path.join(
					__dirname,
					'../../../assets',
					new URL( route.request().url() ).pathname
				),
				headers: { 'Access-Control-Allow-Origin': '*' },
			} )
		);

		await editor.insertBlock( { name: 'core/image' } );
		const imageBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Image',
		} );
		const blockLibrary = page.getByRole( 'region', {
			name: 'Block Library',
		} );

		async function openMediaTab() {
			const blockInserter = page.getByRole( 'button', {
				name: 'Block Inserter',
				exact: true,
			} );
			const isClosed =
				( await blockInserter.getAttribute( 'aria-pressed' ) ) ===
				'false';

			if ( isClosed ) {
				await blockInserter.click();
			}

			await blockLibrary.getByRole( 'tab', { name: 'Media' } ).click();

			// The tab browses one source at a time, chosen from the menu
			// beside the search field.
			const mediaTab = blockLibrary.getByRole( 'tabpanel', {
				name: 'Media',
			} );
			await mediaTab
				.getByRole( 'button', { name: 'Media source' } )
				.click();
			await page
				.getByRole( 'menuitemradio', { name: 'Openverse' } )
				.click();
		}

		await openMediaTab();

		// Drag the first image from the media grid into the image block.
		await blockLibrary
			.getByRole( 'grid' )
			.locator( '.block-editor-inserter__media-grid__preview' )
			.first()
			.dragTo( imageBlock, { steps: 3 } );

		await expect( async () => {
			const blocks = await editor.getBlocks();
			expect( blocks ).toHaveLength( 1 );

			const [
				{
					attributes: { url },
				},
			] = blocks;
			await expect( imageBlock.getByRole( 'img' ) ).toHaveAttribute(
				'src',
				url
			);
			expect(
				new URL( url ).host,
				'should be updated to the media library'
			).toBe( new URL( page.url() ).host );
		}, 'should update the image from the media inserter' ).toPass();
		const [
			{
				attributes: { url: firstUrl },
			},
		] = await editor.getBlocks();

		await openMediaTab();

		// Drag the second image from the media grid into the image block.
		await blockLibrary
			.getByRole( 'grid' )
			.locator( '.block-editor-inserter__media-grid__preview' )
			.nth( 1 )
			.dragTo( imageBlock, { steps: 3 } );

		await expect( async () => {
			const blocks = await editor.getBlocks();
			expect( blocks ).toHaveLength( 1 );

			const [
				{
					attributes: { url },
				},
			] = blocks;
			expect( url ).not.toBe( firstUrl );
			await expect( imageBlock.getByRole( 'img' ) ).toHaveAttribute(
				'src',
				url
			);
			expect(
				new URL( url ).host,
				'should be updated to the media library'
			).toBe( new URL( page.url() ).host );
		}, 'should replace the original image with the second image' ).toPass();
	} );

	test( 'image inserted via upload should appear in the frontend published post content', async ( {
		editor,
		imageBlockUtils,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/image' } );
		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		await imageBlockUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' )
		);

		const imageInEditor = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );
		await expect( imageInEditor ).toBeVisible();
		// Wait for upload to complete (includes client-side media processing time).
		// With client-side processing, the filename may be changed by the server.
		await expect( imageInEditor ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );
		// Also wait for the is-transient class to be removed, indicating all
		// processing (including thumbnail generation) is complete.
		await expect( imageBlock ).not.toHaveClass( /is-transient/, {
			timeout: 30_000,
		} );
		// Wait for the Publish button to be enabled (all background processing complete).
		await expect(
			page.getByRole( 'button', { name: 'Publish', exact: true } )
		).toBeEnabled( { timeout: 30_000 } );

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const figureDom = page.getByRole( 'figure' );
		await expect( figureDom ).toBeVisible();

		const imageDom = figureDom.locator( 'img' );
		await expect( imageDom ).toBeVisible();
		await expect( imageDom ).toHaveAttribute( 'src', /^https?:\/\// );
	} );

	test( 'image inserted via link should appear in the frontend published post content', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/image' } );
		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		await imageBlock
			.getByRole( 'button' )
			.filter( { hasText: 'Insert from URL' } )
			.click();

		// This form lacks distinguishing qualities other than the
		// class name, so we use page.locator() instead of page.getByRole()
		const form = page.locator(
			'form.block-editor-media-placeholder__url-input-form'
		);

		const imgUrl =
			'https://wp20.wordpress.net/wp-content/themes/twentyseventeen-wp20/images/wp20-logo-white.svg';

		await form.getByLabel( 'URL' ).fill( imgUrl );
		await form.getByRole( 'button', { name: 'Apply' } ).click();

		const imageInEditor = imageBlock.locator( 'role=img' );
		await expect( imageInEditor ).toBeVisible();
		await expect( imageInEditor ).toHaveAttribute( 'src', imgUrl );

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const figureDom = page.getByRole( 'figure' );
		await expect( figureDom ).toBeVisible();

		const imageDom = figureDom.locator( 'img' );
		await expect( imageDom ).toBeVisible();
		await expect( imageDom ).toHaveAttribute( 'src', imgUrl );
	} );

	test( 'Insert from URL prepends https when URL has no protocol', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/image' } );
		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		await imageBlock
			.getByRole( 'button' )
			.filter( { hasText: 'Insert from URL' } )
			.click();

		const form = page.locator(
			'form.block-editor-media-placeholder__url-input-form'
		);

		const imgUrlWithoutProtocol =
			'wp20.wordpress.net/wp-content/themes/twentyseventeen-wp20/images/wp20-logo-white.svg';
		const imgUrlWithHttps =
			'https://wp20.wordpress.net/wp-content/themes/twentyseventeen-wp20/images/wp20-logo-white.svg';

		await form.getByLabel( 'URL' ).fill( imgUrlWithoutProtocol );
		await form.getByRole( 'button', { name: 'Apply' } ).click();

		const imageInEditor = imageBlock.locator( 'role=img' );
		await expect( imageInEditor ).toBeVisible();
		await expect( imageInEditor ).toHaveAttribute( 'src', imgUrlWithHttps );

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const figureDom = page.getByRole( 'figure' );
		await expect( figureDom ).toBeVisible();

		const imageDom = figureDom.locator( 'img' );
		await expect( imageDom ).toBeVisible();
		await expect( imageDom ).toHaveAttribute( 'src', imgUrlWithHttps );
	} );

	test( 'adding a link should reflect configuration in published post content', async ( {
		editor,
		page,
		imageBlockUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/image' } );
		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		await imageBlockUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' )
		);

		// Wait for upload to complete (includes client-side media processing time).
		const image = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );
		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );
		// Also wait for the is-transient class to be removed.
		await expect( imageBlock ).not.toHaveClass( /is-transient/, {
			timeout: 30_000,
		} );

		await page.getByLabel( 'Block tools' ).getByLabel( 'Link' ).click();

		// This form lacks distinguishing qualities other than the
		// class name, so we use page.locator() instead of page.getByRole()
		const form = page.locator( '.block-editor-url-popover__link-editor' );

		const url = 'https://wordpress.org';

		await form.getByLabel( 'URL' ).fill( url );

		await form.getByRole( 'button', { name: 'Apply' } ).click();

		// Wait for the Publish button to be enabled (all background processing complete).
		await expect(
			page.getByRole( 'button', { name: 'Publish', exact: true } )
		).toBeEnabled( { timeout: 30_000 } );

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const figureDom = page.getByRole( 'figure' );
		await expect( figureDom ).toBeVisible();

		const linkDom = figureDom.locator( 'a' );
		await expect( linkDom ).toBeVisible();
		await expect( linkDom ).toHaveAttribute( 'href', url );
	} );

	test( 'appends https protocol to links added which are missing a protocol', async ( {
		editor,
		page,
		imageBlockUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/image' } );
		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		await imageBlockUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' )
		);

		// Wait for upload to complete (includes client-side media processing time).
		const image = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );
		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );

		await editor.clickBlockToolbarButton( 'Link' );

		const urlPopover = page.locator(
			'.block-editor-url-popover__link-editor'
		);
		const urlInput = urlPopover.getByRole( 'combobox', { name: 'URL' } );

		await urlInput.fill( 'example.com' );
		await urlPopover.getByRole( 'button', { name: 'Apply' } ).click();

		// Move to "Edit" and switch UI back to edit mode
		await page.keyboard.press( 'Tab' );
		await page.keyboard.press( 'Enter' );

		// Check the value of the URL input has had https:// prepended.
		await expect( urlInput ).toHaveValue( 'https://example.com' );
	} );

	test( 'should upload external image to media library only when the toolbar button is clicked', async ( {
		editor,
		page,
		requestUtils,
	} ) => {
		/*
		 * Track attachment creation requests so the test can prove that
		 * inserting an external URL does not sideload anything on its own.
		 */
		const mediaPostRequests = [];
		page.on( 'request', ( request ) => {
			if (
				request.method() === 'POST' &&
				request.url().includes( '/wp/v2/media' )
			) {
				mediaPostRequests.push( request.url() );
			}
		} );

		await editor.insertBlock( { name: 'core/image' } );
		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		await imageBlock
			.getByRole( 'button' )
			.filter( { hasText: 'Insert from URL' } )
			.click();

		const form = page.locator(
			'form.block-editor-media-placeholder__url-input-form'
		);
		const imgUrl = 'https://cldup.com/cXyG__fTLN.jpg';
		await form.getByLabel( 'URL' ).fill( imgUrl );
		await form.getByRole( 'button', { name: 'Apply' } ).click();

		// The image is inserted with its external URL, nothing is uploaded.
		const image = imageBlock.locator( 'role=img' );
		await expect( image ).toHaveAttribute( 'src', imgUrl );

		// The toolbar offers to upload the external image to the library.
		await editor.showBlockToolbar();
		const uploadButton = page.getByRole( 'button', {
			name: 'Upload to Media Library',
		} );
		await expect( uploadButton ).toBeVisible();

		// Inserting from URL must not have triggered any upload by itself.
		expect( mediaPostRequests ).toHaveLength( 0 );
		expect(
			await requestUtils.rest( { path: '/wp/v2/media' } )
		).toHaveLength( 0 );

		await uploadButton.click();

		// The server sideloads the URL and the block switches to the local
		// library copy of the image.
		await expect( image ).toHaveAttribute(
			'src',
			/\/wp-content\/uploads\//,
			{ timeout: 30_000 }
		);
		await expect(
			page
				.locator( '.components-snackbar__content' )
				.filter( { hasText: 'Image uploaded.' } )
		).toBeVisible();

		// The button goes away once the image is in the library.
		await editor.showBlockToolbar();
		await expect( uploadButton ).toBeHidden();

		// Exactly one attachment was created, by the button click.
		expect(
			await requestUtils.rest( { path: '/wp/v2/media' } )
		).toHaveLength( 1 );
	} );

	test( 'should upload through prepublish panel', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/image',
			attributes: {
				url: 'https://cldup.com/cXyG__fTLN.jpg',
			},
		} );

		await page
			.getByRole( 'button', { name: 'Publish', exact: true } )
			.click();
		await page
			.getByRole( 'button', { name: 'Upload', exact: true } )
			.click();

		await expect(
			page.locator( '.editor-post-publish-panel .components-spinner' )
		).toHaveCount( 0 );
		await expect(
			editor.canvas
				.locator( 'role=document[name="Block: Image"i]' )
				.locator( 'img[src^="http"]' )
		).toHaveAttribute(
			'src',
			expect.stringMatching( /\/wp-content\/uploads\// )
		);
	} );

	test( 'uploads data url through blobs from raw handling', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		const blobUrl = await page.evaluate( async () => {
			const canvas = document.createElement( 'canvas' );
			canvas.width = 20;
			canvas.height = 20;

			const ctx = canvas.getContext( '2d' );
			ctx.fillStyle = 'red';
			ctx.fillRect( 0, 0, 20, 20 );

			return canvas.toDataURL( 'image/png' );
		} );

		pageUtils.setClipboardData( { html: `<img src="${ blobUrl }">` } );

		await pageUtils.pressKeys( 'primary+v' );

		await expect(
			editor.canvas
				.locator( 'role=document[name="Block: Image"i]' )
				.locator( 'img[src^="http"]' )
		).toHaveAttribute(
			'src',
			expect.stringMatching( /\/wp-content\/uploads\// )
		);
	} );

	test( 'should have keyboard navigable link UI popover', async ( {
		editor,
		page,
		pageUtils,
		imageBlockUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/image' } );
		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		await imageBlockUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' )
		);

		// Wait for upload to complete (includes client-side media processing time).
		const image = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );
		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );

		await page.getByLabel( 'Block tools' ).getByLabel( 'Link' ).click();

		const uriInput = page.getByRole( 'combobox', {
			name: 'URL',
		} );

		await expect( uriInput ).toBeFocused();

		// Enter a link.
		await uriInput.fill( 'https://example.com' );
		await page.keyboard.press( 'Enter' );
		await expect(
			page.getByRole( 'link', {
				name: 'example.com',
			} )
		).toBeFocused();

		// Edit a link.
		await pageUtils.pressKeys( 'Tab' );
		await page.keyboard.press( 'Enter' );
		await expect( uriInput ).toBeFocused();
		await uriInput.fill( 'https://example.com/updated/' );
		await page.keyboard.press( 'Enter' );
		await expect(
			page.getByRole( 'link', {
				name: 'example.com/updated/',
			} )
		).toBeFocused();

		// Remove a link.
		await pageUtils.pressKeys( 'Tab', { times: 2 } );
		await expect(
			page.getByRole( 'button', { name: 'Remove link' } )
		).toBeFocused();
		await page.keyboard.press( 'Enter' );
		await expect( uriInput ).toBeFocused();
		await expect( uriInput ).toBeEmpty();

		// Select "Link to image file".
		await pageUtils.pressKeys( 'Tab', { times: 3 } );
		await expect(
			page.getByRole( 'menuitem', { name: 'Link to image file' } )
		).toBeFocused();
		await page.keyboard.press( 'Enter' );
		await expect(
			page.getByRole( 'link', {
				name: 'Link to image file',
			} )
		).toBeFocused();

		// Select "Link to attachment page".
		await pageUtils.pressKeys( 'Tab' );
		await page.keyboard.press( 'Enter' );
		await pageUtils.pressKeys( 'Tab', { times: 4 } );
		await expect(
			page.getByRole( 'menuitem', { name: 'Link to attachment page' } )
		).toBeFocused();
		await page.keyboard.press( 'Enter' );
		await expect(
			page.getByRole( 'link', {
				name: 'Link to attachment page',
			} )
		).toBeFocused();

		// Select "Enlarge on click", then remove it.
		await pageUtils.pressKeys( 'Tab' );
		await page.keyboard.press( 'Enter' );
		await pageUtils.pressKeys( 'Tab', { times: 5 } );
		await expect(
			page.getByRole( 'menuitem', { name: 'Enlarge on click' } )
		).toBeFocused();
		await page.keyboard.press( 'Enter' );
		await expect(
			page.getByRole( 'button', {
				name: 'Disable enlarge on click',
			} )
		).toBeFocused();
		await page.keyboard.press( 'Enter' );
		await expect( uriInput ).toBeFocused();
		await expect( uriInput ).toBeEmpty();
	} );

	test( 'should give the image its context menu while selected @webkit @firefox', async ( {
		editor,
		page,
		requestUtils,
	} ) => {
		const media = await requestUtils.uploadMedia(
			'./assets/1024x768_e2e_test_image.png'
		);
		await editor.insertBlock( {
			name: 'core/image',
			attributes: { id: media.id, url: media.source_url },
		} );

		// The inserted block is selected, so its resize box is rendered over
		// the image once the image has its size.
		const image = editor.canvas.locator( '.wp-block-image img' );
		await expect(
			editor.canvas.locator( '.components-resizable-box__handle-bottom' )
		).toBeVisible();

		// The browser offers the image menu (copy image, open in new tab)
		// when the image is the target of the right click.
		const target = image.evaluate(
			( element ) =>
				new Promise( ( resolve ) => {
					element.ownerDocument.addEventListener(
						'contextmenu',
						( event ) => {
							event.preventDefault();
							resolve( event.target === element );
						},
						{ once: true }
					);
				} )
		);
		// At the image's position, so the click goes to whatever is on top.
		const box = await image.boundingBox();
		await page.mouse.click( box.x + box.width / 2, box.y + box.height / 2, {
			button: 'right',
		} );
		expect( await target ).toBe( true );
	} );
} );

test.describe( 'Image - server-side uploads', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activatePlugin(
			'gutenberg-test-plugin-disable-client-side-media-processing'
		);
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deactivatePlugin(
			'gutenberg-test-plugin-disable-client-side-media-processing'
		);
	} );

	test( 'keeps the image when a replacement upload fails, and Reset still removes it', async ( {
		editor,
		page,
		requestUtils,
		imageBlockUtils,
	} ) => {
		const media = await requestUtils.uploadMedia(
			'./assets/10x10_e2e_test_image_z9T8jK.png'
		);
		await editor.insertBlock( {
			name: 'core/image',
			attributes: {
				id: media.id,
				url: media.source_url,
				alt: 'Original image',
				caption: 'Original caption',
			},
		} );
		const image = editor.canvas
			.getByRole( 'document', { name: 'Block: Image' } )
			.getByRole( 'img', { name: 'Original image' } );
		await expect( image ).toHaveAttribute( 'src', media.source_url );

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
		await imageBlockUtils.upload(
			page.getByRole( 'menu' ).getByTestId( 'form-file-upload-input' )
		);
		await expect(
			page
				.getByTestId( 'snackbar' )
				.filter( { hasText: 'Simulated upload failure.' } )
		).toBeVisible();

		// The failed upload leaves the current image and its details.
		await expect( image ).toHaveAttribute( 'src', media.source_url );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/image',
				attributes: {
					id: media.id,
					url: media.source_url,
					alt: 'Original image',
					caption: 'Original caption',
				},
			},
		] );

		// Reset still removes the image.
		await editor.clickBlockToolbarButton( 'Replace' );
		await page.getByRole( 'menuitem', { name: 'Reset' } ).click();
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/image',
				attributes: {
					id: undefined,
					url: undefined,
					alt: undefined,
					caption: undefined,
				},
			},
		] );
	} );
} );

test.describe( 'Image - lightbox', () => {
	let uploadedMedia;

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
		uploadedMedia = await requestUtils.uploadMedia(
			'./assets/10x10_e2e_test_image_z9T8jK.png'
		);
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
	} );

	test.describe( 'should respect theme.json settings and block overrides', () => {
		test.describe( 'Theme.json settings - allow editing FALSE, enabled FALSE', () => {
			test.beforeAll( async ( { requestUtils } ) => {
				await requestUtils.activatePlugin(
					'lightbox-allow-editing-false-enabled-false'
				);
			} );

			test.afterAll( async ( { requestUtils } ) => {
				await requestUtils.deactivatePlugin(
					'lightbox-allow-editing-false-enabled-false'
				);
			} );

			test( 'Block settings - link DISABLED, lightbox UNDEFINED - should hide UI when block override is undefined', async ( {
				editor,
				page,
			} ) => {
				await editor.setContent( `<!-- wp:image {"id":${ uploadedMedia.id },"sizeSlug":"full","linkDestination":"none"} -->
				<figure class="wp-block-image size-full"><img src="${ uploadedMedia.source_url }" alt="" class="wp-image-${ uploadedMedia.id }"/></figure>
				<!-- /wp:image --> ` );

				const imageBlock = editor.canvas.locator(
					'role=document[name="Block: Image"i]'
				);

				await imageBlock.click();
				await page
					.getByLabel( 'Block tools' )
					.getByLabel( 'Link' )
					.click();

				await expect(
					page.getByRole( 'menuitem', {
						name: 'Enlarge on click',
					} )
				).toBeHidden();
			} );

			test( 'Block settings - link DISABLED, lightbox ENABLED - should show UI while block override is active, but hide UI if override is removed', async ( {
				editor,
				page,
			} ) => {
				await editor.setContent( `<!-- wp:image {"id":${ uploadedMedia.id },"sizeSlug":"full","linkDestination":"none","lightbox":{"enabled":true}} -->
				<figure class="wp-block-image size-full"><img src="${ uploadedMedia.source_url }" alt="" class="wp-image-${ uploadedMedia.id }"/></figure>
				<!-- /wp:image --> ` );

				const imageBlock = editor.canvas.locator(
					'role=document[name="Block: Image"i]'
				);

				await imageBlock.click();
				await page
					.getByLabel( 'Block tools' )
					.getByLabel( 'Link' )
					.click();

				await page
					.getByRole( 'button', {
						name: 'Disable enlarge on click',
					} )
					.click();

				await expect(
					page.getByRole( 'menuitem', {
						name: 'Enlarge on click',
					} )
				).toBeHidden();
			} );
		} );
	} );

	test.describe( 'should render as expected on front end', () => {
		test( "Overlay image should not inherit content image's margins", async ( {
			editor,
			page,
		} ) => {
			await editor.setContent( `<!-- wp:image {"id":${ uploadedMedia.id },"sizeSlug":"full","linkDestination":"none",
			"lightbox":{"enabled":true},"style":{"spacing":{"margin":{"top":"var:preset|spacing|40","bottom":"var:preset|spacing|40","left":"var:preset|spacing|40","right":"var:preset|spacing|40"}}}} -->
			<figure class="wp-block-image size-full" style="margin-top:var(--wp--preset--spacing--40);margin-right:var(--wp--preset--spacing--40);margin-bottom:var(--wp--preset--spacing--40);margin-left:var(--wp--preset--spacing--40)">
			<img src="${ uploadedMedia.source_url }" alt="" class="wp-image-${ uploadedMedia.id }"/></figure>
			<!-- /wp:image --> ` );

			const postId = await editor.publishPost();
			await page.goto( `/?p=${ postId }` );

			const lightboxImage = page.locator( '.wp-lightbox-container img' );
			await expect( lightboxImage ).toBeVisible();
			await lightboxImage.click();

			const figure = page
				.locator( '.wp-lightbox-overlay .wp-block-image' )
				.first();
			await expect( figure ).toBeVisible();
			const margin = await figure.evaluate( ( element ) => {
				return window
					.getComputedStyle( element )
					.getPropertyValue( 'margin' );
			} );
			expect( margin ).toBe( '0px' );
		} );

		// Regression test for https://github.com/WordPress/gutenberg/issues/82283.
		test.describe( 'when a plugin wraps the image', () => {
			let largeMedia;

			test.beforeAll( async ( { requestUtils } ) => {
				largeMedia = await requestUtils.uploadMedia(
					'./assets/1024x768_e2e_test_image_size.jpeg'
				);
				await requestUtils.activatePlugin(
					'gutenberg-test-image-picture-wrapper'
				);
			} );

			test.afterAll( async ( { requestUtils } ) => {
				await requestUtils.deactivatePlugin(
					'gutenberg-test-image-picture-wrapper'
				);
			} );

			test( 'Trigger button should still be placed inside the figure', async ( {
				editor,
				page,
			} ) => {
				await editor.setContent( `<!-- wp:image {"id":${ largeMedia.id },"sizeSlug":"full","linkDestination":"none","lightbox":{"enabled":true}} -->
				<figure class="wp-block-image size-full"><img src="${ largeMedia.source_url }" alt="" class="wp-image-${ largeMedia.id }"/><figcaption class="wp-element-caption">A caption.</figcaption></figure>
				<!-- /wp:image -->` );

				const postId = await editor.publishPost();
				await page.setViewportSize( { width: 500, height: 800 } );
				await page.goto( `/?p=${ postId }` );

				const image = page.locator( '.wp-lightbox-container img' );
				await expect( image ).toBeVisible();
				// The button is only positioned once the image has loaded.
				await expect
					.poll( () =>
						page.evaluate(
							() =>
								document.querySelector(
									'button.lightbox-trigger'
								).style.top
						)
					)
					.not.toBe( '' );

				const figureBox = await page
					.locator( '.wp-lightbox-container' )
					.boundingBox();
				const buttonBox = await page
					.locator( 'button.lightbox-trigger' )
					.boundingBox();

				expect( buttonBox.y ).toBeGreaterThanOrEqual( figureBox.y );
				expect( buttonBox.x + buttonBox.width ).toBeLessThanOrEqual(
					figureBox.x + figureBox.width
				);

				// A mispositioned button pushes the page sideways.
				const { scrollWidth, clientWidth } = await page.evaluate(
					() => ( {
						scrollWidth: document.documentElement.scrollWidth,
						clientWidth: document.documentElement.clientWidth,
					} )
				);
				expect( scrollWidth ).toBe( clientWidth );
			} );
		} );

		test( 'should keep the overlay intact when reopened before the close cleanup runs', async ( {
			editor,
			page,
		} ) => {
			await editor.setContent( `<!-- wp:image {"id":${ uploadedMedia.id },"sizeSlug":"full","linkDestination":"none","lightbox":{"enabled":true}} -->
			<figure class="wp-block-image size-full"><img src="${ uploadedMedia.source_url }" alt="" class="wp-image-${ uploadedMedia.id }"/></figure>
			<!-- /wp:image --> ` );

			const postId = await editor.publishPost();

			await page.goto( `/?p=${ postId }` );

			const enlargeButton = page.getByRole( 'button', {
				name: 'Enlarge',
				exact: true,
			} );
			const overlay = page.locator( '.wp-lightbox-overlay' );
			const dialog = page.getByRole( 'dialog', {
				name: 'Enlarged image',
			} );
			const enlargedImage = overlay.locator(
				'img[data-wp-bind--src="state.enlargedSrc"]'
			);

			await enlargeButton.click();
			await expect( overlay ).toHaveClass( /active/ );

			// Controls the timer that cleans up after the close animation.
			await page.clock.install();
			await page.clock.pauseAt( Date.now() );

			await overlay.getByRole( 'button', { name: 'Close' } ).click();
			await expect( overlay ).not.toHaveClass( /active/ );

			// Reopens before the close cleanup timer fires. The click is
			// dispatched directly because the closing overlay still covers the
			// trigger button.
			await enlargeButton.dispatchEvent( 'click' );
			await expect( overlay ).toHaveClass( /active/ );

			// Lets the pending close cleanup run.
			await page.clock.runFor( 1000 );

			await expect( overlay ).toHaveClass( /active/ );
			await expect( dialog ).toBeVisible();
			await expect( enlargedImage ).toHaveAttribute(
				'src',
				uploadedMedia.source_url
			);

			// Closing again restores focus to the trigger button.
			await page.keyboard.press( 'Escape' );
			await page.clock.runFor( 1000 );
			await expect( overlay ).not.toHaveClass( /active/ );
			await expect( enlargeButton ).toBeFocused();
		} );

		// Regression test for https://github.com/WordPress/gutenberg/issues/87229.
		test( 'should keep the focus out of the page and close with Escape wherever the focus is', async ( {
			editor,
			page,
		} ) => {
			await editor.setContent( `<!-- wp:image {"id":${ uploadedMedia.id },"sizeSlug":"full","linkDestination":"none","lightbox":{"enabled":true}} -->
			<figure class="wp-block-image size-full"><img src="${ uploadedMedia.source_url }" alt="" class="wp-image-${ uploadedMedia.id }"/></figure>
			<!-- /wp:image -->
			<!-- wp:image {"id":${ uploadedMedia.id },"sizeSlug":"full","linkDestination":"none","lightbox":{"enabled":true}} -->
			<figure class="wp-block-image size-full"><img src="${ uploadedMedia.source_url }" alt="" class="wp-image-${ uploadedMedia.id }"/></figure>
			<!-- /wp:image --> ` );

			const postId = await editor.publishPost();
			await page.goto( `/?p=${ postId }` );

			const enlargeButton = page
				.getByRole( 'button', { name: 'Enlarge', exact: true } )
				.first();
			const overlay = page.locator( '.wp-lightbox-overlay' );

			await enlargeButton.focus();
			await page.keyboard.press( 'Enter' );
			await expect( overlay ).toHaveClass( /active/ );

			// The focus can move to the browser UI (the document body here), but
			// never to an element on the page behind the overlay.
			const isFocusOutOfPage = () =>
				overlay.evaluate(
					( element ) =>
						element.contains( document.activeElement ) ||
						document.activeElement === document.body
				);
			for ( const key of [ 'Shift+Tab', 'Tab', 'Tab', 'Tab', 'Tab' ] ) {
				await page.keyboard.press( key );
				expect( await isFocusOutOfPage() ).toBe( true );
			}

			// Escape closes the lightbox even when the focus is not in it.
			await page.evaluate( () => document.activeElement.blur() );
			await page.keyboard.press( 'Escape' );
			await expect( overlay ).not.toHaveClass( /active/ );
			await expect( overlay ).toHaveJSProperty( 'open', false );
			await expect( enlargeButton ).toBeFocused();
		} );

		test.describe( 'Rotating the device', () => {
			// The room for a caption depends on the theme's line height. In
			// Twenty Twenty-One it's taller than the landscape padding.
			test.beforeAll( async ( { requestUtils } ) => {
				await requestUtils.activateTheme( 'emptytheme' );
			} );

			test.afterAll( async ( { requestUtils } ) => {
				await requestUtils.activateTheme( 'twentytwentyone' );
			} );

			test( 'should use more of the viewport height after rotating to landscape', async ( {
				editor,
				page,
				requestUtils,
			} ) => {
				// The 10x10 image the rest of this suite uses is smaller than any
				// viewport, so it would never exercise the sizing calculation.
				const largeMedia = await requestUtils.uploadMedia(
					'./assets/3200x2400_e2e_test_image_responsive_lightbox.jpeg'
				);

				await editor.setContent( `<!-- wp:image {"id":${ largeMedia.id },"sizeSlug":"full","linkDestination":"none","lightbox":{"enabled":true}} -->
			<figure class="wp-block-image size-full"><img src="${ largeMedia.source_url }" alt="" class="wp-image-${ largeMedia.id }"/></figure>
			<!-- /wp:image --> ` );

				const postId = await editor.publishPost();

				// Playwright can only resize the viewport, so rotate the emulated
				// phone through the DevTools protocol. Besides the new size, this
				// updates `screen.orientation` and fires `orientationchange`, as a
				// real device does.
				const cdpSession = await page.context().newCDPSession( page );
				const setOrientation = ( width, height, type, angle ) =>
					cdpSession.send( 'Emulation.setDeviceMetricsOverride', {
						width,
						height,
						deviceScaleFactor: 0,
						mobile: true,
						screenWidth: width,
						screenHeight: height,
						screenOrientation: { type, angle },
					} );

				await page.goto( `/?p=${ postId }` );
				await setOrientation( 390, 844, 'portraitPrimary', 0 );

				const lightboxImage = page.locator(
					'.wp-lightbox-container img'
				);
				await expect( lightboxImage ).toBeVisible();
				await lightboxImage.click();

				// The overlay renders two containers, a placeholder and the
				// enlarged image, both sized from the same custom properties.
				const container = page
					.locator( '.lightbox-image-container' )
					.first();
				await expect( container ).toBeVisible();
				// The portrait image spans the viewport once the zoom has settled.
				await expect
					.poll(
						async () => ( await container.boundingBox() )?.width
					)
					.toBe( 390 );

				await page.evaluate( () => {
					window.screen.orientation.addEventListener(
						'change',
						() => {
							window.orientationAfterRotation =
								window.screen.orientation.type;
						},
						{ once: true }
					);
				} );
				await setOrientation( 844, 390, 'landscapePrimary', 90 );
				await expect
					.poll( () =>
						page.evaluate( () => window.orientationAfterRotation )
					)
					.toBe( 'landscape-primary' );

				// Landscape reserves less vertical space than the 160px reserved in
				// portrait.
				await expect
					.poll(
						async () => ( await container.boundingBox() )?.height
					)
					.toBeGreaterThan( 390 - 160 );
				const rotatedBox = await container.boundingBox();

				// Rotating gives the same size as opening the image in landscape.
				await page.reload();
				await lightboxImage.click();
				await expect( container ).toBeVisible();
				await expect
					.poll( async () => {
						const box = await container.boundingBox();
						return [ box?.width, box?.height ];
					} )
					.toEqual( [ rotatedBox.width, rotatedBox.height ] );
			} );
		} );

		test.describe( 'Overlay not a direct child of body', () => {
			test.beforeAll( async ( { requestUtils } ) => {
				await requestUtils.activatePlugin(
					'gutenberg-test-lightbox-overlay-wrapper'
				);
			} );

			test.afterAll( async ( { requestUtils } ) => {
				await requestUtils.deactivatePlugin(
					'gutenberg-test-lightbox-overlay-wrapper'
				);
			} );

			test( 'should open as a modal and leave the inert state of the page untouched', async ( {
				editor,
				page,
			} ) => {
				await editor.setContent( `<!-- wp:image {"id":${ uploadedMedia.id },"sizeSlug":"full","linkDestination":"none","lightbox":{"enabled":true}} -->
				<figure class="wp-block-image size-full"><img src="${ uploadedMedia.source_url }" alt="" class="wp-image-${ uploadedMedia.id }"/></figure>
				<!-- /wp:image --> ` );

				const postId = await editor.publishPost();
				await page.goto( `/?p=${ postId }` );

				const overlay = page.locator(
					'#site-wrap > .wp-lightbox-overlay'
				);
				await expect( overlay ).toBeAttached();

				// A direct child of <body> the theme made inert must stay inert
				// after closing.
				await page.evaluate( () => {
					const themeInert = document.createElement( 'div' );
					themeInert.id = 'theme-inert';
					themeInert.inert = true;
					document.body.prepend( themeInert );
				} );

				await page.locator( '.wp-lightbox-container img' ).click();
				await expect( overlay ).toHaveClass( /active/ );
				// The dialog is modal, so the browser makes the rest of the page
				// inert, even though the overlay is inside a wrapper.
				await expect( overlay ).toHaveJSProperty( 'open', true );
				expect(
					await overlay.evaluate( ( element ) =>
						element.matches( ':modal' )
					)
				).toBe( true );
				await expect(
					page.locator( '#site-wrap' )
				).not.toHaveAttribute( 'inert' );

				await overlay.getByRole( 'button', { name: 'Close' } ).click();
				await expect( overlay ).not.toHaveClass( /active/ );
				await expect( overlay ).toHaveJSProperty( 'open', false );
				await expect( page.locator( '#theme-inert' ) ).toHaveAttribute(
					'inert'
				);
			} );
		} );
	} );
} );

// Added to prevent regressions of https://github.com/WordPress/gutenberg/pull/57040.
test.describe( 'Image - Site editor', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.visitSiteEditor( {
			postId: 'emptytheme//index',
			postType: 'wp_template',
			canvas: 'edit',
		} );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'can be inserted via image upload', async ( {
		editor,
		imageBlockUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/image' } );

		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		await imageBlockUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' )
		);

		const image = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );
		await expect( image ).toBeVisible();

		// Wait for upload to complete (includes client-side media processing time).
		// With client-side processing, the filename may be changed by the server.
		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );

		// Check that content has a valid image block with an ID.
		const regex = new RegExp(
			`<!-- wp:image {"id":(\\d+),"sizeSlug":"full","linkDestination":"none"} -->
<figure class="wp-block-image size-full"><img src="[^"]+" alt="" class="wp-image-\\1"/></figure>
<!-- \\/wp:image -->`
		);
		expect( await editor.getEditedPostContent() ).toMatch( regex );
	} );
} );

// Regression test for https://github.com/WordPress/gutenberg/pull/70575.
test.describe( 'Image - dimensions forced by global styles', () => {
	let uploadedMedia;

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
		uploadedMedia = await requestUtils.uploadMedia(
			'./assets/200x150_e2e_test_image_opaque.png'
		);

		// Mimic a theme that forces a fixed height on image blocks. User
		// global styles load after the block's own stylesheet, so this rule
		// wins the equal-specificity cascade against the block's `height: auto`
		// unless the block sets an inline `height: auto` (which always wins).
		const stylesPostId =
			await requestUtils.getCurrentThemeGlobalStylesPostId();
		await requestUtils.rest( {
			method: 'POST',
			path: `/wp/v2/global-styles/${ stylesPostId }`,
			data: {
				id: stylesPostId,
				styles: {
					css: '.wp-block-image img { height: 100px; }',
				},
			},
		} );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.resetThemeGlobalStyles();
		await requestUtils.deleteAllMedia();
		await requestUtils.deleteAllPosts();
	} );

	test( 'preserves the aspect ratio when only the width is set', async ( {
		admin,
		editor,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/image',
			attributes: {
				id: uploadedMedia.id,
				url: uploadedMedia.source_url,
				sizeSlug: 'full',
				width: '200px',
			},
		} );

		const image = editor.canvas.locator(
			'role=document[name="Block: Image"i] >> role=img'
		);
		await expect( image ).toBeVisible();
		await image.evaluate( ( img ) => img.decode() );

		const box = await image.boundingBox();
		// The 200x150 image displayed at 200px wide keeps its 4:3 aspect
		// ratio (150px tall) instead of being squished to the 100px height
		// forced by global styles.
		expect( box.width / box.height ).toBeCloseTo( 4 / 3, 1 );
	} );

	test( 'preserves the aspect ratio for images in a grid gallery', async ( {
		admin,
		editor,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/gallery',
			attributes: {
				layout: { type: 'grid' },
			},
			innerBlocks: [
				{
					name: 'core/image',
					attributes: {
						id: uploadedMedia.id,
						url: uploadedMedia.source_url,
						sizeSlug: 'full',
					},
				},
			],
		} );

		// The grid variation relabels the block to "Gallery Grid", so select
		// by data-type rather than by the block's accessible name.
		const image = editor.canvas.locator(
			'[data-type="core/gallery"] [data-type="core/image"] img'
		);
		await expect( image ).toBeVisible();

		// Grid galleries do not crop images, so the image keeps its baseline
		// `height: auto` and is not squished by the global styles. Poll so the
		// assertion waits for the image to load and the layout to settle.
		await expect
			.poll( async () => {
				const box = await image.boundingBox();
				return box ? box.width / box.height : 0;
			} )
			.toBeCloseTo( 4 / 3, 1 );
	} );
} );

class ImageBlockUtils {
	constructor( { page } ) {
		/** @type {Page} */
		this.page = page;
		this.basePath = './assets';

		this.TEST_IMAGE_FILE_PATH = './assets/10x10_e2e_test_image_z9T8jK.png';
	}

	async upload( inputElement, customFile = null ) {
		const tmpDirectory = await fs.mkdtemp(
			path.join( os.tmpdir(), 'gutenberg-test-image-' )
		);
		const fileName = randomUUID();
		const tmpFileName = path.join( tmpDirectory, fileName + '.png' );
		const filePath = customFile
			? this.basePath + '/' + customFile
			: this.TEST_IMAGE_FILE_PATH;
		await fs.copyFile( filePath, tmpFileName );

		await inputElement.setInputFiles( tmpFileName );

		return fileName;
	}

	async getImageBuffer( url ) {
		const response = await this.page.request.get( url );
		return await response.body();
	}

	async getHexString( element ) {
		return element.evaluate( ( node ) => {
			const canvas = document.createElement( 'canvas' );
			canvas.width = node.width;
			canvas.height = node.height;

			const context = canvas.getContext( '2d' );
			context.drawImage( node, 0, 0 );
			const imageData = context.getImageData(
				0,
				0,
				canvas.width,
				canvas.height
			);
			const pixels = imageData.data;

			let hexString = '';
			for ( let i = 0; i < pixels.length; i += 4 ) {
				if ( i !== 0 && i % ( canvas.width * 4 ) === 0 ) {
					hexString += '\n';
				}

				const r = pixels[ i ].toString( 16 ).padStart( 2, '0' );
				const g = pixels[ i + 1 ].toString( 16 ).padStart( 2, '0' );
				const b = pixels[ i + 2 ].toString( 16 ).padStart( 2, '0' );
				const a = pixels[ i + 3 ].toString( 16 ).padStart( 2, '0' );
				hexString += '#' + r + g + b + a;
			}
			return hexString;
		} );
	}
}
