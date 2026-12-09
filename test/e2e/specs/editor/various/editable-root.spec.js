const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'editableRoot host mode', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'wrapper becomes the editing host for a paragraph with siblings', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'a' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'b' },
		} );
		await page.keyboard.press( 'ArrowUp' );

		// Host mode: the selected block has a contentEditable ancestor above it
		// (the canvas wrapper), which does not happen when the block is edited
		// on its own element.
		await expect
			.poll( () =>
				editor.canvas
					.locator( ':root' )
					.evaluate(
						( root ) =>
							!! root.ownerDocument.querySelector(
								'[contenteditable="true"] [data-block]'
							)
					)
			)
			.toBe( true );
	} );

	test( 'wrapper becomes the editing host for a list item with siblings', async ( {
		editor,
	} ) => {
		await editor.insertBlock( {
			name: 'core/list',
			innerBlocks: [
				{ name: 'core/list-item', attributes: { content: 'a' } },
				{ name: 'core/list-item', attributes: { content: 'b' } },
			],
		} );
		await editor.selectBlocks(
			editor.canvas
				.getByRole( 'document', { name: 'Block: List item' } )
				.first()
		);

		await expect
			.poll( () =>
				editor.canvas
					.locator( ':root' )
					.evaluate(
						( root ) =>
							!! root.ownerDocument.querySelector(
								'[contenteditable="true"] [data-block]'
							)
					)
			)
			.toBe( true );
	} );

	test( 'wrapper becomes the editing host for a heading with siblings', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { content: 'a' },
		} );
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { content: 'b' },
		} );
		await page.keyboard.press( 'ArrowUp' );

		await expect
			.poll( () =>
				editor.canvas
					.locator( ':root' )
					.evaluate(
						( root ) =>
							!! root.ownerDocument.querySelector(
								'[contenteditable="true"] [data-block]'
							)
					)
			)
			.toBe( true );
	} );

	test.describe( 'Return that replaces a wrapper block', () => {
		// Records focus moving inside the canvas from now on.
		async function recordFocusMoves( editor ) {
			await editor.canvas.locator( ':root' ).evaluate( ( root ) => {
				const doc = root.ownerDocument;
				doc.defaultView.focusMoves = [];
				for ( const type of [ 'focusout', 'focusin' ] ) {
					doc.addEventListener(
						type,
						( event ) =>
							doc.defaultView.focusMoves.push(
								`${ type } ${ event.target.tagName }`
							),
						true
					);
				}
			} );
		}

		function getFocusMoves( editor ) {
			return editor.canvas
				.locator( ':root' )
				.evaluate(
					( root ) => root.ownerDocument.defaultView.focusMoves
				);
		}

		test( 'puts the caret in the paragraph after a list without moving focus', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( { name: 'core/list' } );
			await page.keyboard.type( 'one' );
			await page.keyboard.press( 'Enter' );
			await expect.poll( editor.getBlocks ).toMatchObject( [
				{
					name: 'core/list',
					innerBlocks: [
						{ attributes: { content: 'one' } },
						{ attributes: { content: '' } },
					],
				},
			] );

			await recordFocusMoves( editor );
			await page.keyboard.press( 'Enter' );
			await page.keyboard.type( '‸' );

			await expect.poll( editor.getBlocks ).toMatchObject( [
				{
					name: 'core/list',
					innerBlocks: [ { attributes: { content: 'one' } } ],
				},
				{ name: 'core/paragraph', attributes: { content: '‸' } },
			] );
			expect( await getFocusMoves( editor ) ).toEqual( [] );
		} );

		test( 'puts the caret in the paragraph between split quotes without moving focus', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( {
				name: 'core/quote',
				innerBlocks: [
					{ name: 'core/paragraph', attributes: { content: 'a' } },
					{ name: 'core/paragraph' },
					{ name: 'core/paragraph', attributes: { content: 'b' } },
				],
			} );
			await editor.canvas
				.getByRole( 'document', {
					name: 'Empty block; start writing or type forward slash to choose a block',
					exact: true,
				} )
				.click();

			await recordFocusMoves( editor );
			await page.keyboard.press( 'Enter' );
			await page.keyboard.type( '‸' );

			await expect.poll( editor.getBlocks ).toMatchObject( [
				{
					name: 'core/quote',
					innerBlocks: [ { attributes: { content: 'a' } } ],
				},
				{ name: 'core/paragraph', attributes: { content: '‸' } },
				{
					name: 'core/quote',
					innerBlocks: [ { attributes: { content: 'b' } } ],
				},
			] );
			expect( await getFocusMoves( editor ) ).toEqual( [] );
		} );
	} );
} );

