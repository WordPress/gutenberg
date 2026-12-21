/**
 * The upload operation API, exercised from outside the package: a test
 * plugin registers a step through `wp.uploadMedia.registerUploadOperation()`
 * that generates a CSS-gradient LQIP before the image is uploaded and sends
 * it along with the upload. Nothing here reaches into the queue; the
 * assertions are what the server received.
 */
const path = require( 'path' );
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	skipIfClientSideMediaInactive,
} = require( './client-side-media-utils' );

const ASSETS_DIR = path.join( __dirname, '..', '..', '..', 'assets' );

const OPAQUE_FIXTURE = '200x150_e2e_test_image_opaque.png';
const TRANSPARENT_FIXTURE = '200x150_e2e_test_image_transparent.png';
// Cherry blossom photograph (300x199 JPEG, from
// aj-McsNra2VRQQ-unsplash.jpg). Its box-averaged samples encode to
// --lqip:-92437 with dominant colour #d2bbc4; -92437 is also the value
// the Leanrada generator produces for this image.
const CHERRY_BLOSSOM_FIXTURE = '300x199_e2e_test_image_cherry_blossom.jpg';

test.describe( 'Upload operations: LQIP plugin', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activatePlugin(
			'gutenberg-test-plugin-upload-operation-lqip'
		);
		await requestUtils.deleteAllMedia();
	} );

	test.beforeEach( async ( { admin, page } ) => {
		await admin.createNewPost();
		await skipIfClientSideMediaInactive( page, test );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deactivatePlugin(
			'gutenberg-test-plugin-upload-operation-lqip'
		);
	} );

	test( 'registers its step through the public API', async ( { page } ) => {
		const operation = await page.evaluate( () => {
			const registered = window.wp.uploadMedia.getUploadOperation(
				'gutenberg-test/generate-lqip'
			);
			return (
				registered && {
					name: registered.name,
					label: registered.label,
				}
			);
		} );

		expect( operation ).toEqual( {
			name: 'gutenberg-test/generate-lqip',
			label: 'Generating placeholder',
		} );
	} );

	async function uploadImageAndGetMedia(
		{ editor, page, requestUtils },
		fixture
	) {
		await expect(
			editor.canvas.getByRole( 'document', { name: 'Add default block' } )
		).toBeVisible();

		await editor.insertBlock( { name: 'core/image' } );
		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		await imageBlock
			.locator( 'data-testid=form-file-upload-input' )
			.setInputFiles( path.join( ASSETS_DIR, fixture ) );

		// Drain the queue: the plugin's step, the upload and the sub-sizes.
		await page.waitForFunction(
			() =>
				window.wp.data.select( 'core/upload-media' ).getItems()
					.length === 0,
			undefined,
			{ timeout: 60_000 }
		);

		const attachmentId = await page.evaluate(
			() =>
				window.wp.data
					.select( 'core/block-editor' )
					.getBlocks()
					.find( ( block ) => block.name === 'core/image' )
					?.attributes.id
		);
		expect( attachmentId ).toBeDefined();

		// The placeholder travelled as a field of the create request and
		// the plugin's PHP side kept it, so it comes back on the attachment.
		return requestUtils.rest( {
			method: 'GET',
			path: `/wp/v2/media/${ attachmentId }`,
		} );
	}

	test( 'sends the placeholder it generated along with the upload', async ( {
		editor,
		page,
		requestUtils,
	} ) => {
		const media = await uploadImageAndGetMedia(
			{ editor, page, requestUtils },
			OPAQUE_FIXTURE
		);

		// Browser sampling is not guaranteed identical to the PHP
		// sampling, so only the range is asserted, not an exact value.
		expect( Number.isInteger( media.lqip ) ).toBe( true );
		expect( media.lqip ).toBeGreaterThanOrEqual( -524288 );
		expect( media.lqip ).toBeLessThanOrEqual( 524287 );

		// The dominant colour worked out on the way to the placeholder
		// travels with it, as the Performance plugin stores both.
		expect( media.dominant_color ).toMatch( /^#[0-9a-f]{6}$/ );
	} );

	test( 'encodes the cherry blossom fixture to the reference values', async ( {
		editor,
		page,
		requestUtils,
	} ) => {
		const media = await uploadImageAndGetMedia(
			{ editor, page, requestUtils },
			CHERRY_BLOSSOM_FIXTURE
		);

		// Exact values for this fixture: box-averaged samples through
		// the encoder, matching the Leanrada generator's output for
		// the same image in Chromium.
		expect( media.lqip ).toBe( -92437 );
		expect( media.dominant_color ).toBe( '#d2bbc4' );
	} );

	test( 'renders the placeholder on the published post', async ( {
		editor,
		page,
		requestUtils,
	} ) => {
		const media = await uploadImageAndGetMedia(
			{ editor, page, requestUtils },
			OPAQUE_FIXTURE
		);
		expect( Number.isInteger( media.lqip ) ).toBe( true );

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const figure = page.getByRole( 'figure' ).first();
		await expect( figure ).toBeVisible();
		const image = figure.locator( 'img' );
		await expect( image ).toHaveAttribute(
			'style',
			new RegExp( `--lqip:${ media.lqip }` )
		);
		await expect( image ).toHaveAttribute(
			'style',
			new RegExp( `--dominant-color:${ media.dominant_color }` )
		);

		// The stylesheet decodes the custom properties into the
		// gradient backgrounds behind the image.
		await expect
			.poll( () =>
				page.evaluate( () => {
					const el = document.querySelector(
						'.wp-block-image img, figure img'
					);
					return el
						? window.getComputedStyle( el ).backgroundImage
						: '';
				} )
			)
			.toContain( 'radial-gradient' );
	} );

	test( 'generates no placeholder for a transparent image', async ( {
		editor,
		page,
		requestUtils,
	} ) => {
		const media = await uploadImageAndGetMedia(
			{ editor, page, requestUtils },
			TRANSPARENT_FIXTURE
		);

		expect( media.lqip ).toBeNull();

		// The dominant colour is still sent for a transparent image,
		// matching what the Performance plugin stores.
		expect( media.dominant_color ).toMatch( /^#[0-9a-f]{6}$/ );
	} );
} );
