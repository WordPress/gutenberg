import type { Page } from '@playwright/test';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

// The picker renders a toggle group for a short list of sizes and a select for
// a longer one, so each suite declares the presets it needs rather than relying
// on whatever the active theme happens to define.
const FEW_FONT_SIZES = [
	{ name: 'Small', slug: 'small', size: '13px' },
	{ name: 'Medium', slug: 'medium', size: '20px' },
	{ name: 'Large', slug: 'large', size: '36px' },
	{ name: 'Extra Large', slug: 'x-large', size: '42px' },
];

const MORE_FONT_SIZES = [
	{ name: 'Tiny', slug: 'tiny', size: '11px' },
	...FEW_FONT_SIZES,
	{ name: 'Huge', slug: 'huge', size: '48px' },
];

/**
 * Replaces the font size presets the editor offers.
 *
 * The presets are set as the theme's, which is the origin the picker shows: a
 * theme that defines its own sizes opts out of the default ones.
 *
 * @param page      Playwright page.
 * @param fontSizes Presets the picker should offer.
 */
async function setFontSizePresets(
	page: Page,
	fontSizes: typeof FEW_FONT_SIZES
) {
	await page.evaluate( ( presets ) => {
		// set a deep `path[]` property in object `obj` to `value`, immutably
		function setDeep(
			obj: Record< string, unknown >,
			path: string[],
			value: unknown
		) {
			function doSet( o: Record< string, unknown >, i: number ): unknown {
				if ( i < path.length ) {
					const key = path[ i ];
					return {
						...o,
						[ key ]: doSet(
							o[ key ] as Record< string, unknown >,
							i + 1
						),
					};
				}
				return value;
			}
			return doSet( obj, 0 );
		}

		window.wp.data
			.dispatch( 'core/editor' )
			.updateEditorSettings(
				setDeep(
					window.wp.data.select( 'core/editor' ).getEditorSettings(),
					[ '__experimentalFeatures', 'typography', 'fontSizes' ],
					{ theme: presets }
				)
			);
	}, fontSizes );
}

