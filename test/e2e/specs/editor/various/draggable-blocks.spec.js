const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.use( {
	// Make the viewport large enough so that a scrollbar isn't displayed.
	// Otherwise, the page scrolling can interfere with the test runner's
	// ability to drop a block in the right location.
	viewport: {
		width: 960,
		height: 1024,
	},
} );

async function dragTo( page, x, y ) {
	// Playwright requires two moves before all browsers dispatch `dragover`.
	// See: https://playwright.dev/docs/input#dragging-manually
	for ( let i = 0; i < 2; i += 1 ) {
		await page.mouse.move( x, y );
	}
}

test.describe( 'Draggable block (@firefox, @webkit)', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'retains grouping drops for ordinary contiguous drags (@firefox, @webkit)', async ( {
		editor,
		page,
	} ) => {
		await editor.setContent(
			[ 'First', 'Gap', 'Target' ]
				.map(
					( content ) =>
						`<!-- wp:paragraph --><p>${ content }</p><!-- /wp:paragraph -->`
				)
				.join( '\n' )
		);
		await editor.canvas.getByText( 'First', { exact: true } ).click();
		await editor.showBlockToolbar();
		const drag = page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Drag', exact: true } );
		const target = await editor.canvas
			.getByText( 'Target', { exact: true } )
			.boundingBox();
		await drag.hover();
		await page.mouse.down();
		await page.mouse.move(
			target.x + target.width - 2,
			target.y + target.height / 2,
			{ steps: 10 }
		);
		await dragTo(
			page,
			target.x + target.width - 2,
			target.y + target.height / 2
		);
		await expect(
			page
				.locator(
					'.block-editor-block-list__insertion-point.is-horizontal'
				)
				.getByTestId( 'block-list-insertion-point-indicator' )
		).toBeVisible();
		await page.mouse.up();
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'Gap' } },
			{
				name: 'core/group',
				attributes: { layout: { type: 'flex' } },
				innerBlocks: [
					{ attributes: { content: 'Target' } },
					{ attributes: { content: 'First' } },
				],
			},
		] );
	} );

	for ( const source of [ 'Alpha', 'Charlie' ] ) {
		test( `drags non-contiguous blocks from selected ${ source } in the canvas into a contiguous selection (@firefox, @webkit)`, async ( {
			editor,
			page,
		} ) => {
			await editor.setContent(
				[ 'Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo' ]
					.map(
						( content ) =>
							`<!-- wp:paragraph --><p>${ content }</p><!-- /wp:paragraph -->`
					)
					.join( '\n' )
			);
			const before = await editor.getBlocks( { full: true } );
			await editor.canvas.getByText( 'Alpha', { exact: true } ).click();
			await editor.canvas
				.getByText( 'Charlie', { exact: true } )
				.click( { modifiers: [ 'ControlOrMeta' ] } );
			const toolbar = page.getByRole( 'toolbar', {
				name: 'Block tools',
			} );
			await expect(
				toolbar.getByRole( 'button', { name: 'Drag', exact: true } )
			).toBeVisible();
			await expect(
				toolbar.getByRole( 'button', { name: /Move (up|down)/ } )
			).toHaveCount( 0 );
			const sourceBox = await editor.canvas
				.getByText( source, { exact: true } )
				.boundingBox();
			const targetBox = await editor.canvas
				.getByText( 'Delta', { exact: true } )
				.boundingBox();
			await page.mouse.move(
				sourceBox.x + sourceBox.width - 20,
				sourceBox.y + sourceBox.height / 2
			);
			await page.mouse.down();
			await page.mouse.move(
				targetBox.x + 40,
				targetBox.y + targetBox.height - 2,
				{ steps: 10 }
			);
			await dragTo(
				page,
				targetBox.x + 40,
				targetBox.y + targetBox.height - 2
			);
			const indicator = page.getByTestId(
				'block-list-insertion-point-indicator'
			);
			await expect( indicator ).toBeVisible();
			await expect
				.poll(
					async () =>
						( await indicator.boundingBox() )?.y ?? -Infinity
				)
				.toBeGreaterThan( targetBox.y );
			await page.mouse.up();
			await expect
				.poll( async () =>
					( await editor.getBlocks( { full: true } ) ).map(
						( block ) => block.clientId
					)
				)
				.toEqual( [
					before[ 1 ].clientId,
					before[ 3 ].clientId,
					before[ 0 ].clientId,
					before[ 2 ].clientId,
					before[ 4 ].clientId,
				] );
			await expect
				.poll( () =>
					page.evaluate( () =>
						window.wp.data
							.select( 'core/block-editor' )
							.getSelectedBlockClientIds()
					)
				)
				.toEqual( [ before[ 0 ].clientId, before[ 2 ].clientId ] );
			await expect
				.poll( () =>
					page.evaluate( () =>
						window.wp.data
							.select( 'core/block-editor' )
							.isDraggingBlocks()
					)
				)
				.toBe( false );
		} );
	}

	test( 'restores all dragged blocks to their original parents and positions in one undo step (@firefox, @webkit)', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		for ( const [ index, contents ] of [
			[ 'Alpha', 'Bravo' ],
			[ 'Charlie', 'Delta' ],
		].entries() ) {
			await editor.insertBlock( {
				name: 'core/group',
				attributes: { metadata: { name: `Container ${ index + 1 }` } },
				innerBlocks: contents.map( ( content ) => ( {
					name: 'core/paragraph',
					attributes: { content, metadata: { name: content } },
				} ) ),
			} );
		}
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Landing' },
		} );
		const before = await editor.getBlocks( { full: true } );
		const selectedIds = [
			before[ 0 ].innerBlocks[ 0 ].clientId,
			before[ 1 ].innerBlocks[ 0 ].clientId,
		];
		// Select in List View because Firefox can focus the parent Group
		// on the first canvas click into an inner paragraph.
		await pageUtils.pressKeys( 'access+o' );
		const tree = page.getByRole( 'treegrid', {
			name: 'Block navigation structure',
		} );
		for ( const name of [ 'Container 1', 'Container 2' ] ) {
			await tree
				.getByRole( 'link', { name, exact: true } )
				.press( 'ArrowRight' );
		}
		await tree.getByRole( 'link', { name: 'Alpha', exact: true } ).click();
		await tree
			.getByRole( 'link', { name: 'Charlie', exact: true } )
			.press( 'Space' );
		await page
			.getByRole( 'region', { name: 'Document Overview' } )
			.getByRole( 'button', { name: 'Close', exact: true } )
			.click();
		await expect( tree ).toBeHidden();
		await expect
			.poll( () =>
				page.evaluate( () =>
					window.wp.data
						.select( 'core/block-editor' )
						.getSelectedBlockClientIds()
				)
			)
			.toEqual( selectedIds );
		const sourceBox = await editor.canvas
			.getByText( 'Charlie', { exact: true } )
			.boundingBox();
		const targetBox = await editor.canvas
			.getByText( 'Landing', { exact: true } )
			.boundingBox();
		await page.mouse.move(
			sourceBox.x + sourceBox.width - 20,
			sourceBox.y + sourceBox.height / 2
		);
		await page.mouse.down();
		await page.mouse.move(
			targetBox.x + 40,
			targetBox.y + targetBox.height - 2,
			{ steps: 10 }
		);
		await dragTo(
			page,
			targetBox.x + 40,
			targetBox.y + targetBox.height - 2
		);
		const indicator = page.getByTestId(
			'block-list-insertion-point-indicator'
		);
		await expect( indicator ).toBeVisible();
		await expect
			.poll(
				async () => ( await indicator.boundingBox() )?.y ?? -Infinity
			)
			.toBeGreaterThan( targetBox.y );
		await page.mouse.up();
		const expectedIds = [
			before[ 0 ].clientId,
			before[ 1 ].clientId,
			before[ 2 ].clientId,
			...selectedIds,
		];
		await expect
			.poll( async () =>
				( await editor.getBlocks( { full: true } ) ).map(
					( block ) => block.clientId
				)
			)
			.toEqual( expectedIds );
		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ innerBlocks: [ { attributes: { content: 'Bravo' } } ] },
				{ innerBlocks: [ { attributes: { content: 'Delta' } } ] },
				{ attributes: { content: 'Landing' } },
				{ attributes: { content: 'Alpha' } },
				{ attributes: { content: 'Charlie' } },
			] );
		await page.getByRole( 'button', { name: 'Undo', exact: true } ).click();
		await expect
			.poll( () => editor.getBlocks( { full: true } ) )
			.toEqual( before );
		await page.getByRole( 'button', { name: 'Redo', exact: true } ).click();
		await expect
			.poll( async () =>
				( await editor.getBlocks( { full: true } ) ).map(
					( block ) => block.clientId
				)
			)
			.toEqual( expectedIds );
		await expect
			.poll( () =>
				page.evaluate( () =>
					window.wp.data
						.select( 'core/block-editor' )
						.getSelectedBlockClientIds()
				)
			)
			.toEqual( selectedIds );
	} );

	test( 'can drag and drop to the top of a vertical block list', async ( {
		editor,
		page,
	} ) => {
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '1' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '2' );

		// Confirm correct setup.
		await expect.poll( editor.getEditedPostContent )
			.toBe( `<!-- wp:paragraph -->
<p>1</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>2</p>
<!-- /wp:paragraph -->` );

		await editor.canvas
			.locator( 'role=document[name="Block: Paragraph"i] >> text=2' )
			.focus();
		await editor.showBlockToolbar();

		const dragHandle = page.locator(
			'role=toolbar[name="Block tools"i] >> role=button[name="Drag"i][include-hidden]'
		);
		// Hover to the center of the drag handle.
		await dragHandle.hover();
		// Start dragging.
		await page.mouse.down();
		// Move over the handle first, as a hand does: a browser may start no
		// drag when the first move lands in the editor iframe.
		await dragHandle.hover( { position: { x: 1, y: 1 } } );

		// Move to and hover on the upper half of the paragraph block to trigger the indicator.
		const firstParagraph = editor.canvas.locator(
			'role=document[name="Block: Paragraph"i] >> text=1'
		);
		const firstParagraphBound = await firstParagraph.boundingBox();
		await dragTo( page, firstParagraphBound.x, firstParagraphBound.y );

		await expect(
			page.locator( 'data-testid=block-draggable-chip >> visible=true' )
		).toBeVisible();

		const indicator = page.locator(
			'data-testid=block-list-insertion-point-indicator'
		);
		await expect( indicator ).toBeVisible();
		// Expect the indicator to be above the first paragraph. The
		// indicator is remounted every time the drop target changes, so a
		// measurement can land on a detached element and come back empty.
		await expect
			.poll( () =>
				indicator.boundingBox().then( ( box ) => box?.y ?? Infinity )
			)
			.toBeLessThan( firstParagraphBound.y );

		// Drop the paragraph block.
		await page.mouse.up();

		await expect.poll( editor.getEditedPostContent )
			.toBe( `<!-- wp:paragraph -->
<p>2</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>1</p>
<!-- /wp:paragraph -->` );
	} );

	test( 'can drag and drop to the bottom of a vertical block list', async ( {
		editor,
		page,
	} ) => {
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '1' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '2' );

		// Confirm correct setup.
		await expect.poll( editor.getEditedPostContent )
			.toBe( `<!-- wp:paragraph -->
<p>1</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>2</p>
<!-- /wp:paragraph -->` );

		// Select the first paragraph by clicking it. Focusing it
		// programmatically does not move focus while the second, editable
		// root paragraph is selected and its wrapper holds focus (a nested
		// editable element cannot take focus from an editing host ancestor).
		await editor.canvas
			.locator( 'role=document[name="Block: Paragraph"i] >> text=1' )
			.click();
		await editor.showBlockToolbar();

		const dragHandle = page.locator(
			'role=toolbar[name="Block tools"i] >> role=button[name="Drag"i][include-hidden]'
		);
		// Hover to the center of the drag handle.
		await dragHandle.hover();
		// Start dragging.
		await page.mouse.down();
		// Move over the handle first, as a hand does: a browser may start no
		// drag when the first move lands in the editor iframe.
		await dragHandle.hover( { position: { x: 1, y: 1 } } );

		// Move to and hover on the bottom half of the paragraph block to trigger the indicator.
		const secondParagraph = editor.canvas.locator(
			'role=document[name="Block: Paragraph"i] >> text=2'
		);
		const secondParagraphBound = await secondParagraph.boundingBox();
		await dragTo(
			page,
			secondParagraphBound.x + 32,
			secondParagraphBound.y + secondParagraphBound.height * 0.75
		);

		await expect(
			page.locator( 'data-testid=block-draggable-chip >> visible=true' )
		).toBeVisible();

		const indicator = page.locator(
			'data-testid=block-list-insertion-point-indicator'
		);
		await expect( indicator ).toBeVisible();
		// Expect the indicator to be below the second paragraph.
		await expect
			.poll( () =>
				indicator
					.boundingBox()
					.then( ( box ) => ( box ? box.y + box.height : -Infinity ) )
			)
			.toBeGreaterThan(
				secondParagraphBound.y + secondParagraphBound.height
			);

		// Drop the paragraph block.
		await page.mouse.up();

		await expect.poll( editor.getEditedPostContent )
			.toBe( `<!-- wp:paragraph -->
<p>2</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>1</p>
<!-- /wp:paragraph -->` );
	} );

	// Firefox puts the drop indicator in the wrong spot in a row.
	test( 'can drag and drop to the start of a horizontal block list (-firefox)', async ( {
		editor,
		page,
	} ) => {
		// Insert a row.
		await editor.insertBlock( {
			name: 'core/group',
			attributes: {
				layout: { type: 'flex', flexWrap: 'nowrap' },
			},
			innerBlocks: [
				{
					name: 'core/paragraph',
					attributes: {
						content: '1',
					},
				},
				{
					name: 'core/paragraph',
					attributes: {
						content: '2',
					},
				},
			],
		} );

		await editor.canvas
			.locator( 'role=document[name="Block: Paragraph"i] >> text=2' )
			.focus();
		await editor.showBlockToolbar();

		const dragHandle = page.locator(
			'role=toolbar[name="Block tools"i] >> role=button[name="Drag"i][include-hidden]'
		);
		// Hover to the center of the drag handle.
		await dragHandle.hover();
		// Start dragging.
		await page.mouse.down();
		// Move over the handle first, as a hand does: a browser may start no
		// drag when the first move lands in the editor iframe.
		await dragHandle.hover( { position: { x: 1, y: 1 } } );

		// Move to and hover on the left half of the paragraph block to trigger the indicator.
		const firstParagraph = editor.canvas.locator(
			'role=document[name="Block: Paragraph"i] >> text=1'
		);
		const firstParagraphBound = await firstParagraph.boundingBox();
		await dragTo(
			page,
			firstParagraphBound.x + firstParagraphBound.width * 0.25,
			firstParagraphBound.y
		);

		await expect(
			page.locator( 'data-testid=block-draggable-chip >> visible=true' )
		).toBeVisible();

		const indicator = page.locator(
			'data-testid=block-list-insertion-point-indicator'
		);
		await expect( indicator ).toBeVisible();
		// Expect the indicator to be to the left of the first paragraph.
		await expect
			.poll( () =>
				indicator.boundingBox().then( ( box ) => box?.x ?? Infinity )
			)
			.toBeLessThan( firstParagraphBound.x );

		// Drop the paragraph block.
		await page.mouse.up();

		await expect.poll( editor.getEditedPostContent )
			.toBe( `<!-- wp:group {"layout":{"type":"flex","flexWrap":"nowrap"}} -->
<div class="wp-block-group"><!-- wp:paragraph -->
<p>2</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>1</p>
<!-- /wp:paragraph --></div>
<!-- /wp:group -->` );
	} );

	// Firefox puts the drop indicator in the wrong spot in a row.
	test( 'can drag and drop to the end of a horizontal block list (-firefox)', async ( {
		editor,
		page,
	} ) => {
		// Insert a row.
		await editor.insertBlock( {
			name: 'core/group',
			attributes: {
				layout: { type: 'flex', flexWrap: 'nowrap' },
			},
			innerBlocks: [
				{
					name: 'core/paragraph',
					attributes: {
						content: '1',
					},
				},
				{
					name: 'core/paragraph',
					attributes: {
						content: '2',
					},
				},
			],
		} );

		await editor.canvas
			.locator( 'role=document[name="Block: Paragraph"i] >> text=1' )
			.focus();
		await editor.showBlockToolbar();

		const dragHandle = page.locator(
			'role=toolbar[name="Block tools"i] >> role=button[name="Drag"i][include-hidden]'
		);
		// Hover to the center of the drag handle.
		await dragHandle.hover();
		// Start dragging.
		await page.mouse.down();
		// Move over the handle first, as a hand does: a browser may start no
		// drag when the first move lands in the editor iframe.
		await dragHandle.hover( { position: { x: 1, y: 1 } } );

		// Move to and hover on the right half of the paragraph block to trigger the indicator.
		const secondParagraph = editor.canvas.locator(
			'role=document[name="Block: Paragraph"i] >> text=2'
		);
		const secondParagraphBound = await secondParagraph.boundingBox();
		await dragTo(
			page,
			secondParagraphBound.x + secondParagraphBound.width * 0.75,
			secondParagraphBound.y
		);

		await expect(
			page.locator( 'data-testid=block-draggable-chip >> visible=true' )
		).toBeVisible();

		const indicator = page.locator(
			'data-testid=block-list-insertion-point-indicator'
		);
		await expect( indicator ).toBeVisible();
		// Expect the indicator to be to the right of the second paragraph.
		await expect
			.poll( () =>
				indicator
					.boundingBox()
					.then( ( box ) => ( box ? box.x + box.width : -Infinity ) )
			)
			.toBeGreaterThan(
				secondParagraphBound.x + secondParagraphBound.width
			);

		// Drop the paragraph block.
		await page.mouse.up();

		await expect.poll( editor.getEditedPostContent )
			.toBe( `<!-- wp:group {"layout":{"type":"flex","flexWrap":"nowrap"}} -->
<div class="wp-block-group"><!-- wp:paragraph -->
<p>2</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>1</p>
<!-- /wp:paragraph --></div>
<!-- /wp:group -->` );
	} );

	test( 'can drag and drop to an empty parent block like Group or Columns (-firefox, -webkit)', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		// Insert a row.
		await editor.insertBlock( {
			name: 'core/group',
			attributes: {
				layout: { type: 'flex', flexWrap: 'nowrap' },
			},
		} );
		await editor.insertBlock( {
			name: 'core/columns',
			innerBlocks: [
				{
					name: 'core/column',
					innerBlocks: [
						{
							name: 'core/paragraph',
							attributes: { content: '1' },
						},
					],
				},
				{ name: 'core/column' },
				{
					name: 'core/column',
					innerBlocks: [
						{
							name: 'core/paragraph',
							attributes: { content: '3' },
						},
					],
				},
			],
		} );

		// Deselect the block to hide the block toolbar.
		await page.evaluate( () =>
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock()
		);

		const testImageName = '10x10_e2e_test_image_z9T8jK.png';
		const testImagePath = `./assets/${ testImageName }`;

		// The drop indicator uses the admin color scheme's accent color.
		const getThemeColor = ( locator ) =>
			locator.evaluate( ( element ) => {
				const probe = element.ownerDocument.createElement( 'div' );
				probe.style.backgroundColor = 'var(--wp-admin-theme-color)';
				element.parentElement.append( probe );
				const { backgroundColor } =
					element.ownerDocument.defaultView.getComputedStyle( probe );
				probe.remove();
				return backgroundColor;
			} );

		{
			const { dragOver, drop } =
				await pageUtils.dragFiles( testImagePath );

			const rowBlock = editor.canvas.getByRole( 'document', {
				name: 'Block: Row',
			} );
			const rowAppender = rowBlock.getByRole( 'button', {
				name: 'Add block',
			} );

			const accent = await getThemeColor( rowAppender );
			expect( accent ).not.toBe( 'rgba(0, 0, 0, 0)' );

			await dragOver( rowAppender );
			// Expect to show the drop indicator blue background.
			// This is technically an implementation detail but easier to test in this case.
			await expect(
				rowAppender,
				'Dragging over the button block appender should show the blue background'
			).toHaveCSS( 'background-color', accent );

			const { width: rowWidth } = await rowBlock.boundingBox();
			await dragOver( rowBlock, { position: { x: rowWidth - 10 } } );
			// Expect to show the drop indicator blue background.
			// This is technically an implementation detail but easier to test in this case.
			await expect(
				rowAppender,
				'Dragging over the empty group block but outside the appender should still show the blue background'
			).toHaveCSS( 'background-color', accent );

			await drop();
			await expect( rowAppender ).toBeHidden();
			await expect.poll( editor.getBlocks ).toMatchObject( [
				{
					name: 'core/group',
					innerBlocks: [ { name: 'core/image' } ],
				},
				{ name: 'core/columns' },
			] );
		}

		{
			const { dragOver, drop } =
				await pageUtils.dragFiles( testImagePath );

			const columnAppender = editor.canvas
				.getByRole( 'document', {
					name: 'Block: Column',
				} )
				.getByRole( 'button', {
					name: 'Add block',
					includeHidden: true,
				} );

			const accent = await getThemeColor( columnAppender );
			expect( accent ).not.toBe( 'rgba(0, 0, 0, 0)' );

			await dragOver( columnAppender );
			// Expect to show the drop indicator blue background.
			// This is technically an implementation detail but easier to test in this case.
			await expect( columnAppender ).toHaveCSS(
				'background-color',
				accent
			);

			await drop();
			await expect( columnAppender ).toBeHidden();
			await expect.poll( editor.getBlocks ).toMatchObject( [
				{ name: 'core/group' },
				{
					name: 'core/columns',
					innerBlocks: [
						{ name: 'core/column' },
						{
							name: 'core/column',
							innerBlocks: [ { name: 'core/image' } ],
						},
						{ name: 'core/column' },
					],
				},
			] );
		}
	} );

	test( 'renders the drag chip inside the wp compat overlay slot', async ( {
		editor,
		page,
	} ) => {
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '1' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '2' );

		await editor.canvas
			.locator( 'role=document[name="Block: Paragraph"i] >> text=2' )
			.focus();
		await editor.showBlockToolbar();

		const dragHandle = page.locator(
			'role=toolbar[name="Block tools"i] >> role=button[name="Drag"i][include-hidden]'
		);
		await dragHandle.hover();
		await page.mouse.down();
		// Move over the handle first, as a hand does: a browser may start no
		// drag when the first move lands in the editor iframe.
		await dragHandle.hover( { position: { x: 1, y: 1 } } );

		const firstParagraph = editor.canvas.locator(
			'role=document[name="Block: Paragraph"i] >> text=1'
		);
		const firstParagraphBound = await firstParagraph.boundingBox();
		await dragTo( page, firstParagraphBound.x, firstParagraphBound.y );

		const chip = page.locator(
			'data-testid=block-draggable-chip >> visible=true'
		);
		await expect( chip ).toBeVisible();

		// Living in the compat overlay slot is what keeps the chip above
		// any `@wordpress/components` overlays opened mid-drag.
		const chipIsInsideCompatSlot = await chip.evaluate(
			( el ) => el.closest( '[data-wp-compat-overlay-slot]' ) !== null
		);
		expect( chipIsInsideCompatSlot ).toBe( true );

		await page.mouse.up();
	} );

	test( 'can directly drag an image', async ( { page, editor } ) => {
		await editor.insertBlock( { name: 'core/image' } );
		await editor.insertBlock( {
			name: 'core/group',
			attributes: { layout: { type: 'constrained' } },
			innerBlocks: [ { name: 'core/paragraph' } ],
		} );

		const imageBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Image',
		} );

		const groupBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Group',
		} );

		await imageBlock.hover();
		await page.mouse.down();
		const groupBlockBox = await groupBlock.boundingBox();
		await dragTo(
			page,
			groupBlockBox.x + groupBlockBox.width * 0.5,
			groupBlockBox.y + groupBlockBox.height * 0.5
		);
		await page.mouse.up();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/group',
				attributes: {
					tagName: 'div',
					layout: { type: 'constrained' },
				},
				innerBlocks: [
					{
						name: 'core/image',
						attributes: { alt: '', caption: '' },
					},
				],
			},
		] );
	} );

	// Without a caret in the list, Firefox starts no drag from the bullet.
	for ( const caretIn of [ undefined, '1', '2' ] ) {
		test( `can drag a list item by its bullet${
			caretIn ? ` with the caret in item ${ caretIn }` : ' (-firefox)'
		}`, async ( { page, editor } ) => {
			await editor.insertBlock( {
				name: 'core/list',
				innerBlocks: [
					{ name: 'core/list-item', attributes: { content: '1' } },
					{ name: 'core/list-item', attributes: { content: '2' } },
					{ name: 'core/list-item', attributes: { content: '3' } },
				],
			} );

			const items = editor.canvas.getByRole( 'document', {
				name: 'Block: List Item',
				exact: true,
			} );
			if ( caretIn ) {
				await editor.canvas
					.getByRole( 'textbox', { name: 'List text', exact: true } )
					.getByText( caretIn, { exact: true } )
					.click();
			}
			await expect(
				editor.canvas.getByRole( 'textbox', {
					name: 'Editor canvas',
					exact: true,
				} )
			).toHaveCount( caretIn ? 1 : 0 );

			const firstItemBox = await items.nth( 0 ).boundingBox();
			const lastItemBox = await items.nth( 2 ).boundingBox();

			// The bullet sits just left of the list item's box.
			await page.mouse.move(
				firstItemBox.x - 16,
				firstItemBox.y + firstItemBox.height / 2
			);
			// Hovering the bullet shows the outline, as for a press there.
			await expect
				.poll( () =>
					items
						.nth( 0 )
						.evaluate(
							( item ) =>
								item.ownerDocument.defaultView.getComputedStyle(
									item,
									'::after'
								).outlineStyle
						)
				)
				.toBe( 'solid' );
			await page.mouse.down();
			// The press leaves the item draggable.
			await expect( items.nth( 0 ) ).toHaveAttribute(
				'draggable',
				'true'
			);
			await dragTo(
				page,
				lastItemBox.x + lastItemBox.width / 2,
				lastItemBox.y + lastItemBox.height - 2
			);
			await page.mouse.up();

			await expect.poll( editor.getBlocks ).toMatchObject( [
				{
					name: 'core/list',
					innerBlocks: [
						{
							name: 'core/list-item',
							attributes: { content: '2' },
						},
						{
							name: 'core/list-item',
							attributes: { content: '3' },
						},
						{
							name: 'core/list-item',
							attributes: { content: '1' },
						},
					],
				},
			] );
		} );
	}

	test( 'stops editing the canvas after a press on a bullet when another block is selected', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/list',
			innerBlocks: [
				{ name: 'core/list-item', attributes: { content: '1' } },
				{ name: 'core/list-item', attributes: { content: '2' } },
			],
		} );
		await editor.insertBlock( { name: 'core/separator' } );

		const firstItemBox = await editor.canvas
			.getByRole( 'document', { name: 'Block: List Item', exact: true } )
			.first()
			.boundingBox();
		// Press and release the first item's bullet.
		await page.mouse.move(
			firstItemBox.x - 16,
			firstItemBox.y + firstItemBox.height / 2
		);
		await page.mouse.down();
		await page.mouse.up();
		await editor.canvas
			.getByRole( 'textbox', { name: 'List text', exact: true } )
			.getByText( '2', { exact: true } )
			.click();
		const editorCanvas = editor.canvas.getByRole( 'textbox', {
			name: 'Editor canvas',
			exact: true,
		} );
		await expect( editorCanvas ).toHaveCount( 1 );

		await pageUtils.pressKeys( 'access+o' );
		const separator = page
			.getByRole( 'treegrid', {
				name: 'Block navigation structure',
				exact: true,
			} )
			.getByRole( 'gridcell', { name: 'Separator', exact: true } );
		await separator.click();

		await expect( separator ).toHaveAttribute( 'aria-selected', 'true' );
		await expect( editorCanvas ).toHaveCount( 0 );
	} );

	test( 'can drag a multi-selection by dragging inside a selected block', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/spacer' } );
		await editor.insertBlock( { name: 'core/separator' } );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'end' },
		} );

		// Confirm correct setup.
		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/spacer' },
				{ name: 'core/separator' },
				{ name: 'core/paragraph', attributes: { content: 'end' } },
			] );

		// Select the spacer and the separator.
		const spacerBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Spacer',
		} );
		const separatorBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Separator',
		} );
		await spacerBlock.click();
		await separatorBlock.click( { modifiers: [ 'Shift' ] } );

		await expect
			.poll( () =>
				page.evaluate( () =>
					window.wp.data
						.select( 'core/block-editor' )
						.getSelectedBlockClientIds()
				)
			)
			.toHaveLength( 2 );

		// Start dragging on one of the selected blocks, not on a drag handle.
		await spacerBlock.hover();
		await page.mouse.down();

		// Move to and hover on the bottom half of the paragraph block to
		// trigger the indicator.
		const paragraph = editor.canvas.locator(
			'role=document[name="Block: Paragraph"i] >> text=end'
		);
		const paragraphBound = await paragraph.boundingBox();
		await dragTo(
			page,
			paragraphBound.x + 32,
			paragraphBound.y + paragraphBound.height * 0.75
		);

		// Both selected blocks follow the pointer as a pile, with the
		// count next to the pointer.
		await expect
			.poll( () => spacerBlock.evaluate( ( n ) => n.style.position ) )
			.toBe( 'relative' );
		await expect
			.poll( () =>
				separatorBlock.evaluate( ( n ) =>
					n.hasAttribute( 'data-drag-pile' )
				)
			)
			.toBe( true );
		await expect(
			editor.canvas.locator( '.block-editor-block-list__drag-count' )
		).toHaveText( '2' );

		const indicator = page.locator(
			'data-testid=block-list-insertion-point-indicator'
		);
		await expect( indicator ).toBeVisible();
		// Expect the indicator to be below the paragraph.
		await expect
			.poll( () =>
				indicator
					.boundingBox()
					.then( ( box ) => ( box ? box.y + box.height : -Infinity ) )
			)
			.toBeGreaterThan( paragraphBound.y + paragraphBound.height );

		// Drop both blocks after the paragraph.
		await page.mouse.up();

		// The blocks return to the flow when the drag ends.
		await expect
			.poll( () => spacerBlock.evaluate( ( n ) => n.style.position ) )
			.toBe( '' );
		await expect
			.poll( () =>
				separatorBlock.evaluate( ( n ) =>
					n.hasAttribute( 'data-drag-pile' )
				)
			)
			.toBe( false );
		await expect(
			editor.canvas.locator( '.block-editor-block-list__drag-count' )
		).toHaveCount( 0 );

		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/paragraph', attributes: { content: 'end' } },
				{ name: 'core/spacer' },
				{ name: 'core/separator' },
			] );
	} );

	test( 'starts a multi-selection drag only from the selected blocks', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '1' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '2' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '3' );

		// Confirm correct setup.
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: '1' } },
			{ name: 'core/paragraph', attributes: { content: '2' } },
			{ name: 'core/paragraph', attributes: { content: '3' } },
		] );

		// Select the first two paragraphs as whole blocks: select all
		// blocks, then shrink the selection by one at the end.
		const paragraphs = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		await paragraphs.nth( 0 ).click();
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+a' );
		await page.keyboard.press( 'Shift+ArrowUp' );

		const getSelectedClientIds = () =>
			page.evaluate( () =>
				window.wp.data
					.select( 'core/block-editor' )
					.getSelectedBlockClientIds()
			);
		await expect.poll( getSelectedClientIds ).toHaveLength( 2 );
		const selectedClientIds = await getSelectedClientIds();
		const [ , , thirdClientId ] = await page.evaluate( () =>
			window.wp.data.select( 'core/block-editor' ).getBlockOrder()
		);

		// A drag that starts inside one of the selected blocks carries all
		// selected blocks.
		const selectedResult = await editor.canvas
			.locator( `[data-block="${ selectedClientIds[ 1 ] }"]` )
			.evaluate( ( node ) => {
				const dataTransfer = new DataTransfer();
				const event = new DragEvent( 'dragstart', {
					bubbles: true,
					cancelable: true,
					dataTransfer,
				} );
				const notPrevented = node.dispatchEvent( event );
				return {
					notPrevented,
					data: dataTransfer.getData( 'wp-blocks' ),
				};
			} );
		expect( selectedResult.notPrevented ).toBe( true );
		expect( JSON.parse( selectedResult.data ) ).toMatchObject( {
			type: 'block',
			srcClientIds: selectedClientIds,
			srcRootClientId: '',
		} );
		await expect
			.poll( () =>
				page.evaluate( () =>
					window.wp.data
						.select( 'core/block-editor' )
						.getDraggedBlockClientIds()
				)
			)
			.toEqual( selectedClientIds );

		// End the drag before testing the next case. The event is dispatched
		// on the body because the dragged block is cloned while dragging, so
		// its block selector would match two elements.
		await editor.canvas.locator( 'body' ).evaluate( ( body ) => {
			body.dispatchEvent( new DragEvent( 'dragend', { bubbles: true } ) );
		} );
		await expect
			.poll( () =>
				page.evaluate( () =>
					window.wp.data
						.select( 'core/block-editor' )
						.isDraggingBlocks()
				)
			)
			.toBe( false );

		// A drag that starts inside an unselected block does not carry the
		// multi-selection.
		const unselectedResult = await editor.canvas
			.locator( `[data-block="${ thirdClientId }"]` )
			.evaluate( ( node ) => {
				const dataTransfer = new DataTransfer();
				const event = new DragEvent( 'dragstart', {
					bubbles: true,
					cancelable: true,
					dataTransfer,
				} );
				node.dispatchEvent( event );
				return { data: dataTransfer.getData( 'wp-blocks' ) };
			} );
		expect( unselectedResult.data ).toBe( '' );
		await expect
			.poll( () =>
				page.evaluate( () =>
					window.wp.data
						.select( 'core/block-editor' )
						.isDraggingBlocks()
				)
			)
			.toBe( false );
	} );

	// Selects the first two of three paragraphs as whole blocks: select all
	// blocks, then shrink the selection by one at the end. A shift+click
	// from text to text makes a partial text selection instead, which is
	// not dragged as blocks.
	async function multiSelectTwoParagraphs( { editor, page, pageUtils } ) {
		for ( const content of [ 'First', 'Second', 'Landing' ] ) {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content },
			} );
		}
		const paragraphs = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		await paragraphs.nth( 0 ).click();
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+a' );
		await page.keyboard.press( 'Shift+ArrowUp' );
		await expect
			.poll( () =>
				page.evaluate( () => {
					const {
						getSelectedBlockClientIds,
						__unstableIsFullySelected,
					} = window.wp.data.select( 'core/block-editor' );
					return (
						__unstableIsFullySelected() &&
						getSelectedBlockClientIds().length
					);
				} )
			)
			.toBe( 2 );
		return paragraphs;
	}

	// Presses to the right of the text of the first selected paragraph,
	// where there are no glyphs, and drags below the last paragraph. The
	// browser only starts a drag by itself when the press lands exactly on
	// selected text; this exercises the mouse event driven drag.
	async function dragSelectionBelowLanding( { page }, paragraphs ) {
		const box = await paragraphs.nth( 0 ).boundingBox();
		await page.mouse.move( box.x + box.width - 20, box.y + box.height / 2 );
		await page.mouse.down();
		const landingBox = await paragraphs.nth( 2 ).boundingBox();
		await page.mouse.move(
			landingBox.x + 40,
			landingBox.y + landingBox.height - 2,
			{ steps: 10 }
		);
		// The drop target computation is throttled; wait until the
		// insertion indicator reaches the drop position before releasing.
		const indicator = page.locator(
			'data-testid=block-list-insertion-point-indicator'
		);
		await expect( indicator ).toBeVisible();
		await expect
			.poll(
				async () => ( await indicator.boundingBox() )?.y ?? -Infinity
			)
			.toBeGreaterThan( landingBox.y );
	}

	function isDraggingBlocks( page ) {
		return page.evaluate( () =>
			window.wp.data.select( 'core/block-editor' ).isDraggingBlocks()
		);
	}

	test( 'drags a multi-selection from anywhere inside it', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		const paragraphs = await multiSelectTwoParagraphs( {
			editor,
			page,
			pageUtils,
		} );
		await dragSelectionBelowLanding( { page }, paragraphs );
		await expect.poll( () => isDraggingBlocks( page ) ).toBe( true );
		// The first selected block follows the pointer.
		await expect
			.poll( () =>
				paragraphs.nth( 0 ).evaluate( ( n ) => n.style.position )
			)
			.toBe( 'relative' );
		await page.mouse.up();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'Landing' } },
			{ name: 'core/paragraph', attributes: { content: 'First' } },
			{ name: 'core/paragraph', attributes: { content: 'Second' } },
		] );
	} );

	test( 'restores the blocks when a multi-selection drag is canceled', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		const paragraphs = await multiSelectTwoParagraphs( {
			editor,
			page,
			pageUtils,
		} );
		await dragSelectionBelowLanding( { page }, paragraphs );
		await expect.poll( () => isDraggingBlocks( page ) ).toBe( true );
		// The browser cancels a drag on Escape and fires dragend without a
		// drop. The automated drag cannot be canceled from the keyboard, so
		// end it the same way.
		await editor.canvas.locator( 'body' ).evaluate( ( body ) => {
			body.dispatchEvent( new DragEvent( 'dragend', { bubbles: true } ) );
		} );
		await expect.poll( () => isDraggingBlocks( page ) ).toBe( false );
		// The blocks return to the flow when the drag is canceled.
		await expect
			.poll( () =>
				paragraphs.nth( 0 ).evaluate( ( n ) => n.style.position )
			)
			.toBe( '' );
		// A canceled drag has no drop. The automated drag still drops where
		// the mouse is released, so release it outside the canvas.
		await page.mouse.move( 5, 5 );
		await page.mouse.up();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'First' } },
			{ name: 'core/paragraph', attributes: { content: 'Second' } },
			{ name: 'core/paragraph', attributes: { content: 'Landing' } },
		] );
	} );

	test( 'keeps the blocks selected after dropping a multi-selection', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		const paragraphs = await multiSelectTwoParagraphs( {
			editor,
			page,
			pageUtils,
		} );
		await dragSelectionBelowLanding( { page }, paragraphs );
		await page.mouse.up();

		await expect
			.poll( () =>
				page.evaluate( () =>
					window.wp.data
						.select( 'core/block-editor' )
						.getSelectedBlockClientIds()
				)
			)
			.toHaveLength( 2 );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'Landing' } },
			{ name: 'core/paragraph', attributes: { content: 'First' } },
			{ name: 'core/paragraph', attributes: { content: 'Second' } },
		] );
	} );

	test( 'drags a multi-selection from a block nested in a selected block', async ( {
		editor,
		page,
	} ) => {
		await editor.setContent( `<!-- wp:paragraph -->
<p>First</p>
<!-- /wp:paragraph -->

<!-- wp:group -->
<div class="wp-block-group"><!-- wp:separator -->
<hr class="wp-block-separator has-alpha-channel-opacity"/>
<!-- /wp:separator --></div>
<!-- /wp:group -->

<!-- wp:paragraph -->
<p>Landing</p>
<!-- /wp:paragraph -->` );
		const paragraphs = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		await paragraphs.nth( 0 ).click();
		await page.evaluate( () => {
			const [ first, group ] = window.wp.data
				.select( 'core/block-editor' )
				.getBlockOrder();
			window.wp.data
				.dispatch( 'core/block-editor' )
				.multiSelect( first, group );
		} );
		await expect
			.poll( () =>
				page.evaluate( () => {
					const {
						getSelectedBlockClientIds,
						__unstableIsFullySelected,
					} = window.wp.data.select( 'core/block-editor' );
					return (
						__unstableIsFullySelected() &&
						getSelectedBlockClientIds().length
					);
				} )
			)
			.toBe( 2 );

		// The separator is not selected itself, only its group is.
		const box = await editor.canvas
			.getByRole( 'document', { name: 'Block: Separator' } )
			.boundingBox();
		await page.mouse.move( box.x + box.width / 2, box.y + box.height / 2 );
		await page.mouse.down();
		const landingBox = await paragraphs.nth( 1 ).boundingBox();
		await page.mouse.move(
			landingBox.x + 40,
			landingBox.y + landingBox.height - 2,
			{ steps: 10 }
		);
		await expect.poll( () => isDraggingBlocks( page ) ).toBe( true );
		const indicator = page.locator(
			'data-testid=block-list-insertion-point-indicator'
		);
		await expect( indicator ).toBeVisible();
		await expect
			.poll(
				async () => ( await indicator.boundingBox() )?.y ?? -Infinity
			)
			.toBeGreaterThan( landingBox.y );
		await page.mouse.up();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'Landing' } },
			{ name: 'core/paragraph', attributes: { content: 'First' } },
			{
				name: 'core/group',
				innerBlocks: [ { name: 'core/separator' } ],
			},
		] );
	} );

	test( 'places the caret at the click inside a multi-selection', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		const paragraphs = await multiSelectTwoParagraphs( {
			editor,
			page,
			pageUtils,
		} );
		// Click between "Sec" and "ond".
		const point = await paragraphs.nth( 1 ).evaluate( ( node ) => {
			const range = node.ownerDocument.createRange();
			range.setStart( node.firstChild, 3 );
			const rect = range.getBoundingClientRect();
			return { x: rect.left, y: rect.top + rect.height / 2 };
		} );
		const frameBox = await page
			.locator( '[name="editor-canvas"]' )
			.boundingBox();
		await page.mouse.click( frameBox.x + point.x, frameBox.y + point.y );
		await page.keyboard.type( 'X' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'First' } },
			{ name: 'core/paragraph', attributes: { content: 'SecXond' } },
			{ name: 'core/paragraph', attributes: { content: 'Landing' } },
		] );
	} );

	test( 'does not drag a multi-selection of locked blocks', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		const paragraphs = await multiSelectTwoParagraphs( {
			editor,
			page,
			pageUtils,
		} );
		await page.evaluate( () => {
			const { getSelectedBlockClientIds } =
				window.wp.data.select( 'core/block-editor' );
			window.wp.data
				.dispatch( 'core/block-editor' )
				.updateBlockAttributes( getSelectedBlockClientIds(), {
					lock: { move: true },
				} );
		} );
		await expect(
			paragraphs
				.nth( 0 )
				.evaluate(
					( n ) =>
						n.ownerDocument.defaultView.getComputedStyle( n ).cursor
				)
		).resolves.not.toBe( 'grab' );

		const box = await paragraphs.nth( 0 ).boundingBox();
		await page.mouse.move( box.x + box.width - 20, box.y + box.height / 2 );
		await page.mouse.down();
		const landingBox = await paragraphs.nth( 2 ).boundingBox();
		await page.mouse.move(
			landingBox.x + 40,
			landingBox.y + landingBox.height - 2,
			{ steps: 10 }
		);
		expect( await isDraggingBlocks( page ) ).toBe( false );
		await page.mouse.up();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'First' } },
			{ name: 'core/paragraph', attributes: { content: 'Second' } },
			{ name: 'core/paragraph', attributes: { content: 'Landing' } },
		] );
	} );
} );

