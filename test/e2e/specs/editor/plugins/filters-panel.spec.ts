import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const IMAGE_URL = '/wp-includes/images/w-logo-blue.png';

test.describe( 'Filters panel', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activatePlugin( 'gutenberg-test-filters-panel' );
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deactivatePlugin( 'gutenberg-test-filters-panel' );
	} );

	test( 'shows a filter control from a plugin next to Duotone', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/image',
			attributes: { url: IMAGE_URL },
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
		await expect( menu.getByRole( 'menuitemcheckbox' ) ).toHaveText( [
			'Duotone',
			'Motion blur',
		] );
		await menu
			.getByRole( 'menuitemcheckbox', { name: 'Motion blur' } )
			.click();
		await page.keyboard.press( 'Escape' );

		await editorSettings
			.getByRole( 'checkbox', { name: 'Motion blur' } )
			.check();

		// The plugin's SVG filter is in the canvas, and the image uses it.
		const image = editor.canvas.locator( '.wp-block-image img' );
		await expect( image ).toHaveCSS( 'filter', 'url("#e2e-motion-blur")' );
		await expect(
			editor.canvas.locator( 'filter#e2e-motion-blur' )
		).toBeAttached();

		// Reset all clears the plugin's attribute too.
		await filtersOptions.click();
		await page.getByRole( 'menuitem', { name: 'Reset all' } ).click();
		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [ { attributes: { motionBlur: false } } ] );
		await expect( image ).toHaveCSS( 'filter', 'none' );
		await expect(
			editor.canvas.locator( 'filter#e2e-motion-blur' )
		).not.toBeAttached();
	} );

	test( 'keeps the block colors when Duotone is set from the Filters panel', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/cover',
			attributes: {
				url: IMAGE_URL,
				style: { color: { text: '#ff0000' } },
			},
			innerBlocks: [
				{ name: 'core/paragraph', attributes: { content: 'Cover' } },
			],
		} );
		await editor.selectBlocks(
			editor.canvas.getByRole( 'document', { name: 'Block: Cover' } )
		);
		await editor.openDocumentSettingsSidebar();
		const editorSettings = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await editorSettings.getByRole( 'tab', { name: 'Styles' } ).click();

		await editorSettings.getByRole( 'button', { name: 'Duotone' } ).click();
		await page
			.getByRole( 'option', { name: 'Duotone: Grayscale' } )
			.click();
		await page.keyboard.press( 'Escape' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/cover',
				attributes: {
					style: {
						color: {
							text: '#ff0000',
							duotone: 'var:preset|duotone|grayscale',
						},
					},
				},
			},
		] );
	} );
} );
