const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'Copy/cut/paste (@firefox, @webkit)', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'should copy and paste individual blocks with collapsed selection', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'Copy - collapsed selection' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '2' );
		await page.keyboard.press( 'ArrowUp' );
		await pageUtils.pressKeys( 'primary+c' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:paragraph -->
<p>Copy - collapsed selection</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>2</p>
<!-- /wp:paragraph -->`
		);

		await page.keyboard.press( 'ArrowDown' );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:paragraph -->
<p>Copy - collapsed selection</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>2Copy - collapsed selection‸</p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should cut and paste individual blocks with collapsed selection', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'Cut - collapsed selection' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '2' );
		await page.keyboard.press( 'ArrowUp' );
		// The editor learns of the caret move from an asynchronous selection
		// change, so only cut once it selects the first block.
		await expect
			.poll( () =>
				page.evaluate( () => {
					const { getBlockIndex, getSelectedBlockClientId } =
						window.wp.data.select( 'core/block-editor' );
					return getBlockIndex( getSelectedBlockClientId() );
				} )
			)
			.toBe( 0 );
		await pageUtils.pressKeys( 'primary+x' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:paragraph -->
<p>2</p>
<!-- /wp:paragraph -->`
		);

		await page.keyboard.press( 'ArrowDown' );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:paragraph -->
<p>2Cut - collapsed selection‸</p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should copy blocks when non textual elements are focused  (image, spacer)', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/spacer' } );
		// At this point the spacer wrapper should be focused.
		await pageUtils.pressKeys( 'primary+c' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:spacer -->
<div style="height:100px" aria-hidden="true" class="wp-block-spacer"></div>
<!-- /wp:spacer -->`
		);

		// The block appender is only visible when there's no selection.
		await page.evaluate( () => {
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock();
		} );
		await editor.insertBlock( { name: 'core/paragraph' } );
		await pageUtils.pressKeys( 'primary+v' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:spacer -->
<div style="height:100px" aria-hidden="true" class="wp-block-spacer"></div>
<!-- /wp:spacer -->

<!-- wp:spacer -->
<div style="height:100px" aria-hidden="true" class="wp-block-spacer"></div>
<!-- /wp:spacer -->`
		);
	} );

	test( 'should cut and paste individual non textual blocks', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/spacer' } );
		// At this point the spacer wrapper should be focused.
		await pageUtils.pressKeys( 'primary+x' );
		expect( await editor.getEditedPostContent() ).toBe( '' );

		// The block appender is only visible when there's no selection.
		await page.evaluate( () => {
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock();
		} );
		await editor.insertBlock( { name: 'core/paragraph' } );
		await pageUtils.pressKeys( 'primary+v' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:paragraph -->
<p></p>
<!-- /wp:paragraph -->

<!-- wp:spacer -->
<div style="height:100px" aria-hidden="true" class="wp-block-spacer"></div>
<!-- /wp:spacer -->`
		);
	} );

	test( 'should respect inline copy when text is selected', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();

		await page.keyboard.type( 'First block' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'Second block' );
		await page.keyboard.press( 'ArrowUp' );
		await pageUtils.pressKeys( 'shift+ArrowLeft' );
		await pageUtils.pressKeys( 'shift+ArrowLeft' );

		await pageUtils.pressKeys( 'primary+c' );
		await page.keyboard.press( 'ArrowRight' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:paragraph -->
<p>First block</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>Second block</p>
<!-- /wp:paragraph -->`
		);

		await page.keyboard.press( 'Enter' );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:paragraph -->
<p>First block</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>ck‸</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>Second block</p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should respect inline copy in places like input fields and textareas', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/shortcode' } );
		await page.keyboard.type( '[my-shortcode]' );
		await pageUtils.pressKeys( 'shift+ArrowLeft' );
		await pageUtils.pressKeys( 'shift+ArrowLeft' );

		await pageUtils.pressKeys( 'primary+c' );
		await page.keyboard.press( 'ArrowRight' );
		await page.keyboard.press( 'ArrowRight' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:shortcode -->
[my-shortcode]
<!-- /wp:shortcode -->`
		);

		await editor.insertBlock( { name: 'core/paragraph' } );
		await page.keyboard.type( 'Pasted: ' );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:shortcode -->
[my-shortcode]
<!-- /wp:shortcode -->

<!-- wp:paragraph -->
<p>Pasted: e]‸</p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should handle paste events once', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Add group block with paragraph.
		await editor.insertBlock( {
			name: 'core/buttons',
			innerBlocks: [
				{
					name: 'core/button',
					attributes: { text: 'Click' },
				},
			],
		} );
		// Cut group.
		await pageUtils.pressKeys( 'primary+x' );
		expect( await editor.getEditedPostContent() ).toBe( '' );

		await page.keyboard.press( 'Enter' );

		await page.evaluate( () => {
			window.e2eTestPasteOnce = [];
			let oldBlocks = window.wp.data
				.select( 'core/block-editor' )
				.getBlocks();
			window.wp.data.subscribe( () => {
				const blocks = window.wp.data
					.select( 'core/block-editor' )
					.getBlocks();
				if ( blocks !== oldBlocks ) {
					window.e2eTestPasteOnce.push(
						blocks.map( ( { clientId, name } ) => ( {
							clientId,
							name,
						} ) )
					);
				}
				oldBlocks = blocks;
			} );
		} );

		// Paste.
		await pageUtils.pressKeys( 'primary+v' );

		// Blocks should only be modified once, not twice with new clientIds on a single paste action.
		const blocksUpdated = await page.evaluate(
			() => window.e2eTestPasteOnce
		);

		expect( blocksUpdated ).toHaveLength( 1 );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:paragraph -->
<p></p>
<!-- /wp:paragraph -->

<!-- wp:buttons -->
<div class="wp-block-buttons"><!-- wp:button -->
<div class="wp-block-button"><a class="wp-block-button__link wp-element-button">Click</a></div>
<!-- /wp:button --></div>
<!-- /wp:buttons -->`
		);
	} );

	test( 'can copy group onto non textual element (image, spacer)', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Add group block with paragraph.
		await editor.insertBlock( {
			name: 'core/buttons',
			innerBlocks: [
				{
					name: 'core/button',
					attributes: { text: 'Click' },
				},
			],
		} );
		// Cut group.
		await pageUtils.pressKeys( 'primary+x' );
		expect( await editor.getEditedPostContent() ).toBe( '' );

		// Insert a non textual element (a spacer)
		await editor.insertBlock( { name: 'core/spacer' } );
		// Spacer is focused.
		await page.evaluate( () => {
			window.e2eTestPasteOnce = [];
			let oldBlocks = window.wp.data
				.select( 'core/block-editor' )
				.getBlocks();
			window.wp.data.subscribe( () => {
				const blocks = window.wp.data
					.select( 'core/block-editor' )
					.getBlocks();
				if ( blocks !== oldBlocks ) {
					window.e2eTestPasteOnce.push(
						blocks.map( ( { clientId, name } ) => ( {
							clientId,
							name,
						} ) )
					);
				}
				oldBlocks = blocks;
			} );
		} );

		await pageUtils.pressKeys( 'primary+v' );

		// Paste should be handled on non-textual elements and only handled once.
		const blocksUpdated = await page.evaluate(
			() => window.e2eTestPasteOnce
		);

		expect( blocksUpdated ).toHaveLength( 1 );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:paragraph -->
<p></p>
<!-- /wp:paragraph -->

<!-- wp:buttons -->
<div class="wp-block-buttons"><!-- wp:button -->
<div class="wp-block-button"><a class="wp-block-button__link wp-element-button">Click</a></div>
<!-- /wp:button --></div>
<!-- /wp:buttons -->`
		);
	} );

	test( 'should copy only partial selection of text blocks', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'A block' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'B block' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:paragraph -->
<p>A block</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>B block</p>
<!-- /wp:paragraph -->`
		);
		// Partial select from both blocks.
		await pageUtils.pressKeys( 'ArrowLeft', { times: 5 } );
		await pageUtils.pressKeys( 'shift+ArrowUp' );
		await pageUtils.pressKeys( 'primary+c' );
		// Collapse first: Home does nothing while the selection spans blocks.
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'Home' );
		// Sometimes the caret has not moved to the correct position before pressing Enter.
		// @see https://github.com/WordPress/gutenberg/issues/40303#issuecomment-1109434887
		await expect
			.poll( async () =>
				editor.canvas
					.locator( ':root' )
					.evaluate( () => window.getSelection().type )
			)
			.toBe( 'Caret' );
		// Create a new block at the top of the document to paste there.
		await page.keyboard.press( 'Enter' );
		await page.keyboard.press( 'ArrowUp' );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:paragraph -->
