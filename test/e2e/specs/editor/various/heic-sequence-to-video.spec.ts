import path from 'path';
import fs from 'fs/promises';
import os from 'os';
import { randomUUID } from 'crypto';
import type { Locator, Page } from '@playwright/test';
import {
	test as base,
	expect,
	type Editor,
} from '@wordpress/e2e-test-utils-playwright';

const ASSETS_DIR = path.join( __dirname, '..', '..', '..', 'assets' );

/**
 * A real HEIF image sequence: 256x144, 25fps, 120 HEVC frames.
 *
 * Note the `.heic` extension. Exported Live Photos routinely look like
 * ordinary stills by name and MIME type, so this fixture also guards the
 * container sniffing that has to see past that.
 */
const IMAGE_SEQUENCE_FIXTURE = '256x144_e2e_test_image_sequence.heic';

/** An ordinary photo, for the tests that only need a companion recorded. */
const STILL_IMAGE_FIXTURE = '1024x768_e2e_test_image_size.jpeg';

/**
 * Asserts a block carries the Live photo playback signature: muted, looping
 * and inline, with neither controls nor autoplay, so it rests on its poster.
 *
 * @param attributes Video block attributes.
 */
function expectLivePhotoPlayback( attributes: Record< string, unknown > ) {
	expect( attributes ).toMatchObject( {
		controls: false,
		loop: true,
		muted: true,
		playsInline: true,
	} );
	expect( attributes.autoplay ).toBeFalsy();
}

/**
 * Shared utilities for the image-sequence e2e tests.
 */
class ImageSequenceUtils {
	page: Page;

	constructor( { page }: { page: Page } ) {
		this.page = page;
	}

	/**
	 * Upload a file to the given input element.
	 * Copies the asset to a unique temp file to avoid cross-test collisions.
	 *
	 * @param inputElement File input locator.
	 * @param fileName     File name in the assets directory.
	 * @return Unique file name (without extension).
	 */
	async upload( inputElement: Locator, fileName: string ) {
		const tmpDirectory = await fs.mkdtemp(
			path.join( os.tmpdir(), 'gutenberg-test-sequence-' )
		);
		const uniqueName = randomUUID();
		const extension = path.extname( fileName );
		const tmpFileName = path.join( tmpDirectory, uniqueName + extension );
		await fs.copyFile( path.join( ASSETS_DIR, fileName ), tmpFileName );
		await inputElement.setInputFiles( tmpFileName );
		return uniqueName;
	}

	/**
	 * Wait for the upload-media store queue to drain.
	 *
	 * @param timeout Timeout in milliseconds.
	 */
	async waitForUploadQueueEmpty( timeout = 120000 ) {
		await this.page.waitForFunction(
			() =>
				( window as any ).wp.data
					.select( 'core/upload-media' )
					.getItems().length === 0,
			undefined,
			{ timeout }
		);
	}

	/**
	 * Returns the blocks currently in the canvas.
	 *
	 * @return Blocks.
	 */
	async getBlocks(): Promise<
		Array< { name: string; attributes: Record< string, any > } >
	> {
		return this.page.evaluate( () =>
			( window as any ).wp.data
				.select( 'core/block-editor' )
				.getBlocks()
				.map( ( block: { name: string; attributes: unknown } ) => ( {
					name: block.name,
					attributes: block.attributes,
				} ) )
		);
	}

	/**
	 * Wait until the canvas holds exactly the given block names.
	 *
	 * Asserts against the editor store rather than the DOM: the converted
	 * block's <video> points at a companion file that the test fixtures never
	 * actually create, so waiting for it to paint would be waiting for
	 * something that cannot happen.
	 *
	 * @param names   Expected block names, in order.
	 * @param timeout Timeout in milliseconds.
	 */
	async waitForBlockNames( names: string[], timeout = 30000 ) {
		await this.page.waitForFunction(
			( expected ) => {
				const actual = ( window as any ).wp.data
					.select( 'core/block-editor' )
					.getBlocks()
					.map( ( block: { name: string } ) => block.name );
				return (
					actual.length === expected.length &&
					actual.every(
						( name: string, i: number ) => name === expected[ i ]
					)
				);
			},
			names,
			{ timeout }
		);
	}

