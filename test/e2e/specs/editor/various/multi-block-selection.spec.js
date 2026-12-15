import { randomUUID } from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('@wordpress/e2e-test-utils-playwright').Editor} Editor */

/**
 * Some tests in this file use the character `|` to represent the caret's position
 * in a more readable format.
 */
test.describe( 'Multi-block selection (@firefox, @webkit)', () => {
	test.use( {
		multiBlockSelectionUtils: async ( { page, editor }, use ) => {
			await use( new MultiBlockSelectionUtils( { page, editor } ) );
		},
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	for ( const surface of [ 'the canvas', 'List View' ] ) {
		test( `keeps individually selected blocks outside a Shift-click range in ${ surface }`, async ( {
			editor,
			page,
			pageUtils,
			multiBlockSelectionUtils,
		} ) => {
			const labels = [ 'Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo' ];
			await editor.setContent(
				labels
					.map(
						( label ) =>
							`<!-- wp:paragraph --><p>${ label }</p><!-- /wp:paragraph -->`
					)
					.join( '\n' )
			);
			await editor.setIsFixedToolbar( true );
			let blocks = editor.canvas.getByRole( 'document', {
				name: 'Block: Paragraph',
			} );
			if ( surface === 'List View' ) {
				await pageUtils.pressKeys( 'access+o' );
				blocks = page
					.getByRole( 'treegrid', {
						name: 'Block navigation structure',
					} )
					.getByRole( 'link', { name: 'Paragraph', exact: true } );
			}
			await blocks.nth( 0 ).click();
			await blocks.nth( 4 ).click( { modifiers: [ 'ControlOrMeta' ] } );
			await blocks.nth( 3 ).click( { modifiers: [ 'ControlOrMeta' ] } );
			await expect
				.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
				.toEqual( [ 1, 4, 5 ] );

			await blocks.nth( 1 ).click( { modifiers: [ 'Shift' ] } );
			await expect
				.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
				.toEqual( [ 1, 2, 3, 4, 5 ] );
			await blocks.nth( 2 ).click( { modifiers: [ 'Shift' ] } );
			await expect
				.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
				.toEqual( [ 1, 3, 4, 5 ] );

			await blocks.nth( 0 ).click( { modifiers: [ 'Shift' ] } );
			await expect
				.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
				.toEqual( [ 1, 2, 3, 4, 5 ] );
			await blocks.nth( 2 ).click( { modifiers: [ 'Shift' ] } );
			await expect
				.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
				.toEqual( [ 3, 4, 5 ] );
		} );
	}

	test( 'keeps canvas and List View selection synchronized', async ( {
		editor,
		page,
		pageUtils,
		multiBlockSelectionUtils,
	} ) => {
		await editor.setContent(
			'<!-- wp:paragraph --><p>Alpha</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>Bravo</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>Charlie</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>Delta</p><!-- /wp:paragraph -->'
		);
		await editor.canvas.getByText( 'Alpha', { exact: true } ).click();
		await editor.canvas
			.getByText( 'Charlie', { exact: true } )
			.click( { modifiers: [ 'ControlOrMeta' ] } );
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 3 ] );
		await pageUtils.pressKeys( 'access+o' );
		const listView = page.getByRole( 'treegrid', {
			name: 'Block navigation structure',
		} );
		await expect(
			listView
				.getByRole( 'gridcell', { selected: true } )
				.filter( { has: page.getByRole( 'link' ) } )
		).toHaveCount( 2 );
		await listView
			.getByRole( 'link', { name: 'Paragraph', exact: true } )
			.nth( 3 )
			.click( { modifiers: [ 'ControlOrMeta' ] } );
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 3, 4 ] );
		await expect(
			editor.canvas.locator( '.is-multi-selected' )
		).toHaveCount( 3 );
	} );

	test( 'keeps nested controls interactive during canvas modifier-click', async ( {
		editor,
		multiBlockSelectionUtils,
	} ) => {
		await editor.setContent(
			'<!-- wp:paragraph --><p>Alpha</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>Bravo</p><!-- /wp:paragraph --><!-- wp:html --><details><summary>Disclosure control</summary><p>Details body</p></details><div role="checkbox" tabindex="0" aria-checked="false">Custom control</div><!-- /wp:html -->'
		);
		const firstParagraph = editor.canvas.getByText( 'Alpha', {
			exact: true,
		} );
		await firstParagraph.click();
		const details = editor.canvas.locator( 'details' );
		await expect( details ).not.toHaveAttribute( 'open', '' );
		await editor.canvas
			.locator( 'summary' )
			.click( { modifiers: [ 'ControlOrMeta' ] } );
		await expect( details ).toHaveAttribute( 'open', '' );
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toHaveLength( 1 );

		await firstParagraph.click();
		const customControl = editor.canvas.getByRole( 'checkbox', {
			name: 'Custom control',
		} );
		await customControl.click( { modifiers: [ 'ControlOrMeta' ] } );
		await expect( customControl ).toBeFocused();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toHaveLength( 1 );
	} );

	test( 'preserves selection when interacting with the toolbar and inspector', async ( {
		editor,
		page,
		multiBlockSelectionUtils,
	} ) => {
		await editor.setContent(
			'<!-- wp:paragraph --><p>Alpha</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>Bravo</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>Charlie</p><!-- /wp:paragraph -->'
		);
		await editor.canvas.getByText( 'Alpha', { exact: true } ).click();
		await editor.canvas
			.getByText( 'Charlie', { exact: true } )
			.click( { modifiers: [ 'ControlOrMeta' ] } );
		await editor.openDocumentSettingsSidebar();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 3 ] );
		const toolbar = page.getByRole( 'toolbar', { name: 'Block tools' } );
		await toolbar
			.getByRole( 'button', { name: 'Align text', exact: true } )
			.click();
		await page
			.getByRole( 'menuitemradio', {
				name: 'Align text right',
				exact: true,
			} )
			.click();
		await expect
			.poll( async () =>
				( await editor.getBlocks() ).map(
					( block ) => block.attributes.style?.typography?.textAlign
				)
			)
			.toEqual( [ 'right', undefined, 'right' ] );
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 3 ] );
	} );

	test( 'undoes duplication across multiple parents in one step', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/group',
			innerBlocks: [
				{ name: 'core/paragraph', attributes: { content: 'Alpha' } },
				{ name: 'core/paragraph', attributes: { content: 'Bravo' } },
			],
		} );
		await editor.insertBlock( {
			name: 'core/group',
			innerBlocks: [
				{ name: 'core/paragraph', attributes: { content: 'Charlie' } },
			],
		} );
		const before = await editor.getBlocks();
		await editor.canvas.getByText( 'Alpha', { exact: true } ).click();
		await editor.canvas
			.getByText( 'Charlie', { exact: true } )
			.click( { modifiers: [ 'ControlOrMeta' ] } );
		await pageUtils.pressKeys( 'primary+shift+d' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				innerBlocks: [
					{ attributes: { content: 'Alpha' } },
					{ attributes: { content: 'Alpha' } },
					{ attributes: { content: 'Bravo' } },
				],
			},
			{
				innerBlocks: [
					{ attributes: { content: 'Charlie' } },
					{ attributes: { content: 'Charlie' } },
				],
			},
		] );
		await page.getByRole( 'button', { name: 'Undo', exact: true } ).click();
		await expect.poll( editor.getBlocks ).toEqual( before );
	} );

	test( 'undoes and redoes mutations without restoring stale selected IDs', async ( {
		editor,
		page,
		pageUtils,
		multiBlockSelectionUtils,
	} ) => {
		await editor.setContent(
			'<!-- wp:paragraph --><p>Alpha</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>Bravo</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>Charlie</p><!-- /wp:paragraph -->'
		);
		await editor.canvas.getByText( 'Alpha', { exact: true } ).click();
		await editor.canvas
			.getByText( 'Charlie', { exact: true } )
			.click( { modifiers: [ 'ControlOrMeta' ] } );
		await pageUtils.pressKeys( 'primary+shift+d' );
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 2, 5 ] );
		await page.getByRole( 'button', { name: 'Undo', exact: true } ).click();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 3 ] );
		await page.getByRole( 'button', { name: 'Redo', exact: true } ).click();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 2, 5 ] );
	} );

	test( 'should select with double ctrl+a and speak', async ( {
		page,
		editor,
		pageUtils,
		multiBlockSelectionUtils,
	} ) => {
		for ( let i = 1; i <= 3; i += 1 ) {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: `${ i }` },
			} );
		}

		// Multiselect via keyboard.
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+a' );

		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 2, 3 ] );

		await expect( page.locator( '[aria-live="assertive"]' ) ).toHaveText(
			'3 blocks selected.'
		);
	} );

	test( 'should disclose the blocks nested in selected blocks', async ( {
		page,
		editor,
		pageUtils,
		multiBlockSelectionUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/group',
			innerBlocks: [
				{
					name: 'core/paragraph',
					attributes: { content: 'inner one' },
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'inner two' },
				},
			],
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'outer' },
		} );

		await editor.canvas.getByText( 'outer' ).click();
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+a' );

		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 4 ] );

		await expect( page.locator( '[aria-live="assertive"]' ) ).toHaveText(
			'2 blocks selected, 4 including nested blocks.'
		);

		await editor.openDocumentSettingsSidebar();
		await expect(
			page.locator( '.block-editor-multi-selection-inspector__card' )
		).toContainText( '2 Blocks' );
		await expect(
			page.locator( '.block-editor-multi-selection-inspector__card' )
		).toContainText( '4 including nested blocks' );
	} );

	// See #14448: an incorrect buffer may trigger multi-selection too soon.
	test( 'should only trigger multi-selection when at the end (-webkit)', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		// Create a paragraph with four lines.
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '1.<br>2.<br>3.<br>4.' },
		} );
		// Create a second block and focus it.
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '' },
		} );
		await editor.canvas
			.getByRole( 'document', { name: 'Empty block' } )
			.click();
		// Move to the middle of the first line.
		await pageUtils.pressKeys( 'ArrowUp', { times: 4 } );
		await page.keyboard.press( 'ArrowRight' );
		// Select mid line one to mid line four.
		await pageUtils.pressKeys( 'Shift+ArrowDown', { times: 3, delay: 50 } );
		// Delete the text to see if the selection was correct.
		await page.keyboard.press( 'Backspace' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: '1.' } },
			{ name: 'core/paragraph', attributes: { content: '' } },
		] );
	} );

	test( 'should use selection direction to determine vertical edge', async ( {
		page,
		editor,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( '1' );
		await page.keyboard.press( 'Shift+Enter' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '3' );
		await page.keyboard.press( 'ArrowUp' );
		await page.keyboard.type( '2' );

		await page.keyboard.press( 'Shift+ArrowUp' );
		await page.keyboard.press( 'Shift+ArrowDown' );

		// Should type at the end of the paragraph.
		await page.keyboard.type( '|' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: '1<br>2|' } },
			{ name: 'core/paragraph', attributes: { content: '3' } },
		] );
	} );

	test( 'should always expand single line selection', async ( {
		page,
		editor,
		multiBlockSelectionUtils,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '12' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'Shift+ArrowLeft' );
		await page.keyboard.press( 'Shift+ArrowUp' );
		await expect( multiBlockSelectionUtils.assertNativeSelection ).toPass();

		await page.keyboard.press( 'Backspace' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '2' },
			},
		] );
	} );

	test( 'should allow selecting outer edge if there is no sibling block', async ( {
		page,
		editor,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( '1' );
		await page.keyboard.press( 'Shift+ArrowUp' );
		// This should replace the content.
		await page.keyboard.type( '2' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '2' },
			},
		] );
	} );

	test( 'should select and deselect with shift and arrow keys', async ( {
		page,
		editor,
		multiBlockSelectionUtils,
	} ) => {
		for ( let i = 1; i <= 5; i += 1 ) {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: `${ i }` },
			} );
		}
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: '3' } )
			.click();

		await page.keyboard.press( 'Shift+ArrowDown' );
		await expect( multiBlockSelectionUtils.assertNativeSelection ).toPass();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 3, 4 ] );

		await page.keyboard.press( 'Shift+ArrowDown' );
		await expect( multiBlockSelectionUtils.assertNativeSelection ).toPass();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 3, 4, 5 ] );

		await page.keyboard.press( 'Shift+ArrowUp' );
		await expect( multiBlockSelectionUtils.assertNativeSelection ).toPass();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 3, 4 ] );

		await page.keyboard.press( 'Shift+ArrowUp' );
		await expect( multiBlockSelectionUtils.assertNativeSelection ).toPass();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 3 ] );

		await page.keyboard.press( 'Shift+ArrowUp' );
		await expect( multiBlockSelectionUtils.assertNativeSelection ).toPass();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 2, 3 ] );

		await page.keyboard.press( 'Shift+ArrowUp' );
		await expect( multiBlockSelectionUtils.assertNativeSelection ).toPass();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 2, 3 ] );

		await page.keyboard.press( 'Shift+ArrowDown' );
		await expect( multiBlockSelectionUtils.assertNativeSelection ).toPass();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 2, 3 ] );

		await page.keyboard.press( 'Shift+ArrowDown' );
		await expect( multiBlockSelectionUtils.assertNativeSelection ).toPass();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 3 ] );
	} );

	test( 'should keep the selection when stepping out with Escape', async ( {
		page,
		editor,
		pageUtils,
		multiBlockSelectionUtils,
	} ) => {
		for ( let i = 1; i <= 3; i += 1 ) {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: `${ i }` },
			} );
		}
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+a' );

		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 2, 3 ] );

		// Escape steps out of the canvas onto its stop without removing the
		// selection.
		await page.keyboard.press( 'Escape' );

		await expect(
			page.getByRole( 'button', { name: 'Editor canvas' } )
		).toBeFocused();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 2, 3 ] );

		// Enter returns to the selection.
		await page.keyboard.press( 'Enter' );

		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 2, 3 ] );
	} );

	test( 'should keep the editing host semantics across a cross-block selection', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( '1' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '2' );

		// The wrapper hosts editing for the selected block: it must present
		// as a named multiline textbox for as long as it is the editing
		// host, including while a selection crosses blocks.
		const host = editor.canvas.locator( 'body' );
		await expect( host ).toHaveAttribute( 'contenteditable', 'true' );
		await expect( host ).toHaveAttribute( 'role', 'textbox' );
		await expect( host ).toHaveAttribute( 'aria-multiline', 'true' );
		await expect( host ).toHaveAttribute( 'aria-label', 'Editor canvas' );

		// Extend the selection across blocks: the host semantics remain.
		await pageUtils.pressKeys( 'shift+ArrowUp' );
		await expect
			.poll( () =>
				page.evaluate( () =>
					window.wp.data
						.select( 'core/block-editor' )
						.hasMultiSelection()
				)
			)
			.toBe( true );
		await expect( host ).toHaveAttribute( 'contenteditable', 'true' );
		await expect( host ).toHaveAttribute( 'role', 'textbox' );
		await expect( host ).toHaveAttribute( 'aria-multiline', 'true' );
		await expect( host ).toHaveAttribute(
			'aria-label',
			'Multiple selected blocks'
		);

		// Collapse into a block: the block still hosts, so the semantics
		// remain and the generic host name returns.
		await page.keyboard.press( 'ArrowLeft' );
		await expect( host ).toHaveAttribute( 'contenteditable', 'true' );
		await expect( host ).toHaveAttribute( 'role', 'textbox' );
		await expect( host ).toHaveAttribute( 'aria-label', 'Editor canvas' );

		// Move to the post title: the editability and the textbox semantics
		// are removed together.
		await editor.canvas
			.getByRole( 'textbox', { name: 'Add title' } )
			.click();
		await expect( host ).toHaveAttribute( 'contenteditable', 'false' );
		await expect( host ).not.toHaveAttribute( 'role' );
		await expect( host ).not.toHaveAttribute( 'aria-multiline' );
		await expect( host ).not.toHaveAttribute( 'aria-label' );
	} );

	test( 'should select with shift + click', async ( {
		page,
		editor,
		multiBlockSelectionUtils,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( '1' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '2' );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: '1' } )
			.click( { modifiers: [ 'Shift' ] } );

		await expect( multiBlockSelectionUtils.assertNativeSelection ).toPass();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 2 ] );

		// Group the blocks and test that multiselection also works for nested
		// blocks. Checks for regressions of
		// https://github.com/WordPress/gutenberg/issues/32056
		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Group' } )
			.click();
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: '1' } )
			.click();
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: '2' } )
			.click( { modifiers: [ 'Shift' ] } );

		await expect( multiBlockSelectionUtils.assertNativeSelection ).toPass();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 2, 3 ] );
	} );

	// @see https://github.com/WordPress/gutenberg/issues/34118
	test( 'should properly select a single block even if `shift` was held for the selection', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'test' },
		} );

		await editor.saveDraft();
		await page.reload();

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.click( { modifiers: [ 'Shift' ] } );
		await pageUtils.pressKeys( 'primary+a' );
		await page.keyboard.type( 'new content' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'new content' },
			},
		] );
	} );

	test( 'should properly select multiple blocks if selected nested blocks belong to different parent (-webkit)', async ( {
		editor,
		multiBlockSelectionUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/group',
			innerBlocks: [
				{ name: 'core/paragraph', attributes: { content: 'first' } },
				{ name: 'core/paragraph', attributes: { content: 'group' } },
			],
		} );
		await editor.insertBlock( {
			name: 'core/group',
			innerBlocks: [
				{ name: 'core/paragraph', attributes: { content: 'second' } },
				{ name: 'core/paragraph', attributes: { content: 'group' } },
			],
		} );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'group' } )
			.nth( 1 )
			.click();
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'first' } )
			.click( { modifiers: [ 'Shift' ] } );

		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 4 ] );
	} );

	test( 'should properly select part of nested rich text block while holding shift', async ( {
		page,
		editor,
	} ) => {
		await editor.insertBlock( {
			name: 'core/group',
			innerBlocks: [
				{
					name: 'core/paragraph',
					attributes: { content: 'rich text in group' },
				},
			],
		} );

		const paragraphBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		const { height } = await paragraphBlock.boundingBox();
		// Click 1px inside the left edge, not on it: when the paragraph sits
		// on a fractional pixel, a click on its exact edge can land on the
		// parent instead. The caret still goes before the first character.
		await paragraphBlock.click( { position: { x: 1, y: height / 2 } } );
		await paragraphBlock.click( {
			position: { x: 25, y: height / 2 },
			modifiers: [ 'Shift' ],
		} );
		await page.keyboard.type( 'hi' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/group',
				innerBlocks: [
					{
						name: 'core/paragraph',
						attributes: { content: 'hih text in group' },
					},
				],
			},
		] );
	} );

	test( 'should select by dragging', async ( {
		page,
		editor,
		multiBlockSelectionUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '1' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '2' },
		} );
		// Put the caret in the first paragraph, so moving the mouse shows the
		// block toolbar above it, not over the paragraph the drag starts in.
		await page.keyboard.press( 'ArrowUp' );

		const [ paragraph1, paragraph2 ] = await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.all();

		await paragraph1.hover();
		await page.mouse.down();
		await paragraph2.hover();
		await page.mouse.up();

		await expect( multiBlockSelectionUtils.assertNativeSelection ).toPass();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 2 ] );
	} );

	test( 'should select by dragging into nested block', async ( {
		page,
		editor,
		multiBlockSelectionUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '1' },
		} );
		await editor.insertBlock( {
			name: 'core/group',
			innerBlocks: [
				{
					name: 'core/paragraph',
					attributes: { content: '2' },
				},
			],
		} );
		// Put the caret in the first paragraph, so moving the mouse shows the
		// block toolbar above it, not over the paragraph the drag starts in.
		await page.keyboard.press( 'ArrowUp' );

		const [ paragraph1, paragraph2 ] = await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.all();

		await paragraph1.hover();
		await page.mouse.down();
		await paragraph2.hover();
		await page.mouse.up();

		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 2 ] );
	} );

	test( 'should cut and paste', async ( { page, editor, pageUtils } ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '1' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '2' },
		} );

		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+x' );

		await expect.poll( editor.getBlocks ).toEqual( [] );

		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: '1' } },
			{ name: 'core/paragraph', attributes: { content: '2‸' } },
		] );
	} );

	test( 'should copy and paste', async ( { page, editor, pageUtils } ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'first paragraph' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'second paragraph' },
		} );

		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+c' );

		await page.keyboard.press( 'Backspace' );
		await expect
			.poll( editor.getBlocks, 'should select all blocks after copying' )
			.toEqual( [] );

		await pageUtils.pressKeys( 'primary+v' );
		await expect
			.poll( editor.getBlocks, 'should copy and paste multiple blocks' )
			.toMatchObject( [
				{ attributes: { content: 'first paragraph' } },
				{ attributes: { content: 'second paragraph' } },
			] );

		await page.keyboard.type( '|' );
		await expect
			.poll(
				editor.getBlocks,
				'should place the caret at the end of last pasted paragraph'
			)
			.toMatchObject( [
				{ attributes: { content: 'first paragraph' } },
				{ attributes: { content: 'second paragraph|' } },
			] );

		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+v' );
		await page.keyboard.type( '|' );
		await expect
			.poll( editor.getBlocks, 'should replace blocks' )
			.toMatchObject( [
				{ attributes: { content: 'first paragraph' } },
				{ attributes: { content: 'second paragraph|' } },
			] );
		await page.keyboard.press( 'Backspace' );

		await pageUtils.pressKeys( 'ArrowLeft', { times: 3 } );
		await pageUtils.pressKeys( 'primary+v' );
		await page.keyboard.type( '|' );
		await expect
			.poll( editor.getBlocks, 'should paste mid-block' )
			.toMatchObject( [
				{ attributes: { content: 'first paragraph' } },
				{ attributes: { content: 'second paragrfirst paragraph' } },
				{ attributes: { content: 'second paragraph|aph' } },
			] );
	} );

	// Regression test for https://github.com/WordPress/gutenberg/issues/53774.
	// This test MUST fail when these lines are removed:
	// https://github.com/WordPress/gutenberg/blob/59bbbc23f099c7505046cf15f803c9ca8acddb06/packages/block-editor/src/components/rich-text/index.tsx#L655-L656
	test( 'should cut a partial selection after right-clicking it', async ( {
		editor,
		page,
		pageUtils,
		multiBlockSelectionUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'first block' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'second block' },
		} );
		await page.keyboard.press( 'Home' );
		await pageUtils.pressKeys( 'ArrowRight', { times: 6 } );
		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 9 } );
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 2 ] );

		// Right-click the selected "ck" in the first block to open the context menu.
		const first = editor.canvas.getByText( 'first block', { exact: true } );
		const position = await first.evaluate( ( element ) => {
			const range = element.ownerDocument.createRange();
			range.setStart( element.firstChild, 9 );
			range.setEnd( element.firstChild, 11 );
			const text = range.getBoundingClientRect();
			const box = element.getBoundingClientRect();
			return {
				x: text.x - box.x + text.width / 2,
				y: text.y - box.y + text.height / 2,
			};
		} );
		await first.click( { button: 'right', position } );
		await pageUtils.pressKeys( 'primary+x' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'first blo block' },
			},
		] );
	} );

	// This test MUST fail when this line is removed:
	// https://github.com/WordPress/gutenberg/blob/eb2bb1d3456ea98db74b4518e3394ed6aed9e79f/packages/block-editor/src/components/writing-flow/use-drag-selection.js#L68
	test( 'should return original focus after failed multi selection attempt', async ( {
		page,
		editor,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '12' );
		await page.keyboard.press( 'ArrowLeft' );

		const [ coord1, coord2 ] = await editor.canvas
			.locator( ':root' )
			.evaluate( () => {
				const selection = window.getSelection();

				if ( ! selection.rangeCount ) {
					return;
				}

				const range = selection.getRangeAt( 0 );
				const rect1 = range.getClientRects()[ 0 ];
				const element = document.querySelector(
					'[data-type="core/paragraph"]'
				);
				const rect2 = element.getBoundingClientRect();
				const iframeOffset =
					window.frameElement.getBoundingClientRect();

				return [
					{
						x: iframeOffset.x + rect1.x,
						y: iframeOffset.y + rect1.y + rect1.height / 2,
					},
					{
						// Move a bit outside the paragraph.
						x: iframeOffset.x + rect2.x - 5,
						y: iframeOffset.y + rect2.y + rect2.height / 2,
					},
				];
			} );

		await page.mouse.click( coord1.x, coord1.y );
		await page.mouse.down();
		await page.mouse.move( coord2.x, coord2.y, { steps: 10 } );
		// Simulate moving once in and out of the paragraph.
		// Fixes https://github.com/WordPress/gutenberg/issues/48747.
		await page.mouse.move( coord1.x, coord1.y, { steps: 10 } );
		await page.mouse.move( coord2.x, coord2.y, { steps: 10 } );
		await page.mouse.up();

		// Wait for:
		// https://github.com/WordPress/gutenberg/blob/eb2bb1d3456ea98db74b4518e3394ed6aed9e79f/packages/block-editor/src/components/writing-flow/use-drag-selection.js#L47
		await page.evaluate(
			() => new Promise( window.requestAnimationFrame )
		);

		// Only "1" should be deleted.
		await page.keyboard.press( 'Backspace' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '2' },
			},
		] );
	} );

	test( 'should keep correct selection when dragging outside block', async ( {
		page,
		editor,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '123' );
		await page.keyboard.press( 'ArrowLeft' );

		const coord2 = await editor.canvas.locator( ':root' ).evaluate( () => {
			const selection = window.getSelection();
			const range = selection.getRangeAt( 0 );
			const rect1 = range.getClientRects()[ 0 ];
			const iframeOffset = window.frameElement.getBoundingClientRect();
			return {
				x: iframeOffset.x + rect1.x,
				y: iframeOffset.y + rect1.y + rect1.height / 2,
			};
		} );

		await page.keyboard.press( 'ArrowLeft' );

		const coord1 = await editor.canvas.locator( ':root' ).evaluate( () => {
			const selection = window.getSelection();
			const range = selection.getRangeAt( 0 );
			const rect1 = range.getClientRects()[ 0 ];
			const iframeOffset = window.frameElement.getBoundingClientRect();

			return {
				x: iframeOffset.x + rect1.x,
				y: iframeOffset.y + rect1.y + rect1.height / 2,
			};
		} );

		const coord3Y = await editor.canvas.locator( ':root' ).evaluate( () => {
			const element = document.querySelector(
				'[data-type="core/paragraph"]'
			);
			const rect2 = element.getBoundingClientRect();
			const iframeOffset = window.frameElement.getBoundingClientRect();
			// Move a bit outside the paragraph, downwards.
			return iframeOffset.y + rect2.y + rect2.height + 5;
		} );

		await page.mouse.click( coord1.x, coord1.y );
		await page.mouse.down();
		await page.mouse.move( coord2.x, coord2.y, { steps: 10 } );
		await page.mouse.move( coord2.x, coord3Y, { steps: 10 } );
		await page.mouse.up();

		// Wait for:
		// https://github.com/WordPress/gutenberg/blob/eb2bb1d3456ea98db74b4518e3394ed6aed9e79f/packages/block-editor/src/components/writing-flow/use-drag-selection.js#L47
		await page.evaluate(
			() => new Promise( window.requestAnimationFrame )
		);

		// "23" should be deleted.
		await page.keyboard.press( 'Backspace' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '1' },
			},
		] );
	} );

	test( 'should preserve dragged selection on move', async ( {
		page,
		editor,
		multiBlockSelectionUtils,
	} ) => {
		for ( let i = 1; i <= 3; i += 1 ) {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: `${ i }` },
			} );
		}

		const [ , paragraph2, paragraph3 ] = await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.all();

		// Focus the last paragraph block and hide the block toolbar.
		await paragraph3.click();
		await page.keyboard.press( 'ArrowRight' );

		await paragraph3.hover();
		await page.mouse.down();
		await paragraph2.hover();
		await page.mouse.up();

		await expect( multiBlockSelectionUtils.assertNativeSelection ).toPass();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 2, 3 ] );

		await editor.showBlockToolbar();
		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Move up' } )
			.click();

		await expect( multiBlockSelectionUtils.assertNativeSelection ).toPass();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 2 ] );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: '2' } },
			{ name: 'core/paragraph', attributes: { content: '3' } },
			{ name: 'core/paragraph', attributes: { content: '1' } },
		] );
	} );

	test( 'should clear selection when clicking next to blocks', async ( {
		page,
		editor,
		multiBlockSelectionUtils,
	} ) => {
		await editor.canvas
			.getByRole( 'document', {
				name: 'Add default block',
			} )
			.click();
		await page.keyboard.type( '1' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '2' );
		await page.keyboard.press( 'Shift+ArrowUp' );
		await expect( multiBlockSelectionUtils.assertNativeSelection ).toPass();
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 2 ] );

		const paragraph1 = editor.canvas
			.getByRole( 'document', {
				name: 'Block: Paragraph',
			} )
			.filter( { hasText: '1' } );
		// For some reason in Chrome it requires two clicks, even though it
		// doesn't when testing manually.
		await paragraph1.click( {
			position: { x: -1, y: 0 },
			// Use force since it's outside the bounding box of the element.
			force: true,
		} );
		await paragraph1.click( {
			position: { x: -1, y: 0 },
			// Use force since it's outside the bounding box of the element.
			force: true,
		} );

		await expect
			.poll( () =>
				page.evaluate( () => window.getSelection().rangeCount )
			)
			.toBe( 0 );
		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [] );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: '1' } },
			{ name: 'core/paragraph', attributes: { content: '2' } },
		] );
	} );

	test( 'should set attributes for multiple paragraphs', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		for ( let i = 1; i <= 2; i += 1 ) {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: `${ i }` },
			} );
		}
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+a' );

		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Align text' } )
			.click();
		await page
			.getByRole( 'menu', { name: 'Align text' } )
			.getByRole( 'menuitemradio', { name: 'Align text center' } )
			.click();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				attributes: {
					style: { typography: { textAlign: 'center' } },
					content: '1',
				},
			},
			{
				attributes: {
					style: { typography: { textAlign: 'center' } },
					content: '2',
				},
			},
		] );
	} );

	// Previously we would unexpectedly duplicate the block on Enter.
	test( 'should not multi select single block', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( '1' );

		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+a' );
		await page.keyboard.press( 'Enter' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: '' } },
			{ name: 'core/paragraph', attributes: { content: '' } },
		] );
	} );

	test( 'should select a single paragraph on triple click', async ( {
		page,
		editor,
		multiBlockSelectionUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'One two three' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Second' },
		} );

		// Move the caret into the first paragraph so its block toolbar
		// repositions above it and stops overlapping the text.
		await page.keyboard.press( 'ArrowUp' );

		// Triple click selects the paragraph. The browser extends the forward
		// selection into the next block at offset 0; that overshoot must not
		// collapse the selection or extend it into the next block.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first()
			.click( { clickCount: 3 } );

		// Only the first paragraph is selected, not a multi-block selection
		// reaching into the second.
		await expect
			.poll( multiBlockSelectionUtils.getSelectedBlocks )
			.toMatchObject( [ { name: 'core/paragraph' } ] );

		// The whole paragraph is selected (not collapsed), so typing replaces
		// its content.
		await page.keyboard.type( 'a' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'a' } },
			{ name: 'core/paragraph', attributes: { content: 'Second' } },
		] );
	} );

	test( 'should select a single list item with a link on triple click', async ( {
		page,
		editor,
		multiBlockSelectionUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/list',
			innerBlocks: [
				{
					name: 'core/list-item',
					attributes: { content: 'One <a href="#">two</a> three' },
				},
				{
					name: 'core/list-item',
					attributes: { content: 'Second' },
				},
			],
		} );

		// The browser extends the forward selection to offset 0 of the next
		// list item's rich text, which has no previous sibling in its block.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: List item' } )
			.first()
			.getByText( 'One' )
			.click( { clickCount: 3 } );

		await expect
			.poll( multiBlockSelectionUtils.getSelectedBlocks )
			.toMatchObject( [ { name: 'core/list-item' } ] );

		await page.keyboard.type( 'a' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/list',
				innerBlocks: [
					{
						name: 'core/list-item',
						attributes: { content: 'a' },
					},
					{
						name: 'core/list-item',
						attributes: { content: 'Second' },
					},
				],
			},
		] );
	} );

	test( 'should place the caret at the click inside a multi block selection', async ( {
		page,
		editor,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'One two three' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Second' },
		} );

		const box = await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first()
			.boundingBox();
		// Click past the text so the caret lands at the end.
		await page.mouse.click( box.x + box.width - 4, box.y + box.height / 2 );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'Shift+ArrowDown' );
		await expect
			.poll( () =>
				page.evaluate( () => {
					const { getSelectionStart, getSelectionEnd } =
						window.wp.data.select( 'core/block-editor' );
					return [ getSelectionStart(), getSelectionEnd() ].map(
						( { offset } ) => offset
					);
				} )
			)
			.toEqual( [ 11, 6 ] );

		// Selecting the first block must not keep the start offset without
		// an end, which would set the caret at the start of the block.
		await page.mouse.click( box.x + box.width - 4, box.y + box.height / 2 );
		await page.keyboard.type( 'a' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'One two threea' },
			},
			{ name: 'core/paragraph', attributes: { content: 'Second' } },
		] );
	} );

	test( 'should select by dragging from inside a multi block selection', async ( {
		page,
		editor,
	} ) => {
		for ( const content of [ 'One two three', 'Second', 'Third' ] ) {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content },
			} );
		}

		const box = await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph', exact: true } )
			.first()
			.boundingBox();
		// Click past the text so the caret lands at the end.
		await page.mouse.click( box.x + box.width - 4, box.y + box.height / 2 );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'Shift+ArrowDown' );
		await expect
			.poll( () =>
				page.evaluate( () => {
					const { getSelectionStart, getSelectionEnd } =
						window.wp.data.select( 'core/block-editor' );
					return [ getSelectionStart(), getSelectionEnd() ].map(
						( { offset } ) => offset
					);
				} )
			)
			.toEqual( [ 11, 6 ] );

		// Press inside the selection, after the "S" of "Second", and drag
		// past the end of "Third".
		const second = await editor.canvas
			.getByText( 'Second', { exact: true } )
			.boundingBox();
		const third = await editor.canvas
			.getByText( 'Third', { exact: true } )
			.boundingBox();
		await page.mouse.move( second.x + 10, second.y + second.height / 2 );
		await page.mouse.down();
		await page.mouse.move(
			third.x + third.width + 2,
			third.y + third.height / 2,
			{ steps: 10 }
		);
		await page.mouse.up();
		await expect
			.poll( () =>
				page.evaluate( () => {
					const {
						getSelectionStart,
						getSelectionEnd,
						getBlockIndex,
					} = window.wp.data.select( 'core/block-editor' );
					return [ getSelectionStart(), getSelectionEnd() ].map(
						( { clientId, attributeKey, offset } ) => [
							getBlockIndex( clientId ),
							attributeKey,
							offset,
						]
					);
				} )
			)
			.toEqual( [
				[ 1, 'content', 1 ],
				[ 2, 'content', 5 ],
			] );
	} );

	test( 'should select the whole paragraph on triple click', async ( {
		page,
		editor,
		multiBlockSelectionUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'One two three' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Second' },
		} );
		await page.evaluate( () =>
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock()
		);

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first()
			.click( { clickCount: 3 } );

		await expect
			.poll( multiBlockSelectionUtils.getSelectedBlocks )
			.toMatchObject( [
				{
					name: 'core/paragraph',
					attributes: { content: 'One two three' },
				},
			] );

		// The store selection spans the whole paragraph, not collapsed and
		// not extended into the next block (some browsers report the
		// selection boundary in the next element at offset 0).
		await expect
			.poll( () =>
				page.evaluate( () => {
					const { getSelectionStart, getSelectionEnd } =
						window.wp.data.select( 'core/block-editor' );
					return {
						startOffset: getSelectionStart().offset,
						endOffset: getSelectionEnd().offset,
					};
				} )
			)
			.toEqual( {
				startOffset: 0,
				endOffset: 'One two three'.length,
			} );

		// Typing replaces the selection.
		await page.keyboard.type( 'x' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'x' } },
			{ name: 'core/paragraph', attributes: { content: 'Second' } },
		] );
	} );

	test( 'should gradually multi-select', async ( {
		page,
		editor,
		pageUtils,
		multiBlockSelectionUtils,
	} ) => {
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
						{
							name: 'core/paragraph',
							attributes: { content: '2' },
						},
					],
				},
				{ name: 'core/column' },
			],
		} );
		// Focus the last paragraph block.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.nth( 1 )
			.click();

		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+a' );

		await expect
			.poll( multiBlockSelectionUtils.getSelectedBlocks )
			.toMatchObject( [
				{ name: 'core/paragraph' },
				{ name: 'core/paragraph' },
			] );

		await pageUtils.pressKeys( 'primary+a' );

		await expect
			.poll( multiBlockSelectionUtils.getSelectedBlocks )
			.toMatchObject( [ { name: 'core/column' } ] );

		await pageUtils.pressKeys( 'primary+a' );

		await expect
			.poll( multiBlockSelectionUtils.getSelectedBlocks )
			.toMatchObject( [
				{ name: 'core/column' },
				{ name: 'core/column' },
			] );

		await page.keyboard.press( 'Backspace' );

		// Expect the columns block to be deleted along with its emptied
		// columns.
		await expect.poll( editor.getBlocks ).toEqual( [] );
	} );

	test( 'should multi-select from within the list block', async ( {
		editor,
		pageUtils,
		multiBlockSelectionUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '1' },
		} );
		await editor.insertBlock( {
			name: 'core/list',
			innerBlocks: [
				{
					name: 'core/list-item',
					attributes: { content: '1' },
				},
			],
		} );
		// Focus on the list item.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: List item' } )
			.getByRole( 'textbox' )
			.click();

		await pageUtils.pressKeys( 'primary+a' );
		await expect
			.poll( multiBlockSelectionUtils.getSelectedBlocks )
			.toMatchObject( [ { name: 'core/list-item' } ] );

		await pageUtils.pressKeys( 'primary+a' );
		await expect
			.poll( multiBlockSelectionUtils.getSelectedBlocks )
			.toMatchObject( [ { name: 'core/list' } ] );

		await pageUtils.pressKeys( 'primary+a' );
		await expect
			.poll( multiBlockSelectionUtils.getSelectedBlocks )
			.toMatchObject( [
				{ name: 'core/paragraph' },
				{ name: 'core/list' },
			] );
	} );

	test( 'should select title if the cursor is on title', async ( {
		editor,
		pageUtils,
		multiBlockSelectionUtils,
	} ) => {
		for ( let i = 1; i <= 2; i += 1 ) {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: `${ i }` },
			} );
		}

		await editor.canvas
			.getByRole( 'textbox', { name: 'Add title' } )
			.type( 'Post title' );

		await pageUtils.pressKeys( 'primary+a' );

		await expect
			.poll( multiBlockSelectionUtils.getSelectedBlocks )
			.toEqual( [] );
		await expect
			.poll( () =>
				editor.canvas
					.locator( ':root' )
					.evaluate( () => window.getSelection().toString() )
			)
			.toBe( 'Post title' );
	} );

	test( 'should multi-select in the ListView component with shift + click', async ( {
		page,
		editor,
		multiBlockSelectionUtils,
		pageUtils,
	} ) => {
		for ( let i = 1; i <= 4; i += 1 ) {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: `${ i }` },
			} );
		}

		await page
			.getByRole( 'toolbar', { name: 'Document tools' } )
			.getByRole( 'button', { name: 'Document Overview' } )
			.click();

		const listView = page.getByRole( 'treegrid', {
			name: 'Block navigation structure',
		} );
		const navButtons = listView.getByRole( 'link', {
			name: 'Paragraph',
		} );

		await navButtons.nth( 1 ).click();
		await expect
			.poll(
				multiBlockSelectionUtils.getSelectedFlatIndices,
				'Clicking on the second list item should result in the second block being selected.'
			)
			.toEqual( [ 2 ] );

		await navButtons.nth( 3 ).click( { modifiers: [ 'Shift' ] } );
		await expect
			.poll(
				multiBlockSelectionUtils.getSelectedFlatIndices,
				'Shift clicking the fourth list item should result in blocks 2 through 4 being selected.'
			)
			.toEqual( [ 2, 3, 4 ] );

		await navButtons.nth( 0 ).click( { modifiers: [ 'Shift' ] } );
		await expect
			.poll(
				multiBlockSelectionUtils.getSelectedFlatIndices,
				'With the shift key still held down, clicking the first block should result in the first two blocks being selected.'
			)
			.toEqual( [ 1, 2 ] );

		await navButtons.nth( 3 ).click();
		await expect
			.poll(
				multiBlockSelectionUtils.getSelectedFlatIndices,
				'With the shift key up, clicking the fourth block should result in only that block being selected.'
			)
			.toEqual( [ 4 ] );

		// Move focus to the list view link to prepare for the keyboard navigation.
		await navButtons.nth( 3 ).click();
		await expect( navButtons.nth( 3 ) ).toBeFocused();
		// Press Up twice to highlight the second block.
		await pageUtils.pressKeys( 'ArrowUp', { times: 2 } );

		await page.keyboard.press( 'Shift+ArrowDown' );
		await expect
			.poll(
				multiBlockSelectionUtils.getSelectedFlatIndices,
				'Shift + press Down to select the 2nd and 3rd blocks.'
			)
			.toEqual( [ 2, 3 ] );

		await page.keyboard.press( 'Shift+ArrowDown' );
		await expect
			.poll(
				multiBlockSelectionUtils.getSelectedFlatIndices,
				'Press Down once more to also select the 4th block.'
			)
			.toEqual( [ 2, 3, 4 ] );

		await pageUtils.pressKeys( 'Shift+ArrowUp', { times: 3 } );
		await expect
			.poll(
				multiBlockSelectionUtils.getSelectedFlatIndices,
				'Press Up three times to adjust the selection to only include the first two blocks.'
			)
			.toEqual( [ 1, 2 ] );

		// Navigate to the bottom of the list of blocks.
		await pageUtils.pressKeys( 'ArrowDown', { times: 3 } );

		// This tests that shift selecting blocks by keyboard that are not adjacent
		// to an existing selection resets the selection.
		await page.keyboard.press( 'Shift+ArrowUp' );
		await expect
			.poll(
				multiBlockSelectionUtils.getSelectedFlatIndices,
				'Shift + press UP to select the 3rd and 4th blocks.'
			)
			.toEqual( [ 3, 4 ] );
	} );

	test( 'should forward delete across blocks', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '1[' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '.' },
		} );
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { level: 2, content: ']2' },
		} );
		// Focus the heading block.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Heading' } )
			.click();

		await page.keyboard.press( 'ArrowLeft' );
		// Select everything between [].
		// Delay ensures selection can catch up.
		await pageUtils.pressKeys( 'Shift+ArrowLeft', {
			times: 5,
			delay: 50,
		} );

		await page.keyboard.press( 'Delete' );

		// Ensure selection is in the correct place.
		await page.keyboard.type( '|' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/heading',
				attributes: { level: 2, content: '1|2' },
			},
		] );
	} );

	test( 'should write over selection (-firefox)', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( '1[' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( ']2' );
		await page.keyboard.press( 'ArrowLeft' );
		// Select everything between [].
		// Delay ensures selection can catch up.
		await pageUtils.pressKeys( 'Shift+ArrowLeft', {
			times: 3,
			delay: 50,
		} );

		// Ensure selection is in the correct place.
		await page.keyboard.type( '|' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '1|2' },
			},
		] );
	} );

	test( 'should write over selection (-chromium, -webkit, @firefox)', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( '1[' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( ']2' );
		await page.keyboard.press( 'ArrowLeft' );
		// Select everything between [].
		await pageUtils.pressKeys( 'Shift+ArrowLeft', { times: 3, delay: 50 } );

		// Ensure selection is in the correct place.
		await page.keyboard.type( '|' );
		// For some reason, this works completely fine when testing manually in
		// Firefox, but with Playwright it only merges the blocks but doesn't
		// insert the character.
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '12' },
			},
		] );
	} );

	test( 'should handle Enter across blocks', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '1[' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '.' },
		} );
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { level: 2, content: ']2' },
		} );
		// Focus the heading block.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Heading' } )
			.click();
		await page.keyboard.press( 'ArrowLeft' );
		// Select everything between [].
		// Delay ensures selection can catch up.
		await pageUtils.pressKeys( 'Shift+ArrowLeft', { times: 5, delay: 50 } );

		await page.keyboard.press( 'Enter' );

		// Ensure selection is in the correct place.
		await page.keyboard.type( '|' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '1' },
			},
			{
				name: 'core/heading',
				attributes: { level: 2, content: '|2' },
			},
		] );
	} );

	test( 'should select separator (single element block)', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'a' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '' },
		} );
		await editor.insertBlock( { name: 'core/separator' } );

		// Focus and move the caret to the right of the first paragraph.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'a' } )
			.click();

		await pageUtils.pressKeys( 'Shift+ArrowDown', { times: 2, delay: 50 } );
		await page.keyboard.press( 'Backspace' );

		// Ensure selection is in the correct place.
		await page.keyboard.type( '|' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '|' },
			},
		] );
	} );

	test( 'should partially select with shift + click', async ( {
		page,
		editor,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '<strong>1</strong>[' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: ']2' },
		} );
		// Focus and move the caret to the end.
		const secondParagraphBlock = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: ']2' } );
		const secondParagraphBlockBox =
			await secondParagraphBlock.boundingBox();
		await secondParagraphBlock.click( {
			position: {
				x: secondParagraphBlockBox.width - 1,
				y: secondParagraphBlockBox.height / 2,
			},
		} );

		await page.keyboard.press( 'ArrowLeft' );
		const strongText = editor.canvas.getByText( '1', { exact: true } );
		const strongBox = await strongText.boundingBox();
		// Focus and move the caret to the end.
		await strongText.click( {
			// Ensure clicking on the right half of the element.
			position: { x: strongBox.width - 1, y: strongBox.height / 2 },
			modifiers: [ 'Shift' ],
		} );
		await page.keyboard.press( 'Backspace' );

		// Ensure selection is in the correct place.
		await page.keyboard.type( '|' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '<strong>1</strong>|2' },
			},
		] );
	} );

	test( 'should preserve other style attributes on selected blocks when updating a specific style property', async ( {
		page,
		editor,
		pageUtils,
		multiBlockSelectionUtils,
	} ) => {
		// Insert 3 paragraph blocks with different custom background colors
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: {
				content: 'First',
				style: { color: { background: '#ff0000' } },
			},
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: {
				content: 'Second',
				style: { color: { background: '#00ff00' } },
			},
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: {
				content: 'Third',
				style: { color: { background: '#0000ff' } },
			},
		} );

		// Select all 3 blocks
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+a' );

		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 2, 3 ] );

		// Open block settings sidebar
		await editor.openDocumentSettingsSidebar();

		const settings = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await settings
			.locator( '.components-tools-panel' )
			.filter( {
				has: page.getByRole( 'heading', { name: 'Typography' } ),
			} )
			.getByRole( 'button', { name: 'Color', exact: true } )
			.click();

		// Wait for the color picker to appear and click white
		await page.getByRole( 'option', { name: 'White' } ).click();

		// Check that the blocks have the white text color but kept their
		// original backgrounds and content.
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'First',
					textColor: 'white',
					style: { color: { background: '#ff0000' } },
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					content: 'Second',
					textColor: 'white',
					style: { color: { background: '#00ff00' } },
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					content: 'Third',
					textColor: 'white',
					style: { color: { background: '#0000ff' } },
				},
			},
		] );

		// Clicking the active color again clears the text color on all
		// selected blocks, while the distinct backgrounds remain.
		await page.getByRole( 'option', { name: 'White' } ).click();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'First',
					style: { color: { background: '#ff0000' } },
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					content: 'Second',
					style: { color: { background: '#00ff00' } },
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					content: 'Third',
					style: { color: { background: '#0000ff' } },
				},
			},
		] );

		const blocksAfterClear = await editor.getBlocks();
		expect(
			blocksAfterClear.map( ( block ) => block.attributes.textColor )
		).toEqual( [ undefined, undefined, undefined ] );
	} );

	test.describe( 'shift+click multi-selection', () => {
		test( 'should multi-select block with text selection and a block without text selection', async ( {
			page,
			editor,
			multiBlockSelectionUtils,
		} ) => {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: '' },
			} );
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: 'hi' },
			} );
			await editor.insertBlock( { name: 'core/spacer' } );
			await page.keyboard.press( 'ArrowUp' );

			await editor.canvas
				.getByRole( 'document', { name: 'Block: Spacer' } )
				.click( { modifiers: [ 'Shift' ] } );

			await expect
				.poll( multiBlockSelectionUtils.getSelectedBlocks )
				.toMatchObject( [
					{ name: 'core/paragraph', attributes: { content: 'hi' } },
					{ name: 'core/spacer' },
				] );
		} );

		test( 'should partially select text from block to block in either direction', async ( {
			editor,
			page,
		} ) => {
			// One block without `editableRoot` support (verse) and one
			// with it (paragraph). Starting from the verse, the blocks
			// are separate editing hosts at click time, which is the
			// case under test; starting from the paragraph covers a
			// block that already keeps the wrapper as the editing host.
			await editor.insertBlock( {
				name: 'core/verse',
				attributes: {
					// Several lines, so the block is taller than the
					// floating toolbar of the block below, which hovers
					// over the bottom of this one.
					content: 'verse one<br>verse two<br>verse three',
				},
			} );
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: 'paragraph text' },
			} );

			const getSelection = () =>
				page.evaluate( () => {
					const sel = window.wp.data.select( 'core/block-editor' );
					const start = sel.getSelectionStart();
					const end = sel.getSelectionEnd();
					return {
						blocks: sel.getSelectedBlockClientIds().length,
						startKey: start.attributeKey,
						endKey: end.attributeKey,
						isFullySelected: sel.__unstableIsFullySelected(),
					};
				} );
			const getNativeSelection = () =>
				page.frame( { name: 'editor-canvas' } ).evaluate( () => {
					const selection = document.getSelection();
					const blockType = ( domNode ) =>
						domNode &&
						( domNode.nodeType === domNode.TEXT_NODE
							? domNode.parentElement
							: domNode
						)
							.closest( '[data-type]' )
							?.getAttribute( 'data-type' );
					return {
						anchorBlock: blockType( selection.anchorNode ),
						focusBlock: blockType( selection.focusNode ),
						// The clicked positions vary with rendering, but
						// any selection between the middle of the verse
						// and the middle of the paragraph contains the
						// last verse line whole.
						includesCrossedText: selection
							.toString()
							.includes( 'verse three' ),
					};
				} );

			// Down: from the verse into the paragraph. The selection
			// must extend to the clicked position, like it does within a
			// single block, resulting in a partial selection of both
			// blocks.
			await editor.canvas.locator( '[data-type="core/verse"]' ).click();
			await editor.canvas
				.locator( '[data-type="core/paragraph"]' )
				.click( { modifiers: [ 'Shift' ] } );
			await expect.poll( getSelection ).toEqual( {
				blocks: 2,
				startKey: 'content',
				endKey: 'content',
				isFullySelected: false,
			} );
			// The native selection reaches from the click to the click.
			await expect.poll( getNativeSelection ).toEqual( {
				anchorBlock: 'core/verse',
				focusBlock: 'core/paragraph',
				includesCrossedText: true,
			} );

			// Deselect: click in the paragraph again.
			await editor.canvas
				.locator( '[data-type="core/paragraph"]' )
				.click();
			await expect
				.poll( () => getSelection().then( ( s ) => s.blocks ) )
				.toBe( 1 );

			// Up: from the paragraph into the verse.
			await editor.canvas
				.locator( '[data-type="core/verse"]' )
				.click( { modifiers: [ 'Shift' ] } );
			await expect.poll( getSelection ).toEqual( {
				blocks: 2,
				startKey: 'content',
				endKey: 'content',
				isFullySelected: false,
			} );
			await expect.poll( getNativeSelection ).toEqual( {
				anchorBlock: 'core/paragraph',
				focusBlock: 'core/verse',
				includesCrossedText: true,
			} );
		} );

		test( 'should partially select text from list item to list item', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( {
				name: 'core/list',
				innerBlocks: [
					{
						name: 'core/list-item',
						attributes: { content: 'first item text' },
					},
					{
						name: 'core/list-item',
						attributes: { content: 'second item text' },
					},
				],
			} );
			await page.keyboard.press( 'Escape' );

			// Click within the text, not the (full row width) center.
			await editor.canvas
				.getByText( 'first item text', { exact: true } )
				.click( { position: { x: 40, y: 8 } } );
			await editor.canvas
				.getByText( 'second item text', { exact: true } )
				.click( {
					modifiers: [ 'Shift' ],
					position: { x: 60, y: 8 },
				} );

			await expect
				.poll( () =>
					page.evaluate( () => {
						const sel =
							window.wp.data.select( 'core/block-editor' );
						return {
							blocks: sel.getSelectedBlockClientIds().length,
							startKey: sel.getSelectionStart().attributeKey,
							endKey: sel.getSelectionEnd().attributeKey,
							isFullySelected: sel.__unstableIsFullySelected(),
						};
					} )
				)
				.toEqual( {
					blocks: 2,
					startKey: 'content',
					endKey: 'content',
					isFullySelected: false,
				} );

			// The native selection reaches from within the first item to
			// within the second: it must contain the end of the first
			// item's text and the start of the second's.
			await expect
				.poll( () =>
					page
						.frame( { name: 'editor-canvas' } )
						.evaluate( () =>
							document
								.getSelection()
								.toString()
								.replace( /\s+/g, ' ' )
						)
				)
				.toMatch( /text s/ );
		} );

		test( 'should preserve text selection on shift+click within the same paragraph', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: 'sample paragraph text' },
			} );
			await page.keyboard.press( 'Escape' );

			const paragraph = editor.canvas.getByText(
				'sample paragraph text',
				{ exact: true }
			);

			// Click to place caret at the beginning.
			await paragraph.click( { position: { x: 10, y: 8 } } );

			// Shift+click towards the end of the same paragraph.
			await paragraph.click( {
				modifiers: [ 'Shift' ],
				position: { x: 80, y: 8 },
			} );

			// Extending selection within the same block keeps text selection active.
			await expect
				.poll( () =>
					page.evaluate( () => {
						const sel =
							window.wp.data.select( 'core/block-editor' );
						return {
							blocks: sel.getSelectedBlockClientIds().length,
							startKey: sel.getSelectionStart()?.attributeKey,
							endKey: sel.getSelectionEnd()?.attributeKey,
							isFullySelected: sel.__unstableIsFullySelected(),
						};
					} )
				)
				.toEqual( {
					blocks: 1,
					startKey: 'content',
					endKey: 'content',
					isFullySelected: false,
				} );

			await expect
				.poll( () =>
					page
						.frame( { name: 'editor-canvas' } )
						.evaluate( () =>
							document
								.getSelection()
								.toString()
								.replace( /\s+/g, ' ' )
						)
				)
				.not.toBe( '' );
		} );

		test( 'should multi-select blocks without text selection', async ( {
			editor,
			multiBlockSelectionUtils,
		} ) => {
			await editor.insertBlock( { name: 'core/spacer' } );
			await editor.insertBlock( { name: 'core/spacer' } );

			const spacerBlocks = editor.canvas.getByRole( 'document', {
				name: 'Block: Spacer',
			} );

			await spacerBlocks.nth( 1 ).click();
			await spacerBlocks.nth( 0 ).click( { modifiers: [ 'Shift' ] } );

			await expect
				.poll( multiBlockSelectionUtils.getSelectedBlocks )
				.toMatchObject( [
					{ name: 'core/spacer' },
					{ name: 'core/spacer' },
				] );
		} );

		test( 'should grow and shrink a full selection with shift+arrow', async ( {
			editor,
			page,
			multiBlockSelectionUtils,
		} ) => {
			await editor.insertBlock( { name: 'core/spacer' } );
			await editor.insertBlock( { name: 'core/spacer' } );
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: 'a paragraph' },
			} );

			const spacerBlocks = editor.canvas.getByRole( 'document', {
				name: 'Block: Spacer',
			} );

			await spacerBlocks.nth( 0 ).click();
			await spacerBlocks.nth( 1 ).click( { modifiers: [ 'Shift' ] } );

			await expect
				.poll( multiBlockSelectionUtils.getSelectedBlocks )
				.toMatchObject( [
					{ name: 'core/spacer' },
					{ name: 'core/spacer' },
				] );

			// A fully selected multi-selection grows by one block at the
			// focus end.
			await page.keyboard.press( 'Shift+ArrowDown' );
			await expect
				.poll( multiBlockSelectionUtils.getSelectedBlocks )
				.toMatchObject( [
					{ name: 'core/spacer' },
					{ name: 'core/spacer' },
					{
						name: 'core/paragraph',
						attributes: { content: 'a paragraph' },
					},
				] );

			// And shrinks the same way.
			await page.keyboard.press( 'Shift+ArrowUp' );
			await expect
				.poll( multiBlockSelectionUtils.getSelectedBlocks )
				.toMatchObject( [
					{ name: 'core/spacer' },
					{ name: 'core/spacer' },
				] );
		} );

		test( 'should extend the selection from a block without a text selection', async ( {
			page,
			editor,
			multiBlockSelectionUtils,
		} ) => {
			await editor.insertBlock( { name: 'core/spacer' } );
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: 'a paragraph' },
			} );

			await editor.canvas
				.getByRole( 'document', { name: 'Block: Spacer' } )
				.click();

			await page.keyboard.press( 'Shift+ArrowDown' );
			await expect
				.poll( multiBlockSelectionUtils.getSelectedBlocks )
				.toMatchObject( [
					{ name: 'core/spacer' },
					{
						name: 'core/paragraph',
						attributes: { content: 'a paragraph' },
					},
				] );
		} );

		test( 'should extend the text selection within a block edited as HTML', async ( {
			page,
			editor,
			multiBlockSelectionUtils,
		} ) => {
			for ( const content of [ '1', '2', '3' ] ) {
				await editor.insertBlock( {
					name: 'core/paragraph',
					attributes: { content },
				} );
			}

			const paragraphs = editor.canvas.getByRole( 'document', {
				name: 'Block: Paragraph',
			} );
			await editor.selectBlocks( paragraphs.nth( 1 ) );
			await editor.clickBlockOptionsMenuItem( 'Edit as HTML' );

			const textarea = paragraphs.nth( 1 ).getByRole( 'textbox' );
			await textarea.click();
			// Home and End do not move the caret within a line on macOS.
			await textarea.evaluate( ( element ) =>
				element.setSelectionRange(
					element.value.length,
					element.value.length
				)
			);
			await page.keyboard.type( '<b' );

			// The selection extends natively within the textarea, rather than
			// multi-selecting the adjacent block.
			await page.keyboard.press( 'Shift+ArrowLeft' );
			await page.keyboard.press( 'Shift+ArrowLeft' );
			await expect( textarea ).toBeFocused();
			await expect
				.poll( () =>
					textarea.evaluate( ( element ) => [
						element.selectionStart,
						element.selectionEnd,
					] )
				)
				.toEqual( [ 8, 10 ] );
			await expect
				.poll( multiBlockSelectionUtils.getSelectedBlocks )
				.toMatchObject( [ { name: 'core/paragraph' } ] );

			await textarea.evaluate( ( element ) =>
				element.setSelectionRange( 0, 0 )
			);
			await page.keyboard.press( 'Shift+ArrowRight' );
			await expect( textarea ).toBeFocused();
			await expect
				.poll( () =>
					textarea.evaluate( ( element ) => [
						element.selectionStart,
						element.selectionEnd,
					] )
				)
				.toEqual( [ 0, 1 ] );
			await expect
				.poll( multiBlockSelectionUtils.getSelectedBlocks )
				.toMatchObject( [ { name: 'core/paragraph' } ] );
		} );

		test( 'should not scroll the canvas when the selection spans a scrolled page', async ( {
			editor,
			page,
			multiBlockSelectionUtils,
		} ) => {
			await editor.insertBlock( { name: 'core/spacer' } );
			for ( let i = 0; i < 30; i++ ) {
				await editor.insertBlock( {
					name: 'core/paragraph',
					attributes: { content: `${ i }` },
				} );
			}

			const frame = page.frame( { name: 'editor-canvas' } );

			// Select the spacer at the top of the document.
			await frame.evaluate( () => {
				document.documentElement.scrollTop = 0;
			} );
			await editor.canvas
				.getByRole( 'document', { name: 'Block: Spacer' } )
				.click();

			// Scroll to the bottom of the document, and resolve after the
			// scroll event settles so the watcher below only sees
			// scrolling caused by the selection.
			const before = await frame.evaluate(
				() =>
					new Promise( ( resolve ) => {
						document.addEventListener(
							'scroll',
							() =>
								window.requestAnimationFrame( () =>
									resolve(
										document.documentElement.scrollTop
									)
								),
							{ once: true }
						);
						document.documentElement.scrollTop =
							document.documentElement.scrollHeight;
					} )
			);
			expect( before ).toBeGreaterThan( 0 );

			// Record every scroll movement for a second. The page may
			// scroll up and back down again, so the position cannot be
			// asserted after the fact.
			const scrollWatcher = frame.evaluate(
				() =>
					new Promise( ( resolve ) => {
						const positions = [];
						document.addEventListener( 'scroll', () => {
							positions.push(
								document.documentElement.scrollTop
							);
						} );
						setTimeout( () => resolve( positions ), 1000 );
					} )
			);

			// Extend the selection to a paragraph at the bottom. The
			// page must not scroll back to the top of the document.
			await editor.canvas
				.getByText( '28', { exact: true } )
				.click( { modifiers: [ 'Shift' ] } );

			await expect
				.poll( multiBlockSelectionUtils.getSelectedBlocks )
				.toHaveLength( 30 );
			expect( await scrollWatcher ).toEqual( [] );
		} );
	} );

	test( 'should select by dragging into separator', async ( {
		page,
		editor,
		multiBlockSelectionUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '1' },
		} );
		await editor.insertBlock( { name: 'core/separator' } );
		// Hide the block toolbar.
		await page.keyboard.press( 'ArrowUp' );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.hover();
		await page.mouse.down();
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Separator' } )
			.hover();
		await page.mouse.up();

		await expect
			.poll( multiBlockSelectionUtils.getSelectedFlatIndices )
			.toEqual( [ 1, 2 ] );
	} );

	test( 'should select all with formatting', async ( {
		pageUtils,
		editor,
		multiBlockSelectionUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '<strong>a</strong>' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '<strong>b</strong>' },
		} );

		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+a' );

		await expect
			.poll( multiBlockSelectionUtils.getSelectedBlocks )
			.toMatchObject( [
				{ name: 'core/paragraph' },
				{ name: 'core/paragraph' },
			] );
	} );

	test( 'should format text across blocks', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/paragraph' } );
		await page.keyboard.type( 'ab' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'ab' );
		await page.keyboard.press( 'ArrowLeft' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'ab' } },
			{ name: 'core/paragraph', attributes: { content: 'ab' } },
		] );

		// The same text on both lines, so the caret lands between the
		// same letters one line up.
		await pageUtils.pressKeys( 'shift+ArrowUp' );
		const getSelection = () =>
			page.evaluate( () => {
				const {
					getSelectedBlockClientIds,
					getSelectionStart,
					getSelectionEnd,
				} = window.wp.data.select( 'core/block-editor' );
				return {
					blocks: getSelectedBlockClientIds().length,
					anchorOffset: getSelectionStart().offset,
					focusOffset: getSelectionEnd().offset,
				};
			} );
		await expect.poll( getSelection ).toEqual( {
			blocks: 2,
			anchorOffset: 1,
			focusOffset: 1,
		} );
		// Browsers differ in how they separate the blocks.
		const getSelectedText = () =>
			editor.canvas
				.locator( ':root' )
				.evaluate( () =>
					window.getSelection().toString().replace( /\s/g, '' )
				);
		await expect.poll( getSelectedText ).toBe( 'ba' );

		await pageUtils.pressKeys( 'primary+b' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'a<strong>b</strong>' },
			},
			{
				name: 'core/paragraph',
				attributes: { content: '<strong>a</strong>b' },
			},
		] );

		// The selection is kept, and the toolbar shows the format as
		// active and removes it again.
		await expect.poll( getSelection ).toEqual( {
			blocks: 2,
			anchorOffset: 1,
			focusOffset: 1,
		} );
		await expect.poll( getSelectedText ).toBe( 'ba' );
		const bold = page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Bold' } );
		await expect( bold ).toHaveAttribute( 'aria-pressed', 'true' );
		await bold.click();
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'ab' } },
			{ name: 'core/paragraph', attributes: { content: 'ab' } },
		] );

		// Undo brings back the format and the selection.
		await pageUtils.pressKeys( 'primary+z' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'a<strong>b</strong>' },
			},
			{
				name: 'core/paragraph',
				attributes: { content: '<strong>a</strong>b' },
			},
		] );
		await expect.poll( getSelection ).toEqual( {
			blocks: 2,
			anchorOffset: 1,
			focusOffset: 1,
		} );
		await expect.poll( getSelectedText ).toBe( 'ba' );
		await pageUtils.pressKeys( 'primary+shift+z' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'ab' } },
			{ name: 'core/paragraph', attributes: { content: 'ab' } },
		] );
		await expect.poll( getSelectedText ).toBe( 'ba' );

		// A link is one anchor per block, as it is one per line within a
		// block.
		await pageUtils.pressKeys( 'primary+k' );
		await expect(
			page.getByRole( 'combobox', { name: 'Search or type URL' } )
		).toBeFocused();
		await page.keyboard.type( 'https://example.com' );
		await page.keyboard.press( 'Enter' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'a<a href="https://example.com">b</a>',
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					content: '<a href="https://example.com">a</a>b',
				},
			},
		] );

		// Leave the link preview, which keeps focus, and the selection is
		// still the one to delete.
		await page.keyboard.press( 'Escape' );
		await expect.poll( getSelectedText ).toBe( 'ba' );
		await page.keyboard.press( 'Backspace' );
		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/paragraph', attributes: { content: 'ab' } },
			] );
	} );

	test( 'should keep a selection ending after a non-breaking space', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'ab' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'a&nbsp;bcd' },
		} );
		// The inserted block starts with the caret at its start. The space
		// is rendered in its own element, which the selection must not
		// confuse with the text around it.
		await pageUtils.pressKeys( 'ArrowRight', { times: 3 } );
		await pageUtils.pressKeys( 'shift+ArrowUp' );
		const getSelection = () =>
			page.evaluate( () => {
				const {
					getSelectedBlockClientIds,
					getSelectionStart,
					getSelectionEnd,
				} = window.wp.data.select( 'core/block-editor' );
				return {
					blocks: getSelectedBlockClientIds().length,
					anchorOffset: getSelectionStart().offset,
					focusOffset: getSelectionEnd().offset,
				};
			} );
		await expect.poll( getSelection ).toEqual( {
			blocks: 2,
			anchorOffset: 3,
			focusOffset: 2,
		} );

		await pageUtils.pressKeys( 'primary+b' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'ab' } },
			{
				name: 'core/paragraph',
				attributes: { content: '<strong>a\u00a0b</strong>cd' },
			},
		] );
		await expect.poll( getSelection ).toEqual( {
			blocks: 2,
			anchorOffset: 3,
			focusOffset: 2,
		} );
		await expect
			.poll( () =>
				editor.canvas
					.locator( ':root' )
					.evaluate( () =>
						window.getSelection().toString().replace( /\s/g, '' )
					)
			)
			.toBe( 'ab' );
		await page.keyboard.press( 'Backspace' );
		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/paragraph', attributes: { content: 'abcd' } },
			] );
	} );

	test( 'should replace the selection across blocks with an inline image', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/paragraph' } );
		await page.keyboard.type( 'ab' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'ab' );
		await page.keyboard.press( 'ArrowLeft' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'ab' } },
			{ name: 'core/paragraph', attributes: { content: 'ab' } },
		] );
		await pageUtils.pressKeys( 'shift+ArrowUp' );
		await expect
			.poll( () =>
				page.evaluate(
					() =>
						window.wp.data
							.select( 'core/block-editor' )
							.getSelectedBlockClientIds().length
				)
			)
			.toBe( 2 );

		await page.getByRole( 'button', { name: 'More' } ).click();
		await page.getByRole( 'menuitem', { name: 'Inline image' } ).click();
		const fileName = randomUUID();
		const tmpFileName = path.join( os.tmpdir(), fileName + '.png' );
		fs.copyFileSync(
			'./assets/10x10_e2e_test_image_z9T8jK.png',
			tmpFileName
		);
		await page
			.locator( '.media-modal .moxie-shim input[type=file]' )
			.setInputFiles( tmpFileName );
		await page
			.getByRole( 'button', { name: 'Select', exact: true } )
			.click();

		// The image replaces the selected text, as it does within a block,
		// and the blocks become one with the caret after it.
		const image = `<img class="wp-image-\\d+" style="width:\\s*10px;?" src="[^"]+\\/${ fileName }\\.png" alt=""\\/?>`;
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: expect.stringMatching(
						new RegExp( `^a${ image }b$` )
					),
				},
			},
		] );
		await page.keyboard.type( 'c' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: expect.stringMatching(
						new RegExp( `^a${ image }cb$` )
					),
				},
			},
		] );

		// Undo takes the typed letter back, then the image and the merge
		// together.
		await pageUtils.pressKeys( 'primary+z' );
		await pageUtils.pressKeys( 'primary+z' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'ab' } },
			{ name: 'core/paragraph', attributes: { content: 'ab' } },
		] );
	} );

	test( 'should offer the formats every selected block allows', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await page.evaluate( () => {
			const { registerBlockType } = window.wp.blocks;
			const { useBlockProps, RichText } = window.wp.blockEditor;
			const el = window.wp.element.createElement;
			registerBlockType( 'test/italic-only', {
				apiVersion: 3,
				title: 'Italic only',
				category: 'text',
				attributes: {
					content: {
						type: 'rich-text',
						source: 'rich-text',
						selector: 'p',
					},
				},
				edit: function Edit( { attributes, setAttributes } ) {
					return el( RichText, {
						...useBlockProps(),
						tagName: 'p',
						identifier: 'content',
						allowedFormats: [ 'core/italic' ],
						value: attributes.content,
						onChange( content ) {
							setAttributes( { content } );
						},
					} );
				},
				save( { attributes } ) {
					return el( RichText.Content, {
						tagName: 'p',
						value: attributes.content,
					} );
				},
			} );
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'ab' },
		} );
		await editor.insertBlock( {
			name: 'test/italic-only',
			attributes: { content: 'ab' },
		} );
		// The inserted block starts with the caret at its start.
		await page.keyboard.press( 'ArrowRight' );
		await pageUtils.pressKeys( 'shift+ArrowUp' );
		await expect
			.poll( () =>
				page.evaluate( () => {
					const {
						getSelectedBlockClientIds,
						getSelectionStart,
						getSelectionEnd,
					} = window.wp.data.select( 'core/block-editor' );
					return {
						blocks: getSelectedBlockClientIds().length,
						anchorOffset: getSelectionStart().offset,
						focusOffset: getSelectionEnd().offset,
					};
				} )
			)
			.toEqual( { blocks: 2, anchorOffset: 1, focusOffset: 1 } );

		const toolbar = page.getByRole( 'toolbar', { name: 'Block tools' } );
		await expect(
			toolbar.getByRole( 'button', { name: 'Italic' } )
		).toBeVisible();
		await expect(
			toolbar.getByRole( 'button', { name: 'Bold' } )
		).toBeHidden();

		await pageUtils.pressKeys( 'primary+b' );
		await pageUtils.pressKeys( 'primary+i' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'a<em>b</em>' },
			},
			{
				name: 'test/italic-only',
				attributes: { content: '<em>a</em>b' },
			},
		] );
	} );

	test( 'should not offer formatting when a selected block is more than its text', async ( {
		editor,
		page,
		multiBlockSelectionUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'ab' },
		} );
		await editor.insertBlock( {
			name: 'core/quote',
			innerBlocks: [
				{ name: 'core/paragraph', attributes: { content: 'cd' } },
			],
		} );
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first()
			.click();
		await page.keyboard.press( 'Shift+ArrowDown' );
		await expect
			.poll( multiBlockSelectionUtils.getSelectedBlocks )
			.toMatchObject( [
				{ name: 'core/paragraph' },
				{ name: 'core/quote' },
			] );
		const toolbar = page.getByRole( 'toolbar', { name: 'Block tools' } );
		await expect( toolbar ).toBeVisible();
		await expect(
			toolbar.getByRole( 'button', { name: 'Bold' } )
		).toBeHidden();
	} );
} );