test.describe( 'Font Size Picker', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterEach( async ( { page } ) => {
		const closeButton = page.locator(
			'role=region[name="Editor settings"i] >> role=button[name^="Close settings"i]'
		);

		if ( await closeButton.isVisible() ) {
			await closeButton.click();
		}
	} );

	test.describe( 'Common', () => {
		test( 'should apply a custom font size using the font size input', async ( {
			editor,
			page,
		} ) => {
			await editor.openDocumentSettingsSidebar();
			await editor.canvas
				.locator( 'role=document[name="Add default block"i]' )
				.click();
			await page.keyboard.type( 'Paragraph to be made "small"' );
			await page
				.getByRole( 'region', { name: 'Editor settings' } )
				.getByRole( 'button', { name: 'Set custom size' } )
				.click();
			await page.getByRole( 'spinbutton', { name: 'Font size' } ).click();

			await page.keyboard.type( '23' );

			await expect.poll( editor.getEditedPostContent )
				.toBe( `<!-- wp:paragraph {"style":{"typography":{"fontSize":"23px"}}} -->
<p style="font-size:23px">Paragraph to be made "small"</p>
<!-- /wp:paragraph -->` );
		} );

		test( 'should reset a custom font size using input field', async ( {
			editor,
			page,
			pageUtils,
		} ) => {
			await editor.openDocumentSettingsSidebar();
			await editor.canvas
				.locator( 'role=document[name="Add default block"i]' )
				.click();
			await page.keyboard.type( 'Paragraph reset - custom size' );
			await page
				.getByRole( 'region', { name: 'Editor settings' } )
				.getByRole( 'button', { name: 'Set custom size' } )
				.click();
			await page.getByRole( 'spinbutton', { name: 'Font size' } ).click();
			await page.keyboard.type( '23' );

			await expect.poll( editor.getEditedPostContent )
				.toBe( `<!-- wp:paragraph {"style":{"typography":{"fontSize":"23px"}}} -->
<p style="font-size:23px">Paragraph reset - custom size</p>
<!-- /wp:paragraph -->` );

			await pageUtils.pressKeys( 'Backspace', { times: 2 } );
			await expect.poll( editor.getEditedPostContent )
				.toBe( `<!-- wp:paragraph -->
<p>Paragraph reset - custom size</p>
<!-- /wp:paragraph -->` );
		} );
	} );

	test.describe( 'More font sizes', () => {
		// The popup moves focus to the selected option a frame after opening,
		// and arrow keys pressed before that don't move the highlight.
		async function openFontSizeSelect( page: Page ) {
			await page
				.getByRole( 'group', { name: 'Font size' } )
				.getByRole( 'combobox', { name: 'Font size' } )
				.click();
			await expect(
				page.getByRole( 'option', { name: 'Default' } )
			).toBeFocused();
		}

		test.beforeEach( async ( { page } ) => {
			await setFontSizePresets( page, MORE_FONT_SIZES );
		} );

		test( 'should apply a named font size using the font size buttons', async ( {
			editor,
			page,
			pageUtils,
		} ) => {
			await editor.openDocumentSettingsSidebar();
			await editor.canvas
				.locator( 'role=document[name="Add default block"i]' )
				.click();
			await page.keyboard.type( 'Paragraph to be made "large"' );
			await openFontSizeSelect( page );
			await pageUtils.pressKeys( 'ArrowDown', { times: 4 } );
			await page.keyboard.press( 'Enter' );

			await expect.poll( editor.getEditedPostContent )
				.toBe( `<!-- wp:paragraph {"fontSize":"large"} -->
<p class="has-large-font-size">Paragraph to be made "large"</p>
<!-- /wp:paragraph -->` );
		} );

		test( 'should reset a named font size using the tools panel menu', async ( {
			editor,
			page,
			pageUtils,
		} ) => {
			await editor.openDocumentSettingsSidebar();
			await editor.canvas
				.locator( 'role=document[name="Add default block"i]' )
				.click();
			await page.keyboard.type(
				'Paragraph with font size reset using tools panel menu'
			);
			await openFontSizeSelect( page );
			await pageUtils.pressKeys( 'ArrowDown', { times: 3 } );
			await page.keyboard.press( 'Enter' );

			await expect.poll( editor.getEditedPostContent )
				.toBe( `<!-- wp:paragraph {"fontSize":"medium"} -->
<p class="has-medium-font-size">Paragraph with font size reset using tools panel menu</p>
<!-- /wp:paragraph -->` );

			await page
				.getByRole( 'button', { name: 'Typography options' } )
				.click();
			await page
				.getByRole( 'menuitem', { name: 'Size, reset to default' } )
				.click();
			await page.keyboard.press( 'Escape' ); // Close the menu

			await expect.poll( editor.getEditedPostContent )
				.toBe( `<!-- wp:paragraph -->
<p>Paragraph with font size reset using tools panel menu</p>
<!-- /wp:paragraph -->` );
		} );

		test( 'should reset a named font size using input field', async ( {
			editor,
			page,
			pageUtils,
		} ) => {
			await editor.openDocumentSettingsSidebar();
			await editor.canvas
				.locator( 'role=document[name="Add default block"i]' )
				.click();
			await page.keyboard.type(
				'Paragraph with font size reset using input field'
			);
			await openFontSizeSelect( page );
			await pageUtils.pressKeys( 'ArrowDown', { times: 2 } );
			await page.keyboard.press( 'Enter' );

			await expect.poll( editor.getEditedPostContent )
				.toBe( `<!-- wp:paragraph {"fontSize":"small"} -->
<p class="has-small-font-size">Paragraph with font size reset using input field</p>
<!-- /wp:paragraph -->` );

			await page
				.getByRole( 'region', { name: 'Editor settings' } )
				.getByRole( 'button', { name: 'Set custom size' } )
				.click();
			await page.getByRole( 'spinbutton', { name: 'Font size' } ).click();
			await pageUtils.pressKeys( 'primary+A' );
			await page.keyboard.press( 'Backspace' );

			await expect.poll( editor.getEditedPostContent )
				.toBe( `<!-- wp:paragraph -->
<p>Paragraph with font size reset using input field</p>
<!-- /wp:paragraph -->` );
		} );
	} );

	test.describe( 'Few font sizes', () => {
		test.beforeEach( async ( { page } ) => {
			await setFontSizePresets( page, FEW_FONT_SIZES );
		} );

		test( 'should apply a named font size using the font size buttons', async ( {
			editor,
			page,
		} ) => {
			await editor.openDocumentSettingsSidebar();
			await editor.canvas
				.locator( 'role=document[name="Add default block"i]' )
				.click();
			await page.keyboard.type( 'Paragraph to be made "large"' );
			await page
				.getByRole( 'radiogroup', { name: 'Font size' } )
				.getByRole( 'radio', { name: 'Large', exact: true } )
				.click();

			await expect.poll( editor.getEditedPostContent )
				.toBe( `<!-- wp:paragraph {"fontSize":"large"} -->
<p class="has-large-font-size">Paragraph to be made "large"</p>
<!-- /wp:paragraph -->` );
		} );

		test( 'should reset a named font size using the tools panel menu', async ( {
			editor,
			page,
		} ) => {
			await editor.openDocumentSettingsSidebar();
			await editor.canvas
				.locator( 'role=document[name="Add default block"i]' )
				.click();
			await page.keyboard.type(
				'Paragraph with font size reset using tools panel menu'
			);
			await page
				.getByRole( 'radiogroup', { name: 'Font size' } )
				.getByRole( 'radio', { name: 'Small' } )
				.click();

			await expect.poll( editor.getEditedPostContent )
				.toBe( `<!-- wp:paragraph {"fontSize":"small"} -->
<p class="has-small-font-size">Paragraph with font size reset using tools panel menu</p>
<!-- /wp:paragraph -->` );

			await page
				.getByRole( 'button', { name: 'Typography options' } )
				.click();
			await page
				.getByRole( 'menuitem', { name: 'Size, reset to default' } )
				.click();
			await page.keyboard.press( 'Escape' ); // Close the menu

			await expect.poll( editor.getEditedPostContent )
				.toBe( `<!-- wp:paragraph -->
<p>Paragraph with font size reset using tools panel menu</p>
<!-- /wp:paragraph -->` );
		} );

		test( 'should reset a named font size using input field', async ( {
			editor,
			page,
			pageUtils,
		} ) => {
			await editor.openDocumentSettingsSidebar();
			await editor.canvas
				.locator( 'role=document[name="Add default block"i]' )
				.click();
			await page.keyboard.type(
				'Paragraph with font size reset using input field'
			);
			await page
				.getByRole( 'radiogroup', { name: 'Font size' } )
				.getByRole( 'radio', { name: 'Small' } )
				.click();

			await expect.poll( editor.getEditedPostContent )
				.toBe( `<!-- wp:paragraph {"fontSize":"small"} -->
<p class="has-small-font-size">Paragraph with font size reset using input field</p>
<!-- /wp:paragraph -->` );

			await page
				.getByRole( 'region', { name: 'Editor settings' } )
				.getByRole( 'button', { name: 'Set custom size' } )
				.click();
			await page.getByRole( 'spinbutton', { name: 'Font size' } ).click();
			await pageUtils.pressKeys( 'primary+A' );
			await page.keyboard.press( 'Backspace' );

			await expect.poll( editor.getEditedPostContent )
				.toBe( `<!-- wp:paragraph -->
<p>Paragraph with font size reset using input field</p>
<!-- /wp:paragraph -->` );
		} );
	} );
} );
