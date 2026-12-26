const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'Keep styles on block transforms', () => {
	// The presets picked below are the active theme's, and not every spec that
	// switches theme switches back.
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'Should keep colors during a transform', async ( {
		page,
		editor,
	} ) => {
		await editor.openDocumentSettingsSidebar();
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '## Heading' );

		// Text color now lives in the Typography panel.
		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.locator( '.components-tools-panel' )
			.filter( {
				has: page.getByRole( 'heading', { name: 'Typography' } ),
			} )
			.getByRole( 'button', { name: 'Color', exact: true } )
			.click();
		await page.getByRole( 'option', { name: 'Orange' } ).click();

		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Heading 2' } )
			.click();
		await page.getByRole( 'menuitem', { name: 'Paragraph' } ).click();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'Heading',
					textColor: 'orange',
				},
			},
		] );
	} );

	test( 'Should keep the font size during a transform from multiple blocks into multiple blocks', async ( {
		page,
		pageUtils,
		editor,
	} ) => {
		await editor.openDocumentSettingsSidebar();
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'Line 1 to be made large' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'Line 2 to be made large' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'Line 3 to be made large' );
		await pageUtils.pressKeys( 'shift+ArrowUp' );
		await pageUtils.pressKeys( 'shift+ArrowUp' );
		// The active theme defines more than five sizes, so the picker
		// renders a select rather than a toggle group.
		await page
			.getByRole( 'group', { name: 'Font size' } )
			.getByRole( 'combobox', { name: 'Font size' } )
			.click();
		await page.getByRole( 'option', { name: /^Large/ } ).click();
		await page
			.getByRole( 'button', { name: 'Multiple blocks selected' } )
			.click();
		await page.getByRole( 'menuitem', { name: 'Heading' } ).click();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/heading',
				attributes: { fontSize: 'large' },
			},
			{
				name: 'core/heading',
				attributes: { fontSize: 'large' },
			},
			{
				name: 'core/heading',
				attributes: { fontSize: 'large' },
			},
		] );
	} );

	test( 'Should not include styles in the group block when grouping a block', async ( {
		page,
		editor,
	} ) => {
		await editor.openDocumentSettingsSidebar();
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'Line 1 to be made large' );
		// The active theme defines more than five sizes, so the picker
		// renders a select rather than a toggle group.
		await page
			.getByRole( 'group', { name: 'Font size' } )
			.getByRole( 'combobox', { name: 'Font size' } )
			.click();
		await page.getByRole( 'option', { name: /^Large/ } ).click();
		await editor.showBlockToolbar();
		await page.getByRole( 'button', { name: 'Paragraph' } ).click();
		await page.getByRole( 'menuitem', { name: 'More…' } ).click();
		await page
			.getByRole( 'menu', { name: 'More…' } )
			.getByRole( 'menuitem', { name: 'Group' } )
			.click();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/group',
				attributes: expect.not.objectContaining( {
					fontSize: 'large',
				} ),
				innerBlocks: [
					{
						name: 'core/paragraph',
						attributes: {
							content: 'Line 1 to be made large',
							fontSize: 'large',
						},
					},
				],
			},
		] );
	} );
} );
