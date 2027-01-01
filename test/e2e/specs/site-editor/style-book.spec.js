const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

const isSiteEditorV2 = !! process.env.GUTENBERG_E2E_SITE_EDITOR_V2;

test.use( {
	styleBook: async ( { page }, use ) => {
		await use( new StyleBook( { page } ) );
	},
} );

test.describe( 'Style Book', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.beforeEach( async ( { admin, styleBook, page } ) => {
		await admin.visitSiteEditor( {
			postId: 'emptytheme//index',
			postType: 'wp_template',
			canvas: 'edit',
		} );
		await styleBook.open();
		await expect(
			page.locator( 'role=region[name="Style Book"i]' )
		).toBeVisible();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'should disable toolbar buttons when open', async ( { page } ) => {
		await expect(
			page.locator( 'role=button[name="Block Inserter"i]' )
		).toBeDisabled();
		await expect(
			page.locator( 'role=button[name="Document Overview"i]' )
		).toBeDisabled();
	} );

	test( 'should have tabs containing block examples', async ( { page } ) => {
		await expect( page.locator( 'role=tab[name="Text"i]' ) ).toBeVisible();
		await expect( page.locator( 'role=tab[name="Media"i]' ) ).toBeVisible();
		await expect(
			page.locator( 'role=tab[name="Widgets"i]' )
		).toBeVisible();
		await expect( page.locator( 'role=tab[name="Theme"i]' ) ).toBeVisible();

		// Buttons to select block examples are rendered within the Style Book iframe.
		const styleBookIframe = page.frameLocator(
			'[name="style-book-canvas"]'
		);

		// In the Overview tab, expect a button for the main typography section.
		await expect(
			styleBookIframe.getByRole( 'button', {
				name: 'Open Typography styles in Styles panel',
			} )
		).toBeVisible();

		await page.getByRole( 'tab', { name: 'Media' } ).click();

		await expect(
			styleBookIframe.getByRole( 'button', {
				name: 'Open Image styles in Styles panel',
			} )
		).toBeVisible();
		await expect(
			styleBookIframe.getByRole( 'button', {
				name: 'Open Gallery styles in Styles panel',
			} )
		).toBeVisible();
	} );

	test( 'should open correct Global Styles panel when example is clicked', async ( {
		page,
	} ) => {
		await page
			.frameLocator( '[name="style-book-canvas"]' )
			.getByRole( 'button', {
				name: 'Open Image styles in Styles panel',
			} )
			.click();

		await expect(
			page.locator(
				'role=region[name="Editor settings"i] >> role=heading[name="Image"i]'
			)
		).toBeVisible();
	} );

	test( 'should allow to return Global Styles root when example is clicked', async ( {
		page,
	} ) => {
		await page
			.getByRole( 'button', { name: 'Blocks & Elements', exact: true } )
			.click();
		await page
			.getByRole( 'button', { name: 'Heading', exact: true } )
			.click();

		await page
			.frameLocator( '[name="style-book-canvas"]' )
			.getByRole( 'button', {
				name: 'Open Pullquote styles in Styles panel',
			} )
			.click();

		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Back', exact: true } )
			.click();
		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Back', exact: true } )
			.click();

		await expect(
			page.locator( 'role=button[name="Blocks & Elements"]' )
		).toBeVisible();
	} );

	test( 'should disappear when closed via click event or Escape key', async ( {
		page,
	} ) => {
		const styleBookRegion = page.getByRole( 'region', {
			name: 'Style Book',
		} );

		// Close Style Book via click event.
		await styleBookRegion.getByRole( 'button', { name: 'Close' } ).click();

		await expect(
			styleBookRegion,
			'should close when close button is clicked'
		).toBeHidden();

		// Open Style Book again.
		await page.getByRole( 'button', { name: 'Style Book' } ).click();
		await expect(
			styleBookRegion,
			'style book should be visible'
		).toBeVisible();

		// Close Style Book via Escape key.
		await page.keyboard.press( 'Escape' );
		await expect(
			styleBookRegion,
			'should close when Escape key is pressed'
		).toBeHidden();
	} );

	test( 'should persist when navigating the global styles sidebar', async ( {
		page,
	} ) => {
		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Browse styles' } )
			.click();

		const styleBookRegion = page.getByRole( 'region', {
			name: 'Style Book',
		} );
		await expect(
			styleBookRegion,
			'style book should be visible'
		).toBeVisible();

		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Back', exact: true } )
			.click();

		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Typography' } )
			.click();

		await expect(
			styleBookRegion,
			'style book should be visible'
		).toBeVisible();
	} );

	test( 'should reflect unsaved global styles edits', async ( { page } ) => {
		const styleBookIframe = page.frameLocator(
			'[name="style-book-canvas"]'
		);
		await expect(
			styleBookIframe.getByRole( 'grid', { name: 'Examples of blocks' } )
		).toBeVisible();

		// Edit the user global styles without saving.
		await page.evaluate( async () => {
			const globalStylesId = await window.wp.data
				.resolveSelect( 'core' )
				.__experimentalGetCurrentGlobalStylesId();
			window.wp.data
				.dispatch( 'core' )
				.editEntityRecord( 'root', 'globalStyles', globalStylesId, {
					styles: { color: { background: '#ff0000' } },
				} );
		} );

		// The Style Book should pick up the edit without a save or reload.
		await expect( styleBookIframe.locator( 'body' ) ).toHaveCSS(
			'background-color',
			'rgb(255, 0, 0)'
		);
	} );

	test( 'should allow opening the command menu from the header when open', async ( {
		page,
	} ) => {
		// Open the command menu from the header.
		await page
			.getByRole( 'heading', {
				name: 'Style Book',
			} )
			.click();

		await expect(
			page.getByLabel( 'Search commands and settings' )
		).toBeVisible();
	} );
} );

