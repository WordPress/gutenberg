const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'Post Title block', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'Can edit the post title', async ( { editor, page } ) => {
		await editor.insertBlock( { name: 'core/post-title' } );

		// Add the post title
		await editor.canvas
			.getByRole( 'textbox', {
				name: 'Add title',
			} )
			.fill( 'Just tweaking the post title' );

		// Save the post draft and reload.
		await editor.saveDraft();
		await page.reload();

		const titleBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Title',
		} );
		await expect( titleBlock ).toBeVisible();
		await expect( titleBlock ).toHaveText( 'Just tweaking the post title' );
	} );

	test( 'Can edit the post title when it is a link', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/post-title',
			attributes: { isLink: true },
		} );

		const titleLink = editor.canvas
			.getByRole( 'document', { name: 'Block: Title' } )
			.locator( 'a' );
		await titleLink.click();
		await page.keyboard.type( 'Linked post title' );

		await expect( titleLink ).toHaveText( 'Linked post title' );
		await expect(
			editor.canvas.getByRole( 'textbox', { name: 'Add title' } )
		).toHaveText( 'Linked post title' );
	} );

	test( 'should not insert a block on Enter at the end of the title in a locked template', async ( {
		editor,
		page,
	} ) => {
		// A parent with `templateLock` makes the editor pass an undefined
		// `insertBlocksAfter` prop to the inner blocks.
		await editor.insertBlock( {
			name: 'core/group',
			attributes: { templateLock: 'all' },
			innerBlocks: [ { name: 'core/post-title' } ],
		} );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Title' } )
			.click();
		await page.keyboard.type( 'Hello' );
		await page.keyboard.press( 'Enter' );

		// No block should have been inserted after the title.
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/group',
				innerBlocks: [ { name: 'core/post-title' } ],
			},
		] );
	} );
} );

test.describe( 'Post Title block in a template', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'shows the title as a link when "Make title a link" is on', async ( {
		admin,
		editor,
	} ) => {
		await admin.visitSiteEditor( {
			postId: 'emptytheme//custom-template',
			postType: 'wp_template',
			canvas: 'edit',
		} );
		await editor.insertBlock( {
			name: 'core/post-title',
			attributes: { isLink: true },
		} );

		await expect(
			editor.canvas
				.getByRole( 'document', { name: 'Block: Title' } )
				.getByRole( 'link', { name: 'Title' } )
		).toBeVisible();
	} );
} );
