const {
	test,
	expect,
	Editor,
} = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'Unsynced pattern', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		// Document-Isolation-Policy places the editor in its own agent cluster.
		// Pattern editing involves page reloads and entity navigation to pages
		// without the DIP header, creating an agent cluster mismatch that breaks
		// cross-window communication.
		await requestUtils.activatePlugin(
			'gutenberg-test-plugin-disable-client-side-media-processing'
		);
		await requestUtils.deleteAllBlocks();
		await requestUtils.deleteAllPatternCategories();
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllBlocks();
		await requestUtils.deleteAllPatternCategories();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deactivatePlugin(
			'gutenberg-test-plugin-disable-client-side-media-processing'
		);
	} );

	test( 'create a new unsynced pattern via the block options menu', async ( {
		editor,
		page,
		requestUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'A useful paragraph to reuse' },
		} );
		const before = await editor.getBlocks();

		// Create an unsynced pattern from the paragraph block.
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
			.fill( 'My unsynced pattern' );
		const newCategory = 'Contact details';
		await createPatternDialog
			.getByRole( 'combobox', { name: 'Categories' } )
			.fill( newCategory );
		await createPatternDialog
			.getByRole( 'checkbox', { name: 'Synced' } )
			.setChecked( false );

		await page.keyboard.press( 'Enter' );

		// Check that the new pattern is available in the inserter and that it gets inserted as
		// a plain paragraph block.
		await page.getByLabel( 'Block Inserter' ).click();
		await page
			.getByRole( 'tab', {
				name: 'Patterns',
			} )
			.click();
		// The tab opens on the patterns of the theme and plugins. The ones
		// made on the site are another source, and the new category is one
		// of its filters.
		const patternsTab = page.getByRole( 'tabpanel', { name: 'Patterns' } );
		await patternsTab.getByRole( 'button', { name: /^Source/ } ).click();
		await page.getByRole( 'option', { name: 'Site patterns' } ).click();
		// The list of a filter stays open after a choice.
		await page.keyboard.press( 'Escape' );
		await patternsTab.getByRole( 'button', { name: 'Category' } ).click();
		await page.getByRole( 'option', { name: newCategory } ).click();
		await page.keyboard.press( 'Escape' );

		const pattern = patternsTab.getByRole( 'button', {
			name: 'My unsynced pattern',
			exact: true,
		} );

		// The name of a pattern made on the site comes from its post.
		const [ createdPattern ] = await requestUtils.rest( {
			path: '/wp/v2/blocks',
			params: { search: 'My unsynced pattern' },
		} );
		const insertedPatternId = `core/block/${ createdPattern.id }`;

		// Check that the block content is still the same. If the pattern was added as synced
		// the content would be wrapped by a pattern block.
		const expectedUnsyncedPattern = {
			...before[ 0 ],
			attributes: {
				...before[ 0 ].attributes,
				metadata: {
					name: 'My unsynced pattern',
					patternName: insertedPatternId,
					// When a pattern is created for the first time the `categories` are missing.
					// This is a known issue that needs to be fixed.
				},
			},
		};

		await expect
			.poll( editor.getBlocks )
			.toEqual( [ expectedUnsyncedPattern ] );

		const expectedInserterUnsyncedPattern = {
			...before[ 0 ],
			attributes: {
				...before[ 0 ].attributes,
				metadata: {
					name: 'My unsynced pattern',
					patternName: insertedPatternId,
					categories: [ 'contact-details' ],
				},
			},
		};

		// Insert and check that there are two identical unsynced patterns.
		await pattern.click();
		await expect
			.poll( editor.getBlocks )
			.toEqual( [
				expectedUnsyncedPattern,
				expectedInserterUnsyncedPattern,
			] );
	} );

	test( 'inserts unsynced patterns in content only mode', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.setContent( `<!-- wp:group {"metadata":{"patternName":"core/block/123","name":"My pattern"},"layout":{"type":"constrained"}} -->
<div class="wp-block-group"><!-- wp:group {"layout":{"type":"constrained"}} -->
<div class="wp-block-group"><!-- wp:heading -->
<h2 class="wp-block-heading">Test heading</h2>
<!-- /wp:heading -->

<!-- wp:separator -->
<hr class="wp-block-separator has-alpha-channel-opacity"/>
<!-- /wp:separator -->

<!-- wp:paragraph -->
<p>Test paragraph</p>
<!-- /wp:paragraph -->

<!-- wp:image -->
<figure class="wp-block-image"><img alt=""/></figure>
<!-- /wp:image --></div>
<!-- /wp:group --></div>
<!-- /wp:group -->` );

		// Open List View.
		await pageUtils.pressKeys( 'access+o' );
		const listView = page.getByRole( 'treegrid', {
			name: 'Block navigation structure',
		} );

		// Expand the pattern to see its inner blocks in content-only mode.
		await listView
			.getByRole( 'gridcell', { name: 'My pattern' } )
			.getByTestId( 'list-view-expander' )
			.click( { force: true } );

		// Assert that structural blocks (separator and group) are not present in List View.
		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Separator',
				exact: true,
			} )
		).not.toBeAttached();

		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Group',
				exact: true,
			} )
		).not.toBeAttached();

		// Assert that content blocks are present in List View.
		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Test heading',
				exact: true,
			} )
		).toBeVisible();

		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Paragraph',
				exact: true,
			} )
		).toBeVisible();

		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Image',
				exact: true,
			} )
		).toBeVisible();

		// Test that content blocks can be edited.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.click();
		await page.keyboard.type( ' additional text' );

		// Verify the text was added.
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/group',
				innerBlocks: [
					{
						name: 'core/group',
						innerBlocks: [
							{
								name: 'core/heading',
								attributes: { content: 'Test heading' },
							},
							{ name: 'core/separator' },
							{
								name: 'core/paragraph',
								attributes: {
									content: 'Test paragraph additional text',
								},
							},
							{ name: 'core/image' },
						],
					},
				],
			},
		] );
	} );

	test( 'supports double-clicking the pattern to edit it', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Insert the same pattern structure with an outside paragraph.
		await editor.setContent( `<!-- wp:group {"metadata":{"patternName":"core/block/123","name":"My pattern"},"layout":{"type":"constrained"}} -->
<div class="wp-block-group"><!-- wp:group {"layout":{"type":"constrained"}} -->
<div class="wp-block-group"><!-- wp:heading -->
<h2 class="wp-block-heading">Test heading</h2>
<!-- /wp:heading -->

<!-- wp:separator -->
<hr class="wp-block-separator has-alpha-channel-opacity"/>
<!-- /wp:separator -->

<!-- wp:paragraph -->
<p>Test paragraph</p>
<!-- /wp:paragraph -->

<!-- wp:image -->
<figure class="wp-block-image"><img alt=""/></figure>
<!-- /wp:image --></div>
<!-- /wp:group --></div>
<!-- /wp:group -->

<!-- wp:paragraph -->
<p>Outside paragraph</p>
<!-- /wp:paragraph -->` );

		// Open List View and verify initial content-only state.
		await pageUtils.pressKeys( 'access+o' );
		const listView = page.getByRole( 'treegrid', {
			name: 'Block navigation structure',
		} );

		// Expand the pattern to see its inner blocks in content-only mode.
		await listView
			.getByRole( 'gridcell', { name: 'My pattern' } )
			.getByTestId( 'list-view-expander' )
			.click( { force: true } );

		// Verify separator is initially hidden in content-only mode.
		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Separator',
				exact: true,
			} )
		).not.toBeAttached();

		// Double-click the separator to enter edit mode.
		const separator = editor.canvas.getByRole( 'document', {
			name: 'Block: Separator',
		} );
		await separator.dblclick( { force: true } );

		// Expand the inner Group to see all blocks including separator.
		await listView
			.getByRole( 'gridcell', { name: 'Group' } )
			.getByTestId( 'list-view-expander' )
			.click( { force: true } );

		// Assert all blocks are now visible in List View.
		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Separator',
				exact: true,
			} )
		).toBeVisible();

		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Group',
				exact: true,
			} )
		).toBeVisible();

		// Exit pattern editing by clicking outside the pattern.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Outside paragraph' } )
			.click( { force: true } );

		// Verify pattern is back to content-only mode (separator hidden again).
		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Separator',
				exact: true,
			} )
		).not.toBeAttached();

		// Verify content blocks inside pattern are still visible.
		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Test heading',
				exact: true,
			} )
		).toBeVisible();

		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Image',
				exact: true,
			} )
		).toBeVisible();

		// Verify both paragraphs are visible (one inside pattern, one outside).
		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Paragraph',
				exact: true,
			} )
		).toHaveCount( 2 );
	} );

	test( 'supports editing pattern via Edit pattern button', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Insert the pattern structure.
		await editor.setContent( `<!-- wp:group {"metadata":{"patternName":"core/block/123","name":"My pattern"},"layout":{"type":"constrained"}} -->
<div class="wp-block-group"><!-- wp:group {"layout":{"type":"constrained"}} -->
<div class="wp-block-group"><!-- wp:heading -->
<h2 class="wp-block-heading">Test heading</h2>
<!-- /wp:heading -->

<!-- wp:separator -->
<hr class="wp-block-separator has-alpha-channel-opacity"/>
<!-- /wp:separator -->

<!-- wp:paragraph -->
<p>Test paragraph</p>
<!-- /wp:paragraph -->

<!-- wp:image -->
<figure class="wp-block-image"><img alt=""/></figure>
<!-- /wp:image --></div>
<!-- /wp:group --></div>
<!-- /wp:group -->` );

		// Open List View.
		await pageUtils.pressKeys( 'access+o' );
		const listView = page.getByRole( 'treegrid', {
			name: 'Block navigation structure',
		} );

		// Expand the pattern to see its inner blocks in content-only mode.
		await listView
			.getByRole( 'gridcell', { name: 'My pattern' } )
			.getByTestId( 'list-view-expander' )
			.click( { force: true } );

		// Verify separator is initially hidden in content-only mode.
		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Separator',
				exact: true,
			} )
		).not.toBeAttached();

		// Click on the pattern in List View to select it.
		await listView.getByRole( 'gridcell', { name: 'My pattern' } ).click();

		// Open settings sidebar and click "Edit pattern" button.
		await editor.openDocumentSettingsSidebar();

		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Edit pattern' } )
			.click();

		// Expand the inner Group to see all blocks including separator.
		await listView
			.getByRole( 'gridcell', { name: 'Group' } )
			.getByTestId( 'list-view-expander' )
			.click( { force: true } );

		// Assert all blocks are now visible in List View.
		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Separator',
				exact: true,
			} )
		).toBeVisible();

		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Group',
				exact: true,
			} )
		).toBeVisible();

		// Exit pattern editing by clicking the "Exit pattern" button.
		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Exit pattern' } )
			.click();

		// Verify pattern is back to content-only mode (separator hidden again).
		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Separator',
				exact: true,
			} )
		).not.toBeAttached();

		// Verify content blocks are still visible.
		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Test heading',
				exact: true,
			} )
		).toBeVisible();

		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Paragraph',
				exact: true,
			} )
		).toBeVisible();

		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Image',
				exact: true,
			} )
		).toBeVisible();
	} );

	test( 'returns selection to pattern when exiting editing with a non-content block selected, but preserves content block selection', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.setContent( `<!-- wp:group {"metadata":{"categories":["banner","header"],"patternName":"core/block/49","name":"HTML Heading"},"layout":{"type":"constrained"}} -->
<div class="wp-block-group"><!-- wp:group {"layout":{"type":"constrained"}} -->
<div class="wp-block-group"><!-- wp:html -->
<div style="padding:12px;background:red;">
<!-- wp:heading -->
<h2 class="wp-block-heading">heading</h2>
<!-- /wp:heading -->
</div>
<!-- /wp:html --></div>
<!-- /wp:group --></div>
<!-- /wp:group -->` );

		const [ patternClientId, headingClientId ] = await page.evaluate(
			() => {
				const { getClientIdsWithDescendants, getBlockName } =
					window.wp.data.select( 'core/block-editor' );
				const clientIds = getClientIdsWithDescendants();
				return [
					clientIds[ 0 ],
					clientIds.find(
						( id ) => getBlockName( id ) === 'core/heading'
					),
				];
			}
		);

		// Open List View.
		await pageUtils.pressKeys( 'access+o' );
		const listView = page.getByRole( 'treegrid', {
			name: 'Block navigation structure',
		} );

		// Select the unsynced pattern.
		await listView
			.getByRole( 'gridcell', { name: 'HTML Heading', exact: true } )
			.click();

		// Open settings sidebar and enter pattern editing mode.
		await editor.openDocumentSettingsSidebar();
		const editorSettings = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await editorSettings
			.getByRole( 'button', { name: 'Edit pattern' } )
			.click();

		// Expand the pattern and inner group in List View to access the HTML block.
		await listView
			.getByRole( 'gridcell', { name: 'HTML Heading' } )
			.getByTestId( 'list-view-expander' )
			// eslint-disable-next-line playwright/no-force-option
			.click( { force: true } );
		await listView
			.getByRole( 'gridcell', { name: 'Group' } )
			.getByTestId( 'list-view-expander' )
			// eslint-disable-next-line playwright/no-force-option
			.click( { force: true } );

		// Select the HTML block (a non-content block).
		await listView
			.getByRole( 'gridcell', { name: 'Custom HTML', exact: true } )
			.click();

		// Exit pattern editing via the inspector sidebar.
		await editorSettings
			.getByRole( 'button', { name: 'Exit pattern' } )
			.click();

		// Selection returns to the unsynced pattern because the HTML block cannot be edited in content-only mode.
		await expect
			.poll( () =>
				page.evaluate( () => {
					return window.wp.data
						.select( 'core/block-editor' )
						.getSelectedBlockClientId();
				} )
			)
			.toBe( patternClientId );

		// Enter pattern editing mode again.
		await editorSettings
			.getByRole( 'button', { name: 'Edit pattern' } )
			.click();

		// Expand the HTML block in List View to select the Heading block.
		await listView
			.getByRole( 'gridcell', { name: 'Custom HTML' } )
			.getByTestId( 'list-view-expander' )
			// eslint-disable-next-line playwright/no-force-option
			.click( { force: true } );
		await listView
			.getByRole( 'gridcell', { name: 'heading', exact: true } )
			.click();

		// Exit pattern editing via the inspector sidebar.
		await editorSettings
			.getByRole( 'button', { name: 'Exit pattern' } )
			.click();

		// The heading block remains selected because it is a content block.
		await expect
			.poll( () =>
				page.evaluate( () => {
					return window.wp.data
						.select( 'core/block-editor' )
						.getSelectedBlockClientId();
				} )
			)
			.toBe( headingClientId );
	} );

	test( 'shows the source block in the inspector when editing a pattern', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.setContent( `<!-- wp:group {"metadata":{"patternName":"theme/header-wrapper","name":"Header"},"layout":{"type":"constrained"}} -->
<div class="wp-block-group"><!-- wp:paragraph -->
<p>Pattern content</p>
<!-- /wp:paragraph --></div>
<!-- /wp:group -->` );

		await pageUtils.pressKeys( 'access+o' );
		const listView = page.getByRole( 'treegrid', {
			name: 'Block navigation structure',
		} );
		await listView
			.getByRole( 'gridcell', { name: 'Header', exact: true } )
			.click();

		await editor.openDocumentSettingsSidebar();
		const editorSettings = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		const blockHeading = editorSettings
			.getByRole( 'tabpanel', { name: 'Block' } )
			.getByRole( 'heading' )
			.first();

		await expect( blockHeading ).toHaveAccessibleName( 'Header Pattern' );

		await editorSettings
			.getByRole( 'button', { name: 'Edit pattern' } )
			.click();

		await expect( blockHeading ).toHaveAccessibleName( 'Header Group' );
	} );

	test( 'shows the full pattern editing command suggestion when a pattern content block is selected', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.setContent( `<!-- wp:group {"metadata":{"patternName":"theme/header-wrapper","name":"Header"},"layout":{"type":"constrained"}} -->
<div class="wp-block-group"><!-- wp:paragraph -->
<p>Pattern content</p>
<!-- /wp:paragraph --></div>
<!-- /wp:group -->
<!-- wp:paragraph -->
<p>Outside paragraph</p>
<!-- /wp:paragraph -->` );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Pattern content' } )
			.click();

		await pageUtils.pressKeys( 'primary+k' );
		const commandSuggestions = page.getByRole( 'listbox', {
			name: 'Command suggestions',
		} );

		await expect(
			commandSuggestions.getByText( 'Suggestions' )
		).toBeVisible();
		await expect(
			commandSuggestions.getByRole( 'option', {
				name: 'Enable editing all patterns',
			} )
		).toBeVisible();

		await commandSuggestions
			.getByRole( 'option', {
				name: 'Enable editing all patterns',
			} )
			.click();
		await expect( commandSuggestions ).toBeHidden();
		await page.evaluate( () => {
			window.wp.data
				.dispatch( 'core/preferences' )
				.set( 'core/commands', 'recentlyUsed', [] );
		} );
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Outside paragraph' } )
			.click();

		await pageUtils.pressKeys( 'primary+k' );

		await expect( commandSuggestions.getByText( 'Recent' ) ).toBeHidden();
		await expect(
			commandSuggestions.getByText( 'Suggestions' )
		).toBeVisible();
		await expect(
			commandSuggestions.getByRole( 'option', {
				name: 'Disable editing all patterns',
			} )
		).toBeVisible();
	} );

	test( 'shows the source block in the inspector when full pattern editing is enabled', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.setContent( `<!-- wp:group {"metadata":{"patternName":"theme/header-wrapper","name":"Header"},"layout":{"type":"constrained"}} -->
<div class="wp-block-group"><!-- wp:paragraph -->
<p>Pattern content</p>
<!-- /wp:paragraph --></div>
<!-- /wp:group -->` );

		await pageUtils.pressKeys( 'access+o' );
		const listView = page.getByRole( 'treegrid', {
			name: 'Block navigation structure',
		} );
		await listView
			.getByRole( 'gridcell', { name: 'Header', exact: true } )
			.click();

		await editor.openDocumentSettingsSidebar();
		const editorSettings = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		const blockHeading = editorSettings
			.getByRole( 'tabpanel', { name: 'Block' } )
			.getByRole( 'heading' )
			.first();

		await expect( blockHeading ).toHaveAccessibleName( 'Header Pattern' );

		await editorSettings
			.getByRole( 'button', { name: 'Edit pattern' } )
			.click();
		await expect( blockHeading ).toHaveAccessibleName( 'Header Group' );
		await expect(
			editorSettings.getByRole( 'button', { name: 'Exit pattern' } )
		).toBeVisible();

		await pageUtils.pressKeys( 'primary+k' );
		await page
			.getByRole( 'combobox', { name: 'Search commands and settings' } )
			.fill( 'editing all patterns' );
		await page
			.getByRole( 'option', { name: 'Enable editing all patterns' } )
			.click();

		await expect(
			editorSettings.getByRole( 'button', { name: 'Exit pattern' } )
		).toBeHidden();
		await expect( blockHeading ).toHaveAccessibleName( 'Header Group' );
	} );

	test( 'detaches an unsynced pattern via the block options menu', async ( {
		editor,
		page,
	} ) => {
		// Insert a paragraph block with unsynced pattern metadata.
		await editor.setContent(
			`<!-- wp:paragraph {"metadata":{"patternName":"my-pattern","name":"My unsynced pattern"}} -->
<p>Pattern content</p>
<!-- /wp:paragraph -->`
		);

		// Select the paragraph block (the unsynced pattern).
		await editor.selectBlocks(
			editor.canvas.getByRole( 'document', { name: 'Block: Paragraph' } )
		);

		// Open the block options menu and click "Detach".
		await editor.clickBlockOptionsMenuItem( 'Detach' );
		await page
			.getByRole( 'dialog' )
			.getByRole( 'button', { name: 'Detach' } )
			.click();

		// Verify block content is preserved but patternName is removed from metadata.
		const blocks = await editor.getBlocks();
		expect( blocks ).toHaveLength( 1 );
		expect( blocks[ 0 ].name ).toBe( 'core/paragraph' );
		expect( blocks[ 0 ].attributes.content ).toBe( 'Pattern content' );
		expect( blocks[ 0 ].attributes.metadata?.patternName ).toBeUndefined();
		expect( blocks[ 0 ].attributes.metadata?.name ).toBe(
			'My unsynced pattern'
		);
	} );

	test( 'supports editing pattern via Edit pattern toolbar button', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Insert the pattern structure.
		await editor.setContent( `<!-- wp:group {"metadata":{"patternName":"core/block/123","name":"My pattern"},"layout":{"type":"constrained"}} -->
<div class="wp-block-group"><!-- wp:group {"layout":{"type":"constrained"}} -->
<div class="wp-block-group"><!-- wp:heading -->
<h2 class="wp-block-heading">Test heading</h2>
<!-- /wp:heading -->

<!-- wp:separator -->
<hr class="wp-block-separator has-alpha-channel-opacity"/>
<!-- /wp:separator -->

<!-- wp:paragraph -->
<p>Test paragraph</p>
<!-- /wp:paragraph -->

<!-- wp:image -->
<figure class="wp-block-image"><img alt=""/></figure>
<!-- /wp:image --></div>
<!-- /wp:group --></div>
<!-- /wp:group -->` );

		// Open List View.
		await pageUtils.pressKeys( 'access+o' );
		const listView = page.getByRole( 'treegrid', {
			name: 'Block navigation structure',
		} );

		// Expand the pattern to see its inner blocks in content-only mode.
		await listView
			.getByRole( 'gridcell', { name: 'My pattern' } )
			.getByTestId( 'list-view-expander' )
			.click( { force: true } );

		// Verify separator is initially hidden in content-only mode.
		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Separator',
				exact: true,
			} )
		).not.toBeAttached();

		// Click on the pattern in List View to select it.
		await listView.getByRole( 'gridcell', { name: 'My pattern' } ).click();

		// Click "Edit pattern" in the block toolbar.
		await editor.clickBlockToolbarButton( 'Edit pattern' );

		// Expand the inner Group to see all blocks including separator.
		await listView
			.getByRole( 'gridcell', { name: 'Group' } )
			.getByTestId( 'list-view-expander' )
			.click( { force: true } );

		// Assert all blocks are now visible in List View.
		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Separator',
				exact: true,
			} )
		).toBeVisible();

		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Group',
				exact: true,
			} )
		).toBeVisible();

		// Exit pattern editing by clicking "Exit pattern" in the block toolbar.
		await editor.clickBlockToolbarButton( 'Exit pattern' );

		// Verify pattern is back to content-only mode (separator hidden again).
		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Separator',
				exact: true,
			} )
		).not.toBeAttached();

		// Verify content blocks are still visible.
		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Test heading',
				exact: true,
			} )
		).toBeVisible();

		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Paragraph',
				exact: true,
			} )
		).toBeVisible();

		await expect(
			listView.getByRole( 'gridcell', {
				name: 'Image',
				exact: true,
			} )
		).toBeVisible();
	} );
} );

