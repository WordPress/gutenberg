const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.use( {
	insertingBlocksUtils: async ( { page, editor }, use ) => {
		await use( new InsertingBlocksUtils( { page, editor } ) );
	},
} );

test.describe( 'Inserting blocks (@firefox, @webkit)', () => {
	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllBlocks();
		await requestUtils.deleteAllPatternCategories();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllPosts();
		await requestUtils.deleteAllBlocks();
		await requestUtils.deleteAllPatternCategories();
	} );

	test( 'inserts a default block on bottom padding click', async ( {
		admin,
		editor,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( { name: 'core/image' } );
		const body = editor.canvas.locator( 'body' );
		const box = await body.boundingBox();
		await body.click( {
			position: {
				x: box.width / 2,
				y: box.height - 10,
			},
		} );

		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/image' },
				{ name: 'core/paragraph' },
			] );

		await expect
			.poll( () =>
				editor.ownsSelection(
					editor.canvas.locator( '[data-type="core/paragraph"]' )
				)
			)
			.toBe( true );

		// Clear block selection.
		await editor.canvas
			.getByRole( 'textbox', { name: 'Add title' } )
			.focus();
		await body.click( {
			position: {
				x: box.width / 2,
				y: box.height - 10,
			},
		} );

		await expect
			.poll(
				() =>
					editor.ownsSelection(
						editor.canvas.locator( '[data-type="core/paragraph"]' )
					),
				{
					message:
						'should select the newly inserted paragraph block on second click',
				}
			)
			.toBe( true );
	} );

	test( 'inserts blocks by dragging and dropping from the global inserter', async ( {
		admin,
		page,
		editor,
		insertingBlocksUtils,
	}, testInfo ) => {
		testInfo.skip(
			testInfo.project.name === 'webkit',
			'WebKit in CI does not reliably trigger drag events when dragging from outside the iframe.'
		);

		await admin.createNewPost();

		// We need a dummy block in place to display the drop indicator due to a bug.
		// @see https://github.com/WordPress/gutenberg/issues/44064
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Dummy text' },
		} );
		const paragraphBlock = editor.canvas.locator(
			'[data-type="core/paragraph"] >> text=Dummy text'
		);

		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Block Inserter' } )
			.click();

		await page
			.getByRole( 'region', { name: 'Block Library' } )
			.getByRole( 'searchbox', { name: 'Search' } )
			.fill( 'Heading' );

		await page
			.getByRole( 'listbox', { name: 'Blocks' } )
			.getByRole( 'option', { name: 'Heading', exact: true } )
			.hover();
		const paragraphBoundingBox = await paragraphBlock.boundingBox();

		await expect( insertingBlocksUtils.indicator ).toBeVisible();
		await insertingBlocksUtils.expectIndicatorBelowParagraph(
			paragraphBoundingBox
		);

		await page.mouse.down();

		await insertingBlocksUtils.dragOver( paragraphBoundingBox );
		await insertingBlocksUtils.expectIndicatorBelowParagraph(
			paragraphBoundingBox
		);

		// Expect the draggable-chip to appear.
		await expect( insertingBlocksUtils.draggableChip ).toBeVisible();

		await page.mouse.up();

		await expect.poll( editor.getEditedPostContent )
			.toBe( `<!-- wp:paragraph -->
<p>Dummy text</p>
<!-- /wp:paragraph -->

<!-- wp:heading -->
<h2 class="wp-block-heading"></h2>
<!-- /wp:heading -->` );
	} );

	test( 'cancels dragging blocks from the global inserter by pressing Escape', async ( {
		admin,
		page,
		editor,
		insertingBlocksUtils,
	}, testInfo ) => {
		testInfo.skip(
			testInfo.project.name === 'webkit',
			'WebKit in CI does not reliably trigger drag events when dragging from outside the iframe.'
		);

		await admin.createNewPost();

		// We need a dummy block in place to display the drop indicator due to a bug.
		// @see https://github.com/WordPress/gutenberg/issues/44064
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Dummy text' },
		} );

		const beforeContent = await editor.getEditedPostContent();

		const paragraphBlock = editor.canvas.locator(
			'[data-type="core/paragraph"] >> text=Dummy text'
		);

		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Block Inserter' } )
			.click();

		await page
			.getByRole( 'region', { name: 'Block Library' } )
			.getByRole( 'searchbox', { name: 'Search' } )
			.fill( 'Heading' );

		await page
			.getByRole( 'listbox', { name: 'Blocks' } )
			.getByRole( 'option', { name: 'Heading', exact: true } )
			.hover();
		const paragraphBoundingBox = await paragraphBlock.boundingBox();

		await page.mouse.down();

		await insertingBlocksUtils.dragOver( paragraphBoundingBox );

		await expect( insertingBlocksUtils.indicator ).toBeVisible();
		await expect( insertingBlocksUtils.draggableChip ).toBeVisible();

		await page.keyboard.press( 'Escape' );

		// Move mouse 1px to trigger drag end in some browsers.
		await page.mouse.move(
			paragraphBoundingBox.x + 1,
			paragraphBoundingBox.y + 1
		);

		await expect( insertingBlocksUtils.indicator ).toBeHidden();
		await expect( insertingBlocksUtils.draggableChip ).toBeHidden();

		await page.mouse.up();

		await expect.poll( editor.getEditedPostContent ).toBe( beforeContent );
	} );

	test( 'inserts patterns by dragging and dropping from the global inserter', async ( {
		admin,
		page,
		editor,
		insertingBlocksUtils,
	}, testInfo ) => {
		testInfo.skip(
			testInfo.project.name === 'webkit',
			'WebKit in CI does not reliably trigger drag events when dragging from outside the iframe.'
		);

		await admin.createNewPost();

		// We need a dummy block in place to display the drop indicator due to a bug.
		// @see https://github.com/WordPress/gutenberg/issues/44064
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Dummy text' },
		} );

		const paragraphBlock = editor.canvas.locator(
			'[data-type="core/paragraph"] >> text=Dummy text'
		);

		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Block Inserter' } )
			.click();

		const PATTERN_NAME = 'Standard';

		await page
			.getByRole( 'region', { name: 'Block Library' } )
			.getByRole( 'searchbox', { name: 'Search' } )
			.fill( PATTERN_NAME );

		await page
			.getByRole( 'listbox', { name: 'Patterns' } )
			.getByRole( 'option', { name: PATTERN_NAME } )
			.hover();

		// FIXME: I think we should show the indicator when hovering on patterns as well?
		// @see https://github.com/WordPress/gutenberg/issues/45183
		// await expect( insertingBlocksUtils.indicator ).toBeVisible();

		const paragraphBoundingBox = await paragraphBlock.boundingBox();

		await page.mouse.down();

		await insertingBlocksUtils.dragOver( paragraphBoundingBox );

		await expect( insertingBlocksUtils.indicator ).toBeVisible();
		await insertingBlocksUtils.expectIndicatorBelowParagraph(
			paragraphBoundingBox
		);

		await expect( insertingBlocksUtils.draggableChip ).toBeVisible();

		await page.mouse.up();

		expect( await editor.getEditedPostContent() ).toMatchSnapshot();
	} );

	test( 'inserts synced patterns by dragging and dropping from the global inserter', async ( {
		admin,
		page,
		editor,
		insertingBlocksUtils,
	}, testInfo ) => {
		testInfo.skip(
			testInfo.project.name === 'webkit',
			'WebKit in CI does not reliably trigger drag events when dragging from outside the iframe.'
		);
		const PATTERN_NAME = 'My synced pattern';

		await admin.createNewPost();

		// We need a dummy block in place to display the drop indicator due to a bug.
		// @see https://github.com/WordPress/gutenberg/issues/44064
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Dummy text' },
		} );

		const paragraphBlock = editor.canvas.locator(
			'[data-type="core/paragraph"] >> text=Dummy text'
		);

		// Create a synced pattern from the paragraph block.
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'A useful paragraph to reuse' },
		} );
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
			.fill( PATTERN_NAME );
		await createPatternDialog
			.getByRole( 'checkbox', { name: 'Synced' } )
			.setChecked( true );
		await createPatternDialog
			.getByRole( 'button', { name: 'Add' } )
			.click();
		const patternBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Pattern',
		} );
		await expect( patternBlock ).toBeFocused();

		// Select the Paragraph block (the drop target) so it's selected when we drag over it.
		await page.keyboard.press( 'ArrowUp' );

		// Insert a synced pattern.
		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Block Inserter' } )
			.click();
		await page
			.getByRole( 'region', { name: 'Block Library' } )
			.getByRole( 'searchbox', { name: 'Search' } )
			.fill( PATTERN_NAME );
		await page
			.getByRole( 'listbox', { name: 'Patterns' } )
			.getByRole( 'option', { name: PATTERN_NAME } )
			.hover();

		const paragraphBoundingBox = await paragraphBlock.boundingBox();

		await page.mouse.down();

		await insertingBlocksUtils.dragOver( paragraphBoundingBox );
		await expect( insertingBlocksUtils.indicator ).toBeVisible();
		await insertingBlocksUtils.expectIndicatorBelowParagraph(
			paragraphBoundingBox
		);
		await expect( insertingBlocksUtils.draggableChip ).toBeVisible();

		await page.mouse.up();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'Dummy text',
				},
			},
			{
				name: 'core/block',
				attributes: { ref: expect.any( Number ) },
			},
			{
				name: 'core/block',
				attributes: { ref: expect.any( Number ) },
			},
		] );
	} );

	test( 'cancels dragging patterns from the global inserter by pressing Escape', async ( {
		admin,
		page,
		editor,
		insertingBlocksUtils,
	}, testInfo ) => {
		testInfo.skip(
			testInfo.project.name === 'webkit',
			'WebKit in CI does not reliably trigger drag events when dragging from outside the iframe.'
		);

		await admin.createNewPost();

		// We need a dummy block in place to display the drop indicator due to a bug.
		// @see https://github.com/WordPress/gutenberg/issues/44064
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Dummy text' },
		} );

		const beforeContent = await editor.getEditedPostContent();

		const paragraphBlock = editor.canvas.locator(
			'[data-type="core/paragraph"] >> text=Dummy text'
		);

		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Block Inserter' } )
			.click();

		const PATTERN_NAME = 'Standard';

		await page
			.getByRole( 'region', { name: 'Block Library' } )
			.getByRole( 'searchbox', { name: 'Search' } )
			.fill( PATTERN_NAME );

		await page
			.getByRole( 'listbox', { name: 'Patterns' } )
			.getByRole( 'option', { name: PATTERN_NAME } )
			.hover();

		const paragraphBoundingBox = await paragraphBlock.boundingBox();

		await page.mouse.down();

		await insertingBlocksUtils.dragOver( paragraphBoundingBox );

		await expect( insertingBlocksUtils.indicator ).toBeVisible();
		await expect( insertingBlocksUtils.draggableChip ).toBeVisible();

		await page.keyboard.press( 'Escape' );

		// Move mouse 1px to trigger drag end in some browsers.
		await page.mouse.move(
			paragraphBoundingBox.x + 1,
			paragraphBoundingBox.y + 1
		);

		await expect( insertingBlocksUtils.indicator ).toBeHidden();
		await expect( insertingBlocksUtils.draggableChip ).toBeHidden();

		await page.mouse.up();

		await expect.poll( editor.getEditedPostContent ).toBe( beforeContent );
	} );

	// A test for https://github.com/WordPress/gutenberg/issues/43090.
	test( 'should close the inserter when clicking on the toggle button', async ( {
		admin,
		page,
		editor,
	} ) => {
		await admin.createNewPost();

		const inserterButton = page.getByRole( 'button', {
			name: 'Block Inserter',
			exact: true,
		} );
		const blockLibrary = page.getByRole( 'region', {
			name: 'Block Library',
		} );

		await inserterButton.click();

		await blockLibrary.getByRole( 'option', { name: 'Buttons' } ).click();

		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [ { name: 'core/buttons' } ] );

		await inserterButton.click();

		await expect( blockLibrary ).toBeHidden();
	} );

	test( 'moves between inserter items with a roving tab index (-webkit)', async ( {
		admin,
		page,
		pageUtils,
	} ) => {
		await admin.createNewPost();
		await page
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();

		const textBlocks = page
			.getByRole( 'region', { name: 'Block Library' } )
			.getByRole( 'listbox', { name: 'Text' } );
		const options = textBlocks.getByRole( 'option' );

		await options.first().focus();
		await expect( options.first() ).toHaveAttribute( 'tabindex', '0' );
		await expect( options.nth( 1 ) ).toHaveAttribute( 'tabindex', '-1' );

		// Tab leaves the list instead of walking through its items.
		await page.keyboard.press( 'Tab' );
		await expect( textBlocks.locator( ':focus' ) ).toHaveCount( 0 );

		await pageUtils.pressKeys( 'shift+Tab' );
		await expect( options.first() ).toBeFocused();

		// Arrow keys move focus, and the tab stop follows it.
		await page.keyboard.press( 'ArrowRight' );
		await expect( options.nth( 1 ) ).toBeFocused();
		await expect( options.nth( 1 ) ).toHaveAttribute( 'tabindex', '0' );
		await expect( options.nth( 2 ) ).toHaveAttribute( 'tabindex', '-1' );
	} );

	// A test for https://github.com/WordPress/gutenberg/issues/84044.
	test( 'shows a focus ring on the scrolling tab panel', async ( {
		admin,
		page,
		browserName,
	} ) => {
		// eslint-disable-next-line playwright/no-skipped-test
		test.skip(
			browserName !== 'firefox',
			'Only Firefox makes a scrolling panel with focusable content a tab stop.'
		);

		await admin.createNewPost();
		await page
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();

		const blockLibrary = page.getByRole( 'region', {
			name: 'Block Library',
		} );
		await expect(
			blockLibrary.getByRole( 'tab', { name: 'Blocks' } )
		).toBeFocused();

		await page.keyboard.press( 'Tab' );
		const panel = blockLibrary.getByRole( 'tabpanel', { name: 'Blocks' } );
		await expect( panel ).toBeFocused();

		await page.keyboard.press( 'Tab' );
		await expect(
			blockLibrary.getByRole( 'searchbox', { name: 'Search' } )
		).toBeFocused();
	} );

	test( 'should insert block with the slash inserter when using multiple words', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.createNewPost();
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( '/tag cloud' );

		await expect(
			page.getByRole( 'option', { name: 'Tag Cloud', selected: true } )
		).toBeVisible();
		await page.keyboard.press( 'Enter' );

		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Tag Cloud' } )
		).toBeVisible();
	} );

	// Check for regression of https://github.com/WordPress/gutenberg/issues/24262.
	test( 'inserts a block in proper place after having clicked `Browse All` from inline inserter', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.createNewPost();
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( 'First paragraph' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '## Heading' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'Second paragraph' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'Third paragraph' );

		const boundingBox = await editor.canvas
			.getByRole( 'document', { name: 'Block: Heading' } )
			.boundingBox();

		// Using the between inserter.
		await page.mouse.move(
			boundingBox.x + boundingBox.width / 2,
			boundingBox.y - 10,
			// An arbitrary number of `steps` imitates cursor movement in the test environment,
			// activating the in-between inserter.
			{ steps: 10 }
		);

		await page
			.getByRole( 'button', {
				name: 'Add block',
			} )
			.click();
		await page.getByRole( 'button', { name: 'Browse All' } ).click();
		await page
			.getByRole( 'listbox', { name: 'Media' } )
			.getByRole( 'option', { name: 'Image' } )
			.click();

		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/paragraph' },
				{ name: 'core/image' },
				{ name: 'core/heading' },
				{ name: 'core/paragraph' },
				{ name: 'core/paragraph' },
			] );
	} );

	// Check for https://github.com/WordPress/gutenberg/issues/27540.
	test( 'inserts a block before the first block using the inline inserter', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.createNewPost();
		await editor.canvas
			.getByRole( 'textbox', { name: 'Add title' } )
			.fill( 'Post title' );
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( 'First paragraph' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'Second paragraph' );

		const titleWrapperBoundingBox = await editor.canvas
			.locator( '.editor-visual-editor__post-title-wrapper' )
			.boundingBox();
		const blockListLayoutBoundingBox = await editor.canvas
			.locator( '.block-editor-block-list__layout.is-root-container' )
			.boundingBox();
		const firstBlockBoundingBox = await editor.canvas
			.locator(
				'.block-editor-block-list__layout.is-root-container > .wp-block'
			)
			.first()
			.boundingBox();

		const titleGapBottom = titleWrapperBoundingBox.y +
			titleWrapperBoundingBox.height;
		const titleGapTop = firstBlockBoundingBox.y;
		const titleGapMidpoint =
			titleGapBottom +
			Math.max( 1, ( titleGapTop - titleGapBottom ) / 2 );

		// Hover the gap between the post title and the first block.
		await page.mouse.move(
			blockListLayoutBoundingBox.x +
				blockListLayoutBoundingBox.width / 2,
			titleGapMidpoint,
			// An arbitrary number of `steps` imitates cursor movement in the test environment,
			// activating the title gap inserter.
			{ steps: 10 }
		);

		const addBlockButton = page.getByRole( 'button', {
			name: 'Add block',
		} );
		await expect( addBlockButton ).toBeVisible();
		await addBlockButton.click();
		await page.getByRole( 'button', { name: 'Browse All' } ).click();
		await page
			.getByRole( 'listbox', { name: 'Media' } )
			.getByRole( 'option', { name: 'Image' } )
			.click();

		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/image' },
				{ name: 'core/paragraph' },
				{ name: 'core/paragraph' },
			] );
	} );

	// Check for regression of https://github.com/WordPress/gutenberg/issues/72297.
	test( 'keeps the inline inserter open when the Block Library panel closes', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.createNewPost();
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( 'First paragraph' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '## Heading' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'Second paragraph' );

		const blockLibrary = page.getByRole( 'region', {
			name: 'Block Library',
		} );
		await page
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();
		await expect( blockLibrary ).toBeVisible();

		// Hover above the Heading rather than above the last block: the
		// in-between inserter is suppressed above a selected block, and the
		// caret is still in the trailing paragraph.
		const boundingBox = await editor.canvas
			.getByRole( 'document', { name: 'Block: Heading' } )
			.boundingBox();

		// Using the between inserter.
		await page.mouse.move(
			boundingBox.x + boundingBox.width / 2,
			boundingBox.y - 10,
			// An arbitrary number of `steps` imitates cursor movement in the test environment,
			// activating the in-between inserter.
			{ steps: 10 }
		);
		await page.getByRole( 'button', { name: 'Add block' } ).click();

		// Closing the panel is intended, but it must not tear down the inline
		// inserter. Waiting for the panel to go first means the teardown
		// cascade has already had its chance to run.
		await expect( blockLibrary ).toBeHidden();

		const quickInserter = page.locator(
			'.block-editor-inserter__quick-inserter'
		);
		await expect( quickInserter ).toBeVisible();

		// Interacting with it proves it is still mounted and usable, rather
		// than merely visible on the first poll.
		await quickInserter
			.getByRole( 'searchbox', { name: 'Search' } )
			.fill( 'Table' );
		await quickInserter
			.getByRole( 'listbox', { name: 'Blocks' } )
			.getByRole( 'option', { name: 'Table', exact: true } )
			.click();

		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/paragraph' },
				{ name: 'core/table' },
				{ name: 'core/heading' },
				{ name: 'core/paragraph' },
			] );
	} );

	// Check for regression of https://github.com/WordPress/gutenberg/issues/25785.
	test( 'inserts a block should show a blue line indicator', async ( {
		admin,
		editor,
		page,
		insertingBlocksUtils,
	} ) => {
		await admin.createNewPost();
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( 'First paragraph' );
		await editor.insertBlock( { name: 'core/image' } );

		const paragraphBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );

		await editor.selectBlocks( paragraphBlock );
		await page
			.getByRole( 'toolbar', { name: 'Document tools' } )
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();
		await page
			.getByRole( 'listbox', { name: 'Text' } )
			.getByRole( 'option', { name: 'Heading', exact: true } )
			.hover();

		await expect( insertingBlocksUtils.indicator ).toBeVisible();

		const paragraphBoundingBox = await paragraphBlock.boundingBox();
		const indicatorBoundingBox =
			await insertingBlocksUtils.indicator.boundingBox();

		// Expect the indicator to be below the selected block.
		expect( indicatorBoundingBox.y ).toBeGreaterThan(
			paragraphBoundingBox.y
		);
	} );

	// Check for regression of https://github.com/WordPress/gutenberg/issues/24403.
	test( 'inserts a block in proper place after having clicked `Browse All` from block appender', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( { name: 'core/group' } );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Paragraph after group' },
		} );

		await editor.canvas
			.getByRole( 'button', {
				name: 'Group: Gather blocks in a container.',
			} )
			.click();
		await editor.canvas
			.getByRole( 'button', {
				name: 'Add block',
			} )
			.click();
		await page.getByRole( 'button', { name: 'Browse All' } ).click();
		await page
			.getByRole( 'listbox', { name: 'Text' } )
			.getByRole( 'option', { name: 'Paragraph', exact: true } )
			.click();
		await editor.canvas
			.getByRole( 'document', { name: 'Empty block' } )
			.fill( 'Paragraph inside group' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/group',
				innerBlocks: [
					{
						name: 'core/paragraph',
						attributes: { content: 'Paragraph inside group' },
					},
				],
			},
			{
				name: 'core/paragraph',
				attributes: { content: 'Paragraph after group' },
			},
		] );
	} );

	test( 'keeps focus moved into the canvas right after inserting from the main inserter', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.createNewPost();
		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Block Inserter' } )
			.click();
		// Move focus in the same task as the insertion, before the inserter
		// checks for focus loss on the next frame.
		await page
			.getByRole( 'region', { name: 'Block Library' } )
			.getByRole( 'option', { name: 'Paragraph', exact: true } )
			.evaluate( ( option ) => {
				option.click();
				document
					.querySelector( 'iframe[name="editor-canvas"]' )
					.contentDocument.querySelector( '[aria-label="Add title"]' )
					.focus();
			} );
		await page.evaluate(
			() =>
				new Promise( ( resolve ) =>
					window.requestAnimationFrame( () =>
						window.requestAnimationFrame( resolve )
					)
				)
		);
		await page.keyboard.type( 'Title' );

		await expect(
			editor.canvas.getByRole( 'textbox', { name: 'Add title' } )
		).toHaveText( 'Title' );
	} );

	test( 'keeps focus in the main inserter when the inserted block removes the focused option', async ( {
		admin,
		page,
	} ) => {
		await admin.createNewPost();
		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Block Inserter' } )
			.click();
		const blockLibrary = page.getByRole( 'region', {
			name: 'Block Library',
		} );
		await blockLibrary
			.getByRole( 'listbox', { name: 'Text' } )
			.getByRole( 'option', { name: 'List', exact: true } )
			.focus();
		await page.keyboard.press( 'Enter' );

		await expect(
			blockLibrary.getByRole( 'option', { name: 'List Item' } )
		).toBeFocused();
	} );

	test( 'passes the search value in the main inserter when clicking `Browse all`', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( { name: 'core/group' } );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Paragraph after group' },
		} );

		await editor.canvas
			.getByRole( 'button', {
				name: 'Group: Gather blocks in a container.',
			} )
			.click();
		await editor.canvas
			.getByRole( 'button', {
				name: 'Add block',
			} )
			.click();

		await page
			.getByRole( 'searchbox', {
				name: 'Search',
			} )
			.first()
			.fill( 'Poetry' );
		await page.getByRole( 'button', { name: 'Browse All' } ).click();

		await expect(
			page
				.getByRole( 'region', { name: 'Block Library' } )
				.getByRole( 'searchbox', {
					name: 'Search',
				} )
				.first()
		).toHaveValue( 'Poetry' );
		await expect(
			page.getByRole( 'listbox', { name: 'Blocks' } ).first()
		).toHaveCount( 1 );
	} );

	// Check for regression of https://github.com/WordPress/gutenberg/issues/27586.
	test( 'can close the main inserter after inserting a single-use block, like the More block', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.createNewPost();
		await page
			.getByRole( 'toolbar', { name: 'Document tools' } )
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();
		await page.getByRole( 'option', { name: 'More', exact: true } ).click();

		// Moving focus to the More block should not close the inserter.
		await editor.canvas
			.getByRole( 'textbox', { name: 'Read more' } )
			.fill( 'More' );
		await expect(
			page.getByRole( 'region', {
				name: 'Block Library',
			} )
		).toBeVisible();
	} );

	test( 'shows block preview when hovering over block in inserter', async ( {
		admin,
		page,
	} ) => {
		await admin.createNewPost();
		await page
			.getByRole( 'toolbar', { name: 'Document tools' } )
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();
		await page
			.getByRole( 'listbox', { name: 'Text' } )
			.getByRole( 'option', { name: 'Paragraph', exact: true } )
			.hover();

		await expect(
			page.locator( '.block-editor-inserter__preview-content' )
		).toBeInViewport();
	} );

	test( 'keeps the block preview inside a short viewport', async ( {
		admin,
		page,
	} ) => {
		await page.setViewportSize( { width: 1280, height: 400 } );
		await admin.createNewPost();
		await page
			.getByRole( 'toolbar', { name: 'Document tools' } )
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();
		await page
			.getByRole( 'region', { name: 'Block Library' } )
			.getByRole( 'searchbox', { name: 'Search' } )
			.fill( 'Cover' );
		await page
			.getByRole( 'listbox', { name: 'Blocks' } )
			.getByRole( 'option', { name: 'Cover', exact: true } )
			.hover();

		// The popover grows to its final height once the preview has been
		// measured, so wait for that before checking containment.
		await expect(
			page.locator(
				'.block-editor-inserter__preview-content .block-editor-block-preview__content'
			)
		).toBeVisible();

		await expect(
			page.locator( '.block-editor-inserter__preview-container__popover' )
		).toBeInViewport( { ratio: 1 } );
	} );

	[ 'large', 'small' ].forEach( ( viewport ) => {
		test( `last-inserted block should be given and keep the selection (${ viewport } viewport)`, async ( {
			admin,
			editor,
			page,
			pageUtils,
		} ) => {
			await pageUtils.setBrowserViewport( viewport );
			await admin.createNewPost();
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: 'Testing inserted block selection' },
			} );

			await page
				.getByRole( 'toolbar', { name: 'Document tools' } )
				.getByRole( 'button', { name: 'Block Inserter', exact: true } )
				.click();
			await page
				.getByRole( 'listbox', { name: 'Media' } )
				.getByRole( 'option', { name: 'Image' } )
				.click();

			await expect(
				editor.canvas.getByRole( 'document', { name: 'Block: Image' } )
			).toBeVisible();
			await expect
				.poll( () =>
					page.evaluate(
						() =>
							window.wp.data
								.select( 'core/block-editor' )
								.getSelectedBlock()?.name
					)
				)
				.toBe( 'core/image' );

			// Restore the viewport.
			await pageUtils.setBrowserViewport( 'large' );
		} );
	} );

	test( 'keeps the canvas in place while scrolling to a block inserted at the end of the post', async ( {
		admin,
		editor,
		page,
	} ) => {
		await page.emulateMedia( { reducedMotion: 'no-preference' } );
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/spacer',
			attributes: { height: '2000px' },
		} );
		await page
			.getByRole( 'toolbar', { name: 'Document tools' } )
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();

		const canvas = page.locator( '.editor-visual-editor' );
		await canvas.evaluate( ( node ) =>
			node.addEventListener( 'scroll', () =>
				node.setAttribute( 'data-scrolled', '' )
			)
		);
		await page
			.getByRole( 'listbox', { name: 'Text' } )
			.getByRole( 'option', { name: 'Heading', exact: true } )
			.click();

		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Heading' } )
		).toBeInViewport( { ratio: 1 } );
		await expect( canvas ).not.toHaveAttribute( 'data-scrolled' );
	} );
} );

