import type { Frame, Page } from '@playwright/test';
import { test as base, expect } from '@wordpress/e2e-test-utils-playwright';
import type {
	Admin,
	Editor,
	RequestUtils,
} from '@wordpress/e2e-test-utils-playwright';

const isSiteEditorV2 = !! process.env.GUTENBERG_E2E_SITE_EDITOR_V2;

// The rendering mode preference is keyed by theme, so the tests that set it
// have to name the same theme the fixture activates.
const THEME = 'emptytheme';

const test = base.extend< {
	userGlobalStylesRevisions: UserGlobalStylesRevisions;
} >( {
	userGlobalStylesRevisions: async (
		{ editor, page, requestUtils },
		use
	) => {
		await use(
			new UserGlobalStylesRevisions( { editor, page, requestUtils } )
		);
	},
} );

test.describe( 'Style Revisions', () => {
	// Later tests use the revisions that earlier tests save.
	test.describe.configure( { mode: 'serial' } );

	let stylesPostId: string;

	test.beforeAll( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.activateTheme( THEME ),
			requestUtils.deleteAllTemplates( 'wp_template' ),
			requestUtils.deleteAllTemplates( 'wp_template_part' ),
		] );
		stylesPostId = await requestUtils.getCurrentThemeGlobalStylesPostId();
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.visitSiteEditor( {
			postId: `${ THEME }//index`,
			postType: 'wp_template',
			canvas: 'edit',
		} );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'should display revisions UI when there is 1 revision', async ( {
		page,
		userGlobalStylesRevisions,
	} ) => {
		const currentRevisions =
			await userGlobalStylesRevisions.getGlobalStylesRevisions();
		// Create a revision: change a style and save it.
		await userGlobalStylesRevisions.saveRevision( stylesPostId, {
			color: { background: 'blue' },
		} );
		await userGlobalStylesRevisions.openStylesPanel();

		// Now there should be enough revisions to show the revisions UI.
		await page.getByRole( 'button', { name: 'Revisions' } ).click();

		const revisionButtons = page.getByRole( 'option', {
			name: /^Changes saved by /,
		} );

		// Shows changes made in the revision.
		await expect(
			page
				.getByTestId( 'global-styles-revision-changes' )
				.getByRole( 'listitem' )
				.first()
		).toHaveText( 'Colors styles.' );

		// There should be 2 revisions not including the reset to theme defaults button.
		await expect( revisionButtons ).toHaveCount(
			currentRevisions.length + 1
		);
	} );

	test( 'should warn of unsaved changes before loading reset revision', async ( {
		page,
		editor,
		userGlobalStylesRevisions,
	} ) => {
		await userGlobalStylesRevisions.openStylesPanel();
		await page.getByRole( 'button', { name: 'Background styles' } ).click();
		await page
			.getByRole( 'button', { name: 'Color', exact: true } )
			.click();
		await page
			.getByRole( 'option', { name: 'Luminous vivid amber' } )
			.click( { force: true } );

		await page.getByRole( 'button', { name: 'Revisions' } ).click();

		const unSavedButton = page.getByRole( 'option', {
			name: /^Unsaved changes/,
		} );

		await expect( unSavedButton ).toBeVisible();

		await page
			.getByRole( 'option', { name: /^Changes saved by / } )
			.last()
			.click();

		await page.getByRole( 'button', { name: 'Apply' } ).click();

		const confirm = page.getByRole( 'dialog' );
		await expect( confirm ).toBeVisible();
		await expect( confirm ).toHaveText(
			/^Are you sure you want to apply this revision\? Any unsaved changes will be lost./
		);

		// This is to make sure there are no lingering unsaved changes.
		await page
			.getByRole( 'dialog' )
			.getByRole( 'button', { name: 'Cancel' } )
			.click();
		await editor.saveSiteEditorEntities();
	} );

	test( 'should have a reset to defaults button', async ( {
		page,
		userGlobalStylesRevisions,
	} ) => {
		await userGlobalStylesRevisions.openStylesPanel();
		await page.getByRole( 'button', { name: 'Revisions' } ).click();
		const lastRevisionItem = page
			.getByLabel( 'Global styles revisions list' )
			.getByRole( 'option' )
			.last();
		await expect( lastRevisionItem ).toContainText( 'Default styles' );
		await lastRevisionItem.click();
		// The footer action relabels for the reset entry.
		await expect(
			page.getByRole( 'button', { name: 'Reset' } )
		).toBeEnabled();
	} );

	test( 'should access from the site editor sidebar', async ( {
		admin,
		editor,
		page,
		userGlobalStylesRevisions,
	} ) => {
		// The Revisions entry is only offered once revisions exist, so create
		// one first — the shared `beforeEach` already opened the editor this
		// helper saves through.
		await userGlobalStylesRevisions.saveRevision( stylesPostId, {
			color: { background: 'blue' },
		} );

		// This flow starts from the browse-mode sidebar, not the edit mode
		// the shared `beforeEach` opens.
		await admin.visitSiteEditor();
		if ( isSiteEditorV2 ) {
			await page.getByRole( 'link', { name: 'Styles' } ).click();
		} else {
			await page
				.getByRole( 'region', { name: 'Navigation' } )
				.getByRole( 'button', { name: 'Styles' } )
				.click();

			// Styles opens with the Style Book, so turn it off to see the site.
			await page.getByRole( 'button', { name: 'Style Book' } ).click();

			// wait for the editor canvas to be ready (to contain a block)
			await editor.canvas.locator( '.wp-block' ).first().waitFor();
		}
		await page
			.getByRole( 'region', { name: 'Styles' } )
			.getByRole( 'button', { name: 'Revisions', exact: true } )
			.click();

		await expect(
			page.getByLabel( 'Global styles revisions list' )
		).toBeVisible();
	} );

	for ( const [ startingScreen, visitStartingScreen ] of [
		[ 'the site editor', ( admin: Admin ) => admin.visitSiteEditor() ],
		[
			'the Dashboard',
			( admin: Admin ) => admin.visitAdminPage( 'index.php' ),
		],
	] as const ) {
		test( `should open in the Styles panel from the command palette in ${ startingScreen }`, async ( {
			admin,
			page,
			pageUtils,
		} ) => {
			await visitStartingScreen( admin );
			await pageUtils.pressKeys( 'primary+k' );
			await page.keyboard.type( 'style revisions' );
			await page
				.getByRole( 'option', { name: 'Open style revisions' } )
				.click();

			// The editor shows the same list in its own sidebar, so check
			// where it is.
			await expect(
				page
					.getByRole( 'region', { name: 'Styles' } )
					.getByLabel( 'Global styles revisions list' )
			).toBeVisible();
			await expect( page ).not.toHaveURL( /canvas=edit/ );
		} );
	}

	test( 'should open in the editor sidebar from the command palette in the editor', async ( {
		page,
		pageUtils,
	} ) => {
		test.skip(
			isSiteEditorV2,
			'Only the v1 site editor opens revisions in its editor sidebar.'
		);

		await pageUtils.pressKeys( 'primary+k' );
		await page.keyboard.type( 'style revisions' );
		const option = page.getByRole( 'option', {
			name: 'Open style revisions',
		} );
		await expect( option ).toHaveCount( 1 );
		await option.click();

		await expect(
			page
				.getByRole( 'region', { name: 'Editor settings' } )
				.getByLabel( 'Global styles revisions list' )
		).toBeVisible();
		await expect( page ).toHaveURL( /canvas=edit/ );
	} );

	test( 'should keep the Style Book open when opening revisions from the command palette', async ( {
		admin,
		page,
		pageUtils,
	} ) => {
		test.skip(
			isSiteEditorV2,
			'The extensible site editor loads a new page for this command.'
		);

		await admin.visitSiteEditor();
		await page
			.getByRole( 'region', { name: 'Navigation' } )
			.getByRole( 'button', { name: 'Styles' } )
			.click();
		const stylesPanel = page.getByRole( 'region', { name: 'Styles' } );
		const styleBookButton = stylesPanel.getByRole( 'button', {
			name: 'Style Book',
			exact: true,
		} );
		// Styles opens with the Style Book.
		await expect( styleBookButton ).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await expect(
			page.locator( 'iframe[name="style-book-canvas"]' )
		).toBeVisible();

		await pageUtils.pressKeys( 'primary+k' );
		await page.keyboard.type( 'style revisions' );
		await page
			.getByRole( 'option', { name: 'Open style revisions' } )
			.click();

		await expect(
			stylesPanel.getByLabel( 'Global styles revisions list' )
		).toBeVisible();
		await expect(
			page.locator( 'iframe[name="style-book-canvas"]' )
		).toBeVisible();
		await expect( styleBookButton ).toHaveAttribute(
			'aria-pressed',
			'true'
		);
	} );

	test( 'should access from the site editor sidebar with a static front page', async ( {
		admin,
		editor,
		page,
		requestUtils,
		userGlobalStylesRevisions,
	} ) => {
		// With a static front page the site editor canvas edits that page
		// rather than a template, which used to hide the Styles sidebar and
		// leave Revisions with nowhere to open. See
		// https://github.com/WordPress/gutenberg/issues/82172.
		const frontPage = await requestUtils.createPage( {
			title: 'Home',
			status: 'publish',
		} );
		await requestUtils.updateSiteSettings( {
			show_on_front: 'page',
			page_on_front: frontPage.id,
		} );

		try {
			// The Revisions entry is only offered once revisions exist, so
			// create one first — the shared `beforeEach` already opened the
			// editor this helper saves through.
			await userGlobalStylesRevisions.saveRevision( stylesPostId, {
				color: { background: 'blue' },
			} );

			// This flow starts from the browse-mode sidebar, not the edit
			// mode the shared `beforeEach` opens.
			await admin.visitSiteEditor();
			if ( isSiteEditorV2 ) {
				await page.getByRole( 'link', { name: 'Styles' } ).click();
			} else {
				await page
					.getByRole( 'region', { name: 'Navigation' } )
					.getByRole( 'button', { name: 'Styles' } )
					.click();

				// Styles opens with the Style Book, so turn it off to see the site.
				await page
					.getByRole( 'button', { name: 'Style Book' } )
					.click();

				// wait for the editor canvas to be ready (to contain a block)
				await editor.canvas.locator( '.wp-block' ).first().waitFor();
			}
			await page
				.getByRole( 'region', { name: 'Styles' } )
				.getByRole( 'button', { name: 'Revisions', exact: true } )
				.click();

			await expect(
				page.getByLabel( 'Global styles revisions list' )
			).toBeVisible();
		} finally {
			await requestUtils.updateSiteSettings( {
				show_on_front: 'posts',
				page_on_front: 0,
			} );
			await requestUtils.deleteAllPages();
		}
	} );

	// The controls this checks belong to the v1 site editor shell.
	test( 'should show the template on the styles route whatever the user prefers', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		test.skip(
			isSiteEditorV2,
			'The v1 site editor shell is not present in v2.'
		);

		try {
			// Styling the site means styling the template around it, so the
			// styles route shows the template even when the canvas is a page
			// and the user has turned "Show template" off while editing pages.
			const frontPage = await requestUtils.createPage( {
				title: 'Home',
				status: 'publish',
			} );
			await requestUtils.updateSiteSettings( {
				show_on_front: 'page',
				page_on_front: frontPage.id,
			} );

			// Set over REST rather than dispatched, so it is persisted before
			// the editor reads it.
			await requestUtils.setPreferences( 'core', {
				renderingModes: { [ THEME ]: { page: 'post-only' } },
			} );

			await admin.visitSiteEditor();
			await page
				.getByRole( 'region', { name: 'Navigation' } )
				.getByRole( 'button', { name: 'Styles' } )
				.click();
			// Styles opens with the Style Book, so turn it off to see the site.
			await page.getByRole( 'button', { name: 'Style Book' } ).click();
			await editor.canvas.locator( '.wp-block' ).first().waitFor();

			await expect
				.poll( () =>
					page.evaluate( () =>
						window.wp.data
							.select( 'core/editor' )
							.getRenderingMode()
					)
				)
				.toBe( 'template-locked' );

			// With one mode to be in, the editor does not offer to leave it.
			await page
				.locator(
					'iframe.edit-site-visual-editor__editor-canvas[role="button"]'
				)
				.click();
			await expect( page ).toHaveURL( /canvas=edit/ );
			await page
				.getByRole( 'region', { name: 'Editor top bar' } )
				.getByRole( 'button', { name: 'View', exact: true } )
				.click();
			await expect(
				page.getByRole( 'menuitemcheckbox', { name: 'Show template' } )
			).toBeHidden();
			await page.keyboard.press( 'Escape' );
		} finally {
			await requestUtils.setPreferences( 'core', {
				renderingModes: {},
			} );
			await requestUtils.updateSiteSettings( {
				show_on_front: 'posts',
				page_on_front: 0,
			} );
			await requestUtils.deleteAllPages();
		}
	} );

	// The back button this exercises ("Open Navigation") and the clickable
	// canvas belong to the v1 site editor shell; v2 has no equivalent.
	test( 'should keep the site preview clickable after leaving the styles editor', async ( {
		admin,
		page,
		requestUtils,
		userGlobalStylesRevisions,
	} ) => {
		test.skip(
			isSiteEditorV2,
			'The v1 site editor shell is not present in v2.'
		);

		// Opening a revision used to leave the canvas showing that revision's
		// blocks, which are rendered without change or selection handlers, so
		// the site preview stopped responding to clicks.
		const frontPage = await requestUtils.createPage( {
			title: 'Home',
			status: 'publish',
		} );
		await requestUtils.updateSiteSettings( {
			show_on_front: 'page',
			page_on_front: frontPage.id,
		} );

		try {
			await userGlobalStylesRevisions.saveRevision( stylesPostId, {
				color: { background: 'blue' },
			} );

			// Enter the editor from the styles route
			// (site-editor.php?p=%2Fstyles) and open its revisions.
			await admin.visitSiteEditor();
			await page
				.getByRole( 'region', { name: 'Navigation' } )
				.getByRole( 'button', { name: 'Styles' } )
				.click();
			await expect( page ).toHaveURL( /p=%2Fstyles/ );
			// Styles opens with the Style Book, so turn it off to see the site.
			await page.getByRole( 'button', { name: 'Style Book' } ).click();
			await page
				.locator(
					'iframe.edit-site-visual-editor__editor-canvas[role="button"]'
				)
				.click();
			await expect( page ).toHaveURL( /canvas=edit/ );
			await userGlobalStylesRevisions.openStylesPanel();
			await page
				.getByRole( 'button', { name: 'Revisions', exact: true } )
				.click();

			// The revisions sidebar is open in the editor.
			await expect(
				page.getByLabel( 'Global styles revisions list' )
			).toBeVisible();

			// Leave via the Back button while the revisions sidebar is still
			// open. A client-side navigation, unlike a fresh page load, keeps
			// the editor store intact, so anything not torn down survives.
			await page
				.locator( '.editor-header__back-button' )
				.getByRole( 'button', { name: 'Open Navigation' } )
				.click();

			// Back in view mode the canvas is a button again, and clicking it
			// enters the editor.
			const canvasButton = page.locator(
				'iframe.edit-site-visual-editor__editor-canvas[role="button"]'
			);
			await expect( canvasButton ).toBeVisible();
			await canvasButton.click();
			await expect( page ).toHaveURL( /canvas=edit/ );
		} finally {
			await requestUtils.updateSiteSettings( {
				show_on_front: 'posts',
				page_on_front: 0,
			} );
			await requestUtils.deleteAllPages();
		}
	} );

	test( 'should allow switching to style book view', async ( {
		page,
		userGlobalStylesRevisions,
	} ) => {
		await userGlobalStylesRevisions.openStylesPanel();
		// Search for exact names to avoid selecting the command bar button in the header.
		const revisionsButton = page.getByRole( 'button', {
			name: 'Revisions',
			exact: true,
		} );
		const styleBookButton = page.getByRole( 'button', {
			name: 'Style Book',
			exact: true,
		} );
		await revisionsButton.click();
		// We can see the Revisions list.
		await expect(
			page.getByLabel( 'Global styles revisions list' )
		).toBeVisible();
		await expect(
			page.locator( 'iframe[name="revisions"]' )
		).toBeVisible();
		await expect(
			page.locator( 'iframe[name="style-book-canvas"]' )
		).toBeHidden();
		await styleBookButton.click();
		await expect(
			page.locator( 'iframe[name="style-book-canvas"]' )
		).toBeVisible();
		await expect( page.locator( 'iframe[name="revisions"]' ) ).toBeHidden();

		// Deactivating revisions view while the style book is open should close revisions,
		// but not the style book.
		await revisionsButton.click();

		// Style book is still visible but...
		await expect(
			page.locator( 'iframe[name="style-book-canvas"]' )
		).toBeVisible();
		// The Revisions list is hidden.
		await expect(
			page.getByLabel( 'Global styles revisions list' )
		).toBeHidden();
	} );

	test( 'should close the revisions panel with a single click of Back after selecting a revision', async ( {
		page,
		editor,
		userGlobalStylesRevisions,
	} ) => {
		await editor.canvas.locator( 'body' ).click();
		await userGlobalStylesRevisions.openStylesPanel();
		await page.getByRole( 'button', { name: 'Revisions' } ).click();

		// Selecting a revision puts its id in the path (`/revisions/12`).
		await page
			.getByRole( 'option', { name: /^Changes saved by / } )
			.last()
			.click();

		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Back', exact: true } )
			.click();

		await expect(
			page.getByLabel( 'Global styles revisions list' )
		).toBeHidden();
	} );

	test( 'should close the revisions panel after applying a revision', async ( {
		page,
		editor,
		userGlobalStylesRevisions,
	} ) => {
		await editor.canvas.locator( 'body' ).click();
		await userGlobalStylesRevisions.openStylesPanel();
		await page.getByRole( 'button', { name: 'Revisions' } ).click();

		await page
			.getByLabel( 'Global styles revisions list' )
			.getByRole( 'option' )
			.last()
			.click();

		// The last entry is the theme defaults, for which the picker footer
		// action reads "Reset".
		await page.getByRole( 'button', { name: 'Reset' } ).click();

		await expect(
			page.getByLabel( 'Global styles revisions list' )
		).toBeHidden();
	} );

	// Kept below the tests that expect the theme defaults entry on the first
	// page of revisions: the revisions these two tests save can push it to
	// the next page.
	test( 'should preview revisions from the Styles panel without leaving it', async ( {
		admin,
		editor,
		page,
		userGlobalStylesRevisions,
	} ) => {
		await userGlobalStylesRevisions.saveRevision( stylesPostId, {
			color: { background: 'blue' },
		} );
		await userGlobalStylesRevisions.saveRevision( stylesPostId, {
			color: { background: 'red' },
		} );

		await admin.visitSiteEditor();
		if ( isSiteEditorV2 ) {
			await page.getByRole( 'link', { name: 'Styles' } ).click();
		} else {
			await page
				.getByRole( 'region', { name: 'Navigation' } )
				.getByRole( 'button', { name: 'Styles' } )
				.click();

			// Styles opens with the Style Book, so turn it off to see the site.
			await page.getByRole( 'button', { name: 'Style Book' } ).click();

			// wait for the editor canvas to be ready (to contain a block)
			await editor.canvas.locator( '.wp-block' ).first().waitFor();
		}
		await page
			.getByRole( 'region', { name: 'Styles' } )
			.getByRole( 'button', { name: 'Revisions', exact: true } )
			.click();
		await expect(
			page.getByLabel( 'Global styles revisions list' )
		).toBeVisible();

		// Revisions are listed newest first, so the second one is the blue
		// background saved before the current red one.
		await page
			.getByRole( 'option', { name: /^Changes saved by / } )
			.nth( 1 )
			.click();
		await expect(
			page.frameLocator( '[name="revisions"]' ).locator( 'body' )
		).toHaveCSS( 'background-color', 'rgb(0, 0, 255)' );

		// The revisions stay in the Styles panel rather than opening the
		// editor.
		await expect( page ).not.toHaveURL( /canvas=edit/ );
	} );

	test( 'should show the selected revision in the style book from the Styles panel', async ( {
		admin,
		page,
		userGlobalStylesRevisions,
	} ) => {
		await userGlobalStylesRevisions.saveRevision( stylesPostId, {
			color: { background: 'blue' },
		} );
		await userGlobalStylesRevisions.saveRevision( stylesPostId, {
			color: { background: 'red' },
		} );

		await admin.visitSiteEditor();
		if ( isSiteEditorV2 ) {
			await page.getByRole( 'link', { name: 'Styles' } ).click();
		} else {
			await page
				.getByRole( 'region', { name: 'Navigation' } )
				.getByRole( 'button', { name: 'Styles' } )
				.click();
		}
		const stylesPanel = page.getByRole( 'region', { name: 'Styles' } );
		const styleBookButton = stylesPanel.getByRole( 'button', {
			name: 'Style Book',
			exact: true,
		} );
		// The classic site editor opens Styles with the Style Book.
		if ( isSiteEditorV2 ) {
			await styleBookButton.click();
		}
		await expect( styleBookButton ).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		const styleBookBody = page
			.frameLocator( '[name="style-book-canvas"]' )
			.locator( 'body' );
		await expect( styleBookBody ).toHaveCSS(
			'background-color',
			'rgb(255, 0, 0)'
		);

		await stylesPanel
			.getByRole( 'button', { name: 'Revisions', exact: true } )
			.click();
		// Revisions are listed newest first, so the second one is the blue
		// background saved before the current red one.
		await page
			.getByRole( 'option', { name: /^Changes saved by / } )
			.nth( 1 )
			.click();
		await expect( styleBookBody ).toHaveCSS(
			'background-color',
			'rgb(0, 0, 255)'
		);
	} );

	test( 'should keep previewing the selected revision after a reload', async ( {
		admin,
		page,
	} ) => {
		await admin.visitSiteEditor();
		if ( isSiteEditorV2 ) {
			await page.getByRole( 'link', { name: 'Styles' } ).click();
		} else {
			await page
				.getByRole( 'region', { name: 'Navigation' } )
				.getByRole( 'button', { name: 'Styles' } )
				.click();

			// Styles opens with the Style Book, so turn it off to see the site.
			await page.getByRole( 'button', { name: 'Style Book' } ).click();
		}
		await page
			.getByRole( 'region', { name: 'Styles' } )
			.getByRole( 'button', { name: 'Revisions', exact: true } )
			.click();
		// The tests above leave a blue background revision second in the
		// list, behind the current red one.
		await page
			.getByRole( 'option', { name: /^Changes saved by / } )
			.nth( 1 )
			.click();
		const revisionBody = page
			.frameLocator( '[name="revisions"]' )
			.locator( 'body' );
		await expect( revisionBody ).toHaveCSS(
			'background-color',
			'rgb(0, 0, 255)'
		);

		await page.reload();
		await expect( revisionBody ).toHaveCSS(
			'background-color',
			'rgb(0, 0, 255)'
		);
	} );

	test( 'should close revisions panel and leave style book open if activated', async ( {
		page,
		userGlobalStylesRevisions,
	} ) => {
		await userGlobalStylesRevisions.openStylesPanel();
		const revisionsButton = page.getByRole( 'button', {
			name: 'Revisions',
		} );
		const styleBookButton = page.getByRole( 'button', {
			name: 'Style Book',
		} );
		await revisionsButton.click();
		await styleBookButton.click();

		await expect(
			page.getByLabel( 'Global styles revisions list' )
		).toBeVisible();

		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Back', exact: true } )
			.click();

		await expect(
			page.getByLabel( 'Global styles revisions list' )
		).toBeHidden();

		// The site editor canvas has been restored.
		await expect(
			page.locator( 'iframe[name="style-book-canvas"]' )
		).toBeVisible();
	} );

	test( 'should allow opening the command menu from the header when open', async ( {
		page,
		userGlobalStylesRevisions,
	} ) => {
		await userGlobalStylesRevisions.openStylesPanel();
		await page
			.getByRole( 'button', {
				name: 'Revisions',
				exact: true,
			} )
			.click();

		// Open the command menu from the header.
		await page
			.getByRole( 'heading', {
				name: 'Style Revisions',
			} )
			.click();

		await expect(
			page.getByLabel( 'Search commands and settings' )
		).toBeVisible();
	} );

	test( 'should show what changed since a revision as code', async ( {
		page,
		userGlobalStylesRevisions,
	} ) => {
		await userGlobalStylesRevisions.saveRevision( stylesPostId, {
			color: { background: 'blue' },
		} );
		await userGlobalStylesRevisions.saveRevision( stylesPostId, {
			color: { background: 'red' },
		} );
		await userGlobalStylesRevisions.openStylesPanel();
		await page.getByRole( 'button', { name: 'Revisions' } ).click();

		// Revisions are listed newest first, so the second one is the blue
		// background saved before the current red one.
		await page
			.getByRole( 'option', { name: /^Changes saved by / } )
			.nth( 1 )
			.click();
		await page.getByRole( 'radio', { name: 'Code' } ).click();

		const changes = page.getByRole( 'region', {
			name: 'Changes since this revision',
		} );
		await expect(
			changes.getByRole( 'row', {
				name: /Removed.*"background": "blue"/,
			} )
		).toBeVisible();
		await expect(
			changes.getByRole( 'row', { name: /Added.*"background": "red"/ } )
		).toBeVisible();

		// The visual preview comes back in place of the code.
		await page.getByRole( 'radio', { name: 'Visual' } ).click();
		await expect( changes ).toBeHidden();
		await expect(
			page.locator( 'iframe[name="revisions"]' )
		).toBeVisible();
	} );

	test( 'should say when a revision matches the current styles', async ( {
		page,
		userGlobalStylesRevisions,
	} ) => {
		await userGlobalStylesRevisions.saveRevision( stylesPostId, {
			color: { background: 'green' },
		} );
		await userGlobalStylesRevisions.openStylesPanel();
		await page.getByRole( 'button', { name: 'Revisions' } ).click();

		// The newest revision is the styles the editor shows.
		await page
			.getByRole( 'option', { name: /^Changes saved by / } )
			.first()
			.click();
		await page.getByRole( 'radio', { name: 'Code' } ).click();

		const changes = page.getByRole( 'region', {
			name: 'Changes since this revision',
		} );
		await expect( changes ).toHaveText(
			'This revision matches the current styles.'
		);
		await expect( changes.getByRole( 'table' ) ).toBeHidden();
	} );

	test( 'should show the selected revision next to the current version', async ( {
		page,
		userGlobalStylesRevisions,
	} ) => {
		await userGlobalStylesRevisions.saveRevision( stylesPostId, {
			color: { background: 'blue' },
		} );
		await userGlobalStylesRevisions.saveRevision( stylesPostId, {
			color: { background: 'red' },
		} );
		await userGlobalStylesRevisions.openStylesPanel();
		await page.getByRole( 'button', { name: 'Revisions' } ).click();

		// Revisions are listed newest first, so the second one is the blue
		// background saved before the current red one.
		await page
			.getByRole( 'option', { name: /^Changes saved by / } )
			.nth( 1 )
			.click();

		await expect(
			page.frameLocator( '[name="revisions"]' ).locator( 'body' )
		).toHaveCSS( 'background-color', 'rgb(0, 0, 255)' );
		await expect(
			page.frameLocator( '[name="revisions-current"]' ).locator( 'body' )
		).toHaveCSS( 'background-color', 'rgb(255, 0, 0)' );
	} );

	test( 'should scroll the selected revision and the current version together', async ( {
		page,
		userGlobalStylesRevisions,
	} ) => {
		// Different padding makes the two previews scroll by different
		// lengths, so following by position alone would fall out of step.
		await userGlobalStylesRevisions.saveRevision( stylesPostId, {
			spacing: { padding: { top: '2000px' } },
		} );
		await userGlobalStylesRevisions.saveRevision( stylesPostId, {
			spacing: { padding: { top: '3000px' } },
		} );
		await userGlobalStylesRevisions.openStylesPanel();
		await page.getByRole( 'button', { name: 'Revisions' } ).click();

		// Revisions are listed newest first, so the second one is the
		// smaller padding saved before the current one.
		await page
			.getByRole( 'option', { name: /^Changes saved by / } )
			.nth( 1 )
			.click();

		await expect(
			page.frameLocator( '[name="revisions"]' ).locator( 'body' )
		).toHaveCSS( 'padding-top', '2000px' );
		await expect(
			page.frameLocator( '[name="revisions-current"]' ).locator( 'body' )
		).toHaveCSS( 'padding-top', '3000px' );

		const selected = ( await ( await page
			.locator( 'iframe[name="revisions"]' )
			.elementHandle() )!.contentFrame() )!;
		const current = ( await ( await page
			.locator( 'iframe[name="revisions-current"]' )
			.elementHandle() )!.contentFrame() )!;
		const scrollTo = ( frame: Frame, fraction: number ) =>
			frame.evaluate( ( _fraction ) => {
				const scroller = document.scrollingElement!;
				scroller.scrollTo( {
					top:
						_fraction *
						( scroller.scrollHeight - scroller.clientHeight ),
					behavior: 'instant',
				} );
			}, fraction );
		const getScrollFraction = ( frame: Frame | null ) =>
			frame!.evaluate( () => {
				const scroller = document.scrollingElement!;
				return (
					scroller.scrollTop /
					( scroller.scrollHeight - scroller.clientHeight )
				);
			} );

		// Halfway down the selected revision is halfway down the current
		// version, though the current version is the longer of the two.
		await scrollTo( selected, 0.5 );
		await expect
			.poll( () => getScrollFraction( current ) )
			.toBeCloseTo( 0.5, 1 );

		// Either one can lead.
		await scrollTo( current, 0 );
		await expect.poll( () => getScrollFraction( selected ) ).toBe( 0 );
	} );

	test( 'should show a single preview when the current version is selected', async ( {
		page,
		userGlobalStylesRevisions,
	} ) => {
		await userGlobalStylesRevisions.saveRevision( stylesPostId, {
			color: { background: 'green' },
		} );
		await userGlobalStylesRevisions.openStylesPanel();
		await page.getByRole( 'button', { name: 'Revisions' } ).click();

		// The newest revision is the styles the editor shows.
		await page
			.getByRole( 'option', { name: /^Changes saved by / } )
			.first()
			.click();

		await expect(
			page.locator( 'iframe[name="revisions"]' )
		).toBeVisible();
		await expect(
			page.locator( 'iframe[name="revisions-current"]' )
		).toBeHidden();
	} );

	test( 'should keep unsaved changes in the current version after comparing', async ( {
		page,
		editor,
		userGlobalStylesRevisions,
	} ) => {
		await userGlobalStylesRevisions.saveRevision( stylesPostId, {
			color: { background: 'blue' },
		} );
		await userGlobalStylesRevisions.openStylesPanel();
		await page.getByRole( 'button', { name: 'Background styles' } ).click();
		await page
			.getByRole( 'button', { name: 'Color', exact: true } )
			.click();
		await page
			.getByRole( 'option', { name: 'Luminous vivid amber' } )
			.click( { force: true } );
		await page.getByRole( 'button', { name: 'Revisions' } ).click();

		// Compare the saved revision with the unsaved changes.
		await page
			.getByRole( 'option', { name: /^Changes saved by / } )
			.first()
			.click();
		await expect(
			page.frameLocator( '[name="revisions"]' ).locator( 'body' )
		).toHaveCSS( 'background-color', 'rgb(0, 0, 255)' );
		await expect(
			page.frameLocator( '[name="revisions-current"]' ).locator( 'body' )
		).toHaveCSS( 'background-color', 'rgb(252, 185, 0)' );

		// Back on the current version, the unsaved changes still show.
		await page.getByRole( 'option', { name: /^Unsaved changes/ } ).click();
		await expect(
			page.locator( 'iframe[name="revisions-current"]' )
		).toBeHidden();
		await expect(
			page.frameLocator( '[name="revisions"]' ).locator( 'body' )
		).toHaveCSS( 'background-color', 'rgb(252, 185, 0)' );

		// Later tests start from saved styles.
		await editor.saveSiteEditorEntities();
	} );

	test( 'should paginate', async ( { page, userGlobalStylesRevisions } ) => {
		// Create > 10 revisions to display pagination navigation component.
		for ( let i = 9; i < 21; i++ ) {
			await userGlobalStylesRevisions.saveRevision( stylesPostId, {
				typography: { fontSize: `${ i }px` },
			} );
		}
		await userGlobalStylesRevisions.openStylesPanel();
		await page.getByRole( 'button', { name: 'Revisions' } ).click();
		// The page select is the screen's only pagination control.
		const currentPageSelect = page.getByRole( 'combobox', {
			name: 'Current page',
		} );
		await expect( currentPageSelect ).toHaveText( '1' );
		await currentPageSelect.click();
		// Specs that ran earlier can leave revisions behind, so go to the last
		// page rather than assuming there are exactly two. Every page but the
		// current one is named by its number alone.
		const lastPageOption = page
			.getByRole( 'option', { name: /^\d+$/ } )
			.last();
		const lastPageNumber = ( await lastPageOption.textContent() )!.trim();
		await lastPageOption.click();
		await expect( currentPageSelect ).toHaveText( lastPageNumber );
		// The theme defaults entry closes the last page.
		await expect(
			page.getByRole( 'option', {
				name: 'Reset the styles to the theme defaults',
			} )
		).toBeVisible();
		// The default selection is the first entry of page one, so this page
		// holds no selection and nothing to apply. Scope the check to the
		// listbox: the pagination select has a selected option of its own.
		await expect(
			page
				.getByLabel( 'Global styles revisions list' )
				.getByRole( 'option', { selected: true } )
		).toHaveCount( 0 );
		await expect(
			page.getByRole( 'button', { name: 'Apply' } )
		).toBeDisabled();
	} );
} );

