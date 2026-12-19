/**
 * E2E coverage for post-level fields in Suggestion mode (#73411).
 *
 * Suggesting must never change the saved post behind a reviewer's back. Every
 * post-level field is locked: shown read-only, and refused whichever path
 * tries to write it. These tests read the stored post over REST, so a change
 * that only looks refused in the UI still fails them.
 */
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const REFUSED_FIELD_MESSAGE =
	"This setting can't be changed while suggesting. Switch to Editing to change it.";

async function switchIntent( page: any, intentLabel: string ) {
	await page
		.getByRole( 'region', { name: 'Editor top bar' } )
		.getByRole( 'button', { name: 'Options' } )
		.click();
	const menuItem = page.getByRole( 'menuitemradio', {
		name: new RegExp( `^${ intentLabel }` ),
	} );
	await menuItem.waitFor( { state: 'visible', timeout: 10000 } );
	await menuItem.click();
	// `MenuItemsChoice` doesn't auto-close its dropdown on selection.
	await page.keyboard.press( 'Escape' );
}

/*
 * Saves the post the way the editor does and waits for the request to finish,
 * so a following REST read sees whatever the save sent.
 */
async function savePost( page: any ) {
	await page.evaluate( () =>
		( window as any ).wp.data.dispatch( 'core/editor' ).savePost()
	);
	await expect
		.poll( () =>
			page.evaluate( () =>
				( window as any ).wp.data.select( 'core/editor' ).isSavingPost()
			)
		)
		.toBe( false );
}

function readStoredPost( requestUtils: any, postId: number ) {
	return requestUtils.rest( {
		path: `/wp/v2/posts/${ postId }`,
		params: { context: 'edit' },
	} );
}