test.describe( 'Synced pattern', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		// Document-Isolation-Policy places the editor in its own agent cluster.
		// Pattern editing involves page reloads and entity navigation to pages
		// without the DIP header, creating an agent cluster mismatch that breaks
		// cross-window communication.
		await requestUtils.activatePlugin(
			'gutenberg-test-plugin-disable-client-side-media-processing'
		);
		await requestUtils.deleteAllBlocks();
		await requestUtils.deleteAllPatternCategories();
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllPosts();
		await requestUtils.deleteAllBlocks();
		await requestUtils.deleteAllPatternCategories();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deactivatePlugin(
			'gutenberg-test-plugin-disable-client-side-media-processing'
		);
	} );

	test( 'create a new synced pattern via the block options menu', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: {
				anchor: 'reused-paragraph',
				content: 'A useful paragraph to reuse',
			},
		} );

		// Create a synced pattern from the paragraph block.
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
			.fill( 'My synced pattern' );
		const newCategory = 'Contact details';
		await createPatternDialog
			.getByRole( 'combobox', { name: 'Categories' } )
			.fill( newCategory );
		await createPatternDialog
			.getByRole( 'checkbox', { name: 'Synced' } )
			.setChecked( true );

		await createPatternDialog
			.getByRole( 'button', { name: 'Add' } )
			.click();

		// Check the pattern is focused.
		const patternBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Pattern',
		} );
		await expect( patternBlock ).toBeFocused();

		// Check that only the pattern block is present.
		const existingBlocks = await editor.getBlocks();
		expect(
			existingBlocks.every( ( block ) => block.name === 'core/block' )
		).toBe( true );

		// Check that the new pattern is available in the inserter.
		await page.getByLabel( 'Block Inserter' ).click();
		await page
			.getByRole( 'tab', {
				name: 'Patterns',
			} )
			.click();
		// The tab opens on the patterns of the theme and plugins. The ones
		// made on the site are another source, and the new category is one
		// of its filters.
		const patternsTab = page.getByRole( 'tabpanel', { name: 'Patterns' } );
		await patternsTab.getByRole( 'button', { name: /^Source/ } ).click();
		await page.getByRole( 'option', { name: 'Site patterns' } ).click();
		// The list of a filter stays open after a choice.
		await page.keyboard.press( 'Escape' );
		await patternsTab.getByRole( 'button', { name: 'Category' } ).click();
		await page.getByRole( 'option', { name: newCategory } ).click();
		await page.keyboard.press( 'Escape' );
		await patternsTab
			.getByRole( 'button', { name: 'My synced pattern', exact: true } )
			.click();

		const [ firstSyncedPattern, secondSyncedPattern ] =
			await editor.getBlocks();
		// Check they are both patterns.
		expect( firstSyncedPattern.name ).toBe( 'core/block' );
		expect( secondSyncedPattern.name ).toBe( 'core/block' );
		// Check they have the same ref.
		expect( firstSyncedPattern.attributes.ref ).toEqual(
			secondSyncedPattern.attributes.ref
		);

		// Check that the frontend shows the content of the pattern.
		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );
		const [ firstParagraph, secondParagraph ] = await page
			.locator( '#reused-paragraph' )
			.all();

		await expect( firstParagraph ).toHaveText(
			'A useful paragraph to reuse'
		);
		await expect( secondParagraph ).toHaveText(
			'A useful paragraph to reuse'
		);
	} );

	// Check for regressions of https://github.com/WordPress/gutenberg/issues/33072.
	test( 'can be saved when modified inside of a published post', async ( {
		page,
		requestUtils,
		editor,
	} ) => {
		const { id } = await requestUtils.createBlock( {
			title: 'Alternative greeting block',
			content:
				'<!-- wp:paragraph -->\n<p id="reused-paragraph">Guten Tag!</p>\n<!-- /wp:paragraph -->',
			status: 'publish',
		} );

		await editor.insertBlock( {
			name: 'core/block',
			attributes: { ref: id },
		} );

		const postId = await editor.publishPost();

		await editor.selectBlocks(
			editor.canvas.getByRole( 'document', { name: 'Block: Pattern' } )
		);
		await editor.showBlockToolbar();
		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', {
				name: 'Edit original',
			} )
			.click();

		const editorTopBar = page.getByRole( 'region', {
			name: 'Editor top bar',
		} );

		// Navigate to the pattern focus mode.
		await expect(
			editorTopBar.getByRole( 'heading', {
				name: 'Alternative greeting block',
				level: 1,
			} )
		).toBeVisible();

		await editor.selectBlocks(
			editor.canvas.getByRole( 'document', { name: 'Block: Paragraph' } )
		);

		// Change the block's content.
		await page.keyboard.type( 'Einen ' );

		// Save the reusable block and update the post.
		await editorTopBar.getByRole( 'button', { name: 'Save' } ).click();
		await page
			.getByRole( 'button', { name: 'Dismiss this notice' } )
			.filter( { hasText: 'Pattern updated.' } )
			.click();

		// Check that the frontend shows the updated content.
		await page.goto( `/?p=${ postId }` );
		await expect( page.locator( '#reused-paragraph' ) ).toHaveText(
			'Einen Guten Tag!'
		);
	} );

	// Check for regressions of https://github.com/WordPress/gutenberg/issues/26421.
	test( 'allows conversion back to blocks when the reusable block has unsaved edits', async ( {
		page,
		requestUtils,
		editor,
	} ) => {
		const { id } = await requestUtils.createBlock( {
			title: 'Synced pattern',
			content:
				'<!-- wp:paragraph -->\n<p>Before Edit</p>\n<!-- /wp:paragraph -->',
			status: 'publish',
		} );

		await editor.insertBlock( {
			name: 'core/block',
			attributes: { ref: id },
		} );

		await editor.selectBlocks(
			editor.canvas.getByRole( 'document', { name: 'Block: Pattern' } )
		);
		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', {
				name: 'Edit original',
			} )
			.click();

		const editorTopBar = page.getByRole( 'region', {
			name: 'Editor top bar',
		} );

		// Navigate to the pattern focus mode.
		await expect(
			editorTopBar.getByRole( 'heading', {
				name: 'Synced pattern',
				level: 1,
			} )
		).toBeVisible();

		// Make an edit to the source pattern.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.fill( 'After Edit' );

		// Go back to the post.
		await editorTopBar.getByRole( 'button', { name: 'Back' } ).click();

		await editor.selectBlocks(
			editor.canvas.getByRole( 'document', { name: 'Block: Pattern' } )
		);
		await editor.clickBlockOptionsMenuItem( 'Detach' );
		await page
			.getByRole( 'dialog' )
			.getByRole( 'button', { name: 'Detach' } )
			.click();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'After Edit' },
			},
		] );
	} );

	test( 'shows the saved edits after editing the original and going back', async ( {
		page,
		requestUtils,
		editor,
	} ) => {
		const { id } = await requestUtils.createBlock( {
			title: 'Synced pattern',
			content:
				'<!-- wp:paragraph -->\n<p>Before Edit</p>\n<!-- /wp:paragraph -->',
			status: 'publish',
		} );

		await editor.insertBlock( {
			name: 'core/block',
			attributes: { ref: id },
		} );
		await editor.publishPost();

		await editor.selectBlocks(
			editor.canvas.getByRole( 'document', { name: 'Block: Pattern' } )
		);
		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Edit original' } )
			.click();

		const editorTopBar = page.getByRole( 'region', {
			name: 'Editor top bar',
		} );
		await expect(
			editorTopBar.getByRole( 'heading', {
				name: 'Synced pattern',
				level: 1,
			} )
		).toBeVisible();

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.fill( 'After Edit' );
		await editorTopBar.getByRole( 'button', { name: 'Save' } ).click();
		await expect(
			page
				.getByRole( 'button', { name: 'Dismiss this notice' } )
				.filter( { hasText: 'Pattern updated.' } )
		).toBeVisible();

		await editorTopBar.getByRole( 'button', { name: 'Back' } ).click();

		await expect(
			editor.canvas
				.getByRole( 'document', { name: 'Block: Pattern' } )
				.getByText( 'After Edit' )
		).toBeVisible();
	} );

	test( 'can be created, inserted, and converted to a regular block', async ( {
		page,
		editor,
		requestUtils,
	} ) => {
		const { id } = await requestUtils.createBlock( {
			title: 'Greeting block',
			content:
				'<!-- wp:paragraph -->\n<p>Hello there!</p>\n<!-- /wp:paragraph -->',
			status: 'publish',
		} );

		await editor.insertBlock( {
			name: 'core/block',
			attributes: { ref: id },
		} );

		// Check that only the pattern block is present.
		const existingBlocks = await editor.getBlocks();
		expect(
			existingBlocks.every( ( block ) => block.name === 'core/block' )
		).toBe( true );

		await editor.selectBlocks(
			editor.canvas.getByRole( 'document', { name: 'Block: Pattern' } )
		);
		await editor.clickBlockOptionsMenuItem( 'Detach' );
		await page
			.getByRole( 'dialog' )
			.getByRole( 'button', { name: 'Detach' } )
			.click();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'Hello there!' },
			},
		] );
	} );

	test( 'can be inserted after refresh', async ( {
		admin,
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Awesome Paragraph' },
		} );
		await editor.clickBlockOptionsMenuItem( 'Create pattern' );

		const createPatternDialog = page.getByRole( 'dialog', {
			name: 'add pattern',
		} );
		await createPatternDialog
			.getByRole( 'textbox', { name: 'Name' } )
			.fill( 'Awesome block' );
		await createPatternDialog
			.getByRole( 'checkbox', { name: 'Synced' } )
			.setChecked( true );
		await createPatternDialog
			.getByRole( 'button', { name: 'Add' } )
			.click();

		// Wait until the pattern is created.
		await expect(
			editor.canvas.getByRole( 'document', {
				name: 'Block: Pattern',
			} )
		).toBeVisible();

		await admin.createNewPost();
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( '/Awesome block' );
		await page.getByRole( 'option', { name: 'Awesome block' } ).click();

		// Check that the pattern block is present.
		const existingBlocks = await editor.getBlocks();
		expect(
			existingBlocks.every( ( block ) => block.name === 'core/block' )
		).toBe( true );
	} );

	test( 'can be created from multiselection and converted back to regular blocks', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Hello there!' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Second paragraph' },
		} );

		await pageUtils.pressKeys( 'primary+a', { times: 2 } );
		await editor.clickBlockOptionsMenuItem( 'Create pattern' );

		const createPatternDialog = editor.page.getByRole( 'dialog', {
			name: 'add pattern',
		} );
		await createPatternDialog
			.getByRole( 'textbox', { name: 'Name' } )
			.fill( 'Multi-selection reusable block' );
		await createPatternDialog
			.getByRole( 'checkbox', { name: 'Synced' } )
			.setChecked( true );
		await createPatternDialog
			.getByRole( 'button', { name: 'Add' } )
			.click();

		// Wait until the pattern is created.
		await expect(
			editor.canvas.getByRole( 'document', {
				name: 'Block: Pattern',
			} )
		).toBeVisible();

		// Check that only the pattern block is present.
		const existingBlocks = await editor.getBlocks();
		expect(
			existingBlocks.every( ( block ) => block.name === 'core/block' )
		).toBe( true );

		// Convert the pattern back to regular blocks.
		await editor.selectBlocks(
			editor.canvas.getByRole( 'document', { name: 'Block: Pattern' } )
		);
		await editor.clickBlockOptionsMenuItem( 'Detach' );
		await page
			.getByRole( 'dialog' )
			.getByRole( 'button', { name: 'Detach' } )
			.click();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'Hello there!' },
			},
			{
				name: 'core/paragraph',
				attributes: { content: 'Second paragraph' },
			},
		] );
	} );

	// Check for regressions of https://github.com/WordPress/gutenberg/pull/26484.
	test( 'will not break the editor if empty', async ( {
		editor,
		page,
		requestUtils,
	} ) => {
		const { id } = await requestUtils.createBlock( {
			title: 'Awesome empty',
			content: '',
			status: 'publish',
		} );

		let hasError = false;
		page.on( 'console', ( msg ) => {
			if ( msg.type() === 'error' ) {
				hasError = true;
			}
		} );

		// Need to reload the page to make pattern available in the store.
		await page.reload();
		await editor.insertBlock( {
			name: 'core/block',
			attributes: { ref: id },
		} );

		await page
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();
		await page
			.getByRole( 'searchbox', {
				name: 'Search',
			} )
			.fill( 'Awesome empty' );

		await expect(
			page
				.getByRole( 'listbox', { name: 'Patterns' } )
				.getByRole( 'option', {
					name: 'Awesome empty',
				} )
		).toBeVisible();
		expect( hasError ).toBe( false );
	} );

	test( 'should show a proper message when the reusable block is missing', async ( {
		editor,
	} ) => {
		// Insert a non-existent reusable block.
		await editor.insertBlock( {
			name: 'core/block',
			attributes: { ref: 123456 },
		} );

		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Pattern' } )
		).toContainText( 'Block has been deleted or is unavailable.' );
	} );

	test( 'should be able to insert a reusable block twice', async ( {
		editor,
		page,
		pageUtils,
		requestUtils,
	} ) => {
		const { id } = await requestUtils.createBlock( {
			title: 'Duplicated reusable block',
			content:
				'<!-- wp:paragraph -->\n<p>Awesome Paragraph</p>\n<!-- /wp:paragraph -->',
			status: 'publish',
		} );
		await editor.insertBlock( {
			name: 'core/block',
			attributes: { ref: id },
		} );
		await editor.insertBlock( {
			name: 'core/block',
			attributes: { ref: id },
		} );

		await editor.saveDraft();
		await editor.selectBlocks(
			editor.canvas
				.getByRole( 'document', { name: 'Block: Pattern' } )
				.first()
		);
		await editor.showBlockToolbar();
		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Edit original' } )
			.click();

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.click();
		await pageUtils.pressKeys( 'primary+a' );
		await page.keyboard.press( 'ArrowRight' );
		await page.keyboard.type( ' modified' );

		const editorTopBar = page.getByRole( 'region', {
			name: 'Editor top bar',
		} );

		await editorTopBar.getByRole( 'button', { name: 'Save' } ).click();
		await page
			.getByRole( 'button', { name: 'Dismiss this notice' } )
			.filter( { hasText: 'Pattern updated.' } )
			.click();
		await editorTopBar.getByRole( 'button', { name: 'Back' } ).click();

		await expect(
			editor.canvas
				.getByRole( 'document', { name: 'Block: Paragraph' } )
				.filter( { hasText: 'Awesome Paragraph modified' } )
		).toHaveCount( 2 );
	} );

	// Check for regressions of https://github.com/WordPress/gutenberg/issues/27243.
	test( 'should allow a block with styles to be converted to a reusable block', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/quote' } );
		await editor.saveDraft();
		await page.reload();

		await editor.openDocumentSettingsSidebar();
		await editor.selectBlocks(
			editor.canvas.getByRole( 'document', { name: 'Block: Quote' } )
		);

		// The quote block should have a visible preview in the sidebar for this test to be valid.
		await expect(
			page
				.getByRole( 'region', { name: 'Editor settings' } )
				.getByRole( 'heading', { name: 'Styles', exact: true } )
		).toBeVisible();

		await editor.clickBlockOptionsMenuItem( 'Create pattern' );

		const createPatternDialog = editor.page.getByRole( 'dialog', {
			name: 'add pattern',
		} );
		await createPatternDialog
			.getByRole( 'textbox', { name: 'Name' } )
			.fill( 'Block with styles' );
		await createPatternDialog
			.getByRole( 'checkbox', { name: 'Synced' } )
			.setChecked( true );
		await createPatternDialog
			.getByRole( 'button', { name: 'Add' } )
			.click();

		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Pattern' } )
		).toBeVisible();
	} );
} );