<p>block</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>B‸</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>A block</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>B block</p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should copy/paste partial selection with other blocks in-between', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'A block' );
		await editor.insertBlock( { name: 'core/spacer' } );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'B block' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:paragraph -->
<p>A block</p>
<!-- /wp:paragraph -->

<!-- wp:spacer -->
<div style="height:100px" aria-hidden="true" class="wp-block-spacer"></div>
<!-- /wp:spacer -->

<!-- wp:paragraph -->
<p>B block</p>
<!-- /wp:paragraph -->`
		);
		// Partial select from outer blocks.
		await pageUtils.pressKeys( 'ArrowLeft', { times: 5 } );
		await pageUtils.pressKeys( 'shift+ArrowUp' );
		await pageUtils.pressKeys( 'primary+c' );
		// Collapse first: Home does nothing while the selection spans blocks.
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'Home' );
		// Sometimes the caret has not moved to the correct position before pressing Enter.
		// @see https://github.com/WordPress/gutenberg/issues/40303#issuecomment-1109434887
		await expect
			.poll( async () =>
				editor.canvas
					.locator( ':root' )
					.evaluate( () => window.getSelection().type )
			)
			.toBe( 'Caret' );
		// Create a new block at the top of the document to paste there.
		await page.keyboard.press( 'Enter' );
		await page.keyboard.press( 'ArrowUp' );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:paragraph -->
<p>block</p>
<!-- /wp:paragraph -->

<!-- wp:spacer -->
<div style="height:100px" aria-hidden="true" class="wp-block-spacer"></div>
<!-- /wp:spacer -->

<!-- wp:paragraph -->
<p>B‸</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>A block</p>
<!-- /wp:paragraph -->

<!-- wp:spacer -->
<div style="height:100px" aria-hidden="true" class="wp-block-spacer"></div>
<!-- /wp:spacer -->

<!-- wp:paragraph -->
<p>B block</p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should cut partial selection of text blocks', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'A block' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'B block' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:paragraph -->
<p>A block</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>B block</p>
<!-- /wp:paragraph -->`
		);
		// Partial select from both blocks.
		await pageUtils.pressKeys( 'ArrowLeft', { times: 5 } );
		await pageUtils.pressKeys( 'shift+ArrowUp' );
		await pageUtils.pressKeys( 'primary+x' );
		await page.keyboard.press( 'Home' );
		// Sometimes the caret has not moved to the correct position before pressing Enter.
		// @see https://github.com/WordPress/gutenberg/issues/40303#issuecomment-1109434887
		await expect
			.poll( async () =>
				editor.canvas
					.locator( ':root' )
					.evaluate( () => window.getSelection().type )
			)
			.toBe( 'Caret' );
		// Create a new block at the top of the document to paste there.
		await page.keyboard.press( 'Enter' );
		await page.keyboard.press( 'ArrowUp' );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:paragraph -->
