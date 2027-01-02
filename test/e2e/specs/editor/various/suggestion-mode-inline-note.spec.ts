/**
 * A note added while Suggesting is a note, not a proposal (#73411).
 *
 * Adding a note on selected text wraps that text in a `core/note` marker. The
 * store interceptor used to read the wrap as a formatting edit, so the note
 * arrived with a second thread proposing "Add formatting: highlight".
 */
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

async function switchIntent( page: any, intentLabel: string ) {
	await page
		.getByRole( 'region', { name: 'Editor top bar' } )
		.getByRole( 'button', { name: 'Options' } )
		.click();
	const menuItem = page.getByRole( 'menuitemradio', {
		name: new RegExp( `^${ intentLabel }` ),
	} );
	await menuItem.click();
	// `MenuItemsChoice` keeps its dropdown open on selection.
	await page.keyboard.press( 'Escape' );
}

test.describe( 'Suggestion mode: inline notes', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.setGutenbergExperiments( [
			'gutenberg-suggestion-mode',
		] );
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllComments( 'note' );
		await requestUtils.setGutenbergExperiments( [] );
	} );

	test( 'adds a note on selected text without proposing a highlight', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Keep going past the point.' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		await paragraph.click();
		// Select "going".
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'ArrowLeft' );
		await pageUtils.pressKeys( 'ArrowRight', { times: 5 } );
		await pageUtils.pressKeys( 'Shift+ArrowRight', { times: 5 } );

		await editor.clickBlockOptionsMenuItem( 'Add note' );
		await page
			.getByRole( 'textbox', { name: 'New note', exact: true } )
			.fill( 'A note, not a suggestion' );
		const notesSurface = page.getByRole( 'region', {
			name: /^(Notes|Editor settings)$/,
		} );
		await notesSurface
			.getByRole( 'button', { name: 'Add note', exact: true } )
			.click();

		// The saved note's marker wraps the selected text.
		const mark = editor.canvas.locator( 'mark.wp-note' );
		await expect( mark ).toHaveAttribute( 'data-id', /^\d+$/ );
		await expect( mark ).toHaveText( 'going' );

		// Skip the new note form while it still holds the typed text.
		const threads = notesSurface.getByRole( 'listitem' ).filter( {
			hasNot: page.getByRole( 'textbox', {
				name: 'New note',
				exact: true,
			} ),
		} );
		await expect(
			threads.filter( { hasText: 'A note, not a suggestion' } )
		).toBeVisible();

		// The marker is part of the block's content, as it is outside
		// Suggestion mode, and nothing was proposed.
		await expect
			.poll( () =>
				page.evaluate( () => {
					const [ block ] = window.wp.data
						.select( 'core/block-editor' )
						.getBlocks();
					return {
						content: String( block.attributes.content ),
						suggestion: block.attributes.metadata?.suggestion,
					};
				} )
			)
			.toEqual( {
				content: expect.stringMatching(
					/^Keep <mark [^>]*class="wp-note"[^>]*>going<\/mark> past the point\.$/
				),
				suggestion: undefined,
			} );
		await expect(
			editor.canvas.locator( '[class*="suggestion"]' )
		).toHaveCount( 0 );
		await expect( threads ).toHaveCount( 1 );

		// No suggestion was stored for the post.
		const notes = await page.evaluate( () =>
			window.wp.apiFetch( {
				path: `/wp/v2/comments?type=note&status=all&context=edit&post=${ window.wp.data
					.select( 'core/editor' )
					.getCurrentPostId() }`,
			} )
		);
		expect(
			( notes as any[] ).filter( ( note ) => note.meta?._wp_suggestion )
		).toHaveLength( 0 );
	} );
} );
