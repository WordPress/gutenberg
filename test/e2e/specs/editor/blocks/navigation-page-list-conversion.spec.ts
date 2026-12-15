import type { Page } from '@playwright/test';
import {
	test as base,
	expect,
	type Admin,
	type Editor,
	type RequestUtils,
} from '@wordpress/e2e-test-utils-playwright';

const META_KEY = 'wp_navigation_auto_add_pages';

const MENU_CONTENT =
	'<!-- wp:navigation-link {"label":"Home","url":"https://example.com","kind":"custom"} /--><!-- wp:page-list /-->';

// `requestUtils.createPage()` takes no menu order or parent page.
function publishPage(
	requestUtils: RequestUtils,
	page: { title: string; menu_order?: number; parent?: number }
) {
	return requestUtils.rest< { id: number } >( {
		method: 'POST',
		path: '/wp/v2/pages',
		data: { ...page, status: 'publish' },
	} );
}

// A block as `getBlocks()` returns it.
type Block = {
	name: string;
	clientId: string;
	attributes: { label?: string };
};

type Utils = {
	admin: Admin;
	editor: Editor;
	page: Page;
	requestUtils: RequestUtils;
};

const test = base.extend< { pageListMenu: PageListMenu } >( {
	pageListMenu: async ( { admin, editor, page, requestUtils }, use ) => {
		await use( new PageListMenu( { admin, editor, page, requestUtils } ) );
	},
} );

