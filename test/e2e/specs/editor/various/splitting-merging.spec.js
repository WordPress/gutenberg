const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'splitting and merging blocks (@firefox, @webkit)', () => {
	test.beforeEach( async ( { admin, editor } ) => {
		await admin.createNewPost();
		await expect(
			editor.canvas.getByRole( 'textbox', { name: 'Add title' } )
		).toBeFocused();
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllPosts();
	} );

	test( 'should split and merge paragraph blocks using Enter and Backspace', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Use regular inserter to add paragraph block and text.
		await editor.insertBlock( { name: 'core/paragraph' } );
		await page.keyboard.type( 'FirstSecond' );

		// Move caret between 'First' and 'Second' and press Enter to split
		// paragraph blocks.
		await pageUtils.pressKeys( 'ArrowLeft', { times: 6 } );
		await page.keyboard.press( 'Enter' );

		// Assert that there are now two paragraph blocks with correct content.
		// Check the content.
		const content = await editor.getEditedPostContent();
		expect( content ).toBe(
			`<!-- wp:paragraph -->
<p>First</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>Second</p>
<!-- /wp:paragraph -->`
		);

		// Press Backspace to merge paragraph blocks.
		await page.keyboard.press( 'Backspace' );

		// Ensure that caret position is correctly placed at the between point.
		await page.keyboard.type( 'Between' );
		// Check the content.
		expect( content ).toBe(
			`<!-- wp:paragraph -->
<p>First</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>Second</p>
<!-- /wp:paragraph -->`
		);

		await pageUtils.pressKeys( 'Backspace', { times: 7 } ); // Delete "Between"

		// Edge case: Without ensuring that the editor still has focus when
		// restoring a bookmark, the caret may be inadvertently moved back to
		// an inline boundary after a split occurs.
		await page.keyboard.press( 'Home' );
		await page.keyboard.down( 'Shift' );
		await pageUtils.pressKeys( 'ArrowRight', { times: 5 } );
		await page.keyboard.up( 'Shift' );
		await pageUtils.pressKeys( 'primary+b' );
		// Collapse selection, still within inline boundary.
		await page.keyboard.press( 'ArrowRight' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'BeforeSecond:' );

		// Check the content.
		expect( content ).toBe(
			`<!-- wp:paragraph -->
<p>First</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>Second</p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should merge into inline boundary position', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Regression Test: Caret should reset to end of inline boundary when
		// backspacing to delete second paragraph.
		await editor.insertBlock( { name: 'core/paragraph' } );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( 'Foo' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.press( 'Backspace' );

		// Replace contents of first paragraph with "Bar".
		await pageUtils.pressKeys( 'Backspace', { times: 4 } );
		await page.keyboard.type( 'Bar' );

		const content = await editor.getEditedPostContent();
		expect( content ).toBe(
			`<!-- wp:paragraph -->
<p>Bar</p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should delete an empty first line', async ( { editor, page } ) => {
		// Regression Test: When a paragraph block has line break, and the first
		// line has no text, pressing backspace at the start of the second line
		// should remove the first.
		//
		// See: https://github.com/WordPress/gutenberg/issues/8388

		// First paragraph.
		await editor.insertBlock( { name: 'core/paragraph' } );
		await page.keyboard.type( 'First' );
		await page.keyboard.press( 'Enter' );

		// Second paragraph.
		await page.keyboard.down( 'Shift' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.up( 'Shift' );

		// Delete the soft line break.
		await page.keyboard.press( 'Backspace' );

		// Typing at this point should occur still within the second paragraph,
		// while before the regression fix it would have occurred in the first.
		await page.keyboard.type( 'Still Second' );

		// Check the content.

		const content = await editor.getEditedPostContent();
		expect( content ).toBe(
			`<!-- wp:paragraph -->
<p>First</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>Still Second</p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should not merge paragraphs if the selection is not collapsed', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Regression Test: When all of a paragraph is selected, pressing
		// backspace should delete the contents, not merge to previous.
		//
		// See: https://github.com/WordPress/gutenberg/issues/8268
		await editor.insertBlock( { name: 'core/paragraph' } );
		await page.keyboard.type( 'Foo' );
		await editor.insertBlock( { name: 'core/paragraph' } );
		await page.keyboard.type( 'Bar' );

		// Select text.
		await page.keyboard.down( 'Shift' );
		await pageUtils.pressKeys( 'ArrowLeft', { times: 3 } );
		await page.keyboard.up( 'Shift' );

		// Delete selection.
		await page.keyboard.press( 'Backspace' );
		// Check the content.
		const content = await editor.getEditedPostContent();
		expect( content ).toBe(
			`<!-- wp:paragraph -->
<p>Foo</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p></p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should gracefully handle if placing caret in empty container', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Regression Test: placeCaretAtHorizontalEdge previously did not
		// account for contentEditables which have no children.
		//
		// See: https://github.com/WordPress/gutenberg/issues/8676
		await editor.insertBlock( { name: 'core/paragraph' } );
		await page.keyboard.type( 'Foo' );

		// The regression appeared to only affect paragraphs created while
		// within an inline boundary.
		await page.keyboard.down( 'Shift' );
		await pageUtils.pressKeys( 'ArrowLeft', { times: 3 } );
		await page.keyboard.up( 'Shift' );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.press( 'ArrowRight' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.press( 'Enter' );

		await page.keyboard.press( 'Backspace' );

		// Check the content.
		const content = await editor.getEditedPostContent();
		expect( content ).toBe(
			`<!-- wp:paragraph -->
<p><strong>Foo</strong></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p></p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should forward delete from an empty paragraph', async ( {
		editor,
		page,
	} ) => {
		// Regression test: Bogus nodes in a RichText container can interfere
		// with isHorizontalEdge detection, preventing forward deletion.
		//
		// See: https://github.com/WordPress/gutenberg/issues/8731
		await editor.insertBlock( { name: 'core/paragraph' } );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'Second' );
		await page.keyboard.press( 'ArrowUp' );
		await page.keyboard.press( 'Delete' );

		// Check the content.
		const content = await editor.getEditedPostContent();
		expect( content ).toBe(
			`<!-- wp:paragraph -->
<p>Second</p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should forward delete an empty heading without transforming the next block', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/heading' } );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'My paragraph' );
		await page.keyboard.press( 'ArrowUp' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/heading', attributes: { content: '' } },
			{
				name: 'core/paragraph',
				attributes: { content: 'My paragraph' },
			},
		] );

		await page.keyboard.press( 'Delete' );
		// The caret lands at the start of the surviving paragraph.
		await page.keyboard.type( '‸' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '‸My paragraph' },
			},
		] );
	} );

	test( 'should forward delete an empty heading before an empty paragraph', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/heading' } );
		await editor.insertBlock( { name: 'core/paragraph' } );
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Heading' } )
			.click();

		await page.keyboard.press( 'Delete' );
		// Typing proves the surviving block: the empty heading is removed
		// and the caret sits in the empty default paragraph.
		await page.keyboard.type( '2' );

		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/paragraph', attributes: { content: '2' } },
			] );
	} );

	test( 'should forward delete an empty block before a block locked against removal', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/heading' } );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Locked', lock: { remove: true } },
		} );
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Heading' } )
			.click();

		await page.keyboard.press( 'Delete' );
		// The caret lands at the start of the locked paragraph.
		await page.keyboard.type( '‸' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '‸Locked', lock: { remove: true } },
			},
		] );
	} );

	test( 'should not merge a block locked against removal into the previous block', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'First' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Locked', lock: { remove: true } },
		} );
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Locked' } )
			.click();

		// Typing after each deletion attempt proves that both blocks are
		// still there and that the caret did not move.
		await pageUtils.pressKeys( 'primary+ArrowLeft' );
		await page.keyboard.press( 'Backspace' );
		await page.keyboard.type( '2' );

		// Move to the end of the first paragraph.
		await pageUtils.pressKeys( 'ArrowLeft', { times: 2 } );
		await page.keyboard.press( 'Delete' );
		await page.keyboard.type( '1' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'First1' } },
			{
				name: 'core/paragraph',
				attributes: { content: '2Locked', lock: { remove: true } },
			},
		] );
	} );

	test( 'should place the caret in the next block on forward delete from an empty paragraph', async ( {
		editor,
		page,
	} ) => {
		for ( const content of [ 'first', '', '', 'last' ] ) {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content },
			} );
		}

		await editor.canvas
			.getByRole( 'document', { name: 'Empty block' } )
			.first()
			.click();

		// Forward delete removes the empty block; the caret must move to
		// the start of the next block, not the end of the previous one,
		// so repeated presses keep deleting forward.
		await page.keyboard.press( 'Delete' );
		await page.keyboard.press( 'Delete' );
		await page.keyboard.type( '|' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'first' },
			},
			{
				name: 'core/paragraph',
				attributes: { content: '|last' },
			},
		] );
	} );

	test( 'should forward delete an empty paragraph without breaking apart the next block', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/paragraph' } );
		await editor.insertBlock( {
			name: 'core/list',
			innerBlocks: [
				{ name: 'core/list-item', attributes: { content: 'one' } },
				{ name: 'core/list-item', attributes: { content: 'two' } },
			],
		} );

		await editor.canvas
			.getByRole( 'document', { name: 'Empty block' } )
			.focus();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: '' } },
			{
				name: 'core/list',
				innerBlocks: [
					{
						name: 'core/list-item',
						attributes: { content: 'one' },
					},
					{
						name: 'core/list-item',
						attributes: { content: 'two' },
					},
				],
			},
		] );

		await page.keyboard.press( 'Delete' );
		await page.keyboard.type( '|' );

		// The empty paragraph is removed and the list is left intact, with
		// the caret at the start of its first item.
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/list',
				innerBlocks: [
					{
						name: 'core/list-item',
						attributes: { content: '|one' },
					},
					{
						name: 'core/list-item',
						attributes: { content: 'two' },
					},
				],
			},
		] );
	} );

	test( 'should not remove a table on forward delete at the end of a group', async ( {
		editor,
		page,
	} ) => {
		const blocks = [
			{
				name: 'core/group',
				innerBlocks: [
					{
						name: 'core/paragraph',
						attributes: { content: 'Group' },
					},
				],
			},
			{
				name: 'core/table',
				attributes: {
					body: [
						{
							cells: [
								{ content: 'Monday', tag: 'td' },
								{ content: '9-17', tag: 'td' },
							],
						},
					],
				},
			},
		];

		for ( const block of blocks ) {
			await editor.insertBlock( block );
		}

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.focus();
		await page.keyboard.press( 'End' );
		await page.keyboard.press( 'Delete' );

		// The table keeps its content in its rows, not in content
		// attributes, so it must not be treated as an empty block.
		await expect.poll( editor.getBlocks ).toMatchObject( blocks );
	} );

	test( 'should merge paragraphs in a group on forward delete when a block follows the group', async ( {
		editor,
		page,
	} ) => {
		const paragraphAfter = {
			name: 'core/paragraph',
			attributes: { content: 'after' },
		};
		const blocks = [
			{
				name: 'core/group',
				innerBlocks: [
					{
						name: 'core/paragraph',
						attributes: { content: 'one' },
					},
					{
						name: 'core/paragraph',
						attributes: { content: 'two' },
					},
				],
			},
			paragraphAfter,
		];

		for ( const block of blocks ) {
			await editor.insertBlock( block );
		}
		await expect.poll( editor.getBlocks ).toMatchObject( blocks );

		// Move the caret from the paragraph after the group to the end of "one".
		await page.keyboard.press( 'ArrowUp' );
		await page.keyboard.press( 'ArrowUp' );
		await page.keyboard.press( 'End' );
		await page.keyboard.press( 'Delete' );
		// Typing shows that the caret stays where the paragraphs were merged.
		await page.keyboard.type( '|' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/group',
				innerBlocks: [
					{
						name: 'core/paragraph',
						attributes: { content: 'one|two' },
					},
				],
			},
			paragraphAfter,
		] );
	} );

	test( 'should remove empty paragraph block on backspace', async ( {
		editor,
		page,
	} ) => {
		// Regression Test: In a sole empty paragraph, pressing backspace
		// should remove the block.
		//
		// See: https://github.com/WordPress/gutenberg/pull/8306
		await editor.insertBlock( { name: 'core/paragraph' } );
		await page.keyboard.press( 'Backspace' );

		// Check the content.
		const content = await editor.getEditedPostContent();
		expect( content ).toBe( `` );
	} );

	test( 'should remove at most one paragraph in forward direction', async ( {
		editor,
		page,
	} ) => {
		// Regression Test: A forward delete on empty RichText previously would
		// destroy two paragraphs on the dual-action of merge & remove.
		//
		// See: https://github.com/WordPress/gutenberg/pull/8735
		await editor.insertBlock( { name: 'core/paragraph' } );
		await page.keyboard.type( 'First' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'Second' );
		await page.keyboard.press( 'ArrowUp' );
		await page.keyboard.press( 'ArrowUp' );
		await page.keyboard.press( 'Delete' );

		// Check the content.
		const content = await editor.getEditedPostContent();
		expect( content ).toBe(
			`<!-- wp:paragraph -->
<p>First</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>Second</p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should ensure always a default block', async ( {
		editor,
		page,
	} ) => {
		// Feature: To avoid focus loss, removal of all blocks will result in a
		// default block insertion at the root. Pressing backspace in a new
		// paragraph should not effectively allow removal. This is counteracted
		// with pre-save content processing to save post consisting of only the
		// unmodified default block as an empty string.
		//
		// See: https://github.com/WordPress/gutenberg/issues/9626
		await editor.insertBlock( { name: 'core/paragraph' } );
		await page.keyboard.press( 'Backspace' );

		// There is a default block and post title:
		await expect(
			editor.canvas.locator( 'role=document[name=/Empty block/i]' )
		).toBeVisible();

		await expect(
			editor.canvas.locator( 'role=textbox[name="Add title"i]' )
		).toBeVisible();

		// But the effective saved content is still empty:
		expect( await editor.getEditedPostContent() ).toBe( '' );

		// And the selection is retained:
		await expect
			.poll( () =>
				editor.ownsSelection(
					editor.canvas.locator(
						'role=document[name=/Empty block/i]'
					)
				)
			)
			.toBe( true );
	} );

	test( 'should undo split in one go', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '12' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'Enter' );
		await pageUtils.pressKeys( 'primary+z' );

		// Check the content.
		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: '12',
				},
			},
		] );
	} );

	test( 'should not split with line break in front', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '1' );
		await page.keyboard.press( 'Enter' );
		await pageUtils.pressKeys( 'shift+Enter' );
		await page.keyboard.type( '2' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'Backspace' );

		// Check the content.
		const content = await editor.getEditedPostContent();
		expect( content ).toBe(
			`<!-- wp:paragraph -->
<p>1</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>2</p>
<!-- /wp:paragraph -->`
		);
	} );

	// Fix for https://github.com/WordPress/gutenberg/issues/65174.
	test( 'should handle unwrapping and merging blocks with empty contents', async ( {
		editor,
		page,
	} ) => {
		const emptyAlignedParagraph = {
			name: 'core/paragraph',
			attributes: {
				content: '',
				style: {
					typography: { textAlign: 'center' },
				},
				dropCap: false,
			},
			innerBlocks: [],
		};
		const emptyAlignedHeading = {
			name: 'core/heading',
			attributes: {
				content: '',
				level: 2,
				style: {
					typography: { textAlign: 'center' },
				},
			},
			innerBlocks: [],
		};
		const headingWithContent = {
			name: 'core/heading',
			attributes: { content: 'heading', level: 2 },
			innerBlocks: [],
		};
		const paragraphWithContent = {
			name: 'core/paragraph',
			attributes: { content: 'heading', dropCap: false },
			innerBlocks: [],
		};
		const placeholderBlock = { name: 'core/separator' };
		await editor.insertBlock( {
			name: 'core/group',
			innerBlocks: [
				emptyAlignedParagraph,
				emptyAlignedHeading,
				headingWithContent,
				placeholderBlock,
			],
		} );
		await editor.canvas
			.getByRole( 'document', { name: 'Empty block' } )
			.focus();

		// Remove the alignment.
		await page.keyboard.press( 'Backspace' );
		// Remove the empty paragraph block.
		await page.keyboard.press( 'Backspace' );
		await expect
			.poll( editor.getBlocks, 'Remove the default empty block' )
			.toEqual( [
				{
					name: 'core/group',
					attributes: { tagName: 'div' },
					innerBlocks: [
						emptyAlignedHeading,
						headingWithContent,
						expect.objectContaining( placeholderBlock ),
					],
				},
			] );

		// Convert the heading to a default block.
		await page.keyboard.press( 'Backspace' );
		await expect
			.poll(
				editor.getBlocks,
				'Convert the non-default empty block to a default block'
			)
			.toEqual( [
				{
					name: 'core/group',
					attributes: { tagName: 'div' },
					innerBlocks: [
						emptyAlignedParagraph,
						headingWithContent,
						expect.objectContaining( placeholderBlock ),
					],
				},
			] );
		// Remove the alignment.
		await page.keyboard.press( 'Backspace' );
		// Remove the empty default block.
		await page.keyboard.press( 'Backspace' );
		await expect.poll( editor.getBlocks ).toEqual( [
			{
				name: 'core/group',
				attributes: { tagName: 'div' },
				innerBlocks: [
					headingWithContent,
					expect.objectContaining( placeholderBlock ),
				],
			},
		] );

		// Convert a non-empty non-default block to a default block.
		await page.keyboard.press( 'Backspace' );
		await expect
			.poll( editor.getBlocks, 'Lift the non-empty non-default block' )
			.toEqual( [
				{
					name: 'core/group',
					attributes: { tagName: 'div' },
					innerBlocks: [
						paragraphWithContent,
						expect.objectContaining( placeholderBlock ),
					],
				},
			] );
	} );

	test.describe( 'test restore selection when merge produces more than one block', () => {
		const snap1 = [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'hi',
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					content: 'item 1',
				},
			},
			{
				name: 'core/list',
				innerBlocks: [
					{
						name: 'core/list-item',
						attributes: {
							content: 'item 2',
						},
					},
				],
			},
		];

		const snap2 = [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'hi-item 1',
				},
			},
			{
				name: 'core/list',
				innerBlocks: [
					{
						name: 'core/list-item',
						attributes: {
							content: 'item 2',
						},
					},
				],
			},
		];

		test( 'on forward delete', async ( { editor, page, pageUtils } ) => {
			await editor.insertBlock( { name: 'core/paragraph' } );
			await page.keyboard.type( 'hi' );
			await editor.insertBlock( { name: 'core/list' } );
			await page.keyboard.type( 'item 1' );
			await page.keyboard.press( 'Enter' );
			await page.keyboard.type( 'item 2' );
			await pageUtils.pressKeys( 'ArrowUp', { times: 2 } );
			await page.keyboard.press( 'Delete' );

			expect( await editor.getBlocks() ).toMatchObject( snap1 );

			await page.keyboard.press( 'Delete' );
			// Caret should be in the first block and at the proper position.
			await page.keyboard.type( '-' );

			// Check the content.
			expect( await editor.getBlocks() ).toMatchObject( snap2 );
		} );

		test( 'on backspace', async ( { editor, page, pageUtils } ) => {
			await editor.insertBlock( { name: 'core/paragraph' } );
			await page.keyboard.type( 'hi' );
			await editor.insertBlock( { name: 'core/list' } );
			await page.keyboard.type( 'item 1' );
			await page.keyboard.press( 'Enter' );
			await page.keyboard.type( 'item 2' );
			await page.keyboard.press( 'ArrowUp' );
			await pageUtils.pressKeys( 'ArrowLeft', { times: 6 } );
			await page.keyboard.press( 'Backspace' );

			expect( await editor.getBlocks() ).toMatchObject( snap1 );

			await page.keyboard.press( 'Backspace' );
			// Caret should be in the first block and at the proper position.
			await page.keyboard.type( '-' );

			// Check the content.
			expect( await editor.getBlocks() ).toMatchObject( snap2 );
		} );
	} );

	test( 'should not split the parent block when the parent block type is not allowed at the grandparent level', async ( {
		editor,
		page,
	} ) => {
		// Set up a Group with allowedBlocks restricted to only paragraphs,
		// containing an inner Group with 3 paragraphs.
		// When pressing Enter twice on "Second" (creating an empty paragraph,
		// then pressing Enter again), the inner Group should NOT be split
		// because core/group is not in the outer Group's allowedBlocks.
		await editor.insertBlock( {
			name: 'core/group',
			attributes: {
				allowedBlocks: [ 'core/paragraph' ],
				layout: { type: 'constrained' },
			},
			innerBlocks: [
				{
					name: 'core/group',
					attributes: {
						layout: { type: 'constrained' },
					},
					innerBlocks: [
						{
							name: 'core/paragraph',
							attributes: { content: 'First' },
						},
						{
							name: 'core/paragraph',
							attributes: { content: 'Second' },
						},
						{
							name: 'core/paragraph',
							attributes: { content: 'Third' },
						},
					],
				},
			],
		} );

		// Click at the end of the "Second" paragraph.
		const secondParagraph = editor.canvas
			.getByRole( 'document', {
				name: 'Block: Paragraph',
			} )
			.filter( { hasText: 'Second' } );
		await secondParagraph.click();
		await page.keyboard.press( 'End' );

		// First Enter: splits the paragraph, creating an empty one after "Second".
		await page.keyboard.press( 'Enter' );
		// Second Enter: on the now-empty paragraph, should NOT split the
		// inner Group because core/group is not in the outer Group's allowedBlocks.
		await page.keyboard.press( 'Enter' );

		// The outer Group should still contain exactly one inner Group.
		// The inner Group should have the original paragraphs plus the
		// empty ones created by the Enter presses.
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/group',
				innerBlocks: [
					{
						name: 'core/group',
						innerBlocks: [
							{
								name: 'core/paragraph',
								attributes: { content: 'First' },
							},
							{
								name: 'core/paragraph',
								attributes: { content: 'Second' },
							},
							{
								name: 'core/paragraph',
								attributes: { content: '' },
							},
							{
								name: 'core/paragraph',
								attributes: { content: '' },
							},
							{
								name: 'core/paragraph',
								attributes: { content: 'Third' },
							},
						],
					},
				],
			},
		] );
	} );

	// Do NOT alter unless re-testing iOS auto-capitalization.
	test.describe( 'with touch input', () => {
		// The canvas hosts editing only when the primary input is touch, as
		// on iOS.
		test.use( { hasTouch: true } );

		test( 'should split on beforeinput, moving focus after the key is handled', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( { name: 'core/paragraph' } );
			await page.keyboard.type( 'First' );

			// Record the order of the events involved in handling Enter. The iOS
			// keyboard reads the caret when the key has been handled: cancelling
			// Enter on keydown and moving focus to the new block in that same
			// handler leaves its auto-capitalization stale. Handled on
			// beforeinput, the next word is capitalized.
			await editor.canvas.locator( ':root' ).evaluate( () => {
				const events = [];
				window.__enterEvents = events;
				// Capture phase on the window: before every handler.
				window.addEventListener(
					'keydown',
					( event ) => {
						if ( event.key === 'Enter' ) {
							events.push( 'keydown' );
						}
					},
					true
				);
				window.addEventListener(
					'beforeinput',
					( event ) =>
						events.push( `beforeinput:${ event.inputType }` ),
					true
				);
				// Bubble phase on the window: after every handler that may
				// cancel the event.
				window.addEventListener( 'beforeinput', ( event ) => {
					window.__enterCancelled = event.defaultPrevented;
				} );
				document.addEventListener(
					'focusin',
					() => events.push( 'focusin' ),
					true
				);
			} );

			await page.keyboard.press( 'Enter' );

			const { events, cancelled } = await editor.canvas
				.locator( ':root' )
				.evaluate( () => ( {
					events: window.__enterEvents,
					cancelled: window.__enterCancelled,
				} ) );
			// Nothing happens on keydown: the beforeinput fires, is cancelled,
			// and focus only moves while it is being handled. Focus moves into
			// the new field, then to the editing host that engages once the
			// block has a sibling.
			expect( events ).toEqual( [
				'keydown',
				'beforeinput:insertParagraph',
				'focusin',
				'focusin',
			] );
			expect( cancelled ).toBe( true );

			// The caret is at the very start of the new field: not after the
			// padding character and not in the placeholder, which the keyboard
			// would read as a character before the caret.
			const caret = await editor.canvas
				.locator( ':root' )
				.evaluate( () => {
					const { anchorNode, anchorOffset } = window.getSelection();
					const element =
						anchorNode.nodeType === anchorNode.ELEMENT_NODE
							? anchorNode
							: anchorNode.parentElement;
					const field = element.closest(
						'.block-editor-rich-text__editable'
					);
					// A range only to read what precedes the caret; the selection
					// is left as Enter placed it.
					const beforeCaret = document.createRange();
					beforeCaret.setStart( field, 0 );
					beforeCaret.setEnd( anchorNode, anchorOffset );
					return {
						textBefore: beforeCaret.toString(),
						inPlaceholder: !! element.closest(
							'[data-rich-text-placeholder]'
						),
					};
				} );
			expect( caret ).toEqual( { textBefore: '', inPlaceholder: false } );

			await page.keyboard.type( '‸' );
			await expect.poll( editor.getBlocks ).toMatchObject( [
				{ name: 'core/paragraph', attributes: { content: 'First' } },
				{ name: 'core/paragraph', attributes: { content: '‸' } },
			] );
		} );
	} );
} );
