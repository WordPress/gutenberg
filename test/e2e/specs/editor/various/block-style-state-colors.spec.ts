import type { Locator } from '@playwright/test';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

interface StateStyle {
	color?: { text?: string; background?: string };
	elements?: { link?: { color?: { text?: string } } };
}

interface BlockStyle extends StateStyle {
	'@mobile'?: StateStyle;
}

test.describe( 'Relocated color controls with block style states', () => {
	// The presets picked below are the active theme's, and not every spec that
	// switches theme switches back.
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'stores relocated text and background colors under the selected viewport state', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/group' } );
		await editor.openDocumentSettingsSidebar();

		const settings = page.getByRole( 'region', {
			name: 'Editor settings',
		} );

		await page.getByRole( 'button', { name: 'View', exact: true } ).click();
		await page.getByRole( 'menuitemradio', { name: 'Mobile' } ).click();
		await page
			.getByRole( 'menuitemcheckbox', { name: 'Responsive styles' } )
			.click();
		await page.keyboard.press( 'Escape' );

		// Text color now lives in the Typography panel.
		await settings
			.locator( '.components-tools-panel' )
			.filter( {
				has: page.getByRole( 'heading', { name: 'Typography' } ),
			} )
			.getByRole( 'button', { name: 'Color', exact: true } )
			.click();
		await page.getByRole( 'option', { name: 'Red' } ).click();

		// Background color now lives in the Background panel.
		await settings
			.locator( '.components-tools-panel' )
			.filter( {
				has: page.getByRole( 'heading', { name: 'Background' } ),
			} )
			.getByRole( 'button', { name: 'Color', exact: true } )
			.click();
		await page.getByRole( 'option', { name: 'Blue' } ).click();

		const [ block ] = await editor.getBlocks();
		const style = block.attributes.style as BlockStyle | undefined;

		// Values are stored inline under the selected state slice...
		expect( style?.[ '@mobile' ]?.color?.text ).toBe(
			'var:preset|color|red'
		);
		expect( style?.[ '@mobile' ]?.color?.background ).toBe(
			'var:preset|color|blue'
		);

		// ...and the default state is untouched (no bleed across contexts).
		expect( style?.color ).toBeUndefined();

		// State values stay in `style`; they are not hoisted to the
		// textColor/backgroundColor attributes the way the default state is.
		expect( block.attributes.textColor ).toBeUndefined();
		expect( block.attributes.backgroundColor ).toBeUndefined();
	} );

	test( 'stores relocated element colors under the selected viewport state', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/group' } );
		await editor.openDocumentSettingsSidebar();

		const settings = page.getByRole( 'region', {
			name: 'Editor settings',
		} );

		// Switch the block's editing context to the Mobile viewport state.
		await page.getByRole( 'button', { name: 'View', exact: true } ).click();
		await page.getByRole( 'menuitemradio', { name: 'Mobile' } ).click();
		await page
			.getByRole( 'menuitemcheckbox', { name: 'Responsive styles' } )
			.click();
		await page.keyboard.press( 'Escape' );

		const elementsPanel = settings
			.locator( '.components-tools-panel' )
			.filter( {
				has: page.getByRole( 'heading', { name: 'Elements' } ),
			} );

		// The Link element control is hidden by default; enable it via the
		// Elements panel options menu.
		await elementsPanel
			.getByRole( 'button', { name: 'Elements options' } )
			.click();
		await page
			.getByRole( 'menuitemcheckbox', { name: 'Link, show' } )
			.click();
		await elementsPanel
			.getByRole( 'button', { name: 'Elements options' } )
			.click();

		// Set the link color while the Mobile state is selected.
		await elementsPanel
			.getByRole( 'button', { name: 'Link', exact: true } )
			.click();
		await page.getByRole( 'option', { name: 'Red' } ).click();

		const [ block ] = await editor.getBlocks();
		const style = block.attributes.style as BlockStyle | undefined;

		// The element color is stored under the selected state slice...
		expect( style?.[ '@mobile' ]?.elements?.link?.color?.text ).toBe(
			'var:preset|color|red'
		);

		// ...and the default state's elements are untouched.
		expect( style?.elements ).toBeUndefined();
	} );

	test( 'applies a viewport state color to a block whose selector targets a child element', async ( {
		editor,
		page,
	} ) => {
		// List Item's root selector is `.wp-block-list > li`, so the generated
		// rule has to land on the `li` the instance class is on. A Paragraph
		// alongside it shows the rule generation is working either way.
		await editor.insertBlock( {
			name: 'core/list',
			innerBlocks: [
				{
					name: 'core/list-item',
					attributes: {
						content: 'List item',
						style: {
							'@mobile': { color: { background: '#ff0000' } },
						},
					},
				},
			],
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: {
				content: 'Paragraph',
				style: { '@mobile': { color: { background: '#00ff00' } } },
			},
		} );

		const canvas = editor.canvas;
		const listItem = canvas.locator( 'li' ).first();
		const paragraph = canvas
			.locator( 'p[data-type="core/paragraph"]' )
			.first();
		const backgroundOf = ( locator: Locator ) =>
			locator.evaluate(
				( element ) =>
					window.getComputedStyle( element ).backgroundColor
			);

		await expect
			.poll( () => backgroundOf( listItem ) )
			.toBe( 'rgba(0, 0, 0, 0)' );

		// The state styles are emitted in a media query, so narrowing the
		// viewport is what brings them into play.
		await page.setViewportSize( { width: 420, height: 900 } );

		await expect
			.poll( () => backgroundOf( listItem ) )
			.toBe( 'rgb(255, 0, 0)' );
		await expect
			.poll( () => backgroundOf( paragraph ) )
			.toBe( 'rgb(0, 255, 0)' );
	} );

	test( 'reset all in a viewport state clears only that viewport state colors', async ( {
		editor,
		page,
	} ) => {
		// The default state has a text color; the Mobile state has its own
		// text and background colors.
		await editor.insertBlock( {
			name: 'core/group',
			attributes: {
				style: {
					color: { text: 'var:preset|color|red' },
					'@mobile': {
						color: {
							text: 'var:preset|color|blue',
							background: 'var:preset|color|red',
						},
					},
				},
			},
		} );
		await editor.openDocumentSettingsSidebar();

		const settings = page.getByRole( 'region', {
			name: 'Editor settings',
		} );

		await page.getByRole( 'button', { name: 'View', exact: true } ).click();
		await page.getByRole( 'menuitemradio', { name: 'Mobile' } ).click();
		await page
			.getByRole( 'menuitemcheckbox', { name: 'Responsive styles' } )
			.click();
		await page.keyboard.press( 'Escape' );

		// Reset all of the Background panel while the Mobile state is selected.
		await settings
			.locator( '.components-tools-panel' )
			.filter( {
				has: page.getByRole( 'heading', { name: 'Background' } ),
			} )
			.getByRole( 'button', { name: 'Background options' } )
			.click();
		await page.getByRole( 'menuitem', { name: 'Reset all' } ).click();

		const [ block ] = await editor.getBlocks();
		const style = block.attributes.style as BlockStyle | undefined;

		// Only the Mobile background color is cleared.
		expect( style?.[ '@mobile' ]?.color?.background ).toBeUndefined();
		// The Mobile text color (owned by a different panel) is preserved.
		expect( style?.[ '@mobile' ]?.color?.text ).toBe(
			'var:preset|color|blue'
		);
		// The default-state text color is preserved.
		expect( style?.color?.text ).toBe( 'var:preset|color|red' );
	} );
} );
