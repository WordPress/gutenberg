const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'Sidebar', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		// The test expects clean user preferences.
		await requestUtils.resetPreferences();
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'should have sidebar visible at the start with document sidebar active on desktop', async ( {
		page,
		pageUtils,
	} ) => {
		await pageUtils.setBrowserViewport( 'large' );

		const activeTab = page
			.getByRole( 'region', {
				name: 'Editor settings',
			} )
			.getByRole( 'tab', { selected: true } );

		await expect( activeTab ).toBeVisible();
		await expect( activeTab ).toHaveText( 'Post' );
	} );

	test( 'should have the sidebar closed by default on mobile', async ( {
		page,
		pageUtils,
	} ) => {
		await pageUtils.setBrowserViewport( 'small' );

		await expect(
			page.getByRole( 'region', {
				name: 'Editor settings',
			} )
		).toBeHidden();
	} );

	test( 'should close the sidebar when resizing from desktop to mobile', async ( {
		page,
		pageUtils,
	} ) => {
		await pageUtils.setBrowserViewport( 'large' );
		const settingsSideber = page.getByRole( 'region', {
			name: 'Editor settings',
		} );

		await expect( settingsSideber ).toBeVisible();

		await pageUtils.setBrowserViewport( 'small' );

		// Sidebar should be closed when resizing to mobile.
		await expect( settingsSideber ).toBeHidden();
	} );

	test( 'should reopen sidebar the sidebar when resizing from mobile to desktop if the sidebar was closed automatically', async ( {
		page,
		pageUtils,
	} ) => {
		await pageUtils.setBrowserViewport( 'large' );
		await pageUtils.setBrowserViewport( 'small' );
		const settingsSideber = page.getByRole( 'region', {
			name: 'Editor settings',
		} );

		await expect( settingsSideber ).toBeHidden();
		await pageUtils.setBrowserViewport( 'large' );
		await expect( settingsSideber ).toBeVisible();
	} );

	test( 'should not show the sidebar and the inserter at the same time on mobile', async ( {
		page,
		pageUtils,
	} ) => {
		await pageUtils.setBrowserViewport( 'small' );
		const topBar = page.getByRole( 'region', { name: 'Editor top bar' } );
		const settingsSidebar = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		const blockLibrary = page.getByRole( 'region', {
			name: 'Block Library',
		} );

		await topBar.getByRole( 'button', { name: 'Settings' } ).click();
		await expect( settingsSidebar ).toBeVisible();

		// Opening the inserter closes the sidebar.
		await topBar
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();
		await expect( blockLibrary ).toBeVisible();
		await expect( settingsSidebar ).toBeHidden();

		// Opening the sidebar closes the inserter.
		await topBar.getByRole( 'button', { name: 'Settings' } ).click();
		await expect( settingsSidebar ).toBeVisible();
		await expect( blockLibrary ).toBeHidden();
	} );

	test( 'should preserve tab order while changing active tab', async ( {
		page,
		pageUtils,
	} ) => {
		// Region navigate to Sidebar.
		await pageUtils.pressKeys( 'ctrl+`' );

		// Tab lands at first (presumed selected) option "Post".
		await page.keyboard.press( 'Tab' );

		const activeTab = page
			.getByRole( 'region', {
				name: 'Editor settings',
			} )
			.getByRole( 'tab', { selected: true } );

		// The Post tab should be focused and selected.
		await expect( activeTab ).toHaveText( 'Post' );
		await expect( activeTab ).toBeFocused();

		// Arrow key into and activate "Block".
		await page.keyboard.press( 'ArrowRight' );
		await page.keyboard.press( 'Space' );

		// The Block tab should be focused and selected.
		await expect( activeTab ).toHaveText( 'Block' );
		await expect( activeTab ).toBeFocused();
	} );

	test( 'should focus the selected tab when tabbing into the sidebar', async ( {
		editor,
		page,
	} ) => {
		for ( const content of [ '0', '1' ] ) {
			await editor.insertBlock( { name: 'core/paragraph' } );
			await page.keyboard.type( content );
		}

		const activeTab = page
			.getByRole( 'region', {
				name: 'Editor settings',
			} )
			.getByRole( 'tab', { selected: true } );

		// A selected block puts the sidebar on the "Block" tab.
		await page.keyboard.press( 'Escape' );
		await page.keyboard.press( 'Tab' );
		await expect( activeTab ).toHaveText( 'Block' );
		await expect( activeTab ).toBeFocused();

		// Moving to the title clears the block selection, which switches the
		// sidebar back to the "Post" tab.
		await editor.canvas
			.getByRole( 'textbox', { name: 'Add title' } )
			.click();
		await page.keyboard.press( 'Tab' );
		await expect( activeTab ).toHaveText( 'Post' );
		await expect( activeTab ).toBeFocused();
	} );

	for ( const viewport of [ 'large', 'small' ] ) {
		test( `should move focus into the sidebar when the Settings button opens it (${ viewport } viewport)`, async ( {
			page,
			pageUtils,
		} ) => {
			await pageUtils.setBrowserViewport( viewport );
			const settingsButton = page
				.getByRole( 'region', { name: 'Editor top bar' } )
				.getByRole( 'button', { name: 'Settings', exact: true } );
			const sidebar = page.getByRole( 'region', {
				name: 'Editor settings',
			} );

			// The sidebar starts open on large viewports only.
			await expect( settingsButton ).toHaveAttribute(
				'aria-expanded',
				viewport === 'large' ? 'true' : 'false'
			);
			if ( viewport === 'large' ) {
				await settingsButton.click();
			}
			await expect( settingsButton ).toHaveAttribute(
				'aria-expanded',
				'false'
			);

			await settingsButton.focus();
			await page.keyboard.press( 'Enter' );

			const activeTab = sidebar.getByRole( 'tab', { selected: true } );
			await expect( activeTab ).toHaveText( 'Post' );
			await expect( activeTab ).toBeFocused();
		} );
	}

	test( 'should leave focus in place when the keyboard shortcut opens the sidebar', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await pageUtils.setBrowserViewport( 'large' );
		const settingsButton = page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Settings', exact: true } );
		const title = editor.canvas.getByRole( 'textbox', {
			name: 'Add title',
		} );

		await title.click();
		await pageUtils.pressKeys( 'primaryShift+,' );
		await expect( settingsButton ).toHaveAttribute(
			'aria-expanded',
			'false'
		);

		await pageUtils.pressKeys( 'primaryShift+,' );
		await expect( settingsButton ).toHaveAttribute(
			'aria-expanded',
			'true'
		);
		await expect( title ).toBeFocused();
	} );

	test( 'should be possible to programmatically remove Document Settings panels', async ( {
		page,
	} ) => {
		const documentSettingsPanels = page
			.getByRole( 'tabpanel', { name: 'Post' } )
			.getByRole( 'heading', { level: 2 } );

		await expect( documentSettingsPanels ).toHaveText( [
			'No title',
			'Categories',
			'Tags',
		] );
		// Also check 'panels' that are not rendered as TabPanels.
		const postExcerptPanel = page.getByRole( 'button', {
			name: 'Edit Excerpt',
		} );
		const postFeaturedImagePanel = page.getByRole( 'button', {
			name: 'Set featured image',
		} );
		const postDiscussionPanel = page.getByRole( 'button', {
			name: 'Edit Discussion',
		} );
		const postAuthorPanel = page.getByRole( 'button', {
			name: 'Edit Author',
		} );

		await expect( postExcerptPanel ).toBeVisible();
		await expect( postFeaturedImagePanel ).toBeVisible();
		await expect( postAuthorPanel ).toBeVisible();
		// The description also carries the alt text of the author's avatar.
		await expect( postAuthorPanel ).toHaveAccessibleDescription( /admin$/ );
		await expect( postDiscussionPanel ).toHaveCount( 1 );

		await page.evaluate( () => {
			const { removeEditorPanel } =
				window.wp.data.dispatch( 'core/editor' );

			removeEditorPanel( 'taxonomy-panel-category' );
			removeEditorPanel( 'taxonomy-panel-post_tag' );
			removeEditorPanel( 'featured-image' );
			removeEditorPanel( 'post-excerpt' );
			removeEditorPanel( 'discussion-panel' );
			removeEditorPanel( 'post-status' );
		} );

		await expect( documentSettingsPanels ).toHaveCount( 1 );
		await expect( postExcerptPanel ).toBeHidden();
		await expect( postFeaturedImagePanel ).toBeHidden();
		await expect( postAuthorPanel ).toBeHidden();
		await expect( postDiscussionPanel ).toHaveCount( 0 );
	} );
} );
