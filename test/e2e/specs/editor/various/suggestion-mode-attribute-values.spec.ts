/**
 * E2E coverage for the attribute values a suggestion proposes, where the
 * value the editor holds and the value stored for it can differ:
 *
 *   - A value the suggestion removes: JSON has no `undefined`, so the marker
 *     and the note have to name the removal.
 *   - A value stored for a user without `unfiltered_html`: the server
 *     filters the note, while the marker in the editor holds the value as
 *     it was typed until the post is saved and reloaded. The helper plugin
 *     takes the capability from the administrator; one test signs in as a
 *     real Author.
 *   - A value picked again while it is already suggested, which has to stay
 *     a suggestion.
 */
import { test, expect, Editor } from '@wordpress/e2e-test-utils-playwright';

const NO_UNFILTERED_HTML_PLUGIN =
	'gutenberg-test-suggestion-no-unfiltered-html';
// The trailing slash keeps the path of a subdirectory install when a relative
// URL is resolved against it.
const BASE_URL = ( process.env.WP_BASE_URL || 'http://localhost:8889' ).replace(
	/\/?$/,
	'/'
);
const AUTHOR = {
	username: 'suggestion_values_author',
	email: 'suggestion_values_author@example.com',
	password: 'suggestion_values_author',
	roles: [ 'author' ],
};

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
	// `MenuItemsChoice` keeps its dropdown open on selection.
	await page.keyboard.press( 'Escape' );
}

// Call BEFORE the edit: attaching afterwards races the auto-save debounce.
function suggestionSavedPromise( page: any ) {
	return page.waitForResponse(
		( response: any ) =>
			/\/wp\/v2\/comments(\?|$|\/)/.test( response.url() ) &&
			[ 'POST', 'PUT' ].includes( response.request().method() ) &&
			response.ok()
	);
}

// The `_wp_suggestion` payload the server stored for a saved suggestion.
async function storedPayload( response: any ) {
	return ( await response.json() ).meta._wp_suggestion as string;
}

function firstBlockAttributes( page: any ) {
	return page.evaluate(
		() =>
			window.wp.data.select( 'core/block-editor' ).getBlocks()[ 0 ]
				.attributes
	);
}

/*
 * Proposes attribute values the way a block control does: a store-level
 * update, which Suggesting turns into a suggestion.
 */
async function suggestAttributes(
	page: any,
	attributes: Record< string, unknown >
) {
	const saved = suggestionSavedPromise( page );
	await page.evaluate( ( changes: Record< string, unknown > ) => {
		const { getBlockOrder } = window.wp.data.select( 'core/block-editor' );
		// `undefined` does not cross into the page: a null stands for it.
		const withUndefined = ( value: unknown ): unknown => {
			if ( value === null ) {
				return undefined;
			}
			if ( typeof value !== 'object' || Array.isArray( value ) ) {
				return value;
			}
			return Object.fromEntries(
				Object.entries( value as object ).map( ( [ key, entry ] ) => [
					key,
					withUndefined( entry ),
				] )
			);
		};
		window.wp.data
			.dispatch( 'core/block-editor' )
			.updateBlockAttributes(
				getBlockOrder()[ 0 ],
				withUndefined( changes )
			);
	}, attributes );
	return saved;
}

async function renameBlock( editor: any, page: any, name: string ) {
	await editor.clickBlockOptionsMenuItem( 'Rename' );
	const dialog = page.getByRole( 'dialog', { name: 'Rename' } );
	await dialog.getByRole( 'textbox', { name: 'Name' } ).fill( name );
	const saved = suggestionSavedPromise( page );
	await dialog.getByRole( 'button', { name: 'Save' } ).click();
	return saved;
}

/*
 * Drops a metadata key the way a block control does: an update whose
 * `metadata` leaves the key out.
 */
