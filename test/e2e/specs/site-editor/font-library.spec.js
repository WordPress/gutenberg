const fs = require( 'fs' );
const path = require( 'path' );
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'Font Library', () => {
	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test.describe( 'When a blank theme is active', () => {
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

		test( 'should display the "no font installed." message', async ( {
			page,
		} ) => {
			await page
				.getByRole( 'region', { name: 'Editor top bar' } )
				.getByRole( 'button', { name: 'Styles' } )
				.click();
			await page.getByRole( 'button', { name: 'Typography' } ).click();
			await page
				.getByRole( 'button', {
					name: 'Add fonts',
				} )
				.click();
			await page.getByRole( 'tab', { name: 'Library' } ).click();
			await expect(
				page.getByLabel( 'library' ).getByText( 'No fonts installed.' )
			).toBeVisible();
		} );

		test( 'should display the "Manage fonts" icon', async ( { page } ) => {
			await page
				.getByRole( 'region', { name: 'Editor top bar' } )
				.getByRole( 'button', { name: 'Styles' } )
				.click();
			await page.getByRole( 'button', { name: 'Typography' } ).click();
			const manageFontsIcon = page.getByRole( 'button', {
				name: 'Manage fonts',
			} );
			await expect( manageFontsIcon ).toBeVisible();
		} );
	} );

	test.describe( 'When a theme with bundled fonts is active', () => {
		test.beforeAll( async ( { requestUtils } ) => {
			await requestUtils.activateTheme( 'twentytwentythree' );
		} );

		test.beforeEach( async ( { admin } ) => {
			await admin.visitSiteEditor( {
				postId: 'twentytwentythree//index',
				postType: 'wp_template',
				canvas: 'edit',
			} );
		} );

		test( 'should display the "Manage fonts" icon', async ( { page } ) => {
			await page
				.getByRole( 'region', { name: 'Editor top bar' } )
				.getByRole( 'button', { name: 'Styles' } )
				.click();
			await page.getByRole( 'button', { name: 'Typography' } ).click();
			const manageFontsIcon = page.getByRole( 'button', {
				name: 'Manage fonts',
			} );
			await expect( manageFontsIcon ).toBeVisible();
		} );

		test( 'should open the "Manage fonts" modal when clicking the "Manage fonts" icon', async ( {
			page,
		} ) => {
			await page
				.getByRole( 'region', { name: 'Editor top bar' } )
				.getByRole( 'button', { name: 'Styles' } )
				.click();
			await page.getByRole( 'button', { name: 'Typography' } ).click();
			await page
				.getByRole( 'button', {
					name: 'Manage fonts',
				} )
				.click();
			await expect( page.getByRole( 'dialog' ) ).toBeVisible();
			await expect(
				page.getByRole( 'heading', { name: 'Fonts', exact: true } )
			).toBeVisible();
		} );

		for ( const width of [ 1280, 390, 320 ] ) {
			for ( const direction of [ 'ltr', 'rtl' ] ) {
				test( `keeps Category and Search fields stable when switching categories at ${ width }px in ${ direction } @webkit`, async ( {
					admin,
					page,
				} ) => {
					const categories = [
						{ slug: 'serif', name: 'Serif' },
						{
							slug: 'sans-serif',
							name: 'Serifenlose Schriftarten mit einer langen Bezeichnung',
						},
						{
							slug: 'display',
							name: 'خطوط العرض ذات الاسم الطويل جدًا',
						},
						{
							slug: 'finnish',
							name: 'Käsinkirjoitusta jäljittelevät kirjasintyypit',
						},
						{
							slug: 'french',
							name: 'Polices d’écriture manuscrite et calligraphique',
						},
						{
							slug: 'expanded',
							name: '[!! Handwritten and calligraphic font family categories !!]',
						},
						{ slug: 'wide-glyphs', name: 'Ｗ'.repeat( 32 ) },
						{
							slug: 'cjk',
							name: '手書き　および　カリグラフィーの書体',
						},
						{
							slug: 'whitespace',
							name: 'WWWWWWWWWWWW\nWWWWWWWWWWWW\tWWWWWWWWWWWW',
							visibleName:
								'WWWWWWWWWWWW WWWWWWWWWWWW WWWWWWWWWWWW',
						},
						{
							slug: 'non-breaking-spaces',
							name: 'Polices\u00a0d’écriture\u202fmanuscrite',
						},
					];
					const collection = {
						slug: 'google-fonts',
						name: 'Google Fonts',
						description: '',
						categories,
						font_families: [],
					};
					await page.route(
						'**/wp/v2/font-collections**',
						( route ) =>
							route.fulfill( {
								json: new URL(
									route.request().url()
								).pathname.endsWith( '/google-fonts' )
									? collection
									: [ collection ],
							} )
					);

					await page.evaluate( () => {
						window.localStorage.setItem(
							'wp-font-library-google-fonts-permission',
							'true'
						);
					} );

					const dialog = page.getByRole( 'dialog', {
						name: 'Fonts',
					} );
					const category = dialog.getByRole( 'combobox', {
						name: 'Category',
					} );
					const search = dialog.getByRole( 'searchbox', {
						name: 'Search',
					} );
					await page.setViewportSize( { width, height: 900 } );
					await admin.visitSiteEditor();
					const stylesUrl = new URL( page.url() );
					stylesUrl.searchParams.set( 'p', '/styles' );
					await page.goto( stylesUrl.href );
					await page
						.getByRole( 'button', { name: 'Typography' } )
						.click();
					await page
						.getByRole( 'button', { name: 'Manage fonts' } )
						.click();
					await page
						.getByRole( 'tab', { name: 'Install Fonts' } )
						.click();
					await expect( search ).toBeVisible();

					await page.evaluate( ( dir ) => {
						document.documentElement.dir = dir;
					}, direction );

					// Only desktop cases have fixed sizes; narrow cases check their bounds below.
					/* eslint-disable playwright/no-conditional-expect */
					if ( width === 1280 ) {
						expect(
							await dialog
								.locator( '.font-library__search' )
								.evaluate(
									( element ) =>
										element.getBoundingClientRect().width
								)
						).toBe( 240 );
						expect(
							( await category.locator( '..' ).boundingBox() )
								.width
						).toBe( 192 );
						expect(
							await category.evaluate( ( button ) => {
								const value = button.firstElementChild;
								return value.scrollWidth > value.clientWidth;
							} )
						).toBe( false );
					}
					/* eslint-enable playwright/no-conditional-expect */

					await expect( category ).toBeVisible();
					await expect( search ).toBeVisible();
					const categoryBounds = await category.boundingBox();
					expect( categoryBounds.width ).toBeLessThanOrEqual( 192 );
					const searchBounds = await search.boundingBox();
					for ( const bounds of [ categoryBounds, searchBounds ] ) {
						expect( bounds.x ).toBeGreaterThanOrEqual( 0 );
						expect( bounds.x + bounds.width ).toBeLessThanOrEqual(
							width
						);
					}

					for ( const { name, visibleName = name } of [
						...categories,
						{ name: 'All' },
					] ) {
						await category.focus();
						await page.keyboard.press( 'Space' );
						await page
							.getByRole( 'option', {
								name: visibleName,
								exact: true,
							} )
							.click();
						await expect( category ).toHaveText( visibleName );
						expect( await category.boundingBox() ).toEqual(
							categoryBounds
						);
						expect( await search.boundingBox() ).toEqual(
							searchBounds
						);
					}
				} );
			}
		}

		test( 'should show font variant panel when clicking on a font family', async ( {
			page,
		} ) => {
			await page
				.getByRole( 'region', { name: 'Editor top bar' } )
				.getByRole( 'button', { name: 'Styles' } )
				.click();
			await page.getByRole( 'button', { name: 'Typography' } ).click();
			await page
				.getByRole( 'button', {
					name: 'Manage fonts',
				} )
				.click();
			await page.getByRole( 'button', { name: 'System Font' } ).click();
			await expect(
				page.getByRole( 'heading', { name: 'System Font' } )
			).toBeVisible();
			await expect(
				page.getByRole( 'checkbox', { name: 'System Font Normal' } )
			).toBeVisible();
		} );
	} );

	test.describe( 'When switching Theme Style variations', () => {
		test.beforeAll( async ( { requestUtils } ) => {
			await requestUtils.activateTheme( 'twentytwentyfour' );
		} );

		test.beforeEach( async ( { admin } ) => {
			await admin.visitSiteEditor( {
				postId: 'twentytwentyfour//home',
				postType: 'wp_template',
				canvas: 'edit',
			} );
		} );

		test( 'clicking on a font in the global styles sidebar should activate the font in the overlay when switching Theme Style variation', async ( {
			page,
		} ) => {
			await page
				.getByRole( 'region', { name: 'Editor top bar' } )
				.getByRole( 'button', { name: 'Styles' } )
				.click();

			// Click "Browse styles"
			await page.getByRole( 'button', { name: 'Browse styles' } ).click();

			// Activate "Ember" Theme Variation.
			await page.getByRole( 'button', { name: 'Ember' } ).click();

			// Click "Back" button
			await page
				.getByRole( 'region', { name: 'Editor settings' } )
				.getByRole( 'button', { name: 'Back', exact: true } )
				.click();

			await page.getByRole( 'button', { name: 'Typography' } ).click();

			// Click "Jost 2 variants" button
			await page
				.getByRole( 'button', { name: 'Jost 2 variants' } )
				.click();

			await expect( page.getByRole( 'dialog' ) ).toBeVisible();
			await expect(
				page.getByRole( 'heading', { name: 'Fonts' } )
			).toBeVisible();

			// Check correct font is displayed in Font Library
			await expect(
				page.getByRole( 'heading', { name: 'Jost' } )
			).toBeVisible();

			// Close the Font Library dialog
			await page.getByRole( 'button', { name: 'Close' } ).click();

			// Click "Back"
			await page
				.getByRole( 'region', { name: 'Editor settings' } )
				.getByRole( 'button', { name: 'Back', exact: true } )
				.click();

			// Click "Browse styles"
			await page.getByRole( 'button', { name: 'Browse styles' } ).click();

			// Activate "Maelstrom" Theme Variation.
			await page.getByRole( 'button', { name: 'Maelstrom' } ).click();

			// Click "Back" button
			await page
				.getByRole( 'region', { name: 'Editor settings' } )
				.getByRole( 'button', { name: 'Back', exact: true } )
				.click();

			await page.getByRole( 'button', { name: 'Typography' } ).click();

			// Click Cardo font-family.
			await page
				.getByRole( 'button', { name: 'Cardo 3 variants' } )
				.click();

			await expect( page.getByRole( 'dialog' ) ).toBeVisible();
			await expect(
				page.getByRole( 'heading', { name: 'Fonts' } )
			).toBeVisible();

			// Check correct font is displayed in Font Library
			await expect(
				page.getByRole( 'heading', { name: 'Cardo' } )
			).toBeVisible();
		} );
	} );

	test.describe( 'When a font is deleted while another theme is active', () => {
		const FONT_SLUG = 'e2e-deleted-font';
		const FONT_NAME = 'E2E Deleted Font';

		async function deleteTestFontFamilies( requestUtils ) {
			const fontFamilies = await requestUtils.rest( {
				path: '/wp/v2/font-families',
				params: { per_page: 100 },
			} );
			for ( const fontFamily of fontFamilies ) {
				if ( fontFamily.font_family_settings.slug === FONT_SLUG ) {
					await requestUtils.rest( {
						method: 'DELETE',
						path: `/wp/v2/font-families/${ fontFamily.id }`,
						params: { force: true },
					} );
				}
			}
		}

		test.beforeAll( async ( { requestUtils } ) => {
			await deleteTestFontFamilies( requestUtils );
			await requestUtils.activateTheme( 'twentytwentyfour' );
			await requestUtils.resetThemeGlobalStyles();
		} );

		test.afterAll( async ( { requestUtils } ) => {
			await deleteTestFontFamilies( requestUtils );
			await requestUtils.activateTheme( 'twentytwentyfour' );
			await requestUtils.resetThemeGlobalStyles();
			await requestUtils.activateTheme( 'twentytwentyone' );
		} );

		test( 'removes the font from the styles of the theme that used it', async ( {
			admin,
			page,
			requestUtils,
		} ) => {
			// Install a font, as the Font Library does.
			const fontFamily = await requestUtils.rest( {
				method: 'POST',
				path: '/wp/v2/font-families',
				params: {
					font_family_settings: JSON.stringify( {
						name: FONT_NAME,
						slug: FONT_SLUG,
						fontFamily: `"${ FONT_NAME }", serif`,
					} ),
				},
			} );
			const fontFace = await requestUtils.rest( {
				method: 'POST',
				path: `/wp/v2/font-families/${ fontFamily.id }/font-faces`,
				multipart: {
					font_face_settings: JSON.stringify( {
						fontFamily: `"${ FONT_NAME }"`,
						fontWeight: '400',
						fontStyle: 'normal',
						src: 'files0',
					} ),
					files0: {
						name: `${ FONT_SLUG }.woff2`,
						mimeType: 'font/woff2',
						buffer: fs.readFileSync(
							path.join(
								__dirname,
								'../../assets/Exo2-SemiBoldItalic.woff2'
							)
						),
					},
				},
			} );

			// Use it in Twenty Twenty-Four's styles.
			const globalStylesId =
				await requestUtils.getCurrentThemeGlobalStylesPostId();
			await requestUtils.rest( {
				method: 'POST',
				path: `/wp/v2/global-styles/${ globalStylesId }`,
				data: {
					settings: {
						typography: {
							fontFamilies: {
								custom: [
									{
										name: FONT_NAME,
										slug: FONT_SLUG,
										fontFamily: `"${ FONT_NAME }", serif`,
										fontFace: [
											{
												fontFamily: `"${ FONT_NAME }"`,
												fontWeight: '400',
												fontStyle: 'normal',
												src: fontFace.font_face_settings
													.src,
											},
										],
									},
								],
							},
						},
					},
					styles: {
						typography: {
							fontFamily: `var(--wp--preset--font-family--${ FONT_SLUG })`,
						},
					},
				},
			} );

			// Delete the font while another theme is active.
			await requestUtils.activateTheme( 'twentytwentyfive' );
			await requestUtils.rest( {
				method: 'DELETE',
				path: `/wp/v2/font-families/${ fontFamily.id }`,
				params: { force: true },
			} );

			// Twenty Twenty-Four no longer lists or uses the deleted font.
			await requestUtils.activateTheme( 'twentytwentyfour' );
			const globalStyles = await requestUtils.rest( {
				path: `/wp/v2/global-styles/${ globalStylesId }`,
				params: { context: 'edit' },
			} );
			expect(
				globalStyles.settings.typography.fontFamilies.custom
			).toEqual( [] );
			expect( globalStyles.styles.typography ).toBeUndefined();

			await admin.visitSiteEditor( { canvas: 'edit' } );
			await page
				.getByRole( 'region', { name: 'Editor top bar' } )
				.getByRole( 'button', { name: 'Styles' } )
				.click();
			const stylesSidebar = page.getByRole( 'region', {
				name: 'Editor settings',
			} );
			await stylesSidebar
				.getByRole( 'button', { name: 'Typography' } )
				.click();
			await expect(
				stylesSidebar.getByRole( 'button', { name: /Inter/ } )
			).toBeVisible();
			await expect(
				stylesSidebar.getByRole( 'button', {
					name: /E2E Deleted Font/,
				} )
			).toBeHidden();
		} );
	} );
} );
