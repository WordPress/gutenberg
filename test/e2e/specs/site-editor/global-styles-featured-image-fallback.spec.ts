import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const FIRST_IMAGE = 'https://example.org/first-image-in-content.jpg';

test.describe( 'Global Styles - Featured Image fallback', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.beforeEach( async ( { requestUtils } ) => {
		await requestUtils.resetThemeGlobalStyles();
		await requestUtils.deleteAllPosts();
		await requestUtils.deleteAllPages();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.resetThemeGlobalStyles();
		await requestUtils.deleteAllPosts();
		await requestUtils.deleteAllPages();
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'uses the first image in content in Query Loops when turned on in Global Styles', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		const imageBlock = `<!-- wp:image --><figure class="wp-block-image"><img src="${ FIRST_IMAGE }" alt="First image"/></figure><!-- /wp:image -->`;
		await requestUtils.createPost( {
			title: 'Post without a featured image',
			status: 'publish',
			content: imageBlock,
		} );
		// A Featured Image block outside a Query Loop, as on a single post.
		const singlePage = await requestUtils.createPage( {
			title: 'Single view',
			status: 'publish',
			content: `${ imageBlock }<!-- wp:post-featured-image /-->`,
		} );
		const loopPage = await requestUtils.createPage( {
			title: 'Query Loop page',
			status: 'publish',
			content:
				'<!-- wp:query {"query":{"perPage":1,"postType":"post","inherit":false}} --><div class="wp-block-query"><!-- wp:post-template --><!-- wp:post-featured-image /--><!-- /wp:post-template --></div><!-- /wp:query -->',
		} );
		const loopFeaturedImage = page.locator(
			`.wp-block-post-featured-image img[src="${ FIRST_IMAGE }"]`
		);

		// Off by default.
		await page.goto( loopPage.link );
		await expect( loopFeaturedImage ).toHaveCount( 0 );

		await admin.visitSiteEditor( {
			postId: 'emptytheme//index',
			postType: 'wp_template',
			canvas: 'edit',
		} );
		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Styles' } )
			.click();
		const settings = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await settings
			.getByRole( 'button', { name: 'Blocks & Elements' } )
			.click();
		await settings
			.getByRole( 'searchbox', { name: /Search/ } )
			.fill( 'Featured' );
		await settings
			.getByRole( 'button', { name: 'Featured Image', exact: true } )
			.click();

		// The control is optional, so it's added from the panel's menu.
		const toggle = settings.getByRole( 'switch', {
			name: 'Use first image in content',
		} );
		await expect( toggle ).toBeHidden();
		await settings
			.getByRole( 'button', { name: 'Display options' } )
			.click();
		await page
			.getByRole( 'menuitemcheckbox', { name: 'Fallback options' } )
			.click();
		await settings.getByRole( 'heading', { name: 'Display' } ).click();
		await expect( toggle ).not.toBeChecked();
		await toggle.click();
		await expect( toggle ).toBeChecked();

		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Save' } )
			.click();
		await page
			.getByRole( 'region', { name: 'Editor publish' } )
			.getByRole( 'button', { name: 'Save', exact: true } )
			.click();
		await expect(
			page.getByRole( 'button', { name: 'Dismiss this notice' } )
		).toBeVisible();

		// Only the new setting is saved, not the merged core and theme settings.
		const globalStylesId = await page.evaluate( () =>
			window.wp.data
				.select( 'core' )
				.__experimentalGetCurrentGlobalStylesId()
		);
		const userGlobalStyles = await requestUtils.rest< {
			settings: Record< string, unknown >;
		} >( {
			path: `/wp/v2/global-styles/${ globalStylesId }`,
			params: { context: 'edit' },
		} );
		expect( userGlobalStyles.settings ).toEqual( {
			blocks: {
				'core/post-featured-image': {
					featuredImageFallback: { useFirstImageFromPost: true },
				},
			},
		} );

		await page.goto( loopPage.link );
		await expect( loopFeaturedImage ).toHaveCount( 1 );

		// The editor picks the same image as the front end, including one
		// inserted by URL with no attachment. Post Template also renders a
		// hidden preview of the same post, hence the visible filter.
		await admin.editPost( loopPage.id );
		await expect(
			editor.canvas
				.locator(
					`.wp-block-post-featured-image img[src="${ FIRST_IMAGE }"]`
				)
				.filter( { visible: true } )
		).toHaveCount( 1 );

		// Outside a Query Loop the image already shows in the content, so the
		// setting leaves the Featured Image block empty instead of repeating it.
		await page.goto( singlePage.link );
		await expect(
			page.locator( `img[src="${ FIRST_IMAGE }"]` )
		).toHaveCount( 1 );
	} );
} );
