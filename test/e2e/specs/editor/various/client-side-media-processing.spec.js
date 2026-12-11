const path = require( 'path' );
const fs = require( 'fs/promises' );
const os = require( 'os' );
const { randomUUID } = require( 'crypto' );
const { createRequire } = require( 'node:module' );
const { pathToFileURL } = require( 'node:url' );
/**
 * Resolves the `wasm-vips` entry point from the `@wordpress/vips` package,
 * which declares it as a direct dependency. This works whether or not
 * `wasm-vips` hoists to the repository root `node_modules` (it does not in a
 * clean CI install), so the dynamic import below resolves reliably.
 *
 * @type {string}
 */
const wasmVipsEntry = pathToFileURL(
	createRequire( require.resolve( '@wordpress/vips/package.json' ) ).resolve(
		'wasm-vips'
	)
).href;
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	skipIfClientSideMediaInactive,
} = require( './client-side-media-utils' );

/**
 * Lazily instantiated wasm-vips runtime (~10MB), shared by every probe in
 * this file so a test that probes several images only pays for it once.
 *
 * @type {Promise<Object>|undefined}
 */
let vipsRuntime;

/**
 * Probes a remote JPEG for an embedded UltraHDR gain map.
 *
 * The returned `pixelAt( fx, fy )` samples the decoded base image at a
 * point given as fractions of its width and height, so images of
 * different dimensions can be compared at corresponding positions.
 *
 * @param {string} url Image URL to fetch.
 * @return {Promise<{ width: number, height: number, hasGainmap: boolean, pixelAt: (fx: number, fy: number) => number[] }>} Probe result.
 */
async function probeUltraHdrUrl( url ) {
	if ( ! vipsRuntime ) {
		vipsRuntime = import( wasmVipsEntry ).then( ( { default: Vips } ) =>
			Vips( {} )
		);
	}
	const vips = await vipsRuntime;
	const response = await fetch( url );
	if ( ! response.ok ) {
		throw new Error( `Failed to fetch ${ url }: ${ response.status }` );
	}
	const bytes = new Uint8Array( await response.arrayBuffer() );
	const image = vips.Image.uhdrloadBuffer( bytes );
	const width = image.width;
	const height = image.pageHeight;
	return {
		width,
		height,
		hasGainmap: !! image.gainmap,
		pixelAt: ( fx, fy ) =>
			image.getpoint(
				Math.round( fx * ( width - 1 ) ),
				Math.round( fy * ( height - 1 ) )
			),
	};
}

/**
 * Sample points as fractions of an image's width and height: the four
 * corners, inset to stay clear of edge resampling, and the centre. The
 * UltraHDR fixture has a different colour in each corner, so a sample
 * that lands in the wrong corner is unmistakable.
 *
 * @type {Array<[number, number]>}
 */
const SAMPLE_POINTS = [
	[ 0.1, 0.1 ],
	[ 0.9, 0.1 ],
	[ 0.1, 0.9 ],
	[ 0.9, 0.9 ],
	[ 0.5, 0.5 ],
];

/**
 * Per-channel tolerance (on a 0-255 scale) for comparing pixels across
 * JPEG re-encoding and resampling. The fixture's corner colours differ by
 * well over a hundred levels per channel.
 *
 * @type {number}
 */
const PIXEL_TOLERANCE = 24;

/**
 * Expects two pixel samples to match within `PIXEL_TOLERANCE`.
 *
 * @param {number[]} actual   Sampled channel values.
 * @param {number[]} expected Expected channel values.
 * @param {string}   label    Description used in the failure message.
 */
function expectSimilarPixels( actual, expected, label ) {
	const message = `${ label }: got [${ actual }], expected [${ expected }]`;
	expect( actual, message ).toHaveLength( expected.length );
	actual.forEach( ( value, index ) => {
		expect(
			Math.abs( value - expected[ index ] ),
			message
		).toBeLessThanOrEqual( PIXEL_TOLERANCE );
	} );
}

/**
 * Expects every sample point of `source` to land, after `mapPoint`
 * transforms its coordinates, on a matching pixel in `target`. Used to
 * check the direction of an edit: a horizontal flip maps `( fx, fy )` to
 * `( 1 - fx, fy )`, and so on.
 *
 * @param {Object}   source   Probe of the image before the edit.
 * @param {Object}   target   Probe of the image after the edit.
 * @param {Function} mapPoint Maps a source point to its target point.
 * @param {string}   label    Description used in the failure message.
 */
function expectMappedPixels( source, target, mapPoint, label ) {
	for ( const [ fx, fy ] of SAMPLE_POINTS ) {
		const [ tx, ty ] = mapPoint( fx, fy );
		expectSimilarPixels(
			target.pixelAt( tx, ty ),
			source.pixelAt( fx, fy ),
			`${ label } at (${ fx }, ${ fy })`
		);
	}
}

/**
 * Asserts each registered sub-size of an edited attachment was generated
 * from the edited full-size image rather than from the source attachment:
 * it keeps the gain map, has the dimensions the server registered, and its
 * pixels match the region of the edited full-size image WordPress makes it
 * from (the whole image for a soft resize, a centred window of the size's
 * aspect ratio for a hard crop, as `image_resize_dimensions()` does).
 *
 * @param {Object} edited Edited attachment REST record.
 * @return {Promise<Object>} Probe of the edited full-size image.
 */
async function expectSubSizesDerivedFromFullSize( edited ) {
	const full = await probeUltraHdrUrl( edited.source_url );
	expect( full.hasGainmap ).toBe( true );
	expect( full.width ).toBe( edited.media_details.width );
	expect( full.height ).toBe( edited.media_details.height );

	const sizes = Object.entries( edited.media_details.sizes ).filter(
		( [ name ] ) => name !== 'full'
	);
	expect( sizes.map( ( [ name ] ) => name ) ).toEqual(
		expect.arrayContaining( [ 'thumbnail', 'medium' ] )
	);

	for ( const [ name, size ] of sizes ) {
		const probed = await probeUltraHdrUrl( size.source_url );
		expect( probed.hasGainmap, `${ name } keeps the gain map` ).toBe(
			true
		);
		expect( probed.width, `${ name } width` ).toBe( size.width );
		expect( probed.height, `${ name } height` ).toBe( size.height );

		const scale = Math.max(
			probed.width / full.width,
			probed.height / full.height
		);
		const regionWidth = probed.width / scale / full.width;
		const regionHeight = probed.height / scale / full.height;
		const regionX = ( 1 - regionWidth ) / 2;
		const regionY = ( 1 - regionHeight ) / 2;

		expectMappedPixels(
			probed,
			full,
			( fx, fy ) => [
				regionX + fx * regionWidth,
				regionY + fy * regionHeight,
			],
			`${ name } sub-size`
		);
	}

	return full;
}

/**
 * Colour type 3 in a PNG header means the image is palette (indexed) encoded.
 *
 * @type {number}
 */
const PNG_COLOR_TYPE_INDEXED = 3;

