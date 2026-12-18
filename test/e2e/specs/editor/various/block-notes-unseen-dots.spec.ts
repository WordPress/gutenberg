import type { Locator, Page } from '@playwright/test';
import {
	test,
	expect,
	type RequestUtils,
} from '@wordpress/e2e-test-utils-playwright';

type SeedNote = { author?: number; content: string; parent?: number };

// Ends the accessible name of a thread with unseen activity.
const NEW_ACTIVITY = /, new activity$/;

// Notes need `status: 'hold'`, otherwise the endpoint stores them resolved.
function addNote(
	requestUtils: RequestUtils,
	postId: number,
	note: SeedNote
): Promise< { id: number } > {
	return requestUtils.rest( {
		method: 'POST',
		path: '/wp/v2/comments',
		data: { post: postId, type: 'note', status: 'hold', ...note },
	} );
}

/**
 * Creates a draft post with one paragraph anchoring each note.
 *
 * @param requestUtils Request utils.
 * @param notes        Notes to seed.
 * @return Ids of the post and of its notes.
 */
async function createPostWithNotes(
	requestUtils: RequestUtils,
	notes: SeedNote[]
): Promise< { postId: number; noteIds: number[] } > {
	const { id: postId }: { id: number } = await requestUtils.rest( {
		method: 'POST',
		path: '/wp/v2/posts',
		data: { title: 'Notes dots', status: 'draft' },
	} );
	const noteIds: number[] = [];
	for ( const note of notes ) {
		noteIds.push( ( await addNote( requestUtils, postId, note ) ).id );
	}
	await requestUtils.rest( {
		method: 'PUT',
		path: `/wp/v2/posts/${ postId }`,
		data: {
			content: noteIds
				.map(
					( id ) =>
						`<!-- wp:paragraph {"metadata":{"noteId":[${ id }]}} -->\n<p>Paragraph ${ id }</p>\n<!-- /wp:paragraph -->`
				)
				.join( '\n\n' ),
		},
	} );
	return { postId, noteIds };
}

// Opens the "All notes" sidebar, which stays open across reloads.
async function openAllNotes( page: Page ): Promise< Locator > {
	const toggle = page
		.getByRole( 'region', { name: 'Editor top bar' } )
		.getByRole( 'button', { name: 'All notes', exact: true } );
	if ( ( await toggle.getAttribute( 'aria-expanded' ) ) !== 'true' ) {
		await toggle.click();
	}
	return page.getByRole( 'region', { name: 'Editor settings' } );
}

function setNotesDisplayMode( page: Page, mode: string ) {
	return page.evaluate(
		( value ) =>
			window.wp.data
				.dispatch( 'core/preferences' )
				.set( 'core', 'notesDisplayMode', value ),
		mode
	);
}

// Resolves once the server has stored a note the page marked as seen.
function waitForNoteMarkedSeen( page: Page ) {
	return page.waitForResponse(
		( response ) =>
			/\/wp\/v2\/comments\/\d+/.test(
				decodeURIComponent( response.url() )
			) &&
			response.request().method() === 'POST' &&
			!! response.request().postDataJSON()?.seen &&
			response.ok()
	);
}

// The dot is a pseudo-element, so it has no locator of its own.
function getDotWidth( locator: Locator ) {
	return locator.evaluate(
		( element ) => getComputedStyle( element, '::after' ).width
	);
}