<p>block</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>B‸</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>A block</p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should cut/paste partial selection with other blocks in-between', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'A block' );
		await editor.insertBlock( { name: 'core/spacer' } );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'B block' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:paragraph -->
<p>A block</p>
<!-- /wp:paragraph -->

<!-- wp:spacer -->
<div style="height:100px" aria-hidden="true" class="wp-block-spacer"></div>
<!-- /wp:spacer -->

<!-- wp:paragraph -->
<p>B block</p>
<!-- /wp:paragraph -->`
		);
		// Partial select from outer blocks.
		await pageUtils.pressKeys( 'ArrowLeft', { times: 5 } );
		await pageUtils.pressKeys( 'shift+ArrowUp' );
		await pageUtils.pressKeys( 'primary+x' );
		await page.keyboard.press( 'Home' );
		// Sometimes the caret has not moved to the correct position before pressing Enter.
		// @see https://github.com/WordPress/gutenberg/issues/40303#issuecomment-1109434887
		await expect
			.poll( async () =>
				editor.canvas
					.locator( ':root' )
					.evaluate( () => window.getSelection().type )
			)
			.toBe( 'Caret' );
		// Create a new block at the top of the document to paste there.
		await page.keyboard.press( 'Enter' );
		await page.keyboard.press( 'ArrowUp' );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:paragraph -->
<p>block</p>
<!-- /wp:paragraph -->

<!-- wp:spacer -->
<div style="height:100px" aria-hidden="true" class="wp-block-spacer"></div>
<!-- /wp:spacer -->

<!-- wp:paragraph -->
<p>B‸</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>A block</p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should paste single line text over partial cross-block selection', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( 'A block' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'B block' );
		// Partial select from both blocks.
		await pageUtils.pressKeys( 'ArrowLeft', { times: 5 } );
		await pageUtils.pressKeys( 'shift+ArrowUp' );
		pageUtils.setClipboardData( { plainText: 'REPLACEMENT' } );
		await pageUtils.pressKeys( 'primary+v' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'A REPLACEMENT' },
			},
			{ name: 'core/paragraph', attributes: { content: 'block' } },
		] );
	} );

	test( 'should paste text copied in the editor over partial cross-block selection', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( 'A block' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'B copied' );
		// Copy part of a paragraph.
		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 6 } );
		await pageUtils.pressKeys( 'primary+c' );
		// Partial select from both blocks.
		await page.keyboard.press( 'ArrowLeft' );
		await pageUtils.pressKeys( 'shift+ArrowUp' );
		await pageUtils.pressKeys( 'primary+v' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'A copied' } },
			{ name: 'core/paragraph', attributes: { content: 'copied' } },
		] );
	} );

	test( 'should cut partial selection and merge like a normal `delete` - not forward', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/heading' } );
		await page.keyboard.type( 'Heading' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'Paragraph' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:heading -->
<h2 class="wp-block-heading">Heading</h2>
<!-- /wp:heading -->

<!-- wp:paragraph -->
<p>Paragraph</p>
<!-- /wp:paragraph -->`
		);
		// Partial select from outer blocks.
		await pageUtils.pressKeys( 'ArrowLeft', { times: 2 } );
		await pageUtils.pressKeys( 'shift+ArrowUp' );
		await pageUtils.pressKeys( 'primary+x' );
		await page.keyboard.press( 'Home' );
		// Sometimes the caret has not moved to the correct position before pressing Enter.
		// @see https://github.com/WordPress/gutenberg/issues/40303#issuecomment-1109434887
		await expect
			.poll( async () =>
				editor.canvas
					.locator( ':root' )
					.evaluate( () => window.getSelection().type )
			)
			.toBe( 'Caret' );
		// Create a new block at the top of the document to paste there.
		await page.keyboard.press( 'Enter' );
		await page.keyboard.press( 'ArrowUp' );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:heading -->
<h2 class="wp-block-heading">ading</h2>
<!-- /wp:heading -->

<!-- wp:paragraph -->
<p>Paragra‸</p>
<!-- /wp:paragraph -->