/**
 * Downloads a PNG and reads its colour type straight out of the IHDR chunk.
 *
 * The IHDR chunk always comes first: an 8-byte signature, a 4-byte length, the
 * 4-byte chunk type, then width (4), height (4), bit depth (1) and colour
 * type (1). That puts the colour type at a fixed offset of 25.
 *
 * @param {string} url PNG URL to fetch.
 * @return {Promise<{ colorType: number, byteLength: number }>} Probe result.
 */
async function probePngUrl( url ) {
	const response = await fetch( url );
	if ( ! response.ok ) {
		throw new Error( `Failed to fetch ${ url }: ${ response.status }` );
	}
	const bytes = new Uint8Array( await response.arrayBuffer() );
	return {
		colorType: bytes[ 25 ],
		byteLength: bytes.byteLength,
	};
}

/**
 * @typedef {import('@playwright/test').Page} Page
 */

const ASSETS_DIR = path.join( __dirname, '..', '..', '..', 'assets' );

test.use( {
	mediaProcessingUtils: async ( { page }, use ) => {
		await use( new MediaProcessingUtils( { page } ) );
	},
} );

/**
 * Shared fixture for client-side media processing tests.
 */
class MediaProcessingUtils {
	constructor( { page } ) {
		/** @type {Page} */
		this.page = page;
	}

	/**
	 * Upload a file to the given input element.
	 * Copies the file to a temp directory with a unique name to avoid collisions.
	 *
	 * @param {import('@playwright/test').Locator} inputElement File input locator.
	 * @param {string}                             fileName     File name in the assets directory.
	 * @return {Promise<string>} The unique file name (without extension).
	 */
	async upload( inputElement, fileName ) {
		const tmpDirectory = await fs.mkdtemp(
			path.join( os.tmpdir(), 'gutenberg-test-media-' )
		);
		const uniqueName = randomUUID();
		const extension = path.extname( fileName );
		const tmpFileName = path.join( tmpDirectory, uniqueName + extension );
		await fs.copyFile( path.join( ASSETS_DIR, fileName ), tmpFileName );
		await inputElement.setInputFiles( tmpFileName );
		return uniqueName;
	}

	/**
	 * Wait for the upload queue to be empty.
	 *
	 * @param {number} timeout Timeout in milliseconds.
	 */
	async waitForUploadQueueEmpty( timeout = 120000 ) {
		await this.page.waitForFunction(
			() => {
				const items = window.wp.data
					.select( 'core/upload-media' )
					.getItems();
				return items.length === 0;
			},
			undefined,
			{ timeout }
		);
	}

	/**
	 * Skip the test unless the client-side media processing pipeline is the
	 * active upload path.
	 *
	 * @param {import('@playwright/test').TestType} testInstance The test object for skipping.
	 */
	async skipIfClientSideMediaInactive( testInstance ) {
		await skipIfClientSideMediaInactive( this.page, testInstance );
	}

	/**
	 * Get the image ID from the currently selected block's attributes.
	 *
	 * @return {Promise<number|undefined>} The image attachment ID.
	 */
	async getSelectedBlockImageId() {
		return await this.page.evaluate(
			() =>
				window.wp.data.select( 'core/block-editor' ).getSelectedBlock()
					?.attributes?.id
		);
	}

	/**
	 * Fetch media details from the REST API.
	 *
	 * @param {Object} requestUtils The requestUtils fixture.
	 * @param {number} imageId      The attachment ID.
	 * @return {Promise<Object>} Media details from the REST API.
	 */
	async getMediaDetails( requestUtils, imageId ) {
		return await requestUtils.rest( {
			method: 'GET',
			path: `/wp/v2/media/${ imageId }`,
		} );
	}

	/**
	 * Insert a core/image block, upload an asset, and return its REST media object.
	 *
	 * @param {Object} editor       The editor fixture.
	 * @param {Object} requestUtils The requestUtils fixture.
	 * @param {string} fileName     File name in the assets directory.
	 * @return {Promise<Object>} REST media object for the uploaded attachment.
	 */
	async uploadImageAndGetMedia( editor, requestUtils, fileName ) {
		await editor.insertBlock( { name: 'core/image' } );

		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		await this.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' ),
			fileName
		);

		const image = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );
		await expect( image ).toBeVisible();
		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );

		await this.waitForUploadQueueEmpty();

		const imageId = await this.getSelectedBlockImageId();
		expect( imageId ).toBeDefined();

		return await this.getMediaDetails( requestUtils, imageId );
	}
}

