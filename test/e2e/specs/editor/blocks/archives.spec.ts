import { test, expect } from '@wordpress/e2e-test-utils-playwright';

test.describe( 'Archives', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllPosts();
		// Archives only render once there is a published post.
		await requestUtils.createPost( {
			title: 'Archived post',
			status: 'publish',
			date_gmt: new Date().toISOString(),
		} );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllPosts();
	} );

	test( 'edits the dropdown label in the canvas', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/archives',
			attributes: { displayAsDropdown: true },
		} );

		const block = editor.canvas.getByRole( 'document', {
			name: 'Block: Archives',
		} );
		const label = block.getByRole( 'textbox', { name: 'Label text' } );
		await expect( block.locator( 'select' ) ).toBeVisible();

		await label.click();
		await page.keyboard.type( 'Past posts' );
		await expect( label ).toHaveText( 'Past posts' );
		await expect( label ).toBeFocused();

		// The label is not part of the preview, so editing it never fetches a
		// new one. Change a setting that does, and check what is sent.
		const previewRequest = page.waitForRequest( ( request ) =>
			request.url().includes( 'block-renderer' )
		);
		await editor.openDocumentSettingsSidebar();
		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'checkbox', { name: 'Show post counts' } )
			.click();
		const request = await previewRequest;
		const sent =
			decodeURIComponent( request.url() ) + ( request.postData() ?? '' );
		expect( sent ).toContain( 'showPostCounts' );
		expect( sent ).not.toContain( 'Past posts' );

		// The label survives the new preview.
		await expect( block.locator( 'select' ) ).toBeVisible();
		await expect( label ).toHaveText( 'Past posts' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/archives',
				attributes: { displayAsDropdown: true, label: 'Past posts' },
			},
		] );
	} );

	test( 'keeps the dropdown inert while the label is editable', async ( {
		admin,
		editor,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/archives',
			attributes: { displayAsDropdown: true },
		} );

		const block = editor.canvas.getByRole( 'document', {
			name: 'Block: Archives',
		} );
		await expect(
			block.getByRole( 'textbox', { name: 'Label text' } )
		).toBeEditable();
		await expect( block.locator( 'select' ) ).toHaveAttribute(
			'inert',
			'true'
		);
	} );

	test( 'does not save a cleared label', async ( {
		admin,
		editor,
		page,
		pageUtils,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/archives',
			attributes: { displayAsDropdown: true, label: 'Past posts' },
		} );

		const label = editor.canvas.getByRole( 'textbox', {
			name: 'Label text',
		} );
		await expect( label ).toHaveText( 'Past posts' );
		await label.click();
		await pageUtils.pressKeys( 'primary+a' );
		await page.keyboard.press( 'Backspace' );

		await expect
			.poll( editor.getEditedPostContent )
			.toBe( '<!-- wp:archives {"displayAsDropdown":true} /-->' );
	} );

	test( 'does not show the editable label when it is hidden', async ( {
		admin,
		editor,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/archives',
			attributes: { displayAsDropdown: true, showLabel: false },
		} );

		const block = editor.canvas.getByRole( 'document', {
			name: 'Block: Archives',
		} );
		await expect( block.locator( 'select' ) ).toBeVisible();
		await expect(
			block.getByRole( 'textbox', { name: 'Label text' } )
		).toBeHidden();
	} );

	test( 'labels the dropdown on the front end', async ( {
		page,
		requestUtils,
	} ) => {
		const post = await requestUtils.createPost( {
			title: 'Archives label',
			content: `<!-- wp:archives {"displayAsDropdown":true,"label":"Past posts"} /-->

<!-- wp:archives {"displayAsDropdown":true,"showLabel":false,"label":"Hidden label"} /-->

<!-- wp:archives {"displayAsDropdown":true} /-->`,
			status: 'publish',
			date_gmt: new Date().toISOString(),
		} );
		await page.goto( post.link );

		await expect(
			page.getByRole( 'combobox', { name: 'Past posts' } )
		).toBeVisible();
		await expect( page.getByText( 'Past posts' ) ).toBeVisible();

		// A hidden label still names the dropdown for screen readers.
		await expect(
			page.getByRole( 'combobox', { name: 'Hidden label' } )
		).toBeVisible();
		await expect( page.getByText( 'Hidden label' ) ).toHaveClass(
			/\bscreen-reader-text\b/
		);

		// Without a custom label the default is used.
		await expect(
			page.getByRole( 'combobox', { name: 'Archives' } )
		).toBeVisible();
	} );
} );
