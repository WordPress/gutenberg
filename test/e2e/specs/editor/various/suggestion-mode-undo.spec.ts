/**
 * E2E coverage for undo (cmd/ctrl+Z) while composing suggestions in Suggest
 * mode (#73411).
 *
 * The contract these tests pin down: undoing right after making a suggestion
 * restores the document to its pre-suggestion state — the proposed change is
 * reverted, any pending treatment (marker, strikethrough, ghost) is cleared,
 * and the suggestion's note is removed from the sidebar. A pending note whose
 * proposed change no longer exists has nothing left to accept or reject, so
 * it must not survive as an orphan.
 *
 * Just as important is what undo must NOT do: the capture machinery may not
 * re-capture the undo itself as a fresh suggestion (undoing a suggested
 * insertion must not spawn a "Remove block" suggestion, undoing a suggested
 * move must not spawn a counter-move, and so on).
 *
 * Granularity differs by kind. Inline text suggestions ride the real undo
 * stack, so undo steps back through them the way typing normally undoes.
 * Attribute suggestions live outside the undo stack entirely (the proposed
 * value is parked in the suggestion overlay while the real store stays at
 * baseline), and structural suggestions are compound state spread across
 * history transactions — for both, undo withdraws the pending suggestion
 * as a single unit.
 */
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const SUGGESTION_MARK =
	'mark:is(.wp-suggestion-add, .wp-suggestion-del, .wp-suggestion-format)';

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
	// `MenuItemsChoice` doesn't auto-close its dropdown on selection, so
	// leaving the menu open would make a subsequent `Options` click toggle
	// it closed instead of reopening it.
	await page.keyboard.press( 'Escape' );
}

/*
 * Returns a promise for the debounced suggestion auto-save REST call. Call
 * this BEFORE performing the edit that triggers the auto-save: creating the
 * listener after the edit races the debounce on slow CI — the response can
 * land before `waitForResponse` attaches and the wait then times out.
 */
function suggestionSavedPromise( page: any ) {
	return page.waitForResponse(
		( response: any ) =>
			/\/wp\/v2\/comments(\?|$|\/)/.test( response.url() ) &&
			[ 'POST', 'PUT' ].includes( response.request().method() ) &&
			response.ok()
	);
}

/**
 * Opens the "All notes" sidebar (if not already open) and returns the
 * locator for the suggestion summaries rendered into it. Asserting on this
 * list is how the tests observe a note appearing and — after undo —
 * disappearing again.
 *
 * @param {import('@playwright/test').Page} page Playwright page.
 * @return {Promise<import('@playwright/test').Locator>} Summary locator.
 */
async function openSuggestionSummaries( page: any ) {
	const topBar = page.getByRole( 'region', { name: 'Editor top bar' } );
	const allNotesToggle = topBar.getByRole( 'button', {
		name: 'All notes',
		exact: true,
	} );
	if (
		( await allNotesToggle.getAttribute( 'aria-expanded' ) ) === 'false'
	) {
		await allNotesToggle.click();
	}
	return page
		.getByRole( 'region', { name: 'Editor settings' } )
		.locator( '.editor-collab-sidebar-panel__suggestion-summary' );
}

/**
 * Clicks the note-header decision button and waits for the confirmation
 * snackbar, which fires only after the comment status PATCH succeeds — so the
 * decision is fully landed before a test presses undo.
 *
 * @param {import('@playwright/test').Page} page   Playwright page.
 * @param {'Accept'|'Reject'}               action Which decision to take.
 * @return {Promise<import('@playwright/test').Locator>} Sidebar region.
 */
async function decideSuggestion( page: any, action: 'Accept' | 'Reject' ) {
	await openSuggestionSummaries( page );
	const sidebar = page.getByRole( 'region', { name: 'Editor settings' } );
	await sidebar
		.getByRole( 'button', { name: `${ action } suggestion` } )
		.click();
	await expect(
		page
			.locator( '.components-snackbar-list' )
			.getByText(
				action === 'Accept'
					? 'Suggestion accepted.'
					: 'Suggestion rejected.'
			)
	).toBeVisible();
	return sidebar;
}

/**
 * Polls a note until it settles out of the pending state a reopen gives it,
 * and returns the record. A redo that re-lands a decision has to put the
 * decision back (provisional, `applied-unsaved` / `rejected-unsaved`, until
 * the post is saved); the note collector trashing it instead is the
 * failure.
 *
 * @param requestUtils Request utils.
 * @param noteId       Note comment id.
 * @return The settled note.
 */
async function settledNote( requestUtils: any, noteId: number ) {
	let note: any;
	await expect
		.poll(
			async () => {
				note = await requestUtils.rest( {
					path: `/wp/v2/comments/${ noteId }`,
					params: { context: 'edit' },
				} );
				return (
					note.status === 'trash' ||
					! [ '', 'pending' ].includes(
						note.meta._wp_suggestion_status
					)
				);
			},
			{ timeout: 10000 }
		)
		.toBe( true );
	return note;
}