test.describe( 'Default block ghost', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'materialises in the same DOM element', async ( {
		editor,
		page,
	} ) => {
		const ghost = editor.canvas.getByRole( 'document', {
			name: 'Add default block',
		} );
		await expect( ghost ).toBeVisible();

		// The ghost is not part of the content yet.
		expect( await editor.getBlocks() ).toEqual( [] );

		// Tag the DOM node and record its block id.
		const idBefore = await ghost.evaluate( ( element ) => {
			element.__ghostNode = true;
			return element.getAttribute( 'data-block' );
		} );

		await ghost.click();
		await page.keyboard.type( 'Hello' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'Hello' },
			},
		] );

		// Same client ID, same DOM node: nothing remounted.
		const after = await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.evaluate( ( element ) => ( {
				id: element.getAttribute( 'data-block' ),
				sameNode: element.__ghostNode === true,
			} ) );
		expect( after.id ).toBe( idBefore );
		expect( after.sameNode ).toBe( true );
	} );
} );

test.describe( 'insert media from inserter', () => {
	let uploadedMedia;

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
		uploadedMedia = await requestUtils.uploadMedia(
			'./assets/10x10_e2e_test_image_z9T8jK.png'
		);
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.deleteAllMedia(),
			requestUtils.deleteAllPosts(),
		] );
	} );

	test( 'insert media from the global inserter', async ( {
		admin,
		page,
		editor,
	} ) => {
		await admin.createNewPost();

		await page.getByLabel( 'Block Inserter' ).click();
		await page.getByRole( 'tab', { name: 'Media' } ).click();
		// The tab opens on the media library's images. Asserted through the
		// search field's label rather than the media-type tabs, which are not
		// rendered when the library holds only one type.
		await expect(
			page.getByRole( 'searchbox', { name: 'Search images' } )
		).toBeVisible();
		// The card's preview is the click-to-insert target, named by the
		// item's title.
		await page
			.getByRole( 'button', { name: uploadedMedia.title.raw } )
			.click();
		await expect.poll( editor.getEditedPostContent ).toBe(
			`<!-- wp:image {"id":${ uploadedMedia.id }} -->
<figure class="wp-block-image"><img src="${ uploadedMedia.source_url }" alt="${ uploadedMedia.alt_text }" class="wp-image-${ uploadedMedia.id }"/></figure>
<!-- /wp:image -->`
		);
	} );
} );

