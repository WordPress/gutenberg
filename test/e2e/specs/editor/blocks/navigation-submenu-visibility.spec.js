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

/**
 * Publishes a post with a Navigation block, followed by a paragraph, and
 * visits it. The menu has an "About" submenu and a "Blog" link after it.
 *
 * @param {Object} page         Playwright page.
 * @param {Object} requestUtils Request utils.
 * @param {Object} attributes   Navigation block attributes.
 */
async function visitMenu( page, requestUtils, attributes ) {
	const menu = await requestUtils.createNavigationMenu( {
		title: 'Test Menu with Inline Submenus',
		content:
			'<!-- wp:navigation-submenu {"label":"About","url":"#about"} -->' +
			'<!-- wp:navigation-link {"label":"Our wonderful team","url":"#team"} /-->' +
			'<!-- wp:navigation-link {"label":"Jobs","url":"#jobs"} /-->' +
			'<!-- /wp:navigation-submenu -->' +
			'<!-- wp:navigation-link {"label":"Blog","url":"#blog"} /-->',
	} );
	const post = await requestUtils.createPost( {
		status: 'publish',
		content:
			`<!-- wp:navigation ${ JSON.stringify( {
				ref: menu.id,
				overlayMenu: 'never',
				...attributes,
			} ) } /-->` +
			'<!-- wp:paragraph --><p>After the menu</p><!-- /wp:paragraph -->',
	} );
	await page.goto( `/?p=${ post.id }` );
}

/**
 * Checks that the open submenu sits in a column under its parent's label,
 * with the other labels lined up with the parent's and the content after the
 * menu below the column. Compares the labels' text, since the boxes of the
 * links and buttons around them can have different padding.
 *
 * @param {Object} page Playwright page.
 */
