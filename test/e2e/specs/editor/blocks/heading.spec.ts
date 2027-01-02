import { test, expect } from '@wordpress/e2e-test-utils-playwright';

interface TextAlignStyle {
	typography: { textAlign: string };
}

interface BoundMetadata {
	bindings: unknown;
}

test.describe( 'Heading', () => {
	// The presets picked below are the active theme's, and not every spec that
	// switches theme switches back.
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'can be created by prefixing number sign and a space', async ( {
		editor,
		page,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '### 3' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/heading',
				attributes: { content: '3', level: 3 },
			},
		] );
	} );

	test( 'can be created by prefixing existing content with number signs and a space', async ( {
		editor,
		page,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '4' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.type( '#### ' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/heading',
				attributes: { content: '4', level: 4 },
			},
		] );
	} );

	test( 'should not work with the list input rule', async ( {
		editor,
		page,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '## 1. H' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/heading',
				attributes: { content: '1. H', level: 2 },
			},
		] );
	} );

	test( 'should work with the format input rules', async ( {
		editor,
		page,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '## `code`' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/heading',
				attributes: { content: '<code>code</code>', level: 2 },
			},
		] );
	} );

	test( 'should create a paragraph block above when pressing enter at the start', async ( {
		editor,
		page,
	} ) => {
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '## a' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'Enter' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '' },
			},
			{
				name: 'core/heading',
				attributes: { content: 'a', level: 2 },
			},
		] );
	} );

	test( 'should create a paragraph block below when pressing enter at the end', async ( {
		editor,
		page,
	} ) => {
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '## a' );
		await page.keyboard.press( 'Enter' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/heading',
				attributes: { content: 'a', level: 2 },
			},
			{
				name: 'core/paragraph',
				attributes: { content: '' },
			},
		] );
	} );

	test( 'should create a empty paragraph block when pressing backspace at the beginning of the first empty heading block', async ( {
		editor,
		page,
	} ) => {
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '## a' );
		await page.keyboard.press( 'Backspace' );
		await page.keyboard.press( 'Backspace' );

		await expect.poll( editor.getBlocks ).toEqual( [] );
	} );

	test( 'should transform to a paragraph block when pressing backspace at the beginning of the first heading block', async ( {
		editor,
		page,
	} ) => {
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '## a' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'Backspace' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'a' },
			},
		] );
	} );

	test( 'should not remove an empty heading on backspace when removal is locked', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { lock: { remove: true, move: false } },
		} );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Heading' } )
			.click();
		await page.keyboard.press( 'Backspace' );

		// The locked heading cannot be removed, so it should still be there.
		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [ { name: 'core/heading' } ] );
	} );

	test( 'should keep the heading when there is an empty paragraph block before and backspace is pressed at the start', async ( {
		editor,
		page,
	} ) => {
		await page.keyboard.press( 'Enter' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '## a' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'Backspace' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/heading',
				attributes: { content: 'a', level: 2 },
			},
		] );
	} );

	test( 'should correctly apply custom colors', async ( {
		editor,
		page,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '### Heading' );
		await editor.openDocumentSettingsSidebar();

		const textColor = page
			.getByRole( 'region', {
				name: 'Editor settings',
			} )
			.locator( '.components-tools-panel' )
			.filter( {
				has: page.getByRole( 'heading', { name: 'Typography' } ),
			} )
			.getByRole( 'button', { name: 'Color', exact: true } );

		await textColor.click();
		await page
			.getByRole( 'button', { name: /Custom color picker/i } )
			.click();

		await page
			.getByRole( 'textbox', { name: 'Hex color' } )
			.fill( '4b7f4d' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/heading',
				attributes: {
					content: 'Heading',
					level: 3,
					style: { color: { text: '#4b7f4d' } },
				},
			},
		] );
	} );

	test( 'should correctly apply named colors', async ( { editor, page } ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '## Heading' );
		await editor.openDocumentSettingsSidebar();

		const textColor = page
			.getByRole( 'region', {
				name: 'Editor settings',
			} )
			.locator( '.components-tools-panel' )
			.filter( {
				has: page.getByRole( 'heading', { name: 'Typography' } ),
			} )
			.getByRole( 'button', { name: 'Color', exact: true } );

		await textColor.click();

		await page
			.getByRole( 'option', {
				name: 'Orange',
			} )
			.click();

		// Close the popover.
		await textColor.click();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/heading',
				attributes: {
					content: 'Heading',
					level: 2,
					textColor: 'orange',
				},
			},
		] );
	} );

	test( 'should change heading level with keyboard shortcuts', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '## Heading' );

		// Change text alignment
		await editor.clickBlockToolbarButton( 'Align text' );
		const textAlignButton = page.locator(
			'role=menuitemradio[name="Align text center"i]'
		);
		await textAlignButton.click();

		// Focus the block content
		await pageUtils.pressKeys( 'Tab' );

		await pageUtils.pressKeys( 'access+4' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/heading',
				attributes: {
					content: 'Heading',
					level: 4,
					style: {
						typography: { textAlign: 'center' },
					},
				},
			},
		] );
	} );

	for ( const key of [ 'Tab', 'Escape' ] ) {
		test( `should return focus to the heading with ${ key } after changing its level from the block toolbar`, async ( {
			editor,
			page,
			pageUtils,
		} ) => {
			await editor.canvas
				.locator( 'role=document[name="Add default block"i]' )
				.click();
			await page.keyboard.type( '## Heading' );

			// Move focus to the block toolbar and change the level from the
			// block switcher, which replaces the heading's element.
			await pageUtils.pressKeys( 'shift+Tab' );
			await expect(
				page
					.getByRole( 'toolbar', { name: 'Block tools' } )
					.getByRole( 'button', { name: 'Heading 2' } )
			).toBeFocused();
			await page.keyboard.press( 'Enter' );
			await page.getByRole( 'menuitem', { name: 'Heading 3' } ).click();

			await page.keyboard.press( key );

			await expect(
				editor.canvas.getByRole( 'document', {
					name: 'Block: Heading 3',
				} )
			).toBeFocused();

			await page.keyboard.type( ' level' );
			await expect.poll( editor.getBlocks ).toMatchObject( [
				{
					name: 'core/heading',
					attributes: { content: 'Heading level', level: 3 },
				},
			] );
		} );
	}

	test( 'should be converted from a paragraph to a heading with keyboard shortcuts', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'Paragraph' );

		// Change text alignment
		await editor.clickBlockToolbarButton( 'Align text' );
		const textAlignButton = page.locator(
			'role=menuitemradio[name="Align text center"i]'
		);
		await textAlignButton.click();

		// Focus the block content
		await pageUtils.pressKeys( 'Tab' );

		await pageUtils.pressKeys( 'access+2' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/heading',
				attributes: {
					content: 'Paragraph',
					level: 2,
					style: {
						typography: { textAlign: 'center' },
					},
				},
			},
		] );
	} );

	test( 'should be converted from a heading to a paragraph with keyboard shortcuts', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '## Heading' );

		// Change text alignment
		await editor.clickBlockToolbarButton( 'Align text' );
		const textAlignButton = page.locator(
			'role=menuitemradio[name="Align text center"i]'
		);

		await textAlignButton.click();

		// Focus the block content
		await pageUtils.pressKeys( 'Tab' );

		await pageUtils.pressKeys( 'access+0' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'Heading',
					style: {
						typography: {
							textAlign: 'center',
						},
					},
				},
			},
		] );
	} );

	test( 'Should have proper label in the list view', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/heading' } );

		await editor.publishPost();
		await page.reload();

		await page
			.getByRole( 'toolbar', { name: 'Document tools' } )
			.getByRole( 'button', { name: 'Document Overview' } )
			.click();

		const listView = page.getByRole( 'treegrid', {
			name: 'Block navigation structure',
		} );

		const headingListViewItem = listView.getByRole( 'link' );

		await expect(
			headingListViewItem,
			'should show variation name if the content is empty'
		).toHaveText( 'Heading 2' );

		await editor.canvas
			.getByRole( 'document', {
				name: 'Block: Heading',
			} )
			.fill( 'Heading content' );

		await expect( headingListViewItem, 'should show content' ).toHaveText(
			'Heading content'
		);

		await editor.clickBlockOptionsMenuItem( 'Rename' );
		await page
			.getByRole( 'dialog', { name: 'Rename' } )
			.getByRole( 'textbox', { name: 'Name' } )
			.fill( 'My new name' );

		await page
			.getByRole( 'dialog', { name: 'Rename' } )
			.getByRole( 'button', { name: 'Save' } )
			.click();

		await expect(
			headingListViewItem,
			'should show custom name'
		).toHaveText( 'My new name' );
	} );

	test( 'Should leave inline objects out of the list view label', async ( {
		editor,
		page,
	} ) => {
		const imageSrc =
			'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: {
				content: `One<img src="${ imageSrc }">Two<img src="${ imageSrc }">Three`,
			},
		} );

		await page
			.getByRole( 'toolbar', { name: 'Document tools' } )
			.getByRole( 'button', { name: 'Document Overview' } )
			.click();

		// Each inline image is one object replacement character in the
		// value, and none of them should reach the plain text label.
		await expect(
			page
				.getByRole( 'treegrid', {
					name: 'Block navigation structure',
				} )
				.getByRole( 'link' )
		).toHaveText( 'OneTwoThree' );
	} );

	test.describe( 'Block transforms', () => {
		test.describe( 'FROM paragraph', () => {
			test( 'should preserve the content', async ( { editor } ) => {
				await editor.insertBlock( {
					name: 'core/paragraph',
					attributes: {
						content: 'initial content',
					},
				} );
				await editor.transformBlockTo( 'core/heading' );
				const headingBlock = ( await editor.getBlocks() )[ 0 ];
				expect( headingBlock.name ).toBe( 'core/heading' );
				expect( headingBlock.attributes.content ).toBe(
					'initial content'
				);
			} );

			test( 'should preserve the text align block support', async ( {
				editor,
			} ) => {
				await editor.insertBlock( {
					name: 'core/paragraph',
					attributes: {
						style: { typography: { textAlign: 'right' } },
						content: 'initial content',
					},
				} );
				await editor.transformBlockTo( 'core/heading' );
				const headingBlock = ( await editor.getBlocks() )[ 0 ];
				expect( headingBlock.name ).toBe( 'core/heading' );
				expect(
					( headingBlock.attributes.style as TextAlignStyle )
						.typography.textAlign
				).toBe( 'right' );
			} );

			test( 'should preserve the metadata attribute', async ( {
				editor,
			} ) => {
				await editor.insertBlock( {
					name: 'core/paragraph',
					attributes: {
						content: 'initial content',
						metadata: {
							name: 'Custom name',
						},
					},
				} );

				await editor.transformBlockTo( 'core/heading' );
				const headingBlock = ( await editor.getBlocks() )[ 0 ];
				expect( headingBlock.name ).toBe( 'core/heading' );
				expect( headingBlock.attributes.metadata ).toMatchObject( {
					name: 'Custom name',
				} );
			} );

			test( 'should preserve the block bindings', async ( {
				editor,
			} ) => {
				await editor.insertBlock( {
					name: 'core/paragraph',
					attributes: {
						content: 'initial content',
						metadata: {
							bindings: {
								content: {
									source: 'core/post-meta',
									args: {
										key: 'custom_field',
									},
								},
							},
						},
					},
				} );

				await editor.transformBlockTo( 'core/heading' );
				const headingBlock = ( await editor.getBlocks() )[ 0 ];
				expect( headingBlock.name ).toBe( 'core/heading' );
				expect(
					( headingBlock.attributes.metadata as BoundMetadata )
						.bindings
				).toMatchObject( {
					content: {
						source: 'core/post-meta',
						args: {
							key: 'custom_field',
						},
					},
				} );
			} );
		} );

		test.describe( 'TO paragraph', () => {
			test( 'should preserve the content', async ( { editor } ) => {
				await editor.insertBlock( {
					name: 'core/heading',
					attributes: {
						content: 'initial content',
					},
				} );
				await editor.transformBlockTo( 'core/paragraph' );
				const paragraphBlock = ( await editor.getBlocks() )[ 0 ];
				expect( paragraphBlock.name ).toBe( 'core/paragraph' );
				expect( paragraphBlock.attributes.content ).toBe(
					'initial content'
				);
			} );

			test( 'should preserve the text align attribute', async ( {
				editor,
			} ) => {
				await editor.insertBlock( {
					name: 'core/heading',
					attributes: {
						content: 'initial content',
						style: { typography: { textAlign: 'right' } },
					},
				} );
				await editor.transformBlockTo( 'core/paragraph' );
				const paragraphBlock = ( await editor.getBlocks() )[ 0 ];
				expect( paragraphBlock.name ).toBe( 'core/paragraph' );
				expect(
					( paragraphBlock.attributes.style as TextAlignStyle )
						.typography.textAlign
				).toBe( 'right' );
			} );

			test( 'should preserve the metadata attribute', async ( {
				editor,
			} ) => {
				await editor.insertBlock( {
					name: 'core/heading',
					attributes: {
						content: 'initial content',
						metadata: {
							name: 'Custom name',
						},
					},
				} );

				await editor.transformBlockTo( 'core/paragraph' );
				const paragraphBlock = ( await editor.getBlocks() )[ 0 ];
				expect( paragraphBlock.name ).toBe( 'core/paragraph' );
				expect( paragraphBlock.attributes.metadata ).toMatchObject( {
					name: 'Custom name',
				} );
			} );

			test( 'should preserve the block bindings', async ( {
				editor,
			} ) => {
				await editor.insertBlock( {
					name: 'core/heading',
					attributes: {
						content: 'initial content',
						metadata: {
							bindings: {
								content: {
									source: 'core/post-meta',
									args: {
										key: 'custom_field',
									},
								},
							},
						},
					},
				} );

				await editor.transformBlockTo( 'core/paragraph' );
				const paragraphBlock = ( await editor.getBlocks() )[ 0 ];
				expect( paragraphBlock.name ).toBe( 'core/paragraph' );
				expect(
					( paragraphBlock.attributes.metadata as BoundMetadata )
						.bindings
				).toMatchObject( {
					content: {
						source: 'core/post-meta',
						args: {
							key: 'custom_field',
						},
					},
				} );
			} );
		} );
	} );
} );
