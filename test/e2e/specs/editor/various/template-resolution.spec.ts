import { test, expect, Editor } from '@wordpress/e2e-test-utils-playwright';
import type { RequestUtils } from '@wordpress/e2e-test-utils-playwright';
import { openPostSummary } from './post-summary/utils';

async function updateSiteSettings( {
	pageId,
	requestUtils,
}: {
	pageId: number;
	requestUtils: RequestUtils;
} ) {
	return requestUtils.updateSiteSettings( {
		show_on_front: 'page',
		page_on_front: 0,
		page_for_posts: pageId,
	} );
}

test.describe( 'Template resolution', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.deleteAllPages(),
			requestUtils.updateSiteSettings( {
				show_on_front: 'posts',
				page_on_front: 0,
				page_for_posts: 0,
			} ),
		] );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'Site editor proper front page template resolution when we have only set posts page in settings', async ( {
		page,
		admin,
		requestUtils,
	} ) => {
		const newPage = await requestUtils.createPage( {
			title: 'Posts Page',
			status: 'publish',
		} );
		await updateSiteSettings( { requestUtils, pageId: newPage.id } );
		await admin.visitSiteEditor();
		await expect( page.locator( '.edit-site-canvas-loader' ) ).toHaveCount(
			0
		);
	} );

	test.describe( 'without template capabilities', () => {
		let postId: number;

		test.beforeAll( async ( { requestUtils } ) => {
			const editorUser = await requestUtils.createUser( {
				username: 'editoruser',
				email: 'editoruser@example.com',
				password: 'editoruserpassword',
				roles: [ 'editor' ],
			} );
			const post = await requestUtils.createPost( {
				title: 'Custom template post',
				status: 'draft',
				author: editorUser.id,
				template: 'custom-template',
			} );
			postId = post.id;
		} );

		test.afterAll( async ( { requestUtils } ) => {
			await requestUtils.deleteAllPosts();
			await requestUtils.deleteAllUsers();
		} );

		test( 'shows the assigned template to an editor', async ( {
			browser,
			requestUtils,
		} ) => {
			const context = await browser.newContext( {
				baseURL: requestUtils.baseURL,
				storageState: { cookies: [], origins: [] },
			} );
			const page = await context.newPage();
			await page.goto( '/wp-login.php' );
			await page
				.getByLabel( 'Username or Email Address' )
				.fill( 'editoruser' );
			await page
				.getByLabel( 'Password', { exact: true } )
				.fill( 'editoruserpassword' );
			await page.getByRole( 'button', { name: 'Log In' } ).click();
			await page.waitForURL( '**/wp-admin/**' );

			await page.goto(
				`/wp-admin/post.php?post=${ postId }&action=edit`
			);
			await page.waitForFunction( () => !! window.wp?.data );
			await page.evaluate( () => {
				window.wp.data
					.dispatch( 'core/preferences' )
					.set( 'core/edit-post', 'welcomeGuide', false );
			} );

			const summary = await openPostSummary( {
				editor: new Editor( { page } ),
				page,
			} );
			await expect(
				summary.getByRole( 'button', { name: 'Edit Template' } )
			).toHaveAccessibleDescription( 'Custom' );

			// The template actions panel offers no template editing or creation.
			const sidebar = page.getByRole( 'region', {
				name: 'Editor settings',
			} );
			const panelToggle = sidebar.getByRole( 'button', {
				name: 'Template: Custom',
			} );
			await panelToggle.click();
			await expect( panelToggle ).toHaveAttribute(
				'aria-expanded',
				'true'
			);
			await expect(
				sidebar.getByRole( 'button', { name: 'Edit', exact: true } )
			).toBeHidden();
			await expect(
				sidebar.getByRole( 'button', { name: 'Create new' } )
			).toBeHidden();

			await context.close();
		} );
	} );

	test.describe( '`page_for_posts` setting', () => {
		test( 'Post editor proper template resolution', async ( {
			page,
			admin,
			editor,
			requestUtils,
		} ) => {
			const newPage = await requestUtils.createPage( {
				title: 'Posts Page',
				status: 'publish',
			} );
			await admin.editPost( newPage.id );
			const summary = await openPostSummary( { editor, page } );
			await expect(
				summary.getByRole( 'button', { name: 'Edit Template' } )
			).toHaveAccessibleDescription( 'Single Entries' );
			await updateSiteSettings( { requestUtils, pageId: newPage.id } );
			await page.reload();
			await openPostSummary( { editor, page } );
			// The reading settings assign the template of the posts page, so
			// the field shows it without offering to edit it.
			await expect(
				summary
					.locator( '.dataforms-layouts-panel__field-trigger' )
					.filter( {
						has: page.getByText( 'Template', { exact: true } ),
					} )
			).toContainText( 'Index' );
			await expect(
				summary.getByRole( 'button', { name: 'Edit Template' } )
			).toBeHidden();
		} );

		test( 'Site editor proper template resolution', async ( {
			page,
			editor,
			admin,
			requestUtils,
		} ) => {
			const newPage = await requestUtils.createPage( {
				title: 'Posts Page',
				status: 'publish',
			} );
			await updateSiteSettings( { requestUtils, pageId: newPage.id } );
			await admin.visitSiteEditor( {
				postId: newPage.id,
				postType: 'page',
				canvas: 'edit',
			} );
			const summary = await openPostSummary( { editor, page } );
			// The reading settings assign the template of the posts page, so
			// the field shows it without offering to edit it.
			await expect(
				summary
					.locator( '.dataforms-layouts-panel__field-trigger' )
					.filter( {
						has: page.getByText( 'Template', { exact: true } ),
					} )
			).toContainText( 'Index' );
			await expect(
				summary.getByRole( 'button', { name: 'Edit Template' } )
			).toBeHidden();
		} );
	} );
} );
