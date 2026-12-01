import type { Page } from '@playwright/test';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const PLUGIN_SLUG = 'gutenberg-test-admin-only-editor-styles';
const STYLE_ID = 'gutenberg-test-admin-only-editor-styles-css';

// Whether the run targets the extensible site editor (v2).
const isSiteEditorV2 = !! process.env.GUTENBERG_E2E_SITE_EDITOR_V2;

test.describe( 'Site editor canvas assets', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.activateTheme( 'emptytheme' ),
			requestUtils.activatePlugin( PLUGIN_SLUG ),
		] );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.activateTheme( 'twentytwentyone' ),
			requestUtils.deactivatePlugin( PLUGIN_SLUG ),
		] );
	} );

	test( 'includes block editor styles that a plugin registers only in wp-admin', async ( {
		admin,
		page,
	} ) => {
		await admin.visitSiteEditor( {
			postId: 'emptytheme//index',
			postType: 'wp_template',
			canvas: 'edit',
		} );

		// Check the canvas assets in the editor settings, not the canvas: in
		// tests the stylesheet has the page's origin, so the canvas would copy
		// it from the page even when the canvas assets leave it out. Where it
		// has another origin, such as a CDN, the canvas cannot copy it.
		const canvasStyles = await page.evaluate(
			() =>
				window.wp.data.select( 'core/block-editor' ).getSettings()
					.__unstableResolvedAssets?.styles ?? ''
		);
		expect( canvasStyles ).toMatch(
			new RegExp( `id=['"]${ STYLE_ID }['"]` )
		);
	} );

	test.describe( 'Editor settings preload', () => {
		test.skip(
			! isSiteEditorV2,
			'The classic site editor prints the settings in the page.'
		);

		/**
		 * Starts recording requests for the block editor settings.
		 *
		 * @param page The page.
		 * @return The URLs of the requests, filled in as they are made.
		 */
		function recordSettingsRequests( page: Page ): string[] {
			const urls: string[] = [];
			page.on( 'request', ( request ) => {
				const url = decodeURIComponent( request.url() );
				if ( url.includes( '/wp-block-editor/v1/settings' ) ) {
					urls.push( url );
				}
			} );
			return urls;
		}

		test( 'loads the editor settings without a request when opening a template', async ( {
			admin,
			editor,
			page,
		} ) => {
			const settingsRequests = recordSettingsRequests( page );

			await admin.visitSiteEditor( {
				postId: 'emptytheme//index',
				postType: 'wp_template',
				canvas: 'edit',
			} );
			await expect( editor.canvas.locator( 'body' ) ).toBeVisible();

			expect( settingsRequests ).toEqual( [] );
		} );

		test( 'loads the editor settings without a request when opening a template from the templates list', async ( {
			admin,
			editor,
			page,
		} ) => {
			const settingsRequests = recordSettingsRequests( page );

			await admin.visitSiteEditor( { postType: 'wp_template' } );
			// The template's preview and its title are both buttons named
			// Index; open the template from its title.
			await page.getByTitle( 'Index', { exact: true } ).click();
			await expect(
				page
					.getByRole( 'region', { name: 'Editor top bar' } )
					.getByRole( 'heading', { name: 'Index' } )
			).toBeVisible();
			await expect( editor.canvas.locator( 'body' ) ).toBeVisible();

			expect( settingsRequests ).toEqual( [] );
		} );
	} );
} );