	/**
	 * Whether the browser can decode HEVC image sequences.
	 *
	 * The conversion needs client-side media processing plus a platform HEVC
	 * decoder, which CI's Linux Chromium does not have.
	 *
	 * @return Whether an uploaded sequence is converted.
	 */
	async isSequenceConversionActive(): Promise< boolean > {
		return this.page.evaluate( async () => {
			if (
				! ( window as any ).__clientSideMediaProcessing ||
				typeof VideoDecoder === 'undefined' ||
				typeof VideoEncoder === 'undefined' ||
				window.crossOriginIsolated !== true
			) {
				return false;
			}
			try {
				const { supported } = await VideoDecoder.isConfigSupported( {
					codec: 'hvc1.1.6.L93.B0',
					codedWidth: 256,
					codedHeight: 144,
				} );
				return !! supported;
			} catch {
				return false;
			}
		} );
	}

	/**
	 * Skip this test unless the browser can decode HEVC image sequences.
	 *
	 * Tests that only need the editor behavior use the companion test plugin
	 * instead of this guard.
	 *
	 * @param testInstance      The test object.
	 * @param testInstance.skip Skips the test when its condition is true.
	 */
	async skipIfSequenceConversionInactive( testInstance: {
		skip: ( condition: boolean, description: string ) => void;
	} ) {
		testInstance.skip(
			! ( await this.isSequenceConversionActive() ),
			'HEVC sequence conversion is not active in this environment (requires a platform HEVC decoder + cross-origin isolation)'
		);
	}
}

const test = base.extend< { sequenceUtils: ImageSequenceUtils } >( {
	sequenceUtils: async ( { page }, use ) => {
		await use( new ImageSequenceUtils( { page } ) );
	},
} );