test.describe( 'Synced pattern - entity navigation', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
		await requestUtils.deleteAllBlocks();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
		await requestUtils.deleteAllBlocks();
	} );

	test( 'should restore selection after navigating back from pattern editing', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		const { id } = await requestUtils.createBlock( {
			title: 'Navigation test pattern',
			content:
				'<!-- wp:paragraph -->\n<p>Pattern content</p>\n<!-- /wp:paragraph -->',
			status: 'publish',
		} );

		await admin.createNewPost();

		// Insert a pattern block within the post content.
		await editor.insertBlock( {
			name: 'core/block',
			attributes: { ref: id },
		} );

		// Enable "Show template" to enter template-locked mode.
		await page.evaluate( () => {
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock();
		} );
		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'View', exact: true } )
			.click();
		await page
			.getByRole( 'menuitemcheckbox', { name: 'Show template' } )
			.click();
		// Close the dropdown.
		await page.keyboard.press( 'Escape' );

		// Select the pattern block.
		const patternBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Pattern',
		} );
		await editor.selectBlocks( patternBlock );

		// Click "Edit original" in the block toolbar.
		await editor.showBlockToolbar();
		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Edit original' } )
			.click();

		// Verify we navigated to the pattern editing view.
		const editorTopBar = page.getByRole( 'region', {
			name: 'Editor top bar',
		} );
		await expect(
			editorTopBar.getByRole( 'heading', {
				name: 'Navigation test pattern',
				level: 1,
			} )
		).toBeVisible();

		// Click "Back" to return to the post.
		await editorTopBar.getByRole( 'button', { name: 'Back' } ).click();

		// The pattern block should still be selected.
		await expect( patternBlock ).toHaveClass( /is-selected/ );
	} );

	test( 'should return to the post after deleting the pattern being edited', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		const { id } = await requestUtils.createBlock( {
			title: 'Pattern to delete',
			content:
				'<!-- wp:paragraph -->\n<p>Pattern content</p>\n<!-- /wp:paragraph -->',
			status: 'publish',
		} );

		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/block',
			attributes: { ref: id },
		} );

		// Open the pattern from the post.
		const patternBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Pattern',
		} );
		await editor.selectBlocks( patternBlock );
		await editor.showBlockToolbar();
		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Edit original' } )
			.click();

		const editorTopBar = page.getByRole( 'region', {
			name: 'Editor top bar',
		} );
		await expect(
			editorTopBar.getByRole( 'heading', {
				name: 'Pattern to delete',
				level: 1,
			} )
		).toBeVisible();

		// Delete the pattern being edited.
		await editor.openDocumentSettingsSidebar();
		await page.getByRole( 'button', { name: 'Actions' } ).click();
		await page.getByRole( 'menuitem', { name: 'Delete' } ).click();
		await page
			.getByRole( 'dialog' )
			.getByRole( 'button', { name: 'Delete' } )
			.click();

		// We should land back on the post, not on the deleted pattern.
		await expect(
			page.getByText( '"Pattern to delete" deleted.' ).first()
		).toBeVisible();
		await expect(
			editor.canvas.getByRole( 'textbox', { name: 'Add title' } )
		).toBeVisible();
		await expect(
			editorTopBar.getByRole( 'button', { name: 'Back' } )
		).toBeHidden();
	} );
} );