test.describe( 'Style Book in Styles', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	// The extensible site editor's menu items cannot carry query args yet, so
	// its Styles item does not open the Style Book.
	test( 'should open by default each time Styles is entered @site-editor-v1-only', async ( {
		admin,
		page,
	} ) => {
		const stylesItem = page.getByRole( 'button', {
			name: 'Styles',
			exact: true,
		} );
		const styleBookToggle = page.getByRole( 'button', {
			name: 'Style Book',
		} );
		const blockExamples = page
			.frameLocator( '[name="style-book-canvas"]' )
			.getByRole( 'grid', { name: 'Examples of blocks' } );

		await admin.visitSiteEditor();
		await stylesItem.click();

		await expect( styleBookToggle ).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await expect( blockExamples ).toBeVisible();

		// Turning the Style Book off shows the site.
		await styleBookToggle.click();
		await expect( styleBookToggle ).toHaveAttribute(
			'aria-pressed',
			'false'
		);
		await expect( blockExamples ).toBeHidden();

		// Entering Styles again opens the Style Book again.
		await admin.visitSiteEditor();
		await stylesItem.click();
		await expect( styleBookToggle ).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await expect( blockExamples ).toBeVisible();
	} );

	test( 'should reflect unsaved edits to a block style variation', async ( {
		admin,
		page,
	} ) => {
		const query = new URLSearchParams( {
			preview: 'stylebook',
			section: '/blocks/core%2Fimage/variations/rounded',
		} );
		if ( isSiteEditorV2 ) {
			await admin.visitAdminPage(
				'admin.php',
				`page=site-editor-v2&p=${ encodeURIComponent( `/styles?${ query }` ) }`
			);
		} else {
			await admin.visitAdminPage(
				'site-editor.php',
				`p=/styles&${ query }`
			);
		}
		const image = page
			.frameLocator( '[name="style-book-canvas"]' )
			.locator( '.is-style-rounded img' );
		await expect( image ).toBeVisible();

		await page.evaluate( async () => {
			const globalStylesId = await window.wp.data
				.resolveSelect( 'core' )
				.__experimentalGetCurrentGlobalStylesId();
			const border = { color: '#ff0000', style: 'solid', width: '5px' };
			window.wp.data
				.dispatch( 'core' )
				.editEntityRecord( 'root', 'globalStyles', globalStylesId, {
					styles: {
						blocks: {
							'core/image': {
								variations: { rounded: { border } },
							},
						},
					},
				} );
		} );

		await expect( image ).toHaveCSS( 'border-top-width', '5px' );
	} );

	test( 'should keep its state when going to Styles from Styles @site-editor-v1-only', async ( {
		admin,
		page,
		pageUtils,
	} ) => {
		const styleBookToggle = page.getByRole( 'button', {
			name: 'Style Book',
		} );
		const blockExamples = page
			.frameLocator( '[name="style-book-canvas"]' )
			.getByRole( 'grid', { name: 'Examples of blocks' } );
		const goToStyles = async () => {
			await pageUtils.pressKeys( 'primary+k' );
			await page
				.getByRole( 'combobox', {
					name: 'Search commands and settings',
				} )
				.fill( 'Go to: Styles' );
			await page.getByRole( 'option', { name: 'Go to: Styles' } ).click();
		};

		// Going to Styles from elsewhere opens the Style Book.
		await admin.visitSiteEditor();
		await goToStyles();
		await expect( styleBookToggle ).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await expect( blockExamples ).toBeVisible();

		// Going to Styles again keeps the Style Book off once turned off.
		await styleBookToggle.click();
		await expect( blockExamples ).toBeHidden();
		await goToStyles();
		await expect( styleBookToggle ).toHaveAttribute(
			'aria-pressed',
			'false'
		);
		await expect( blockExamples ).toBeHidden();

		// And keeps it on once turned on again.
		await styleBookToggle.click();
		await expect( blockExamples ).toBeVisible();
		await goToStyles();
		await expect( styleBookToggle ).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await expect( blockExamples ).toBeVisible();
	} );
} );

test.describe( 'Style Book for classic themes', () => {
	test( 'Should show Style Book for a theme that supports it', async ( {
		page,
		admin,
		requestUtils,
	} ) => {
		// Make sure a classic theme is active.
		await requestUtils.activateTheme( 'twentytwentyone' );
		// Go to site editor.
		await admin.visitAdminPage( 'site-editor.php' );

		// Open the Style Book.
		await page.getByRole( 'button', { name: 'Styles' } ).click();

		// Block examples should be visible.
		const blockExamples = page
			.frameLocator( '[name="style-book-canvas"]' )
			.getByRole( 'grid', {
				name: 'Examples of blocks',
			} );
		await expect( blockExamples ).toBeVisible();
	} );
} );

class StyleBook {
	constructor( { page } ) {
		this.page = page;
	}

	async open() {
		await this.page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Styles' } )
			.click();
		await this.page.getByRole( 'button', { name: 'Style Book' } ).click();
	}
}