test.describe( 'Navigation block: Page List converts to links on edit', () => {
	test.beforeEach( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.deleteAllPages(),
			requestUtils.deleteAllMenus(),
		] );
		// `deleteAllPages()` deletes one page of 100 results, and one test
		// creates 101 pages.
		await requestUtils.deleteAllPages();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.deleteAllPages(),
			requestUtils.deleteAllMenus(),
		] );
	} );

	test( 'shows the pages as Page Links and selecting one changes nothing', async ( {
		editor,
		pageListMenu,
	} ) => {
		const menu = await pageListMenu.setUp();

		const pageList = editor.canvas.getByRole( 'document', {
			name: 'Block: Page List',
		} );
		await pageListMenu.selectLink( 'Bravo' );
		await expect
			.poll( () => pageListMenu.getSelectedLabel() )
			.toBe( 'Bravo' );

		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 1,
				autoAdd: false,
				hasEdits: false,
			} );
		await expect( pageList ).toBeVisible();
	} );

	test( 'the default menu converts on edit and turns auto add on', async ( {
		admin,
		editor,
		page,
		pageListMenu,
		requestUtils,
	} ) => {
		for ( const title of [ 'Alpha', 'Bravo' ] ) {
			await requestUtils.createPage( { title, status: 'publish' } );
		}
		await admin.createNewPost();
		// No menus, so the block creates the default menu, a Page List.
		await editor.insertBlock( { name: 'core/navigation' } );
		await expect(
			editor.canvas
				.getByRole( 'document', { name: 'Block: Page List' } )
				.getByRole( 'document', { name: 'Block: Page Link' } )
		).toHaveCount( 2, { timeout: 10000 } );
		const menuId = await page.evaluate( () => {
			const blockEditor = window.wp.data.select( 'core/block-editor' );
			const [ clientId ] =
				blockEditor.getBlocksByName( 'core/navigation' );
			return blockEditor.getBlockAttributes( clientId ).ref;
		} );

		await pageListMenu.selectLink( 'Bravo' );
		await editor.clickBlockOptionsMenuItem( 'Delete' );

		await expect
			.poll( () => pageListMenu.getState( menuId ) )
			.toMatchObject( {
				pageLists: 0,
				autoAdd: true,
				labels: [ 'Alpha' ],
			} );
	} );

	test( 'outside a Navigation block, clicking a page selects the Page List', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		await requestUtils.createPage( { title: 'Alpha', status: 'publish' } );
		await admin.createNewPost();
		await editor.insertBlock( { name: 'core/page-list' } );
		const pageList = editor.canvas.getByRole( 'document', {
			name: 'Block: Page List',
		} );
		await expect( pageList.getByText( 'Alpha' ) ).toBeVisible( {
			timeout: 10000,
		} );
		// Select something else first, so the click is not on a selected list.
		await editor.canvas
			.getByRole( 'textbox', { name: 'Add title' } )
			.click();

		await pageList
			.getByRole( 'listitem' )
			.filter( { hasText: 'Alpha' } )
			.click();

		await expect
			.poll( () =>
				page.evaluate( () => {
					const blockEditor =
						window.wp.data.select( 'core/block-editor' );
					const clientId = blockEditor.getSelectedBlockClientId();
					return clientId && blockEditor.getBlockName( clientId );
				} )
			)
			.toBe( 'core/page-list' );
	} );

	test( 'a Page List that cannot be converted stays a Page List', async ( {
		admin,
		editor,
		requestUtils,
	} ) => {
		await requestUtils.createPage( { title: 'Alpha', status: 'publish' } );
		// Locked against removal, so it can't be replaced by links.
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Locked menu',
			content: '<!-- wp:page-list {"lock":{"remove":true}} /-->',
		} );
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/navigation',
			attributes: { ref: menu.id },
		} );

		const pageList = editor.canvas.getByRole( 'document', {
			name: 'Block: Page List',
		} );
		await expect( pageList.getByText( 'Alpha' ) ).toBeVisible( {
			timeout: 10000,
		} );
		await expect(
			pageList.getByRole( 'document', { name: 'Block: Page Link' } )
		).toHaveCount( 0 );
	} );

	test( 'a Page List with its own styles stays a Page List', async ( {
		admin,
		editor,
		requestUtils,
	} ) => {
		await requestUtils.createPage( { title: 'Alpha', status: 'publish' } );
		// Converting would drop the styles, so it keeps Detach and its warning.
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Styled menu',
			content:
				'<!-- wp:page-list {"style":{"color":{"text":"#ff0000"}}} /-->',
		} );
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/navigation',
			attributes: { ref: menu.id },
		} );

		const pageList = editor.canvas.getByRole( 'document', {
			name: 'Block: Page List',
		} );
		await expect( pageList.getByText( 'Alpha' ) ).toBeVisible( {
			timeout: 10000,
		} );
		await expect(
			pageList.getByRole( 'document', { name: 'Block: Page Link' } )
		).toHaveCount( 0 );
	} );

	test( 'a Page List in a Navigation block without a menu stays a Page List', async ( {
		admin,
		editor,
		requestUtils,
	} ) => {
		await requestUtils.createPage( { title: 'Alpha', status: 'publish' } );
		await admin.createNewPost();
		// No menu to switch "Auto add new pages" on for.
		await editor.insertBlock( {
			name: 'core/navigation',
			innerBlocks: [ { name: 'core/page-list' } ],
		} );

		const pageList = editor.canvas.getByRole( 'document', {
			name: 'Block: Page List',
		} );
		await expect( pageList.getByText( 'Alpha' ) ).toBeVisible( {
			timeout: 10000,
		} );
		await expect(
			pageList.getByRole( 'document', { name: 'Block: Page Link' } )
		).toHaveCount( 0 );
	} );

	test( 'a Page List in a submenu only takes what the submenu takes', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		await requestUtils.createPage( { title: 'Alpha', status: 'publish' } );
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Submenu menu',
			content:
				'<!-- wp:navigation-submenu {"label":"More","url":"https://example.com/more","kind":"custom"} --><!-- wp:page-list /--><!-- /wp:navigation-submenu -->',
		} );
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/navigation',
			attributes: { ref: menu.id },
		} );
		// The submenu's items are hidden until it opens, so wait on the store.
		await expect
			.poll(
				() =>
					page.evaluate( () => {
						const blockEditor =
							window.wp.data.select( 'core/block-editor' );
						const [ pageList ] =
							blockEditor.getBlocksByName( 'core/page-list' );
						return pageList
							? blockEditor
									.getBlockOrder( pageList )
									.map( blockEditor.getBlockName )
							: [];
					} ),
				{ timeout: 10000 }
			)
			.toEqual( [ 'core/navigation-link' ] );

		const allowed = await page.evaluate( () => {
			const blockEditor = window.wp.data.select( 'core/block-editor' );
			const [ pageList ] =
				blockEditor.getBlocksByName( 'core/page-list' );
			return {
				link: blockEditor.canInsertBlockType(
					'core/navigation-link',
					pageList
				),
				// A submenu doesn't take a Spacer, so its Page List can't.
				spacer: blockEditor.canInsertBlockType(
					'core/spacer',
					pageList
				),
			};
		} );
		expect( allowed ).toEqual( { link: true, spacer: false } );
	} );

	test( 'page links use the menu colors, not the submenu colors', async ( {
		admin,
		editor,
		requestUtils,
	} ) => {
		await requestUtils.createPage( { title: 'Alpha', status: 'publish' } );
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Colored menu',
			content: MENU_CONTENT,
		} );
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/navigation',
			attributes: {
				ref: menu.id,
				customTextColor: '#00ff00',
				customOverlayTextColor: '#ff0000',
			},
		} );

		const color = ( label: string ) =>
			editor.canvas
				.getByRole( 'textbox', { name: 'Navigation link text' } )
				.filter( { hasText: label } )
				.evaluate(
					( element ) => window.getComputedStyle( element ).color
				);
		await expect
			.poll( () => color( 'Alpha' ), { timeout: 10000 } )
			.toBe( await color( 'Home' ) );
	} );

	test( 'moving a link within the list converts it', async ( {
		editor,
		pageListMenu,
	} ) => {
		const menu = await pageListMenu.setUp();

		await pageListMenu.selectLink( 'Bravo' );
		await editor.clickBlockToolbarButton( 'Move left' );

		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 0,
				autoAdd: true,
				labels: [ 'Home', 'Bravo', 'Alpha', 'Charlie' ],
			} );
	} );

	test( 'moving a link out of the list converts it', async ( {
		pageListMenu,
	} ) => {
		const menu = await pageListMenu.setUp();

		// Dragging in List View lands here; dispatch the move directly.
		await pageListMenu.moveOutOfList( 'Charlie', 0 );

		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 0,
				autoAdd: true,
				labels: [ 'Charlie', 'Home', 'Alpha', 'Bravo' ],
			} );
	} );

	test( 'dropping a link into the list converts it', async ( {
		pageListMenu,
	} ) => {
		const menu = await pageListMenu.setUp();

		await pageListMenu.moveIntoList( 'Home', 1 );

		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 0,
				autoAdd: true,
				labels: [ 'Alpha', 'Home', 'Bravo', 'Charlie' ],
			} );
	} );

	test( 'a link dragged by its toolbar handle drops between the pages', async ( {
		editor,
		page,
		pageListMenu,
	} ) => {
		const menu = await pageListMenu.setUp();

		await editor.canvas
			.getByRole( 'textbox', { name: 'Navigation link text' } )
			.filter( { hasText: 'Home' } )
			.click();
		await editor.showBlockToolbar();
		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Drag', includeHidden: true } )
			.hover();
		await page.mouse.down();

		// Over the leading edge of Bravo, in the menu's row.
		const bravo = ( await editor.canvas
			.getByRole( 'document', { name: 'Block: Page Link' } )
			.filter( { hasText: 'Bravo' } )
			.boundingBox() )!;
		// Playwright needs two moves before every browser fires `dragover`.
		for ( let i = 0; i < 2; i += 1 ) {
			await page.mouse.move( bravo.x + 2, bravo.y + bravo.height / 2 );
		}
		await expect(
			page.getByTestId( 'block-list-insertion-point-indicator' )
		).toBeVisible();
		await page.mouse.up();

		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 0,
				autoAdd: true,
				labels: [ 'Alpha', 'Home', 'Bravo', 'Charlie' ],
			} );
	} );

	test( 'removing a link converts the list', async ( {
		editor,
		pageListMenu,
	} ) => {
		const menu = await pageListMenu.setUp();

		await pageListMenu.selectLink( 'Bravo' );
		await editor.clickBlockOptionsMenuItem( 'Delete' );

		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 0,
				autoAdd: true,
				labels: [ 'Home', 'Alpha', 'Charlie' ],
			} );
	} );

	test( 'deleting the first page selects the link before the list', async ( {
		editor,
		pageListMenu,
	} ) => {
		const menu = await pageListMenu.setUp();

		await pageListMenu.selectLink( 'Alpha' );
		await editor.clickBlockOptionsMenuItem( 'Delete' );

		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 0,
				labels: [ 'Home', 'Bravo', 'Charlie' ],
			} );
		await expect
			.poll( () => pageListMenu.getSelectedLabel() )
			.toBe( 'Home' );
	} );

	test( 'adding a link after one in the list converts it', async ( {
		editor,
		pageListMenu,
	} ) => {
		const menu = await pageListMenu.setUp();

		await pageListMenu.selectLink( 'Bravo' );
		await editor.clickBlockOptionsMenuItem( 'Add after' );

		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 0,
				autoAdd: true,
				// The new link has no label yet.
				labels: [ 'Home', 'Alpha', 'Bravo', undefined, 'Charlie' ],
			} );
	} );

	test( 'editing a label converts the list', async ( {
		page,
		pageListMenu,
	} ) => {
		const menu = await pageListMenu.setUp();

		await pageListMenu.selectLink( 'Bravo' );
		await page.keyboard.press( 'End' );
		await page.keyboard.type( ' Team' );

		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 0,
				autoAdd: true,
				labels: [ 'Home', 'Alpha', 'Bravo Team', 'Charlie' ],
			} );
	} );

	// The Page List's inner block controller cleans up when it unmounts,
	// between two keystrokes, which starts a new undo step. Fixed by #82706.
	test.fixme( 'one undo reverts typing a label and the conversion', async ( {
		page,
		pageListMenu,
	} ) => {
		const menu = await pageListMenu.setUp();

		await pageListMenu.selectLink( 'Bravo' );
		await page.keyboard.press( 'End' );
		await page.keyboard.type( ' Team' );
		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				labels: [ 'Home', 'Alpha', 'Bravo Team', 'Charlie' ],
			} );

		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Undo', exact: true } )
			.click();
		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 1,
				autoAdd: false,
				labels: [ 'Home', 'Alpha', 'Bravo', 'Charlie' ],
			} );
	} );

	test( 'one undo brings the Page List back and turns auto add off', async ( {
		editor,
		page,
		pageListMenu,
	} ) => {
		const menu = await pageListMenu.setUp();

		await pageListMenu.selectLink( 'Bravo' );
		await editor.clickBlockOptionsMenuItem( 'Delete' );
		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( { pageLists: 0, autoAdd: true } );

		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Undo', exact: true } )
			.click();

		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 1,
				autoAdd: false,
				labels: [ 'Home', 'Alpha', 'Bravo', 'Charlie' ],
			} );
	} );

	test( 'the setting shows as on while the menu has a Page List', async ( {
		pageListMenu,
	} ) => {
		const menu = await pageListMenu.setUp();

		// The Page List already shows every new page, so the setting reads
		// as on, without an edit to the menu.
		const toggle = await pageListMenu.getAutoAddToggle();
		await expect( toggle ).toBeChecked();
		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 1,
				autoAdd: false,
				hasEdits: false,
			} );
	} );

	test( 'a Page List limited to one parent page leaves the setting as saved', async ( {
		admin,
		editor,
		requestUtils,
		pageListMenu,
	} ) => {
		const services = await publishPage( requestUtils, {
			title: 'Services',
		} );
		await publishPage( requestUtils, {
			title: 'Consulting',
			parent: services.id,
		} );
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Services menu',
			content: `<!-- wp:navigation-link {"label":"Home","url":"https://example.com","kind":"custom"} /--><!-- wp:page-list {"parentPageID":${ services.id }} /-->`,
		} );
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/navigation',
			attributes: { ref: menu.id },
		} );
		await expect(
			editor.canvas
				.getByRole( 'document', { name: 'Block: Page List' } )
				.getByRole( 'document', { name: 'Block: Page Link' } )
		).toHaveCount( 1, { timeout: 10000 } );

		// The Page List shows only the pages under Services, so other new
		// pages depend on the setting, which reads as saved and changes the
		// setting alone.
		const toggle = await pageListMenu.getAutoAddToggle();
		await expect( toggle ).not.toBeChecked();
		await toggle.click();
		await expect( toggle ).toBeChecked();
		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 1,
				autoAdd: true,
				labels: [ 'Home', 'Consulting' ],
			} );
	} );

	test( 'switching the setting off turns the Page List into links, and one undo brings it back', async ( {
		page,
		pageListMenu,
	} ) => {
		const menu = await pageListMenu.setUp();
		const toggle = await pageListMenu.getAutoAddToggle();

		await toggle.click();
		await expect( toggle ).not.toBeChecked();
		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 0,
				autoAdd: false,
				hasEdits: true,
				labels: [ 'Home', 'Alpha', 'Bravo', 'Charlie' ],
			} );

		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Undo', exact: true } )
			.click();
		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 1,
				autoAdd: false,
				labels: [ 'Home', 'Alpha', 'Bravo', 'Charlie' ],
			} );
		await expect( toggle ).toBeChecked();
	} );

	test( 'after switching the setting off, saving stores the links with the setting off', async ( {
		page,
		pageListMenu,
		requestUtils,
	} ) => {
		const menu = await pageListMenu.setUp();
		const toggle = await pageListMenu.getAutoAddToggle();
		await toggle.click();
		await expect( toggle ).not.toBeChecked();

		const topBar = page.getByRole( 'region', { name: 'Editor top bar' } );
		await topBar
			.getByRole( 'button', { name: 'Save', exact: true } )
			.click();
		await page
			.getByRole( 'region', { name: 'Editor publish' } )
			.getByRole( 'button', { name: 'Save', exact: true } )
			.click();

		await expect
			.poll( async () => {
				const savedMenu = await requestUtils.rest< {
					content: { raw: string };
					meta: Record< string, unknown >;
				} >( {
					path: `/wp/v2/navigation/${ menu.id }`,
					params: { context: 'edit' },
				} );
				return {
					hasPageList:
						savedMenu.content.raw.includes( 'wp:page-list' ),
					links: (
						savedMenu.content.raw.match(
							/<!-- wp:navigation-link /g
						) ?? []
					).length,
					autoAdd: savedMenu.meta[ META_KEY ],
				};
			} )
			.toEqual( { hasPageList: false, links: 4, autoAdd: false } );
	} );

	test( 'undo and redo take a link moved out of the list in one step', async ( {
		page,
		pageListMenu,
	} ) => {
		const menu = await pageListMenu.setUp();
		const converted = {
			pageLists: 0,
			autoAdd: true,
			labels: [ 'Charlie', 'Home', 'Alpha', 'Bravo' ],
		};

		// The move changes the menu's own items as well as the list's.
		await pageListMenu.moveOutOfList( 'Charlie', 0 );
		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( converted );

		const topBar = page.getByRole( 'region', { name: 'Editor top bar' } );
		await topBar
			.getByRole( 'button', { name: 'Undo', exact: true } )
			.click();
		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 1,
				autoAdd: false,
				labels: [ 'Home', 'Alpha', 'Bravo', 'Charlie' ],
			} );

		await topBar
			.getByRole( 'button', { name: 'Redo', exact: true } )
			.click();
		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( converted );
	} );

	test( 'with more than 100 pages the list stays a Page List', async ( {
		editor,
		pageListMenu,
		requestUtils,
	} ) => {
		const titles = Array.from(
			{ length: 101 },
			( _, index ) => `Page ${ index }`
		);
		for ( let i = 0; i < titles.length; i += 20 ) {
			await Promise.all(
				titles
					.slice( i, i + 20 )
					.map( ( title ) =>
						requestUtils.createPage( { title, status: 'publish' } )
					)
			);
		}
		await pageListMenu.openMenu();

		const pageList = editor.canvas.getByRole( 'document', {
			name: 'Block: Page List',
		} );
		await expect( pageList.locator( 'li' ).first() ).toBeVisible( {
			timeout: 10000,
		} );
		await expect(
			pageList.getByRole( 'document', { name: 'Block: Page Link' } )
		).toHaveCount( 0 );
	} );

	test( 'after converting and saving, a new page is added at the end', async ( {
		editor,
		page,
		pageListMenu,
		requestUtils,
	} ) => {
		const menu = await pageListMenu.setUp();

		await pageListMenu.selectLink( 'Bravo' );
		await editor.clickBlockOptionsMenuItem( 'Delete' );
		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( { pageLists: 0, autoAdd: true } );

		await page.evaluate(
			( id ) =>
				window.wp.data
					.dispatch( 'core' )
					.saveEditedEntityRecord( 'postType', 'wp_navigation', id ),
			menu.id
		);

		const delta = await publishPage( requestUtils, {
			title: 'Delta',
			menu_order: 0,
		} );
		const saved = await requestUtils.rest( {
			path: `/wp/v2/navigation/${ menu.id }`,
			params: { context: 'edit' },
		} );
		expect( saved.meta[ META_KEY ] ).toBe( true );
		expect( saved.content.raw ).not.toContain( 'wp:page-list' );
		const content = saved.content.raw;
		expect( content.indexOf( `"id":${ delta.id }` ) ).toBeGreaterThan(
			content.indexOf( '"label":"Charlie"' )
		);
	} );

	test( 'a page created from the List View appender is linked where it was added', async ( {
		page,
		pageListMenu,
		requestUtils,
	} ) => {
		const menu = await pageListMenu.setUp();
		await pageListMenu.getAutoAddToggle();

		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Add page' } )
			.click();
		await pageListMenu.createPage( 'Delta' );

		const [ delta ] = await requestUtils.rest( {
			path: '/wp/v2/pages',
			params: { search: 'Delta', status: 'publish' },
		} );
		expect( delta ).toBeDefined();

		// The Page List would show the new page as well, so it becomes links
		// without one to the new page, and the menu adds new pages instead.
		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 0,
				autoAdd: true,
				labels: [ 'Home', 'Alpha', 'Bravo', 'Charlie', 'Delta' ],
			} );
	} );

	test( 'a page created from the canvas appender is linked where it was added', async ( {
		editor,
		pageListMenu,
		requestUtils,
	} ) => {
		const menu = await pageListMenu.setUp();

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Navigation' } )
			.getByLabel( 'Add page' )
			.first()
			.click();
		await pageListMenu.createPage( 'Delta' );

		const [ delta ] = await requestUtils.rest( {
			path: '/wp/v2/pages',
			params: { search: 'Delta', status: 'publish' },
		} );
		expect( delta ).toBeDefined();
		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 0,
				autoAdd: true,
				labels: [ 'Home', 'Alpha', 'Bravo', 'Charlie', 'Delta' ],
			} );
	} );

	test( 'a draft page created from the appender is linked where it was added', async ( {
		editor,
		pageListMenu,
		requestUtils,
	} ) => {
		const menu = await pageListMenu.setUp();

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Navigation' } )
			.getByLabel( 'Add page' )
			.first()
			.click();
		await pageListMenu.createPage( 'Delta', { publish: false } );

		const [ delta ] = await requestUtils.rest( {
			path: '/wp/v2/pages',
			params: { search: 'Delta', status: 'draft' },
		} );
		expect( delta ).toBeDefined();

		// The Page List would show the page once it is published.
		await expect
			.poll( () => pageListMenu.getState( menu.id ) )
			.toMatchObject( {
				pageLists: 0,
				autoAdd: true,
				labels: [ 'Home', 'Alpha', 'Bravo', 'Charlie', 'Delta' ],
			} );
	} );
} );