<!-- wp:heading -->
<h2 class="wp-block-heading">Heph</h2>
<!-- /wp:heading -->`
		);
	} );

	test( 'should paste plain text in plain text context when cross block selection is copied', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/heading' } );
		await page.keyboard.type( 'Heading' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'Paragraph' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:heading -->
<h2 class="wp-block-heading">Heading</h2>
<!-- /wp:heading -->

<!-- wp:paragraph -->
<p>Paragraph</p>
<!-- /wp:paragraph -->`
		);
		// Partial select from outer blocks.
		await pageUtils.pressKeys( 'ArrowLeft', { times: 2 } );
		await pageUtils.pressKeys( 'shift+ArrowUp' );
		await pageUtils.pressKeys( 'primary+c' );
		await pageUtils.pressKeys( 'primary+ArrowLeft' );
		// Sometimes the caret has not moved to the correct position before pressing Enter.
		// @see https://github.com/WordPress/gutenberg/issues/40303#issuecomment-1109434887
		await expect
			.poll( async () =>
				editor.canvas
					.locator( ':root' )
					.evaluate( () => window.getSelection().type )
			)
			.toBe( 'Caret' );
		// Create a new code block to paste there.
		await editor.insertBlock( { name: 'core/code' } );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:heading -->
<h2 class="wp-block-heading">Heading</h2>
<!-- /wp:heading -->

<!-- wp:paragraph -->
<p>Paragraph</p>
<!-- /wp:paragraph -->

<!-- wp:code -->
<pre class="wp-block-code"><code>ading

Paragra‸</code></pre>
<!-- /wp:code -->`
		);
	} );

	test( 'should paste single line in post title', async ( {
		page,
		pageUtils,
		editor,
	} ) => {
		// This test checks whether we are correctly handling single line
		// pasting in the post title. Previously we were accidentally falling
		// back to default browser behaviour, allowing the browser to insert
		// unfiltered HTML. When we swap out the post title in the post editor
		// with the proper block, this test can be removed.
		pageUtils.setClipboardData( {
			html: '<span style="border: 1px solid black">Hello World</span>',
		} );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );
		// Expect the span to be filtered out.
		expect(
			await editor.canvas
				.locator( ':root' )
				.evaluate( () => document.activeElement.innerHTML )
		).toBe( 'Hello World‸' );
	} );

	test( 'should paste single line in post title with existing content', async ( {
		page,
		pageUtils,
		editor,
	} ) => {
		await page.keyboard.type( 'ab' );
		await page.keyboard.press( 'ArrowLeft' );
		pageUtils.setClipboardData( {
			html: '<span style="border: 1px solid black">x</span>',
		} );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );
		expect(
			await editor.canvas
				.locator( ':root' )
				.evaluate( () => document.activeElement.innerHTML )
		).toBe( 'ax‸b' );
	} );

	test( 'should paste preformatted in list', async ( {
		page,
		pageUtils,
		editor,
	} ) => {
		pageUtils.setClipboardData( {
			html: '<pre>x</pre>',
			plainText: 'x',
		} );
		await editor.insertBlock( { name: 'core/list' } );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:list -->
<ul class="wp-block-list"><!-- wp:list-item -->
<li>x‸</li>
<!-- /wp:list-item --></ul>
<!-- /wp:list -->`
		);
	} );

	test( 'should paste list in list', async ( {
		page,
		pageUtils,
		editor,
	} ) => {
		pageUtils.setClipboardData( { html: '<ul><li>x</li><li>y</li></ul>' } );
		await editor.insertBlock( { name: 'core/list' } );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:list -->
<ul class="wp-block-list"><!-- wp:list-item -->
<li>x</li>
<!-- /wp:list-item -->

<!-- wp:list-item -->
<li>y‸</li>
<!-- /wp:list-item --></ul>
<!-- /wp:list -->`
		);
	} );

	test( 'should paste paragraphs in list', async ( {
		page,
		pageUtils,
		editor,
	} ) => {
		pageUtils.setClipboardData( { html: '<p>x</p><p>y</p>' } );
		await editor.insertBlock( { name: 'core/list' } );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:list -->
<ul class="wp-block-list"><!-- wp:list-item -->
<li>x</li>
<!-- /wp:list-item -->

<!-- wp:list-item -->
<li>y‸</li>
<!-- /wp:list-item --></ul>
<!-- /wp:list -->`
		);
	} );

	test( 'should paste list in an empty item of an existing list', async ( {
		page,
		pageUtils,
		editor,
	} ) => {
		pageUtils.setClipboardData( { html: '<ul><li>x</li><li>y</li></ul>' } );
		await editor.insertBlock( { name: 'core/list' } );
		await page.keyboard.type( 'a' );
		await page.keyboard.press( 'Enter' );
		await pageUtils.pressKeys( 'primary+v' );
		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/list',
				innerBlocks: [
					{ attributes: { content: 'a' } },
					{ attributes: { content: 'x' } },
					{ attributes: { content: 'y' } },
				],
			},
		] );
	} );

	test( 'should link selection', async ( { pageUtils, editor } ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'a' },
		} );
		await pageUtils.pressKeys( 'primary+a' );
		pageUtils.setClipboardData( {
			plainText: 'https://wordpress.org/gutenberg',
			html: '<a href="https://wordpress.org/gutenberg">https://wordpress.org/gutenberg</a>',
		} );
		await pageUtils.pressKeys( 'primary+v' );
		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: '<a href="https://wordpress.org/gutenberg">a</a>',
				},
			},
		] );
	} );

	test( 'should paste styles using keyboard shortcut (-firefox, -webkit)', async ( {
		pageUtils,
		editor,
		page,
		context,
	} ) => {
		// Grant clipboard access for copying and pasting styles between blocks.
		await context.grantPermissions( [
			'clipboard-read',
			'clipboard-write',
		] );

		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: {
				content: 'First Block',
				style: {
					color: {
						text: '#ff0000',
						background: '#00ff00',
					},
				},
			},
		} );

		await editor.clickBlockToolbarButton( 'Options' );
		await page
			.getByRole( 'menu', { name: 'Options' } )
			.getByRole( 'menuitem', {
				name: 'Copy Styles',
			} )
			.click();

		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: {
				content: 'Second Block',
			},
		} );

		await pageUtils.pressKeys( 'primaryAlt+v' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'First Block',
					style: {
						color: {
							text: '#ff0000',
							background: '#00ff00',
						},
					},
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					content: 'Second Block',
					style: {
						color: {
							text: '#ff0000',
							background: '#00ff00',
						},
					},
				},
			},
		] );
	} );

	test( 'should link selection on internal paste', async ( {
		pageUtils,
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'https://w.org' },
		} );
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+x' );
		await page.keyboard.type( 'a' );
		await pageUtils.pressKeys( 'shift+ArrowLeft' );
		await pageUtils.pressKeys( 'primary+v' );
		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: '<a href="https://w.org">a</a>',
				},
			},
		] );
	} );

	test( 'should paste link to formatted text', async ( {
		page,
		pageUtils,
		editor,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '<strong>test</strong>' },
		} );
		await page.keyboard.press( 'ArrowRight' );
		await page.keyboard.press( 'ArrowRight' );
		await pageUtils.pressKeys( 'shift+ArrowRight' );
		await pageUtils.pressKeys( 'shift+ArrowRight' );
		pageUtils.setClipboardData( {
			plainText: 'https://wordpress.org/gutenberg',
			html: 'https://wordpress.org/gutenberg',
		} );
		await pageUtils.pressKeys( 'primary+v' );
		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:paragraph -->