test.describe( 'insert a file from inserter', () => {
	let uploadedFile;
	let uploadedImage;

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
		uploadedFile = await requestUtils.uploadMedia(
			'./assets/e2e-test-document.pdf'
		);
		uploadedImage = await requestUtils.uploadMedia(
			'./assets/10x10_e2e_test_image_z9T8jK.png'
		);
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.deleteAllMedia(),
			requestUtils.deleteAllPosts(),
		] );
	} );

	test( 'lists only documents and inserts them as File blocks', async ( {
		admin,
		page,
		editor,
	} ) => {
		await admin.createNewPost();

		await page.getByLabel( 'Block Inserter' ).click();
		await page.getByRole( 'tab', { name: 'Media' } ).click();
		await page.getByRole( 'tab', { name: 'Files' } ).click();
		const fileItem = page.getByRole( 'button', {
			name: uploadedFile.title.raw,
		} );
		await expect( fileItem ).toBeVisible();
		// Images have their own category, so they are left out of Files.
		await expect(
			page.getByRole( 'button', { name: uploadedImage.title.raw } )
		).toBeHidden();
		await fileItem.click();
		// Inserted from the library as is, so it keeps the attachment's id,
		// is named after its title and, being a PDF, shows a preview.
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/file',
				attributes: {
					id: uploadedFile.id,
					href: uploadedFile.source_url,
					fileName: uploadedFile.title.raw,
					fileId: expect.stringMatching( /^wp-block-file--media-/ ),
					displayPreview: true,
				},
			},
		] );
	} );
} );