test.describe( 'Video conversion: HEIC/HEIF image sequence', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
	} );

	test.describe( 'conversion', () => {
		test.beforeEach( async ( { admin, sequenceUtils } ) => {
			await admin.createNewPost();
			await sequenceUtils.skipIfSequenceConversionInactive( test );
		} );

		test( 'uploads a still image and plays its motion as a Live photo', async ( {
			editor,
			sequenceUtils,
			requestUtils,
		} ) => {
			// Wait for the editor to finish setting up the (empty) post before
			// inserting: an insert dispatched during setup is wiped by the
			// editor's initial blocks reset.
			await expect(
				editor.canvas.getByRole( 'document', {
					name: 'Add default block',
				} )
			).toBeVisible();

			await editor.insertBlock( { name: 'core/image' } );

			const imageBlock = editor.canvas.locator(
				'role=document[name="Block: Image"i]'
			);
			await expect( imageBlock ).toBeVisible();

			await sequenceUtils.upload(
				imageBlock.locator( 'data-testid=form-file-upload-input' ),
				IMAGE_SEQUENCE_FIXTURE
			);

			// Drains the still upload, the source_original sideload, and the
			// companion video transcode.
			await sequenceUtils.waitForUploadQueueEmpty( 120_000 );

			// The block becomes a Live photo video once the companion lands.
			await sequenceUtils.waitForBlockNames( [ 'core/video' ] );

			const blocks = await sequenceUtils.getBlocks();
			expect( blocks[ 0 ].name ).toBe( 'core/video' );
			expectLivePhotoPlayback( blocks[ 0 ].attributes );
			expect( blocks[ 0 ].attributes.src ).toMatch( /\.(mp4|webm)$/i );

			// The attachment itself is the still image, with the motion stored
			// beside it and the user's original file preserved.
			const media = await requestUtils.rest( {
				method: 'GET',
				path: `/wp/v2/media/${ blocks[ 0 ].attributes.id }`,
			} );
			expect( media.mime_type ).toBe( 'image/jpeg' );
			expect( media.media_details.animated_video ).toMatch(
				/\.(mp4|webm)$/i
			);
			// The user's own .heic is kept beside the still it was decoded
			// from, under the key the still-HEIC flow already uses.
			expect( media.media_details.source_image ).toMatch( /\.heic$/i );

			// The still is the poster, so the video rests on the frame the
			// media library shows.
			expect( blocks[ 0 ].attributes.poster ).toBe( media.source_url );
		} );

		test( 'shows the still at the size of the video it becomes', async ( {
			editor,
			page,
			sequenceUtils,
		} ) => {
			// Hold the companion video so the still stays on screen.
			let releaseSideloads = () => {};
			const sideloadsReleased = new Promise< void >( ( resolve ) => {
				releaseSideloads = resolve;
			} );
			await page.route( /sideload/, async ( route ) => {
				await sideloadsReleased;
				await route.continue();
			} );

			await expect(
				editor.canvas.getByRole( 'document', {
					name: 'Add default block',
				} )
			).toBeVisible();
			await editor.insertBlock( { name: 'core/image' } );
			const imageBlock = editor.canvas.getByRole( 'document', {
				name: 'Block: Image',
			} );
			await sequenceUtils.upload(
				imageBlock.getByTestId( 'form-file-upload-input' ),
				IMAGE_SEQUENCE_FIXTURE
			);

			const still = imageBlock.locator( 'img[src^="http"]' );
			await expect( still ).toBeVisible();
			const stillBox = await still.boundingBox();

			releaseSideloads();
			await sequenceUtils.waitForBlockNames( [ 'core/video' ] );
			const video = editor.canvas
				.getByRole( 'document', { name: 'Block: Video' } )
				.locator( 'video' );
			await expect( video ).toBeVisible();
			const videoBox = await video.boundingBox();

			expect( stillBox!.width ).toBeCloseTo( videoBox!.width, 0 );
			expect( stillBox!.height ).toBeCloseTo( videoBox!.height, 0 );
		} );
	} );

	test( 'fills the content width while the upload has no preview', async ( {
		admin,
		editor,
		page,
		sequenceUtils,
	} ) => {
		await admin.createNewPost();
		await expect(
			editor.canvas.getByRole( 'document', {
				name: 'Add default block',
			} )
		).toBeVisible();
		await editor.insertBlock( { name: 'core/image' } );
		const imageBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Image',
		} );
		const emptyBox = await imageBlock.boundingBox();

		// Hold the upload so the block keeps its placeholder.
		let releaseUpload = () => {};
		const uploadReleased = new Promise< void >( ( resolve ) => {
			releaseUpload = resolve;
		} );
		await page.route( /wp(\/|%2F)v2(\/|%2F)media/, async ( route ) => {
			if ( route.request().method() === 'POST' ) {
				await uploadReleased;
			}
			await route.continue();
		} );

		await sequenceUtils.upload(
			imageBlock.getByTestId( 'form-file-upload-input' ),
			IMAGE_SEQUENCE_FIXTURE
		);

		// Browsers other than Safari cannot show the file itself.
		const placeholder = imageBlock.locator(
			'.wp-block-image__placeholder'
		);
		await expect( placeholder ).toBeVisible();
		await expect
			.poll( async () => ( await placeholder.boundingBox() )?.width )
			.toBeCloseTo( emptyBox!.width, 0 );

		releaseUpload();
		await sequenceUtils.waitForUploadQueueEmpty();
	} );

	test( 'finishes the upload with the original file when the browser cannot decode it', async ( {
		admin,
		editor,
		page,
		sequenceUtils,
	} ) => {
		await admin.createNewPost();
		test.skip(
			await sequenceUtils.isSequenceConversionActive(),
			'This browser decodes HEVC, so the sequence is converted.'
		);
		await expect(
			editor.canvas.getByRole( 'document', {
				name: 'Add default block',
			} )
		).toBeVisible();
		await editor.insertBlock( { name: 'core/image' } );
		await sequenceUtils.upload(
			editor.canvas
				.getByRole( 'document', { name: 'Block: Image' } )
				.getByTestId( 'form-file-upload-input' ),
			IMAGE_SEQUENCE_FIXTURE
		);

		await expect
			.poll( async () => ( await sequenceUtils.getBlocks() )[ 0 ] )
			.toMatchObject( {
				name: 'core/image',
				attributes: {
					id: expect.any( Number ),
					url: expect.stringMatching( /^http.+\.\w+$/ ),
				},
			} );

		// A server that can read HEIC converts it, and then all is well.
		const [ { attributes } ] = await sequenceUtils.getBlocks();
		await expect(
			page
				.getByTestId( 'snackbar' )
				.filter( { hasText: 'may not display in most browsers' } )
		).toBeVisible( {
			visible: /\.heic$/.test( String( attributes.url ) ),
		} );
	} );

	test.describe( 'editor behavior', () => {
		// Recording a companion on an ordinary upload reproduces the state the
		// conversion leaves behind, so these run everywhere, including on CI
		// where no HEVC decoder exists.
		test.beforeEach( async ( { admin, requestUtils } ) => {
			await requestUtils.activatePlugin(
				'gutenberg-test-live-photo-companion'
			);
			await admin.createNewPost();
		} );

		test.afterEach( async ( { requestUtils } ) => {
			await requestUtils.deactivatePlugin(
				'gutenberg-test-live-photo-companion'
			);
		} );

		/**
		 * Uploads the still fixture into an Image block and waits for the
		 * automatic conversion to a Live photo.
		 *
		 * @param fixtures               Playwright fixtures.
		 * @param fixtures.editor        Editor utils.
		 * @param fixtures.sequenceUtils Sequence utils.
		 */
		async function uploadAndConvert( {
			editor,
			sequenceUtils,
		}: {
			editor: Editor;
			sequenceUtils: ImageSequenceUtils;
		} ) {
			await expect(
				editor.canvas.getByRole( 'document', {
					name: 'Add default block',
				} )
			).toBeVisible();

			await editor.insertBlock( { name: 'core/image' } );

			const imageBlock = editor.canvas.locator(
				'role=document[name="Block: Image"i]'
			);
			await expect( imageBlock ).toBeVisible();

			await sequenceUtils.upload(
				imageBlock.locator( 'data-testid=form-file-upload-input' ),
				STILL_IMAGE_FIXTURE
			);
			await sequenceUtils.waitForUploadQueueEmpty( 60_000 );

			await sequenceUtils.waitForBlockNames( [ 'core/video' ] );
		}

		test( 'converts to a Live photo once the companion is recorded', async ( {
			editor,
			sequenceUtils,
		} ) => {
			await uploadAndConvert( { editor, sequenceUtils } );

			const blocks = await sequenceUtils.getBlocks();
			expect( blocks[ 0 ].name ).toBe( 'core/video' );
			expectLivePhotoPlayback( blocks[ 0 ].attributes );
		} );

		test( 'plays on hover on the front end, and only there', async ( {
			editor,
			page,
			sequenceUtils,
		} ) => {
			await uploadAndConvert( { editor, sequenceUtils } );

			const postId = await editor.publishPost();
			await page.goto( `/?p=${ postId }` );

			// The behavior is wired up at render time, so the saved markup
			// carries the directives without a block deprecation.
			const video = page.locator( 'figure.wp-block-video video' );
			await expect( video ).toHaveAttribute(
				'data-wp-interactive',
				'core/video'
			);
			await expect( video ).toHaveAttribute(
				'data-wp-on--pointerenter',
				'actions.handleLivePhoto'
			);
			// A touch screen has no hover, so a tap plays it instead.
			await expect( video ).toHaveAttribute(
				'data-wp-on--click',
				'actions.handleLivePhoto'
			);
			// Reachable without a pointer.
			await expect( video ).toHaveAttribute( 'tabindex', '0' );
			// It rests on the still: autoplay would make it an animation.
			await expect( video ).not.toHaveAttribute( 'autoplay', /.*/ );
			await expect( video ).toHaveAttribute( 'poster', /.+/ );
		} );

		test( 'leaves an ordinary video page without the extra script', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( {
				name: 'core/video',
				attributes: {
					src: 'https://example.com/video.mp4',
					controls: true,
				},
			} );

			const postId = await editor.publishPost();
			await page.goto( `/?p=${ postId }` );

			await expect(
				page.locator( 'figure.wp-block-video video' )
			).not.toHaveAttribute( 'data-wp-interactive', /.*/ );
			expect( await page.content() ).not.toContain(
				'block-library/video/view'
			);
		} );

		test( 'undo restores the still image and leaves it alone', async ( {
			editor,
			pageUtils,
			sequenceUtils,
		} ) => {
			await uploadAndConvert( { editor, sequenceUtils } );

			await pageUtils.pressKeys( 'primary+z' );

			await sequenceUtils.waitForBlockNames( [ 'core/image' ] );

			/*
			 * The companion is still recorded, so without a guard the effect
			 * would convert again and the author could never get back to the
			 * still. Interacting with the restored block gives it every chance
			 * to do so before the assertion.
			 */
			await editor.canvas
				.locator( 'role=document[name="Block: Image"i]' )
				.click();

			const blocks = await sequenceUtils.getBlocks();
			expect( blocks[ 0 ].name ).toBe( 'core/image' );
		} );

		test( 'turns back into an Image block from the toolbar', async ( {
			editor,
			page,
			sequenceUtils,
		} ) => {
			await uploadAndConvert( { editor, sequenceUtils } );

			await page
				.getByRole( 'button', { name: 'Display as still image' } )
				.click();

			await sequenceUtils.waitForBlockNames( [ 'core/image' ] );

			// The attachment still has its motion, and the block is selected, so
			// this is where it would convert straight back.
			await editor.openDocumentSettingsSidebar();
			await expect(
				page
					.getByRole( 'region', { name: 'Editor settings' } )
					.getByRole( 'checkbox', { name: 'Display as still image' } )
			).toBeChecked();
			const blocks = await sequenceUtils.getBlocks();
			expect( blocks[ 0 ].name ).toBe( 'core/image' );
		} );

		test( 'leaves an Image block already showing the still alone', async ( {
			editor,
			page,
			requestUtils,
			sequenceUtils,
		} ) => {
			const media = await requestUtils.uploadMedia(
				path.join( ASSETS_DIR, STILL_IMAGE_FIXTURE )
			);
			await editor.insertBlock( {
				name: 'core/image',
				attributes: {
					id: media.id,
					url: media.source_url,
					alt: 'A dog in the snow',
					href: 'https://example.com/',
					linkDestination: 'custom',
				},
			} );

			// Shown once the block knows the attachment has motion.
			await editor.openDocumentSettingsSidebar();
			await expect(
				page
					.getByRole( 'region', { name: 'Editor settings' } )
					.getByRole( 'checkbox', { name: 'Display as still image' } )
			).toBeChecked();

			const blocks = await sequenceUtils.getBlocks();
			expect( blocks[ 0 ] ).toMatchObject( {
				name: 'core/image',
				attributes: {
					alt: 'A dog in the snow',
					href: 'https://example.com/',
				},
			} );
		} );

		test( 'offers no still image for an ordinary video that plays the same way', async ( {
			editor,
			page,
			requestUtils,
		} ) => {
			// Any attachment without a companion will do: the block only has
			// to find out that it has none.
			await requestUtils.deactivatePlugin(
				'gutenberg-test-live-photo-companion'
			);
			const media = await requestUtils.uploadMedia(
				path.join( ASSETS_DIR, STILL_IMAGE_FIXTURE )
			);
			const recordLoaded = page.waitForResponse( ( response ) =>
				decodeURIComponent( response.url() ).includes(
					`/wp/v2/media/${ media.id }`
				)
			);
			await editor.insertBlock( {
				name: 'core/video',
				attributes: {
					id: media.id,
					src: 'https://example.com/video.mp4',
					controls: false,
					loop: true,
					muted: true,
					playsInline: true,
				},
			} );
			await recordLoaded;
			await editor.openDocumentSettingsSidebar();
			const settings = page.getByRole( 'region', {
				name: 'Editor settings',
			} );
			await settings
				.getByRole( 'tab', { name: 'Settings', exact: true } )
				.click();

			await expect(
				settings.getByRole( 'button', { name: 'Set poster image' } )
			).toBeVisible();
			await expect(
				page.getByRole( 'button', { name: 'Display as still image' } )
			).toBeHidden();
		} );

		test( 'offers a still frame picker in place of the poster control', async ( {
			editor,
			page,
			sequenceUtils,
		} ) => {
			await uploadAndConvert( { editor, sequenceUtils } );
			await editor.openDocumentSettingsSidebar();

			const settings = page.getByRole( 'region', {
				name: 'Editor settings',
			} );
			// The block's Media panel puts the inspector on its Content tab.
			await settings
				.getByRole( 'tab', { name: 'Settings', exact: true } )
				.click();
			await expect(
				settings.getByRole( 'button', { name: 'Still frame' } )
			).toBeVisible();
			// The poster of a Live photo is a frame of its own motion.
			await expect(
				settings.getByRole( 'button', {
					name: 'Edit or replace the poster image.',
				} )
			).toBeHidden();
		} );

		test( 'keeps a picked still frame when switching between still and live', async ( {
			editor,
			page,
			sequenceUtils,
		} ) => {
			await uploadAndConvert( { editor, sequenceUtils } );

			// Stand in for a frame picked in the Still frame panel, which
			// needs a playable companion the fixtures do not provide.
			const pickedFrame = await page.evaluate( () => {
				const { getBlocks } = ( window as any ).wp.data.select(
					'core/block-editor'
				);
				const [ block ] = getBlocks();
				const frame = block.attributes.poster.replace(
					/\.(\w+)$/,
					'-still.$1'
				);
				( window as any ).wp.data
					.dispatch( 'core/block-editor' )
					.updateBlockAttributes( block.clientId, { poster: frame } );
				return frame;
			} );

			await page
				.getByRole( 'button', { name: 'Display as still image' } )
				.click();
			await sequenceUtils.waitForBlockNames( [ 'core/image' ] );

			let blocks = await sequenceUtils.getBlocks();
			expect( blocks[ 0 ].attributes.url ).toBe( pickedFrame );

			await editor.openDocumentSettingsSidebar();
			// Not uncheck(): clearing it replaces the block, so the checkbox
			// is gone before its state could be verified.
			await page
				.getByRole( 'region', { name: 'Editor settings' } )
				.getByRole( 'checkbox', { name: 'Display as still image' } )
				.click();
			await sequenceUtils.waitForBlockNames( [ 'core/video' ] );

			blocks = await sequenceUtils.getBlocks();
			expect( blocks[ 0 ].attributes.poster ).toBe( pickedFrame );
		} );

		test( 'leaves gallery images alone, since a gallery only holds images', async ( {
			editor,
			sequenceUtils,
		} ) => {
			await expect(
				editor.canvas.getByRole( 'document', {
					name: 'Add default block',
				} )
			).toBeVisible();

			await editor.insertBlock( { name: 'core/gallery' } );

			const galleryBlock = editor.canvas.locator(
				'role=document[name="Block: Gallery"i]'
			);
			await expect( galleryBlock ).toBeVisible();

			await sequenceUtils.upload(
				galleryBlock.locator( 'data-testid=form-file-upload-input' ),
				STILL_IMAGE_FIXTURE
			);
			await sequenceUtils.waitForUploadQueueEmpty( 60_000 );

			// The uploaded image is what the effect would act on, so select it
			// before asserting that nothing converted.
			await editor.canvas
				.locator( 'role=document[name="Block: Image"i]' )
				.first()
				.click();

			const blocks = await sequenceUtils.getBlocks();
			expect( blocks[ 0 ].name ).toBe( 'core/gallery' );
			expect( await editor.getEditedPostContent() ).not.toContain(
				'wp:video'
			);
		} );
	} );
} );
