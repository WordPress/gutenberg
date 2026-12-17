const {
	test,
	expect,
	Admin,
} = require( '@wordpress/e2e-test-utils-playwright' );

/**
 * @typedef {import('@playwright/test').Page} Page
 * @typedef {import('@playwright/test').FrameLocator} FrameLocator
 * @typedef {import('@wordpress/e2e-test-utils-playwright').PageUtils} PageUtils
 * @typedef {import('@wordpress/e2e-test-utils-playwright').RequestUtils} RequestUtils
 * @typedef {import('@wordpress/e2e-test-utils-playwright').Editor} Editor
 */

test.use( {
	widgetsCustomizerPage: async (
		{ admin, page, pageUtils, editor },
		use
	) => {
		await use(
			new WidgetsCustomizerPage( { admin, page, pageUtils, editor } )
		);
	},
} );

test.describe( 'Widgets Customizer', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		// TODO: Ideally we can bundle our test theme directly in the repo.
		await requestUtils.activateTheme( 'twentytwenty' );
		await requestUtils.activatePlugin( 'gutenberg-test-widgets' );
	} );

	test.beforeEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllWidgets();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deactivatePlugin( 'gutenberg-test-widgets' );
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'should add blocks', async ( { page, widgetsCustomizerPage } ) => {
		const previewFrame = widgetsCustomizerPage.previewFrame;

		await widgetsCustomizerPage.visitCustomizerPage();
		await widgetsCustomizerPage.expandWidgetArea( 'Footer #1' );

		await widgetsCustomizerPage.addBlock( 'Paragraph' );
		await page.keyboard.type( 'First Paragraph' );

		// Expect the paragraph to be found in the preview iframe.
		await expect(
			previewFrame.locator(
				'css=.widget-content p >> text="First Paragraph"'
			)
		).toBeVisible();

		// Clear block selection, so the block toolbar isn't visible.
		await page.evaluate( () => {
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock();
		} );

		await widgetsCustomizerPage.addBlock( 'Heading' );
		await page.keyboard.type( 'My Heading' );

		// Expect the heading to be found in the preview iframe.
		await expect(
			previewFrame.locator(
				'css=.widget-content >> role=heading[name="My Heading"]'
			)
		).toBeVisible();

		// Click on the inline appender.
		await page
			.locator( '.editor-styles-wrapper' )
			.getByRole( 'button', { name: 'Add block' } )
			.click();

		const inlineInserterSearchBox = page.locator(
			'role=searchbox[name="Search"i]'
		);

		await expect( inlineInserterSearchBox ).toBeFocused();

		await page.keyboard.type( 'Search' );

		await page.getByRole( 'option', { name: 'Search' } ).click();

		await page
			.locator(
				'role=document[name="Block: Search"i] >> role=textbox[name="Label text"i]'
			)
			.focus();

		await page.keyboard.type( 'My ' );

		// Expect the search box to be found in the preview iframe.
		await expect(
			previewFrame.locator(
				'css=.widget-content >> role=searchbox[name="My Search"]'
			)
		).toHaveCount( 1 );
	} );

	test( 'should open the inspector panel', async ( {
		editor,
		page,
		requestUtils,
		widgetsCustomizerPage,
	} ) => {
		const showMoreSettingsButton = page.locator(
			'role=menuitem[name="Show more settings"i]'
		);
		const backButton = page.locator(
			'role=button[name=/Back$/] >> visible=true'
		);
		const inspectorHeading = page.locator(
			'role=heading[name="Customizing ▸ Widgets ▸ Footer #1 Block Settings"i][level=3]'
		);
		const widgetsFooter1Heading = page.locator(
			'role=heading[name="Customizing ▸ Widgets Footer #1"i][level=3]'
		);

		await requestUtils.addWidgetBlock(
			`<!-- wp:paragraph -->\n<p>First Paragraph</p>\n<!-- /wp:paragraph -->`,
			'sidebar-1'
		);

		await widgetsCustomizerPage.visitCustomizerPage();
		await widgetsCustomizerPage.expandWidgetArea( 'Footer #1' );

		await page.getByText( 'First Paragraph' ).focus();
		await editor.clickBlockToolbarButton( 'Options' );

		await showMoreSettingsButton.click();

		// The transition could take more time than 5 seconds.
		await expect( backButton ).toHaveCount( 1, { timeout: 8000 } );
		await expect( backButton ).toBeFocused();

		// Expect the inspector panel to be found.
		await expect( inspectorHeading ).toBeVisible();

		// Expect the block title to be found.
		await expect(
			page.locator( 'role=heading[name="Paragraph"i][level=2]' )
		).toBeVisible();

		// Go back to the widgets editor.
		await backButton.click();
		await expect( widgetsFooter1Heading ).toBeVisible();
		await expect( inspectorHeading ).toBeHidden();

		await editor.clickBlockToolbarButton( 'Options' );
		await showMoreSettingsButton.click();

		// Expect the inspector panel to be found.
		await expect( inspectorHeading ).toBeVisible();

		// Press Escape to close the inspector panel.
		await page.keyboard.press( 'Escape' );

		// Go back to the widgets editor.
		await expect( widgetsFooter1Heading ).toBeVisible();

		await expect( inspectorHeading ).toBeHidden();
	} );

	test( 'should handle the inserter outer section', async ( {
		page,
		widgetsCustomizerPage,
	} ) => {
		await widgetsCustomizerPage.visitCustomizerPage();
		await widgetsCustomizerPage.expandWidgetArea( 'Footer #1' );

		// We need to make some changes for the publish settings to appear.
		await widgetsCustomizerPage.addBlock( 'Paragraph' );
		await page.keyboard.type( 'First Paragraph' );

		const addBlockButton = page.locator(
			'role=toolbar[name="Document tools"i] >> role=button[name="Add block"i]'
		);
		const inserterHeading = page.locator(
			'role=heading[name="Add a block"i][level=2]'
		);

		// Open the inserter outer section.
		await addBlockButton.click();

		// Expect the inserter outer section to be found.
		await expect( inserterHeading ).toBeVisible();

		// Expect to close the inserter outer section when pressing Escape.
		await page.keyboard.press( 'Escape' );

		// Open the inserter outer section again.
		await addBlockButton.click();

		// Expect the inserter outer section to be found again.
		await expect( inserterHeading ).toBeVisible();

		// Open the Publish Settings.
		await page.getByRole( 'button', { name: 'Publish Settings' } ).click();

		// Expect the Publish Settings outer section to be found.
		const publishSettings = page.locator(
			'#sub-accordion-section-publish_settings'
		);
		await expect( publishSettings ).toBeVisible();

		// Expect the inserter outer section to be closed.
		await expect( inserterHeading ).toBeHidden();

		// Focus the block and start typing to hide the block toolbar.
		// Shouldn't be needed if we automatically hide the toolbar on blur.
		await page
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.focus();
		await page.keyboard.type( ' ' );

		// Open the inserter outer section.
		await addBlockButton.click();

		await expect( inserterHeading ).toBeVisible();

		// Expect the Publish Settings section to be closed.
		await expect( publishSettings ).toBeHidden();

		// Back to the widget areas panel.
		await page
			.getByRole( 'button', { name: /Back$/ } )
			.filter( { visible: true } )
			.click();

		// Expect the inserter outer section to be closed.
		await expect( inserterHeading ).toBeHidden();
	} );

	test( 'should move focus to the block', async ( {
		page,
		editor,
		requestUtils,
		widgetsCustomizerPage,
	} ) => {
		await requestUtils.addWidgetBlock(
			`<!-- wp:paragraph -->\n<p>First Paragraph</p>\n<!-- /wp:paragraph -->`,
			'sidebar-1'
		);
		await requestUtils.addWidgetBlock(
			`<!-- wp:heading -->\n<h2 class="wp-block-heading">First Heading</h2>\n<!-- /wp:heading -->`,
			'sidebar-1'
		);

		await widgetsCustomizerPage.visitCustomizerPage();
		await widgetsCustomizerPage.expandWidgetArea( 'Footer #1' );

		// Navigate back to the parent panel.
		await page
			.getByRole( 'button', { name: /Back$/ } )
			.filter( { visible: true } )
			.click();

		const previewFrame = widgetsCustomizerPage.previewFrame;

		const paragraphWidget = previewFrame.locator(
			'.widget:has-text("First Paragraph")'
		);

		const editParagraphWidget = paragraphWidget.locator(
			'role=button[name="Click to edit this widget."i]'
		);
		await editParagraphWidget.click();

		const firstParagraphBlock = page.locator(
			'role=document[name="Block: Paragraph"i] >> text="First Paragraph"'
		);
		await expect
			.poll( () => editor.ownsSelection( firstParagraphBlock ) )
			.toBe( true );

		// Expect to focus on a already focused widget.
		await paragraphWidget.click(); // noop click on the widget text to unfocus the editor and hide toolbar
		await editParagraphWidget.click();
		await expect
			.poll( () => editor.ownsSelection( firstParagraphBlock ) )
			.toBe( true );

		const headingWidget = previewFrame.locator(
			'.widget:has-text("First Heading")'
		);

		const editHeadingWidget = headingWidget.locator(
			'role=button[name="Click to edit this widget."i]'
		);

		await headingWidget.click(); // noop click on the widget text to unfocus the editor and hide toolbar
		await editHeadingWidget.click();

		const headingBlock = page.locator(
			'role=document[name="Block: Heading 2"i] >> text="First Heading"'
		);
		await expect
			.poll( () => editor.ownsSelection( headingBlock ) )
			.toBe( true );
	} );

	test( 'should clear block selection', async ( {
		editor,
		page,
		requestUtils,
		widgetsCustomizerPage,
	} ) => {
		await requestUtils.addWidgetBlock(
			`<!-- wp:paragraph -->\n<p>First Paragraph</p>\n<!-- /wp:paragraph -->`,
			'sidebar-1'
		);

		await widgetsCustomizerPage.visitCustomizerPage();
		await widgetsCustomizerPage.expandWidgetArea( 'Footer #1' );

		const paragraphBlock = page.locator( 'text="First Paragraph"' );
		await paragraphBlock.focus();
		await editor.showBlockToolbar();

		const blockToolbar = page.locator(
			'role=toolbar[name="Block tools"i]'
		);

		// Expect clicking on the section title should clear the selection.
		{
			await page
				.getByRole( 'heading', {
					name: 'Customizing ▸ Widgets Footer #1',
					level: 3,
				} )
				.click();
			await expect( blockToolbar ).toBeHidden();

			await paragraphBlock.focus();
			await editor.showBlockToolbar();
		}

		// Expect clicking on the preview iframe should clear the selection.
		{
			await page.locator( '#customize-preview' ).click();
			await expect( blockToolbar ).toBeHidden();

			await paragraphBlock.focus();
			await editor.showBlockToolbar();
		}

		// Expect clicking on the empty space at the end of the editor
		// should clear the selection.
		{
			const editorContainer = page.locator(
				'#customize-control-sidebars_widgets-sidebar-1'
			);
			const { x, y, width, height } = await editorContainer.boundingBox();
			// Simulate Clicking on the empty space at the end of the editor.
			await page.mouse.click( x + width / 2, y + height + 10 );
			await expect( blockToolbar ).toBeHidden();
		}
	} );

	test( 'should handle legacy widgets', async ( {
		editor,
		page,
		widgetsCustomizerPage,
		pageUtils,
	} ) => {
		await widgetsCustomizerPage.visitCustomizerPage();
		await widgetsCustomizerPage.expandWidgetArea( 'Footer #1' );

		const legacyWidgetBlock =
			await widgetsCustomizerPage.addBlock( 'Legacy Widget' );
		await page
			.getByRole( 'combobox', { name: 'Legacy widget', exact: true } )
			.click();
		await page
			.getByRole( 'option', { name: 'Test Widget', exact: true } )
			.click();

		await expect(
			legacyWidgetBlock.locator(
				'role=heading[name="Test Widget"][level=3]'
			)
		).toBeVisible();

		let titleInput = legacyWidgetBlock.locator(
			'role=textbox[name="Title:"i]'
		);

		await titleInput.type( 'Hello Title' );

		// Unfocus the current legacy widget.
		await pageUtils.pressKeys( 'Tab' );

		const previewFrame = widgetsCustomizerPage.previewFrame;
		const legacyWidgetPreviewFrame = page.frameLocator(
			'iframe[title="Legacy Widget Preview"]'
		);

		// Expect the legacy widget to show in the site preview frame.
		await expect(
			previewFrame.locator( 'role=heading[name="Hello Title"]' )
		).toBeVisible();

		// Expect the preview in block to show when unfocusing the legacy widget block.
		await expect(
			legacyWidgetPreviewFrame.locator(
				'role=heading[name="Hello Title"]'
			)
		).toBeVisible();

		await legacyWidgetBlock.focus();
		await editor.showBlockToolbar();

		// Testing removing the block.
		await editor.clickBlockToolbarButton( 'Options' );
		await page.getByRole( 'menuitem', { name: /Delete/ } ).click();

		// Add it back again using the variant.
		const testWidgetBlock =
			await widgetsCustomizerPage.addBlock( 'Test Widget' );

		titleInput = testWidgetBlock.locator( 'role=textbox[name="Title:"i]' );

		await titleInput.type( 'Hello again!' );
		// Unfocus the current legacy widget.
		await pageUtils.pressKeys( 'Tab' );

		// Expect the preview in block to show when unfocusing the legacy widget block.
		await expect(
			legacyWidgetPreviewFrame.locator(
				'role=heading[name="Hello again!"]'
			)
		).toBeVisible();

		// Wait for publishing to finish.
		await Promise.all( [
			page.waitForResponse( '/wp-admin/admin-ajax.php' ),
			page
				.getByRole( 'button', { name: 'Publish', exact: true } )
				.click(),
		] );
		await expect(
			page.locator( 'role=button[name="Published"i]' )
		).toBeDisabled();

		await page.goto( '/' );

		// Expect the saved widgets to show on frontend.
		await expect(
			page.locator( 'role=heading[name="Hello again!"]' )
		).toBeVisible();
	} );

	test( 'should handle esc key events', async ( {
		editor,
		page,
		requestUtils,
		widgetsCustomizerPage,
	} ) => {
		await requestUtils.addWidgetBlock(
			`<!-- wp:paragraph -->\n<p>First Paragraph</p>\n<!-- /wp:paragraph -->`,
			'sidebar-1'
		);

		await widgetsCustomizerPage.visitCustomizerPage();
		await widgetsCustomizerPage.expandWidgetArea( 'Footer #1' );

		const paragraphBlock = page.locator( 'text="First Paragraph"' );
		await paragraphBlock.focus();
		await editor.showBlockToolbar();

		const optionsMenu = page.locator( 'role=menu[name="Options"i]' );

		// Open the more menu dropdown in block toolbar.
		await editor.clickBlockToolbarButton( 'Options' );
		await expect( optionsMenu ).toBeVisible();

		// Expect pressing the Escape key to close the dropdown,
		// but not close the editor.
		await page.keyboard.press( 'Escape' );
		await expect( optionsMenu ).toBeHidden();
		await expect( paragraphBlock ).toBeVisible();

		await paragraphBlock.focus();
	} );

	test( 'should move (inner) blocks to another sidebar', async ( {
		editor,
		page,
		requestUtils,
		widgetsCustomizerPage,
	} ) => {
		await requestUtils.addWidgetBlock(
			`<!-- wp:paragraph -->\n<p>First Paragraph</p>\n<!-- /wp:paragraph -->`,
			'sidebar-1'
		);

		await widgetsCustomizerPage.visitCustomizerPage();
		await widgetsCustomizerPage.expandWidgetArea( 'Footer #1' );

		await page.getByText( 'First Paragraph', { exact: true } ).focus();
		await editor.clickBlockToolbarButton( 'Options' );
		await page.getByRole( 'menuitem', { name: 'Group' } ).click();

		// Refocus the paragraph block.
		await page
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( {
				has: page.getByText( 'First Paragraph', { exact: true } ),
			} )
			.focus();
		await editor.clickBlockToolbarButton( 'Move to widget area' );

		await page.getByRole( 'menuitemradio', { name: 'Footer #2' } ).click();

		// Should switch to and expand Footer #2.
		await expect(
			page.locator(
				'role=heading[name="Customizing ▸ Widgets Footer #2"i]'
			)
		).toBeVisible();

		// The paragraph block should be moved to the new sidebar and have focus.
		const movedParagraphBlock = page.locator(
			'*role=document[name="Block: Paragraph"i] >> text="First Paragraph"'
		);
		await expect( movedParagraphBlock ).toBeVisible();
		await expect
			.poll( () => editor.ownsSelection( movedParagraphBlock ) )
			.toBe( true );
	} );

	test( 'should move every selected widget to another sidebar', async ( {
		editor,
		page,
		pageUtils,
		requestUtils,
		widgetsCustomizerPage,
	} ) => {
		for ( const content of [
			'First Paragraph',
			'Second Paragraph',
			'Third Paragraph',
		] ) {
			await requestUtils.addWidgetBlock(
				`<!-- wp:paragraph -->\n<p>${ content }</p>\n<!-- /wp:paragraph -->`,
				'sidebar-1'
			);
		}

		await widgetsCustomizerPage.visitCustomizerPage();
		await widgetsCustomizerPage.expandWidgetArea( 'Footer #1' );

		// Select the first two paragraphs.
		await page.getByText( 'First Paragraph', { exact: true } ).click();
		await pageUtils.pressKeys( 'shift+ArrowDown' );
		await expect( page.locator( '.is-multi-selected' ) ).toHaveCount( 2 );

		await editor.showBlockToolbar();
		await editor.clickBlockToolbarButton( 'Move to widget area' );
		await page.getByRole( 'menuitemradio', { name: 'Footer #2' } ).click();

		// Should switch to and expand Footer #2, with both moved widgets.
		await expect(
			page.locator(
				'role=heading[name="Customizing ▸ Widgets Footer #2"i]'
			)
		).toBeVisible();
		await expect(
			page.getByText( 'First Paragraph', { exact: true } )
		).toBeVisible();
		await expect(
			page.getByText( 'Second Paragraph', { exact: true } )
		).toBeVisible();
		// The unselected widget stays in Footer #1.
		await expect(
			page.getByText( 'Third Paragraph', { exact: true } )
		).toBeHidden();
	} );

	test( 'should not render Block Settings sections', async ( {
		page,
		widgetsCustomizerPage,
	} ) => {
		await widgetsCustomizerPage.visitCustomizerPage();

		// We add Block Settings as a section, but it shouldn't display to
		// the user as a section on the main menu. It's simply how we
		// integrate the G sidebar inside the customizer.
		await expect(
			page.locator( 'role=heading[name=/Block Settings/][level=3]' )
		).toBeHidden();
	} );

	test( 'should stay in block settings after making a change in that area', async ( {
		editor,
		page,
		widgetsCustomizerPage,
	} ) => {
		await widgetsCustomizerPage.visitCustomizerPage();
		await widgetsCustomizerPage.expandWidgetArea( 'Footer #1' );

		// Add a block to make the publish button active.
		await widgetsCustomizerPage.addBlock( 'Paragraph' );
		await page.keyboard.type( 'First Paragraph' );

		// Click Publish
		await Promise.all( [
			page.waitForResponse( '/wp-admin/admin-ajax.php' ),
			page
				.getByRole( 'button', { name: 'Publish', exact: true } )
				.click(),
		] );
		// Wait for publishing to finish.
		await expect(
			page.locator( 'role=button[name="Published"i]' )
		).toBeDisabled();

		// Select the paragraph block
		await page
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.focus();

		// Click the three dots button, then click "Show More Settings".
		await editor.clickBlockToolbarButton( 'Options' );
		await page
			.getByRole( 'menuitem', { name: 'Show more settings' } )
			.click();

		// Change `drop cap` (Any change made in this section is sufficient; not required to be `drop cap`).
		await page
			.getByRole( 'button', { name: 'Typography options' } )
			.click();
		await page
			.getByRole( 'menuitemcheckbox', { name: 'Drop cap, show' } )
			.click();

		await page.getByRole( 'checkbox', { name: 'Drop cap' } ).click();

		// Now that we've made a change:
		// (1) Publish button should be active
		// (2) We should still be in the "Block Settings" area
		await expect(
			page.locator( 'role=button[name="Publish"i]' )
		).toBeEnabled();

		// This fails on 539cea09 and earlier; we get kicked back to the widgets area.
		// We expect to stay in block settings.
		await expect(
			page.locator(
				'role=heading[name="Customizing ▸ Widgets ▸ Footer #1 Block Settings"i][level=3]'
			)
		).toBeVisible();
	} );

	// Check for regressions of https://github.com/WordPress/gutenberg/issues/33832.
	test( 'preserves content in the Custom HTML block', async ( {
		page,
		widgetsCustomizerPage,
	} ) => {
		await widgetsCustomizerPage.visitCustomizerPage();
		await widgetsCustomizerPage.expandWidgetArea( 'Footer #1' );

		await widgetsCustomizerPage.addBlock( 'Custom HTML' );
		await page.getByRole( 'button', { name: 'Edit HTML' } ).click();
		await page.getByRole( 'dialog' ).getByRole( 'textbox' ).click();
		await page.keyboard.type( 'hello' );
		await page
			.getByRole( 'dialog' )
			.getByRole( 'button', { name: 'Update' } )
			.click();

		// Click Publish
		await Promise.all( [
			page.waitForResponse( '/wp-admin/admin-ajax.php' ),
			page
				.getByRole( 'button', { name: 'Publish', exact: true } )
				.click(),
		] );

		// reload
		await widgetsCustomizerPage.visitCustomizerPage();
		await widgetsCustomizerPage.expandWidgetArea( 'Footer #1' );
		await page
			.locator( 'role=document[name="Block: Custom HTML"i]' )
			.click();
		await page.getByRole( 'button', { name: 'Edit code' } ).click();
		await expect(
			page.getByRole( 'dialog' ).getByRole( 'textbox' )
		).toHaveText( 'hello' );
	} );

	// Check for regressions of https://github.com/WordPress/gutenberg/issues/52328.
	test( 'should open the welcome guide from the Options menu', async ( {
		page,
		widgetsCustomizerPage,
	} ) => {
		await widgetsCustomizerPage.visitCustomizerPage();
		await widgetsCustomizerPage.expandWidgetArea( 'Footer #1' );

		const welcomeGuideHeading = page.getByRole( 'heading', {
			name: 'Welcome to block Widgets',
			level: 1,
		} );
		await expect( welcomeGuideHeading ).toBeHidden();

		await page
			.locator( '.customize-widgets-header' )
			.getByRole( 'button', { name: 'Options', exact: true } )
			.click();
		// The welcome guide is not a preference, so the item is a plain menu
		// item rather than a `menuitemcheckbox`.
		await page.getByRole( 'menuitem', { name: 'Welcome Guide' } ).click();

		await expect( welcomeGuideHeading ).toBeVisible();
	} );

	test( 'should close the Options menu when clicking on the preview', async ( {
		page,
		widgetsCustomizerPage,
	} ) => {
		await widgetsCustomizerPage.visitCustomizerPage();
		await widgetsCustomizerPage.expandWidgetArea( 'Footer #1' );

		await page
			.locator( '.customize-widgets-header' )
			.getByRole( 'button', { name: 'Options', exact: true } )
			.click();
		const optionsMenu = page.getByRole( 'menu', { name: 'Options' } );
		await expect( optionsMenu ).toBeVisible();

		// Wait for the preview to load, so the click lands inside the iframe
		// rather than on its wrapper.
		await expect(
			widgetsCustomizerPage.previewFrame.locator( 'body' )
		).toBeVisible();
		await page.locator( '#customize-preview' ).click();

		await expect( optionsMenu ).toBeHidden();
	} );

	// Check for regressions of https://github.com/WordPress/gutenberg/issues/57678.
	test( 'should keep the undo and redo buttons focusable when there is nothing to undo or redo', async ( {
		page,
		widgetsCustomizerPage,
	} ) => {
		await widgetsCustomizerPage.visitCustomizerPage();
		await widgetsCustomizerPage.expandWidgetArea( 'Footer #1' );

		const documentTools = page.getByRole( 'toolbar', {
			name: 'Document tools',
		} );
		const undoButton = documentTools.getByRole( 'button', {
			name: 'Undo',
		} );
		const redoButton = documentTools.getByRole( 'button', {
			name: 'Redo',
		} );

		// The buttons are announced as disabled, but they must not be
		// natively disabled, otherwise they could not receive focus.
		await expect( undoButton ).toHaveAttribute( 'aria-disabled', 'true' );
		await expect( redoButton ).toHaveAttribute( 'aria-disabled', 'true' );
		await expect( undoButton ).toHaveJSProperty( 'disabled', false );
		await expect( redoButton ).toHaveJSProperty( 'disabled', false );

		await undoButton.focus();
		await expect( undoButton ).toBeFocused();
		await redoButton.focus();
		await expect( redoButton ).toBeFocused();
	} );

	test( 'should navigate the document tools with the arrow keys', async ( {
		page,
		widgetsCustomizerPage,
	} ) => {
		await widgetsCustomizerPage.visitCustomizerPage();
		await widgetsCustomizerPage.expandWidgetArea( 'Footer #1' );

		const documentTools = page.getByRole( 'toolbar', {
			name: 'Document tools',
		} );
		const undoButton = documentTools.getByRole( 'button', {
			name: 'Undo',
		} );
		const redoButton = documentTools.getByRole( 'button', {
			name: 'Redo',
		} );
		const inserterToggle = documentTools.getByRole( 'button', {
			name: 'Add block',
		} );
		const optionsToggle = page
			.locator( '.customize-widgets-header' )
			.getByRole( 'button', { name: 'Options', exact: true } );

		await undoButton.focus();
		await expect( undoButton ).toBeFocused();

		// The disabled undo and redo buttons are part of the arrow keys
		// navigation, like in the other editors.
		await page.keyboard.press( 'ArrowRight' );
		await expect( redoButton ).toBeFocused();
		await page.keyboard.press( 'ArrowRight' );
		await expect( inserterToggle ).toBeFocused();
		await page.keyboard.press( 'ArrowRight' );
		await expect( undoButton ).toBeFocused();
		await page.keyboard.press( 'ArrowLeft' );
		await expect( inserterToggle ).toBeFocused();
		await page.keyboard.press( 'Home' );
		await expect( undoButton ).toBeFocused();
		await page.keyboard.press( 'End' );
		await expect( inserterToggle ).toBeFocused();

		// The toolbar is a single tab stop, followed by the options menu
		// toggle, like in the other editors.
		await page.keyboard.press( 'Tab' );
		await expect( documentTools.locator( ':focus' ) ).toHaveCount( 0 );
		await expect( optionsToggle ).toBeFocused();
	} );

	test( 'should undo and redo changes from the document tools', async ( {
		page,
		widgetsCustomizerPage,
	} ) => {
		await widgetsCustomizerPage.visitCustomizerPage();
		await widgetsCustomizerPage.expandWidgetArea( 'Footer #1' );

		const documentTools = page.getByRole( 'toolbar', {
			name: 'Document tools',
		} );
		const undoButton = documentTools.getByRole( 'button', {
			name: 'Undo',
		} );
		const redoButton = documentTools.getByRole( 'button', {
			name: 'Redo',
		} );
		const paragraphBlock = page.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );

		await widgetsCustomizerPage.addBlock( 'Paragraph' );
		await page.keyboard.type( 'First Paragraph' );
		await expect( paragraphBlock ).toHaveText( 'First Paragraph' );
		await expect( undoButton ).not.toHaveAttribute(
			'aria-disabled',
			'true'
		);

		await undoButton.click();
		await expect(
			paragraphBlock.filter( { hasText: 'First Paragraph' } )
		).toHaveCount( 0 );
		await expect( redoButton ).not.toHaveAttribute(
			'aria-disabled',
			'true'
		);

		await redoButton.click();
		await expect( paragraphBlock ).toHaveText( 'First Paragraph' );
		await expect( redoButton ).toHaveAttribute( 'aria-disabled', 'true' );
	} );
} );

