const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.use( {
	postContentFocusMode: async ( { editor, page }, use ) => {
		await use( new PostContentFocusMode( { editor, page } ) );
	},
} );

// Post content focus mode (aka the 'Show template' option when editing a post or page).
test.describe( 'Post Content focus mode', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.beforeEach( async ( { requestUtils } ) => {
		// "Show template" persists the rendering mode in user preferences.
		// Reset before each test so it starts in post-only mode regardless
		// of state leaked from previous tests or test files in the shard.
		await requestUtils.resetPreferences();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
		await requestUtils.resetPreferences();
	} );

	test( 'keeps the page editable when the template wrapper is clicked', async ( {
		admin,
		editor,
		page,
		postContentFocusMode,
	} ) => {
		await admin.createNewPost( { postType: 'page' } );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Editable paragraph' },
		} );
		await postContentFocusMode.enableShowTemplate();
		const wrapper = editor.canvas.locator(
			'[data-type="core/post-content"]'
		);
		await expect( wrapper ).toBeVisible();
		await expect( wrapper ).not.toHaveAttribute( 'inert' );
		// Give the wrapper a click target independent of the theme's spacing.
		const position = await wrapper.evaluate( ( el ) => {
			el.style.paddingBottom = '48px';
			const bounds = el.getBoundingClientRect();
			return {
				x: Math.floor( bounds.width * 0.75 ),
				y: Math.floor( bounds.height ) - 12,
			};
		} );
		await wrapper.click( { position } );
		const selectedNames = () =>
			page.evaluate( () => {
				const store = window.wp.data.select( 'core/block-editor' );
				return store
					.getSelectedBlockClientIds()
					.map( ( id ) => store.getBlockName( id ) );
			} );
		await expect.poll( selectedNames ).not.toContain( 'core/post-content' );
		const paragraph = editor.canvas.getByText( 'Editable paragraph', {
			exact: true,
		} );
		await paragraph.click();
		await page.keyboard.press( 'End' );
		await page.keyboard.type( ' changed' );
		await expect(
			editor.canvas.getByText( 'Editable paragraph changed', {
				exact: true,
			} )
		).toBeVisible();
		await expect.poll( selectedNames ).toEqual( [ 'core/paragraph' ] );
		await page.keyboard.press( 'ControlOrMeta+a' );
		await page.keyboard.press( 'ControlOrMeta+a' );
		await expect.poll( selectedNames ).not.toContain( 'core/post-content' );

		await page.getByRole( 'button', { name: 'Document Overview' } ).click();
		const tree = page.getByRole( 'treegrid', {
			name: 'Block navigation structure',
		} );
		const title = tree.getByRole( 'link', { name: 'Title', exact: true } );
		const content = tree.getByRole( 'link', {
			name: 'Content',
			exact: true,
		} );
		await title.click();
		await expect.poll( selectedNames ).toEqual( [ 'core/post-title' ] );
		await content.click( { modifiers: [ 'Shift' ] } );
		await expect.poll( selectedNames ).toEqual( [ 'core/post-title' ] );
		await title.press( 'Shift+ArrowDown' );
		await expect.poll( selectedNames ).not.toContain( 'core/post-content' );
		await title.press( 'ArrowDown' );
		await expect( content ).toBeFocused();
		await content.press( 'Enter' );
		await expect.poll( selectedNames ).not.toContain( 'core/post-content' );
		await title.press( 'ControlOrMeta+a' );
		await expect.poll( selectedNames ).not.toContain( 'core/post-content' );
	} );

	test( 'allows selecting Post Content when editing the template itself', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.visitSiteEditor( {
			postId: 'emptytheme//singular',
			postType: 'wp_template',
			canvas: 'edit',
		} );
		const wrapper = editor.canvas.locator(
			'[data-type="core/post-content"]'
		);
		await expect( wrapper ).toBeVisible();
		await editor.selectBlocks( wrapper );
		await expect
			.poll( () =>
				page.evaluate( () => {
					const store = window.wp.data.select( 'core/block-editor' );
					return store.getBlockName(
						store.getSelectedBlockClientId()
					);
				} )
			)
			.toBe( 'core/post-content' );
	} );

	test( 'inserts blocks into Post Content from different selection states', async ( {
		admin,
		editor,
		page,
		postContentFocusMode,
	} ) => {
		await admin.createNewPost();

		// Add initial content.
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Initial paragraph' },
		} );

		await postContentFocusMode.enableShowTemplate();

		await test.step( 'No selection: inserts at end of Post Content', async () => {
			await page.evaluate( () => {
				window.wp.data
					.dispatch( 'core/block-editor' )
					.clearSelectedBlock();
			} );

			await postContentFocusMode.insertBlockViaGlobalInserter(
				'Heading'
			);

			expect(
				await postContentFocusMode.getPostContentInnerBlockNames()
			).toEqual( [ 'core/paragraph', 'core/heading' ] );
		} );

		await test.step( 'Post Content refuses selection and insertion stays inside the page', async () => {
			const postContent = editor.canvas.getByRole( 'document', {
				name: 'Block: Content',
				exact: true,
			} );
			await editor.selectBlocks( postContent );
			await expect
				.poll( () =>
					page.evaluate( () => {
						const store =
							window.wp.data.select( 'core/block-editor' );
						return store
							.getSelectedBlockClientIds()
							.some(
								( id ) =>
									store.getBlockName( id ) ===
									'core/post-content'
							);
					} )
				)
				.toBe( false );

			await postContentFocusMode.insertBlockViaGlobalInserter(
				'Heading'
			);

			expect(
				await postContentFocusMode.getPostContentInnerBlockNames()
			).toEqual( [ 'core/paragraph', 'core/heading', 'core/heading' ] );
		} );

		await test.step( 'Post content inner block selected: inserts after selected block', async () => {
			// Select the first paragraph.
			const paragraph = editor.canvas.getByText( 'Initial paragraph' );
			await editor.selectBlocks( paragraph );

			await postContentFocusMode.insertBlockViaGlobalInserter(
				'Heading'
			);

			// The new heading is inserted after the selected paragraph.
			expect(
				await postContentFocusMode.getPostContentInnerBlockNames()
			).toEqual( [
				'core/paragraph',
				'core/heading',
				'core/heading',
				'core/heading',
			] );
		} );

		await test.step( 'Hiding the template removes it from the canvas', async () => {
			await page
				.getByRole( 'region', { name: 'Editor top bar' } )
				.getByRole( 'button', { name: 'View', exact: true } )
				.click();
			const showTemplateButton = page.getByRole( 'menuitemcheckbox', {
				name: 'Show template',
			} );
			await showTemplateButton.click();
			await expect( showTemplateButton ).toHaveAttribute(
				'aria-checked',
				'false'
			);
			await page.keyboard.press( 'Escape' );

			await expect(
				editor.canvas.getByRole( 'document', { name: 'Block: header' } )
			).toBeHidden();
			await expect(
				editor.canvas.getByText( 'Initial paragraph' )
			).toBeVisible();
		} );
	} );

	// Check for regressions of https://github.com/WordPress/gutenberg/issues/76101.
	test.describe( 'post content inside a template part', () => {
		test.beforeAll( async ( { requestUtils } ) => {
			// Create a template part that contains post-title and post-content.
			await requestUtils.createTemplate( 'wp_template_part', {
				slug: 'content-area',
				title: 'Content Area',
				content: [
					'<!-- wp:post-featured-image /-->',
					'<!-- wp:post-content {"layout":{"inherit":true}} /-->',
					'<!-- wp:post-title /-->',
				].join( '\n' ),
			} );

			// Override the singular template so post-content is inside a template part.
			await requestUtils.createTemplate( 'wp_template', {
				slug: 'singular',
				title: 'Singular',
				content: [
					'<!-- wp:template-part {"slug":"header","tagName":"header","theme":"emptytheme"} /-->',
					'<!-- wp:template-part {"slug":"content-area","theme":"emptytheme"} /-->',
				].join( '\n' ),
			} );
		} );

		test.afterAll( async ( { requestUtils } ) => {
			await requestUtils.deleteAllTemplates( 'wp_template' );
			await requestUtils.deleteAllTemplates( 'wp_template_part' );
		} );

		test( 'extends keyboard selection across Post Content', async ( {
			admin,
			editor,
			page,
			postContentFocusMode,
		} ) => {
			await admin.createNewPost();
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: 'Editable' },
			} );
			await postContentFocusMode.enableShowTemplate();
			const image = editor.canvas.locator(
				'[data-type="core/post-featured-image"]'
			);
			const selected = () =>
				page.evaluate( () => {
					const store = window.wp.data.select( 'core/block-editor' );
					return store
						.getSelectedBlockClientIds()
						.map( ( id ) => store.getBlockName( id ) );
				} );
			const range = [ 'core/post-featured-image', 'core/post-title' ];
			await editor.selectBlocks( image );
			await image.focus();
			await image.press( 'Shift+ArrowDown' );
			await expect.poll( selected ).toEqual( range );
			await page.keyboard.press( 'Shift+ArrowUp' );
			await expect
				.poll( selected )
				.toEqual( [ 'core/post-featured-image' ] );

			await page
				.getByRole( 'button', { name: 'Document Overview' } )
				.click();
			const tree = page.getByRole( 'treegrid', {
				name: 'Block navigation structure',
			} );
			const imageRow = tree.getByRole( 'link', {
				name: 'Featured Image',
				exact: true,
			} );
			const contentRow = tree.getByRole( 'link', {
				name: 'Content',
				exact: true,
			} );
			const titleRow = tree.getByRole( 'link', {
				name: 'Title',
				exact: true,
			} );
			await imageRow.click();
			await contentRow.press( 'ArrowLeft' );
			await imageRow.click();
			await imageRow.press( 'Shift+ArrowDown' );
			await expect( contentRow ).toBeFocused();
			await expect
				.poll( selected )
				.toEqual( [ 'core/post-featured-image' ] );
			await contentRow.press( 'Shift+ArrowDown' );
			await expect( titleRow ).toBeFocused();
			await expect.poll( selected ).toEqual( range );
		} );

		test( 'post title and content are editable and blocks can be inserted', async ( {
			admin,
			editor,
			page,
			postContentFocusMode,
		} ) => {
			await admin.createNewPost();

			// Add some initial content.
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: 'Initial content' },
			} );

			await postContentFocusMode.enableShowTemplate();

			const image = editor.canvas.locator(
				'[data-type="core/post-featured-image"]'
			);
			await expect( image ).toBeVisible();
			await editor.selectBlocks( image );
			await expect
				.poll( () =>
					page.evaluate( () => {
						const store =
							window.wp.data.select( 'core/block-editor' );
						return store.getBlockName(
							store.getSelectedBlockClientId()
						);
					} )
				)
				.toBe( 'core/post-featured-image' );

			await test.step( 'Post title is editable', async () => {
				const postTitle = editor.canvas.getByRole( 'document', {
					name: 'Block: Title',
				} );
				await expect( postTitle ).toBeVisible();
				await expect( postTitle ).not.toHaveAttribute( 'inert' );
				// Use selectBlocks to avoid toolbar interception issues.
				await editor.selectBlocks( postTitle );
				await page.keyboard.type( 'Test Post Title' );
			} );

			await test.step( 'Paragraph and Group blocks are available in the inserter', async () => {
				// Select the paragraph inside post content so the inserter
				// shows blocks available in that context.
				const paragraph = editor.canvas.getByText( 'Initial content' );
				await editor.selectBlocks( paragraph );

				// Open the global block inserter.
				await page
					.getByRole( 'button', {
						name: 'Block Inserter',
						exact: true,
					} )
					.click();

				const inserterPanel = page.getByRole( 'region', {
					name: 'Block Library',
				} );
				const searchBox = inserterPanel.getByRole( 'searchbox', {
					name: 'Search',
				} );

				// Search for Paragraph block (content block).
				await searchBox.fill( 'Paragraph' );
				await expect(
					inserterPanel
						.getByRole( 'tabpanel', { name: 'Blocks' } )
						.getByRole( 'option', {
							name: 'Paragraph',
							exact: true,
						} )
				).toBeVisible();

				// Search for Group block (non-content block, allowed
				// because post-content is the section root).
				await searchBox.fill( 'Group' );
				await expect(
					inserterPanel
						.getByRole( 'tabpanel', { name: 'Blocks' } )
						.getByRole( 'option', { name: 'Group' } )
				).toBeVisible();

				// Close the inserter.
				await page
					.getByRole( 'button', {
						name: 'Block Inserter',
						exact: true,
					} )
					.click();
			} );
		} );

		test( 'template part blocks outside post content are not editable', async ( {
			admin,
			editor,
			postContentFocusMode,
		} ) => {
			await admin.createNewPost();
			await postContentFocusMode.enableShowTemplate();

			// The header template part contains a site-title block.
			const headerTemplatePart = editor.canvas.getByRole( 'document', {
				name: 'Block: header',
			} );
			await expect( headerTemplatePart ).toBeVisible();

			// The site-title block inside the header should be inert.
			const siteTitle = headerTemplatePart.getByRole( 'document', {
				name: 'Block: Site Title',
			} );
			await expect( siteTitle ).toHaveAttribute( 'inert' );
		} );

		test( 'inserts blocks into Post Content from different selection states', async ( {
			admin,
			editor,
			page,
			postContentFocusMode,
		} ) => {
			await admin.createNewPost();

			// Add initial content.
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: 'Initial paragraph' },
			} );

			await postContentFocusMode.enableShowTemplate();

			// The template part's direct children should remain unchanged
			// throughout all steps.
			const expectedTemplatePart = [
				'core/post-featured-image',
				'core/post-content',
				'core/post-title',
			];

			await test.step( 'No selection: inserts at end of Post Content', async () => {
				await page.evaluate( () => {
					window.wp.data
						.dispatch( 'core/block-editor' )
						.clearSelectedBlock();
				} );

				await postContentFocusMode.insertBlockViaGlobalInserter(
					'Heading'
				);

				expect(
					await postContentFocusMode.getPostContentInnerBlockNames()
				).toEqual( [ 'core/paragraph', 'core/heading' ] );
				expect(
					await postContentFocusMode.getTemplatePartInnerBlockNames()
				).toEqual( expectedTemplatePart );
			} );

			await test.step( 'Template part selected: inserts into Post Content', async () => {
				// Select the template part that contains Post Content.
				await page.evaluate( () => {
					const { select, dispatch } = window.wp.data;
					const { getBlocksByName, getBlockRootClientId } =
						select( 'core/block-editor' );
					const [ postContentId ] =
						getBlocksByName( 'core/post-content' );
					const templatePartId =
						getBlockRootClientId( postContentId );
					dispatch( 'core/block-editor' ).selectBlock(
						templatePartId
					);
				} );

				await postContentFocusMode.insertBlockViaGlobalInserter(
					'Heading'
				);

				expect(
					await postContentFocusMode.getPostContentInnerBlockNames()
				).toEqual( [
					'core/paragraph',
					'core/heading',
					'core/heading',
				] );
				expect(
					await postContentFocusMode.getTemplatePartInnerBlockNames()
				).toEqual( expectedTemplatePart );
			} );

			await test.step( 'Post Content refuses selection and insertion stays inside the page', async () => {
				const postContent = editor.canvas.getByRole( 'document', {
					name: 'Block: Content',
					exact: true,
				} );
				await editor.selectBlocks( postContent );
				await expect
					.poll( () =>
						page.evaluate( () => {
							const store =
								window.wp.data.select( 'core/block-editor' );
							return store
								.getSelectedBlockClientIds()
								.some(
									( id ) =>
										store.getBlockName( id ) ===
										'core/post-content'
								);
						} )
					)
					.toBe( false );

				await postContentFocusMode.insertBlockViaGlobalInserter(
					'Heading'
				);

				expect(
					await postContentFocusMode.getPostContentInnerBlockNames()
				).toEqual( [
					'core/paragraph',
					'core/heading',
					'core/heading',
					'core/heading',
				] );
				expect(
					await postContentFocusMode.getTemplatePartInnerBlockNames()
				).toEqual( expectedTemplatePart );
			} );

			await test.step( 'Post content inner block selected: inserts after selected block', async () => {
				// Select the first paragraph (the initial content).
				const paragraph =
					editor.canvas.getByText( 'Initial paragraph' );
				await editor.selectBlocks( paragraph );

				await postContentFocusMode.insertBlockViaGlobalInserter(
					'Heading'
				);

				// The new heading is inserted after the selected paragraph.
				expect(
					await postContentFocusMode.getPostContentInnerBlockNames()
				).toEqual( [
					'core/paragraph',
					'core/heading',
					'core/heading',
					'core/heading',
					'core/heading',
				] );
				expect(
					await postContentFocusMode.getTemplatePartInnerBlockNames()
				).toEqual( expectedTemplatePart );
			} );
		} );
	} );
} );

