const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.use( {
	undoUtils: async ( { page }, use ) => {
		await use( new UndoUtils( { page } ) );
	},
} );

test.describe( 'undo', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'should undo typing after a pause', async ( {
		editor,
		page,
		pageUtils,
		undoUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'before pause' );
		await editor.page.waitForTimeout( 1000 );
		await page.keyboard.type( ' after pause' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'before pause after pause' },
			},
		] );

		await pageUtils.pressKeys( 'primary+z' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'before pause' },
			},
		] );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 0,
			startOffset: 'before pause'.length,
			endOffset: 'before pause'.length,
		} );

		await pageUtils.pressKeys( 'primary+z' );

		await expect.poll( editor.getEditedPostContent ).toBe( '' );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 0,
			startOffset: 0,
			endOffset: 0,
		} );

		await pageUtils.pressKeys( 'primaryShift+z' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'before pause' },
			},
		] );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 0,
			startOffset: 'before pause'.length,
			endOffset: 'before pause'.length,
		} );

		await pageUtils.pressKeys( 'primaryShift+z' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'before pause after pause' },
			},
		] );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 0,
			startOffset: 'before pause after pause'.length,
			endOffset: 'before pause after pause'.length,
		} );
	} );

	test( 'should restore the caret to the undone block when another block is selected', async ( {
		editor,
		page,
		pageUtils,
		undoUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'first' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'second' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'first' } },
			{ name: 'core/paragraph', attributes: { content: 'second' } },
		] );

		// Move the selection away from the block that is about to be undone.
		// The undone block still exists afterwards, so the store would happily
		// keep this selection across the block reset — the selection recorded
		// with the undo level has to win over it.
		await editor.canvas.locator( 'text=first' ).click();

		await pageUtils.pressKeys( 'primary+z' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'first' } },
			{ name: 'core/paragraph', attributes: { content: '' } },
		] );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 1,
			startOffset: 0,
			endOffset: 0,
		} );
	} );

	test( 'should undo typing after non input change', async ( {
		editor,
		page,
		pageUtils,
		undoUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();

		await page.keyboard.type( 'before keyboard ' );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( 'after keyboard' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'before keyboard <strong>after keyboard</strong>',
				},
			},
		] );

		await pageUtils.pressKeys( 'primary+z' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'before keyboard ',
				},
			},
		] );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 0,
			startOffset: 'before keyboard '.length,
			endOffset: 'before keyboard '.length,
		} );

		await pageUtils.pressKeys( 'primary+z' );

		await expect.poll( editor.getEditedPostContent ).toBe( '' );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 0,
			startOffset: 0,
			endOffset: 0,
		} );

		await pageUtils.pressKeys( 'primaryShift+z' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'before keyboard ',
				},
			},
		] );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 0,
			startOffset: 'before keyboard '.length,
			endOffset: 'before keyboard '.length,
		} );

		await pageUtils.pressKeys( 'primaryShift+z' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'before keyboard <strong>after keyboard</strong>',
				},
			},
		] );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 0,
			startOffset: 'before keyboard after keyboard'.length,
			endOffset: 'before keyboard after keyboard'.length,
		} );
	} );

	test( 'should undo formatting separately from typing', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'one two' );
		await editor.page.waitForTimeout( 1000 );
		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 3 } );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.press( 'ArrowRight' );
		await page.keyboard.type( ' three' );

		await expect.poll( editor.getEditedPostContent ).toBe(
			`<!-- wp:paragraph -->
<p>one <strong>two</strong> three</p>
<!-- /wp:paragraph -->`
		);

		await pageUtils.pressKeys( 'primary+z' );

		await expect.poll( editor.getEditedPostContent ).toBe(
			`<!-- wp:paragraph -->
<p>one <strong>two</strong></p>
<!-- /wp:paragraph -->`
		);

		await pageUtils.pressKeys( 'primary+z' );

		await expect.poll( editor.getEditedPostContent ).toBe(
			`<!-- wp:paragraph -->
<p>one two</p>
<!-- /wp:paragraph -->`
		);

		await pageUtils.pressKeys( 'primary+z' );

		await expect.poll( editor.getEditedPostContent ).toBe( '' );

		// Undo inserting the paragraph.
		await pageUtils.pressKeys( 'primary+z' );

		await expect(
			page.getByRole( 'button', { name: 'Undo', exact: true } )
		).toBeDisabled();
	} );

	test( 'should not end the undo level when leaving a format with the arrow key', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'a<strong>b</strong>' },
		} );
		await page.keyboard.press( 'End' );
		// At the end of a format, the arrow keys enter and leave it without
		// moving the caret.
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.type( 'x' );

		await expect.poll( editor.getEditedPostContent ).toBe(
			`<!-- wp:paragraph -->
<p>a<strong>bx</strong></p>
<!-- /wp:paragraph -->`
		);

		await page.keyboard.press( 'ArrowRight' );
		await page.keyboard.type( 'y' );

		await expect.poll( editor.getEditedPostContent ).toBe(
			`<!-- wp:paragraph -->
<p>a<strong>bx</strong>y</p>
<!-- /wp:paragraph -->`
		);

		await pageUtils.pressKeys( 'primary+z' );

		await expect.poll( editor.getEditedPostContent ).toBe(
			`<!-- wp:paragraph -->
<p>a<strong>b</strong></p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should undo each format change across blocks separately', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'ab' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'ab' );
		await page.keyboard.press( 'ArrowLeft' );
		// The same text on both lines, so the caret lands between the same
		// letters one line up.
		await pageUtils.pressKeys( 'shift+ArrowUp' );

		await expect
			.poll( () =>
				page.evaluate( () =>
					window.wp.data
						.select( 'core/block-editor' )
						.getSelectedBlockClientIds()
				)
			)
			.toHaveLength( 2 );

		await pageUtils.pressKeys( 'primary+b' );
		await pageUtils.pressKeys( 'primary+i' );

		await expect.poll( editor.getEditedPostContent ).toBe(
			`<!-- wp:paragraph -->
<p>a<strong><em>b</em></strong></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p><strong><em>a</em></strong>b</p>
<!-- /wp:paragraph -->`
		);

		await pageUtils.pressKeys( 'primary+z' );

		await expect.poll( editor.getEditedPostContent ).toBe(
			`<!-- wp:paragraph -->
<p>a<strong>b</strong></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p><strong>a</strong>b</p>
<!-- /wp:paragraph -->`
		);

		await pageUtils.pressKeys( 'primary+z' );

		await expect.poll( editor.getEditedPostContent ).toBe(
			`<!-- wp:paragraph -->
<p>ab</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>ab</p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should undo bold', async ( { page, pageUtils, editor } ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'test' );
		await editor.saveDraft();
		await page.reload();
		await editor.canvas.locator( '[data-type="core/paragraph"]' ).click();
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+b' );

		// Real-time collaboration causes block CRDT content to be updated
		// asynchronously, and the RTC undo manager relies on up-to-date CRDT
		// content. Ensure the bold has been applied before trying to undo.
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: '<strong>test</strong>',
				},
			},
		] );

		await pageUtils.pressKeys( 'primary+z' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'test',
				},
			},
		] );
	} );

	test( 'Should undo/redo to expected level intervals', async ( {
		editor,
		page,
		pageUtils,
		undoUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();

		const firstBlock = await editor.getEditedPostContent();

		await page.keyboard.type( 'This' );

		const firstText = await editor.getEditedPostContent();

		await page.keyboard.press( 'Enter' );

		const secondBlock = await editor.getEditedPostContent();

		await page.keyboard.type( 'is' );

		const secondText = await editor.getEditedPostContent();

		await page.keyboard.press( 'Enter' );

		const thirdBlock = await editor.getEditedPostContent();

		await page.keyboard.type( 'test' );

		const thirdText = await editor.getEditedPostContent();

		await pageUtils.pressKeys( 'primary+z' ); // Undo 3rd paragraph text.

		await expect.poll( editor.getEditedPostContent ).toBe( thirdBlock );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 2,
			startOffset: 0,
			endOffset: 0,
		} );

		await pageUtils.pressKeys( 'primary+z' ); // Undo 3rd block.

		await expect.poll( editor.getEditedPostContent ).toBe( secondText );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 1,
			startOffset: 'is'.length,
			endOffset: 'is'.length,
		} );

		await pageUtils.pressKeys( 'primary+z' ); // Undo 2nd paragraph text.

		await expect.poll( editor.getEditedPostContent ).toBe( secondBlock );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 1,
			startOffset: 0,
			endOffset: 0,
		} );

		await pageUtils.pressKeys( 'primary+z' ); // Undo 2nd block.

		await expect.poll( editor.getEditedPostContent ).toBe( firstText );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 0,
			startOffset: 'This'.length,
			endOffset: 'This'.length,
		} );

		await pageUtils.pressKeys( 'primary+z' ); // Undo 1st paragraph text.

		await expect.poll( editor.getEditedPostContent ).toBe( firstBlock );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 0,
			startOffset: 0,
			endOffset: 0,
		} );

		// After undoing every action, there should be no more undo history.
		await expect(
			page.locator( 'role=button[name="Undo"]' )
		).toBeDisabled();

		await pageUtils.pressKeys( 'primaryShift+z' ); // Redo 1st paragraph text.

		await expect.poll( editor.getEditedPostContent ).toBe( firstText );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 0,
			startOffset: 'This'.length,
			endOffset: 'This'.length,
		} );
		// After redoing one change, the undo button should be enabled again.
		await expect(
			page.locator( 'role=button[name="Undo"]' )
		).toBeEnabled();

		await pageUtils.pressKeys( 'primaryShift+z' ); // Redo 2nd block.

		await expect.poll( editor.getEditedPostContent ).toBe( secondBlock );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 1,
			startOffset: 0,
			endOffset: 0,
		} );

		await pageUtils.pressKeys( 'primaryShift+z' ); // Redo 2nd paragraph text.

		await expect.poll( editor.getEditedPostContent ).toBe( secondText );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 1,
			startOffset: 'is'.length,
			endOffset: 'is'.length,
		} );

		await pageUtils.pressKeys( 'primaryShift+z' ); // Redo 3rd block.

		await expect.poll( editor.getEditedPostContent ).toBe( thirdBlock );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 2,
			startOffset: 0,
			endOffset: 0,
		} );

		await pageUtils.pressKeys( 'primaryShift+z' ); // Redo 3rd paragraph text.

		await expect.poll( editor.getEditedPostContent ).toBe( thirdText );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 2,
			startOffset: 'test'.length,
			endOffset: 'test'.length,
		} );
	} );

	test( 'should undo for explicit persistence editing post', async ( {
		page,
		pageUtils,
		editor,
	} ) => {
		// Regression test: An issue had occurred where the creation of an
		// explicit undo level would interfere with blocks values being synced
		// correctly to the block editor.
		//
		// See: https://github.com/WordPress/gutenberg/issues/14950

		// Issue is demonstrated from an edited post: create, save, and reload.
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'original' );
		await editor.saveDraft();
		await page.reload();

		// Issue is demonstrated by forcing state merges (multiple inputs) on
		// an existing text after a fresh reload.
		await editor.canvas
			.locator( '[data-type="core/paragraph"] >> nth=0' )
			.click();
		await page.keyboard.type( 'modified' );

		// The issue is demonstrated after the one second delay to trigger the
		// creation of an explicit undo persistence level.
		await editor.page.waitForTimeout( 1000 );

		await pageUtils.pressKeys( 'primary+z' );

		// Assert against the _visible_ content. Since editor state with the
		// regression present was accurate, it would produce the correct
		// content. The issue had manifested in the form of what was shown to
		// the user since the blocks state failed to sync to block editor.
		const activeElementLocator = editor.canvas.locator(
			'[data-type="core/paragraph"] >> nth=0'
		);
		await expect( activeElementLocator ).toHaveText( 'original' );
	} );

	test( 'should not create undo levels when saving', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '1' );
		await editor.saveDraft();
		await pageUtils.pressKeys( 'primary+z' );

		await expect.poll( editor.getEditedPostContent ).toBe( '' );
	} );

	test( 'should not create undo levels when publishing', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '1' );
		await editor.publishPost();
		await pageUtils.pressKeys( 'primary+z' );

		await expect.poll( editor.getEditedPostContent ).toBe( '' );
	} );

	test( 'should not create an undo level when placing the caret in an empty post', async ( {
		editor,
		page,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();

		await expect
			.poll( () =>
				page.evaluate( () =>
					window.wp.data.select( 'core/block-editor' ).getBlockCount()
				)
			)
			.toBe( 1 );

		await expect(
			page.getByRole( 'button', { name: 'Undo', exact: true } )
		).toBeDisabled();
		await expect
			.poll( () =>
				page.evaluate( () =>
					window.wp.data.select( 'core/editor' ).isEditedPostDirty()
				)
			)
			.toBe( false );
	} );

	test( 'should not create an undo level when clicking below the content of an empty post', async ( {
		editor,
		page,
	} ) => {
		await editor.canvas
			.getByRole( 'textbox', { name: 'Add title' } )
			.click();

		const canvas = page.locator( 'iframe[name="editor-canvas"]' );
		const canvasRect = await canvas.boundingBox();
		await page.mouse.click(
			canvasRect.x + canvasRect.width / 2,
			canvasRect.y + canvasRect.height - 20
		);

		await expect
			.poll( () =>
				page.evaluate( () =>
					window.wp.data.select( 'core/block-editor' ).getBlockCount()
				)
			)
			.toBe( 1 );

		await expect(
			page.getByRole( 'button', { name: 'Undo', exact: true } )
		).toBeDisabled();
		await expect
			.poll( () =>
				page.evaluate( () =>
					window.wp.data.select( 'core/editor' ).isEditedPostDirty()
				)
			)
			.toBe( false );
	} );

	test( 'should immediately create an undo level on typing', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();

		await page.keyboard.type( '1' );
		await editor.saveDraft();
		await page.reload();

		// Expect undo button to be disabled.
		await expect(
			page.locator( 'role=button[name="Undo"]' )
		).toBeDisabled();
		await editor.canvas.locator( '[data-type="core/paragraph"]' ).click();

		await page.keyboard.type( '2' );

		// Expect undo button to be enabled.
		await expect(
			page.locator( 'role=button[name="Undo"]' )
		).toBeEnabled();

		await pageUtils.pressKeys( 'primary+z' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: '1',
				},
			},
		] );
	} );

	test( 'should be able to undo and redo when transient changes have been made and we update/publish', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Typing consecutive characters in a `Paragraph` block updates the same
		// block attribute as in the previous action and results in transient edits
		// and skipping `undo` history steps.
		const text = 'tonis';
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( text );
		await editor.publishPost();
		await pageUtils.pressKeys( 'primary+z' );
		await expect.poll( editor.getEditedPostContent ).toBe( '' );
		await expect(
			page.locator( 'role=button[name="Redo"]' )
		).toBeEnabled();
		await page.getByRole( 'button', { name: 'Redo', exact: true } ).click();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'tonis',
				},
			},
		] );
	} );

	// @see https://github.com/WordPress/gutenberg/issues/12075
	test( 'should be able to undo and redo property cross property changes', async ( {
		page,
		pageUtils,
		editor,
	} ) => {
		await editor.canvas
			.getByRole( 'textbox', { name: 'Add title' } )
			.type( 'a' ); // First step.
		await page.keyboard.press( 'Backspace' ); // Second step.
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();

		// Title should be empty
		await expect(
			editor.canvas.getByRole( 'textbox', { name: 'Add title' } )
		).toHaveText( '' );

		await pageUtils.pressKeys( 'primary+z' );
		await expect(
			editor.canvas.getByRole( 'textbox', { name: 'Add title' } )
		).toHaveText( 'a' );

		// Redoing the "backspace" should clear the title again.
		await pageUtils.pressKeys( 'primaryShift+z' );
		await expect(
			editor.canvas.getByRole( 'textbox', { name: 'Add title' } )
		).toHaveText( '' );
	} );

	// See: https://github.com/WordPress/gutenberg/issues/24679.
	test( 'should not be dirty after undoing all changes', async ( {
		page,
		pageUtils,
		editor,
	} ) => {
		await editor.canvas
			.getByRole( 'textbox', { name: 'Add title' } )
			.fill( 'Hello World' );
		await editor.publishPost();
		await page
			.getByRole( 'region', { name: 'Editor publish' } )
			.getByRole( 'button', { name: 'Close panel' } )
			.click();

		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( 'Howdy!' );

		await expect(
			page
				.getByRole( 'region', { name: 'Editor top bar' } )
				.getByRole( 'button', { name: 'Save' } )
		).toBeEnabled();

		await pageUtils.pressKeys( 'primary+z' );

		// This cleanup runs through `withMultiEntityRecordEdits`, which
		// real-time collaboration bypasses in favor of its own undo manager.
		const isCollaborationEnabled = await page.evaluate(
			() => window.__experimentalEnableRealTimeCollaboration === true
		);

		// The entity is no longer dirty, so the "Save" button is disabled.
		// Under real-time collaboration the undo runs through the RTC undo
		// manager, which doesn't yet clear the dirty state, so the button
		// stays enabled for now. That path is fixed separately.
		// See: https://github.com/WordPress/gutenberg/pull/77100.
		await expect(
			page
				.getByRole( 'region', { name: 'Editor top bar' } )
				.getByRole( 'button', { name: 'Save' } )
		).toHaveAttribute(
			'aria-disabled',
			isCollaborationEnabled ? 'false' : 'true'
		);
	} );

	test( 'should leave undo to the browser inside the link dialog', async ( {
		page,
		pageUtils,
		editor,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'some linked text here' );
		// Select the word "linked".
		await pageUtils.pressKeys( 'ArrowLeft', { times: 10 } );
		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 6 } );
		await pageUtils.pressKeys( 'primary+k' );

		const urlInput = page.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );
		await expect( urlInput ).toBeFocused();

		await page.keyboard.type( 'exampl' );
		await expect( urlInput ).toHaveValue( 'exampl' );

		await pageUtils.pressKeys( 'primary+z' );

		// The browser undoes the typing within the field. The dialog stays
		// open and the canvas content is untouched.
		await expect( urlInput ).toHaveValue( '' );
		await expect( urlInput ).toBeFocused();
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'some linked text here' },
			},
		] );
	} );

	test( 'should leave undo to the browser when editing a block as HTML', async ( {
		page,
		pageUtils,
		editor,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'first' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'second' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'third' );

		await editor.canvas.getByText( 'second', { exact: true } ).click();
		await editor.clickBlockOptionsMenuItem( 'Edit as HTML' );

		const textarea = editor.canvas.locator(
			'textarea.block-editor-block-list__block-html-textarea'
		);
		await textarea.click();
		await page.keyboard.press( 'End' );
		await page.keyboard.type( 'EDIT' );
		await expect( textarea ).toHaveValue( '<p>second</p>EDIT' );

		// Undo granularity within the field is the browser's own; press
		// once per typed character. Excess presses are harmless no-ops in
		// browsers that group the typing into a single undo unit, since the
		// editor history must not act while the field is focused.
		await pageUtils.pressKeys( 'primary+z', { times: 4 } );

		// The browser undoes the typing within the field. The other blocks
		// are untouched, and redo restores the typing.
		await expect( textarea ).toHaveValue( '<p>second</p>' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'first' } },
			{ name: 'core/paragraph', attributes: { content: 'second' } },
			{ name: 'core/paragraph', attributes: { content: 'third' } },
		] );

		await pageUtils.pressKeys( 'primaryShift+z', { times: 4 } );
		await expect( textarea ).toHaveValue( '<p>second</p>EDIT' );
	} );

	test( 'should leave undo to the browser inside the Custom HTML dialog', async ( {
		page,
		pageUtils,
		editor,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'a paragraph' );
		await editor.insertBlock( {
			name: 'core/html',
			attributes: { content: '<p>markup</p>' },
		} );
		await editor.clickBlockToolbarButton( 'Edit code' );

		const field = page.getByRole( 'dialog' ).getByRole( 'textbox' );
		await field.click();
		await page.keyboard.press( 'End' );
		await page.keyboard.type( 'EDIT' );
		await expect( field ).toHaveValue( '<p>markup</p>EDIT' );

		await pageUtils.pressKeys( 'primary+z', { times: 4 } );

		// The browser undoes the typing within the field. The dialog stays
		// open and the content behind it is untouched.
		await expect( field ).toHaveValue( '<p>markup</p>' );
		await expect.poll( editor.getEditedPostContent )
			.toBe( `<!-- wp:paragraph -->
<p>a paragraph</p>
<!-- /wp:paragraph -->

<!-- wp:html -->
<p>markup</p>
<!-- /wp:html -->` );

		// Redo restores the typing. This distinguishes the browser's own
		// undo from the editor history remounting the dialog: a remount
		// resets the field to the same committed value, but destroys the
		// browser's redo stack with it.
		await pageUtils.pressKeys( 'primaryShift+z', { times: 4 } );
		await expect( field ).toHaveValue( '<p>markup</p>EDIT' );
	} );

	test( 'should run the editor undo for the browser undo @webkit', async ( {
		page,
		pageUtils,
		editor,
		undoUtils,
		browserName,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'one' );
		await page.evaluate( () =>
			window.wp.data
				.dispatch( 'core/block-editor' )
				.__unstableMarkLastChangeAsPersistent()
		);
		await page.keyboard.type( ' two' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'one two' },
			},
		] );

		await undoUtils.browserUndo( { editor, browserName } );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'one' },
			},
		] );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 0,
			startOffset: 'one'.length,
			endOffset: 'one'.length,
		} );

		// The browser undo went through the editor history, so the editor
		// can redo it.
		await pageUtils.pressKeys( 'primaryShift+z' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'one two' },
			},
		] );
		await expect.poll( undoUtils.getSelection ).toEqual( {
			blockIndex: 0,
			startOffset: 'one two'.length,
			endOffset: 'one two'.length,
		} );
	} );
} );

