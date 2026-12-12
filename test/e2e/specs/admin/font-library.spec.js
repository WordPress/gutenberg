const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'Font Library', () => {
	test.describe( 'When a user manages custom fonts via the UI', () => {
		test.beforeAll( async ( { requestUtils } ) => {
			await requestUtils.activateTheme( 'twentytwentyone' );
			/*
			 * Delete all installed fonts, font files, the fonts directory, and user font settings
			 * in global styles for the active theme before and after starting the tests.
			 */
			await requestUtils.activatePlugin(
				'gutenberg-test-delete-installed-fonts'
			);
		} );

		test.beforeEach( async ( { admin } ) => {
			await admin.visitAdminPage(
				'admin.php',
				'page=font-library-wp-admin'
			);
		} );

		test.afterAll( async ( { requestUtils } ) => {
			await requestUtils.deactivatePlugin(
				'gutenberg-test-delete-installed-fonts'
			);
		} );

		test( 'should allow user to add and remove multiple local font files', async ( {
			page,
			editor,
			admin,
		} ) => {
			await page.getByRole( 'tab', { name: 'Upload' } ).click();

			// Upload local fonts.
			const fileChooserPromise = page.waitForEvent( 'filechooser' );
			await page.getByRole( 'button', { name: 'Upload Font' } ).click();
			const fileChooser = await fileChooserPromise;
			// Provides coverage for https://github.com/WordPress/gutenberg/issues/59023.
			await fileChooser.setFiles( [
				'./assets/Exo2-Regular.woff',
				'./assets/Exo2-SemiBoldItalic.woff2',
			] );

			// Check fonts were installed.
			await expect(
				page
					.getByLabel( 'Upload' )
					.getByText( 'Fonts were installed successfully.' )
			).toBeVisible();
			await page.getByRole( 'tab', { name: 'Library' } ).click();
			// Provides coverage for https://github.com/WordPress/gutenberg/issues/60040.
			await page.getByRole( 'button', { name: 'Exo 2' } ).click();
			await expect( page.getByLabel( 'Exo 2 Normal' ) ).toBeVisible();
			await expect(
				page.getByLabel( 'Exo 2 Semi-bold Italic' )
			).toBeVisible();

			// Check CSS preset was created by creating a post and applying the font.
			await admin.createNewPost();
			await editor.insertBlock( { name: 'core/paragraph' } );
			await page.keyboard.type( 'Testing custom font' );

			// Open typography settings and apply the custom font.
			await page
				.getByRole( 'button', { name: 'Typography options' } )
				.click();
			await page
				.getByRole( 'menuitemcheckbox', { name: 'Font, show' } )
				.click();
			// `exact`, because the theme's font sizes put the font size picker
			// in a select, whose name a substring match also finds.
			await page
				.getByRole( 'combobox', { name: 'Font', exact: true } )
				.click();
			await page.getByRole( 'option', { name: 'Exo 2' } ).click();
			await expect(
				editor.canvas.locator( 'p:has-text("Testing custom font")' )
			).toHaveCSS( 'font-family', '"Exo 2"' );

			// Publish the post and verify font is applied on frontend.
			const postId = await editor.publishPost();
			await page.goto( `/?p=${ postId }` );

			// Verify the font is applied in the frontend.
			await expect(
				page.locator( 'p:has-text("Testing custom font")' )
			).toHaveCSS( 'font-family', '"Exo 2"' );

			// Verify the font is actually loaded by checking document.fonts.
			const isFontLoaded = await page.evaluate( async () => {
				try {
					// Attempt to load the font - this will throw or return empty array if not available.
					const fonts = await document.fonts.load( '16px "Exo 2"' );
					return fonts.length > 0;
				} catch {
					return false;
				}
			} );
			expect( isFontLoaded ).toBe( true );

			// Check fonts can be uninstalled.
			await admin.visitAdminPage(
				'admin.php',
				'page=font-library-wp-admin'
			);

			await page.getByRole( 'button', { name: 'Exo 2' } ).click();
			await page.getByRole( 'button', { name: 'Delete' } ).click();
			await expect(
				page.getByText(
					'Are you sure you want to delete "Exo 2" font and all its variants and assets?'
				)
			).toBeVisible();
			await page.getByRole( 'button', { name: 'Delete' } ).click();
			await expect(
				page
					.getByLabel( 'Library' )
					.getByText( 'Font family uninstalled successfully.' )
			).toBeVisible();
		} );
	} );

	test.describe( 'When the font list is longer than the window', () => {
		const FONT_COUNT = 22;
		let fontFamilyIds = [];

		test.beforeAll( async ( { requestUtils } ) => {
			fontFamilyIds = [];
			for ( let i = 1; i <= FONT_COUNT; i++ ) {
				const name = `Scroll Test Font ${ i }`;
				const family = await requestUtils.rest( {
					method: 'POST',
					path: '/wp/v2/font-families',
					params: {
						theme_json_version: 3,
						font_family_settings: JSON.stringify( {
							name,
							slug: `scroll-test-font-${ i }`,
							fontFamily: `"${ name }", sans-serif`,
						} ),
					},
				} );
				fontFamilyIds.push( family.id );
			}
		} );

		test.afterAll( async ( { requestUtils } ) => {
			for ( const id of fontFamilyIds ) {
				await requestUtils.rest( {
					method: 'DELETE',
					path: `/wp/v2/font-families/${ id }`,
					params: { force: true },
				} );
			}
		} );

		// Covers the font list needing several scrolls in the same direction when
		// both the list and the page can scroll.
		test( 'should scroll only the list, not the page, when the list reaches its end', async ( {
			page,
			admin,
		} ) => {
			// A short window, so the page can overflow as well as the list.
			await page.setViewportSize( { width: 1024, height: 450 } );
			await admin.visitAdminPage(
				'admin.php',
				'page=font-library-wp-admin'
			);

			const tabPanel = page.locator(
				'.font-library-page__tab-panel:visible'
			);
			await expect(
				tabPanel.getByRole( 'button', {
					name: /^Scroll Test Font 1 /,
				} )
			).toBeVisible();

			const listBox = await tabPanel.boundingBox();
			await page.mouse.move(
				listBox.x + listBox.width / 2,
				listBox.y + listBox.height / 2
			);

			// Scroll well past the end of the list.
			for ( let i = 0; i < 12; i++ ) {
				await page.mouse.wheel( 0, 500 );
			}

			await expect
				.poll( () =>
					tabPanel.evaluate(
						( el ) =>
							Math.ceil( el.scrollTop + el.clientHeight ) >=
							el.scrollHeight
					)
				)
				.toBe( true );

			// Scrolling at the end of the list must not scroll the page.
			expect( await page.evaluate( () => window.scrollY ) ).toBe( 0 );
		} );
	} );
} );
