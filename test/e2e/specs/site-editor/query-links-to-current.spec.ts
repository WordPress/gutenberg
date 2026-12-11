import { test, expect } from '@wordpress/e2e-test-utils-playwright';

type CreatedPost = { id: number; link: string };

test.describe( 'Query Loop: Links to this post', () => {
	let target: CreatedPost, linking: CreatedPost, unrelated: CreatedPost;

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.setGutenbergExperiments( [ 'gutenberg-backlinks' ] );
		await requestUtils.activateTheme( 'emptytheme' );
		await Promise.all( [
			requestUtils.deleteAllPosts(),
			requestUtils.deleteAllTemplates( 'wp_template' ),
		] );
		// "Links to this post" shows in templates for a single post type.
		await requestUtils.createTemplate( 'wp_template', {
			slug: 'single',
			title: 'Single Posts',
			content: '<!-- wp:post-title /--><!-- wp:post-content /-->',
		} );
		target = await requestUtils.createPost( {
			title: 'Backlinks target',
			status: 'publish',
			date_gmt: new Date().toISOString(),
		} );
		const linkTo = ( text: string ) =>
			`<!-- wp:paragraph --><p>First sentence. I keep returning to <a href="${ target.link }">${ text }</a> every week. Last sentence.</p><!-- /wp:paragraph -->`;
		linking = await requestUtils.createPost( {
			title: 'A linking essay',
			status: 'publish',
			date_gmt: new Date().toISOString(),
			content: linkTo( 'the target post' ),
		} );
		await requestUtils.createPost( {
			title: 'A linking draft',
			status: 'draft',
			date_gmt: new Date().toISOString(),
			content: linkTo( 'the draft link' ),
		} );
		unrelated = await requestUtils.createPost( {
			title: 'An unrelated post',
			status: 'publish',
			date_gmt: new Date().toISOString(),
			content:
				'<!-- wp:paragraph --><p>No links.</p><!-- /wp:paragraph -->',
		} );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.deleteAllPosts(),
			requestUtils.deleteAllTemplates( 'wp_template' ),
		] );
		await requestUtils.activateTheme( 'twentytwentyone' );
		await requestUtils.setGutenbergExperiments( [] );
	} );

	test( 'lists the posts that link to the current post', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.visitSiteEditor( {
			postId: 'emptytheme//single',
			postType: 'wp_template',
			canvas: 'edit',
		} );
		await editor.insertBlock( {
			name: 'core/query',
			attributes: {
				query: { inherit: false, postType: 'post', perPage: 5 },
			},
			innerBlocks: [
				{
					name: 'core/heading',
					attributes: { content: 'Linked from' },
				},
				{
					name: 'core/post-template',
					innerBlocks: [
						{ name: 'core/post-title' },
						{ name: 'core/backlink-context' },
					],
				},
			],
		} );
		await editor.selectBlocks(
			editor.canvas
				.getByRole( 'document', { name: 'Block: Query Loop' } )
				.last()
		);
		await editor.openDocumentSettingsSidebar();

		// Add the filter from the Filters panel menu, as with "Exclude current".
		await page.getByRole( 'button', { name: 'Filters options' } ).click();
		await page
			.getByRole( 'menuitemcheckbox', { name: 'Links to this post' } )
			.click();
		await page.keyboard.press( 'Escape' );

		// Turn the filter on with the keyboard.
		const toggle = page.getByRole( 'checkbox', {
			name: 'Only posts that link here',
		} );
		await toggle.focus();
		await page.keyboard.press( 'Space' );
		await expect( toggle ).toBeChecked();

		await expect(
			editor.canvas.getByText(
				'The sentence in this post that links to the page being viewed.'
			)
		).not.toHaveCount( 0 );

		await editor.saveSiteEditorEntities( {
			isOnlyCurrentEntityDirty: true,
		} );

		// The linking post shows on the target, with its sentence.
		await page.goto( target.link );
		const list = page.locator( '.wp-block-query' );
		await expect( list.getByText( 'A linking essay' ) ).toBeVisible();
		await expect(
			list.getByText( 'I keep returning to the target post every week.', {
				exact: true,
			} )
		).toBeVisible();
		await expect( list.getByText( 'A linking draft' ) ).toHaveCount( 0 );
		await expect( list.getByText( 'An unrelated post' ) ).toHaveCount( 0 );

		// A post nothing links to prints no Query Loop, heading included.
		await page.goto( unrelated.link );
		await expect( page.locator( '.wp-block-query' ) ).toHaveCount( 0 );
		await expect( page.getByText( 'Linked from' ) ).toHaveCount( 0 );

		// The linking post itself has no backlinks either.
		await page.goto( linking.link );
		await expect( page.locator( '.wp-block-query' ) ).toHaveCount( 0 );
	} );
} );
