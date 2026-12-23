import { test, expect } from '@wordpress/e2e-test-utils-playwright';
import type { Editor } from '@wordpress/e2e-test-utils-playwright';

type CanvasWindow = Window & { lastContextMenuPrevented?: boolean };

/**
 * Whether the last right-click in the canvas had its default suppressed, once
 * every handler had seen it. A right-click left to the browser was not.
 *
 * @param editor The editor.
 */
function wasContextMenuPrevented( editor: Editor ) {
	return editor.canvas
		.locator( 'body' )
		.evaluate(
			( body ) =>
				( body.ownerDocument.defaultView as CanvasWindow )
					.lastContextMenuPrevented
		);
}

test.describe( 'block context menu', () => {
	test.beforeEach( async ( { admin, editor } ) => {
		await admin.createNewPost();
		// Records whether each right-click had its default suppressed, once
		// every handler has seen it.
		await editor.canvas.locator( 'body' ).evaluate( ( body ) => {
			const view = body.ownerDocument.defaultView as CanvasWindow;
			view.addEventListener( 'contextmenu', ( event ) => {
				view.lastContextMenuPrevented = event.defaultPrevented;
			} );
		} );
	} );

	test( 'opens the options of the block that was right-clicked', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/group',
			attributes: {
				style: { spacing: { padding: { top: '60px', left: '60px' } } },
			},
			innerBlocks: [
				{
					name: 'core/paragraph',
					attributes: { content: 'Inside a group' },
				},
			],
		} );
		// Without a selected block no block toolbar floats over the canvas,
		// so the padding stays clickable.
		await page.evaluate( () =>
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock()
		);

		// The group's own padding, rather than the paragraph within it.
		await editor.canvas
			.locator( '[data-type="core/group"]' )
			.click( { button: 'right', position: { x: 20, y: 20 } } );

		const menu = page.getByRole( 'menu', { name: 'Options' } );
		await expect( menu ).toBeVisible();
		await menu.getByRole( 'menuitem', { name: 'Duplicate' } ).click();

		await expect
			.poll( () => editor.getBlocks() )
			.toMatchObject( [
				{ name: 'core/group' },
				{ name: 'core/group' },
			] );
	} );

	test( 'opens the options of a text block that is not selected', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'A paragraph' },
		} );
		await page.evaluate( () =>
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock()
		);

		// On the words themselves.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.click( { button: 'right', position: { x: 10, y: 10 } } );

		await expect(
			page.getByRole( 'menu', { name: 'Options' } )
		).toBeVisible();
	} );

	test( 'opens the options of a text block right-clicked beside its words', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Short' },
		} );
		await page.evaluate( () =>
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock()
		);

		const paragraph = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		const box = await paragraph.boundingBox();
		// The empty end of the line.
		await paragraph.click( {
			button: 'right',
			position: { x: box!.width - 20, y: 10 },
		} );

		const menu = page.getByRole( 'menu', { name: 'Options' } );
		await expect( menu ).toBeVisible();
		await menu.getByRole( 'menuitem', { name: 'Duplicate' } ).click();

		await expect
			.poll( () => editor.getBlocks() )
			.toMatchObject( [
				{ name: 'core/paragraph' },
				{ name: 'core/paragraph' },
			] );
	} );

	test( 'leaves the browser its own menu in the text block being typed in', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Short' },
		} );

		const paragraph = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		await paragraph.click( { position: { x: 10, y: 10 } } );
		const box = await paragraph.boundingBox();
		await paragraph.click( {
			button: 'right',
			position: { x: box!.width - 20, y: 10 },
		} );

		await expect
			.poll( () => wasContextMenuPrevented( editor ) )
			.toBe( false );
		await expect(
			page.getByRole( 'menu', { name: 'Options' } )
		).toBeHidden();
	} );

	test( 'opens the options of an empty text block that is not selected', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/paragraph' } );
		await page.evaluate( () =>
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock()
		);

		await editor.canvas
			.getByRole( 'document', { name: 'Empty block' } )
			.click( { button: 'right' } );

		await expect(
			page.getByRole( 'menu', { name: 'Options' } )
		).toBeVisible();
	} );

	test( 'leaves the browser its own menu for a form field', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/search' } );

		await editor.canvas
			.getByRole( 'searchbox', { name: 'Optional placeholder text' } )
			.click( { button: 'right' } );

		await expect
			.poll( () => wasContextMenuPrevented( editor ) )
			.toBe( false );
		await expect(
			page.getByRole( 'menu', { name: 'Options' } )
		).toBeHidden();
	} );

	test( 'leaves the browser its own menu for a form field in a selected block', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/search' } );

		const searchbox = editor.canvas.getByRole( 'searchbox', {
			name: 'Optional placeholder text',
		} );
		await searchbox.click();
		await page.keyboard.type( 'Search' );
		await searchbox.click( { button: 'right' } );

		await expect
			.poll( () => wasContextMenuPrevented( editor ) )
			.toBe( false );
		await expect(
			page.getByRole( 'menu', { name: 'Options' } )
		).toBeHidden();
	} );

	test( 'leaves the browser its own menu for a link', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/loginout' } );
		await page.evaluate( () =>
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock()
		);

		await editor.canvas
			.getByRole( 'link', { name: 'Log out' } )
			.click( { button: 'right' } );

		await expect
			.poll( () => wasContextMenuPrevented( editor ) )
			.toBe( false );
		await expect(
			page.getByRole( 'menu', { name: 'Options' } )
		).toBeHidden();
	} );

	test( 'leaves the browser its own menu for an image in a selected block', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/image',
			attributes: {
				url: 'https://cldup.com/cXyG__fTLN.jpg',
				alt: 'Mountain',
			},
		} );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Image' } )
			.getByRole( 'img', { name: 'Mountain' } )
			.click( { button: 'right' } );

		await expect
			.poll( () => wasContextMenuPrevented( editor ) )
			.toBe( false );
		await expect(
			page.getByRole( 'menu', { name: 'Options' } )
		).toBeHidden();
	} );

	test( 'opens the options of an image block that is not selected', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/image',
			attributes: {
				url: 'https://cldup.com/cXyG__fTLN.jpg',
				alt: 'Mountain',
			},
		} );
		await page.evaluate( () =>
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock()
		);

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Image' } )
			.getByRole( 'img', { name: 'Mountain' } )
			.click( { button: 'right' } );

		await expect(
			page.getByRole( 'menu', { name: 'Options' } )
		).toBeVisible();
	} );

	test( 'leaves the browser its own menu for a text selection reaching into another block', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Alpha bravo charlie delta echo' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Foxtrot golf hotel india juliet' },
		} );

		// Without a selected block no block toolbar floats over the canvas,
		// so the paragraphs stay clickable.
		await page.evaluate( () =>
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock()
		);

		const paragraphs = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		await paragraphs.first().click( { position: { x: 60, y: 10 } } );
		await paragraphs
			.last()
			.click( { modifiers: [ 'Shift' ], position: { x: 60, y: 10 } } );

		// Such a selection reports as a multi-selection, but it is still a
		// text selection, so the browser's menu is the useful one.
		await expect
			.poll( () =>
				page.evaluate( () =>
					window.wp.data
						.select( 'core/block-editor' )
						.hasMultiSelection()
				)
			)
			.toBe( true );

		await paragraphs
			.last()
			.click( { button: 'right', position: { x: 60, y: 10 } } );

		await expect
			.poll( () => wasContextMenuPrevented( editor ) )
			.toBe( false );
		await expect(
			page.getByRole( 'menu', { name: 'Options' } )
		).toBeHidden();
	} );

	test( 'leaves the browser its own menu for a block in the middle of a text selection', async ( {
		editor,
		page,
	} ) => {
		for ( const content of [
			'Alpha bravo charlie delta echo',
			'Foxtrot golf hotel india juliet',
			'Kilo lima mike november oscar',
		] ) {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content },
			} );
		}

		// Without a selected block no block toolbar floats over the canvas,
		// so the paragraphs stay clickable.
		await page.evaluate( () =>
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock()
		);

		const paragraphs = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		await paragraphs.first().click( { position: { x: 60, y: 10 } } );
		await paragraphs
			.last()
			.click( { modifiers: [ 'Shift' ], position: { x: 60, y: 10 } } );

		await paragraphs
			.nth( 1 )
			.click( { button: 'right', position: { x: 60, y: 10 } } );

		await expect
			.poll( () => wasContextMenuPrevented( editor ) )
			.toBe( false );
		await expect(
			page.getByRole( 'menu', { name: 'Options' } )
		).toBeHidden();
	} );

	test( 'acts on the whole selection when right-clicked within it', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'First' },
		} );
		await editor.insertBlock( { name: 'core/spacer' } );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Second' },
		} );

		const paragraphs = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		await editor.selectBlocks( paragraphs.first(), paragraphs.last() );

		// The secondary button would otherwise place a caret in the clicked
		// paragraph, collapsing the selection the menu is for.
		await paragraphs.last().click( { button: 'right' } );

		await expect
			.poll( () =>
				page.evaluate(
					() =>
						window.wp.data
							.select( 'core/block-editor' )
							.getSelectedBlockClientIds().length
				)
			)
			.toBe( 3 );

		await page
			.getByRole( 'menu', { name: 'Options' } )
			.getByRole( 'menuitem', { name: 'Delete' } )
			.click();

		await expect.poll( () => editor.getBlocks() ).toMatchObject( [] );
	} );

	test( 'returns the focus to the block when it closes', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/separator' } );
		await page.evaluate( () =>
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock()
		);

		const separator = editor.canvas.locator(
			'[data-type="core/separator"]'
		);
		const menu = page.getByRole( 'menu', { name: 'Options' } );

		await separator.click( { button: 'right' } );
		await expect( menu ).toBeVisible();
		await page.keyboard.press( 'Escape' );
		await expect( menu ).toBeHidden();
		await expect( separator ).toBeFocused();

		await separator.click( { button: 'right' } );
		await menu.getByRole( 'menuitem', { name: 'Rename' } ).click();
		const dialog = page.getByRole( 'dialog', { name: 'Rename' } );
		await expect( dialog ).toBeVisible();
		await page.keyboard.press( 'Escape' );
		await expect( dialog ).toBeHidden();
		await expect( separator ).toBeFocused();
	} );

	test( 'leaves the new block selected after adding one', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/separator' } );
		await page.evaluate( () =>
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock()
		);

		await editor.canvas
			.locator( '[data-type="core/separator"]' )
			.click( { button: 'right' } );
		const menu = page.getByRole( 'menu', { name: 'Options' } );
		await menu.getByRole( 'menuitem', { name: 'Add after' } ).click();
		await expect( menu ).toBeHidden();
		await page.keyboard.type( 'New' );

		await expect
			.poll( () => editor.getBlocks() )
			.toMatchObject( [
				{ name: 'core/separator' },
				{ name: 'core/paragraph', attributes: { content: 'New' } },
			] );
	} );

	test( 'is off when right-click overrides are disabled', async ( {
		editor,
		page,
	} ) => {
		await editor.setPreferences( 'core', {
			allowRightClickOverrides: false,
		} );
		await editor.insertBlock( { name: 'core/separator' } );

		await editor.canvas
			.locator( '[data-type="core/separator"]' )
			.click( { button: 'right' } );

		await expect
			.poll( () => wasContextMenuPrevented( editor ) )
			.toBe( false );
		await expect(
			page.getByRole( 'menu', { name: 'Options' } )
		).toBeHidden();
	} );
} );
