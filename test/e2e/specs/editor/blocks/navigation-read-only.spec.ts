import {
	test,
	expect,
	type RequestUtils,
} from '@wordpress/e2e-test-utils-playwright';

interface NavigationMenuResponse {
	title: { raw: string };
	content: { raw: string };
	status: string;
	modified_gmt: string;
}

const EDITOR_USERNAME = 'navigation-read-only-editor';
const EDITOR_PASSWORD = 'password';

test.describe( 'Navigation block for a default Editor without Navigation Menu write capabilities', () => {
	test.use( { storageState: { cookies: [], origins: [] } } );

	const resetTestData = async ( requestUtils: RequestUtils ) => {
		await requestUtils.deleteAllPosts();
		await requestUtils.deleteAllMenus();
		await requestUtils.deleteAllUsers();
	};

	test.beforeEach( async ( { requestUtils } ) => {
		await resetTestData( requestUtils );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await resetTestData( requestUtils );
	} );

	test( 'can view and switch published menus while create, update, and delete permissions are false', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		await requestUtils.createUser( {
			username: EDITOR_USERNAME,
			email: `${ EDITOR_USERNAME }@example.com`,
			password: EDITOR_PASSWORD,
			roles: [ 'editor' ],
		} );

		const firstMenu = await requestUtils.createNavigationMenu( {
			title: 'Read-only Menu One',
			content:
				'<!-- wp:navigation-link {"label":"First menu link","type":"custom","url":"#first-menu-link","kind":"custom"} /-->',
		} );
		const secondMenu = await requestUtils.createNavigationMenu( {
			title: 'Read-only Menu Two',
			content:
				'<!-- wp:navigation-link {"label":"Second menu link","type":"custom","url":"#second-menu-link","kind":"custom"} /-->',
		} );
		const post = await requestUtils.createPost( {
			title: 'Read-only Navigation Menu test',
			content: `<!-- wp:navigation {"ref":${ firstMenu.id }} /-->`,
			status: 'publish',
			date_gmt: new Date().toISOString(),
		} );

		const getMenu = ( menuId: number ) =>
			requestUtils.rest< NavigationMenuResponse >( {
				path: `/wp/v2/navigation/${ menuId }`,
				params: { context: 'edit' },
			} );
		const [ firstMenuBefore, secondMenuBefore ] = await Promise.all( [
			getMenu( firstMenu.id ),
			getMenu( secondMenu.id ),
		] );

		const failedNavigationRequests: {
			method: string;
			status: number;
			url: string;
		}[] = [];
		page.on( 'response', ( response ) => {
			if (
				response.url().includes( '/wp/v2/navigation' ) &&
				! response.ok()
			) {
				failedNavigationRequests.push( {
					method: response.request().method(),
					status: response.status(),
					url: response.url(),
				} );
			}
		} );

		await page.goto( '/wp-login.php' );
		await page
			.getByLabel( 'Username or Email Address' )
			.fill( EDITOR_USERNAME );
		await page
			.getByRole( 'textbox', { name: 'Password' } )
			.fill( EDITOR_PASSWORD );
		await page.getByRole( 'button', { name: 'Log In' } ).click();
		await page.waitForURL( /wp-admin/ );

		await admin.editPost( post.id );

		const navigationBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Navigation',
		} );
		await expect(
			navigationBlock.getByRole( 'link', { name: 'First menu link' } )
		).toBeVisible();
		await expect(
			navigationBlock.getByRole( 'textbox', {
				name: 'Navigation link text',
			} )
		).toHaveCount( 0 );

		await navigationBlock.click();

		// The canvas tells the user the menu is read-only, so they don't need
		// the block inspector open to find out.
		await expect(
			page.getByTestId( 'snackbar' ).filter( {
				hasText:
					'You can view this Menu, but you do not have permission to edit it.',
			} )
		).toBeVisible();

		await editor.openDocumentSettingsSidebar();
		await page.getByRole( 'tab', { name: 'List View' } ).click();

		const listViewPanel = page.getByRole( 'tabpanel', {
			name: 'List View',
		} );
		await expect(
			listViewPanel.getByText(
				'You can view this Menu, but you do not have permission to edit it.'
			)
		).toBeVisible();
		await expect(
			listViewPanel.getByRole( 'button', { name: 'Add block' } )
		).toHaveCount( 0 );

		await listViewPanel
			.getByRole( 'button', { name: 'Read-only Menu One' } )
			.click();
		await expect(
			page.getByRole( 'menuitemradio', { name: 'Read-only Menu Two' } )
		).toBeVisible();
		await expect(
			page.getByRole( 'group', { name: 'Tools' } )
		).toHaveCount( 0 );
		await expect(
			page.getByRole( 'menuitem', { name: 'Create new Menu' } )
		).toHaveCount( 0 );
		await page
			.getByRole( 'menuitemradio', {
				name: 'Read-only Menu Two',
			} )
			.click();

		await expect(
			navigationBlock.getByRole( 'link', { name: 'Second menu link' } )
		).toBeVisible();
		await expect(
			navigationBlock.getByRole( 'link', { name: 'First menu link' } )
		).toHaveCount( 0 );

		await navigationBlock.click();
		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Change items justification' } )
			.click();
		await page
			.getByRole( 'menuitem', { name: 'Right', exact: true } )
			.click();
		await expect( navigationBlock ).toHaveClass( /items-justified-right/ );

		const saveButton = page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Save', exact: true } );
		await saveButton.click();
		await page
			.getByRole( 'button', { name: 'Dismiss this notice' } )
			.filter( { hasText: 'updated' } )
			.waitFor();

		await admin.editPost( post.id );
		await expect(
			navigationBlock.getByRole( 'link', { name: 'Second menu link' } )
		).toBeVisible();
		await expect( navigationBlock ).toHaveClass( /items-justified-right/ );

		const [ firstMenuAfter, secondMenuAfter ] = await Promise.all( [
			getMenu( firstMenu.id ),
			getMenu( secondMenu.id ),
		] );
		for ( const [ before, after ] of [
			[ firstMenuBefore, firstMenuAfter ],
			[ secondMenuBefore, secondMenuAfter ],
		] ) {
			expect( after.title.raw ).toBe( before.title.raw );
			expect( after.content.raw ).toBe( before.content.raw );
			expect( after.status ).toBe( before.status );
			expect( after.modified_gmt ).toBe( before.modified_gmt );
		}

		expect( failedNavigationRequests ).toEqual( [] );
	} );

	test( 'exposes the structure of a read-only menu with a submenu', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		await requestUtils.createUser( {
			username: EDITOR_USERNAME,
			email: `${ EDITOR_USERNAME }@example.com`,
			password: EDITOR_PASSWORD,
			roles: [ 'editor' ],
		} );
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Menu with a submenu',
			content: `<!-- wp:navigation-link {"label":"Home","type":"custom","url":"#home","kind":"custom"} /-->
<!-- wp:navigation-submenu {"label":"More","type":"custom","url":"#more","kind":"custom"} -->
<!-- wp:navigation-link {"label":"Contact","type":"custom","url":"#contact","kind":"custom"} /-->
<!-- /wp:navigation-submenu -->`,
		} );
		const post = await requestUtils.createPost( {
			title: 'Read-only submenu test',
			content: `<!-- wp:navigation {"ref":${ menu.id }} /-->`,
			status: 'publish',
			date_gmt: new Date().toISOString(),
		} );

		await page.goto( '/wp-login.php' );
		await page
			.getByLabel( 'Username or Email Address' )
			.fill( EDITOR_USERNAME );
		await page
			.getByRole( 'textbox', { name: 'Password' } )
			.fill( EDITOR_PASSWORD );
		await page.getByRole( 'button', { name: 'Log In' } ).click();
		await page.waitForURL( /wp-admin/ );

		await admin.editPost( post.id );

		const navigationBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Navigation',
		} );
		await expect(
			navigationBlock.getByRole( 'link', { name: 'Home' } )
		).toBeVisible();

		// Assistive technology can tell the menu can't be edited.
		await expect( navigationBlock ).toHaveAccessibleDescription(
			'Navigation Menu: "Menu with a submenu". You can view this Menu, but you do not have permission to edit it.'
		);

		// The closed submenu is hidden visually, but its items stay in the
		// accessibility tree, with where they link to and marked as
		// unavailable.
		const submenuLink = navigationBlock.getByRole( 'link', {
			name: 'Contact',
		} );
		await expect( submenuLink ).toHaveCount( 1 );
		await expect( submenuLink ).toHaveAccessibleDescription( '#contact' );
		await expect( submenuLink ).toHaveAttribute( 'aria-disabled', 'true' );
		const submenu = navigationBlock.locator(
			'.wp-block-navigation__submenu-container'
		);
		await expect( submenu ).toHaveCSS( 'opacity', '0' );

		// Hovering the parent item opens the submenu while the block is
		// selected.
		await navigationBlock.click();
		await navigationBlock.getByRole( 'link', { name: 'More' } ).hover();
		await expect( submenu ).toHaveCSS( 'opacity', '1' );
		await page.mouse.move( 0, 0 );
		await expect( submenu ).toHaveCSS( 'opacity', '0' );

		// Keyboard users can reach each item with the arrow keys, which move
		// focus through the canvas. Focus opens the submenu, so sighted
		// keyboard users can see the item that has focus.
		await navigationBlock.focus();
		await page.keyboard.press( 'ArrowRight' );
		await expect(
			navigationBlock.getByRole( 'link', { name: 'Home' } )
		).toBeFocused();
		await page.keyboard.press( 'ArrowRight' );
		await expect(
			navigationBlock.getByRole( 'link', { name: 'More' } )
		).toBeFocused();
		await page.keyboard.press( 'ArrowRight' );
		await expect( submenuLink ).toBeFocused();
		await expect( submenu ).toHaveCSS( 'opacity', '1' );

		// The link can't be followed, and the menu can't be edited.
		await page.keyboard.press( 'Enter' );
		await page.keyboard.press( 'Backspace' );
		await expect( submenuLink ).toBeFocused();
		expect(
			await page.evaluate( () =>
				window.wp.data.select( 'core/editor' ).isEditedPostDirty()
			)
		).toBe( false );

		await editor.openDocumentSettingsSidebar();
		await page.getByRole( 'tab', { name: 'List View' } ).click();

		const menuItems = page
			.getByRole( 'tabpanel', { name: 'List View' } )
			.getByRole( 'list', {
				name: 'Structure for Navigation Menu: Menu with a submenu',
			} );
		await expect(
			menuItems.getByRole( 'listitem' ).filter( { hasText: 'Home' } )
		).toBeVisible();
		const submenuParent = menuItems
			.getByRole( 'listitem' )
			.filter( { hasText: 'More' } );
		await expect(
			submenuParent.getByRole( 'list' ).getByText( 'Contact' )
		).toBeVisible();
	} );
} );
