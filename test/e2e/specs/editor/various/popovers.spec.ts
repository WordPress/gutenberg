import { test, expect } from '@wordpress/e2e-test-utils-playwright';

declare global {
	interface Window {
		parentClicks: string[];
	}
}

test.describe( 'popovers', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.describe( 'dropdown', () => {
		test( 'toggles via click', async ( { page } ) => {
			const moreMenu = page.locator( 'role=menu[name="Options"i]' );
			const moreMenuToggleButton = page.locator(
				'role=button[name="Options"i]'
			);
			await expect( moreMenu ).toBeHidden();
			// Toggle opened.
			await moreMenuToggleButton.click();
			await expect( moreMenu ).toBeVisible();

			// Toggle closed.
			await moreMenuToggleButton.click();
			await expect( moreMenu ).toBeHidden();
		} );

		test( 'closes when the editor canvas is clicked @firefox @webkit', async ( {
			editor,
			page,
		} ) => {
			const moreMenu = page.locator( 'role=menu[name="Options"i]' );
			const moreMenuToggleButton = page.locator(
				'role=button[name="Options"i]'
			);
			const title = editor.canvas.getByRole( 'textbox', {
				name: 'Add title',
			} );

			await moreMenuToggleButton.click();
			await expect( moreMenu ).toBeVisible();

			await title.click();

			await expect( moreMenu ).toBeHidden();
			await expect( title ).toBeFocused();
		} );
	} );

	// Plugins close their own popups on clicks in the parent document, see
	// https://github.com/WordPress/gutenberg/issues/87739.
	test( 'keeps canvas clicks out of the parent document', async ( {
		editor,
		page,
	} ) => {
		await page.evaluate( () => {
			window.parentClicks = [];
			document.addEventListener( 'click', ( event ) =>
				window.parentClicks.push( ( event.target as Element ).tagName )
			);
		} );

		await editor.canvas
			.getByRole( 'textbox', { name: 'Add title' } )
			.click();

		expect( await page.evaluate( () => window.parentClicks ) ).toEqual(
			[]
		);
	} );
} );
