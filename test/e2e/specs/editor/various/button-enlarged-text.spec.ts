import type { Locator } from '@playwright/test';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

/**
 * Measures a button and the text it renders.
 *
 * @param button The button to measure.
 */
const measure = ( button: Locator ) =>
	button.evaluate( ( element ) => {
		const range = element.ownerDocument.createRange();
		range.selectNodeContents( element );
		const text = range.getBoundingClientRect();
		const box = element.getBoundingClientRect();
		return {
			height: box.height,
			textFits:
				text.left >= box.left - 0.5 &&
				text.right <= box.right + 0.5 &&
				text.top >= box.top - 0.5 &&
				text.bottom <= box.bottom + 0.5,
		};
	} );

test.describe( 'Button with enlarged text', () => {
	test.beforeEach( async ( { admin, editor } ) => {
		await admin.createNewPost();
		await editor.insertBlock( { name: 'core/group' } );
		await editor.openDocumentSettingsSidebar();
	} );

	// See https://github.com/WordPress/gutenberg/issues/88930.
	test( 'grows to fit its label instead of letting it overflow', async ( {
		page,
	} ) => {
		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Advanced' } )
			.click();
		const button = page.getByRole( 'button', {
			name: 'Manage allowed blocks',
		} );

		// At the default text size the button keeps its 40px height.
		expect( await measure( button ) ).toEqual( {
			height: 40,
			textFits: true,
		} );

		// Double the font size, as 200% text-only browser zoom does.
		await button.evaluate( ( element: HTMLElement ) => {
			const { fontSize } = window.getComputedStyle( element );
			element.style.fontSize = `${ parseFloat( fontSize ) * 2 }px`;
		} );

		const enlarged = await measure( button );
		expect( enlarged.textFits ).toBe( true );
		expect( enlarged.height ).toBeGreaterThan( 40 );
	} );
} );
