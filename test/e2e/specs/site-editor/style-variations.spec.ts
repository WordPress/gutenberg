import type { Page } from '@playwright/test';
import { test as base, expect } from '@wordpress/e2e-test-utils-playwright';

const test = base.extend< {
	siteEditorStyleVariations: SiteEditorStyleVariations;
} >( {
	siteEditorStyleVariations: async ( { page }, use ) => {
		await use( new SiteEditorStyleVariations( { page } ) );
	},
} );

test.describe( 'Global styles variations', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme(
			'gutenberg-test-themes/style-variations'
		);
		// Ensure a clean slate so the "Default" variation is detected as active,
		// independent of any global styles a prior spec saved for this theme.
		await requestUtils.resetThemeGlobalStyles();
		await requestUtils.deleteAllTemplates( 'wp_template' );
		await requestUtils.deleteAllTemplates( 'wp_template_part' );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.deleteAllTemplates( 'wp_template' ),
			requestUtils.deleteAllTemplates( 'wp_template_part' ),
			requestUtils.resetThemeGlobalStyles(),
		] );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'should have three variations available with the first one being active', async ( {
		admin,
		page,
		siteEditorStyleVariations,
	} ) => {
		await admin.visitSiteEditor( {
			postId: 'gutenberg-test-themes/style-variations//index',
			postType: 'wp_template',
			canvas: 'edit',
		} );

		await siteEditorStyleVariations.browseStyles();

		// TODO: instead of locating these elements by class,
		//  we could update the source code to group them in a <section> or other container,
		//  then add `aria-labelledby` and `aria-describedby` etc to provide accessible information,
		const variations = page.locator( '.global-styles-ui-variations_item' );

		await expect( variations ).toHaveCount( 3 );

		await expect( variations.first() ).toHaveAttribute(
			'aria-current',
			'true'
		);
		await expect( variations.nth( 1 ) ).toHaveAttribute(
			'aria-current',
			'false'
		);
		await expect( variations.nth( 2 ) ).toHaveAttribute(
			'aria-current',
			'false'
		);
	} );

	test( 'should apply preset colors and font sizes in a variation', async ( {
		admin,
		page,
		siteEditorStyleVariations,
	} ) => {
		await admin.visitSiteEditor( {
			postId: 'gutenberg-test-themes/style-variations//index',
			postType: 'wp_template',
			canvas: 'edit',
		} );
		await siteEditorStyleVariations.browseStyles();
		await page.getByRole( 'button', { name: 'pink' } ).click();
		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Back', exact: true } )
			.click();
		await page.getByRole( 'button', { name: 'Background styles' } ).click();

		await expect(
			page.locator(
				'role=button[name="Color"i] >> .component-color-indicator'
			)
		).toHaveCSS( 'background', /rgb\(202, 105, 211\)/ );

		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Back', exact: true } )
			.click();
		await page.getByRole( 'button', { name: 'Typography' } ).click();
		await page.getByRole( 'button', { name: 'Text', exact: true } ).click();

		await expect(
			page.locator(
				'role=button[name="Color"i] >> .component-color-indicator'
			)
		).toHaveCSS( 'background', /rgb\(74, 7, 74\)/ );

		await expect(
			page.locator( 'role=radio[name="Medium"i]' )
		).toHaveAttribute( 'aria-checked', 'true' );
	} );

	test( 'should apply custom colors and font sizes in a variation', async ( {
		admin,
		page,
		siteEditorStyleVariations,
	} ) => {
		await admin.visitSiteEditor( {
			postId: 'gutenberg-test-themes/style-variations//index',
			postType: 'wp_template',
			canvas: 'edit',
		} );
		await siteEditorStyleVariations.browseStyles();
		await page.getByRole( 'button', { name: 'yellow' } ).click();
		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Back', exact: true } )
			.click();
		await page.getByRole( 'button', { name: 'Background styles' } ).click();

		await expect(
			page.locator(
				'role=button[name="Color"i] >> .component-color-indicator'
			)
		).toHaveCSS( 'background', /rgb\(255, 239, 11\)/ );

		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Back', exact: true } )
			.click();
		await page.getByRole( 'button', { name: 'Typography' } ).click();
		await page.getByRole( 'button', { name: 'Text', exact: true } ).click();

		await expect(
			page.locator(
				'role=button[name="Color"i] >> .component-color-indicator'
			)
		).toHaveCSS( 'background', /rgb\(25, 25, 17\)/ );

		await expect(
			page.locator( 'role=spinbutton[name="Font size"i]' )
		).toHaveValue( '15' );
	} );

	test( 'should apply a color palette in a variation', async ( {
		admin,
		page,
		siteEditorStyleVariations,
	} ) => {
		await admin.visitSiteEditor( {
			postId: 'gutenberg-test-themes/style-variations//index',
			postType: 'wp_template',
			canvas: 'edit',
		} );
		await siteEditorStyleVariations.browseStyles();
		await page.getByRole( 'button', { name: 'pink' } ).click();
		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Back', exact: true } )
			.click();
		await page.getByRole( 'button', { name: 'Colors' } ).click();
		await page.getByRole( 'button', { name: 'Edit palette' } ).click();

		await expect(
			page.locator( 'role=button[name="Foreground"i]' )
		).toHaveCSS( 'background-color', 'rgb(74, 7, 74)' );

		await expect(
			page.locator( 'role=button[name="Background"i]' )
		).toHaveCSS( 'background-color', 'rgb(202, 105, 211)' );

		await expect(
			page.locator( 'role=button[name="Awesome pink"i]' )
		).toHaveCSS( 'background-color', 'rgba(204, 0, 255, 0.77)' );
	} );

	test( 'should keep custom presets when applying a variation and saving', async ( {
		admin,
		page,
		siteEditorStyleVariations,
		editor,
		requestUtils,
	} ) => {
		const stylesPostId =
			await requestUtils.getCurrentThemeGlobalStylesPostId();
		const customPalette = [
			{ slug: 'custom-teal', color: '#008080', name: 'Custom teal' },
		];
		await requestUtils.rest( {
			method: 'POST',
			path: `/wp/v2/global-styles/${ stylesPostId }`,
			data: {
				id: stylesPostId,
				settings: { color: { palette: { custom: customPalette } } },
				styles: {},
			},
		} );

		await admin.visitSiteEditor( {
			postId: 'gutenberg-test-themes/style-variations//index',
			postType: 'wp_template',
			canvas: 'edit',
		} );
		await siteEditorStyleVariations.browseStyles();
		await page.getByRole( 'button', { name: 'yellow' } ).click();
		await editor.saveSiteEditorEntities();

		const globalStyles = await requestUtils.rest( {
			path: `/wp/v2/global-styles/${ stylesPostId }`,
			params: { context: 'edit' },
		} );

		// The variation was applied...
		expect( globalStyles.styles.color.background ).toBe( '#ffef0b' );
		// ...and the custom palette survived it.
		expect( globalStyles.settings.color?.palette?.custom ).toEqual(
			customPalette
		);
	} );

	test( 'should reflect style variations in the styles applied to the editor', async ( {
		admin,
		page,
		siteEditorStyleVariations,
		editor,
	} ) => {
		await admin.visitSiteEditor( {
			postId: 'gutenberg-test-themes/style-variations//index',
			postType: 'wp_template',
			canvas: 'edit',
		} );
		await siteEditorStyleVariations.browseStyles();
		await page.getByRole( 'button', { name: 'yellow' } ).click();

		const paragraph = editor.canvas.locator(
			'text="My awesome paragraph"'
		);
		await expect( paragraph ).toHaveCSS( 'color', 'rgb(25, 25, 17)' );

		const body = editor.canvas.locator( 'css=body' );
		await expect( body ).toHaveCSS(
			'background-color',
			'rgb(255, 239, 11)'
		);
	} );
} );

class SiteEditorStyleVariations {
	page: Page;

	constructor( { page }: { page: Page } ) {
		this.page = page;
	}

	async browseStyles() {
		await this.page.getByRole( 'button', { name: 'Styles' } ).click();
		await this.page
			.getByRole( 'button', { name: 'Browse styles' } )
			.click();
	}
}
