import type { Locator, Page } from '@playwright/test';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

// The screen under test is the extensible site editor's navigation menu
// screen, which lives at `admin.php?page=site-editor-v2`.
const isSiteEditorV2 = !! process.env.GUTENBERG_E2E_SITE_EDITOR_V2;

const META_KEY = 'wp_navigation_auto_add_pages';

/**
 * How far the bottom edge of an element is from the bottom of the viewport.
 *
 * @param page    The page.
 * @param locator The element.
 */
async function distanceFromBottom( page: Page, locator: Locator ) {
	const box = await locator.boundingBox();
	const viewport = page.viewportSize();
	if ( ! box || ! viewport ) {
		return Infinity;
	}
	return viewport.height - ( box.y + box.height );
}

test.describe( 'Navigation sidebar: Auto add new pages', () => {
	test.skip(
		isSiteEditorV2,
		'The extensible site editor has no navigation sidebar.'
	);

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.beforeEach( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.deleteAllPages(),
			requestUtils.deleteAllMenus(),
		] );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.deleteAllPages(),
			requestUtils.deleteAllMenus(),
		] );
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'the setting is pinned to the bottom of the sidebar and saved with the menu', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Main menu',
			content:
				'<!-- wp:navigation-link {"label":"Home","url":"https://example.com","kind":"custom"} /-->',
		} );

		await admin.visitSiteEditor( {
			postId: menu.id,
			postType: 'wp_navigation',
		} );

		const sidebar = page.getByRole( 'region', {
			name: 'Navigation',
		} );
		await expect(
			sidebar.getByRole( 'treegrid', {
				name: 'Block navigation structure',
			} )
		).toBeVisible();

		// The setting sits in the sidebar's footer, at the bottom of the
		// screen above the save button, even though the menu is short.
		const toggle = sidebar.locator( 'footer' ).getByRole( 'switch', {
			name: 'Auto add new pages',
		} );
		await expect( toggle ).toBeVisible();
		await expect
			.poll( () => distanceFromBottom( page, toggle ) )
			.toBeLessThan( 200 );
		await expect( toggle ).toHaveAccessibleDescription(
			'Adds pages to this navigation when they are published.'
		);
		await expect( toggle ).not.toBeChecked();
		await toggle.click();
		await expect( toggle ).toBeChecked();

		await page.getByRole( 'button', { name: 'Review 1 change…' } ).click();
		await page
			.getByRole( 'dialog', { name: 'Review changes' } )
			.getByRole( 'button', { name: 'Save', exact: true } )
			.click();

		await expect
			.poll( async () => {
				const savedMenu = await requestUtils.rest( {
					path: `/wp/v2/navigation/${ menu.id }`,
					params: { context: 'edit' },
				} );
				return savedMenu.meta[ META_KEY ];
			} )
			.toBe( true );
	} );

	test( 'with a Page List the setting is on, and switching it off saves the pages as links', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		for ( const title of [ 'Alpha', 'Bravo' ] ) {
			await requestUtils.createPage( { title, status: 'publish' } );
		}
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Main menu',
			content: '<!-- wp:page-list /-->',
		} );

		await admin.visitSiteEditor( {
			postId: menu.id,
			postType: 'wp_navigation',
		} );

		const toggle = page
			.getByRole( 'region', { name: 'Navigation' } )
			.locator( 'footer' )
			.getByRole( 'switch', { name: 'Auto add new pages' } );
		await expect( toggle ).toBeChecked();
		await toggle.click();
		await expect( toggle ).not.toBeChecked();

		await page.getByRole( 'button', { name: 'Review 1 change…' } ).click();
		await page
			.getByRole( 'dialog', { name: 'Review changes' } )
			.getByRole( 'button', { name: 'Save', exact: true } )
			.click();

		await expect
			.poll( async () => {
				const savedMenu = await requestUtils.rest( {
					path: `/wp/v2/navigation/${ menu.id }`,
					params: { context: 'edit' },
				} );
				return {
					hasPageList:
						savedMenu.content.raw.includes( 'wp:page-list' ),
					links: (
						savedMenu.content.raw.match(
							/<!-- wp:navigation-link /g
						) ?? []
					).length,
					autoAdd: savedMenu.meta[ META_KEY ],
				};
			} )
			.toEqual( { hasPageList: false, links: 2, autoAdd: false } );
	} );

	test( 'publishing a page keeps the menu screen as it is, and shows the new link', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		const menu = await requestUtils.rest< { id: number } >( {
			method: 'POST',
			path: '/wp/v2/navigation',
			data: {
				title: 'Main menu',
				status: 'publish',
				content:
					'<!-- wp:navigation-link {"label":"Home","url":"https://example.com","kind":"custom"} /-->',
				meta: { [ META_KEY ]: true },
			},
		} );

		await admin.visitSiteEditor( {
			postId: menu.id,
			postType: 'wp_navigation',
		} );
		const sidebar = page.getByRole( 'region', {
			name: 'Navigation',
		} );
		const tree = sidebar.getByRole( 'treegrid', {
			name: 'Block navigation structure',
		} );
		await expect( tree ).toContainText( 'Home' );
		const toggle = sidebar.locator( 'footer' ).getByRole( 'switch', {
			name: 'Auto add new pages',
		} );
		await toggle.focus();

		// A page published from this editor, as the "Create page" option of
		// the menu's link search does.
		await page.evaluate( () =>
			window.wp.data
				.dispatch( 'core' )
				.saveEntityRecord( 'postType', 'page', {
					title: 'Published here',
					status: 'publish',
				} )
		);

		await expect( tree ).toContainText( 'Published here' );
		// The screen wasn't swapped for a loading state while the menu was
		// fetched again, so focus stays where it was.
		await expect( toggle ).toBeFocused();
	} );

	test( 'a duplicated menu keeps the setting', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Main menu',
			content:
				'<!-- wp:navigation-link {"label":"Home","url":"https://example.com","kind":"custom"} /-->',
		} );
		await requestUtils.rest( {
			method: 'POST',
			path: `/wp/v2/navigation/${ menu.id }`,
			data: { meta: { [ META_KEY ]: true } },
		} );

		await admin.visitSiteEditor( {
			postId: menu.id,
			postType: 'wp_navigation',
		} );
		await page
			.getByRole( 'region', { name: 'Navigation' } )
			.getByRole( 'button', { name: 'Actions' } )
			.click();
		await page.getByRole( 'menuitem', { name: 'Duplicate' } ).click();
		await expect(
			page
				.getByRole( 'button', { name: 'Dismiss this notice' } )
				.filter( { hasText: 'Duplicated Navigation Menu' } )
		).toBeVisible();

		const menus = await requestUtils.rest( {
			path: '/wp/v2/navigation',
			params: { context: 'edit', search: 'Copy' },
		} );
		expect( menus ).toHaveLength( 1 );
		expect( menus[ 0 ].meta[ META_KEY ] ).toBe( true );
	} );
} );

