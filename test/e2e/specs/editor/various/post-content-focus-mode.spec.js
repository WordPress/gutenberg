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

	test( 'keeps Post Content unselectable while its blocks remain editable and visible in List View', async ( {
		admin,
		editor,
		page,
		pageUtils,
		postContentFocusMode,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Page paragraph' },
		} );
		await postContentFocusMode.enableShowTemplate();

		const postContent = editor.canvas.getByRole( 'document', {
			name: 'Block: Content',
			exact: true,
		} );
		await expect( postContent ).toBeVisible();
		await expect( postContent ).not.toHaveAttribute( 'inert' );
		// Provide a reliably empty area on the wrapper to click.
		await postContent.evaluate( ( element ) => {
			element.style.padding = '40px';
		} );
		await page.evaluate( () => {
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock();
		} );
		const box = await postContent.boundingBox();
		await page.mouse.click( box.x + 10, box.y + 10 );
		await expect( postContent ).not.toHaveClass( /is-selected/ );

		const paragraph = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		await paragraph.getByText( 'Page paragraph' ).click();
		await page.keyboard.press( 'End' );
		await page.keyboard.type( ' edited' );
		await expect( paragraph ).toContainText( 'Page paragraph edited' );

		await pageUtils.pressKeys( 'access+o' );
		const listView = page.getByRole( 'treegrid', {
			name: 'Block navigation structure',
		} );
		await expect(
			listView.getByRole( 'gridcell', { name: 'Content', exact: true } )
		).not.toBeAttached();
		await expect(
			listView.getByRole( 'gridcell', { name: 'Paragraph', exact: true } )
		).toBeVisible();
	} );

	test( 'inserts into an empty Post Content block with the template shown', async ( {
		admin,
		postContentFocusMode,
	} ) => {
		await admin.createNewPost();
		await postContentFocusMode.enableShowTemplate();
		await postContentFocusMode.insertBlockViaGlobalInserter( 'Heading' );
		expect(
			await postContentFocusMode.getPostContentInnerBlockNames()
		).toEqual( [ 'core/heading' ] );
	} );

	test( 'keeps Post Content editable after resolving a Pattern block', async ( {
		admin,
		editor,
		page,
		postContentFocusMode,
	} ) => {
		await admin.createNewPost();
		await postContentFocusMode.enableShowTemplate();

		await page.evaluate( () => {
			const store = window.wp.data.select( 'core/block-editor' );
			const dispatch = window.wp.data.dispatch( 'core/block-editor' );
			const [ contentId ] = store.getBlocksByName( 'core/post-content' );
			dispatch.updateSettings( {
				__experimentalBlockPatterns: [
					...( store.getSettings().__experimentalBlockPatterns ||
						[] ),
					{
						name: 'test/content-pattern',
						title: 'Content pattern',
						content:
							'<!-- wp:paragraph --><p>Pattern text</p><!-- /wp:paragraph -->',
					},
				],
			} );
			dispatch.insertBlocks(
				window.wp.blocks.createBlock( 'core/pattern', {
					slug: 'test/content-pattern',
				} ),
				0,
				contentId
			);
		} );

		const paragraph = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		await expect( paragraph ).toContainText( 'Pattern text' );
		await paragraph.getByText( 'Pattern text' ).click();
		await page.keyboard.press( 'End' );
		await page.keyboard.type( ' edited' );
		await expect( paragraph ).toContainText( 'Pattern text edited' );
		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Content' } )
		).not.toHaveAttribute( 'inert' );
	} );

	test( 'selects all content without selecting the Post Content wrapper', async ( {
		admin,
		editor,
		page,
		pageUtils,
		postContentFocusMode,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'First paragraph' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Second paragraph' },
		} );
		await postContentFocusMode.enableShowTemplate();
		await editor.canvas.getByText( 'First paragraph' ).click();
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+a' );

		await expect
			.poll( () =>
				page.evaluate( () => {
					const store = window.wp.data.select( 'core/block-editor' );
					return store
						.getSelectedBlockClientIds()
						.map( ( id ) => store.getBlockName( id ) );
				} )
			)
			.toEqual( [ 'core/paragraph', 'core/paragraph' ] );
	} );

	test( 'inserts between blocks inside the unselectable Post Content wrapper', async ( {
		admin,
		editor,
		page,
		postContentFocusMode,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'First paragraph' },
		} );
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { content: 'Second heading' },
		} );
		await postContentFocusMode.enableShowTemplate();
		await editor.canvas.getByText( 'First paragraph' ).click();
		const heading = editor.canvas.getByRole( 'document', {
			name: 'Block: Heading',
		} );
		const box = await heading.boundingBox();
		await page.mouse.move( box.x + box.width / 2, box.y - 10, {
			steps: 10,
		} );
		await page.getByRole( 'button', { name: 'Add block' } ).click();
		const quickInserter = page.locator(
			'.block-editor-inserter__quick-inserter'
		);
		await quickInserter
			.getByRole( 'searchbox', { name: 'Search' } )
			.fill( 'Image' );
		await quickInserter
			.getByRole( 'option', { name: 'Image', exact: true } )
			.click();
		await expect
			.poll( () => postContentFocusMode.getPostContentInnerBlockNames() )
			.toEqual( [ 'core/paragraph', 'core/image', 'core/heading' ] );
	} );

	test( 'uses a custom appender inside an unselectable wrapper', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.createNewPost();
		await page.evaluate( () => {
			const { createElement } = window.wp.element;
			const {
				useBlockProps,
				useInnerBlocksProps,
				useBlockEditingMode,
				InnerBlocks,
			} = window.wp.blockEditor;
			window.wp.blocks.registerBlockType( 'test/disabled-wrapper', {
				apiVersion: 3,
				title: 'Disabled wrapper',
				category: 'design',
				edit: () => {
					useBlockEditingMode( 'disabled', { inherited: false } );
					const props = useInnerBlocksProps( useBlockProps(), {
						allowedBlocks: [ 'core/paragraph' ],
						renderAppender: InnerBlocks.ButtonBlockAppender,
					} );
					return createElement( 'div', props );
				},
				save: () => null,
			} );
			window.wp.data
				.dispatch( 'core/block-editor' )
				.insertBlocks(
					window.wp.blocks.createBlock( 'test/disabled-wrapper' )
				);
		} );
		const wrapper = editor.canvas.getByRole( 'document', {
			name: 'Block: Disabled wrapper',
		} );
		await wrapper.getByRole( 'button', { name: 'Add Paragraph' } ).click();
		await expect
			.poll( () =>
				page.evaluate( () => {
					const store = window.wp.data.select( 'core/block-editor' );
					const [ id ] = store.getBlocksByName(
						'test/disabled-wrapper'
					);
					return store.getBlockOrder( id ).map( store.getBlockName );
				} )
			)
			.toEqual( [ 'core/paragraph' ] );
		const paragraph = wrapper.getByRole( 'document', {
			name: 'Empty block; start writing or type forward slash to choose a block',
		} );
		await expect( paragraph ).toBeVisible();
		await page.keyboard.type( 'New paragraph' );
		await expect( wrapper.getByText( 'New paragraph' ) ).toBeVisible();
		await expect( wrapper ).not.toHaveClass( /is-selected/ );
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

		await test.step( 'Post Content selected: inserts at end of Post Content', async () => {
			const postContent = editor.canvas.getByRole( 'document', {
				name: 'Block: Content',
				exact: true,
			} );
			await editor.selectBlocks( postContent );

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
					'<!-- wp:post-title /-->',
					'<!-- wp:post-content {"layout":{"inherit":true}} /-->',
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
			// throughout all steps (post-title and post-content only).
			const expectedTemplatePart = [
				'core/post-title',
				'core/post-content',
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

			await test.step( 'Post Content selected: inserts at end of Post Content', async () => {
				const postContent = editor.canvas.getByRole( 'document', {
					name: 'Block: Content',
					exact: true,
				} );
				await editor.selectBlocks( postContent );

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
