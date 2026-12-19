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

	test( 'announces one new media frame per featured image modal open', async ( {
		editor,
		page,
	} ) => {
		await editor.openDocumentSettingsSidebar();
		const setFeaturedImage = page.getByRole( 'button', {
			name: 'Set featured image',
		} );
		await expect( setFeaturedImage ).toBeVisible();

		await page.evaluate( () => {
			window.wpFeaturedFrameCreates = 0;
			window.wpFeaturedFrameOpens = 0;
			window.wp.media.events.on(
				'editor:media-frame-create',
				( { frame } ) => {
					window.wpFeaturedFrameCreates++;
					frame.on( 'open', () => {
						window.wpFeaturedFrameOpens++;
					} );
				}
			);
		} );

		const expectCounts = async ( createCount, openCount ) => {
			await expect
				.poll( () =>
					page.evaluate( () => ( {
						create: window.wpFeaturedFrameCreates,
						open: window.wpFeaturedFrameOpens,
					} ) )
				)
				.toEqual( { create: createCount, open: openCount } );
		};

		await setFeaturedImage.click();
		const modal = page.locator( '.media-modal' );
		await expect( modal ).toBeVisible();
		await expect( modal.locator( '.media-frame-title' ) ).toHaveText(
			'Featured image'
		);
		await expectCounts( 1, 1 );

		await modal.locator( '.media-modal-close' ).click();
		await expect( modal ).toBeHidden();

		await setFeaturedImage.click();
		await expect( modal ).toBeVisible();
		await expectCounts( 2, 2 );
	} );

	test.describe( 'first image fallback', () => {
		const FIRST_IMAGE = 'https://example.org/first-image-in-content.jpg';
		const loop = ( innerBlocks ) =>
			`<!-- wp:query {"query":{"perPage":1,"postType":"post","inherit":false}} --><div class="wp-block-query"><!-- wp:post-template -->${ innerBlocks }<!-- /wp:post-template --></div><!-- /wp:query -->`;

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

		test( 'is offered in a Query Loop and not outside one', async ( {
			editor,
			page,
		} ) => {
			await editor.setContent(
				'<!-- wp:post-featured-image /-->' +
					loop(
						'<!-- wp:post-featured-image /--><!-- wp:post-content /-->'
					)
			);
			await editor.openDocumentSettingsSidebar();
			const featuredImage = { name: 'Block: Featured Image' };
			const outsideLoop = editor.canvas
				.getByRole( 'document', featuredImage )
				.first();
			const inLoop = editor.canvas
				.getByRole( 'document', { name: 'Block: Query Loop' } )
				.getByRole( 'document', featuredImage );
			const toggle = page
				.getByRole( 'region', { name: 'Editor settings' } )
				.getByRole( 'checkbox', { name: 'Feature the first image' } );
			const fallbackImage = editor.canvas
				.locator(
					`.wp-block-post-featured-image img[src="${ FIRST_IMAGE }"]`
				)
				.filter( { visible: true } );

			await inLoop.click();
			await toggle.click();
			await expect( fallbackImage ).toHaveCount( 1 );
			await toggle.click();
			await expect( fallbackImage ).toHaveCount( 0 );
			await expect( toggle ).toHaveCount( 1 );

			await outsideLoop.click();
			await expect( toggle ).toHaveCount( 0 );
		} );
	} );
} );