class PageListMenu {
	admin: Admin;
	editor: Editor;
	page: Page;
	requestUtils: RequestUtils;

	constructor( { admin, editor, page, requestUtils }: Utils ) {
		this.admin = admin;
		this.editor = editor;
		this.page = page;
		this.requestUtils = requestUtils;
	}

	async setUp() {
		for ( const [ index, title ] of [
			'Alpha',
			'Bravo',
			'Charlie',
		].entries() ) {
			await publishPage( this.requestUtils, {
				title,
				menu_order: index + 1,
			} );
		}
		const menu = await this.openMenu();
		await expect(
			this.editor.canvas
				.getByRole( 'document', { name: 'Block: Page List' } )
				.getByRole( 'document', { name: 'Block: Page Link' } )
		).toHaveCount( 3, { timeout: 10000 } );
		return menu;
	}

	// One click, like the menu's other links: the Page List has no overlay
	// of its own. The Navigation block is already selected after insertion.
	async selectLink( label: string ) {
		await this.editor.canvas
			.getByRole( 'document', { name: 'Block: Page List' } )
			.getByRole( 'textbox', { name: 'Navigation link text' } )
			.filter( { hasText: label } )
			.click();
	}

	// The setting in the List View tab of the block's settings.
	async getAutoAddToggle() {
		await this.editor.openDocumentSettingsSidebar();
		const settings = this.page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await settings.getByRole( 'tab', { name: 'List View' } ).click();
		return settings.getByRole( 'switch', { name: 'Auto add new pages' } );
	}