test.describe( 'Click into a block edited on its own element (@firefox, @webkit)', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'places the caret in a quote paragraph clicked from a heading', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { content: 'Heading' },
		} );
		await editor.insertBlock( {
			name: 'core/quote',
			innerBlocks: [
				{
					name: 'core/paragraph',
					attributes: { content: 'Quote here' },
				},
			],
		} );
		await editor.canvas
			.getByRole( 'document', {
				name: 'Block: Heading 2',
				exact: true,
			} )
			.click();
		const [ heading, quote ] = await editor.getBlocks( { full: true } );
		const quoteParagraph = quote.innerBlocks[ 0 ];
		const getSelectedBlockClientId = () =>
			page.evaluate( () =>
				window.wp.data
					.select( 'core/block-editor' )
					.getSelectedBlockClientId()
			);
		await expect.poll( getSelectedBlockClientId ).toBe( heading.clientId );

		// The paragraph is wider than its text: the caret goes to the end.
		await editor.canvas
			.getByRole( 'document', {
				name: 'Block: Paragraph',
				exact: true,
			} )
			.click();
		await expect
			.poll( getSelectedBlockClientId )
			.toBe( quoteParagraph.clientId );
		await page.keyboard.type( 'X' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/heading', attributes: { content: 'Heading' } },
			{
				name: 'core/quote',
				innerBlocks: [
					{
						name: 'core/paragraph',
						attributes: { content: 'Quote hereX' },
					},
				],
			},
		] );
	} );

	test( 'selects the heading and the quote on Shift-click into the quote', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { content: 'Heading' },
		} );
		await editor.insertBlock( {
			name: 'core/quote',
			innerBlocks: [
				{
					name: 'core/paragraph',
					attributes: { content: 'Quote here' },
				},
			],
		} );
		await editor.canvas
			.getByRole( 'document', {
				name: 'Block: Heading 2',
				exact: true,
			} )
			.click();
		const [ heading, quote ] = await editor.getBlocks( { full: true } );
		const getSelectedBlockClientIds = () =>
			page.evaluate( () =>
				window.wp.data
					.select( 'core/block-editor' )
					.getSelectedBlockClientIds()
			);
		await expect
			.poll( getSelectedBlockClientIds )
			.toEqual( [ heading.clientId ] );

		await editor.canvas
			.getByRole( 'document', {
				name: 'Block: Paragraph',
				exact: true,
			} )
			.click( { modifiers: [ 'Shift' ] } );

		await expect
			.poll( getSelectedBlockClientIds )
			.toEqual( [ heading.clientId, quote.clientId ] );
	} );

	test( 'places the caret in an image caption clicked from a heading', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { content: 'Heading' },
		} );
		await editor.insertBlock( {
			name: 'core/image',
			attributes: {
				url: 'https://cldup.com/cXyG__fTLN.jpg',
				caption: 'Caption',
			},
		} );
		const headingBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Heading 2',
			exact: true,
		} );
		// The image toolbar would cover the heading once the image loads.
		await editor.selectBlocks( headingBlock );
		await headingBlock.click();
		const [ heading, image ] = await editor.getBlocks( { full: true } );
		const getSelectedBlockClientId = () =>
			page.evaluate( () =>
				window.wp.data
					.select( 'core/block-editor' )
					.getSelectedBlockClientId()
			);
		await expect.poll( getSelectedBlockClientId ).toBe( heading.clientId );

		// Click at the right edge: the caption text is centered.
		const caption = editor.canvas.getByRole( 'textbox', {
			name: 'Image caption text',
			exact: true,
		} );
		const { width, height } = await caption.boundingBox();
		await caption.click( { position: { x: width - 1, y: height / 2 } } );
		await expect.poll( getSelectedBlockClientId ).toBe( image.clientId );
		await page.keyboard.type( 'X' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/heading', attributes: { content: 'Heading' } },
			{ name: 'core/image', attributes: { caption: 'CaptionX' } },
		] );
	} );

	test( 'deletes an image with Backspace after dragging it from a heading', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { content: 'Heading' },
		} );
		await editor.insertBlock( {
			name: 'core/image',
			attributes: { url: 'https://cldup.com/cXyG__fTLN.jpg' },
		} );
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Heading 2', exact: true } )
			.click();
		const [ heading, image ] = await editor.getBlocks( { full: true } );
		const getSelectedBlockClientId = () =>
			page.evaluate( () =>
				window.wp.data
					.select( 'core/block-editor' )
					.getSelectedBlockClientId()
			);
		await expect.poll( getSelectedBlockClientId ).toBe( heading.clientId );

		// A native drag of the image, dropped where it was.
		const box = await editor.canvas
			.getByRole( 'document', { name: 'Block: Image', exact: true } )
			.boundingBox();
		const x = box.x + box.width / 2;
		const y = box.y + box.height / 2;
		await page.mouse.move( x, y );
		await page.mouse.down();
		await page.mouse.move( x + 20, y + 20, { steps: 5 } );
		await page.mouse.move( x, y, { steps: 5 } );
		await page.mouse.up();
		await expect.poll( getSelectedBlockClientId ).toBe( image.clientId );
		await page.keyboard.press( 'Backspace' );

		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/heading', attributes: { content: 'Heading' } },
			] );
	} );
} );