/**
 * Waits for an undone decision to reach the server.
 *
 * The marker and the decision buttons come back before the note is reopened,
 * so a redo sent on their cue could find the first decision still in place.
 *
 * @param requestUtils Request utils fixture.
 * @param noteId       Note id.
 */
async function expectNoteReopened( requestUtils: any, noteId: number ) {
	await expect
		.poll(
			async () => {
				const note = await requestUtils.rest( {
					path: `/wp/v2/comments/${ noteId }`,
					params: { context: 'edit' },
				} );
				return [ note.status, note.meta._wp_suggestion_status ];
			},
			{ timeout: 10000 }
		)
		.toEqual( [ 'hold', 'pending' ] );
}

test.describe( 'Suggestion mode undo', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.setGutenbergExperiments( [
			'gutenberg-suggestion-mode',
		] );
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllComments( 'note' );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.setGutenbergExperiments( [] );
	} );

	// --- Inline text suggestions ---------------------------------------------

	test( 'undo reverts a typed addition and removes its note', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Hello' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		await page.keyboard.type( ' world' );

		// A populated id proves the note comment saved before we undo.
		await expect(
			paragraph.locator(
				`${ SUGGESTION_MARK }[data-suggestion-type="add"]`
			)
		).toHaveAttribute( 'data-suggestion-id', /\d/ );
		const summaries = await openSuggestionSummaries( page );
		await expect( summaries ).toHaveCount( 1 );

		await pageUtils.pressKeys( 'primary+z' );

		// The proposed text and its marker are gone; the block reads as it
		// did before the suggestion.
		await expect( paragraph ).toHaveText( 'Hello' );
		await expect( paragraph.locator( SUGGESTION_MARK ) ).toHaveCount( 0 );
		const serialized = await editor.getEditedPostContent();
		expect( serialized ).not.toContain( 'world' );
		expect( serialized ).not.toContain( 'data-suggestion' );

		// The note has nothing left to resolve, so it is removed too.
		await expect( summaries ).toHaveCount( 0 );
	} );

	test( 'undo reverts a suggested deletion and removes its note', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Hello world' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 5 } );
		await page.keyboard.press( 'Backspace' );

		await expect(
			paragraph.locator(
				`${ SUGGESTION_MARK }[data-suggestion-type="del"]`
			)
		).toHaveAttribute( 'data-suggestion-id', /\d/ );
		const summaries = await openSuggestionSummaries( page );
		await expect( summaries ).toHaveCount( 1 );

		await pageUtils.pressKeys( 'primary+z' );

		// The strikethrough proposal is withdrawn: text intact, marker gone.
		await expect( paragraph ).toHaveText( 'Hello world' );
		await expect( paragraph.locator( SUGGESTION_MARK ) ).toHaveCount( 0 );
		const serialized = await editor.getEditedPostContent();
		expect( serialized ).toContain( 'Hello world' );
		expect( serialized ).not.toContain( 'data-suggestion' );

		await expect( summaries ).toHaveCount( 0 );
	} );

	test( 'undo reverts a type-over replacement and removes its note', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Hello world' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 5 } );
		await page.keyboard.type( 'there' );

		// Typing over a selection proposes one replacement: an add run and
		// a del run sharing one note.
		await expect(
			paragraph.locator(
				`${ SUGGESTION_MARK }[data-suggestion-type="del"]`
			)
		).toHaveAttribute( 'data-suggestion-id', /\d/ );
		await expect(
			paragraph.locator(
				`${ SUGGESTION_MARK }[data-suggestion-type="add"]`
			)
		).toHaveAttribute( 'data-suggestion-id', /\d/ );
		const summaries = await openSuggestionSummaries( page );
		await expect( summaries ).toHaveCount( 1 );

		// The replacement was one gesture, so one undo withdraws it whole:
		// the proposed text, the deletion marker, and the note.
		await pageUtils.pressKeys( 'primary+z' );

		await expect( paragraph ).toHaveText( 'Hello world' );
		await expect( paragraph.locator( SUGGESTION_MARK ) ).toHaveCount( 0 );
		const serialized = await editor.getEditedPostContent();
		expect( serialized ).not.toContain( 'there' );
		expect( serialized ).not.toContain( 'data-suggestion' );

		await expect( summaries ).toHaveCount( 0 );
	} );

	test( 'undo reverts a format suggestion and removes its note', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Hello world' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 5 } );
		await pageUtils.pressKeys( 'primary+b' );

		await expect(
			paragraph.locator(
				`${ SUGGESTION_MARK }[data-suggestion-type="format"]`
			)
		).toHaveAttribute( 'data-suggestion-id', /\d/ );
		const summaries = await openSuggestionSummaries( page );
		await expect( summaries ).toHaveCount( 1 );

		await pageUtils.pressKeys( 'primary+z' );

		// The proposed bold is withdrawn along with its marker and note.
		await expect( paragraph ).toHaveText( 'Hello world' );
		await expect( paragraph.locator( 'strong' ) ).toHaveCount( 0 );
		await expect( paragraph.locator( SUGGESTION_MARK ) ).toHaveCount( 0 );
		const serialized = await editor.getEditedPostContent();
		expect( serialized ).not.toContain( '<strong>' );
		expect( serialized ).not.toContain( 'data-suggestion' );

		await expect( summaries ).toHaveCount( 0 );
	} );

	// --- Structural suggestions ----------------------------------------------

	test( 'undo withdraws a block-removal suggestion without spawning new ones', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Keep me' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Remove me' },
		} );

		await switchIntent( page, 'Suggesting' );

		const doomed = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Remove me' } );
		await doomed.click();
		// Attach the auto-save listener before the edit starts the debounce.
		const suggestionSaved = suggestionSavedPromise( page );
		await editor.clickBlockOptionsMenuItem( 'Delete' );

		await expect( doomed ).toHaveClass( /is-suggestion-pending-remove/ );
		await suggestionSaved;
		const summaries = await openSuggestionSummaries( page );
		await expect( summaries ).toHaveCount( 1 );

		await pageUtils.pressKeys( 'primary+z' );

		// The block sheds its pending-remove treatment and the note goes;
		// the document is back to its pre-suggestion state.
		await expect( doomed ).toBeVisible();
		await expect( doomed ).not.toHaveClass(
			/is-suggestion-pending-remove/
		);
		await expect( summaries ).toHaveCount( 0 );
		const serialized = await editor.getEditedPostContent();
		expect( serialized ).toContain( 'Remove me' );
		expect( serialized ).not.toContain( '"suggestion"' );
	} );

	test( 'undo withdraws a block-insertion suggestion without spawning a removal', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Existing paragraph' },
		} );

		await switchIntent( page, 'Suggesting' );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first()
			.click();
		await page.keyboard.press( 'End' );
		// Attach the auto-save listener before the edit starts the debounce.
		const suggestionSaved = suggestionSavedPromise( page );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'Brand new suggested paragraph' );

		const inserted = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.nth( 1 );
		await expect( inserted ).toHaveClass( /is-suggestion-pending-insert/ );
		await suggestionSaved;
		const summaries = await openSuggestionSummaries( page );
		await expect( summaries ).toHaveCount( 1 );

		// A structural suggestion withdraws as one unit: a single undo takes
		// back the whole insertion (block and typed content together), and
		// must not be re-captured as a removal suggestion.
		await pageUtils.pressKeys( 'primary+z' );

		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Paragraph' } )
		).toHaveCount( 1 );
		await expect( summaries ).toHaveCount( 0 );
		const serialized = await editor.getEditedPostContent();
		expect( serialized ).not.toContain( 'Brand new suggested paragraph' );
		expect( serialized ).toContain( 'Existing paragraph' );
		expect( serialized ).not.toContain( '"suggestion"' );
	} );

	test( 'undo withdraws a block-move suggestion and restores the order', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'First paragraph' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Second paragraph' },
		} );

		await switchIntent( page, 'Suggesting' );

		const mover = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'First paragraph' } );
		// Select via the store: the freshly-inserted second block's floating
		// toolbar hovers over the first paragraph and intercepts a raw click.
		await editor.selectBlocks( mover );
		// Attach the auto-save listener before the edit starts the debounce.
		const suggestionSaved = suggestionSavedPromise( page );
		await editor.clickBlockToolbarButton( 'Move down' );

		await expect( mover ).toHaveClass( /is-suggestion-pending-move/ );
		await suggestionSaved;
		const summaries = await openSuggestionSummaries( page );
		await expect( summaries ).toHaveCount( 1 );

		await pageUtils.pressKeys( 'primary+z' );

		// Original order restored; treatment, ghost, and note all gone —
		// and no counter-move suggestion captured for the way back.
		await expect( mover ).not.toHaveClass( /is-suggestion-pending-move/ );
		await expect(
			editor.canvas.locator( '.is-suggestion-move-ghost' )
		).toHaveCount( 0 );
		await expect( summaries ).toHaveCount( 0 );
		const serialized = await editor.getEditedPostContent();
		expect( serialized.indexOf( 'First paragraph' ) ).toBeLessThan(
			serialized.indexOf( 'Second paragraph' )
		);
		expect( serialized ).not.toContain( '"suggestion"' );
	} );

	/*
	 * Removing a block that is suggested to move replaces the move. Undoing
	 * the removal brings the move back, so its note has to come back too,
	 * or the block is left marked with a move nobody can accept or reject.
	 */
	test( 'undo after removing a moved block brings the move back with its note', async ( {
		editor,
		page,
		pageUtils,
		requestUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'First paragraph' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Second paragraph' },
		} );

		await switchIntent( page, 'Suggesting' );

		const mover = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'First paragraph' } );
		await editor.selectBlocks( mover );
		const moveSaved = suggestionSavedPromise( page );
		await editor.clickBlockToolbarButton( 'Move down' );
		await expect( mover ).toHaveClass( /is-suggestion-pending-move/ );
		const { id: moveNoteId } = await ( await moveSaved ).json();

		await editor.selectBlocks( mover );
		const removalSaved = suggestionSavedPromise( page );
		await editor.clickBlockOptionsMenuItem( 'Delete' );
		await expect( mover ).toHaveClass( /is-suggestion-pending-remove/ );
		await removalSaved;
		const summaries = await openSuggestionSummaries( page );
		await expect( summaries ).toHaveText( [ /^Remove block:/ ] );

		await pageUtils.pressKeys( 'primary+z' );

		// The removal's note goes, the move's comes back.
		await expect( mover ).toHaveClass( /is-suggestion-pending-move/ );
		await expect( summaries ).toHaveText( [ /^Move block:/ ] );
		await expect
			.poll(
				async () =>
					(
						await requestUtils.rest( {
							path: `/wp/v2/comments/${ moveNoteId }`,
							params: { context: 'edit' },
						} )
					).status
			)
			.toBe( 'hold' );
	} );

	// --- Attribute suggestions -----------------------------------------------

	test( 'undo cancels a pending attribute suggestion', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { content: 'My Heading', level: 2 },
		} );

		await switchIntent( page, 'Suggesting' );

		const heading = editor.canvas
			.getByRole( 'document', { name: 'Block: Heading' } )
			.first();
		await heading.click();
		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: /^Heading 2$/ } )
			.click();
		// Attach the auto-save listener before the edit starts the debounce.
		const suggestionSaved = suggestionSavedPromise( page );
		await page.getByRole( 'menuitem', { name: /^Heading 3/ } ).click();
		await suggestionSaved;
		const summaries = await openSuggestionSummaries( page );
		await expect( summaries ).toHaveCount( 1 );

		// The proposed level lives in the suggestion overlay (the real store
		// already sits at baseline), so undo cancels the suggestion itself.
		await pageUtils.pressKeys( 'primary+z' );

		await expect( summaries ).toHaveCount( 0 );
		await expect( heading ).toHaveJSProperty( 'tagName', 'H2' );
		const serialized = await editor.getEditedPostContent();
		expect( serialized ).not.toContain( '"level":3' );
	} );

	// --- Stacking ---------------------------------------------------------------

	test( 'repeated undo withdraws suggestions newest-first', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Alpha' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Beta' },
		} );

		await switchIntent( page, 'Suggesting' );

		// Suggestion 1: append text to the first paragraph. Select via the
		// store first: the freshly-inserted second block's floating toolbar
		// hovers over the first paragraph and intercepts a raw click.
		const alpha = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Alpha' } );
		await editor.selectBlocks( alpha );
		await alpha.click();
		await page.keyboard.press( 'End' );
		await page.keyboard.type( ' one' );
		await expect(
			alpha.locator( `${ SUGGESTION_MARK }[data-suggestion-type="add"]` )
		).toHaveAttribute( 'data-suggestion-id', /\d/ );

		// Suggestion 2: remove the second paragraph.
		const beta = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Beta' } );
		await beta.click();
		const suggestionSaved = suggestionSavedPromise( page );
		await editor.clickBlockOptionsMenuItem( 'Delete' );
		await expect( beta ).toHaveClass( /is-suggestion-pending-remove/ );
		await suggestionSaved;

		const summaries = await openSuggestionSummaries( page );
		await expect( summaries ).toHaveCount( 2 );

		// First undo withdraws the newest suggestion (the removal)…
		await pageUtils.pressKeys( 'primary+z' );
		await expect( beta ).not.toHaveClass( /is-suggestion-pending-remove/ );
		await expect( summaries ).toHaveCount( 1 );
		await expect(
			alpha.locator( `${ SUGGESTION_MARK }[data-suggestion-type="add"]` )
		).toBeVisible();

		// …the second one withdraws the typed addition.
		await pageUtils.pressKeys( 'primary+z' );
		await expect( alpha ).toHaveText( 'Alpha' );
		await expect( summaries ).toHaveCount( 0 );
		const serialized = await editor.getEditedPostContent();
		expect( serialized ).not.toContain( 'data-suggestion' );
		expect( serialized ).not.toContain( '"suggestion"' );
	} );

	test( 'undo unwinds a block insertion and a block removal in the order they were made', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Alpha' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Beta' },
		} );

		await switchIntent( page, 'Suggesting' );

		// Suggestion 1: a brand new block after the first paragraph.
		const alpha = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Alpha' } );
		await editor.selectBlocks( alpha );
		await alpha.click();
		await page.keyboard.press( 'End' );
		const insertSaved = suggestionSavedPromise( page );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'Gamma' );
		const inserted = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Gamma' } );
		await expect( inserted ).toHaveClass( /is-suggestion-pending-insert/ );
		await insertSaved;

		// Suggestion 2: remove the last paragraph.
		const beta = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Beta' } );
		await beta.click();
		const removeSaved = suggestionSavedPromise( page );
		await editor.clickBlockOptionsMenuItem( 'Delete' );
		await expect( beta ).toHaveClass( /is-suggestion-pending-remove/ );
		await removeSaved;

		const summaries = await openSuggestionSummaries( page );
		await expect( summaries ).toHaveCount( 2 );

		/*
		 * The removal was the newer action, so it has to come off first - even
		 * though the guard could withdraw the insertion itself while the real
		 * undo stack owns the removal. Unwinding out of order is how a pair of
		 * interacting steps lands the document in a state that never existed.
		 */
		await pageUtils.pressKeys( 'primary+z' );
		await expect( beta ).not.toHaveClass( /is-suggestion-pending-remove/ );
		await expect( inserted ).toHaveClass( /is-suggestion-pending-insert/ );
		await expect( summaries ).toHaveCount( 1 );

		// The insertion goes on the next undo.
		await pageUtils.pressKeys( 'primary+z' );
		await expect( inserted ).toHaveCount( 0 );
		await expect( summaries ).toHaveCount( 0 );
		const serialized = await editor.getEditedPostContent();
		expect( serialized ).toContain( 'Alpha' );
		expect( serialized ).toContain( 'Beta' );
		expect( serialized ).not.toContain( 'Gamma' );
		expect( serialized ).not.toContain( '"suggestion"' );
	} );

	// --- Undo after a review decision ---------------------------------------

	/*
	 * A decision is half editor state and half server state: the block change
	 * lands locally, the note's resolved status lives on the comment and is
	 * shared with every other session. Undo can only reach the first half, so
	 * a decision that sits on the undo stack can be torn apart — the marker
	 * comes back with a note that is already resolved, which renders no
	 * Accept/Reject and leaves the run stuck. These tests pin the invariant
	 * that keeps the halves together: undo never resurrects a decided marker.
	 */
	test( 'undo after accepting an addition reopens its note with the marker', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Hello' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		const suggestionSaved = suggestionSavedPromise( page );
		await page.keyboard.type( ' world' );
		await expect(
			paragraph.locator(
				`${ SUGGESTION_MARK }[data-suggestion-type="add"]`
			)
		).toHaveAttribute( 'data-suggestion-id', /\d/ );
		await suggestionSaved;

		// Review as the post author, outside Suggest mode.
		await switchIntent( page, 'Editing' );
		const sidebar = await decideSuggestion( page, 'Accept' );

		// The proposal is committed: text kept, marker unwrapped.
		await expect( paragraph ).toHaveText( 'Hello world' );
		await expect( paragraph.locator( SUGGESTION_MARK ) ).toHaveCount( 0 );
		await expect(
			sidebar.getByText( 'Accepted', { exact: true } )
		).toBeVisible();

		await pageUtils.pressKeys( 'primary+z' );

		/*
		 * Undo walks the block half of the decision back, so the marker
		 * returns. The note has to come with it: a marker whose note stayed
		 * resolved carries no Accept/Reject and cannot be cleared through the
		 * UI (#73411, F-18). Asserting the marker is BACK also means this can
		 * only pass once the undo has actually been processed.
		 */
		await expect( paragraph.locator( SUGGESTION_MARK ) ).toHaveCount( 1 );
		await expect(
			sidebar.getByRole( 'button', { name: 'Accept suggestion' } )
		).toBeVisible();
		await expect(
			sidebar.getByText( 'Accepted', { exact: true } )
		).toBeHidden();
	} );

	test( 'undo after rejecting an addition reopens its note with the marker', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Hello' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		const suggestionSaved = suggestionSavedPromise( page );
		await page.keyboard.type( ' world' );
		await expect(
			paragraph.locator(
				`${ SUGGESTION_MARK }[data-suggestion-type="add"]`
			)
		).toHaveAttribute( 'data-suggestion-id', /\d/ );
		await suggestionSaved;

		await switchIntent( page, 'Editing' );
		const sidebar = await decideSuggestion( page, 'Reject' );

		// The proposal is withdrawn: the text goes with its marker.
		await expect( paragraph ).toHaveText( 'Hello' );
		await expect( paragraph.locator( SUGGESTION_MARK ) ).toHaveCount( 0 );
		await expect(
			sidebar.getByText( 'Rejected', { exact: true } )
		).toBeVisible();

		await pageUtils.pressKeys( 'primary+z' );

		// See above: the marker and its note are undone together.
		await expect( paragraph ).toHaveText( 'Hello world' );
		await expect( paragraph.locator( SUGGESTION_MARK ) ).toHaveCount( 1 );
		await expect(
			sidebar.getByRole( 'button', { name: 'Reject suggestion' } )
		).toBeVisible();
	} );

	/*
	 * Redo is the other leg of the same invariant. Undo reopened the note
	 * because the marker came back; redo lands the decision again, so the
	 * note has to go back to resolved with it - not be collected as if the
	 * suggestion had been withdrawn, which leaves the change applied and its
	 * note in the trash.
	 */
	test( 'redo after undoing an accepted addition resolves its note again', async ( {
		editor,
		page,
		pageUtils,
		requestUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Hello' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		const suggestionSaved = suggestionSavedPromise( page );
		await page.keyboard.type( ' world' );
		await expect(
			paragraph.locator(
				`${ SUGGESTION_MARK }[data-suggestion-type="add"]`
			)
		).toHaveAttribute( 'data-suggestion-id', /\d/ );
		const { id: noteId } = await ( await suggestionSaved ).json();

		await switchIntent( page, 'Editing' );
		const sidebar = await decideSuggestion( page, 'Accept' );
		await expect( paragraph.locator( SUGGESTION_MARK ) ).toHaveCount( 0 );

		await pageUtils.pressKeys( 'primary+z' );
		await expect( paragraph.locator( SUGGESTION_MARK ) ).toHaveCount( 1 );
		await expect(
			sidebar.getByRole( 'button', { name: 'Accept suggestion' } )
		).toBeVisible();
		await expectNoteReopened( requestUtils, noteId );

		await pageUtils.pressKeys( 'primary+shift+z' );
		await expect( paragraph ).toHaveText( 'Hello world' );
		await expect( paragraph.locator( SUGGESTION_MARK ) ).toHaveCount( 0 );

		const note = await settledNote( requestUtils, noteId );
		expect( note.status ).toBe( 'hold' );
		expect( note.meta._wp_suggestion_status ).toBe( 'applied-unsaved' );
		await expect(
			sidebar.getByText( 'Accepted', { exact: true } )
		).toBeVisible();
	} );

	test( 'redo after undoing a rejected addition resolves its note again', async ( {
		editor,
		page,
		pageUtils,
		requestUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Hello' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		const suggestionSaved = suggestionSavedPromise( page );
		await page.keyboard.type( ' world' );
		await expect(
			paragraph.locator(
				`${ SUGGESTION_MARK }[data-suggestion-type="add"]`
			)
		).toHaveAttribute( 'data-suggestion-id', /\d/ );
		const { id: noteId } = await ( await suggestionSaved ).json();

		await switchIntent( page, 'Editing' );
		const sidebar = await decideSuggestion( page, 'Reject' );
		await expect( paragraph ).toHaveText( 'Hello' );

		await pageUtils.pressKeys( 'primary+z' );
		await expect( paragraph.locator( SUGGESTION_MARK ) ).toHaveCount( 1 );
		await expect(
			sidebar.getByRole( 'button', { name: 'Reject suggestion' } )
		).toBeVisible();
		await expectNoteReopened( requestUtils, noteId );

		await pageUtils.pressKeys( 'primary+shift+z' );
		await expect( paragraph ).toHaveText( 'Hello' );

		const note = await settledNote( requestUtils, noteId );
		expect( note.status ).toBe( 'hold' );
		expect( note.meta._wp_suggestion_status ).toBe( 'rejected-unsaved' );
		await expect(
			sidebar.getByText( 'Rejected', { exact: true } )
		).toBeVisible();
	} );

	/*
	 * Only a redo lands the decision again. Undoing further, past the
	 * suggestion itself, withdraws it, and the note goes the way any
	 * withdrawn suggestion's note does.
	 */
	test( 'undo past a reopened suggestion still withdraws its note', async ( {
		editor,
		page,
		pageUtils,
		requestUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Hello' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		const suggestionSaved = suggestionSavedPromise( page );
		await page.keyboard.type( ' world' );
		await expect(
			paragraph.locator(
				`${ SUGGESTION_MARK }[data-suggestion-type="add"]`
			)
		).toHaveAttribute( 'data-suggestion-id', /\d/ );
		const { id: noteId } = await ( await suggestionSaved ).json();

		await switchIntent( page, 'Editing' );
		const sidebar = await decideSuggestion( page, 'Accept' );
		await expect( paragraph.locator( SUGGESTION_MARK ) ).toHaveCount( 0 );

		await pageUtils.pressKeys( 'primary+z' );
		await expect( paragraph.locator( SUGGESTION_MARK ) ).toHaveCount( 1 );
		await expect(
			sidebar.getByRole( 'button', { name: 'Accept suggestion' } )
		).toBeVisible();
		// Accept shows as soon as the marker is back, before the note is
		// reopened. The second undo is only past a reopened suggestion once
		// that write has landed.
		await expectNoteReopened( requestUtils, noteId );

		await pageUtils.pressKeys( 'primary+z' );
		await expect( paragraph ).toHaveText( 'Hello' );

		// The decision it carried is provisional too, so wait for the trash
		// itself rather than for the note to leave the pending state.
		await expect
			.poll(
				async () =>
					(
						await requestUtils.rest( {
							path: `/wp/v2/comments/${ noteId }`,
							params: { context: 'edit' },
						} )
					).status,
				{ timeout: 10000 }
			)
			.toBe( 'trash' );
	} );

	test( 'redo after undoing an accepted deletion resolves its note again', async ( {
		editor,
		page,
		pageUtils,
		requestUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Hello world' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 6 } );
		const suggestionSaved = suggestionSavedPromise( page );
		await page.keyboard.press( 'Backspace' );
		await expect(
			paragraph.locator(
				`${ SUGGESTION_MARK }[data-suggestion-type="del"]`
			)
		).toHaveAttribute( 'data-suggestion-id', /\d/ );
		const { id: noteId } = await ( await suggestionSaved ).json();

		await switchIntent( page, 'Editing' );
		const sidebar = await decideSuggestion( page, 'Accept' );
		await expect( paragraph ).toHaveText( 'Hello' );

		await pageUtils.pressKeys( 'primary+z' );
		await expect( paragraph.locator( SUGGESTION_MARK ) ).toHaveCount( 1 );
		await expect(
			sidebar.getByRole( 'button', { name: 'Accept suggestion' } )
		).toBeVisible();
		await expectNoteReopened( requestUtils, noteId );

		await pageUtils.pressKeys( 'primary+shift+z' );
		await expect( paragraph ).toHaveText( 'Hello' );
		await expect( paragraph.locator( SUGGESTION_MARK ) ).toHaveCount( 0 );

		const note = await settledNote( requestUtils, noteId );
		expect( note.status ).toBe( 'hold' );
		expect( note.meta._wp_suggestion_status ).toBe( 'applied-unsaved' );
		await expect(
			sidebar.getByText( 'Accepted', { exact: true } )
		).toBeVisible();
	} );

	test( 'redo after undoing an accepted block insertion resolves its note again', async ( {
		editor,
		page,
		pageUtils,
		requestUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Existing paragraph' },
		} );

		await switchIntent( page, 'Suggesting' );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first()
			.click();
		await page.keyboard.press( 'End' );
		const suggestionSaved = suggestionSavedPromise( page );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'Inserted' );
		const inserted = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Inserted' } );
		await expect( inserted ).toHaveClass( /is-suggestion-pending-insert/ );
		const { id: noteId } = await ( await suggestionSaved ).json();

		await switchIntent( page, 'Editing' );
		const sidebar = await decideSuggestion( page, 'Accept' );
		await expect( inserted ).not.toHaveClass(
			/is-suggestion-pending-insert/
		);

		await pageUtils.pressKeys( 'primary+z' );
		await expect( inserted ).toHaveClass( /is-suggestion-pending-insert/ );
		await expect(
			sidebar.getByRole( 'button', { name: 'Accept suggestion' } )
		).toBeVisible();
		await expectNoteReopened( requestUtils, noteId );

		await pageUtils.pressKeys( 'primary+shift+z' );
		await expect( inserted ).toBeVisible();
		await expect( inserted ).not.toHaveClass(
			/is-suggestion-pending-insert/
		);

		const note = await settledNote( requestUtils, noteId );
		expect( note.status ).toBe( 'hold' );
		expect( note.meta._wp_suggestion_status ).toBe( 'applied-unsaved' );
		await expect(
			sidebar.getByText( 'Accepted', { exact: true } )
		).toBeVisible();
	} );

	test( 'redo after undoing an accepted block removal resolves its note again', async ( {
		editor,
		page,
		pageUtils,
		requestUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Keep me' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Remove me' },
		} );

		await switchIntent( page, 'Suggesting' );

		const doomed = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Remove me' } );
		await doomed.click();
		const suggestionSaved = suggestionSavedPromise( page );
		await editor.clickBlockOptionsMenuItem( 'Delete' );
		await expect( doomed ).toHaveClass( /is-suggestion-pending-remove/ );
		const { id: noteId } = await ( await suggestionSaved ).json();

		await switchIntent( page, 'Editing' );
		const sidebar = await decideSuggestion( page, 'Accept' );
		await expect( doomed ).toHaveCount( 0 );

		await pageUtils.pressKeys( 'primary+z' );
		await expect( doomed ).toHaveClass( /is-suggestion-pending-remove/ );
		await expect(
			sidebar.getByRole( 'button', { name: 'Accept suggestion' } )
		).toBeVisible();
		await expectNoteReopened( requestUtils, noteId );

		await pageUtils.pressKeys( 'primary+shift+z' );
		await expect( doomed ).toHaveCount( 0 );

		const note = await settledNote( requestUtils, noteId );
		expect( note.status ).toBe( 'hold' );
		expect( note.meta._wp_suggestion_status ).toBe( 'applied-unsaved' );
	} );

	test( 'redo after undoing an accepted attribute suggestion resolves its note again', async ( {
		editor,
		page,
		pageUtils,
		requestUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { content: 'My Heading', level: 2 },
		} );

		await switchIntent( page, 'Suggesting' );

		const heading = editor.canvas
			.getByRole( 'document', { name: 'Block: Heading' } )
			.first();
		await heading.click();
		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: /^Heading 2$/ } )
			.click();
		const suggestionSaved = suggestionSavedPromise( page );
		await page.getByRole( 'menuitem', { name: /^Heading 3/ } ).click();
		await expect( heading ).toHaveClass( /is-suggestion-pending/ );
		const { id: noteId } = await ( await suggestionSaved ).json();

		await switchIntent( page, 'Editing' );
		const sidebar = await decideSuggestion( page, 'Accept' );
		await expect( heading ).not.toHaveClass( /is-suggestion-pending/ );
		await expect( heading ).toHaveJSProperty( 'tagName', 'H3' );

		await pageUtils.pressKeys( 'primary+z' );
		await expect( heading ).toHaveClass( /is-suggestion-pending/ );
		await expect(
			sidebar.getByRole( 'button', { name: 'Accept suggestion' } )
		).toBeVisible();
		await expectNoteReopened( requestUtils, noteId );

		await pageUtils.pressKeys( 'primary+shift+z' );
		await expect( heading ).not.toHaveClass( /is-suggestion-pending/ );
		await expect( heading ).toHaveJSProperty( 'tagName', 'H3' );

		const note = await settledNote( requestUtils, noteId );
		expect( note.status ).toBe( 'hold' );
		expect( note.meta._wp_suggestion_status ).toBe( 'applied-unsaved' );
		await expect(
			sidebar.getByText( 'Accepted', { exact: true } )
		).toBeVisible();
	} );

	test( 'undo after rejecting an attribute suggestion takes back the reject alone', async ( {
		editor,
		page,
		pageUtils,
		requestUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { content: 'My Heading', level: 2 },
		} );

		await switchIntent( page, 'Suggesting' );

		const heading = editor.canvas
			.getByRole( 'document', { name: 'Block: Heading' } )
			.first();
		await heading.click();
		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: /^Heading 2$/ } )
			.click();
		const suggestionSaved = suggestionSavedPromise( page );
		await page.getByRole( 'menuitem', { name: /^Heading 3/ } ).click();
		await expect( heading ).toHaveClass( /is-suggestion-pending/ );
		const { id: noteId } = await ( await suggestionSaved ).json();

		// An edit made before the decision, in a block of its own.
		await switchIntent( page, 'Editing' );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Added while reviewing' },
		} );
		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Added while reviewing' } );

		const sidebar = await decideSuggestion( page, 'Reject' );
		await expect( heading ).not.toHaveClass( /is-suggestion-pending/ );

		// The reject is its own undo level: the earlier edit stays, and the
		// proposal comes back with its note awaiting a decision.
		await pageUtils.pressKeys( 'primary+z' );
		await expect( heading ).toHaveClass( /is-suggestion-pending/ );
		await expect( paragraph ).toBeVisible();
		await expect(
			sidebar.getByRole( 'button', { name: 'Reject suggestion' } )
		).toBeVisible();
		await expectNoteReopened( requestUtils, noteId );

		await pageUtils.pressKeys( 'primary+shift+z' );
		await expect( heading ).not.toHaveClass( /is-suggestion-pending/ );
		await expect( heading ).toHaveJSProperty( 'tagName', 'H2' );

		const note = await settledNote( requestUtils, noteId );
		expect( note.status ).toBe( 'hold' );
		expect( note.meta._wp_suggestion_status ).toBe( 'rejected-unsaved' );
		await expect(
			sidebar.getByText( 'Rejected', { exact: true } )
		).toBeVisible();
	} );
} );
