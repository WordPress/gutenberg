import { test, expect } from '@wordpress/e2e-test-utils-playwright';

test.describe( 'Editing Navigation Menus', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMenus();
	} );

	test( 'it should lock the root Navigation block in the editor', async ( {
		admin,
		page,
		pageUtils,
		requestUtils,
		editor,
	} ) => {
		await test.step( 'Check Navigation block is present and locked', async () => {
			// Create a Navigation Menu called "Primary Menu" using the REST API helpers.
			const createdMenu = await requestUtils.createNavigationMenu( {
				title: 'Primary Menu',
				content:
					'<!-- wp:navigation-link {"label":"WordPress","type":"custom","url":"http://www.wordpress.org/","kind":"custom"} /-->',
			} );

			// Add another so we get a list of Navigation menus in the editor.
			await requestUtils.createNavigationMenu( {
				title: 'Another One',
				content:
					'<!-- wp:navigation-link {"label":"Another Item","type":"custom","url":"http://www.wordpress.org/","kind":"custom"} /-->',
			} );

			await admin.visitSiteEditor( {
				postId: createdMenu?.id,
				postType: 'wp_navigation',
				canvas: 'edit',
			} );

			await expect(
				page.getByRole( 'button', { name: 'Document Overview' } )
			).toBeVisible();

			// Open List View.
			await pageUtils.pressKeys( 'access+o' );

			const listView = page
				.getByRole( 'region', {
					name: 'Document Overview',
				} )
				.getByRole( 'treegrid', {
					name: 'Block navigation structure',
				} );

			await expect( listView ).toBeVisible();

			const navBlockNode = listView.getByRole( 'link', {
				name: 'Primary Menu',
				exact: true,
			} );

			// The Navigation block should be present.
			await expect( navBlockNode ).toBeVisible();

			// The Navigation block description should contain the locked state information.
			await expect( navBlockNode ).toHaveAccessibleDescription(
				/This block is locked./
			);

			// The block should have no options menu.
			await expect(
				navBlockNode
					.locator( '..' ) // parent selector.
					.getByRole( 'button', {
						name: 'Options',
					} )
			).toBeHidden();

			// Select the Navigation block.
			await navBlockNode.click();
		} );

		await test.step( 'Check Navigation block has no controls other than editable list view', async () => {
			// Open the document settings sidebar
			await editor.openDocumentSettingsSidebar();

			const sidebar = page.getByRole( 'region', {
				name: 'Editor settings',
			} );

			await expect( sidebar ).toBeVisible();

			// Check that the `Navigation` heading is visible.
			// This is the BlockCard title in the sidebar.
			await expect(
				sidebar.getByRole( 'heading', {
					name: 'Navigation',
					exact: true,
				} )
			).toBeVisible();

			// Check the Document Overview tab is not present.
			await expect(
				sidebar.getByRole( 'tab', { name: 'Document Overview' } )
			).toBeHidden();

			await expect(
				sidebar.getByRole( 'tab', { name: 'Settings' } )
			).toBeHidden();

			await expect(
				sidebar.getByRole( 'tab', { name: 'Styles' } )
			).toBeHidden();
		} );
	} );

	test( 'should keep special characters in the title of a duplicated menu @site-editor-v1-only', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Header & Footer',
			content: '',
		} );

		await admin.visitSiteEditor();
		await admin.visitAdminPage(
			'site-editor.php',
			`p=${ encodeURIComponent( `/wp_navigation/${ menu.id }` ) }`
		);
		await page.getByRole( 'button', { name: 'Actions' } ).click();
		await page.getByRole( 'menuitem', { name: 'Duplicate' } ).click();
		await expect(
			page.getByRole( 'heading', {
				level: 1,
				name: 'Header & Footer (Copy)',
			} )
		).toBeVisible();

		const menus = await requestUtils.rest< { title: { raw: string } }[] >( {
			path: '/wp/v2/navigation',
			params: { context: 'edit', search: 'Copy' },
		} );
		expect( menus.map( ( { title } ) => title.raw ) ).toEqual( [
			'Header & Footer (Copy)',
		] );
	} );
} );