test.describe( 'Deleting in host mode (@firefox, @webkit)', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'keeps the browser from deleting into the previous block', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { content: 'Heading' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '<strong>Bold</strong> text' },
		} );
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph', exact: true } )
			.click();
		await page.keyboard.press( 'Home' );
		// Enters the bold format without moving the caret. Rich text leaves
		// Backspace to the browser there.
		await page.keyboard.press( 'ArrowRight' );
		await expect( editor.canvas.locator( 'strong' ) ).toHaveAttribute(
			'data-rich-text-format-boundary',
			'true'
		);

		await page.keyboard.press( 'Backspace' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/heading', attributes: { content: 'Heading' } },
			{
				name: 'core/paragraph',
				attributes: { content: '<strong>Bold</strong> text' },
			},
		] );
		await expect(
			editor.canvas.getByRole( 'document', {
				name: 'Block: Heading 2',
				exact: true,
			} )
		).toHaveText( 'Heading' );
	} );
} );

test.describe( 'Selecting a block without a caret (@firefox, @webkit)', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'removes the caret from the previously selected block', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'First' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Second' },
		} );
		await editor.insertBlock( { name: 'core/spacer' } );
		const [ , second, spacer ] = await editor.getBlocks( { full: true } );
		const getSelectedBlockClientId = () =>
			page.evaluate( () =>
				window.wp.data
					.select( 'core/block-editor' )
					.getSelectedBlockClientId()
			);
		const getCaretBlockClientId = () =>
			editor.canvas.locator( ':root' ).evaluate( ( root ) => {
				const { anchorNode } = root.ownerDocument.getSelection();
				if ( ! anchorNode ) {
					return null;
				}
				const element =
					anchorNode.nodeType === anchorNode.TEXT_NODE
						? anchorNode.parentElement
						: anchorNode;
				return element.closest( '[data-block]' )?.dataset.block ?? null;
			} );

		await editor.canvas.getByText( 'Second', { exact: true } ).click();
		await expect.poll( getSelectedBlockClientId ).toBe( second.clientId );
		await expect.poll( getCaretBlockClientId ).toBe( second.clientId );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Spacer', exact: true } )
			.click();

		await expect.poll( getSelectedBlockClientId ).toBe( spacer.clientId );
		// WebKit moves the caret to the spacer, the others remove it.
		await expect.poll( getCaretBlockClientId ).not.toBe( second.clientId );
	} );
} );
