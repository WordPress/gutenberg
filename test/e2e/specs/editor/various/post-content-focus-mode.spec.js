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
		// The REST API only lists template parts of the active theme, so
		// delete them before switching away from emptytheme.
		await requestUtils.deleteAllTemplates( 'wp_template_part' );
		await requestUtils.activateTheme( 'twentytwentyone' );
		await requestUtils.resetPreferences();
		await requestUtils.deleteAllPosts();
		await requestUtils.deleteAllBlocks();
	} );

	test( 'focuses the surviving paragraph after removing the first two', async ( {
		admin,
		editor,
		page,
		pageUtils,
		postContentFocusMode,
	} ) => {
		await admin.createNewPost();
		for ( const content of [ 'First', 'Second', 'Third' ] ) {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content },
			} );
		}
		await postContentFocusMode.enableShowTemplate();

		await editor.canvas.getByText( 'First', { exact: true } ).click();
		await editor.canvas
			.getByText( 'Second', { exact: true } )
			.click( { modifiers: [ 'Shift' ] } );
		await pageUtils.pressKeys( 'access+z' );

		await expect
			.poll( () =>
				page.evaluate( () => {
					const store = window.wp.data.select( 'core/block-editor' );
					const selected = store.getSelectedBlockClientId();
					return store.getBlockAttributes( selected )?.content;
				} )
			)
			.toBe( 'Third' );
		await page.keyboard.type( 'Edited ' );
		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Paragraph' } )
		).toHaveText( 'Edited Third' );
	} );

	test( 'keeps an editable target after removing the last paragraph', async ( {
		admin,
		editor,
		page,
		pageUtils,
		postContentFocusMode,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Last paragraph' },
		} );
		await postContentFocusMode.enableShowTemplate();

		await editor.canvas.getByText( 'Last paragraph' ).click();
		await pageUtils.pressKeys( 'access+z' );
		await expect
			.poll( () =>
				page.evaluate( () => {
					const store = window.wp.data.select( 'core/block-editor' );
					return store.getBlockName(
						store.getSelectedBlockClientId()
					);
				} )
			)
			.toBe( 'core/paragraph' );
		await page.keyboard.type( 'New paragraph' );

		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Paragraph' } )
		).toHaveText( 'New paragraph' );
	} );

	test( 'keeps an editable target after removing the last paragraph and its Group', async ( {
		admin,
		editor,
		page,
		pageUtils,
		postContentFocusMode,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/group',
			innerBlocks: [
				{
					name: 'core/paragraph',
					attributes: { content: 'Last paragraph in Group' },
				},
			],
		} );
		await postContentFocusMode.enableShowTemplate();

		await editor.canvas.getByText( 'Last paragraph in Group' ).click();
		await pageUtils.pressKeys( 'access+z' );
		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Group' } )
		).toHaveCount( 0 );
		await expect
			.poll( () =>
				page.evaluate( () => {
					const store = window.wp.data.select( 'core/block-editor' );
					return store.getBlockName(
						store.getSelectedBlockClientId()
					);
				} )
			)
			.toBe( 'core/paragraph' );
		await page.keyboard.type( 'New paragraph' );

		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Paragraph' } )
		).toHaveText( 'New paragraph' );
	} );

	test( 'stops block selection at Title before disabled Post Content', async ( {
		admin,
		editor,
		page,
		postContentFocusMode,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Page paragraph' },
		} );
		await postContentFocusMode.enableShowTemplate();

		const title = editor.canvas.getByRole( 'document', {
			name: 'Block: Title',
		} );
		await title.click();
		await page.keyboard.press( 'Shift+ArrowDown' );
		await expect.poll( editor.getFocusOwnerLabel ).toBe( 'Block: Title' );
		expect(
			await page.evaluate( () => {
				const store = window.wp.data.select( 'core/block-editor' );
				return store
					.getSelectedBlockClientIds()
					.map( ( id ) => store.getBlockName( id ) );
			} )
		).toEqual( [ 'core/post-title' ] );
		await page.keyboard.press( 'ArrowDown' );
		expect(
			await page.evaluate( () => {
				const store = window.wp.data.select( 'core/block-editor' );
				return store
					.getSelectedBlockClientIds()
					.map( ( id ) => store.getBlockName( id ) );
			} )
		).not.toContain( 'core/post-content' );
	} );

	test( 'keeps selection inside Post Content when extending above its first paragraph (@firefox, @webkit)', async ( {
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
		await postContentFocusMode.enableShowTemplate();

		await editor.canvas.getByText( 'First paragraph' ).click();
		await page.keyboard.press( 'Home' );
		await page.keyboard.press( 'Shift+ArrowUp' );
		await expect
			.poll( () =>
				page.evaluate( () => {
					const store = window.wp.data.select( 'core/block-editor' );
					return store
						.getSelectedBlockClientIds()
						.map( ( id ) => store.getBlockName( id ) );
				} )
			)
			.toEqual( [ 'core/paragraph' ] );
		await page.keyboard.type( 'Edited ' );
		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Paragraph' } )
		).toHaveText( 'Edited First paragraph' );
	} );

	test( 'extends selection across paragraphs within Post Content (@firefox, @webkit)', async ( {
		admin,
		editor,
		page,
		postContentFocusMode,
	} ) => {
		await admin.createNewPost();
		for ( const content of [ 'First paragraph', 'Second paragraph' ] ) {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content },
			} );
		}
		await postContentFocusMode.enableShowTemplate();

		await editor.canvas.getByText( 'Second paragraph' ).click();
		await page.keyboard.press( 'Home' );
		await page.keyboard.press( 'Shift+ArrowUp' );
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
		await page.keyboard.press( 'Shift+ArrowUp' );
		await page.keyboard.press( 'Shift+ArrowUp' );
		await page.keyboard.press( 'Shift+ArrowUp' );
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
		await expect
			.poll( () =>
				editor.canvas
					.getByText( 'First paragraph' )
					.evaluate( ( element ) =>
						element.ownerDocument.defaultView
							.getSelection()
							.toString()
					)
			)
			.toContain( 'First paragraph' );
	} );

	test( 'extends text selection toward the start of right-to-left Post Content (@firefox, @webkit)', async ( {
		admin,
		browserName,
		editor,
		page,
		postContentFocusMode,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'שלום' },
		} );
		await postContentFocusMode.enableShowTemplate();

		const paragraph = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		await paragraph.click();
		await paragraph.evaluate( ( element ) => {
			element.setAttribute( 'dir', 'rtl' );
			const text = element.firstChild;
			const end = text.textContent.length;
			element.ownerDocument
				.getSelection()
				.setBaseAndExtent( text, end, text, end );
		} );
		// Firefox extends the selection in logical order by default.
		await page.keyboard.press(
			browserName === 'firefox' ? 'Shift+ArrowLeft' : 'Shift+ArrowRight'
		);

		await expect
			.poll( () =>
				paragraph.evaluate( ( element ) =>
					element.ownerDocument.getSelection().toString()
				)
			)
			.toBe( 'ם' );
	} );

	test( 'keeps the selection when a shift-click ends on the disabled Post Content wrapper', async ( {
		admin,
		editor,
		page,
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
		await editor.canvas.getByText( 'Page paragraph' ).click();
		await page.keyboard.press( 'Home' );
		await page.keyboard.press( 'Shift+End' );
		// Exercise the mouseup path with the native range still in the paragraph.
		await postContent.dispatchEvent( 'mouseup', {
			shiftKey: true,
		} );
		await expect
			.poll( () =>
				page.evaluate( () => {
					const store = window.wp.data.select( 'core/block-editor' );
					return store
						.getSelectedBlockClientIds()
						.map( ( id ) => store.getBlockName( id ) );
				} )
			)
			.toEqual( [ 'core/paragraph' ] );
	} );

	test( 'hides the hover outline on the disabled Post Content wrapper', async ( {
		admin,
		editor,
		page,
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
		await postContent.evaluate( ( element ) => {
			element.style.padding = '40px';
		} );
		const box = await postContent.boundingBox();
		await page.mouse.move( box.x + 10, box.y + 10 );
		await expect( postContent ).toHaveClass( /is-hovered/ );
		await expect
			.poll( () =>
				postContent.evaluate(
					( element ) =>
						element.ownerDocument.defaultView.getComputedStyle(
							element,
							'::after'
						).outlineStyle
				)
			)
			.toBe( 'none' );
	} );

	test( 'shows the hover outline on an editable block inside Post Content', async ( {
		admin,
		editor,
		page,
		postContentFocusMode,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Page paragraph' },
		} );
		await postContentFocusMode.enableShowTemplate();
		await page.evaluate( () => {
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock();
		} );

		const paragraph = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		await paragraph.hover();
		await expect( paragraph ).toHaveClass( /is-hovered/ );
		await expect
			.poll( () =>
				paragraph.evaluate(
					( element ) =>
						element.ownerDocument.defaultView.getComputedStyle(
							element,
							'::after'
						).outlineStyle
				)
			)
			.toBe( 'solid' );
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

	test( 'keeps the wrapper unselected when using its custom appender', async ( {
		admin,
		editor,
		page,
		pageUtils,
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
		const appender = wrapper.getByRole( 'button', {
			name: 'Add Paragraph',
		} );
		await appender.click();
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

		await page.keyboard.press( 'ArrowDown' );
		await expect( appender ).toBeFocused();
		await pageUtils.pressKeys( 'primary+a' );
		await expect( wrapper ).not.toHaveClass( /is-selected/ );
		await expect( appender ).toBeFocused();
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

	// Post Content is an inner block controller, so an undo that moves the
	// caret between two of its blocks crosses the same controlled container.
	// See https://github.com/WordPress/gutenberg/pull/82706.
	test( 'undo moves the caret between blocks of the same Post Content', async ( {
		admin,
		editor,
		page,
		pageUtils,
		postContentFocusMode,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'First' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Second' },
		} );
		await postContentFocusMode.enableShowTemplate();

		const postContentText = () => postContentFocusMode.getPostContentText();

		// Edit the first block, then the second, leaving the caret in the
		// second.
		await postContentFocusMode.waitForPostContentVisible();
		await editor.selectBlocks( editor.canvas.getByText( 'First' ) );
		await page.keyboard.press( 'End' );
		await page.keyboard.type( '-a' );
		await expect.poll( postContentText ).toEqual( [ 'First-a', 'Second' ] );

		await editor.selectBlocks( editor.canvas.getByText( 'Second' ) );
		await page.keyboard.press( 'End' );
		await page.keyboard.type( '-b' );
		await expect
			.poll( postContentText )
			.toEqual( [ 'First-a', 'Second-b' ] );

		// Each edit is an undo level of its own.
		await pageUtils.pressKeys( 'primary+z' );
		await expect.poll( postContentText ).toEqual( [ 'First-a', 'Second' ] );
		await pageUtils.pressKeys( 'primary+z' );
		await expect.poll( postContentText ).toEqual( [ 'First', 'Second' ] );

		// The caret was in the second block and has to follow the undo to
		// the first one.
		const selected = await page.evaluate( () => {
			const { getSelectedBlockClientId, getBlockAttributes } =
				window.wp.data.select( 'core/block-editor' );
			const clientId = getSelectedBlockClientId();
			return clientId
				? getBlockAttributes( clientId )?.content?.toString?.()
				: null;
		} );
		expect( selected ).toBe( 'First' );
	} );

	// The undo level that typing opens starts from the selection the last
	// undo restored, so the next undo hands back that same selection, and
	// has to restore it again.
	// See https://github.com/WordPress/gutenberg/pull/82706.
	test( 'undo moves the caret back on undo, type, undo', async ( {
		admin,
		editor,
		page,
		pageUtils,
		postContentFocusMode,
		requestUtils,
	} ) => {
		// A saved paragraph, so no undo level can remove it.
		const { id } = await requestUtils.createPost( {
			content:
				'<!-- wp:paragraph --><p>Hello world</p><!-- /wp:paragraph -->',
		} );
		await admin.editPost( id );
		await postContentFocusMode.enableShowTemplate();

		// Type after "Hello", then undo.
		await editor.canvas.getByText( 'Hello world' ).click();
		await page.keyboard.press( 'End' );
		for ( let i = 0; i < ' world'.length; i++ ) {
			await page.keyboard.press( 'ArrowLeft' );
		}
		await postContentFocusMode.waitForPostContentVisible();
		await page.keyboard.type( '-a' );
		await expect
			.poll( () => postContentFocusMode.getPostContentText() )
			.toEqual( [ 'Hello-a world' ] );
		await pageUtils.pressKeys( 'primary+z' );
		await expect
			.poll( () => postContentFocusMode.getPostContentText() )
			.toEqual( [ 'Hello world' ] );

		// Type again at the caret the undo restored, then undo again.
		await page.keyboard.type( '-b' );
		await expect
			.poll( () => postContentFocusMode.getPostContentText() )
			.toEqual( [ 'Hello-b world' ] );
		await pageUtils.pressKeys( 'primary+z' );
		await expect
			.poll( () => postContentFocusMode.getPostContentText() )
			.toEqual( [ 'Hello world' ] );

		// The caret is back after "Hello", not after the undone text.
		await page.keyboard.type( '-c' );
		await expect
			.poll( () => postContentFocusMode.getPostContentText() )
			.toEqual( [ 'Hello-c world' ] );
	} );

	test( 'undo of creating an unsynced pattern makes its blocks editable again', async ( {
		admin,
		editor,
		page,
		postContentFocusMode,
		requestUtils,
	} ) => {
		// A Group without metadata, so undo removes the metadata entirely.
		const { id } = await requestUtils.createPost( {
			content:
				'<!-- wp:group --><div class="wp-block-group"><!-- wp:paragraph --><p>One</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>Two</p><!-- /wp:paragraph --></div><!-- /wp:group -->',
		} );
		await admin.editPost( id );
		await postContentFocusMode.enableShowTemplate();
		await postContentFocusMode.waitForPostContentVisible();

		const getGroupState = () =>
			page.evaluate( () => {
				const { getBlocksByName, getBlocks, getBlockEditingMode } =
					window.wp.data.select( 'core/block-editor' );
				const [ postContentId ] =
					getBlocksByName( 'core/post-content' );
				const [ group ] = getBlocks( postContentId );
				return {
					metadata: group.attributes.metadata ?? null,
					innerBlockEditingModes: group.innerBlocks.map( ( block ) =>
						getBlockEditingMode( block.clientId )
					),
				};
			} );
		await expect.poll( getGroupState ).toEqual( {
			metadata: null,
			innerBlockEditingModes: [ 'default', 'default' ],
		} );

		await editor.selectBlocks(
			editor.canvas.getByRole( 'document', { name: 'Block: Group' } )
		);
		await editor.showBlockToolbar();
		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Options' } )
			.click();
		await page.getByRole( 'menuitem', { name: 'Create pattern' } ).click();
		const createPatternDialog = page.getByRole( 'dialog', {
			name: 'add pattern',
		} );
		await createPatternDialog
			.getByRole( 'textbox', { name: 'Name' } )
			.fill( 'Unsynced pattern' );
		await createPatternDialog
			.getByRole( 'checkbox', { name: 'Synced' } )
			.setChecked( false );
		await createPatternDialog
			.getByRole( 'button', { name: 'Add' } )
			.click();
		await expect
			.poll(
				async () => ( await getGroupState() ).innerBlockEditingModes
			)
			.toEqual( [ 'contentOnly', 'contentOnly' ] );

		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Undo' } )
			.click();

		await expect.poll( getGroupState ).toEqual( {
			metadata: null,
			innerBlockEditingModes: [ 'default', 'default' ],
		} );
	} );

	// A Navigation block with a `ref` controls its own inner blocks, which it
	// loads from the menu. Without one, its inner blocks are part of the post.
	// So an undo that removes the `ref` has to bring back the inner blocks the
	// post had before.
	test.describe( 'Navigation block in Post Content', () => {
		test.beforeAll( async ( { requestUtils } ) => {
			await requestUtils.deleteAllMenus();
			await requestUtils.createNavigationMenu( {
				title: 'Test Menu',
				content:
					'<!-- wp:navigation-link {"label":"Menu link","type":"custom","url":"https://example.com/menu","kind":"custom"} /-->',
			} );
		} );

		test.afterAll( async ( { requestUtils } ) => {
			await requestUtils.deleteAllMenus();
		} );

		test( 'undo of choosing a menu brings back its inline links', async ( {
			admin,
			editor,
			page,
			postContentFocusMode,
			requestUtils,
		} ) => {
			const { id } = await requestUtils.createPost( {
				content:
					'<!-- wp:navigation --><!-- wp:navigation-link {"label":"Inline link","type":"custom","url":"https://example.com/inline","kind":"custom"} /--><!-- /wp:navigation -->',
			} );
			await admin.editPost( id );
			await postContentFocusMode.enableShowTemplate();
			await postContentFocusMode.waitForPostContentVisible();

			const navigation = editor.canvas.getByRole( 'document', {
				name: 'Block: Navigation',
			} );
			await expect( navigation.getByText( 'Inline link' ) ).toBeVisible();

			await editor.selectBlocks( navigation );
			await editor.openDocumentSettingsSidebar();
			await page
				.getByRole( 'region', { name: 'Editor settings' } )
				.getByRole( 'button', {
					name: 'Choose or create a Navigation Menu',
				} )
				.click();
			await page
				.getByRole( 'menuitemradio', { name: 'Test Menu' } )
				.click();
			await expect( navigation.getByText( 'Menu link' ) ).toBeVisible();

			await page
				.getByRole( 'region', { name: 'Editor top bar' } )
				.getByRole( 'button', { name: 'Undo' } )
				.click();

			await expect( navigation.getByText( 'Inline link' ) ).toBeVisible();
			await expect( navigation.getByText( 'Menu link' ) ).toBeHidden();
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

		// The template part is an inner block controller too, but it renders
		// another entity, so a caret in it must not stop an undo in Post
		// Content from moving the caret back.
		// See https://github.com/WordPress/gutenberg/pull/82706.
		test( 'undo moves the caret back into Post Content from Post Title', async ( {
			admin,
			editor,
			page,
			pageUtils,
			postContentFocusMode,
			requestUtils,
		} ) => {
			// A saved paragraph, so no undo level can remove it.
			const { id } = await requestUtils.createPost( {
				content:
					'<!-- wp:paragraph --><p>Initial content</p><!-- /wp:paragraph -->',
			} );
			await admin.editPost( id );
			await postContentFocusMode.enableShowTemplate();

			await editor.canvas.getByText( 'Initial content' ).click();
			await page.keyboard.press( 'End' );
			await postContentFocusMode.waitForPostContentVisible();
			await page.keyboard.type( '-a' );
			await expect
				.poll( () => postContentFocusMode.getPostContentText() )
				.toEqual( [ 'Initial content-a' ] );

			// Move the caret to Post Title, in the same template part.
			await editor.selectBlocks(
				editor.canvas.getByRole( 'document', { name: 'Block: Title' } )
			);
			await expect
				.poll( () => postContentFocusMode.getSelectedBlockName() )
				.toBe( 'core/post-title' );

			await pageUtils.pressKeys( 'primary+z' );
			await expect
				.poll( () => postContentFocusMode.getPostContentText() )
				.toEqual( [ 'Initial content' ] );

			expect( await postContentFocusMode.getSelectedBlockName() ).toBe(
				'core/paragraph'
			);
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

	// The same post is rendered by two Post Content blocks, which are inner
	// block controllers sharing one entity.
	// See https://github.com/WordPress/gutenberg/issues/79096.
	test.describe( 'duplicate Post Content instances', () => {
		test.beforeAll( async ( { requestUtils } ) => {
			await requestUtils.createTemplate( 'wp_template_part', {
				slug: 'content-area',
				title: 'Content Area',
				content:
					'<!-- wp:post-content {"layout":{"inherit":true}} /-->',
			} );

			// One Post Content at the template root, another nested inside a
			// template part, both rendering the same post.
			await requestUtils.createTemplate( 'wp_template', {
				slug: 'singular',
				title: 'Singular',
				content: [
					'<!-- wp:template-part {"slug":"header","tagName":"header","theme":"emptytheme"} /-->',
					'<!-- wp:post-content {"layout":{"inherit":true}} /-->',
					'<!-- wp:template-part {"slug":"content-area","theme":"emptytheme"} /-->',
				].join( '\n' ),
			} );
		} );

		test.afterAll( async ( { requestUtils } ) => {
			await requestUtils.deleteAllTemplates( 'wp_template' );
			await requestUtils.deleteAllTemplates( 'wp_template_part' );
		} );

		test( 'typing in one instance leaves the caret and selection in that instance', async ( {
			admin,
			editor,
			page,
			postContentFocusMode,
		} ) => {
			await admin.createNewPost();
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: 'Shared' },
			} );
			await postContentFocusMode.enableShowTemplate();
			// Wait for both instances before clearing the selection below. One
			// that mounts later restores the post's selection into its own copy,
			// and the toolbar of that copy covers the paragraph clicked here.
			await expect( editor.canvas.getByText( 'Shared' ) ).toHaveCount(
				2
			);
			await postContentFocusMode.waitForPostContentVisible();

			// Identify the Post Content at the template root, as opposed to
			// the one nested inside the template part.
			const { rootParagraph, nestedPostContent } = await page.evaluate(
				() => {
					const {
						getBlocksByName,
						getBlockOrder,
						getBlockParents,
						getBlockName,
					} = window.wp.data.select( 'core/block-editor' );
					const isNested = ( clientId ) =>
						getBlockParents( clientId ).some(
							( parent ) =>
								getBlockName( parent ) === 'core/template-part'
						);
					const all = getBlocksByName( 'core/post-content' );
					const root = all.find(
						( clientId ) => ! isNested( clientId )
					);
					return {
						rootParagraph: getBlockOrder( root )[ 0 ],
						nestedPostContent: all.find( isNested ),
					};
				}
			);

			// Clear the selection so no block toolbar overlaps the paragraph.
			await page.evaluate( () => {
				window.wp.data
					.dispatch( 'core/block-editor' )
					.clearSelectedBlock();
			} );
			await editor.canvas
				.locator( `[data-block="${ rootParagraph }"]` )
				.click();

			// Record every time the selection enters the nested instance.
			// A steal is momentary — the canvas scrolls as soon as it
			// happens, even if the selection later recovers — so asserting
			// on the final selection alone misses it.
			await page.evaluate( ( nestedClientId ) => {
				const { getSelectedBlockClientId, getBlockParents } =
					window.wp.data.select( 'core/block-editor' );
				window.__selectionsInNestedInstance = [];
				window.wp.data.subscribe( () => {
					const selected = getSelectedBlockClientId();
					if (
						selected &&
						getBlockParents( selected ).includes(
							nestedClientId
						) &&
						window.__selectionsInNestedInstance.at( -1 ) !==
							selected
					) {
						window.__selectionsInNestedInstance.push( selected );
					}
				} );
			}, nestedPostContent );

			await page.keyboard.press( 'End' );
			await page.keyboard.type( ' edited' );

			// The edit reaches both instances, since they render one post.
			await expect(
				editor.canvas.getByText( 'Shared edited' )
			).toHaveCount( 2 );

			// …and the selection never enters the nested instance.
			expect(
				await page.evaluate( () => window.__selectionsInNestedInstance )
			).toEqual( [] );
		} );
	} );

	test( 'preserves post URL when editing a template part in focus mode and reloading', async ( {
		admin,
		editor,
		page,
		postContentFocusMode,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Post content before template part edit' },
		} );
		await editor.saveDraft();

		const postUrl = page.url();
		expect( postUrl ).toMatch( /post=\d+/ );

		await postContentFocusMode.enableShowTemplate();

		const headerTemplatePart = editor.canvas.getByRole( 'document', {
			name: 'Block: header',
		} );
		await editor.selectBlocks( headerTemplatePart );
		await editor.clickBlockToolbarButton( 'Edit original' );

		await expect(
			page
				.getByRole( 'region', { name: 'Editor top bar' } )
				.getByRole( 'button', { name: 'Back', exact: true } )
		).toBeVisible();

		// Edit and save the template part so it gets a database wp_id.
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Edited header' },
		} );
		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Save', exact: true } )
			.click();
		await expect
			.poll( () =>
				page.evaluate(
					() =>
						window.wp.data.select( 'core/editor' ).getCurrentPost()
							?.wp_id
				)
			)
			.toBeTruthy();

		expect( page.url() ).toBe( postUrl );

		await page.reload();
		await postContentFocusMode.waitForPostContentVisible();
		await expect(
			editor.canvas.getByText( 'Post content before template part edit' )
		).toBeVisible();
		expect( page.url() ).toBe( postUrl );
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
	 * Returns the content of Post Content's inner blocks.
	 *
	 * @return {string[]} The content of each block inside Post Content.
	 */
	async getPostContentText() {
		return await this.page.evaluate( () => {
			const { getBlocksByName, getBlockOrder, getBlockAttributes } =
				window.wp.data.select( 'core/block-editor' );
			const [ postContentId ] = getBlocksByName( 'core/post-content' );
			return getBlockOrder( postContentId ).map( ( id ) =>
				getBlockAttributes( id )?.content?.toString?.()
			);
		} );
	}

	/**
	 * Returns the name of the selected block.
	 *
	 * @return {string|null} The selected block's name, or null.
	 */
	async getSelectedBlockName() {
		return await this.page.evaluate( () => {
			const { getSelectedBlockClientId, getBlockName } =
				window.wp.data.select( 'core/block-editor' );
			const clientId = getSelectedBlockClientId();
			return clientId ? getBlockName( clientId ) : null;
		} );
	}

	/**
	 * Waits until the canvas counts every Post Content as visible, which it
	 * reports a moment after rendering. Until then, a Post Content is neither
	 * selected nor visible, so it reads the post asynchronously. When typing
	 * is quickly undone, it then misses both edits: its blocks keep the typing
	 * while the post no longer has it.
	 */
	async waitForPostContentVisible() {
		await expect
			.poll( () =>
				this.page.evaluate( () => {
					const { getBlocksByName, __unstableGetVisibleBlocks } =
						window.wp.data.select( 'core/block-editor' );
					const visible = __unstableGetVisibleBlocks();
					const clientIds = getBlocksByName( 'core/post-content' );
					return (
						clientIds.length > 0 &&
						clientIds.every( ( clientId ) =>
							visible.has( clientId )
						)
					);
				} )
			)
			.toBe( true );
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
