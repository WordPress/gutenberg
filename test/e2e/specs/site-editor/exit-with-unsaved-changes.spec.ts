import type { Page } from '@playwright/test';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

/**
 * Edits the site title without saving it, which leaves a change to review.
 *
 * @param page  The page of the test, with the site editor loaded.
 * @param title The new site title.
 */
async function editSiteTitle( page: Page, title: string ) {
	await page.evaluate( async ( newTitle ) => {
		// The site entity has to be loaded before it can be edited.
		await window.wp.data
			.resolveSelect( 'core' )
			.getEntityRecord( 'root', 'site' );
		await window.wp.data
			.dispatch( 'core' )
			.editEntityRecord( 'root', 'site', undefined, {
				title: newTitle,
			} );
	}, title );
}

test.describe( 'Site editor exit with unsaved changes', () => {
	let originalTitle: string;

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
		originalTitle = ( await requestUtils.getSiteSettings() ).title;
	} );

	test.beforeEach( async ( { admin, page } ) => {
		await admin.visitSiteEditor();
		// The modal replaces the browser prompt. Dismissing one that shows
		// keeps the editor open, which fails the checks for the Dashboard.
		page.on( 'dialog', ( dialog ) => dialog.dismiss() );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.updateSiteSettings( { title: originalTitle } );
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'goes to the Dashboard when there is nothing to save', async ( {
		page,
	} ) => {
		await page.getByRole( 'link', { name: 'Go to the Dashboard' } ).click();

		await expect( page ).toHaveURL( /\/wp-admin\/(index\.php)?$/ );
	} );

	test( 'offers to review the changes, and stays in the editor on Cancel', async ( {
		page,
	} ) => {
		await editSiteTitle( page, 'Unsaved title' );
		const editorUrl = page.url();
		await page.getByRole( 'link', { name: 'Go to the Dashboard' } ).click();

		const modal = page.getByRole( 'dialog', { name: 'Review changes' } );
		await expect( modal ).toBeVisible();

		await modal.getByRole( 'button', { name: 'Cancel' } ).click();

		await expect( modal ).toBeHidden();
		await expect( page ).toHaveURL( editorUrl );
	} );

	test( 'saves the changes, then goes to the Dashboard', async ( {
		page,
		requestUtils,
	} ) => {
		await editSiteTitle( page, 'Saved on exit' );
		await page.getByRole( 'link', { name: 'Go to the Dashboard' } ).click();

		await page
			.getByRole( 'dialog', { name: 'Review changes' } )
			.getByRole( 'button', { name: 'Save', exact: true } )
			.click();

		await expect( page ).toHaveURL( /\/wp-admin\/(index\.php)?$/ );
		expect( ( await requestUtils.getSiteSettings() ).title ).toBe(
			'Saved on exit'
		);
	} );

	test( 'leaves without saving, and without a browser prompt', async ( {
		page,
		requestUtils,
	} ) => {
		const { title } = await requestUtils.getSiteSettings();
		await editSiteTitle( page, 'Discarded on exit' );
		await page.getByRole( 'link', { name: 'Go to the Dashboard' } ).click();

		await page
			.getByRole( 'dialog', { name: 'Review changes' } )
			.getByRole( 'button', { name: 'Leave without saving' } )
			.click();

		await expect( page ).toHaveURL( /\/wp-admin\/(index\.php)?$/ );
		expect( ( await requestUtils.getSiteSettings() ).title ).toBe( title );
	} );

	// The classic site editor has a back button of its own on small screens.
	// The extensible site editor shows the same link at every size.
	test( 'offers to review the changes on a small screen @site-editor-v1-only', async ( {
		admin,
		page,
	} ) => {
		await page.setViewportSize( { width: 400, height: 800 } );
		await admin.visitSiteEditor();
		await editSiteTitle( page, 'Unsaved title' );
		await page.getByRole( 'link', { name: 'Go to the Dashboard' } ).click();

		await expect(
			page.getByRole( 'dialog', { name: 'Review changes' } )
		).toBeVisible();
	} );
} );
