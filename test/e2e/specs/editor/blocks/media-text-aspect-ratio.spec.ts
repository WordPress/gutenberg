import path from 'node:path';
import type { FrameLocator, Page } from '@playwright/test';
import {
	test,
	expect,
	type Admin,
	type Editor,
	type RequestUtils,
} from '@wordpress/e2e-test-utils-playwright';

const IMAGE_SRC =
	'data:image/jpeg;base64,/9j/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=';

const TEST_IMAGE_PATH = path.join(
	'./assets',
	'1024x768_e2e_test_image_size.jpeg'
);

// Markup as saved before the aspect ratio support, without the
// `is-aspect-ratio-aware` class.
const LEGACY_BLOCK = `<!-- wp:media-text {"mediaType":"image"} -->
<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media"><img src="${ IMAGE_SRC }" alt="legacy"/></figure><div class="wp-block-media-text__content"><!-- wp:paragraph -->
<p>Legacy</p>
<!-- /wp:paragraph --></div></div>
<!-- /wp:media-text -->`;

// Markup as saved by the current version.
const CURRENT_BLOCK = `<!-- wp:media-text {"mediaType":"image"} -->
<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media is-aspect-ratio-aware"><img src="${ IMAGE_SRC }" alt="current"/></figure><div class="wp-block-media-text__content"><!-- wp:paragraph -->
<p>Current</p>
<!-- /wp:paragraph --></div></div>
<!-- /wp:media-text -->`;

// Markup as saved by the current version, with the style variation registered by
// the `media-text-style-variation` test plugin.
const VARIATION_BLOCK = `<!-- wp:media-text {"mediaType":"image","className":"is-style-tall"} -->
<div class="wp-block-media-text is-stacked-on-mobile is-style-tall"><figure class="wp-block-media-text__media is-aspect-ratio-aware"><img src="${ IMAGE_SRC }" alt="variation"/></figure><div class="wp-block-media-text__content"><!-- wp:paragraph -->
<p>Variation</p>
<!-- /wp:paragraph --></div></div>
<!-- /wp:media-text -->`;

// Sets a ratio for the Media & Text block type in Global Styles.
async function setGlobalStylesAspectRatio(
	requestUtils: RequestUtils,
	aspectRatio = '16/9'
) {
	const stylesPostId = await requestUtils.getCurrentThemeGlobalStylesPostId();
	await requestUtils.rest( {
		method: 'POST',
		path: `/wp/v2/global-styles/${ stylesPostId }`,
		data: {
			id: stylesPostId,
			styles: {
				blocks: {
					'core/media-text': {
						dimensions: { aspectRatio },
					},
				},
			},
		},
	} );
}

async function computedStyles( page: Page | FrameLocator, alt: string ) {
	return page.locator( `img[alt="${ alt }"]` ).evaluate( ( img ) => {
		const styles = window.getComputedStyle( img );
		const rect = img.getBoundingClientRect();
		return {
			objectFit: styles.objectFit,
			aspectRatio: styles.aspectRatio,
			boxRatio: rect.width / rect.height,
		};
	} );
}

// Publishes five blocks, as WordPress only lazy loads images after the first
// few, and opens the post. The last image is `image-5`.
async function visitPostWithLazyImage(
	{
		admin,
		editor,
		page,
		requestUtils,
	}: {
		admin: Admin;
		editor: Editor;
		page: Page;
		requestUtils: RequestUtils;
	},
	style?: object
) {
	const media = await requestUtils.uploadMedia( TEST_IMAGE_PATH );
	await admin.createNewPost();
	for ( let i = 1; i <= 5; i++ ) {
		await editor.insertBlock( {
			name: 'core/media-text',
			attributes: {
				mediaType: 'image',
				mediaId: media.id,
				mediaUrl: media.source_url,
				mediaAlt: `image-${ i }`,
				...( style && { style } ),
			},
		} );
	}
	const postId = await editor.publishPost();
	await page.goto( `/?p=${ postId }` );

	const image = page.getByRole( 'img', { name: 'image-5' } );
	await image.scrollIntoViewIfNeeded();
	await expect( image ).toHaveAttribute( 'loading', 'lazy' );
	await expect( image ).toHaveAttribute( 'sizes', /^auto/ );
}