	// Creates a page from the link UI that an appender opened.
	async createPage( title: string, { publish = true } = {} ) {
		await this.page
			.getByRole( 'combobox', { name: 'Search or type URL' } )
			.fill( title );
		await this.page.getByRole( 'button', { name: 'Create page' } ).click();
		await expect(
			this.page.getByRole( 'textbox', { name: 'Title' } )
		).toHaveValue( title );
		if ( ! publish ) {
			await this.page
				.getByRole( 'checkbox', { name: 'Publish' } )
				.uncheck();
		}
		await this.page.getByRole( 'button', { name: 'Create page' } ).click();
		await expect(
			this.page
				.getByRole( 'button', { name: 'Dismiss this notice' } )
				.filter( { hasText: `${ title } page created successfully.` } )
		).toBeVisible();
	}

	async getSelectedLabel() {
		return this.page.evaluate( () => {
			const blockEditor = window.wp.data.select( 'core/block-editor' );
			const clientId = blockEditor.getSelectedBlockClientId();
			return clientId
				? blockEditor.getBlockAttributes( clientId ).label
				: null;
		} );
	}

	async openMenu() {
		const menu = await this.requestUtils.createNavigationMenu( {
			title: 'Page List menu',
			content: MENU_CONTENT,
		} );
		await this.admin.createNewPost();
		await this.editor.insertBlock( {
			name: 'core/navigation',
			attributes: { ref: menu.id },
		} );
		return menu;
	}

