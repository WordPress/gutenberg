import { test, expect } from '@wordpress/e2e-test-utils-playwright';

test.describe( 'Block Elements panel drill down', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'edits link default and hover styles via drill down and returns to Block Inspector', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: {
				content: 'Hello <a href="https://wordpress.org">world</a>',
			},
		} );
		await editor.openDocumentSettingsSidebar();

		const settings = page.getByRole( 'region', {
			name: 'Editor settings',
		} );

		// Paragraph has a flat inspector (no Settings/Styles tabs), ensure Block tab is active.
		await settings.getByRole( 'tab', { name: 'Block' } ).click();

		// Elements panel renders a single ToolsPanel with Link, and not unsupported elements.
		await expect(
			settings.getByRole( 'heading', { name: 'Elements' } )
		).toHaveCount( 1 );
		await expect(
			settings.getByRole( 'button', { name: 'Link' } )
		).toBeVisible();
		await expect(
			settings.getByRole( 'button', { name: 'Button' } )
		).toBeHidden();
		await expect(
			settings.getByRole( 'button', { name: 'Caption' } )
		).toBeHidden();

		// Drill into Link element screen (hides BlockCard and main inspector).
		await settings.getByRole( 'button', { name: 'Link' } ).click();
		await expect(
			settings.getByRole( 'heading', { name: 'Link', level: 2 } )
		).toBeVisible();
		await expect(
			settings.getByRole( 'heading', { name: 'Elements' } )
		).toBeHidden();

		// Set Decoration None in Default state.
		await settings.getByRole( 'button', { name: 'None' } ).click();

		// Verify Undo does not exit ElementScreen.
		await pageUtils.pressKeys( 'primary+z' );
		await expect(
			settings.getByRole( 'heading', { name: 'Link', level: 2 } )
		).toBeVisible();

		// Re-apply Decoration None and verify computed style in the canvas.
		await settings.getByRole( 'button', { name: 'None' } ).click();
		const canvasLink = editor.canvas.locator( 'a', { hasText: 'world' } );
		await expect( canvasLink ).toHaveCSS( 'text-decoration-line', 'none' );
		await canvasLink.hover();
		await expect( canvasLink ).toHaveCSS( 'text-decoration-line', 'none' );

		// Switch to Hover state via StateControl and set a text color.
		await settings.getByRole( 'button', { name: 'States' } ).click();
		await page.getByRole( 'menuitemradio', { name: 'Hover' } ).click();
		await settings
			.getByRole( 'heading', { name: 'Typography' } )
			.locator( '../..' )
			.getByRole( 'button', { name: 'Color', exact: true } )
			.click();
		await page.getByRole( 'option' ).first().click();

		// Verify saved block attributes have no nested elements keys.
		const [ block ] = await editor.getBlocks();
		expect( block.attributes.style?.elements?.link?.typography ).toEqual( {
			textDecoration: 'none',
		} );
		expect(
			block.attributes.style?.elements?.link?.[ ':hover' ]?.color?.text
		).toBeTruthy();
		expect(
			block.attributes.style?.elements?.link?.elements
		).toBeUndefined();
		expect(
			block.attributes.style?.elements?.link?.[ ':hover' ]?.elements
		).toBeUndefined();

		// Clicking Back returns to the Block Inspector root with Elements visible.
		await settings
			.getByRole( 'button', { name: 'Back', exact: true } )
			.click();
		await expect(
			settings.getByRole( 'heading', { name: 'Elements' } )
		).toBeVisible();
	} );

	test( 'enables optional H2 element on Cover block without pseudo state dropdown and preserves Styles tab on Back', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/cover' } );
		await editor.openDocumentSettingsSidebar();

		const settings = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await settings.getByRole( 'tab', { name: 'Block' } ).click();
		await settings.getByRole( 'tab', { name: 'Styles' } ).click();

		// Enable optional H2 via Elements options menu.
		await settings
			.getByRole( 'button', { name: 'Elements options' } )
			.click();
		await page.getByRole( 'menuitemcheckbox', { name: /^H2\b/i } ).click();
		await page.keyboard.press( 'Escape' );

		// Scroll the inspector container down before drilling into H2.
		const h2Button = settings.getByRole( 'button', { name: 'H2' } );
		await h2Button.scrollIntoViewIfNeeded();
		await h2Button.click( { trial: true } );
		const scrollBefore = await h2Button.evaluate( ( el ) => {
			let parent = el.parentElement;
			while ( parent ) {
				const { overflowY } = window.getComputedStyle( parent );
				if ( overflowY === 'auto' || overflowY === 'scroll' ) {
					if ( parent.scrollTop === 0 ) {
						parent.scrollTop = 100;
					}
					return parent.scrollTop;
				}
				parent = parent.parentElement;
			}
			return 0;
		} );

		// Drill into H2 and confirm no States dropdown is rendered.
		await h2Button.click();
		await expect(
			settings.getByRole( 'heading', { name: 'H2', level: 2 } )
		).toBeVisible();
		await expect(
			settings.getByRole( 'button', { name: 'States' } )
		).toBeHidden();

		// Clicking Back returns to the Styles tab with Elements visible and scrollTop restored.
		await settings
			.getByRole( 'button', { name: 'Back', exact: true } )
			.click();
		await expect(
			settings.getByRole( 'heading', { name: 'Elements' } )
		).toBeVisible();
		await expect(
			settings.getByRole( 'tab', { name: 'Styles', selected: true } )
		).toBeVisible();
		const scrollAfter = await h2Button.evaluate( ( el ) => {
			let parent = el.parentElement;
			while ( parent ) {
				const { overflowY } = window.getComputedStyle( parent );
				if ( overflowY === 'auto' || overflowY === 'scroll' ) {
					return parent.scrollTop;
				}
				parent = parent.parentElement;
			}
			return 0;
		} );
		expect( scrollBefore ).toBeGreaterThan( 0 );
		expect( scrollAfter ).toBe( scrollBefore );
	} );
} );