class PostContentFocusMode {
	constructor( { editor, page } ) {
		this.editor = editor;
		this.page = page;
	}

	/**
	 * Opens the global block inserter, inserts a block by name, and closes
	 * the inserter.
	 *
	 * @param {string} blockName The label of the block to insert (e.g. 'Heading').
	 */
	async insertBlockViaGlobalInserter( blockName ) {
		await this.page
			.getByRole( 'button', {
				name: 'Block Inserter',
				exact: true,
			} )
			.click();

		const inserterPanel = this.page.getByRole( 'region', {
			name: 'Block Library',
		} );
		const searchBox = inserterPanel.getByRole( 'searchbox', {
			name: 'Search',
		} );
		await searchBox.fill( blockName );
		await inserterPanel
			.getByRole( 'tabpanel', { name: 'Blocks' } )
			.getByRole( 'option', { name: blockName, exact: true } )
			.click();

		// Close the inserter.
		await this.page
			.getByRole( 'button', {
				name: 'Block Inserter',
				exact: true,
			} )
			.click();
	}

	/**
	 * Returns the block names of Post Content's inner blocks.
	 *
	 * @return {string[]} Array of block names inside Post Content.
	 */
	async getPostContentInnerBlockNames() {
		return await this.page.evaluate( () => {
			const { getBlocksByName, getBlockOrder, getBlockName } =
				window.wp.data.select( 'core/block-editor' );
			const [ postContentId ] = getBlocksByName( 'core/post-content' );
			return getBlockOrder( postContentId ).map( ( id ) =>
				getBlockName( id )
			);
		} );
	}