	async getState( menuId: number ) {
		return this.page.evaluate(
			( { id, metaKey } ) => {
				const blockEditor =
					window.wp.data.select( 'core/block-editor' );
				const core = window.wp.data.select( 'core' );
				const [ navigationId ] =
					blockEditor.getBlocksByName( 'core/navigation' );
				const labels = ( blocks: Block[] ): unknown[] =>
					blocks.flatMap( ( block ) =>
						block.name === 'core/page-list'
							? // Controlled inner blocks are left out of the
								// parent's tree, so read them from the list.
								labels(
									blockEditor.getBlocks( block.clientId )
								)
							: [ block.attributes.label ]
					);
				return {
					pageLists:
						blockEditor.getBlocksByName( 'core/page-list' ).length,
					autoAdd: !! core.getEditedEntityRecord(
						'postType',
						'wp_navigation',
						id
					)?.meta?.[ metaKey ],
					hasEdits: core.hasEditsForEntityRecord(
						'postType',
						'wp_navigation',
						id
					),
					labels: labels( blockEditor.getBlocks( navigationId ) ),
				};
			},
			{ id: menuId, metaKey: META_KEY }
		);
	}

	async moveOutOfList( label: string, index: number ) {
		await this.page.evaluate(
			( { linkLabel, toIndex } ) => {
				const blockEditor =
					window.wp.data.select( 'core/block-editor' );
				const [ navigationId ] =
					blockEditor.getBlocksByName( 'core/navigation' );
				const [ pageListId ] =
					blockEditor.getBlocksByName( 'core/page-list' );
				const link = blockEditor
					.getBlocks( pageListId )
					.find(
						( block: Block ) => block.attributes.label === linkLabel
					);
				window.wp.data
					.dispatch( 'core/block-editor' )
					.moveBlocksToPosition(
						[ link.clientId ],
						pageListId,
						navigationId,
						toIndex
					);
			},
			{ linkLabel: label, toIndex: index }
		);
	}

	async moveIntoList( label: string, index: number ) {
		await this.page.evaluate(
			( { linkLabel, toIndex } ) => {
				const blockEditor =
					window.wp.data.select( 'core/block-editor' );
				const [ navigationId ] =
					blockEditor.getBlocksByName( 'core/navigation' );
				const [ pageListId ] =
					blockEditor.getBlocksByName( 'core/page-list' );
				const link = blockEditor
					.getBlocks( navigationId )
					.find(
						( block: Block ) => block.attributes.label === linkLabel
					);
				window.wp.data
					.dispatch( 'core/block-editor' )
					.moveBlocksToPosition(
						[ link.clientId ],
						navigationId,
						pageListId,
						toIndex
					);
			},
			{ linkLabel: label, toIndex: index }
		);
	}
}
