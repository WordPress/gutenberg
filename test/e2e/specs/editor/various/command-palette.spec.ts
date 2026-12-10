import { test, expect } from '@wordpress/e2e-test-utils-playwright';

test.describe( 'Command palette', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'clears the search after running a command', async ( {
		page,
		pageUtils,
	} ) => {
		const input = page.getByRole( 'combobox', {
			name: 'Search commands and settings',
		} );

		await pageUtils.pressKeys( 'primary+k' );
		await input.fill( 'top toolbar' );
		await page.getByRole( 'option', { name: 'Top toolbar' } ).click();
		await expect( input ).toBeHidden();

		await pageUtils.pressKeys( 'primary+k' );
		await expect( input ).toHaveValue( '' );
	} );
} );