test.describe( 'Navigation menu screen: Auto add new pages', () => {
	test.skip(
		! isSiteEditorV2,
		'Only the extensible site editor has a navigation menu screen.'
	);

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.beforeEach( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.deleteAllPages(),
			requestUtils.deleteAllMenus(),
		] );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.deleteAllPages(),
			requestUtils.deleteAllMenus(),
		] );
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'the setting is saved with the menu', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		const menu = await requestUtils.createNavigationMenu( {
			title: 'Main menu',
			content:
				'<!-- wp:navigation-link {"label":"Home","url":"https://example.com","kind":"custom"} /-->',
		} );

		await admin.visitAdminPage(
			'admin.php',
			`page=site-editor-v2&p=${ encodeURIComponent(
				`/navigation/edit/${ menu.id }`
			) }`
		);

		// The setting sits at the bottom of the screen, below the short menu.
		await expect(
			page.locator(
				'xpath=//*[@role="treegrid"]/following::*[@role="switch"]'
			)
		).toHaveAccessibleName( 'Auto add new pages' );
		const toggle = page.getByRole( 'switch', {
			name: 'Auto add new pages',
		} );
		await expect
			.poll( () => distanceFromBottom( page, toggle ) )
			.toBeLessThan( 200 );
		await expect( toggle ).toHaveAccessibleDescription(
			'Adds pages to this navigation when they are published.'
		);
		await expect( toggle ).not.toBeChecked();
		await toggle.click();
		await expect( toggle ).toBeChecked();

		// The change is a pending edit to the menu until it is saved.
		const reviewButton = page.getByRole( 'button', {
			name: 'Review 1 change…',
		} );
		await expect( reviewButton ).toBeVisible();
		const pendingMenu = await requestUtils.rest( {
			path: `/wp/v2/navigation/${ menu.id }`,
			params: { context: 'edit' },
		} );
		expect( pendingMenu.meta[ META_KEY ] ).toBe( false );

		await reviewButton.click();
		await page
			.getByRole( 'dialog', { name: 'Review changes' } )
			.getByRole( 'button', { name: 'Save', exact: true } )
			.click();

		await expect
			.poll( async () => {
				const savedMenu = await requestUtils.rest( {
					path: `/wp/v2/navigation/${ menu.id }`,
					params: { context: 'edit' },
				} );
				return savedMenu.meta[ META_KEY ];
			} )
			.toBe( true );

		const about = await requestUtils.createPage( {
			title: 'About',
			status: 'publish',
		} );
		const updatedMenu = await requestUtils.rest( {
			path: `/wp/v2/navigation/${ menu.id }`,
			params: { context: 'edit' },
		} );
		expect( updatedMenu.content.raw ).toContain( `"id":${ about.id }` );
	} );
} );