test.describe( 'Media & Text aspect ratio', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.resetThemeGlobalStyles();
		await requestUtils.deleteAllPosts();
		await requestUtils.deleteAllMedia();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test.describe( 'saved markup', () => {
		test( 'leaves legacy blocks untouched when the post is re-saved', async ( {
			admin,
			editor,
		} ) => {
			await admin.createNewPost();
			await editor.setContent( LEGACY_BLOCK );

			const content = await editor.getEditedPostContent();

			// The deprecation matched, so the media wrapper keeps its original
			// class and the media keeps the default `object-fit`.
			expect( content ).toContain(
				'<figure class="wp-block-media-text__media">'
			);
			expect( content ).not.toContain( 'is-aspect-ratio-aware' );
			// The only difference is the ratio recorded in the block comment.
			expect( content ).toContain(
				'"style":{"dimensions":{"aspectRatio":"auto"}}'
			);
		} );

		test( 'hides the focal point when no ratio applies', async ( {
			admin,
			editor,
			page,
		} ) => {
			await admin.createNewPost();
			await editor.insertBlock( {
				name: 'core/media-text',
				attributes: { mediaType: 'image', mediaUrl: IMAGE_SRC },
			} );

			// Without a ratio on the block or in Global Styles, the media is
			// not cropped, so there is nothing for a focal point to position.
			await editor.openDocumentSettingsSidebar();
			const settings = page.getByRole( 'region', {
				name: 'Editor settings',
			} );
			await settings.getByRole( 'tab', { name: 'Settings' } ).click();
			await expect(
				settings.getByRole( 'checkbox', { name: 'Stack on mobile' } )
			).toBeVisible();
			await expect(
				settings.getByText( 'Focal point', { exact: true } )
			).toHaveCount( 0 );
		} );

		test( 'keeps the focal point when the ratio comes from Global Styles', async ( {
			admin,
			editor,
			page,
			requestUtils,
		} ) => {
			await setGlobalStylesAspectRatio( requestUtils );

			await admin.createNewPost();
			await editor.insertBlock( {
				name: 'core/media-text',
				attributes: {
					mediaType: 'image',
					mediaUrl: IMAGE_SRC,
					focalPoint: { x: 0.25, y: 0.75 },
				},
			} );

			// The ratio from Global Styles crops the media, so the focal point
			// picker is offered without a ratio on the block.
			await editor.openDocumentSettingsSidebar();
			const settings = page.getByRole( 'region', {
				name: 'Editor settings',
			} );
			await settings.getByRole( 'tab', { name: 'Settings' } ).click();
			await expect(
				settings.getByText( 'Focal point', { exact: true } ).first()
			).toBeVisible();

			const content = await editor.getEditedPostContent();

			expect( content ).toContain( 'is-aspect-ratio-aware' );
			expect( content ).toContain( 'object-position:25% 75%' );
			expect( content ).not.toContain( 'aspect-ratio:' );
		} );
	} );

	test( 'does not show a Global Styles ratio on a legacy block', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		await setGlobalStylesAspectRatio( requestUtils );
		await admin.createNewPost();
		await editor.setContent( `${ LEGACY_BLOCK }\n\n${ CURRENT_BLOCK }` );
		await editor.openDocumentSettingsSidebar();
		const settings = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		const aspectRatio = settings.getByRole( 'combobox', {
			name: 'Aspect ratio',
		} );
		const blocks = editor.canvas.getByRole( 'document', {
			name: 'Block: Media & Text',
		} );

		await editor.selectBlocks( blocks.first() );
		await settings.getByRole( 'tab', { name: 'Styles' } ).click();
		await expect( aspectRatio ).toHaveText( 'Original' );

		await editor.selectBlocks( blocks.last() );
		await settings.getByRole( 'tab', { name: 'Styles' } ).click();
		await expect( aspectRatio ).toHaveText( /16:9/ );
	} );

	test( 'does not crop a legacy block when its minimum height is set', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		await setGlobalStylesAspectRatio( requestUtils );
		await admin.createNewPost();
		await editor.setContent( LEGACY_BLOCK );
		await editor.selectBlocks(
			editor.canvas.getByRole( 'document', {
				name: 'Block: Media & Text',
			} )
		);
		await editor.openDocumentSettingsSidebar();
		const settings = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await settings.getByRole( 'tab', { name: 'Styles' } ).click();
		await settings
			.getByRole( 'button', { name: 'Dimensions options' } )
			.click();
		await page
			.getByRole( 'menuitemcheckbox', { name: 'Minimum height, show' } )
			.click();
		await page.keyboard.press( 'Escape' );
		await settings
			.getByRole( 'spinbutton', { name: 'Minimum height' } )
			.fill( '300' );

		await expect
			.poll( editor.getEditedPostContent )
			.toContain( 'min-height:300px' );
		expect( await computedStyles( editor.canvas, 'legacy' ) ).toMatchObject(
			{ aspectRatio: 'auto', objectFit: 'fill' }
		);
	} );

	test.describe( 'front end', () => {
		test( 'crops media when the ratio is set on the block', async ( {
			page,
			requestUtils,
		} ) => {
			const post = await requestUtils.createPost( {
				title: 'Aspect ratio on the block',
				content: `${ LEGACY_BLOCK }\n\n<!-- wp:media-text {"mediaType":"image","style":{"dimensions":{"aspectRatio":"16/9"}}} -->
<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media is-aspect-ratio-aware"><img src="${ IMAGE_SRC }" alt="current" class="has-aspect-ratio" style="aspect-ratio:16/9"/></figure><div class="wp-block-media-text__content"><!-- wp:paragraph -->
<p>Current</p>
<!-- /wp:paragraph --></div></div>
<!-- /wp:media-text -->`,
				status: 'publish',
				date_gmt: new Date().toISOString(),
			} );
			await page.goto( post.link );

			const current = await computedStyles( page, 'current' );
			expect( current.objectFit ).toBe( 'cover' );
			expect( current.boxRatio ).toBeCloseTo( 16 / 9, 1 );

			// Legacy markup in the same post is untouched.
			const legacy = await computedStyles( page, 'legacy' );
			expect( legacy.objectFit ).toBe( 'fill' );
			expect( legacy.aspectRatio ).toBe( 'auto' );
		} );

		test( 'crops media when the ratio is a number', async ( {
			admin,
			editor,
			page,
		} ) => {
			await admin.createNewPost();
			await editor.insertBlock( {
				name: 'core/media-text',
				attributes: {
					mediaType: 'image',
					mediaUrl: IMAGE_SRC,
					mediaAlt: 'numeric',
					style: { dimensions: { aspectRatio: 1.5 } },
				},
			} );
			const postId = await editor.publishPost();
			await page.goto( `/?p=${ postId }` );

			const { objectFit, boxRatio } = await computedStyles(
				page,
				'numeric'
			);
			expect( objectFit ).toBe( 'cover' );
			expect( boxRatio ).toBeCloseTo( 1.5, 1 );
		} );

		test( 'crops media when the ratio comes from Global Styles', async ( {
			page,
			requestUtils,
		} ) => {
			await setGlobalStylesAspectRatio( requestUtils );

			const post = await requestUtils.createPost( {
				title: 'Aspect ratio from Global Styles',
				content: `${ LEGACY_BLOCK }\n\n${ CURRENT_BLOCK }`,
				status: 'publish',
				date_gmt: new Date().toISOString(),
			} );
			await page.goto( post.link );

			// The ratio and the fit arrive together on current markup.
			const current = await computedStyles( page, 'current' );
			expect( current.aspectRatio ).toBe( '16 / 9' );
			expect( current.objectFit ).toBe( 'cover' );
			expect( current.boxRatio ).toBeCloseTo( 16 / 9, 1 );

			// Legacy markup gets neither, so it cannot be distorted.
			const legacy = await computedStyles( page, 'legacy' );
			expect( legacy.aspectRatio ).toBe( 'auto' );
			expect( legacy.objectFit ).toBe( 'fill' );
		} );

		test( 'does not crop a video in full screen', async ( {
			page,
			requestUtils,
		} ) => {
			const post = await requestUtils.createPost( {
				title: 'Video in full screen',
				content: `<!-- wp:media-text {"mediaType":"video"} -->
<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media is-aspect-ratio-aware"><video controls src="data:video/mp4;base64,"></video></figure><div class="wp-block-media-text__content"><!-- wp:paragraph -->
<p>Video</p>
<!-- /wp:paragraph --></div></div>
<!-- /wp:media-text -->`,
				status: 'publish',
				date_gmt: new Date().toISOString(),
			} );
			await page.goto( post.link );

			const video = page.locator( '.wp-block-media-text video' );
			await expect( video ).toHaveCSS( 'object-fit', 'cover' );
			await video.evaluate( ( element ) => element.requestFullscreen() );
			await expect( video ).toHaveCSS( 'object-fit', 'contain' );
		} );
	} );

	test.describe( '"Original" ratio', () => {
		const ORIGINAL_STYLE = { dimensions: { aspectRatio: 'auto' } };

		test( 'keeps the proportions of a lazy loaded image', async ( {
			admin,
			editor,
			page,
			requestUtils,
		} ) => {
			await visitPostWithLazyImage(
				{ admin, editor, page, requestUtils },
				ORIGINAL_STYLE
			);

			const { boxRatio } = await computedStyles( page, 'image-5' );
			expect( boxRatio ).toBeCloseTo( 1024 / 768, 1 );
		} );

		test( 'keeps the proportions of a lazy loaded image when set in Global Styles', async ( {
			admin,
			editor,
			page,
			requestUtils,
		} ) => {
			await setGlobalStylesAspectRatio( requestUtils, 'auto' );
			await visitPostWithLazyImage( {
				admin,
				editor,
				page,
				requestUtils,
			} );

			const { boxRatio } = await computedStyles( page, 'image-5' );
			expect( boxRatio ).toBeCloseTo( 1024 / 768, 1 );
		} );

		test( 'keeps the proportions of a lazy loaded image when set for mobile only', async ( {
			admin,
			editor,
			page,
			requestUtils,
		} ) => {
			await visitPostWithLazyImage(
				{ admin, editor, page, requestUtils },
				{
					dimensions: { aspectRatio: '16/9' },
					'@mobile': ORIGINAL_STYLE,
				}
			);

			const desktop = await computedStyles( page, 'image-5' );
			expect( desktop.boxRatio ).toBeCloseTo( 16 / 9, 1 );

			await page.setViewportSize( { width: 375, height: 800 } );
			const mobile = await computedStyles( page, 'image-5' );
			expect( mobile.boxRatio ).toBeCloseTo( 1024 / 768, 1 );
		} );

		test( 'overrides a Global Styles ratio on a featured image', async ( {
			admin,
			editor,
			page,
			requestUtils,
		} ) => {
			await setGlobalStylesAspectRatio( requestUtils );
			const media = await requestUtils.uploadMedia( TEST_IMAGE_PATH );
			await requestUtils.rest( {
				method: 'POST',
				path: `/wp/v2/media/${ media.id }`,
				data: { alt_text: 'featured' },
			} );
			const post = await requestUtils.createPost( {
				title: 'Original ratio on a featured image',
				status: 'publish',
				date_gmt: new Date().toISOString(),
			} );
			await requestUtils.rest( {
				method: 'POST',
				path: `/wp/v2/posts/${ post.id }`,
				data: { featured_media: media.id },
			} );

			await admin.editPost( post.id );
			await editor.insertBlock( {
				name: 'core/media-text',
				attributes: {
					mediaType: 'image',
					useFeaturedImage: true,
					style: ORIGINAL_STYLE,
				},
			} );

			// The editor and the front end render the featured image separately.
			await test.step( 'in the editor', async () => {
				await expect
					.poll( () => computedStyles( editor.canvas, 'featured' ) )
					.toMatchObject( {
						objectFit: 'fill',
						boxRatio: expect.closeTo( 1024 / 768, 1 ),
					} );
			} );

			await test.step( 'on the front end', async () => {
				await requestUtils.rest( {
					method: 'POST',
					path: `/wp/v2/posts/${ post.id }`,
					data: { content: await editor.getEditedPostContent() },
				} );
				await page.goto( post.link );
				await expect
					.poll( () => computedStyles( page, 'featured' ) )
					.toMatchObject( {
						objectFit: 'fill',
						boxRatio: expect.closeTo( 1024 / 768, 1 ),
					} );
			} );
		} );

		test( 'overrides a Global Styles ratio next to a ratio set for mobile only', async ( {
			admin,
			editor,
			page,
			requestUtils,
		} ) => {
			await setGlobalStylesAspectRatio( requestUtils );
			const media = await requestUtils.uploadMedia( TEST_IMAGE_PATH );

			await admin.createNewPost();
			await editor.insertBlock( {
				name: 'core/media-text',
				attributes: {
					mediaType: 'image',
					mediaId: media.id,
					mediaUrl: media.source_url,
					mediaAlt: 'mobile-ratio',
					style: {
						...ORIGINAL_STYLE,
						'@mobile': { dimensions: { aspectRatio: '1' } },
					},
				},
			} );
			// The editor and the front end generate this CSS separately.
			await expect
				.poll(
					async () =>
						(
							await computedStyles(
								editor.canvas,
								'mobile-ratio'
							)
						).boxRatio
				)
				.toBeCloseTo( 1024 / 768, 1 );

			const postId = await editor.publishPost();
			await page.goto( `/?p=${ postId }` );

			await expect
				.poll(
					async () =>
						( await computedStyles( page, 'mobile-ratio' ) )
							.boxRatio
				)
				.toBeCloseTo( 1024 / 768, 1 );

			await page.setViewportSize( { width: 375, height: 800 } );
			const mobile = await computedStyles( page, 'mobile-ratio' );
			expect( mobile.objectFit ).toBe( 'cover' );
			expect( mobile.boxRatio ).toBeCloseTo( 1, 1 );
		} );
	} );

	test.describe( 'style variation', () => {
		test.beforeAll( async ( { requestUtils } ) => {
			await requestUtils.activatePlugin(
				'gutenberg-test-media-text-style-variation'
			);
		} );

		test.afterAll( async ( { requestUtils } ) => {
			await requestUtils.deactivatePlugin(
				'gutenberg-test-media-text-style-variation'
			);
		} );

		test( 'crops media when the ratio comes from a style variation', async ( {
			admin,
			editor,
			page,
			requestUtils,
		} ) => {
			const post = await requestUtils.createPost( {
				title: 'Aspect ratio from a style variation',
				content: `${ CURRENT_BLOCK }\n\n${ VARIATION_BLOCK }`,
				status: 'publish',
				date_gmt: new Date().toISOString(),
			} );

			// The editor and the front end generate this CSS separately.
			await test.step( 'in the editor', async () => {
				await admin.editPost( post.id );
				await expect
					.poll( () => computedStyles( editor.canvas, 'variation' ) )
					.toMatchObject( {
						aspectRatio: '3 / 4',
						objectFit: 'cover',
						boxRatio: expect.closeTo( 3 / 4, 1 ),
					} );

				const current = await computedStyles(
					editor.canvas,
					'current'
				);
				expect( current.aspectRatio ).toBe( 'auto' );
			} );

			await test.step( 'on the front end', async () => {
				await page.goto( post.link );

				const variation = await computedStyles( page, 'variation' );
				expect( variation.aspectRatio ).toBe( '3 / 4' );
				expect( variation.objectFit ).toBe( 'cover' );
				expect( variation.boxRatio ).toBeCloseTo( 3 / 4, 1 );

				// A block without the variation keeps its own proportions.
				const current = await computedStyles( page, 'current' );
				expect( current.aspectRatio ).toBe( 'auto' );
			} );
		} );
	} );
} );
