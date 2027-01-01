import type { Page } from '@playwright/test';
import type { Editor, PageUtils } from '@wordpress/e2e-test-utils-playwright';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

type CaretPosition =
	'start' | 'middle' | 'end' | 'start-selected' | 'end-selected';

/**
 * Clicks into the middle paragraph and puts the caret at its start, its end
 * or a few characters before its end, or selects five characters from one of
 * its edges.
 *
 * @param options           Options.
 * @param options.editor    Editor test utils.
 * @param options.pageUtils Page test utils.
 * @param where             Where to put the caret.
 */
async function placeCaret(
	{ editor, pageUtils }: { editor: Editor; pageUtils: PageUtils },
	where: CaretPosition
) {
	// Clear the selection first: the selected block's toolbar can cover the
	// paragraph to click.
	await editor.page.evaluate( () =>
		( window as any ).wp.data
			.dispatch( 'core/block-editor' )
			.clearSelectedBlock()
	);
	await editor.canvas.getByText( 'Bravo block' ).click();
	await pageUtils.pressKeys( where.startsWith( 'start' ) ? 'Home' : 'End' );
	if ( where === 'middle' ) {
		await pageUtils.pressKeys( 'ArrowLeft', { times: 3 } );
	}
	if ( where === 'end-selected' ) {
		await pageUtils.pressKeys( 'Shift+ArrowLeft', { times: 5 } );
	}
	if ( where === 'start-selected' ) {
		await pageUtils.pressKeys( 'Shift+ArrowRight', { times: 5 } );
	}
}

/**
 * Returns the text of the block that holds the DOM caret, and of the block
 * the editor has selected.
 *
 * @param options        Options.
 * @param options.editor Editor test utils.
 * @param options.page   Playwright page.
 */
function getCaretBlocks( { editor, page }: { editor: Editor; page: Page } ) {
	return Promise.all( [
		editor.canvas.locator( ':root' ).evaluate( ( root ) => {
			const node = root.ownerDocument.getSelection()?.anchorNode;
			const element =
				node?.nodeType === node?.ELEMENT_NODE
					? ( node as Element )
					: node?.parentElement;
			return element?.closest( '[data-block]' )?.textContent ?? null;
		} ),
		page.evaluate( () => {
			const { getSelectionStart, getBlockAttributes } = (
				window as any
			 ).wp.data.select( 'core/block-editor' );
			const { clientId } = getSelectionStart();
			return clientId
				? getBlockAttributes( clientId )?.content?.toString()
				: null;
		} ),
	] );
}

function setContainment( page: Page, on: boolean ) {
	return page.evaluate(
		( value ) =>
			( window as any ).wp.data
				.dispatch( 'core/preferences' )
				.set( 'core', 'keepCaretInsideBlock', value ),
		on
	);
}

// On a device whose primary input is not touch, each block is its own
// editing host, as before `editableRoot`: keys that move the caret to the
// start or end of the editing host keep it in the block, and with "Contain
// text cursor inside block" on, arrow keys at the block edge do too. See
// https://github.com/WordPress/gutenberg/issues/88359.
test.describe( 'Block boundaries without touch input (@firefox, @webkit)', () => {
	test.beforeEach( async ( { admin, editor } ) => {
		await admin.createNewPost();
		for ( const content of [
			'Alpha block',
			'Bravo block',
			'Charlie block',
		] ) {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content },
			} );
		}
	} );

	test.afterEach( async ( { page } ) => {
		await setContainment( page, false );
	} );

	for ( const containment of [ false, true ] ) {
		for ( const key of [ 'Control+Home', 'Control+End' ] ) {
			test( `keeps the caret in the block on ${ key } (containment ${
				containment ? 'on' : 'off'
			})`, async ( { editor, page, pageUtils } ) => {
				await setContainment( page, containment );
				await placeCaret( { editor, pageUtils }, 'middle' );
				await page.keyboard.press( key );

				await expect
					.poll( () => getCaretBlocks( { editor, page } ) )
					.toEqual( [ 'Bravo block', 'Bravo block' ] );
			} );
		}
	}

	const containedKeys: [ string, CaretPosition ][] = [
		[ 'ArrowUp', 'start' ],
		[ 'ArrowLeft', 'start' ],
		[ 'ArrowDown', 'end' ],
		[ 'ArrowRight', 'end' ],
		[ 'Control+ArrowLeft', 'start' ],
		[ 'Control+ArrowRight', 'end' ],
		[ 'ArrowDown', 'end-selected' ],
		[ 'ArrowUp', 'start-selected' ],
	];
	for ( const [ key, where ] of containedKeys ) {
		test( `keeps the caret in the block on ${ key } from ${ where } with containment on`, async ( {
			editor,
			page,
			pageUtils,
		} ) => {
			await setContainment( page, true );
			await placeCaret( { editor, pageUtils }, where );
			await page.keyboard.press( key );

			await expect
				.poll( () => getCaretBlocks( { editor, page } ) )
				.toEqual( [ 'Bravo block', 'Bravo block' ] );
		} );
	}
} );