test.describe( 'Client-side media processing', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
	} );

	test.beforeEach( async ( { admin, mediaProcessingUtils } ) => {
		await admin.createNewPost();
		// Every test in this describe exercises the CSM upload pipeline.
		// Skip up-front if it isn't the active path so we never assert on
		// server-side fallback behavior (covered by the image/gallery e2es).
		await mediaProcessingUtils.skipIfClientSideMediaInactive( test );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
	} );

	test( 'preserves a JPEG below the size threshold', async ( {
		editor,
		mediaProcessingUtils,
		requestUtils,
	} ) => {
		const media = await mediaProcessingUtils.uploadImageAndGetMedia(
			editor,
			requestUtils,
			'1024x768_e2e_test_image_size.jpeg'
		);

		expect( media.mime_type ).toBe( 'image/jpeg' );
		expect( media.media_details.width ).toBe( 1024 );
		expect( media.media_details.height ).toBe( 768 );
		expect( media.source_url ).not.toContain( '-scaled' );
	} );

	test( 'preserves an opaque PNG without format conversion', async ( {
		editor,
		mediaProcessingUtils,
		requestUtils,
	} ) => {
		const media = await mediaProcessingUtils.uploadImageAndGetMedia(
			editor,
			requestUtils,
			'200x150_e2e_test_image_opaque.png'
		);

		expect( media.mime_type ).toBe( 'image/png' );
		expect( media.media_details.width ).toBe( 200 );
		expect( media.media_details.height ).toBe( 150 );
	} );

	test( 'preserves an animated GIF', async ( {
		editor,
		mediaProcessingUtils,
		requestUtils,
	} ) => {
		const media = await mediaProcessingUtils.uploadImageAndGetMedia(
			editor,
			requestUtils,
			'100x80_e2e_test_image_animated.gif'
		);

		expect( media.mime_type ).toBe( 'image/gif' );
		expect( media.media_details.width ).toBe( 100 );
		expect( media.media_details.height ).toBe( 80 );
	} );

	test( 'decodes and uploads a WebP image as WebP', async ( {
		editor,
		mediaProcessingUtils,
		requestUtils,
	} ) => {
		const media = await mediaProcessingUtils.uploadImageAndGetMedia(
			editor,
			requestUtils,
			'200x150_e2e_test_image_decode.webp'
		);

		expect( media.mime_type ).toBe( 'image/webp' );
		expect( media.media_details.width ).toBe( 200 );
		expect( media.media_details.height ).toBe( 150 );
	} );

	test( 'decodes and uploads an AVIF image as AVIF', async ( {
		editor,
		mediaProcessingUtils,
		requestUtils,
	} ) => {
		const media = await mediaProcessingUtils.uploadImageAndGetMedia(
			editor,
			requestUtils,
			'200x150_e2e_test_image_decode.avif'
		);

		expect( media.mime_type ).toBe( 'image/avif' );
		expect( media.media_details.width ).toBe( 200 );
		expect( media.media_details.height ).toBe( 150 );
	} );

	test( 'preserves UltraHDR gain map through sub-size resize', async ( {
		editor,
		mediaProcessingUtils,
		requestUtils,
	} ) => {
		const media = await mediaProcessingUtils.uploadImageAndGetMedia(
			editor,
			requestUtils,
			'1024x768_e2e_test_image_ultrahdr.jpeg'
		);

		expect( media.mime_type ).toBe( 'image/jpeg' );
		expect( media.media_details.width ).toBe( 1024 );
		expect( media.media_details.height ).toBe( 768 );

		// Default sub-sizes must be generated.
		const sizes = media.media_details.sizes;
		expect( sizes.thumbnail ).toBeDefined();
		expect( sizes.medium ).toBeDefined();

		// Every generated sub-size must still carry the embedded UltraHDR
		// gain map. This proves the resize step routed through libvips's
		// uhdrload/uhdrsave pipeline rather than the regular JPEG path
		// (which would have stripped the gain map).
		//
		// `thumbnail` is a hard-cropped square (exercising the manual
		// gain-map crop path) while `medium` is a proportional downscale
		// (exercising libvips's automatic gain-map resize), so checking both
		// covers both code paths end to end.
		for ( const sizeName of [ 'thumbnail', 'medium' ] ) {
			const size = sizes[ sizeName ];
			const probed = await probeUltraHdrUrl( size.source_url );
			expect( probed.hasGainmap ).toBe( true );
			// The decoded base image must match the registered sub-size
			// dimensions, confirming the gain map travels with a correctly
			// resized/cropped image rather than a stale full-size one.
			expect( probed.width ).toBe( size.width );
			expect( probed.height ).toBe( size.height );
		}
	} );

	test.describe( 'image edits', () => {
		/**
		 * Opens the media editor modal for the selected image block, applies
		 * the given edits and saves, returning the edited attachment's REST
		 * record along with any requests sent to the server-side `/edit`
		 * endpoint. Client-side editing must never call that endpoint.
		 *
		 * @param {Object}   editor       The editor fixture.
		 * @param {Object}   page         The page fixture.
		 * @param {Object}   requestUtils The requestUtils fixture.
		 * @param {Object}   utils        The mediaProcessingUtils fixture.
		 * @param {number}   originalId   ID of the attachment being edited.
		 * @param {Function} applyEdits   Applies edits within the modal.
		 * @return {Promise<{ edited: Object, editRequests: string[] }>} Result.
		 */
		async function editSelectedImage(
			editor,
			page,
			requestUtils,
			utils,
			originalId,
			applyEdits
		) {
			const editRequests = [];
			page.on( 'request', ( request ) => {
				if ( /\/wp\/v2\/media\/\d+\/edit/.test( request.url() ) ) {
					editRequests.push( request.url() );
				}
			} );

			await editor.clickBlockToolbarButton( 'Edit image' );
			const modal = page.locator( 'role=dialog[name="Edit media"i]' );
			await expect( modal ).toBeVisible();
			// The cropper is inert until its image has loaded; an edit
			// applied before that is lost when it initializes.
			await expect(
				modal.locator( '.media-editor-canvas__image-editor.is-loaded' )
			).toBeVisible();
			await expect(
				modal.locator( '.wp-image-editor__image' )
			).toHaveJSProperty( 'complete', true );

			await applyEdits( modal );
			// Every edit here makes the editor dirty, which enables Undo.
			await expect(
				modal.locator( 'role=button[name="Undo"i]' )
			).toBeEnabled();
			await modal.locator( 'role=button[name="Save"i]' ).click();
			await expect( modal ).toBeHidden( { timeout: 60_000 } );

			// The edit produces a new attachment which the block switches to.
			await expect
				.poll( () => utils.getSelectedBlockImageId(), {
					timeout: 60_000,
				} )
				.not.toBe( originalId );
			await utils.waitForUploadQueueEmpty();

			const editedId = await utils.getSelectedBlockImageId();
			const edited = await utils.getMediaDetails(
				requestUtils,
				editedId
			);
			return { edited, editRequests };
		}

		test( 'rotates an UltraHDR image client-side and keeps its gain map', async ( {
			editor,
			page,
			mediaProcessingUtils,
			requestUtils,
		} ) => {
			const media = await mediaProcessingUtils.uploadImageAndGetMedia(
				editor,
				requestUtils,
				'1024x768_e2e_test_image_ultrahdr.jpeg'
			);

			const { edited, editRequests } = await editSelectedImage(
				editor,
				page,
				requestUtils,
				mediaProcessingUtils,
				media.id,
				async ( modal ) => {
					await modal
						.locator( 'role=button[name="Rotate 90° clockwise"i]' )
						.click();
				}
			);

			// The whole edit happened in the browser.
			expect( editRequests ).toEqual( [] );

			// A new attachment, named like the server's `/edit` endpoint
			// names its output, attached to the same post and carrying the
			// source attachment's details.
			expect( edited.id ).not.toBe( media.id );
			expect( edited.source_url ).toMatch( /-edited(-\d+)?\.jpe?g$/ );
			expect( edited.post ).toBe( media.post );
			expect( edited.title.raw ).toBe( media.title.raw );
			expect( edited.media_details.parent_image.attachment_id ).toBe(
				media.id
			);
			expect( edited.mime_type ).toBe( 'image/jpeg' );
			expect( edited.media_details.width ).toBe( 768 );
			expect( edited.media_details.height ).toBe( 1024 );

			// Sub-sizes must be made from the rotated image, so the soft
			// resized `medium` is portrait too rather than the source's
			// landscape 300x225.
			expect( edited.media_details.sizes.medium.width ).toBe( 225 );
			expect( edited.media_details.sizes.medium.height ).toBe( 300 );

			// The server-side editors strip the gain map when they rotate
			// (see gutenberg#82295). The client-side edit must keep it, on
			// the full-size file and on every sub-size generated from it.
			const full = await expectSubSizesDerivedFromFullSize( edited );

			// Rotated clockwise: a point at ( fx, fy ) moves to ( 1 - fy, fx ).
			const original = await probeUltraHdrUrl( media.source_url );
			expectMappedPixels(
				original,
				full,
				( fx, fy ) => [ 1 - fy, fx ],
				'rotated full size'
			);
		} );

		test( 'edits an unattached image client-side', async ( {
			editor,
			page,
			mediaProcessingUtils,
			requestUtils,
		} ) => {
			// Uploaded outside of any post, as from the media library, so
			// the REST API reports its `post` as null.
			const media = await requestUtils.uploadMedia(
				path.join( ASSETS_DIR, '1024x768_e2e_test_image_size.jpeg' )
			);
			expect( media.post ).toBeNull();

			await editor.insertBlock( {
				name: 'core/image',
				attributes: { id: media.id, url: media.source_url },
			} );

			const { edited, editRequests } = await editSelectedImage(
				editor,
				page,
				requestUtils,
				mediaProcessingUtils,
				media.id,
				async ( modal ) => {
					await modal
						.locator( 'role=button[name="Rotate 90° clockwise"i]' )
						.click();
				}
			);

			expect( editRequests ).toEqual( [] );
			expect( edited.id ).not.toBe( media.id );
			expect( edited.post ).toBeNull();
			expect( edited.media_details.parent_image.attachment_id ).toBe(
				media.id
			);
			expect( edited.media_details.width ).toBe( 768 );
			expect( edited.media_details.height ).toBe( 1024 );
		} );

		test( 'flips an image client-side', async ( {
			editor,
			page,
			mediaProcessingUtils,
			requestUtils,
		} ) => {
			const media = await mediaProcessingUtils.uploadImageAndGetMedia(
				editor,
				requestUtils,
				'1024x768_e2e_test_image_ultrahdr.jpeg'
			);

			const { edited, editRequests } = await editSelectedImage(
				editor,
				page,
				requestUtils,
				mediaProcessingUtils,
				media.id,
				async ( modal ) => {
					await modal
						.locator( 'role=button[name="Flip horizontal"i]' )
						.click();
				}
			);

			expect( editRequests ).toEqual( [] );
			expect( edited.id ).not.toBe( media.id );
			// A flip keeps the dimensions, so only the pixels can tell an
			// edited sub-size from one made from the source image.
			expect( edited.media_details.width ).toBe( 1024 );
			expect( edited.media_details.height ).toBe( 768 );

			const full = await expectSubSizesDerivedFromFullSize( edited );

			// Flipped horizontally: ( fx, fy ) moves to ( 1 - fx, fy ).
			const original = await probeUltraHdrUrl( media.source_url );
			expectMappedPixels(
				original,
				full,
				( fx, fy ) => [ 1 - fx, fy ],
				'flipped full size'
			);
		} );

		test( 'crops an image client-side', async ( {
			editor,
			page,
			mediaProcessingUtils,
			requestUtils,
		} ) => {
			const media = await mediaProcessingUtils.uploadImageAndGetMedia(
				editor,
				requestUtils,
				'1024x768_e2e_test_image_ultrahdr.jpeg'
			);

			const { edited, editRequests } = await editSelectedImage(
				editor,
				page,
				requestUtils,
				mediaProcessingUtils,
				media.id,
				async ( modal ) => {
					// The docked Crop panel carries the aspect ratio control.
					await modal
						.getByRole( 'combobox', { name: 'Aspect ratio' } )
						.click();
					// The presets come from the theme, e.g. "Square - 1:1".
					await page
						.getByRole( 'option', { name: /^Square/ } )
						.click();
				}
			);

			expect( editRequests ).toEqual( [] );
			expect( edited.id ).not.toBe( media.id );
			expect( edited.media_details.width ).toBe( 768 );
			expect( edited.media_details.height ).toBe( 768 );

			// `medium` is a soft resize, so it must be square as well.
			expect( edited.media_details.sizes.medium.width ).toBe( 300 );
			expect( edited.media_details.sizes.medium.height ).toBe( 300 );

			const full = await expectSubSizesDerivedFromFullSize( edited );

			// The square preset keeps the middle 768 of the 1024 columns:
			// ( fx, fy ) of the crop is ( 0.125 + 0.75 * fx, fy ) of the
			// source.
			const original = await probeUltraHdrUrl( media.source_url );
			expectMappedPixels(
				full,
				original,
				( fx, fy ) => [ 0.125 + 0.75 * fx, fy ],
				'cropped full size'
			);
		} );

		test( 'edits an already edited image client-side', async ( {
			editor,
			page,
			mediaProcessingUtils,
			requestUtils,
		} ) => {
			const media = await mediaProcessingUtils.uploadImageAndGetMedia(
				editor,
				requestUtils,
				'1024x768_e2e_test_image_ultrahdr.jpeg'
			);

			const { edited: cropped } = await editSelectedImage(
				editor,
				page,
				requestUtils,
				mediaProcessingUtils,
				media.id,
				async ( modal ) => {
					// The docked Crop panel carries the aspect ratio control.
					await modal
						.getByRole( 'combobox', { name: 'Aspect ratio' } )
						.click();
					// The presets come from the theme, e.g. "Square - 1:1".
					await page
						.getByRole( 'option', { name: /^Square/ } )
						.click();
				}
			);
			expect( cropped.media_details.width ).toBe( 768 );
			expect( cropped.media_details.height ).toBe( 768 );

			// Editing the cropped attachment starts from its own full-size
			// file, so the second edit builds on the first for the full size
			// and for every sub-size.
			const { edited: flipped, editRequests } = await editSelectedImage(
				editor,
				page,
				requestUtils,
				mediaProcessingUtils,
				cropped.id,
				async ( modal ) => {
					await modal
						.locator( 'role=button[name="Flip horizontal"i]' )
						.click();
				}
			);

			expect( editRequests ).toEqual( [] );
			expect( flipped.id ).not.toBe( cropped.id );
			expect( flipped.media_details.parent_image.attachment_id ).toBe(
				cropped.id
			);
			// The `-edited` suffix is not stacked on a re-edit.
			expect( flipped.source_url ).toMatch( /-edited(-\d+)?\.jpe?g$/ );
			expect( flipped.source_url ).not.toMatch( /-edited-edited/ );
			expect( flipped.media_details.width ).toBe( 768 );
			expect( flipped.media_details.height ).toBe( 768 );

			const full = await expectSubSizesDerivedFromFullSize( flipped );

			const croppedFull = await probeUltraHdrUrl( cropped.source_url );
			expectMappedPixels(
				croppedFull,
				full,
				( fx, fy ) => [ 1 - fx, fy ],
				'flipped full size'
			);
		} );
	} );

	test( 'keeps sub-sizes of an indexed PNG indexed', async ( {
		editor,
		mediaProcessingUtils,
		requestUtils,
	} ) => {
		/*
		 * Regression test for https://core.trac.wordpress.org/ticket/65922.
		 *
		 * libvips decodes an indexed (palette) PNG into full RGB(A) pixels.
		 * Without asking pngsave to quantise back down, every sub-size was
		 * written as truecolour, which for palette artwork is several times
		 * larger than the indexed original — the "large" sub-size of this
		 * fixture came out at roughly twice the size of the full-size file.
		 */
		const media = await mediaProcessingUtils.uploadImageAndGetMedia(
			editor,
			requestUtils,
			'2000x1200_e2e_test_image_indexed.png'
		);

		expect( media.mime_type ).toBe( 'image/png' );
		expect( media.media_details.width ).toBe( 2000 );
		expect( media.media_details.height ).toBe( 1200 );

		// The uploaded original must still be indexed, so the sub-sizes below
		// are compared against a like-for-like baseline.
		const fullSize = await probePngUrl( media.source_url );
		expect( fullSize.colorType ).toBe( PNG_COLOR_TYPE_INDEXED );

		// Every generated sub-size must stay indexed rather than being
		// re-encoded as truecolour RGB/RGBA. `full` is the uploaded original,
		// already checked above.
		const subSizes = Object.entries( media.media_details.sizes ).filter(
			( [ sizeName ] ) => 'full' !== sizeName
		);
		expect( subSizes.map( ( [ sizeName ] ) => sizeName ) ).toContain(
			'large'
		);

		let largeByteLength;

		for ( const [ sizeName, size ] of subSizes ) {
			const subSize = await probePngUrl( size.source_url );

			expect(
				subSize.colorType,
				`sub-size "${ sizeName }" must stay indexed`
			).toBe( PNG_COLOR_TYPE_INDEXED );

			if ( 'large' === sizeName ) {
				largeByteLength = subSize.byteLength;
			}
		}

		/*
		 * And the user-visible symptom from the ticket: the `large` sub-size
		 * came out bigger than the full-size image it was generated from.
		 *
		 * This is checked on `large` alone rather than every sub-size. It is
		 * not a general invariant: requantising a resized image dithers, and
		 * the dithering noise costs bytes, so a big sub-size of an already
		 * small indexed original can legitimately exceed it. The 1536px size
		 * of this fixture does, at a fraction of what it weighed before the
		 * fix.
		 */
		expect( largeByteLength ).toBeLessThan( fullSize.byteLength );
	} );

	test( 'scales oversized images and generates the standard sub-sizes', async ( {
		editor,
		mediaProcessingUtils,
		requestUtils,
	} ) => {
		const media = await mediaProcessingUtils.uploadImageAndGetMedia(
			editor,
			requestUtils,
			'5000x4000_e2e_test_image_oversized.jpeg'
		);

		// 5000x4000 must be scaled to fit within the 2560 default threshold.
		// CSM scales the longest edge to 2560 and writes a -scaled file.
		expect( media.source_url ).toContain( '-scaled' );
		expect( media.media_details.width ).toBe( 2560 );
		expect( media.media_details.height ).toBe( 2048 );

		// The unscaled original is preserved alongside the scaled main file.
		expect( media.media_details.original_image ).toBeDefined();

		// CSM must produce the WordPress default sub-sizes.
		const sizes = media.media_details.sizes;
		expect( sizes.thumbnail ).toBeDefined();
		expect( sizes.medium ).toBeDefined();
		expect( sizes.large ).toBeDefined();

		// Default thumbnail is 150x150 (cropped).
		expect( sizes.thumbnail.width ).toBe( 150 );
		expect( sizes.thumbnail.height ).toBe( 150 );

		// Default medium fits within 300x300 (preserves aspect ratio).
		expect( sizes.medium.width ).toBeLessThanOrEqual( 300 );
		expect( sizes.medium.height ).toBeLessThanOrEqual( 300 );

		// Default large fits within 1024x1024 (preserves aspect ratio).
		expect( sizes.large.width ).toBeLessThanOrEqual( 1024 );
		expect( sizes.large.height ).toBeLessThanOrEqual( 1024 );
	} );

	test( 'uploads multiple images via gallery', async ( {
		page,
		editor,
		mediaProcessingUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/gallery' } );

		const galleryBlock = editor.canvas.locator(
			'role=document[name="Block: Gallery"i]'
		);
		await expect( galleryBlock ).toBeVisible();

		const uploadInput = galleryBlock.locator(
			'data-testid=form-file-upload-input'
		);

		const tmpDirectory = await fs.mkdtemp(
			path.join( os.tmpdir(), 'gutenberg-test-gallery-' )
		);
		const files = [
			'1024x768_e2e_test_image_size.jpeg',
			'200x150_e2e_test_image_opaque.png',
			'10x10_e2e_test_image_z9T8jK.png',
		];
		const tmpFiles = [];

		for ( const file of files ) {
			const uniqueName = randomUUID();
			const ext = path.extname( file );
			const tmpFile = path.join( tmpDirectory, uniqueName + ext );
			await fs.copyFile( path.join( ASSETS_DIR, file ), tmpFile );
			tmpFiles.push( tmpFile );
		}

		await uploadInput.setInputFiles( tmpFiles );

		await mediaProcessingUtils.waitForUploadQueueEmpty();

		const images = galleryBlock.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( images ).toHaveCount( files.length, { timeout: 60_000 } );

		// CSM holds the post-save lock until every queued upload finishes.
		// The Publish button should be enabled after the queue drains.
		const publishButton = page.locator(
			'role=region[name="Editor top bar"i] >> role=button[name="Publish"i]'
		);
		await expect( publishButton ).toBeEnabled( { timeout: 60_000 } );
	} );

	test( 'rejects an unsupported file type', async ( { page, editor } ) => {
		await editor.insertBlock( { name: 'core/image' } );

		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		const tmpDirectory = await fs.mkdtemp(
			path.join( os.tmpdir(), 'gutenberg-test-invalid-' )
		);
		const tmpFile = path.join( tmpDirectory, 'test.txt' );
		await fs.writeFile( tmpFile, 'This is not an image.' );

		await imageBlock
			.locator( 'data-testid=form-file-upload-input' )
			.setInputFiles( tmpFile );

		const snackbar = page.locator( '.components-snackbar-list' );
		await expect( snackbar ).toBeVisible( { timeout: 10_000 } );
	} );

	test( 'converts opaque PNG sub-sizes to JPEG when image_editor_output_format is filtered', async ( {
		page,
		editor,
		mediaProcessingUtils,
		requestUtils,
	} ) => {
		await requestUtils.activatePlugin(
			'gutenberg-test-plugin-image-format-conversion-png-to-jpeg'
		);

		try {
			await page.reload();
			// Re-check after the reload — the plugin doesn't change CSM
			// availability, but the page state is fresh.
			await mediaProcessingUtils.skipIfClientSideMediaInactive( test );

			const media = await mediaProcessingUtils.uploadImageAndGetMedia(
				editor,
				requestUtils,
				'200x150_e2e_test_image_opaque.png'
			);

			// CSM uploads the original full-size file unchanged: the
			// image_editor_output_format filter only governs the generated
			// sub-sizes, matching core, which keeps the full-size attachment's
			// original MIME type. With no alpha channel, the sub-sizes are
			// transcoded to JPEG.
			expect( media.mime_type ).toBe( 'image/png' );
			expect( media.media_details.sizes.thumbnail.mime_type ).toBe(
				'image/jpeg'
			);
			expect( media.media_details.sizes.thumbnail.source_url ).toMatch(
				/\.jpe?g$/
			);
		} finally {
			await requestUtils.deactivatePlugin(
				'gutenberg-test-plugin-image-format-conversion-png-to-jpeg'
			);
		}
	} );

	test( 'preserves a transparent PNG even when PNG-to-JPEG is filtered', async ( {
		page,
		editor,
		mediaProcessingUtils,
		requestUtils,
	} ) => {
		await requestUtils.activatePlugin(
			'gutenberg-test-plugin-image-format-conversion-png-to-jpeg'
		);

		try {
			await page.reload();
			await mediaProcessingUtils.skipIfClientSideMediaInactive( test );

			const media = await mediaProcessingUtils.uploadImageAndGetMedia(
				editor,
				requestUtils,
				'200x150_e2e_test_image_transparent.png'
			);

			// CSM detects the alpha channel and skips the JPEG transcode to
			// preserve transparency.
			expect( media.mime_type ).toBe( 'image/png' );
		} finally {
			await requestUtils.deactivatePlugin(
				'gutenberg-test-plugin-image-format-conversion-png-to-jpeg'
			);
		}
	} );

	test( 'converts JPEG sub-sizes to WebP when image_editor_output_format is filtered', async ( {
		page,
		editor,
		mediaProcessingUtils,
		requestUtils,
	} ) => {
		await requestUtils.activatePlugin(
			'gutenberg-test-plugin-image-format-conversion-jpeg-to-webp'
		);

		try {
			await page.reload();
			await mediaProcessingUtils.skipIfClientSideMediaInactive( test );

			const media = await mediaProcessingUtils.uploadImageAndGetMedia(
				editor,
				requestUtils,
				'1024x768_e2e_test_image_size.jpeg'
			);

			// As with PNG-to-JPEG, the filter governs only the generated
			// sub-sizes; the full-size attachment keeps its original JPEG
			// MIME type. The sub-sizes are transcoded to WebP.
			expect( media.mime_type ).toBe( 'image/jpeg' );
			expect( media.media_details.sizes.medium.mime_type ).toBe(
				'image/webp'
			);
			expect( media.media_details.sizes.medium.source_url ).toMatch(
				/\.webp$/
			);
		} finally {
			await requestUtils.deactivatePlugin(
				'gutenberg-test-plugin-image-format-conversion-jpeg-to-webp'
			);
		}
	} );

	test( 'registers one generated file under every image size sharing its dimensions', async ( {
		page,
		editor,
		mediaProcessingUtils,
		requestUtils,
	} ) => {
		await requestUtils.activatePlugin(
			'gutenberg-test-plugin-duplicate-image-sizes'
		);

		try {
			await page.reload();
			await mediaProcessingUtils.skipIfClientSideMediaInactive( test );

			// Sizes that share width, height and crop are generated once and
			// sideloaded in a single request whose `image_size` is an array
			// of names. Record how the server answers each sideload so a
			// rejected request fails here with its status code rather than
			// as a downstream symptom.
			const sideloadStatuses = [];
			page.on( 'response', ( response ) => {
				if ( /\/wp\/v2\/media\/\d+\/sideload/.test( response.url() ) ) {
					sideloadStatuses.push( response.status() );
				}
			} );

			const media = await mediaProcessingUtils.uploadImageAndGetMedia(
				editor,
				requestUtils,
				'1024x768_e2e_test_image_size.jpeg'
			);

			expect( sideloadStatuses.length ).toBeGreaterThan( 0 );
			expect(
				sideloadStatuses.filter( ( status ) => status >= 400 )
			).toEqual( [] );

			// Both registered names must be present in the attachment
			// metadata and point at the same generated file.
			const sizes = media.media_details.sizes;
			expect( sizes[ 'duplicate-size-one' ] ).toBeDefined();
			expect( sizes[ 'duplicate-size-two' ] ).toBeDefined();
			expect( sizes[ 'duplicate-size-two' ].source_url ).toBe(
				sizes[ 'duplicate-size-one' ].source_url
			);
			expect( sizes[ 'duplicate-size-one' ].width ).toBe( 400 );
			expect( sizes[ 'duplicate-size-one' ].height ).toBe( 300 );
		} finally {
			await requestUtils.deactivatePlugin(
				'gutenberg-test-plugin-duplicate-image-sizes'
			);
		}
	} );

	test( 'renders srcset on the front end after publishing a CSM-uploaded image', async ( {
		page,
		editor,
		mediaProcessingUtils,
		requestUtils,
	} ) => {
		// Regression for the CSM srcset bug: when CSM uploads the unscaled
		// original (then sideloads sub-sizes and a -scaled file), the block
		// must end up storing a URL that matches a known size in the
		// attachment metadata. Otherwise wp_calculate_image_srcset() returns
		// false and the front-end `<img>` ships with no srcset.
		await editor.insertBlock( { name: 'core/image' } );

		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		await mediaProcessingUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' ),
			'5000x4000_e2e_test_image_oversized.jpeg'
		);

		const imageInEditor = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );
		await expect( imageInEditor ).toBeVisible();
		await expect( imageInEditor ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );

		// Wait for the full upload pipeline (including finalize) to settle.
		await mediaProcessingUtils.waitForUploadQueueEmpty();
		await expect( imageBlock ).not.toHaveClass( /is-transient/, {
			timeout: 30_000,
		} );
		await expect(
			page.getByRole( 'button', { name: 'Publish', exact: true } )
		).toBeEnabled( { timeout: 30_000 } );

		// Confirm the stored block URL was updated to a real uploaded file
		// after finalize. Without finalize, the block would keep the transient
		// blob URL (or the unscaled original) and srcset matching would fail.
		// The editor's default image size is `large`, so the block settles on
		// the large sub-size — a registered size that wp_calculate_image_srcset()
		// can match — rather than the -scaled full file; either satisfies the
		// srcset contract verified on the front end below.
		const blockUrl = await page.evaluate( () => {
			return window.wp.data
				.select( 'core/block-editor' )
				.getSelectedBlock()?.attributes?.url;
		} );
		expect( blockUrl ).not.toMatch( /^blob:/ );
		expect( blockUrl ).toMatch( /\/wp-content\/uploads\/.+\.jpe?g$/ );

		// Capture the attachment ID while the editor (and its data store) is
		// still loaded — it is read again after navigating to the front end,
		// where window.wp.data does not exist.
		const imageId = await mediaProcessingUtils.getSelectedBlockImageId();
		expect( imageId ).toBeDefined();

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const figureDom = page.getByRole( 'figure' );
		await expect( figureDom ).toBeVisible();

		const imageDom = figureDom.locator( 'img' );
		await expect( imageDom ).toBeVisible();

		// The fix: srcset must be present and reference the sub-sizes that
		// CSM sideloaded. Without it, wp_calculate_image_srcset() returns
		// false because the src basename doesn't match anything in
		// $image_meta['sizes']. Require at least two width descriptors —
		// core itself returns false (no attribute) when fewer than two
		// candidates qualify.
		await expect( imageDom ).toHaveAttribute( 'srcset', /\d+w.*\d+w/s );

		const media = await mediaProcessingUtils.getMediaDetails(
			requestUtils,
			imageId
		);
		// Sanity: the metadata used by core to build srcset is populated.
		expect( media.media_details.sizes.medium ).toBeDefined();
		expect( media.media_details.sizes.large ).toBeDefined();
	} );

	// Known gap: the client-side pipeline does not bake EXIF orientation into
	// the full-size attachment. create_item disables `wp_image_maybe_exif_rotate`
	// "so the client can handle it", but the client only sideloads a rotated
	// copy as `original_image` — it never rotates the stored full-size file, so
	// `media_details.width/height` keep the pre-rotation pixel dimensions
	// (1024x768) instead of the expected 768x1024. (Server-reported
	// `exif_orientation` is also 1 here, so the client never even attempts the
	// rotation.) Whether CSM should bake-in rotation like core, or intentionally
	// preserve the EXIF tag, is a product decision for the feature owners.
	// Marked fixme so it runs again once that behavior is settled.
	test.fixme( 'auto-rotates images based on EXIF orientation', async ( {
		editor,
		mediaProcessingUtils,
		requestUtils,
	} ) => {
		// EXIF orientation=6 means a 90° clockwise rotation. The asset is
		// stored 1024x768 in pixels but should land 768x1024 after CSM
		// applies the EXIF-driven rotation.
		const media = await mediaProcessingUtils.uploadImageAndGetMedia(
			editor,
			requestUtils,
			'1024x768_e2e_test_image_rotated.jpeg'
		);

		expect( media.media_details.width ).toBe( 768 );
		expect( media.media_details.height ).toBe( 1024 );
	} );

	test( 'rotates AVIF sub-sizes from EXIF-only orientation', async ( {
		editor,
		mediaProcessingUtils,
		requestUtils,
	} ) => {
		// This AVIF carries its 90° CW orientation in an EXIF tag rather than
		// a native `irot` transform. The server cannot read EXIF from AVIF, so
		// the orientation is detected on the client and applied to the
		// generated sub-sizes.
		// See https://github.com/WordPress/gutenberg/issues/79383.
		const media = await mediaProcessingUtils.uploadImageAndGetMedia(
			editor,
			requestUtils,
			'1024x768_e2e_test_image_rotated_exif.avif'
		);

		expect( media.mime_type ).toBe( 'image/avif' );

		// The medium sub-size must be portrait (taller than wide) once the
		// EXIF orientation is applied; before the fix it stayed landscape.
		const medium = media.media_details.sizes.medium;
		expect( medium ).toBeDefined();
		expect( medium.height ).toBeGreaterThan( medium.width );
	} );

	test( 'recovers from a transient upload failure via automatic retry', async ( {
		page,
		editor,
		mediaProcessingUtils,
		requestUtils,
	} ) => {
		// Abort only the first attempt to create the attachment, then let
		// the automatic retry through. A network-level abort surfaces from
		// apiFetch as the retryable "Could not get a valid response" error.
		let createAttempts = 0;
		await page.route( '**/wp/v2/media**', async ( route ) => {
			const request = route.request();
			const isCreate =
				request.method() === 'POST' &&
				/\/wp\/v2\/media(\?|$)/.test( request.url() );
			if ( isCreate ) {
				createAttempts += 1;
				if ( createAttempts === 1 ) {
					await route.abort( 'failed' );
					return;
				}
			}
			await route.continue();
		} );

		await editor.insertBlock( { name: 'core/image' } );

		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		await mediaProcessingUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' ),
			'1024x768_e2e_test_image_size.jpeg'
		);

		// Despite the first attempt failing, the automatic retry should
		// recover the upload and resolve the block to a server URL. The
		// generous timeout covers the retry backoff plus re-processing.
		const image = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );
		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 60_000,
		} );

		await mediaProcessingUtils.waitForUploadQueueEmpty();

		const imageId = await mediaProcessingUtils.getSelectedBlockImageId();
		expect( imageId ).toBeDefined();
		const media = await mediaProcessingUtils.getMediaDetails(
			requestUtils,
			imageId
		);
		expect( media.mime_type ).toBe( 'image/jpeg' );

		// The first attempt failed, so the upload only succeeded because a
		// retry ran — there must be at least two create attempts.
		expect( createAttempts ).toBeGreaterThanOrEqual( 2 );

		await page.unroute( '**/wp/v2/media**' );
	} );

	test( 'surfaces an error after exhausting upload retries', async ( {
		page,
		editor,
		mediaProcessingUtils,
	} ) => {
		// Read the configured retry budget from the store so the attempt
		// count assertion tracks the default instead of hardcoding it.
		const maxRetryAttempts = await page.evaluate(
			() =>
				window.wp.data.select( 'core/upload-media' ).getSettings().retry
					.maxRetryAttempts
		);

		// Abort every attempt to create the attachment so the retry budget
		// is fully spent.
		let createAttempts = 0;
		await page.route( '**/wp/v2/media**', async ( route ) => {
			const request = route.request();
			const isCreate =
				request.method() === 'POST' &&
				/\/wp\/v2\/media(\?|$)/.test( request.url() );
			if ( isCreate ) {
				createAttempts += 1;
				await route.abort( 'failed' );
				return;
			}
			await route.continue();
		} );

		await editor.insertBlock( { name: 'core/image' } );

		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		await mediaProcessingUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' ),
			'1024x768_e2e_test_image_size.jpeg'
		);

		// Once the initial attempt plus the full retry budget are spent, the
		// failure surfaces as an error snackbar carrying the underlying
		// fetch error message. The timeout covers the exponential backoff
		// between attempts (~1s + ~2s + ~4s with the defaults).
		const errorSnackbar = page
			.locator( '.components-snackbar' )
			.filter( { hasText: /could not get a valid response/i } );
		await expect( errorSnackbar ).toBeVisible( { timeout: 60_000 } );

		// Initial attempt plus the configured number of retries.
		expect( createAttempts ).toBe( maxRetryAttempts + 1 );

		await page.unroute( '**/wp/v2/media**' );
	} );

	test( 'reports a server failure in plain language', async ( {
		page,
		editor,
		mediaProcessingUtils,
	} ) => {
		/*
		 * Answer the create request with a 500 carrying an HTML body, which
		 * is what a PHP fatal or a server that cannot write its temporary
		 * files produces. `apiFetch` cannot read that as a REST error, so it
		 * rejects with its internal `invalid_json` code — and the editor used
		 * to show that verbatim as "The response is not a valid JSON
		 * response." (see gutenberg#81711).
		 */
		await page.route( '**/wp/v2/media**', async ( route ) => {
			const request = route.request();
			const isCreate =
				request.method() === 'POST' &&
				/\/wp\/v2\/media(\?|$)/.test( request.url() );
			if ( isCreate ) {
				await route.fulfill( {
					status: 500,
					contentType: 'text/html',
					body: '<html><body>Fatal error: allowed memory size exhausted</body></html>',
				} );
				return;
			}
			await route.continue();
		} );

		await editor.insertBlock( { name: 'core/image' } );

		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		const uniqueName = await mediaProcessingUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' ),
			'1024x768_e2e_test_image_size.jpeg'
		);

		const snackbars = page.locator( '.components-snackbar' );

		// The message names the file and offers a way forward.
		const errorSnackbar = snackbars.filter( {
			hasText: /failed to upload/i,
		} );
		await expect( errorSnackbar ).toBeVisible( { timeout: 30_000 } );
		await expect( errorSnackbar ).toContainText( uniqueName );

		// The REST client's internals must not reach the user.
		await expect(
			snackbars.filter( { hasText: /valid JSON/i } )
		).toBeHidden();

		await page.unroute( '**/wp/v2/media**' );
	} );

	test( 'recovers when the image processing worker crashes mid-upload', async ( {
		page,
		editor,
		mediaProcessingUtils,
		requestUtils,
	} ) => {
		/*
		 * Capture workers created from this point on. The vips worker is
		 * created lazily (from a Blob URL) when the first image operation
		 * starts, so wrapping the constructor before uploading reliably
		 * captures it.
		 */
		await page.evaluate( () => {
			window.__capturedBlobWorkers = [];
			const OriginalWorker = window.Worker;
			window.Worker = class extends OriginalWorker {
				constructor( scriptURL, options ) {
					super( scriptURL, options );
					if ( String( scriptURL ).startsWith( 'blob:' ) ) {
						window.__capturedBlobWorkers.push( this );
					}
				}
			};
		} );

		await editor.insertBlock( { name: 'core/image' } );

		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		// A large image keeps transcoding busy long enough for the
		// simulated crash to land while vips work is still pending.
		await mediaProcessingUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' ),
			'5000x4000_e2e_test_image_oversized.jpeg'
		);

		// Wait for the vips worker to spin up, which means image
		// processing has started.
		await page.waitForFunction(
			() => window.__capturedBlobWorkers.length > 0,
			undefined,
			{ timeout: 30_000 }
		);

		/*
		 * Simulate a worker crash: stop the underlying thread, then fire the
		 * error event a real crash would emit so the RPC layer marks the
		 * worker as failed and rejects its pending calls.
		 */
		await page.evaluate( () => {
			for ( const worker of window.__capturedBlobWorkers ) {
				worker.terminate();
				worker.dispatchEvent(
					new ErrorEvent( 'error', {
						message: 'Simulated worker crash',
					} )
				);
			}
		} );

		// The failure must surface to the user rather than dying silently
		// inside the queue.
		const errorSnackbar = page
			.locator( '.components-snackbar' )
			.filter( { hasText: /cannot generate responsive image sizes/i } );
		await expect( errorSnackbar ).toBeVisible( { timeout: 30_000 } );

		// The failed item must leave the queue instead of hanging forever…
		await mediaProcessingUtils.waitForUploadQueueEmpty( 30_000 );

		// …which releases the save lock so the post is saveable again.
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

		/*
		 * Emptying the queue also terminates the dead worker, so the next
		 * upload lazily creates a fresh one and completes normally. Clear
		 * the canvas first so the failed upload's leftover image block
		 * doesn't collide with the helper's block locator.
		 */
		await editor.setContent( '' );
		const media = await mediaProcessingUtils.uploadImageAndGetMedia(
			editor,
			requestUtils,
			'1024x768_e2e_test_image_size.jpeg'
		);
		expect( media.mime_type ).toBe( 'image/jpeg' );
	} );

	test( 'shows the Resolution control when a URL-keyed cache stands in front of the REST API', async ( {
		page,
		editor,
		mediaProcessingUtils,
	} ) => {
		/*
		 * Regression test for https://github.com/WordPress/gutenberg/issues/81844.
		 *
		 * A client-side upload creates the attachment first and writes its
		 * sub-size metadata only in the final `finalize` request, so an
		 * attachment GET issued in between returns `media_details.sizes: {}`.
		 * Some hosts cache REST responses keyed on the full request URL, even
		 * for authenticated requests WordPress marks `no-cache`, so that
		 * mid-upload response gets cached - and any later read of the same URL
		 * is answered with it, leaving the Image block without its Resolution
		 * control.
		 *
		 * Simulate such a cache: once a response for an exact attachment URL
		 * has been seen, every later request for that URL is served from it,
		 * never reaching the server. The editor stays correct only by not
		 * needing that read at all - the `finalize` response already carries
		 * the finished record.
		 */
		const urlCache = new Map();

		await page.route( /\/wp\/v2\/media\/\d+\?/, async ( route ) => {
			if ( route.request().method() !== 'GET' ) {
				await route.continue();
				return;
			}
			const url = route.request().url();
			if ( urlCache.has( url ) ) {
				await route.fulfill( urlCache.get( url ) );
				return;
			}
			const response = await route.fetch();
			const body = await response.body();
			urlCache.set( url, {
				status: response.status(),
				headers: response.headers(),
				body,
			} );
			await route.fulfill( { response, body } );
		} );

		await editor.insertBlock( { name: 'core/image' } );

		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		await mediaProcessingUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' ),
			'1024x768_e2e_test_image_size.jpeg'
		);

		const image = imageBlock.getByRole( 'img', {
			name: 'This image has an empty alt attribute',
		} );
		await expect( image ).toHaveAttribute( 'src', /^https?:\/\//, {
			timeout: 30_000,
		} );

		await mediaProcessingUtils.waitForUploadQueueEmpty();

		await editor.openDocumentSettingsSidebar();
		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'tab', { name: 'Settings' } )
			.click();
		await expect(
			page.getByRole( 'combobox', { name: 'Resolution' } )
		).toBeVisible();

		await page.unroute( /\/wp\/v2\/media\/\d+\?/ );
	} );

	test( 'keeps the finalized attachment when a stale fetch resolves after finalize', async ( {
		page,
		editor,
		mediaProcessingUtils,
	} ) => {
		// See https://github.com/WordPress/gutenberg/issues/81844.
		// Hold the first attachment read, made mid-upload, so it is answered
		// with the pre-finalize record only after the editor has handled the
		// finalize response.
		let releaseStaleResponse;
		const staleResponseGate = new Promise( ( resolve ) => {
			releaseStaleResponse = resolve;
		} );
		/** @type {Promise<import('@playwright/test').APIResponse>|undefined} */
		let staleResponse;
		await page.route( /\/wp\/v2\/media\/\d+\?/, async ( route ) => {
			if ( route.request().method() !== 'GET' || staleResponse ) {
				await route.continue();
				return;
			}
			staleResponse = route.fetch();
			await staleResponseGate;
			await route.fulfill( { response: await staleResponse } );
		} );

		await page.evaluate( () => {
			window.wp.apiFetch.use( ( options, next ) => {
				const result = next( options );
				if ( options.path?.includes( '/finalize' ) ) {
					// A task, so `mediaFinalize` has acted on the response.
					result.then( () =>
						setTimeout( () => ( window.__finalizeHandled = true ) )
					);
				}
				return result;
			} );
		} );

		await editor.insertBlock( { name: 'core/image' } );
		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await mediaProcessingUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' ),
			'1024x768_e2e_test_image_size.jpeg'
		);

		await page.waitForFunction( () => window.__finalizeHandled );
		const staleBody = await ( await staleResponse ).json();
		expect( staleBody.media_details.sizes ).toEqual( {} );
		releaseStaleResponse();

		await mediaProcessingUtils.waitForUploadQueueEmpty();
		await editor.openDocumentSettingsSidebar();
		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'tab', { name: 'Settings' } )
			.click();
		await expect(
			page.getByRole( 'combobox', { name: 'Resolution' } )
		).toBeVisible();

		await page.unroute( /\/wp\/v2\/media\/\d+\?/ );
	} );
} );