test.describe( 'Synced pattern - read-only access', () => {
	let postId;

	/**
	 * Opens an editor page in a new browser context, logged in as the author.
	 *
	 * @param {Object} browser      Playwright browser.
	 * @param {Object} requestUtils Request utils.
	 * @param {string} path         Admin path to open.
	 * @return {Promise<Object>} The page and its context.
	 */
	async function openAsAuthor( browser, requestUtils, path ) {
		const context = await browser.newContext( {
			baseURL: requestUtils.baseURL,
			storageState: { cookies: [], origins: [] },
		} );
		const page = await context.newPage();
		await page.goto( '/wp-login.php' );
		await page
			.getByLabel( 'Username or Email Address' )
			.fill( 'patternauthor' );
		await page
			.getByLabel( 'Password', { exact: true } )
			.fill( 'patternauthorpassword' );
		await page.getByRole( 'button', { name: 'Log In' } ).click();
		await page.waitForURL( '**/wp-admin/**' );

		await page.goto( path );
		await page.waitForFunction( () => !! window.wp?.data );
		await page.evaluate( () => {
			window.wp.data
				.dispatch( 'core/preferences' )
				.set( 'core/edit-post', 'welcomeGuide', false );
		} );

		return { page, context };
	}

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllBlocks();
		const author = await requestUtils.createUser( {
			username: 'patternauthor',
			email: 'patternauthor@example.com',
			password: 'patternauthorpassword',
			roles: [ 'author' ],
		} );
		// An administrator's pattern, which an author can use but not edit.
		const { id } = await requestUtils.createBlock( {
			title: 'Administrator pattern',
			content:
				'<!-- wp:paragraph -->\n<p>Read-only pattern content</p>\n<!-- /wp:paragraph -->',
			status: 'publish',
		} );
		const post = await requestUtils.createPost( {
			title: 'Author post',
			status: 'draft',
			author: author.id,
			content: `<!-- wp:block {"ref":${ id }} /-->`,
		} );
		postId = post.id;
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllPosts();
		await requestUtils.deleteAllBlocks();
		await requestUtils.deleteAllUsers();
	} );

	// Check for regressions of https://github.com/WordPress/gutenberg/issues/11343.
	test( 'renders for a user who cannot edit it, without "Edit original"', async ( {
		browser,
		requestUtils,
	} ) => {
		const { page, context } = await openAsAuthor(
			browser,
			requestUtils,
			`/wp-admin/post.php?post=${ postId }&action=edit`
		);

		// The pattern loads without a request the server refuses.
		const refusedRequests = [];
		page.on( 'response', ( response ) => {
			if (
				response.url().includes( '/wp/v2/blocks' ) &&
				response.status() === 403
			) {
				refusedRequests.push( response.url() );
			}
		} );
		await page.reload();

		const editor = new Editor( { page } );
		const patternBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Pattern',
		} );
		await expect(
			patternBlock.getByText( 'Read-only pattern content' )
		).toBeVisible();

		await editor.selectBlocks( patternBlock );
		await editor.openDocumentSettingsSidebar();
		const blockInspector = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await expect(
			blockInspector.getByRole( 'heading', {
				name: 'Administrator pattern',
			} )
		).toBeVisible();
		await expect(
			blockInspector.getByRole( 'button', { name: 'Edit original' } )
		).toBeHidden();

		await editor.showBlockToolbar();
		await expect(
			page
				.getByRole( 'toolbar', { name: 'Block tools' } )
				.getByRole( 'button', { name: 'Edit original' } )
		).toBeHidden();
		expect( refusedRequests ).toEqual( [] );

		await context.close();
	} );

	test( 'can be detached by a user who cannot edit it', async ( {
		browser,
		requestUtils,
	} ) => {
		const { page, context } = await openAsAuthor(
			browser,
			requestUtils,
			`/wp-admin/post.php?post=${ postId }&action=edit`
		);
		const editor = new Editor( { page } );

		await editor.selectBlocks(
			editor.canvas.getByRole( 'document', { name: 'Block: Pattern' } )
		);
		await editor.clickBlockOptionsMenuItem( 'Detach' );
		await page
			.getByRole( 'dialog' )
			.getByRole( 'button', { name: 'Detach' } )
			.click();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'Read-only pattern content' },
			},
		] );

		await context.close();
	} );

	test( 'can be inserted by a user who cannot edit it', async ( {
		browser,
		requestUtils,
	} ) => {
		const { page, context } = await openAsAuthor(
			browser,
			requestUtils,
			'/wp-admin/post-new.php'
		);
		const editor = new Editor( { page } );

		await page
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();
		await page
			.getByRole( 'searchbox', { name: 'Search' } )
			.fill( 'Administrator pattern' );
		await page
			.getByRole( 'listbox', { name: 'Patterns' } )
			.getByRole( 'option', { name: 'Administrator pattern' } )
			.click();

		await expect(
			editor.canvas
				.getByRole( 'document', { name: 'Block: Pattern' } )
				.getByText( 'Read-only pattern content' )
		).toBeVisible();

		await context.close();
	} );
} );

