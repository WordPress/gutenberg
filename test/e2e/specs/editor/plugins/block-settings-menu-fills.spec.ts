import type { Locator, Page } from '@playwright/test';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

// The enabled items of the test plugin's fills, in the order of its fills.
const FILL_ITEMS = [
	'Fill closing the menu',
	'Fill with a dashicon',
	'Fill with an SVG icon',
	'Fill without onClose',
	'Grouped fill one',
	'Grouped fill two',
	'Array fill one',
	'Array fill two',
	'Wrapper component fill',
	'Paragraph only fill',
	'Small fill',
	'Fill opening a modal',
];

/**
 * Presses ArrowDown until the given menu item has focus.
 *
 * @param page The page.
 * @param item The menu item to reach.
 */
async function arrowDownTo( page: Page, item: Locator ) {
	for ( let i = 0; i < 40; i++ ) {
		if (
			await item.evaluate( ( node ) => node === document.activeElement )
		) {
			return;
		}
		await page.keyboard.press( 'ArrowDown' );
	}
	throw new Error( 'ArrowDown never reached the menu item.' );
}

test.describe( 'Block settings menu fills', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activatePlugin(
			'gutenberg-test-plugin-block-settings-menu-fills'
		);
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deactivatePlugin(
			'gutenberg-test-plugin-block-settings-menu-fills'
		);
	} );

	test( 'shows every fill in the block Options menu', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'First' },
		} );
		await editor.clickBlockToolbarButton( 'Options' );
		const menu = page.getByRole( 'menu', { name: 'Options' } );

		for ( const name of FILL_ITEMS ) {
			await expect(
				menu.getByRole( 'menuitem', { name } )
			).toBeVisible();
		}
		await expect(
			menu.getByRole( 'menuitem', { name: 'Disabled fill' } )
		).toBeDisabled();
		await expect(
			menu
				.getByRole( 'group', { name: 'Plugin group' } )
				.getByRole( 'menuitem' )
		).toHaveText( [ 'Grouped fill one', 'Grouped fill two' ] );
	} );

	test( 'shows a PluginBlockSettingsMenuItem only for its allowed blocks', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { content: 'Heading' },
		} );
		await editor.clickBlockToolbarButton( 'Options' );
		const menu = page.getByRole( 'menu', { name: 'Options' } );

		await expect(
			menu.getByRole( 'menuitem', { name: 'Fill closing the menu' } )
		).toBeVisible();
		await expect(
			menu.getByRole( 'menuitem', { name: 'Paragraph only fill' } )
		).toBeHidden();
	} );

	test( 'passes the selected blocks to fills', async ( { editor, page } ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'First' },
		} );
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { content: 'Second' },
		} );
		await editor.selectBlocks(
			editor.canvas.getByRole( 'document', { name: 'Block: Paragraph' } ),
			editor.canvas.getByRole( 'document', { name: 'Block: Heading' } )
		);
		await editor.clickBlockToolbarButton( 'Options' );
		await page
			.getByRole( 'menu', { name: 'Options' } )
			.getByRole( 'menuitem', { name: 'Fill closing the menu' } )
			.click();

		await expect( page.getByTestId( 'snackbar' ) ).toContainText(
			'Clicked "Fill closing the menu" for core/paragraph, core/heading'
		);
	} );

	test( 'closes the menu only when a fill calls onClose', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'First' },
		} );
		await editor.clickBlockToolbarButton( 'Options' );
		const menu = page.getByRole( 'menu', { name: 'Options' } );
		const snackbar = page.getByTestId( 'snackbar' );

		await menu
			.getByRole( 'menuitem', { name: 'Fill without onClose' } )
			.click();
		await expect( snackbar ).toContainText(
			'Clicked "Fill without onClose"'
		);
		await expect( menu ).toBeVisible();

		await menu
			.getByRole( 'menuitem', { name: 'Fill closing the menu' } )
			.click();
		await expect( snackbar ).toContainText(
			'Clicked "Fill closing the menu" for core/paragraph'
		);
		await expect( menu ).toBeHidden();
	} );

	test( 'returns the focus to the Options button after a modal a fill opened', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'First' },
		} );
		await editor.clickBlockToolbarButton( 'Options' );
		await page
			.getByRole( 'menu', { name: 'Options' } )
			.getByRole( 'menuitem', { name: 'Fill opening a modal' } )
			.click();
		const modal = page.getByRole( 'dialog', { name: 'Plugin modal' } );

		await expect( modal ).toBeFocused();
		await page.keyboard.press( 'Escape' );
		await expect( modal ).toBeHidden();
		await expect(
			page
				.getByRole( 'toolbar', { name: 'Block tools' } )
				.getByRole( 'button', { name: 'Options' } )
		).toBeFocused();
	} );

	test( 'focuses the menu and not a fill when opened with a click', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'First' },
		} );
		await editor.clickBlockToolbarButton( 'Options' );
		await expect(
			page.getByRole( 'menu', { name: 'Options' } )
		).toBeFocused();
	} );

	test( 'reaches every fill with the keyboard', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'First' },
		} );
		const optionsButton = page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Options' } );
		const menu = page.getByRole( 'menu', { name: 'Options' } );

		await optionsButton.focus();
		await page.keyboard.press( 'Enter' );
		await expect( menu.getByRole( 'menuitem' ).first() ).toBeFocused();

		const reached: string[] = [];
		for ( let i = 0; i < 40; i++ ) {
			const name = await page.evaluate(
				() => document.activeElement?.textContent?.trim() ?? ''
			);
			if ( reached.includes( name ) ) {
				break;
			}
			reached.push( name );
			await page.keyboard.press( 'ArrowDown' );
		}
		expect( reached ).toEqual( expect.arrayContaining( FILL_ITEMS ) );

		await arrowDownTo(
			page,
			menu.getByRole( 'menuitem', { name: 'Wrapper component fill' } )
		);
		await page.keyboard.press( 'Enter' );
		await expect( page.getByTestId( 'snackbar' ) ).toContainText(
			'Clicked "Wrapper component fill" for core/paragraph'
		);
		await expect( menu ).toBeHidden();

		await optionsButton.focus();
		await page.keyboard.press( 'Enter' );
		await expect( menu.getByRole( 'menuitem' ).first() ).toBeFocused();
		await page.keyboard.press( 'Escape' );
		await expect( menu ).toBeHidden();
		await expect( optionsButton ).toBeFocused();
	} );

	test( 'shows the fills in the List View Options menu', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'First' },
		} );
		await pageUtils.pressKeys( 'access+o' );
		await page
			.getByRole( 'treegrid', { name: 'Block navigation structure' } )
			.getByRole( 'button', { name: 'Options' } )
			.click();
		const menu = page.getByRole( 'menu', { name: 'Options' } );

		for ( const name of FILL_ITEMS ) {
			await expect(
				menu.getByRole( 'menuitem', { name } )
			).toBeVisible();
		}
		await menu
			.getByRole( 'menuitem', { name: 'Grouped fill one' } )
			.click();
		await expect( page.getByTestId( 'snackbar' ) ).toContainText(
			'Clicked "Grouped fill one" for core/paragraph'
		);
	} );

	test( 'shows the fills in the menu opened with a right-click', async ( {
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
		await editor.canvas
			.locator( '[data-type="core/group"]' )
			.click( { button: 'right', position: { x: 20, y: 20 } } );
		const menu = page.getByRole( 'menu', { name: 'Options' } );

		await expect(
			menu.getByRole( 'menuitem', { name: 'Paragraph only fill' } )
		).toBeHidden();
		await menu.getByRole( 'menuitem', { name: 'Array fill two' } ).click();
		await expect( page.getByTestId( 'snackbar' ) ).toContainText(
			'Clicked "Array fill two" for core/group'
		);
	} );
} );
