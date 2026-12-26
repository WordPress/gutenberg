import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import type { Locator, Page } from '@playwright/test';
import { test as base, expect } from '@wordpress/e2e-test-utils-playwright';

const ASSETS_DIR = path.join( __dirname, '..', '..', '..', 'assets' );

/**
 * Small non-web-safe video fixture used for transcoding tests.
 *
 * An AV1 WebM clip. AV1 does not play on every device, so it is transcoded, and
 * Chromium can decode it without proprietary codecs.
 */
const VIDEO_FIXTURE = '160x120-transcode-test.webm';

/**
 * Shared utilities for the video transcoding e2e tests.
 */
class VideoTranscodingUtils {
	page: Page;

	constructor( { page }: { page: Page } ) {
		this.page = page;
	}

	/**
	 * Upload a fixture to the given input element. Copies the asset to a
	 * unique temp file to avoid cross-test collisions.
	 *
	 * @param inputElement File input locator.
	 * @param fileName     File name in the assets directory.
	 * @return Unique file name (without extension).
	 */
	async upload( inputElement: Locator, fileName: string ) {
		const tmpDirectory = await fs.mkdtemp(
			path.join( os.tmpdir(), 'gutenberg-test-video-' )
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
			() => {
				const items = ( window as any ).wp.data
					.select( 'core/upload-media' )
					.getItems();
				return items.length === 0;
			},
			undefined,
			{ timeout }
		);
	}

	/**
	 * Skip this test if client-side video transcoding is not active.
	 *
	 * @param testInstance      The test object.
	 * @param testInstance.skip Skips the test when its condition is true.
	 */
	async skipIfTranscodingInactive( testInstance: {
		skip: ( condition: boolean, description: string ) => void;
	} ) {
		const isActive = await this.page.evaluate( () => {
			if ( ! ( window as any ).__clientSideMediaProcessing ) {
				return false;
			}
			return (
				typeof VideoEncoder !== 'undefined' &&
				window.crossOriginIsolated === true
			);
		} );
		testInstance.skip(
			! isActive,
			'Client-side video transcoding is not active in this environment (requires WebCodecs + cross-origin isolation)'
		);
	}
}

const test = base.extend< { videoTranscodingUtils: VideoTranscodingUtils } >( {
	videoTranscodingUtils: async ( { page }, use ) => {
		await use( new VideoTranscodingUtils( { page } ) );
	},
} );

test.describe( 'Video transcoding: web-safe conversion', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.setGutenbergExperiments( [
			'gutenberg-video-transcoding',
		] );
		await requestUtils.deleteAllMedia();
	} );

	test.beforeEach( async ( { admin, videoTranscodingUtils } ) => {
		await admin.createNewPost();
		await videoTranscodingUtils.skipIfTranscodingInactive( test );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.setGutenbergExperiments( [] );
	} );

	test( 'transcodes a non-web-safe upload and plays the companion', async ( {
		editor,
		page,
		videoTranscodingUtils,
		requestUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/video' } );

		const videoBlock = editor.canvas.locator(
			'role=document[name="Block: Video"i]'
		);
		await expect( videoBlock ).toBeVisible();

		// Upload the WebM fixture. The original uploads as the attachment; a
		// transcoded MP4 companion is sideloaded and recorded in the
		// attachment metadata, and the block plays that companion.
		await videoTranscodingUtils.upload(
			videoBlock.locator( 'data-testid=form-file-upload-input' ),
			VIDEO_FIXTURE
		);

		// Drain the full queue (original upload + companion transcode +
		// sideload + finalize).
		await videoTranscodingUtils.waitForUploadQueueEmpty( 120_000 );

		const block = await page.evaluate( () =>
			( window as any ).wp.data
				.select( 'core/block-editor' )
				.getBlocks()
				.find( ( b: { name: string } ) => b.name === 'core/video' )
		);

		// The block plays the web-safe MP4 companion, not a blob URL.
		expect( block.attributes.id ).toBeDefined();
		expect( block.attributes.src ).toMatch( /\.mp4(\?.*)?$/i );
		expect( block.attributes.src ).not.toMatch( /^blob:/ );

		// The original upload is preserved as the attachment (still WebM),
		// with the transcoded companion recorded in its metadata.
		const media = await requestUtils.rest( {
			method: 'GET',
			path: `/wp/v2/media/${ block.attributes.id }`,
		} );

		expect( media.mime_type ).toBe( 'video/webm' );
		expect( typeof media.media_details.optimized_video ).toBe( 'string' );
		expect( media.media_details.optimized_video ).toMatch( /\.mp4$/i );
	} );

	test( 'toggles between the optimized companion and the original', async ( {
		editor,
		page,
		videoTranscodingUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/video' } );

		const videoBlock = editor.canvas.locator(
			'role=document[name="Block: Video"i]'
		);
		await expect( videoBlock ).toBeVisible();

		await videoTranscodingUtils.upload(
			videoBlock.locator( 'data-testid=form-file-upload-input' ),
			VIDEO_FIXTURE
		);

		await videoTranscodingUtils.waitForUploadQueueEmpty( 120_000 );

		const optimizedSrc = await page.evaluate(
			() =>
				( window as any ).wp.data
					.select( 'core/block-editor' )
					.getBlocks()
					.find( ( b: { name: string } ) => b.name === 'core/video' )
					.attributes.src
		);
		expect( optimizedSrc ).toMatch( /\.mp4(\?.*)?$/i );

		// Switch to the original upload via the toolbar control.
		await editor.canvas
			.locator( 'role=document[name="Block: Video"i]' )
			.click();
		await page
			.getByRole( 'button', { name: 'Use original video' } )
			.click();

		const originalSrc = await page.evaluate(
			() =>
				( window as any ).wp.data
					.select( 'core/block-editor' )
					.getBlocks()
					.find( ( b: { name: string } ) => b.name === 'core/video' )
					.attributes.src
		);
		expect( originalSrc ).toMatch( /\.webm(\?.*)?$/i );
	} );

	test( 'plays the companion when the video is picked from the Media Library', async ( {
		editor,
		page,
		videoTranscodingUtils,
	} ) => {
		// Upload once so a transcoded attachment exists in the library.
		await editor.insertBlock( { name: 'core/video' } );
		const videoBlocks = editor.canvas.locator(
			'role=document[name="Block: Video"i]'
		);
		await videoTranscodingUtils.upload(
			videoBlocks.first().locator( 'data-testid=form-file-upload-input' ),
			VIDEO_FIXTURE
		);
		await videoTranscodingUtils.waitForUploadQueueEmpty( 120_000 );

		// Pick that attachment from the library into a fresh block. The
		// library's selection object carries no `media_details`, so the
		// companion has to be looked up from the attachment record.
		await editor.insertBlock( { name: 'core/video' } );
		await videoBlocks
			.nth( 1 )
			.getByRole( 'button', { name: 'Media Library' } )
			.click();

		const modal = page.locator( '.media-modal' );
		await expect( modal ).toBeVisible();
		await modal.locator( '.attachment' ).first().click();
		await modal
			.getByRole( 'button', { name: 'Select', exact: true } )
			.click();

		await expect
			.poll( () =>
				page.evaluate(
					() =>
						( window as any ).wp.data
							.select( 'core/block-editor' )
							.getBlocks()
							.filter(
								( b: { name: string } ) =>
									b.name === 'core/video'
							)[ 1 ]?.attributes.src
				)
			)
			.toMatch( /\.mp4(\?.*)?$/i );
	} );
} );