test.describe( 'Media Library modal undo', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'does not remove block on undo while media modal is open', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/image' } );
		await editor.canvas
			.getByRole( 'button', { name: 'Media Library' } )
			.click();

		const modal = page.locator( '.media-modal' );
		await expect( modal ).toBeVisible();

		await pageUtils.pressKeys( 'primary+z' );
		await expect( modal ).toBeVisible();
		await expect( modal.locator( '.media-frame-content' ) ).toBeVisible();

		const closeButton = page.locator( '.media-modal-close' );
		await expect( closeButton ).toBeVisible();
		await closeButton.focus();
		await pageUtils.pressKeys( 'primary+z' );

		await expect( modal ).toBeVisible();

		await closeButton.click();
		await expect( modal ).toBeHidden();

		await expect(
			editor.canvas.locator( '[data-type="core/image"]' )
		).toHaveCount( 1 );
	} );

	test( 'cleans up modal and backdrop when component unmounts', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/image' } );
		await editor.canvas
			.getByRole( 'button', { name: 'Media Library' } )
			.click();

		const modal = page.locator( '.media-modal' );
		const backdrop = page.locator( '.media-modal-backdrop' );

		await expect( modal ).toBeVisible();
		await expect( backdrop ).toBeVisible();

		await page.evaluate( () => {
			const { select, dispatch } = window.wp.data;
			const blocks = select( 'core/block-editor' ).getBlocks();
			const imageBlock = blocks.find(
				( block ) => block.name === 'core/image'
			);

			if ( imageBlock ) {
				dispatch( 'core/block-editor' ).removeBlock(
					imageBlock.clientId
				);
			}
		} );

		await expect( modal ).toHaveCount( 0 );
		await expect( backdrop ).toHaveCount( 0 );
	} );
} );