test.describe( 'Attached images media category', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.deleteAllMedia(),
			requestUtils.deleteAllPosts(),
		] );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.deleteAllMedia(),
			requestUtils.deleteAllPosts(),
		] );
	} );

	test( 'lists images attached to the current post and empties after detaching', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		const post = await requestUtils.createPost( {
			title: 'Media attachment test',
			status: 'draft',
		} );
		const media = await requestUtils.uploadMedia(
			'./assets/10x10_e2e_test_image_z9T8jK.png'
		);
		// Re-parent the uploaded image to the post so it appears in the
		// "Attached images" category, which filters by the attachment's parent.
		await requestUtils.rest( {
			method: 'POST',
			path: `/wp/v2/media/${ media.id }`,
			data: { post: post.id },
		} );

		await admin.editPost( post.id );

		await page.getByLabel( 'Block Inserter' ).click();
		await page.getByRole( 'tab', { name: 'Media' } ).click();
		// Attached images is a source, chosen from the menu beside the search.
		await page
			.getByRole( 'tabpanel', { name: 'Media' } )
			.getByRole( 'button', { name: 'Media source' } )
			.click();
		await page
			.getByRole( 'menuitemradio', { name: 'Attached images' } )
			.click();

		const mediaPanel = page.locator(
			'.block-editor-inserter__media-panel'
		);
		// The card's preview is the click-to-insert target, named by the
		// item's title.
		const attachedImage = mediaPanel.getByRole( 'button', {
			name: media.title.raw,
		} );
		await expect( attachedImage ).toBeVisible();

		// The per-item actions menu is only revealed once the card is hovered,
		// matching how a user reaches the detach action.
		await attachedImage.hover();
		await mediaPanel.getByRole( 'button', { name: 'Actions' } ).click();
		await page
			.getByRole( 'menuitem', { name: 'Detach from post' } )
			.click();

		// Detaching is confirmed in the action's modal before it takes effect.
		await page
			.getByRole( 'dialog', { name: 'Detach image' } )
			.getByRole( 'button', { name: 'Detach' } )
			.click();

		// Scope to the snackbar so this doesn't also match the visually hidden
		// `aria-live` region that mirrors the notice text for screen readers.
		await expect(
			page
				.locator( '.components-snackbar__content' )
				.filter( { hasText: 'Image detached from' } )
		).toBeVisible();

		// With its only attachment removed, the category falls back to its empty
		// state rather than dropping out of the tab list.
		await expect( attachedImage ).toBeHidden();
		await expect(
			page.getByText( 'No images attached to this post.' )
		).toBeVisible();
	} );
} );

class InsertingBlocksUtils {
	constructor( { page, editor } ) {
		this.page = page;
		this.editor = editor;

		this.indicator = this.page.locator(
			'data-testid=block-list-insertion-point-indicator'
		);
		this.draggableChip = this.page.locator(
			'data-testid=block-draggable-chip >> visible=true'
		);
	}

	async dragOver( boundingBox ) {
		// Hover on the right side of the block to avoid collapsing with the preview.
		// But not too far to avoid triggering the grouping block inserter.
		const x = boundingBox.x + boundingBox.width - 32;
		// Hover on the bottom of the paragraph block.
		const y = boundingBox.y + boundingBox.height - 1;

		// Move gradually into the editor iframe so Firefox dispatches drag events there.
		await this.page.mouse.move( x, y, { steps: 10 } );
	}

	async expectIndicatorBelowParagraph( paragraphBoundingBox ) {
		// Expect the indicator to be below the paragraph block.
		await expect
			.poll( async () => {
				const indicatorBoundingBox = await this.indicator.boundingBox();
				return indicatorBoundingBox?.y ?? Number.NEGATIVE_INFINITY;
			} )
			.toBeGreaterThan( paragraphBoundingBox.y );
	}
}
