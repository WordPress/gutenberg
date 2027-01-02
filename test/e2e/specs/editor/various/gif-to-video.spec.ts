import path from 'path';
import fs from 'fs/promises';
import os from 'os';
import { randomUUID } from 'crypto';
import type { Locator, Page } from '@playwright/test';
import { test as base, expect } from '@wordpress/e2e-test-utils-playwright';

const ASSETS_DIR = path.join( __dirname, '..', '..', '..', 'assets' );

/**
 * Animated GIF fixture used for conversion tests.
 *
 * Deliberately uses odd width AND height (599x441): the avc/vp9 encoders
 * reject odd dimensions, so this fixture regression-guards the even-dimension
 * padding. Its size also makes the ImageDecoder track-ready race
 * (`completed` resolving before `tracks.ready`) reproducible, which an
 * even, tiny fixture did not catch.
 */
const ANIMATED_GIF_FIXTURE = '599x441_e2e_test_image_animated.gif';

/**
 * Long animated GIF fixture: 100x100 with 700 frames.
 *
 * Chosen so that `frame count × frame height` (70,000 px) exceeds libjpeg's
 * 65,500 px maximum image dimension while keeping the file tiny. Decoding
 * all frames produces one vertical strip image that no JPEG encoder can
 * save, which used to make the first-frame poster generation fail in a way
 * that hung the upload queue forever.
 * See https://github.com/WordPress/gutenberg/issues/80259.
 */
const LONG_ANIMATED_GIF_FIXTURE = '100x100_e2e_test_image_animated_long.gif';

interface Block {
	name: string;
	attributes: Record< string, unknown >;
}

interface AnimatedGifMedia {
	mime_type: string;
	source_url: string;
	media_details: {
		width: number;
		height: number;
		animated_video?: string;
		animated_video_poster?: string;
	};
}

declare global {
	interface Window {
		__clientSideMediaProcessing?: boolean;
	}
}

const test = base.extend< { gifToVideoUtils: GifToVideoUtils } >( {
	gifToVideoUtils: async ( { page }, use ) => {
		await use( new GifToVideoUtils( { page } ) );
	},
} );

/**
 * Shared utilities for the GIF-to-video e2e tests.
 */
class GifToVideoUtils {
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
			path.join( os.tmpdir(), 'gutenberg-test-gif-' )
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
	 * Wait for the editor's core-data copy of the attachment record to carry
	 * the sideloaded companion video. The block transform to the Video block
	 * matches synchronously against this record, so the "Video" entry only
	 * appears in the block switcher once it has resolved.
	 *
	 * @param attachmentId Attachment ID.
	 * @param timeout      Timeout in milliseconds.
	 */
	async waitForCompanionRecord( attachmentId: number, timeout = 30000 ) {
		await this.page.waitForFunction(
			( id ) =>
				!! window.wp.data
					.select( 'core' )
					.getEntityRecord( 'postType', 'attachment', id, {
						context: 'view',
					} )?.media_details?.animated_video,
			attachmentId,
			{ timeout }
		);
	}

	/**
	 * Skip this test if the GIF-to-video path is not active.
	 *
	 * The conversion requires:
	 *   - client-side media processing enabled globally,
	 *   - ImageDecoder (for GIF frame extraction), and
	 *   - VideoEncoder (WebCodecs encode).
	 *
	 * @param testInstance The test object.
	 */
	async skipIfGifConversionInactive(
		testInstance: Pick< typeof base, 'skip' >
	) {
		// This guard is intentionally conservative: it skips the test when any
		// required capability is absent. The crossOriginIsolated check is not a
		// runtime capability differentiator - client-side media already requires
		// Document Isolation Policy globally - but it confirms the test
		// environment is set up correctly before asserting conversion results.
		const isActive = await this.page.evaluate( () => {
			if ( ! window.__clientSideMediaProcessing ) {
				return false;
			}
			return (
				typeof ImageDecoder !== 'undefined' &&
				typeof VideoEncoder !== 'undefined' &&
				window.crossOriginIsolated === true
			);
		} );
		testInstance.skip(
			! isActive,
			'GIF-to-video conversion is not active in this environment (requires WebCodecs + cross-origin isolation)'
		);
	}
}