test.describe( 'Suggestion mode: post fields', () => {
	let postId: number;

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.setGutenbergExperiments( [
			'gutenberg-suggestion-mode',
		] );
	} );

	test.beforeEach( async ( { admin, requestUtils } ) => {
		// The slug assertions need `saved-slug` free.
		await requestUtils.deleteAllPosts();
		const post = await requestUtils.createPost( {
			title: 'Suggestion mode post fields',
			content: '<!-- wp:paragraph --><p>Body</p><!-- /wp:paragraph -->',
			excerpt: 'Saved excerpt',
			slug: 'saved-slug',
			status: 'draft',
			comment_status: 'open',
		} as any );
		postId = post.id;
		await admin.editPost( postId );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllComments( 'note' );
		await requestUtils.deleteAllPosts();
		await requestUtils.setGutenbergExperiments( [] );
	} );

	test.describe( 'locked fields', () => {
		test( 'a direct entity write to a post field is refused while suggesting', async ( {
			page,
			requestUtils,
		} ) => {
			await switchIntent( page, 'Suggesting' );

			// `useEntityProp` and plugin code write the entity directly,
			// never passing through `editPost`.
			await page.evaluate( ( id ) => {
				( window as any ).wp.data
					.dispatch( 'core' )
					.editEntityRecord( 'postType', 'post', id, {
						comment_status: 'closed',
					} );
			}, postId );

			await expect(
				page
					.locator( '.components-snackbar-list' )
					.getByText( REFUSED_FIELD_MESSAGE )
			).toBeVisible();
			const edited = await page.evaluate(
				( id ) =>
					( window as any ).wp.data
						.select( 'core' )
						.getEditedEntityRecord( 'postType', 'post', id )
						.comment_status,
				postId
			);
			expect( edited ).toBe( 'open' );

			await savePost( page );
			const stored = await readStoredPost( requestUtils, postId );
			expect( stored.comment_status ).toBe( 'open' );
		} );

		test( 'an editPost write to a locked field is refused while suggesting', async ( {
			page,
			requestUtils,
		} ) => {
			await switchIntent( page, 'Suggesting' );

			await page.evaluate( () =>
				( window as any ).wp.data
					.dispatch( 'core/editor' )
					.editPost( { comment_status: 'closed' } )
			);

			await expect(
				page
					.locator( '.components-snackbar-list' )
					.getByText( REFUSED_FIELD_MESSAGE )
			).toBeVisible();
			expect(
				await page.evaluate( () =>
					( window as any ).wp.data
						.select( 'core/editor' )
						.getEditedPostAttribute( 'comment_status' )
				)
			).toBe( 'open' );

			await savePost( page );
			const stored = await readStoredPost( requestUtils, postId );
			expect( stored.comment_status ).toBe( 'open' );
		} );

		test( 'the title, excerpt and slug are refused like any other field', async ( {
			page,
			requestUtils,
		} ) => {
			await switchIntent( page, 'Suggesting' );

			await page.evaluate( () =>
				( window as any ).wp.data.dispatch( 'core/editor' ).editPost( {
					title: 'Changed title',
					excerpt: 'Changed excerpt',
					slug: 'changed-slug',
				} )
			);

			await expect(
				page
					.locator( '.components-snackbar-list' )
					.getByText( REFUSED_FIELD_MESSAGE )
			).toBeVisible();

			await savePost( page );
			const stored = await readStoredPost( requestUtils, postId );
			expect( stored.title.raw ).toBe( 'Suggestion mode post fields' );
			expect( stored.excerpt.raw ).toBe( 'Saved excerpt' );
			expect( stored.slug ).toBe( 'saved-slug' );
		} );

		test( 'a post-level edit staged in Editing is not saved from Suggesting', async ( {
			page,
			requestUtils,
		} ) => {
			// Staged while editing, and left unsaved.
			await page.evaluate( () =>
				( window as any ).wp.data.dispatch( 'core/editor' ).editPost( {
					comment_status: 'closed',
					excerpt: 'Staged in Editing',
				} )
			);

			await switchIntent( page, 'Suggesting' );
			await savePost( page );

			const stored = await readStoredPost( requestUtils, postId );
			expect( stored.comment_status ).toBe( 'open' );
			expect( stored.excerpt.raw ).toBe( 'Saved excerpt' );

			// The staged edits are not lost: Editing saves them as usual.
			await switchIntent( page, 'Editing' );
			await savePost( page );
			const saved = await readStoredPost( requestUtils, postId );
			expect( saved.comment_status ).toBe( 'closed' );
			expect( saved.excerpt.raw ).toBe( 'Staged in Editing' );
		} );

		test( 'locked post settings are read-only while suggesting', async ( {
			editor,
			page,
		} ) => {
			await editor.openDocumentSettingsSidebar();
			const settings = page.getByRole( 'region', {
				name: 'Editor settings',
			} );
			// A read-only DataForm field shows its value without the button
			// that opens its editor.
			const discussion = settings.getByRole( 'button', {
				name: 'Edit Discussion',
			} );
			const author = settings.getByRole( 'button', {
				name: 'Edit Author',
			} );
			await expect( discussion ).toBeVisible();
			await expect( author ).toBeVisible();

			await switchIntent( page, 'Suggesting' );

			await expect( discussion ).toBeHidden();
			await expect( author ).toBeHidden();
			await expect(
				settings.getByText( 'Discussion', { exact: true } )
			).toBeVisible();

			await switchIntent( page, 'Editing' );
			await expect( discussion ).toBeVisible();
		} );
	} );

	test.describe( 'trash', () => {
		const TRASH_REFUSED_MESSAGE =
			"Moving to the trash isn't available while suggesting. Switch to Editing to move it to the trash.";

		test( 'Move to trash is locked while suggesting', async ( {
			editor,
			page,
		} ) => {
			await editor.openDocumentSettingsSidebar();
			const settings = page.getByRole( 'region', {
				name: 'Editor settings',
			} );
			const trashButton = settings.getByRole( 'button', {
				name: 'Move to trash',
			} );
			await expect( trashButton ).toBeEnabled();

			await switchIntent( page, 'Suggesting' );
			await expect( trashButton ).toBeDisabled();
			await expect( trashButton ).toHaveAccessibleDescription(
				TRASH_REFUSED_MESSAGE
			);

			// The post actions menu does not offer it either.
			await settings.getByRole( 'button', { name: 'Actions' } ).click();
			await expect(
				page.getByRole( 'menuitem', { name: 'Rename…' } )
			).toBeVisible();
			await expect(
				page.getByRole( 'menuitem', { name: 'Trash…' } )
			).toBeHidden();
			await page.keyboard.press( 'Escape' );

			await switchIntent( page, 'Editing' );
			await expect( trashButton ).toBeEnabled();
		} );

		test( 'trashing the post is refused while suggesting, whatever the path', async ( {
			page,
			requestUtils,
		} ) => {
			await switchIntent( page, 'Suggesting' );

			for ( const path of [ 'trashPost', 'deleteEntityRecord' ] ) {
				await page.evaluate(
					( [ id, via ]: [ number, string ] ) => {
						const { dispatch } = ( window as any ).wp.data;
						dispatch( 'core/notices' ).removeAllNotices(
							'snackbar'
						);
						if ( via === 'trashPost' ) {
							return dispatch( 'core/editor' ).trashPost();
						}
						return dispatch( 'core' ).deleteEntityRecord(
							'postType',
							'post',
							id
						);
					},
					[ postId, path ] as [ number, string ]
				);
				await expect(
					page
						.locator( '.components-snackbar-list' )
						.getByText( TRASH_REFUSED_MESSAGE )
				).toBeVisible();
			}

			// `status: 'trash'` through the post itself is refused as a status
			// change.
			await page.evaluate( () =>
				( window as any ).wp.data
					.dispatch( 'core/editor' )
					.editPost( { status: 'trash' } )
			);
			await savePost( page );

			const stored = await readStoredPost( requestUtils, postId );
			expect( stored.status ).toBe( 'draft' );
		} );
	} );

	test.describe( 'site settings', () => {
		test.afterEach( async ( { requestUtils } ) => {
			await requestUtils.updateSiteSettings( {
				posts_per_page: 10,
				default_comment_status: 'open',
			} );
		} );

		test( 'a site settings edit is refused while suggesting', async ( {
			page,
			requestUtils,
		} ) => {
			await switchIntent( page, 'Suggesting' );

			await page.evaluate( () =>
				( window as any ).wp.data
					.dispatch( 'core' )
					.editEntityRecord( 'root', 'site', undefined, {
						posts_per_page: 3,
					} )
			);
			await expect(
				page
					.locator( '.components-snackbar-list' )
					.getByText( REFUSED_FIELD_MESSAGE )
			).toBeVisible();
			expect(
				await page.evaluate(
					() =>
						( window as any ).wp.data
							.select( 'core' )
							.getEditedEntityRecord( 'root', 'site' )
							.posts_per_page
				)
			).toBe( 10 );

			// A direct save of the site entity is refused too.
			await page.evaluate( () =>
				( window as any ).wp.data
					.dispatch( 'core' )
					.saveEntityRecord( 'root', 'site', {
						default_comment_status: 'closed',
					} )
			);
			const settings = await requestUtils.getSiteSettings();
			expect( settings.posts_per_page ).toBe( 10 );
			expect( settings.default_comment_status ).toBe( 'open' );
		} );

		test.describe( 'in the index template', () => {
			let blogPage: any;

			test.beforeAll( async ( { requestUtils } ) => {
				await requestUtils.activateTheme( 'emptytheme' );
				blogPage = await requestUtils.createPage( {
					title: 'Blog',
					status: 'publish',
				} );
				await requestUtils.updateSiteSettings( {
					show_on_front: 'page',
					page_for_posts: blogPage.id,
				} );
			} );

			test.afterAll( async ( { requestUtils } ) => {
				await requestUtils.updateSiteSettings( {
					show_on_front: 'posts',
					page_for_posts: 0,
				} );
				await requestUtils.deleteAllPages();
				await requestUtils.activateTheme( 'twentytwentyone' );
			} );

			test( 'opening the template leaves Suggesting, so its site settings rows can be edited', async ( {
				editor,
				page,
			} ) => {
				await editor.setPreferences( 'core/edit-post', {
					welcomeGuideTemplate: false,
				} );
				await switchIntent( page, 'Suggesting' );
				// The template panel is locked while suggesting, so open the
				// template the way its "Edit template" item does. A template
				// cannot hold suggestions, so the editor goes back to Editing.
				await page.evaluate( () =>
					( window as any ).wp.data
						.select( 'core/editor' )
						.getEditorSettings()
						.onNavigateToEntityRecord( {
							postId: 'emptytheme//index',
							postType: 'wp_template',
						} )
				);
				await editor.openDocumentSettingsSidebar();
				const settings = page.getByRole( 'region', {
					name: 'Editor settings',
				} );
				// The rows have the buttons that open their editors again.
				for ( const name of [
					'Edit Blog title',
					'Edit Posts per page',
					'Edit Discussion',
				] ) {
					await expect(
						settings.getByRole( 'button', { name } )
					).toBeVisible();
				}

				// The blog title is the posts page's title, editable too.
				await page.evaluate(
					( id ) =>
						( window as any ).wp.data
							.dispatch( 'core' )
							.editEntityRecord( 'postType', 'page', id, {
								title: 'Latest news',
							} ),
					blogPage.id
				);
				expect(
					await page.evaluate(
						( id ) =>
							( window as any ).wp.data
								.select( 'core' )
								.getEditedEntityRecord( 'postType', 'page', id )
								.title,
						blogPage.id
					)
				).toBe( 'Latest news' );
			} );

			test( 'returning from the template to the post is Suggesting again', async ( {
				editor,
				page,
			} ) => {
				await editor.setPreferences( 'core/edit-post', {
					welcomeGuideTemplate: false,
				} );
				await switchIntent( page, 'Suggesting' );
				await page.evaluate( () =>
					( window as any ).wp.data
						.select( 'core/editor' )
						.getEditorSettings()
						.onNavigateToEntityRecord( {
							postId: 'emptytheme//index',
							postType: 'wp_template',
						} )
				);
				const currentPostType = () =>
					page.evaluate( () =>
						( window as any ).wp.data
							.select( 'core/editor' )
							.getCurrentPostType()
					);
				await expect.poll( currentPostType ).toBe( 'wp_template' );

				// Back to the post, the way the document bar does.
				await page
					.getByRole( 'region', { name: 'Editor top bar' } )
					.getByRole( 'button', { name: 'Back', exact: true } )
					.click();
				await expect.poll( currentPostType ).toBe( 'post' );

				// The choice made on the post still holds on it.
				await page
					.getByRole( 'region', { name: 'Editor top bar' } )
					.getByRole( 'button', { name: 'Options' } )
					.click();
				await expect(
					page.getByRole( 'menuitemradio', { name: /^Suggesting/ } )
				).toHaveAttribute( 'aria-checked', 'true' );
				await page.keyboard.press( 'Escape' );

				// So typing is captured as a suggestion, not a direct edit.
				const paragraph = editor.canvas
					.getByRole( 'document', { name: 'Block: Paragraph' } )
					.first();
				await paragraph.click();
				await page.keyboard.press( 'End' );
				await page.keyboard.type( ' more' );
				await expect(
					paragraph.locator( 'mark.wp-suggestion-add' )
				).toContainText( 'more' );
			} );

			test( 'the DataForm summary lets the site settings be edited once the template is open', async ( {
				admin,
				editor,
				page,
				requestUtils,
			} ) => {
				await requestUtils.setGutenbergExperiments( [
					'gutenberg-suggestion-mode',
					'gutenberg-dataform-inspector',
				] );
				try {
					await admin.editPost( postId );
					await editor.setPreferences( 'core/edit-post', {
						welcomeGuideTemplate: false,
					} );
					await switchIntent( page, 'Suggesting' );
					await page.evaluate( () =>
						( window as any ).wp.data
							.select( 'core/editor' )
							.getEditorSettings()
							.onNavigateToEntityRecord( {
								postId: 'emptytheme//index',
								postType: 'wp_template',
							} )
					);
					await editor.openDocumentSettingsSidebar();
					const settings = page.getByRole( 'region', {
						name: 'Editor settings',
					} );
					await expect(
						settings.getByRole( 'button', {
							name: 'Edit Posts per page',
						} )
					).toBeVisible();
				} finally {
					await requestUtils.setGutenbergExperiments( [
						'gutenberg-suggestion-mode',
					] );
				}
			} );
		} );
	} );
} );
