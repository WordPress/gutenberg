import { test, expect } from '@wordpress/e2e-test-utils-playwright';

test.describe( 'Templates added with the theme_templates filters', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.activateTheme( 'emptytheme' ),
			requestUtils.activatePlugin(
				'gutenberg-test-theme-templates-filter'
			),
		] );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllPosts();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.activateTheme( 'twentytwentyone' ),
			requestUtils.deactivatePlugin(
				'gutenberg-test-theme-templates-filter'
			),
		] );
	} );

	test( 'shows the template assigned to a post in a block theme', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		// `createPost` takes no template, so create the post through the REST API.
		const post = await requestUtils.rest( {
			method: 'POST',
			path: '/wp/v2/posts',
			data: {
				title: 'Filtered template post',
				status: 'draft',
				template: 'e2e-filtered-template',
			},
		} );
		await admin.editPost( post.id );
		await editor.openDocumentSettingsSidebar();

		await expect(
			page.getByRole( 'button', { name: 'Edit Template' } )
		).toHaveAccessibleDescription( 'Filtered Template' );
	} );

	test( 'assigns the template to a post in a block theme', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		const post = await requestUtils.createPost( {
			title: 'Filtered template post',
			status: 'draft',
			date_gmt: new Date().toISOString(),
		} );
		await admin.editPost( post.id );
		await editor.openDocumentSettingsSidebar();

		const templateButton = page.getByRole( 'button', {
			name: 'Edit Template',
		} );
		await templateButton.click();
		await page.getByRole( 'combobox', { name: 'Template' } ).click();
		await page
			.getByRole( 'option', { name: 'Filtered Template', exact: true } )
			.click();
		await page.keyboard.press( 'Escape' );
		await expect( templateButton ).toHaveAccessibleDescription(
			'Filtered Template'
		);

		await editor.saveDraft();
		const savedPost = await requestUtils.rest( {
			path: `/wp/v2/posts/${ post.id }`,
			params: { context: 'edit' },
		} );
		expect( savedPost.template ).toBe( 'e2e-filtered-template' );
	} );
} );
