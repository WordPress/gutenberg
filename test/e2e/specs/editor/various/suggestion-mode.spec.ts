/**
 * E2E coverage for Suggest mode (#77867). These tests exercise the core
 * suggestion layer: the mode-change snackbar announcement, auto-saving a
 * content edit as a suggestion, routing of block-switcher mutations through
 * the store interceptor, and the empty-inserted-block guard.
 *
 * The inline "golden paths" (typed/deleted text rendered as in-content
 * `<mark class="wp-suggestion-<kind>">` markers) live with the inline-suggestions
 * layer, which owns that rendering.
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
 * settings-region locator the note threads render into. A new suggestion
 * floats beside its block, like a new note, and leaves the sidebar alone.
 *
 * @param {import('@playwright/test').Page} page Playwright page.
 * @return {Promise<import('@playwright/test').Locator>} Sidebar region.
 */
async function openNotesSidebar( page: any ) {
	const allNotesToggle = page
		.getByRole( 'region', { name: 'Editor top bar' } )
		.getByRole( 'button', { name: 'All notes', exact: true } );
	if (
		( await allNotesToggle.getAttribute( 'aria-expanded' ) ) === 'false'
	) {
		await allNotesToggle.click();
	}
	return page.getByRole( 'region', { name: 'Editor settings' } );
}

