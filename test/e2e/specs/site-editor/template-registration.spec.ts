import type { Page } from '@playwright/test';
import { test as base, expect } from '@wordpress/e2e-test-utils-playwright';
import { openPostSummary } from '../editor/various/post-summary/utils';

// Whether the run targets the extensible site editor (v2).
const isSiteEditorV2 = !! process.env.GUTENBERG_E2E_SITE_EDITOR_V2;

const test = base.extend< {
	blockTemplateRegistrationUtils: BlockTemplateRegistrationUtils;
} >( {
	blockTemplateRegistrationUtils: async ( { page }, use ) => {
		await use( new BlockTemplateRegistrationUtils( { page } ) );
	},
} );

test.describe( 'Block template registration', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
		await requestUtils.activatePlugin(
			'gutenberg-test-block-template-registration'
		);
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllTemplates( 'wp_template' );
		await requestUtils.deleteAllPosts();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deactivatePlugin(
			'gutenberg-test-block-template-registration'
		);
	} );

	test( 'templates can be registered and edited', async ( {
		admin,
		editor,
		page,
		blockTemplateRegistrationUtils,
	} ) => {
		// Verify template is applied to the frontend.
		await page.goto( '/?cat=1' );
		await expect(
			page.getByText( 'This is a plugin-registered template.' )
		).toBeVisible();

		// Verify template is listed in the Site Editor.
		await admin.visitSiteEditor( {
			postType: 'wp_template',
		} );
		await blockTemplateRegistrationUtils.searchForTemplate(
			'Plugin Template'
		);
		await expect( page.getByText( 'Plugin Template' ) ).toBeVisible();
		await expect(
			// The v2 grid also renders the description in a hidden
			// accessible-description node, so match the visible one.
			page
				.getByText( 'A template registered by a plugin.' )
				.filter( { visible: true } )
				.first()
		).toBeVisible();
		await expect( page.getByText( 'AuthorGutenberg' ) ).toBeVisible();

		// Verify the template contents are rendered in the editor.
		await page.getByText( 'Plugin Template' ).click();
		await expect(
			editor.canvas.getByText( 'This is a plugin-registered template.' )
		).toBeVisible();

		// Verify edits persist in the frontend.
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'User-edited template' },
		} );
		await editor.saveSiteEditorEntities( {
			isOnlyCurrentEntityDirty: true,
		} );
		await page.goto( '/?cat=1' );
		await expect( page.getByText( 'User-edited template' ) ).toBeVisible();

		// Verify template can be reset.
		await admin.visitSiteEditor( {
			postType: 'wp_template',
		} );
		const resetNotice = page
			.getByLabel( 'Dismiss this notice' )
			.getByText( `"Plugin Template" reset.` );
		const savedButton = page.getByRole( 'button', {
			name: 'Saved',
		} );
		await blockTemplateRegistrationUtils.searchForTemplate(
			'Plugin Template'
		);
		const searchResults = page.getByLabel( 'Actions' );
		await searchResults.first().click();
		await page.getByRole( 'menuitem', { name: 'Reset' } ).click();
		await page.getByRole( 'button', { name: 'Reset' } ).click();

		await expect( resetNotice ).toBeVisible();
		if ( ! isSiteEditorV2 ) {
			// Only the classic editor shows the save hub on list screens.
			await expect( savedButton ).toBeVisible();
		}
		await page.goto( '/?cat=1' );
		await expect(
			page.getByText( 'Content edited template.' )
		).toBeHidden();
	} );

	test( 'registered templates are available in the Change template screen', async ( {
		admin,
		editor,
		page,
	} ) => {
		// Create a post.
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'User-created post.' },
		} );

		// Change template.
		const summary = await openPostSummary( { editor, page, tab: 'Post' } );
		await summary.getByRole( 'button', { name: 'Edit Template' } ).click();
		await page.getByRole( 'combobox', { name: 'Template' } ).click();
		await page
			.getByRole( 'option', { name: 'Plugin Template', exact: true } )
			.click();
		await page.keyboard.press( 'Escape' );

		// Verify the template is applied.
		const postId = await editor.publishPost();
		await page.goto( `?p=${ postId }` );
		await expect(
			page.getByText( 'This is a plugin-registered template.' )
		).toBeVisible();
	} );

	test( 'themes can override registered templates', async ( {
		admin,
		editor,
		page,
		blockTemplateRegistrationUtils,
	} ) => {
		// Create a post.
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'User-created post.' },
		} );

		// Change template.
		const summary = await openPostSummary( { editor, page, tab: 'Post' } );
		await summary.getByRole( 'button', { name: 'Edit Template' } ).click();
		await page.getByRole( 'combobox', { name: 'Template' } ).click();
		await page
			.getByRole( 'option', { name: 'Custom', exact: true } )
			.click();
		await page.keyboard.press( 'Escape' );

		// Verify the theme template is applied.
		const postId = await editor.publishPost();
		await page.goto( `?p=${ postId }` );
		await expect(
			page.getByText( 'Custom template for Posts' )
		).toBeVisible();
		await expect(
			page.getByText(
				'This is a plugin-registered template and overridden by a theme.'
			)
		).toBeHidden();

		// Verify the plugin-registered template doesn't appear in the Site Editor.
		await admin.visitSiteEditor( {
			postType: 'wp_template',
		} );
		await blockTemplateRegistrationUtils.searchForTemplate( 'Custom' );
		await expect(
			page.getByText( 'Custom Template (overridden by the theme)' )
		).toBeHidden();
		// Verify the template description fall backs to the plugin registered description.
		await expect(
			page
				.getByText(
					'A custom template registered by a plugin and overridden by a theme.'
				)
				// The v2 grid also renders the description in a hidden
				// accessible-description node, so match the visible one.
				.filter( { visible: true } )
				.first()
		).toBeVisible();
		// Verify the theme template shows the theme name as the author. The
		// count waits for the search to filter out the theme's other templates.
		await expect( page.getByText( 'AuthorEmptytheme' ) ).toHaveCount( 1 );
	} );

	test( 'templates can be deleted if the registered plugin is deactivated', async ( {
		admin,
		editor,
		page,
		requestUtils,
		blockTemplateRegistrationUtils,
	} ) => {
		// Make an edit to the template.
		await admin.visitSiteEditor( {
			postType: 'wp_template',
		} );
		await blockTemplateRegistrationUtils.searchForTemplate(
			'Plugin Template'
		);
		await page.getByText( 'Plugin Template' ).click();
		await expect(
			editor.canvas.getByText( 'This is a plugin-registered template.' )
		).toBeVisible();
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'User-customized template' },
		} );
		await editor.saveSiteEditorEntities( {
			isOnlyCurrentEntityDirty: true,
		} );

		// Deactivate plugin.
		await requestUtils.deactivatePlugin(
			'gutenberg-test-block-template-registration'
		);

		// Verify template can be deleted.
		await admin.visitSiteEditor( {
			postType: 'wp_template',
		} );
		const deletedNotice = page
			.getByLabel( 'Dismiss this notice' )
			.getByText( `"Plugin Template" deleted.` );
		const savedButton = page.getByRole( 'button', {
			name: 'Saved',
		} );
		await blockTemplateRegistrationUtils.searchForTemplate(
			'Plugin Template'
		);
		const searchResults = page.getByLabel( 'Actions' );
		await searchResults.first().click();
		await page.getByRole( 'menuitem', { name: 'Delete' } ).click();
		await page.getByRole( 'button', { name: 'Delete' } ).click();

		await expect( deletedNotice ).toBeVisible();
		if ( ! isSiteEditorV2 ) {
			// Only the classic editor shows the save hub on list screens.
			await expect( savedButton ).toBeVisible();
		}

		// Expect template to no longer appear in the Site Editor.
		await expect( page.getByLabel( 'Actions' ) ).toBeHidden();

		// Reactivate plugin.
		await requestUtils.activatePlugin(
			'gutenberg-test-block-template-registration'
		);
	} );

	test( 'registered templates can be unregistered', async ( {
		admin,
		page,
		blockTemplateRegistrationUtils,
	} ) => {
		await admin.visitSiteEditor( {
			postType: 'wp_template',
		} );
		await blockTemplateRegistrationUtils.searchForTemplate(
			'Plugin Unregistered Template'
		);
		await expect(
			page.getByText( 'Plugin Unregistered Template' )
		).toBeHidden();
	} );

	test( 'WP default templates can be overridden by plugins', async ( {
		page,
		requestUtils,
	} ) => {
		const { id } = await requestUtils.createPage( {
			title: 'Plugin override page',
			status: 'publish',
		} );
		await page.goto( `?page_id=${ id }` );
		await expect(
			page.getByText( 'This is a plugin-registered page template.' )
		).toBeVisible();
	} );

	test( 'user-customized templates cannot be overridden by plugins', async ( {
		admin,
		editor,
		page,
		requestUtils,
		blockTemplateRegistrationUtils,
	} ) => {
		await requestUtils.deactivatePlugin(
			'gutenberg-test-block-template-registration'
		);

		// Create an author template.
		await admin.visitSiteEditor( {
			postType: 'wp_template',
		} );
		await page.getByLabel( 'Add template' ).click();
		await page.getByRole( 'button', { name: 'Author Archives' } ).click();
		await page
			.getByRole( 'button', { name: 'Author For a specific item' } )
			.click();
		await page.getByRole( 'option', { name: 'admin' } ).click();
		await expect( page.getByText( 'Choose a pattern' ) ).toBeVisible();
		await page.getByLabel( 'Close', { exact: true } ).click();
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Author template customized by the user.' },
		} );
		await editor.saveSiteEditorEntities( {
			isOnlyCurrentEntityDirty: true,
		} );

		await requestUtils.activatePlugin(
			'gutenberg-test-block-template-registration'
		);

		// Verify the template edited by the user has priority over the one registered by the theme.
		await page.goto( '?author=1' );
		await expect(
			page.getByText( 'Author template customized by the user.' )
		).toBeVisible();
		await expect(
			page.getByText( 'This is a plugin-registered author template.' )
		).toBeHidden();

		// Verify the template registered by the plugin is not visible in the Site Editor.
		await admin.visitSiteEditor( {
			postType: 'wp_template',
		} );
		await blockTemplateRegistrationUtils.searchForTemplate(
			'Plugin Author Template'
		);
		await expect( page.getByText( 'Plugin Author Template' ) ).toBeHidden();

		// Reset the user-modified template.
		const resetNotice = page
			.getByLabel( 'Dismiss this notice' )
			.getByText( `"Author: Admin" reset.` );
		await page.getByPlaceholder( 'Search' ).fill( 'Author: admin' );
		await page
			.locator( '.fields-field__title', { hasText: 'Author: Admin' } )
			.click();
		// The Actions button lives in the settings sidebar.
		await editor.openDocumentSettingsSidebar();
		const actions = page.getByLabel( 'Actions' );
		await actions.first().click();
		await page.getByRole( 'menuitem', { name: 'Reset' } ).click();
		await page.getByRole( 'button', { name: 'Reset' } ).click();

		await expect( resetNotice ).toBeVisible();

		// Verify the template registered by the plugin is applied in the editor...
		await expect(
			editor.canvas.getByText( 'Author template customized by the user.' )
		).toBeHidden();
		await expect(
			editor.canvas.getByText(
				'This is a plugin-registered author template.'
			)
		).toBeVisible();

		// ... and the frontend.
		await page.goto( '?author=1' );
		await expect(
			page.getByText( 'Author template customized by the user.' )
		).toBeHidden();
		await expect(
			page.getByText( 'This is a plugin-registered author template.' )
		).toBeVisible();
	} );
} );

class BlockTemplateRegistrationUtils {
	page: Page;

	constructor( { page }: { page: Page } ) {
		this.page = page;
	}

	async searchForTemplate( searchTerm: string ) {
		const searchResults = this.page.getByLabel( 'Actions' );
		// The list is fetched client-side after the route loads, which can
		// take a while on slower CI runners.
		await expect
			.poll( async () => await searchResults.count(), {
				timeout: 15_000,
			} )
			.toBeGreaterThan( 0 );
		const initialSearchResultsCount = await searchResults.count();
		await this.page.getByPlaceholder( 'Search' ).fill( searchTerm );
		await expect
			.poll( async () => await searchResults.count() )
			.toBeLessThanOrEqual( initialSearchResultsCount );
		// Normalise the URL before matching: the extensible site editor nests
		// the route query inside the `p` param (encoding it a second time) and
		// encodes spaces as `+`.
		await expect
			.poll( async () =>
				decodeURIComponent(
					decodeURIComponent( this.page.url() )
				).replace( /\+/g, ' ' )
			)
			.toContain( `search=${ searchTerm }` );
	}
}