test.describe( 'Video conversion: animated GIF to video', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
	} );

	test.beforeEach( async ( { admin, gifToVideoUtils } ) => {
		await admin.createNewPost();
		await gifToVideoUtils.skipIfGifConversionInactive( test );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
	} );

	test( 'keeps the uploaded GIF as an Image block and offers an opt-in Video transform', async ( {
		editor,
		page,
		pageUtils,
		gifToVideoUtils,
		requestUtils,
	} ) => {
		// Wait for the editor to finish setting up the (empty) post before
		// inserting: an insert dispatched during setup is wiped by the
		// editor's initial blocks reset.
		await expect(
			editor.canvas.getByRole( 'document', { name: 'Add default block' } )
		).toBeVisible();

		// The GIF uploads as a normal image attachment and a transcoded
		// video companion is sideloaded into the attachment's
		// `animated_video` meta. The block is NOT swapped automatically:
		// converting is the author's explicit choice, offered as a block
		// transform to the Video block's "GIF" variation.
		await editor.insertBlock( { name: 'core/image' } );

		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		await gifToVideoUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' ),
			ANIMATED_GIF_FIXTURE
		);

		// Drain the full queue (parent GIF upload + companion video
		// sideload + TranscodeGif).
		await gifToVideoUtils.waitForUploadQueueEmpty( 60_000 );

		// The block stays an Image block pointing at the GIF; no automatic
		// swap to a Video block happens.
		const blocksAfterUpload = await page.evaluate( () =>
			window.wp.data
				.select( 'core/block-editor' )
				.getBlocks()
				.map( ( block: Block ) => ( {
					name: block.name,
					attributes: block.attributes,
				} ) )
		);
		expect(
			blocksAfterUpload.some(
				( block: Block ) => block.name === 'core/video'
			)
		).toBe( false );

		const uploadedImage = blocksAfterUpload.find(
			( block: Block ) => block.name === 'core/image'
		);
		expect( uploadedImage.attributes.url ).toMatch( /\.gif(\?.*)?$/i );

		// The underlying media is a GIF image attachment with a recorded
		// companion video (basename only) in its metadata.
		const attachmentId = uploadedImage.attributes.id;
		expect( attachmentId ).toBeDefined();

		// The companion is recorded in the attachment metadata slightly after
		// the upload queue drains, so poll for it rather than asserting once.
		let media!: AnimatedGifMedia;
		await expect
			.poll(
				async () => {
					media = await requestUtils.rest( {
						method: 'GET',
						path: `/wp/v2/media/${ attachmentId }`,
					} );
					return media.media_details?.animated_video;
				},
				{ timeout: 30_000 }
			)
			.toMatch( /\.(mp4|webm)$/i );

		expect( media.mime_type ).toBe( 'image/gif' );

		// Select the Image block and transform it to a Video block through
		// the block switcher. The transform only matches once the editor has
		// the attachment record with the companion video.
		await editor.canvas
			.locator( 'role=document[name="Block: Image"i]' )
			.click();
		await gifToVideoUtils.waitForCompanionRecord( attachmentId );

		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Image', exact: true } )
			.click();
		await page
			.getByRole( 'menu', { name: 'Image' } )
			.getByRole( 'menuitem', { name: 'Video', exact: true } )
			.click();

		// The block becomes a core/video block.
		await page.waitForFunction( () =>
			window.wp.data
				.select( 'core/block-editor' )
				.getBlocks()
				.some( ( block: Block ) => block.name === 'core/video' )
		);

		const videoBlock = await page.evaluate( () =>
			window.wp.data
				.select( 'core/block-editor' )
				.getBlocks()
				.find( ( block: Block ) => block.name === 'core/video' )
		);

		// It is the GIF variation: a muted, looping, autoplaying, inline
		// video with no controls, sourced from the converted companion.
		expect( videoBlock.attributes.controls ).toBe( false );
		expect( videoBlock.attributes.loop ).toBe( true );
		expect( videoBlock.attributes.autoplay ).toBe( true );
		expect( videoBlock.attributes.muted ).toBe( true );
		expect( videoBlock.attributes.playsInline ).toBe( true );
		expect( videoBlock.attributes.src ).toMatch( /\.(mp4|webm)(\?.*)?$/i );
		expect( videoBlock.attributes.id ).toBe( attachmentId );

		// The converted block carries the GIF's intrinsic dimensions so the
		// <video> has a stable aspect ratio from the first paint, matching
		// the source GIF.
		expect( videoBlock.attributes.width ).toBe( media.media_details.width );
		expect( videoBlock.attributes.height ).toBe(
			media.media_details.height
		);

		// Those dimensions must reach the rendered <video> as the width/height
		// attributes that give it a stable intrinsic size.
		const renderedVideo = editor.canvas.locator(
			'figure.wp-block-video video'
		);
		await expect( renderedVideo ).toHaveAttribute(
			'width',
			String( videoBlock.attributes.width )
		);
		await expect( renderedVideo ).toHaveAttribute(
			'height',
			String( videoBlock.attributes.height )
		);

		// The inline ratio holds the height while the poster and metadata load,
		// and `auto` applies it to the content box so a border does not shrink
		// the picture.
		await expect( renderedVideo ).toHaveCSS(
			'aspect-ratio',
			`auto ${ videoBlock.attributes.width } / ${ videoBlock.attributes.height }`
		);

		// There is deliberately no transform back to an Image block; undo is
		// the way back. A single undo restores the Image block showing the
		// original GIF.
		await pageUtils.pressKeys( 'primary+z' );

		await page.waitForFunction( () =>
			window.wp.data
				.select( 'core/block-editor' )
				.getBlocks()
				.every( ( block: Block ) => block.name !== 'core/video' )
		);

		const restoredImage = await page.evaluate( () =>
			window.wp.data
				.select( 'core/block-editor' )
				.getBlocks()
				.find( ( block: Block ) => block.name === 'core/image' )
		);
		expect( restoredImage.attributes.id ).toBe( attachmentId );
		expect( restoredImage.attributes.url ).toMatch( /\.gif(\?.*)?$/i );
	} );

	test( 'completes the upload of a long animated GIF and produces a single-frame poster', async ( {
		editor,
		page,
		gifToVideoUtils,
		requestUtils,
	} ) => {
		/*
		 * Regression test for
		 * https://github.com/WordPress/gutenberg/issues/80259: uploading a
		 * GIF whose frame count × height exceeds the 65,500 px JPEG
		 * dimension limit used to hang the upload forever. The poster
		 * generation decoded all frames as one tall strip, the JPEG save
		 * failed inside the image worker, and the failure never settled
		 * the upload queue, so the spinner never cleared.
		 */
		await expect(
			editor.canvas.getByRole( 'document', { name: 'Add default block' } )
		).toBeVisible();

		await editor.insertBlock( { name: 'core/image' } );

		const imageBlock = editor.canvas.locator(
			'role=document[name="Block: Image"i]'
		);
		await expect( imageBlock ).toBeVisible();

		await gifToVideoUtils.upload(
			imageBlock.locator( 'data-testid=form-file-upload-input' ),
			LONG_ANIMATED_GIF_FIXTURE
		);

		// The queue must drain: the parent GIF upload plus the companion
		// video and poster sideloads all complete. The regression hung
		// here forever. Kept below the test timeout so a hang fails here,
		// pointing at the queue, rather than as a generic test timeout.
		await gifToVideoUtils.waitForUploadQueueEmpty( 90_000 );

		const uploadedImage = await page.evaluate( () =>
			window.wp.data
				.select( 'core/block-editor' )
				.getBlocks()
				.find( ( block: Block ) => block.name === 'core/image' )
		);
		expect( uploadedImage.attributes.url ).toMatch( /\.gif(\?.*)?$/i );

		const attachmentId = uploadedImage.attributes.id;
		expect( attachmentId ).toBeDefined();

		// Both companions are recorded in the attachment metadata: the
		// converted video and its static poster.
		let media!: AnimatedGifMedia;
		await expect
			.poll(
				async () => {
					media = await requestUtils.rest( {
						method: 'GET',
						path: `/wp/v2/media/${ attachmentId }`,
					} );
					return media.media_details?.animated_video_poster;
				},
				{ timeout: 30_000 }
			)
			.toMatch( /\.jpe?g$/i );

		expect( media.media_details?.animated_video ).toMatch(
			/\.(mp4|webm)$/i
		);

		// The poster is a single frame with the GIF's own dimensions —
		// not a film strip of all frames stacked vertically.
		const posterUrl = new URL( media.source_url );
		posterUrl.pathname = posterUrl.pathname.replace(
			/[^/]+$/,
			media.media_details.animated_video_poster!
		);
		const posterDimensions = await page.evaluate( async ( url ) => {
			const blob = await ( await fetch( url ) ).blob();
			const bitmap = await window.createImageBitmap( blob );
			return { width: bitmap.width, height: bitmap.height };
		}, posterUrl.href );
		expect( posterDimensions ).toEqual( { width: 100, height: 100 } );
	} );
} );
