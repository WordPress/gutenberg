import {
	test,
	expect,
	type RequestUtils,
} from '@wordpress/e2e-test-utils-playwright';

const CREATOR_USERNAME = 'navigation-menu-creator';
const CREATOR_PASSWORD = 'password';

test.describe( 'Navigation block for a user who can create Navigation Menus but not update the selected one', () => {
	test.use( { storageState: { cookies: [], origins: [] } } );

	const resetTestData = async ( requestUtils: RequestUtils ) => {
		await requestUtils.deleteAllPosts();
		await requestUtils.deleteAllMenus();
		await requestUtils.deleteAllUsers();
	};

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activatePlugin(
			'gutenberg-test-navigation-create-without-update'
		);
	} );

	test.beforeEach( async ( { requestUtils } ) => {
		await resetTestData( requestUtils );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await resetTestData( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deactivatePlugin(
			'gutenberg-test-navigation-create-without-update'
		);
	} );

	test( 'shows the menu as read-only and still lets the user create a new menu', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		await requestUtils.createUser( {
			username: CREATOR_USERNAME,
			email: `${ CREATOR_USERNAME }@example.com`,
			password: CREATOR_PASSWORD,
			// Registered by the test plugin: an Editor who can create
			// Navigation Menus but cannot update other users' menus.
			roles: [ 'navigation_menu_creator' ],
		} );

		// Created by the admin, so the test user cannot update it.
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Admin Menu',
			content:
				'<!-- wp:navigation-link {"label":"Admin menu link","type":"custom","url":"#admin-menu-link","kind":"custom"} /-->',
		} );
		const post = await requestUtils.createPost( {
			title: 'Create without update Navigation Menu test',
			content: `<!-- wp:navigation {"ref":${ menu.id }} /-->`,
			status: 'publish',
			date_gmt: new Date().toISOString(),
		} );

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
			.fill( CREATOR_USERNAME );
		await page
			.getByRole( 'textbox', { name: 'Password' } )
			.fill( CREATOR_PASSWORD );
		await page.getByRole( 'button', { name: 'Log In' } ).click();
		await page.waitForURL( /wp-admin/ );

		await admin.editPost( post.id );

		// The menu renders as a read-only preview instead of being reported
		// as deleted.
		const navigationBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Navigation',
		} );
		await expect(
			navigationBlock.getByRole( 'link', { name: 'Admin menu link' } )
		).toBeVisible();
		await expect(
			navigationBlock.getByRole( 'textbox', {
				name: 'Navigation link text',
			} )
		).toHaveCount( 0 );

		await navigationBlock.click();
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
			page.getByText(
				'Navigation Menu has been deleted or is unavailable.',
				{ exact: false }
			)
		).toHaveCount( 0 );

		// The user can still replace the menu with one of their own. The
		// selector lists only the menus the user can update, so it has none
		// to offer yet.
		await listViewPanel
			.getByRole( 'button', {
				name: 'Choose or create a Navigation Menu',
			} )
			.click();
		await page.getByRole( 'menuitem', { name: 'Create new Menu' } ).click();
		await expect(
			page.getByTestId( 'snackbar' ).filter( {
				hasText: 'Navigation Menu successfully created.',
			} )
		).toBeVisible();
		await expect(
			navigationBlock.getByRole( 'link', { name: 'Admin menu link' } )
		).toHaveCount( 0 );
		await expect(
			listViewPanel.getByText(
				'You can view this Menu, but you do not have permission to edit it.'
			)
		).toHaveCount( 0 );

		// The block never asked for the admin's menu in edit context.
		expect( failedNavigationRequests ).toEqual( [] );
	} );
} );
