const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'keyboard shortcut help modal', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'opens from the options menu, closes with its close button and returns focus', async ( {
		page,
	} ) => {
		const optionsButton = page
			.locator( 'role=region[name="Editor top bar"]' )
			.locator( '[aria-label="Options"]' );

		await optionsButton.click();
		const menuItem = page.locator( 'role=menuitem', {
			hasText: /^Keyboard shortcuts/i,
		} );
		const dialog = page.locator( 'role=dialog[name="Keyboard shortcuts"]' );

		await menuItem.click();
		await expect( dialog ).toBeVisible();

		await page.locator( 'role=button[name="Close"]' ).click();
		await expect( dialog ).toBeHidden();
		// The menu closes with the item, so focus returns to its trigger.
		await expect( optionsButton ).toBeFocused();
	} );

	test( 'toggles open/closed using the keyboard shortcut (access+h)', async ( {
		page,
		pageUtils,
	} ) => {
		await pageUtils.pressKeys( 'access+h' );
		const dialog = page.locator( 'role=dialog[name="Keyboard shortcuts"]' );
		await expect( dialog ).toBeVisible();

		await pageUtils.pressKeys( 'alt+F10' );
		await expect( dialog ).toBeFocused();
		await pageUtils.pressKeys( 'access+o' );
		await expect( dialog ).toBeFocused();

		await pageUtils.pressKeys( 'access+h' );
		await expect( dialog ).toBeHidden();
	} );
} );