class UserGlobalStylesRevisions {
	page: Page;
	editor: Editor;
	requestUtils: RequestUtils;

	constructor( {
		editor,
		page,
		requestUtils,
	}: {
		editor: Editor;
		page: Page;
		requestUtils: RequestUtils;
	} ) {
		this.page = page;
		this.editor = editor;
		this.requestUtils = requestUtils;
	}

	async getGlobalStylesRevisions() {
		const stylesPostId =
			await this.requestUtils.getCurrentThemeGlobalStylesPostId();
		if ( stylesPostId ) {
			return await this.requestUtils.getThemeGlobalStylesRevisions(
				stylesPostId
			);
		}
		return [];
	}

	async openStylesPanel() {
		await this.page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Styles' } )
			.click();
	}

	async saveRevision( stylesPostId: string, styles = {}, settings = {} ) {
		await this.page.evaluate(
			async ( [ _stylesPostId, _styles, _settings ] ) => {
				window.wp.data
					.dispatch( 'core' )
					.editEntityRecord( 'root', 'globalStyles', _stylesPostId, {
						id: _stylesPostId,
						settings: _settings,
						styles: _styles,
					} );
			},
			[ stylesPostId, styles, settings ]
		);
		await this.editor.saveSiteEditorEntities();
	}
}
