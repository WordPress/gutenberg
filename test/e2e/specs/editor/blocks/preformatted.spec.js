const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'Preformatted', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'should preserve character newlines', async ( { editor, page } ) => {
		await editor.insertBlock( { name: 'core/html' } );
		await editor.canvas
			.getByRole( 'button', { name: 'Edit HTML' } )
			.click();
		await page.getByRole( 'dialog' ).getByRole( 'textbox' ).click();
		await page.keyboard.type( '<pre>1' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '2</pre>' );
		await page
			.getByRole( 'dialog' )
			.getByRole( 'button', { name: 'Update' } )
			.click();

		expect( await editor.getEditedPostContent() ).toMatchSnapshot();

		await editor.clickBlockOptionsMenuItem( 'Convert to Blocks' );
		// Once it's edited, it should be saved as BR tags.
		await page.keyboard.type( '0' );
		await page.keyboard.press( 'Enter' );
		await editor.clickBlockOptionsMenuItem( 'Edit as HTML' );

		expect( await editor.getEditedPostContent() ).toMatchSnapshot();
	} );

	test( 'should preserve white space when merging', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/preformatted' } );
		await page.keyboard.type( '1' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '2' );
		await editor.insertBlock( { name: 'core/paragraph' } );
		await page.keyboard.type( '3' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'Backspace' );

		expect( await editor.getEditedPostContent() ).toMatchSnapshot();
	} );

	test( 'should not transform backticks into inline code', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/preformatted' } );
		await page.keyboard.type( '`foo`' );

		// The backticks stay plain text: no nested <code> format is created.
		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/preformatted',
				attributes: {
					content: '`foo`',
				},
			},
		] );
		expect( await editor.getEditedPostContent() ).not.toContain(
			'<code>'
		);
	} );

	test( 'should delete block when backspace in an empty preformatted', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/preformatted' } );

		await page.keyboard.type( 'a' );

		await page.keyboard.press( 'Backspace' );
		await page.keyboard.press( 'Backspace' );

		// Expect preformatted block to be deleted.
		expect( await editor.getEditedPostContent() ).toBe( '' );
	} );

	test( 'should keep multi-line text pasted into an empty block', async ( {
		editor,
		pageUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/preformatted' } );
		pageUtils.setClipboardData( {
			plainText: 'first part\n\nsecond part',
		} );
		await pageUtils.pressKeys( 'primary+v' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/preformatted',
				attributes: { content: 'first part<br><br>second part' },
			},
		] );
	} );

	test( 'should apply active formatting when pasting plain text', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/preformatted' } );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( '13' );
		await page.keyboard.press( 'ArrowLeft' );
		pageUtils.setClipboardData( { plainText: '2' } );
		await pageUtils.pressKeys( 'primary+v' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/preformatted',
				attributes: { content: '<strong>123</strong>' },
			},
		] );
	} );
} );