class UndoUtils {
	constructor( { page } ) {
		this.page = page;

		this.getSelection = this.getSelection.bind( this );
	}

	/**
	 * Runs the browser's own undo command, the one the Edit menu runs.
	 *
	 * @param {Object} options
	 * @param {Object} options.editor
	 * @param {string} options.browserName
	 */
	async browserUndo( { editor, browserName } ) {
		if ( browserName === 'webkit' ) {
			await editor.canvas
				.locator( ':root' )
				.evaluate( () => document.execCommand( 'undo' ) );
			return;
		}

		// Chromium runs editing commands attached to a key event, so attach
		// undo to a key that has no shortcut.
		const session = await this.page.context().newCDPSession( this.page );
		for ( const type of [ 'rawKeyDown', 'keyUp' ] ) {
			await session.send( 'Input.dispatchKeyEvent', {
				type,
				key: 'F13',
				code: 'F13',
				windowsVirtualKeyCode: 124,
				commands: type === 'rawKeyDown' ? [ 'undo' ] : [],
			} );
		}
		await session.detach();
	}

	async getSelection() {
		return await this.page.evaluate( () => {
			const selectedBlockId = window.wp.data
				.select( 'core/block-editor' )
				.getSelectedBlockClientId();
			const blockIndex = window.wp.data
				.select( 'core/block-editor' )
				.getBlockIndex( selectedBlockId );

			if ( blockIndex === -1 ) {
				return {};
			}

			return {
				blockIndex,
				startOffset: window.wp.data
					.select( 'core/block-editor' )
					.getSelectionStart().offset,
				endOffset: window.wp.data
					.select( 'core/block-editor' )
					.getSelectionEnd().offset,
			};
		} );
	}
}
