import type { Page } from '@playwright/test';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';
import type { PageUtils } from '@wordpress/e2e-test-utils-playwright';

async function enableFullscreenMode( page: Page ) {
	// Open Options Menu
	await page
		.locator( 'role=region[name="Editor top bar"i]' )
		.getByRole( 'button', { name: 'Options' } )
		.click();

	// Fullscreen mode sits in the Appearance submenu.
	await page
		.getByRole( 'menu', { name: 'Options' } )
		.getByRole( 'menuitem', { name: 'Appearance', exact: true } )
		.click();
	await page
		.getByRole( 'menuitemcheckbox', { name: 'Fullscreen mode' } )
		.click();
}

async function enableDistractionFreeMode( pageUtils: PageUtils ) {
	await pageUtils.pressKeys( 'primaryShift+\\' );
}

function getEditorTopBar( page: Page ) {
	return page.getByRole( 'region', { name: 'Editor top bar' } );
}

function getPostEditorBackLink( page: Page ) {
	return getEditorTopBar( page ).getByRole( 'link', {
		name: 'View Posts',
	} );
}

function getSiteEditorOpenNavigationButton( page: Page ) {
	return getEditorTopBar( page ).getByRole( 'button', {
		name: 'Open Navigation',
	} );
}

test.describe( 'Fullscreen Mode', () => {
	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllPosts();
		await requestUtils.resetPreferences();
	} );

	test( 'should show the admin bar', async ( { page, admin } ) => {
		await admin.createNewPost();
		await enableFullscreenMode( page );

		// Check the body class.
		await expect( page.locator( 'body' ) ).toHaveClass(
			/is-fullscreen-mode/
		);

		await expect( page.locator( '#wpadminbar' ) ).toBeVisible();
		await expect( getPostEditorBackLink( page ) ).toBeVisible();
	} );

	test( 'should hide the admin bar in distraction free mode', async ( {
		page,
		admin,
		pageUtils,
	} ) => {
		await admin.createNewPost();
		await enableFullscreenMode( page );
		await enableDistractionFreeMode( pageUtils );

		await expect( page.locator( '.editor-editor-interface' ) ).toHaveClass(
			/is-distraction-free/
		);
		await expect( page.locator( '#wpadminbar' ) ).toBeHidden();
	} );

	test( 'should show the admin bar in distraction free mode on mobile', async ( {
		page,
		admin,
		pageUtils,
	} ) => {
		await pageUtils.setBrowserViewport( 'small' );
		await admin.createNewPost();
		await enableDistractionFreeMode( pageUtils );

		await expect( page.locator( '.editor-editor-interface' ) ).toHaveClass(
			/is-distraction-free/
		);
		await expect( page.locator( '#wpadminbar' ) ).toBeVisible();
	} );

	test.describe( 'Site Editor', () => {
		test.beforeAll( async ( { requestUtils } ) => {
			await requestUtils.activateTheme( 'emptytheme' );
		} );

		test.afterAll( async ( { requestUtils } ) => {
			await requestUtils.activateTheme( 'twentytwentyone' );
		} );

		test( 'should show the admin bar', async ( { page, admin } ) => {
			await admin.visitSiteEditor( { canvas: 'edit' } );

			await expect( page.locator( '#wpadminbar' ) ).toBeVisible();
			await expect(
				getSiteEditorOpenNavigationButton( page )
			).toBeVisible();
		} );
	} );
} );
