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
			path: '/wp/v2/inactive-templates',
			data: { slugs: [ 'front-page', 'tag' ], active: true },
		} );
		await requestUtils.deleteAllTemplates( 'wp_template' );
		// The tests switch the templates list to the table layout, which the
		// extensible site editor keeps for the next visit.
		await requestUtils.resetPreferences();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'deactivates and activates a template of the theme', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		// The theme's Tag Archives template is empty, and its Index template
		// lists the posts.
		const tag = await requestUtils.rest( {
			method: 'POST',
			path: '/wp/v2/tags',
			data: { name: 'Deactivation' },
		} );
		await requestUtils.rest( {
			method: 'POST',
			path: '/wp/v2/posts',
			data: { title: 'Tagged post', status: 'publish', tags: [ tag.id ] },
		} );
		const tagArchive = `/?tag=${ tag.slug }`;

		await page.goto( tagArchive );
		await expect( page.getByText( 'Tagged post' ) ).toBeHidden();

		await admin.visitSiteEditor( { postType: 'wp_template' } );
		await openRowActions( page, 'Tag Archives' );
		await page.getByRole( 'menuitem', { name: 'Deactivate' } ).click();
		await expect(
			page.getByRole( 'button', { name: 'Dismiss this notice' } )
		).toContainText( '1 template deactivated.' );

		// The template is marked inactive, and listed in a view of its own.
		await expect(
			page.getByRole( 'row', { name: /Tag Archives/ } )
		).toContainText( 'Inactive' );
		await page
			.getByRole( 'region', { name: 'Navigation' } )
			.getByRole( 'button', { name: 'Inactive templates', exact: true } )
			.or(
				page.getByRole( 'tab', {
					name: 'Inactive templates',
					exact: true,
				} )
			)
			.first()
			.click();
		await expect(
			page.getByRole( 'row', { name: /Tag Archives/ } )
		).toBeVisible();
		await expect( page.getByRole( 'row', { name: /Index/ } ) ).toBeHidden();

		// The template hierarchy skips it: Index renders the archive.
		await page.goto( tagArchive );
		await expect( page.getByText( 'Tagged post' ) ).toBeVisible();

		await admin.visitSiteEditor( { postType: 'wp_template' } );
		await openRowActions( page, 'Tag Archives' );
		await page.getByRole( 'menuitem', { name: 'Activate' } ).click();
		await expect(
			page.getByRole( 'button', { name: 'Dismiss this notice' } )
		).toContainText( '1 template activated.' );

		await page.goto( tagArchive );
		await expect( page.getByText( 'Tagged post' ) ).toBeHidden();

		await requestUtils.deleteAllPosts();
		await requestUtils.rest( {
			method: 'DELETE',
			path: `/wp/v2/tags/${ tag.id }`,
			params: { force: true },
		} );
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