test.describe( 'Suggestion mode', () => {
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
		await requestUtils.deleteAllUsers();
		await requestUtils.setGutenbergExperiments( [] );
	} );

	test( 'announces the mode change with a snackbar', async ( { page } ) => {
		// The mode change also fires an a11y live-region announcement
		// carrying the same text, so scope to the snackbar list to avoid a
		// strict-mode match on both the snackbar and the live region.
		const snackbarList = page.locator( '.components-snackbar-list' );

		await switchIntent( page, 'Suggesting' );
		await expect(
			snackbarList.getByText( "You're suggesting" )
		).toBeVisible();

		await switchIntent( page, 'Editing' );
		await expect(
			snackbarList.getByText( "You're editing" )
		).toBeVisible();
	} );

	test( 'auto-saves a content edit as a suggestion', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Original content' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		await page.keyboard.type( ' plus suggested' );

		// Option B: the typed addition lives in content wrapped in a
		// `wp-suggestion` add marker (stripped only at the front end until
		// accepted), so it round-trips through the serialized post.
		await expect( paragraph ).toContainText(
			'Original content plus suggested'
		);

		// The addition's `data-suggestion-id` is minted by the note comment
		// created during typing, and the marker is only written once that id
		// resolves — so a populated id is race-free proof the suggestion
		// auto-saved. (Unlike `waitForResponse`, which can't catch a POST that
		// already landed while the text was being typed.) Typing routes
		// through the inline-marker path, which bypasses the overlay, so the
		// block doesn't take the overlay-only `is-suggestion-pending` bracket.
		const marker = paragraph.locator( 'mark.wp-suggestion-add' );
		await expect( marker ).toContainText( 'plus suggested' );
		await expect( marker ).toHaveAttribute( 'data-suggestion-id', /\d/ );

		const serialized = await editor.getEditedPostContent();
		expect( serialized ).toContain( 'Original content' );
		expect( serialized ).toContain( 'data-suggestion-type="add"' );
		expect( serialized ).toContain( 'plus suggested' );
	} );

	test( 'add — golden path: typed text becomes an in-content add marker', async ( {
		editor,
		page,
	} ) => {
		// Golden-path text addition (Option B): typing in Suggest mode wraps
		// the new run in an in-content `core/suggestion` add marker rather
		// than diverting it to the overlay. The marker is visible immediately
		// (no blur needed) and the proposed text lives in the serialized post
		// content, stripped only at the front end until accepted.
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

		// The note is created asynchronously, then the marker is written.
		await expect(
			paragraph.locator( 'mark.wp-suggestion-add' )
		).toContainText( 'world' );

		// The proposed text now lives in content as a marker (Option B), so
		// it round-trips through the serialized post — unlike the old overlay.
		const serialized = await editor.getEditedPostContent();
		expect( serialized ).toContain( 'data-suggestion-type="add"' );
		expect( serialized ).toContain( 'Hello' );
	} );

	test( 'add — undo removes the typed marker', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		/*
		 * Typing in Suggest mode writes the add marker via
		 * updateBlockAttributes, so it participates in the editor undo stack
		 * like any attribute edit. Undo must remove the marker (and its
		 * proposed text) from content without crashing the editor; the
		 * orphaned backing note is trashed by SuggestionNoteGC (covered in
		 * suggestion-mode-undo.spec.ts). Redo restores the marker, and the
		 * garbage collector restores the note along with it.
		 */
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
		// A single character keeps the marker write to one attribute update.
		await page.keyboard.type( '!' );

		const marker = paragraph.locator( 'mark.wp-suggestion-add' );
		// The marker is only written once the async note id resolves, so a
		// populated id means the write (the undo step under test) landed.
		await expect( marker ).toHaveAttribute( 'data-suggestion-id', /\d/ );

		await pageUtils.pressKeys( 'primary+z' );

		// The marker and its proposed text are gone from content…
		await expect( marker ).toHaveCount( 0 );
		await expect( paragraph ).toHaveText( 'Hello' );
		const serializedAfterUndo = await editor.getEditedPostContent();
		expect( serializedAfterUndo ).not.toContain( 'data-suggestion-id' );

		// …and redo restores the marker with its proposed text (the note is
		// restored with it by SuggestionNoteGC).
		await pageUtils.pressKeys( 'primaryShift+z' );
		await expect( marker ).toHaveAttribute( 'data-suggestion-id', /\d/ );
		await expect( paragraph ).toHaveText( 'Hello!' );
	} );

	test( 'add — the note summarizes the addition as "Add: …", not the generic attribute line', async ( {
		editor,
		page,
	} ) => {
		// Regression: an inline addition created by typing produces an
		// `inline-suggestion` operation that carries no before/after text (the
		// proposed words live in the in-content marker, not the payload). The
		// sidebar summary used to fall through to the generic attribute branch
		// and label the note with the attribute name; it should read like a Google
		// Docs review note — Add: "new text".
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'This is your first post.' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		// Place the caret before "This" and type the suggested addition.
		await page.keyboard.press( 'Home' );
		await page.keyboard.type( 'new text' );

		// The addition is wrapped in an in-content add marker. Its
		// `data-suggestion-id` is minted by the note comment created during
		// typing, so reaching this point means the suggestion already exists —
		// no separate auto-save wait is needed for the inline path.
		await expect(
			paragraph.locator( 'mark.wp-suggestion-add' )
		).toContainText( 'new text' );

		// Open the notes sidebar and read the suggestion's summary line.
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

		const summary = page
			.getByRole( 'region', { name: 'Editor settings' } )
			.locator( '.editor-collab-sidebar-panel__suggestion-summary' );
		await expect( summary ).toBeVisible();
		await expect( summary ).toContainText( 'Add:' );
		await expect( summary ).toContainText( 'new text' );
		await expect( summary ).not.toContainText( 'Change:' );
	} );

	test( 'add — a whitespace-only addition summarizes as "Add: …", not the generic attribute line', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Regression: inserting only whitespace in Suggest mode resolves to a
		// marker whose text is all spaces. The summary required the resolved
		// text to survive a `trim()` (and then collapsed its whitespace), so a
		// pure-whitespace edit fell back to the generic attribute line instead of
		// quoting the added spaces.
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Wordone.' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		// Place the caret between "Word" and "one." and type only spaces.
		await page.keyboard.press( 'Home' );
		await pageUtils.pressKeys( 'ArrowRight', { times: 4 } );
		await page.keyboard.type( '   ' );

		// The spaces are wrapped in an in-content add marker whose
		// `data-suggestion-id` is minted by the note comment created during
		// typing — its presence proves the suggestion already saved.
		await expect(
			paragraph.locator( 'mark.wp-suggestion-add' )
		).toHaveAttribute( 'data-suggestion-id', /\d/ );

		// Open the notes sidebar and read the suggestion's summary line.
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

		const summary = page
			.getByRole( 'region', { name: 'Editor settings' } )
			.locator( '.editor-collab-sidebar-panel__suggestion-summary' );
		await expect( summary ).toBeVisible();
		await expect( summary ).toContainText( 'Add:' );
		await expect( summary ).not.toContainText( 'Change:' );
	} );

	/*
	 * #73411 finding F-06. Typing back inside a pending addition used to insert
	 * a marker with a FRESH id at the caret, splitting the enclosing marker into
	 * two disjoint `<mark>` elements sharing one id — `add:41:"ADD"`,
	 * `add:42:"XX"`, `add:41:"ED"` — backed by two notes that both claimed the
	 * typed characters (note 41 summarised `Add: "ADDXXED"` because it reads
	 * across its fragments, note 42 `Add: "XX"`). Accepting one while rejecting
	 * the other kept the new text and dropped the text it was typed into. The
	 * addition now grows the marker already under the caret.
	 */
	test( 'add — typing inside your own pending addition extends that marker, not a second one', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Hello ' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		await page.keyboard.type( 'ADDED' );

		const markers = paragraph.locator( 'mark.wp-suggestion-add' );
		await expect( markers ).toHaveText( [ 'ADDED' ] );
		const firstId = ( await markers.getAttribute( 'data-suggestion-id' ) )!;
		expect( firstId ).toMatch( /\d/ );

		/*
		 * Put the caret between "ADD" and "ED", inside the author's own
		 * pending addition. Placed as a DOM range rather than with ArrowLeft:
		 * rich-text absorbs the first presses at a format boundary, so the
		 * number of keystrokes needed to reach a given character is not fixed.
		 */
		await markers.first().evaluate( ( mark ) => {
			const doc = mark.ownerDocument;
			// The marker wraps its text in the editor-only a11y role element,
			// so walk to the text node itself.
			const text = doc
				.createTreeWalker( mark, NodeFilter.SHOW_TEXT )
				.nextNode();
			const range = doc.createRange();
			range.setStart( text!, 3 );
			range.collapse( true );
			const selection = doc.getSelection()!;
			selection.removeAllRanges();
			selection.addRange( range );
		} );
		// Wait for the store to agree with the DOM caret: while it lags, a
		// re-render would re-apply the stale selection and snap the caret back
		// to the end of the marker.
		await expect
			.poll( () =>
				page.evaluate(
					() =>
						window.wp.data
							.select( 'core/block-editor' )
							.getSelectionStart().offset
				)
			)
			.toBe( 9 );

		await page.keyboard.type( 'XX' );

		// One marker, still the original note's id, holding the whole run.
		await expect( markers ).toHaveText( [ 'ADDXXED' ] );
		await expect( markers ).toHaveAttribute(
			'data-suggestion-id',
			firstId
		);
		await expect( paragraph ).toHaveText( 'Hello ADDXXED' );

		// The serialized post carries one marker and one id, so no second note
		// claims the typed characters.
		const serialized = await editor.getEditedPostContent();
		expect( serialized.match( /data-suggestion-id="\d+"/g ) ).toEqual( [
			`data-suggestion-id="${ firstId }"`,
		] );

		// And the sidebar lists exactly one suggestion for the run.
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
		const summaries = page
			.getByRole( 'region', { name: 'Editor settings' } )
			.locator( '.editor-collab-sidebar-panel__suggestion-summary' );
		await expect( summaries ).toHaveCount( 1 );
		await expect( summaries.first() ).toContainText( 'ADDXXED' );
	} );

	test.describe( 'leaving a run before its note resolves', () => {
		/*
		 * Holds every note POST until the returned function is called, so the
		 * caret can move while the first keystroke's note is still in flight
		 * without depending on server timing.
		 */
		async function holdNotePosts( page: any ) {
			let release = () => {};
			const gate = new Promise< void >( ( resolve ) => {
				release = resolve;
			} );
			await page.route(
				/\/wp\/v2\/comments(\?|$)/,
				async ( route: any ) => {
					if ( route.request().method() === 'POST' ) {
						await gate;
					}
					await route.continue();
				}
			);
			return release;
		}

		async function setUpHeadingAndParagraph( editor: any, page: any ) {
			await editor.insertBlock( {
				name: 'core/heading',
				attributes: { content: 'Heading', level: 2 },
			} );
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: 'Paragraph' },
			} );
			await switchIntent( page, 'Suggesting' );
			// The selected block's toolbar covers the top of the heading.
			await page.evaluate( () => {
				window.wp.data
					.dispatch( 'core/block-editor' )
					.clearSelectedBlock();
			} );
			return {
				heading: editor.canvas.getByRole( 'document', {
					name: 'Block: Heading',
				} ),
				paragraph: editor.canvas.getByRole( 'document', {
					name: 'Block: Paragraph',
				} ),
			};
		}

		test( 'clicking another block keeps the typed run in the first block', async ( {
			editor,
			page,
		} ) => {
			const { heading, paragraph } = await setUpHeadingAndParagraph(
				editor,
				page
			);
			const release = await holdNotePosts( page );

			await heading.click( { position: { x: 10, y: 10 } } );
			await page.keyboard.press( 'End' );
			const posted = page.waitForRequest(
				( request: any ) =>
					/\/wp\/v2\/comments(\?|$)/.test( request.url() ) &&
					request.method() === 'POST'
			);
			await page.keyboard.type( ' A' );
			await posted;
			await paragraph.click();
			release();

			const marker = heading.locator( 'mark.wp-suggestion-add' );
			await expect( marker ).toHaveText( ' A' );
			await expect( marker ).toHaveAttribute(
				'data-suggestion-id',
				/\d/
			);
			await expect( heading ).toHaveText( 'Heading A' );
			await expect( paragraph ).toHaveText( 'Paragraph' );
			await expect( paragraph.locator( 'mark' ) ).toHaveCount( 0 );
			// The caret stays where the user went rather than jumping back.
			await expect(
				editor.canvas.getByRole( 'document', {
					name: 'Block: Paragraph',
				} )
			).toHaveClass( /is-selected/ );
		} );

		test( 'pressing Enter splits after the typed run', async ( {
			editor,
			page,
		} ) => {
			const { paragraph } = await setUpHeadingAndParagraph(
				editor,
				page
			);
			const release = await holdNotePosts( page );

			await paragraph.click();
			await page.keyboard.press( 'End' );
			const posted = page.waitForRequest(
				( request: any ) =>
					/\/wp\/v2\/comments(\?|$)/.test( request.url() ) &&
					request.method() === 'POST'
			);
			await page.keyboard.type( ' tail' );
			await posted;
			await page.keyboard.press( 'Enter' );
			await page.keyboard.type( 'next' );
			release();

			const paragraphs = editor.canvas.getByRole( 'document', {
				name: 'Block: Paragraph',
			} );
			await expect( paragraphs ).toHaveCount( 2 );
			const head = paragraphs.first();
			const marker = head.locator( 'mark.wp-suggestion-add' );
			await expect( marker ).toHaveText( ' tail' );
			await expect( marker ).toHaveAttribute(
				'data-suggestion-id',
				/\d/
			);
			await expect( head ).toHaveText( 'Paragraph tail' );
			const tail = paragraphs.nth( 1 );
			await expect( tail ).toHaveText( 'next' );
			await expect( tail ).toHaveClass( /is-suggestion-pending-insert/ );
		} );

		test( 'typing in another block captures both runs in their own blocks', async ( {
			editor,
			page,
		} ) => {
			const { heading, paragraph } = await setUpHeadingAndParagraph(
				editor,
				page
			);
			const release = await holdNotePosts( page );

			await heading.click( { position: { x: 10, y: 10 } } );
			await page.keyboard.press( 'End' );
			const posted = page.waitForRequest(
				( request: any ) =>
					/\/wp\/v2\/comments(\?|$)/.test( request.url() ) &&
					request.method() === 'POST'
			);
			await page.keyboard.type( 'A' );
			await posted;
			await paragraph.click();
			await page.keyboard.press( 'End' );
			await page.keyboard.type( 'BC' );
			release();

			const headingMarker = heading.locator( 'mark.wp-suggestion-add' );
			const paragraphMarker = paragraph.locator(
				'mark.wp-suggestion-add'
			);
			await expect( headingMarker ).toHaveText( 'A' );
			await expect( paragraphMarker ).toHaveText( 'BC' );
			await expect( heading ).toHaveText( 'HeadingA' );
			await expect( paragraph ).toHaveText( 'ParagraphBC' );
			await expect( headingMarker ).toHaveAttribute(
				'data-suggestion-id',
				/\d/
			);
			await expect( paragraphMarker ).toHaveAttribute(
				'data-suggestion-id',
				/\d/
			);
			// Two notes, one per block.
			const ids = await editor.canvas
				.locator(
					'mark:is(.wp-suggestion-add, .wp-suggestion-del, .wp-suggestion-format)'
				)
				.evaluateAll( ( marks: Element[] ) =>
					marks.map( ( mark ) =>
						mark.getAttribute( 'data-suggestion-id' )
					)
				);
			expect( new Set( ids ).size ).toBe( 2 );
		} );

		test( 'a Backspace keeps its del marker when typing moves to another block', async ( {
			editor,
			page,
		} ) => {
			const { heading, paragraph } = await setUpHeadingAndParagraph(
				editor,
				page
			);
			const release = await holdNotePosts( page );

			await heading.click( { position: { x: 10, y: 10 } } );
			await page.keyboard.press( 'End' );
			const posted = page.waitForRequest(
				( request: any ) =>
					/\/wp\/v2\/comments(\?|$)/.test( request.url() ) &&
					request.method() === 'POST'
			);
			await page.keyboard.press( 'Backspace' );
			await posted;
			await paragraph.click();
			await page.keyboard.press( 'End' );
			await page.keyboard.type( 'BC' );
			release();

			await expect(
				heading.locator( 'mark.wp-suggestion-del' )
			).toHaveText( 'g' );
			await expect( heading ).toHaveText( 'Heading' );
			await expect(
				paragraph.locator( 'mark.wp-suggestion-add' )
			).toHaveText( 'BC' );
			await expect( paragraph ).toHaveText( 'ParagraphBC' );
		} );
	} );

	test( 'delete — golden path: deleting a selection becomes an in-content del marker', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Golden-path text deletion (Option B): selecting a run and pressing
		// Backspace wraps it in a `del` marker in content instead of removing
		// it. The text survives (struck through) until the suggestion is
		// accepted, and the marker is visible immediately.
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
		// Select "world" (five characters) then delete.
		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 5 } );
		await page.keyboard.press( 'Backspace' );

		await expect(
			paragraph.locator( 'mark.wp-suggestion-del' )
		).toContainText( 'world' );

		// Deletion keeps the text until the suggestion is accepted.
		await expect( paragraph ).toContainText( 'Hello world' );
	} );

	test( 'type-over: replacing a selection is one Replace suggestion', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Typing over a selection proposes one replacement, as Google Docs
		// does: the new text ahead of the struck-through old text, both
		// owned by a single note (#73411).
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
		await page.keyboard.type( 'planet' );

		const added = paragraph.locator( 'mark.wp-suggestion-add' );
		const deleted = paragraph.locator( 'mark.wp-suggestion-del' );
		await expect( added ).toHaveText( 'planet' );
		await expect( deleted ).toHaveText( 'world' );
		await expect( paragraph ).toHaveText( 'Hello planetworld' );

		// One note id carried by both halves.
		const id = await added.getAttribute( 'data-suggestion-id' );
		expect( id ).toMatch( /\d/ );
		await expect( deleted ).toHaveAttribute( 'data-suggestion-id', id! );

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
		const summaries = page
			.getByRole( 'region', { name: 'Editor settings' } )
			.locator( '.editor-collab-sidebar-panel__suggestion-summary' );
		await expect( summaries ).toHaveCount( 1 );
		await expect( summaries ).toContainText( 'Replace:' );
		await expect( summaries ).toContainText( '“world” → “planet”' );
	} );

	test( 'type-over: accepting the Replace suggestion applies both halves', async ( {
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
		await page.keyboard.type( 'planet' );
		await expect(
			paragraph.locator( 'mark.wp-suggestion-add' )
		).toHaveAttribute( 'data-suggestion-id', /\d/ );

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
		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Accept suggestion' } )
			.click();

		await expect( paragraph ).toHaveText( 'Hello planet' );
		await expect(
			paragraph.locator(
				'mark:is(.wp-suggestion-add, .wp-suggestion-del, .wp-suggestion-format)'
			)
		).toHaveCount( 0 );
	} );

	test( 'type-over: rejecting the Replace suggestion restores the text', async ( {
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
		await page.keyboard.type( 'planet' );
		await expect(
			paragraph.locator( 'mark.wp-suggestion-add' )
		).toHaveAttribute( 'data-suggestion-id', /\d/ );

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
		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Reject suggestion' } )
			.click();

		await expect( paragraph ).toHaveText( 'Hello world' );
		await expect(
			paragraph.locator(
				'mark:is(.wp-suggestion-add, .wp-suggestion-del, .wp-suggestion-format)'
			)
		).toHaveCount( 0 );
	} );

	test( 'Backspace corrects a typo in your own pending addition', async ( {
		editor,
		page,
	} ) => {
		// A suggester has to be able to fix what they are typing. Backspace
		// over their own proposed text removes it rather than being refused
		// as an edit inside an existing suggestion (#73411).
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
		await page.keyboard.type( ' wrold' );

		const added = paragraph.locator( 'mark.wp-suggestion-add' );
		await expect( added ).toHaveText( ' wrold' );
		await expect( added ).toHaveAttribute( 'data-suggestion-id', /\d/ );

		await page.keyboard.press( 'Backspace' );
		await page.keyboard.press( 'Backspace' );
		await page.keyboard.press( 'Backspace' );
		await page.keyboard.press( 'Backspace' );
		await page.keyboard.type( 'orld' );

		await expect( added ).toHaveCount( 1 );
		await expect( added ).toHaveText( ' world' );
		await expect( paragraph ).toHaveText( 'Hello world' );
		await expect(
			paragraph.locator( 'mark.wp-suggestion-del' )
		).toHaveCount( 0 );
	} );

	test( 'type-over inside your own pending addition revises that marker', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Fixing a typo by selecting it and typing over it is a revision of
		// the suggester's own proposal, not an edit overlapping someone
		// else's suggestion (#73411).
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
		await page.keyboard.type( ' wrold' );

		const added = paragraph.locator( 'mark.wp-suggestion-add' );
		await expect( added ).toHaveText( ' wrold' );
		await expect( added ).toHaveAttribute( 'data-suggestion-id', /\d/ );
		const id = await added.getAttribute( 'data-suggestion-id' );

		// Select "ro" and type over it. A collapsed arrow at the marker's
		// edge only steps through its formats, so select "rold", collapse to
		// its start and extend from there.
		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 4 } );
		await page.keyboard.press( 'ArrowLeft' );
		await pageUtils.pressKeys( 'shift+ArrowRight', { times: 2 } );
		await page.keyboard.type( 'or' );

		await expect( added ).toHaveCount( 1 );
		await expect( added ).toHaveText( ' world' );
		await expect( added ).toHaveAttribute( 'data-suggestion-id', id! );
		await expect( paragraph ).toHaveText( 'Hello world' );
		await expect(
			paragraph.locator( 'mark.wp-suggestion-del' )
		).toHaveCount( 0 );

		// Typing on from the caret keeps growing the same marker.
		await page.keyboard.type( 's' );
		await expect( added ).toHaveText( ' worsld' );
		await expect( added ).toHaveAttribute( 'data-suggestion-id', id! );

		await expect(
			page
				.locator( '.components-snackbar-list' )
				.getByText( 'overlaps a pending suggestion' )
		).toHaveCount( 0 );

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
		const summaries = page
			.getByRole( 'region', { name: 'Editor settings' } )
			.locator( '.editor-collab-sidebar-panel__suggestion-summary' );
		await expect( summaries ).toHaveCount( 1 );
		await expect( summaries ).toContainText( 'Add:' );
		await expect( summaries ).toContainText( 'worsld' );
	} );

	test( 'type-over straddling your own pending addition becomes one Replace', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// A selection covering original text and part of the suggester's own
		// addition: the original part is proposed for deletion and the typed
		// text replaces the selected part of the addition, all under the one
		// note (#73411).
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
		await page.keyboard.type( ' wrold' );

		const added = paragraph.locator( 'mark.wp-suggestion-add' );
		const deleted = paragraph.locator( 'mark.wp-suggestion-del' );
		await expect( added ).toHaveText( ' wrold' );
		await expect( added ).toHaveAttribute( 'data-suggestion-id', /\d/ );
		const id = await added.getAttribute( 'data-suggestion-id' );

		// Select "lo wr": "lo" is original text, " wr" the addition.
		await page.keyboard.press( 'Home' );
		await pageUtils.pressKeys( 'ArrowRight', { times: 3 } );
		await pageUtils.pressKeys( 'shift+ArrowRight', { times: 5 } );
		const saved = suggestionSavedPromise( page );
		await page.keyboard.type( 'p wr' );

		await expect( deleted ).toHaveText( 'lo' );
		await expect( added ).toHaveText( 'p wrold' );
		await expect( deleted ).toHaveAttribute( 'data-suggestion-id', id! );
		await expect( added ).toHaveAttribute( 'data-suggestion-id', id! );
		await expect( paragraph ).toHaveText( 'Hellop wrold' );
		await saved;

		await expect(
			page
				.locator( '.components-snackbar-list' )
				.getByText( 'overlaps a pending suggestion' )
		).toHaveCount( 0 );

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
		const sidebar = page.getByRole( 'region', { name: 'Editor settings' } );
		const summaries = sidebar.locator(
			'.editor-collab-sidebar-panel__suggestion-summary'
		);
		await expect( summaries ).toHaveCount( 1 );
		await expect( summaries ).toContainText( 'Replace:' );
		await expect( summaries ).toContainText( '“lo” → “p wrold”' );

		// The note resolves both halves.
		await sidebar
			.getByRole( 'button', { name: 'Reject suggestion' } )
			.click();
		await expect( paragraph ).toHaveText( 'Hello' );
		await expect(
			paragraph.locator(
				'mark:is(.wp-suggestion-add, .wp-suggestion-del, .wp-suggestion-format)'
			)
		).toHaveCount( 0 );
	} );

	test( 'type-over inside another author’s pending addition nests a replacement', async ( {
		editor,
		page,
		requestUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Hello' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = () =>
			editor.canvas
				.getByRole( 'document', { name: 'Block: Paragraph' } )
				.first();
		await paragraph().click();
		await page.keyboard.press( 'End' );
		await page.keyboard.type( ' wrold' );
		const added = () => paragraph().locator( 'mark.wp-suggestion-add' );
		await expect( added() ).toHaveText( ' wrold' );
		await expect( added() ).toHaveAttribute( 'data-suggestion-id', /\d/ );

		// Hand the marker and its note to another suggester.
		const noteId = Number(
			await added().getAttribute( 'data-suggestion-id' )
		);
		const otherAuthor = await requestUtils.createUser( {
			username: 'othertypeover',
			email: 'other.typeover@example.com',
			password: 'othertypeoverpassword',
			roles: [ 'editor' ],
		} );
		await requestUtils.rest( {
			method: 'PUT',
			path: `/wp/v2/comments/${ noteId }`,
			data: { author: otherAuthor.id },
		} );
		await editor.saveDraft();
		const postId = await page.evaluate( () =>
			window.wp.data.select( 'core/editor' ).getCurrentPostId()
		);
		const post = await requestUtils.rest( {
			path: `/wp/v2/posts/${ postId }`,
			params: { context: 'edit' },
		} );
		await requestUtils.rest( {
			method: 'PUT',
			path: `/wp/v2/posts/${ postId }`,
			data: {
				content: post.content.raw.replace(
					new RegExp(
						`(data-suggestion-id="${ noteId }"[^>]*data-author=")\\d+`
					),
					`$1${ otherAuthor.id }`
				),
			},
		} );
		await page.reload();
		await expect( added() ).toHaveAttribute(
			'data-author',
			String( otherAuthor.id )
		);

		await switchIntent( page, 'Suggesting' );
		await paragraph().click();
		// Select "ro" in "Hello wrold" through the store: arrow keys stop at
		// each marker boundary first.
		await page.evaluate( () => {
			const { select, dispatch } = window.wp.data;
			const [ block ] = select( 'core/block-editor' ).getBlocks();
			dispatch( 'core/block-editor' ).selectionChange(
				block.clientId,
				'content',
				7,
				9
			);
		} );
		await page.keyboard.type( 'o' );

		// The replacement nests inside the other author's addition, which
		// keeps its id and author.
		const outer = paragraph().locator(
			`mark.wp-suggestion-add[data-suggestion-id="${ noteId }"]`
		);
		await expect( outer.first() ).toHaveAttribute(
			'data-author',
			String( otherAuthor.id )
		);
		await expect( outer.locator( 'mark.wp-suggestion-add' ) ).toHaveText(
			'o'
		);
		await expect( outer.locator( 'mark.wp-suggestion-del' ) ).toHaveText(
			'ro'
		);
		await expect(
			( await openNotesSidebar( page ) ).getByText(
				'Inside a suggested addition by othertypeover'
			)
		).toBeVisible();
		await expect(
			page
				.locator( '.components-snackbar-list' )
				.getByText( 'Reply to their suggestion', { exact: false } )
		).toHaveCount( 0 );
	} );

	test( 'Backspace corrects the new text of a type-over', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'This is your first doc' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'Home' );
		await pageUtils.pressKeys( 'ArrowRight', { times: 8 } );
		await pageUtils.pressKeys( 'shift+ArrowRight', { times: 4 } );
		await page.keyboard.type( 'mu' );

		const added = paragraph.locator( 'mark.wp-suggestion-add' );
		await expect( added ).toHaveText( 'mu' );
		await expect( added ).toHaveAttribute( 'data-suggestion-id', /\d/ );

		await page.keyboard.press( 'Backspace' );
		await page.keyboard.type( 'y' );

		await expect( added ).toHaveText( 'my' );
		await expect(
			paragraph.locator( 'mark.wp-suggestion-del' )
		).toHaveText( 'your' );
		await expect( paragraph ).toHaveText( 'This is myyour first doc' );
	} );

	test( 'collapsed delete: Backspace at a caret marks the previous character', async ( {
		editor,
		page,
	} ) => {
		// Backspace with no selection marks the character before the caret
		// for deletion instead of removing it.
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'abcdef' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		await page.keyboard.press( 'Backspace' );

		await expect(
			paragraph.locator( 'mark.wp-suggestion-del' )
		).toContainText( 'f' );
		// The character is kept until accepted.
		await expect( paragraph ).toContainText( 'abcdef' );
	} );

	test( 'collapsed delete: repeated Backspace grows a single del marker', async ( {
		editor,
		page,
	} ) => {
		// Holding/repeating Backspace must not open a new suggestion (and a
		// new note) per keystroke: the first press opens the note and each
		// repeat grows the same marker leftward.
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'abcdef' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		await page.keyboard.press( 'Backspace' );
		await page.keyboard.press( 'Backspace' );
		await page.keyboard.press( 'Backspace' );

		const markers = paragraph.locator( 'mark.wp-suggestion-del' );
		await expect( markers ).toHaveCount( 1 );
		await expect( markers ).toHaveText( 'def' );
		// The text is kept until the suggestion is accepted.
		await expect( paragraph ).toContainText( 'abcdef' );

		// The sidebar summarizes the run as one deletion.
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
		const summaries = page
			.getByRole( 'region', { name: 'Editor settings' } )
			.locator( '.editor-collab-sidebar-panel__suggestion-summary' );
		await expect( summaries ).toHaveCount( 1 );
		await expect( summaries ).toContainText( 'Delete:' );
		await expect( summaries ).toContainText( 'def' );
	} );

	test( 'collapsed delete: repeated Delete grows a single del marker', async ( {
		editor,
		page,
	} ) => {
		// The forward direction has to merge the way Backspace does. A
		// forward-delete run parks the caret at the marker's start, so every
		// repeat aims at a character the previous press already marked —
		// without an explicit merge the second press is refused and the run
		// stalls at one character.
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'abcdef' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'Home' );
		await page.keyboard.press( 'Delete' );

		const markers = paragraph.locator( 'mark.wp-suggestion-del' );
		// Wait for the first press to mint its note before repeating, so the
		// growth path (not the buffered-repeat path) is what is exercised.
		await expect( markers ).toHaveText( 'a' );

		await page.keyboard.press( 'Delete' );
		await page.keyboard.press( 'Delete' );

		await expect( markers ).toHaveCount( 1 );
		await expect( markers ).toHaveText( 'abc' );
		// The text is kept until the suggestion is accepted.
		await expect( paragraph ).toContainText( 'abcdef' );

		// One note for the whole run, not one per keystroke.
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
		const summaries = page
			.getByRole( 'region', { name: 'Editor settings' } )
			.locator( '.editor-collab-sidebar-panel__suggestion-summary' );
		await expect( summaries ).toHaveCount( 1 );
		await expect( summaries ).toContainText( 'Delete:' );
		await expect( summaries ).toContainText( 'abc' );
	} );

	test( 'collapsed delete: a caret moved back to a del marker refuses the keystroke', async ( {
		editor,
		page,
	} ) => {
		// A marker outlives the run that opened it. Moving the caret ends the
		// run without clearing the marker, so the next Backspace aims at a
		// grapheme that is already proposed for deletion. This is the
		// collapsed-caret half of the refusal #81655 added for a straddling
		// selection: falling through would have the browser remove text that
		// only exists as a proposal and destroy the marker holding it.
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'abcdef' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		await page.keyboard.press( 'Backspace' );

		const markers = paragraph.locator( 'mark.wp-suggestion-del' );
		// Wait for the first press to mint its note before repeating.
		await expect( markers ).toHaveText( 'f' );
		await page.keyboard.press( 'Backspace' );
		await expect( markers ).toHaveText( 'ef' );

		// The run parks the caret at the marker's start. End puts it back at
		// the marker's trailing edge, which ends the run - offset 6 against a
		// run that left the caret at 4 - without touching the marker.
		await page.keyboard.press( 'End' );
		await page.keyboard.press( 'Backspace' );

		// The user is told why the edit did not take.
		await expect(
			page
				.locator( '.components-snackbar-list' )
				.getByText( 'overlaps a pending suggestion' )
		).toBeVisible();

		// The marker is intact and no text was removed from the paragraph.
		await expect( markers ).toHaveCount( 1 );
		await expect( markers ).toHaveText( 'ef' );
		await expect( paragraph ).toHaveText( 'abcdef' );
	} );

	test( 'collapsed delete: Backspace over an emoji ZWJ sequence marks the whole grapheme', async ( {
		editor,
		page,
	} ) => {
		// One Backspace at a caret after a 👨‍👩‍👧 family emoji (three emoji
		// joined by zero-width joiners) must mark the whole grapheme — not a
		// single code unit, which would split the sequence and corrupt it.
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Family 👨‍👩‍👧' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		await page.keyboard.press( 'Backspace' );

		const markers = paragraph.locator( 'mark.wp-suggestion-del' );
		await expect( markers ).toHaveCount( 1 );
		await expect( markers ).toHaveText( '👨‍👩‍👧' );
		// The grapheme survives, whole, until the suggestion is accepted.
		await expect( paragraph ).toHaveText( 'Family 👨‍👩‍👧' );
	} );

	test( 'cut — the clipboard still receives the cut text', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Suggest mode intercepts Cmd/Ctrl+X so the removal becomes a del
		// marker, but the copy half of the cut must still happen: pasting
		// elsewhere reproduces the cut text.
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Hello world' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Target' },
		} );

		await switchIntent( page, 'Suggesting' );

		const source = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Hello world' } );
		// Move the block toolbar off the source paragraph before clicking
		// into it — the toolbar of the (selected) second paragraph floats
		// over the first and would intercept the click.
		await editor.selectBlocks( source );
		await source.click();
		await page.keyboard.press( 'End' );
		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 5 } );
		await pageUtils.pressKeys( 'primary+x' );

		// The cut becomes a del marker (the text stays, struck through)…
		await expect(
			source.locator( 'mark.wp-suggestion-del' )
		).toContainText( 'world' );

		// …and the clipboard received the cut text: pasting it into another
		// paragraph proposes it there as an add marker.
		const target = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Target' } );
		await target.click();
		await page.keyboard.press( 'End' );
		await pageUtils.pressKeys( 'primary+v' );
		await expect(
			target.locator( 'mark.wp-suggestion-add' )
		).toContainText( 'world' );
	} );

	test( 'style — golden path: bolding a word wraps the run in one format marker (no duplication)', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Golden-path inline-format change (Option B, Google Docs model):
		// select a word and press Cmd/Ctrl+B, and the run is wrapped in a
		// single in-content `core/suggestion` `format` marker carrying the
		// proposed `<strong>`. The text is shown once — not duplicated into a
		// paired del/ins overlay diff — and lives in the serialized post
		// content, stripped only at the front end until accepted.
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

		// The note is created asynchronously, then the marker is written over
		// the reformatted run. Its presence proves the whole flow completed.
		const marker = paragraph.locator( 'mark.wp-suggestion-format' );
		await expect( marker ).toContainText( 'world' );

		// The proposed bold is preserved inside the marker; the run is shown
		// once (the text is "Hello world", not "Hello worldworld").
		await expect( paragraph.locator( 'strong' ) ).toContainText( 'world' );
		await expect( paragraph ).toHaveText( 'Hello world' );

		// No overlay diff: the format change lives entirely as a mark, so the
		// old paired `<del>`/`<ins>` treatment never appears.
		await expect(
			paragraph.locator( 'del.has-suggestion-deletion' )
		).toHaveCount( 0 );
		await expect(
			paragraph.locator( 'ins.has-suggestion-addition' )
		).toHaveCount( 0 );

		// The proposed formatting round-trips through the serialized post as a
		// format marker (unlike the old render-only overlay).
		const serialized = await editor.getEditedPostContent();
		expect( serialized ).toContain( 'data-suggestion-type="format"' );
		expect( serialized ).toContain( '<strong>' );

		// The sidebar reads the change as "Add formatting: bold", not a text
		// edit — and the verb says which way the format is going.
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
		const summary = page
			.getByRole( 'region', { name: 'Editor settings' } )
			.locator( '.editor-collab-sidebar-panel__suggestion-summary' );
		await expect( summary ).toBeVisible();
		await expect( summary ).toContainText( 'Add formatting:' );
		await expect( summary ).toContainText( 'bold' );
	} );

	test( 'style — un-bolding a run reads as a removal in the sidebar', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Adding a format and taking one away are opposite proposals. Both
		// used to summarize as "Formatting: bold", so a reviewer working from
		// the sidebar could not tell which was on offer without opening the
		// canvas (F-11).
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Hello <strong>world</strong>' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 5 } );
		await pageUtils.pressKeys( 'primary+b' );

		// The marker proves the un-bold was captured as a format suggestion.
		const marker = paragraph.locator( 'mark.wp-suggestion-format' );
		await expect( marker ).toContainText( 'world' );
		await expect( paragraph ).toHaveText( 'Hello world' );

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
		const summary = page
			.getByRole( 'region', { name: 'Editor settings' } )
			.locator( '.editor-collab-sidebar-panel__suggestion-summary' );
		await expect( summary ).toBeVisible();
		// Anchor on the line that should be there before asserting the
		// opposite one is not — an absence assertion that runs first can pass
		// simply by arriving before the summary has rendered.
		await expect( summary ).toContainText( 'Remove formatting:' );
		await expect( summary ).toContainText( 'bold' );
		await expect( summary ).not.toContainText( 'Add formatting:' );
	} );

	test( 'style — italicizing a word wraps the run in one format marker', async ( {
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
		await pageUtils.pressKeys( 'primary+i' );

		const marker = paragraph.locator( 'mark.wp-suggestion-format' );
		await expect( marker ).toContainText( 'world' );
		// The proposed italic lives inside the marker; the run shows once.
		await expect( paragraph.locator( 'em' ) ).toContainText( 'world' );
		await expect( paragraph ).toHaveText( 'Hello world' );
	} );

	test( 'style — applying a link wraps the run in one format marker', async ( {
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
		await pageUtils.pressKeys( 'primary+k' );
		await page
			.getByRole( 'combobox', { name: 'Search or type URL' } )
			.fill( 'https://example.com/' );
		await page.keyboard.press( 'Enter' );

		const marker = paragraph.locator( 'mark.wp-suggestion-format' );
		await expect( marker ).toContainText( 'world' );
		// The proposed link lives inside the marker; the run shows once.
		await expect(
			paragraph.locator( 'a[href="https://example.com/"]' )
		).toContainText( 'world' );
		await expect( paragraph ).toHaveText( 'Hello world' );
	} );

	/*
	 * #73411 finding F-12. A second format toggle over a run that already
	 * carries a `format` marker used to be declined by `planFormatMarkers`
	 * (the range overlaps a marker) and fall through to the whole-content
	 * overlay: a second note appeared, the proposed italic never reached the
	 * block's content, and the overlay's marker-free snapshot rendered in
	 * place of the live value so every marker in the block stopped rendering.
	 * The toggle now extends the existing suggestion instead.
	 */
	test( 'style — a second format toggle extends the first suggestion instead of opening a second note', async ( {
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

		const marker = paragraph.locator( 'mark.wp-suggestion-format' );
		await expect( marker ).toContainText( 'world' );
		await expect( paragraph.locator( 'strong' ) ).toContainText( 'world' );

		/*
		 * Re-select the same run and toggle italic. `ArrowRight` collapses the
		 * selection first: on macOS Chromium `End` is a no-op while a
		 * selection is live.
		 */
		await page.keyboard.press( 'ArrowRight' );
		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 5 } );
		await pageUtils.pressKeys( 'primary+i' );

		/*
		 * Both proposed formats round-trip into the block's saved content,
		 * still carried by the one marker. Polled: the italic reaches content
		 * only after the note round trip, and the browser applies it to the
		 * live DOM immediately, so a DOM assertion would pass before the
		 * suggestion layer has done anything.
		 */
		await expect
			.poll( async () => await editor.getEditedPostContent() )
			.toContain( '<em>' );
		const serialized = await editor.getEditedPostContent();
		expect( serialized ).toContain( 'data-suggestion-type="format"' );
		expect( serialized ).toContain( '<strong>' );

		// One suggestion, not two: the block links exactly one note id.
		const noteIds = serialized.match( /"noteId":\[([^\]]*)\]/ );
		expect( noteIds?.[ 1 ].split( ',' ) ).toHaveLength( 1 );

		// The one marker survives on the canvas, over the same run.
		await expect( marker ).toContainText( 'world' );
		await expect( paragraph.locator( 'em' ) ).toContainText( 'world' );
		await expect(
			paragraph.locator(
				'mark:is(.wp-suggestion-add, .wp-suggestion-del, .wp-suggestion-format)'
			)
		).toHaveCount( 1 );
		await expect( paragraph ).toHaveText( 'Hello world' );

		// The single note describes both proposed formats.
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
		const summary = page
			.getByRole( 'region', { name: 'Editor settings' } )
			.locator( '.editor-collab-sidebar-panel__suggestion-summary' );
		await expect( summary ).toHaveCount( 1 );
		await expect( summary ).toContainText( 'bold' );
		await expect( summary ).toContainText( 'italic' );
	} );

	/*
	 * #73411 finding F-12, the degenerate case: toggling the same format back
	 * off leaves the run exactly as it started, so there is nothing left to
	 * review. The suggestion is retracted rather than stored as a note whose
	 * before and after are identical.
	 */
	test( 'style — toggling a format back off retracts the suggestion', async ( {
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

		const marker = paragraph.locator( 'mark.wp-suggestion-format' );
		await expect( marker ).toContainText( 'world' );

		await page.keyboard.press( 'ArrowRight' );
		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 5 } );
		await pageUtils.pressKeys( 'primary+b' );

		/*
		 * Marker and note are both gone; the paragraph is back to plain text.
		 * Polled for the same reason as the stacked-toggle test: the retraction
		 * only lands after the note round trip.
		 */
		await expect
			.poll( async () => await editor.getEditedPostContent() )
			.not.toContain( 'wp-suggestion' );
		await expect(
			paragraph.locator(
				'mark:is(.wp-suggestion-add, .wp-suggestion-del, .wp-suggestion-format)'
			)
		).toHaveCount( 0 );
		await expect( paragraph.locator( 'strong' ) ).toHaveCount( 0 );
		const serialized = await editor.getEditedPostContent();
		expect( serialized ).not.toContain( 'noteId' );
		// The linkage was the block's only metadata, so none is left to
		// serialize as an empty object.
		expect( serialized ).not.toContain( 'metadata' );
		// A block that crashed passes every check above.
		await expect( paragraph ).toHaveText( 'Hello world' );
	} );

	test( 'style — bolding a whole paragraph over your own pending suggestions adds one formatting suggestion', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		// Reported on #73411: Ctrl+B over a whole paragraph that already holds
		// the suggester's add, delete and replace suggestions. Formatting
		// stacks over those markers as one more suggestion.
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: {
				content: 'First line.<br>Second line.<br>Third line.',
			},
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();

		// Select through the store, which RichText mirrors onto the DOM:
		// arrow keys step over the markers' screen-reader decoration.
		const select = ( start: number, end = start ) =>
			page.evaluate(
				( [ s, e ]: number[] ) => {
					const { select: read, dispatch } = window.wp.data;
					const [ block ] = read( 'core/block-editor' ).getBlocks();
					dispatch( 'core/block-editor' ).selectionChange(
						block.clientId,
						'content',
						s,
						e
					);
				},
				[ start, end ]
			);

		// "First line." gains " now", "Second line." is deleted and "Third"
		// is typed over.
		let saved = suggestionSavedPromise( page );
		await select( 'First line'.length );
		await page.keyboard.type( ' now' );
		await saved;
		saved = suggestionSavedPromise( page );
		await select( 16, 16 + 'Second line.'.length );
		await page.keyboard.press( 'Backspace' );
		await saved;
		saved = suggestionSavedPromise( page );
		await select( 29, 29 + 'Third'.length );
		await page.keyboard.type( 'Last' );
		await saved;

		const summaries = ( await openNotesSidebar( page ) ).locator(
			'.editor-collab-sidebar-panel__suggestion-summary'
		);
		await expect( summaries ).toHaveCount( 3 );
		const before = await editor.getEditedPostContent();

		const notesWritten: string[] = [];
		page.on( 'request', ( request: any ) => {
			if (
				/\/wp\/v2\/comments/.test( request.url() ) &&
				request.method() !== 'GET'
			) {
				notesWritten.push( request.url() );
			}
		} );

		// Opening the sidebar moved focus into it.
		await paragraph.click();
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+b' );

		await expect( summaries ).toHaveCount( 4 );
		await expect(
			summaries.filter( { hasText: 'Add formatting:' } )
		).toHaveCount( 1 );
		await expect(
			paragraph.locator( 'mark.wp-suggestion-format' ).first()
		).toBeVisible();
		await expect( paragraph.locator( 'strong' ).first() ).toBeVisible();
		expect( await editor.getEditedPostContent() ).not.toBe( before );
		await expect(
			page
				.locator( '.components-snackbar-list' )
				.getByText( 'overlaps a pending suggestion' )
		).toHaveCount( 0 );
		await expect.poll( () => notesWritten.length ).toBeGreaterThan( 0 );
	} );

	test( 'captures a heading-level change made via the block-switcher variation picker', async ( {
		editor,
		page,
	} ) => {
		// The block-switcher dispatches `updateBlockAttributes` directly on
		// the block-editor store, bypassing the BlockEdit `setAttributes`
		// prop the overlay HOC intercepts. The store interceptor catches
		// these mutations and reroutes them into the overlay so the change
		// becomes a suggestion rather than a real edit.
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { content: 'My Heading', level: 2 },
		} );

		await switchIntent( page, 'Suggesting' );

		const heading = editor.canvas
			.getByRole( 'document', { name: 'Block: Heading' } )
			.first();
		await heading.click();

		// Open the block-switcher and pick the H3 variation. The block-
		// switcher's accessible name reflects the active heading variation
		// ("Heading 2"), not the bare block name.
		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: /^Heading 2$/ } )
			.click();
		// Attach the auto-save listener before the edit starts the debounce.
		const suggestionSaved = suggestionSavedPromise( page );
		await page.getByRole( 'menuitem', { name: /^Heading 3/ } ).click();

		// Overlay reflects the user's change in the rendered DOM. The
		// heading block renders the level as the actual `h{n}` tag, so
		// check the tag name rather than `aria-level`.
		await expect( heading ).toHaveJSProperty( 'tagName', 'H3' );

		// But the live heading is still an H2: the interceptor reverted the
		// underlying store and wrote the change into the block's marker as
		// a proposal, which is what serializes.
		const serialized = await editor.getEditedPostContent();
		expect( serialized ).toContain( '<!-- wp:heading' );
		expect( serialized ).toContain( '<h2 ' );
		expect( serialized ).not.toContain( '<h3' );
		expect( serialized ).toContain( '"after":{"level":3}' );

		// Auto-save persists the suggestion to a note comment.
		await suggestionSaved;
		await expect( heading ).toHaveClass( /is-suggestion-pending/ );
	} );

	test( 'does not suggest an empty inserted block until it has content', async ( {
		editor,
		page,
	} ) => {
		// Clicking the default block appender (the empty canvas space below
		// the last block) inserts an unmodified default paragraph via
		// `insertDefaultBlock`. In Suggest mode that empty block must NOT
		// become an "Insert block" suggestion on its own — the suggestion
		// should only appear once the user types content into it. See the
		// store interceptor's new-block branch.
		await switchIntent( page, 'Suggesting' );

		// Click the default block appender to insert an empty paragraph —
		// the same path as clicking the empty space below the last block.
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();

		const block = editor.canvas
			.locator( '[data-type="core/paragraph"]' )
			.first();
		await expect( block ).toBeVisible();

		// The empty inserted block must not carry the insertion-suggestion
		// treatment. The interceptor tags `pending-insert` synchronously on
		// the same store update that inserts the block, so with the bug the
		// class is already present by the time the block renders.
		await expect( block ).not.toHaveClass( /is-suggestion-pending-insert/ );

		// Once the user types into the new block, it becomes a suggestion.
		await page.keyboard.type( 'Newly added text' );
		await expect( block ).toHaveClass( /is-suggestion-pending-insert/ );
	} );

	test( 'insert — typing into a new paragraph yields ONE "Insert block" note, not an extra "Add" note', async ( {
		editor,
		page,
	} ) => {
		// Regression: the inline addition keyboard used to intercept the
		// first keystroke inside a freshly-inserted empty paragraph and open
		// its own "Add: …" note; the note's metadata.noteId write then made
		// the deferred empty block look modified, so the interceptor
		// registered a second, structural "Insert block" note for the same
		// action. Typing inside a pending/deferred insertion must fall
		// through natively and stay part of the single insertion suggestion.
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Existing paragraph' },
		} );

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );

		// Attach the auto-save listener before the edit starts the debounce.
		const suggestionSaved = suggestionSavedPromise( page );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'Massa praesent interdum' );

		const newParagraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.nth( 1 );
		await expect( newParagraph ).toContainText( 'Massa praesent interdum' );
		await expect( newParagraph ).toHaveClass(
			/is-suggestion-pending-insert/
		);
		// The typed text is plain content of the inserted block — NOT wrapped
		// in an inline add marker (that would be the second suggestion).
		await expect(
			newParagraph.locator(
				'mark:is(.wp-suggestion-add, .wp-suggestion-del, .wp-suggestion-format)'
			)
		).toHaveCount( 0 );

		// The pre-existing paragraph is untouched.
		const serialized = await editor.getEditedPostContent();
		expect( serialized ).not.toContain( 'data-suggestion-type' );

		await suggestionSaved;

		// Exactly one note — the block insertion — and no "Add" note.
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
		const summaries = page
			.getByRole( 'region', { name: 'Editor settings' } )
			.locator( '.editor-collab-sidebar-panel__suggestion-summary' );
		await expect( summaries ).toHaveCount( 1 );
		await expect( summaries ).toContainText( 'Insert block:' );
		await expect( summaries ).not.toContainText( 'Add:' );
	} );

	test( 'paste — a single-line paste becomes an in-content add marker', async ( {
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

		pageUtils.setClipboardData( { plainText: ' pasted words' } );
		await pageUtils.pressKeys( 'primary+v' );

		// The pasted run lands as a single add marker, not a raw commit.
		await expect(
			paragraph.locator( 'mark.wp-suggestion-add' )
		).toContainText( 'pasted words' );
		const serialized = await editor.getEditedPostContent();
		expect( serialized ).toContain( 'Hello' );
		expect( serialized ).toContain( 'data-suggestion-type="add"' );
	} );

	test( 'paste — a pasted run keeps its bold and its link inside the add marker', async ( {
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

		pageUtils.setClipboardData( {
			plainText: ' rich bold and a link',
			html: ' rich <strong>bold</strong> and <a href="https://example.com">a link</a>',
		} );
		await pageUtils.pressKeys( 'primary+v' );

		// The whole pasted run is one add marker…
		const marker = paragraph.locator( 'mark.wp-suggestion-add' );
		await expect( marker ).toHaveCount( 1 );
		await expect( marker ).toContainText( 'rich bold and a link' );
		// …and the formatting the author pasted is inside it, not flattened.
		await expect( marker.locator( 'strong' ) ).toHaveText( 'bold' );
		await expect(
			marker.locator( 'a[href="https://example.com"]' )
		).toHaveText( 'a link' );

		const serialized = await editor.getEditedPostContent();
		expect( serialized ).toContain( '<strong>bold</strong>' );
		expect( serialized ).toContain( 'href="https://example.com"' );
	} );

	test( 'an open settings sidebar stays open when a suggestion is created', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Hello' },
		} );
		await editor.openDocumentSettingsSidebar();

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		const suggestionSaved = suggestionSavedPromise( page );
		await page.keyboard.type( '!' );
		await suggestionSaved;

		// Like a regular note, the suggestion floats beside its block; the
		// archive is only opened by hand.
		await expect(
			page
				.getByRole( 'region', { name: 'Notes' } )
				.locator( '.editor-collab-sidebar-panel__suggestion-summary' )
		).toContainText( 'Add:' );
		const sidebar = page.getByRole( 'region', { name: 'Editor settings' } );
		await expect( sidebar ).toBeVisible();
		await expect(
			sidebar.getByRole( 'heading', { name: 'All notes' } )
		).toBeHidden();
	} );

	test( 'an inline suggestion marks only its text, not its block', async ( {
		editor,
		page,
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
		await expect(
			paragraph.locator( 'mark.wp-suggestion-add' )
		).toHaveAttribute( 'data-suggestion-id', /\d/ );
		await editor.canvas
			.locator( 'body' )
			.click( { position: { x: 5, y: 5 } } );

		// The notes highlight covers a block-level note's block with a tinted
		// `::after` overlay; a suggestion's note must not get one.
		await expect
			.poll( () =>
				paragraph.evaluate( ( el ) => {
					const after = window.getComputedStyle( el, '::after' );
					return [ after.backgroundColor, after.borderTopStyle ];
				} )
			)
			.toEqual( [ 'rgba(0, 0, 0, 0)', 'none' ] );
	} );

	test( 'additions and deletions are tinted green and red, not by author', async ( {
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
			attributes: { content: 'Beta gamma' },
		} );
		await switchIntent( page, 'Suggesting' );

		const alpha = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Alpha' } );
		const beta = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Beta' } );

		await editor.selectBlocks( alpha );
		await alpha.click();
		await page.keyboard.press( 'End' );
		await page.keyboard.type( ' one' );
		const addition = alpha.locator( 'mark.wp-suggestion-add' );
		await expect( addition ).toHaveAttribute( 'data-suggestion-id', /\d/ );

		await beta.click();
		await page.keyboard.press( 'End' );
		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 5 } );
		await page.keyboard.press( 'Backspace' );
		const deletion = beta.locator( 'mark.wp-suggestion-del' );
		await expect( deletion ).toHaveAttribute( 'data-suggestion-id', /\d/ );

		await page.keyboard.press( 'Home' );
		await pageUtils.pressKeys( 'shift+ArrowRight', { times: 4 } );
		await pageUtils.pressKeys( 'primary+b' );
		const format = beta.locator( 'mark.wp-suggestion-format' );
		await expect( format ).toHaveAttribute( 'data-suggestion-id', /\d/ );

		// The fill with the marker's own author color, then with another
		// author's color forced onto it.
		const fills = ( locator: any ) =>
			locator.evaluate( ( el: HTMLElement ) => {
				const before = window.getComputedStyle( el ).backgroundColor;
				el.style.setProperty(
					'--suggestion-author-color',
					'rgb(0, 0, 255)'
				);
				const after = window.getComputedStyle( el ).backgroundColor;
				el.style.removeProperty( '--suggestion-author-color' );
				return { before, after };
			} );

		const additionFills = await fills( addition );
		const deletionFills = await fills( deletion );
		expect( additionFills.after ).toBe( additionFills.before );
		expect( deletionFills.after ).toBe( deletionFills.before );
		expect( additionFills.before ).not.toBe( deletionFills.before );

		// A formatting change keeps its author's tint.
		const formatFills = await fills( format );
		expect( formatFills.after ).not.toBe( formatFills.before );
	} );

	test( 'a block-support attribute suggestion is previewed on the block', async ( {
		editor,
		page,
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
		const suggestionSaved = suggestionSavedPromise( page );
		// The font size picker writes through `updateBlockAttributes` like
		// this; the store interceptor turns it into a proposal.
		await page.evaluate( () => {
			const { getSelectedBlockClientId } =
				window.wp.data.select( 'core/block-editor' );
			window.wp.data
				.dispatch( 'core/block-editor' )
				.updateBlockAttributes( getSelectedBlockClientId(), {
					fontSize: 'x-large',
				} );
		} );
		await suggestionSaved;

		// The live block keeps its size until the suggestion is accepted...
		const serialized = await editor.getEditedPostContent();
		expect( serialized ).not.toContain( 'has-x-large-font-size' );
		expect( serialized ).toContain( '"after":{"fontSize":"x-large"}' );
		// ...but the canvas previews it, the way an inline format does.
		await expect( paragraph ).toHaveClass( /has-x-large-font-size/ );
		await expect( paragraph ).toHaveClass( /is-suggestion-pending/ );
	} );

	test( 'a closed sidebar stays closed when a suggestion is created', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Hello' },
		} );

		// Close the (default-open) settings sidebar before suggesting.
		const settingsToggle = page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Settings', exact: true } );
		if (
			( await settingsToggle.getAttribute( 'aria-pressed' ) ) === 'true'
		) {
			await settingsToggle.click();
		}
		// A closed sidebar keeps its region, empty but for a 1px divider that
		// counts as visible.
		const sidebar = page.getByRole( 'region', { name: 'Editor settings' } );
		await expect( sidebar ).toBeEmpty();

		await switchIntent( page, 'Suggesting' );

		const paragraph = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.first();
		await paragraph.click();
		await page.keyboard.press( 'End' );
		await page.keyboard.type( '!' );

		// The marker id is written only after the note saves, so its presence
		// puts this assertion safely after the moment the sidebar would have
		// been switched open.
		await expect(
			paragraph.locator( 'mark.wp-suggestion-add' )
		).toHaveAttribute( 'data-suggestion-id', /\d/ );
		// The saved note still has to travel back through the notes query
		// before the floating board would claim the vacated slot, and the
		// "All notes" toggle only renders once it has. Waiting for it stops
		// `toBeEmpty` passing on a poll that lands before the board's turn.
		await expect(
			page
				.getByRole( 'region', { name: 'Editor top bar' } )
				.getByRole( 'button', { name: 'All notes', exact: true } )
		).toBeVisible();
		await expect( sidebar ).toBeEmpty();
	} );

	// Mirrors AVATAR_BORDER_COLORS in packages/editor/src/components/
	// collab-sidebar/utils.js. Duplicated so the test fails loudly if the
	// palette is changed without updating the e2e expectation.
	const AVATAR_BORDER_COLORS = [
		'#6F42C1',
		'#D94145',
		'#FBBF24',
		'#FF35EE',
		'#879F11',
		'#0F766E',
		'#00CFFF',
	];

	test( 'with multiple suggesters, markers are tinted per author', async ( {
		editor,
		page,
		requestUtils,
	} ) => {
		// Two typed additions in two paragraphs: two markers, two notes, both
		// authored by the current user.
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Alpha' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Beta' },
		} );

		await switchIntent( page, 'Suggesting' );

		const alpha = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Alpha' } );
		const beta = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Beta' } );

		// Move the block toolbar off the first paragraph before clicking into
		// it — the toolbar of the (selected) second paragraph floats over the
		// first and would intercept the click.
		await editor.selectBlocks( alpha );
		await alpha.click();
		await page.keyboard.press( 'End' );
		await page.keyboard.type( ' one' );
		await expect(
			alpha.locator( 'mark.wp-suggestion-add' )
		).toHaveAttribute( 'data-suggestion-id', /\d/ );

		// The typed run must land INSIDE the marker: with the `editableRoot`
		// editing host, input events target the writing-flow wrapper, and a
		// mis-resolved target once dropped everything after the first
		// character (an attribute-only assertion missed it).
		await expect( alpha.locator( 'mark.wp-suggestion-add' ) ).toHaveText(
			' one'
		);

		await beta.click();
		await page.keyboard.press( 'End' );
		await page.keyboard.type( ' two' );
		await expect(
			beta.locator( 'mark.wp-suggestion-add' )
		).toHaveAttribute( 'data-suggestion-id', /\d/ );
		await expect( beta.locator( 'mark.wp-suggestion-add' ) ).toHaveText(
			' two'
		);

		// Each marker records who proposed it.
		const currentUserId = await page.evaluate(
			() => window.wp.data.select( 'core' ).getCurrentUser().id
		);
		await expect(
			alpha.locator(
				'mark:is(.wp-suggestion-add, .wp-suggestion-del, .wp-suggestion-format)'
			)
		).toHaveAttribute( 'data-author', String( currentUserId ) );
		await expect(
			beta.locator(
				'mark:is(.wp-suggestion-add, .wp-suggestion-del, .wp-suggestion-format)'
			)
		).toHaveAttribute( 'data-author', String( currentUserId ) );

		// Reassign the second suggestion to another user via REST — the
		// state a second suggester's note and marker would be saved in.
		const secondNoteId = Number(
			await beta
				.locator(
					'mark:is(.wp-suggestion-add, .wp-suggestion-del, .wp-suggestion-format)'
				)
				.getAttribute( 'data-suggestion-id' )
		);
		const secondAuthor = await requestUtils.createUser( {
			username: 'secondsuggester',
			email: 'second.suggester@example.com',
			password: 'secondsuggesterpassword',
			roles: [ 'editor' ],
		} );
		await requestUtils.rest( {
			method: 'PUT',
			path: `/wp/v2/comments/${ secondNoteId }`,
			data: { author: secondAuthor.id },
		} );
		await editor.saveDraft();
		const postId = await page.evaluate( () =>
			window.wp.data.select( 'core/editor' ).getCurrentPostId()
		);
		const post = await requestUtils.rest( {
			path: `/wp/v2/posts/${ postId }`,
			params: { context: 'edit' },
		} );
		await requestUtils.rest( {
			method: 'PUT',
			path: `/wp/v2/posts/${ postId }`,
			data: {
				content: post.content.raw.replace(
					new RegExp(
						`(data-suggestion-id="${ secondNoteId }"[^>]*data-author=")\\d+`
					),
					`$1${ secondAuthor.id }`
				),
			},
		} );
		await page.reload();

		// Each author's marker resolves its own tint.
		const tintOf = ( locator: any ) =>
			locator.evaluate( ( el: any ) =>
				window
					.getComputedStyle( el )
					.getPropertyValue( '--suggestion-author-color' )
					.trim()
			);
		const alphaMark = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Alpha' } )
			.locator(
				'mark:is(.wp-suggestion-add, .wp-suggestion-del, .wp-suggestion-format)'
			);
		const betaMark = editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.filter( { hasText: 'Beta' } )
			.locator(
				'mark:is(.wp-suggestion-add, .wp-suggestion-del, .wp-suggestion-format)'
			);
		await expect( alphaMark ).toBeVisible();
		await expect( betaMark ).toBeVisible();
		// Each author's expected tint is the deterministic palette pick for
		// their user id. Asserting the exact colors (rather than merely "the
		// two tints differ") keeps the test meaningful even when two user ids
		// collide on the same palette slot (`id % length`) — the created
		// user's id depends on how many users earlier tests made.
		const expectedTint = ( userId: number ) =>
			AVATAR_BORDER_COLORS[
				userId % AVATAR_BORDER_COLORS.length
			].toLowerCase();
		// The per-author rules are injected asynchronously with the note
		// threads, so poll rather than reading once.
		await expect
			.poll( async () => ( await tintOf( alphaMark ) ).toLowerCase() )
			.toBe( expectedTint( currentUserId ) );
		await expect
			.poll( async () => ( await tintOf( betaMark ) ).toLowerCase() )
			.toBe( expectedTint( secondAuthor.id ) );
	} );
} );