test.describe( 'Draggable text (@firefox, @webkit)', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	// Returns the page coordinates of a text offset in a paragraph.
	async function pointAt( page, paragraph, offset ) {
		const point = await paragraph.evaluate( ( node, textOffset ) => {
			const range = node.ownerDocument.createRange();
			range.setStart( node.firstChild, textOffset );
			const rect = range.getBoundingClientRect();
			// Aim 1px past the caret position so the point stays inside the
			// text if the browser rounds it to a whole pixel.
			return { x: rect.left + 1, y: rect.top + rect.height / 2 };
		}, offset );
		const frameBox = await page
			.locator( '[name="editor-canvas"]' )
			.boundingBox();
		return { x: frameBox.x + point.x, y: frameBox.y + point.y };
	}

	// Selects text in a paragraph and drags it to a text offset.
	async function dragText( page, from, [ start, end ], to, offset ) {
		await from.evaluate(
			( node, [ startOffset, endOffset ] ) => {
				const range = node.ownerDocument.createRange();
				range.setStart( node.firstChild, startOffset );
				range.setEnd( node.firstChild, endOffset );
				const selection = node.ownerDocument.defaultView.getSelection();
				selection.removeAllRanges();
				selection.addRange( range );
			},
			[ start, end ]
		);
		const source = await pointAt( page, from, start + 1 );
		const target = await pointAt( page, to, offset );
		await page.mouse.move( source.x, source.y );
		await page.mouse.down();
		// macOS only starts a drag of selected text after a short press.
		// eslint-disable-next-line no-restricted-syntax, playwright/no-wait-for-timeout
		await page.waitForTimeout( 300 );
		await page.mouse.move( source.x + 10, source.y + 10, { steps: 5 } );
		await dragTo( page, target.x, target.y );
		await page.mouse.up();
	}

	test( 'moves selected text into another paragraph', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.setContent( `<!-- wp:paragraph -->
<p>First second third</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>Fourth fifth</p>
<!-- /wp:paragraph -->` );
		const paragraphs = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		await paragraphs.nth( 0 ).click();

		// Move "second " to before "fifth".
		await dragText(
			page,
			paragraphs.nth( 0 ),
			[ 6, 13 ],
			paragraphs.nth( 1 ),
			7
		);

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'First third' } },
			{
				name: 'core/paragraph',
				attributes: { content: 'Fourth second fifth' },
			},
		] );
		await expect
			.poll( () =>
				editor.canvas
					.locator( ':root' )
					.evaluate( () => window.getSelection().toString() )
			)
			.toBe( 'second ' );

		await pageUtils.pressKeys( 'primary+z' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'First second third' },
			},
			{ name: 'core/paragraph', attributes: { content: 'Fourth fifth' } },
		] );
	} );

	test( 'moves selected text within a paragraph', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.setContent( `<!-- wp:paragraph -->
<p>First second third</p>
<!-- /wp:paragraph -->` );
		const paragraph = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		await paragraph.click();

		// Move "second " to the start.
		await dragText( page, paragraph, [ 6, 13 ], paragraph, 0 );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'second First third' },
			},
		] );

		await pageUtils.pressKeys( 'primary+z' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'First second third' },
			},
		] );
	} );

	test( 'keeps text dropped onto itself selected', async ( {
		editor,
		page,
	} ) => {
		await editor.setContent( `<!-- wp:paragraph -->
<p>First second third</p>
<!-- /wp:paragraph -->` );
		const paragraph = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		await paragraph.click();

		await dragText( page, paragraph, [ 6, 13 ], paragraph, 9 );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'First second third' },
			},
		] );
		await expect
			.poll( () =>
				editor.canvas
					.locator( ':root' )
					.evaluate( () => window.getSelection().toString() )
			)
			.toBe( 'second ' );
	} );

	test( 'inserts text dropped from outside the editor', async ( {
		editor,
		page,
	} ) => {
		await editor.setContent( `<!-- wp:paragraph -->
<p>First-third</p>
<!-- /wp:paragraph -->` );
		const paragraph = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		const target = await pointAt( page, paragraph, 6 );
		const frameBox = await page
			.locator( '[name="editor-canvas"]' )
			.boundingBox();

		// Playwright cannot drag from outside the page, so the drop is
		// dispatched with the data another application would give it.
		await paragraph.evaluate(
			( node, [ clientX, clientY ] ) => {
				const { defaultView } = node.ownerDocument;
				const dataTransfer = new defaultView.DataTransfer();
				dataTransfer.setData( 'text/plain', 'second-' );
				dataTransfer.setData(
					'text/html',
					'<span style="color: red;"><b>second</b>-</span>'
				);
				node.dispatchEvent(
					new defaultView.DragEvent( 'drop', {
						bubbles: true,
						cancelable: true,
						clientX,
						clientY,
						dataTransfer,
					} )
				);
			},
			[ target.x - frameBox.x, target.y - frameBox.y ]
		);

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'First-<strong>second</strong>-third',
				},
			},
		] );
	} );

	test( 'splits the paragraph for paragraphs dropped from outside the editor', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.setContent( `<!-- wp:paragraph -->
<p>First-third</p>
<!-- /wp:paragraph -->` );
		const paragraph = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		const target = await pointAt( page, paragraph, 6 );
		const frameBox = await page
			.locator( '[name="editor-canvas"]' )
			.boundingBox();

		await paragraph.evaluate(
			( node, [ clientX, clientY ] ) => {
				const { defaultView } = node.ownerDocument;
				const dataTransfer = new defaultView.DataTransfer();
				dataTransfer.setData( 'text/plain', 'Second\n\nThird' );
				dataTransfer.setData(
					'text/html',
					'<p>Second</p><p>Third</p>'
				);
				node.dispatchEvent(
					new defaultView.DragEvent( 'drop', {
						bubbles: true,
						cancelable: true,
						clientX,
						clientY,
						dataTransfer,
					} )
				);
			},
			[ target.x - frameBox.x, target.y - frameBox.y ]
		);

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'First-Second' } },
			{ name: 'core/paragraph', attributes: { content: 'Thirdthird' } },
		] );

		await pageUtils.pressKeys( 'primary+z' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'First-third' },
			},
		] );
	} );
} );
