import type { Page } from '@playwright/test';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

// Records every selection that enters the duplicate Navigation block.
type TrackedWindow = typeof window & { __selectionsInDuplicate: string[] };

const MENU_CONTENT =
	'<!-- wp:navigation-link {"label":"Item","type":"custom","url":"https://example.com/","kind":"custom"} /-->';

/**
 * Reports which Navigation block, if any, contains the current selection.
 *
 * Navigation blocks are inner block controllers: each keeps its own private
 * clones of the menu's blocks, so the selected client ID only identifies an
 * instance once it is resolved back to the Navigation block containing it.
 *
 * @param page Playwright page.
 * @return Index of the containing Navigation block in document order, or null
 *         when the selection is outside every Navigation block.
 */
function getSelectedNavigationIndex( page: Page ): Promise< number | null > {
	return page.evaluate( () => {
		const { getSelectedBlockClientId, getBlocksByName, getBlockParents } =
			window.wp.data.select( 'core/block-editor' );
		const selected = getSelectedBlockClientId();
		if ( ! selected ) {
			return null;
		}
		const navigationBlocks = getBlocksByName( 'core/navigation' );
		const parents = getBlockParents( selected );
		const index = navigationBlocks.findIndex(
			( clientId: string ) =>
				clientId === selected || parents.includes( clientId )
		);
		return index === -1 ? null : index;
	} );
}

/**
 * Starts recording every selection that enters one Navigation block. A
 * selection that enters it only for a moment still scrolls the canvas, so the
 * final selection alone can miss it.
 *
 * @param page  Playwright page.
 * @param index Index of the Navigation block in document order.
 */
function trackSelectionsIn( page: Page, index: number ) {
	return page.evaluate( ( navigationIndex ) => {
		const { getSelectedBlockClientId, getBlocksByName, getBlockParents } =
			window.wp.data.select( 'core/block-editor' );
		const tracked = getBlocksByName( 'core/navigation' )[ navigationIndex ];
		const trackedWindow = window as TrackedWindow;
		trackedWindow.__selectionsInDuplicate = [];
		window.wp.data.subscribe( () => {
			const selected = getSelectedBlockClientId();
			if (
				selected &&
				( selected === tracked ||
					getBlockParents( selected ).includes( tracked ) ) &&
				trackedWindow.__selectionsInDuplicate.at( -1 ) !== selected
			) {
				trackedWindow.__selectionsInDuplicate.push( selected );
			}
		} );
	}, index );
}

function getTrackedSelections( page: Page ) {
	return page.evaluate(
		() => ( window as TrackedWindow ).__selectionsInDuplicate
	);
}

/**
 * Returns how far the editor canvas is scrolled.
 *
 * @param page Playwright page.
 */
function getCanvasScrollTop( page: Page ): Promise< number > {
	return page
		.frameLocator( '[name="editor-canvas"]' )
		.locator( 'html' )
		.evaluate( ( html ) => html.ownerDocument.scrollingElement!.scrollTop );
}

/**
 * Returns the label of the selected block, if it has one.
 *
 * @param page Playwright page.
 */
function getSelectedLabel( page: Page ): Promise< string | null > {
	return page.evaluate( () => {
		const { getSelectedBlockClientId, getBlockAttributes } =
			window.wp.data.select( 'core/block-editor' );
		const clientId = getSelectedBlockClientId();
		return clientId
			? ( getBlockAttributes( clientId )?.label?.toString?.() ?? null )
			: null;
	} );
}

