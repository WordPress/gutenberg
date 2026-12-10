import type { Page } from '@playwright/test';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const FRONT_PAGE_TEXT = 'Front page template';
const HOME_TEXT = 'Home template';

/**
 * Switches the templates list to the table layout and opens the actions menu
 * of the row of a template.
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
	await expect( page.getByRole( 'menuitem' ).first() ).toBeVisible();
}

/**
 * Returns the item of the site editor sidebar, or of the tabs of the
 * templates list, with the given name: a button in the site editor, a link or
 * a tab in the extensible site editor.
 *
 * @param page The page.
 * @param name The name of the item.
 */
function getNavigationItem( page: Page, name: string ) {
	return page
		.getByRole( 'region', { name: 'Navigation' } )
		.getByRole( 'button', { name, exact: true } )
		.or( page.getByRole( 'link', { name, exact: true } ) )
		.or( page.getByRole( 'tab', { name, exact: true } ) )
		.first();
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
		// The next template of the hierarchy for the front page, when it
		// shows the latest posts.
		await requestUtils.createTemplate( 'wp_template', {
			slug: 'home',
			title: 'Blog Home',
			content: `<!-- wp:paragraph --><p>${ HOME_TEXT }</p><!-- /wp:paragraph -->`,
		} );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.rest( {
			method: 'POST',
			path: '/wp/v2/settings',
			data: { inactive_templates: [] },
		} );
		await requestUtils.deleteAllTemplates( 'wp_template' );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.setGutenbergExperiments( [] );
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'deactivates and activates a template', async ( { admin, page } ) => {
		await page.goto( '/' );
		await expect( page.getByText( FRONT_PAGE_TEXT ) ).toBeVisible();

		await admin.visitSiteEditor( { postType: 'wp_template' } );
		await openRowActions( page, 'Front Page' );
		await page.getByRole( 'menuitem', { name: 'Deactivate' } ).click();

		await expect(
			page
				.getByRole( 'button', { name: 'Dismiss this notice' } )
				.filter( { hasText: '"Front Page" deactivated.' } )
		).toBeVisible();
		await expect(
			page.getByRole( 'row', { name: /Front Page/ } )
		).toContainText( 'Inactive' );

		// The template hierarchy skips it: the next template renders the
		// front page.
		await page.goto( '/' );
		await expect( page.getByText( HOME_TEXT ) ).toBeVisible();
		await expect( page.getByText( FRONT_PAGE_TEXT ) ).toBeHidden();

		await admin.visitSiteEditor( { postType: 'wp_template' } );
		await openRowActions( page, 'Front Page' );
		await expect(
			page.getByRole( 'menuitem', { name: 'Deactivate' } )
		).toBeHidden();
		await page.getByRole( 'menuitem', { name: 'Activate' } ).click();
		await expect(
			page.getByRole( 'row', { name: /Front Page/ } )
		).not.toContainText( 'Inactive' );

		await page.goto( '/' );
		await expect( page.getByText( FRONT_PAGE_TEXT ) ).toBeVisible();
	} );

	test( 'lists inactive templates in their own view', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await requestUtils.rest( {
			method: 'POST',
			path: '/wp/v2/settings',
			data: { inactive_templates: [ 'front-page' ] },
		} );
		await admin.visitSiteEditor( { postType: 'wp_template' } );
		await page
			.getByRole( 'button', { name: 'Layout', exact: true } )
			.click();
		await page.getByRole( 'menuitemradio', { name: 'Table' } ).click();
		await expect(
			page.getByRole( 'row', { name: /Index/ } )
		).toBeVisible();

		await getNavigationItem( page, 'Inactive templates' ).click();

		await expect(
			page.getByRole( 'row', { name: /Front Page/ } )
		).toBeVisible();
		await expect( page.getByRole( 'row', { name: /Index/ } ) ).toBeHidden();
	} );

	test( 'does not offer to deactivate the index template', async ( {
		admin,
		page,
	} ) => {
		await admin.visitSiteEditor( { postType: 'wp_template' } );
		await page
			.getByRole( 'button', { name: 'Layout', exact: true } )
			.click();
		await page.getByRole( 'menuitemradio', { name: 'Table' } ).click();
		const indexRow = page.getByRole( 'row', { name: /Index/ } );
		await expect( indexRow ).toContainText( 'Active' );

		// The row has no actions menu when no action applies to it, as in
		// the extensible site editor.
		const actions = indexRow.getByRole( 'button', { name: 'Actions' } );
		if ( await actions.count() ) {
			await actions.click();
			await page.getByRole( 'menuitem' ).first().waitFor();
		}
		await expect(
			page.getByRole( 'menuitem', { name: 'Deactivate' } )
		).toBeHidden();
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

		// Deactivate from the list, then go back to the homepage within the
		// same page load.
		await getNavigationItem( page, 'Templates' ).click();
		await openRowActions( page, 'Front Page' );
		await page.getByRole( 'menuitem', { name: 'Deactivate' } ).click();
		await expect(
			page.getByRole( 'row', { name: /Front Page/ } )
		).toContainText( 'Inactive' );

		await page.goBack();
		await expect( editor.canvas.getByText( HOME_TEXT ) ).toBeVisible();
		await expect( editor.canvas.getByText( FRONT_PAGE_TEXT ) ).toBeHidden();
	} );
} );