class WidgetsCustomizerPage {
	/**
	 * @param {Object}    config
	 * @param {Admin}     config.admin
	 * @param {Page}      config.page
	 * @param {PageUtils} config.pageUtils
	 * @param {Editor}    config.editor
	 */
	constructor( { admin, page, pageUtils, editor } ) {
		this.admin = admin;
		this.page = page;
		this.pageUtils = pageUtils;
		this.editor = editor;

		/** @type {FrameLocator} */
		this.previewFrame = this.page
			.frameLocator( 'iframe[title="Site Preview"]' )
			// There could be two preview frames at the same time while updating.
			// We only care about the latest (last) one.
			.last();
	}

	async visitCustomizerPage() {
		await this.admin.visitAdminPage( 'customize.php' );

		// Disable welcome guide.
		await this.editor.setPreferences( 'core/customize-widgets', {
			welcomeGuide: false,
		} );
	}

	/**
	 * @param {string} widgetAreaName The Widget Area's name to expand on.
	 */
	async expandWidgetArea( widgetAreaName ) {
		await this.page
			.getByRole( 'heading', { name: /Widgets/i, level: 3 } )
			.click();

		await this.page
			.getByRole( 'heading', { name: widgetAreaName, level: 3 } )
			.click();
	}

	/**
	 * @param {string} blockName The block to be added.
	 */
	async addBlock( blockName ) {
		await this.page
			.getByRole( 'toolbar', { name: 'Document tools' } )
			.getByRole( 'button', { name: 'Add block' } )
			.click();

		const searchBox = this.page.locator( 'role=searchbox[name="Search"i]' );

		// Clear the input.
		await searchBox.evaluate( ( node ) => {
			if ( node.value ) {
				node.value = '';
			}
		} );

		await searchBox.type( blockName );

		await this.page
			.getByRole( 'option', { name: blockName, exact: true } )
			.click();

		const addedBlock = this.page.locator(
			'role=document >> css=.is-selected[data-block]'
		);
		await addedBlock.focus();

		const blockId = await addedBlock.getAttribute( 'data-block' );
		const stableSelector = `[data-block="${ blockId }"]`;

		return this.page.locator( stableSelector );
	}
}