// Two Navigation blocks referencing the same menu are synced from the same
// wp_navigation entity, so editing one makes the other re-sync. Adapted from
// https://github.com/WordPress/gutenberg/pull/79929.
// See https://github.com/WordPress/gutenberg/issues/79096.
test.describe( 'Duplicate Navigation blocks using the same menu', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.beforeEach( async ( { admin, editor, requestUtils } ) => {
		const { id } = await requestUtils.createNavigationMenu( {
			title: 'Shared menu',
			content: MENU_CONTENT,
		} );

		await admin.visitSiteEditor( {
			postId: 'emptytheme//index',
			postType: 'wp_template',
			canvas: 'edit',
		} );

		await editor.insertBlock( {
			name: 'core/navigation',
			attributes: { ref: id },
		} );
		// Enough space between the two that a selection jump scrolls the canvas.
		await editor.insertBlock( {
			name: 'core/spacer',
			attributes: { height: '2000px' },
		} );
		await editor.insertBlock( {
			name: 'core/navigation',
			attributes: { ref: id },
		} );

		await expect(
			editor.canvas.locator(
				'role=textbox[name="Navigation link text"i]'
			)
		).toHaveCount( 2 );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
		await requestUtils.deleteAllMenus();
	} );

	test( 'editing a menu item leaves the caret and selection in the edited block', async ( {
		editor,
		page,
	} ) => {
		const labels = editor.canvas.locator(
			'role=textbox[name="Navigation link text"i]'
		);

		// A content overlay covers an unselected Navigation block, so the
		// block is clicked before its link label.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Navigation' } )
			.first()
			.click();
		await labels.first().click();
		await expect.poll( () => getSelectedNavigationIndex( page ) ).toBe( 0 );
		const scrollTop = await getCanvasScrollTop( page );

		// Record every time the selection enters the duplicate. A steal is
		// momentary — the canvas scrolls as soon as it happens, even if the
		// selection later recovers — so asserting on the final selection
		// alone can miss it.
		await page.evaluate( () => {
			const {
				getSelectedBlockClientId,
				getBlocksByName,
				getBlockParents,
			} = window.wp.data.select( 'core/block-editor' );
			const duplicate = getBlocksByName( 'core/navigation' ).at( -1 );
			const tracked = window as TrackedWindow;
			tracked.__selectionsInDuplicate = [];
			window.wp.data.subscribe( () => {
				const selected = getSelectedBlockClientId();
				if (
					selected &&
					( selected === duplicate ||
						getBlockParents( selected ).includes( duplicate ) ) &&
					tracked.__selectionsInDuplicate.at( -1 ) !== selected
				) {
					tracked.__selectionsInDuplicate.push( selected );
				}
			} );
		} );

		// Type a character in the middle of the label. The edit syncs into
		// both blocks; the selection must not follow it into the duplicate.
		await page.keyboard.press( 'End' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.type( 'X' );

		await expect( labels.first() ).toHaveText( 'IteXm' );
		await expect( labels.last() ).toHaveText( 'IteXm' );
		expect(
			await page.evaluate(
				() => ( window as TrackedWindow ).__selectionsInDuplicate
			)
		).toEqual( [] );
		expect( await getSelectedNavigationIndex( page ) ).toBe( 0 );
		expect( await getCanvasScrollTop( page ) ).toBe( scrollTop );
	} );

	// P4. The Navigation block's own "+" adds a link to the menu, which the
	// other Navigation block then shows too.
	test( 'adding a page with the block appender leaves the selection in that block', async ( {
		editor,
		page,
	} ) => {
		const first = editor.canvas
			.getByRole( 'document', { name: 'Block: Navigation' } )
			.first();
		await first.click();
		await editor.canvas
			.locator( 'role=textbox[name="Navigation link text"i]' )
			.first()
			.click();
		await expect.poll( () => getSelectedNavigationIndex( page ) ).toBe( 0 );
		await trackSelectionsIn( page, 1 );

		await first.getByRole( 'button', { name: 'Add page' } ).click();
		await page.keyboard.type( 'https://example.org' );
		await page.keyboard.press( 'Enter' );

		await expect(
			editor.canvas.locator(
				'role=textbox[name="Navigation link text"i]'
			)
		).toHaveCount( 4 );
		expect( await getTrackedSelections( page ) ).toEqual( [] );
		expect( await getSelectedNavigationIndex( page ) ).toBe( 0 );
	} );

	// P8. Undo with the caret in the other copy of the menu reverts both
	// copies and takes the caret back to the copy the edit was made in, the
	// way undo goes back to the edit anywhere else. Redo does the same.
	test( 'undo from the other block reverts both and returns the caret to the edited block', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		const labels = editor.canvas.locator(
			'role=textbox[name="Navigation link text"i]'
		);
		const navigationBlocks = editor.canvas.getByRole( 'document', {
			name: 'Block: Navigation',
		} );

		await navigationBlocks.first().click();
		await labels.first().click();
		await page.keyboard.press( 'End' );
		await page.keyboard.type( 'X' );
		await expect( labels.last() ).toHaveText( 'ItemX' );

		await navigationBlocks.last().click();
		await labels.last().click();
		await expect.poll( () => getSelectedNavigationIndex( page ) ).toBe( 1 );

		await pageUtils.pressKeys( 'primary+z' );

		await expect( labels.first() ).toHaveText( 'Item' );
		await expect( labels.last() ).toHaveText( 'Item' );
		await expect.poll( () => getSelectedNavigationIndex( page ) ).toBe( 0 );
		expect( await getSelectedLabel( page ) ).toBe( 'Item' );

		// Redo returns it there too.
		await navigationBlocks.last().click();
		await labels.last().click();
		await expect.poll( () => getSelectedNavigationIndex( page ) ).toBe( 1 );
		await pageUtils.pressKeys( 'primaryShift+z' );
		await expect( labels.first() ).toHaveText( 'ItemX' );
		await expect( labels.last() ).toHaveText( 'ItemX' );
		await expect.poll( () => getSelectedNavigationIndex( page ) ).toBe( 0 );
		expect( await getSelectedLabel( page ) ).toBe( 'ItemX' );
	} );
} );