class MultiBlockSelectionUtils {
	/** @type {Page} */
	#page;
	/** @type {Editor} */
	#editor;

	constructor( { page, editor } ) {
		this.#page = page;
		this.#editor = editor;
	}

	getSelectedBlocks = async () => {
		return await this.#page.evaluate( () => {
			const {
				hasMultiSelection,
				hasSelectedBlock,
				getMultiSelectedBlocks,
				getSelectedBlock,
			} = window.wp.data.select( 'core/block-editor' );
			if ( hasMultiSelection() ) {
				return getMultiSelectedBlocks();
			} else if ( hasSelectedBlock() ) {
				return [ getSelectedBlock() ];
			}
			return [];
		} );
	};

	getSelectedFlatIndices = async () => {
		return await this.#page.evaluate( () => {
			const { getSelectedBlockClientIds, getClientIdsWithDescendants } =
				window.wp.data.select( 'core/block-editor' );
			const selectedClientIds = getSelectedBlockClientIds();
			const allClientIds = getClientIdsWithDescendants();
			return selectedClientIds.map(
				( clientId ) => allClientIds.indexOf( clientId ) + 1
			);
		} );
	};

	/**
	 * Tests if the native selection matches the block selection.
	 */
	assertNativeSelection = async () => {
		const selection = await this.#editor.canvas
			.locator( ':root' )
			.evaluateHandle( () => window.getSelection() );

		const { isMultiSelected, selectionStart, selectionEnd } =
			await this.#page.evaluate( () => {
				const {
					hasMultiSelection,
					getSelectionStart,
					getSelectionEnd,
				} = window.wp.data.select( 'core/block-editor' );
				return {
					isMultiSelected: hasMultiSelection(),
					selectionStart: getSelectionStart().clientId,
					selectionEnd: getSelectionEnd().clientId,
				};
			} );
		const startBlock = this.#editor.canvas.locator(
			`[data-block="${ selectionStart }"]`
		);
		const endBlock = this.#editor.canvas.locator(
			`[data-block="${ selectionEnd }"]`
		);
		/* eslint-disable playwright/no-standalone-expect */

		expect(
			await selection.evaluate( ( _selection ) => _selection.rangeCount ),
			'Expected one range'
		).toBe( 1 );

		const range = await selection.evaluateHandle( ( _selection ) =>
			_selection.getRangeAt( 0 )
		);
		const isCollapsed = await range.evaluate(
			( { collapsed } ) => collapsed
		);

		if ( isMultiSelected ) {
			expect( isCollapsed, 'Expected an uncollapsed selection' ).toBe(
				false
			);

			expect(
				await startBlock.evaluate(
					( block, _selection ) =>
						_selection.containsNode( block, true ),
					selection
				),
				'Expected selection to include in the first selected block'
			).toBe( true );
			expect(
				await endBlock.evaluate(
					( block, _selection ) =>
						_selection.containsNode( block, true ),
					selection
				),
				'Expected selection to include in the last selected block'
			).toBe( true );
		} else {
			expect( isCollapsed, 'Expected a collapsed selection' ).toBe(
				true
			);

			expect(
				await startBlock.evaluate(
					( block, { startContainer, endContainer } ) =>
						block.contains( startContainer ) &&
						block.contains( endContainer ),
					range
				),
				'Expected selection to start and end in the selected block'
			).toBe( true );
		}
		/* eslint-enable playwright/no-standalone-expect */
	};
}
