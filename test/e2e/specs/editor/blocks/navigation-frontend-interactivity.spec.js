const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'Navigation block - Frontend interactivity', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
		await requestUtils.deleteAllTemplates( 'wp_template_part' );
		await requestUtils.deleteAllPages();
		await requestUtils.deleteAllMenus();
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllTemplates( 'wp_template_part' );
		await requestUtils.deleteAllPosts();
		await requestUtils.deleteAllPages();
		await requestUtils.deleteAllMenus();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test.describe( 'Overlay menu', () => {
		test.beforeEach( async ( { admin, editor, requestUtils } ) => {
			await admin.visitSiteEditor( {
				postId: 'emptytheme//header',
				postType: 'wp_template_part',
				canvas: 'edit',
			} );
			await requestUtils.createNavigationMenu( {
				title: 'Hidden menu',
				content: `
					<!-- wp:navigation-link {"label":"Item 1","type":"custom","url":"http://www.wordpress.org/"} /-->
					<!-- wp:navigation-link {"label":"Item 2","type":"custom","url":"http://www.wordpress.org/"} /-->
					`,
			} );
			await editor.insertBlock( {
				name: 'core/navigation',
				attributes: { overlayMenu: 'always' },
			} );
			await editor.saveSiteEditorEntities( {
				isOnlyCurrentEntityDirty: true,
			} );
		} );

		test( 'Overlay menu interactions', async ( { page, pageUtils } ) => {
			await page.goto( '/' );
			const overlayMenuFirstElement = page.getByRole( 'link', {
				name: 'Item 1',
			} );
			const openMenuButton = page.getByRole( 'button', {
				name: 'Open menu',
			} );

			const closeMenuButton = page.getByRole( 'button', {
				name: 'Close menu',
			} );

			// Test: overlay menu opens on click on open menu button
			await expect( overlayMenuFirstElement ).toBeHidden();
			await openMenuButton.click();
			await expect( overlayMenuFirstElement ).toBeVisible();

			// Test: overlay menu focuses on first element after opening
			await expect( overlayMenuFirstElement ).toBeFocused();

			// Test: overlay menu traps focus
			await pageUtils.pressKeys( 'Tab', { times: 2, delay: 50 } );
			await expect( closeMenuButton ).toBeFocused();
			await pageUtils.pressKeys( 'Shift+Tab', { times: 2, delay: 50 } );
			await expect( overlayMenuFirstElement ).toBeFocused();

			// Test: overlay menu closes on click on close menu button
			await closeMenuButton.click();
			await expect( overlayMenuFirstElement ).toBeHidden();

			// Test: overlay menu closes on ESC key
			await openMenuButton.click();
			await expect( overlayMenuFirstElement ).toBeVisible();
			await pageUtils.pressKeys( 'Escape' );
			await expect( overlayMenuFirstElement ).toBeHidden();
			await expect( openMenuButton ).toBeFocused();
		} );

		test.describe( 'Fade out', () => {
			// Slow the animation down, so the fade can be observed.
			const slowFadeStyles = `
				.wp-block-navigation__responsive-container.is-menu-open,
				.wp-block-navigation__responsive-container.is-menu-open.is-menu-closing {
					animation-duration: 1s !important;
				}
			`;

			test.beforeEach( async ( { page } ) => {
				await page.emulateMedia( { reducedMotion: 'no-preference' } );
			} );

			test( 'keeps the overlay displayed until it has faded out', async ( {
				page,
			} ) => {
				await page.goto( '/' );
				await page.addStyleTag( { content: slowFadeStyles } );
				const overlay = page.locator(
					'.wp-block-navigation__responsive-container.is-menu-open'
				);
				const root = page.locator( 'html' );

				await page.getByRole( 'button', { name: 'Open menu' } ).click();
				await expect( overlay ).toBeVisible();

				await page
					.getByRole( 'button', { name: 'Close menu' } )
					.click();

				// The overlay is still displayed, and the page still can't scroll.
				await expect( overlay ).toHaveClass( /is-menu-closing/ );
				await expect( overlay ).toBeVisible();
				await expect( root ).toHaveClass( /has-modal-open/ );

				// Once the fade is over, the overlay is removed.
				await expect( overlay ).toBeHidden();
				await expect( root ).not.toHaveClass( /has-modal-open/ );
			} );

			test( 'cancels the fade when the menu is reopened', async ( {
				page,
			} ) => {
				await page.goto( '/' );
				await page.addStyleTag( { content: slowFadeStyles } );
				const overlay = page.locator(
					'.wp-block-navigation__responsive-container.is-menu-open'
				);
				const root = page.locator( 'html' );
				const openMenuButton = page.getByRole( 'button', {
					name: 'Open menu',
				} );

				await openMenuButton.click();
				await expect( overlay ).toBeVisible();
				await page
					.getByRole( 'button', { name: 'Close menu' } )
					.click();
				await expect( overlay ).toHaveClass( /is-menu-closing/ );

				// Reopen while the overlay is still fading out.
				await openMenuButton.click();
				await expect( overlay ).not.toHaveClass( /is-menu-closing/ );

				// The overlay is still open after the fade would have ended.
				await page.evaluate(
					() =>
						new Promise( ( resolve ) =>
							setTimeout( resolve, 1300 )
						)
				);
				await expect( overlay ).toBeVisible();
				await expect( root ).toHaveClass( /has-modal-open/ );
				await expect(
					page.getByRole( 'link', { name: 'Item 1' } )
				).toBeVisible();
			} );

			test( 'closes right away when the overlay has no animation', async ( {
				page,
			} ) => {
				await page.goto( '/' );
				await page.addStyleTag( {
					content:
						'.wp-block-navigation__responsive-container.is-menu-open { animation: none !important; }',
				} );
				const overlay = page.locator(
					'.wp-block-navigation__responsive-container.is-menu-open'
				);

				await page.getByRole( 'button', { name: 'Open menu' } ).click();
				await expect( overlay ).toBeVisible();
				await page
					.getByRole( 'button', { name: 'Close menu' } )
					.click();

				// There is no fade to wait for.
				await expect( page.locator( '.is-menu-closing' ) ).toHaveCount(
					0
				);
				await expect( overlay ).toBeHidden();
				await expect( page.locator( 'html' ) ).not.toHaveClass(
					/has-modal-open/
				);
			} );
		} );

		/**
		 * These are already tested within the Overlay Interactions test above, but Safari is flakey on the Tab
		 * keypresses (passes 50 - 70% of the time). Tab keypresses are testing fine manually in Safari, but not
		 * in the test. Once we figure out why the Tab keypresses are flakey in the test, we can
		 * remove this test and only rely on the Overlay Interactions test above and add a (`@firefox`, `@webkit`)
		 * directive to the describe() statement. https://github.com/WordPress/gutenberg/pull/55198
		 */
		test( 'Overlay menu interactions in Safari (@webkit)', async ( {
			page,
			pageUtils,
		} ) => {
			await page.goto( '/' );
			const overlayMenuFirstElement = page.getByRole( 'link', {
				name: 'Item 1',
			} );
			const openMenuButton = page.getByRole( 'button', {
				name: 'Open menu',
			} );

			const closeMenuButton = page.getByRole( 'button', {
				name: 'Close menu',
			} );

			// Test: overlay menu opens on click on open menu button
			await expect( overlayMenuFirstElement ).toBeHidden();
			await openMenuButton.click();
			await expect( overlayMenuFirstElement ).toBeVisible();

			// Test: overlay menu focuses on first element after opening
			await expect( overlayMenuFirstElement ).toBeFocused();

			// Test: overlay menu traps focus
			await pageUtils.pressKeys( 'Tab', { times: 2, delay: 50 } );
			await expect( closeMenuButton ).toBeFocused();
			await pageUtils.pressKeys( 'Shift+Tab', { times: 2, delay: 50 } );
			await expect( overlayMenuFirstElement ).toBeFocused();

			// Test: overlay menu closes on click on close menu button
			await closeMenuButton.click();
			await expect( overlayMenuFirstElement ).toBeHidden();

			// Test: overlay menu closes on ESC key
			await openMenuButton.click();
			await expect( overlayMenuFirstElement ).toBeVisible();
			await pageUtils.pressKeys( 'Escape' );
			await expect( overlayMenuFirstElement ).toBeHidden();
			await expect( openMenuButton ).toBeFocused();
		} );
	} );

	test.describe( 'Submenus inside an overlay', () => {
		const submenuMenuContent = `
			<!-- wp:navigation-submenu {"label":"Submenu","type":"internal","url":"#heading","kind":"custom"} -->
				<!-- wp:navigation-link {"label":"Submenu Link","type":"custom","url":"http://www.wordpress.org/"} /-->
			<!-- /wp:navigation-submenu -->
			`;

		test( 'submenus in a custom overlay set to open on click, do not display until clicked', async ( {
			page,
			requestUtils,
		} ) => {
			// The menu shown in the overlay. The header navigation uses a
			// separate menu so that the overlay's submenu is the only one in
			// the page.
			const overlayMenu = await requestUtils.createNavigationMenu( {
				title: 'Overlay menu',
				content: submenuMenuContent,
			} );
			const headerMenu = await requestUtils.createNavigationMenu( {
				title: 'Header menu',
				content: `
					<!-- wp:navigation-link {"label":"Header Item","type":"custom","url":"http://www.wordpress.org/"} /-->
					`,
			} );

			await requestUtils.createTemplate( 'wp_template_part', {
				slug: 'navigation-overlay',
				title: 'Navigation Overlay',
				area: 'navigation-overlay',
				content: `
					<!-- wp:navigation-overlay-close /-->
					<!-- wp:navigation {"ref":${ overlayMenu.id },"submenuVisibility":"click","showSubmenuIcon":false,"layout":{"type":"flex","orientation":"vertical"}} /-->
					`,
			} );
			await requestUtils.createTemplate( 'wp_template_part', {
				slug: 'header',
				title: 'Header',
				content: `<!-- wp:navigation {"ref":${ headerMenu.id },"overlayMenu":"always","overlay":"navigation-overlay"} /-->`,
			} );

			await page.goto( '/' );

			const openMenuButton = page.getByRole( 'button', {
				name: 'Open menu',
			} );
			const submenuButton = page.getByRole( 'button', {
				name: 'Submenu submenu',
			} );
			const submenuLink = page.getByRole( 'link', {
				name: 'Submenu Link',
			} );

			await openMenuButton.click();

			// A custom overlay does not display its submenus, so opening the
			// overlay must leave the submenu closed.
			await expect( submenuButton ).toHaveAttribute(
				'aria-expanded',
				'false'
			);
			await expect( submenuLink ).toBeHidden();

			// The submenu opens and closes on click, as configured.
			await submenuButton.click();
			await expect( submenuButton ).toHaveAttribute(
				'aria-expanded',
				'true'
			);
			await expect( submenuLink ).toBeVisible();

			await submenuButton.click();
			await expect( submenuButton ).toHaveAttribute(
				'aria-expanded',
				'false'
			);
			await expect( submenuLink ).toBeHidden();
		} );

		test( 'submenus report themselves as expanded with the default overlay', async ( {
			page,
			requestUtils,
		} ) => {
			const menu = await requestUtils.createNavigationMenu( {
				title: 'Overlay menu',
				content: submenuMenuContent,
			} );

			// The same submenu setting as the test above, so that the overlay
			// is the only difference between the two. The arrow toggle is not
			// used here because the default overlay hides it with
			// `display: none`, which takes it out of the accessibility tree.
			await requestUtils.createTemplate( 'wp_template_part', {
				slug: 'header',
				title: 'Header',
				content: `<!-- wp:navigation {"ref":${ menu.id },"overlayMenu":"always","submenuVisibility":"click"} /-->`,
			} );

			await page.goto( '/' );

			const submenuButton = page.getByRole( 'button', {
				name: 'Submenu submenu',
			} );
			const submenuLink = page.getByRole( 'link', {
				name: 'Submenu Link',
			} );

			await page.getByRole( 'button', { name: 'Open menu' } ).click();

			// The default overlay expands every submenu it contains, so the
			// toggle has to report that without waiting for an interaction.
			await expect( submenuLink ).toBeVisible();
			await expect( submenuButton ).toHaveAttribute(
				'aria-expanded',
				'true'
			);
		} );

		test.describe( 'Focus trap', () => {
			// The submenu sits between two links, so focus can move past it in
			// both directions.
			const menuContent = `
				<!-- wp:navigation-link {"label":"First Item","type":"custom","url":"http://www.wordpress.org/"} /-->
				<!-- wp:navigation-submenu {"label":"Submenu","type":"internal","url":"#heading","kind":"custom"} -->
					<!-- wp:navigation-link {"label":"Submenu Link","type":"custom","url":"http://www.wordpress.org/"} /-->
				<!-- /wp:navigation-submenu -->
				<!-- wp:navigation-link {"label":"Last Item","type":"custom","url":"http://www.wordpress.org/"} /-->
				`;

			/**
			 * Waits until the Interactivity API has run the `data-wp-watch`
			 * callbacks for the last change, such as `callbacks.initMenu` when a
			 * submenu opens. It runs them after the next frame, with the same
			 * scheduling as below (`afterNextFrame` in `@wordpress/interactivity`).
			 * A person cannot press the next key sooner than that, but Playwright
			 * can.
			 *
			 * @param {import('@playwright/test').Page} page The page.
			 */
			const waitForWatchCallbacks = ( page ) =>
				page.evaluate(
					() =>
						new Promise( ( resolve ) => {
							const done = () => {
								window.clearTimeout( timeout );
								window.cancelAnimationFrame( frame );
								window.setTimeout( resolve );
							};
							const timeout = window.setTimeout( done, 100 );
							const frame = window.requestAnimationFrame( done );
						} )
				);

			test.describe( 'Custom overlay', () => {
				test.beforeEach( async ( { requestUtils } ) => {
					const overlayMenu = await requestUtils.createNavigationMenu(
						{
							title: 'Overlay menu',
							content: menuContent,
						}
					);
					const headerMenu = await requestUtils.createNavigationMenu(
						{
							title: 'Header menu',
							content: `
							<!-- wp:navigation-link {"label":"Header Item","type":"custom","url":"http://www.wordpress.org/"} /-->
							`,
						}
					);

					await requestUtils.createTemplate( 'wp_template_part', {
						slug: 'navigation-overlay',
						title: 'Navigation Overlay',
						area: 'navigation-overlay',
						content: `
							<!-- wp:navigation-overlay-close /-->
							<!-- wp:navigation {"ref":${ overlayMenu.id },"submenuVisibility":"click","showSubmenuIcon":false,"layout":{"type":"flex","orientation":"vertical"}} /-->
							`,
					} );
					await requestUtils.createTemplate( 'wp_template_part', {
						slug: 'header',
						title: 'Header',
						content: `<!-- wp:navigation {"ref":${ headerMenu.id },"overlayMenu":"always","overlay":"navigation-overlay"} /-->`,
					} );
				} );

				test( 'keeps focus inside a custom overlay after a submenu opens and closes', async ( {
					page,
					pageUtils,
				} ) => {
					await page.goto( '/' );

					const closeButton = page.getByRole( 'button', {
						name: 'Close',
						exact: true,
					} );
					const firstItem = page.getByRole( 'link', {
						name: 'First Item',
					} );
					const submenuButton = page.getByRole( 'button', {
						name: 'Submenu submenu',
					} );
					const lastItem = page.getByRole( 'link', {
						name: 'Last Item',
					} );

					await page
						.getByRole( 'button', { name: 'Open menu' } )
						.click();
					await expect( closeButton ).toBeFocused();

					// Open and close the submenu with the keyboard.
					await submenuButton.focus();
					await pageUtils.pressKeys( 'Enter' );
					await expect( submenuButton ).toHaveAttribute(
						'aria-expanded',
						'true'
					);
					await waitForWatchCallbacks( page );
					await pageUtils.pressKeys( 'Enter' );
					await expect( submenuButton ).toHaveAttribute(
						'aria-expanded',
						'false'
					);

					// Shift+Tab moves back to the previous item.
					await pageUtils.pressKeys( 'Shift+Tab' );
					await expect( firstItem ).toBeFocused();

					// Tab past the last item wraps to the start of the overlay.
					await pageUtils.pressKeys( 'Tab' );
					await expect( submenuButton ).toBeFocused();
					await pageUtils.pressKeys( 'Tab' );
					await expect( lastItem ).toBeFocused();
					await pageUtils.pressKeys( 'Tab' );
					await expect( closeButton ).toBeFocused();
				} );

				test( 'lets focus leave an open submenu, as outside an overlay', async ( {
					page,
					pageUtils,
				} ) => {
					await page.goto( '/' );

					const submenuButton = page.getByRole( 'button', {
						name: 'Submenu submenu',
					} );

					await page
						.getByRole( 'button', { name: 'Open menu' } )
						.click();
					await expect(
						page.getByRole( 'button', {
							name: 'Close',
							exact: true,
						} )
					).toBeFocused();

					await submenuButton.focus();
					await pageUtils.pressKeys( 'Enter' );
					await expect( submenuButton ).toHaveAttribute(
						'aria-expanded',
						'true'
					);
					await waitForWatchCallbacks( page );

					// As outside an overlay, an open submenu does not trap focus:
					// Tab moves on to the next item and closes the submenu.
					await pageUtils.pressKeys( 'Tab' );
					await expect(
						page.getByRole( 'link', { name: 'Submenu Link' } )
					).toBeFocused();
					await pageUtils.pressKeys( 'Tab' );
					await expect(
						page.getByRole( 'link', { name: 'Last Item' } )
					).toBeFocused();
					await expect( submenuButton ).toHaveAttribute(
						'aria-expanded',
						'false'
					);
				} );
			} );

			test( 'keeps focus inside the default overlay after hovering over a submenu', async ( {
				page,
				pageUtils,
				requestUtils,
			} ) => {
				const menu = await requestUtils.createNavigationMenu( {
					title: 'Overlay menu',
					content: menuContent,
				} );
				await requestUtils.createTemplate( 'wp_template_part', {
					slug: 'header',
					title: 'Header',
					content: `<!-- wp:navigation {"ref":${ menu.id },"overlayMenu":"always"} /-->`,
				} );

				await page.goto( '/' );

				const closeButton = page.getByRole( 'button', {
					name: 'Close menu',
				} );
				const firstItem = page.getByRole( 'link', {
					name: 'First Item',
				} );
				const lastItem = page.getByRole( 'link', {
					name: 'Last Item',
				} );

				await page.getByRole( 'button', { name: 'Open menu' } ).click();
				await expect( firstItem ).toBeFocused();

				// Open a submenu by hovering over it, then move away. The default
				// overlay already displays its submenus, so nothing visible
				// changes: wait for the submenu's watch callbacks instead.
				await page
					.getByRole( 'link', { name: 'Submenu', exact: true } )
					.hover();
				await waitForWatchCallbacks( page );
				await firstItem.hover();

				// Tab past the last item wraps to the start of the overlay.
				await lastItem.focus();
				await pageUtils.pressKeys( 'Tab' );
				await expect( closeButton ).toBeFocused();
			} );
		} );
	} );

	test.describe( 'Submenu mouse and keyboard interactions', () => {
		test.beforeEach( async ( { admin, editor, requestUtils } ) => {
			await admin.visitSiteEditor( {
				postId: 'emptytheme//header',
				postType: 'wp_template_part',
				canvas: 'edit',
			} );
			await requestUtils.createNavigationMenu( {
				title: 'Hidden menu',
				content: `
					<!-- wp:navigation-link {"label":"Link 1","type":"custom","url":"http://www.wordpress.org/"} /-->
					<!-- wp:navigation-submenu {"label":"Simple Submenu","type":"internal","url":"#heading","kind":"custom"} -->
						<!-- wp:navigation-link {"label":"Simple Submenu Link 1","type":"custom","url":"http://www.wordpress.org/"} /-->
					<!-- /wp:navigation-submenu -->
					<!-- wp:navigation-submenu {"label":"Complex Submenu","type":"internal","url":"#heading","kind":"custom"} -->
						<!-- wp:navigation-link {"label":"Complex Submenu Link 1","type":"custom","url":"http://www.wordpress.org/"} /-->
						<!-- wp:navigation-submenu {"label":"Nested Submenu","type":"internal","url":"#heading","kind":"custom"} -->
							<!-- wp:navigation-link {"label":"Nested Submenu Link 1","type":"custom","url":"http://www.wordpress.org/"} /-->
						<!-- /wp:navigation-submenu -->
						<!-- wp:navigation-link {"label":"Complex Submenu Link 2","type":"custom","url":"http://www.wordpress.org/"} /-->
					<!-- /wp:navigation-submenu -->
					<!-- wp:navigation-link {"label":"Link 2","type":"custom","url":"http://www.wordpress.org/"} /-->
					`,
			} );
			await editor.insertBlock( {
				name: 'core/navigation',
				attributes: { overlayMenu: 'off', submenuVisibility: 'click' },
			} );
			await editor.saveSiteEditorEntities( {
				isOnlyCurrentEntityDirty: true,
			} );
		} );

		test( 'Submenu interactions', async ( { page, pageUtils } ) => {
			await page.goto( '/' );
			const simpleSubmenuButton = page.getByRole( 'button', {
				name: 'Simple Submenu',
			} );
			const innerElement = page.getByRole( 'link', {
				name: 'Simple Submenu Link 1',
			} );
			const complexSubmenuButton = page.getByRole( 'button', {
				name: 'Complex Submenu',
			} );
			const nestedSubmenuButton = page.getByRole( 'button', {
				name: 'Nested Submenu',
			} );
			const firstLevelElement = page.getByRole( 'link', {
				name: 'Complex Submenu Link 1',
			} );
			const secondLevelElement = page.getByRole( 'link', {
				name: 'Nested Submenu Link 1',
			} );
			const lastFirstLevelElement = page.getByRole( 'link', {
				name: 'Complex Submenu Link 2',
			} );

			// Test: submenu opens on click
			await expect( innerElement ).toBeHidden();
			await simpleSubmenuButton.click();
			await expect( simpleSubmenuButton ).toBeFocused();
			await expect( innerElement ).toBeVisible();

			// Test: submenu closes on click outside submenu
			await page.locator( 'body' ).click();
			await expect( innerElement ).toBeHidden();

			// Test: nested submenu opens on click
			await complexSubmenuButton.click();
			await expect( complexSubmenuButton ).toBeFocused();
			await expect( firstLevelElement ).toBeVisible();
			await expect( secondLevelElement ).toBeHidden();

			await nestedSubmenuButton.click();
			await expect( nestedSubmenuButton ).toBeFocused();
			await expect( firstLevelElement ).toBeVisible();
			await expect( secondLevelElement ).toBeVisible();

			// Test: nested submenus close on click outside submenu
			await page.locator( 'body' ).click();
			await expect( firstLevelElement ).toBeHidden();
			await expect( secondLevelElement ).toBeHidden();

			// Test: submenu opens on Enter keypress
			await simpleSubmenuButton.focus();
			await pageUtils.pressKeys( 'Enter' );
			await expect( simpleSubmenuButton ).toBeFocused();
			await expect( innerElement ).toBeVisible();

			// Test: submenu closes on ESC key and focuses parent link
			await pageUtils.pressKeys( 'Escape' );
			await expect( innerElement ).toBeHidden();
			await expect( simpleSubmenuButton ).toBeFocused();

			// Test: submenu closes on tab outside submenu
			await pageUtils.pressKeys( 'Enter' );
			await expect( simpleSubmenuButton ).toBeFocused();
			await expect( innerElement ).toBeVisible();
			// Tab to first element, then tab outside the submenu.
			await pageUtils.pressKeys( 'Tab', { times: 2, delay: 50 } );
			await expect( complexSubmenuButton ).toBeFocused();
			await expect( innerElement ).toBeHidden();

			// Test: only nested submenu closes on tab outside
			await pageUtils.pressKeys( 'Enter' );
			await expect( complexSubmenuButton ).toBeFocused();
			await expect( firstLevelElement ).toBeVisible();
			await expect( secondLevelElement ).toBeHidden();

			await nestedSubmenuButton.click();
			await expect( nestedSubmenuButton ).toBeFocused();
			await expect( firstLevelElement ).toBeVisible();
			await expect( secondLevelElement ).toBeVisible();

			// Tab to nested submenu first element, then tab outside the nested
			// submenu.
			await pageUtils.pressKeys( 'Tab', { times: 2, delay: 50 } );
			await expect( lastFirstLevelElement ).toBeFocused();
			await expect( firstLevelElement ).toBeVisible();
			await expect( secondLevelElement ).toBeHidden();
			// Tab outside the complex submenu.
			await page.keyboard.press( 'Tab' );
			await expect( firstLevelElement ).toBeHidden();

			// Test: nested submenu closes on ESC key and focuses parent menu item:
			// See: https://github.com/WordPress/gutenberg/issues/69834
			await complexSubmenuButton.click();
			await nestedSubmenuButton.click();
			await expect( secondLevelElement ).toBeVisible();
			await pageUtils.pressKeys( 'Escape' );
			await expect( secondLevelElement ).toBeHidden();
			await expect( nestedSubmenuButton ).toBeFocused();
		} );

		/**
		 * These are already tested within the Submenu Interactions test above, but Safari is flakey on the
		 * Tab keypresses (passes 50 - 70% of the time). Tab keypresses are testing fine manually in Safari,
		 * but not in the test. Once we figure out why the Tab keypresses are flakey in the test, we can
		 * remove this test and only rely on the Submenu interactions test above and add a (`@firefox`, `@webkit`)
		 * directive to the describe() statement. https://github.com/WordPress/gutenberg/pull/55198
		 */
		test( 'Submenu interactions on Safari (@webkit)', async ( {
			page,
			pageUtils,
		} ) => {
			await page.goto( '/' );
			const simpleSubmenuButton = page.getByRole( 'button', {
				name: 'Simple Submenu',
			} );
			const innerElement = page.getByRole( 'link', {
				name: 'Simple Submenu Link 1',
			} );
			const complexSubmenuButton = page.getByRole( 'button', {
				name: 'Complex Submenu',
			} );
			const nestedSubmenuButton = page.getByRole( 'button', {
				name: 'Nested Submenu',
			} );
			const firstLevelElement = page.getByRole( 'link', {
				name: 'Complex Submenu Link 1',
			} );
			const secondLevelElement = page.getByRole( 'link', {
				name: 'Nested Submenu Link 1',
			} );

			// Test: submenu opens on click and focuses the button
			await expect( innerElement ).toBeHidden();
			await simpleSubmenuButton.click();
			await expect( simpleSubmenuButton ).toBeFocused();
			await expect( innerElement ).toBeVisible();

			// Test: a second click closes the submenu
			await simpleSubmenuButton.click();
			await expect( simpleSubmenuButton ).toBeFocused();
			await expect( innerElement ).toBeHidden();

			// Test: submenu opens on Enter keypress
			await simpleSubmenuButton.focus();
			await pageUtils.pressKeys( 'Enter' );
			await expect( simpleSubmenuButton ).toBeFocused();
			await expect( innerElement ).toBeVisible();

			// Test: submenu closes on second Enter keypress
			await pageUtils.pressKeys( 'Enter' );
			await expect( innerElement ).toBeHidden();
			await expect( simpleSubmenuButton ).toBeFocused();

			// Test: inner submenu opens on click and focuses the button
			await complexSubmenuButton.click();
			await expect( complexSubmenuButton ).toBeFocused();
			await expect( firstLevelElement ).toBeVisible();
			await expect( secondLevelElement ).toBeHidden();
			// Click the inner menu button and check it opens the third level menu
			await nestedSubmenuButton.click();
			await expect( nestedSubmenuButton ).toBeFocused();
			await expect( firstLevelElement ).toBeVisible();
			await expect( secondLevelElement ).toBeVisible();

			// Click the inner menu button and check it closes the third level menu
			await nestedSubmenuButton.click();
			await expect( nestedSubmenuButton ).toBeFocused();
			await expect( firstLevelElement ).toBeVisible();
			await expect( secondLevelElement ).toBeHidden();

			// Do the same with Enter keypresses: open the third level menu
			await pageUtils.pressKeys( 'Enter' );
			await expect( nestedSubmenuButton ).toBeFocused();
			await expect( firstLevelElement ).toBeVisible();
			await expect( secondLevelElement ).toBeVisible();

			// Close the third level menu
			await pageUtils.pressKeys( 'Enter' );
			await expect( nestedSubmenuButton ).toBeFocused();
			await expect( firstLevelElement ).toBeVisible();
			await expect( secondLevelElement ).toBeHidden();

			// Close the menu via click on the body
			await page.locator( 'body' ).click();
			await expect( firstLevelElement ).toBeHidden();

			// Test: nested submenu closes on ESC key and focuses parent menu item:
			// See: https://github.com/WordPress/gutenberg/issues/69834
			await complexSubmenuButton.click();
			await nestedSubmenuButton.click();
			await expect( secondLevelElement ).toBeVisible();
			await pageUtils.pressKeys( 'Escape' );
			await expect( secondLevelElement ).toBeHidden();
			await expect( nestedSubmenuButton ).toBeFocused();

			// Tests not covered: Tabbing to close menus
		} );
	} );

	test.describe( 'Submenus (Arrow setting) (@firefox, @webkit)', () => {
		test.beforeEach( async ( { admin, editor, requestUtils } ) => {
			await admin.visitSiteEditor( {
				postId: 'emptytheme//header',
				postType: 'wp_template_part',
				canvas: 'edit',
			} );
			await requestUtils.createNavigationMenu( {
				title: 'Hidden menu',
				content: `
					<!-- wp:navigation-submenu {"label":"Submenu","type":"internal","url":"#heading","kind":"custom"} -->
						<!-- wp:navigation-link {"label":"Submenu Link","type":"custom","url":"http://www.wordpress.org/"} /-->
						<!-- wp:navigation-submenu {"label":"Nested Menu","type":"internal","url":"#heading","kind":"custom"} -->
							<!-- wp:navigation-link {"label":"Nested Menu Link","type":"custom","url":"http://www.wordpress.org/"} /-->
						<!-- /wp:navigation-submenu -->
					<!-- /wp:navigation-submenu -->
					`,
			} );
			await editor.insertBlock( {
				name: 'core/navigation',
				attributes: { overlayMenu: 'off' },
			} );
			await editor.saveSiteEditorEntities( {
				isOnlyCurrentEntityDirty: true,
			} );
		} );

		test( 'submenu click on the arrow interactions', async ( { page } ) => {
			await page.goto( '/' );
			const arrowButton = page.getByRole( 'button', {
				name: 'Submenu submenu',
			} );
			const nestedSubmenuArrowButton = page.getByRole( 'button', {
				name: 'Nested Menu submenu',
			} );
			const firstLevelElement = page.getByRole( 'link', {
				name: 'Submenu Link',
			} );
			const secondLevelElement = page.getByRole( 'link', {
				name: 'Nested Menu Link',
			} );

			await expect( firstLevelElement ).toBeHidden();
			await expect( secondLevelElement ).toBeHidden();
			// Open first submenu level
			await arrowButton.click();
			await expect( arrowButton ).toBeFocused();
			await expect( firstLevelElement ).toBeVisible();
			await expect( secondLevelElement ).toBeHidden();

			// Close first submenu level, check that it closes and focus is on the arrow button
			await arrowButton.click();
			await expect( arrowButton ).toBeFocused();
			// Move the mouse so the hover on the button doesn't keep the menu open
			await page.mouse.move( 400, 400 );
			await expect( firstLevelElement ).toBeHidden();
			await expect( secondLevelElement ).toBeHidden();

			// Open first submenu level one more time so we can test the nested submenu
			await arrowButton.click();
			await expect( arrowButton ).toBeFocused();
			await expect( firstLevelElement ).toBeVisible();
			await expect( secondLevelElement ).toBeHidden();

			// Nested submenu open
			await nestedSubmenuArrowButton.click();
			await expect( nestedSubmenuArrowButton ).toBeFocused();
			await expect( firstLevelElement ).toBeVisible();
			await expect( secondLevelElement ).toBeVisible();

			// Nested submenu close
			await nestedSubmenuArrowButton.click();
			await expect( nestedSubmenuArrowButton ).toBeFocused();
			// Move the mouse so the hover on the button doesn't keep the menu open
			await page.mouse.move( 400, 400 );
			await expect( firstLevelElement ).toBeVisible();
			await expect( secondLevelElement ).toBeHidden();

			// Close menu via click on the body
			await page.locator( 'body' ).click();
			await expect( firstLevelElement ).toBeHidden();
			await expect( secondLevelElement ).toBeHidden();
		} );
	} );

	test.describe( 'Page list block (@firefox, @webkit)', () => {
		test.beforeEach( async ( { admin, editor, requestUtils } ) => {
			const parentPage = await requestUtils.createPage( {
				title: 'Parent Page',
				status: 'publish',
			} );

			await requestUtils.createPage( {
				title: 'Subpage',
				status: 'publish',
				parent: parentPage.id,
			} );

			await admin.visitSiteEditor( {
				postId: 'emptytheme//header',
				postType: 'wp_template_part',
				canvas: 'edit',
			} );
			await requestUtils.createNavigationMenu( {
				title: 'Page list menu',
				content: `
					<!-- wp:page-list /-->
					<!-- wp:navigation-link {"label":"Link","type":"custom","url":"http://www.wordpress.org/"} /-->
					`,
			} );
			await editor.insertBlock( {
				name: 'core/navigation',
				attributes: { overlayMenu: 'off', submenuVisibility: 'click' },
			} );
			await editor.saveSiteEditorEntities( {
				isOnlyCurrentEntityDirty: true,
			} );
		} );

		test( 'page-list submenu user interactions', async ( {
			page,
			pageUtils,
		} ) => {
			await page.goto( '/' );
			const submenuButton = page.getByRole( 'button', {
				name: 'Parent',
			} );
			const innerElement = page.getByRole( 'link', {
				name: 'Subpage',
			} );
			await expect( innerElement ).toBeHidden();

			// page-list submenu opens on click
			await submenuButton.click();
			await expect( innerElement ).toBeVisible();

			// page-list submenu closes on click outside
			await page.locator( 'body' ).click();
			await expect( innerElement ).toBeHidden();

			// page-list submenu opens on enter keypress
			await submenuButton.focus();
			await pageUtils.pressKeys( 'Enter' );
			await expect( innerElement ).toBeVisible();

			// page-list submenu closes on ESC key and focuses submenu button
			await pageUtils.pressKeys( 'Escape' );
			await expect( innerElement ).toBeHidden();
			await expect( submenuButton ).toBeFocused();

			// page-list submenu closes on tab outside submenu
			await pageUtils.pressKeys( 'Enter', { delay: 50 } );
			// Tab to first element, then tab outside the submenu.
			await pageUtils.pressKeys( 'Tab', { times: 2, delay: 50 } );
			await expect( innerElement ).toBeHidden();
		} );
	} );

	test.describe( 'Legacy openSubmenusOnClick backward compatibility', () => {
		test( 'Should render and migrate legacy openSubmenusOnClick blocks', async ( {
			page,
			admin,
			editor,
			requestUtils,
		} ) => {
			let postId;

			await test.step( 'Insert post directly to database with legacy markup', async () => {
				// Insert directly to database to avoid editor migration
				const response = await requestUtils.rest( {
					method: 'POST',
					path: '/wp/v2/posts',
					data: {
						title: 'Legacy Navigation Test',
						content: `<!-- wp:navigation {"openSubmenusOnClick":true,"overlayMenu":"never"} -->
<!-- wp:navigation-submenu {"label":"Products"} -->
<!-- wp:navigation-link {"label":"Product 1","url":"#"} /-->
<!-- wp:navigation-link {"label":"Product 2","url":"#"} /-->
<!-- /wp:navigation-submenu -->
<!-- wp:navigation-link {"label":"About","url":"#"} /-->
<!-- /wp:navigation -->`,
						status: 'publish',
					},
				} );

				postId = response.id;
			} );

			await test.step( 'Verify frontend renders correctly before editor load', async () => {
				await page.goto( `/?p=${ postId }` );

				// Find the submenu list item
				const submenuItem = page
					.locator( 'li.wp-block-navigation-item' )
					.filter( { has: page.locator( 'text="Products"' ) } )
					.first();

				// Should have open-on-click class for backward compatibility
				await expect( submenuItem ).toHaveClass( /open-on-click/ );
			} );

			await test.step( 'Load in editor - migration runs in memory only', async () => {
				await admin.editPost( postId );

				// Wait for blocks to load
				const navigationBlock = editor.canvas.locator(
					'[data-type="core/navigation"]'
				);
				await expect( navigationBlock ).toBeVisible();

				// The deprecation runs in the editor in memory, transforming the block
				// But the database is NOT updated automatically - requires an edit + save
				const contentInEditor = await editor.getEditedPostContent();
				// Raw content still shows legacy attribute since no save happened yet
				expect( contentInEditor ).toContain( 'openSubmenusOnClick' );

				// Make an edit to trigger save capability
				// This causes the migrated block attributes to be persisted on save
				await editor.insertBlock( {
					name: 'core/paragraph',
					attributes: { content: 'Test paragraph' },
				} );
			} );

			await test.step( 'Save post and verify migration was written to database', async () => {
				// For published posts, we need to use the save button (Update)
				const saveButton = page
					.getByRole( 'region', {
						name: 'Editor top bar',
					} )
					.getByRole( 'button', { name: 'Save', exact: true } );

				await saveButton.click();
				await page
					.getByRole( 'button', { name: 'Dismiss this notice' } )
					.filter( { hasText: 'updated' } )
					.waitFor();

				// Fetch the post from the database to see what was actually saved
				const savedPost = await requestUtils.rest( {
					path: `/wp/v2/posts/${ postId }`,
					params: {
						context: 'edit',
					},
				} );

				// After saving, the migration should have been applied
				// The content should now have submenuVisibility instead of openSubmenusOnClick
				const content = savedPost.content.raw;

				expect( content ).toContain( '"submenuVisibility":"click"' );
				expect( content ).not.toContain( 'openSubmenusOnClick' );
			} );

			await test.step( 'Verify frontend still works after migration', async () => {
				// Navigate to frontend
				await page.goto( `/?p=${ postId }` );

				const submenuItem = page
					.locator( 'li.wp-block-navigation-item' )
					.filter( { has: page.locator( 'text="Products"' ) } )
					.first();

				// Should still have open-on-click class after migration
				await expect( submenuItem ).toHaveClass( /open-on-click/ );
			} );
		} );

		test.describe( 'Submenu touch device interactions', () => {
			test.beforeEach( async ( { admin, editor, requestUtils } ) => {
				await admin.visitSiteEditor( {
					postId: 'emptytheme//header',
					postType: 'wp_template_part',
					canvas: 'edit',
				} );
				await requestUtils.createNavigationMenu( {
					title: 'Touch test menu',
					content: `
					<!-- wp:navigation-submenu {"label":"Submenu","type":"internal","url":"#heading","kind":"custom"} -->
						<!-- wp:navigation-link {"label":"Submenu Link","type":"custom","url":"http://www.wordpress.org/"} /-->
					<!-- /wp:navigation-submenu -->
					`,
				} );
				await editor.insertBlock( {
					name: 'core/navigation',
					attributes: { overlayMenu: 'off' },
				} );
				await editor.saveSiteEditorEntities( {
					isOnlyCurrentEntityDirty: true,
				} );
			} );

			test( 'submenu does not open via hover on touch devices', async ( {
				page,
				browser,
			} ) => {
				// Create a touch device context where (hover: none) matches.
				const touchContext = await browser.newContext( {
					hasTouch: true,
				} );
				const touchPage = await touchContext.newPage();

				// Copy auth cookies from the original context.
				const cookies = await page.context().cookies();
				await touchContext.addCookies( cookies );

				await touchPage.goto( new URL( '/', page.url() ).href );

				const innerElement = touchPage.getByRole( 'link', {
					name: 'Submenu Link',
				} );

				// Submenu should be hidden initially.
				await expect( innerElement ).toBeHidden();

				// Simulate a touch pointerenter event. On real touch devices,
				// tapping an element fires pointerenter with pointerType "touch"
				// before the click event, which would previously set hover=true
				// and leave the submenu stuck open. Our guard should return early
				// and leave the submenu hidden.
				const submenuLi = touchPage.locator( 'li.has-child' ).first();
				await submenuLi.dispatchEvent( 'pointerenter', {
					pointerType: 'touch',
				} );
				await expect( innerElement ).toBeHidden();

				await touchContext.close();
			} );

			test( 'chevron opens and closes submenu on touch devices', async ( {
				page,
				browser,
			} ) => {
				// Create a touch device context where (hover: none) matches.
				const touchContext = await browser.newContext( {
					hasTouch: true,
				} );
				const touchPage = await touchContext.newPage();

				// Copy auth cookies from the original context.
				const cookies = await page.context().cookies();
				await touchContext.addCookies( cookies );

				await touchPage.goto( new URL( '/', page.url() ).href );

				const arrowButton = touchPage.getByRole( 'button', {
					name: 'Submenu submenu',
				} );
				const innerElement = touchPage.getByRole( 'link', {
					name: 'Submenu Link',
				} );

				// Submenu should be hidden initially.
				await expect( innerElement ).toBeHidden();

				// Click the chevron to open the submenu.
				await arrowButton.click();
				await expect( arrowButton ).toHaveAttribute(
					'aria-expanded',
					'true'
				);
				await expect( innerElement ).toBeVisible();

				// Click the chevron again to close the submenu.
				await arrowButton.click();
				await expect( arrowButton ).toHaveAttribute(
					'aria-expanded',
					'false'
				);

				// The submenu may still be visible due to CSS :focus-within
				// while the button retains focus. Clicking elsewhere removes
				// focus and the submenu should then be hidden.
				await touchPage
					.locator( 'body' )
					.click( { position: { x: 0, y: 0 } } );
				await expect( innerElement ).toBeHidden();

				await touchContext.close();
			} );

			test( 'submenu still opens via hover on non-touch devices', async ( {
				page,
			} ) => {
				await page.goto( '/' );

				const innerElement = page.getByRole( 'link', {
					name: 'Submenu Link',
				} );

				// Submenu should be hidden initially.
				await expect( innerElement ).toBeHidden();

				// On a non-touch device (default Playwright context),
				// pointerenter with pointerType "mouse" should still open the
				// submenu via hover — verifying we haven't broken desktop hover.
				const submenuLi = page.locator( 'li.has-child' ).first();
				await submenuLi.dispatchEvent( 'pointerenter', {
					pointerType: 'mouse',
				} );
				await expect( innerElement ).toBeVisible();
			} );
		} );
	} );
} );
