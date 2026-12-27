import { test, expect } from '@wordpress/e2e-test-utils-playwright';
import type { Page } from '@playwright/test';

interface NavigationMenuResponse {
	id: number;
	title: { raw: string };
	content: { raw: string };
	status: string;
}

const MENU_CONTENT =
	'<!-- wp:navigation-link {"label":"Menu Link","type":"custom","url":"http://localhost:8889/#menu-link","kind":"custom"} /-->';

test.describe( 'Navigation block - Menu actions', () => {
	let menu: { id: number };

	test.beforeEach( async ( { admin, editor, requestUtils } ) => {
		await requestUtils.deleteAllMenus();
		menu = await requestUtils.createNavigationMenu( {
			title: 'Test Menu',
			content: MENU_CONTENT,
		} );
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/navigation',
			attributes: { ref: menu.id },
		} );
		await editor.openDocumentSettingsSidebar();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.deleteAllPosts(),
			requestUtils.deleteAllMenus(),
		] );
	} );

	/**
	 * Returns the toggle of the menu selector in the block inspector.
	 *
	 * @param page  The page.
	 * @param title The title of the menu.
	 */
	function getMenuSelector( page: Page, title: string ) {
		return page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: title, exact: true } );
	}

	test( 'renames the menu', async ( { page, requestUtils } ) => {
		const menuSelector = getMenuSelector( page, 'Test Menu' );
		await menuSelector.click();
		await page.getByRole( 'menuitem', { name: 'Rename' } ).click();

		const dialog = page.getByRole( 'dialog', { name: 'Rename menu' } );
		const nameInput = dialog.getByRole( 'textbox', { name: 'Name' } );
		await expect( nameInput ).toBeFocused();
		await expect( nameInput ).toHaveValue( 'Test Menu' );

		await nameInput.fill( 'Main Menu' );
		await page.keyboard.press( 'Enter' );

		await expect( dialog ).toBeHidden();
		await expect(
			page
				.getByRole( 'button', { name: 'Dismiss this notice' } )
				.filter( { hasText: 'Renamed Navigation Menu' } )
		).toBeVisible();
		await expect( getMenuSelector( page, 'Main Menu' ) ).toBeVisible();

		// The title is saved without saving the post.
		const savedMenu = await requestUtils.rest< NavigationMenuResponse >( {
			path: `/wp/v2/navigation/${ menu.id }`,
			params: { context: 'edit' },
		} );
		expect( savedMenu.title.raw ).toBe( 'Main Menu' );
	} );

	test( 'returns focus to the menu selector when renaming is cancelled', async ( {
		page,
	} ) => {
		const menuSelector = getMenuSelector( page, 'Test Menu' );
		await menuSelector.focus();
		await page.keyboard.press( 'Enter' );

		const renameItem = page.getByRole( 'menuitem', { name: 'Rename' } );
		await expect( renameItem ).toBeVisible();
		// Move to the item with the keyboard, as a keyboard user would.
		while (
			! ( await renameItem.evaluate(
				( element ) => element === element.ownerDocument.activeElement
			) )
		) {
			await page.keyboard.press( 'ArrowDown' );
		}
		await page.keyboard.press( 'Enter' );

		const dialog = page.getByRole( 'dialog', { name: 'Rename menu' } );
		await expect(
			dialog.getByRole( 'textbox', { name: 'Name' } )
		).toBeFocused();

		await page.keyboard.press( 'Escape' );

		await expect( dialog ).toBeHidden();
		await expect( menuSelector ).toBeFocused();
	} );

	test( 'duplicates the menu and switches to the copy', async ( {
		editor,
		page,
		requestUtils,
	} ) => {
		await getMenuSelector( page, 'Test Menu' ).click();
		await page.getByRole( 'menuitem', { name: 'Duplicate' } ).click();

		await expect(
			page
				.getByRole( 'button', { name: 'Dismiss this notice' } )
				.filter( { hasText: 'Duplicated Navigation Menu' } )
		).toBeVisible();
		await expect(
			getMenuSelector( page, 'Test Menu (Copy)' )
		).toBeVisible();

		const menus = await requestUtils.rest< NavigationMenuResponse[] >( {
			path: '/wp/v2/navigation',
			params: { context: 'edit', per_page: 100 },
		} );
		const copy = menus.find(
			( { title } ) => title.raw === 'Test Menu (Copy)'
		);
		if ( ! copy ) {
			throw new Error( 'The copy of the menu was not created.' );
		}
		expect( copy.status ).toBe( 'publish' );
		expect( copy.content.raw ).toContain( '"label":"Menu Link"' );

		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/navigation', attributes: { ref: copy.id } },
			] );

		// The original menu is unchanged.
		expect( menus.find( ( { id } ) => id === menu.id )?.title.raw ).toBe(
			'Test Menu'
		);
	} );

	test( 'deletes the menu after confirmation', async ( {
		editor,
		page,
		requestUtils,
	} ) => {
		await getMenuSelector( page, 'Test Menu' ).click();
		await page.getByRole( 'menuitem', { name: 'Delete' } ).click();

		const dialog = page.getByRole( 'dialog' );
		await expect( dialog ).toContainText(
			'Are you sure you want to delete this Navigation Menu?'
		);
		await dialog.getByRole( 'button', { name: 'Delete' } ).click();

		await expect(
			page
				.getByRole( 'button', { name: 'Dismiss this notice' } )
				.filter( { hasText: 'Navigation Menu successfully deleted.' } )
		).toBeVisible();
		await expect(
			editor.canvas.getByText(
				'Navigation Menu has been deleted or is unavailable.'
			)
		).toBeVisible();

		const menus = await requestUtils.rest< NavigationMenuResponse[] >( {
			path: '/wp/v2/navigation',
			params: { context: 'edit', status: 'any' },
		} );
		expect( menus ).toHaveLength( 0 );
	} );

	test( 'keeps the menu when deletion is cancelled', async ( {
		page,
		requestUtils,
	} ) => {
		await getMenuSelector( page, 'Test Menu' ).click();
		await page.getByRole( 'menuitem', { name: 'Delete' } ).click();
		await page
			.getByRole( 'dialog' )
			.getByRole( 'button', { name: 'Cancel' } )
			.click();

		await expect( page.getByRole( 'dialog' ) ).toBeHidden();
		await expect( getMenuSelector( page, 'Test Menu' ) ).toBeVisible();

		const savedMenu = await requestUtils.rest< NavigationMenuResponse >( {
			path: `/wp/v2/navigation/${ menu.id }`,
		} );
		expect( savedMenu.id ).toBe( menu.id );
	} );

	test( 'no longer shows the menu controls in the Advanced panel', async ( {
		page,
	} ) => {
		const settings = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await settings.getByRole( 'tab', { name: 'Settings' } ).click();
		await settings.getByRole( 'button', { name: 'Advanced' } ).click();

		await expect(
			settings.getByRole( 'textbox', { name: 'Menu name' } )
		).toBeHidden();
		await expect(
			settings.getByRole( 'button', { name: 'Delete menu' } )
		).toBeHidden();
		await expect(
			settings.getByRole( 'link', { name: 'Manage menus' } )
		).toBeHidden();
	} );
} );