	/**
	 * Returns the block names of the direct children of the template part
	 * that contains Post Content.
	 *
	 * @return {string[]} Array of block names inside the template part.
	 */
	async getTemplatePartInnerBlockNames() {
		return await this.page.evaluate( () => {
			const {
				getBlocksByName,
				getBlockOrder,
				getBlockName,
				getBlockRootClientId,
			} = window.wp.data.select( 'core/block-editor' );
			const [ postContentId ] = getBlocksByName( 'core/post-content' );
			const templatePartId = getBlockRootClientId( postContentId );
			return getBlockOrder( templatePartId ).map( ( id ) =>
				getBlockName( id )
			);
		} );
	}

	/**
	 * Enables the "Show template" toggle in the top bar View menu.
	 * If already enabled, this is a no-op.
	 */
	async enableShowTemplate() {
		await this.page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'View', exact: true } )
			.click();

		const showTemplateButton = this.page.getByRole( 'menuitemcheckbox', {
			name: 'Show template',
		} );

		// Only toggle if not already checked.
		const isChecked =
			await showTemplateButton.getAttribute( 'aria-checked' );
		if ( isChecked !== 'true' ) {
			await showTemplateButton.click();
		} else {
			// Close the dropdown without toggling.
			await this.page.keyboard.press( 'Escape' );
		}

		// Wait for the template parts to load.
		await expect(
			this.editor.canvas.getByRole( 'document', {
				name: 'Block: header',
			} )
		).toBeVisible();
	}
}