test.describe( 'Synced pattern - inserter categories', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllBlocks();
		const editorUser = await requestUtils.createUser( {
			username: 'patterneditor',
			email: 'patterneditor@example.com',
			password: 'patterneditorpassword',
			roles: [ 'editor' ],
		} );
		await requestUtils.createBlock( {
			title: 'Editor pattern',
			content:
				'<!-- wp:paragraph -->\n<p>Editor pattern content</p>\n<!-- /wp:paragraph -->',
			status: 'publish',
			author: editorUser.id,
		} );
		await requestUtils.createBlock( {
			title: 'Administrator pattern',
			content:
				'<!-- wp:paragraph -->\n<p>Administrator pattern content</p>\n<!-- /wp:paragraph -->',
			status: 'publish',
		} );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllPosts();
		await requestUtils.deleteAllBlocks();
		await requestUtils.deleteAllUsers();
	} );

	test( 'lists every pattern under "Site patterns" and can filter them to the current user\'s', async ( {
		admin,
		page,
	} ) => {
		await admin.createNewPost();
		await page
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();
		await page.getByRole( 'tab', { name: 'Patterns' } ).click();

		// "Site patterns" and "My patterns" are two options of the "Source"
		// filter. The list of the filter stays open after a choice.
		const patternsTab = page.getByRole( 'tabpanel', { name: 'Patterns' } );
		const editorPattern = patternsTab.getByRole( 'button', {
			name: 'Editor pattern',
			exact: true,
		} );
		const administratorPattern = patternsTab.getByRole( 'button', {
			name: 'Administrator pattern',
			exact: true,
		} );
		await patternsTab.getByRole( 'button', { name: /^Source/ } ).click();
		await page.getByRole( 'option', { name: 'Site patterns' } ).click();
		await expect( editorPattern ).toBeVisible();
		await expect( administratorPattern ).toBeVisible();

		await page.getByRole( 'option', { name: 'My patterns' } ).click();
		await expect( administratorPattern ).toBeVisible();
		await expect( editorPattern ).toBeHidden();
	} );
} );