async function suggestWithoutMetadataKey( page: any, key: string ) {
	const saved = suggestionSavedPromise( page );
	await page.evaluate( ( dropped: string ) => {
		const { getBlockOrder, getBlockAttributes } =
			window.wp.data.select( 'core/block-editor' );
		const clientId = getBlockOrder()[ 0 ];
		const { [ dropped ]: _drop, ...metadata } =
			getBlockAttributes( clientId ).metadata;
		window.wp.data
			.dispatch( 'core/block-editor' )
			.updateBlockAttributes( clientId, { metadata } );
	}, key );
	return saved;
}

async function expectTrashed( requestUtils: any, noteId: number ) {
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
}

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

async function acceptSuggestion( page: any ) {
	const sidebar = await openNotesSidebar( page );
	await sidebar.getByRole( 'button', { name: 'Accept suggestion' } ).click();
	await expect(
		page
			.locator( '.components-snackbar-list' )
			.getByText( 'Suggestion accepted.' )
	).toBeVisible();
}

test.describe( 'Suggestion mode: proposed attribute values', () => {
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

	test.describe( 'a value the suggestion removes', () => {
		test( 'resetting a block name survives a reload, and accepting removes the name', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: {
					content: 'A named paragraph',
					metadata: { name: 'Hero' },
				},
			} );
			await switchIntent( page, 'Suggesting' );
			await editor.selectBlocks(
				editor.canvas.getByRole( 'document', {
					name: 'Block: Paragraph',
				} )
			);
			await renameBlock( editor, page, '' );

			// The name stays on the block until someone accepts.
			let { metadata } = await firstBlockAttributes( page );
			expect( metadata.name ).toBe( 'Hero' );
			expect( metadata.suggestion.after ).toEqual( {
				metadata: { name: null },
			} );
			const sidebar = await openNotesSidebar( page );
			await expect(
				sidebar.getByText( 'reset “Hero” to the default name' )
			).toBeVisible();

			await editor.saveDraft();
			await page.reload();
			await editor.canvas.locator( 'body' ).waitFor();

			const reloaded = editor.canvas.getByRole( 'document', {
				name: 'Block: Paragraph',
			} );
			await expect( reloaded ).toHaveClass( /is-suggestion-pending/ );
			( { metadata } = await firstBlockAttributes( page ) );
			expect( metadata.name ).toBe( 'Hero' );
			expect( metadata.suggestion.after ).toEqual( {
				metadata: { name: null },
			} );

			await acceptSuggestion( page );
			await expect( reloaded ).not.toHaveClass( /is-suggestion-pending/ );
			( { metadata } = await firstBlockAttributes( page ) );
			expect( metadata?.name ).toBeUndefined();
			expect( metadata?.suggestion ).toBeUndefined();
			expect( await editor.getEditedPostContent() ).not.toContain(
				'Hero'
			);
		} );

		test( 'resetting a block name can be rejected, which keeps the name', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: {
					content: 'A named paragraph',
					metadata: { name: 'Hero' },
				},
			} );
			await switchIntent( page, 'Suggesting' );
			await editor.selectBlocks(
				editor.canvas.getByRole( 'document', {
					name: 'Block: Paragraph',
				} )
			);
			await renameBlock( editor, page, '' );

			const sidebar = await openNotesSidebar( page );
			await sidebar
				.getByRole( 'button', { name: 'Reject suggestion' } )
				.click();
			await expect(
				page
					.locator( '.components-snackbar-list' )
					.getByText( 'Suggestion rejected.' )
			).toBeVisible();
			const { metadata } = await firstBlockAttributes( page );
			expect( metadata.name ).toBe( 'Hero' );
			expect( metadata.suggestion ).toBeUndefined();
		} );

		test( 'renaming a named block does not read as a conflict', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: {
					content: 'A named paragraph',
					metadata: { name: 'Hero' },
				},
			} );
			await switchIntent( page, 'Suggesting' );
			await editor.selectBlocks(
				editor.canvas.getByRole( 'document', {
					name: 'Block: Paragraph',
				} )
			);
			const saved = await renameBlock( editor, page, 'Banner' );
			// The note records the name the suggestion replaces.
			expect(
				JSON.parse( await storedPayload( saved ) ).operations
			).toEqual( [
				{
					type: 'attribute-set',
					attribute: 'metadata',
					before: { name: 'Hero' },
					after: { name: 'Banner' },
				},
			] );

			await acceptSuggestion( page );
			const { metadata } = await firstBlockAttributes( page );
			expect( metadata.name ).toBe( 'Banner' );
			expect( metadata.suggestion ).toBeUndefined();
		} );

		test( 'clearing an attribute survives a reload, and accepting removes it', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( {
				name: 'core/heading',
				attributes: { content: 'Anchored heading', anchor: 'intro' },
			} );
			await switchIntent( page, 'Suggesting' );
			await suggestAttributes( page, { anchor: null } );
			expect(
				( await firstBlockAttributes( page ) ).metadata.suggestion.after
			).toEqual( { anchor: null } );

			await editor.saveDraft();
			await page.reload();
			await editor.canvas.locator( 'body' ).waitFor();

			const { anchor, metadata } = await firstBlockAttributes( page );
			expect( anchor ).toBe( 'intro' );
			expect( metadata.suggestion.after ).toEqual( { anchor: null } );

			await acceptSuggestion( page );
			const accepted = await firstBlockAttributes( page );
			expect( accepted.anchor ).toBeUndefined();
			expect( accepted.metadata?.suggestion ).toBeUndefined();
			expect( await editor.getEditedPostContent() ).not.toContain(
				'intro'
			);
		} );

		test( 'a style setting cleared with undefined is accepted in the session that suggested it', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: {
					content: 'A styled paragraph',
					style: { color: { text: '#ff0000' } },
				},
			} );
			await switchIntent( page, 'Suggesting' );
			// How a color panel swaps one setting for another.
			await suggestAttributes( page, {
				style: { color: { text: null, background: '#0000ff' } },
			} );

			await acceptSuggestion( page );
			const { style, metadata } = await firstBlockAttributes( page );
			expect( style ).toEqual( { color: { background: '#0000ff' } } );
			expect( metadata?.suggestion ).toBeUndefined();
		} );

		test( 'removing a block binding is accepted, and keeps the name', async ( {
			editor,
			page,
		} ) => {
			const bindings = {
				content: {
					source: 'core/post-meta',
					args: { key: 'text_custom_field' },
				},
			};
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: {
					content: 'A bound paragraph',
					metadata: { name: 'Hero', bindings },
				},
			} );
			await switchIntent( page, 'Suggesting' );
			const saved = await suggestWithoutMetadataKey( page, 'bindings' );
			expect(
				JSON.parse( await storedPayload( saved ) ).operations
			).toEqual( [
				{
					type: 'attribute-set',
					attribute: 'metadata',
					before: { bindings },
					after: { bindings: null },
				},
			] );
			// The binding stays until someone accepts.
			expect(
				( await firstBlockAttributes( page ) ).metadata.bindings
			).toEqual( bindings );

			await acceptSuggestion( page );
			const { metadata } = await firstBlockAttributes( page );
			expect( metadata.bindings ).toBeUndefined();
			expect( metadata.name ).toBe( 'Hero' );
			expect( metadata.suggestion ).toBeUndefined();
		} );

		test( 'undoing a name reset withdraws the suggestion', async ( {
			editor,
			page,
			pageUtils,
			requestUtils,
		} ) => {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: {
					content: 'A named paragraph',
					metadata: { name: 'Hero' },
				},
			} );
			await switchIntent( page, 'Suggesting' );
			await editor.selectBlocks(
				editor.canvas.getByRole( 'document', {
					name: 'Block: Paragraph',
				} )
			);
			const { id: noteId } = await (
				await renameBlock( editor, page, '' )
			).json();
			const sidebar = await openNotesSidebar( page );
			await expect(
				sidebar.getByText( 'reset “Hero” to the default name' )
			).toBeVisible();

			await editor.canvas
				.getByRole( 'document', { name: 'Block: Paragraph' } )
				.click();
			await pageUtils.pressKeys( 'primary+z' );
			await expectTrashed( requestUtils, noteId );

			const { metadata } = await firstBlockAttributes( page );
			expect( metadata.name ).toBe( 'Hero' );
			expect( metadata.suggestion ).toBeUndefined();
			await expect(
				sidebar.getByText( 'reset “Hero” to the default name' )
			).toBeHidden();
		} );
	} );

	test.describe( 'a value that is already suggested', () => {
		async function pickHeading3( page: any ) {
			// The toolbar names the live level, so it still says Heading 2.
			await page
				.getByRole( 'toolbar', { name: 'Block tools' } )
				.getByRole( 'button', { name: 'Heading 2', exact: true } )
				.click();
			await page.getByRole( 'menuitem', { name: /^Heading 3/ } ).click();
		}

		const pickAgain: Record<
			string,
			( utils: { page: any; pageUtils: any } ) => Promise< void >
		> = {
			'the block switcher': ( { page } ) => pickHeading3( page ),
			'the heading shortcut': ( { pageUtils } ) =>
				pageUtils.pressKeys( 'access+3' ),
		};

		for ( const [ name, pick ] of Object.entries( pickAgain ) ) {
			test( `picking a suggested heading level again with ${ name } does not publish it`, async ( {
				editor,
				page,
				pageUtils,
			} ) => {
				await editor.insertBlock( {
					name: 'core/heading',
					attributes: { content: 'Repeated level', level: 2 },
				} );
				await switchIntent( page, 'Suggesting' );
				const heading = editor.canvas.getByRole( 'document', {
					name: 'Block: Heading',
				} );
				await heading.click();

				const saved = suggestionSavedPromise( page );
				await pickHeading3( page );
				await saved;
				// Only a block linked to its note was affected.
				await expect
					.poll(
						async () =>
							( await firstBlockAttributes( page ) ).metadata
								?.noteId
					)
					.toBeTruthy();

				await heading.click();
				await pick( { page, pageUtils } );

				const { level, metadata } = await firstBlockAttributes( page );
				expect( level ).toBe( 2 );
				expect( metadata.suggestion.after ).toEqual( { level: 3 } );

				await switchIntent( page, 'Editing' );
				const postId = await editor.publishPost();
				await page.goto( `/?p=${ postId }` );
				await expect(
					page.getByRole( 'heading', {
						name: 'Repeated level',
						level: 2,
					} )
				).toBeVisible();
			} );
		}

		test( 'aligning a selection that includes a block with that alignment suggested keeps both pending', async ( {
			editor,
			page,
		} ) => {
			for ( const content of [ 'First', 'Second' ] ) {
				await editor.insertBlock( {
					name: 'core/paragraph',
					attributes: { content },
				} );
			}
			await switchIntent( page, 'Suggesting' );
			const paragraphs = editor.canvas.getByRole( 'document', {
				name: 'Block: Paragraph',
			} );
			const blockAttributes = async (): Promise< any[] > =>
				( await editor.getBlocks( { full: true } ) ).map(
					( { attributes } ) => attributes
				);
			// The toolbar reflects the first selected block, where picking the
			// current alignment would toggle it off, so suggest on the last.
			await editor.selectBlocks( paragraphs.last() );
			const saved = suggestionSavedPromise( page );
			await editor.clickBlockToolbarButton( 'Align text' );
			await page
				.getByRole( 'menuitemradio', { name: 'Align text center' } )
				.click();
			await saved;
			await expect
				.poll(
					async () =>
						( await blockAttributes() )[ 1 ].metadata?.noteId
				)
				.toBeTruthy();

			await editor.selectBlocks( paragraphs.first(), paragraphs.last() );
			await editor.clickBlockToolbarButton( 'Align text' );
			await page
				.getByRole( 'menuitemradio', { name: 'Align text center' } )
				.click();

			for ( const attributes of await blockAttributes() ) {
				expect( attributes.style?.typography?.textAlign ).toBe(
					undefined
				);
				expect(
					attributes.metadata.suggestion.after.style.typography
						.textAlign
				).toBe( 'center' );
			}
		} );

		test( 'typing in a table with a suggested row is declined while editing', async ( {
			editor,
			page,
		} ) => {
			const row = ( ...cells: string[] ) => ( {
				cells: cells.map( ( content ) => ( { content, tag: 'td' } ) ),
			} );
			await editor.insertBlock( {
				name: 'core/table',
				attributes: { body: [ row( 'One', 'Two' ) ] },
			} );
			await switchIntent( page, 'Suggesting' );
			const cells = editor.canvas.getByRole( 'textbox', {
				name: 'Body cell text',
			} );
			await cells.first().click();
			const saved = suggestionSavedPromise( page );
			await editor.clickBlockToolbarButton( 'Edit table' );
			await page
				.getByRole( 'menuitem', { name: 'Insert row after' } )
				.click();
			await saved;
			await expect( cells ).toHaveCount( 4 );

			await switchIntent( page, 'Editing' );
			await cells.first().click();
			await page.keyboard.type( 'X' );

			await expect(
				page
					.locator( '.components-snackbar-list' )
					.getByText( /^This change overlaps a pending suggestion/ )
			).toBeVisible();
			const cellTexts = () =>
				page.evaluate( () =>
					window.wp.data
						.select( 'core/block-editor' )
						.getBlocks()[ 0 ]
						.attributes.body.map( ( bodyRow: any ) =>
							bodyRow.cells.map( ( cell: any ) =>
								String( cell.content )
							)
						)
				);
			expect( await cellTexts() ).toEqual( [ [ 'One', 'Two' ] ] );

			await acceptSuggestion( page );
			expect( await cellTexts() ).toEqual( [
				[ 'One', 'Two' ],
				[ '', '' ],
			] );
		} );
	} );

	test.describe( 'a value stored for a user without unfiltered_html', () => {
		test.beforeAll( async ( { requestUtils } ) => {
			await requestUtils.activatePlugin( NO_UNFILTERED_HTML_PLUGIN );
		} );

		test.afterAll( async ( { requestUtils } ) => {
			await requestUtils.deactivatePlugin( NO_UNFILTERED_HTML_PLUGIN );
		} );

		test( 'a block name with an ampersand is accepted as typed, without a reload', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: 'Questions and answers' },
			} );
			await switchIntent( page, 'Suggesting' );
			await editor.selectBlocks(
				editor.canvas.getByRole( 'document', {
					name: 'Block: Paragraph',
				} )
			);
			const saved = await renameBlock( editor, page, 'Q & A' );
			// The server filtered the note; the marker holds what was typed.
			expect( await storedPayload( saved ) ).toContain( 'Q &amp; A' );
			expect(
				( await firstBlockAttributes( page ) ).metadata.suggestion.after
			).toEqual( { metadata: { name: 'Q & A' } } );

			await acceptSuggestion( page );
			const { metadata } = await firstBlockAttributes( page );
			expect( metadata.name ).toBe( 'Q & A' );
			expect( metadata.suggestion ).toBeUndefined();
		} );

		test( 'a URL with a query string is accepted as typed, without a reload', async ( {
			editor,
			page,
		} ) => {
			const url = 'https://example.com/shop?color=red&size=l';
			await editor.insertBlock( {
				name: 'core/image',
				attributes: {
					url: '/wp-includes/images/media/default.png',
					alt: 'Placeholder',
				},
			} );
			await switchIntent( page, 'Suggesting' );
			const saved = await suggestAttributes( page, { href: url } );
			expect( await storedPayload( saved ) ).toContain(
				'color=red&amp;size=l'
			);

			await acceptSuggestion( page );
			const { href, metadata } = await firstBlockAttributes( page );
			expect( href ).toBe( url );
			expect( metadata?.suggestion ).toBeUndefined();
			// Encoded once in the markup, as any attribute value is.
			expect( await editor.getEditedPostContent() ).toContain(
				'href="https://example.com/shop?color=red&amp;size=l"'
			);
		} );

		/*
		 * The save filters the marker in the post's block comments, so after
		 * a reload it holds `Salt &amp; pepper` like the note.
		 */
		test( 'a value with an ampersand lands as typed after a save and reload', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( {
				name: 'core/image',
				attributes: {
					url: '/wp-includes/images/media/default.png',
					alt: 'Placeholder',
				},
			} );
			await switchIntent( page, 'Suggesting' );
			await suggestAttributes( page, { alt: 'Salt & pepper' } );

			await editor.saveDraft();
			await page.reload();
			await editor.canvas.locator( 'body' ).waitFor();

			await acceptSuggestion( page );
			const { alt, metadata } = await firstBlockAttributes( page );
			expect( alt ).toBe( 'Salt & pepper' );
			expect( metadata?.suggestion ).toBeUndefined();
			expect( await editor.getEditedPostContent() ).toContain(
				'alt="Salt &amp; pepper"'
			);
		} );

		test( 'plain text with an angle bracket is accepted as typed', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( {
				name: 'core/image',
				attributes: {
					url: '/wp-includes/images/media/default.png',
					alt: 'Placeholder',
				},
			} );
			await switchIntent( page, 'Suggesting' );
			const saved = await suggestAttributes( page, {
				alt: 'Width < height',
			} );
			expect( await storedPayload( saved ) ).toContain(
				'Width &lt; height'
			);

			await acceptSuggestion( page );
			const { alt, metadata } = await firstBlockAttributes( page );
			expect( alt ).toBe( 'Width < height' );
			expect( metadata?.suggestion ).toBeUndefined();
			expect( await editor.getEditedPostContent() ).toContain(
				'alt="Width &lt; height"'
			);
		} );

		test( 'a proposal that empties an object value is stored as an object and accepted', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( {
				name: 'core/group',
				attributes: { layout: { type: 'constrained' } },
			} );
			await switchIntent( page, 'Suggesting' );
			const saved = await suggestAttributes( page, { layout: {} } );
			expect( await storedPayload( saved ) ).toContain( '"after":{}' );

			await acceptSuggestion( page );
			const { layout, metadata } = await firstBlockAttributes( page );
			expect( layout ).toEqual( {} );
			expect( metadata?.suggestion ).toBeUndefined();
		} );
	} );

	test.describe( 'a value an Author proposes', () => {
		test.beforeAll( async ( { requestUtils } ) => {
			await requestUtils.deleteAllUsers();
			await requestUtils.createUser( AUTHOR );
		} );

		test.afterAll( async ( { requestUtils } ) => {
			await requestUtils.deleteAllUsers();
		} );

		test( 'a block name with an ampersand is stored filtered and accepted as typed', async ( {
			browser,
		} ) => {
			// A real Author has no `unfiltered_html`, with no plugin to take it.
			const context = await browser.newContext( { baseURL: BASE_URL } );
			try {
				const page = await context.newPage();
				await page.goto( 'wp-login.php' );
				await page.locator( '#user_login' ).fill( AUTHOR.username );
				await page.locator( '#user_pass' ).fill( AUTHOR.password );
				await page.getByRole( 'button', { name: 'Log In' } ).click();
				await page.waitForURL( '**/wp-admin/**' );
				await page.goto( 'wp-admin/post-new.php' );
				await page.waitForFunction(
					() => window?.wp?.blocks && window?.wp?.data
				);
				await page.evaluate( () => {
					window.wp.data
						.dispatch( 'core/preferences' )
						.set( 'core/edit-post', 'welcomeGuide', false );
				} );
				const editor = new Editor( { page } );

				await editor.insertBlock( {
					name: 'core/paragraph',
					attributes: { content: 'Questions and answers' },
				} );
				await editor.saveDraft();
				await switchIntent( page, 'Suggesting' );
				await editor.selectBlocks(
					editor.canvas.getByRole( 'document', {
						name: 'Block: Paragraph',
					} )
				);
				const saved = await renameBlock( editor, page, 'Q & A' );
				expect( await storedPayload( saved ) ).toContain( 'Q &amp; A' );

				await acceptSuggestion( page );
				const { metadata } = await firstBlockAttributes( page );
				expect( metadata.name ).toBe( 'Q & A' );
				expect( metadata.suggestion ).toBeUndefined();
			} finally {
				await context.close();
			}
		} );
	} );
} );
