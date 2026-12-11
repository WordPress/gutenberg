const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'adding patterns', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'should insert a block pattern', async ( { page, editor } ) => {
		await page.getByLabel( 'Block Inserter' ).click();

		await page.getByRole( 'tab', { name: 'Patterns' } ).click();
		// The tab opens on the patterns of the theme and plugins, and a
		// search covers the selected source. The pattern comes with
		// WordPress, which lists it under the Pattern Directory.
		const patternsTab = page.getByRole( 'tabpanel', { name: 'Patterns' } );
		await patternsTab.getByRole( 'button', { name: /^Source/ } ).click();
		await page.getByRole( 'option', { name: 'Pattern Directory' } ).click();
		// The list of the filter stays open after a choice.
		await page.keyboard.press( 'Escape' );
		await page
			.getByRole( 'region', { name: 'Block Library' } )
			.getByRole( 'searchbox', { name: 'Search' } )
			.fill( 'Standard' );

		// A pattern is a card of the tab's grid. Its preview is the
		// click-to-insert target, named by the title of the pattern.
		await page
			.getByRole( 'region', { name: 'Block Library' } )
			.getByRole( 'button', { name: 'Standard', exact: true } )
			.click();
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/query',
			},
		] );
	} );
} );
