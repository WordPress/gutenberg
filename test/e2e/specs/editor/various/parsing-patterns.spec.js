const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'Parsing patterns', () => {
	test( 'Considers a pattern with whitespace an allowed pattern', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/buttons',
			innerBlocks: [ { name: 'core/button', attributes: { text: 'a' } } ],
		} );
		await page.keyboard.press( 'ArrowDown' );
		await page.getByLabel( 'Block Inserter' ).click();

		await page.getByRole( 'tab', { name: 'Patterns' } ).click();
		await page.evaluate( () => {
			window.wp.data.dispatch( 'core/block-editor' ).updateSettings( {
				__experimentalBlockPatterns: [
					{
						name: 'test/whitespace',
						title: 'Pattern with top-level whitespace',
						description: '',
						content: `<!-- wp:button -->
<div class="wp-block-button"><a class="wp-block-button__link wp-element-button">test</a></div>
<!-- /wp:button -->

<!-- wp:button -->
<div class="wp-block-button"><a class="wp-block-button__link wp-element-button">test</a></div>
<!-- /wp:button -->`,
					},
				],
			} );
		} );

		// Select the inner buttons block to ensure
		// the correct insertion point is selected.
		await editor.selectBlocks(
			editor.canvas.locator( 'role=document[name="Block: Button"i]' )
		);

		await page
			.getByRole( 'region', { name: 'Block Library' } )
			.getByRole( 'searchbox', { name: 'Search' } )
			.fill( 'whitespace' );
		// A pattern is a card of the tab's grid. Its preview is the
		// click-to-insert target, named by the title of the pattern.
		await page
			.getByRole( 'region', { name: 'Block Library' } )
			.getByRole( 'button', {
				name: 'Pattern with top-level whitespace',
				exact: true,
			} )
			.click();
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/buttons',
				innerBlocks: [
					{ name: 'core/button', attributes: { text: 'a' } },
					{ name: 'core/button', attributes: { text: 'test' } },
					{ name: 'core/button', attributes: { text: 'test' } },
				],
			},
		] );
	} );
} );