// P11. A structural change in one copy of a menu, and its undo, whichever
// copy comes first on the canvas, and so syncs first.
test.describe( 'Moving an item in one of two Navigation blocks using the same menu', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.beforeEach( async ( { admin, editor, requestUtils } ) => {
		const { id } = await requestUtils.createNavigationMenu( {
			title: 'Shared menu',
			content: [ 'One', 'Two' ]
				.map(
					( label ) =>
						`<!-- wp:navigation-link {"label":"${ label }","type":"custom","url":"https://example.com/${ label }","kind":"custom"} /-->`
				)
				.join( '' ),
		} );

		await admin.visitSiteEditor( {
			postId: 'emptytheme//index',
			postType: 'wp_template',
			canvas: 'edit',
		} );

		await editor.insertBlock( {
			name: 'core/navigation',
			attributes: { ref: id },
		} );
		await editor.insertBlock( {
			name: 'core/spacer',
			attributes: { height: '2000px' },
		} );
		await editor.insertBlock( {
			name: 'core/navigation',
			attributes: { ref: id },
		} );

		await expect(
			editor.canvas.locator(
				'role=textbox[name="Navigation link text"i]'
			)
		).toHaveCount( 4 );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
		await requestUtils.deleteAllMenus();
	} );

	for ( const [ edited, other ] of [
		[ 0, 1 ],
		[ 1, 0 ],
	] ) {
		test( `keeps the selection in block ${ edited + 1 } when its item is moved and the move is undone`, async ( {
			editor,
			page,
			pageUtils,
		} ) => {
			const navigationBlocks = editor.canvas.getByRole( 'document', {
				name: 'Block: Navigation',
			} );
			const editedBlock = navigationBlocks.nth( edited );
			const labelsIn = ( index: number ) =>
				navigationBlocks
					.nth( index )
					.locator( 'role=textbox[name="Navigation link text"i]' );

			await editedBlock.click();
			await labelsIn( edited ).first().click();
			await expect
				.poll( () => getSelectedNavigationIndex( page ) )
				.toBe( edited );
			await trackSelectionsIn( page, other );
			const scrollTop = await getCanvasScrollTop( page );

			await page
				.getByRole( 'toolbar', { name: 'Block tools' } )
				.getByRole( 'button', { name: 'Move right' } )
				.click();

			await expect( labelsIn( other ) ).toHaveText( [ 'Two', 'One' ] );
			expect( await getSelectedNavigationIndex( page ) ).toBe( edited );
			expect( await getSelectedLabel( page ) ).toBe( 'One' );

			await pageUtils.pressKeys( 'primary+z' );

			await expect( labelsIn( other ) ).toHaveText( [ 'One', 'Two' ] );
			await expect( labelsIn( edited ) ).toHaveText( [ 'One', 'Two' ] );
			expect( await getSelectedNavigationIndex( page ) ).toBe( edited );
			expect( await getSelectedLabel( page ) ).toBe( 'One' );
			expect( await getTrackedSelections( page ) ).toEqual( [] );
			expect( await getCanvasScrollTop( page ) ).toBe( scrollTop );
		} );
	}
} );
