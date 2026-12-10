const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'Post Featured Image', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'does not wrap the placeholder in a link when isLink is true', async ( {
		editor,
	} ) => {
		await editor.insertBlock( {
			name: 'core/post-featured-image',
			attributes: { isLink: true },
		} );

		const block = editor.canvas.getByRole( 'document', {
			name: 'Block: Featured Image',
		} );
		await expect( block ).toBeVisible();
		await expect( block.getByRole( 'link' ) ).toHaveCount( 0 );
	} );

	test.describe( 'first image fallback', () => {
		const FIRST_IMAGE = 'https://example.org/first-image-in-content.jpg';
		const loop = ( innerBlocks, postType = 'post' ) =>
			`<!-- wp:query {"query":{"perPage":1,"postType":"${ postType }","inherit":false}} --><div class="wp-block-query"><!-- wp:post-template -->${ innerBlocks }<!-- /wp:post-template --></div><!-- /wp:query -->`;

		test.beforeAll( async ( { requestUtils } ) => {
			await requestUtils.createPost( {
				title: 'Post with an image in its content',
				status: 'publish',
				content: `<!-- wp:image --><figure class="wp-block-image"><img src="${ FIRST_IMAGE }" alt=""/></figure><!-- /wp:image -->`,
			} );
		} );

		test.afterAll( async ( { requestUtils } ) => {
			await requestUtils.deleteAllPosts();
		} );

		test( 'is offered only in a Query Loop that does not show the post content', async ( {
			editor,
			page,
		} ) => {
			await editor.setContent(
				loop( '<!-- wp:post-featured-image /-->' ) +
					loop(
						'<!-- wp:post-featured-image /--><!-- wp:post-content /-->'
					) +
					loop(
						'<!-- wp:post-featured-image /-->' +
							loop( '<!-- wp:post-content /-->', 'page' )
					)
			);
			await editor.openDocumentSettingsSidebar();
			const featuredImages = editor.canvas.getByRole( 'document', {
				name: 'Block: Featured Image',
			} );
			const toggle = page
				.getByRole( 'region', { name: 'Editor settings' } )
				.getByRole( 'checkbox', { name: 'Feature the first image' } );

			await featuredImages.first().click();
			await toggle.click();
			await expect(
				editor.canvas
					.locator(
						`.wp-block-post-featured-image img[src="${ FIRST_IMAGE }"]`
					)
					.filter( { visible: true } )
			).toHaveCount( 1 );

			await featuredImages.nth( 1 ).click();
			await expect( toggle ).toHaveCount( 0 );

			// Post Content in a nested loop shows other posts.
			await featuredImages.nth( 2 ).click();
			await expect( toggle ).toHaveCount( 1 );
		} );
	} );
} );