test.describe( 'Notes: unseen dots', () => {
	let collaboratorId: number;

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllUsers();
		const collaborator = await requestUtils.createUser( {
			username: 'notes-collaborator',
			email: 'notes-collaborator@example.com',
			password: 'notes-collaborator-password',
			roles: [ 'editor' ],
		} );
		collaboratorId = collaborator.id;
	} );

	test.beforeEach( async ( { requestUtils } ) => {
		// The open sidebar and the notes display mode are persisted preferences.
		await requestUtils.resetPreferences();
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllComments( 'note' );
		await requestUtils.deleteAllPosts();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllUsers();
		await requestUtils.resetPreferences();
	} );

	test( 'flags each unseen thread until it is read or resolved', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		const { postId, noteIds } = await createPostWithNotes( requestUtils, [
			{ content: 'A note to self' },
			{ author: collaboratorId, content: 'First question' },
			{ author: collaboratorId, content: 'Second question' },
		] );
		await admin.editPost( postId );
		const sidebar = await openAllNotes( page );
		const firstThread = sidebar.getByRole( 'treeitem', {
			name: /First question/,
		} );
		const secondThread = sidebar.getByRole( 'treeitem', {
			name: /Second question/,
		} );

		// Opening the sidebar advances "last seen", but the flags stay.
		await expect( firstThread ).toHaveAccessibleName( NEW_ACTIVITY );
		await expect( secondThread ).toHaveAccessibleName( NEW_ACTIVITY );
		await expect(
			sidebar.getByRole( 'treeitem', { name: /A note to self/ } )
		).not.toHaveAccessibleName( NEW_ACTIVITY );
		await expect
			.poll( () => getDotWidth( firstThread.locator( 'time' ) ) )
			.toBe( '6px' );

		await firstThread.click();
		await expect( firstThread ).not.toHaveAccessibleName( NEW_ACTIVITY );
		await expect( secondThread ).toHaveAccessibleName( NEW_ACTIVITY );

		// The collaborator replies to the open thread and resolves the other.
		await addNote( requestUtils, postId, {
			author: collaboratorId,
			content: 'A late reply',
			parent: noteIds[ 1 ],
		} );
		await requestUtils.rest( {
			method: 'POST',
			path: `/wp/v2/comments/${ noteIds[ 2 ] }`,
			data: { status: 'approved' },
		} );
		await page.evaluate( () =>
			window.wp.data
				.dispatch( 'core' )
				.invalidateResolutionForStoreSelector( 'getEntityRecords' )
		);

		await expect( firstThread.getByText( 'A late reply' ) ).toBeVisible();
		await expect( firstThread ).not.toHaveAccessibleName( NEW_ACTIVITY );
		await expect( secondThread ).not.toHaveAccessibleName( NEW_ACTIVITY );
	} );

	test( 'marks the new replies in a collapsed thread', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		const { postId, noteIds } = await createPostWithNotes( requestUtils, [
			{ content: 'Which headline?' },
			{ content: 'Which image?' },
		] );
		for ( const reply of [
			{ author: collaboratorId, content: 'First idea', parent: 0 },
			{ author: collaboratorId, content: 'Second idea', parent: 0 },
			{ author: collaboratorId, content: 'Third idea', parent: 0 },
			{ author: collaboratorId, content: 'The second one', parent: 1 },
			{ content: 'Thanks', parent: 1 },
		] ) {
			await addNote( requestUtils, postId, {
				...reply,
				parent: noteIds[ reply.parent ],
			} );
		}
		await admin.editPost( postId );
		const sidebar = await openAllNotes( page );
		const headline = sidebar.getByRole( 'treeitem', {
			name: /Which headline/,
		} );
		const image = sidebar.getByRole( 'treeitem', { name: /Which image/ } );
		const getReplyDate = ( thread: Locator, text: string ) =>
			thread
				.getByRole( 'treeitem' )
				.filter( { hasText: text } )
				.locator( 'time' );

		// The newest reply is on show, the others sit behind the button.
		await expect( headline ).toHaveAccessibleName( NEW_ACTIVITY );
		await expect
			.poll( () => getDotWidth( getReplyDate( headline, 'Third idea' ) ) )
			.toBe( '6px' );
		await expect
			.poll( () =>
				getDotWidth(
					headline.getByRole( 'button', { name: '2 more replies' } )
				)
			)
			.toBe( '6px' );
		// The thread's own first note is not new.
		expect(
			await getDotWidth( headline.locator( 'time' ).first() )
		).not.toBe( '6px' );

		// The only new reply is hidden, and the one on show is the user's own.
		await expect( image ).toHaveAccessibleName( NEW_ACTIVITY );
		await expect
			.poll( () =>
				getDotWidth(
					image.getByRole( 'button', { name: '1 more reply' } )
				)
			)
			.toBe( '6px' );
		expect( await getDotWidth( getReplyDate( image, 'Thanks' ) ) ).not.toBe(
			'6px'
		);

		// Reading the thread shows every reply and clears their dots.
		await headline.click();
		await expect( headline ).not.toHaveAccessibleName( NEW_ACTIVITY );
		await expect( getReplyDate( headline, 'First idea' ) ).toBeVisible();
		expect(
			await getDotWidth( getReplyDate( headline, 'Third idea' ) )
		).not.toBe( '6px' );
	} );

	test( 'flags a thread across reloads until it is read, and again on a new reply', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		const { postId, noteIds } = await createPostWithNotes( requestUtils, [
			{ author: collaboratorId, content: 'Please rework this' },
		] );
		await admin.editPost( postId );
		const sidebar = await openAllNotes( page );
		const thread = sidebar.getByRole( 'treeitem', {
			name: /Please rework this/,
		} );
		await expect( thread ).toHaveAccessibleName( NEW_ACTIVITY );

		// Showing the thread is not reading it.
		await admin.editPost( postId );
		await openAllNotes( page );
		await expect( thread ).toHaveAccessibleName( NEW_ACTIVITY );

		const markedSeen = waitForNoteMarkedSeen( page );
		await thread.click();
		await expect( thread ).not.toHaveAccessibleName( NEW_ACTIVITY );
		await markedSeen;

		await admin.editPost( postId );
		await openAllNotes( page );
		await expect( thread ).toBeVisible();
		await expect( thread ).not.toHaveAccessibleName( NEW_ACTIVITY );

		await addNote( requestUtils, postId, {
			author: collaboratorId,
			content: 'One more thing',
			parent: noteIds[ 0 ],
		} );
		await admin.editPost( postId );
		await openAllNotes( page );
		await expect( thread ).toHaveAccessibleName( NEW_ACTIVITY );
	} );

	test( 'keeps the flags when the sidebar unmounts for the code editor', async ( {
		admin,
		page,
		pageUtils,
		requestUtils,
	} ) => {
		const { postId } = await createPostWithNotes( requestUtils, [
			{ author: collaboratorId, content: 'First question' },
		] );
		await admin.editPost( postId );
		const thread = ( await openAllNotes( page ) ).getByRole( 'treeitem', {
			name: /First question/,
		} );
		await expect( thread ).toHaveAccessibleName( NEW_ACTIVITY );

		await pageUtils.pressKeys( 'secondary+M' );
		await expect( thread ).toBeHidden();
		await pageUtils.pressKeys( 'secondary+M' );
		await expect( thread ).toHaveAccessibleName( NEW_ACTIVITY );
	} );

	test.describe( 'floating notes', () => {
		// Wide enough for the floating notes to render beside the canvas.
		test.use( { viewport: { width: 1500, height: 900 } } );

		let postId: number;
		let firstThread: Locator;
		let secondThread: Locator;
		let firstBlock: Locator;

		test.beforeEach( async ( { admin, editor, page, requestUtils } ) => {
			( { postId } = await createPostWithNotes( requestUtils, [
				{ author: collaboratorId, content: 'First question' },
				{ author: collaboratorId, content: 'Second question' },
			] ) );
			await admin.editPost( postId );
			await page
				.getByRole( 'region', { name: 'Editor settings' } )
				.getByRole( 'button', { name: 'Close Settings' } )
				.click();

			const notes = page.getByRole( 'region', { name: 'Notes' } );
			firstThread = notes.getByRole( 'treeitem', {
				name: /First question/,
			} );
			secondThread = notes.getByRole( 'treeitem', {
				name: /Second question/,
			} );
			firstBlock = editor.canvas
				.getByRole( 'document', { name: 'Block: Paragraph' } )
				.first();
			// Selecting a block only selects its thread once the notes loaded.
			await expect( firstThread ).toBeVisible();
		} );

		test( 'flags only the unread thread after a reload once a newer one is read', async ( {
			admin,
			page,
		} ) => {
			await expect( secondThread ).toHaveAccessibleName( NEW_ACTIVITY );
			const markedSeen = waitForNoteMarkedSeen( page );
			await secondThread.click();
			await expect( secondThread ).not.toHaveAccessibleName(
				NEW_ACTIVITY
			);
			await markedSeen;

			await admin.editPost( postId );
			await expect( firstThread ).toHaveAccessibleName( NEW_ACTIVITY );
			await expect( secondThread ).not.toHaveAccessibleName(
				NEW_ACTIVITY
			);
		} );

		test( 'does not count a thread selected while notes are hidden', async ( {
			admin,
			editor,
			page,
		} ) => {
			await setNotesDisplayMode( page, 'hidden' );

			// Selecting the block selects its thread, which is not on screen.
			await firstBlock.click();
			await editor.canvas
				.getByRole( 'textbox', { name: 'Add title' } )
				.click();

			await admin.editPost( postId );
			await setNotesDisplayMode( page, 'full' );
			await expect( firstThread ).toHaveAccessibleName( NEW_ACTIVITY );
		} );

		test( 'flags a minimized thread until it is expanded', async ( {
			page,
		} ) => {
			await setNotesDisplayMode( page, 'minimized' );

			// The name and date are hidden, so the dot sits on the avatar pill.
			await expect( firstThread.locator( 'time' ) ).toBeHidden();
			await expect.poll( () => getDotWidth( firstThread ) ).toBe( '6px' );

			// Selecting the block highlights the pill without expanding it.
			await firstBlock.click();
			await expect( firstThread ).toHaveAttribute(
				'aria-expanded',
				'true'
			);
			await expect( firstThread ).toHaveAccessibleName( NEW_ACTIVITY );

			await firstThread.click();
			await expect( firstThread ).not.toHaveAccessibleName(
				NEW_ACTIVITY
			);
		} );

		test( 'clears a selected minimized thread that expands without a click', async ( {
			page,
		} ) => {
			await setNotesDisplayMode( page, 'minimized' );
			await firstBlock.click();
			await expect( firstThread ).toHaveAttribute(
				'aria-expanded',
				'true'
			);
			await expect( firstThread ).toHaveAccessibleName( NEW_ACTIVITY );

			// Leaving minimized mode expands the selected pill through CSS alone.
			await setNotesDisplayMode( page, 'full' );
			await expect( firstThread.locator( 'time' ) ).toBeVisible();
			await expect( firstThread ).not.toHaveAccessibleName(
				NEW_ACTIVITY
			);
		} );
	} );
} );
