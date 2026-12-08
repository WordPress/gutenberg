const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'Global styles sidebar', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.visitSiteEditor( {
			postId: 'emptytheme//index',
			postType: 'wp_template',
			canvas: 'edit',
		} );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'should reset a block typography value through the panel menu', async ( {
		page,
	} ) => {
		// Global styles panels stay mounted as their `panelId` changes, so
		// stale ToolsPanel menu state survives here long enough to be seen.
		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Styles' } )
			.click();

		const settings = page.getByRole( 'region', {
			name: 'Editor settings',
		} );

		await settings
			.getByRole( 'button', { name: 'Blocks & Elements' } )
			.click();
		await settings
			.getByRole( 'button', { name: 'Heading', exact: true } )
			.click();
		await settings.getByRole( 'button', { name: 'Typography' } ).click();

		const typographyOptions = settings.getByRole( 'button', {
			name: /Typography options/i,
		} );
		const resetAll = page.getByRole( 'menuitem', { name: 'Reset all' } );

		await settings
			.getByRole( 'group', { name: 'Letter case' } )
			.getByRole( 'button', { name: 'Uppercase' } )
			.click();

		// The panel now has something to reset.
		await typographyOptions.click();
		await expect( resetAll ).toHaveAttribute( 'aria-disabled', 'false' );

		await resetAll.click();

		// The menu stays open, and the panel reports nothing left to reset.
		await expect( resetAll ).toHaveAttribute( 'aria-disabled', 'true' );
		await page.keyboard.press( 'Escape' );

		await expect(
			settings
				.getByRole( 'group', { name: 'Letter case' } )
				.getByRole( 'button', { name: 'Uppercase' } )
		).toHaveAttribute( 'aria-pressed', 'false' );
	} );

	test( 'should filter blocks list results', async ( { page } ) => {
		// Navigate to Styles -> Blocks & Elements.
		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Styles' } )
			.click();
		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Blocks & Elements' } )
			.click();

		await page
			.getByRole( 'searchbox', { name: 'Search' } )
			.fill( 'heading' );

		// Matches both Heading and Accordion Item blocks.
		// The latter contains "heading" in its description.
		await expect(
			page.getByRole( 'button', { name: 'Heading', exact: true } )
		).toBeVisible();
		await expect(
			page.getByRole( 'button', { name: 'Accordion Item' } )
		).toBeVisible();
		// Matching elements are listed alongside the blocks.
		await expect(
			page.getByRole( 'button', { name: 'All headings' } )
		).toBeVisible();
	} );
} );

test.describe( 'Reset global styles', () => {
	const customizations = {
		styles: { color: { background: '#123456' } },
		settings: { color: { custom: false } },
	};

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	async function prepareReset( { admin, page }, editable = false ) {
		await admin.visitSiteEditor(
			editable
				? {
						postId: 'emptytheme//index',
						postType: 'wp_template',
						canvas: 'edit',
					}
				: {}
		);
		if ( editable ) {
			await page
				.getByRole( 'region', { name: 'Editor top bar' } )
				.getByRole( 'button', { name: 'Styles', exact: true } )
				.click();
		}
		if ( ! editable ) {
			await page
				.getByRole(
					process.env.GUTENBERG_E2E_SITE_EDITOR_V2
						? 'link'
						: 'button',
					{ name: 'Styles', exact: true }
				)
				.click();
		}
		const more = editable
			? page
					.getByRole( 'region', { name: 'Editor settings' } )
					.getByRole( 'button', { name: 'More', exact: true } )
			: page.getByRole( 'button', { name: 'More', exact: true } );
		await expect( more ).toBeVisible();
		await page.evaluate( async ( config ) => {
			const id = await window.wp.data
				.resolveSelect( 'core' )
				.__experimentalGetCurrentGlobalStylesId();
			await window.wp.data
				.resolveSelect( 'core' )
				.getEntityRecord( 'root', 'globalStyles', id );
			window.wp.data
				.dispatch( 'core' )
				.editEntityRecord( 'root', 'globalStyles', id, config );
		}, customizations );
		await more.click();
		await page
			.getByRole( 'menuitem', { name: 'Reset styles', exact: true } )
			.click();
		return more;
	}

	async function readCustomizations( page ) {
		return page.evaluate( () => {
			const core = window.wp.data.select( 'core' );
			const { styles, settings } = core.getEditedEntityRecord(
				'root',
				'globalStyles',
				core.__experimentalGetCurrentGlobalStylesId()
			);
			return { styles, settings };
		} );
	}

	test( 'Undo restores reset styles and settings', async ( {
		admin,
		page,
		pageUtils,
	} ) => {
		await prepareReset( { admin, page } );
		await expect
			.poll( () => readCustomizations( page ) )
			.toEqual( { styles: {}, settings: {} } );
		await pageUtils.pressKeys( 'primary+z' );
		await expect
			.poll( () => readCustomizations( page ) )
			.toEqual( customizations );
	} );

	test( 'Redo reapplies the reset', async ( { admin, page, pageUtils } ) => {
		await prepareReset( { admin, page } );
		await pageUtils.pressKeys( 'primary+z' );
		await expect
			.poll( () => readCustomizations( page ) )
			.toEqual( customizations );
		await pageUtils.pressKeys( 'primary+shift+z' );
		await expect
			.poll( () => readCustomizations( page ) )
			.toEqual( { styles: {}, settings: {} } );
	} );

	test( 'Keyboard undo runs once with an editable canvas', async ( {
		admin,
		page,
		pageUtils,
	} ) => {
		await prepareReset( { admin, page }, true );
		await pageUtils.pressKeys( 'primary+z' );
		// Undoing twice would also discard the customization made before reset.
		await expect
			.poll( () => readCustomizations( page ) )
			.toEqual( customizations );
	} );

	test( 'Each reset announces the recovery action after focus returns', async ( {
		admin,
		page,
		pageUtils,
	} ) => {
		const more = await prepareReset( { admin, page } );
		const liveRegion = page.locator( '#a11y-speak-polite' );
		await expect( more ).toBeFocused();
		await expect( liveRegion ).toHaveText(
			'Custom styles reset. Use Undo to restore them.'
		);
		await pageUtils.pressKeys( 'primary+z' );
		await expect
			.poll( () => readCustomizations( page ) )
			.toEqual( customizations );
		// Clear the live region to distinguish a new announcement from stale text.
		await page.evaluate( () => window.wp.a11y.speak( '' ) );
		await more.click();
		await page
			.getByRole( 'menuitem', { name: 'Reset styles', exact: true } )
			.click();
		await expect( more ).toBeFocused();
		await expect( liveRegion ).toHaveText(
			'Custom styles reset. Use Undo to restore them.'
		);
	} );
} );
