import type { Page } from '@playwright/test';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const FRONT_PAGE_TEXT = 'Front page template';
const HOME_TEXT = 'Home template';

/**
 * Opens the actions menu of a template in the table layout of the templates
 * list.
 *
 * @param page  The page.
 * @param title The title of the template.
 */
async function openRowActions( page: Page, title: string ) {
	await page.getByRole( 'button', { name: 'Layout', exact: true } ).click();
	await page.getByRole( 'menuitemradio', { name: 'Table' } ).click();
	await page
		.getByRole( 'row', { name: new RegExp( title ) } )
		.getByRole( 'button', { name: 'Actions' } )
		.click();
}

test.describe( 'Template deactivation', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.setGutenbergExperiments( [
			'gutenberg-template-deactivation',
		] );
		await requestUtils.activateTheme( 'emptytheme' );
		await requestUtils.deleteAllTemplates( 'wp_template' );
		await requestUtils.updateSiteSettings( { show_on_front: 'posts' } );
	} );

	test.beforeEach( async ( { requestUtils } ) => {
		await requestUtils.createTemplate( 'wp_template', {
			slug: 'front-page',
			title: 'Front Page',
			content: `<!-- wp:paragraph --><p>${ FRONT_PAGE_TEXT }</p><!-- /wp:paragraph -->`,
		} );
		// The next template of the hierarchy for a front page that shows the
		// latest posts.
		await requestUtils.createTemplate( 'wp_template', {
			slug: 'home',
			title: 'Blog Home',
			content: `<!-- wp:paragraph --><p>${ HOME_TEXT }</p><!-- /wp:paragraph -->`,
		} );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.rest( {
			method: 'POST',
			path: '/gutenberg/v1/inactive-templates',
			data: { slugs: [ 'front-page' ], active: true },
		} );
		await requestUtils.deleteAllTemplates( 'wp_template' );
		// The tests switch the templates list to the table layout, which the
		// extensible site editor keeps for the next visit.
		await requestUtils.resetPreferences();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.setGutenbergExperiments( [] );
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'deactivates and activates a template', async ( { admin, page } ) => {
		await admin.visitSiteEditor( { postType: 'wp_template' } );
		await openRowActions( page, 'Front Page' );
		await page.getByRole( 'menuitem', { name: 'Deactivate' } ).click();
		await expect(
			page.getByRole( 'button', { name: 'Dismiss this notice' } )
		).toContainText( '1 template deactivated.' );

		await page.goto( '/' );
		await expect( page.getByText( HOME_TEXT ) ).toBeVisible();

		await admin.visitSiteEditor( { postType: 'wp_template' } );
		await openRowActions( page, 'Front Page' );
		await page.getByRole( 'menuitem', { name: 'Activate' } ).click();
		await expect(
			page.getByRole( 'button', { name: 'Dismiss this notice' } )
		).toContainText( '1 template activated.' );

		await page.goto( '/' );
		await expect( page.getByText( FRONT_PAGE_TEXT ) ).toBeVisible();
	} );

	test( 'shows the next template in the editor without a reload', async ( {
		admin,
		page,
		editor,
	} ) => {
		// Open the homepage first, so its template lookup is cached.
		await admin.visitSiteEditor();
		await editor.canvas
			.getByText( FRONT_PAGE_TEXT )
			.waitFor( { state: 'visible' } );

		// The site editor names it Templates in its sidebar: a button, or a
		// link in the extensible site editor.
		await page
			.getByRole( 'region', { name: 'Navigation' } )
			.getByRole( 'button', { name: 'Templates', exact: true } )
			.or( page.getByRole( 'link', { name: 'Templates', exact: true } ) )
			.first()
			.click();
		await openRowActions( page, 'Front Page' );
		await page.getByRole( 'menuitem', { name: 'Deactivate' } ).click();
		await expect(
			page.getByRole( 'button', { name: 'Dismiss this notice' } )
		).toContainText( '1 template deactivated.' );

		await page.goBack();
		await expect( editor.canvas.getByText( HOME_TEXT ) ).toBeVisible();
	} );
} );
