const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

async function setNavigationOrientationToVertical( page ) {
	const editorSettings = page.getByRole( 'region', {
		name: 'Editor settings',
	} );

	await editorSettings.getByRole( 'tab', { name: 'Styles' } ).click();

	const stylesPanel = editorSettings.getByRole( 'tabpanel', {
		name: 'Styles',
	} );

	await stylesPanel
		.getByRole( 'radiogroup', { name: 'Orientation' } )
		.getByRole( 'radio', { name: 'Vertical' } )
		.click();
}

async function getSettingsPanel( page ) {
	const editorSettings = page.getByRole( 'region', {
		name: 'Editor settings',
	} );

	await editorSettings.getByRole( 'tab', { name: 'Settings' } ).click();

	return editorSettings.getByRole( 'tabpanel', { name: 'Settings' } );
}

test.describe( 'Navigation block - Submenu Visibility', () => {
	test.beforeEach( async ( { admin, editor, requestUtils } ) => {
		await admin.createNewPost();

		// Create a menu with a submenu for testing
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Test Menu with Submenu',
			content:
				'<!-- wp:navigation-link {"label":"Home","url":"#"} /-->' +
				'<!-- wp:navigation-submenu {"label":"About"} -->' +
				'<!-- wp:navigation-link {"label":"Team","url":"#"} /-->' +
				'<!-- wp:navigation-link {"label":"Contact","url":"#"} /-->' +
				'<!-- /wp:navigation-submenu -->',
		} );

		await editor.insertBlock( {
			name: 'core/navigation',
			attributes: {
				ref: menu.id,
			},
		} );

		// Wait for navigation block to be visible
		const navBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Navigation',
			exact: true,
		} );
		await expect( navBlock ).toBeVisible();
		await editor.selectBlocks( navBlock );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMenus();
		await requestUtils.deleteAllPages();
	} );

	test( 'When Always is selected, submenus are visible on the page', async ( {
		editor,
		page,
	} ) => {
		await test.step( 'Switch to vertical orientation and select Always', async () => {
			await editor.openDocumentSettingsSidebar();

			await setNavigationOrientationToVertical( page );

			// Select Always from Submenu Visibility
			const settingsPanel = await getSettingsPanel( page );
			const submenuVisibilityGroup = settingsPanel.getByRole(
				'radiogroup',
				{
					name: 'Submenu Visibility',
				}
			);

			const alwaysOption = submenuVisibilityGroup.getByRole( 'radio', {
				name: 'Always',
			} );
			await alwaysOption.click();
		} );

		await test.step( 'Verify submenu child links are visible in canvas', async () => {
			// Find the submenu block
			const submenuBlock = editor.canvas.getByRole( 'document', {
				name: 'Block: Submenu',
			} );
			await expect( submenuBlock ).toBeVisible();

			// Find the child links within the submenu
			const teamLink = editor.canvas
				.getByRole( 'textbox', {
					name: 'Navigation link text',
				} )
				.filter( { hasText: 'Team' } );

			const contactLink = editor.canvas
				.getByRole( 'textbox', {
					name: 'Navigation link text',
				} )
				.filter( { hasText: 'Contact' } );

			// Both child links should be visible
			await expect( teamLink ).toBeVisible();
			await expect( contactLink ).toBeVisible();
		} );

		await test.step( 'Verify submenus are visible on frontend', async () => {
			const postId = await editor.publishPost();

			// Navigate to the frontend
			await page.goto( `/?p=${ postId }` );

			// Find the submenu container
			const submenu = page
				.getByRole( 'navigation' )
				.locator( 'ul.wp-block-navigation__submenu-container' );

			// Submenu should be visible without hover
			await expect( submenu ).toBeVisible();

			// Check that submenu items are visible
			const teamLink = page
				.getByRole( 'navigation' )
				.getByRole( 'link', { name: 'Team' } );
			const contactLink = page
				.getByRole( 'navigation' )
				.getByRole( 'link', { name: 'Contact' } );

			await expect( teamLink ).toBeVisible();
			await expect( contactLink ).toBeVisible();
		} );
	} );

	test( 'Page List submenu visibility works correctly', async ( {
		editor,
		page,
		admin,
		requestUtils,
	} ) => {
		const navBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Navigation',
			exact: true,
		} );
		const pageListBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Page List',
		} );

		await test.step( 'Test setup', async () => {
			// Create parent and child pages for testing
			const parentPage = await requestUtils.createPage( {
				title: 'Products',
				status: 'publish',
			} );

			await requestUtils.createPage( {
				title: 'Laptops',
				status: 'publish',
				parent: parentPage.id,
			} );

			await requestUtils.createPage( {
				title: 'Phones',
				status: 'publish',
				parent: parentPage.id,
			} );

			// Create a new post with navigation + page-list
			await admin.createNewPost();

			// Insert navigation block with page-list
			await editor.insertBlock( {
				name: 'core/navigation',
				innerBlocks: [
					{
						name: 'core/page-list',
					},
				],
			} );

			// Wait for navigation block to be visible
			await expect( navBlock ).toBeVisible();

			// Wait for page list to load and populate with pages
			await expect( pageListBlock ).toBeVisible();
			await expect( pageListBlock ).toContainText( 'Products' );
			await expect( pageListBlock ).toContainText( 'Laptops' );
			await expect( pageListBlock ).toContainText( 'Phones' );
		} );

		await test.step( 'Submenu Visibility control appears for page-list', async () => {
			// Select navigation block and check settings
			await editor.selectBlocks( navBlock );
			await editor.openDocumentSettingsSidebar();

			// Check if Submenu Visibility control exists
			const settingsPanel = await getSettingsPanel( page );
			const submenuVisibilityGroup = settingsPanel.getByRole(
				'radiogroup',
				{
					name: 'Submenu Visibility',
				}
			);

			await expect( submenuVisibilityGroup ).toBeVisible();
		} );

		await test.step( 'Set submenu visibility to always', async () => {
			// Switch to vertical orientation first (required for Always option)
			await setNavigationOrientationToVertical( page );

			// Select Always from Submenu Visibility
			const settingsPanel = await getSettingsPanel( page );
			const submenuVisibilityGroup = settingsPanel.getByRole(
				'radiogroup',
				{
					name: 'Submenu Visibility',
				}
			);

			const alwaysOption = submenuVisibilityGroup.getByRole( 'radio', {
				name: 'Always',
			} );
			await alwaysOption.click();
		} );

		await test.step( 'Publish the post', async () => {
			// Publish the post
			const postId = await editor.publishPost();

			// Navigate to the frontend
			await page.goto( `/?p=${ postId }` );
		} );

		await test.step( 'Setting Always makes submenus visible on frontend', async () => {
			// Find the parent page link in navigation
			const parentLink = page
				.getByRole( 'navigation' )
				.getByRole( 'link', { name: 'Products' } );
			await expect( parentLink ).toBeVisible();

			// Verify submenu items are visible
			const laptopsLink = page
				.getByRole( 'navigation' )
				.getByRole( 'link', { name: 'Laptops' } );
			const phonesLink = page
				.getByRole( 'navigation' )
				.getByRole( 'link', { name: 'Phones' } );

			await expect( laptopsLink ).toBeVisible();
			await expect( phonesLink ).toBeVisible();
		} );
	} );
} );

