import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const IMAGE_URL = '/wp-includes/images/w-logo-blue.png';

test.describe( 'Registered SVG filters', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activatePlugin( 'gutenberg-test-svg-filters' );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deactivatePlugin( 'gutenberg-test-svg-filters' );
		await requestUtils.deleteAllPosts();
	} );

	test( 'combines Duotone and registered filters in the editor', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/image',
			attributes: {
				url: IMAGE_URL,
				style: { color: { duotone: 'var:preset|duotone|grayscale' } },
			},
		} );
		await editor.openDocumentSettingsSidebar();
		const editorSettings = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await editorSettings.getByRole( 'tab', { name: 'Styles' } ).click();

		const filtersOptions = editorSettings.getByRole( 'button', {
			name: 'Filters options',
		} );
		await filtersOptions.click();
		const menu = page.getByRole( 'menu', { name: 'Filters options' } );
		// Duotone has a value, so the menu offers to reset it.
		await expect(
			menu.getByRole( 'menuitem', { name: /Duotone/ } )
		).toBeVisible();
		await expect( menu.getByRole( 'menuitemcheckbox' ) ).toHaveText( [
			'Motion blur',
			'Grain',
		] );
		// Showing a filter applies it.
		await menu.getByRole( 'menuitemcheckbox', { name: 'Grain' } ).click();
		await menu
			.getByRole( 'menuitemcheckbox', { name: 'Motion blur' } )
			.click();
		await page.keyboard.press( 'Escape' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				attributes: {
					style: {
						filter: {
							svg: [
								'gutenberg-test/grain',
								'gutenberg-test/motion-blur',
							],
						},
					},
				},
			},
		] );

		// Duotone comes first, then the filters in registration order.
		const image = editor.canvas.locator( '.wp-block-image img' );
		await expect( image ).toHaveCSS(
			'filter',
			/^url\("#wp-duotone-grayscale"\) url\("#(wp-svg-filters-\d+)-0"\) url\("#\1-1"\)$/
		);
		await expect(
			editor.canvas.locator( 'filter[id$="-0"] feGaussianBlur' )
		).toBeAttached();
		await expect(
			editor.canvas.locator( 'filter[id$="-1"] feTurbulence' )
		).toBeAttached();

		await filtersOptions.click();
		await page.getByRole( 'menuitem', { name: 'Reset all' } ).click();
		await expect
			.poll(
				async () => ( await editor.getBlocks() )[ 0 ].attributes.style
			)
			.toBeUndefined();
		await expect( image ).toHaveCSS( 'filter', 'none' );
	} );

	test( 'combines Duotone and registered filters on the front end', async ( {
		page,
		requestUtils,
	} ) => {
		const { id } = await requestUtils.createPost( {
			title: 'SVG filters',
			status: 'publish',
			date_gmt: new Date().toISOString(),
			content: `<!-- wp:image {"style":{"color":{"duotone":"var:preset|duotone|grayscale"},"filter":{"svg":["gutenberg-test/motion-blur"]}}} -->
<figure class="wp-block-image"><img src="${ IMAGE_URL }" alt=""/></figure>
<!-- /wp:image -->`,
		} );
		await page.goto( `/?p=${ id }` );

		await expect( page.locator( '.wp-block-image img' ) ).toHaveCSS(
			'filter',
			'url("#wp-duotone-grayscale") url("#wp-svg-filter-gutenberg-test-motion-blur")'
		);
		await expect(
			page.locator( 'filter#wp-svg-filter-gutenberg-test-motion-blur' )
		).toBeAttached();
	} );
} );
