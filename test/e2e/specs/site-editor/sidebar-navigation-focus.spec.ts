import { test, expect } from '@wordpress/e2e-test-utils-playwright';

// Whether the run targets the extensible site editor (v2).
const isSiteEditorV2 = !! process.env.GUTENBERG_E2E_SITE_EDITOR_V2;

test.describe( 'Site editor sidebar navigation', () => {
	test.skip(
		isSiteEditorV2,
		'The extensible site editor sidebar title scrolls away with the list, so it cannot cover a focused item.'
	);

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'keeps the focused item visible while tabbing through a scrolling list', async ( {
		admin,
		page,
	} ) => {
		// A short window makes the list scroll.
		await page.setViewportSize( { width: 1280, height: 360 } );
		await admin.visitSiteEditor();

		const navigation = page.getByRole( 'region', { name: 'Navigation' } );
		const titleLink = navigation.getByRole( 'link', {
			name: 'Go to the Dashboard',
		} );
		const lastItem = navigation.getByRole( 'button', {
			name: 'Templates',
		} );

		// Hit-tests the top and bottom of the focused element, to check that
		// nothing, such as the screen title, covers it.
		const isFocusedElementVisible = () =>
			page.evaluate( () => {
				const element = document.activeElement;
				if ( ! element ) {
					return false;
				}
				const { left, right, top, bottom } =
					element.getBoundingClientRect();
				const x = ( left + right ) / 2;
				return [ top + 2, bottom - 2 ].every( ( y ) =>
					element.contains( document.elementFromPoint( x, y ) )
				);
			} );

		// The list must overflow for the check to mean anything.
		await expect( lastItem ).not.toBeInViewport();

		await titleLink.focus();
		while (
			! ( await lastItem.evaluate( ( el ) => el.matches( ':focus' ) ) )
		) {
			await page.keyboard.press( 'Tab' );
			expect( await isFocusedElementVisible() ).toBe( true );
		}

		// Moving back up scrolls the list the other way, towards the title.
		while (
			! ( await titleLink.evaluate( ( el ) => el.matches( ':focus' ) ) )
		) {
			await page.keyboard.press( 'Shift+Tab' );
			expect( await isFocusedElementVisible() ).toBe( true );
		}
	} );
} );