test.describe( 'Navigation block - Submenu Display', () => {
	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMenus();
	} );

	test( 'When Inline is selected, click submenus unfold inline on the page', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		await admin.createNewPost();
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Test Menu with Inline Submenus',
			content:
				'<!-- wp:navigation-submenu {"label":"About"} -->' +
				'<!-- wp:navigation-link {"label":"Team","url":"#"} /-->' +
				'<!-- /wp:navigation-submenu -->' +
				'<!-- wp:navigation-submenu {"label":"Services"} -->' +
				'<!-- wp:navigation-link {"label":"Design","url":"#"} /-->' +
				'<!-- /wp:navigation-submenu -->' +
				'<!-- wp:navigation-link {"label":"Blog","url":"#"} /-->',
		} );
		await editor.insertBlock( {
			name: 'core/navigation',
			attributes: { ref: menu.id },
		} );

		await test.step( 'Submenu Display is only shown for vertical menus that open on click', async () => {
			await editor.openDocumentSettingsSidebar();
			await setNavigationOrientationToVertical( page );

			const settingsPanel = await getSettingsPanel( page );
			const submenuVisibilityGroup = settingsPanel.getByRole(
				'radiogroup',
				{ name: 'Submenu Visibility' }
			);
			const submenuDisplayGroup = settingsPanel.getByRole( 'radiogroup', {
				name: 'Submenu Display',
			} );

			await expect( submenuDisplayGroup ).toBeHidden();
			await submenuVisibilityGroup
				.getByRole( 'radio', { name: 'Click' } )
				.click();
			await submenuDisplayGroup
				.getByRole( 'radio', { name: 'Inline' } )
				.click();
		} );

		await test.step( 'A selected submenu has no dropdown minimum width in the canvas', async () => {
			const submenuBlock = editor.canvas
				.getByRole( 'document', { name: 'Block: Submenu' } )
				.first();
			await submenuBlock.click();
			await expect(
				submenuBlock.locator(
					'.wp-block-navigation__submenu-container'
				)
			).toHaveCSS( 'min-width', '0px' );
		} );

		await test.step( 'Submenus push the items after them down and stay open', async () => {
			const postId = await editor.publishPost();
			await page.goto( `/?p=${ postId }` );

			const navigation = page.getByRole( 'navigation' );
			const blogLink = navigation.getByRole( 'link', { name: 'Blog' } );
			const aboutToggle = navigation.getByRole( 'button', {
				name: 'About',
			} );
			const closedTop = ( await blogLink.boundingBox() ).y;

			await aboutToggle.click();
			await expect(
				navigation.getByRole( 'link', { name: 'Team' } )
			).toBeVisible();
			expect( ( await blogLink.boundingBox() ).y ).toBeGreaterThan(
				closedTop
			);

			// Opening the next submenu takes one click, and the open one stays
			// open rather than closing and moving the toggle under the pointer.
			await navigation
				.getByRole( 'button', { name: 'Services' } )
				.click();
			await expect(
				navigation.getByRole( 'link', { name: 'Design' } )
			).toBeVisible();
			await expect(
				navigation.getByRole( 'link', { name: 'Team' } )
			).toBeVisible();

			await aboutToggle.click();
			await expect(
				navigation.getByRole( 'link', { name: 'Team' } )
			).toBeHidden();
		} );

		await test.step( 'Submenus are laid out like the rest of the menu, not like a dropdown', async () => {
			const navigation = page.getByRole( 'navigation' );
			await navigation.getByRole( 'button', { name: 'About' } ).click();

			const teamLink = navigation.getByRole( 'link', { name: 'Team' } );
			await expect( teamLink ).toBeVisible();

			// No dropdown minimum width, which would overflow a narrow column,
			// and no dropdown padding around the items.
			await expect(
				navigation
					.locator( '.wp-block-navigation__submenu-container' )
					.filter( {
						has: page.getByRole( 'link', { name: 'Team' } ),
					} )
			).toHaveCSS( 'min-width', '0px' );
			await expect( teamLink ).toHaveCSS( 'padding', '0px' );
		} );
	} );

	[ 'center', 'right' ].forEach( ( justifyContent ) => {
		test( `An open inline submenu keeps its parent item in place when the menu is justified ${ justifyContent }`, async ( {
			page,
			requestUtils,
		} ) => {
			const menu = await requestUtils.createNavigationMenu( {
				title: 'Test Menu with Justified Inline Submenus',
				content:
					'<!-- wp:navigation-submenu {"label":"About"} -->' +
					'<!-- wp:navigation-link {"label":"Our wonderful team","url":"#"} /-->' +
					'<!-- /wp:navigation-submenu -->' +
					'<!-- wp:navigation-link {"label":"Blog","url":"#"} /-->',
			} );
			const post = await requestUtils.createPost( {
				status: 'publish',
				content: `<!-- wp:navigation ${ JSON.stringify( {
					ref: menu.id,
					overlayMenu: 'never',
					submenuVisibility: 'click',
					submenuDisplay: 'inline',
					layout: {
						type: 'flex',
						orientation: 'vertical',
						justifyContent,
					},
				} ) } /-->`,
			} );
			await page.goto( `/?p=${ post.id }` );

			const navigation = page.getByRole( 'navigation' );
			const aboutToggle = navigation.getByRole( 'button', {
				name: 'About',
			} );
			const submenuLink = navigation.getByRole( 'link', {
				name: 'Our wonderful team',
			} );
			// Compare the edge the justification anchors the items to: the
			// right edge when justified right, the middle when centered.
			const getAnchor = async ( locator ) => {
				const { x, width } = await locator.boundingBox();
				return justifyContent === 'right' ? x + width : x + width / 2;
			};
			const closedAnchor = await getAnchor( aboutToggle );

			await aboutToggle.click();
			await expect( submenuLink ).toBeVisible();

			// The submenu is wider than its parent's label, which used to
			// push the label to the left edge of the item.
			expect( await getAnchor( aboutToggle ) ).toBeCloseTo(
				closedAnchor,
				0
			);
		} );
	} );

	test( 'An inline submenu containing the current page starts open', async ( {
		page,
		requestUtils,
	} ) => {
		const currentPage = await requestUtils.createPage( {
			title: 'Team',
			status: 'publish',
		} );
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Test Menu with the Current Page',
			content:
				'<!-- wp:navigation-submenu {"label":"About"} -->' +
				`<!-- wp:navigation-link {"label":"Team","type":"page","kind":"post-type","id":${ currentPage.id },"url":"${ currentPage.link }"} /-->` +
				'<!-- /wp:navigation-submenu -->' +
				'<!-- wp:navigation-submenu {"label":"Services"} -->' +
				'<!-- wp:navigation-link {"label":"Design","url":"#"} /-->' +
				'<!-- /wp:navigation-submenu -->',
		} );
		await requestUtils.rest( {
			method: 'POST',
			path: `/wp/v2/pages/${ currentPage.id }`,
			data: {
				content: `<!-- wp:navigation ${ JSON.stringify( {
					ref: menu.id,
					overlayMenu: 'never',
					submenuVisibility: 'click',
					submenuDisplay: 'inline',
					layout: { type: 'flex', orientation: 'vertical' },
				} ) } /-->`,
			},
		} );
		await page.goto( `/?page_id=${ currentPage.id }` );

		const navigation = page.getByRole( 'navigation' );
		const aboutToggle = navigation.getByRole( 'button', {
			name: 'About',
		} );
		const teamLink = navigation.getByRole( 'link', { name: 'Team' } );

		await expect( teamLink ).toBeVisible();
		await expect( aboutToggle ).toHaveAttribute( 'aria-expanded', 'true' );
		await expect(
			navigation.getByRole( 'link', { name: 'Design' } )
		).toBeHidden();

		// It can still be closed and reopened like any other submenu.
		await aboutToggle.click();
		await expect( teamLink ).toBeHidden();
		await aboutToggle.click();
		await expect( teamLink ).toBeVisible();

		// Escape closes it and returns focus to its toggle, even though the
		// submenu was opened by the server rather than by the toggle.
		await teamLink.focus();
		await page.keyboard.press( 'Escape' );
		await expect( teamLink ).toBeHidden();
		await expect( aboutToggle ).toBeFocused();
	} );

	test( 'Closing an inline submenu hides the open submenus nested in it', async ( {
		page,
		requestUtils,
	} ) => {
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Test Menu with Nested Inline Submenus',
			content:
				'<!-- wp:navigation-submenu {"label":"About"} -->' +
				'<!-- wp:navigation-submenu {"label":"Company"} -->' +
				'<!-- wp:navigation-link {"label":"History","url":"#"} /-->' +
				'<!-- /wp:navigation-submenu -->' +
				'<!-- /wp:navigation-submenu -->' +
				'<!-- wp:navigation-link {"label":"Blog","url":"#"} /-->',
		} );
		const post = await requestUtils.createPost( {
			status: 'publish',
			content: `<!-- wp:navigation ${ JSON.stringify( {
				ref: menu.id,
				overlayMenu: 'never',
				submenuVisibility: 'click',
				submenuDisplay: 'inline',
				layout: { type: 'flex', orientation: 'vertical' },
			} ) } /-->`,
		} );
		await page.goto( `/?p=${ post.id }` );

		const navigation = page.getByRole( 'navigation' );
		const aboutToggle = navigation.getByRole( 'button', {
			name: 'About',
		} );
		const historyLink = navigation.getByRole( 'link', {
			name: 'History',
		} );

		await aboutToggle.click();
		await navigation.getByRole( 'button', { name: 'Company' } ).click();
		await expect( historyLink ).toBeVisible();

		// The nested submenu must not stay reachable inside its closed parent.
		await aboutToggle.click();
		await expect( historyLink ).toBeHidden();
		await page.keyboard.press( 'Tab' );
		await expect(
			navigation.getByRole( 'link', { name: 'Blog' } )
		).toBeFocused();

		// Reopening the parent shows the nested submenu as it was left.
		await aboutToggle.click();
		await expect( historyLink ).toBeVisible();
	} );

	test( 'Reset all restores the Dropdown display', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		await admin.createNewPost();
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Test Menu for Resetting Submenu Display',
			content:
				'<!-- wp:navigation-submenu {"label":"About"} -->' +
				'<!-- wp:navigation-link {"label":"Team","url":"#"} /-->' +
				'<!-- /wp:navigation-submenu -->',
		} );
		await editor.insertBlock( {
			name: 'core/navigation',
			attributes: {
				ref: menu.id,
				submenuVisibility: 'click',
				submenuDisplay: 'inline',
				layout: { type: 'flex', orientation: 'vertical' },
			},
		} );
		await editor.openDocumentSettingsSidebar();

		const settingsPanel = await getSettingsPanel( page );
		await expect(
			settingsPanel
				.getByRole( 'radiogroup', { name: 'Submenu Display' } )
				.getByRole( 'radio', { name: 'Inline' } )
		).toBeChecked();

		await settingsPanel
			.getByRole( 'button', { name: 'Display options' } )
			.click();
		await page.getByRole( 'menuitem', { name: 'Reset all' } ).click();

		await expect
			.poll( async () => ( await editor.getBlocks() )[ 0 ].attributes )
			.toMatchObject( {
				submenuVisibility: 'hover',
				submenuDisplay: 'dropdown',
			} );
	} );
} );