async function expectColumnUnderParent( page ) {
	const navigation = page.getByRole( 'navigation' );
	const getBox = ( text ) =>
		navigation.getByText( text, { exact: true } ).boundingBox();

	await expect(
		navigation.getByRole( 'link', { name: 'Our wonderful team' } )
	).toBeVisible();

	const parentBox = await getBox( 'About' );
	const teamBox = await getBox( 'Our wonderful team' );
	const blogBox = await getBox( 'Blog' );
	const paragraphBox = await page.getByText( 'After the menu' ).boundingBox();

	expect( teamBox.x ).toBeCloseTo( parentBox.x, 0 );
	expect( teamBox.y ).toBeGreaterThanOrEqual(
		parentBox.y + parentBox.height
	);
	expect( paragraphBox.y ).toBeGreaterThanOrEqual(
		teamBox.y + teamBox.height
	);
	expect( blogBox.y ).toBeCloseTo( parentBox.y, 0 );
	expect( blogBox.x ).toBeGreaterThanOrEqual( teamBox.x + teamBox.width );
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
		// The posts these tests view would show up in later tests' link
		// search results.
		await requestUtils.deleteAllPosts();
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

		await test.step( 'Submenu Display is only shown for menus that open on click', async () => {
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
			await visitMenu( page, requestUtils, {
				submenuVisibility: 'click',
				submenuDisplay: 'inline',
				layout: {
					type: 'flex',
					orientation: 'vertical',
					justifyContent,
				},
			} );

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

			// Wrapped submenu labels follow the menu's justification too.
			expect(
				await submenuLink.evaluate(
					( link ) =>
						link.ownerDocument.defaultView.getComputedStyle(
							link.closest( 'ul' )
						).textAlign
				)
			).toBe( justifyContent === 'right' ? 'end' : 'center' );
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

	test( 'Horizontal menus offer the Always and Inline settings', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		await admin.createNewPost();
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Test Menu for Horizontal Submenu Settings',
			content:
				'<!-- wp:navigation-submenu {"label":"About"} -->' +
				'<!-- wp:navigation-link {"label":"Team","url":"#"} /-->' +
				'<!-- /wp:navigation-submenu -->',
		} );
		await editor.insertBlock( {
			name: 'core/navigation',
			attributes: { ref: menu.id },
		} );
		await editor.openDocumentSettingsSidebar();

		const settingsPanel = await getSettingsPanel( page );
		const submenuVisibilityGroup = settingsPanel.getByRole( 'radiogroup', {
			name: 'Submenu Visibility',
		} );

		await submenuVisibilityGroup
			.getByRole( 'radio', { name: 'Click' } )
			.click();
		await settingsPanel
			.getByRole( 'radiogroup', { name: 'Submenu Display' } )
			.getByRole( 'radio', { name: 'Inline' } )
			.click();
		await expect
			.poll( async () => ( await editor.getBlocks() )[ 0 ].attributes )
			.toMatchObject( {
				submenuVisibility: 'click',
				submenuDisplay: 'inline',
			} );

		// Always used to be reset to Hover in a horizontal menu.
		await submenuVisibilityGroup
			.getByRole( 'radio', { name: 'Always' } )
			.click();
		await expect
			.poll( async () => ( await editor.getBlocks() )[ 0 ].attributes )
			.toMatchObject( { submenuVisibility: 'always' } );
	} );

	test( 'In a horizontal menu, an inline submenu unfolds as a column under its parent', async ( {
		page,
		requestUtils,
	} ) => {
		await visitMenu( page, requestUtils, {
			submenuVisibility: 'click',
			submenuDisplay: 'inline',
		} );

		const paragraph = page.getByText( 'After the menu' );
		const closedParagraphTop = ( await paragraph.boundingBox() ).y;
		const navigation = page.getByRole( 'navigation' );

		await expect(
			navigation.getByRole( 'link', { name: 'Our wonderful team' } )
		).toBeHidden();
		await navigation.getByRole( 'button', { name: 'About' } ).click();

		await expectColumnUnderParent( page );
		expect( ( await paragraph.boundingBox() ).y ).toBeGreaterThan(
			closedParagraphTop
		);
	} );

	test( 'In a horizontal menu set to Always, every submenu shows as a column under its parent', async ( {
		page,
		requestUtils,
	} ) => {
		await visitMenu( page, requestUtils, {
			submenuVisibility: 'always',
			showSubmenuIcon: false,
		} );

		await expect(
			page
				.getByRole( 'navigation' )
				.getByRole( 'link', { name: 'About' } )
		).toBeVisible();
		await expectColumnUnderParent( page );
	} );

	[ 'center', 'right' ].forEach( ( justifyContent ) => {
		test( `In a horizontal menu set to Always and justified ${ justifyContent }, a column's items line up under their parent`, async ( {
			page,
			requestUtils,
		} ) => {
			await visitMenu( page, requestUtils, {
				submenuVisibility: 'always',
				showSubmenuIcon: false,
				layout: { type: 'flex', justifyContent },
			} );

			const navigation = page.getByRole( 'navigation' );
			const getX = async ( text ) =>
				(
					await navigation
						.getByText( text, { exact: true } )
						.boundingBox()
				).x;

			// "Jobs" is narrower than the column, so it shows whether the
			// column's items follow the menu's justification.
			await expect(
				navigation.getByRole( 'link', { name: 'Jobs' } )
			).toBeVisible();
			const aboutX = await getX( 'About' );
			expect( await getX( 'Our wonderful team' ) ).toBeCloseTo(
				aboutX,
				0
			);
			expect( await getX( 'Jobs' ) ).toBeCloseTo( aboutX, 0 );
		} );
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

test.describe( 'Navigation block - Row submenu display', () => {
	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMenus();
		// The posts these tests view would show up in later tests' link
		// search results.
		await requestUtils.deleteAllPosts();
	} );

	test( 'Opens a submenu as a row under its parent, one row at a time', async ( {
		page,
		requestUtils,
	} ) => {
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Test Menu with Submenu Rows',
			content:
				'<!-- wp:navigation-submenu {"label":"About","url":"#about"} -->' +
				'<!-- wp:navigation-link {"label":"Our wonderful team","url":"#team"} /-->' +
				'<!-- wp:navigation-link {"label":"Studio visits","url":"#visits"} /-->' +
				'<!-- /wp:navigation-submenu -->' +
				'<!-- wp:navigation-submenu {"label":"Shop","url":"#shop"} -->' +
				'<!-- wp:navigation-link {"label":"Ceramics","url":"#ceramics"} /-->' +
				'<!-- /wp:navigation-submenu -->' +
				'<!-- wp:navigation-link {"label":"Blog","url":"#blog"} /-->',
		} );
		const post = await requestUtils.createPost( {
			status: 'publish',
			content:
				`<!-- wp:navigation ${ JSON.stringify( {
					ref: menu.id,
					overlayMenu: 'never',
					submenuVisibility: 'click',
					submenuDisplay: 'row',
				} ) } /-->` +
				'<!-- wp:paragraph --><p>After the menu</p><!-- /wp:paragraph -->',
		} );
		await page.goto( `/?p=${ post.id }` );

		const navigation = page.getByRole( 'navigation' );
		const getBox = ( text ) =>
			navigation.getByText( text, { exact: true } ).boundingBox();
		const paragraph = page.getByText( 'After the menu' );
		const closedBlogBox = await getBox( 'Blog' );
		const closedParagraphTop = ( await paragraph.boundingBox() ).y;
		const aboutToggle = navigation.getByRole( 'button', {
			name: 'About submenu',
		} );

		await test.step( 'A row opens under its parent and leaves the other items in place', async () => {
			await aboutToggle.click();
			await expect(
				navigation.getByRole( 'link', { name: 'Studio visits' } )
			).toBeVisible();

			const aboutBox = await getBox( 'About' );
			const teamBox = await getBox( 'Our wonderful team' );
			const visitsBox = await getBox( 'Studio visits' );
			const blogBox = await getBox( 'Blog' );

			expect( teamBox.x ).toBeCloseTo( aboutBox.x, 0 );
			expect( teamBox.y ).toBeGreaterThanOrEqual(
				aboutBox.y + aboutBox.height
			);
			// The submenu's items sit side by side.
			expect( visitsBox.y ).toBeCloseTo( teamBox.y, 0 );
			expect( visitsBox.x ).toBeGreaterThan( teamBox.x + teamBox.width );
			// Opening the row doesn't move the other items.
			expect( blogBox.x ).toBeCloseTo( closedBlogBox.x, 0 );
			expect( blogBox.y ).toBeCloseTo( closedBlogBox.y, 0 );
			expect( ( await paragraph.boundingBox() ).y ).toBeGreaterThan(
				closedParagraphTop
			);
		} );

		await test.step( 'Opening another row of the same level closes the first one', async () => {
			await navigation
				.getByRole( 'button', { name: 'Shop submenu' } )
				.click();

			await expect(
				navigation.getByRole( 'link', { name: 'Ceramics' } )
			).toBeVisible();
			await expect(
				navigation.getByRole( 'link', { name: 'Our wonderful team' } )
			).toBeHidden();
			await expect( aboutToggle ).toHaveAttribute(
				'aria-expanded',
				'false'
			);
			expect( ( await getBox( 'Ceramics' ) ).x ).toBeCloseTo(
				( await getBox( 'Shop' ) ).x,
				0
			);
		} );

		await test.step( 'The first row opens again with one click', async () => {
			await aboutToggle.click();
			await expect(
				navigation.getByRole( 'link', { name: 'Our wonderful team' } )
			).toBeVisible();
			await expect(
				navigation.getByRole( 'link', { name: 'Ceramics' } )
			).toBeHidden();
		} );
	} );

	test( 'A row under the last item of a menu justified right starts further back to fit', async ( {
		page,
		requestUtils,
	} ) => {
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Test Menu with a Row under its Last Item',
			content:
				'<!-- wp:navigation-link {"label":"Blog","url":"#blog"} /-->' +
				'<!-- wp:navigation-submenu {"label":"Shop","url":"#shop"} -->' +
				'<!-- wp:navigation-link {"label":"Handmade ceramics","url":"#ceramics"} /-->' +
				'<!-- wp:navigation-link {"label":"Printed textiles","url":"#textiles"} /-->' +
				'<!-- /wp:navigation-submenu -->',
		} );
		const post = await requestUtils.createPost( {
			status: 'publish',
			content: `<!-- wp:navigation ${ JSON.stringify( {
				ref: menu.id,
				overlayMenu: 'never',
				submenuVisibility: 'click',
				submenuDisplay: 'row',
				layout: { type: 'flex', justifyContent: 'right' },
			} ) } /-->`,
		} );
		await page.goto( `/?p=${ post.id }` );

		const navigation = page.getByRole( 'navigation' );
		const getBox = ( text ) =>
			navigation.getByText( text, { exact: true } ).boundingBox();
		await navigation
			.getByRole( 'button', { name: 'Shop submenu' } )
			.click();
		await expect(
			navigation.getByRole( 'link', { name: 'Printed textiles' } )
		).toBeVisible();
		// The row moves back once the view script has measured it, which can
		// take a frame after it shows.
		await expect
			.poll(
				async () =>
					( await getBox( 'Handmade ceramics' ) ).x <
					( await getBox( 'Shop' ) ).x
			)
			.toBe( true );

		const shopBox = await getBox( 'Shop' );
		const ceramicsBox = await getBox( 'Handmade ceramics' );
		const textilesBox = await getBox( 'Printed textiles' );
		const listBox = await navigation
			.getByRole( 'list' )
			.first()
			.boundingBox();

		// The row's items still sit side by side, instead of stacking under
		// the label.
		expect( textilesBox.y ).toBeCloseTo( ceramicsBox.y, 0 );
		expect( ceramicsBox.x ).toBeLessThan( shopBox.x );
		expect( textilesBox.x + textilesBox.width ).toBeLessThanOrEqual(
			listBox.x + listBox.width + 1
		);
	} );

	test( 'Only horizontal menus offer the Row display', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		await admin.createNewPost();
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Test Menu for the Row Setting',
			content:
				'<!-- wp:navigation-submenu {"label":"About"} -->' +
				'<!-- wp:navigation-link {"label":"Team","url":"#"} /-->' +
				'<!-- /wp:navigation-submenu -->',
		} );
		await editor.insertBlock( {
			name: 'core/navigation',
			attributes: { ref: menu.id, submenuVisibility: 'click' },
		} );
		await editor.openDocumentSettingsSidebar();

		const settingsPanel = await getSettingsPanel( page );
		const submenuDisplayGroup = settingsPanel.getByRole( 'radiogroup', {
			name: 'Submenu Display',
		} );
		await submenuDisplayGroup.getByRole( 'radio', { name: 'Row' } ).click();
		await expect
			.poll( async () => ( await editor.getBlocks() )[ 0 ].attributes )
			.toMatchObject( { submenuDisplay: 'row' } );
		await expect(
			editor.canvas.locator( '.wp-block-navigation.has-submenu-rows' )
		).toBeVisible();

		await setNavigationOrientationToVertical( page );
		await getSettingsPanel( page );

		// A vertical menu shows its submenus inline, and keeps the Row display
		// for when it turns horizontal again.
		await expect(
			submenuDisplayGroup.getByRole( 'radio', { name: 'Row' } )
		).toBeHidden();
		await expect(
			submenuDisplayGroup.getByRole( 'radio', { name: 'Inline' } )
		).toBeChecked();
		await expect(
			settingsPanel.getByText(
				'Rows work in horizontal menus only, so this menu shows its submenus inline. Select Inline to keep them inline in a horizontal menu too.'
			)
		).toBeVisible();
		await expect(
			editor.canvas.locator( '.wp-block-navigation.has-submenu-rows' )
		).toHaveCount( 0 );
		expect(
			( await editor.getBlocks() )[ 0 ].attributes.submenuDisplay
		).toBe( 'row' );

		// Selecting Inline, though it already shows as selected, stops using
		// rows.
		await submenuDisplayGroup
			.getByRole( 'radio', { name: 'Inline' } )
			.click();
		await expect
			.poll( async () => ( await editor.getBlocks() )[ 0 ].attributes )
			.toMatchObject( { submenuDisplay: 'inline' } );
		await expect(
			settingsPanel.getByText( 'Rows work in horizontal menus only', {
				exact: false,
			} )
		).toBeHidden();
	} );
} );