<p><strong>t<a href="https://wordpress.org/gutenberg">es</a>t</strong></p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should auto-link', async ( { page, pageUtils, editor } ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'a' },
		} );
		pageUtils.setClipboardData( {
			plainText: 'https://wordpress.org/gutenberg',
			html: 'https://wordpress.org/gutenberg',
		} );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );
		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content:
						'<a href="https://wordpress.org/gutenberg">https://wordpress.org/gutenberg</a>‸a',
				},
			},
		] );
	} );

	test( 'should embed on paste', async ( { pageUtils, editor } ) => {
		await editor.insertBlock( { name: 'core/paragraph' } );
		pageUtils.setClipboardData( {
			plainText: 'https://www.youtube.com/watch?v=FcTLMTyD2DU',
			html: 'https://www.youtube.com/watch?v=FcTLMTyD2DU',
		} );
		await pageUtils.pressKeys( 'primary+v' );
		expect( await editor.getBlocks() ).toMatchObject( [
			{ name: 'core/embed' },
		] );
	} );

	test( 'should undo embed on paste', async ( { pageUtils, editor } ) => {
		await editor.insertBlock( { name: 'core/paragraph' } );
		pageUtils.setClipboardData( {
			plainText: 'https://www.youtube.com/watch?v=FcTLMTyD2DU',
			html: 'https://www.youtube.com/watch?v=FcTLMTyD2DU',
		} );
		await pageUtils.pressKeys( 'primary+v' );
		expect( await editor.getBlocks() ).toMatchObject( [
			{ name: 'core/embed' },
		] );

		await pageUtils.pressKeys( 'primary+z' );
		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content:
						'<a href="https://www.youtube.com/watch?v=FcTLMTyD2DU">https://www.youtube.com/watch?v=FcTLMTyD2DU</a>',
				},
			},
		] );
	} );

	test( 'should not link selection for non http(s) protocol', async ( {
		page,
		pageUtils,
		editor,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: {
				content: 'a',
			},
		} );
		await pageUtils.pressKeys( 'primary+a' );
		pageUtils.setClipboardData( {
			plainText: 'movie: b',
			html: 'movie: b',
		} );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );
		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'movie: b‸',
				},
			},
		] );
	} );

	test( 'should inherit existing block type on paste', async ( {
		pageUtils,
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: {
				content: 'A',
			},
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: {
				content: 'b',
			},
		} );
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+c' );

		await page.keyboard.press( 'Backspace' );
		await page.keyboard.type( '[]' );
		await page.keyboard.press( 'ArrowLeft' );

		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: '[A',
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					content: 'b‸]',
				},
			},
		] );
	} );

	// See https://github.com/WordPress/gutenberg/pull/61900
	test( 'should inherit heading attributes on paste split', async ( {
		pageUtils,
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: {
				content: 'AB',
			},
		} );
		await page.keyboard.press( 'ArrowRight' );

		pageUtils.setClipboardData( {
			html: '<p>a</p><p>b</p>',
		} );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/heading',
				attributes: {
					content: 'Aa',
					level: 2,
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					content: 'b‸B',
				},
			},
		] );
	} );

	// See https://github.com/WordPress/gutenberg/issues/28149
	test( 'should not convert pasted date string into an ordered list', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/paragraph' } );
		pageUtils.setClipboardData( { plainText: '4. May 2026' } );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );
		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '4. May 2026‸' },
			},
		] );
	} );

	test( 'should paste block markup in plain text as blocks', async ( {
		editor,
		pageUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/paragraph' } );
		await expect(
			editor.canvas.getByRole( 'document', {
				name: 'Empty block; start writing or type forward slash to choose a block',
				exact: true,
			} )
		).toBeFocused();
		pageUtils.setClipboardData( {
			plainText:
				'<!-- wp:heading -->\n<h2 class="wp-block-heading">A</h2>\n<!-- /wp:heading -->\n\n<!-- wp:paragraph -->\n<p>B</p>\n<!-- /wp:paragraph -->',
		} );
		await pageUtils.pressKeys( 'primary+v' );
		expect( await editor.getBlocks() ).toEqual( [
			{
				name: 'core/heading',
				attributes: { content: 'A', level: 2 },
				innerBlocks: [],
			},
			{
				name: 'core/paragraph',
				attributes: { content: 'B', dropCap: false },
				innerBlocks: [],
			},
		] );
	} );

	// See https://github.com/WordPress/gutenberg/issues/70065
	test( 'should paste block markup in a Markdown code fence as code', async ( {
		editor,
		pageUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/paragraph' } );
		await expect(
			editor.canvas.getByRole( 'document', {
				name: 'Empty block; start writing or type forward slash to choose a block',
				exact: true,
			} )
		).toBeFocused();
		pageUtils.setClipboardData( {
			plainText:
				'## How to add a paragraph\n\n```\n<!-- wp:paragraph --><p>Hi</p><!-- /wp:paragraph -->\n```',
		} );
		await pageUtils.pressKeys( 'primary+v' );
		expect( await editor.getBlocks() ).toEqual( [
			{
				name: 'core/heading',
				attributes: { content: 'How to add a paragraph', level: 2 },
				innerBlocks: [],
			},
			{
				name: 'core/code',
				attributes: {
					content:
						'&lt;!-- wp:paragraph --&gt;&lt;p&gt;Hi&lt;/p&gt;&lt;!-- /wp:paragraph --&gt;',
				},
				innerBlocks: [],
			},
		] );
	} );

	// See https://github.com/WordPress/gutenberg/issues/60564
	for ( const { shortcode, block } of [
		{ shortcode: '[acf field="text"]' },
		{ shortcode: '[fn]A note[/fn]' },
		{ shortcode: '[fn]A <strong>bold</strong> note[/fn]' },
		{
			shortcode: '[box]<div class="x">Hi</div>[/box]',
			block: {
				name: 'core/shortcode',
				attributes: { text: '[box]\n<div class="x">Hi</div>\n[/box]' },
			},
		},
		{
			shortcode: '[gallery ids="1,2"]',
			block: {
				name: 'core/gallery',
				innerBlocks: [
					{ name: 'core/image', attributes: { id: 1 } },
					{ name: 'core/image', attributes: { id: 2 } },
				],
			},
		},
	] ) {
		// Only a shortcode that converts to a block, or whose HTML would be
		// stripped in the text, is pasted as a block.
		const pasted = block ?? {
			name: 'core/paragraph',
			attributes: { content: shortcode },
		};

		test( `should paste ${ shortcode } in the middle of text`, async ( {
			editor,
			page,
			pageUtils,
		} ) => {
			await editor.insertBlock( { name: 'core/paragraph' } );
			await page.keyboard.type( 'Before  after' );
			await pageUtils.pressKeys( 'ArrowLeft', { times: 6 } );
			expect( await editor.getBlocks() ).toMatchObject( [
				{
					name: 'core/paragraph',
					attributes: { content: 'Before  after' },
				},
			] );
			pageUtils.setClipboardData( { plainText: shortcode } );
			await pageUtils.pressKeys( 'primary+v' );
			expect( await editor.getBlocks() ).toMatchObject(
				block
					? [
							{
								name: 'core/paragraph',
								attributes: { content: 'Before ' },
							},
							block,
							{
								name: 'core/paragraph',
								attributes: { content: ' after' },
							},
						]
					: [
							{
								name: 'core/paragraph',
								attributes: {
									content: `Before ${ shortcode } after`,
								},
							},
						]
			);
		} );

		test( `should paste ${ shortcode } into an empty paragraph`, async ( {
			editor,
			page,
			pageUtils,
		} ) => {
			await editor.insertBlock( { name: 'core/paragraph' } );
			await page.keyboard.type( 'Text' );
			await page.keyboard.press( 'Enter' );
			expect( await editor.getBlocks() ).toMatchObject( [
				{ name: 'core/paragraph', attributes: { content: 'Text' } },
				{ name: 'core/paragraph', attributes: { content: '' } },
			] );
			pageUtils.setClipboardData( { plainText: shortcode } );
			await pageUtils.pressKeys( 'primary+v' );
			expect( await editor.getBlocks() ).toMatchObject( [
				{ name: 'core/paragraph', attributes: { content: 'Text' } },
				pasted,
			] );
		} );

		test( `should paste ${ shortcode } over the entire text of a paragraph`, async ( {
			editor,
			page,
			pageUtils,
		} ) => {
			await editor.insertBlock( { name: 'core/paragraph' } );
			await page.keyboard.type( 'Text' );
			await pageUtils.pressKeys( 'primary+a' );
			expect( await editor.getBlocks() ).toMatchObject( [
				{ name: 'core/paragraph', attributes: { content: 'Text' } },
			] );
			pageUtils.setClipboardData( { plainText: shortcode } );
			await pageUtils.pressKeys( 'primary+v' );
			expect( await editor.getBlocks() ).toMatchObject( [ pasted ] );
		} );
	}

	test( 'should replace the default block on paste when the content is unmodified', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: {
				content: 'AB',
			},
		} );
		await pageUtils.pressKeys( 'primary+c' );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { metadata: { name: 'Test' } },
		} );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/heading',
				attributes: {
					content: 'AB',
					level: 2,
				},
			},
			{
				name: 'core/heading',
				attributes: {
					content: 'AB‸',
					level: 2,
				},
			},
		] );
	} );

	test( 'should fall back to paragraph when target block is not allowed', async ( {
		pageUtils,
		editor,
	} ) => {
		await editor.insertBlock( {
			name: 'core/group',
			attributes: { allowedBlocks: [ 'core/paragraph' ] },
			innerBlocks: [ { name: 'core/paragraph' } ],
		} );
		await editor.canvas
			.getByRole( 'document', { name: 'Empty block' } )
			.click();
		pageUtils.setClipboardData( {
			plainText:
				'Lorem ipsum.\n\nhttps://www.youtube.com/watch?v=FcTLMTyD2DU\n\nDolor sit amet.',
			html: '<p>Lorem ipsum.</p><h2>Heading text.</h2><p>https://www.youtube.com/watch?v=FcTLMTyD2DU</p><p>Dolor sit amet.</p>',
		} );
		await pageUtils.pressKeys( 'primary+v' );
		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/group',
				innerBlocks: [
					{
						name: 'core/paragraph',
						attributes: { content: 'Lorem ipsum.' },
					},
					{
						name: 'core/paragraph',
						attributes: { content: 'Heading text.' },
					},
					{
						name: 'core/paragraph',
						attributes: {
							content:
								'<a href="https://www.youtube.com/watch?v=FcTLMTyD2DU">https://www.youtube.com/watch?v=FcTLMTyD2DU</a>',
						},
					},
					{
						name: 'core/paragraph',
						attributes: { content: 'Dolor sit amet.' },
					},
				],
			},
		] );
	} );

	test( 'should fall back to paragraph when replacing selected blocks', async ( {
		pageUtils,
		editor,
	} ) => {
		await editor.insertBlock( {
			name: 'core/group',
			attributes: { allowedBlocks: [ 'core/paragraph' ] },
			innerBlocks: [
				{ name: 'core/paragraph', attributes: { content: 'a' } },
				{ name: 'core/paragraph', attributes: { content: 'b' } },
			],
		} );
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'b' } )
			.click();
		await pageUtils.pressKeys( 'primary+a', { times: 2 } );
		pageUtils.setClipboardData( { html: '<h2>x</h2><p>y</p>' } );
		await pageUtils.pressKeys( 'primary+v' );
		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/group',
				innerBlocks: [
					{
						name: 'core/paragraph',
						attributes: { content: 'x' },
					},
					{
						name: 'core/paragraph',
						attributes: { content: 'y' },
					},
				],
			},
		] );
	} );

	test( 'should copy the block when its entire text is selected', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { content: 'A heading', level: 3 },
		} );
		await editor.insertBlock( { name: 'core/paragraph' } );

		await editor.canvas.getByText( 'A heading' ).click();
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+c' );

		// Pasting into an empty paragraph inserts the heading, proving
		// the clipboard holds the block, not bare text.
		await editor.canvas
			.getByRole( 'document', { name: 'Empty block' } )
			.click();
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/heading',
				attributes: { content: 'A heading', level: 3 },
			},
			{
				name: 'core/heading',
				attributes: { content: 'A heading‸', level: 3 },
			},
		] );

		// Pasting into existing text inserts the text inline instead of
		// splitting the paragraph.
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'existing ' },
		} );
		await editor.canvas.getByText( 'existing' ).click();
		await page.keyboard.press( 'ArrowDown' );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/heading' },
			{ name: 'core/heading' },
			{
				name: 'core/paragraph',
				attributes: { content: 'existing A heading‸' },
			},
		] );

		// Pasting over an entirely selected block replaces it, like
		// pasting into an empty block.
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/heading' },
			{ name: 'core/heading' },
			{
				name: 'core/heading',
				attributes: { content: 'A heading‸', level: 3 },
			},
		] );
	} );

	test( 'should not cut a removal-locked block', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Locked', lock: { remove: true } },
		} );
		await pageUtils.pressKeys( 'primary+x' );
		await expect( page.getByTestId( 'snackbar' ) ).toHaveText(
			'Block "Paragraph" wasn’t cut because it can’t be removed.'
		);

		// Pasting shows whether the block was written to the clipboard.
		await editor.insertBlock( { name: 'core/paragraph' } );
		await pageUtils.pressKeys( 'primary+v' );

		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ attributes: { content: 'Locked' } },
				{ attributes: { content: '' } },
			] );
	} );

	test( 'should cut text selected inside a removal-locked block', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Locked text', lock: { remove: true } },
		} );
		await editor.canvas.getByText( 'Locked text' ).click();
		await page.keyboard.press( 'End' );
		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 4 } );
		await pageUtils.pressKeys( 'primary+x' );

		await editor.insertBlock( { name: 'core/paragraph' } );
		await pageUtils.pressKeys( 'primary+v' );

		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ attributes: { content: 'Locked ' } },
				{ attributes: { content: 'text' } },
			] );
	} );

	test( 'should not cut a partial selection that includes a removal-locked block', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( 'A block' );
		await editor.insertBlock( {
			name: 'core/spacer',
			attributes: { lock: { remove: true } },
		} );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'B block' );
		// Partial select from outer blocks.
		await pageUtils.pressKeys( 'ArrowLeft', { times: 5 } );
		await pageUtils.pressKeys( 'shift+ArrowUp' );
		await expect
			.poll( () =>
				page.evaluate( () =>
					window.wp.data
						.select( 'core/block-editor' )
						.getSelectedBlockCount()
				)
			)
			.toBe( 3 );
		await pageUtils.pressKeys( 'primary+x' );
		await expect( page.getByTestId( 'snackbar' ) ).toHaveText(
			'The selected blocks weren’t cut because some can’t be removed.'
		);

		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/paragraph', attributes: { content: 'A block' } },
				{ name: 'core/spacer' },
				{ name: 'core/paragraph', attributes: { content: 'B block' } },
			] );
	} );

	test.describe( 'Bound text', () => {
		test.beforeAll( async ( { requestUtils } ) => {
			await requestUtils.activatePlugin(
				'gutenberg-test-block-bindings'
			);
		} );

		test.beforeEach( async ( { editor } ) => {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: {
					metadata: {
						bindings: {
							content: {
								source: 'core/post-meta',
								args: { key: 'text_custom_field' },
							},
						},
					},
				},
			} );
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: 'existing ' },
			} );
		} );

		test.afterAll( async ( { requestUtils } ) => {
			await requestUtils.deactivatePlugin(
				'gutenberg-test-block-bindings'
			);
		} );

		test( 'should copy the text when the entire bound text is selected', async ( {
			editor,
			page,
			pageUtils,
		} ) => {
			const boundParagraph = editor.canvas
				.getByRole( 'document', { name: 'Block: Paragraph' } )
				.first();
			await expect( boundParagraph ).toHaveText(
				'Value of the text custom field'
			);
			await editor.selectBlocks( boundParagraph );
			await boundParagraph.click();
			await pageUtils.pressKeys( 'primary+a' );
			await pageUtils.pressKeys( 'primary+c' );

			await editor.canvas.getByText( 'existing' ).click();
			await page.keyboard.press( 'ArrowDown' );
			await pageUtils.pressKeys( 'primary+v' );
			// Ensure the selection is correct.
			await page.keyboard.type( '‸' );

			await expect.poll( editor.getBlocks ).toMatchObject( [
				{
					name: 'core/paragraph',
					attributes: {
						metadata: {
							bindings: {
								content: { source: 'core/post-meta' },
							},
						},
					},
				},
				{
					name: 'core/paragraph',
					attributes: {
						content: 'existing Value of the text custom field‸',
					},
				},
			] );
		} );
	} );
} );

test.describe( 'Paste with disabled blocks (@firefox, @webkit)', () => {
	test.beforeEach( async ( { admin, requestUtils } ) => {
		await requestUtils.setPreferences( 'core', {
			hiddenBlockTypes: [ 'core/embed', 'core/math' ],
		} );
		await admin.createNewPost();
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.resetPreferences();
	} );

	// See https://github.com/WordPress/gutenberg/issues/27835
	test( 'should paste a URL among paragraphs as a link in a group', async ( {
		pageUtils,
		editor,
	} ) => {
		await editor.insertBlock( {
			name: 'core/group',
			innerBlocks: [ { name: 'core/paragraph' } ],
		} );
		await editor.canvas
			.getByRole( 'document', { name: 'Empty block' } )
			.click();
		pageUtils.setClipboardData( {
			plainText: 'a\n\nhttps://www.youtube.com/watch?v=FcTLMTyD2DU\n\nb',
		} );
		await pageUtils.pressKeys( 'primary+v' );
		await expect(
			editor.canvas.getByRole( 'document', {
				name: 'Block: Paragraph',
			} )
		).toHaveText( [
			'a',
			'https://www.youtube.com/watch?v=FcTLMTyD2DU',
			'b',
		] );
	} );

	test( 'should paste a formula as text', async ( { pageUtils, editor } ) => {
		await editor.insertBlock( { name: 'core/paragraph' } );
		pageUtils.setClipboardData( { plainText: '$$x^2 + y$$' } );
		await pageUtils.pressKeys( 'primary+v' );
		await expect(
			editor.canvas.getByRole( 'document', {
				name: 'Block: Paragraph',
			} )
		).toHaveText( '$$x^2 + y$$' );
	} );
} );
